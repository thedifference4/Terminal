// Page 1 additions (EVDS category 30: CBRT balance sheet and market data): daily analytical balance sheet,
// money-market, FX, swap and equity market data, the weekly statement (vaziyet) and the monthly balance sheet.
// Uses the on-demand data layer of page 4 (window.F45); data live in data45/bie_<group>.json.
(function () {
  const { D, S, F, col, near, last, yago, yoy, roll, from, lastN, usd, N, SG, ML, MY, LN, STK, ln, C, PAL, tone, heatBg, isN, z, msg, PD, store, hidden } = window.F45;
  const pre = (g) => { const j = store[g]; if (j.__p != null) return j.__p; const cs = j.c.map((c) => c.replace(/^TP\./, '')); let p = cs[0]; cs.forEach((c) => { while (p && !c.startsWith(p)) p = p.slice(0, -1); }); const k = p.lastIndexOf('.'); j.__p = cs.length > 1 ? (k >= 0 ? p.slice(0, k + 1) : '') : (cs[0].includes('.') ? cs[0].slice(0, cs[0].lastIndexOf('.') + 1) : ''); return j.__p; };
  // series of these groups are addressed by their full code (prefixes differ inside a group)
  const V = (g, code, o) => S(g, code, o);
  const K = (key, label, color) => ({ key, label, color });
  const td = (tr, t, cls) => { const c = tr.insertCell(); c.textContent = t; if (cls) c.className = cls; if (String(t).length > 38) c.title = t; return c; };
  const W = { tipDate: (x) => 'w/e ' + TT.dt(x) }, M = { tipDate: ML, xFmt: MY }, DY = { tipDate: (x) => TT.dt(x) };
  const P = (v) => N(v, 0) + '%', P2 = (v) => N(v, 2) + '%';
  const iso = (d) => d3.utcFormat('%Y-%m-%d')(d);
  const ago = (days) => iso(new Date(Date.now() - days * 864e5));
  // last observation of every month / week of a daily or weekly group: rows over F() with a period key
  const eop = (rows, per) => { const m = new Map(); rows.forEach((r) => { const k = per === 'W' ? d3.utcFormat('%G-%V')(r.x) : r.d.slice(0, 7); m.set(k, r); }); return Array.from(m.values()); };
  const avg = (s, n) => s.map((p, i) => i < n - 1 ? null : { x: p.x, d: p.d, y: d3.mean(s.slice(i - n + 1, i + 1), (q) => q.y) }).filter(Boolean);
  // USD/TRY for a Friday: the CBRT rate used by the weekly feed (from 2025), else the rate implied by reservable FX deposits
  let RM = null;
  const rate = (t) => {
    if (!RM) { RM = new Map(); const d = dash.data('cb_ab'); (d && d.status === 'ok' ? d.data : []).forEach((r) => { if (isN(r.DK_USD_A_YTL)) RM.set(String(r.tarih).slice(0, 10), r.DK_USD_A_YTL); }); }
    const k = iso(t instanceof Date ? t : new Date(+t)); if (RM.has(k)) return RM.get(k);
    const p = near(usd(), +t, 4) || last(usd(), +t); return p ? p.y : null;
  };
  const g = (q, codes) => codes.reduce((a, c) => a + z(q(c)), 0);

  // ---------- KPIs (second row) ----------
  const kv = (id, gs, fn) => D(id, gs, (el) => { const r = fn(); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  kv('c-k-tlref', ['bisttlref'], () => { const p = lastN(V('bisttlref', 'BISTTLREF.ORAN')); return p && { text: N(p.y, 2) + '%' }; });
  kv('c-k-tlref-c', ['bisttlref', 'pyintbnk'], () => { const s = V('bisttlref', 'BISTTLREF.ORAN'), p = lastN(s), q = near(s, +p.x - 30 * 864e5, 5), w = lastN(V('pyintbnk', 'PY.P02.1H')); return p && { text: 'overnight TL reference rate · ' + TT.dt(p.x) + ' · 1m ' + SG(p.y - q.y, 2) + 'pp · 1-week repo ' + N(w && w.y, 2) + '%', tone: p.y - q.y }; });
  kv('c-k-cost', ['apifon'], () => { const p = lastN(V('apifon', 'APIFON4')); return p && { text: N(p.y, 2) + '%' }; });
  kv('c-k-cost-c', ['apifon', 'pyintbnk'], () => { const a = lastN(V('pyintbnk', 'PY.P02.ON')), b = lastN(V('pyintbnk', 'PY.P01.ON')), l = lastN(V('pyintbnk', 'PY.P02.LON')); return a && { text: 'CBRT average funding cost · corridor ' + N(b && b.y, 1) + '–' + N(a.y, 1) + '% · late window ' + N(l && l.y, 1) + '%' }; });
  kv('c-k-fund', ['apifon'], () => { const p = lastN(V('apifon', 'APIFON3')); return p && { text: (p.y >= 0 ? '' : '−') + '₺' + N(Math.abs(p.y) / 1e6, 2) + ' tn' }; });
  kv('c-k-fund-c', ['apifon'], () => { const a = lastN(V('apifon', 'APIFON1.TOP')), b = lastN(V('apifon', 'APIFON2.TOP')); return a && { text: 'CBRT net funding (+ = lends) · funding ' + N(a.y / 1e6, 2) + ' · sterilisation ' + N(b.y / 1e6, 2) + ' tn' }; });
  kv('c-k-gold', ['mbblnch'], () => { const t = lastN(V('mbblnch', pre('mbblnch') + 'BL0021')), n = lastN(V('mbblnch', pre('mbblnch') + 'BL0451')); return t && { text: N((t.y + z(n && n.y)) / 1e6, 0) + ' t' }; });
  kv('c-k-gold-c', ['mbblnch'], () => { const P0 = pre('mbblnch'); const r = F('mbblnch', (q) => isN(q(P0 + 'BL0021')) ? { tot: (q(P0 + 'BL0021') + z(q(P0 + 'BL0451'))) / 1e6, owe: g(q, [P0 + 'BL0891', P0 + 'BL128', P0 + 'BL137', P0 + 'BL0823', P0 + 'BL142', P0 + 'BL1111']) / 1e6 } : null), p = lastN(r);
    return p && { text: 'CBRT gold · ' + TT.dt(p.x) + ' · owed to banks & Treasury ' + N(p.owe, 0) + ' t · own ' + N(p.tot - p.owe, 0) + ' t' }; });
  kv('c-k-swap', ['swaptektarf'], () => { const a = lastN(V('swaptektarf', 'SWAPTEKTAR.TOTALSTOKALIMYONLU')), b = lastN(V('swaptektarf', 'SWAPTEKTAR.TOTALSTOKSATIMYONLU')); return a && { text: SG((a.y - z(b && b.y)) / 1e3, 1) + ' $ bn' }; });
  kv('c-k-swap-c', ['swaptektarf'], () => { const a = lastN(V('swaptektarf', 'SWAPTEKTAR.TOTALSTOKALIMYONLU')), b = lastN(V('swaptektarf', 'SWAPTEKTAR.TOTALSTOKSATIMYONLU')); return a && { text: 'CBRT market swaps, net (+ = CBRT owes FX) · ' + TT.dt(a.x) + ' · buy ' + N(a.y / 1e3, 1) + ' · sell ' + N(z(b && b.y) / 1e3, 1) }; });
  kv('c-k-bist', ['mkbrgn'], () => { const p = lastN(V('mkbrgn', 'MK.F.BILESIK')); return p && { text: N(p.y, 0) }; });
  kv('c-k-bist-c', ['mkbrgn'], () => { const s = V('mkbrgn', 'MK.F.BILESIK'), p = lastN(s), q = near(s, yago(p.x), 6), y0 = s.filter((x) => x.d < p.d.slice(0, 4) + '-01-01').pop(); return p && { text: 'BIST 100 · ' + TT.dt(p.x) + ' · YTD ' + SG((p.y / y0.y - 1) * 100, 1) + '% · 1y ' + SG((p.y / q.y - 1) * 100, 1) + '%', tone: p.y - y0.y }; });

  // ---------- story ----------
  D('c-story', ['bisttlref', 'apifon', 'pyintbnk', 'mbblnch', 'swaptektarf', 'mkbrgn', 'abstc2', 'zorundth', 'tldov'], (el) => {
    const L = [];
    const t = lastN(V('bisttlref', 'BISTTLREF.ORAN')), c = lastN(V('apifon', 'APIFON4')), w = lastN(V('pyintbnk', 'PY.P02.1H')), on = lastN(V('pyintbnk', 'PY.P02.ON')), nf = lastN(V('apifon', 'APIFON3'));
    if (c) L.push(['RATES', 'The CBRT is funding the market at an average ' + N(c.y, 2) + '% against a ' + N(w && w.y, 2) + '% one-week repo rate' + (c.y > (w ? w.y : 0) + 0.5 ? ', i.e. through the overnight window at the top of the corridor (' + N(on && on.y, 1) + '%): policy is tighter than the headline rate.' : '.') + ' Overnight TLREF is ' + N(t && t.y, 2) + '%.']);
    if (nf) L.push(['LIQUIDITY', 'CBRT net funding is ' + (nf.y >= 0 ? '₺' + N(nf.y / 1e6, 2) + ' tn: banks are net borrowers from the central bank.' : '−₺' + N(-nf.y / 1e6, 2) + ' tn: the CBRT is absorbing a TL surplus.')]);
    const P0 = pre('abstc2'); const n6 = V('abstc2', P0 + 'N06'), p = lastN(n6), r = p && rate(p.x), q = p && near(n6, +p.x - 28 * 864e5, 4), rq = q && rate(q.x);
    if (p && r) L.push(['RESERVES', 'Net international reserves (CBRT definition) were $' + N(p.y / r / 1e6, 1) + ' bn on ' + TT.dt(p.x) + (q && rq ? ', ' + SG(p.y / r / 1e6 - q.y / rq / 1e6, 1) + ' bn over four weeks.' : '.')]);
    const G = pre('mbblnch'), gt = lastN(V('mbblnch', G + 'BL0021')), gn = lastN(V('mbblnch', G + 'BL0451'));
    if (gt) L.push(['GOLD', 'The CBRT holds ' + N((gt.y + z(gn && gn.y)) / 1e6, 0) + ' tonnes of gold, but part of it belongs to banks (reserve requirements and gold accounts) and the Treasury.']);
    const a = lastN(V('swaptektarf', 'SWAPTEKTAR.TOTALSTOKALIMYONLU')), b = lastN(V('swaptektarf', 'SWAPTEKTAR.TOTALSTOKSATIMYONLU'));
    if (a) L.push(['SWAPS', 'The CBRT’s market swap book: $' + N(a.y / 1e3, 1) + ' bn borrowed FX (buy-direction) and $' + N(z(b && b.y) / 1e3, 1) + ' bn lent (sell-direction).']);
    const x = V('mkbrgn', 'MK.F.BILESIK'), xp = lastN(x), x0 = x.filter((y) => y.d < xp.d.slice(0, 4) + '-01-01').pop();
    if (xp) L.push(['EQUITIES', 'BIST 100 is at ' + N(xp.y, 0) + ', ' + SG((xp.y / x0.y - 1) * 100, 1) + '% this year in lira terms.']);
    el.replaceChildren(...L.map(([h, t2]) => { const p2 = document.createElement('p'); p2.className = 'story'; const bb = document.createElement('b'); bb.textContent = h; p2.append(bb, ' ' + t2); return p2; }));
  });

  // ---------- ANB · analytical balance sheet (daily) ----------
  const A = (k) => 'AB.' + k;
  const anb = (fn) => eop(F('abanlbil', (q) => isN(q(A('A01'))) ? fn(q) : null), 'M');
  D('c-a-ast', ['abanlbil'], (el) => STK(el, anb((q) => ({ fa: q(A('A02')) / 1e9, tr: z(q(A('A05'))) / 1e9, cb: (z(q(A('A06'))) + z(q(A('A061')))) / 1e9, ot: z(q(A('A07'))) / 1e9, va: z(q(A('A08'))) / 1e9, t: q(A('A01')) / 1e9 })),
    [K('fa', 'Foreign assets', C.gr), K('tr', 'Treasury securities', C.cy), K('cb', 'Credit to banks', C.bl), K('ot', 'Other items', C.pu), K('va', 'Valuation account', C.yl)], Object.assign({ line: 't', lineLabel: 'Total', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, M)));
  D('c-a-lia', ['abanlbil'], (el) => STK(el, anb((q) => ({ ext: z(q(A('A11'))) / 1e9, bfx: z(q(A('A14'))) / 1e9, pfx: z(q(A('A13'))) / 1e9, cic: z(q(A('A17'))) / 1e9, rr: z(q(A('A19'))) / 1e9, fr: z(q(A('A20'))) / 1e9, omo: z(q(A('A24'))) / 1e9, pub: z(q(A('A25'))) / 1e9, oth: (z(q(A('A21'))) + z(q(A('A22')))) / 1e9 })),
    [K('bfx', 'Banks’ FX deposits', C.cy), K('ext', 'External FX liabilities', C.pu), K('pfx', 'Public FX deposits', C.gy), K('cic', 'Currency in circulation', C.rd), K('rr', 'TL required reserves', C.or), K('fr', 'Banks’ free TL deposits', C.pk), K('pub', 'Public TL deposits', C.yl), K('omo', 'Open-market operations (− = CBRT lends)', C.am), K('oth', 'Funds & non-bank deposits', C.dk)],
    Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2) + ' tn TL', height: 300 }, M)));
  D('c-a-fxs', ['abanlbil'], (el) => { const r = F('abanlbil', (q) => isN(q(A('A01'))) && q(A('A01')) > 0 ? { a: q(A('A02')) / q(A('A01')) * 100, l: q(A('A10')) / q(A('A09')) * 100, b: z(q(A('A14'))) / q(A('A09')) * 100 } : null);
    LN(el, [ln('Foreign assets ÷ total assets', C.gr, col(r, 'a'), { width: 2 }), ln('FX liabilities ÷ total liabilities', C.rd, col(r, 'l'), { width: 2 }), ln('… of which banks’ FX deposits', C.cy, col(r, 'b'), { dash: true })], { yFmt: P, tipFmt: (v) => N(v, 1) + '%', height: 280 }); });
  D('c-a-cic', ['abanlbil'], (el) => LN(el, [ln('Currency in circulation', C.rd, from(yoy(V('abanlbil', A('A17'))), '2017-01-01'), { width: 2 }), ln('Reserve money', C.am, from(yoy(V('abanlbil', A('A16'))), '2017-01-01')), ln('Banks’ FX deposits at the CBRT (TL value)', C.cy, from(yoy(V('abanlbil', A('A14'))), '2017-01-01'), { dash: true })], { yFmt: P, tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '' }], height: 280 }));
  const MON = [['A02', 'Foreign assets'], ['A10', 'FX liabilities'], ['A14', '  Banks’ FX deposits'], ['A05', 'Treasury securities'], ['A06', 'Credit to banks'], ['A17', 'Currency in circulation'], ['A19', 'TL required reserves'], ['A20', 'Banks’ free deposits'], ['A24', 'Open-market operations'], ['A25', 'Public TL deposits']];
  D('c-a-mon', ['abanlbil'], (tb) => {
    const j = store.abanlbil; const ds = j.d.filter((d, t) => j.v[j.I[A('A01')]][t] != null).slice(-16);
    const head = tb.closest('table').tHead; head.replaceChildren(); const h = head.insertRow(); const th = (t, c) => { const e = document.createElement('th'); e.textContent = t; if (c) e.className = c; h.appendChild(e); };
    th('Daily change, bn TL'); ds.slice(1).forEach((d) => th(d3.utcFormat('%d %b')(PD(d)), 'r')); th('Level, tn', 'r');
    tb.replaceChildren();
    MON.forEach(([k, l]) => { const i = j.I[A(k)]; const val = (d) => j.v[i][j.d.indexOf(d)]; const tr = tb.insertRow(); const c0 = td(tr, l, l.startsWith('  ') ? 'mu' : 'hi'); c0.dataset.open = 'abanlbil:' + A(k);
      ds.slice(1).forEach((d, n) => { const a = val(d), b = val(ds[n]); const v = isN(a) && isN(b) ? (a - b) / 1e6 : null; const c = td(tr, isN(v) ? SG(v, 0) : '—', 'r'); if (isN(v)) c.style.background = heatBg(v, 150); });
      td(tr, N(val(ds[ds.length - 1]) / 1e9, 2), 'r yl'); });
  });

  // ---------- MKT · market data ----------
  const PY = (k) => 'PY.' + k;
  D('c-m-cor', ['pyintbnk', 'bisttlref', 'onrepofbap', 'apifon'], (el) => { const f0 = '2023-06-01'; const st = { step: true };
    LN(el, [ln('Late liquidity window (lending)', C.rd, V('pyintbnk', PY('P02.LON'), { from: f0 }), Object.assign({ dash: true }, st)), ln('Overnight lending', C.or, V('pyintbnk', PY('P02.ON'), { from: f0 }), st), ln('One-week repo (policy rate)', C.wh, V('pyintbnk', PY('P02.1H'), { from: f0 }), Object.assign({ width: 2.5 }, st)), ln('Overnight borrowing', C.cy, V('pyintbnk', PY('P01.ON'), { from: f0 }), st),
      ln('CBRT average funding cost', C.am, V('apifon', 'APIFON4', { from: f0 }), { width: 2 }), ln('BIST TLREF', C.pk, V('bisttlref', 'BISTTLREF.ORAN', { from: f0 })), ln('BIST overnight repo', C.pu, V('onrepofbap', 'AOFOBAP', { from: f0 }), { dash: true })].map((s) => Object.assign(s, { values: s.values.filter((p) => p.y > 0) })), { yFmt: P, tipFmt: P2, height: 320 }); });
  D('c-m-fund', ['apifon'], (el) => STK(el, F('apifon', (q) => isN(q('APIFON3')) ? { a: z(q('APIFON1.IHA')) / 1e6, k: z(q('APIFON1.KOT.T')) / 1e6, s: -z(q('APIFON2.TOP')) / 1e6, n: q('APIFON3') / 1e6 } : null, ago(550)),
    [K('a', 'One-week repo auctions', C.am), K('k', 'Quotations (overnight, late window, BIST repo)', C.rd), K('s', 'Sterilisation (deposit auctions, quotations, liquidity bills)', C.cy)], Object.assign({ line: 'n', lineLabel: 'Net funding', yFmt: (v) => N(v, 1), tipFmt: (v) => SG(v, 2) + ' tn TL', height: 300, pad: 0.05 }, DY)));
  D('c-m-liq', ['ppibsm'], (el) => LN(el, [ln('Banks’ free deposits at the CBRT', C.pk, V('ppibsm', 'PPIBSM', { from: '2020-01-01', k: 1e-6 }), { width: 2 }), ln('Beginning-of-day total liquidity', C.am, V('ppibsm', 'PPIGBTL', { from: '2020-01-01', k: 1e-6 }))], { yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL', refs: [{ y: 0, label: '' }], height: 280 }));
  D('c-m-rpv', ['onrepofbap', 'rtrnr'], (el) => LN(el, [ln('BIST overnight repo market', C.pu, avg(V('onrepofbap', 'IHBAP', { k: 1e-12, from: '2020-01-01' }), 20), { width: 2 }), ln('Repo between financial institutions', C.am, avg(V('rtrnr', 'RP03.MKR', { k: 1e-9, from: '2020-01-01' }), 20)), ln('Repo with customers', C.cy, avg(V('rtrnr', 'RP01.MYR', { k: 1e-9, from: '2020-01-01' }), 20))], { yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280 }));
  const OM = [['G1', 'Overnight', C.am], ['G214', '2–14 days', C.rd], ['G1530', '15–30 days', C.pu], ['A12', '1–2 months', C.cy], ['A23', '2–3 months', C.gr]];
  D('c-m-omo', ['pyrepo'], (el) => STK(el, F('pyrepo', (q) => Object.fromEntries(OM.map(([k]) => [k, z(q('API.REP.TL.' + k)) / 1e9])), '2015-01-01'), OM.map(([k, l, c]) => K(k, l, c)), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280, pad: 0.1 }, M)));
  D('c-m-fxv', ['tldov'], (el) => LN(el, [ln('Spot', C.am, avg(V('tldov', 'TLDOV05.SPT', { k: 1e-3, from: '2016-01-01' }), 20), { width: 2 }), ln('Swap', C.cy, avg(V('tldov', 'TLDOV05.SWP', { k: 1e-3, from: '2016-01-01' }), 20)), ln('Forward', C.pu, avg(V('tldov', 'TLDOV05.FWD', { k: 1e-3, from: '2016-01-01' }), 20))], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' $ bn/day', height: 280 }));
  const CP = [['TLDOV01', 'Interbank', C.am], ['TLDOV02', 'Domestic customers', C.cy], ['TLDOV03', 'Banks’ foreign HQ & branches', C.gy], ['TLDOV04', 'Non-resident banks & clients', C.rd]];
  D('c-m-fxc', ['tldov'], (el) => { const m = new Map(); F('tldov', (q, d) => { const k = d.slice(0, 7); const o = m.get(k) || { x: PD(k + '-01'), d: k + '-01', n: 0 }; CP.forEach(([c]) => { o[c] = (o[c] || 0) + z(q(c + '.SPT')); }); o.n++; m.set(k, o); return null; }, '2016-01-01');
    const rows = Array.from(m.values()).map((o) => { const t = d3.sum(CP, ([c]) => o[c]); if (!(t > 0)) return null; const r = { x: o.x, d: o.d }; CP.forEach(([c]) => { r[c] = o[c] / t * 100; }); return r; }).filter(Boolean);
    STK(el, rows, CP.map(([c, l, cc]) => K(c, l, cc)), Object.assign({ yFmt: P, tipFmt: (v) => N(v, 1) + '%', height: 280, pad: 0.1 }, M)); });
  D('c-m-swp', ['swaptektarf'], (el) => STK(el, eop(F('swaptektarf', (q) => isN(q('SWAPTEKTAR.TOTALSTOKALIMYONLU')) ? { b: q('SWAPTEKTAR.TOTALSTOKALIMYONLU') / 1e3, s: -z(q('SWAPTEKTAR.TOTALSTOKSATIMYONLU')) / 1e3, n: (q('SWAPTEKTAR.TOTALSTOKALIMYONLU') - z(q('SWAPTEKTAR.TOTALSTOKSATIMYONLU'))) / 1e3 } : null), 'W'),
    [K('b', 'Buy-direction stock: CBRT borrowed FX/gold, owes it back', C.rd), K('s', 'Sell-direction stock: CBRT lent FX/gold, gets it back', C.gr)], Object.assign({ line: 'n', lineLabel: 'Net (+ = CBRT owes FX)', yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2) + ' $ bn', height: 300, pad: 0.05 }, W)));
  const SW = [['SWAPKSTOKUSDTUTAR', 'TL/FX swap market', C.rd], ['BISWAPSTOKUSDTUTAR', 'BIST swap market', C.or], ['SWAPASTOKUSDTUTAR', 'TL/gold swap market', C.yl], ['SWAPPALIMSTOKUSDTUTAR', 'Traditional FX auctions (buy)', C.pu], ['SWAPMSTOKUSDTUTAR', 'FX quantity auctions', C.bl], ['SWAPXALIMSTOKUSDTUTAR', 'Gold auctions (buy)', C.br], ['SWAPDSTOKUSDTUTAR', 'FX/gold swaps', C.te], ['SWAPKPDEPOSTOKUSDTUTAR', 'Swaps turned into deposits', C.gy]];
  D('c-m-swt', ['swaptektarf'], (el) => STK(el, eop(F('swaptektarf', (q) => isN(q('SWAPTEKTAR.TOTALSTOKALIMYONLU')) ? Object.fromEntries(SW.map(([k]) => [k, z(q('SWAPTEKTAR.' + k)) / 1e3])) : null), 'W'), SW.map(([k, l, c]) => K(k, l, c)), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' $ bn', height: 300, pad: 0.05 }, W)));
  D('c-m-fwd', ['tluzvdov'], (el) => LN(el, [ln('Total FX sold forward, settled in TL', C.am, V('tluzvdov', 'TLUZVADDOV.S3', { k: 1e-3 }), { width: 2.5 }), ln('… at the CBRT', C.rd, V('tluzvdov', 'TLUZVADDOV.S2', { k: 1e-3 })), ln('… on BIST VİOP', C.cy, V('tluzvdov', 'TLUZVADDOV.S1', { k: 1e-3 }))], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' $ bn', height: 280 }));
  const BX = [['MK.G.BILESIK', 'BIST 100, total return', C.wh, 2.5], ['MK.F.BILESIK', 'BIST 100, price', C.am, 2], ['MK.F.MALI', 'Financials', C.cy, 1.5], ['MK.F.SINAI', 'Industrials', C.gr, 1.5], ['MK.F.HIZMET', 'Services', C.pk, 1.5], ['MK.F.TEKNOLOJI', 'Technology', C.pu, 1.5]];
  D('c-m-bist', ['mkbrgn'], (el) => { const f0 = '2022-01-03'; LN(el, BX.map(([k, l, c, w]) => { const s = V('mkbrgn', k, { from: f0 }); const b = s[0] && s[0].y; return ln(l, c, s.map((p) => ({ x: p.x, y: p.y / b * 100 })), { width: w }); }), { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0), height: 300 }); });
  D('c-m-bvol', ['mkbrgn'], (el) => LN(el, [ln('BIST daily turnover, 20-day average', C.am, avg(V('mkbrgn', 'MK.ISL.HC', { k: 1e-6, from: '2020-01-01' }), 20), { width: 2 })], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL', height: 240 }));
  // overnight TL deposit auctions (sterilisation): accepted rates
  D('c-m-oni', ['pyintbnk'], (el) => { const f0 = '2023-06-01'; const pos = (s) => s.filter((p) => p.y > 0);
    LN(el, [ln('Highest accepted rate', C.rd, pos(V('pyintbnk', PY('P05.ONI'), { from: f0 })), { dash: true }), ln('Weighted average rate', C.am, pos(V('pyintbnk', PY('P06.ONI'), { from: f0 })), { width: 2.5 }), ln('Lowest accepted rate', C.cy, pos(V('pyintbnk', PY('P04.ONI'), { from: f0 })), { dash: true })], { yFmt: P, tipFmt: P2, height: 280 }); });

  // ---------- WVZ · weekly statement ----------
  const B = (k) => pre('mbblnch') + k, T2 = (k) => pre('abstc2') + k;
  D('c-w-nir', ['abstc2', 'zorundth'], (el) => { const r = F('abstc2', (q, d) => { const u = rate(PD(d)); return u && isN(q(T2('N06'))) ? { nir: q(T2('N06')) / u / 1e6, gr: z(q(T2('N07'))) / u / 1e6, li: -z(q(T2('N08'))) / u / 1e6 } : null; }, '2016-01-01');
    LN(el, [ln('Gross FX reserves', C.wh, col(r, 'gr')), ln('Gross international liabilities (banks’ FX deposits, IMF, other)', C.rd, col(r, 'li')), ln('Net international reserves', C.gr, col(r, 'nir'), { width: 2.5 })], { yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', refs: [{ y: 0, label: '' }], height: 300 }); });
  D('c-w-mb', ['abstc2'], (el) => LN(el, [ln('Monetary base', C.am, V('abstc2', T2('N01'), { k: 1e-9, from: '2016-01-01' }), { width: 2.5 }), ln('Net foreign assets', C.gr, V('abstc2', T2('N05'), { k: 1e-9, from: '2016-01-01' })), ln('Net domestic assets', C.cy, V('abstc2', T2('N15'), { k: 1e-9, from: '2016-01-01' }))], { yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2) + ' tn TL', refs: [{ y: 0, label: '' }], height: 300 }));
  const GOLD = (q) => { const tot = (z(q(B('BL0021'))) + z(q(B('BL0451')))) / 1e6, rr = z(q(B('BL0891'))) / 1e6, bk = (z(q(B('BL128'))) + z(q(B('BL137')))) / 1e6, tr = (z(q(B('BL0823'))) + z(q(B('BL1111')))) / 1e6, fb = z(q(B('BL142'))) / 1e6; return { own: tot - rr - bk - tr - fb, rr, bk, tr, fb, tot }; };
  D('c-w-gold', ['mbblnch'], (el) => STK(el, eop(F('mbblnch', (q) => isN(q(B('BL0021'))) ? GOLD(q) : null, '2016-01-01'), 'M'),
    [K('own', 'CBRT’s own gold', '#d4af37'), K('rr', 'Banks’ reserve requirements held in gold', C.or), K('bk', 'Banks’ other gold deposits', C.br), K('tr', 'Treasury gold', C.cy), K('fb', 'Gold owed to foreign banks', C.rd)], Object.assign({ line: 'tot', lineLabel: 'Gold on the balance sheet', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' t', height: 300 }, M)));
  D('c-w-ast', ['mbblnch'], (el) => STK(el, eop(F('mbblnch', (q) => { if (!isN(q(B('BL055')))) return null; const o = { au: z(q(B('BL001'))), fb: z(q(B('BL004'))) + z(q(B('BL003'))), se: z(q(B('BL009'))), om: z(q(B('BL015'))), cr: z(q(B('BL023'))) + z(q(B('BL028'))), sdr: z(q(B('BL035'))), ls: z(q(B('BL052'))) + z(q(B('BL043'))) }; o.ot = q(B('BL055')) - Object.values(o).reduce((a, b) => a + b, 0); Object.keys(o).forEach((k) => { o[k] /= 1e9; }); return o; }, '2016-01-01'), 'M'),
    [K('au', 'Gold', '#d4af37'), K('fb', 'FX at foreign banks & banknotes', C.gr), K('se', 'TL securities (DİBS)', C.cy), K('om', 'Lending to banks (OMO)', C.am), K('cr', 'Credits (rediscount etc.)', C.bl), K('sdr', 'SDR allocation claim on Treasury', C.pu), K('ls', 'Accumulated & current-year losses', C.rd), K('ot', 'Other', C.dk)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, M)));
  D('c-w-lia', ['mbblnch'], (el) => STK(el, eop(F('mbblnch', (q) => { if (!isN(q(B('BL123')))) return null; const o = { bn: z(q(B('BL056'))), mp: z(q(B('BL057'))), pt: z(q(B('BL065'))), bt: z(q(B('BL068'))), pf: z(q(B('BL081'))), bf: z(q(B('BL084'))), xf: z(q(B('BL097'))), sdr: z(q(B('BL099'))), va: z(q(B('BL108'))) }; o.ot = q(B('BL123')) - Object.values(o).reduce((a, b) => a + b, 0); Object.keys(o).forEach((k) => { o[k] /= 1e9; }); return o; }, '2016-01-01'), 'M'),
    [K('bn', 'Banknotes', C.rd), K('mp', 'Monetary-policy borrowing (OMO, interbank)', C.am), K('bt', 'Banks’ TL deposits (incl. reserves)', C.pk), K('pt', 'Public TL deposits', C.yl), K('bf', 'Banks’ FX & gold deposits (incl. reserves)', C.cy), K('pf', 'Public FX & gold deposits', C.gy), K('xf', 'Foreign banks’ FX & gold', C.pu), K('sdr', 'SDR allocation', C.bl), K('va', 'Revaluation account', C.gr), K('ot', 'Other', C.dk)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, M)));
  D('c-w-fxp', ['mbblnch', 'zorundth'], (el) => { const r = F('mbblnch', (q, d) => { const u = rate(PD(d)); return u && isN(q(B('BL054'))) ? { a: q(B('BL054')) / u / 1e6, l: q(B('BL122')) / u / 1e6, n: (q(B('BL054')) - q(B('BL122'))) / u / 1e6 } : null; }, '2016-01-01');
    LN(el, [ln('FX & gold assets', C.gr, col(r, 'a')), ln('FX & gold liabilities', C.rd, col(r, 'l')), ln('Open FX position', C.am, col(r, 'n'), { width: 2.5 })], { yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1) + ' $ bn', refs: [{ y: 0, label: '' }], height: 280 }); });
  D('c-w-rdk', ['mbblnch'], (el) => LN(el, [ln('Rediscount credits in TL', C.am, V('mbblnch', B('BL025'), { k: 1e-9, from: '2016-01-01' }), { width: 2 }), ln('Rediscount credits in FX (TL value)', C.cy, V('mbblnch', B('BL030'), { k: 1e-9, from: '2016-01-01' }), { width: 2 })], { yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL', height: 260 }));

  // ---------- MBS · monthly balance sheet ----------
  const Mo = (k) => pre('mbblnca') + k + '.A';
  D('c-b-pl', ['mbblnca'], (el) => STK(el, F('mbblnca', (q) => isN(q(Mo('BL055'))) ? { pr: z(q(Mo('BL109'))) / 1e9, ls: -z(q(Mo('BL043'))) / 1e9, acc: -z(q(Mo('BL052'))) / 1e9 } : null),
    [K('pr', 'Profit so far this year', C.gr), K('ls', 'Loss so far this year', C.rd), K('acc', 'Losses carried from previous years', C.br)], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => SG(v, 2) + ' tn TL', height: 280, pad: 0.1 }, M)));
  D('c-b-fxs', ['mbblnca'], (el) => { const r = F('mbblnca', (q) => q(Mo('BL055')) > 0 ? { a: q(Mo('BL054')) / q(Mo('BL055')) * 100, l: q(Mo('BL122')) / q(Mo('BL123')) * 100 } : null);
    LN(el, [ln('FX & gold share of assets', C.gr, col(r, 'a'), { width: 2.5 }), ln('FX & gold share of liabilities', C.rd, col(r, 'l'), { width: 2.5 })], { yFmt: P, tipFmt: (v) => N(v, 1) + '%', height: 280 }); });
  const TOP = [['Assets'], ['BL001', 'Gold'], ['BL004', 'Foreign banks (FX)'], ['BL009', 'TL securities'], ['BL015', 'Monetary-policy claims (TL)'], ['BL023', 'Credits (TL)'], ['BL028', 'Credits (FX)'], ['BL035', 'SDR allocation claim on Treasury'], ['BL044', 'Other assets (TL)'], ['BL043', 'Current-year loss'], ['BL052', 'Losses from previous years'], ['BL055', 'Total assets'],
    ['Liabilities'], ['BL056', 'Banknotes'], ['BL057', 'Monetary-policy borrowing (TL)'], ['BL065', 'Public deposits (TL)'], ['BL068', 'Banks’ deposits (TL)'], ['BL081', 'Public deposits (FX & gold)'], ['BL084', 'Banks’ deposits (FX & gold)'], ['BL097', 'Foreign banks (FX & gold)'], ['BL099', 'SDR allocation'], ['BL108', 'Revaluation account'], ['BL109', 'Current-year profit'], ['BL123', 'Total liabilities']];
  D('c-b-tbl', ['mbblnca'], (tb) => {
    const j = store.mbblnca; const tot = V('mbblnca', Mo('BL055')), p = lastN(tot); if (!p) return; const ds = [p.d, (near(tot, +p.x - 30 * 864e5, 4) || {}).d, (near(tot, yago(p.x), 4) || {}).d];
    const cap = tb.closest('.bd') && tb.closest('.bd').querySelector('[data-cap]'); if (cap) cap.textContent = 'bn TL, ' + ML(p.x) + '. Click an item to open its history.';
    tb.replaceChildren();
    TOP.forEach((r) => { const tr = tb.insertRow(); if (r.length === 1) { const c = td(tr, r[0], 'hi'); c.colSpan = 6; return; }
      const s = V('mbblnca', Mo(r[0])), at = (d) => { const x = s.find((q) => q.d === d); return x ? x.y : null; }; const v = at(ds[0]), m = at(ds[1]), y = at(ds[2]); const t2 = /^Total/.test(r[1]);
      const c0 = td(tr, '  ' + r[1], t2 ? 'hi' : 'mu'); c0.dataset.open = 'mbblnca:' + Mo(r[0]);
      td(tr, N(v / 1e6, 0), 'r' + (t2 ? ' yl' : '')); tone(td(tr, isN(m) ? SG((v - m) / 1e6, 0) : '—', 'r'), isN(m) ? v - m : null); tone(td(tr, isN(y) ? SG((v - y) / 1e6, 0) : '—', 'r'), isN(y) ? v - y : null);
      td(tr, isN(y) && y > 0 && v > 0 ? SG((v / y - 1) * 100, 0) + '%' : '—', 'r mu'); });
  });
})();

// ---------- CBRS: daily net FX position (CBRT swaps and all other swaps netted out, gold price effect removed) ----------
(function () {
  const { need, S, near, last, lastN, N, SG, LN, STK, ln, C, isN, z, msg, PD, store, hidden } = window.F45;
  const P = window.TTparse; dash.loader('cb_fx', { description: '', fn: P.md(null) });
  const rows = (id) => { const d = dash.data(id); return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const OZ = 31.1034768;
  const GL = ['BL0891', 'BL128', 'BL137', 'BL0823', 'BL142', 'BL1111']; // gold owed to banks, the Treasury and foreign banks (grams)
  // one row per business day of the analytical balance sheet, from 2025
  function daily() {
    const fx = rows('cb_fx'), w = rows('cb_w'), irf = rows('cb_irf');
    if (!fx.length || !w.length || !store.abanlbil || !store.swaptektarf || !store.mbblnch) return [];
    const usd = [], au = [];
    fx.slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1).forEach((r) => { if (isN(r.DK_USD_A_YTL)) usd.push({ x: PD(r.tarih), y: r.DK_USD_A_YTL }); if (isN(r.ALTINPIYASA_KAP03)) au.push({ x: PD(r.tarih), y: r.ALTINPIYASA_KAP03 }); });
    const A02 = S('abanlbil', 'AB.A02'), A10 = new Map(S('abanlbil', 'AB.A10').map((p) => [p.d, p.y]));
    const sb = S('swaptektarf', 'SWAPTEKTAR.TOTALSTOKALIMYONLU'), ss = S('swaptektarf', 'SWAPTEKTAR.TOTALSTOKSATIMYONLU');
    const swAt = (t) => { const a = last(sb, t), b = last(ss, t); return a ? (a.y - z(b && b.y)) / 1e3 : null; };
    const j = store.mbblnch; const gi = (k) => j.I[k];
    const own = j.d.map((d, t) => { const tot = z(j.v[gi('BL0021')][t]) + z(j.v[gi('BL0451')][t]); const owe = GL.reduce((a, k) => a + (gi(k) != null ? z(j.v[gi(k)][t]) : 0), 0); return { x: PD(d), y: j.v[gi('BL0021')][t] == null ? null : (tot - owe) / OZ }; }).filter((p) => p.y != null);
    const off = w.filter((r) => !r.nir_est && r.nir != null && r.nir_ab != null).map((r) => ({ x: PD(r.date), r }));
    // swaps outside the CBRT's market book (swap lines with other central banks etc.): IRFCL 2.2 net of the market book at month-end
    const nd = irf.filter((r) => isN(r.fwd)).map((r) => { const d = PD(r.date); const me = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); const s = swAt(+me); return { x: me, y: isN(s) ? r.fwd + s : null }; }).filter((p) => p.y != null);
    const out = [];
    A02.filter((p) => p.d >= '2025-01-01').forEach((p) => {
      const u = last(usd, +p.x), l = A10.get(p.d); if (!u || !isN(l)) return;
      const ab = (p.y - l) / u.y / 1e6, f = last(off, +p.x), n = last(nd, +p.x), sw = swAt(+p.x), o = last(own, +p.x), g = last(au, +p.x);
      out.push({ x: p.x, d: p.d, usd: u.y, ab, sw, nir: f ? f.r.nir + (ab - f.r.nir_ab) : null, nd: n ? n.y : null, oz: o ? o.y : null, au: g ? g.y : null });
    });
    out.forEach((r, i) => {
      r.lvl = isN(r.nir) && isN(r.sw) && isN(r.nd) ? r.nir - r.sw + r.nd : null;
      const q = out[i - 1]; if (!q) return;
      r.gold = isN(r.oz) && isN(r.au) && isN(q.au) ? r.oz * (r.au - q.au) / 1e9 : 0;
      r.dfx = r.ab - q.ab - r.gold; r.dsw = isN(r.sw) && isN(q.sw) ? -(r.sw - q.sw) : 0; r.chg = r.dfx + r.dsw;
    });
    return out;
  }
  const GS = ['abanlbil', 'swaptektarf', 'mbblnch'];
  const ready = () => rows('cb_fx').length && rows('cb_w').length;
  dash.draw('c-r-day', (el) => need('c-r-day', el, GS, () => { if (!ready()) return msg(el, 'No daily FX data yet.'); const r = daily().filter((x) => isN(x.chg)).slice(-30);
    STK(el, r, [{ key: 'dfx', label: 'Balance-sheet FX flows (net foreign assets − FX liabilities), gold price effect removed', color: C.am }, { key: 'dsw', label: 'Change in CBRT market swaps (more swaps = −)', color: C.cy }], { line: 'chg', lineLabel: 'Change in net FX position excl. swaps', yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2) + ' $ bn', height: 300, pad: 0.2, tipDate: (x) => TT.dt(x), xFmt: (x) => d3.utcFormat('%d.%m')(x) }); }));
  dash.draw('c-r-lvl', (el) => need('c-r-lvl', el, GS, () => { if (!ready()) return msg(el, 'No daily FX data yet.'); const r = daily();
    LN(el, [ln('Net FX position excl. all swaps (daily)', C.am, r.filter((x) => isN(x.lvl)).map((x) => ({ x: x.x, y: x.lvl })), { width: 2.5 }), ln('Net international reserves, CBRT definition (daily estimate)', C.gr, r.filter((x) => isN(x.nir)).map((x) => ({ x: x.x, y: x.nir })))], { yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1) + ' $ bn', refs: [{ y: 0, label: '' }], height: 300 }); }));
  dash.draw('c-r-dtb', (tb) => need('c-r-dtb', tb, GS, () => { if (!ready()) return msg(tb, 'No daily FX data yet.');
    const r = daily().filter((x) => isN(x.chg)).slice(-15).reverse(); tb.replaceChildren();
    const td = (tr, t, c) => { const x = tr.insertCell(); x.textContent = t; if (c) x.className = c; return x; };
    const tone = (c, v) => { c.classList.toggle('up', v > 0.05); c.classList.toggle('dn', v < -0.05); return c; };
    r.forEach((x) => { const tr = tb.insertRow(); td(tr, TT.dt(x.x), 'mu'); td(tr, N(x.usd, 4), 'r mu'); tone(td(tr, SG(x.dfx + x.gold, 2), 'r'), x.dfx + x.gold); td(tr, SG(x.gold, 2), 'r mu'); tone(td(tr, SG(x.dsw, 2), 'r'), x.dsw); tone(td(tr, SG(x.chg, 2), 'r yl'), x.chg); td(tr, isN(x.lvl) ? SG(x.lvl, 1) : '—', 'r'); });
    const cap = tb.closest('.bd') && tb.closest('.bd').querySelector('[data-cap]'); const L = r[0]; if (cap && L) cap.textContent = '$ bn. Own gold ≈ ' + N(L.oz * OZ / 1e6, 0) + ' t valued at the Borsa İstanbul close (' + N(L.au, 0) + ' $/oz). Swaps outside the market book are taken from the latest IRFCL month-end and held constant in between.'; }));
})();
