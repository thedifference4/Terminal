// Balance of payments, part 2: the rest of EVDS category 40. Services and income detail, trade by industry, gold,
// road freight, tourism by nationality, FDI (flows, stocks, ultimate investor), residents' portfolio assets,
// eurobond issuance, external debt by currency / instrument / creditor, short-term debt detail, debt service,
// weekly external debt payments and long-run reserves. All $ bn unless noted.
(function () {
  const P = window.TTparse;
  ['bp_srv', 'bp_inc', 'bp_isx', 'bp_ism', 'bp_gold', 'bp_und', 'tr_tou', 'tr_touq', 'fdi_in', 'fdi_out', 'fdi_stk', 'fdi_ult', 'prt', 'prt_eb',
    'ed_cur', 'ed_ins', 'ed_crt', 'ed_crk', 'ed_cro', 'ed_crc', 'ed_poz', 'ed_stm', 'ed_rm', 'ed_ds', 'ed_wk', 'rs_lr'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  const isN = (v) => typeof v === 'number' && !isNaN(v);
  const z = (v) => isN(v) ? v : 0;
  const srt = (r) => (r || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  // rows -> [{date, ...map(r)}]; keys whose value is not a number are dropped
  const mk = (r, f) => srt(r).map((x) => { const o = { date: x.tarih }, v = f(x, z); Object.keys(v).forEach((k) => { if (isN(v[k])) o[k] = v[k]; }); return o; });
  // add 12-month rolling sums k12 for monthly flows
  const roll = (rows, keys) => { rows.forEach((o, i) => { if (i < 11) return; const w = rows.slice(i - 11, i + 1); keys.forEach((k) => { if (w.every((r) => isN(r[k]))) o[k + '12'] = d3.sum(w, (r) => r[k]); }); }); return rows; };
  const calc = (id, inputs, fn) => dash.calc(id, { inputs, title: id, fn });

  // services and primary income ($ mn → $ bn), travel detail
  calc('x_srv', ['bp_srv', 'bp_inc'], (s, inc) => {
    const I = {}; srt(inc).forEach((r) => { I[r.tarih] = r; });
    const rows = mk(s, (r, z) => { const i = I[r.tarih] || {}; const tr = r.ODEAYRSUNUM6_Q29, tv = r.ODEAYRSUNUM6_Q41, co = z(r.ODEAYRSUNUM6_Q44) + z(r.ODEAYRSUNUM6_Q23) + z(r.ODEAYRSUNUM6_Q26), fi = r.ODEAYRSUNUM6_Q47 + r.ODEAYRSUNUM6_Q50, it = r.ODEAYRSUNUM6_Q56, bz = r.ODEAYRSUNUM6_Q59, tot = r.ODEAYRSUNUM6_Q20;
      return { srv: tot / 1e3, transp: tr / 1e3, travel: tv / 1e3, build: co / 1e3, fin: fi / 1e3, ict: it / 1e3, biz: bz / 1e3, so: (tot - tr - tv - co - fi - it - bz) / 1e3,
        prim: i.ODEAYRSUNUM6_Q68 / 1e3, inv: i.ODEAYRSUNUM6_Q74 / 1e3, po: (i.ODEAYRSUNUM6_Q68 - i.ODEAYRSUNUM6_Q74) / 1e3, int_in: i.ODEAYRSUNUM6_Q84 / 1e3, int_out: i.ODEAYRSUNUM6_Q85 / 1e3, remit: i.ODEAYRSUNUM6_Q96 / 1e3,
        t_rev: i.SGEGI_K1 / 1e3, t_exp: i.SGEGI_K11 / 1e3, t_vis: i.SGEGI_K3 / 1e6, t_pc: i.SGEGI_K4, t_out: i.SGEGI_K12 / 1e6, t_opc: i.SGEGI_K13 }; });
    roll(rows, ['srv', 'transp', 'travel', 'build', 'fin', 'ict', 'biz', 'so', 'prim', 'inv', 'po', 'int_in', 'int_out', 'remit', 't_rev', 't_exp', 't_vis', 't_out']);
    rows.forEach((o) => { if (o.t_rev12 && o.t_vis12) o.t_pc12 = o.t_rev12 / o.t_vis12 * 1000; if (o.t_exp12 && o.t_out12) o.t_opc12 = o.t_exp12 / o.t_out12 * 1000; });
    return rows;
  });

  // trade by ISIC industry ($ thousand → $ bn). EVDS 2026 export rows are shifted between codes, so exports stop at Dec 2025.
  const XI = ['29', '14', '13', '24', '28', '27', '10', '20', '22', '19', '26'], MI = ['19', '24', '20', '21', '29', '28', '27', '26', '22'];
  calc('x_isic', ['bp_isx', 'bp_ism'], (x, m) => {
    const X = {}; srt(x).filter((r) => r.tarih < '2026').forEach((r) => { X[r.tarih] = r; });
    const rows = mk(m, (r) => { const o = {}, e = X[r.tarih];
      if (e && isN(e.IHRISICREV4_TT)) { XI.forEach((k) => { o['x' + k] = e['IHRISICREV4_' + k] / 1e6; }); o.xom = (e.IHRISICREV4_C - d3.sum(XI, (k) => z(e['IHRISICREV4_' + k]))) / 1e6; o.xnm = (e.IHRISICREV4_TT - e.IHRISICREV4_C) / 1e6; o.xt = e.IHRISICREV4_TT / 1e6; }
      MI.forEach((k) => { o['m' + k] = r['ITHISICREV4_' + k] / 1e6; }); o.mA = r.ITHISICREV4_A / 1e6; o.mB = r.ITHISICREV4_B / 1e6;
      o.mom = (r.ITHISICREV4_C - d3.sum(MI, (k) => z(r['ITHISICREV4_' + k]))) / 1e6; o.mo = (r.ITHISICREV4_TT - z(r.ITHISICREV4_A) - z(r.ITHISICREV4_B) - r.ITHISICREV4_C) / 1e6; o.mt = r.ITHISICREV4_TT / 1e6; return o; });
    return roll(rows, XI.map((k) => 'x' + k).concat(MI.map((k) => 'm' + k), ['xom', 'xnm', 'xt', 'mA', 'mB', 'mom', 'mo', 'mt']));
  });

  // gold ($ thousand → $ bn) and road freight crossings (thousand trucks). EVDS labels in the Ro-Ro group are swapped:
  // TIT* are Turkish trucks' import trips and YIH* foreign trucks' export trips (they match the per-country UND groups).
  calc('x_gold', ['bp_gold'], (g) => roll(mk(g, (r, z) => ({ gx: r.METALIHR_G971 / 1e6, gm: r.METALITH_G971 / 1e6, cx: r.METALIHR_G71 / 1e6, cm: r.METALITH_G71 / 1e6, gn: (r.METALITH_G971 - r.METALIHR_G971) / 1e6,
    xCH: z(r.AUIHRULKE_ISVI) / 1e6, xAE: z(r.AUIHRULKE_BIRL) / 1e6, xIQ: z(r.AUIHRULKE_IRAK) / 1e6, xGB: z(r.AUIHRULKE_INGI) / 1e6, mCH: z(r.AUITHULKE_ISVI) / 1e6, mAE: z(r.AUITHULKE_BIRL) / 1e6, mRU: z(r.AUITHULKE_RUSY) / 1e6, mZA: z(r.AUITHULKE_GAFR) / 1e6 })),
  ['gx', 'gm', 'cx', 'cm', 'gn', 'xCH', 'xAE', 'xIQ', 'xGB', 'mCH', 'mAE', 'mRU', 'mZA']));
  calc('x_und', ['bp_und'], (u) => roll(mk(u, (r) => { const o = { xtl: r.UNDNAKLIYERORO_TIHKARA / 1e3, xtr: r.UNDNAKLIYERORO_TIHRORO / 1e3, xfl: r.UNDNAKLIYERORO_YIHKARA / 1e3, xfr: r.UNDNAKLIYERORO_YIHRORO / 1e3,
    mtl: r.UNDNAKLIYERORO_TITKARA / 1e3, mtr: r.UNDNAKLIYERORO_TITRORO / 1e3, mfl: r.UNDNAKLIYERORO_YITKARA / 1e3, mfr: r.UNDNAKLIYERORO_YITRORO / 1e3 }; o.xall = o.xtl + o.xtr + o.xfl + o.xfr; o.mall = o.mtl + o.mtr + o.mfl + o.mfr; o.fsh = (o.xfl + o.xfr) / o.xall * 100; return o; }),
  ['xall', 'mall']).map((o, i, a) => { const p = a[i - 12]; if (p && p.xall12) o.xall_y = (o.xall12 / p.xall12 - 1) * 100; return o; }));

  // tourism by nationality (persons → mn) and by country of residence (quarterly, incl. citizens resident abroad)
  const NAT = [['RUSYA', 'ru'], ['ALMANYA', 'de'], ['INGILTERE', 'gb'], ['IRAN', 'ir'], ['BULGARISTAN', 'bg'], ['BELARUS', 'by']];
  calc('x_tou', ['tr_tou'], (t) => roll(mk(t, (r) => { const o = { tot: r.ODEMGZS_GTOPLAM / 1e6 }; NAT.forEach(([c, k]) => { o[k] = r['ODEMGZS_' + c] / 1e6; }); o.oth = o.tot - d3.sum(NAT, ([, k]) => z(o[k])); return o; }), ['tot', 'oth'].concat(NAT.map((x) => x[1]))));
  calc('x_touq', ['tr_touq'], (t) => mk(t, (r) => { const o = {}; [['476', 'Germany'], ['489', 'Russia'], ['478', 'United Kingdom'], ['503', 'Iran'], ['475', 'Netherlands'], ['474', 'France'], ['499', 'United States'], ['488', 'Ukraine']].forEach(([c, n]) => { o[n] = r['TURIZMYZSY_GK378331' + c] / 1e6; }); return o; }));

  // FDI: equity capital flows ($ mn → $ bn, 12m), stocks (annual), immediate vs ultimate investor
  calc('x_fdi', ['fdi_in', 'fdi_out'], (a, b) => {
    const O = {}; srt(b).forEach((r) => { O[r.tarih] = r; });
    const rows = mk(a, (r) => { const q = O[r.tarih] || {}; return { agri: r.YD01 / 1e3, manu: r.YD05 / 1e3, ener: r.YD20 / 1e3, oind: (r.YD03 - r.YD05 - r.YD20) / 1e3, finc: r.YD28 / 1e3, rest: r.YD33 / 1e3, osrv: (r.YD22 - r.YD28 - r.YD33) / 1e3, tin: r.YD43 / 1e3,
      eu: r.YD001 / 1e3, de: r.YD002_DE / 1e3, nl: r.YD011_NL / 1e3, gulf: r.YD077 / 1e3, asia: (r.YD073 - r.YD077) / 1e3, am: r.YD058 / 1e3, us: r.YD060_US / 1e3, af: r.YD043 / 1e3, ow: (r.YD109 - r.YD001 - r.YD073 - r.YD058 - r.YD043) / 1e3,
      tout: q.YI43 / 1e3, o_ind: q.YI03 / 1e3, o_srv: q.YI22 / 1e3, o_fin: q.YI28 / 1e3, o_eu: q.YI001 / 1e3, o_nl: q.YI011_NL / 1e3, o_as: q.YI073 / 1e3, o_ow: (q.YI109 - q.YI001 - q.YI073) / 1e3 }; });
    roll(rows, ['agri', 'manu', 'ener', 'oind', 'finc', 'rest', 'osrv', 'tin', 'eu', 'de', 'nl', 'gulf', 'asia', 'am', 'us', 'af', 'ow', 'tout', 'o_ind', 'o_srv', 'o_fin', 'o_eu', 'o_nl', 'o_as', 'o_ow']);
    rows.forEach((o) => { if (isN(o.tin12) && isN(o.tout12)) o.net12 = o.tin12 - o.tout12; });
    return rows;
  });
  calc('x_fdis', ['fdi_stk'], (s) => mk(s, (r) => ({ agri: r.YDYDYSEKTOR_YY1 / 1e3, ind: r.YDYDYSEKTOR_YY3 / 1e3, fin: r.YDYDYSEKTOR_YY28 / 1e3, osrv: (r.YDYDYSEKTOR_YY22 - r.YDYDYSEKTOR_YY28) / 1e3, tin: r.YDYDYSEKTOR_YY44 / 1e3,
    eu: r.YDYDYULKE_EU / 1e3, nl: r.YDYDYULKE_NL / 1e3, asia: r.YDYDYULKE_ASI / 1e3, tout: r.YIYDYSEKTOR_YY44 / 1e3, osv: r.YIYDYSEKTOR_YY22 / 1e3 })));

  // residents' portfolio assets abroad (quarterly stocks, $ mn → $ bn) and debt securities issued abroad (monthly flows)
  calc('x_prt', ['prt'], (p) => mk(p, (r) => ({ eqb: r.PYASENS_K4 / 1e3, eqh: r.PYASENS_K8 / 1e3, eqo: (r.PYASENS_K5 - r.PYASENS_K8) / 1e3, bond: r.PYASENS_K10 / 1e3, mm: z(r.PYASENS_K16) / 1e3, tot: r.PYASENS_K19 / 1e3,
    deu: r.PYASCOG_K1 / 1e3, dam: r.PYASCOG_K3 / 1e3, das: r.PYASCOG_K4 / 1e3, dot: (r.PYASCOG_K7 - r.PYASCOG_K1 - r.PYASCOG_K3 - r.PYASCOG_K4) / 1e3,
    eeu: r.PYASCOG_K8 / 1e3, eam: r.PYASCOG_K10 / 1e3, eas: r.PYASCOG_K11 / 1e3, eot: (r.PYASCOG_K14 - r.PYASCOG_K8 - r.PYASCOG_K10 - r.PYASCOG_K11) / 1e3 })));
  calc('x_eb', ['prt_eb'], (e) => roll(mk(e, (r, z) => ({ iss: z(r.ODEYDIEBS_A1) / 1e3, gg: z(r.ODEYDIEBS_A112) / 1e3, bk: z(r.ODEYDIEBS_A113) / 1e3, co: z(r.ODEYDIEBS_A114) / 1e3, st: z(r.ODEYDIEBS_A12) / 1e3, rep: z(r.ODEYDIEBS_A2) / 1e3, int: z(r.ODEYDIEBS_A3) / 1e3 })),
  ['iss', 'gg', 'bk', 'co', 'st', 'rep', 'int']).map((o) => { if (isN(o.iss12) && isN(o.rep12)) o.net12 = o.iss12 - o.rep12; return o; }));

  // external debt composition (quarterly stocks, $ mn → $ bn)
  calc('x_edq', ['ed_cur', 'ed_ins', 'ed_crt', 'ed_poz', 'ed_rm'], (cu, ins, crt, poz, rm) => {
    const by = (rows) => { const o = {}; srt(rows).forEach((r) => { o[r.tarih] = r; }); return o; };
    const I = by(ins), T = by(crt), Z = by(poz), R = by(rm);
    return mk(cu, (r, z) => {
      const i = I[r.tarih] || {}, t = T[r.tarih] || {}, p = Z[r.tarih] || {}, m = R[r.tarih] || {}, tot = r.BRUTDBDOVKOMP_G1;
      const sec = d3.sum(['G5', 'G12', 'G33', 'G39', 'G46', 'G52'], (g) => z(i['BRUTDBSDDS_' + g])), loan = d3.sum(['G6', 'G13', 'G34', 'G40', 'G47', 'G53'], (g) => z(i['BRUTDBSDDS_' + g])), trc = z(i.BRUTDBSDDS_G48) + z(i.BRUTDBSDDS_G54);
      const o2 = { tot: tot / 1e3, usd: r.BRUTDBDOVKOMP_G2 / 1e3, eur: r.BRUTDBDOVKOMP_G3 / 1e3, try: r.BRUTDBDOVKOMP_G6 / 1e3, ocur: (z(r.BRUTDBDOVKOMP_G4) + z(r.BRUTDBDOVKOMP_G5) + z(r.BRUTDBDOVKOMP_G7)) / 1e3 };
      if (isN(i.BRUTDBSDDS_G12)) Object.assign(o2, { sec: sec / 1e3, loan: loan / 1e3, trc: trc / 1e3, dep: (tot - sec - loan - trc) / 1e3 });
      if (isN(t.BRUTDBALACAKLITP_G1)) Object.assign(o2, { c_pr: (t.BRUTDBALACAKLITP_G3 + t.BRUTDBALACAKLITP_G9) / 1e3, c_of: (z(t.BRUTDBALACAKLITP_G6) + t.BRUTDBALACAKLITP_G16 - z(t.BRUTDBALACAKLITP_G23)) / 1e3, c_imf: z(t.BRUTDBALACAKLITP_G23) / 1e3, c_sc: (z(t.BRUTDBALACAKLITP_G7) + t.BRUTDBALACAKLITP_G27) / 1e3, c_wb: z(t.BRUTDBALACAKLITP_G25) / 1e3 });
      if (isN(p.BRUTDBORCOZEL_G1)) Object.assign(o2, { p_bl: p.BRUTDBORCOZEL_G4 / 1e3, p_bb: p.BRUTDBORCOZEL_G5 / 1e3, p_nb: p.BRUTDBORCOZEL_G6 / 1e3, p_cl: (p.BRUTDBORCOZEL_G11 + z(p.BRUTDBORCOZEL_G12)) / 1e3, p_ct: z(p.BRUTDBORCOZEL_G13) / 1e3, p_cb: z(p.BRUTDBORCOZEL_G14) / 1e3, p_t: p.BRUTDBORCOZEL_G1 / 1e3, p_st: p.BRUTDBORCOZEL_G15 / p.BRUTDBORCOZEL_G1 * 100 });
      if (isN(m.KALVADBG_K18)) Object.assign(o2, { r_pub: m.KALVADBG_K1 / 1e3, r_cb: m.KALVADBG_K12 / 1e3, r_pf: (m.KALVADBG_K13 - m.KALVADBG_K17) / 1e3, r_pn: m.KALVADBG_K17 / 1e3, r_t: m.KALVADBG_K18 / 1e3 });
      return o2;
    });
  });
  // the borrower × creditor matrix needs objects; keep it in its own calc
  calc('x_mx', ['ed_crk', 'ed_cro', 'ed_crc'], (k, o, c) => {
    const last = (rows) => srt(rows).filter((r) => Object.keys(r).some((x) => x.endsWith('_G1') && isN(r[x]))).pop();
    const f = (r, pfx) => { if (!r) return null; const g = (n) => z(r[pfx + n]); const pr = g('G3') + g('G9'), of = g('G6') + g('G16'), tt = g('G1'); return { date: r.tarih, st: (g('G3') + g('G6') + g('G7')) / 1e3, pr: pr / 1e3, of: of / 1e3, sc: (tt - pr - of) / 1e3, t: tt / 1e3 }; };
    return [['Public sector', f(last(k), 'BRUTDBALACAKLIKAMU_')], ['Central bank', f(last(c), 'BRUTDBALACAKLITCMB_')], ['Private sector', f(last(o), 'BRUTDBALACAKLIOZEL_')]].filter((x) => x[1]).map(([n, v]) => Object.assign({ name: n }, v));
  });
  // short-term debt by original maturity (monthly stocks) and debt service (monthly flows)
  calc('x_stm', ['ed_stm'], (s) => mk(s, (r) => ({ cb: r.KVDB01 / 1e3, gg: r.KVDB06 / 1e3, bfx: r.KVDB08 / 1e3, bdtl: r.KVDB09 / 1e3, bdep: r.KVDB10 / 1e3, btl: r.KVDB11 / 1e3, imp: r.KVDB14 / 1e3, pre: r.KVDB15 / 1e3, ol: r.KVDB16 / 1e3, tot: r.KVDB19 / 1e3 })));
  calc('x_ds', ['ed_ds'], (d) => roll(mk(d, (r, z) => ({ pgg: z(r.TODEAPARA_A12) / 1e3, pbk: z(r.TODEAPARA_A13) / 1e3, pot: z(r.TODEAPARA_A14) / 1e3, int: (z(r.TODEDFAIZ_A11) + z(r.TODEDFAIZ_A12)) / 1e3,
    dgg: z(r.TEVDSUV_A2) / 1e3, dbk: z(r.TEVDSUV_A3) / 1e3, dot: z(r.TEVDSUV_A4) / 1e3 })), ['pgg', 'pbk', 'pot', 'int', 'dgg', 'dbk', 'dot']).map((o) => { if (isN(o.pgg12)) { o.prin12 = o.pgg12 + o.pbk12 + o.pot12; o.draw12 = o.dgg12 + o.dbk12 + o.dot12; } return o; }));
  calc('x_wk', ['ed_wk'], (w) => mk(w, (r) => ({ tot: r.D1TOP, tr: r.D2HAZ, oth: r.D3DIG, cb: r.D4TCMB, imf: r.D5IMF })));
  calc('x_res', ['rs_lr'], (s) => mk(s, (r) => typeof r.AB_B6 !== 'number' ? { rdk: r.RKDRK01 } : ({ fx: r.AB_B2 / 1e3, gold: r.AB_B1 / 1e3, bank: r.AB_B3 / 1e3, tot: r.AB_B6 / 1e3, off: r.AB_B4 / 1e3, rdk: r.RKDRK01 })));
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const S = (v, d) => { if (v == null || isNaN(v)) return '—'; const zz = Math.abs(v) < 0.5 * Math.pow(10, -(d == null ? 1 : d)); return (zz ? '' : v > 0 ? '+' : '−') + N(zz ? 0 : Math.abs(v), d); };
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const has = (k) => (r) => typeof r[k] === 'number' && !isNaN(r[k]);
  const lastOf = (id, k) => { const r = rows(id).filter(has(k)); return r.length ? r[r.length - 1] : null; };
  const prevOf = (id, k, n) => { const r = rows(id).filter(has(k)); return r.length > n ? r[r.length - 1 - n] : null; };
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone, r.inv); });
  const fail = (el, msg) => { d3.select(el).selectAll('*').remove(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const PD = (s) => TT.parseD(s);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ML = (s) => { const d = typeof s === 'string' ? PD(s) : s; return MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const QL = (d) => { d = typeof d === 'string' ? PD(d) : d; return 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) + ' ' + d.getUTCFullYear(); };
  const YL = (d) => String((typeof d === 'string' ? PD(d) : d).getUTCFullYear());
  const MY = (d) => MON[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2);
  const M12 = { tipDate: (x) => '12m to ' + ML(x), pad: 0.15, xFmt: MY };
  const MM = { tipDate: ML, pad: 0.15, xFmt: MY };
  const QQ = { tipDate: QL, pad: 0.2, xFmt: QL };
  const line = (name, id, k, color, o) => Object.assign({ name, color, values: rows(id).filter(has(k)).map((r) => ({ x: PD(r.date), y: r[k] })) }, o || {});
  // stacked bars from rows of a calc: keys [{key,label,color}], o.lineKey draws a line; o.from trims the start
  const ST = (el, id, k, keys, o) => { let r = rows(id).filter(has(k)); if (o.from) r = r.filter((x) => x.date >= o.from); if (o.last) r = r.slice(-o.last); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: Object.fromEntries(keys.map((q) => [q.key, x[q.key]])), line: o.lineKey ? x[o.lineKey] : null })), keys, o); };
  const bn = { yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$' };
  const bn2 = { yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn' };
  const A = (...o) => Object.assign({}, ...o);
  // simple table into a tbody: rows of [cells], first cell label; numbers get class r
  const tbl = (tb, data, cap, capText) => { tb.replaceChildren(); data.forEach((cells) => { const tr = tb.insertRow(); cells.forEach((c, j) => { const td = tr.insertCell(); const v = c && typeof c === 'object' ? c : { t: c }; td.textContent = v.t; td.className = j === 0 ? (String(v.t).startsWith('  ') ? 'mu' : 'hi') : 'r' + (v.k ? ' ' + v.k : ''); if ('tone' in v) tone(td, v.tone, v.inv); }); }); const c2 = tb.closest('table').previousElementSibling; if (c2 && c2.dataset.cap && capText) c2.textContent = capText; };

  // ---- second KPI row ----
  kv('x-k-fdi', () => { const r = lastOf('x_fdi', 'tin12'); return r && { text: '$' + N(r.tin12, 1) + ' bn' }; });
  kv('x-k-fdi-c', () => { const r = lastOf('x_fdi', 'tin12'), p = prevOf('x_fdi', 'tin12', 12); return r && { text: 'FDI equity inflows, 12m to ' + ML(r.date) + (p ? ' · yr ago ' + N(p.tin12, 1) : '') }; });
  kv('x-k-vis', () => { const r = lastOf('x_tou', 'tot12'); return r && { text: N(r.tot12, 1) + ' mn' }; });
  kv('x-k-vis-c', () => { const r = lastOf('x_tou', 'tot12'), p = prevOf('x_tou', 'tot12', 12); return r && { text: 'foreign visitors, 12m · ' + (p ? S((r.tot12 / p.tot12 - 1) * 100, 1) + '% y/y' : ''), tone: p ? r.tot12 - p.tot12 : 0 }; });
  kv('x-k-eb', () => { const r = lastOf('x_eb', 'iss12'); return r && { text: '$' + N(r.iss12, 1) + ' bn' }; });
  kv('x-k-eb-c', () => { const r = lastOf('x_eb', 'net12'); return r && { text: 'bonds issued abroad, 12m · net of repayments ' + S(r.net12, 1), tone: r.net12 }; });
  kv('x-k-gold', () => { const r = lastOf('x_gold', 'gn12'); return r && { text: S(r.gn12, 1) + ' bn', tone: r.gn12, inv: true }; });
  kv('x-k-gold-c', () => { const r = lastOf('x_gold', 'gn12'); return r && { text: 'net gold imports, 12m to ' + ML(r.date) }; });
  kv('x-k-usd', () => { const r = lastOf('x_edq', 'usd'); return r && { text: N(r.usd / r.tot * 100, 0) + '% USD' }; });
  kv('x-k-usd-c', () => { const r = lastOf('x_edq', 'usd'); return r && { text: 'EUR ' + N(r.eur / r.tot * 100, 0) + '% · TRY ' + N(r.try / r.tot * 100, 0) + '% of ext. debt · ' + QL(r.date) }; });
  kv('x-k-ds', () => { const r = lastOf('x_ds', 'prin12'); return r && { text: '$' + N(r.prin12 + r.int12, 1) + ' bn' }; });
  kv('x-k-ds-c', () => { const r = lastOf('x_ds', 'prin12'); return r && { text: 'LT principal + interest paid, 12m · ' + ML(r.date) }; });

  // ---- story, part 2 ----
  dash.draw('x-story', (el) => {
    el.replaceChildren();
    const s = lastOf('x_srv', 'srv12'), sp = prevOf('x_srv', 'srv12', 12), t = lastOf('x_tou', 'tot12'), f = lastOf('x_fdi', 'tin12'), g = lastOf('x_gold', 'gn12'), d = lastOf('x_edq', 'sec'), e = lastOf('x_eb', 'iss12'), p = lastOf('x_prt', 'tot'), pp = prevOf('x_prt', 'tot', 4);
    const out = [];
    if (s) { const parts = [['travel', s.travel12], ['transport', s.transp12], ['ICT', s.ict12], ['other business services', s.biz12], ['insurance & finance', s.fin12]].sort((a, b) => b[1] - a[1]); out.push(['SERVICES', 'The services surplus was ' + S(s.srv12, 1) + ' bn$ over 12 months (a year earlier ' + S(sp && sp.srv12, 1) + '). Biggest earners: ' + parts.slice(0, 2).map((x) => x[0] + ' ' + S(x[1], 1)).join(', ') + '; biggest drain: ' + parts[parts.length - 1][0] + ' ' + S(parts[parts.length - 1][1], 1) + '. Net investment income ' + S(s.inv12, 1) + '.']); }
    if (t) { const top = [['Russia', t.ru12], ['Germany', t.de12], ['UK', t.gb12], ['Iran', t.ir12], ['Bulgaria', t.bg12]].sort((a, b) => b[1] - a[1]); out.push(['VISITORS', N(t.tot12, 1) + ' mn foreign visitors in the 12 months to ' + ML(t.date) + '; ' + top.slice(0, 3).map((x) => x[0] + ' ' + N(x[1], 1) + ' mn').join(', ') + '.' + (s && s.t_pc12 ? ' Each departing visitor spent about $' + N(s.t_pc12, 0) + '.' : '')]); }
    if (f) out.push(['FDI', 'Foreign direct equity inflows were $' + N(f.tin12, 1) + ' bn over 12 months, Turkish firms invested $' + N(f.tout12, 1) + ' bn abroad (net ' + S(f.net12, 1) + '). Europe supplied ' + N(f.eu12 / f.tin12 * 100, 0) + '% of inflows.']);
    if (g) out.push(['GOLD', 'Net non-monetary gold imports were ' + S(g.gn12, 1) + ' bn$ over 12 months (imports ' + N(g.gm12, 1) + ', exports ' + N(g.gx12, 1) + ').']);
    if (d) out.push(['DEBT MIX', 'Of the $' + N(d.tot, 0) + ' bn external debt (' + QL(d.date) + '), ' + N(d.usd / d.tot * 100, 0) + '% is in dollars and ' + N(d.eur / d.tot * 100, 0) + '% in euros; loans make up ' + N(d.loan / d.tot * 100, 0) + '%, bonds ' + N(d.sec / d.tot * 100, 0) + '%, trade credit ' + N(d.trc / d.tot * 100, 0) + '%.' + (e ? ' Turkish borrowers issued $' + N(e.iss12, 1) + ' bn of bonds abroad in 12 months.' : '')]);
    if (p) out.push(['ASSETS ABROAD', 'Residents hold $' + N(p.tot, 1) + ' bn of foreign shares and bonds' + (pp ? ' (' + S(p.tot - pp.tot, 1) + ' over a year)' : '') + ', households $' + N(p.eqh, 1) + ' bn of it in equities.']);
    out.forEach(([k, txt]) => { const p2 = document.createElement('p'); p2.className = 'story'; const b = document.createElement('b'); b.textContent = k; p2.appendChild(b); p2.appendChild(document.createTextNode(' ' + txt)); el.appendChild(p2); });
  });

  // ---- CAB 6–8: services and income ----
  const SK = [{ key: 'travel12', label: 'Travel (tourism)', color: '#2ee66b' }, { key: 'transp12', label: 'Transport', color: '#3cc8f0' }, { key: 'build12', label: 'Construction, repairs, processing', color: '#ffa028' }, { key: 'ict12', label: 'Telecom, computer & information', color: '#c86bff' }, { key: 'fin12', label: 'Insurance & financial', color: '#ff6b9a' }, { key: 'biz12', label: 'Other business services', color: '#ff4545' }, { key: 'so12', label: 'Other (personal, government)', color: '#8a8a8a' }];
  dash.draw('x-c-srv', (el) => ST(el, 'x_srv', 'srv12', SK, A({ height: 300, lineKey: 'srv12', lineLabel: 'Services balance (12m)', lineColor: '#e8e8e8' }, bn, M12)));
  const IK = [{ key: 'inv12', label: 'Investment income (interest, dividends, reinvested earnings)', color: '#c86bff' }, { key: 'po12', label: 'Compensation of employees & other', color: '#8a8a8a' }];
  dash.draw('x-c-inc', (el) => ST(el, 'x_srv', 'prim12', IK, A({ height: 260, lineKey: 'prim12', lineLabel: 'Primary income balance (12m)', lineColor: '#e8e8e8' }, bn, M12)));
  dash.draw('x-c-int', (el) => TT.chart(el, [line('Interest received (12m)', 'x_srv', 'int_in12', '#2ee66b', { width: 2.2 }), line('Interest paid (12m)', 'x_srv', 'int_out12', '#ff4545', { width: 2.2 }), line('Workers’ remittances (12m)', 'x_srv', 'remit12', '#ffd23c', { dash: true })], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' bn$' }));

  // ---- TRD 8–12: industry, gold, road freight ----
  const XK = [{ key: 'x2912', label: 'Motor vehicles', color: '#3cc8f0' }, { key: 'x2412', label: 'Basic metals', color: '#8a8a8a' }, { key: 'x1412', label: 'Apparel', color: '#ff6b9a' }, { key: 'x1312', label: 'Textiles', color: '#c86bff' }, { key: 'x2812', label: 'Machinery', color: '#4f7cff' }, { key: 'x2712', label: 'Electrical equipment', color: '#ffd23c' }, { key: 'x1012', label: 'Food', color: '#2ee66b' }, { key: 'x2012', label: 'Chemicals', color: '#ffa028' }, { key: 'x2212', label: 'Rubber & plastics', color: '#a0522d' }, { key: 'x1912', label: 'Refined petroleum', color: '#ff4545' }, { key: 'x2612', label: 'Electronics', color: '#00b3a4' }, { key: 'xom12', label: 'Other manufacturing', color: '#5a5a5a' }, { key: 'xnm12', label: 'Agriculture & mining', color: '#3a3a3a' }];
  dash.draw('x-t-xind', (el) => ST(el, 'x_isic', 'xt12', XK, A({ height: 330, lineKey: 'xt12', lineLabel: 'Total exports (12m)', lineColor: '#e8e8e8' }, bn2, M12)));
  const MK = [{ key: 'mB12', label: 'Energy & mining (crude, gas, ores)', color: '#ff4545' }, { key: 'm1912', label: 'Refined petroleum', color: '#ff8c42' }, { key: 'm2412', label: 'Basic metals (incl. gold refining)', color: '#ffd23c' }, { key: 'm2012', label: 'Chemicals', color: '#ffa028' }, { key: 'm2112', label: 'Pharmaceuticals', color: '#ff6b9a' }, { key: 'm2912', label: 'Motor vehicles & parts', color: '#3cc8f0' }, { key: 'm2812', label: 'Machinery', color: '#4f7cff' }, { key: 'm2712', label: 'Electrical equipment', color: '#c86bff' }, { key: 'm2612', label: 'Electronics', color: '#00b3a4' }, { key: 'm2212', label: 'Rubber & plastics', color: '#a0522d' }, { key: 'mA12', label: 'Agriculture', color: '#2ee66b' }, { key: 'mom12', label: 'Other manufacturing', color: '#5a5a5a' }, { key: 'mo12', label: 'Other', color: '#3a3a3a' }];
  dash.draw('x-t-mind', (el) => ST(el, 'x_isic', 'mt12', MK, A({ height: 330, lineKey: 'mt12', lineLabel: 'Total imports (12m)', lineColor: '#e8e8e8' }, bn2, M12)));
  dash.draw('x-t-gold', (el) => TT.chart(el, [line('Gold imports (12m)', 'x_gold', 'gm12', '#ffd23c', { width: 2.4 }), line('Gold exports (12m)', 'x_gold', 'gx12', '#2ee66b', { width: 2.4 }), line('Net gold imports (12m)', 'x_gold', 'gn12', '#ff4545', { width: 2, area: true }), line('Chapter 71 imports (12m)', 'x_gold', 'cm12', '#8a8a8a', { dash: true })], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' bn$', refs: [{ y: 0, label: '' }] }));
  dash.draw('x-t-goldp', (tb) => {
    const r = lastOf('x_gold', 'mCH12'), p = prevOf('x_gold', 'mCH12', 12); if (!r) return;
    const row = (lbl, k, inv) => [lbl, { t: N(r[k], 2), k: 'yl' }, p ? { t: S(r[k] - p[k], 2), tone: r[k] - p[k], inv } : '—', { t: N(r[k] / (k[0] === 'm' ? r.gm12 : r.gx12) * 100, 0) + '%' }];
    tbl(tb, [row('Imports from Switzerland', 'mCH12', true), row('Imports from UAE', 'mAE12', true), row('Imports from Russia', 'mRU12', true), row('Imports from South Africa', 'mZA12', true), row('Exports to Switzerland', 'xCH12'), row('Exports to UAE', 'xAE12'), row('Exports to Iraq', 'xIQ12'), row('Exports to United Kingdom', 'xGB12')], true, '12 months to ' + ML(r.date) + ', $ bn · change on a year earlier · share of all gold imports/exports');
  });
  const UK = [{ key: 'xtl', label: 'Turkish trucks, by land', color: '#ff4545' }, { key: 'xtr', label: 'Turkish trucks, Ro-Ro', color: '#ff8c42' }, { key: 'xfl', label: 'Foreign trucks, by land', color: '#3cc8f0' }, { key: 'xfr', label: 'Foreign trucks, Ro-Ro', color: '#4f7cff' }];
  dash.draw('x-t-und', (el) => ST(el, 'x_und', 'xall', UK, A({ height: 270, yFmt: (v) => N(v, 0) + 'k', tipFmt: (v) => N(v, 1) + 'k trips', lineKey: 'mall', lineLabel: 'Import trips (all trucks)', lineColor: '#e8e8e8' }, MM)));
  dash.draw('x-t-undy', (el) => TT.chart(el, [line('Export truck trips, 12m, % y/y', 'x_und', 'xall_y', '#ffa028', { width: 2.4 }), line('Foreign trucks’ share of export trips, %', 'x_und', 'fsh', '#3cc8f0', { dash: true })], { height: 270, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 0, label: '' }] }));

  // ---- TOU: tourism ----
  const NK = [{ key: 'ru12', label: 'Russia', color: '#ff4545' }, { key: 'de12', label: 'Germany', color: '#ffd23c' }, { key: 'gb12', label: 'United Kingdom', color: '#3cc8f0' }, { key: 'ir12', label: 'Iran', color: '#2ee66b' }, { key: 'bg12', label: 'Bulgaria', color: '#c86bff' }, { key: 'by12', label: 'Belarus', color: '#ff8c42' }, { key: 'oth12', label: 'All other', color: '#5a5a5a' }];
  dash.draw('x-u-nat', (el) => ST(el, 'x_tou', 'tot12', NK, A({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' mn', lineKey: 'tot12', lineLabel: 'All foreign visitors (12m)', lineColor: '#e8e8e8' }, M12)));
  dash.draw('x-u-bal', (el) => TT.chart(el, [line('Travel revenue (12m)', 'x_srv', 't_rev12', '#2ee66b', { width: 2.4 }), line('Travel spending abroad (12m)', 'x_srv', 't_exp12', '#ff4545', { width: 2.4 }), line('Travel balance (12m)', 'x_srv', 'travel12', '#ffd23c', { width: 2, area: true })], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' bn$' }));
  dash.draw('x-u-pc', (el) => TT.chart(el, [line('Spend per departing visitor, $ (12m)', 'x_srv', 't_pc12', '#2ee66b', { width: 2.4 }), line('Spend per resident travelling abroad, $ (12m)', 'x_srv', 't_opc12', '#ff4545', { width: 2.4 })], { height: 260, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 0) }));
  dash.draw('x-u-out', (el) => TT.chart(el, [line('Departing visitors incl. citizens resident abroad, mn (12m)', 'x_srv', 't_vis12', '#3cc8f0', { width: 2.4 }), line('Residents travelling abroad, mn (12m)', 'x_srv', 't_out12', '#ff8c42', { width: 2.4 })], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' mn' }));
  dash.draw('x-u-res', (tb) => {
    const r = rows('x_touq').filter(has('Germany')); if (r.length < 8) return;
    const a = r.slice(-4), b = r.slice(-8, -4), C = ['Germany', 'Russia', 'United Kingdom', 'Iran', 'Netherlands', 'France', 'United States', 'Ukraine'];
    const sum = (w, c) => d3.sum(w, (x) => x[c]);
    tbl(tb, C.map((c) => sum(a, c)).map((v, i) => [C[i], { t: N(v, 2), k: 'yl' }, { t: N(sum(b, C[i]), 2) }, { t: S((v / sum(b, C[i]) - 1) * 100, 1) + '%', tone: v - sum(b, C[i]) }]).sort((x, y) => Number(y[1].t.replace(/,/g, '')) - Number(x[1].t.replace(/,/g, ''))), true, 'Visitors by country of residence, incl. Turkish citizens living there, mn · four quarters to ' + QL(a[3].date) + ' vs the four before');
  });

  // ---- FDI ----
  const FSK = [{ key: 'manu12', label: 'Manufacturing', color: '#3cc8f0' }, { key: 'ener12', label: 'Energy', color: '#ffd23c' }, { key: 'oind12', label: 'Mining & other industry', color: '#8a8a8a' }, { key: 'finc12', label: 'Finance & insurance', color: '#c86bff' }, { key: 'rest12', label: 'Real estate activities', color: '#ff8c42' }, { key: 'osrv12', label: 'Other services (trade, ICT, transport…)', color: '#2ee66b' }, { key: 'agri12', label: 'Agriculture', color: '#a0522d' }];
  dash.draw('x-f-sec', (el) => ST(el, 'x_fdi', 'tin12', FSK, A({ height: 300, lineKey: 'tin12', lineLabel: 'Total FDI equity inflows (12m)', lineColor: '#e8e8e8' }, bn2, M12)));
  const FCK = [{ key: 'eu12', label: 'Europe', color: '#3cc8f0' }, { key: 'gulf12', label: 'Gulf states', color: '#ffd23c' }, { key: 'asia12', label: 'Other Asia', color: '#ff4545' }, { key: 'am12', label: 'Americas', color: '#2ee66b' }, { key: 'af12', label: 'Africa', color: '#a0522d' }, { key: 'ow12', label: 'Other / unallocated', color: '#5a5a5a' }];
  dash.draw('x-f-ctry', (el) => ST(el, 'x_fdi', 'tin12', FCK, A({ height: 300, lineKey: 'tin12', lineLabel: 'Total (12m)', lineColor: '#e8e8e8' }, bn2, M12)));
  dash.draw('x-f-net', (el) => TT.chart(el, [line('Inward equity inflows (12m)', 'x_fdi', 'tin12', '#2ee66b', { width: 2.4 }), line('Outward: Turkish firms investing abroad (12m)', 'x_fdi', 'tout12', '#ff4545', { width: 2.4 }), line('Net (12m)', 'x_fdi', 'net12', '#ffd23c', { width: 2, area: true })], { height: 260, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' bn$', refs: [{ y: 0, label: '' }] }));
  const FOK = [{ key: 'o_eu12', label: 'To Europe', color: '#3cc8f0' }, { key: 'o_as12', label: 'To Asia', color: '#ff4545' }, { key: 'o_ow12', label: 'Elsewhere', color: '#5a5a5a' }];
  dash.draw('x-f-out', (el) => ST(el, 'x_fdi', 'tout12', FOK, A({ height: 260, lineKey: 'o_nl12', lineLabel: 'of which the Netherlands', lineColor: '#ffd23c' }, bn2, M12)));
  const FTK = [{ key: 'ind', label: 'Industry', color: '#3cc8f0' }, { key: 'fin', label: 'Finance & insurance', color: '#c86bff' }, { key: 'osrv', label: 'Other services', color: '#2ee66b' }, { key: 'agri', label: 'Agriculture', color: '#a0522d' }];
  dash.draw('x-f-stk', (el) => ST(el, 'x_fdis', 'tin', FTK, { height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'tout', lineLabel: 'Turkish FDI stock abroad', lineColor: '#ffd23c', tipDate: YL, xFmt: YL, pad: 0.25 }));
  dash.draw('x-f-ult', (tb) => {
    const r = rows('fdi_ult').filter((x) => typeof x.YDYDYULKENIHAI_TWR === 'number'); const s = rows('fdi_stk'); if (!r.length) return;
    const u = r[r.length - 1], im = s.find((x) => x.tarih === u.tarih) || {}, T = u.YDYDYULKENIHAI_TWR, TI = im.YDYDYULKE_TWR;
    const row = (lbl, a, b) => [lbl, { t: a == null ? '—' : N(a / TI * 100, 0) + '%' }, { t: b == null ? '—' : N(b / T * 100, 0) + '%', k: 'yl' }];
    tbl(tb, [row('Europe', im.YDYDYULKE_EU, u.YDYDYULKENIHAI_EU), row('  of which the Netherlands', im.YDYDYULKE_NL, null), row('Asia', im.YDYDYULKE_ASI, u.YDYDYULKENIHAI_ASI), row('Americas', null, u.YDYDYULKENIHAI_AM), row('  of which the United States', null, u.YDYDYULKENIHAI_US), row('Türkiye (round-tripping)', null, u.YDYDYULKENIHAI_TR)], true,
      'Inward FDI stock, end-' + YL(u.tarih) + ' ($' + N(T / 1e3, 0) + ' bn): share by immediate investor country vs ultimate owner');
  });

  // ---- PRT: residents' portfolio assets & bonds issued abroad ----
  const PK = [{ key: 'eqh', label: 'Equities: households', color: '#2ee66b' }, { key: 'eqo', label: 'Equities: firms & brokers', color: '#00b3a4' }, { key: 'eqb', label: 'Equities: banks', color: '#c86bff' }, { key: 'bond', label: 'Bonds & notes', color: '#3cc8f0' }, { key: 'mm', label: 'Money-market paper', color: '#8a8a8a' }];
  dash.draw('x-p-ins', (el) => ST(el, 'x_prt', 'tot', PK, A({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn', lineKey: 'tot', lineLabel: 'Total portfolio assets abroad', lineColor: '#e8e8e8' }, QQ)));
  const GK = [{ key: 'eam', label: 'Equities: Americas', color: '#2ee66b' }, { key: 'eeu', label: 'Equities: Europe', color: '#00b3a4' }, { key: 'eas', label: 'Equities: Asia', color: '#a0522d' }, { key: 'eot', label: 'Equities: other', color: '#5a5a5a' }, { key: 'dam', label: 'Bonds: Americas', color: '#3cc8f0' }, { key: 'deu', label: 'Bonds: Europe', color: '#4f7cff' }, { key: 'das', label: 'Bonds: Asia', color: '#ffd23c' }, { key: 'dot', label: 'Bonds: other & intl. orgs', color: '#8a8a8a' }];
  dash.draw('x-p-geo', (el) => ST(el, 'x_prt', 'tot', GK, A({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn' }, QQ)));
  const EK = [{ key: 'gg12', label: 'Treasury (eurobonds)', color: '#3cc8f0' }, { key: 'bk12', label: 'Banks', color: '#c86bff' }, { key: 'co12', label: 'Corporates', color: '#ffa028' }, { key: 'st12', label: 'Short-term paper', color: '#8a8a8a' }];
  dash.draw('x-p-eb', (el) => ST(el, 'x_eb', 'iss12', EK, A({ height: 280, lineKey: 'rep12', lineLabel: 'Principal repaid on bonds abroad (12m)', lineColor: '#ff4545' }, bn2, M12)));
  dash.draw('x-p-ebm', (el) => { const r = rows('x_eb').slice(-36); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { gg: x.gg, bk: x.bk, co: x.co, st: x.st }, line: x.rep })), [{ key: 'gg', label: 'Treasury', color: '#3cc8f0' }, { key: 'bk', label: 'Banks', color: '#c86bff' }, { key: 'co', label: 'Corporates', color: '#ffa028' }, { key: 'st', label: 'Short-term', color: '#8a8a8a' }], A({ height: 280, yFmt: (v) => N(v, 1), tipFmt: (v) => '$' + N(v, 2) + ' bn', lineLabel: 'Principal repaid', lineColor: '#ff4545' }, MM)); });

  // ---- EXD 7–16 ----
  const CK = [{ key: 'usd', label: 'US dollar', color: '#2ee66b' }, { key: 'eur', label: 'Euro', color: '#3cc8f0' }, { key: 'try', label: 'Turkish lira', color: '#ff4545' }, { key: 'ocur', label: 'Yen, SDR & other', color: '#8a8a8a' }];
  dash.draw('x-d-cur', (el) => ST(el, 'x_edq', 'usd', CK, A({ height: 270, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, QQ)));
  const NK2 = [{ key: 'loan', label: 'Loans', color: '#c86bff' }, { key: 'sec', label: 'Bonds (held abroad)', color: '#3cc8f0' }, { key: 'trc', label: 'Trade credit', color: '#ffa028' }, { key: 'dep', label: 'Deposits & other (incl. CBRT)', color: '#8a8a8a' }];
  dash.draw('x-d-ins', (el) => ST(el, 'x_edq', 'sec', NK2, A({ height: 270, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, QQ)));
  const RK = [{ key: 'c_pr', label: 'Private creditors (banks, firms)', color: '#ffa028' }, { key: 'c_sc', label: 'Bondholders', color: '#3cc8f0' }, { key: 'c_of', label: 'Official lenders (World Bank, govts…)', color: '#2ee66b' }, { key: 'c_imf', label: 'IMF (SDR allocation)', color: '#ffd23c' }];
  dash.draw('x-d-cred', (el) => ST(el, 'x_edq', 'c_pr', RK, A({ height: 270, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, QQ)));
  dash.draw('x-d-mx', (tb) => {
    const r = rows('x_mx'); if (!r.length) return; const T = d3.sum(r, (x) => x.t);
    const c = (v, t) => ({ t: '$' + N(v, 1) + ' (' + N(v / t * 100, 0) + '%)' });
    tbl(tb, r.map((x) => [x.name, c(x.pr, x.t), c(x.sc, x.t), c(x.of, x.t), { t: '$' + N(x.st, 1) }, { t: '$' + N(x.t, 1), k: 'yl' }]).concat([['Total', { t: '$' + N(d3.sum(r, (x) => x.pr), 1) }, { t: '$' + N(d3.sum(r, (x) => x.sc), 1) }, { t: '$' + N(d3.sum(r, (x) => x.of), 1) }, { t: '$' + N(d3.sum(r, (x) => x.st), 1) }, { t: '$' + N(T, 1), k: 'yl' }]]), true, 'Who owes whom, ' + QL(r[0].date) + ', $ bn (share of the borrower’s debt)');
  });
  const ZK = [{ key: 'p_bl', label: 'Banks: loans', color: '#c86bff' }, { key: 'p_bb', label: 'Banks: bonds', color: '#9b59ff' }, { key: 'p_nb', label: 'Non-bank financials', color: '#ff6b9a' }, { key: 'p_cl', label: 'Corporates: loans', color: '#ffa028' }, { key: 'p_cb', label: 'Corporates: bonds', color: '#ffd23c' }, { key: 'p_ct', label: 'Corporates: trade credit', color: '#a0522d' }];
  dash.draw('x-d-poz', (el) => ST(el, 'x_edq', 'p_t', ZK, A({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'p_t', lineLabel: 'Private sector foreign loans', lineColor: '#e8e8e8' }, QQ)));
  const TK = [{ key: 'bfx', label: 'Banks: FX loans', color: '#c86bff' }, { key: 'bdtl', label: 'Banks: non-residents’ FX deposits', color: '#9b59ff' }, { key: 'bdep', label: 'Banks: foreign banks’ deposits', color: '#ff6b9a' }, { key: 'btl', label: 'Banks: non-residents’ TL deposits', color: '#ff4545' }, { key: 'imp', label: 'Firms: import payables', color: '#ffa028' }, { key: 'pre', label: 'Firms: export pre-payments', color: '#ffd23c' }, { key: 'ol', label: 'Firms: other loans', color: '#a0522d' }, { key: 'cb', label: 'CBRT (deposits, swaps)', color: '#3cc8f0' }, { key: 'gg', label: 'Government', color: '#8a8a8a' }];
  dash.draw('x-d-stm', (el) => ST(el, 'x_stm', 'tot', TK, A({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'tot', lineLabel: 'Short-term external debt (original maturity)', lineColor: '#e8e8e8' }, MM)));
  const RMK = [{ key: 'r_pf', label: 'Private financial (banks)', color: '#c86bff' }, { key: 'r_pn', label: 'Private non-financial (firms)', color: '#ffa028' }, { key: 'r_pub', label: 'Public sector', color: '#8a8a8a' }, { key: 'r_cb', label: 'CBRT', color: '#3cc8f0' }];
  dash.draw('x-d-rm', (el) => ST(el, 'x_edq', 'r_t', RMK, A({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'r_t', lineLabel: 'Due within 12 months (remaining maturity)', lineColor: '#e8e8e8' }, QQ)));
  const DSK = [{ key: 'pgg12', label: 'Principal: government', color: '#8a8a8a' }, { key: 'pbk12', label: 'Principal: banks', color: '#c86bff' }, { key: 'pot12', label: 'Principal: firms & other', color: '#ffa028' }, { key: 'int12', label: 'Interest (all)', color: '#ff4545' }];
  dash.draw('x-d-ds', (el) => ST(el, 'x_ds', 'prin12', DSK, A({ height: 290, lineKey: 'draw12', lineLabel: 'New long-term borrowing drawn (12m)', lineColor: '#2ee66b' }, bn2, M12)));
  dash.draw('x-d-wk', (el) => { const r = rows('x_wk').filter(has('tot')).slice(-78); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { tr: x.tr, oth: x.oth, cb: x.cb + x.imf } })), [{ key: 'tr', label: 'Treasury', color: '#3cc8f0' }, { key: 'oth', label: 'Other public', color: '#ffa028' }, { key: 'cb', label: 'CBRT & IMF', color: '#ffd23c' }], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 0) + ' mn', tipDate: (d) => 'week to ' + TT.dt(d), xFmt: MY, pad: 0.2 }); });
  const RSK = [{ key: 'fx', label: 'CBRT FX reserves', color: '#2ee66b' }, { key: 'gold', label: 'CBRT gold', color: '#ffd23c' }, { key: 'bank', label: 'Banks’ FX & cash', color: '#3cc8f0' }];
  dash.draw('x-d-res', (el) => ST(el, 'x_res', 'tot', RSK, A({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'tot', lineLabel: 'Total reserves', lineColor: '#e8e8e8' }, MM)));
  dash.draw('x-d-rdk', (el) => { const r = rows('x_res').filter(has('rdk')).slice(-60); if (!r.length) return fail(el, 'No data.'); TT.bars(el, r.map((x) => ({ x: PD(x.date), y: x.rdk })), { height: 200, label: 'Rediscount credits’ monthly contribution to CBRT FX reserves, $ mn', color: '#ffa028', yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 0) + ' mn' }); });
})();
