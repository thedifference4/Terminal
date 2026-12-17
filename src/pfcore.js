// O · PORTFOLIO: shared core for RISK, FACT, ACTV, BTST, ETF (src/pf*.js). The holdings are the basket of PORT / MC
// (MPTcore, kept in the browser); this file adds the portfolio's weights (equal, inverse volatility, risk parity,
// minimum variance, maximum Sharpe or the user's own), a benchmark, the Fama-French factors as weekly returns, and the
// statistics, regressions and small charts the tabs share. Data: weekly prices data/pxw/*, factors data/acad/ff/*.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const M = () => window.MPTcore;
  const LOC = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const pc = (v, d) => isN(v) ? nf(v * 100, d == null ? 1 : d) + '%' : '—';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'tt-pf-v1';
  const st = () => { try { return Object.assign({ cur: 'USD', years: 3, wm: 'ms', cap: 0.4, bench: 'SPY', cust: {} }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { cur: 'USD', years: 3, wm: 'ms', cap: 0.4, bench: 'SPY', cust: {} }; } };
  const put = (o) => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(st(), o))); } catch (e) { /* private mode */ } document.dispatchEvent(new Event('pf-state')); };
  const WM = [['ew', 'Eşit'], ['iv', 'Ters oynaklık'], ['rp', 'Risk paritesi'], ['mv', 'En düşük varyans'], ['ms', 'En yüksek Sharpe'], ['cust', 'Kendi ağırlıklarım']];

  // ---------- math ----------
  const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, a.length - 1)); };
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo); };
  const mv = (S, w) => S.map((r) => r.reduce((a, x, j) => a + x * w[j], 0));
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  function randn() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function chol(A) { const n = A.length, L = A.map(() => new Array(n).fill(0)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j]; } return L; }
  function inv(A) { // Gauss-Jordan
    const n = A.length, M2 = A.map((r, i) => r.concat(Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))));
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M2[r][c]) > Math.abs(M2[p][c])) p = r; [M2[c], M2[p]] = [M2[p], M2[c]];
      const d = M2[c][c] || 1e-12; for (let j = 0; j < 2 * n; j++) M2[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M2[r][c]; for (let j = 0; j < 2 * n; j++) M2[r][j] -= f * M2[c][j]; } }
    return M2.map((r) => r.slice(n));
  }
  // OLS with intercept: y ~ a + X b. Returns coefficients (a first), standard errors, t, R², residuals.
  function ols(y, X) {
    const T = y.length, k = X[0].length + 1, Z = X.map((r) => [1].concat(r));
    const ZtZ = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => Z.reduce((s, r) => s + r[i] * r[j], 0)));
    const Zty = Array.from({ length: k }, (_, i) => Z.reduce((s, r, t) => s + r[i] * y[t], 0));
    const Iv = inv(ZtZ), b = Iv.map((r) => dot(r, Zty));
    const fit = Z.map((r) => dot(r, b)), e = y.map((v, t) => v - fit[t]), my = mean(y);
    const sse = e.reduce((s, x) => s + x * x, 0), sst = y.reduce((s, v) => s + (v - my) * (v - my), 0), s2 = sse / Math.max(1, T - k);
    const se = Iv.map((r, i) => Math.sqrt(Math.max(0, r[i] * s2)));
    return { b, se, t: b.map((x, i) => (se[i] ? x / se[i] : null)), r2: sst ? 1 - sse / sst : null, e, s2 };
  }
  // annualised statistics of a weekly return series
  function stats(r, rf) {
    rf = rf || 0; if (!r || r.length < 4) return null;
    let eq = 1, pk = 1, dd = 0, ddStart = 0, ddEnd = 0, pkI = 0; const path = [];
    r.forEach((x, i) => { eq *= 1 + x; path.push(eq); if (eq > pk) { pk = eq; pkI = i; } const d = eq / pk - 1; if (d < dd) { dd = d; ddStart = pkI; ddEnd = i; } });
    const yrs = r.length / 52, cagr = Math.pow(eq, 1 / yrs) - 1, vol = sd(r) * Math.sqrt(52), m = mean(r);
    const dn = Math.sqrt(r.reduce((s, x) => s + Math.min(0, x - rf / 52) ** 2, 0) / r.length) * Math.sqrt(52);
    const s3 = sd(r) || 1, skew = mean(r.map((x) => ((x - m) / s3) ** 3)), kurt = mean(r.map((x) => ((x - m) / s3) ** 4)) - 3;
    return { cagr, vol, sh: vol ? (m * 52 - rf) / vol : null, so: dn ? (m * 52 - rf) / dn : null, dd, calmar: dd ? cagr / -dd : null, skew, kurt, hit: r.filter((x) => x > 0).length / r.length, total: eq - 1, path, ddStart, ddEnd, mAnn: m * 52 };
  }
  const ddSeries = (r) => { let eq = 1, pk = 1; return r.map((x) => { eq *= 1 + x; pk = Math.max(pk, eq); return eq / pk - 1; }); };

  // ---------- weights ----------
  function riskParity(S) {
    const n = S.length; let w = S.map((r, i) => 1 / Math.sqrt(r[i])); let s = w.reduce((a, x) => a + x, 0); w = w.map((x) => x / s);
    for (let it = 0; it < 500; it++) { const m = mv(S, w), v = dot(w, m); const t = w.map((x, i) => x * m[i] / v); let d = 0;
      w = w.map((x, i) => { const nx = x * Math.pow(1 / n / Math.max(1e-12, t[i]), 0.5); d = Math.max(d, Math.abs(nx - x)); return nx; }); s = w.reduce((a, x) => a + x, 0); w = w.map((x) => x / s); if (d < 1e-9) break; }
    return w;
  }
  function weights(D, mode, cap, rf, cust) {
    const n = D.mu.length, m = M();
    if (mode === 'ew') return new Array(n).fill(1 / n);
    if (mode === 'iv') { const w = D.S.map((r, i) => 1 / Math.sqrt(r[i])); const s = w.reduce((a, x) => a + x, 0); return w.map((x) => x / s); }
    if (mode === 'rp') return riskParity(D.S);
    if (mode === 'mv') return m.solve(D.mu, D.S, 0, Math.max(cap, 1 / n + 1e-9));
    if (mode === 'ms') { const F = m.frontier(D.mu, D.S, Math.max(cap, 1 / n + 1e-9), rf); return m.pick(F, 'sharpe').w; }
    if (mode === 'cust') { const w = D.syms.map((b) => Math.max(0, +((cust || {})[b.m + ':' + b.s]) || 0)); const s = w.reduce((a, x) => a + x, 0); return s ? w.map((x) => x / s) : new Array(n).fill(1 / n); }
    return new Array(n).fill(1 / n);
  }

  // ---------- data ----------
  // the basket (with the benchmark appended), weights and the weekly portfolio / benchmark returns
  async function portfolio(o) {
    const m = M(); const s = Object.assign(st(), o || {}); const basket = m.load();
    if (basket.length < 2) return { err: 'Sepette en az 2 varlık olmalı: O · PORTFOLIO › PORT sekmesinden hisse veya ETF ekleyin.' };
    const bm = benchOf(s.bench), withB = basket.concat(basket.some((b) => b.s === bm.s && b.m === bm.m) ? [] : [bm]);
    const D = await m.build(withB, s.cur, s.years); if (D.err) return { err: D.err };
    const bi = D.syms.findIndex((b) => b.s === bm.s && b.m === bm.m), inB = basket.some((b) => b.s === bm.s && b.m === bm.m);
    const keep = D.syms.map((_, i) => i).filter((i) => i !== bi || inB);
    const P = { syms: keep.map((i) => D.syms[i]), mu: keep.map((i) => D.mu[i]), S: keep.map((i) => keep.map((j) => D.S[i][j])), R: keep.map((i) => D.R[i]), dates: D.dates, miss: D.miss, last: keep.map((i) => D.last[i]) };
    const rf = m.rfOf(s.cur);
    const w = weights(P, s.wm, s.cap, rf, s.cust);
    const rp = P.R[0].map((_, t) => P.R.reduce((a, r, i) => a + r[t] * w[i], 0));
    return { ...P, w, rp, rb: bi >= 0 ? D.R[bi] : null, bench: bm, rf, st: s, Sfull: D };
  }
  const benchOf = (b) => { const s = String(b || 'SPY').toUpperCase(); return s === 'XU100' ? { s, m: 'bist' } : { s, m: 'etf' }; };
  const xOf = (D, t) => new Date(D.dates[t + 1] + 'T00:00:00Z'); // return t covers the week dated dates[t+1]

  // Fama-French factors as weekly returns (compounded daily, keyed by the Monday that starts the week)
  const FFSETS = { us5m: ['F-F_Research_Data_5_Factors_2x3_daily', 'F-F_Momentum_Factor_daily', 'ABD · FF5 + momentum'], us3: ['F-F_Research_Data_Factors_daily', null, 'ABD · FF3'],
    dev5m: ['Developed_5_Factors_Daily', 'Developed_Mom_Factor_Daily', 'Gelişmiş piyasalar · FF5 + momentum'], eu5m: ['Europe_5_Factors_Daily', 'Europe_Mom_Factor_Daily', 'Avrupa · FF5 + momentum'] };
  const ffc = new Map();
  function gunzip(buf) { return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then((t) => JSON.parse(t)); }
  const getFF = (f) => ffc.get(f) || ffc.set(f, fetch('data/acad/ff/' + f + '__0.json.gz?v=' + new Date().toISOString().slice(0, 10)).then((r) => { if (!r.ok) throw new Error(f + ' yok'); return r.arrayBuffer(); }).then(gunzip)).get(f);
  async function factors(set) {
    const [a, b, label] = FFSETS[set] || FFSETS.us5m;
    const [A, B] = await Promise.all([getFF(a), b ? getFF(b) : null]);
    const cols = A.c.filter((c) => c !== 'RF').concat(B ? [B.c[0]] : []), wk = new Map();
    const mon = (d) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
    const bmap = B ? new Map(B.d.map((d, i) => [d, B.v[0][i]])) : null; const ri = A.c.indexOf('RF');
    A.d.forEach((d, i) => { if (d < '2015-01-01') return; const k = mon(d); const o = wk.get(k) || { f: cols.map(() => 1), rf: 1 };
      A.c.forEach((c, j) => { if (c === 'RF') return; const jj = cols.indexOf(c); o.f[jj] *= 1 + A.v[j][i] / 100; });
      if (B) { const v = bmap.get(d); if (isN(v)) o.f[cols.length - 1] *= 1 + v / 100; }
      o.rf *= 1 + (ri >= 0 ? A.v[ri][i] : 0) / 100; wk.set(k, o); });
    const out = new Map(); wk.forEach((o, k) => out.set(k, { f: o.f.map((x) => x - 1), rf: o.rf - 1 }));
    return { cols, label, map: out, last: A.d[A.d.length - 1] };
  }
  // long-run factor premiums (annual %, arithmetic mean since 1963) for APT defaults
  async function premiums(set) {
    const [a, b] = FFSETS[set] || FFSETS.us5m; const [A, B] = await Promise.all([getFF(a), b ? getFF(b) : null]);
    const out = {}; A.c.forEach((c, j) => { if (c !== 'RF') out[c] = mean(A.v[j]) * 252 / 100; }); if (B) out[B.c[0]] = mean(B.v[0]) * 252 / 100; return out;
  }

  // ---------- UI ----------
  const CSS = `.pf{font-size:11.5px}.pf .bar{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;border:1px solid var(--ln);background:#0b0b0b;padding:6px 8px;margin:4px 0}
.pf .bar .lb{color:var(--am);font-size:10px;letter-spacing:.05em;text-transform:uppercase;margin-right:4px}.pf .seg{display:inline-flex;flex-wrap:wrap;gap:2px}
.pf .seg button{font:inherit;font-size:10.5px;background:#141414;color:var(--mu);border:1px solid #2a2a2a;padding:3px 7px;cursor:pointer}.pf .seg button[aria-pressed=true]{background:var(--am);color:#000;border-color:var(--am)}
.pf input,.pf select{font:inherit;font-size:11px;background:#000;color:#fff;border:1px solid #3a3a3a;padding:3px 5px}.pf input[type=number]{width:74px}
.pf .chips b{color:var(--am)}.pf .g2{display:grid;grid-template-columns:1fr 1fr;gap:4px}.pf .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}@media(max-width:1100px){.pf .g2,.pf .g3{grid-template-columns:1fr}}
.pf .bx{border:1px solid var(--ln);background:#0b0b0b;padding:6px 8px;margin-bottom:4px}.pf h4{margin:0 0 5px;font-size:10px;color:var(--am);letter-spacing:.06em;text-transform:uppercase}
.pf .kp{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px;margin-bottom:4px}.pf .kp>div{border:1px solid var(--ln);padding:5px 8px;background:#0b0b0b}.pf .kp span{display:block;color:var(--mu);font-size:10px}.pf .kp b{font-size:16px;color:var(--yl)}.pf .kp i{display:block;font-style:normal;color:var(--mu);font-size:10px}
.pf table.tb td.r,.pf table.tb th.r{text-align:right}.pf .fm{display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center}.pf .fm label{color:var(--am);font-size:11px}
.pf .cw{display:flex;flex-wrap:wrap;gap:4px}.pf .cw span{border:1px solid #333;padding:1px 4px;background:#111}.pf .cw input{width:52px}`;
  const css = () => { if (!document.getElementById('pf-css')) { const s = document.createElement('style'); s.id = 'pf-css'; s.textContent = CSS; document.head.appendChild(s); } };
  const seg = (items, cur, attr) => `<span class="seg">${items.map(([v, l]) => `<button data-${attr}="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</span>`;
  // the shared settings bar: basket (read-only), currency, history, weights, cap, benchmark
  function bar(el, opt) {
    opt = opt || {}; const s = st(), b = M().load();
    el.innerHTML = `<div class="bar"><span><span class="lb">Sepet</span><span class="chips">${b.map((x) => `<b>${esc(x.s)}</b>`).join(' · ') || '<span class="mu">boş</span>'}</span> <a href="#" data-pfgo="PORT" class="mu">düzenle (PORT) →</a></span>
      <span><span class="lb">Para birimi</span>${seg([['USD', 'USD'], ['TRY', 'TL']], s.cur, 'pfcur')}</span><span><span class="lb">Geçmiş</span>${seg([[1, '1y'], [2, '2y'], [3, '3y']], s.years, 'pfyrs')}</span>
      ${opt.noW ? '' : `<span><span class="lb">Ağırlık</span>${seg(WM, s.wm, 'pfwm')}</span><span><span class="lb">Üst sınır</span>${seg([[1, 'yok'], [0.4, '%40'], [0.25, '%25']], s.cap, 'pfcap')}</span>`}
      ${opt.noB ? '' : `<span><span class="lb">Gösterge</span><input data-pfb list="pf-bl" value="${esc(s.bench)}" style="width:80px;text-transform:uppercase"><datalist id="pf-bl"><option>SPY</option><option>ACWI</option><option>QQQ</option><option>XU100</option><option>TUR</option><option>AGG</option></datalist></span>`}
      ${s.wm === 'cust' && !opt.noW ? `<div class="cw" style="flex-basis:100%"><span class="lb">Ağırlıklar (göreli)</span>${b.map((x) => `<span>${esc(x.s)} <input type="number" step="1" min="0" data-pfcw="${x.m}:${esc(x.s)}" value="${(s.cust || {})[x.m + ':' + x.s] ?? 10}"></span>`).join('')}</div>` : ''}</div>`;
    el.onclick = (e) => { const t = e.target.closest('button,a'); if (!t) return; const d = t.dataset;
      if (d.pfgo) { e.preventDefault(); window.TTshow && window.TTshow('port', d.pfgo); return; }
      if (d.pfcur) put({ cur: d.pfcur }); else if (d.pfyrs) put({ years: +d.pfyrs }); else if (d.pfwm) put({ wm: d.pfwm }); else if (d.pfcap) put({ cap: +d.pfcap }); };
    el.onchange = (e) => { const t = e.target; if (t.dataset.pfb != null) put({ bench: t.value.trim().toUpperCase() || 'SPY' }); else if (t.dataset.pfcw) { const c = Object.assign({}, st().cust); c[t.dataset.pfcw] = +t.value || 0; put({ cust: c }); } };
  }
  // horizontal bars: rows [{l, v, c?}]
  function hbars(el, rows, fmt, o) {
    o = o || {}; el.innerHTML = ''; if (!rows.length) return; const W = Math.max(280, el.clientWidth || 420), lh = o.lh || 18, H = rows.length * lh + 22, ml = o.ml || 120;
    const ext = d3.extent(rows.map((r) => r.v).concat([0])); const x = d3.scaleLinear().domain(ext[0] === ext[1] ? [0, 1] : ext).nice().range([ml, W - 60]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    rows.forEach((r, i) => { const y = 4 + i * lh; svg.append('text').attr('x', ml - 6).attr('y', y + lh / 2 + 3).attr('text-anchor', 'end').attr('fill', '#bbb').attr('font-size', 10.5).text(r.l);
      svg.append('rect').attr('x', Math.min(x(0), x(r.v))).attr('y', y + 2).attr('width', Math.abs(x(r.v) - x(0))).attr('height', lh - 5).attr('fill', r.c || (r.v >= 0 ? '#ffa028' : '#ff5a5a'));
      svg.append('text').attr('x', Math.max(x(0), x(r.v)) + 4).attr('y', y + lh / 2 + 3).attr('fill', '#ddd').attr('font-size', 10).text(fmt(r.v)); });
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 0).attr('y2', H - 18).attr('stroke', '#555');
  }
  // x-y line chart with numeric x: series [{name, color, pts:[[x,y]], dash}]
  function xy(el, series, o) {
    o = o || {}; el.innerHTML = ''; const W = Math.max(280, el.clientWidth || 420), H = o.height || 240, m = { l: 48, r: 14, t: 18, b: 30 };
    const all = series.flatMap((s) => s.pts); if (!all.length) return;
    const x = d3.scaleLinear().domain(o.xd || d3.extent(all, (p) => p[0])).range([m.l, W - m.r]), y = d3.scaleLinear().domain(o.yd || d3.extent(all, (p) => p[1])).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    const ax = (g) => g.call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
    ax(svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat(o.xf || ((v) => v))));
    ax(svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(o.yf || ((v) => v))));
    if (o.xl) svg.append('text').attr('x', W - m.r).attr('y', H - 3).attr('text-anchor', 'end').attr('fill', '#888').attr('font-size', 10).text(o.xl);
    if (o.yl) svg.append('text').attr('x', m.l + 4).attr('y', 11).attr('fill', '#888').attr('font-size', 10).text(o.yl);
    series.forEach((s, k) => { svg.append('path').attr('d', d3.line().x((p) => x(p[0])).y((p) => y(p[1]))(s.pts)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', s.w || 1.8).attr('stroke-dasharray', s.dash ? '4 3' : null);
      const lp = s.pts[s.pts.length - 1]; if (s.name) svg.append('text').attr('x', Math.min(W - m.r - 4, x(lp[0]))).attr('y', y(lp[1]) - 4 - (k % 2) * 9).attr('text-anchor', 'end').attr('fill', s.color).attr('font-size', 10).text(s.name); });
    (o.dots || []).forEach((d) => { svg.append('circle').attr('cx', x(d[0])).attr('cy', y(d[1])).attr('r', 4).attr('fill', d[3] || '#fff'); if (d[2]) svg.append('text').attr('x', x(d[0]) + 6).attr('y', y(d[1]) - 6).attr('fill', '#fff').attr('font-size', 10.5).text(d[2]); });
  }
  const kp = (items) => `<div class="kp">${items.map(([l, v, c, t]) => `<div><span>${l}</span><b class="${t || ''}">${v}</b>${c ? `<i>${c}</i>` : ''}</div>`).join('')}</div>`;
  const dstr = (d) => d.split('-').reverse().join('.');
  // mount a tab: draws when visible, redraws on state / basket changes
  function tab(name, render) {
    let root = null, busy = false, again = false;
    const go = async () => { if (!root || root.closest('[hidden]')) return; if (busy) { again = true; return; } busy = true; css();
      try { await render(root); } catch (e) { console.error(e); root.innerHTML = `<p class="note">Hata: ${esc(e.message)}</p>`; }
      busy = false; if (again) { again = false; go(); } };
    dash.draw(name, (el) => { const first = root !== el; root = el; if (first || !el.firstChild) go(); });
    ['pf-state', 'mpt-basket'].forEach((ev) => document.addEventListener(ev, () => { if (root && !root.closest('[hidden]')) go(); }));
    return { redo: go };
  }
  window.PFcore = { getFF, st, put, WM, mean, sd, q, mv, dot, randn, chol, inv, ols, stats, ddSeries, riskParity, weights, portfolio, benchOf, xOf, factors, premiums, FFSETS, css, seg, bar, hbars, xy, kp, tab, nf, pc, esc, isN, dstr };
})();
