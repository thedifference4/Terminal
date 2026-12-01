// Balance of payments & external sector page (EVDS category 40): current account, how it is financed, trade and tourism,
// external debt, short-term debt vs reserves, rollover ratios, international investment position. All $ bn unless noted.
(function () {
  const P = window.TTparse;
  ['bp_ca', 'bp_fin', 'bp_trd', 'bp_px', 'bp_ext', 'bp_iip', 'bp_st'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  const isN = (v) => typeof v === 'number' && !isNaN(v);
  const srt = (r) => (r || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  const z = (v) => isN(v) ? v : 0;
  const B = 1000; // $ mn → $ bn

  // Monthly flows → 12-month sums. BPM6 signs: financial account = net acquisition of assets − net incurrence of liabilities.
  // Financing identity: −CA = capital account + net errors & omissions + net inflows (FDI, portfolio, other, derivatives) − Δreserves.
  dash.calc('bp_m', { inputs: ['bp_ca', 'bp_fin', 'bp_trd', 'bp_px'], title: 'bp_m', fn: (ca, fin, trd, px) => {
    const F = {}, T = {}, X = {}; srt(fin).forEach((r) => { F[r.tarih] = r; }); srt(trd).forEach((r) => { T[r.tarih] = r; }); srt(px).forEach((r) => { X[r.tarih] = r; });
    const rows = srt(ca).filter((r) => isN(r.ODANA6_Q01)).map((r) => {
      const f = F[r.tarih] || {}, t = T[r.tarih] || {}, x = X[r.tarih] || {};
      const o = { date: r.tarih, ca: r.ODANA6_Q01 / B, goods: (r.ODANA6_Q02 - r.ODANA6_Q03) / B, serv: (r.ODANA6_Q05 - r.ODANA6_Q06) / B, prim: (r.ODANA6_Q08 - r.ODANA6_Q09) / B, sec: z(r.ODANA6_Q11) / B,
        gold: z(r.HARICCARIACIK_K4) / B, energy: z(r.HARICCARIACIK_K7) / B, core: z(r.HARICCARIACIK_K10) / B, cap: z(r.ODANA6_Q12) / B, xg: r.ODANA6_Q02 / B, mg: r.ODANA6_Q03 / B };
      if (isN(f.ODANA6_Q13)) {
        o.fdi = (f.ODANA6_Q15 - f.ODANA6_Q14) / B; o.port = (f.ODANA6_Q17 - f.ODANA6_Q16) / B; o.oth = (f.ODANA6_Q25 - f.ODANA6_Q20) / B;
        o.der = -(f.ODANA6_Q13 + (f.ODANA6_Q15 - f.ODANA6_Q14) + (f.ODANA6_Q17 - f.ODANA6_Q16) + (f.ODANA6_Q25 - f.ODANA6_Q20)) / B;
        o.neo = z(f.ODANA6_Q31) / B; o.res = -z(f.ODANA6_Q33) / B; o.misc = o.cap + o.der;
        o.port_eq = z(f.ODANA6_Q18) / B; o.port_debt = z(f.ODANA6_Q19) / B;
        o.ol_cb = z(f.ODANA6_Q26) / B; o.ol_bank = z(f.ODANA6_Q28) / B; o.ol_oth = z(f.ODANA6_Q29) / B; o.ol_gov = (z(f.ODANA6_Q25) - z(f.ODANA6_Q26) - z(f.ODANA6_Q28) - z(f.ODANA6_Q29)) / B;
      }
      if (isN(t.IHRACATBEC_9999)) { const k = 1e6; o.x = t.IHRACATBEC_9999 / k; o.x_inv = t.IHRACATBEC_1 / k; o.x_int = t.IHRACATBEC_2 / k; o.x_con = t.IHRACATBEC_3 / k; o.m = t.ITHALATBEC_9999 / k; o.m_inv = t.ITHALATBEC_1 / k; o.m_int = t.ITHALATBEC_2 / k; o.m_con = t.ITHALATBEC_3 / k; }
      if (isN(x.DT_IH_FIY_D01_2010)) { o.xuv = x.DT_IH_FIY_D01_2010; o.muv = x.DT_IT_FIY_D01_2010; o.xq = x.DT_IH_MIK_D01_2010; o.mq = x.DT_IT_MIK_D01_2010; o.tot = o.xuv / o.muv * 100; }
      if (isN(x.TURIZMGELGIT_GK178635)) o.tour = x.TURIZMGELGIT_GK178635 / 1e6;
      if (isN(x.ODEMGZS_GTOPLAM)) o.vis = x.ODEMGZS_GTOPLAM / 1e6;
      return o;
    });
    // trade rows exist one month beyond the BoP: append them
    srt(trd).forEach((t) => { if (!rows.find((r) => r.date === t.tarih) && isN(t.IHRACATBEC_9999)) rows.push({ date: t.tarih, x: t.IHRACATBEC_9999 / 1e6, x_inv: t.IHRACATBEC_1 / 1e6, x_int: t.IHRACATBEC_2 / 1e6, x_con: t.IHRACATBEC_3 / 1e6, m: t.ITHALATBEC_9999 / 1e6, m_inv: t.ITHALATBEC_1 / 1e6, m_int: t.ITHALATBEC_2 / 1e6, m_con: t.ITHALATBEC_3 / 1e6 }); });
    rows.sort((a, b) => a.date < b.date ? -1 : 1);
    const K12 = ['ca', 'goods', 'serv', 'prim', 'sec', 'gold', 'energy', 'core', 'fdi', 'port', 'oth', 'neo', 'res', 'misc', 'port_eq', 'port_debt', 'ol_cb', 'ol_bank', 'ol_oth', 'ol_gov', 'x', 'm', 'x_inv', 'x_int', 'x_con', 'm_inv', 'm_int', 'm_con', 'tour', 'vis', 'xg', 'mg'];
    rows.forEach((o, i) => {
      if (i < 11) return; const w = rows.slice(i - 11, i + 1);
      K12.forEach((k) => { if (w.every((r) => isN(r[k]))) o[k + '12'] = d3.sum(w, (r) => r[k]); });
      if (o.x12 && o.m12) o.cover = o.x12 / o.m12 * 100;
      if (o.tour12 && o.vis12) o.spend = o.tour12 / o.vis12 * 1000; // $ per visitor
      const p = rows[i - 12]; if (p) { ['x12', 'm12', 'tour12', 'vis12'].forEach((k) => { if (o[k] && p[k]) o[k + '_y'] = (o[k] / p[k] - 1) * 100; }); }
      const q3 = (k) => d3.mean(rows.slice(i - 2, i + 1), (r) => r[k]), q3p = (k) => d3.mean(rows.slice(i - 14, i - 11), (r) => r[k]);
      if (i >= 14 && isN(o.xq)) { o.xq_y = (q3('xq') / q3p('xq') - 1) * 100; o.mq_y = (q3('mq') / q3p('mq') - 1) * 100; }
    });
    return rows;
  } });

  dash.calc('bp_q', { inputs: ['bp_ext', 'bp_iip', 'bp_m'], title: 'bp_q', fn: (e, iip, m) => {
    const I = {}; srt(iip).forEach((r) => { I[r.tarih] = r; });
    const M = {}; (m || []).forEach((r) => { M[r.date] = r; });
    return srt(e).filter((r) => isN(r.BRUTDBORCLU_G1)).map((r) => {
      const i = I[r.tarih] || {}; const qEnd = r.tarih.slice(0, 5) + String(Number(r.tarih.slice(5, 7)) + 2).padStart(2, '0') + '-01';
      const o = { date: r.tarih, ged: r.BRUTDBORCLU_G1 / B, pub: r.BRUTDBORCLU_G2 / B, cb: r.BRUTDBORCLU_G13 / B, priv: r.BRUTDBORCLU_G14 / B, st: r.BRUTDBORCLU_G19 / B, lt: r.BRUTDBORCLU_G37 / B, ned: r.NETDISBORC_G1 / B };
      if (isN(i.UYPUCAY_K1)) Object.assign(o, { niip: i.UYPUCAY_K1 / B, a_fdi: i.UYPUCAY_K3 / B, a_port: i.UYPUCAY_K6 / B, a_oth: i.UYPUCAY_K15 / B, a_res: i.UYPUCAY_K32 / B, a_der: z(i.UYPUCAY_K88) / B, l_fdi: i.UYPUCAY_K41 / B, l_port: i.UYPUCAY_K44 / B, l_oth: i.UYPUCAY_K58 / B, l_der: z(i.UYPUCAY_K89) / B, a: i.UYPUCAY_K2 / B, l: i.UYPUCAY_K40 / B });
      const mm = M[qEnd]; if (mm && mm.xg12) o.ged_x = o.ged / mm.xg12 * 100; // gross external debt ÷ 12m goods exports
      return o;
    });
  } });

  dash.calc('bp_s', { inputs: ['bp_st'], title: 'bp_s', fn: (s) => srt(s).map((r) => ({ date: r.tarih, sted: isN(r.KALANVADE_K20) ? r.KALANVADE_K20 / B : null, s_cb: z(r.KALANVADE_K1) / B, s_gov: z(r.KALANVADE_K4) / B, s_bank: z(r.KALANVADE_K5) / B, s_oth: z(r.KALANVADE_K12) / B,
    roll_b: r.ODEROLL_K3, roll_o: r.ODEROLL_K4, gres: isN(r.AB_TOPLAM) ? r.AB_TOPLAM / B : null, cover: isN(r.KALANVADE_K20) && isN(r.AB_TOPLAM) ? r.AB_TOPLAM / r.KALANVADE_K20 * 100 : null })) });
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
  const QL = (d) => 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) + ' ' + d.getUTCFullYear();
  const line = (name, id, k, color, o, f) => Object.assign({ name, color, values: rows(id).filter(has(k)).filter((r) => !f || r.date >= f).map((r) => ({ x: PD(r.date), y: r[k] })) }, o || {});
  const ST = (el, id, k, keys, o) => { const r = rows(id).filter(has(k)); if (!r.length) return fail(el, 'No data.'); TT.stack(el, r.map((x) => ({ x: PD(x.date), v: Object.fromEntries(keys.map((q) => [q.key, x[q.key]])), line: o.lineKey ? x[o.lineKey] : null })), keys, o); };
  const MY = (d) => MON[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2);
  const M12 = { tipDate: (x) => '12m to ' + ML(x), pad: 0.15, xFmt: MY };

  // ---- KPIs ----
  kv('bp-k-ca', () => { const r = lastOf('bp_m', 'ca12'); return r && { text: S(r.ca12, 1) + ' bn', tone: r.ca12 }; });
  kv('bp-k-ca-c', () => { const r = lastOf('bp_m', 'ca12'), p = prevOf('bp_m', 'ca12', 12); return r && { text: '12m to ' + ML(r.date) + (p ? ' · yr ago ' + S(p.ca12, 1) : '') }; });
  kv('bp-k-core', () => { const r = lastOf('bp_m', 'core12'); return r && { text: S(r.core12, 1) + ' bn', tone: r.core12 }; });
  kv('bp-k-core-c', () => { const r = lastOf('bp_m', 'energy12'); return r && { text: 'energy ' + S(r.energy12, 1) + ' · gold ' + S(r.gold12, 1) }; });
  kv('bp-k-x', () => { const r = lastOf('bp_m', 'x12'); return r && { text: '$' + N(r.x12, 1) + ' bn' }; });
  kv('bp-k-x-c', () => { const r = lastOf('bp_m', 'x12_y'); return r && { text: '12m exports · ' + S(r.x12_y, 1) + '% y/y · ' + ML(r.date), tone: r.x12_y }; });
  kv('bp-k-tour', () => { const r = lastOf('bp_m', 'tour12'); return r && { text: '$' + N(r.tour12, 1) + ' bn' }; });
  kv('bp-k-tour-c', () => { const r = lastOf('bp_m', 'tour12_y'); return r && { text: '12m tourism · ' + S(r.tour12_y, 1) + '% y/y', tone: r.tour12_y }; });
  kv('bp-k-cov', () => { const r = lastOf('bp_s', 'cover'); return r && { text: N(r.cover, 0) + '%', tone: r.cover - 100 }; });
  kv('bp-k-cov-c', () => { const r = lastOf('bp_s', 'cover'); return r && { text: 'reserves ÷ ST debt · ' + ML(r.date) }; });
  kv('bp-k-ged', () => { const r = lastOf('bp_q', 'ged'); return r && { text: '$' + N(r.ged, 0) + ' bn' }; });
  kv('bp-k-ged-c', () => { const r = lastOf('bp_q', 'niip'); return r && { text: 'gross ext. debt · NIIP ' + S(r.niip, 0) + ' bn · ' + QL(PD(r.date)) }; });

  // ---- story ----
  dash.draw('bp-story', (el) => {
    el.replaceChildren();
    const m = lastOf('bp_m', 'ca12'), p = prevOf('bp_m', 'ca12', 12), f = lastOf('bp_m', 'fdi12'), t = lastOf('bp_m', 'x12'), s = lastOf('bp_s', 'cover'), q = lastOf('bp_q', 'niip'), tot = lastOf('bp_m', 'tot'), totp = prevOf('bp_m', 'tot', 12);
    if (!m) return;
    const fin = f ? [['FDI', f.fdi12], ['portfolio', f.port12], ['loans & deposits', f.oth12], ['errors & omissions', f.neo12]].sort((a, b) => b[1] - a[1]) : [];
    const L = [
      ['CURRENT', 'Over the 12 months to ' + ML(m.date) + ' the current account was ' + S(m.ca12, 1) + ' bn$ (a year earlier ' + S(p && p.ca12, 1) + '). Goods ' + S(m.goods12, 1) + ', services ' + S(m.serv12, 1) + ' (tourism the main item), income ' + S(m.prim12 + m.sec12, 1) + '.'],
      ['CORE', 'Excluding energy (' + S(m.energy12, 1) + ') and gold (' + S(m.gold12, 1) + '), the balance was ' + S(m.core12, 1) + ' bn$: ' + (m.core12 > 0 ? 'the underlying economy earns more FX than it spends; energy and gold create the deficit.' : 'even without energy and gold the economy spends more FX than it earns.')],
      ['FINANCING', f ? 'The biggest private sources over 12 months: ' + fin.slice(0, 2).map((x) => x[0] + ' ' + S(x[1], 1)).join(', ') + '; reserves ' + (f.res12 > 0 ? 'were drawn down by ' + N(f.res12, 1) : 'rose by ' + N(-f.res12, 1)) + ' bn$.' : ''],
      ['TRADE', t ? '12-month exports $' + N(t.x12, 1) + ' bn (' + S(t.x12_y, 1) + '% y/y), imports $' + N(t.m12, 1) + ' bn; exports cover ' + N(t.cover, 1) + '% of imports.' + (tot && totp ? ' Terms of trade ' + (tot.tot > totp.tot ? 'improved' : 'worsened') + ' over the year.' : '') : ''],
      ['DEBT', (s ? 'Reserves cover ' + N(s.cover, 0) + '% of external debt due within 12 months.' : '') + (q ? ' Net international investment position ' + S(q.niip, 0) + ' bn$ (' + QL(PD(q.date)) + ').' : '')]
    ];
    L.filter((x) => x[1]).forEach(([k, txt]) => { const p2 = document.createElement('p'); p2.className = 'story'; const b = document.createElement('b'); b.textContent = k; p2.appendChild(b); p2.appendChild(document.createTextNode(' ' + txt)); el.appendChild(p2); });
  });

  // ---- CAB: current account ----
  const CAK = [{ key: 'goods12', label: 'Goods', color: '#ff4545' }, { key: 'serv12', label: 'Services', color: '#2ee66b' }, { key: 'prim12', label: 'Primary income (interest, dividends)', color: '#c86bff' }, { key: 'sec12', label: 'Secondary income (transfers)', color: '#a0a0a0' }];
  dash.draw('bp-c-stack', (el) => ST(el, 'bp_m', 'ca12', CAK, Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$', lineKey: 'ca12', lineLabel: 'Current account (12m)', lineColor: '#e8e8e8' }, M12)));
  const COREK = [{ key: 'core12', label: 'Core (excl. energy & gold)', color: '#3cc8f0' }, { key: 'energy12', label: 'Energy, net', color: '#ff8c42' }, { key: 'gold12', label: 'Non-monetary gold, net', color: '#ffd23c' }];
  dash.draw('bp-c-core', (el) => ST(el, 'bp_m', 'ca12', COREK, Object.assign({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$', lineKey: 'ca12', lineLabel: 'Current account (12m)', lineColor: '#e8e8e8' }, M12)));
  dash.draw('bp-c-month', (el) => {
    const r = rows('bp_m').filter(has('ca')).slice(-36); if (!r.length) return fail(el, 'No data.');
    TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { c: x.ca }, line: x.core })), [{ key: 'c', label: 'Monthly current account', color: '#3cc8f0' }], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 2) + ' bn$', lineLabel: 'Core balance', lineColor: '#ffd23c', tipDate: ML, xFmt: MY, pad: 0.2, signColors: ['#2ee66b', '#ff4545'] });
  });
  dash.draw('bp-c-season', (el) => {
    const r = rows('bp_m').filter(has('ca')); if (!r.length) return fail(el, 'No data.');
    const yrs = [...new Set(r.map((x) => x.date.slice(0, 4)))].slice(-4), cols = ['#5a5a5a', '#8a8a8a', '#3cc8f0', '#ffa028'];
    TT.chart(el, yrs.map((y, i) => ({ name: y, color: cols[i + 4 - yrs.length], width: i === yrs.length - 1 ? 2.6 : 1.6, dots: i === yrs.length - 1, values: r.filter((x) => x.date.startsWith(y)).map((x) => ({ x: new Date(Date.UTC(2000, Number(x.date.slice(5, 7)) - 1, 1)), y: x.ca })) })), { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 2) + ' bn$', refs: [{ y: 0, label: '' }] });
  });

  // ---- FIN: financing ----
  const FK = [{ key: 'fdi12', label: 'Foreign direct investment', color: '#2ee66b' }, { key: 'port12', label: 'Portfolio', color: '#3cc8f0' }, { key: 'oth12', label: 'Loans, deposits, trade credit', color: '#c86bff' }, { key: 'neo12', label: 'Net errors & omissions', color: '#8a8a8a' }, { key: 'misc12', label: 'Capital account & derivatives', color: '#4a4a4a' }, { key: 'res12', label: 'Reserves (+ = drawn down)', color: '#ffd23c' }];
  dash.draw('bp-f-stack', (el) => {
    const r = rows('bp_m').filter(has('fdi12')); if (!r.length) return fail(el, 'No data.');
    TT.stack(el, r.map((x) => ({ x: PD(x.date), v: Object.fromEntries(FK.map((q) => [q.key, x[q.key]])), line: -x.ca12 })), FK, Object.assign({ height: 330, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$', lineLabel: 'Financing need (= −current account)', lineColor: '#e8e8e8' }, M12));
  });
  const PK = [{ key: 'port_eq12', label: 'Equities (non-resident purchases)', color: '#2ee66b' }, { key: 'port_debt12', label: 'Debt securities (bonds, eurobonds)', color: '#3cc8f0' }];
  dash.draw('bp-f-port', (el) => ST(el, 'bp_m', 'port_eq12', PK, Object.assign({ height: 250, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$' }, M12)));
  const OK = [{ key: 'ol_bank12', label: 'Banks', color: '#c86bff' }, { key: 'ol_oth12', label: 'Corporates & other', color: '#ffa028' }, { key: 'ol_cb12', label: 'Central bank', color: '#ffd23c' }, { key: 'ol_gov12', label: 'General government', color: '#a0a0a0' }];
  dash.draw('bp-f-oth', (el) => ST(el, 'bp_m', 'ol_bank12', OK, Object.assign({ height: 250, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$' }, M12)));
  dash.draw('bp-f-roll', (el) => {
    TT.chart(el, [line('Banks', 'bp_s', 'roll_b', '#c86bff', { width: 2.2 }), line('Corporates & other', 'bp_s', 'roll_o', '#ffa028', { width: 2.2 })], { height: 240, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 100, label: '100% = fully rolled' }] });
  });

  // ---- TRD: trade & tourism ----
  dash.draw('bp-t-xm', (el) => {
    TT.chart(el, [line('Exports (12m)', 'bp_m', 'x12', '#2ee66b', { width: 2.4 }), line('Imports (12m)', 'bp_m', 'm12', '#ff4545', { width: 2.4 })], { height: 250, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' });
  });
  dash.draw('bp-t-cover', (el) => {
    TT.chart(el, [line('Exports ÷ imports (12m)', 'bp_m', 'cover', '#ffa028', { width: 2.4, area: true })], { height: 250, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });
  const MK = [{ key: 'm_int12', label: 'Intermediate goods (incl. energy, gold)', color: '#ff8c42' }, { key: 'm_inv12', label: 'Capital goods', color: '#3cc8f0' }, { key: 'm_con12', label: 'Consumer goods', color: '#ff6b9a' }];
  dash.draw('bp-t-imp', (el) => ST(el, 'bp_m', 'm_int12', MK, Object.assign({ height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, M12)));
  const XK = [{ key: 'x_int12', label: 'Intermediate goods', color: '#ff8c42' }, { key: 'x_inv12', label: 'Capital goods', color: '#3cc8f0' }, { key: 'x_con12', label: 'Consumer goods', color: '#ff6b9a' }];
  dash.draw('bp-t-exp', (el) => ST(el, 'bp_m', 'x_int12', XK, Object.assign({ height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, M12)));
  dash.draw('bp-t-tot', (el) => {
    TT.chart(el, [line('Terms of trade (export ÷ import unit values)', 'bp_m', 'tot', '#ffd23c', { width: 2.4 }), line('Export unit values', 'bp_m', 'xuv', '#2ee66b', { dash: true }), line('Import unit values', 'bp_m', 'muv', '#ff4545', { dash: true })], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) });
  });
  dash.draw('bp-t-vol', (el) => {
    TT.chart(el, [line('Export volume', 'bp_m', 'xq_y', '#2ee66b', { width: 2.2 }), line('Import volume', 'bp_m', 'mq_y', '#ff4545', { width: 2.2 })], { height: 240, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => S(v, 1) + '%', refs: [{ y: 0, label: '' }] });
  });
  dash.draw('bp-t-tour', (el) => {
    TT.chart(el, [line('Tourism revenue, $ bn (12m)', 'bp_m', 'tour12', '#2ee66b', { width: 2.4 }), line('Visitors, mn (12m)', 'bp_m', 'vis12', '#3cc8f0', { width: 2.2 })], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) });
  });
  dash.draw('bp-t-spend', (el) => {
    TT.chart(el, [line('Revenue per visitor, $ (12m)', 'bp_m', 'spend', '#ffa028', { width: 2.4, area: true })], { height: 240, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 0) });
  });

  // ---- EXD: external debt & investment position ----
  const DK = [{ key: 'priv', label: 'Private sector', color: '#ffa028' }, { key: 'pub', label: 'Public sector', color: '#3cc8f0' }, { key: 'cb', label: 'Central bank', color: '#ffd23c' }];
  dash.draw('bp-d-ged', (el) => ST(el, 'bp_q', 'ged', DK, { height: 280, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'ned', lineLabel: 'Net external debt', lineColor: '#e8e8e8', tipDate: QL, xFmt: QL, pad: 0.2 }));
  dash.draw('bp-d-term', (el) => {
    TT.chart(el, [line('Short-term (original maturity)', 'bp_q', 'st', '#ff4545', { width: 2.2 }), line('Long-term', 'bp_q', 'lt', '#3cc8f0', { width: 2.2 })], { height: 240, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' });
  });
  const SK = [{ key: 's_bank', label: 'Banks', color: '#c86bff' }, { key: 's_oth', label: 'Corporates & other', color: '#ffa028' }, { key: 's_cb', label: 'Central bank', color: '#ffd23c' }, { key: 's_gov', label: 'General government', color: '#3cc8f0' }];
  dash.draw('bp-d-sted', (el) => ST(el, 'bp_s', 'sted', SK, { height: 280, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineKey: 'gres', lineLabel: 'Gross reserves', lineColor: '#2ee66b', tipDate: ML, xFmt: MY, pad: 0.15 }));
  dash.draw('bp-d-cover', (el) => {
    TT.chart(el, [line('Gross reserves ÷ short-term debt by remaining maturity', 'bp_s', 'cover', '#2ee66b', { width: 2.4, area: true })], { height: 240, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 0) + '%', refs: [{ y: 100, label: 'Greenspan–Guidotti 100%' }] });
  });
  const AK = [{ key: 'a_res', label: 'Assets: reserves', color: '#ffd23c' }, { key: 'a_fdi', label: 'Assets: FDI abroad', color: '#2ee66b' }, { key: 'a_port', label: 'Assets: portfolio', color: '#3cc8f0' }, { key: 'a_oth', label: 'Assets: deposits & loans', color: '#4f7cff' }, { key: 'l_fdi', label: 'Liabilities: FDI', color: '#ff8c42' }, { key: 'l_port', label: 'Liabilities: portfolio', color: '#ff6b9a' }, { key: 'l_oth', label: 'Liabilities: loans & deposits', color: '#ff4545' }];
  dash.draw('bp-d-iip', (el) => {
    const r = rows('bp_q').filter(has('niip')); if (!r.length) return fail(el, 'No data.');
    TT.stack(el, r.map((x) => ({ x: PD(x.date), v: { a_res: x.a_res, a_fdi: x.a_fdi, a_port: x.a_port, a_oth: x.a_oth + x.a_der, l_fdi: -x.l_fdi, l_port: -x.l_port, l_oth: -(x.l_oth + x.l_der) }, line: x.niip })), AK, { height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 1) + ' bn$', lineLabel: 'Net international investment position', lineColor: '#e8e8e8', tipDate: QL, xFmt: QL, pad: 0.2 });
  });
  dash.draw('bp-d-table', (tb) => {
    tb.replaceChildren(); const q = rows('bp_q'), s = rows('bp_s').filter(has('sted')); if (q.length < 5 || !s.length) return;
    const Q = q[q.length - 1], Q1 = q[q.length - 2], Q4 = q[q.length - 5], S0 = s[s.length - 1], S12 = s[s.length - 13];
    const add = (lbl, a, b, c, inv, unit) => { const tr = tb.insertRow(); const cl = (t, k) => { const td = tr.insertCell(); td.textContent = t; if (k) td.className = k; return td; }; cl(lbl, lbl.startsWith('  ') ? 'mu' : 'hi'); cl((a < 0 ? '−' : '') + (unit || '$') + N(Math.abs(a), 1), 'r yl'); tone(cl(S(a - b, 1), 'r'), a - b, inv); tone(cl(c == null ? '—' : S(a - c, 1), 'r'), c == null ? null : a - c, inv); };
    add('Gross external debt', Q.ged, Q1.ged, Q4.ged, true); add('  Private sector', Q.priv, Q1.priv, Q4.priv, true); add('  Public sector', Q.pub, Q1.pub, Q4.pub, true); add('  Central bank', Q.cb, Q1.cb, Q4.cb, true);
    add('Net external debt', Q.ned, Q1.ned, Q4.ned, true); add('Net investment position', Q.niip, Q1.niip, Q4.niip, false);
    add('Short-term debt (remaining maturity)', S0.sted, s[s.length - 2].sted, S12 && S12.sted, true);
    const tr = tb.insertRow(); [['Reserves ÷ ST debt', 'hi'], [N(S0.cover, 0) + '%', 'r yl'], [S(S0.cover - s[s.length - 2].cover, 0) + ' pp', 'r'], [S12 ? S(S0.cover - S12.cover, 0) + ' pp' : '—', 'r']].forEach(([t, k]) => { const td = tr.insertCell(); td.textContent = t; td.className = k; });
    const cap = tb.closest('table').previousElementSibling; if (cap && cap.dataset.cap) cap.textContent = 'Debt and IIP: ' + QL(PD(Q.date)) + ', change over 1 and 4 quarters · short-term debt: ' + ML(S0.date) + ', change over 1 and 12 months';
  });
})();
