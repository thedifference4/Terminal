// Monte Carlo simulation of a portfolio built from the shared basket (stocks: US of every size and BIST; ETFs: US-listed
// and BIST). Mounted in O · PORTFOLIO › MC and Equities › HMAP › Monte Carlo ([data-mc] hosts).
// Weights: equal, or a Markowitz portfolio (min risk / medium / Sharpe), or the stocks' own current market mix.
// Paths: weekly steps of the portfolio return: parametric normal (portfolio mean and volatility), Student t with 5 degrees
// of freedom (fat tails, same volatility), bootstrap (resampling past weeks, so fat tails and skew are kept) or block
// bootstrap (4-week blocks, which also keeps volatility clustering and short-term momentum / reversal).
// Rebalanced weekly to the target weights; optional monthly contribution. Outputs: fan chart (5/25/50/75/95th percentile),
// terminal distribution, probability of loss / of reaching a target, 1-year VaR and CVaR, median maximum drawdown.
(function () {
  'use strict';
  const C = () => window.MPTcore;
  const CSS2 = `.mc .kp{grid-template-columns:repeat(4,1fr)}.mc .bars rect{shape-rendering:crispEdges}`;
  function randn() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function mount(root) {
    const M = C(); if (!M) return; M.css();
    if (!document.getElementById('mc-css')) { const st = document.createElement('style'); st.id = 'mc-css'; st.textContent = CSS2; document.head.appendChild(st); }
    const { nf, pc, esc } = M;
    const S = { cur: 'USD', years: 3, wm: 'sharpe', hor: 5, n: 5000, meth: 'boot', amt: 100000, add: 0, tgt: 150000, cap: 0.4, D: null, F: null, busy: false, err: '', sim: null };
    root.innerHTML = `<div class="mpt mc"><div><div class="bx"><h4>Basket (shared with Markowitz)</h4><div class="chips" data-k="chips"></div>
      <div class="seg" style="margin-top:5px" data-k="pre"></div><p class="note" style="margin:4px 0 0">To add or remove stocks and ETFs use the Markowitz view, the “+” in Equities › HMAP › All US stocks or the table in Funds &amp; ETFs › ETFA.</p></div>
      <div class="bx"><h4>Weights</h4><div class="seg" data-k="wm"></div></div>
      <div class="bx"><h4>Simulation</h4><div class="seg" data-k="meth"></div><div class="seg" style="margin-top:4px" data-k="hor"></div><div class="seg" style="margin-top:4px" data-k="nsim"></div>
      <div class="seg" style="margin-top:4px" data-k="cur"></div><div class="seg" style="margin-top:4px" data-k="yrs"></div>
      <div style="margin-top:6px;display:grid;grid-template-columns:auto 1fr;gap:3px 6px;align-items:center"><span class="mu">Starting amount</span><input type="number" data-k="amt" value="${S.amt}">
      <span class="mu">Monthly addition</span><input type="number" data-k="add" value="${S.add}"><span class="mu">Target value</span><input type="number" data-k="tgt" value="${S.tgt}"></div>
      <button type="button" data-k="go" style="margin-top:6px;font:inherit;font-size:11px;background:var(--am);color:#000;border:0;padding:4px 10px;cursor:pointer">Simulate again</button></div></div>
      <div><div class="kp" data-k="kp"></div><div class="bx"><h4>Possible value paths · percentile bands</h4><div data-k="fan"></div></div>
      <div class="bx"><h4>Distribution at the horizon</h4><div data-k="hist"></div></div>
      <div class="bx"><h4>Percentiles by year</h4><div class="tw"><table class="tb"><thead><tr><th>Year</th><th class="r">5% (bad)</th><th class="r">25%</th><th class="r">Median</th><th class="r">75%</th><th class="r">95% (good)</th><th class="r">Chance of loss</th><th class="r">Total invested</th></tr></thead><tbody data-k="yt"></tbody></table></div></div>
      <div class="bx"><h4>Weights used</h4><div class="tw"><table class="tb"><thead><tr><th>Asset</th><th>Type</th><th class="r">Weight</th><th></th><th class="r">Expected return</th><th class="r">Risk</th></tr></thead><tbody data-k="w"></tbody></table></div></div>
      <p class="note">Monte Carlo: the portfolio’s weekly return is drawn at random thousands of times and turned into value paths. The parametric method draws from a normal distribution (the portfolio’s expected return, and its volatility from the covariance matrix); the bootstrap draws random weeks from the portfolio’s real weekly returns over the chosen period, which keeps fat tails and skew. Weights are rebalanced to target every week; the monthly addition goes in at month-ends. VaR/CVaR: the one-year loss threshold at 95% confidence, and the average loss beyond it. Input: weekly adjusted closes (Yahoo Finance; US stocks, BIST, ETFs); lira and dollar assets are converted to one currency with USD/TRY. The past distribution does not guarantee the future. Not investment advice.</p></div></div>`;
    const q = (k) => root.querySelector('[data-k="' + k + '"]');
    const seg = (el, items, cur, fn) => { el.innerHTML = items.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join(''); el.onclick = (e) => { const b = e.target.closest('button'); if (b) fn(b.dataset.v); }; };
    const chips = () => { const b = M.load(); q('chips').innerHTML = b.length ? b.map((x, i) => `<span class="chip"><b>${esc(x.s)}</b><i>${M.MKL(x.m)}</i><button data-i="${i}" title="Remove">✕</button></span>`).join('') : '<span class="mu">The basket is empty. Pick a ready basket or add assets in the Markowitz view.</span>'; };
    q('chips').onclick = (e) => { const x = e.target.closest('button'); if (!x) return; const b = M.load(); b.splice(+x.dataset.i, 1); M.save(b); };
    seg(q('pre'), M.PRESETS.map(([l], i) => [i, l]), -1, (i) => M.save(M.PRESETS[+i][1].map(([s, m]) => ({ s, m }))));
    const ctl = () => {
      seg(q('wm'), [['eq', 'Equal weight'], ['min', 'Markowitz · lowest risk'], ['mid', 'Markowitz · medium risk'], ['sharpe', 'Markowitz · best Sharpe'], ['max', 'Markowitz · highest return']], S.wm, (v) => { S.wm = v; sim(); });
      seg(q('meth'), [['boot', 'Bootstrap (past weeks)'], ['block', 'Block bootstrap (4 weeks)'], ['t', 'Fat tails (Student t)'], ['norm', 'Parametric (normal)']], S.meth, (v) => { S.meth = v; sim(); });
      seg(q('hor'), [[1, '1 year'], [3, '3 years'], [5, '5 years'], [10, '10 years'], [20, '20 years']], S.hor, (v) => { S.hor = +v; sim(); });
      seg(q('nsim'), [[1000, '1,000 paths'], [5000, '5,000'], [10000, '10,000']], S.n, (v) => { S.n = +v; sim(); });
      seg(q('cur'), [['USD', 'in USD'], ['TRY', 'in TRY']], S.cur, (v) => { S.cur = v; run(); });
      seg(q('yrs'), [[1, 'Past 1 year'], [2, '2 years'], [3, '3 years']], S.years, (v) => { S.years = +v; run(); });
    };
    ['amt', 'add', 'tgt'].forEach((k) => q(k).addEventListener('change', () => { S[k] = +q(k).value || 0; sim(); }));
    q('go').onclick = () => sim();
    function weights() {
      const D = S.D, n = D.mu.length;
      if (S.wm === 'eq') return new Array(n).fill(1 / n);
      return (M.pick(S.F, S.wm) || { w: new Array(n).fill(1 / n) }).w;
    }
    function sim() {
      ctl(); chips(); const D = S.D; if (!D) return show();
      const w = weights(), T = Math.round(S.hor * 52), N = S.n;
      const port = D.R[0].map((_, t) => D.R.reduce((a, r, i) => a + r[t] * w[i], 0));
      const mu = d3.mean(port), sd = d3.deviation(port) || 0;
      const lvl = [0.05, 0.25, 0.5, 0.75, 0.95], snap = d3.range(0, T + 1, Math.max(1, Math.round(T / 120))); if (snap[snap.length - 1] !== T) snap.push(T);
      const atSnap = snap.map(() => new Float64Array(N)), yrs = d3.range(1, S.hor + 1).map((y) => y * 52), atY = yrs.map(() => new Float64Array(N));
      const mdd = new Float64Array(N), ex = [];
      const y1 = new Float64Array(N);
      const perMonth = 52 / 12;
      for (let k = 0; k < N; k++) {
        let v = S.amt, pk = v, dd = 0, si = 0, yi = 0, inv = S.amt, bp = 0, bi = 0; const keep = k < 30; const path = keep ? [v] : null;
        if (snap[0] === 0) { atSnap[0][k] = v; si = 1; }
        for (let t = 1; t <= T; t++) {
          let r;
          if (S.meth === 'boot') r = port[(Math.random() * port.length) | 0];
          else if (S.meth === 'block') { if (bi <= 0 || bp >= port.length) { bp = (Math.random() * (port.length - 4)) | 0; bi = 4; } r = port[bp++]; bi--; } // 4-week blocks keep volatility clustering
          else if (S.meth === 't') { let c = 0; for (let j = 0; j < 5; j++) { const z = randn(); c += z * z; } r = mu + sd * Math.sqrt(3 / 5) * randn() / Math.sqrt(c / 5); } // Student t(5), scaled to the sample sd
          else r = mu + sd * randn();
          v *= 1 + r; if (S.add && Math.floor(t / perMonth) !== Math.floor((t - 1) / perMonth)) { v += S.add; inv += S.add; }
          if (v > pk) pk = v; const d = v / pk - 1; if (d < dd) dd = d;
          if (t === 52) y1[k] = v;
          while (si < snap.length && snap[si] === t) { atSnap[si][k] = v; si++; }
          while (yi < yrs.length && yrs[yi] === t) { atY[yi][k] = v; yi++; }
          if (keep && t % Math.max(1, Math.round(T / 120)) === 0) path.push(v);
        }
        mdd[k] = dd; if (keep) ex.push(path);
      }
      const qt = (arr, p) => d3.quantileSorted(Float64Array.from(arr).sort(), p);
      const invested = (t) => S.amt + S.add * Math.floor(t / perMonth);
      S.sim = {
        w, mu, sd, T, snap, ex,
        bands: snap.map((t, i) => { const a = Float64Array.from(atSnap[i]).sort(); return { t, q: lvl.map((p) => d3.quantileSorted(a, p)) }; }),
        end: atSnap[atSnap.length - 1], years: yrs.map((t, i) => { const a = Float64Array.from(atY[i]).sort(); return { y: i + 1, q: lvl.map((p) => d3.quantileSorted(a, p)), loss: a.filter((x) => x < invested(t)).length / N, inv: invested(t) }; }),
        mdd: qt(mdd, 0.5), y1: Float64Array.from(y1).sort(),
      };
      show();
    }
    function show() {
      ctl(); chips(); const kp = q('kp'), D = S.D, R = S.sim;
      if (S.busy) { kp.innerHTML = '<div style="grid-column:1/-1">Calculating…</div>'; return; }
      if (S.err || !D || !R) { kp.innerHTML = '<div style="grid-column:1/-1">' + esc(S.err || 'Add at least 2 assets to the basket.') + '</div>'; ['fan', 'hist', 'yt', 'w'].forEach((k) => { q(k).innerHTML = ''; }); return; }
      const end = Float64Array.from(R.end).sort(), N = end.length, inv = S.amt + S.add * Math.floor(R.T / (52 / 12));
      const med = d3.quantileSorted(end, 0.5), pLoss = end.filter((x) => x < inv).length / N, pT = S.tgt ? end.filter((x) => x >= S.tgt).length / N : null;
      const cagr = S.add ? null : Math.pow(med / S.amt, 1 / S.hor) - 1;
      const y1 = R.y1, base = S.amt + S.add * 12, var95 = y1.length && R.T >= 52 ? 1 - d3.quantileSorted(y1, 0.05) / base : null;
      const tail = y1.filter((x) => x <= d3.quantileSorted(y1, 0.05)), cvar = var95 != null && tail.length ? 1 - d3.mean(tail) / base : null;
      const cs = S.cur === 'USD' ? '$' : '₺';
      kp.innerHTML = [['Median value at the horizon', cs + nf(med, 0)], [S.add ? 'Total invested' : 'Median annual compound return', S.add ? cs + nf(inv, 0) : pc(cagr), cagr != null ? (cagr >= 0 ? 'up' : 'dn') : ''], ['Chance of loss (at the horizon)', pc(pLoss, 0), pLoss > 0.3 ? 'dn' : ''], [S.tgt ? 'Chance of reaching the target (' + cs + nf(S.tgt, 0) + ')' : 'No target', pT == null ? '—' : pc(pT, 0), pT >= 0.5 ? 'up' : 'dn'],
        ['5% bad case', cs + nf(d3.quantileSorted(end, 0.05), 0), 'dn'], ['95% good case', cs + nf(d3.quantileSorted(end, 0.95), 0), 'up'], ['1-year VaR 95% / CVaR', var95 == null ? '—' : pc(var95) + ' / ' + pc(cvar), 'dn'], ['Median max drawdown', pc(R.mdd), 'dn']]
        .map(([l, v, c]) => `<div><span>${l}</span><b class="${c || ''}">${v}</b></div>`).join('') +
        `<div style="grid-column:1/-1" class="mu">${N.toLocaleString('en-US')} paths · ${S.hor} year${S.hor > 1 ? 's' : ''} · ${({ boot: 'bootstrap', block: 'block bootstrap', t: 'Student t(5)', norm: 'parametric normal' })[S.meth]} · expected weekly return ${pc(R.mu, 2)}, volatility ${pc(R.sd, 2)} (annual ≈ ${pc(R.mu * 52)} / ${pc(R.sd * Math.sqrt(52))}) · history: ${D.dates.length} weeks, ${S.cur}${D.miss.length ? ' · left out, no price history: ' + esc(D.miss.join(', ')) : ''}</div>`;
      // fan chart
      const el = q('fan'); el.innerHTML = ''; const W = Math.max(420, el.clientWidth || 800), H = 320, m = { l: 64, r: 14, t: 10, b: 30 };
      const x = d3.scaleLinear().domain([0, R.T / 52]).range([m.l, W - m.r]);
      const hi = d3.max(R.bands, (b) => b.q[4]), y = d3.scaleLinear().domain([Math.min(d3.min(R.bands, (b) => b.q[0]), S.amt) * 0.95, hi * 1.03]).nice().range([H - m.b, m.t]);
      const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Monte Carlo value paths');
      const ax = (g, a) => g.call(a).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
      ax(svg.append('g').attr('transform', `translate(0,${H - m.b})`), d3.axisBottom(x).ticks(Math.min(10, S.hor)).tickFormat((v) => 'year ' + nf(v, 0)));
      ax(svg.append('g').attr('transform', `translate(${m.l},0)`), d3.axisLeft(y).ticks(6).tickFormat((v) => cs + d3.format('~s')(v)));
      const area = (a, b) => d3.area().x((d) => x(d.t / 52)).y0((d) => y(d.q[a])).y1((d) => y(d.q[b]));
      svg.append('path').attr('d', area(0, 4)(R.bands)).attr('fill', 'rgba(255,160,40,.13)');
      svg.append('path').attr('d', area(1, 3)(R.bands)).attr('fill', 'rgba(255,160,40,.28)');
      const step = R.T / Math.max(1, R.ex[0].length - 1) / 52;
      R.ex.slice(0, 25).forEach((p) => svg.append('path').attr('d', d3.line().x((_, i) => x(i * step)).y((v) => y(Math.min(v, y.domain()[1])))(p)).attr('fill', 'none').attr('stroke', '#3cc8f0').attr('stroke-opacity', 0.18).attr('stroke-width', 0.8));
      svg.append('path').attr('d', d3.line().x((d) => x(d.t / 52)).y((d) => y(d.q[2]))(R.bands)).attr('fill', 'none').attr('stroke', '#ffa028').attr('stroke-width', 2.2);
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(S.amt)).attr('y2', y(S.amt)).attr('stroke', '#777').attr('stroke-dasharray', '3 3');
      if (S.tgt && S.tgt < y.domain()[1]) { svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(S.tgt)).attr('y2', y(S.tgt)).attr('stroke', '#2ee66b').attr('stroke-dasharray', '5 3'); svg.append('text').attr('x', W - m.r - 2).attr('y', y(S.tgt) - 4).attr('text-anchor', 'end').attr('fill', '#2ee66b').attr('font-size', 10).text('target'); }
      const lg = [['#ffa028', 'median'], ['rgba(255,160,40,.55)', '25–75%'], ['rgba(255,160,40,.25)', '5–95%'], ['#3cc8f0', 'sample paths']];
      lg.forEach(([c, t], i) => { svg.append('rect').attr('x', m.l + 8 + i * 92).attr('y', m.t + 2).attr('width', 10).attr('height', 8).attr('fill', c); svg.append('text').attr('x', m.l + 22 + i * 92).attr('y', m.t + 10).attr('fill', '#aaa').attr('font-size', 10).text(t); });
      // histogram of terminal values
      const he = q('hist'); he.innerHTML = ''; const W2 = W, H2 = 200, lo = d3.quantileSorted(end, 0.005), up = d3.quantileSorted(end, 0.995);
      const x2 = d3.scaleLinear().domain([lo, up]).nice().range([m.l, W2 - m.r]); const bins = d3.bin().domain(x2.domain()).thresholds(50)(Array.from(end).filter((v) => v >= x2.domain()[0] && v <= x2.domain()[1]));
      const y2 = d3.scaleLinear().domain([0, d3.max(bins, (b) => b.length)]).range([H2 - m.b, m.t]);
      const s2 = d3.select(he).append('svg').attr('width', W2).attr('height', H2).attr('class', 'bars').attr('role', 'img').attr('aria-label', 'Distribution at the horizon');
      ax(s2.append('g').attr('transform', `translate(0,${H2 - m.b})`), d3.axisBottom(x2).ticks(8).tickFormat((v) => cs + d3.format('~s')(v)));
      s2.append('g').selectAll('rect').data(bins).join('rect').attr('x', (b) => x2(b.x0) + 0.5).attr('width', (b) => Math.max(0, x2(b.x1) - x2(b.x0) - 1)).attr('y', (b) => y2(b.length)).attr('height', (b) => y2(0) - y2(b.length)).attr('fill', (b) => b.x1 <= inv ? '#c42020' : '#16723a');
      [[inv, 'invested', '#ccc'], [med, 'median', '#ffa028']].forEach(([v, t, c]) => { if (v < x2.domain()[0] || v > x2.domain()[1]) return; s2.append('line').attr('x1', x2(v)).attr('x2', x2(v)).attr('y1', m.t).attr('y2', H2 - m.b).attr('stroke', c).attr('stroke-dasharray', '3 3'); s2.append('text').attr('x', x2(v) + 3).attr('y', m.t + 10).attr('fill', c).attr('font-size', 10).text(t); });
      // per-year table and weights
      q('yt').innerHTML = R.years.map((r) => `<tr><td>${r.y}</td>${r.q.map((v, i) => `<td class="r${i === 2 ? ' hi' : ''}">${cs}${nf(v, 0)}</td>`).join('')}<td class="r ${r.loss > 0.3 ? 'dn' : 'mu'}">${pc(r.loss, 0)}</td><td class="r mu">${cs}${nf(r.inv, 0)}</td></tr>`).join('');
      q('w').innerHTML = D.syms.map((b, i) => ({ b, w: R.w[i], i })).sort((a, b) => b.w - a.w).map(({ b, w, i }) => `<tr${w < 0.0005 ? ' class="mu"' : ''}><td class="hi">${esc(b.s)}</td><td class="mu">${M.MKL(b.m)}</td><td class="r">${pc(w)}</td><td><span class="wb" style="width:${Math.round(w * 120)}px"></span></td><td class="r ${D.mu[i] >= 0 ? 'up' : 'dn'}">${pc(D.mu[i])}</td><td class="r">${pc(Math.sqrt(D.S[i][i]))}</td></tr>`).join('');
    }
    let tok = 0;
    async function run() {
      const b = M.load(), my = ++tok;
      if (b.length < 2) { S.D = null; S.sim = null; S.err = ''; show(); return; }
      S.busy = true; show();
      const D = await M.build(b, S.cur, S.years); if (my !== tok) return; S.busy = false;
      if (D.err) { S.err = D.err; S.D = null; S.sim = null; show(); return; }
      S.err = ''; S.D = D; S.F = M.frontier(D.mu, D.S, Math.max(S.cap, 1 / D.mu.length + 1e-6), M.rfOf(S.cur)); sim();
    }
    document.addEventListener('mpt-basket', () => { if (root.offsetParent !== null) run(); else root.__stale = 1; });
    root.__run = run; run();
  }
  const hosts = () => document.querySelectorAll('[data-mc]:not([data-mc-on])');
  const tick = () => { hosts().forEach((h) => { if (h.offsetParent !== null && window.MPTcore) { h.setAttribute('data-mc-on', '1'); mount(h); } });
    document.querySelectorAll('[data-mc-on]').forEach((h) => { if (h.__stale && h.offsetParent !== null) { h.__stale = 0; h.__run && h.__run(); } }); };
  document.addEventListener('click', () => setTimeout(tick, 60)); document.addEventListener('tt-run', tick); document.addEventListener('DOMContentLoaded', () => setTimeout(tick, 900));
})();
