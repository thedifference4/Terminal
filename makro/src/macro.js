// Growth · employment · public finance page (EVDS category 15: national accounts, labour force, central government budget, domestic debt).
(function () {
  const P = window.TTparse;
  ['mc_gdp', 'mc_sec', 'mc_lab', 'mc_fis'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  const isN = (v) => typeof v === 'number' && !isNaN(v);
  const srt = (r) => (r || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  const pc = (a, b) => isN(a) && isN(b) && b !== 0 ? (a / b - 1) * 100 : null;

  // Quarterly expenditure-side growth and contributions (chain-linked volumes; contributions = Δ component ÷ GDP a year earlier)
  dash.calc('mc_q', { inputs: ['mc_gdp', 'mc_sec'], title: 'mc_q', fn: (g, s) => {
    g = srt(g).filter((r) => isN(r.GSYIH20_CY_B1GQ)); const sec = {}; srt(s).forEach((r) => { sec[r.tarih] = r; });
    const base19 = d3.mean(g.filter((r) => r.tarih.startsWith('2019')), (r) => r.GSYIH30_HY_B1GQ);
    return g.map((r, i) => {
      const o = { date: r.tarih, idx: isN(r.GSYIH30_HY_B1GQ) && base19 ? r.GSYIH30_HY_B1GQ / base19 * 100 : null };
      const p1 = g[i - 1]; o.qoq = p1 ? pc(r.GSYIH30_HY_B1GQ, p1.GSYIH30_HY_B1GQ) : null;
      o.ngdp4 = i >= 3 ? d3.sum(g.slice(i - 3, i + 1), (x) => x.GSYIH20_BY_B1GQ) : null; // nominal, thousand TRY, 4 quarters
      const p = g[i - 4]; if (!p) return o;
      const B = p.GSYIH20_CY_B1GQ, d = (f) => (f(r) - f(p)) / B * 100;
      o.yoy = pc(r.GSYIH20_CY_B1GQ, B);
      o.c_hh = d((x) => x.GSYIH20_CY_P311 + x.GSYIH20_CY_P312);
      o.c_gov = d((x) => x.GSYIH20_CY_P32);
      o.c_inv = d((x) => x.GSYIH20_CY_P51G);
      o.c_x = d((x) => x.GSYIH20_CY_P6);
      o.c_m = -d((x) => x.GSYIH20_CY_P7);
      o.c_stk = o.yoy - o.c_hh - o.c_gov - o.c_inv - o.c_x - o.c_m;
      o.hh_yoy = pc(r.GSYIH20_CY_P311, p.GSYIH20_CY_P311); o.inv_yoy = pc(r.GSYIH20_CY_P51G, p.GSYIH20_CY_P51G);
      o.x_yoy = pc(r.GSYIH20_CY_P6, p.GSYIH20_CY_P6); o.m_yoy = pc(r.GSYIH20_CY_P7, p.GSYIH20_CY_P7);
      const S = sec[r.tarih], Sp = sec[p.tarih];
      if (S && Sp) {
        const SB = Sp.GSYIH40_IFC_B1GQ, sd = (ks) => d3.sum(ks, (k) => S['GSYIH40_IFC_' + k] - Sp['GSYIH40_IFC_' + k]) / SB * 100;
        o.s_agr = sd(['A']); o.s_ind = sd(['BTE']); o.s_con = sd(['F']); o.s_srv = sd(['GTI', 'J', 'K', 'L', 'MN', 'RTU']); o.s_pub = sd(['OTQ']); o.s_tax = sd(['D21X31']);
        o.s_res = pc(S.GSYIH40_IFC_B1GQ, SB) - o.s_agr - o.s_ind - o.s_con - o.s_srv - o.s_pub - o.s_tax;
        o.sec = {}; ['A', 'BTE', 'C', 'F', 'GTI', 'J', 'K', 'L', 'MN', 'OTQ', 'RTU', 'B1GQ'].forEach((k) => { o.sec[k] = pc(S['GSYIH40_IFC_' + k], Sp['GSYIH40_IFC_' + k]); });
      }
      return o;
    });
  } });

  dash.calc('mc_m', { inputs: ['mc_lab'], title: 'mc_m', fn: (l) => {
    l = srt(l);
    return l.map((r, i) => ({ date: r.tarih, ur: r.MEA_TOPLAM_TIG08, yur: r.MEA_TOPLAM_08, lfp: r.MEA_TOPLAM_TIG06, er: r.MEA_TOPLAM_TIG07, flfp: r.MEA_KADIN_TIG06, emp: isN(r.MEA_TOPLAM_TIG03) ? r.MEA_TOPLAM_TIG03 / 1000 : null,
      emp_y: i >= 12 && isN(r.MEA_TOPLAM_TIG03) ? r.MEA_TOPLAM_TIG03 - l[i - 12].MEA_TOPLAM_TIG03 : null, cli: r.CLI2_A02, cli_y: r.CLI2_A03 }));
  } });

  // Budget: monthly flows (thousand TRY) → 12-month sums; ratios to GDP at quarter ends where 4-quarter nominal GDP exists
  dash.calc('mc_f', { inputs: ['mc_fis', 'mc_q'], title: 'mc_f', fn: (f, q) => {
    f = srt(f).filter((r) => isN(r.KB_GEN01));
    const gdp = {}; (q || []).forEach((r) => { if (r.ngdp4) gdp[r.date.slice(0, 5) + String(Number(r.date.slice(5, 7)) + 2).padStart(2, '0')] = r.ngdp4; });
    const T = 1e9; // thousand TRY → tn TRY
    const out = f.map((r) => ({ date: r.tarih, rev: r.KB_GEN01 / T, tax: r.KB_GEN02 / T, exp: r.KB_GEN12 / T, int: r.KB_GEN17 / T, bal: r.KB_GEN35 / T, prim: r.KB_GEN34 / T, debt: isN(r.KB_A09) ? r.KB_A09 / T : null }));
    out.forEach((o, i) => {
      o.nonint = o.exp - o.int;
      if (i < 11) return;
      const w = out.slice(i - 11, i + 1), s = (k) => d3.sum(w, (x) => x[k]);
      o.rev12 = s('rev'); o.tax12 = s('tax'); o.exp12 = s('exp'); o.int12 = s('int'); o.bal12 = s('bal'); o.prim12 = s('prim'); o.nonint12 = s('nonint');
      o.int_tax = o.int12 / o.tax12 * 100;
      const p = out[i - 12]; if (p && p.rev12) { o.rev12_y = pc(o.rev12, p.rev12); o.exp12_y = pc(o.exp12, p.exp12); o.int12_y = pc(o.int12, p.int12); }
      const G = gdp[o.date.slice(0, 7)]; if (G) { const g = G / T; o.gdp4 = g; ['rev12', 'exp12', 'int12', 'bal12', 'prim12', 'tax12'].forEach((k) => { o[k + '_g'] = o[k] / g * 100; }); if (o.debt) o.debt_g = o.debt / g * 100; }
    });
    return out;
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const S = (v, d) => { if (v == null || isNaN(v)) return '—'; const z = Math.abs(v) < 0.5 * Math.pow(10, -(d == null ? 1 : d)); return (z ? '' : v > 0 ? '+' : '−') + N(z ? 0 : Math.abs(v), d); };
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const has = (k) => (r) => typeof r[k] === 'number' && !isNaN(r[k]);
  const lastOf = (id, k) => { const r = rows(id).filter(has(k)); return r.length ? r[r.length - 1] : null; };
  const prevOf = (id, k, n) => { const r = rows(id).filter(has(k)); return r.length > n ? r[r.length - 1 - n] : null; };
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone, r.inv); });
  const fail = (el, msg) => { d3.select(el).selectAll('*').remove(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const PD = (s) => TT.parseD(s);
  const QL = (d) => 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) + ' ' + d.getUTCFullYear();
  const QS = (s) => QL(PD(s));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ML = (s) => { const d = PD(s); return MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const line = (name, id, k, color, o) => Object.assign({ name, color, values: rows(id).filter(has(k)).map((r) => ({ x: PD(r.date), y: r[k] })) }, o || {});
  const from = (id, y) => rows(id).filter((r) => r.date >= y);

  // ---- KPIs ----
  kv('mc-k-gdp', () => { const r = lastOf('mc_q', 'yoy'); return r && { text: S(r.yoy, 1) + '% y/y', tone: r.yoy }; });
  kv('mc-k-gdp-c', () => { const r = lastOf('mc_q', 'yoy'); return r && { text: QS(r.date) + ' · q/q sa ' + S(r.qoq, 1) + '%' }; });
  kv('mc-k-ur', () => { const r = lastOf('mc_m', 'ur'); return r && { text: N(r.ur, 1) + '%' }; });
  kv('mc-k-ur-c', () => { const r = lastOf('mc_m', 'ur'), p = prevOf('mc_m', 'ur', 12); return r && p && { text: ML(r.date) + ' · ' + S(r.ur - p.ur, 1) + ' pp y/y', tone: r.ur - p.ur, inv: true }; });
  kv('mc-k-emp', () => { const r = lastOf('mc_m', 'emp'); return r && { text: N(r.emp, 2) + ' mn' }; });
  kv('mc-k-emp-c', () => { const r = lastOf('mc_m', 'emp_y'); return r && { text: S(r.emp_y, 0) + 'k jobs y/y', tone: r.emp_y }; });
  kv('mc-k-bal', () => { const r = lastOf('mc_f', 'bal12'); return r && { text: S(r.bal12, 2) + ' tn', tone: r.bal12 }; });
  kv('mc-k-bal-c', () => { const r = lastOf('mc_f', 'bal12_g'); return r && { text: '12m · ' + S(r.bal12_g, 1) + '% of GDP (' + QS(r.date.slice(0, 5) + String(Number(r.date.slice(5, 7)) - 2).padStart(2, '0') + '-01') + ')' }; });
  kv('mc-k-int', () => { const r = lastOf('mc_f', 'int_tax'); return r && { text: N(r.int_tax, 1) + '%' }; });
  kv('mc-k-int-c', () => { const r = lastOf('mc_f', 'int_tax'), p = prevOf('mc_f', 'int_tax', 12); return r && p && { text: 'interest / tax, 12m · ' + S(r.int_tax - p.int_tax, 1) + ' pp y/y', tone: r.int_tax - p.int_tax, inv: true }; });
  kv('mc-k-cli', () => { const r = lastOf('mc_m', 'cli'); return r && { text: N(r.cli, 2), tone: r.cli - 100 }; });
  kv('mc-k-cli-c', () => { const r = lastOf('mc_m', 'cli'), p = prevOf('mc_m', 'cli', 3); return r && p && { text: ML(r.date) + ' · ' + (r.cli >= p.cli ? 'rising' : 'falling') + ' over 3m' }; });

  // ---- The story so far (generated from the data) ----
  dash.draw('mc-story', (el) => {
    const q = lastOf('mc_q', 'yoy'), m = lastOf('mc_m', 'ur'), f = lastOf('mc_f', 'bal12'), fg = lastOf('mc_f', 'bal12_g'), c = lastOf('mc_m', 'cli');
    el.replaceChildren(); if (!q) return;
    const parts = [['Private consumption', q.c_hh], ['Government', q.c_gov], ['Investment', q.c_inv], ['Exports', q.c_x], ['Imports', q.c_m], ['Stocks & discrepancy', q.c_stk]].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const fmtc = (p) => p[0].toLowerCase() + ' (' + S(p[1], 1) + ' pp)';
    const q4 = prevOf('mc_q', 'yoy', 4), u12 = prevOf('mc_m', 'ur', 12), f12 = prevOf('mc_f', 'bal12', 12), i12 = prevOf('mc_f', 'int_tax', 12), it = lastOf('mc_f', 'int_tax');
    const lines = [
      ['GROWTH', 'Real GDP grew ' + S(q.yoy, 1) + '% y/y in ' + QS(q.date) + (q4 ? ' (a year earlier: ' + S(q4.yoy, 1) + '%)' : '') + ', ' + S(q.qoq, 1) + '% q/q seasonally adjusted. Biggest drivers: ' + parts.slice(0, 2).map(fmtc).join(' and ') + '.'],
      ['SECTORS', q.sec ? 'Industry ' + S(q.sec.BTE, 1) + '%, construction ' + S(q.sec.F, 1) + '%, trade-transport-hospitality ' + S(q.sec.GTI, 1) + '%, agriculture ' + S(q.sec.A, 1) + '% y/y.' : ''],
      ['JOBS', m ? 'Unemployment ' + N(m.ur, 1) + '% in ' + ML(m.date) + (u12 ? ' vs ' + N(u12.ur, 1) + '% a year ago' : '') + '; participation ' + N(m.lfp, 1) + '%, youth unemployment ' + N(m.yur, 1) + '%.' : ''],
      ['BUDGET', f ? '12-month central government balance ' + S(f.bal12, 2) + ' tn TRY' + (f12 ? ' (a year earlier ' + S(f12.bal12, 2) + ' tn)' : '') + (fg ? ', ' + S(fg.bal12_g, 1) + '% of GDP' : '') + '. Interest takes ' + N(it.int_tax, 1) + '% of tax revenue' + (i12 ? ' (' + S(it.int_tax - i12.int_tax, 1) + ' pp y/y)' : '') + '.' : ''],
      ['LEADING', c ? 'Composite leading indicator ' + N(c.cli, 2) + ' (100 = trend) in ' + ML(c.date) + ': ' + (c.cli >= 100 ? 'above' : 'below') + ' trend.' : '']
    ];
    lines.filter((l) => l[1]).forEach(([k, t]) => { const p = document.createElement('p'); p.className = 'story'; const b = document.createElement('b'); b.textContent = k; p.appendChild(b); p.appendChild(document.createTextNode(' ' + t)); el.appendChild(p); });
  });

  // ---- GRW ----
  const EXP = [{ key: 'c_hh', label: 'Private consumption', color: '#3cc8f0' }, { key: 'c_gov', label: 'Government consumption', color: '#c86bff' }, { key: 'c_inv', label: 'Fixed investment', color: '#ffd23c' }, { key: 'c_x', label: 'Exports', color: '#2ee66b' }, { key: 'c_m', label: 'Imports (−)', color: '#ff4545' }, { key: 'c_stk', label: 'Stocks & discrepancy', color: '#6b6b6b' }];
  dash.draw('mc-g-exp', (el) => {
    const q = from('mc_q', '2018').filter(has('yoy')); if (!q.length) return fail(el, 'No GDP data.');
    TT.stack(el, q.map((r) => ({ x: PD(r.date), v: Object.fromEntries(EXP.map((k) => [k.key, r[k.key]])), line: r.yoy })), EXP, { height: 330, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' pp', lineLabel: 'Real GDP, % y/y', lineColor: '#e8e8e8', tipDate: QL, xFmt: QL, pad: 0.25 });
  });
  const SEC = [{ key: 's_agr', label: 'Agriculture', color: '#2ee66b' }, { key: 's_ind', label: 'Industry', color: '#3cc8f0' }, { key: 's_con', label: 'Construction', color: '#ffa028' }, { key: 's_srv', label: 'Market services', color: '#c86bff' }, { key: 's_pub', label: 'Public services, health, education', color: '#ff6b9a' }, { key: 's_tax', label: 'Taxes on products', color: '#a0a0a0' }, { key: 's_res', label: 'Chain-linking residual', color: '#4a4a4a' }];
  dash.draw('mc-g-sec', (el) => {
    const q = from('mc_q', '2018').filter(has('s_agr')); if (!q.length) return fail(el, 'No data.');
    TT.stack(el, q.map((r) => ({ x: PD(r.date), v: Object.fromEntries(SEC.map((k) => [k.key, r[k.key]])), line: r.yoy })), SEC, { height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' pp', lineLabel: 'Real GDP, % y/y', lineColor: '#e8e8e8', tipDate: QL, xFmt: QL, pad: 0.25 });
  });
  dash.draw('mc-g-qoq', (el) => {
    const q = from('mc_q', '2018').filter(has('qoq')); if (!q.length) return fail(el, 'No data.');
    TT.stack(el, q.map((r) => ({ x: PD(r.date), v: { q: r.qoq }, line: null })), [{ key: 'q', label: 'GDP, % q/q (seasonally and calendar adjusted)', color: '#3cc8f0' }], { height: 200, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 2) + '%', tipDate: QL, xFmt: QL, pad: 0.3, signColors: ['#2ee66b', '#ff4545'] });
  });
  dash.draw('mc-g-idx', (el) => {
    TT.chart(el, [line('Real GDP (sa), 2019 = 100', 'mc_q', 'idx', '#ffa028', { width: 2.4, area: true })], { height: 200, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '2019 avg' }] });
  });
  dash.draw('mc-g-dem', (el) => {
    const q = from('mc_q', '2019');
    const s = (name, k, color) => ({ name, color, values: q.filter(has(k)).map((r) => ({ x: PD(r.date), y: r[k] })) });
    TT.chart(el, [s('Private consumption', 'hh_yoy', '#3cc8f0'), s('Fixed investment', 'inv_yoy', '#ffd23c'), s('Exports', 'x_yoy', '#2ee66b'), s('Imports', 'm_yoy', '#ff4545')], { height: 240, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => S(v, 1) + '%', refs: [{ y: 0, label: '' }] });
  });
  dash.draw('mc-g-heat', (tb) => {
    tb.replaceChildren(); const q = rows('mc_q').filter((r) => r.sec).slice(-8); if (!q.length) return;
    const thead = tb.closest('table').tHead; thead.replaceChildren(); const hr = thead.insertRow(); const th0 = document.createElement('th'); th0.textContent = 'Sector, % y/y'; hr.appendChild(th0);
    q.forEach((r) => { const th = document.createElement('th'); th.className = 'r'; th.textContent = QS(r.date); hr.appendChild(th); });
    const names = [['B1GQ', 'GDP'], ['A', 'Agriculture'], ['BTE', 'Industry'], ['C', '  Manufacturing'], ['F', 'Construction'], ['GTI', 'Trade, transport, hospitality'], ['J', 'Information & communication'], ['K', 'Finance & insurance'], ['L', 'Real estate'], ['MN', 'Professional & support'], ['OTQ', 'Public adm., education, health'], ['RTU', 'Other services']];
    const col = d3.scaleLinear().domain([-8, 0, 8]).range(['#b02a2a', '#111', '#1f8a43']).clamp(true);
    names.forEach(([k, lbl]) => {
      const tr = tb.insertRow(); const c0 = tr.insertCell(); c0.textContent = lbl; c0.className = k === 'B1GQ' ? 'am' : lbl.startsWith('  ') ? 'mu' : 'hi';
      q.forEach((r) => { const v = r.sec[k]; const td = tr.insertCell(); td.className = 'r'; td.textContent = S(v, 1); td.style.background = v == null ? '' : col(v); td.style.color = '#f0f0f0'; });
    });
  });
  dash.draw('mc-g-cli', (el) => {
    TT.chart(el, [line('Composite leading indicator (100 = trend)', 'mc_m', 'cli', '#ffa028', { width: 2.2 })], { height: 200, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2), refs: [{ y: 100, label: 'trend' }] });
  });

  // ---- LAB ----
  dash.draw('mc-l-ur', (el) => {
    TT.chart(el, [line('Unemployment rate', 'mc_m', 'ur', '#ff4545', { width: 2.4 }), line('Youth (15–24) unemployment', 'mc_m', 'yur', '#ff8c42', { dash: true })], { height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });
  dash.draw('mc-l-part', (el) => {
    TT.chart(el, [line('Participation rate', 'mc_m', 'lfp', '#3cc8f0', { width: 2.2 }), line('Employment rate', 'mc_m', 'er', '#2ee66b'), line('Female participation', 'mc_m', 'flfp', '#ff6b9a')], { height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });
  dash.draw('mc-l-emp', (el) => {
    const r = rows('mc_m').filter(has('emp_y')); if (!r.length) return fail(el, 'No data.');
    TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { e: x.emp_y }, line: null })), [{ key: 'e', label: 'Employment, change over 12 months (thousand people, sa)', color: '#2ee66b' }], { height: 220, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 0) + 'k', tipDate: (x) => MON[x.getUTCMonth()] + ' ' + x.getUTCFullYear(), pad: 0.2, signColors: ['#2ee66b', '#ff4545'] });
  });
  dash.draw('mc-l-lvl', (el) => {
    TT.chart(el, [line('Employed people (mn, sa)', 'mc_m', 'emp', '#e8e8e8', { width: 2.2, area: true })], { height: 220, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' mn' });
  });
  dash.draw('mc-l-table', (tb) => {
    tb.replaceChildren(); const r = rows('mc_m'); if (r.length < 13) return; const L0 = r[r.length - 1], p1 = r[r.length - 2], p12 = r[r.length - 13];
    [['Unemployment rate, %', 'ur', true], ['Youth unemployment, %', 'yur', true], ['Participation rate, %', 'lfp'], ['Employment rate, %', 'er'], ['Female participation, %', 'flfp'], ['Employed, mn', 'emp'], ['Leading indicator', 'cli']].forEach(([lbl, k, inv]) => {
      const tr = tb.insertRow(); const c = (t, cl) => { const td = tr.insertCell(); td.textContent = t; if (cl) td.className = cl; return td; };
      c(lbl, 'hi'); c(N(L0[k], 2), 'r yl'); tone(c(S(L0[k] - p1[k], 2), 'r'), L0[k] - p1[k], inv); tone(c(S(L0[k] - p12[k], 2), 'r'), L0[k] - p12[k], inv);
    });
    const cap = tb.closest('table').previousElementSibling; if (cap && cap.dataset.cap) cap.textContent = 'Seasonally adjusted · ' + ML(L0.date) + ' · change over 1 and 12 months';
  });

  // ---- FIS ----
  dash.draw('mc-f-flow', (el) => {
    const r = rows('mc_f').filter(has('rev12')); if (!r.length) return fail(el, 'No data.');
    const ks = [{ key: 'nonint', label: 'Non-interest spending (12m)', color: '#c86bff' }, { key: 'int', label: 'Interest (12m)', color: '#ff4545' }];
    TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { nonint: x.nonint12, int: x.int12 }, line: x.rev12 })), ks, { height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn', lineLabel: 'Revenue (12m)', lineColor: '#2ee66b', tipDate: (x) => '12m to ' + MON[x.getUTCMonth()] + ' ' + x.getUTCFullYear(), pad: 0.15 });
  });
  dash.draw('mc-f-gdp', (el) => {
    const r = rows('mc_f').filter(has('bal12_g')); if (!r.length) return fail(el, 'No data.');
    const ks = [{ key: 'prim', label: 'Primary balance', color: '#3cc8f0' }, { key: 'int', label: 'Interest', color: '#ff4545' }];
    TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { prim: x.prim12_g, int: -x.int12_g }, line: x.bal12_g })), ks, { height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 2) + '% of GDP', lineLabel: 'Budget balance', lineColor: '#e8e8e8', tipDate: (x) => '4 quarters to ' + QL(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() - 2, 1))), xFmt: (x) => QL(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() - 2, 1))), pad: 0.25 });
  });
  dash.draw('mc-f-int', (el) => {
    TT.chart(el, [line('Interest ÷ tax revenue (12m)', 'mc_f', 'int_tax', '#ff4545', { width: 2.4, area: true })], { height: 220, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });
  dash.draw('mc-f-grow', (el) => {
    TT.chart(el, [line('Revenue', 'mc_f', 'rev12_y', '#2ee66b', { width: 2.2 }), line('Spending', 'mc_f', 'exp12_y', '#c86bff'), line('Interest', 'mc_f', 'int12_y', '#ff4545', { dash: true })], { height: 220, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => S(v, 1) + '%' });
  });
  dash.draw('mc-f-month', (el) => {
    const r = rows('mc_f').filter(has('bal')).slice(-36); if (!r.length) return fail(el, 'No data.');
    TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { b: x.bal }, line: x.prim })), [{ key: 'b', label: 'Monthly budget balance', color: '#3cc8f0' }], { height: 220, yFmt: (v) => N(v, 1), tipFmt: (v) => S(v, 2) + ' tn', lineLabel: 'Primary balance', lineColor: '#ffd23c', tipDate: (x) => MON[x.getUTCMonth()] + ' ' + x.getUTCFullYear(), pad: 0.2, signColors: ['#2ee66b', '#ff4545'] });
  });
  dash.draw('mc-f-debt', (el) => {
    const r = rows('mc_f').filter(has('debt')); if (!r.length) return fail(el, 'No data.');
    TT.stack(el, r.filter((x, i) => x.debt_g != null || i === r.length - 1).map((x) => ({ x: PD(x.date), v: { d: x.debt }, line: null })), [{ key: 'd', label: 'Domestic debt stock, tn TRY (quarter ends)', color: '#a0a0a0' }], { height: 220, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn', tipDate: (x) => MON[x.getUTCMonth()] + ' ' + x.getUTCFullYear(), pad: 0.25 });
  });
  dash.draw('mc-f-debtg', (el) => {
    TT.chart(el, [line('Domestic debt ÷ GDP (4Q)', 'mc_f', 'debt_g', '#e8e8e8', { width: 2.2, dots: true }), line('Tax revenue ÷ GDP (12m)', 'mc_f', 'tax12_g', '#2ee66b', { dots: true })], { height: 220, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });
})();
