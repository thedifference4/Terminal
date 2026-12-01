// Balance of payments, part 3: the last category-40 groups. Road freight by country (all six UND groups),
// BEC unit value and quantity indices, citizens travelling abroad, short-term debt by currency,
// non-residents' deposits and the IRFCL reserve template.
(function () {
  const P = window.TTparse;
  ['und_tih', 'und_tit', 'und_yih', 'und_yit', 'und_tbg', 'und_ybg', 'tr_zyvs', 'ed_kvdk', 'iip_dep', 'rs_irfcl', 'bp_uv'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  const isN = (v) => typeof v === 'number' && !isNaN(v);
  const z = (v) => isN(v) ? v : 0;
  const srt = (r) => (r || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  const mk = (r, f) => srt(r).map((x) => { const o = { date: x.tarih }, v = f(x); Object.keys(v).forEach((k) => { if (isN(v[k])) o[k] = v[k]; }); return o; });
  const roll = (rows, keys) => { rows.forEach((o, i) => { if (i < 11) return; const w = rows.slice(i - 11, i + 1); keys.forEach((k) => { if (w.every((r) => isN(r[k]))) o[k + '12'] = d3.sum(w, (r) => r[k]); }); }); return rows; };
  const calc = (id, inputs, fn) => dash.calc(id, { inputs, title: id, fn });
  const CC = ['TOPLAM', 'DE', 'IQ', 'IT', 'RO', 'BG', 'RU', 'FR', 'GE', 'IR', 'AZ', 'BY'];
  const G = ['TIH', 'TIT', 'YIH', 'YIT', 'TBG', 'YBG'];
  // one row per month: g_c = trips (thousands) for group g and country c, plus 12m sums
  calc('x_undc', ['und_tih', 'und_tit', 'und_yih', 'und_yit', 'und_tbg', 'und_ybg'], (...gs) => {
    const by = {};
    gs.forEach((rows, gi) => srt(rows).forEach((r) => { const o = by[r.tarih] || (by[r.tarih] = { date: r.tarih }); CC.forEach((c) => { const v = r['UNDNAKLIYE_' + G[gi] + '_' + c + '_ADET']; if (isN(v)) o[G[gi] + '_' + c] = v / 1e3; }); }));
    const rows = Object.values(by).sort((a, b) => a.date < b.date ? -1 : 1);
    rows.forEach((o) => { if (isN(o.TIH_TOPLAM)) o.TIH_OTH = o.TIH_TOPLAM - d3.sum(CC.slice(1), (c) => z(o['TIH_' + c])); });
    return roll(rows, G.flatMap((g) => CC.map((c) => g + '_' + c)).concat(['TIH_OTH']));
  });
  calc('x_uv', ['bp_uv'], (u) => mk(u, (r) => ({ xi: r.DT_IH_FIY_D02_2010, xm: r.DT_IH_FIY_D05_2010, xc: r.DT_IH_FIY_D12_2010, xqi: r.DT_IH_MIK_D02_2010, xqm: r.DT_IH_MIK_D05_2010, xqc: r.DT_IH_MIK_D12_2010,
    mi: r.DT_IT_FIY_D02_2010, mm: r.DT_IT_FIY_D05_2010, mc: r.DT_IT_FIY_D12_2010, mqi: r.DT_IT_MIK_D02_2010, mqm: r.DT_IT_MIK_D05_2010, mqc: r.DT_IT_MIK_D12_2010 })));
  calc('x_zyvs', ['tr_zyvs'], (t) => roll(mk(t, (r) => ({ n: r.TURIZMZYVS_GK178885 / 1e6, pc: r.TURIZMZYVS_GK178889, sp: r.TURIZMZYVS_GK178885 * r.TURIZMZYVS_GK178889 / 1e9 })), ['n', 'sp']).map((o) => { if (o.n12) { o.pc12 = o.sp12 / o.n12 * 1000; o.pc12h = o.pc12 / 100; } return o; }));
  calc('x_kvdk', ['ed_kvdk'], (k) => mk(k, (r) => ({ tot: r.KVADEDOVKOMP_USDTOPLAM / 1e3, eur: r.KVADEDOVKOMP_USDEUR / 1e3, try: r.KVADEDOVKOMP_USDTRY / 1e3, oth: (z(r.KVADEDOVKOMP_USDCHF) + z(r.KVADEDOVKOMP_USDGBP) + z(r.KVADEDOVKOMP_USDJPY) + z(r.KVADEDOVKOMP_USDDIGER)) / 1e3,
    usd: (r.KVADEDOVKOMP_USDTOPLAM - z(r.KVADEDOVKOMP_USDEUR) - z(r.KVADEDOVKOMP_USDTRY) - z(r.KVADEDOVKOMP_USDCHF) - z(r.KVADEDOVKOMP_USDGBP) - z(r.KVADEDOVKOMP_USDJPY) - z(r.KVADEDOVKOMP_USDDIGER)) / 1e3 })));
  calc('x_dep', ['iip_dep'], (d) => mk(d, (r) => ({ bb: r.PYAMEVD_KB1 / 1e3, bfx: r.PYAMEVD_KB2 / 1e3, btl: r.PYAMEVD_KB3 / 1e3, cbs: z(r.PYAMEVD_KB5) / 1e3, cbl: z(r.PYAMEVD_KB6) / 1e3, tot: (r.PYAMEVD_KB4 + z(r.PYAMEVD_KB7)) / 1e3 })));
  calc('x_irf', ['rs_irfcl'], (s) => mk(s, (r) => ({ off: r.REZVARPD_K1 / 1e3, sec: r.REZVARPD_K3 / 1e3, dcb: r.REZVARPD_K5 / 1e3, ddom: z(r.REZVARPD_K6) / 1e3, dfor: r.REZVARPD_K7 / 1e3, imf: (z(r.REZVARPD_K8) + z(r.REZVARPD_K9)) / 1e3, gold: r.REZVARPD_K10 / 1e3, oz: r.REZVARPD_K11, t: r.REZVARPD_K11 * 31.1035,
    out: r.DOVVARNC_K2 / 1e3, o1: r.DOVVARNC_K3 / 1e3, o3: r.DOVVARNC_K4 / 1e3, o12: r.DOVVARNC_K5 / 1e3, fs: r.DOVVARNC_K15 / 1e3, fs1: r.DOVVARNC_K16 / 1e3, fs3: r.DOVVARNC_K17 / 1e3, fs12: r.DOVVARNC_K18 / 1e3, fl: z(r.DOVVARNC_K19) / 1e3, repo: z(r.DOVVARNC_K24) / 1e3 })).map((o) => { if (isN(o.out)) o.drain = o.out + z(o.fs) + z(o.fl) + z(o.repo); if (isN(o.off) && isN(o.drain)) o.after = o.off + o.drain; return o; }));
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
  const MY = (d) => MON[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2);
  const M12 = { tipDate: (x) => '12m to ' + ML(x), pad: 0.15, xFmt: MY };
  const MM = { tipDate: ML, pad: 0.15, xFmt: MY };
  const QQ = { tipDate: QL, pad: 0.2, xFmt: QL };
  const A = (...o) => Object.assign({}, ...o);
  const line = (name, id, k, color, o, from) => Object.assign({ name, color, values: rows(id).filter(has(k)).filter((r) => !from || r.date >= from).map((r) => ({ x: PD(r.date), y: r[k] })) }, o || {});
  const ST = (el, id, k, keys, o) => { let r = rows(id).filter(has(k)); if (o.from) r = r.filter((x) => x.date >= o.from); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: Object.fromEntries(keys.map((q) => [q.key, x[q.key]])), line: o.lineKey ? x[o.lineKey] : null })), keys, o); };

  // ---- TRD: unit values and volumes by broad economic category ----
  const F = '2019-01-01';
  dash.draw('x-t-uv', (el) => TT.chart(el, [line('Exports: capital goods', 'x_uv', 'xi', '#3cc8f0', { width: 2 }, F), line('Exports: intermediate', 'x_uv', 'xm', '#ff8c42', { width: 2 }, F), line('Exports: consumer', 'x_uv', 'xc', '#ff6b9a', { width: 2 }, F),
    line('Imports: capital goods', 'x_uv', 'mi', '#3cc8f0', { dash: true }, F), line('Imports: intermediate', 'x_uv', 'mm', '#ff8c42', { dash: true }, F), line('Imports: consumer', 'x_uv', 'mc', '#ff6b9a', { dash: true }, F)], { height: 270, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }));
  dash.draw('x-t-uq', (el) => TT.chart(el, [line('Exports: capital goods', 'x_uv', 'xqi', '#3cc8f0', { width: 2 }, F), line('Exports: intermediate', 'x_uv', 'xqm', '#ff8c42', { width: 2 }, F), line('Exports: consumer', 'x_uv', 'xqc', '#ff6b9a', { width: 2 }, F),
    line('Imports: capital goods', 'x_uv', 'mqi', '#3cc8f0', { dash: true }, F), line('Imports: intermediate', 'x_uv', 'mqm', '#ff8c42', { dash: true }, F), line('Imports: consumer', 'x_uv', 'mqc', '#ff6b9a', { dash: true }, F)], { height: 270, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }));

  // ---- TRD: road freight by country ----
  const G = ['TIH', 'YIH', 'TIT', 'YIT', 'TBG', 'YBG'];
  const CN = { DE: 'Germany', IQ: 'Iraq', IT: 'Italy', RO: 'Romania', BG: 'Bulgaria', RU: 'Russia', FR: 'France', GE: 'Georgia', IR: 'Iran', AZ: 'Azerbaijan', BY: 'Belarus' };
  const COL = { DE: '#ffd23c', IQ: '#ff4545', IT: '#2ee66b', RO: '#3cc8f0', BG: '#c86bff', RU: '#ff8c42', FR: '#4f7cff', GE: '#ff6b9a', IR: '#00b3a4', AZ: '#a0522d', BY: '#8a8a8a' };
  const UK = Object.keys(CN).map((c) => ({ key: 'TIH_' + c + '12', label: CN[c], color: COL[c] })).concat([{ key: 'TIH_OTH12', label: 'All other', color: '#3a3a3a' }]);
  dash.draw('x-t-undc', (el) => ST(el, 'x_undc', 'TIH_TOPLAM12', UK, A({ height: 320, yFmt: (v) => N(v, 0) + 'k', tipFmt: (v) => N(v, 1) + 'k trips', lineKey: 'TIH_TOPLAM12', lineLabel: 'All export trips by Turkish trucks (12m)', lineColor: '#e8e8e8', from: '2016-01-01' }, M12)));
  dash.draw('x-t-undt', (tb) => {
    const r = rows('x_undc').filter(has('TIH_TOPLAM12')); if (r.length < 13) return; const a = r[r.length - 1], b = r[r.length - 13];
    const cell = (g, c) => { const v = a[g + '_' + c + '12'], p = b[g + '_' + c + '12']; return { t: N(v, 1) + (isFinite(p) && p ? ' (' + S((v / p - 1) * 100, 0) + '%)' : ''), tone: isFinite(p) ? v - p : null }; };
    tb.replaceChildren();
    ['TOPLAM'].concat(Object.keys(CN)).forEach((c) => { const tr = tb.insertRow(); const td0 = tr.insertCell(); td0.textContent = c === 'TOPLAM' ? 'All countries' : '  ' + CN[c]; td0.className = c === 'TOPLAM' ? 'hi' : 'mu'; G.forEach((g) => { const v = cell(g, c), td = tr.insertCell(); td.textContent = v.t; td.className = 'r' + (c === 'TOPLAM' ? ' yl' : ''); tone(td, v.tone); }); });
    const cap = tb.closest('table').previousElementSibling; if (cap) cap.textContent = 'Truck crossings, thousands, 12 months to ' + ML(a.date) + ' (change on a year earlier) · TR = Turkish-plated, FOR = foreign-plated';
  });

  // ---- TOU: citizens travelling abroad ----
  dash.draw('x-u-cit', (el) => TT.chart(el, [line('Citizens travelling abroad, mn (12m)', 'x_zyvs', 'n12', '#ff8c42', { width: 2.4 }), line('Their spending, $ bn (12m)', 'x_zyvs', 'sp12', '#ff4545', { width: 2.2 }), line('Spend per trip, $ ÷ 100 (12m)', 'x_zyvs', 'pc12h', '#ffd23c', { dash: true })], { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) }));

  // ---- EXD: short-term debt by currency ----
  const KK = [{ key: 'usd', label: 'US dollar', color: '#2ee66b' }, { key: 'eur', label: 'Euro', color: '#3cc8f0' }, { key: 'try', label: 'Turkish lira', color: '#ff4545' }, { key: 'oth', label: 'CHF, GBP, JPY & other', color: '#8a8a8a' }];
  dash.draw('x-d-kvdk', (el) => ST(el, 'x_kvdk', 'tot', KK, A({ height: 270, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', from: '2015-01-01' }, QQ)));

  // ---- IIP: non-residents' deposits ----
  const DK = [{ key: 'bfx', label: 'At banks: FX deposits', color: '#c86bff' }, { key: 'btl', label: 'At banks: TL deposits', color: '#ff4545' }, { key: 'bb', label: 'At banks: foreign banks’ deposits', color: '#ff6b9a' }, { key: 'cbs', label: 'At CBRT: short-term', color: '#3cc8f0' }, { key: 'cbl', label: 'At CBRT: long-term', color: '#4f7cff' }];
  dash.draw('x-i-dep', (el) => ST(el, 'x_dep', 'tot', DK, A({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'tot', lineLabel: 'All non-residents’ deposits', lineColor: '#e8e8e8', from: '2015-01-01' }, QQ)));

  // ---- RES: IRFCL template ----
  const RK = [{ key: 'gold', label: 'Gold', color: '#ffd23c' }, { key: 'sec', label: 'FX securities', color: '#2ee66b' }, { key: 'dcb', label: 'Deposits at central banks, BIS & IMF', color: '#3cc8f0' }, { key: 'dfor', label: 'Deposits at banks abroad', color: '#4f7cff' }, { key: 'ddom', label: 'Deposits at banks in Türkiye', color: '#8a8a8a' }, { key: 'imf', label: 'IMF position & SDRs', color: '#c86bff' }];
  dash.draw('x-r-irf', (el) => ST(el, 'x_irf', 'off', RK, A({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'off', lineLabel: 'Official reserve assets', lineColor: '#e8e8e8', from: '2016-01-01' }, MM)));
  const DRK = [{ key: 'o1', label: 'Loans & securities due ≤1 month', color: '#ff4545' }, { key: 'o3', label: 'due 1–3 months', color: '#ff8c42' }, { key: 'o12', label: 'due 3–12 months', color: '#ffd23c' }, { key: 'fs1', label: 'FX forwards/swaps short ≤1 month', color: '#c86bff' }, { key: 'fs3', label: '… 1–3 months', color: '#9b59ff' }, { key: 'fs12', label: '… 3–12 months', color: '#4f7cff' }, { key: 'fl', label: 'FX forwards/swaps long', color: '#2ee66b' }, { key: 'repo', label: 'Repo outflows', color: '#8a8a8a' }];
  dash.draw('x-r-drain', (el) => ST(el, 'x_irf', 'drain', DRK, A({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$', lineKey: 'after', lineLabel: 'Reserves after 12-month drains', lineColor: '#e8e8e8', from: '2016-01-01' }, MM)));
  dash.draw('x-r-gold', (el) => TT.chart(el, [line('CBRT gold, tonnes', 'x_irf', 't', '#ffd23c', { width: 2.4, area: true }, '2012-01-01')], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' t' }));
})();
