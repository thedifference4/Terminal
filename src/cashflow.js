// Equities › HMAP › Cash flow: free cash flow, cash conversion and debt service from the KAP statements (BIST, trailing
// 12 months, scripts/kapfin.py → fundamentals.py) and TradingView (Nasdaq-100: FCF margin and P/FCF only).
// Score (fundamentals.py cf_score): FCF yield 35%, CFO / net profit 20%, CFO / EBITDA 15%, net debt / EBITDA 15%, interest cover 15%.
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const X = (v, d) => isN(v) ? N(v, d == null ? 1 : d) + '×' : '—';
  const BN = (v, us) => !isN(v) ? '—' : (us ? '$' : '') + (Math.abs(v) >= 1e9 ? N(v / 1e9, 1) + 'bn' : N(v / 1e6, 0) + 'm');
  const rows = (id) => { const d = dash.data(id); return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const med = (a) => { const v = a.filter(isN).sort((x, y) => x - y); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
  const cell = (tr, t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
  const st = { uni: 'b100', color: 'cf_score', sort: 'cf_score', dir: -1 };
  // metric: [label, format, scale for colour (value → −1…+1), better]
  const M = {
    cf_score: ['Cash-flow score', (v) => N(v, 0), (v) => (v - 50) / 35],
    fcf_yield: ['FCF yield', (v) => PC(v), (v) => v / 10],
    cfo_ni: ['Operating cash flow / net profit', (v) => X(v, 2), (v) => (v - 1) / 0.8],
    cash_conv: ['Cash conversion (OCF / EBITDA)', (v) => N(v, 0) + '%', (v) => (v - 70) / 50],
    nd_ebitda: ['Net debt / EBITDA', (v) => X(v), (v) => -(v - 1.5) / 2.5],
    int_cov: ['Interest cover (EBITDA / finance costs)', (v) => X(v), (v) => (v - 3) / 4],
    capex_sales: ['Capital expenditure / sales', (v) => N(v, 1) + '%', (v) => -(v - 6) / 10],
    fcf_m: ['FCF margin', (v) => PC(v), (v) => v / 12],
  };
  const COLOR = (s) => !isN(s) ? '#2a2a2a' : s > 0.6 ? '#0f8a3c' : s >= 0.3 ? '#16723a' : s >= 0.1 ? '#22543a' : s > -0.1 ? '#3a3a3a' : s > -0.3 ? '#5c2a2a' : s > -0.6 ? '#8a2626' : '#c42020';
  function pool() {
    if (st.uni === 'ndx') return rows('fa_ndx').map((r) => Object.assign({ mk: 'us' }, r));
    const r = rows('fa_bist').filter((x) => x.fsrc === 'K' && isN(x.cfo_ttm));
    return (st.uni === 'b100' ? r.filter((x) => +x.in100 === 1) : r).map((x) => Object.assign({ mk: 'bist' }, x));
  }
  const redraw = () => ['cf-ctl', 'cf-k', 'cf-grid', 'cf-head', 'cf-tbl', 'cf-sec'].forEach((n) => window.TTredraw && window.TTredraw(n));
  const btn = (el, t, on, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(!!on)); b.onclick = fn; el.appendChild(b); };
  const lab = (el, t) => { const s = document.createElement('span'); s.className = 'mu'; s.style.margin = '0 4px 0 8px'; s.textContent = t; el.appendChild(s); };

  dash.draw('cf-ctl', (el) => {
    el.replaceChildren(); lab(el, 'Universe:');
    [['b100', 'BIST 100'], ['ball', 'All BIST (KAP)'], ['ndx', 'Nasdaq-100']].forEach(([k, t]) => btn(el, t, st.uni === k, () => { st.uni = k; if (k === 'ndx' && !['cf_score', 'fcf_yield', 'fcf_m'].includes(st.color)) st.color = 'cf_score'; redraw(); }));
    lab(el, 'Colour:');
    Object.entries(M).filter(([k]) => st.uni !== 'ndx' ? k !== 'fcf_m' : ['cf_score', 'fcf_yield', 'fcf_m'].includes(k)).forEach(([k, m]) => btn(el, m[0], st.color === k, () => { st.color = k; redraw(); }));
  });
  dash.draw('cf-k', (el) => {
    const P = pool(), us = st.uni === 'ndx';
    const set = (k, v, c) => { const x = el.querySelector('[data-k="' + k + '"]'); if (x) { x.textContent = v; if (c != null) x.className = 'v ' + c; } };
    const fy = med(P.map((x) => x.fcf_yield)), neg = P.filter((x) => isN(x.fcf_ttm != null ? x.fcf_ttm : x.fcf_m) && (x.fcf_ttm != null ? x.fcf_ttm : x.fcf_m) < 0).length;
    set('fy', PC(fy), fy > 0 ? 'up' : 'dn'); set('fyc', P.length + ' companies · median');
    set('neg', P.length ? N(neg / P.length * 100, 0) + '%' : '—'); set('negc', neg + ' companies with negative free cash flow');
    set('cn', us ? '—' : X(med(P.map((x) => x.cfo_ni)), 2)); set('cnc', us ? 'BIST only (KAP)' : 'median · above 1×: profit turns into cash');
    set('nd', us ? '—' : X(med(P.map((x) => x.nd_ebitda)))); set('ndc', us ? 'BIST only (KAP)' : 'median · negative = net cash');
  });
  dash.draw('cf-grid', (el) => {
    el.replaceChildren(); const P = pool(), m = M[st.color]; const us = st.uni === 'ndx';
    if (!P.length) { el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'No cash-flow data (fundamentals.yml writes it at 07:30).' })); return; }
    P.slice().sort((a, b) => (isN(b[st.color]) ? b[st.color] : -1e9) - (isN(a[st.color]) ? a[st.color] : -1e9)).forEach((x) => {
      const t = document.createElement('div'); t.className = 'ht-tile'; t.style.cursor = 'pointer'; const v = x[st.color];
      t.style.background = isN(v) ? COLOR(Math.max(-1, Math.min(1, m[2](v)))) : '#222';
      t.title = x.symbol + ' · ' + (x.name || '') + '\n' + x.sector + '\nFCF ' + BN(x.fcf_ttm, us) + ' · FCF yield ' + PC(x.fcf_yield) + (us ? '' : ' · OCF/net profit ' + X(x.cfo_ni, 2) + ' · net debt/EBITDA ' + X(x.nd_ebitda)) + '\nClick: stock card';
      const b = document.createElement('b'); b.textContent = x.symbol; const s = document.createElement('span'); s.textContent = isN(v) ? m[1](v) : '—';
      t.append(b, s); t.addEventListener('click', (e) => { e.stopPropagation(); if (window.STcard) window.STcard(x.symbol, x.mk); }); el.appendChild(t);
    });
  });
  const COLS = [['symbol', 'Code'], ['sector', 'Sector'], ['cf_score', 'Score', 'r'], ['cfo_ttm', 'Operating CF', 'r'], ['capex_ttm', 'Capex', 'r'], ['fcf_ttm', 'Free CF', 'r'], ['fcf_yield', 'FCF yield', 'r'],
    ['cfo_ni', 'OCF / net profit', 'r'], ['cash_conv', 'OCF / EBITDA', 'r'], ['capex_sales', 'Capex / sales', 'r'], ['capex_dep', 'Capex / depreciation', 'r'], ['nd_ebitda', 'Net debt / EBITDA', 'r'], ['int_cov', 'Interest cover', 'r'], ['div_fcf', 'Dividend / FCF', 'r'], ['fper', 'Period']];
  const USCOLS = [['symbol', 'Code'], ['sector', 'Sector'], ['cf_score', 'Score', 'r'], ['fcf_yield', 'FCF yield', 'r'], ['fcf_m', 'FCF margin', 'r'], ['p_fcf', 'P / FCF', 'r'], ['net_margin', 'Net margin', 'r'], ['de', 'Debt / equity', 'r']];
  const cols = () => st.uni === 'ndx' ? USCOLS : COLS;
  dash.draw('cf-head', (tr) => {
    tr.replaceChildren(); cols().forEach(([k, t, c]) => { const th = document.createElement('th'); th.textContent = t + (st.sort === k ? (st.dir < 0 ? ' ▼' : ' ▲') : ''); if (c) th.className = c; th.style.cursor = 'pointer';
      th.onclick = () => { if (st.sort === k) st.dir = -st.dir; else { st.sort = k; st.dir = k === 'symbol' || k === 'sector' || k === 'nd_ebitda' || k === 'capex_sales' ? 1 : -1; } redraw(); }; tr.appendChild(th); });
  });
  dash.draw('cf-tbl', (tb) => {
    tb.replaceChildren(); const us = st.uni === 'ndx'; const k = st.sort;
    const P = pool().sort((a, b) => { const A = a[k], B = b[k]; if (typeof A === 'string' || typeof B === 'string') return String(A || '').localeCompare(String(B || ''), 'tr') * st.dir; if (!isN(A)) return 1; if (!isN(B)) return -1; return (A - B) * st.dir; });
    P.forEach((x) => {
      const tr = tb.insertRow();
      cols().forEach(([c]) => {
        const v = x[c]; let t = '—', cls = 'r';
        if (c === 'symbol') { const td = cell(tr, x.symbol, 'hi'); td.style.cursor = 'pointer'; td.title = (x.name || '') + ' · click: stock card'; td.addEventListener('click', (e) => { e.stopPropagation(); if (window.STcard) window.STcard(x.symbol, x.mk); }); return; }
        if (c === 'sector') { cell(tr, String(x.sector || '').slice(0, 24), 'mu'); return; }
        if (c === 'fper') { cell(tr, String(x.fper || '—'), 'mu'); return; }
        if (c === 'cfo_ttm' || c === 'capex_ttm' || c === 'fcf_ttm') { t = BN(v, us); cls += isN(v) && v < 0 ? ' dn' : ''; }
        else if (c === 'cf_score') { const td = cell(tr, N(v, 0), 'r'); td.style.background = isN(v) ? COLOR((v - 50) / 35) : ''; return; }
        else if (c === 'fcf_yield' || c === 'fcf_m' || c === 'net_margin') { t = PC(v); cls += isN(v) ? (v > 0 ? ' up' : v < 0 ? ' dn' : '') : ''; }
        else if (c === 'cfo_ni') { t = X(v, 2); cls += isN(v) ? (v >= 1 ? ' up' : v < 0.5 ? ' dn' : '') : ''; }
        else if (c === 'cash_conv' || c === 'capex_sales' || c === 'div_fcf') t = isN(v) ? N(v, 0) + '%' : '—';
        else if (c === 'nd_ebitda') { t = isN(v) ? (v < 0 ? 'net nakit' : X(v)) : '—'; cls += isN(v) ? (v < 0 ? ' up' : v > 3 ? ' dn' : '') : ''; }
        else if (c === 'int_cov') { t = X(v); cls += isN(v) ? (v < 1.5 ? ' dn' : v > 5 ? ' up' : '') : ''; }
        else t = X(v, c === 'capex_dep' ? 2 : 1);
        cell(tr, t, cls);
      });
    });
  });
  dash.draw('cf-sec', (tb) => {
    tb.replaceChildren(); const P = pool(), us = st.uni === 'ndx';
    Array.from(d3.group(P, (x) => x.sector || 'Miscellaneous'), ([s, v]) => ({ s, n: v.length, sc: med(v.map((x) => x.cf_score)), fy: med(v.map((x) => x.fcf_yield)), cn: med(v.map((x) => x.cfo_ni)), nd: med(v.map((x) => x.nd_ebitda)), cx: med(v.map((x) => x.capex_sales)), neg: v.filter((x) => isN(x.fcf_ttm) && x.fcf_ttm < 0).length }))
      .filter((r) => r.n >= 2).sort((a, b) => (b.sc || 0) - (a.sc || 0)).forEach((r) => {
        const tr = tb.insertRow(); cell(tr, r.s, ''); cell(tr, String(r.n), 'r mu'); const td = cell(tr, N(r.sc, 0), 'r'); td.style.background = isN(r.sc) ? COLOR((r.sc - 50) / 35) : '';
        cell(tr, PC(r.fy), 'r ' + (r.fy > 0 ? 'up' : 'dn')); cell(tr, us ? '—' : X(r.cn, 2), 'r'); cell(tr, us ? '—' : (isN(r.nd) && r.nd < 0 ? 'net nakit' : X(r.nd)), 'r'); cell(tr, us ? '—' : (isN(r.cx) ? N(r.cx, 1) + '%' : '—'), 'r'); cell(tr, us ? '—' : String(r.neg), 'r mu');
      });
  });
})();
