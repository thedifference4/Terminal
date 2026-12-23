// Markowitz portfolio builder (modern portfolio theory): mounted in O · PORTFOLIO › PORT and Equities › HMAP › Portfolio.
// Expected returns: sample means, or shrunk halfway to their cross-sectional average (default), or equal (risk only).
// The basket (US stocks of every size, BIST stocks and ETFs: US-listed and BIST) is shared by both tabs and kept in the browser (localStorage).
// Inputs: weekly adjusted closes, up to 3 years (data/pxw/us|bist/<SYM>.tsv, scripts/pxweek.py, refreshed every trading day),
// USD/TRY to put both markets in one currency. Long-only, weights summing to 100%, optional cap per stock.
// Expected return = mean weekly return × 52; risk = annualised standard deviation from the covariance matrix
// (10% shrinkage towards the diagonal for stability). The efficient frontier is solved by projected gradient on
// min wΣw − λ·μw over the capped simplex for a grid of λ; the chosen portfolio is the frontier point at the requested risk.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const LOC = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const pc = (v, d) => isN(v) ? nf(v * 100, d == null ? 1 : d) + '%' : '—';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'tt-mpt-basket-v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter((x) => x && x.s && (x.m === 'us' || x.m === 'bist' || x.m === 'etf')); } catch (e) { return []; } };
  const save = (b) => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) { /* private mode */ } document.dispatchEvent(new Event('mpt-basket')); };
  const PRESETS = [
    ['Mag 7', [['AAPL', 'us'], ['MSFT', 'us'], ['NVDA', 'us'], ['AMZN', 'us'], ['GOOGL', 'us'], ['META', 'us'], ['TSLA', 'us']]],
    ['US mix (large + small)', [['AAPL', 'us'], ['JPM', 'us'], ['XOM', 'us'], ['JNJ', 'us'], ['COST', 'us'], ['CELH', 'us'], ['CROX', 'us'], ['AXON', 'us'], ['SMCI', 'us'], ['ELF', 'us']]],
    ['BIST 10', [['THYAO', 'bist'], ['ASELS', 'bist'], ['BIMAS', 'bist'], ['TUPRS', 'bist'], ['AKBNK', 'bist'], ['KCHOL', 'bist'], ['EREGL', 'bist'], ['FROTO', 'bist'], ['SISE', 'bist'], ['TCELL', 'bist']]],
    ['ETF mix (equity · bonds · gold)', [['SPY', 'etf'], ['QQQ', 'etf'], ['IWM', 'etf'], ['EFA', 'etf'], ['EEM', 'etf'], ['TLT', 'etf'], ['IEF', 'etf'], ['GLD', 'etf'], ['VNQ', 'etf']]],
    ['Stocks + ETF', [['AAPL', 'us'], ['MSFT', 'us'], ['NVDA', 'us'], ['THYAO', 'bist'], ['SPY', 'etf'], ['TLT', 'etf'], ['GLD', 'etf'], ['EEM', 'etf']]],
    ['BIST + US', [['THYAO', 'bist'], ['ASELS', 'bist'], ['BIMAS', 'bist'], ['TUPRS', 'bist'], ['AAPL', 'us'], ['MSFT', 'us'], ['NVDA', 'us'], ['JPM', 'us']]],
  ];
  const RISK = [['min', 'Lowest risk', 0], ['low', 'Low', 0.25], ['mid', 'Medium', 0.5], ['high', 'High', 0.75], ['max', 'Highest return', 1], ['sharpe', 'Best risk/return (Sharpe)', null]];
  const cache = new Map();
  function series(s, m) {
    const k = m + ':' + s; if (cache.has(k)) return cache.get(k);
    const p = fetch('data/pxw/' + m + '/' + encodeURIComponent(s) + '.tsv?v=' + new Date().toISOString().slice(0, 10), { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error('no price history'); return r.text(); })
      .then((t) => t.trim().split('\n').slice(1).map((l) => l.split('\t')).map(([d, c]) => [d, +c]).filter((x) => x[1] > 0));
    p.catch(() => cache.delete(k)); cache.set(k, p); return p;
  }
  let IDX = null;
  const index = () => IDX || (IDX = Promise.all(['us', 'bist', 'etf'].map((m) => fetch('data/pxw/' + m + '/index.txt?v=' + new Date().toISOString().slice(0, 10)).then((r) => r.ok ? r.text() : '').catch(() => '')))
    .then(([u, b, e]) => ({ us: u.split('\n').filter(Boolean), bist: b.split('\n').filter(Boolean), etf: e.split('\n').filter(Boolean) })));
  const MKL = (m) => ({ us: 'US', bist: 'BIST', etf: 'ETF' }[m] || m);
  const rows = (id) => { const d = dash.data(id); return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const rfOf = (cur) => {
    if (cur === 'TRY') { const r = rows('rates').filter((x) => isN(x.tlref)).sort((a, b) => a.tarih < b.tarih ? -1 : 1); return r.length ? r[r.length - 1].tlref / 100 : 0.35; }
    const s = rows('refrates').find((x) => x.label === 'SOFR'); return s && isN(s.last) ? s.last / 100 : 0.04;
  };

  // ---------- math ----------
  function projCap(v, cap) { // projection onto {0 ≤ w ≤ cap, Σw = 1} by bisection on the shift τ
    let lo = Math.min(...v) - 1, hi = Math.max(...v);
    for (let it = 0; it < 60; it++) { const t = (lo + hi) / 2; const s = v.reduce((a, x) => a + Math.max(0, Math.min(cap, x - t)), 0); if (s > 1) lo = t; else hi = t; }
    const t = (lo + hi) / 2; return v.map((x) => Math.max(0, Math.min(cap, x - t)));
  }
  const mv = (S, w) => S.map((r) => r.reduce((a, x, j) => a + x * w[j], 0));
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  function solve(mu, S, lam, cap, w0) { // min w'Sw − lam·mu'w on the capped simplex
    const n = mu.length; let w = w0 ? w0.slice() : new Array(n).fill(1 / n);
    const L = 2 * Math.max(...S.map((r) => r.reduce((a, x) => a + Math.abs(x), 0))) + 1e-9, step = 1 / L;
    for (let it = 0; it < 1500; it++) { const g = mv(S, w).map((x, i) => 2 * x - lam * mu[i]); const nw = projCap(w.map((x, i) => x - step * g[i]), cap);
      let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(nw[i] - w[i])); w = nw; if (d < 1e-7) break; }
    return w;
  }
  function stats(mu, S, w, rf) { const r = dot(mu, w), v = Math.sqrt(Math.max(0, dot(w, mv(S, w)))); return { r, v, sh: v ? (r - rf) / v : null, w }; }
  function frontier(mu, S, cap, rf) {
    const pts = []; let w = null; const mx = Math.max(...mu.map(Math.abs)) || 1;
    const lams = [0].concat(d3.range(-3, 2.6, 0.1).map((e) => Math.pow(10, e) / mx));
    lams.forEach((l) => { w = solve(mu, S, l, cap, w); pts.push(stats(mu, S, w, rf)); });
    // keep the efficient (upper) branch, ordered by risk
    pts.sort((a, b) => a.v - b.v); const out = []; let best = -Infinity; pts.forEach((p) => { if (p.r > best + 1e-6) { out.push(p); best = p.r; } });
    return out;
  }

  // ---------- data assembly ----------
  async function build(basket, cur, years) {
    const fx = await series('USDTRY', 'fx').catch(() => null);
    const res = await Promise.all(basket.map((b) => series(b.s, b.m).then((x) => ({ b, x })).catch(() => ({ b, x: null }))));
    const ok = res.filter((r) => r.x && r.x.length > 30), miss = res.filter((r) => !r.x || r.x.length <= 30).map((r) => r.b.s);
    if (ok.length < 2) return { err: 'At least 2 stocks need a price history' + (miss.length ? ' (no history: ' + miss.join(', ') + ')' : '') + '.' };
    const fxm = new Map((fx || []).map(([d, v]) => [d, v]));
    const conv = (m, d, v) => { if ((m === 'bist') === (cur === 'TRY')) return v; const f = fxm.get(d); if (!f) return null; return m === 'bist' ? v / f : v * f; };
    const since = new Date(); since.setFullYear(since.getFullYear() - years); const sd = since.toISOString().slice(0, 10);
    const maps = ok.map((r) => new Map(r.x.filter(([d]) => d >= sd).map(([d, v]) => [d, conv(r.b.m, d, v)]).filter(([, v]) => isN(v))));
    // weekly bars from Yahoo are dated by week start (Mon); intersect dates
    let dates = Array.from(maps[0].keys()); maps.slice(1).forEach((m) => { dates = dates.filter((d) => m.has(d)); }); dates.sort();
    if (dates.length < 26) return { err: 'Too few common dates (' + dates.length + ' weeks). Remove the stocks with the shortest history.' };
    const P = maps.map((m) => dates.map((d) => m.get(d)));
    const R = P.map((p) => p.slice(1).map((x, i) => x / p[i] - 1));
    const n = R.length, T = R[0].length, mean = R.map((r) => d3.mean(r));
    const S = R.map((ri, i) => R.map((rj, j) => { let s = 0; for (let t = 0; t < T; t++) s += (ri[t] - mean[i]) * (rj[t] - mean[j]); return s / (T - 1) * 52; }));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) S[i][j] *= 0.9; // shrink correlations 10% towards 0
    return { syms: ok.map((r) => r.b), mu: mean.map((x) => x * 52), S, R, dates, miss, last: P.map((p) => p[p.length - 1]) };
  }

  // ---------- UI ----------
  const CSS = `.mpt{display:grid;grid-template-columns:320px 1fr;gap:4px;align-items:start}@media(max-width:1000px){.mpt{grid-template-columns:1fr}}
.mpt .bx{border:1px solid var(--ln);background:#0b0b0b;padding:6px 8px;margin-bottom:4px}.mpt h4{margin:0 0 4px;font-size:10px;color:var(--am);letter-spacing:.06em;text-transform:uppercase}
.mpt input,.mpt select{font:inherit;font-size:11px;background:#000;color:var(--yl);border:1px solid #3a3a3a;padding:3px 5px}
.mpt .chips{display:flex;flex-wrap:wrap;gap:3px}.mpt .chip{border:1px solid #333;padding:1px 4px 1px 6px;font-size:11px;background:#111}.mpt .chip b{color:var(--am)}.mpt .chip i{font-style:normal;color:var(--mu);font-size:9.5px;margin:0 3px}.mpt .chip button{background:none;border:0;color:#888;cursor:pointer;padding:0 2px}
.mpt .seg{display:flex;flex-wrap:wrap;gap:2px}.mpt .seg button{font:inherit;font-size:10.5px;background:#141414;color:var(--mu);border:1px solid #2a2a2a;padding:3px 7px;cursor:pointer}.mpt .seg button[aria-pressed=true]{background:var(--am);color:#000;border-color:var(--am)}
.mpt .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:4px}.mpt .kp div{border:1px solid var(--ln);padding:5px 8px;background:#0b0b0b}.mpt .kp span{display:block;color:var(--mu);font-size:10px}.mpt .kp b{font-size:16px}
.mpt .wb{height:8px;background:var(--am);display:inline-block;vertical-align:middle}`;
  function mount(root) {
    if (!document.getElementById('mpt-css')) { const st = document.createElement('style'); st.id = 'mpt-css'; st.textContent = CSS; document.head.appendChild(st); }
    const S = { cur: 'USD', years: 3, cap: 0.4, est: 'js', risk: 'sharpe', tgt: null, data: null, front: null, busy: false, err: '', amt: 100000 };
    root.innerHTML = `<div class="mpt"><div><div class="bx"><h4>Basket</h4><div class="chips" data-k="chips"></div>
      <div style="display:flex;gap:3px;margin-top:5px"><input data-k="add" placeholder="Add: AAPL, THYAO, SPY…" list="mpt-dl-${root.id}" style="flex:1;text-transform:uppercase"><select data-k="mk"><option value="auto">Auto</option><option value="us">US stock</option><option value="bist">BIST</option><option value="etf">ETF (US)</option></select></div><datalist id="mpt-dl-${root.id}"></datalist>
      <div class="seg" style="margin-top:5px" data-k="pre"></div><p class="note" style="margin:4px 0 0">To add: type a code + Enter. The “+” in Equities › HMAP › All US stocks and the stock cards also add here. The basket is shared with the Portfolio page.</p></div>
      <div class="bx"><h4>Risk preference</h4><div class="seg" data-k="risk"></div><div style="margin-top:6px"><span class="mu">Target risk (annual volatility):</span> <b data-k="tv">—</b><input type="range" data-k="tgt" min="0" max="100" value="50" style="width:100%"></div></div>
      <div class="bx"><h4>Settings</h4><div class="seg" data-k="cur"></div><div class="seg" style="margin-top:4px" data-k="yrs"></div><div class="seg" style="margin-top:4px" data-k="cap"></div><div class="seg" style="margin-top:4px" data-k="est" title="Expected-return estimate: past averages are very noisy; shrinkage reduces extreme weights"></div>
      <div style="margin-top:5px"><span class="mu">Amount to invest:</span> <input type="number" data-k="amt" value="${S.amt}" style="width:110px"> <span data-k="curl" class="mu"></span></div></div></div>
      <div><div class="kp" data-k="kp"></div><div class="bx"><h4>Efficient frontier · risk / return</h4><div data-k="chart"></div></div>
      <div class="bx"><h4>Suggested portfolio</h4><div class="tw"><table class="tb"><thead><tr><th>Stock</th><th>Market</th><th class="r">Weight</th><th></th><th class="r">Amount</th><th class="r">Shares (approx.)</th><th class="r">Expected return</th><th class="r">Risk</th><th class="r">Risk share</th></tr></thead><tbody data-k="w"></tbody></table></div></div>
      <div class="bx"><h4>Portfolios by risk profile</h4><div class="tw"><table class="tb"><thead data-k="profh"></thead><tbody data-k="prof"></tbody></table></div></div>
      <div class="bx"><h4>Correlation (weekly returns)</h4><div class="tw" data-k="corr"></div></div>
      <p class="note">Return estimate: past averages are the weakest input and the optimiser magnifies their error (it piles into the asset with the highest estimate). By default each asset’s average is shrunk halfway to the basket average; “equal” looks at risk only and gives the minimum-variance portfolio. Markowitz (1952) mean-variance: the weights with the highest expected return at each level of risk (efficient frontier). Input: weekly adjusted closes (Yahoo Finance; all US exchanges including small companies, BIST) over the chosen period; lira and dollar assets are converted to one currency with USD/TRY. Long only, weights add up to 100%, a cap per stock can be chosen. Expected return = average weekly return × 52; risk = annual standard deviation (correlations shrunk 10% towards zero). Risk-free rate for Sharpe: SOFR in USD, TLREF in lira. Past returns do not guarantee the future; because results are sensitive to estimation error, a cap and a longer period are advisable. Prices refresh every trading day at 23:40. Not investment advice.</p></div></div>`;
    const q = (k) => root.querySelector('[data-k="' + k + '"]');
    const seg = (el, items, cur, fn) => { el.innerHTML = items.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join(''); el.onclick = (e) => { const b = e.target.closest('button'); if (b) fn(b.dataset.v); }; };
    const chips = () => { const b = load(); q('chips').innerHTML = b.length ? b.map((x, i) => `<span class="chip"><b>${esc(x.s)}</b><i>${MKL(x.m)}</i><button data-i="${i}" title="Remove">✕</button></span>`).join('') + ` <button class="chip" data-clear="1" style="cursor:pointer">Clear</button>` : '<span class="mu">The basket is empty. Add stocks or pick a ready basket.</span>'; };
    q('chips').onclick = (e) => { const x = e.target.closest('button'); if (!x) return; if (x.dataset.clear) save([]); else { const b = load(); b.splice(+x.dataset.i, 1); save(b); } };
    seg(q('pre'), PRESETS.map(([l], i) => [i, l]), -1, (i) => save(PRESETS[+i][1].map(([s, m]) => ({ s, m }))));
    const addSym = async (raw) => {
      const s = raw.trim().toUpperCase().replace(/^BIST:|\.IS$/, ''); if (!s) return; let m = q('mk').value;
      if (m === 'auto') { const ix = await index(); m = ix.etf.includes(s) ? 'etf' : ix.bist.includes(s) && !ix.us.includes(s) ? 'bist' : ix.us.includes(s) ? 'us' : ix.bist.includes(s) ? 'bist' : 'us'; }
      const b = load(); if (!b.some((x) => x.s === s && x.m === m)) { b.push({ s, m }); save(b); } q('add').value = '';
    };
    q('add').addEventListener('keydown', (e) => { if (e.key === 'Enter') addSym(q('add').value); });
    q('add').addEventListener('change', () => { if (q('add').value.length >= 2 && /\s/.test(q('add').value) === false) { /* wait for Enter */ } });
    q('add').addEventListener('focus', () => { const dl = root.querySelector('datalist'); if (dl.childElementCount) return; index().then((ix) => { const f = document.createDocumentFragment(); ix.us.concat(ix.bist, ix.etf).forEach((s) => { const o = document.createElement('option'); o.value = s; f.appendChild(o); }); dl.appendChild(f); }); });
    const ctl = () => {
      seg(q('risk'), RISK.map(([k, l]) => [k, l]), S.risk, (v) => { S.risk = v; S.tgt = null; show(); });
      seg(q('cur'), [['USD', 'in USD'], ['TRY', 'in TRY']], S.cur, (v) => { S.cur = v; run(); });
      seg(q('yrs'), [[1, '1 year'], [2, '2 years'], [3, '3 years']], S.years, (v) => { S.years = +v; run(); });
      seg(q('cap'), [[1, 'No cap'], [0.5, 'Per stock ≤ 50%'], [0.4, '≤ 40%'], [0.25, '≤ 25%'], [0.15, '≤ 15%']], S.cap, (v) => { S.cap = +v; run(); });
      seg(q('est'), [['hist', 'Return: past average'], ['js', 'Return: shrunk to the mean (½)'], ['eq', 'Return: equal (risk only)']], S.est, (v) => { S.est = v; run(); });
      q('curl').textContent = S.cur;
    };
    q('tgt').addEventListener('input', () => { S.risk = 'custom'; S.tgt = +q('tgt').value / 100; show(); });
    q('amt').addEventListener('change', () => { S.amt = +q('amt').value || 0; show(); });
    function pick() {
      const F = S.front; if (!F || !F.length) return null; const rf = rfOf(S.cur);
      if (S.risk === 'sharpe') return F.reduce((a, p) => (p.sh || -9) > (a.sh || -9) ? p : a, F[0]);
      const r = S.risk === 'custom' ? S.tgt : (RISK.find((x) => x[0] === S.risk) || [0, 0, 0.5])[2];
      const v = F[0].v + r * (F[F.length - 1].v - F[0].v); return F.reduce((a, p) => Math.abs(p.v - v) < Math.abs(a.v - v) ? p : a, F[0]);
    }
    function show() {
      ctl(); chips(); const D = S.data;
      const kp = q('kp');
      if (S.busy) { kp.innerHTML = '<div style="grid-column:1/-1">Calculating…</div>'; return; }
      if (S.err || !D) { kp.innerHTML = '<div style="grid-column:1/-1">' + esc(S.err || 'Add at least 2 stocks to the basket.') + '</div>'; ['chart', 'w', 'prof', 'corr', 'profh'].forEach((k) => { q(k).innerHTML = ''; }); return; }
      const p = pick(), rf = rfOf(S.cur), F = S.front; if (!p) return;
      q('tv').textContent = pc(p.v);
      q('tgt').value = Math.round((p.v - F[0].v) / Math.max(1e-9, F[F.length - 1].v - F[0].v) * 100);
      const bt = D.R[0].map((_, t) => D.R.reduce((a, r, i) => a + r[t] * p.w[i], 0)); let eq = 1, pk = 1, dd = 0; bt.forEach((x) => { eq *= 1 + x; pk = Math.max(pk, eq); dd = Math.min(dd, eq / pk - 1); });
      kp.innerHTML = [['Expected annual return', pc(p.r), p.r >= 0 ? 'up' : 'dn'], ['Risk (annual volatility)', pc(p.v)], ['Sharpe (rf ' + pc(rf) + ')', nf(p.sh, 2)], ['Max drawdown in the past', pc(dd), 'dn']]
        .map(([l, v, c]) => `<div><span>${l}</span><b class="${c || ''}">${v}</b></div>`).join('') + (D.miss.length ? `<div style="grid-column:1/-1" class="mu">Left out, no price history: ${esc(D.miss.join(', '))}</div>` : '') +
        `<div style="grid-column:1/-1" class="mu">${D.dates[0].split('-').reverse().join('.')} – ${D.dates[D.dates.length - 1].split('-').reverse().join('.')} · ${D.dates.length} weeks · ${D.syms.length} assets · ${S.cur}</div>`;
      // chart: random portfolios, frontier, assets, chosen point
      const el = q('chart'); el.innerHTML = ''; const W = Math.max(420, el.clientWidth || 800), H = 330, m = { l: 52, r: 14, t: 10, b: 32 };
      const n = D.mu.length, cloud = d3.range(600).map(() => { let w = d3.range(n).map(() => -Math.log(Math.random())); const s = d3.sum(w); w = w.map((x) => x / s); return stats(D.mu, D.S, w, rf); });
      const assets = D.mu.map((r, i) => ({ r, v: Math.sqrt(D.S[i][i]), s: D.syms[i].s }));
      const all = cloud.concat(F, assets);
      const x = d3.scaleLinear().domain([0, d3.max(all, (d) => d.v) * 1.05]).range([m.l, W - m.r]), y = d3.scaleLinear().domain(d3.extent(all, (d) => d.r).map((v, i) => v + (i ? 0.05 : -0.05) * Math.abs(v || 1))).nice().range([H - m.b, m.t]);
      const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Efficient frontier');
      const ax = (g, a, t) => g.call(a).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
      ax(svg.append('g').attr('transform', `translate(0,${H - m.b})`), d3.axisBottom(x).ticks(6).tickFormat((v) => nf(v * 100, 0) + '%'));
      ax(svg.append('g').attr('transform', `translate(${m.l},0)`), d3.axisLeft(y).ticks(6).tickFormat((v) => nf(v * 100, 0) + '%'));
      svg.append('text').attr('x', W - m.r).attr('y', H - 4).attr('text-anchor', 'end').attr('fill', '#888').attr('font-size', 10).text('risk (annual volatility)');
      svg.append('text').attr('x', m.l + 4).attr('y', m.t + 8).attr('fill', '#888').attr('font-size', 10).text('expected annual return');
      const shx = d3.extent(cloud, (d) => d.sh || 0), col = d3.scaleSequential(d3.interpolateRdYlGn).domain(shx);
      svg.append('g').selectAll('circle').data(cloud).join('circle').attr('cx', (d) => x(d.v)).attr('cy', (d) => y(d.r)).attr('r', 1.6).attr('fill', (d) => col(d.sh || 0)).attr('opacity', 0.45);
      const best = F.reduce((a, q2) => (q2.sh || -9) > (a.sh || -9) ? q2 : a, F[0]);
      svg.append('line').attr('x1', x(0)).attr('y1', y(rf)).attr('x2', x(x.domain()[1])).attr('y2', y(rf + (best.sh || 0) * x.domain()[1])).attr('stroke', '#555').attr('stroke-dasharray', '4 3');
      svg.append('path').attr('d', d3.line().x((d) => x(d.v)).y((d) => y(d.r))(F)).attr('fill', 'none').attr('stroke', '#ffa028').attr('stroke-width', 2.2);
      const ag = svg.append('g').selectAll('g').data(assets).join('g').attr('transform', (d) => `translate(${x(d.v)},${y(d.r)})`);
      ag.append('circle').attr('r', 3.5).attr('fill', '#3cc8f0'); ag.append('text').attr('x', 5).attr('y', 3).attr('fill', '#9ad').attr('font-size', 10).text((d) => d.s);
      svg.append('path').attr('d', d3.symbol(d3.symbolStar, 160)()).attr('transform', `translate(${x(p.v)},${y(p.r)})`).attr('fill', '#fff').attr('stroke', '#ffa028');
      svg.append('text').attr('x', x(p.v) + 9).attr('y', y(p.r) - 8).attr('fill', '#fff').attr('font-size', 11).text('selected portfolio');
      // weights
      const tot = S.amt || 0, rc = mv(D.S, p.w).map((x2, i) => p.w[i] * x2 / Math.max(1e-12, p.v * p.v));
      q('w').innerHTML = D.syms.map((b, i) => ({ b, w: p.w[i], i })).sort((a, b) => b.w - a.w).map(({ b, w, i }) =>
        `<tr${w < 0.0005 ? ' class="mu"' : ''}><td class="hi">${esc(b.s)}</td><td class="mu">${MKL(b.m)}</td><td class="r">${pc(w)}</td><td><span class="wb" style="width:${Math.round(w * 120)}px"></span></td><td class="r">${nf(tot * w, 0)}</td><td class="r">${w > 0.0005 && D.last[i] ? nf(tot * w / D.last[i], 0) : '—'}</td><td class="r ${D.mu[i] >= 0 ? 'up' : 'dn'}">${pc(D.mu[i])}</td><td class="r">${pc(Math.sqrt(D.S[i][i]))}</td><td class="r">${pc(rc[i])}</td></tr>`).join('');
      // profiles
      const prof = RISK.map(([k, l, r]) => { const o = S.risk; S.risk = k; const x2 = pick(); S.risk = o; return [l, x2]; });
      q('profh').innerHTML = '<tr><th>Profile</th><th class="r">Return</th><th class="r">Risk</th><th class="r">Sharpe</th>' + D.syms.map((b) => `<th class="r">${esc(b.s)}</th>`).join('') + '</tr>';
      q('prof').innerHTML = prof.map(([l, x2]) => `<tr><td>${l}</td><td class="r">${pc(x2.r)}</td><td class="r">${pc(x2.v)}</td><td class="r">${nf(x2.sh, 2)}</td>${x2.w.map((w) => `<td class="r${w < 0.0005 ? ' mu' : ''}">${w < 0.0005 ? '–' : nf(w * 100, 0)}</td>`).join('')}</tr>`).join('');
      // correlation
      const sd = D.S.map((r, i) => Math.sqrt(r[i])), cc = (i, j) => D.S[i][j] / (sd[i] * sd[j]) / (i === j ? 1 : 0.9);
      q('corr').innerHTML = '<table class="tb"><tr><th></th>' + D.syms.map((b) => `<th class="r">${esc(b.s)}</th>`).join('') + '</tr>' + D.syms.map((b, i) => `<tr><td class="hi">${esc(b.s)}</td>` + D.syms.map((_, j) => { const c = cc(i, j); return `<td class="r" style="background:${i === j ? '#222' : c > 0 ? `rgba(220,60,60,${Math.min(0.7, c * 0.7)})` : `rgba(46,200,100,${Math.min(0.7, -c * 0.9)})`}">${nf(c, 2)}</td>`; }).join('') + '</tr>').join('') + '</table>';
    }
    let tok = 0;
    async function run() {
      const b = load(); const my = ++tok;
      if (b.length < 2) { S.data = null; S.err = ''; show(); return; }
      S.busy = true; show();
      const D = await build(b, S.cur, S.years); if (my !== tok) return;
      S.busy = false;
      if (D.err) { S.err = D.err; S.data = null; show(); return; }
      // expected returns: sample means are noisy, so they may be shrunk halfway to the cross-sectional mean (James-Stein style)
      // or set equal (then only risk matters: the frontier collapses to minimum variance)
      const g = d3.mean(D.mu); D.muRaw = D.muRaw || D.mu.slice(); D.mu = D.muRaw.map((m) => (S.est === 'hist' ? m : S.est === 'js' ? 0.5 * m + 0.5 * g : g));
      const cap = Math.max(S.cap, 1 / D.mu.length + 1e-6); S.err = ''; S.data = D; S.front = frontier(D.mu, D.S, cap, rfOf(S.cur)); show();
    }
    document.addEventListener('mpt-basket', run);
    root.__run = run; run();
  }
  // shared with Monte Carlo (mc.js) and Black-Litterman (bl.js)
  window.MPTcore = { load, save, build, frontier, solve, stats, rfOf, series, index, mv, dot, projCap, nf, pc, esc, MKL, RISK, PRESETS,
    css() { if (!document.getElementById('mpt-css')) { const st = document.createElement('style'); st.id = 'mpt-css'; st.textContent = CSS; document.head.appendChild(st); } },
    pick(F, risk, tgt) { if (!F || !F.length) return null; if (risk === 'sharpe') return F.reduce((a, p) => (p.sh || -9) > (a.sh || -9) ? p : a, F[0]);
      const r = risk === 'custom' ? tgt : (RISK.find((x) => x[0] === risk) || [0, 0, 0.5])[2]; const v = F[0].v + r * (F[F.length - 1].v - F[0].v); return F.reduce((a, p) => Math.abs(p.v - v) < Math.abs(a.v - v) ? p : a, F[0]); } };
  window.MPT = {
    mount,
    add(s, m) { const b = load(); if (!b.some((x) => x.s === s && x.m === m)) { b.push({ s, m }); save(b); } },
    has(s, m) { return load().some((x) => x.s === s && x.m === m); },
  };
  // mount lazily when a host becomes visible
  const hosts = () => document.querySelectorAll('[data-mpt]:not([data-mpt-on])');
  const tick = () => hosts().forEach((h) => { if (h.offsetParent !== null) { h.setAttribute('data-mpt-on', '1'); mount(h); } });
  document.addEventListener('click', () => setTimeout(tick, 60)); document.addEventListener('tt-run', tick); document.addEventListener('DOMContentLoaded', () => setTimeout(tick, 800));
})();
