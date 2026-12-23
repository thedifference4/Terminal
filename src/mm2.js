// MONEY MARKETS › TLC (TL short-end curve), REAL (real rates), CARRY (TL carry trade) and PPK (meeting calendar with
// every market-implied path on one table). Built only from data already on the page: rates, mm_w (deposits), egri
// (T-bills), fx_fwd (VİOP-implied TL yields), inflation, pka (survey), usmm/gq1 (US rates), ois_path, fx_path.
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const P = (v, d) => isN(v) ? N(v, d == null ? 2 : d) + '%' : '—';
  const PP = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 2 : d) : '—';
  const BP = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 0) + ' bp' : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const DAY = 864e5;
  const today = () => { const t = new Date(); return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); };
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const sortBy = (a, k) => a.slice().sort((x, y) => (x[k] < y[k] ? -1 : x[k] > y[k] ? 1 : 0));
  const AY = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dtx = (s) => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(s)); return m ? (+m[3]) + ' ' + AY[+m[2]] + ' ' + m[1].slice(2) : String(s); };

  // ---------- latest building blocks ----------
  const lastRate = () => sortBy(rows('rates').filter((r) => isN(r.tlref)), 'tarih').pop() || null;
  const lastW = () => rows('mm_w').filter((r) => isN(r.d1m)).pop() || null;
  const pol = () => { const p = rows('mm_policy')[0]; return p ? p.policy : null; };
  const cpi = () => sortBy(rows('inflation').filter((r) => isN(r.rate)), 'date');
  const survey = () => sortBy(rows('pka').filter((r) => isN(r.tufe_12a)), 'tarih');
  const usRate = () => { const q = rows('gq1').find((r) => r.symbol === '^IRX'); if (q && isN(q.current_price)) return q.current_price; const m = rows('fx_fwd'); return null; };
  const spot = () => { const t = (window.TT_RAW && window.TT_RAW.fx_fwd) || ''; const m = /^spot_usdtry:\s*([\d.]+)/m.exec(t); return m ? +m[1] : null; };
  const fxMeta = (k) => { const t = (window.TT_RAW && window.TT_RAW.fx_fwd) || ''; const m = new RegExp('^' + k + ':\\s*([\\d.\\-]+)', 'm').exec(t); return m ? +m[1] : null; };

  // ---------- TLC: one curve from every TL short-rate source ----------
  dash.calc('mm_tlc', { inputs: ['rates', 'mm_w', 'egri', 'fx_fwd', 'mm_policy'], title: 'mm_tlc', fn: () => {
    const t0 = today(), r = lastRate(), w = lastW(), p = pol(), out = [];
    const pt = (src, label, days, v) => { if (isN(v) && days > 0) out.push({ src, label, days, x: t0 + days * DAY, v }); };
    // market rates only: deposit rates are bank funding costs, not points on a risk-free curve (they are in LIQ)
    if (r) { pt('O/N', 'TLREF', 1, r.tlref); pt('O/N', 'CBRT avg funding', 1, r.aofm); pt('O/N', 'BIST O/N repo', 1, r.bist_repo); }
    if (isN(p)) pt('CBRT 1W repo', '1W repo (policy)', 7, p);
    rows('egri').forEach((b) => pt('T-bills', b.kod, b.gun, b.ois_esdegeri));
    rows('fx_fwd').filter((x) => x.pair === 'USDTRY' && x.volume_tl >= 10e6).forEach((x) => pt('VİOP-implied', x.code, x.days, x.implied_try_yield));
    return out.sort((a, b) => a.days - b.days);
  } });
  dash.draw('tlc-chart', (el) => {
    const r = rows('mm_tlc'); const p = pol();
    const COL = { 'O/N': '#ffa028', 'CBRT 1W repo': '#ffd23c', 'T-bills': '#2ee66b', 'VİOP-implied': '#c792ea' };
    const S = Object.keys(COL).filter((s) => r.some((x) => x.src === s)).map((s) => ({ name: s, color: COL[s], width: s === 'O/N' || s === 'CBRT 1W repo' ? 0 : 1.8, dots: true, values: r.filter((x) => x.src === s).map((x) => ({ x: x.x, y: x.v })) }));
    TT.chart(el, S, { height: 280, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', refs: isN(p) ? [{ y: p, label: 'policy ' + N(p, 2) + '%' }] : [], empty: 'No data.' });
  });
  dash.draw('tlc-tbl', (tb) => {
    tb.replaceChildren(); const p = pol();
    rows('mm_tlc').forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c(x.src, 'mu'); c(x.label, 'hi'); c(String(x.days), 'r mu'); c(P(x.v), 'r'); const s = c(isN(p) ? BP((x.v - p) * 100) : '—', 'r'); s.classList.toggle('up', x.v < p); s.classList.toggle('dn', x.v > p); });
  });

  // ---------- REAL: ex-post (vs trailing CPI) and ex-ante (vs 12-month survey expectation) ----------
  dash.calc('mm_real', { inputs: ['rates', 'rates_hist', 'inflation', 'pka', 'mm_policy'], title: 'mm_real', fn: () => {
    // static history (Jun 2025 – May 2026, data/rates_hist.txt) + the live file, so the real-rate chart covers ~18 months
    const hist = rows('rates_hist').map((r) => ({ tarih: r.tarih, tlref: isN(r.tlref) ? r.tlref : r.BISTTLREF_ORAN, aofm: isN(r.aofm) ? r.aofm : r.APIFON4 })).filter((r) => r.tarih && isN(r.tlref));
    const live = rows('rates').filter((r) => isN(r.tlref)); const l0 = live.length ? sortBy(live.slice(), 'tarih')[0].tarih : '9999';
    const rs = sortBy(hist.filter((r) => r.tarih < l0).concat(live), 'tarih'); if (!rs.length) return [];
    const ci = cpi(), sv = survey();
    const at = (arr, k, d) => { let v = null; for (const r of arr) { if (r[k] <= d) v = r; else break; } return v; };
    const byMonth = {}; rs.forEach((r) => { byMonth[r.tarih.slice(0, 7)] = r; });
    const real = (n, i) => ((1 + n / 100) / (1 + i / 100) - 1) * 100;
    return Object.keys(byMonth).sort().map((m) => { const r = byMonth[m]; const c = at(ci, 'date', r.tarih), s = at(sv, 'tarih', r.tarih);
      return { date: r.tarih, tlref: r.tlref, aofm: r.aofm, cpi: c ? c.rate : null, exp: s ? s.tufe_12a : null, post: c ? real(r.tlref, c.rate) : null, ante: s ? real(r.tlref, s.tufe_12a) : null };
    });
  } });
  dash.draw('real-chart', (el) => {
    const r = rows('mm_real');
    TT.chart(el, [{ name: 'Real TLREF vs past inflation (ex-post)', color: '#ffa028', width: 2, values: r.filter((x) => isN(x.post)).map((x) => ({ x: TT.parseD(x.date), y: x.post })) },
      { name: 'Real TLREF vs 12-month expectation (ex-ante)', color: '#2ee66b', width: 2, values: r.filter((x) => isN(x.ante)).map((x) => ({ x: TT.parseD(x.date), y: x.ante })) }],
    { height: 240, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', refs: [{ y: 0, label: '0' }], empty: 'No data.' });
  });
  const kv = (n, f) => dash.draw(n, (el) => { const v = f(); el.textContent = v == null ? '—' : v; });
  const lr = () => rows('mm_real').filter((x) => isN(x.post) || isN(x.ante)).pop();
  kv('mm2-k-ante', () => { const x = lr(); return x && isN(x.ante) ? P(x.ante, 1) : null; });
  kv('mm2-k-ante-c', () => { const x = lr(); return x ? 'TLREF ' + N(x.tlref, 2) + '% − 12-month expected inflation ' + N(x.exp, 2) + '% (survey)' : null; });
  kv('mm2-k-post', () => { const x = lr(); return x && isN(x.post) ? P(x.post, 1) : null; });
  kv('mm2-k-post-c', () => { const x = lr(); return x ? 'TLREF − annual CPI ' + N(x.cpi, 2) + '%' : null; });

  // ---------- CARRY: TL vs USD ----------
  dash.calc('mm_carry', { inputs: ['rates', 'fx_fwd', 'pka', 'gq1', 'wcrs'], title: 'mm_carry', fn: () => {
    const r = lastRate(), s = spot(), sv = survey().pop(), us = isN(fxMeta('usd_rate')) ? fxMeta('usd_rate') : usRate();
    if (!r || !isN(us)) return [];
    const carry = r.tlref - us;
    const v90 = fxMeta('vol90'), tw = rows('wcrs').find((x) => x.code === 'TRY'), ve = tw && isN(tw.vol) ? tw.vol : fxMeta('vol_ewma');
    const u = rows('fx_fwd').filter((x) => x.pair === 'USDTRY' && isN(x.ann_dep_pct)).sort((a, b) => Math.abs(a.days - 365) - Math.abs(b.days - 365))[0];
    const exp = sv && isN(sv.usd_12a) && isN(s) ? (sv.usd_12a / s - 1) * 100 : null;
    // a year of overnight lira along the priced rate path, compounded daily (src/carry.js)
    const C1 = window.TTcash && window.TTcash('path'), G = C1 ? C1.g(1) : Math.pow(1 + r.tlref / 36500, 365), u1 = (rows('ust').find((x) => x.tenor === '1Y') || {}).yield, us1 = isN(u1) ? u1 : us; // one-year bill for the one-year comparisons, as in FX › PATH 1
    return [{ tlref: r.tlref, us, carry, vol: isN(ve) ? ve : v90, v90, ratio: isN(ve || v90) && (ve || v90) > 0 ? carry / (ve || v90) : null, fwd_dep: u ? u.ann_dep_pct : null, fwd_days: u ? u.days : null,
      exp_dep: exp, usd12: sv ? sv.usd_12a : null, spot: s, g1: G, net_survey: isN(exp) && isN(G) ? (G / (1 + exp / 100) / (1 + us1 / 100) - 1) * 100 : null, be: isN(s) && isN(G) ? s * G / (1 + us1 / 100) : null }];
  } });
  const cr = () => rows('mm_carry')[0];
  kv('mm2-k-carry', () => { const c = cr(); return c ? PP(c.carry, 1) + ' pp' : null; });
  kv('mm2-k-carry-c', () => { const c = cr(); return c ? 'TLREF ' + N(c.tlref, 2) + '% − US 3M ' + N(c.us, 2) + '% · carry/vol ' + N(c.ratio, 1) : null; });
  kv('mm2-k-be', () => { const c = cr(); return c && isN(c.be) ? N(c.be, 2) : null; });
  kv('mm2-k-be-c', () => { const c = cr(); return c ? '1-year breakeven USD/TRY (spot ' + N(c.spot, 4) + ') · survey 12M ' + N(c.usd12, 2) : null; });
  dash.draw('carry-tbl', (tb) => {
    tb.replaceChildren(); const c = cr();
    const LE = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
    const N = (v, d) => isN(v) ? LE.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
    const P = (v, d) => isN(v) ? N(v, d == null ? 2 : d) + '%' : '—';
    const PP = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 2 : d) : '—';
    if (!c) { const td = tb.insertRow().insertCell(); td.colSpan = 3; td.className = 'mu'; td.textContent = 'No data.'; return; }
    const line = (a, b, note, tone) => { const tr = tb.insertRow(); const x = tr.insertCell(); x.textContent = a; x.className = 'hi'; const y = tr.insertCell(); y.textContent = b; y.className = 'r' + (tone > 0 ? ' up' : tone < 0 ? ' dn' : ''); const z = tr.insertCell(); z.textContent = note || ''; z.className = 'mu'; };
    line('TRY overnight yield (TLREF)', P(c.tlref), 'what the investor earns in TRY');
    line('USD 3-month yield (US T-bill)', P(c.us), 'funding / alternative');
    line('Nominal carry', PP(c.carry) + ' pp', 'in favour of TRY', c.carry);
    line('Annual depreciation priced by VİOP', P(c.fwd_dep), c.fwd_days ? c.fwd_days + '-day contract · largely mirrors the rate gap' : '');
    line('Survey 12-month depreciation expectation', P(c.exp_dep), 'CBRT Survey of Market Participants · ' + N(c.usd12, 2));
    line('Lira overnight, one year', isN(c.g1) ? PP((c.g1 - 1) * 100) + '%' : '—', 'rolled daily along the rate path that bills and bonds price');
    line('Gain over dollars if the survey is right', isN(c.net_survey) ? PP(c.net_survey) + '%' : '—', 'in dollars, against one-year US bills, if USD/TRY rises as much as the survey expects', c.net_survey || 0);
    line('USD/TRY volatility (annualised)', P(c.vol, 1), '6M realised, weekly returns: same measure as FRD 6 and FXV 2');
    line('Carry-to-volatility', N(c.ratio, 1), 'above 1 is usually seen as attractive. TLREF-based here; FRD 6 uses the CBRT funding rate. Realised volatility is low because the lira is managed, so the ratio comes out very high', c.ratio >= 1 ? 1 : 0);
    line('1-year breakeven USD/TRY', N(c.be, 4), 'staying in TRY pays as long as USD/TRY stays below this');
    [...tb.rows].forEach((r) => { if (r.cells[2]) { r.cells[2].style.whiteSpace = 'normal'; r.cells[2].classList.add('mu'); } });
  });


  // ---------- PPK: meeting calendar with every implied path ----------
  dash.calc('mm_ppk', { inputs: ['ois_path', 'fx_path', 'pka', 'mm_policy'], title: 'mm_ppk', fn: () => {
    const o = rows('ois_path')[0], v = rows('fx_path'), sv = survey().pop(), p = pol(), t0 = today();
    const m = {}; const get = (d) => (m[d] = m[d] || { date: d });
    if (o && o.now) o.now.meets.forEach((x) => { const r = get(x.date); r.official = x.official; r.ois = x.policy; r.ois_chg = x.chg_bp; });
    v.forEach((x) => { const r = get(String(x.meeting)); r.viop = x.rate_after; r.viop_chg = isN(x.policy_step_bp) ? x.policy_step_bp : x.change_bp; });
    const list = Object.values(m).filter((r) => T(r.date) > t0).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (list[0] && sv) list[0].survey = sv.ppk_ilk;
    const ye = list.filter((r) => r.date.slice(0, 4) === iso(t0).slice(0, 4)).pop(); if (ye && sv && ye !== list[0]) ye.survey_ye = sv.ppk_ys; else if (ye && sv) ye.survey_ye = sv.ppk_ys;
    list.forEach((r) => { r.days = Math.round((T(r.date) - t0) / DAY); });
    // first step measured against the policy rate for both models (the OIS model reports it against today's funding rate)
    if (list[0] && isN(list[0].ois) && isN(p)) list[0].ois_chg = Math.round((list[0].ois - p) * 100);
    return list.slice(0, 10).map((r) => Object.assign(r, { policy: p }));
  } });
  function T(s) { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(s)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  dash.draw('ppk-tbl', (tb) => {
    tb.replaceChildren(); const r = rows('mm_ppk');
    if (!r.length) { const td = tb.insertRow().insertCell(); td.colSpan = 8; td.className = 'mu'; td.textContent = 'No MPC path.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const ud = (td, v) => { td.classList.toggle('up', isN(v) && v < 0); td.classList.toggle('dn', isN(v) && v > 0); return td; };
      c(dtx(x.date) + (x.official === false ? ' *' : ''), 'hi'); c(String(x.days), 'r mu'); c(P(x.ois), 'r'); ud(c(BP(x.ois_chg), 'r'), x.ois_chg); c(P(x.viop), 'r'); ud(c(BP(x.viop_chg), 'r'), x.viop_chg);
      c(isN(x.survey) ? P(x.survey) + ' (next MPC)' : isN(x.survey_ye) ? P(x.survey_ye) + ' (year-end)' : '—', 'r yl');
      c(isN(x.ois) && isN(x.viop) ? BP((x.ois - x.viop) * 100) : '—', 'r mu'); });
  });
})();
