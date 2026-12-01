// Page 2, part 2: the rest of EVDS category 15. Leading indicator, budget revenue and spending detail,
// budget financing, domestic debt composition, labour by gender and age (SA and NSA), GDP by adjustment,
// q/q components and sectors, income approach, investment by asset, household consumption by durability,
// annual GDP (per capita, A21 sectors, COICOP) and privatisation revenue.
(function () {
  const P = window.TTparse;
  ['cli', 'fis_gen', 'fis_gel', 'fis_gid', 'fis_debt', 'lab_sa', 'lab_y', 'lab_nsa', 'lab_ynsa', 'gdp_sa', 'gdp_inc', 'gdp_prod', 'gdp_prsa', 'gdp_gfcf', 'gdp_hh',
    'gdpa_main', 'gdpa_a21', 'gdpa_a21z', 'gdpa_coi', 'gdpa_coiz', 'prv'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  const isN = (v) => typeof v === 'number' && !isNaN(v);
  const z = (v) => isN(v) ? v : 0;
  const srt = (r) => (r || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  const pc = (a, b) => isN(a) && isN(b) && b ? (a / b - 1) * 100 : null;
  const calc = (id, inputs, fn) => dash.calc(id, { inputs, title: id, fn });
  const roll = (rows, keys) => { rows.forEach((o, i) => { if (i < 11) return; const w = rows.slice(i - 11, i + 1); keys.forEach((k) => { if (w.every((r) => isN(r[k]))) o[k + '12'] = d3.sum(w, (r) => r[k]); }); }); return rows; };
  const T = 1e9; // thousand TRY → tn TRY

  calc('m_cli', ['cli'], (c) => srt(c).filter((r) => isN(r.CLI2_A01)).map((r) => ({ date: r.tarih, lvl: r.CLI2_A01, cyc: r.CLI2_A02, yoy: r.CLI2_A03 })));

  // budget detail: 12-month sums as % of GDP at quarter ends (GDP from mc_f)
  calc('m_fis', ['fis_gen', 'fis_gel', 'fis_gid', 'mc_f'], (gen, gel, gid, mf) => {
    const G = {}, L = {}, D = {}; srt(gel).forEach((r) => { L[r.tarih] = r; }); srt(gid).forEach((r) => { D[r.tarih] = r; });
    (mf || []).forEach((r) => { if (r.gdp4) G[r.date] = r.gdp4; });
    const rows = srt(gen).map((r) => { const l = L[r.tarih] || {}, d = D[r.tarih] || {}, g = (k) => z(l['KB_GEL' + k]) / T, x = (k) => z(d['KB_GID' + k]) / T;
      return { date: r.tarih,
        t_inc: g('005'), t_corp: g('010'), t_prop: g('014'), t_vat: g('018'), t_sct: g('021'), t_bsmv: g('028'), t_ivat: g('033'), t_cust: g('031') - g('033'), t_stamp: g('035'), t_fees: g('036'),
        t_oth: g('003') - g('005') - g('010') - g('014') - g('018') - g('021') - g('028') - g('031') - g('035') - g('036'),
        n_ent: g('038'), n_ifs: g('061'), n_cap: g('087'), n_oth: g('001') - g('003') - g('038') - g('061') - g('087'), rev: g('001'),
        e_pers: x('003'), e_ssi: x('008'), e_gs: x('014'), e_tr: x('026'), e_cap: x('110'), e_ctr: x('116'), e_lend: x('131'), e_res: x('142'), e_int: x('152'), exp: x('001'),
        tr_tre: x('033'), tr_hh: x('061'), tr_agri: x('067'), tr_soc: x('087'), tr_share: x('096'), i_dom: x('153'), i_for: x('160'),
        f_ext: z(r.KB_GEN42) / T, f_dom: z(r.KB_GEN45) / T, f_prv: z(r.KB_GEN58) / T, f_tot: z(r.KB_GEN40) / T, cash: z(r.KB_GEN39) / T };
    });
    const K = Object.keys(rows[0] || {}).filter((k) => k !== 'date');
    roll(rows, K);
    rows.forEach((o) => { const g = G[o.date]; if (!g) return; K.forEach((k) => { if (isN(o[k + '12'])) o[k + '_g'] = o[k + '12'] / g * 100; }); o.gdp4 = g; });
    return rows;
  });
  calc('m_debt', ['fis_debt', 'mc_f'], (d, mf) => {
    const G = {}; (mf || []).forEach((r) => { if (r.gdp4) G[r.date] = r.gdp4; });
    return srt(d).filter((r) => isN(r.KB_A09)).map((r, i, a) => { const o = { date: r.tarih, bc: z(r.KB_A02) / T, bn: z(r.KB_A03) / T, bl: (z(r.KB_A05) + z(r.KB_A04) + z(r.KB_A08)) / T, tot: r.KB_A09 / T };
      o.nc_sh = (z(r.KB_A03) + z(r.KB_A07)) / r.KB_A09 * 100; const p = a[i - 12]; if (p) o.yoy = pc(r.KB_A09, p.KB_A09); if (G[o.date]) o.gdp = o.tot / G[o.date] * 100; return o; });
  });

  // labour: SA and NSA, total / women / men, 15+ and 15–24
  calc('m_lab', ['lab_sa', 'lab_y', 'lab_nsa', 'lab_ynsa'], (sa, y, nsa, yn) => {
    const by = {}; const put = (rows, f) => srt(rows).forEach((r) => { const o = by[r.tarih] || (by[r.tarih] = { date: r.tarih }); f(r, o); });
    put(sa, (r, o) => ['TOPLAM', 'KADIN', 'ERKEK'].forEach((s) => { o['pop_' + s] = r[`MEA_${s}_TIG01`]; o['lf_' + s] = r[`MEA_${s}_TIG02`]; o['emp_' + s] = r[`MEA_${s}_TIG03`]; o['un_' + s] = r[`MEA_${s}_TIG04`]; o['nlf_' + s] = r[`MEA_${s}_TIG05`]; o['lfp_' + s] = r[`MEA_${s}_TIG06`]; o['er_' + s] = r[`MEA_${s}_TIG07`]; o['ur_' + s] = r[`MEA_${s}_TIG08`]; }));
    put(y, (r, o) => ['TOPLAM', 'KADIN', 'ERKEK'].forEach((s) => { o['yur_' + s] = r[`MEA_${s}_08`]; o['ylfp_' + s] = r[`MEA_${s}_06`]; o['yer_' + s] = r[`MEA_${s}_07`]; }));
    put(nsa, (r, o) => { o.ur_nsa = r.TOPLAM_TIG08; o.lfp_nsa = r.TOPLAM_TIG06; o.emp_nsa = r.TOPLAM_TIG03; o.fur_nsa = r.KADIN_TIG08; });
    put(yn, (r, o) => { o.yur_nsa = r.TOPLAM_08; });
    const rows = Object.values(by).sort((a, b) => a.date < b.date ? -1 : 1);
    rows.forEach((o, i) => { const p = rows[i - 12]; if (p) ['emp_KADIN', 'emp_ERKEK', 'lf_TOPLAM', 'pop_TOPLAM', 'nlf_TOPLAM'].forEach((k) => { if (isN(o[k]) && isN(p[k])) o[k + '_d'] = o[k] - p[k]; }); });
    return rows;
  });

  // quarterly GDP extras
  calc('m_gdp', ['gdp_sa', 'gdp_inc', 'gdp_prod', 'gdp_prsa', 'gdp_gfcf', 'gdp_hh'], (sa, inc, prod, prsa, gf, hh) => {
    const by = {}; const put = (rows) => srt(rows).forEach((r) => { Object.assign(by[r.tarih] || (by[r.tarih] = { date: r.tarih }), r); });
    [sa, inc, prod, prsa, gf, hh].forEach(put);
    const rows = Object.values(by).sort((a, b) => a.date < b.date ? -1 : 1);
    const base19 = (k) => d3.mean(rows.filter((r) => r.date.startsWith('2019')), (r) => r[k]);
    const B = {}; ['GSYIH50_HY_B1GQ', 'GSYIH40_HY_B1GQ', 'GSYIH60_HY_B1GQ'].forEach((k) => { B[k] = base19(k); });
    const SEC = ['A', 'BTE', 'C', 'F', 'GTI', 'J', 'K', 'L', 'MN', 'OTQ', 'RTU', 'B1GQ'];
    return rows.map((r, i) => {
      const p = rows[i - 1], y = rows[i - 4], o = { date: r.date };
      if (p) { [['hh', 'GSYIH30_HY_P311'], ['gov', 'GSYIH30_HY_P32'], ['inv', 'GSYIH30_HY_P51G'], ['x', 'GSYIH30_HY_P6'], ['m', 'GSYIH30_HY_P7']].forEach(([k, c]) => { o['q_' + k] = pc(r[c], p[c]); }); o.sq = {}; SEC.forEach((k) => { o.sq[k] = pc(r['GSYIH40_IFTA_' + k], p['GSYIH40_IFTA_' + k]); }); }
      o.i_nsa = r.GSYIH50_HY_B1GQ / B.GSYIH50_HY_B1GQ * 100; o.i_ca = r.GSYIH40_HY_B1GQ / B.GSYIH40_HY_B1GQ * 100; o.i_sa = r.GSYIH60_HY_B1GQ / B.GSYIH60_HY_B1GQ * 100;
      const Y = r.GSYIH30_AY_B1GQ; if (isN(Y)) { o.ls = r.GSYIH30_AY_D1 / Y * 100; o.gos = r.GSYIH30_AY_B2A3G / Y * 100; o.ntx = (z(r.GSYIH30_AY_D29X39) + z(r.GSYIH30_AY_D21X31)) / Y * 100; o.cfc = r.GSYIH30_AY_P51C / Y * 100; }
      if (isN(r.GSYIH70_HY_B1GQ)) o.ls_sa = r.GSYIH70_HY_D1 / r.GSYIH70_HY_B1GQ * 100;
      if (y) { o.gf_c = pc(r.GSYIH90_HY_P51G1, y.GSYIH90_HY_P51G1); o.gf_m = pc(r.GSYIH90_HY_P51G2, y.GSYIH90_HY_P51G2); o.gf_o = pc(r.GSYIH90_HY_P51G3, y.GSYIH90_HY_P51G3); o.gf_t = pc(r.GSYIH90_HY_P51G, y.GSYIH90_HY_P51G); }
      const G = r.GSYIH80_HY_P51G; if (isN(G)) { o.gs_c = r.GSYIH80_HY_P51G1 / G * 100; o.gs_m = r.GSYIH80_HY_P51G2 / G * 100; o.gs_o = r.GSYIH80_HY_P51G3 / G * 100; }
      const H = r.GSYIH100_HY_P31HNT; if (isN(H)) { o.hd = r.GSYIH100_HY_P311 / H * 100; o.hsd = r.GSYIH100_HY_P312 / H * 100; o.hnd = r.GSYIH100_HY_P313 / H * 100; o.hsv = r.GSYIH100_HY_P314 / H * 100; if (y && isN(y.GSYIH100_HY_P311)) { o.hd_y = pc(r.GSYIH100_HY_P311, y.GSYIH100_HY_P311); o.hsv_y = pc(r.GSYIH100_HY_P314, y.GSYIH100_HY_P314); o.htot_y = pc(H, y.GSYIH100_HY_P31HNT); } }
      const Q = r.GSYIH040_IFK_B1GQ; if (isN(Q)) { o.ns = {}; ['A', 'BTE', 'F', 'GTI', 'J', 'K', 'L', 'MN', 'OTQ', 'RTU', 'D21X31'].forEach((k) => { o.ns[k] = r['GSYIH040_IFK_' + k] / Q * 100; }); }
      return o;
    });
  });

  // annual GDP
  calc('m_gdpa', ['gdpa_main', 'gdpa_a21', 'gdpa_a21z', 'gdpa_coi', 'gdpa_coiz'], (m, a, az, c, cz) => {
    const by = {}; [m, a, az, c, cz].forEach((rows) => srt(rows).forEach((r) => { Object.assign(by[r.tarih] || (by[r.tarih] = { date: r.tarih }), r); }));
    const rows = Object.values(by).sort((x, y) => x.date < y.date ? -1 : 1);
    return rows.map((r, i) => { const p = rows[i - 1], o = { date: r.date, usd: r.GSYHKB_CF_USD, tl: r.GSYHKB_CF_TL, real: p ? pc(r.GSYHFAL_ZC_GSYH, p.GSYHFAL_ZC_GSYH) : null, hh: p ? pc(r.GSYHNIH_ZCE_ZHE, p.GSYHNIH_ZCE_ZHE) : null, a: {}, as: {}, c: {}, cs: {} };
      'ABCDEFGHIJKLMNOPQRST'.split('').forEach((k) => { if (p) o.a[k] = pc(r['GSYHFAL_ZC_' + k], p['GSYHFAL_ZC_' + k]); if (isN(r.GSYHFAL_CR_GSYH)) o.as[k] = r['GSYHFAL_CR_' + k] / r.GSYHFAL_CR_GSYH * 100; });
      for (let k = 1; k <= 13; k++) { const c2 = String(k).padStart(2, '0'); if (p) o.c[c2] = pc(r['GSYHNIH_ZCE_' + c2], p['GSYHNIH_ZCE_' + c2]); if (isN(r.GSYHNIH_CF_CF)) o.cs[c2] = r['GSYHNIH_CF_' + c2] / r.GSYHNIH_CF_CF * 100; }
      return o; });
  });
  calc('m_prv', ['prv'], (p) => srt(p).map((r) => ({ date: r.tarih, blk: z(r.KB_O01_USD) / 1e9, fac: z(r.KB_O02_USD) / 1e9, ipo: z(r.KB_O03_USD) / 1e9, bor: z(r.KB_O05_USD) / 1e9, ast: z(r.KB_O06_USD) / 1e9, trf: z(r.KB_O07_USD) / 1e9, tot: z(r.KB_O08_USD) / 1e9, ttl: z(r.KB_O08_TRL) / 1e9 })));
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const S = (v, d) => { if (v == null || isNaN(v)) return '—'; const zz = Math.abs(v) < 0.5 * Math.pow(10, -(d == null ? 1 : d)); return (zz ? '' : v > 0 ? '+' : '−') + N(zz ? 0 : Math.abs(v), d); };
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const has = (k) => (r) => typeof r[k] === 'number' && !isNaN(r[k]);
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const fail = (el, msg) => { d3.select(el).selectAll('*').remove(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const PD = (s) => TT.parseD(s);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ML = (s) => { const d = typeof s === 'string' ? PD(s) : s; return MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const QL = (d) => { d = typeof d === 'string' ? PD(d) : d; return 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) + ' ' + d.getUTCFullYear(); };
  const YL = (d) => String((typeof d === 'string' ? PD(d) : d).getUTCFullYear());
  const MY = (d) => MON[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2);
  const QQ = { tipDate: (x) => '4 quarters to ' + QL(x), pad: 0.2, xFmt: QL };
  const QS = { tipDate: QL, pad: 0.2, xFmt: QL };
  const YY = { tipDate: YL, pad: 0.25, xFmt: YL };
  const A = (...o) => Object.assign({}, ...o);
  const line = (name, id, k, color, o, from) => Object.assign({ name, color, values: rows(id).filter(has(k)).filter((r) => !from || r.date >= from).map((r) => ({ x: PD(r.date), y: r[k] })) }, o || {});
  const ST = (el, id, k, keys, o) => { let r = rows(id).filter(has(k)); if (o.from) r = r.filter((x) => x.date >= o.from); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: Object.fromEntries(keys.map((q) => [q.key, x[q.key]])), line: o.lineKey ? x[o.lineKey] : null })), keys, o); };
  const pct = { yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' };
  const pp = { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + '% of GDP' };
  // heat table helper: rows [{label, vals:[..]}], heads
  const heat = (tb, heads, data, capText, fmt) => {
    tb.replaceChildren(); const thead = tb.closest('table').querySelector('thead tr'); if (thead) { thead.replaceChildren(); heads.forEach((h, i) => { const th = document.createElement('th'); th.textContent = h; if (i) th.className = 'r'; thead.appendChild(th); }); }
    const all = data.flatMap((d) => d.vals).filter((v) => isFinite(v)); const mx = Math.max(1, d3.quantile(all.map(Math.abs).sort(d3.ascending), 0.9) || 1);
    data.forEach((d) => { const tr = tb.insertRow(); const td0 = tr.insertCell(); td0.textContent = d.label; td0.className = d.label.startsWith('  ') ? 'mu' : 'hi'; d.vals.forEach((v) => { const td = tr.insertCell(); td.textContent = isFinite(v) ? (fmt || ((x) => S(x, 1)))(v) : '—'; td.className = 'r'; if (isFinite(v) && !fmt) { const a = Math.min(1, Math.abs(v) / mx) * 0.55; td.style.background = v >= 0 ? `rgba(46,230,107,${a})` : `rgba(255,69,69,${a})`; } }); });
    const c = tb.closest('table').closest('.bd').querySelector('[data-cap]'); if (c && capText) c.textContent = capText;
  };

  // ---- CLI ----
  dash.draw('m-c-lvl', (el) => TT.chart(el, [line('Composite leading indicator, trend-including', 'm_cli', 'lvl', '#ffa028', { width: 2.4 })], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }));
  dash.draw('m-c-yoy', (el) => TT.chart(el, [line('CLI, 12-month % change', 'm_cli', 'yoy', '#3cc8f0', { width: 2.4, area: true })], { height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => S(v, 1) + '%', refs: [{ y: 0, label: '' }] }));

  // ---- FIS ----
  const TX = [{ key: 't_inc_g', label: 'Personal income tax', color: '#3cc8f0' }, { key: 't_corp_g', label: 'Corporate tax', color: '#4f7cff' }, { key: 't_vat_g', label: 'Domestic VAT', color: '#2ee66b' }, { key: 't_ivat_g', label: 'VAT on imports', color: '#00b3a4' }, { key: 't_sct_g', label: 'Special consumption tax (ÖTV)', color: '#ffa028' }, { key: 't_cust_g', label: 'Customs & other trade levies', color: '#a0522d' }, { key: 't_bsmv_g', label: 'Banking & insurance tax', color: '#c86bff' }, { key: 't_stamp_g', label: 'Stamp duty', color: '#ff6b9a' }, { key: 't_fees_g', label: 'Fees (harçlar)', color: '#ffd23c' }, { key: 't_prop_g', label: 'Property taxes', color: '#8a8a8a' }, { key: 't_oth_g', label: 'Other taxes', color: '#4a4a4a' }];
  dash.draw('m-f-tax', (el) => ST(el, 'm_fis', 't_vat_g', TX, A({ height: 320, from: '2013-01-01' }, pp, QQ)));
  const NT = [{ key: 'n_ent_g', label: 'Enterprise & property income', color: '#3cc8f0' }, { key: 'n_ifs_g', label: 'Interest, shares & fines', color: '#ffa028' }, { key: 'n_cap_g', label: 'Capital revenue (asset sales)', color: '#2ee66b' }, { key: 'n_oth_g', label: 'Grants, special & other revenue', color: '#8a8a8a' }];
  dash.draw('m-f-ntax', (el) => ST(el, 'm_fis', 'n_ent_g', NT, A({ height: 280, from: '2013-01-01' }, pp, QQ)));
  const EX = [{ key: 'e_pers_g', label: 'Personnel', color: '#3cc8f0' }, { key: 'e_ssi_g', label: 'Social security premiums', color: '#4f7cff' }, { key: 'e_gs_g', label: 'Goods & services', color: '#00b3a4' }, { key: 'e_tr_g', label: 'Current transfers', color: '#2ee66b' }, { key: 'e_cap_g', label: 'Capital spending', color: '#ffd23c' }, { key: 'e_ctr_g', label: 'Capital transfers', color: '#a0522d' }, { key: 'e_lend_g', label: 'Lending', color: '#8a8a8a' }, { key: 'e_res_g', label: 'Reserve appropriations', color: '#4a4a4a' }, { key: 'e_int_g', label: 'Interest', color: '#ff4545' }];
  dash.draw('m-f-exp', (el) => ST(el, 'm_fis', 'e_pers_g', EX, A({ height: 320, from: '2013-01-01' }, pp, QQ)));
  const TR = [{ key: 'tr_tre_g', label: 'Treasury aid (mostly to social security)', color: '#3cc8f0' }, { key: 'tr_share_g', label: 'Revenue shares (local govts, funds)', color: '#8a8a8a' }, { key: 'tr_hh_g', label: 'Transfers to households', color: '#2ee66b' }, { key: 'tr_agri_g', label: 'Agricultural support', color: '#ffd23c' }, { key: 'tr_soc_g', label: 'Social transfers', color: '#ff6b9a' }];
  dash.draw('m-f-tr', (el) => ST(el, 'm_fis', 'tr_tre_g', TR, A({ height: 280, from: '2013-01-01' }, pp, QQ)));
  dash.draw('m-f-intd', (el) => TT.chart(el, [line('Domestic debt interest', 'm_fis', 'i_dom_g', '#ff4545', { width: 2.4 }, '2013-01-01'), line('External debt interest', 'm_fis', 'i_for_g', '#3cc8f0', { width: 2.4 }, '2013-01-01')], { height: 260, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + '% of GDP' }));
  const FK = [{ key: 'f_dom_g', label: 'Net domestic borrowing', color: '#ffa028' }, { key: 'f_ext_g', label: 'Net external borrowing', color: '#3cc8f0' }, { key: 'f_prv_g', label: 'Privatisation revenue', color: '#2ee66b' }];
  dash.draw('m-f-fin', (el) => ST(el, 'm_fis', 'f_dom_g', FK, A({ height: 280, from: '2013-01-01', lineKey: 'f_tot_g', lineLabel: 'Total financing', lineColor: '#e8e8e8' }, pp, QQ)));

  // ---- DEBT ----
  const DK = [{ key: 'bc', label: 'Bonds sold for cash', color: '#3cc8f0' }, { key: 'bn', label: 'Non-cash bonds (bank recaps, SDIF…)', color: '#c86bff' }, { key: 'bl', label: 'Bills, consolidated debt & advances', color: '#ffd23c' }];
  dash.draw('m-d-stk', (el) => ST(el, 'm_debt', 'tot', DK, A({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TRY', tipDate: ML, xFmt: MY, pad: 0.15, from: '2015-01-01' })));
  dash.draw('m-d-gr', (el) => TT.chart(el, [line('Domestic debt stock, % y/y', 'm_debt', 'yoy', '#ffa028', { width: 2.4 }, '2010-01-01'), line('Non-cash share of the stock, %', 'm_debt', 'nc_sh', '#c86bff', { dash: true }, '2010-01-01')], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + '%' }));

  // ---- LAB ----
  dash.draw('m-l-gen', (el) => TT.chart(el, [line('Unemployment, women', 'm_lab', 'ur_KADIN', '#ff6b9a', { width: 2.2 }), line('Unemployment, men', 'm_lab', 'ur_ERKEK', '#3cc8f0', { width: 2.2 }), line('Participation, women', 'm_lab', 'lfp_KADIN', '#ff6b9a', { dash: true }), line('Participation, men', 'm_lab', 'lfp_ERKEK', '#3cc8f0', { dash: true })], { height: 270, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }));
  dash.draw('m-l-youth', (el) => TT.chart(el, [line('Youth (15–24) unemployment, total', 'm_lab', 'yur_TOPLAM', '#ffa028', { width: 2.4 }), line('… women', 'm_lab', 'yur_KADIN', '#ff6b9a', { width: 1.6 }), line('… men', 'm_lab', 'yur_ERKEK', '#3cc8f0', { width: 1.6 }), line('Youth employment rate', 'm_lab', 'yer_TOPLAM', '#2ee66b', { dash: true })], { height: 270, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }));
  dash.draw('m-l-nsa', (el) => TT.chart(el, [line('Unemployment, seasonally adjusted', 'm_lab', 'ur_TOPLAM', '#ffa028', { width: 2.4 }), line('Unemployment, unadjusted', 'm_lab', 'ur_nsa', '#8a8a8a', { dash: true }), line('Youth, unadjusted', 'm_lab', 'yur_nsa', '#ff4545', { dash: true })], { height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }));
  dash.draw('m-l-pop', (el) => { const r = rows('m_lab').filter(has('pop_TOPLAM')); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { e: x.emp_TOPLAM / 1e3, u: x.un_TOPLAM / 1e3, n: x.nlf_TOPLAM / 1e3 }, line: x.pop_TOPLAM / 1e3 })), [{ key: 'e', label: 'Employed', color: '#2ee66b' }, { key: 'u', label: 'Unemployed', color: '#ff4545' }, { key: 'n', label: 'Outside the labour force', color: '#5a5a5a' }], { height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' mn', lineLabel: 'Working-age population (15+)', lineColor: '#e8e8e8', tipDate: ML, xFmt: MY, pad: 0.15 }); });
  dash.draw('m-l-jobs', (el) => { const r = rows('m_lab').filter(has('emp_KADIN_d')); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { w: x.emp_KADIN_d, m: x.emp_ERKEK_d } })), [{ key: 'w', label: 'Women', color: '#ff6b9a' }, { key: 'm', label: 'Men', color: '#3cc8f0' }], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 0) + 'k jobs', tipDate: ML, xFmt: MY, pad: 0.15 }); });

  // ---- GDP (quarterly) ----
  dash.draw('m-g-qc', (el) => TT.chart(el, [line('Household consumption', 'm_gdp', 'q_hh', '#2ee66b', { width: 2 }, '2018-01-01'), line('Government consumption', 'm_gdp', 'q_gov', '#8a8a8a', { width: 2 }, '2018-01-01'), line('Investment', 'm_gdp', 'q_inv', '#3cc8f0', { width: 2 }, '2018-01-01'), line('Exports', 'm_gdp', 'q_x', '#ffd23c', { dash: true }, '2018-01-01'), line('Imports', 'm_gdp', 'q_m', '#ff4545', { dash: true }, '2018-01-01')], { height: 270, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => S(v, 1) + '%', refs: [{ y: 0, label: '' }] }));
  dash.draw('m-g-sqh', (tb) => {
    const r = rows('m_gdp').filter((x) => x.sq && isFinite(x.sq.B1GQ)).slice(-8); if (!r.length) return;
    const NM = { B1GQ: 'GDP', A: 'Agriculture', BTE: 'Industry', C: '  Manufacturing', F: 'Construction', GTI: 'Trade, transport, hospitality', J: 'Information & communication', K: 'Finance & insurance', L: 'Real estate', MN: 'Professional & support services', OTQ: 'Public admin, education, health', RTU: 'Other services' };
    heat(tb, ['Sector'].concat(r.map((x) => QL(x.date))), Object.keys(NM).map((k) => ({ label: NM[k], vals: r.map((x) => x.sq[k]) })), 'Real value added, % change on the previous quarter, seasonally and calendar adjusted');
  });
  dash.draw('m-g-adj', (el) => TT.chart(el, [line('Unadjusted', 'm_gdp', 'i_nsa', '#5a5a5a', { width: 1.4 }, '2017-01-01'), line('Calendar adjusted', 'm_gdp', 'i_ca', '#8a8a8a', { dash: true }, '2017-01-01'), line('Seasonally adjusted', 'm_gdp', 'i_sa', '#ffa028', { width: 2.4 }, '2017-01-01')], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }));
  dash.draw('m-g-inc', (el) => TT.chart(el, [line('Labour share (compensation of employees)', 'm_gdp', 'ls', '#3cc8f0', { width: 2.4 }, '2012-01-01'), line('… seasonally adjusted', 'm_gdp', 'ls_sa', '#3cc8f0', { dash: true }, '2012-01-01'), line('Gross operating surplus & mixed income', 'm_gdp', 'gos', '#ffa028', { width: 2.4 }, '2012-01-01'), line('Net taxes on production & products', 'm_gdp', 'ntx', '#8a8a8a', { width: 1.6 }, '2012-01-01')], { height: 270, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '% of GDP' }));
  dash.draw('m-g-gf', (el) => TT.chart(el, [line('Construction', 'm_gdp', 'gf_c', '#ffa028', { width: 2.2 }, '2016-01-01'), line('Machinery & equipment', 'm_gdp', 'gf_m', '#3cc8f0', { width: 2.2 }, '2016-01-01'), line('Other assets', 'm_gdp', 'gf_o', '#8a8a8a', { dash: true }, '2016-01-01'), line('Total investment', 'm_gdp', 'gf_t', '#e8e8e8', { width: 1.6 }, '2016-01-01')], { height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => S(v, 1) + '% y/y', refs: [{ y: 0, label: '' }] }));
  const HK = [{ key: 'hd', label: 'Durable goods', color: '#3cc8f0' }, { key: 'hsd', label: 'Semi-durable goods', color: '#c86bff' }, { key: 'hnd', label: 'Non-durable goods', color: '#ffa028' }, { key: 'hsv', label: 'Services', color: '#2ee66b' }];
  dash.draw('m-g-hh', (el) => ST(el, 'm_gdp', 'hd', HK, A({ height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '% of household spending', from: '2015-01-01' }, QS)));
  const GSK = [{ key: 'gs_c', label: 'Construction', color: '#ffa028' }, { key: 'gs_m', label: 'Machinery & equipment', color: '#3cc8f0' }, { key: 'gs_o', label: 'Other (IP, cultivated assets)', color: '#8a8a8a' }];
  dash.draw('m-g-gfs', (el) => ST(el, 'm_gdp', 'gs_c', GSK, A({ height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '% of investment', from: '2015-01-01' }, QS)));
  dash.draw('m-g-nsh', (tb) => {
    const r = rows('m_gdp').filter((x) => x.ns); if (r.length < 9) return; const pick = [r.length - 1, r.length - 5, r.length - 9, r.length - 21, r.length - 41].filter((i) => i >= 0).map((i) => r[i]);
    const NM = { A: 'Agriculture', BTE: 'Industry', F: 'Construction', GTI: 'Trade, transport, hospitality', J: 'Information & communication', K: 'Finance & insurance', L: 'Real estate', MN: 'Professional & support', OTQ: 'Public admin, education, health', RTU: 'Other services', D21X31: 'Taxes less subsidies on products' };
    heat(tb, ['Share of nominal GDP'].concat(pick.map((x) => QL(x.date))), Object.keys(NM).map((k) => ({ label: NM[k], vals: pick.map((x) => x.ns[k]) })), 'Production approach, current prices, % of GDP in the quarter', (v) => N(v, 1) + '%');
  });

  // ---- GDP (annual) ----
  dash.draw('m-a-pc', (el) => TT.chart(el, [line('GDP per capita, $', 'm_gdpa', 'usd', '#2ee66b', { width: 2.4, area: true })], { height: 260, xFmt: YL, yFmt: (v) => '$' + N(v / 1000, 0) + 'k', tipFmt: (v) => '$' + N(v, 0) }));
  dash.draw('m-a-gr', (el) => TT.chart(el, [line('Real GDP, % y/y', 'm_gdpa', 'real', '#ffa028', { width: 2.4 }), line('Household consumption, % y/y', 'm_gdpa', 'hh', '#3cc8f0', { dash: true })], { height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => S(v, 1) + '%', refs: [{ y: 0, label: '' }] }));
  const A21 = { A: 'Agriculture', B: 'Mining', C: 'Manufacturing', D: 'Electricity & gas', E: 'Water & waste', F: 'Construction', G: 'Wholesale & retail', H: 'Transport & storage', I: 'Accommodation & food', J: 'Information & comm.', K: 'Finance & insurance', L: 'Real estate', M: 'Professional & scientific', N: 'Administrative & support', O: 'Public administration', P: 'Education', Q: 'Health & social work', R: 'Arts & recreation', S: 'Other services', T: 'Households as employers' };
  dash.draw('m-a-a21', (tb) => { const r = rows('m_gdpa').filter((x) => isFinite(x.a.C)).slice(-8); if (!r.length) return; const last = rows('m_gdpa').filter((x) => isFinite(x.as.C)).pop();
    heat(tb, ['Sector (A21)'].concat(r.map((x) => YL(x.date)), ['Share ' + YL(last.date)]), Object.keys(A21).map((k) => ({ label: A21[k], vals: r.map((x) => x.a[k]).concat([null]) })), 'Real value added, % y/y (chain-linked volume) · last column: share of nominal GDP');
    Array.from(tb.rows).forEach((tr, i) => { const k = Object.keys(A21)[i]; tr.cells[tr.cells.length - 1].textContent = N(last.as[k], 1) + '%'; tr.cells[tr.cells.length - 1].style.background = ''; }); });
  const COI = { '01': 'Food & non-alcoholic drinks', '02': 'Alcohol & tobacco', '03': 'Clothing & footwear', '04': 'Housing & utilities', '05': 'Furnishings & household goods', '06': 'Health', '07': 'Transport', '08': 'Communication', '09': 'Recreation & culture', '10': 'Education', '11': 'Restaurants & hotels', '12': 'Miscellaneous', '13': 'Non-residents’ spending (−)' };
  const CK = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13'];
  dash.draw('m-a-coi', (tb) => { const r = rows('m_gdpa').filter((x) => isFinite(x.c['01'])).slice(-6); if (!r.length) return; const last = rows('m_gdpa').filter((x) => isFinite(x.cs['01'])).pop();
    heat(tb, ['Household spending (COICOP)'].concat(r.map((x) => YL(x.date)), ['Share ' + YL(last.date)]), CK.map((k) => ({ label: COI[k], vals: r.map((x) => x.c[k]).concat([null]) })), 'Real household consumption by purpose, % y/y · last column: share of nominal household spending');
    Array.from(tb.rows).forEach((tr, i) => { const k = CK[i]; tr.cells[tr.cells.length - 1].textContent = N(last.cs[k], 1) + '%'; tr.cells[tr.cells.length - 1].style.background = ''; }); });

  // ---- PRV ----
  const PK = [{ key: 'blk', label: 'Block sales', color: '#3cc8f0' }, { key: 'fac', label: 'Plant / facility sales', color: '#ffa028' }, { key: 'ipo', label: 'Public offerings', color: '#2ee66b' }, { key: 'bor', label: 'Sales on Borsa Istanbul', color: '#c86bff' }, { key: 'ast', label: 'Asset sales', color: '#ffd23c' }, { key: 'trf', label: 'Transfers of operating rights', color: '#ff6b9a' }];
  dash.draw('m-p-prv', (el) => ST(el, 'm_prv', 'tot', PK, A({ height: 300, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn', lineKey: 'tot', lineLabel: 'Total, $ bn', lineColor: '#e8e8e8' }, YY)));
  dash.draw('m-p-tl', (el) => TT.chart(el, [line('Total privatisation revenue, bn TRY', 'm_prv', 'ttl', '#ffa028', { width: 2.4, area: true }, '2000-01-01')], { height: 240, xFmt: YL, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TRY' }));
})();
