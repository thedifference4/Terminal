// Page 4, part 2: curated panels for the eight EVDS sub-groups of category 45 (monetary and financial statistics).
(function () {
  const { D, S, F, col, near, last, yago, yoy, roll, ann, from, lastN, usd, usdEnd, N, SG, big, ML, QL, WL, MY, QY, LN, STK, ln, C, PAL, tone, heatBg, isN, ok, z, msg, PD, store } = window.F45;
  const M = { tipDate: ML, xFmt: MY }, Q = { tipDate: QL, xFmt: QY, pad: 0.2 }, W = { tipDate: WL };
  const P = (v) => N(v, 0) + '%', P1 = (v) => N(v, 1) + '%', P2 = (v) => N(v, 2) + '%';
  const yo = (g, code, fr) => from(yoy(S(g, code)), fr);
  const share = (rows, keys, tot) => rows.map((r) => { const o = { x: r.x, d: r.d }; if (!(r[tot] > 0)) return null; keys.forEach((k) => { if (isN(r[k])) o[k] = r[k] / r[tot] * 100; }); return o; }).filter(Boolean);
  const K = (key, label, color) => ({ key, label, color });
  const sumC = (g, codes) => { let s = 0, n = 0; codes.forEach((c) => { const v = g(c); if (isN(v)) { s += v; n++; } }); return n ? s : null; };
  const monthAvg = (s) => { const m = new Map(); s.forEach((p) => { const k = p.d.slice(0, 7); const o = m.get(k) || { s: 0, n: 0 }; o.s += p.y; o.n++; m.set(k, o); }); return Array.from(m, ([k, o]) => ({ x: PD(k + '-01'), d: k + '-01', y: o.s / o.n })); };
  const T0 = '2012-01-01', T5 = '2015-01-01';
  const td = (tr, t, cls, title) => { const c = tr.insertCell(); c.textContent = t; if (cls) c.className = cls; if (title) c.title = title; return c; };

  // ================= MNY · monthly money and banking =================
  D('f-m-m3', ['pbpanal2'], (el) => STK(el, F('pbpanal2', (g) => isN(g('PBD.H17')) ? { cur: g('PBD.H02') / 1e9, tld: g('PBD.H03') / 1e9, fxd: g('PBD.H06') / 1e9, tlt: g('PBD.H10') / 1e9, fxt: g('PBD.H11') / 1e9, oth: (z(g('PBD.H18')) + z(g('PBD.H21')) + z(g('PBD.H22'))) / 1e9, m3: g('PBD.H17') / 1e9 } : null, T0),
    [K('cur', 'Currency in circulation', C.yl), K('tld', 'TL demand deposits', C.am), K('tlt', 'TL time deposits', C.or), K('fxd', 'FX demand deposits', C.cy), K('fxt', 'FX time deposits', C.bl), K('oth', 'Repo, money funds, bank paper', C.pu)],
    Object.assign({ line: 'm3', lineLabel: 'M3', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 320 }, M)));
  D('f-m-gr', ['pbpanal2'], (el) => {
    const tl = F('pbpanal2', (g) => isN(g('PBD.H17')) ? { v: g('PBD.H17') - z(g('PBD.H06')) - z(g('PBD.H11')) } : null);
    LN(el, [ln('M1', C.yl, yo('pbpanal2', 'PBD.H01', T0)), ln('M2', C.cy, yo('pbpanal2', 'PBD.H09', T0)), ln('M3', C.am, yo('pbpanal2', 'PBD.H17', T0), { width: 2.5 }), ln('TL part of M3 (excl. FX deposits)', C.pk, from(yoy(col(tl, 'v')), T0), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }] });
  });
  D('f-m-cnt', ['pbpanal2'], (el) => {
    const r = F('pbpanal2', (g) => isN(g('PBD.G35')) ? { nfa: g('PBD.G01'), gov: g('PBD.G09'), prv: g('PBD.G25'), dc: g('PBD.G08'), oth: g('PBD.G34'), m3: g('PBD.G35') } : null);
    const m3 = col(r, 'm3');
    const out = r.map((p) => { const q = near(m3, yago(p.x)); if (!q || p.d < T5) return null; const b = r.find((x) => x.d === q.d); const c = (k) => (p[k] - b[k]) / b.m3 * 100; return { x: p.x, d: p.d, nfa: c('nfa'), gov: c('gov'), prv: c('prv'), odc: c('dc') - c('gov') - c('prv'), oth: c('oth'), m3: (p.m3 / b.m3 - 1) * 100 }; }).filter(Boolean);
    STK(el, out, [K('prv', 'Credit to the private sector', C.am), K('gov', 'Net credit to central government', C.cy), K('odc', 'Other domestic credit', C.pu), K('nfa', 'Net foreign assets', C.gr), K('oth', 'Other items (net)', C.gy)],
      Object.assign({ line: 'm3', lineLabel: 'M3 growth, % y/y', yFmt: P, tipFmt: (v) => SG(v, 1) + ' pp', height: 320 }, M));
  });
  D('f-m-bs', ['pbtop'], (el) => STK(el, F('pbtop', (g) => {
    if (!isN(g('TOP.T41'))) return null;
    const cb = sumC(g, ['TOP.T01', 'TOP.T02', 'TOP.T03', 'TOP.T06', 'TOP.T07']), bk = sumC(g, ['TOP.T10', 'TOP.T13', 'TOP.T17']), se = z(g('TOP.T14Y')), lo = z(g('TOP.T18')), rr = z(g('TOP.T23'));
    return { cb: cb / 1e9, bk: bk / 1e9, se: se / 1e9, lo: lo / 1e9, rr: rr / 1e9, ot: (g('TOP.T41') - cb - bk - se - lo - rr) / 1e9, tot: g('TOP.T41') / 1e9 };
  }, T0), [K('lo', 'Loans', C.am), K('se', 'Securities', C.cy), K('rr', 'Required reserves', C.pu), K('cb', 'Cash, gold and CBRT accounts', C.yl), K('bk', 'Banks and money markets', C.gr), K('ot', 'Other assets', C.dk)],
    Object.assign({ line: 'tot', lineLabel: 'Total assets', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 320 }, M)));
  D('f-m-ratio', ['pbtop'], (el) => {
    const r = F('pbtop', (g) => ok(g('TOP.T41'), g('TOP.T18'), g('TOP.V01')) ? { ldr: g('TOP.T18') / g('TOP.V01') * 100, eq: g('TOP.V28') / g('TOP.T41') * 100, npl: z(g('TOP.T20')) / (g('TOP.T18') + z(g('TOP.T20'))) * 100, sec: z(g('TOP.T14Y')) / g('TOP.T41') * 100, ext: (z(g('TOP.V11')) + z(g('TOP.V12'))) / g('TOP.T41') * 100 } : null, T0);
    LN(el, [ln('Loans ÷ deposits', C.am, col(r, 'ldr'), { width: 2.5 }), ln('Securities ÷ assets', C.cy, col(r, 'sec')), ln('Foreign borrowing ÷ assets', C.pu, col(r, 'ext')), ln('Equity ÷ assets', C.gr, col(r, 'eq')), ln('NPL ratio', C.rd, col(r, 'npl'))], { yFmt: P, tipFmt: P1, height: 280 });
  });
  D('f-m-types', ['pbtablo2', 'pbtablo3', 'pbtablo7', 'pbtop'], (tb) => {
    const T = [['Deposit banks', 'pbtablo2', 'PB.K40', 'PB.K18', 'PB.S01', 'PB.S28', 'PB.K20'], ['Development & investment banks', 'pbtablo3', 'PB.T40', 'PB.T18', null, 'PB.V28', 'PB.T20'], ['Participation banks', 'pbtablo7', 'PB.BLV34', 'PB.BLV15', 'PB.BLY01', 'PB.BLY23', 'PB.BLV17'], ['Banking sector', 'pbtop', 'TOP.T41', 'TOP.T18', 'TOP.V01', 'TOP.V28', 'TOP.T20']];
    const tot = lastN(S('pbtop', 'TOP.T41'));
    tb.replaceChildren();
    T.forEach(([nm, g, a, l, d, e, n]) => {
      const sa = S(g, a), p = lastN(sa); if (!p) return; const q = near(sa, yago(p.x));
      const at = (c) => { if (!c) return null; const s = S(g, c); const v = s.find((x) => x.d === p.d); return v ? v.y : null; };
      const ago = (c) => { const s = S(g, c); const v = near(s, yago(p.x)); return v ? v.y : null; };
      const L = at(l), Dp = at(d), E = at(e), NP = at(n), L0 = ago(l);
      const tr = tb.insertRow(); const last = g === 'pbtop';
      td(tr, nm + (last ? ' · ' + ML(p.x) : ''), last ? 'hi' : '');
      td(tr, N(p.y / 1e9, 2), 'r' + (last ? ' yl' : '')); td(tr, last ? '100' : N(p.y / tot.y * 100, 1), 'r');
      tone(td(tr, q ? SG((p.y / q.y - 1) * 100, 1) + '%' : '—', 'r'), 0);
      td(tr, N(L / 1e9, 2), 'r'); td(tr, L0 ? SG((L / L0 - 1) * 100, 1) + '%' : '—', 'r');
      td(tr, Dp ? N(Dp / 1e9, 2) : '—', 'r'); td(tr, Dp ? N(L / Dp * 100, 0) + '%' : '—', 'r');
      td(tr, N(E / p.y * 100, 1) + '%', 'r'); td(tr, isN(NP) ? N(NP / (L + NP) * 100, 2) + '%' : '—', 'r');
    });
  });
  D('f-m-dtype', ['kmmbtmv'], (el) => STK(el, F('kmmbtmv', (g) => isN(g('KM.F35')) ? { sv: z(g('KM.F01')) / 1e9, cm: z(g('KM.F04')) / 1e9, ot: (z(g('KM.F07')) + z(g('KM.F16'))) / 1e9, of: z(g('KM.F13')) / 1e9, fx: z(g('KM.F19')) / 1e9, au: z(g('KM.F22')) / 1e9, ib: z(g('KM.F25')) / 1e9, t: g('KM.F35') / 1e9 } : null, T0),
    [K('sv', 'TL savings', C.am), K('cm', 'TL commercial', C.or), K('of', 'TL official', C.yl), K('ot', 'TL other institutions', C.br), K('fx', 'FX deposit accounts', C.cy), K('au', 'Precious metal accounts', '#d4af37'), K('ib', 'Interbank', C.gy)],
    Object.assign({ line: 't', lineLabel: 'Total deposits', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 320 }, M)));
  D('f-m-goldd', ['kmmbtmv', 'kmkbtrmv'], (el) => {
    const kb = new Map(F('kmkbtrmv', (g) => ({ au: z(g('KB.FTR16')), fx: z(g('KB.FTR13')), t: z(g('KB.FTR29')), ib: z(g('KB.FTR19')) })).map((r) => [r.d, r]));
    const r = F('kmmbtmv', (g, d) => { const b = kb.get(d) || { au: 0, fx: 0, t: 0, ib: 0 }; const t = z(g('KM.F35')) - z(g('KM.F25')) + b.t - b.ib; return t > 0 ? { au: (z(g('KM.F22')) + b.au) / t * 100, fx: (z(g('KM.F19')) + b.fx) / t * 100, all: (z(g('KM.F22')) + b.au + z(g('KM.F19')) + b.fx) / t * 100 } : null; }, T0);
    LN(el, [ln('FX + precious metals', C.am, col(r, 'all'), { width: 2.5 }), ln('FX deposit accounts', C.cy, col(r, 'fx')), ln('Precious metal accounts', '#d4af37', col(r, 'au'), { width: 2.5 })], { yFmt: P, tipFmt: P1, height: 280 });
  });
  D('f-m-kkm', ['kkm'], (el) => STK(el, F('kkm', (g) => isN(g('KKM.K1')) ? { h: z(g('KKM.K2')), c: z(g('KKM.K3')), t: g('KKM.K1') } : null),
    [K('h', 'Individuals', C.am), K('c', 'Companies', C.cy)], Object.assign({ line: 't', lineLabel: 'Total', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn', height: 280 }, M)));
  D('f-m-mat', ['kmmbgmv'], (el) => STK(el, share(F('kmmbgmv', (g) => isN(g('KM.G14')) ? { m1: g('KM.G15'), m3: g('KM.G22'), m6: g('KM.G29'), y1: g('KM.G36'), t: g('KM.G14') } : null, T0), ['m1', 'm3', 'm6', 'y1'], 't'),
    [K('m1', 'Up to 1 month', C.rd), K('m3', '1–3 months', C.am), K('m6', '3–6 months', C.cy), K('y1', '1 year and longer', C.gr)], Object.assign({ yFmt: P, tipFmt: P1, height: 280 }, M)));
  D('f-m-hold', ['kmmbkmv', 'zorundth'], (tb) => {
    const R = [['Households, TL', 'KM.E040'], ['Households, FX', 'KM.E050'], ['Households, precious metals', 'KM.E056'], ['Non-financial companies, TL', 'KM.E034'], ['Non-financial companies, FX', 'KM.E052'], ['Companies, precious metals', 'KM.E057'], ['Sole proprietors, TL', 'KM.E038'], ['Non-profits, TL', 'KM.E043'], ['General government', 'KM.E001'], ['Public enterprises', 'KM.E028'], ['Non-residents', 'KM.E058'], ['Total', 'KM.E118']];
    const tot = lastN(S('kmmbkmv', 'KM.E118')); if (!tot) return; const fx = usdEnd(tot.d);
    tb.replaceChildren();
    R.forEach(([nm, c]) => { const s = S('kmmbkmv', c), p = s.find((x) => x.d === tot.d); if (!p) return; const q = near(s, yago(p.x)), q3 = near(s, yago(p.x, 3)); const tr = tb.insertRow(); const t = c === 'KM.E118';
      td(tr, nm + (t ? ' · ' + ML(p.x) : ''), t ? 'hi' : ''); td(tr, N(p.y / 1e9, 2), 'r' + (t ? ' yl' : '')); td(tr, fx ? N(p.y * 1e3 / fx / 1e9, 1) : '—', 'r'); td(tr, N(p.y / tot.y * 100, 1) + '%', 'r');
      td(tr, q ? SG((p.y / q.y - 1) * 100, 0) + '%' : '—', 'r'); td(tr, q3 && fx ? N(q3.y / near(S('kmmbkmv', 'KM.E118'), +q3.x).y * 100, 1) + '%' : '—', 'r mu'); });
  });
  D('f-m-loans', ['krehacbs'], (el) => STK(el, F('krehacbs', (g) => isN(g('KREHACBS.A1')) ? { c: sumC(g, ['KREHACBS.A8', 'KREHACBS.A17', 'KREHACBS.A26']) / 1e9, h: sumC(g, ['KREHACBS.A9', 'KREHACBS.A18', 'KREHACBS.A27']) / 1e9, p: sumC(g, ['KREHACBS.A3', 'KREHACBS.A7', 'KREHACBS.A12', 'KREHACBS.A16', 'KREHACBS.A21', 'KREHACBS.A25']) / 1e9, f: sumC(g, ['KREHACBS.A10', 'KREHACBS.A19', 'KREHACBS.A28']) / 1e9, a: z(g('KREHACBS.A29')) / 1e9 } : null, T0),
    [K('c', 'Non-financial companies', C.am), K('h', 'Households', C.cy), K('p', 'General government and public enterprises', C.pu), K('f', 'Non-bank financial institutions', C.gr), K('a', 'Non-residents', C.gy)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, M)));
  D('f-m-lshare', ['krehacbs', 'kmmbtmv', 'kmkbtrmv'], (el) => {
    const r = F('krehacbs', (g) => isN(g('KREHACBS.A1')) ? { pb: g('KREHACBS.A20') / g('KREHACBS.A1') * 100, dv: g('KREHACBS.A11') / g('KREHACBS.A1') * 100 } : null, T0);
    const k = new Map(F('kmkbtrmv', (g) => ({ v: g('KB.FTR29') })).map((x) => [x.d, x.v]));
    const d = F('kmmbtmv', (g, dd) => isN(g('KM.F35')) && isN(k.get(dd)) ? { v: k.get(dd) / (g('KM.F35') + k.get(dd)) * 100 } : null, T0);
    LN(el, [ln('Participation banks: share of loans', C.am, col(r, 'pb'), { width: 2.5 }), ln('Participation banks: share of deposits & funds', C.cy, col(d, 'v')), ln('Development & investment banks: share of loans', C.pu, col(r, 'dv'))], { yFmt: P, tipFmt: P1, height: 280 });
  });
  D('f-m-ext', ['disyukvd', 'zorundth'], (el) => STK(el, F('disyukvd', (g, d) => {
    const fx = usdEnd(d); if (!fx || !isN(g('DYVD.D26'))) return null; const k = 1e3 / fx / 1e9;
    const st = sumC(g, ['DYVD.D03', 'DYVD.D04', 'DYVD.D07', 'DYVD.D11', 'DYVD.D12', 'DYVD.D15', 'DYVD.D17', 'DYVD.D18', 'DYVD.D20', 'DYVD.D23', 'DYVD.D24']);
    return { dep: (z(g('DYVD.D02')) + z(g('DYVD.D10'))) * k, lo: (z(g('DYVD.D06')) + z(g('DYVD.D14'))) * k, se: z(g('DYVD.D19')) * k, rp: z(g('DYVD.D18')) * k, au: z(g('DYVD.D22')) * k, ot: z(g('DYVD.D17')) * k, st: st * k };
  }, '2016-01-01'), [K('lo', 'Loans', C.am), K('se', 'Bonds issued', C.cy), K('dep', 'Deposits', C.pu), K('rp', 'Repo', C.gr), K('au', 'Precious metal accounts', '#d4af37'), K('ot', 'Other', C.gy)],
    Object.assign({ line: 'st', lineLabel: 'Due within a year (incl. demand)', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 300 }, M)));
  D('f-m-nfa', ['mbdvdy', 'zorundth'], (el) => {
    const r = F('mbdvdy', (g, d) => { const fx = usdEnd(d); if (!fx || !ok(g('MB.DVDY01'), g('MB.DVDY27'))) return null; const k = 1e3 / fx / 1e9; return { a: g('MB.DVDY01') * k, l: g('MB.DVDY27') * k, n: (g('MB.DVDY01') - g('MB.DVDY27')) * k }; }, '2016-01-01');
    LN(el, [ln('Foreign assets', C.gr, col(r, 'a')), ln('Foreign liabilities', C.rd, col(r, 'l')), ln('Net', C.am, col(r, 'n'), { width: 2.5 })], { yFmt: (v) => (v < 0 ? '−$' : '$') + N(Math.abs(v), 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', refs: [{ y: 0, label: '' }], height: 300 });
  });
  D('f-m-sec', ['kmbscz'], (el) => STK(el, F('kmbscz', (g) => isN(g('KM.D36')) ? { b: z(g('KM.D01')) / 1e9, bi: z(g('KM.D04')) / 1e9, e: z(g('KM.D10')) / 1e9, f: z(g('KM.D21')) / 1e9, g: z(g('KM.D25')) / 1e9, o: (z(g('KM.D07')) + z(g('KM.D14')) + z(g('KM.D17')) + z(g('KM.D29')) + z(g('KM.D32'))) / 1e9 } : null, T0),
    [K('b', 'Bonds', C.am), K('bi', 'Bills', C.yl), K('g', 'Lease certificates (sukuk)', C.gr), K('f', 'Investment fund units', C.cy), K('e', 'Shares', C.pu), K('o', 'Other', C.gy)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280 }, M)));
  D('f-m-ist', ['istirakbs'], (tb) => {
    const R = [['Non-financial companies', 2, 15, 28], ['Domestic banks', 3, 16, 29], ['Insurance and pension companies', 5, 18, 31], ['Leasing companies', 7, 20, 33], ['Factoring companies', 8, 21, 34], ['Consumer finance companies', 9, 22, 35], ['Other financial intermediaries', 10, 23, 36], ['Financial auxiliaries', 11, 24, 37], ['Abroad', 12, 25, 38], ['Other', 13, 26, 39], ['Total', 1, 14, 27]];
    const p = lastN(S('istirakbs', 'ISTIRAKBS.A1')); if (!p) return;
    const v = (i) => { const s = S('istirakbs', 'ISTIRAKBS.A' + i); const x = s.find((q) => q.d === p.d); return x ? x.y : null; };
    const y = (i) => { const s = S('istirakbs', 'ISTIRAKBS.A' + i); const x = s.find((q) => q.d === p.d), q = near(s, yago(p.x)); return x && q && q.y ? (x.y / q.y - 1) * 100 : null; };
    tb.replaceChildren();
    R.forEach(([nm, a, b, c]) => { const tr = tb.insertRow(), t = nm === 'Total'; td(tr, nm + (t ? ' · ' + ML(p.x) : ''), t ? 'hi' : ''); [a, b, c].forEach((i) => td(tr, N(v(i) / 1e6, 1), 'r' + (t ? ' yl' : ''))); const s = z(v(a)) + z(v(b)) + z(v(c)); td(tr, N(s / 1e6, 1), 'r yl'); tone(td(tr, isN(y(a)) ? SG(y(a), 0) + '%' : '—', 'r'), 0); });
  });
  D('f-m-mmf', ['ppblik'], (el) => STK(el, F('ppblik', (g) => isN(g('LKF.KSV07')) ? { gs: z(g('LKF.KSV02')) / 1e6, rr: z(g('LKF.KSV06')) / 1e6, mm: z(g('LKF.KSV061')) / 1e6, dp: z(g('LKF.KSV062')) / 1e6, bs: z(g('LKF.KSV063')) / 1e6, ps: z(g('LKF.KSV08')) / 1e6, cb: z(g('LKF.KSV03')) / 1e6, t: g('LKF.KSV07') / 1e6 } : null, '2018-01-01'),
    [K('dp', 'Bank deposits', C.am), K('rr', 'Reverse repo with banks', C.cy), K('mm', 'Money-market lending', C.pu), K('bs', 'Bank paper', C.bl), K('gs', 'Government bills & bonds', C.gr), K('ps', 'Private-sector paper', C.pk), K('cb', 'CBRT', C.yl)],
    Object.assign({ line: 't', lineLabel: 'Fund size', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL', height: 280 }, M)));
  D('f-m-fund', ['pbtablo5'], (el) => STK(el, share(F('pbtablo5', (g) => {
    if (!isN(g('PBD.S42'))) return null;
    const pv = z(g('PBD.S05')) + z(g('PBD.S11')), od = z(g('PBD.S01')) + z(g('PBD.S07')) - pv;
    const o = { pv, od, fx: z(g('PBD.S19')), ext: z(g('PBD.S24')), cg: z(g('PBD.S25')), cb: z(g('PBD.S29')), ib: z(g('PBD.S35')), rp: z(g('PBD.S13')), eq: z(g('PBD.S40')), t: g('PBD.S42') };
    o.ot = o.t - pv - od - o.fx - o.ext - o.cg - o.cb - o.ib - o.rp - o.eq; return o;
  }, T0), ['pv', 'od', 'fx', 'ext', 'cg', 'cb', 'ib', 'rp', 'eq', 'ot'], 't'),
    [K('pv', 'TL deposits: private sector', C.am), K('od', 'TL deposits: public & non-bank financial', C.or), K('fx', 'Residents’ FX deposits', C.cy), K('ext', 'External liabilities', C.rd), K('cg', 'Central government deposits', C.yl), K('cb', 'CBRT funding', C.pu), K('ib', 'Interbank & money funds', C.bl), K('rp', 'Repo', C.te), K('eq', 'Equity', C.gr), K('ot', 'Other', C.dk)],
    Object.assign({ yFmt: P, tipFmt: P1, height: 320 }, M)));

  // ================= WKLY · weekly =================
  const W0 = '2018-01-05';
  D('f-w-gr', ['hpbitablo1', 'kavramsal'], (el) => LN(el, [ln('M1', C.yl, yo('hpbitablo1', 'HPBITABLO1.2', W0)), ln('M2', C.cy, yo('hpbitablo1', 'HPBITABLO1.11', W0)), ln('M3', C.am, yo('hpbitablo1', 'HPBITABLO1.18', W0), { width: 2.5 }), ln('M3 at constant exchange rates', C.pk, yo('kavramsal', 'KAVRAMSAL.ARIM3.INDX', W0), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }] }));
  D('f-w-mom', ['kavramsal'], (el) => LN(el, [ln('M3, 13-week annualised', C.am, from(ann(S('kavramsal', 'KAVRAMSAL.HAMM3.INDX'), 13, 52), '2020-01-01'), { width: 2 }), ln('M3 at constant exchange rates, 13-week annualised', C.pk, from(ann(S('kavramsal', 'KAVRAMSAL.ARIM3.INDX'), 13, 52), '2020-01-01')), ln('M1 at constant exchange rates, 13-week annualised', C.yl, from(ann(S('kavramsal', 'KAVRAMSAL.ARIM1.INDX'), 13, 52), '2020-01-01'), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }] }));
  D('f-w-dol', ['hpbitablo2', 'hpbitablo4'], (el) => {
    const au = new Map(F('hpbitablo4', (g) => ({ v: z(g('HPBITABLO4.7')) + z(g('HPBITABLO4.12')) })).map((r) => [r.d, r.v]));
    const r = F('hpbitablo2', (g, d) => { if (!ok(g('HPBITABLO2.3'), g('HPBITABLO2.6'), g('HPBITABLO2.10'))) return null; const fx = g('HPBITABLO2.10'), tl = g('HPBITABLO2.3') * fx / g('HPBITABLO2.6'), a = au.get(d) || 0;
      return { all: fx / (tl + fx) * 100, xg: (fx - a) / (tl + fx - a) * 100, ind: g('HPBITABLO2.7') / (g('HPBITABLO2.4') + g('HPBITABLO2.7')) * 100, cor: g('HPBITABLO2.8') / (g('HPBITABLO2.5') + g('HPBITABLO2.8')) * 100 }; });
    LN(el, [ln('All residents, incl. gold', C.am, col(r, 'all'), { width: 2.5 }), ln('Excluding precious metals', C.cy, col(r, 'xg')), ln('Individuals', C.pk, col(r, 'ind'), { dash: true }), ln('Companies', C.gr, col(r, 'cor'), { dash: true })], { yFmt: P, tipFmt: P1, height: 280 });
  });
  D('f-w-fxc', ['hpbitablo4'], (el) => STK(el, F('hpbitablo4', (g) => isN(g('HPBITABLO4.2')) ? { u: (z(g('HPBITABLO4.4')) + z(g('HPBITABLO4.9'))) / 1e3, e: (z(g('HPBITABLO4.5')) + z(g('HPBITABLO4.10'))) / 1e3, o: (z(g('HPBITABLO4.6')) + z(g('HPBITABLO4.11'))) / 1e3, a: (z(g('HPBITABLO4.7')) + z(g('HPBITABLO4.12'))) / 1e3, t: g('HPBITABLO4.2') / 1e3 } : null),
    [K('u', 'US dollar', C.gr), K('e', 'Euro', C.cy), K('o', 'Other currencies', C.gy), K('a', 'Precious metals', '#d4af37')], Object.assign({ line: 't', lineLabel: 'Residents’ FX deposits', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 280 }, W)));
  D('f-w-pa', ['hpbitablo5'], (el) => STK(el, F('hpbitablo5', (g) => isN(g('HPBITABLO5.1')) ? { hc: (z(g('HPBITABLO5.3')) + z(g('HPBITABLO5.4')) + z(g('HPBITABLO5.5'))) / 1e3, ha: z(g('HPBITABLO5.6')) / 1e3, cc: (z(g('HPBITABLO5.8')) + z(g('HPBITABLO5.9')) + z(g('HPBITABLO5.10'))) / 1e3, ca: z(g('HPBITABLO5.11')) / 1e3, t: g('HPBITABLO5.1') / 1e3 } : null, d3.utcFormat('%Y-%m-%d')(new Date(Date.now() - 371 * 864e5))),
    [K('hc', 'Individuals: currencies', C.am), K('ha', 'Individuals: precious metals', '#d4af37'), K('cc', 'Companies: currencies', C.cy), K('ca', 'Companies: precious metals', C.br)], Object.assign({ line: 't', lineLabel: 'Total, excluding price effects', yFmt: (v) => N(v, 1), tipFmt: (v) => SG(v, 2) + ' $ bn', height: 280 }, W)));
  D('f-w-tld', ['hpbitablo3'], (el) => STK(el, F('hpbitablo3', (g) => isN(g('HPBITABLO3.1')) ? { i: z(g('HPBITABLO3.3')) / 1e9, c: z(g('HPBITABLO3.6')) / 1e9, o: z(g('HPBITABLO3.9')) / 1e9, n: z(g('HPBITABLO3.12')) / 1e9, f: z(g('HPBITABLO3.15')) / 1e9, b: z(g('HPBITABLO3.18')) / 1e9, nr: (z(g('HPBITABLO3.21')) + z(g('HPBITABLO3.24'))) / 1e9 } : null),
    [K('i', 'Individuals', C.am), K('c', 'Companies', C.cy), K('o', 'Official', C.yl), K('n', 'Non-profits', C.br), K('f', 'Non-bank financial', C.pu), K('b', 'Domestic banks', C.gy), K('nr', 'Non-residents', C.rd)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280 }, W)));
  D('f-w-cl', ['hpbitablo6'], (el) => { const a = (c) => ann(S('hpbitablo6', c), 13, 52);
    LN(el, [ln('Consumer total', C.am, a('HPBITABLO6.2'), { width: 2.5 }), ln('Housing', C.gr, a('HPBITABLO6.3')), ln('Personal (general purpose)', C.pk, a('HPBITABLO6.11')), ln('Personal credit cards', C.pu, a('HPBITABLO6.16')), ln('Commercial, TL', C.cy, a('HPBITABLO6.21'), { width: 2.5 }), ln('SME, TL', C.bl, a('HPBITABLO6.25'), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }], height: 280 }); });
  D('f-w-cst', ['hpbitablo6'], (el) => STK(el, F('hpbitablo6', (g) => isN(g('HPBITABLO6.1')) ? { h: z(g('HPBITABLO6.3')) / 1e9, a: z(g('HPBITABLO6.7')) / 1e9, p: z(g('HPBITABLO6.11')) / 1e9, k: z(g('HPBITABLO6.16')) / 1e9, ct: z(g('HPBITABLO6.21')) / 1e9, cf: z(g('HPBITABLO6.26')) / 1e9, cc: z(g('HPBITABLO6.33')) / 1e9, f: z(g('HPBITABLO6.36')) / 1e9 } : null),
    [K('h', 'Housing', C.gr), K('a', 'Auto', C.te), K('p', 'Personal', C.pk), K('k', 'Personal cards', C.pu), K('ct', 'Commercial TL', C.am), K('cf', 'Commercial FX (TL value)', C.cy), K('cc', 'Corporate cards', C.yl), K('f', 'Financial institutions', C.gy)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, W)));
  D('f-w-npl', ['hpbitablo6'], (el) => { const r = F('hpbitablo6', (g) => { const q = (a, b) => isN(g(a)) && isN(g(b)) ? g(a) / (g(a) + g(b)) * 100 : null; return { con: q('HPBITABLO6.50', 'HPBITABLO6.2'), gp: q('HPBITABLO6.53', 'HPBITABLO6.11'), crd: q('HPBITABLO6.54', 'HPBITABLO6.16'), com: q('HPBITABLO6.55', 'HPBITABLO6.19'), hou: q('HPBITABLO6.51', 'HPBITABLO6.3') }; });
    LN(el, [ln('Credit cards', C.pu, col(r, 'crd'), { width: 2.5 }), ln('Personal loans', C.pk, col(r, 'gp')), ln('All consumer', C.am, col(r, 'con'), { width: 2.5 }), ln('Commercial', C.cy, col(r, 'com')), ln('Housing', C.gr, col(r, 'hou'), { dash: true })], { yFmt: P1, tipFmt: P2, height: 280 }); });
  D('f-w-fc', ['hpbitablo7'], (el) => STK(el, F('hpbitablo7', (g) => isN(g('HPBITABLO7.0')) ? { a: z(g('HPBITABLO7.6')) / 1e6, p: z(g('HPBITABLO7.10')) / 1e6, h: z(g('HPBITABLO7.2')) / 1e6, ct: z(g('HPBITABLO7.15')) / 1e6, cf: z(g('HPBITABLO7.16')) / 1e6, t: g('HPBITABLO7.0') / 1e6 } : null),
    [K('ct', 'Commercial TL', C.am), K('cf', 'Commercial FX', C.cy), K('a', 'Auto', C.te), K('p', 'Personal', C.pk), K('h', 'Housing', C.gr)], Object.assign({ line: 't', lineLabel: 'Total', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL', height: 260 }, W)));
  D('f-w-ob', ['hpbitablo8'], (el) => STK(el, F('hpbitablo8', (g) => isN(g('HPBITABLO8.1')) ? { r: z(g('HPBITABLO8.2')) / 1e9, rb: z(g('HPBITABLO8.9')) / 1e9, n: z(g('HPBITABLO8.12')) / 1e9, nb: z(g('HPBITABLO8.15')) / 1e9, l: z(g('HPBITABLO8.18')) / 1e9 } : null),
    [K('rb', 'Deposits of Turkish banks', C.am), K('r', 'Deposits of Turkish residents', C.yl), K('n', 'Deposits of non-residents', C.cy), K('nb', 'Deposits of foreign banks', C.bl)], Object.assign({ line: 'l', lineLabel: 'Loans', yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL', height: 260 }, W)));

  // ================= SEC · securities =================
  D('f-s-nr', ['mknethar'], (el) => STK(el, F('mknethar', (g) => isN(g('MKNETHAR.M13')) ? { e: z(g('MKNETHAR.M1')) / 1e3, b: z(g('MKNETHAR.M2')) / 1e3, o: z(g('MKNETHAR.M6')) / 1e3, ge: z(g('MKNETHAR.M16')) / 1e3, ce: z(g('MKNETHAR.M17')) / 1e3, be: z(g('MKNETHAR.M18')) / 1e3, fe: z(g('MKNETHAR.M19')) / 1e3, t: g('MKNETHAR.M13') / 1e3 } : null),
    [K('e', 'Shares (Borsa İstanbul)', C.am), K('b', 'Government bonds (GDDS)', C.cy), K('o', 'Private TL bonds', C.yl), K('ge', 'Government Eurobonds', C.pu), K('be', 'Bank Eurobonds', C.bl), K('ce', 'Corporate Eurobonds', C.pk), K('fe', 'Other financial Eurobonds', C.gy)],
    Object.assign({ line: 't', lineLabel: 'Total', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 320, pad: 0.05 }, W)));
  D('f-s-flow', ['mknethar'], (el) => STK(el, F('mknethar', (g) => isN(g('MKNETHAR.M20')) ? { e: z(g('MKNETHAR.M7')), b: z(g('MKNETHAR.M8')), o: z(g('MKNETHAR.M12')), eb: z(g('MKNETHAR.M22')), t: g('MKNETHAR.M20') } : null, d3.utcFormat('%Y-%m-%d')(new Date(Date.now() - 548 * 864e5))),
    [K('e', 'Shares', C.am), K('b', 'Government bonds', C.cy), K('o', 'Private TL bonds', C.yl), K('eb', 'Eurobonds', C.pu)], Object.assign({ line: 't', lineLabel: 'Total', yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 0) + ' $ mn', height: 280 }, W)));
  D('f-s-cum', ['mknethar'], (el) => { const c = (k) => { let s = 0; return S('mknethar', k).map((p) => ({ x: p.x, y: (s += p.y) / 1e3 })); };
    LN(el, [ln('Total', C.wh, c('MKNETHAR.M20'), { width: 2.5 }), ln('Shares', C.am, c('MKNETHAR.M7')), ln('Government bonds', C.cy, c('MKNETHAR.M8')), ln('Private TL bonds', C.yl, c('MKNETHAR.M12')), ln('Eurobonds', C.pu, c('MKNETHAR.M22'))], { yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1) + ' $ bn', refs: [{ y: 0, label: '' }], height: 280 }); });
  const HOLD = [['S122', 'Banks', C.am], ['S121', 'CBRT', C.yl], ['S1234', 'Investment funds', C.cy], ['S129', 'Pension funds', C.gr], ['S128', 'Insurers', C.te], ['S1311', 'Central government', C.br], ['S1314', 'Social security', C.ol], ['S14', 'Households', C.pk], ['S11', 'Non-financial companies', C.bl], ['S2', 'Non-residents', C.rd]];
  D('f-s-dh', ['dibspiydeg'], (el) => STK(el, share(F('dibspiydeg', (g) => { if (!isN(g('DIBSPIYDEG.ST'))) return null; const o = { t: g('DIBSPIYDEG.ST') }; let s = 0; HOLD.forEach(([k]) => { o[k] = z(g('DIBSPIYDEG.' + k)); s += o[k]; }); o.oth = o.t - s; return o; }), HOLD.map((h) => h[0]).concat(['oth']), 't'),
    HOLD.map(([k, l, c]) => K(k, l, c)).concat([K('oth', 'Other', C.dk)]), Object.assign({ yFmt: P, tipFmt: P1, height: 320, pad: 0.05 }, W)));
  D('f-s-dm', ['dibsvade'], (el) => { const r = (k) => F('dibsvade', (g) => isN(g('DIBSVADE.C5.' + k)) && g('DIBSVADE.C5.' + k) > 0 ? { v: z(g('DIBSVADE.C3.' + k)) / g('DIBSVADE.C5.' + k) * 100 } : null);
    LN(el, [ln('All holders', C.am, col(r('ST'), 'v'), { width: 2.5 }), ln('Banks', C.cy, col(r('S122'), 'v')), ln('Non-residents', C.rd, col(r('S2'), 'v')), ln('Households', C.pk, col(r('S14'), 'v')), ln('Pension funds', C.gr, col(r('S129'), 'v'), { dash: true })], { yFmt: P, tipFmt: P1, height: 280 }); });
  D('f-s-eb', ['ebondpiydeg', 'ebondvade'], (el) => {
    const v = new Map(F('ebondvade', (g) => ({ u: z(g('EBONDVADE.C5.ST')), e: z(g('EBONDVADE.C6.ST')), j: z(g('EBONDVADE.C7.ST')), s: z(g('EBONDVADE.C3.ST')) })).map((r) => [r.d, r]));
    STK(el, F('ebondpiydeg', (g, d) => isN(g('EBONDPIYDEG.ST')) ? { b: z(g('EBONDPIYDEG.S122')) / 1e3, r: (z(g('EBONDPIYDEG.S1')) - z(g('EBONDPIYDEG.S122'))) / 1e3, n: z(g('EBONDPIYDEG.S2')) / 1e3, s: v.has(d) ? v.get(d).s / 1e3 : null } : null),
      [K('n', 'Non-residents', C.rd), K('b', 'Turkish banks', C.am), K('r', 'Other residents', C.cy)], Object.assign({ line: 's', lineLabel: 'Maturing within a year', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 280, pad: 0.05 }, W));
  });
  D('f-s-ebc', ['ebondvade'], (el) => STK(el, F('ebondvade', (g) => isN(g('EBONDVADE.C8.ST')) ? { u: z(g('EBONDVADE.C5.ST')) / 1e3, e: z(g('EBONDVADE.C6.ST')) / 1e3, j: z(g('EBONDVADE.C7.ST')) / 1e3 } : null),
    [K('u', 'US dollar', C.gr), K('e', 'Euro', C.cy), K('j', 'Yen', C.pk)], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 280, pad: 0.05 }, W)));
  const ISS = [['S11T', 'Non-financial companies', C.am], ['S122T', 'Banks', C.cy], ['S125T', 'Other financial intermediaries', C.pu], ['S126T', 'Financial auxiliaries', C.gy]];
  D('f-s-pd', ['yiosbapiydeg'], (el) => STK(el, F('yiosbapiydeg', (g) => isN(g('YIOSBAPIYDEG.S11T')) ? Object.fromEntries(ISS.map(([k]) => [k, z(g('YIOSBAPIYDEG.' + k)) / 1e3])) : null),
    ISS.map(([k, l, c]) => K(k, l, c)), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL', height: 280, pad: 0.05 }, W)));
  // holders summed across the four issuer blocks (A=1, B=20, C=39, D=58); offsets inside a block
  const HO = [[4, 'Banks', C.am], [5, 'Investment funds', C.cy], [9, 'Pension funds', C.gr], [8, 'Insurers', C.te], [14, 'Households', C.pk], [1, 'Non-financial companies', C.bl], [16, 'Non-residents', C.rd]];
  const holders = (pre) => (g) => { const t = sumC(g, ISS.map(([k]) => pre + k)); if (!(t > 0)) return null; const o = { t }; let s = 0; HO.forEach(([off]) => { o['h' + off] = [1, 20, 39, 58].reduce((a, b) => a + z(g(pre + 'S' + (b + off))), 0); s += o['h' + off]; }); o.oth = t - s; return o; };
  const HK = HO.map(([o, l, c]) => K('h' + o, l, c)).concat([K('oth', 'Other', C.dk)]);
  D('f-s-ph', ['yiosbapiydeg'], (el) => STK(el, share(F('yiosbapiydeg', holders('YIOSBAPIYDEG.')), HK.map((k) => k.key), 't'), HK, Object.assign({ yFmt: P, tipFmt: P1, height: 280, pad: 0.05 }, W)));
  D('f-s-pe', ['ydosbapiydeg'], (el) => STK(el, F('ydosbapiydeg', (g) => { if (!isN(g('YDOSBAPIYDEG.S11T'))) return null; const o = Object.fromEntries(ISS.map(([k]) => [k, z(g('YDOSBAPIYDEG.' + k)) / 1e3])); o.nr = [1, 20, 39, 58].reduce((a, b) => a + z(g('YDOSBAPIYDEG.S' + (b + 16))), 0) / 1e3; return o; }),
    ISS.map(([k, l, c]) => K(k, l, c)), Object.assign({ line: 'nr', lineLabel: 'Held by non-residents', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 280, pad: 0.05 }, W)));
  D('f-s-pst', ['yiosbavade', 'ydosbavade'], (el) => { const r = (g, pre, tot, k) => F(g, (q) => q(pre + tot + '.' + k) > 0 ? { v: z(q(pre + 'C3.' + k)) / q(pre + tot + '.' + k) * 100 } : null);
    LN(el, [ln('Bank Eurobonds', C.cy, col(r('ydosbavade', 'YDOSBAVADE.', 'C8', 'D122T'), 'v'), { width: 2.5 }), ln('Corporate Eurobonds', C.am, col(r('ydosbavade', 'YDOSBAVADE.', 'C8', 'D11T'), 'v'), { width: 2.5 }), ln('Bank TL bonds', C.cy, col(r('yiosbavade', 'YIOSBAVADE.', 'C5', 'D122T'), 'v'), { dash: true }), ln('Corporate TL bonds', C.am, col(r('yiosbavade', 'YIOSBAVADE.', 'C5', 'D11T'), 'v'), { dash: true }), ln('Other financial TL bonds', C.pu, col(r('yiosbavade', 'YIOSBAVADE.', 'C5', 'D125T'), 'v'), { dash: true })], { yFmt: P, tipFmt: P1, height: 280 }); });
  const EI = [['S11T', 'Non-financial companies', C.gr], ['S122T', 'Banks', C.cy], ['S125', 'Other financial', C.pu], ['S13T', 'General government', C.yl]];
  D('f-s-esgd', ['ydesgyazdeg'], (el) => STK(el, F('ydesgyazdeg', (g) => isN(g('YDESGYAZDEG.S11T')) ? Object.fromEntries(EI.map(([k]) => [k, z(g('YDESGYAZDEG.' + k)) / 1e3])) : null), EI.map(([k, l, c]) => K(k, l, c)), Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn', height: 260, pad: 0.05 }, W)));
  D('f-s-esgi', ['yiesgyazdeg'], (el) => STK(el, F('yiesgyazdeg', (g) => isN(g('YIESGYAZDEG.S11T')) ? Object.fromEntries(EI.map(([k]) => [k, z(g('YIESGYAZDEG.' + k)) / 1e3])) : null), EI.map(([k, l, c]) => K(k, l, c)), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' bn TL', height: 260, pad: 0.05 }, W)));

  // ================= NBFI · non-bank financial institutions (quarterly) =================
  D('f-n-tot', ['finsveri1', 'finsveri2', 'finsveri3', 'finsveri4'], (el) => { const m = (g, c) => new Map(S(g, c).map((p) => [p.d, p.y / 1e9]));
    const a = m('finsveri2', 'FINSVERI2.K28'), b = m('finsveri3', 'FINSVERI3.K36'), c = m('finsveri4', 'FINSVERI4.K36');
    STK(el, F('finsveri1', (g, d) => isN(g('FINSVERI1.K39')) ? { a: a.get(d), b: b.get(d), c: c.get(d), t: g('FINSVERI1.K39') / 1e9 } : null), [K('a', 'Insurance and pension', C.gr), K('b', 'Financial intermediaries (leasing, factoring, finance, funds…)', C.am), K('c', 'Financial auxiliaries', C.cy)],
      Object.assign({ line: 't', lineLabel: 'All non-bank financial institutions', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, Q)); });
  const NA = [['K1', 'Currency & deposits', C.cy], ['K11', 'Debt securities', C.am], ['K17', 'Loans', C.pk], ['K25', 'Shares & equity', C.pu], ['K31', 'Derivatives', C.gy], ['K33', 'Other receivables', C.br], ['K36', 'Non-financial assets', C.dk]];
  D('f-n-ast', ['finsveri1'], (el) => STK(el, share(F('finsveri1', (g) => isN(g('FINSVERI1.K39')) ? Object.assign({ t: g('FINSVERI1.K39') }, Object.fromEntries(NA.map(([k]) => [k, z(g('FINSVERI1.' + k))]))) : null), NA.map((a) => a[0]), 't'), NA.map(([k, l, c]) => K(k, l, c)), Object.assign({ yFmt: P, tipFmt: P1, height: 280 }, Q)));
  D('f-n-ins', ['finsveri1'], (el) => STK(el, F('finsveri1', (g) => isN(g('FINSVERI1.K47')) ? { l: z(g('FINSVERI1.K48')) / 1e9, p: z(g('FINSVERI1.K51')) / 1e9, o: z(g('FINSVERI1.K52')) / 1e9 } : null),
    [K('p', 'Private pension savings', C.gr), K('l', 'Life insurance reserves', C.cy), K('o', 'Premium & claim reserves', C.am)], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280 }, Q)));
  D('f-n-fnd', ['finsveri1'], (el) => STK(el, F('finsveri1', (g) => isN(g('FINSVERI1.K70')) ? { e: z(g('FINSVERI1.K64')) / 1e9, r: z(g('FINSVERI1.K47')) / 1e9, b: z(g('FINSVERI1.K44')) / 1e9, ab: z(g('FINSVERI1.K46')) / 1e9, l: (z(g('FINSVERI1.K45')) + z(g('FINSVERI1.K71'))) / 1e9, s: z(g('FINSVERI1.K41')) / 1e9, o: (z(g('FINSVERI1.K57')) + z(g('FINSVERI1.K55')) + z(g('FINSVERI1.K40'))) / 1e9 } : null),
    [K('e', 'Equity (incl. fund units)', C.pu), K('r', 'Insurance & pension reserves', C.gr), K('b', 'Loans from banks', C.am), K('ab', 'Loans from abroad', C.rd), K('l', 'Other loans', C.br), K('s', 'Bonds issued', C.cy), K('o', 'Other liabilities', C.dk)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, Q)));
  D('f-n-sec', ['finsveri1'], (el) => STK(el, F('finsveri1', (g) => isN(g('FINSVERI1.K11')) ? { g: z(g('FINSVERI1.K14')) / 1e9, c: z(g('FINSVERI1.K15')) / 1e9, b: z(g('FINSVERI1.K12')) / 1e9, n: z(g('FINSVERI1.K13')) / 1e9, nr: z(g('FINSVERI1.K16')) / 1e9 } : null),
    [K('g', 'Central government', C.yl), K('c', 'Non-financial companies', C.am), K('b', 'Banks', C.cy), K('n', 'Non-bank financial', C.pu), K('nr', 'Non-residents', C.rd)], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280 }, Q)));
  D('f-n-gr', ['finsveri1', 'finsveri2', 'finsveri3', 'finsveri4'], (el) => LN(el, [ln('All NBFIs', C.wh, yo('finsveri1', 'FINSVERI1.K39', '2013-01-01'), { width: 2.5 }), ln('Insurance & pension', C.gr, yo('finsveri2', 'FINSVERI2.K28', '2013-01-01')), ln('Financial intermediaries', C.am, yo('finsveri3', 'FINSVERI3.K36', '2013-01-01')), ln('Financial auxiliaries', C.cy, yo('finsveri4', 'FINSVERI4.K36', '2013-01-01'), { dash: true })], { yFmt: P, tipFmt: P1, height: 280 }));

  // ================= RATE · interest and profit-share rates =================
  const R0 = '2021-01-01';
  D('f-r-land', ['kt100h', 'mt100h', 'reesavans'], (el) => LN(el, [ln('Personal loans', C.pk, S('kt100h', 'KTF10', { from: R0 })), ln('Consumer (personal+auto+housing)', C.am, S('kt100h', 'KTFTUK', { from: R0 }), { width: 2.5 }), ln('Auto', C.te, S('kt100h', 'KTF11', { from: R0 })), ln('Housing', C.gr, S('kt100h', 'KTF12', { from: R0 })), ln('Commercial TL', C.cy, S('kt100h', 'KTF17', { from: R0 }), { width: 2.5 }), ln('TL deposits', C.yl, S('mt100h', 'TRY.MT06', { from: R0 }), { width: 2.5 }), ln('CBRT rediscount rate', C.wh, S('reesavans', 'REESAVANS.RIO', { from: R0 }), { dash: true, step: true })], { yFmt: P, tipFmt: P2, height: 320 }));
  D('f-r-curve', ['mt100h'], (el) => {
    const MT = [['MT01', 1 / 12], ['MT02', 0.25], ['MT03', 0.5], ['MT04', 1], ['MT05', 1.5]];
    const s0 = S('mt100h', 'TRY.MT06'), p = lastN(s0); if (!p) return msg(el, 'No data.');
    const at = (t) => MT.map(([c, x]) => { const q = near(S('mt100h', 'TRY.' + c), t, 4); return q ? { x, y: q.y } : null; }).filter(Boolean);
    const lab = (t) => TT.dt(new Date(t));
    TT.xy(el, [{ name: 'Latest · ' + lab(+p.x), color: C.am, values: at(+p.x), dots: true, width: 2.5 }, { name: '13 weeks earlier', color: C.cy, values: at(+p.x - 91 * 864e5), dots: true }, { name: 'A year earlier', color: C.gy, values: at(yago(p.x)), dots: true, dash: true }],
      { height: 280, yFmt: P, xFmt: (v) => v < 1 ? N(v * 12, 0) + 'm' : N(v, 1) + 'y', tipX: (v) => 'maturity ≈ ' + (v < 1 ? N(v * 12, 0) + ' months' : N(v, 1) + ' years'), tipY: (v) => N(v, 2) + '%' });
  });
  D('f-r-spr', ['kt100h', 'mt100h'], (el) => { const d = S('mt100h', 'TRY.MT06'); const sp = (c) => S('kt100h', c, { from: '2018-01-01' }).map((p) => { const q = near(d, +p.x, 3); return q ? { x: p.x, y: p.y - q.y } : null; }).filter(Boolean);
    LN(el, [ln('Commercial TL − deposit', C.cy, sp('KTF17'), { width: 2.5 }), ln('Consumer − deposit', C.am, sp('KTFTUK'), { width: 2.5 }), ln('Personal − deposit', C.pk, sp('KTF10'), { dash: true }), ln('Housing − deposit', C.gr, sp('KTF12'), { dash: true })], { yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2) + ' pp', refs: [{ y: 0, label: '' }], height: 280 }); });
  D('f-r-fx', ['kt100h', 'mt100h'], (el) => LN(el, [ln('USD deposits', C.gr, S('mt100h', 'USD.MT06', { from: '2018-01-01' }), { width: 2.5 }), ln('EUR deposits', C.cy, S('mt100h', 'EUR.MT06', { from: '2018-01-01' }), { width: 2.5 }), ln('USD commercial loans', C.gr, S('kt100h', 'KTF17.USD', { from: '2018-01-01' }), { dash: true }), ln('EUR commercial loans', C.cy, S('kt100h', 'KTF17.EUR', { from: '2018-01-01' }), { dash: true })], { yFmt: P, tipFmt: P2, height: 280 }));
  D('f-r-sf', ['kt100h', 'mt100h', 'kt210a', 'mt210ags'], (el) => LN(el, [ln('Consumer loans: new', C.am, from(monthAvg(S('kt100h', 'KTFTUK')), '2018-01-01'), { dash: true }), ln('Consumer loans: outstanding', C.am, S('kt210a', 'BKR.TRY.KTFTUK', { from: '2018-01-01' }), { width: 2.5 }), ln('Commercial loans: new', C.cy, from(monthAvg(S('kt100h', 'KTF17')), '2018-01-01'), { dash: true }), ln('Commercial loans: outstanding', C.cy, S('kt210a', 'BKR.TRY.1', { from: '2018-01-01' }), { width: 2.5 }), ln('TL deposits: new', C.yl, from(monthAvg(S('mt100h', 'TRY.MT06')), '2018-01-01'), { dash: true }), ln('TL deposits: outstanding', C.yl, S('mt210ags', 'MT210AGS.TRY.MT06', { from: '2018-01-01' }), { width: 2.5 })], { yFmt: P, tipFmt: P2, height: 300 }));
  D('f-r-pb', ['kt100h', 'mt100h', 'kt200h', 'mt200h'], (el) => LN(el, [ln('Participation accounts (profit share)', C.gr, S('mt200h', 'KBH.TRY.30', { from: '2019-01-01' }), { width: 2.5 }), ln('TL deposits (interest)', C.gr, S('mt100h', 'TRY.MT06', { from: '2019-01-01' }), { dash: true }), ln('Participation consumer finance', C.am, S('kt200h', 'KBK.TRY.KBTFTUK', { from: '2019-01-01' }), { width: 2.5 }), ln('Conventional consumer loans', C.am, S('kt100h', 'KTFTUK', { from: '2019-01-01' }), { dash: true }), ln('Participation commercial finance', C.cy, S('kt200h', 'KBK.TRY.1', { from: '2019-01-01' }), { width: 2.5 }), ln('Conventional commercial loans', C.cy, S('kt100h', 'KTF17', { from: '2019-01-01' }), { dash: true })], { yFmt: P, tipFmt: P2, height: 300 }));
  D('f-r-max', ['mt210as', 'mt210ak', 'kt210aisl', 'mt100h'], (el) => LN(el, [ln('Highest 1-month TL deposit rate: all banks', C.am, S('mt210as', 'TRY.MT01.S', { from: T5 }), { width: 2.5 }), ln('… public banks', C.cy, S('mt210ak', 'TRY.MT01.K', { from: T5 })), ln('Average new 1-month TL deposit', C.yl, from(monthAvg(S('mt100h', 'TRY.MT01')), T5), { dash: true }), ln('Highest business-loan rate', C.rd, S('kt210aisl', 'IKF.7', { from: T5 }))], { yFmt: P, tipFmt: P2, height: 280 }));
  D('f-r-rd', ['reesavans'], (el) => LN(el, [ln('Advance rate', C.cy, S('reesavans', 'REESAVANS.AFO'), { step: true, width: 2.5 }), ln('Rediscount rate', C.am, S('reesavans', 'REESAVANS.RIO'), { step: true, width: 2.5 })], { yFmt: P, tipFmt: P2, height: 240 }));
  D('f-r-fs', ['fs101a', 'kt210a'], (el) => LN(el, [ln('Finance companies: consumer', C.pk, S('fs101a', 'FKF.TRY.15', { from: T5 }), { width: 2.5 }), ln('Banks: consumer (outstanding)', C.pk, S('kt210a', 'BKR.TRY.KTFTUK', { from: T5 }), { dash: true }), ln('Finance companies: commercial', C.cy, S('fs101a', 'FKF.TRY.1', { from: T5 }), { width: 2.5 }), ln('Banks: commercial (outstanding)', C.cy, S('kt210a', 'BKR.TRY.1', { from: T5 }), { dash: true })], { yFmt: P, tipFmt: P2, height: 260 }));
  const RT = [['New loans (weekly)'], ['kt100h', 'KTF10', 'Personal'], ['kt100h', 'KTF101', 'Personal incl. overdraft'], ['kt100h', 'KTF11', 'Auto'], ['kt100h', 'KTF12', 'Housing'], ['kt100h', 'KTFTUK', 'Consumer total'], ['kt100h', 'KTF17', 'Commercial TL'], ['kt100h', 'KTF18', 'Commercial TL excl. overdraft & cards'], ['kt100h', 'KTF17.USD', 'Commercial USD'], ['kt100h', 'KTF17.EUR', 'Commercial EUR'],
    ['New deposits (weekly)'], ['mt100h', 'TRY.MT01', 'TL up to 1 month'], ['mt100h', 'TRY.MT02', 'TL up to 3 months'], ['mt100h', 'TRY.MT03', 'TL up to 6 months'], ['mt100h', 'TRY.MT04', 'TL up to 1 year'], ['mt100h', 'TRY.MT05', 'TL over 1 year'], ['mt100h', 'TRY.MT06', 'TL total'], ['mt100h', 'TRYTAS.MT06', 'TL savings deposits'], ['mt100h', 'USD.MT06', 'USD total'], ['mt100h', 'EUR.MT06', 'EUR total'],
    ['Participation banks (weekly)'], ['kt200h', 'KBK.TRY.KBTFTUK', 'Consumer finance'], ['kt200h', 'KBK.TRY.1', 'Commercial finance TL'], ['mt200h', 'KBH.TRY.30', 'TL participation accounts'], ['mt200h', 'KBH.USD.30', 'USD participation accounts'],
    ['Outstanding stock (monthly)'], ['kt210a', 'BKR.TRY.KTFTUK', 'Consumer loans'], ['kt210a', 'BKR.TRY.1', 'Commercial TL loans'], ['kt210aks', 'KKP.TRY.KTFTUK', 'Participation consumer finance'], ['mt210ags', 'MT210AGS.TRY.MT06', 'TL deposits'], ['mt210ags', 'MT210AGS.USD.MT06', 'USD deposits'], ['fs101a', 'FKF.TRY.15', 'Finance companies: consumer'],
    ['Caps and policy (monthly/daily)'], ['mt210as', 'TRY.MT01.S', 'Highest 1m TL deposit rate, all banks'], ['mt210ak', 'TRY.MT01.K', 'Highest 1m TL deposit rate, public banks'], ['kt210aisl', 'IKF.7', 'Highest business-loan rate'], ['reesavans', 'REESAVANS.RIO', 'CBRT rediscount rate'], ['reesavans', 'REESAVANS.AFO', 'CBRT advance rate']];
  D('f-r-tb', ['kt100h', 'mt100h', 'kt200h', 'mt200h', 'kt210a', 'kt210aks', 'mt210ags', 'fs101a', 'mt210as', 'mt210ak', 'kt210aisl', 'reesavans'], (tb) => {
    tb.replaceChildren();
    RT.forEach((r) => {
      const tr = tb.insertRow();
      if (r.length === 1) { const c = td(tr, r[0], 'hi'); c.colSpan = 6; return; }
      const s = S(r[0], r[1]), p = lastN(s); if (!p) return;
      const ch = (t, tol) => { const q = near(s, t, tol); return q ? p.y - q.y : null; };
      const a = ch(+p.x - 28 * 864e5, 5), b = ch(+p.x - 91 * 864e5, 6), c = ch(yago(p.x), 6);
      const cl = td(tr, '  ' + r[2], 'mu'); cl.dataset.open = r[0] + ':' + r[1]; cl.style.cursor = 'pointer';
      td(tr, N(p.y, 2) + '%', 'r yl'); td(tr, r[0] === 'reesavans' || /^(kt100h|mt100h|kt200h|mt200h)$/.test(r[0]) ? TT.dt(p.x) : ML(p.x), 'r mu');
      [a, b, c].forEach((v) => tone(td(tr, isN(v) ? SG(v, 2) : '—', 'r'), v));
    });
  });

  // ================= RRQ · reserve requirements =================
  D('f-q-tl', ['tldthvade'], (el) => STK(el, F('tldthvade', (g) => isN(g('TLDTHVADE.KB6')) ? { a: z(g('TLDTHVADE.KB1')) / 1e9, b: z(g('TLDTHVADE.KB2')) / 1e9, c: z(g('TLDTHVADE.KB3')) / 1e9, m6: z(g('TLDTHVADE.KB4')) / 1e9, e: z(g('TLDTHVADE.KB5')) / 1e9 } : null),
    [K('a', 'Demand', C.rd), K('b', 'Up to 1 month', C.or), K('c', 'Up to 3 months', C.am), K('m6', 'Up to 6 months', C.cy), K('e', '1 year and longer', C.gr)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280, pad: 0.08 }, W)));
  D('f-q-fx', ['zorundth'], (el) => STK(el, F('zorundth', (g) => isN(g('ZORUNDTH.KB7')) ? { u: z(g('ZORUNDTH.KB1')) / 1e3, e: z(g('ZORUNDTH.KB2')) / 1e3, a: z(g('ZORUNDTH.KB3')) / 1e3, o: z(g('ZORUNDTH.KB4')) / 1e3, s: z(g('ZORUNDTH.KB5')) / 1e3 } : null, '2018-01-01'),
    [K('u', 'US dollar', C.gr), K('e', 'Euro', C.cy), K('a', 'Precious metals', '#d4af37'), K('o', 'Other currencies', C.gy)], Object.assign({ line: 's', lineLabel: 'Of which up to 1 month', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 280, pad: 0.05 }, W)));
  D('f-q-mix', ['tldthvade', 'zorundth'], (el) => { const r = F('tldthvade', (g) => isN(g('TLDTHVADE.KB6')) ? { tl: (z(g('TLDTHVADE.KB1')) + z(g('TLDTHVADE.KB2'))) / g('TLDTHVADE.KB6') * 100, fx: (z(g('TLDTHVADE.KB7')) + z(g('TLDTHVADE.KB8'))) / g('TLDTHVADE.KB12') * 100, fxs: g('TLDTHVADE.KB12') / g('TLDTHVADE.KB18') * 100 } : null);
    LN(el, [ln('TL: demand + up to 1 month', C.am, col(r, 'tl'), { width: 2.5 }), ln('FX: demand + up to 1 month', C.cy, col(r, 'fx'), { width: 2.5 }), ln('FX share of reservable deposits', C.pk, col(r, 'fxs'), { dash: true })], { yFmt: P, tipFmt: P1, height: 280 }); });
  D('f-q-kf', ['kybkatfon'], (el) => STK(el, F('kybkatfon', (g) => isN(g('KYBKATFON.KB6')) ? { u: z(g('KYBKATFON.KB2')) / 1e3, e: z(g('KYBKATFON.KB3')) / 1e3, a: z(g('KYBKATFON.KB4')) / 1e3, o: z(g('KYBKATFON.KB5')) / 1e3 } : null, '2018-01-01'),
    [K('u', 'US dollar', C.gr), K('e', 'Euro', C.cy), K('a', 'Precious metals', '#d4af37'), K('o', 'Other', C.gy)], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn', height: 260, pad: 0.05 }, W)));
  D('f-q-kftl', ['kybkatfon'], (el) => LN(el, [ln('TL participation funds subject to reserves (tn TL)', C.am, S('kybkatfon', 'KYBKATFON.KB1', { k: 1e-6, from: '2018-01-01' }), { width: 2.5, area: true })], { yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL', height: 260 }));
  D('f-q-usd', ['zorundth'], (el) => LN(el, [ln('Implied USD/TRY (TL value ÷ USD value of reservable FX deposits)', C.am, usd(), { width: 2 })], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 3), height: 260 }));

  // ================= FINA · financial accounts (quarterly) =================
  const SEC = { 1: 'Total economy', 11: 'Non-financial companies', 12: 'Financial corporations', 121: 'CBRT', 122: 'Banks', 123: 'Money-market funds', 124: 'Other investment funds', 125: 'Other financial intermediaries', 126: 'Financial auxiliaries', 127: 'Insurance + pension', 128: 'Insurance companies', 129: 'Pension funds', '12t': 'Monetary financial institutions', 13: 'General government', 1311: 'Central government', 1313: 'Local government', 1314: 'Social security', 14: 'Households', 15: 'Non-profits serving households', 2: 'Rest of the world' };
  const VAR = [['', 'Stocks'], ['620', 'Flows'], ['710', 'Stocks, consolidated'], ['610', 'Flows, consolidated']];
  const zp = (g, n) => { const j = store[g]; const pre = j.c[0].replace(/^TP\./, '').split('.')[0]; return pre + '.ZP' + n; };
  const FA = (g, map) => F(g, (q) => isN(q(zp(g, 1))) || isN(q(zp(g, 23))) ? Object.fromEntries(Object.entries(map).map(([k, ns]) => [k, ns.reduce((a, n) => a + (n < 0 ? -z(q(zp(g, -n))) : z(q(zp(g, n)))), 0) / 1e9])) : null);
  D('f-a-nw', ['finhestnks14', 'finhestnks11', 'finhestnks13', 'finhestnks12', 'finhestnks2'], (el) => LN(el, [['14', C.am], ['11', C.cy], ['13', C.yl], ['12', C.pu], ['2', C.rd]].map(([s, c]) => ln(SEC[s], c, S('finhestnks' + s, 'FINHESTNKS' + s + '.ZP1', { k: 1e-9 }), { width: s === '14' || s === '11' ? 2.5 : 2 })), { yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2) + ' tn TL', refs: [{ y: 0, label: '' }], height: 300 }));
  D('f-a-hh', ['finhestnks14'], (el) => STK(el, FA('finhestnks14', { dp: [5], b: [9], e: [16], f: [18, 19], p: [20], o: [2, 12, 21, 22], l: [45] }),
    [K('dp', 'Currency & deposits', C.cy), K('f', 'Investment & money-market funds', C.am), K('e', 'Shares & equity', C.pu), K('b', 'Debt securities', C.yl), K('p', 'Insurance & pension', C.gr), K('o', 'Other', C.dk)], Object.assign({ line: 'l', lineLabel: 'Liabilities (mostly loans)', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, Q)));
  D('f-a-hhf', ['finhestnks62014'], (el) => { const r = FA('finhestnks62014', { dp: [5], b: [9], e: [16], f: [18, 19], p: [20], o: [2, 12, 21, 22], l: [-34], ol: [-24, -27, -31, -37, -42, -43, -44], n: [1] });
    const ks = ['dp', 'b', 'e', 'f', 'p', 'o', 'l', 'ol', 'n'];
    const rs = r.map((x, i) => i < 3 ? null : Object.assign({ x: x.x, d: x.d }, Object.fromEntries(ks.map((k) => [k, d3.sum(r.slice(i - 3, i + 1), (q) => q[k])])))).filter(Boolean);
    STK(el, from(rs, '2014-01-01'), [K('dp', 'Deposits', C.cy), K('f', 'Funds', C.am), K('e', 'Shares', C.pu), K('b', 'Debt securities', C.yl), K('p', 'Insurance & pension', C.gr), K('o', 'Other assets', C.dk), K('l', 'New borrowing (−)', C.rd), K('ol', 'Other liabilities (−)', C.br)],
      Object.assign({ line: 'n', lineLabel: 'Net lending (+) / borrowing (−)', yFmt: (v) => N(v, 1), tipFmt: (v) => SG(v, 2) + ' tn TL', height: 300 }, Q)); });
  D('f-a-nfc', ['finhestnks11'], (el) => STK(el, FA('finhestnks11', { lo: [34], ds: [31], eq: [37], ot: [42, 43, 44], a: [23] }),
    [K('lo', 'Loans', C.am), K('ds', 'Debt securities', C.cy), K('eq', 'Shares & equity', C.pu), K('ot', 'Other liabilities (trade credit…)', C.dk)], Object.assign({ line: 'a', lineLabel: 'Financial assets', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, Q)));
  const MXS = ['11', '121', '122', '123', '124', '125', '126', '128', '129', '1311', '1313', '1314', '14', '15', '2'];
  const INS = [['Gold & SDR', [2]], ['Deposits', [5]], ['Debt sec.', [9]], ['Loans', [12]], ['Shares', [16]], ['Fund units', [18, 19]], ['Insur./pension', [20]], ['Derivatives', [21]], ['Other', [22]], ['Total', [23]]];
  dash.draw('f-a-mx', (el) => {
    const gs = MXS.map((s) => 'finhestnks' + s);
    window.F45.need('f-a-mx', el, gs, () => {
      const side = el.__side || 'A'; const off = side === 'A' ? 0 : 22;
      const lastD = d3.max(gs, (g) => { const j = store[g]; return j.d[j.d.length - 1]; });
      const val = (s, ns) => { const g = 'finhestnks' + s, j = store[g], t = j.d.indexOf(lastD); if (t < 0) return null; let v = 0; ns.forEach((n) => { const i = j.I[zp(g, n + off)]; if (i != null) v += z(j.v[i][t]); }); return v / 1e9; };
      const grid = MXS.map((s) => INS.map(([, ns]) => val(s, ns)));
      const mx = d3.max(grid.flatMap((r) => r.slice(0, -1)).map((v) => Math.abs(v || 0))) || 1;
      el.replaceChildren();
      const bar = document.createElement('div'); bar.className = 'br-c';
      const sg = document.createElement('span'); sg.className = 'seg';
      [['A', 'WHAT EACH SECTOR OWNS'], ['L', 'WHAT EACH SECTOR OWES']].forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(k === side)); b.addEventListener('click', () => { el.__side = k; TTredraw('f-a-mx'); }); sg.appendChild(b); });
      const cap = document.createElement('span'); cap.className = 'mu'; cap.textContent = 'tn TL, ' + QL(lastD) + ' · shading ∝ √size';
      bar.append(sg, cap);
      const tw = document.createElement('div'); tw.className = 'tw'; const tb = document.createElement('table'); tb.className = 'tb hm';
      const h = tb.createTHead().insertRow(); const th0 = document.createElement('th'); th0.textContent = 'Sector'; h.appendChild(th0);
      INS.forEach(([n]) => { const th = document.createElement('th'); th.className = 'r'; th.textContent = n; h.appendChild(th); });
      const bd = tb.createTBody();
      MXS.forEach((s, i) => { const tr = bd.insertRow(); const c0 = td(tr, SEC[s], 'mu'); c0.dataset.open = 'finhestnks' + s + ':'; c0.style.cursor = 'pointer'; grid[i].forEach((v, k) => { const c = td(tr, isN(v) && Math.abs(v) >= 0.005 ? N(v, 2) : '·', 'r' + (k === INS.length - 1 ? ' yl' : '')); if (k < INS.length - 1 && isN(v)) c.style.background = heatBg(Math.sqrt(Math.abs(v) / mx), 1, true); }); });
      tw.appendChild(tb); el.append(bar, tw);
    });
  });
  // sector explorer
  dash.draw('f-a-ex', (el) => {
    if (window.F45.hidden(el)) return;
    if (!el.__ui) {
      const ui = el.__ui = {}; const st = el.__st = { s: '14', v: '' };
      const bar = document.createElement('div'); bar.className = 'br-c';
      ui.sel = document.createElement('select'); ui.sel.setAttribute('aria-label', 'Sector');
      Object.keys(SEC).sort((a, b) => String(a).localeCompare(String(b))).forEach((k) => ui.sel.appendChild(new Option('S.' + k + ' ' + SEC[k], k)));
      ui.sel.value = st.s; ui.sel.addEventListener('change', () => { st.s = ui.sel.value; paint(); });
      ui.seg = document.createElement('span'); ui.seg.className = 'seg';
      VAR.forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t.toUpperCase(); b.dataset.k = k; b.setAttribute('aria-pressed', String(k === st.v)); b.addEventListener('click', () => { st.v = k; ui.seg.querySelectorAll('button').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); paint(); }); ui.seg.appendChild(b); });
      bar.append(ui.sel, ui.seg); ui.ch = document.createElement('div'); ui.ch.className = 'tt-chart'; ui.ch.style.minHeight = '320px'; ui.note = document.createElement('p'); ui.note.className = 'note';
      el.append(bar, ui.ch, ui.note);
      const paint = el.__paint = () => {
        const g = 'finhestnks' + st.v + st.s;
        const go = () => {
          const fl = st.v === '620' || st.v === '610';
          const r = FA(g, { ad: [5], ab: [9], al: [12], ae: [15], ap: [20], ao: [2, 21, 22], ld: [-27], lb: [-31], ll: [-34], le: [-37], lp: [-42], lo: [-24, -43, -44], n: [1] });
          STK(ui.ch, r, [K('ad', 'Assets: deposits', C.cy), K('ab', 'Assets: debt securities', C.yl), K('al', 'Assets: loans', C.pk), K('ae', 'Assets: shares & funds', C.pu), K('ap', 'Assets: insurance & pension', C.gr), K('ao', 'Assets: other', C.gy),
            K('ld', 'Liabilities: deposits', '#1f6f8b'), K('lb', 'Liabilities: debt securities', '#9a8a1a'), K('ll', 'Liabilities: loans', C.rd), K('le', 'Liabilities: shares & funds', '#6a3d9a'), K('lp', 'Liabilities: insurance & pension', '#1b7a3a'), K('lo', 'Liabilities: other', C.dk)],
            Object.assign({ line: 'n', lineLabel: fl ? 'Net lending (+) / borrowing (−)' : 'Net financial worth', yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2) + ' tn TL', height: 340 }, Q));
          const j = store[g]; ui.note.textContent = j.t + ' · group ' + g + ' · ' + (fl ? 'transactions in the quarter' : 'end-quarter stocks') + ', tn TL; liabilities drawn below zero.';
        };
        if (store[g]) go(); else { msg(ui.ch, 'Loading…'); window.F45.ld(g).then(go).catch((e) => msg(ui.ch, 'Could not load data (' + e.message + ').')); }
      };
    }
    if (location.protocol === 'file:') return msg(el.__ui.ch, 'Open the published page: this data is loaded on demand.');
    el.__paint();
  });

  // ================= CARD · card payments =================
  const CS = [['KT16', 'Supermarkets & malls'], ['KT4', 'Fuel stations'], ['KT24', 'Food & restaurants'], ['KT5', 'Other food'], ['KT9', 'Clothing'], ['KT8', 'Electronics & computers'], ['KT19', 'Health & cosmetics'], ['KT25', 'Public sector & taxes'], ['KT21', 'Insurance'], ['KT11', 'Services'], ['KT3', 'Cars: sales & service'], ['KT23', 'Building materials'], ['KT17', 'Furniture & decoration'], ['KT15', 'Jewellery'], ['KT20', 'Travel agencies & transport'], ['KT18', 'Construction contractors'], ['KT7', 'Education & stationery'], ['KT12', 'Accommodation'], ['KT10', 'Airlines'], ['KT22', 'Telecom'], ['KT26', 'Private pension'], ['KT2', 'Car rental'], ['KT13', 'Clubs & associations'], ['KT14', 'Casinos & bars'], ['KT6', 'Direct marketing'], ['KT49', 'Other']];
  const cnt = (c) => 'KKISLADE.KA' + c.slice(2);
  D('f-c-yoy', ['kkhartut', 'kkislade'], (el) => { const a = roll(S('kkhartut', 'KKHARTUT.KT1'), 4), n = roll(S('kkislade', 'KKISLADE.KA1'), 4); const nm = new Map(n.map((p) => [p.d, p.y])); const t = a.map((p) => nm.get(p.d) ? { x: p.x, d: p.d, y: p.y / nm.get(p.d) } : null).filter(Boolean);
    LN(el, [ln('Spending', C.am, from(yoy(a), '2018-01-01'), { width: 2.5 }), ln('Number of transactions', C.cy, from(yoy(n), '2018-01-01')), ln('Average ticket', C.pk, from(yoy(t), '2018-01-01'), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }], height: 280 }); });
  D('f-c-tot', ['kkhartut'], (el) => { const top = CS.slice(0, 8);
    STK(el, F('kkhartut', (g) => { if (!isN(g('KKHARTUT.KT1'))) return null; const o = { t: g('KKHARTUT.KT1') / 1e6 }; let s = 0; top.forEach(([c]) => { o[c] = z(g('KKHARTUT.' + c)) / 1e6; s += o[c]; }); o.ot = o.t - s; return o; }, d3.utcFormat('%Y-%m-%d')(new Date(Date.now() - 735 * 864e5))),
      top.map(([c, l], i) => K(c, l, PAL[i])).concat([K('ot', 'All other', C.dk)]), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL', height: 300, pad: 0.08 }, W)); });
  D('f-c-onl', ['kkhartut'], (el) => { const a = roll(S('kkhartut', 'KKHARTUT.KT1'), 4); const sh = (c) => { const m = new Map(roll(S('kkhartut', c), 4).map((p) => [p.d, p.y])); return a.map((p) => m.has(p.d) ? { x: p.x, y: m.get(p.d) / p.y * 100 } : null).filter(Boolean); };
    LN(el, [ln('Online', C.am, sh('KKHARTUT.KT50'), { width: 2.5, area: true }), ln('Mail & phone orders', C.cy, sh('KKHARTUT.KT51'))], { yFmt: P, tipFmt: P1, height: 260 }); });
  D('f-c-tbl', ['kkhartut', 'kkislade'], (tb) => {
    const tot = S('kkhartut', 'KKHARTUT.KT1'); const L = tot.length; if (L < 110) return;
    const sum = (s, a, b) => d3.sum(s.slice(a, b), (p) => p.y);
    const rows = CS.concat([['KT1', 'All card spending']]).map(([c, nm]) => {
      const s = S('kkhartut', 'KKHARTUT.' + c), n = S('kkislade', c === 'KT1' ? 'KKISLADE.KA1' : cnt(c)); if (s.length !== L) return null;
      const y = sum(s, L - 52, L), y0 = sum(s, L - 104, L - 52), m = sum(s, L - 4, L), m0 = sum(s, L - 56, L - 52);
      const ny = n.length === L ? sum(n, L - 52, L) : null, ny0 = n.length === L ? sum(n, L - 104, L - 52) : null;
      const tk = ny ? y * 1e3 / ny : null, tk0 = ny0 ? y0 * 1e3 / ny0 : null;
      return { c, nm, y, g: (y / y0 - 1) * 100, g4: (m / m0 - 1) * 100, tk, tg: tk && tk0 ? (tk / tk0 - 1) * 100 : null };
    }).filter(Boolean);
    const T = rows.find((r) => r.c === 'KT1'); tb.replaceChildren();
    rows.sort((a, b) => a.c === 'KT1' ? 1 : b.c === 'KT1' ? -1 : b.y - a.y).forEach((r) => {
      const tr = tb.insertRow(), t = r.c === 'KT1'; const c0 = td(tr, r.nm, t ? 'hi' : 'mu'); c0.dataset.open = 'kkhartut:' + 'TP.KKHARTUT.' + r.c; c0.style.cursor = 'pointer';
      td(tr, N(r.y / 1e9, 2), 'r' + (t ? ' yl' : '')); td(tr, N(r.y / T.y * 100, 1) + '%', 'r');
      [r.g, r.g4].forEach((v) => { const c = td(tr, SG(v, 0) + '%', 'r'); c.style.background = heatBg(v - T.g, 40); });
      td(tr, isN(r.tk) ? N(r.tk, 0) : '—', 'r'); const c = td(tr, isN(r.tg) ? SG(r.tg, 0) + '%' : '—', 'r'); if (isN(r.tg)) c.style.background = heatBg(r.tg - T.tg, 40);
    });
    const cap = tb.closest('.bd') && tb.closest('.bd').querySelector('[data-cap]'); if (cap) cap.textContent = ('52 weeks to ' + TT.dt(tot[L - 1].x) + '. Growth shading is relative to all-card growth (' + SG(T.g, 0) + '% y/y): green = faster, red = slower. Ticket = average TL per transaction.');
  });
  D('f-c-bkm', ['kartmetre'], (el) => LN(el, [ln('Nominal, all cards', C.am, yo('kartmetre', 'KARTMETRE.D1', '2017-01-01'), { width: 2.5 }), ln('Real, all cards', C.cy, yo('kartmetre', 'KARTMETRE.D2', '2017-01-01'), { width: 2.5 }), ln('Real, households', C.pk, yo('kartmetre', 'KARTMETRE.D4', '2017-01-01'), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }], height: 260 }));
  D('f-c-heat', ['kkhartut'], (tb) => {
    // average weekly spending per calendar month, y/y; shading relative to the all-card figure that month
    const mavg = (c) => { const m = new Map(); S('kkhartut', 'KKHARTUT.' + c).forEach((p) => { const k = p.d.slice(0, 7); const o = m.get(k) || { s: 0, n: 0 }; o.s += p.y; o.n++; m.set(k, o); }); return m; };
    const T = mavg('KT1'); const ks = Array.from(T.keys()).sort(); const last12 = ks.slice(-12);
    const gy = (m, k) => { const p = String(+k.slice(0, 4) - 1) + k.slice(4); const a = m.get(k), b = m.get(p); return a && b ? (a.s / a.n / (b.s / b.n) - 1) * 100 : null; };
    const head = tb.closest('table').tHead; head.replaceChildren(); const h = head.insertRow(); const th = (t, c) => { const e = document.createElement('th'); e.textContent = t; if (c) e.className = c; h.appendChild(e); };
    th('Sector'); last12.forEach((k) => th(MY(PD(k + '-01')), 'r'));
    tb.replaceChildren();
    const tr0 = tb.insertRow(); td(tr0, 'All card spending', 'hi'); last12.forEach((k) => td(tr0, SG(gy(T, k), 0), 'r yl'));
    CS.forEach(([c, nm]) => { const m = mavg(c); const tr = tb.insertRow(); td(tr, nm, 'mu'); last12.forEach((k) => { const v = gy(m, k), t = gy(T, k); const x = td(tr, isN(v) ? SG(v, 0) : '—', 'r'); if (isN(v) && isN(t)) x.style.background = heatBg(v - t, 40); }); });
  });
})();
