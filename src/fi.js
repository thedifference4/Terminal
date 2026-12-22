// ===================== FIXED INCOME =====================
// Bond math, Nelson-Siegel curve fitting, loaders, calculations and drawings for the Fixed Income page.
(function () {
  const P = window.TTparse;
  ['bonds', 'coupons1', 'coupons2', 'funding', 'frn', 'frn_coupons'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  dash.loader('polrates1', { description: '', fn: P.md(null) });
  dash.loader('polrates2', { description: '', fn: P.md(null) });
  dash.loader('nonres', { description: '', fn: P.md({ TP_MKNETHAR_M2: 'gdds_stock', TP_MKNETHAR_M8: 'gdds_flow', TP_MKNETHAR_M1: 'equity_stock', TP_MKNETHAR_M16: 'eurobond_stock' }) });
})();

window.FI = (function () {
  const DAY = 864e5;
  const mat = (isin) => { const m = /^TR[TB](\d{2})(\d{2})(\d{2})/.exec(isin); return m ? Date.UTC(2000 + +m[3], +m[2] - 1, +m[1]) : null; };
  const addMonths = (t, k) => { const d = new Date(t); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + k); const dim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, dim)); return d.getTime(); };
  // Remaining cash flows per 100 nominal. cpnSemi: semi-annual coupon in % of par (0 for discount bills)
  function flows(isin, cpnSemi, t0) {
    const T = mat(isin); if (!T || T <= t0) return [];
    if (!cpnSemi) return [{ t: T, cf: 100 }];
    // Turkish Treasury bonds pay coupons every 182 days counted back from maturity
    const out = []; let k = 0, d = T;
    while (d > t0) { out.unshift({ t: d, cf: cpnSemi + (k === 0 ? 100 : 0) }); k++; d = T - k * 182 * DAY; }
    return out;
  }
  const pv = (y, fl, t0) => fl.reduce((s, f) => s + f.cf / Math.pow(1 + y, (f.t - t0) / DAY / 365), 0);
  function ytm(price, fl, t0) {
    if (!fl.length || !(price > 0)) return null;
    let lo = -0.5, hi = 5;
    for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (pv(mid, fl, t0) > price) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function risk(y, fl, t0) {
    const P0 = pv(y, fl, t0); let mac = 0, cx = 0;
    fl.forEach((f) => { const t = (f.t - t0) / DAY / 365; const v = f.cf / Math.pow(1 + y, t); mac += t * v; cx += t * (t + 1) * v / Math.pow(1 + y, 2); });
    mac /= P0; cx /= P0;
    const mod = mac / (1 + y);
    return { price: P0, mac, mod, conv: cx, dv01: mod * P0 * 1e-4 };
  }
  // Nelson-Siegel: y(t) = b0 + b1*f1 + b2*f2 ; grid search on tau, OLS for betas
  const nsF = (t, tau) => { const x = t / tau; const f1 = x < 1e-8 ? 1 : (1 - Math.exp(-x)) / x; return [1, f1, f1 - Math.exp(-x)]; };
  function solve3(A, b) {
    const M = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < 3; c++) {
      let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-12) return null;
      for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; }
    }
    return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
  }
  function nsFit(pts) {
    if (pts.length < 4) return null;
    let best = null;
    for (let tau = 0.2; tau <= 8; tau += 0.1) {
      const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
      pts.forEach((p) => { const f = nsF(p.t, tau); for (let i = 0; i < 3; i++) { b[i] += f[i] * p.y; for (let j = 0; j < 3; j++) A[i][j] += f[i] * f[j]; } });
      const beta = solve3(A, b); if (!beta) continue;
      const sse = pts.reduce((s, p) => { const f = nsF(p.t, tau); const e = p.y - (beta[0] + beta[1] * f[1] + beta[2] * f[2]); return s + e * e; }, 0);
      if (!best || sse < best.sse) best = { tau, beta, sse };
    }
    if (!best) return null;
    const fn = (t) => { const f = nsF(t, best.tau); return best.beta[0] + best.beta[1] * f[1] + best.beta[2] * f[2]; };
    return { tau: best.tau, b0: best.beta[0], b1: best.beta[1], b2: best.beta[2], rmse: Math.sqrt(best.sse / pts.length), y: fn };
  }
  // Point of the curve at a given maturity: the smooth fit plus the gap of the neighbouring bonds to it, interpolated between them.
  // The pure fit is a compromise over the whole curve, so a move in a six-week bill leaked into the 2-year (−22 bp on a day when
  // the bonds around two years fell 6–10). Tested on 130 days: average gap to the bonds' own daily change 0.4 bp instead of 6.6 at 2Y.
  function bench(pts) {
    const f = nsFit(pts); if (!f) return null; const g = {};
    pts.forEach((p) => { const k = p.t.toFixed(2); (g[k] = g[k] || []).push([p.t, p.y - f.y(p.t)]); });
    const r = Object.values(g).map((a) => [a.reduce((q, x) => q + x[0], 0) / a.length, a.reduce((q, x) => q + x[1], 0) / a.length]).sort((a, b) => a[0] - b[0]);
    const res = (t) => { if (t <= r[0][0]) return r[0][1]; for (let i = 1; i < r.length; i++) if (t <= r[i][0]) { const a = r[i - 1], b = r[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return r[r.length - 1][1]; };
    return Object.assign({}, f, { ns: f.y, y: (t) => f.y(t) + res(t) });
  }
  return { DAY, mat, flows, pv, ytm, risk, nsFit, bench };
})();

(function () {
  const R2 = (v) => v == null || isNaN(v) ? null : Math.round(v * 100) / 100;
  const DAY = FI.DAY;
  const parseT = (s) => Date.parse(s + 'T00:00:00Z');
  const couponMap = (c1, c2) => { const m = {}; [c1, c2].forEach((rs) => { const last = (rs || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop(); if (last) Object.keys(last).forEach((k) => { if (k !== 'tarih' && typeof last[k] === 'number') m[k.replace(/_ORAN$/, '')] = last[k]; }); }); return m; };
  // Yields of every bond and bill for one date row
  function yieldsOn(row, cpn, billRow) {
    const t0 = parseT(row.tarih), out = [];
    Object.keys(row).forEach((k) => {
      if (k === 'tarih' || typeof row[k] !== 'number') return;
      const c = cpn[k]; if (c == null) return;
      const fl = FI.flows(k, c, t0); const y = FI.ytm(row[k], fl, t0);
      if (y != null && fl.length) out.push({ isin: k, type: 'Bond', t: (fl[fl.length - 1].t - t0) / DAY / 365, y, price: row[k], fl, t0, cpn: c * 2 });
    });
    if (billRow) Object.keys(billRow).forEach((k) => {
      if (!/^TRB/.test(k) || typeof billRow[k] !== 'number') return;
      const tb = parseT(billRow.tarih); const fl = FI.flows(k, 0, tb); if (!fl.length) return;
      const t = (fl[0].t - tb) / DAY / 365; if (t < 7 / 365) return;
      out.push({ isin: k, type: 'Bill', t, y: Math.pow(100 / billRow[k], 1 / t) - 1, price: billRow[k], fl, t0: tb, cpn: 0 });
    });
    return out.sort((a, b) => a.t - b.t);
  }
  // EVDS also returns Saturday/Sunday rows for DİBS prices; they are Monday's prices less accrued interest (published on
  // Monday), so they would make 'previous day' compare Monday with itself. Only weekdays are used.
  const weekday = (r) => { const d = new Date(parseT(r.tarih)).getUTCDay(); return d !== 0 && d !== 6; };
  const sortedRows = (rs) => (rs || []).filter((r) => weekday(r) && Object.keys(r).some((k) => k !== 'tarih' && typeof r[k] === 'number')).sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  // index of the last row dated on or before (date of row L) − days; null when the history does not reach that far
  const backIdx = (rows, L, days) => { const lim = parseT(rows[L].tarih) - days * DAY; for (let i = L - 1; i >= 0; i--) if (parseT(rows[i].tarih) <= lim) return i; return null; };
  const nearestBill = (bills, d) => { const b = sortedRows(bills).filter((r) => r.tarih <= d); return b[b.length - 1] || null; };

  dash.calc('fi_bonds', { inputs: ['bonds', 'coupons1', 'coupons2', 'bills'], title: 'fi_bonds', fn: (bonds, c1, c2, bills) => {
    const rows = sortedRows(bonds); if (!rows.length) return [];
    const cpn = couponMap(c1, c2);
    const L = rows.length - 1;
    const at = (i) => { if (i == null || i < 0) return []; const r = rows[i]; return yieldsOn(r, cpn, nearestBill(bills, r.tarih)); };
    const now = at(L), d1 = at(L - 1), w1 = at(backIdx(rows, L, 7)), m1 = at(backIdx(rows, L, 30));
    const fit = FI.nsFit(now.map((p) => ({ t: p.t, y: p.y * 100 })));
    const by = (arr, isin) => (arr.find((x) => x.isin === isin) || {}).y;
    return now.map((p) => {
      const r = FI.risk(p.y, p.fl, p.t0);
      const ch = (arr) => { const v = by(arr, p.isin); return v == null ? null : Math.round((p.y - v) * 1e4); };
      return { isin: p.isin, type: p.type, date: rows[L].tarih, maturity: new Date(FI.mat(p.isin)).toISOString().slice(0, 10), years: R2(p.t), coupon: p.cpn ? R2(p.cpn) : null, price: p.price, ytm: R2(p.y * 100), simple: R2((p.type === 'Bill' ? (Math.pow(1 + p.y, p.t) - 1) / p.t : 2 * (Math.sqrt(1 + p.y) - 1)) * 100), mod_dur: R2(r.mod), mac_dur: R2(r.mac), convexity: R2(r.conv), dv01: Math.round(r.dv01 * 1e4), chg_1d: ch(d1), chg_1w: ch(w1), chg_1m: ch(m1), rich_cheap: fit ? Math.round((p.y * 100 - fit.y(p.t)) * 100) : null };
    });
  } });

  // Fitted curves today / 1W / 1M and the tenor matrix
  dash.calc('fi_curves', { inputs: ['bonds', 'coupons1', 'coupons2', 'bills'], title: 'fi_curves', fn: (bonds, c1, c2, bills) => {
    const rows = sortedRows(bonds); if (!rows.length) return [];
    const cpn = couponMap(c1, c2); const L = rows.length - 1;
    const fits = [['Today', L], ['1D ago', L - 1], ['1W ago', backIdx(rows, L, 7)], ['1M ago', backIdx(rows, L, 30)], ['3M ago', backIdx(rows, L, 91)], ['6M ago', backIdx(rows, L, 182)]].filter(([, i]) => i != null && i >= 0).map(([name, i]) => {
      const r = rows[i]; const pts = yieldsOn(r, cpn, nearestBill(bills, r.tarih));
      return { name, date: r.tarih, fit: FI.bench(pts.map((p) => ({ t: p.t, y: p.y * 100 }))), minT: pts.length ? pts[0].t : 0, maxT: pts.length ? pts[pts.length - 1].t : 8 };
    });
    const out = [];
    fits.forEach((f) => { if (!f.fit) return; for (let t = 0.25; t <= Math.min(10, f.maxT + 0.01); t += 0.125) if (t >= f.minT - 0.1) out.push({ curve: f.name, date: f.date, tenor: R2(t), yield: R2(f.fit.ns(t)), bench: R2(f.fit.y(t)) }); });
    return out;
  } });

  dash.calc('fi_matrix', { inputs: ['fi_curves'], title: 'fi_matrix', fn: (curves) => {
    const c = curves || []; if (!c.length) return [];
    const at = (name, t) => { const pts = c.filter((r) => r.curve === name); if (!pts.length) return null; const p = pts.reduce((a, b) => Math.abs(b.tenor - t) < Math.abs(a.tenor - t) ? b : a); return Math.abs(p.tenor - t) < 0.05 ? p.bench : null; };
    return [['3M', 0.25], ['6M', 0.5], ['1Y', 1], ['2Y', 2], ['3Y', 3], ['5Y', 5], ['7Y', 7]].map(([lbl, t]) => {
      const y = at('Today', t); const d = (n) => { const v = at(n, t); return y == null || v == null ? null : Math.round((y - v) * 100); };
      return { tenor: lbl, years: t, yield: y, chg_1d: d('1D ago'), chg_1w: d('1W ago'), chg_1m: d('1M ago'), chg_3m: d('3M ago'), chg_6m: d('6M ago') };
    }).filter((r) => r.yield != null);
  } });

  // Benchmark (fitted) 1Y / 2Y / 5Y / 7Y, every weekday of the price history (since January 2026)
  dash.calc('fi_hist', { inputs: ['bonds', 'coupons1', 'coupons2', 'bills'], title: 'fi_hist', fn: (bonds, c1, c2, bills) => {
    const all = sortedRows(bonds); const cpn = couponMap(c1, c2); const out = [];
    all.forEach((r) => { const pts = yieldsOn(r, cpn, nearestBill(bills, r.tarih)); const f = FI.bench(pts.map((p) => ({ t: p.t, y: p.y * 100 }))); if (!f) return; [[1, '1Y'], [2, '2Y'], [5, '5Y'], [7, '7Y']].forEach(([t, n]) => out.push({ date: r.tarih, tenor: n, yield: R2(f.y(t)) })); });
    return out;
  } });

  // Auctions of fixed bonds and bills against the market just before them: the CBRT value dated the auction day (set the previous
  // afternoon), or for a first issue the curve of that day. The auction yield is recomputed from the average price with the same
  // act/365 formula: the Treasury annualises 182-day periods as half-years, which alone reads about 0.12 points lower.
  window.FIauct = (list) => {
    const g = (id) => { const d = dash.data(id); return d.status === 'ok' ? d.data : null; };
    const bonds = g('bonds'), bills = g('bills'); if (!bonds || !bills) return [];
    const cpn = couponMap(g('coupons1'), g('coupons2')), R = sortedRows(bonds), BR = sortedRows(bills);
    const own = (i, k) => { if (/^TRB/.test(k)) { const b = BR.filter((r) => r.tarih === (R[i] || {}).tarih)[0]; if (!b || typeof b[k] !== 'number') return null; const t0 = parseT(b.tarih); return FI.ytm(b[k], FI.flows(k, 0, t0), t0) * 100; }
      const r = R[i]; if (!r || typeof r[k] !== 'number' || cpn[k] == null) return null; const t0 = parseT(r.tarih); return FI.ytm(r[k], FI.flows(k, cpn[k], t0), t0) * 100; };
    return (list || []).map((a) => {
      const bill = /^TRB/.test(a.isin), c = bill ? 0 : cpn[a.isin]; if (c == null || !(a.px > 0)) return null;
      const v = parseT(a.value), fl = FI.flows(a.isin, c, v); if (!fl.length) return null; const y = FI.ytm(a.px, fl, v) * 100;
      const i = R.findIndex((r) => r.tarih >= a.date); if (i < 1 || parseT(R[i].tarih) - parseT(a.date) > 4 * DAY) return { isin: a.isin, date: a.date, y };
      let m = own(i, a.isin), src = 'own'; if (m == null && !bill) { const f = FI.bench(yieldsOn(R[i], cpn, nearestBill(bills, R[i].tarih)).map((p) => ({ t: p.t, y: p.y * 100 }))); const T = (fl[fl.length - 1].t - v) / DAY / 365; if (f && T >= 1) { m = f.y(T); src = 'curve'; } }
      const z = own(i + 5, a.isin);
      return { isin: a.isin, date: a.date, y, market: m, src, conc: m == null ? null : (y - m) * 100, later: z == null ? null : (z - y) * 100 };
    }).filter(Boolean);
  };

  // CPI-linked bonds: real yield from the CBRT value (dirty, uplift included) and break-even inflation against the nominal curve.
  // Index ratio = reference CPI on the day ÷ on the issue date; the reference is interpolated within the month between the CPI of
  // three and two months earlier. Reproduces the real yields of seven 2025–26 auctions to within 0.02 points.
  dash.loader('linkers', { description: '', fn: window.TTparse.md(null) });
  dash.calc('fi_linkers', { inputs: ['linkers', 'eco_cpi', 'bonds', 'coupons1', 'coupons2', 'bills'], title: 'fi_linkers', fn: (lk, ec, bonds, c1, c2, bills) => {
    const M = {}; ((/^meta:\s*(.+)$/m.exec((window.TT_RAW || {}).linkers || '') || [])[1] || '').split(';').forEach((x) => { const [i, d, c] = x.trim().split(/\s+/); if (i && d) M[i] = { issue: d, c: +c }; });
    const cpi = {}; (ec || []).forEach((r) => { const m = /^(\d{4})-(\d{1,2})/.exec(String(r.tarih)); const v = r.TUKFIY2025_GENEL; if (m && typeof v === 'number') cpi[+m[1] * 12 + +m[2] - 1] = v; });
    const ref = (t) => { const d = new Date(t), k = d.getUTCFullYear() * 12 + d.getUTCMonth(), a = cpi[k - 3], b = cpi[k - 2]; if (!a || !b) return null; const n = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); return a + (d.getUTCDate() - 1) / n * (b - a); };
    const cpn = couponMap(c1, c2), B = {}; sortedRows(bonds).forEach((r) => { B[r.tarih] = r; }); const N = {};
    const nom = (d, t) => { if (!(d in N)) { const r = B[d]; N[d] = r ? FI.bench(yieldsOn(r, cpn, nearestBill(bills, d)).map((p) => ({ t: p.t, y: p.y * 100 }))) : null; } return N[d] ? N[d].y(t) : null; };
    const out = {};
    sortedRows(lk).slice(-90).forEach((r) => { const t0 = parseT(r.tarih); Object.keys(M).forEach((k) => {
      if (typeof r[k] !== 'number') return; const a = ref(t0), b = ref(parseT(M[k].issue)); if (!a || !b) return;
      const fl = FI.flows(k, M[k].c, t0); if (!fl.length) return; const y = FI.ytm(r[k] / (a / b), fl, t0), T = (fl[fl.length - 1].t - t0) / DAY / 365, n = nom(r.tarih, T);
      (out[k] = out[k] || []).push({ date: r.tarih, real: y * 100, nom: n, be: n == null ? null : ((1 + n / 100) / (1 + y) - 1) * 100, years: T, ratio: a / b }); }); });
    return Object.keys(out).map((k) => { const h = out[k], l = h[h.length - 1]; let tr = null; for (let i = h.length - 1; i > 0; i--) if (Math.abs(h[i].real - h[i - 1].real) > 0.02) { tr = h[i].date; break; }
      return { isin: k, maturity: new Date(FI.mat(k)).toISOString().slice(0, 10), date: l.date, years: R2(l.years), coupon: M[k].c * 2, ratio: l.ratio, real: R2(l.real), nominal: R2(l.nom), be: R2(l.be), repriced: tr, hist: h }; }).sort((a, b) => a.years - b.years);
  } });

  // Daily yield to maturity of each fixed-coupon bond, from CBRT indicative prices (weekdays only), for the bond-selection history panel
  dash.calc('fi_bhist', { inputs: ['bonds', 'coupons1', 'coupons2'], title: 'fi_bhist', fn: (bonds, c1, c2) => {
    const cpn = couponMap(c1, c2); const out = [];
    sortedRows(bonds).forEach((r) => { const t0 = parseT(r.tarih); Object.keys(r).forEach((k) => {
      if (k === 'tarih' || typeof r[k] !== 'number') return; const c = cpn[k]; if (c == null) return;
      const fl = FI.flows(k, c, t0); if (!fl.length) return; const y = FI.ytm(r[k], fl, t0); if (y != null && isFinite(y)) out.push({ isin: k, date: r.tarih, y: R2(y * 100) });
    }); });
    return out;
  } });

  dash.calc('fi_frn', { inputs: ['frn', 'frn_coupons'], title: 'fi_frn', fn: (frn, fc) => {
    const rows = sortedRows(frn); if (!rows.length) return [];
    const cpn = couponMap(fc, []); const last = rows[rows.length - 1], prev = rows[rows.length - 2];
    const t0 = parseT(last.tarih);
    return Object.keys(last).filter((k) => k !== 'tarih' && typeof last[k] === 'number').map((k) => {
      const T = FI.mat(k); const fl = FI.flows(k, 1, t0); const c = cpn[k], q = c != null && c < 14; // a coupon this small with TLREF near 39% is a quarter's, paid every 91 days (TRT130629T30)
      let next = fl.length ? fl[0].t : null; if (q && next && next - 91 * DAY > t0) next -= 91 * DAY;
      return { isin: k, date: last.tarih, cpn: c, quarterly: q, maturity: new Date(T).toISOString().slice(0, 10), years: R2((T - t0) / DAY / 365), price: last[k], chg_1d: prev && typeof prev[k] === 'number' ? R2(last[k] - prev[k]) : null, coupon: c != null ? R2(c * (q ? 4 : 2)) : null, next_coupon: next ? new Date(next).toISOString().slice(0, 10) : null };
    }).sort((a, b) => a.years - b.years);
  } });

  dash.calc('fi_liq', { inputs: ['funding'], title: 'fi_liq', fn: (f) => (f || []).filter((r) => typeof r.APIFON3 === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r) => ({ date: r.tarih, funding_bn: R2(r.APIFON1_TOP / 1000), sterilization_bn: R2(r.APIFON2_TOP / 1000), net_bn: R2(r.APIFON3 / 1000), repo_volume_bn: typeof r.IHBAP === 'number' ? R2(r.IHBAP / 1e9) : null })) });

  const COUNTRY = { TUR: 'Türkiye', USA: 'United States', XM: 'Euro area', GBR: 'United Kingdom', JPN: 'Japan', CHN: 'China', BRA: 'Brazil', MEX: 'Mexico', ZAF: 'South Africa', IND: 'India', CZE: 'Czechia', AUS: 'Australia', POL: 'Poland', HUN: 'Hungary', KOR: 'Korea', IDN: 'Indonesia', CAN: 'Canada' };
  dash.calc('fi_policy', { inputs: ['polrates1', 'polrates2'], title: 'fi_policy', fn: (a, b) => {
    const rows = {}; [a, b].forEach((rs) => (rs || []).forEach((r) => { Object.keys(r).forEach((k) => { if (k === 'tarih') return; const code = k.replace('BISPOLFAIZ_', ''); (rows[code] = rows[code] || []).push({ d: r.tarih, v: r[k] }); }); }));
    return Object.keys(rows).map((code) => {
      const s = rows[code].filter((x) => typeof x.v === 'number').sort((x, y) => x.d < y.d ? -1 : 1); if (!s.length) return null;
      const last = s[s.length - 1]; const back = (n) => s.length > n ? s[s.length - 1 - n].v : null;
      return { code, country: COUNTRY[code] || code, rate: last.v, as_of: last.d, chg_3m: back(3) == null ? null : Math.round((last.v - back(3)) * 100), chg_12m: back(12) == null ? null : Math.round((last.v - back(12)) * 100), spark: s.map((x) => x.v) };
    }).filter(Boolean).map((r) => {
      // BIS daily policy rates (scripts/mmdesk.py, WS_CBPOL D) replace the monthly reading when newer, so a decision taken
      // after the last month-end shows up (e.g. a Bank of England move in the current month)
      let d = null; try { d = JSON.parse((window.TT_RAW || {}).mmdesk || 'null'); } catch (e) { d = null; }
      const A2 = { USA: 'US', GBR: 'GB', XM: 'XM', JPN: 'JP', CAN: 'CA', AUS: 'AU', CHE: 'CH', SWE: 'SE', NOR: 'NO', NZL: 'NZ', TUR: 'TR', BRA: 'BR', MEX: 'MX', ZAF: 'ZA', IND: 'IN', KOR: 'KR', POL: 'PL', CZE: 'CZ', HUN: 'HU', IDN: 'ID', CHL: 'CL', COL: 'CO' };
      const x = d && d.us && d.us.policy && A2[r.code] ? d.us.policy[A2[r.code]] : null;
      if (x && typeof x.rate === 'number' && String(x.asof) >= String(r.as_of)) {
        const moved = x.rate !== r.rate; Object.assign(r, { month: r.as_of, rate: x.rate, as_of: x.asof, since: x.since, prev: x.prev, src: 'BIS daily' });
        if (moved) { const dl = Math.round((x.rate - (r.spark[r.spark.length - 1])) * 100); if (r.chg_3m != null) r.chg_3m += dl; if (r.chg_12m != null) r.chg_12m += dl; r.spark = r.spark.concat([x.rate]); }
        if (moved && x.since) r.note = 'changed ' + x.since + (typeof x.prev === 'number' ? ' from ' + x.prev + '%' : '') + ' (BIS daily)';
      }
      return r;
    }).map((r) => {
      // BIS still reports China's 1-year loan prime rate (3.00%). The PBoC's main policy rate is the overnight reverse repo, 1.25%,
      // since 2 Nov 2026; before that it was the 7-day reverse repo (1.40% from 8 May 2025). The change is one of instrument, not a cut.
      if (r.code !== 'CHN') return r;
      return Object.assign(r, { rate: 1.25, as_of: r.as_of > '2026-11-02' ? r.as_of : '2026-11-02', chg_3m: null, chg_12m: null, spark: [], note: 'overnight reverse repo, the main policy rate since 2 Nov 2026 (before: 7-day, 1.40%)' });
    }).sort((x, y) => y.rate - x.rate);
  } });
})();

// ---------------- drawings ----------------
(function () {
  const C = ['#ffa028', '#3cc8f0', '#e8e8e8', '#c86bff', '#2ee66b', '#ff6b9a', '#ffd23c'];
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const BP = (v) => v == null || isNaN(v) ? '—' : sgn(v) + N(Math.abs(v), 0);
  const PCT = (v) => v == null || isNaN(v) ? '—' : N(v, 2) + '%';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const fail = (el, msg) => { d3.select(el).selectAll('*').remove(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const heat = (v) => v == null ? null : v > 0 ? `rgba(255,69,69,${Math.min(0.75, Math.abs(v) / 120)})` : `rgba(46,230,107,${Math.min(0.75, Math.abs(v) / 120)})`;
  const mtx = (name) => rows('fi_matrix').find((r) => r.tenor === name);

  // KPIs
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone, r.inv); });
  ['2Y', '5Y'].forEach((t) => { kv('fi-k-' + t, () => { const m = mtx(t); return m && { text: PCT(m.yield) }; }); kv('fi-k-' + t + '-c', () => { const m = mtx(t); return m && { text: BP(m.chg_1d) + ' bp 1D · ' + BP(m.chg_1w) + ' bp 1W', tone: m.chg_1d, inv: true }; }); });
  kv('fi-k-10Y', () => { const x = trLive().find((r) => r.tenor === '10Y'); return x && { text: PCT(x.yield) }; });
  kv('fi-k-10Y-c', () => { const x = trLive().find((r) => r.tenor === '10Y'); return x && { text: (x.chg == null ? '' : BP(x.chg) + ' bp 1D · ') + 'benchmark, CNBC · ' + TT.dt(x.date), tone: x.chg, inv: true }; });
  kv('fi-k-slope', () => { const a = mtx('2Y'), b = mtx('7Y'); return a && b && { text: BP(Math.round((b.yield - a.yield) * 100)) + ' bp', tone: b.yield - a.yield }; });
  kv('fi-k-slope2', () => { const a = mtx('3M'), b = mtx('2Y'); return a && b && { text: BP(Math.round((b.yield - a.yield) * 100)) + ' bp' }; });
  kv('fi-k-net', () => { const r = rows('fi_liq'); const l = r[r.length - 1]; return l && { text: (l.net_bn > 0 ? '+' : '−') + N(Math.abs(l.net_bn), 0) + ' bn TRY', tone: l.net_bn, inv: true }; });
  kv('fi-k-net-c', () => { const r = rows('fi_liq'); const l = r[r.length - 1]; return l && { text: (l.net_bn > 0 ? 'CBRT lending: liquidity deficit' : 'CBRT absorbing: liquidity surplus') + ' · ' + TT.dt(l.date) }; });
  kv('fi-k-nr', () => { const r = rows('nonres').filter((x) => typeof x.gdds_stock === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1); const l = r[r.length - 1]; return l && { text: '$' + N(l.gdds_stock / 1000, 2) + ' bn' }; });
  kv('fi-k-nr-c', () => { const r = rows('nonres').filter((x) => typeof x.gdds_flow === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1); const l = r[r.length - 1]; return l && { text: (l.gdds_flow >= 0 ? '+' : '−') + '$' + N(Math.abs(l.gdds_flow), 0) + ' mn week to ' + TT.dt(l.tarih), tone: l.gdds_flow }; });

  dash.draw('fi-lk', (tb) => { tb.replaceChildren(); const r = rows('fi_linkers'); if (!r.length) { const c = tb.insertRow().insertCell(); c.colSpan = 8; c.className = 'mu'; c.textContent = 'No CPI-linked bond prices yet.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); if (!(x.repriced && Date.parse(x.date) - Date.parse(x.repriced) <= 31 * 864e5)) tr.style.opacity = 0.55; const m = x.hist.filter((h) => Date.parse(h.date) <= Date.parse(x.date) - 30 * 864e5).pop(), d = m && m.be != null && x.be != null ? x.be - m.be : null;
      cell(tr, x.isin, 'hi'); cell(tr, TT.dt(x.maturity), 'mu'); cell(tr, N(x.years, 1), 'r'); cell(tr, PCT(x.real), 'r'); cell(tr, PCT(x.nominal), 'r mu'); cell(tr, PCT(x.be), 'r yl'); cell(tr, d == null ? '—' : (d > 0 ? '+' : d < 0 ? '−' : '') + N(Math.abs(d), 1), 'r mu'); cell(tr, x.repriced ? TT.dt(x.repriced) : x.hist.length > 40 ? 'over ' + Math.floor(x.hist.length / 21) + ' months ago' : '—', 'r mu'); }); });
  dash.draw('fi-lk-ch', (el) => { const r = rows('fi_linkers'); if (!r.length) return; TT.chart(el, r.map((x, i) => ({ name: 'To ' + TT.dt(x.maturity), color: C[i % C.length], width: 1.6, values: x.hist.filter((h) => h.be != null).map((h) => ({ x: TT.parseD(h.date), y: h.be })) })), { height: 210, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }); });
  dash.draw('fi-lk-n', (el) => { const fr = (x) => x.repriced && Date.parse(x.date) - Date.parse(x.repriced) <= 31 * 864e5, r = rows('fi_linkers').filter((x) => x.be != null && fr(x)), p = rows('pka').filter((x) => typeof x.tufe_12a === 'number').slice(-1)[0]; if (!r.length || !p) { el.textContent = rows('fi_linkers').length ? 'None of these bonds has been repriced in the last month, so the break-evens below are out of date.' : ''; return; }
    const lo = Math.min(...r.map((x) => x.be)), hi = Math.max(...r.map((x) => x.be));
    el.textContent = 'Bond prices imply average inflation of ' + N(lo, 1) + (hi - lo > 0.15 ? '–' + N(hi, 1) : '') + '% a year to ' + Array.from(new Set(r.map((x) => x.maturity.slice(0, 4)))).join('–') + ' (bonds repriced in the last month), against ' + N(p.tufe_12a, 1) + '% in 12 months and ' + N(p.tufe_24a, 1) + '% in 24 months in the CBRT survey. Part of the gap is the premium investors ask for inflation risk and for holding nominal bonds, so read it as the price of inflation protection, not as a forecast.'; });

  // Yield curve
  let curveSel = { 'Today': true, '1W ago': true, '1M ago': true, '1D ago': false };
  dash.draw('fi-curve', (el) => {
    const c = rows('fi_curves'), b = rows('fi_bonds');
    if (!c.length) return fail(el, 'Curve could not be fitted.');
    const col = { 'Today': C[0], '1D ago': C[5], '1W ago': C[1], '1M ago': '#8a8a8a', '3M ago': C[3], '6M ago': '#ff6b6b' };
    const series = Object.keys(col).filter((n) => curveSel[n]).map((n) => ({ name: n + ' (fitted)', color: col[n], dash: n !== 'Today', width: n === 'Today' ? 2.5 : 1.5, values: c.filter((r) => r.curve === n).map((r) => ({ x: r.tenor, y: r.yield })) }));
    series.push({ name: 'Bonds', color: C[6], dots: true, width: 0, values: b.filter((r) => r.type === 'Bond').map((r) => ({ x: r.years, y: r.ytm })) });
    series.push({ name: 'Bills', color: C[4], dots: true, width: 0, values: b.filter((r) => r.type === 'Bill').map((r) => ({ x: r.years, y: r.ytm })) });
    const live = trLive(); if (live.length) series.push({ name: 'CNBC live, ann. comp.', color: '#ffffff', dots: true, width: 0, values: live.map((x) => ({ x: x.years, y: x.yield })) });
    TT.xy(el, series, { height: 300, xFmt: (v) => v === 0 ? '0' : N(v, v < 1 ? 1 : 0) + 'Y', yFmt: (v) => N(v, 0) + '%', tipX: (v) => N(v, 2) + ' yrs', tipY: (v) => N(v, 2) + '%' });
  });
  // Live Turkish benchmarks: CNBC quotes (world-bond file, every ~5 min through live.json). CNBC quotes them on a semi-annual
  // bond-equivalent basis; (1 + y/2)² − 1 restates them in the annual compounding of this page (2Y then sits within ~0.2 pt of the fit)
  const ann = (y) => (Math.pow(1 + y / 200, 2) - 1) * 100;
  const trLive = () => { const tr = rows('wgb').filter((x) => x.country === 'Turkey' && /^CNBC/.test(String(x.src)) && typeof x.yield === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date))); if (!tr.length) return [];
    const day = tr.map((x) => x.date).sort().pop();
    return tr.filter((x) => x.date === day).map((x) => ({ tenor: x.tenor, years: /M$/.test(x.tenor) ? parseInt(x.tenor, 10) / 12 : parseInt(x.tenor, 10), date: x.date, yield: ann(x.yield), chg: typeof x.prev === 'number' && Math.abs(x.yield - x.prev) < 3 ? Math.round((ann(x.yield) - ann(x.prev)) * 100) : null })); };
  dash.draw('fi-live-s', (el) => { const r = trLive(), up = /fetched: \S+ (\d{2}:\d{2})/.exec((window.TT_RAW && window.TT_RAW.wgb) || '');
    el.textContent = r.length ? 'live ' + r.map((x) => x.tenor + ' ' + N(x.yield, 2) + '%').join(' · ') + (up ? ' (' + up[1] + ')' : '') : ''; });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-curve]'); if (!b) return;
    curveSel[b.dataset.curve] = !curveSel[b.dataset.curve]; b.setAttribute('aria-pressed', String(curveSel[b.dataset.curve]));
    TT.anim = true; dash.draw('fi-curve'); TT.anim = false;
  });

  dash.draw('fi-matrix', (tb) => {
    tb.replaceChildren();
    // colour is scaled column by column: a month's moves would drown a day's
    const MX = rows('fi_matrix'), top = {}; ['chg_1d', 'chg_1w', 'chg_1m', 'chg_3m', 'chg_6m'].forEach((k) => { top[k] = Math.max(20, ...MX.map((r) => Math.abs(r[k] || 0))); });
    MX.forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.tenor, 'hi'); cell(tr, PCT(r.yield), 'r');
      ['chg_1d', 'chg_1w', 'chg_1m', 'chg_3m', 'chg_6m'].forEach((k) => { const td = cell(tr, BP(r[k]), 'r'); td.style.background = r[k] == null ? '' : `rgba(${r[k] > 0 ? '255,69,69' : '46,230,107'},${0.55 * Math.abs(r[k]) / top[k]})`; });
    });
  });

  // Yield & spread calculator
  dash.draw('fi-calc-bond', (sel) => {
    const b = rows('fi_bonds'); const cur = sel.value;
    sel.replaceChildren(...b.map((r) => new Option(r.isin + ' · ' + TT.dt(r.maturity) + ' · ' + (r.coupon ? PCT(r.coupon) + ' cpn' : 'discount bill'), r.isin)));
    sel.value = cur && b.some((r) => r.isin === cur) ? cur : (b.find((r) => r.years > 4) || b[0] || {}).isin || '';
  });
  function calcRender() {
    const out = document.querySelector('[data-calc-out]'), cfb = document.querySelector('[data-calc-cf]');
    const sel = document.querySelector('#fi-calc-bond'), mode = document.querySelector('#fi-calc-mode'), inp = document.querySelector('#fi-calc-input');
    if (!out || !sel) return;
    const r = rows('fi_bonds').find((x) => x.isin === sel.value); if (!r) return;
    if (window.FIdes) window.FIdes();
    const t0 = Date.parse(r.date + 'T00:00:00Z'); const fl = FI.flows(r.isin, r.coupon ? r.coupon / 2 : 0, t0);
    if (!inp.dataset.touched || inp.dataset.for !== r.isin + mode.value) { inp.value = mode.value === 'price' ? r.price.toFixed(3) : r.ytm.toFixed(2); inp.dataset.for = r.isin + mode.value; inp.dataset.touched = ''; }
    const v = parseFloat(inp.value);
    const y = mode.value === 'price' ? FI.ytm(v, fl, t0) : v / 100;
    if (y == null || isNaN(y)) { out.textContent = 'Enter a valid number.'; return; }
    const k = FI.risk(y, fl, t0);
    const oz = (rows('ozet')[0] || {}), curve = rows('fi_curves').filter((c) => c.curve === 'Today');
    const fitAt = curve.length ? (() => { const b = d3.bisector((c) => c.tenor).left(curve, r.years); if (b <= 0) return curve[0].yield; if (b >= curve.length) return curve[curve.length - 1].yield; const p = curve[b - 1], q = curve[b]; return p.yield + (q.yield - p.yield) * (r.years - p.tenor) / (q.tenor - p.tenor); })() : null;
    const comp = (s) => s == null ? null : (Math.pow(1 + s / 100 / 365, 365) - 1) * 100;
    const items = [
      ['Dirty price', N(k.price, 3)], ['Yield (compounded)', PCT(y * 100)], ['Yield (simple, s.a.)', PCT((r.type === 'Bill' ? (Math.pow(1 + y, r.years) - 1) / r.years : 2 * (Math.sqrt(1 + y) - 1)) * 100)],
      ['Macaulay duration', N(k.mac, 3) + ' yrs'], ['Modified duration', N(k.mod, 3)], ['Convexity', N(k.conv, 3)], ['DV01 per 1mn TRY', 'TRY ' + N(k.dv01 * 1e4, 0)],
      ['Rich/cheap vs fitted curve', r.rich_cheap != null ? BP(Math.round(r.rich_cheap + (y * 100 - r.ytm) * 100)) + ' bp' : fitAt == null ? '—' : BP(Math.round((y * 100 - fitAt) * 100)) + ' bp'],
      ['Spread to TLREF (comp.)', oz.tlref == null ? '—' : BP(Math.round((y * 100 - comp(oz.tlref)) * 100)) + ' bp'],
      ['Spread to CBRT AWFC (comp.)', oz.aofm == null ? '—' : BP(Math.round((y * 100 - comp(oz.aofm)) * 100)) + ' bp'],
      ...(window.PRC ? window.PRC.yasSpreads(fl, t0, y, k.price) : []),
      ['Price for +100 bp', N(FI.pv(y + 0.01, fl, t0), 3) + ' (' + PCT((FI.pv(y + 0.01, fl, t0) / k.price - 1) * 100) + ')'],
      ['Price for −100 bp', N(FI.pv(y - 0.01, fl, t0), 3) + ' (' + PCT((FI.pv(y - 0.01, fl, t0) / k.price - 1) * 100) + ')']
    ];
    out.replaceChildren(...items.map(([a, b]) => { const d = document.createElement('div'); const l = document.createElement('div'); l.className = 'l'; l.textContent = a; const vv = document.createElement('div'); vv.className = 'v'; vv.style.fontSize = '15px'; vv.textContent = b; d.append(l, vv); return d; }));
    cfb.replaceChildren();
    fl.forEach((f) => { const t = (f.t - t0) / FI.DAY / 365; const df = 1 / Math.pow(1 + y, t); const tr = cfb.insertRow(); cell(tr, TT.dt(new Date(f.t)), 'hi'); cell(tr, N(t, 3), 'r'); cell(tr, N(f.cf, 3), 'r'); cell(tr, N(df, 5), 'r'); cell(tr, N(f.cf * df, 3), 'r'); });
  }
  dash.draw('fi-calc', { mount: () => {
    const sel = document.querySelector('#fi-calc-bond'), mode = document.querySelector('#fi-calc-mode'), inp = document.querySelector('#fi-calc-input');
    if (sel) sel.addEventListener('change', () => { inp.dataset.touched = ''; calcRender(); });
    if (mode) mode.addEventListener('change', () => { inp.dataset.touched = ''; calcRender(); });
    if (inp) inp.addEventListener('input', () => { inp.dataset.touched = '1'; calcRender(); });
    return true;
  }, update: () => calcRender(), unmount: () => {} });

  // Scenario & horizon analysis
  function scenario() {
    const sh = document.querySelector('#fi-shift'), hz = document.querySelector('#fi-horizon');
    const shift = sh ? +sh.value : 0, days = hz ? +hz.value : 90;
    const lab = document.querySelector('[data-scn-label]'); if (lab) lab.textContent = (shift > 0 ? '+' : '') + shift + ' bp parallel shift · ' + days + '-day horizon';
    return rows('fi_bonds').map((r) => {
      const t0 = Date.parse(r.date + 'T00:00:00Z'), t1 = t0 + days * FI.DAY, y0 = r.ytm / 100, y1 = y0 + shift / 1e4;
      const fl = FI.flows(r.isin, r.coupon ? r.coupon / 2 : 0, t0);
      const p0 = FI.pv(y0, fl, t0);
      const recv = fl.filter((f) => f.t <= t1), rem = fl.filter((f) => f.t > t1);
      const reinv = recv.reduce((s, f) => s + f.cf * Math.pow(1 + y1, (t1 - f.t) / FI.DAY / 365), 0);
      const p1 = rem.length ? FI.pv(y1, rem, t1) : 0;
      const instant = (FI.pv(y1, fl, t0) / p0 - 1) * 100;
      return { isin: r.isin, years: r.years, instant, total: ((p1 + reinv) / p0 - 1) * 100, ann: (Math.pow((p1 + reinv) / p0, 365 / days) - 1) * 100 };
    });
  }
  dash.draw('fi-scenario', { mount: (el) => {
    const go = () => { TT.anim = false; draw(el); };
    ['#fi-shift', '#fi-horizon'].forEach((s) => { const x = document.querySelector(s); if (x) x.addEventListener('input', go); });
    return true;
  }, update: (el) => draw(el), unmount: () => {} });
  function draw(el) {
    const data = scenario().sort((a, b) => a.years - b.years);
    if (!data.length) return fail(el, 'No bonds.');
    const W = Math.max(300, el.clientWidth), pitch = Math.min(36, 20 + TT.fillOf(el) / Math.max(1, data.length)), bh = Math.min(22, pitch - 5), H = data.length * pitch + 34, ml = 112, mr = 120;
    let svg = d3.select(el).select('svg');
    if (svg.empty()) { d3.select(el).selectAll('*').remove(); svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', 'Scenario total returns'); }
    svg.attr('width', W).attr('height', H);
    const ext = d3.extent(data.flatMap((d) => [d.total, d.instant, 0]));
    const x = d3.scaleLinear().domain([Math.min(-1, ext[0]), Math.max(1, ext[1])]).nice().range([ml, W - mr]);
    svg.selectAll('g.ax').data([0]).join('g').attr('class', 'axis ax').attr('transform', `translate(0,${H - 18})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => v + '%').tickSizeOuter(0));
    svg.selectAll('line.zero').data([0]).join('line').attr('class', 'zero').attr('x1', x(0)).attr('x2', x(0)).attr('y1', 4).attr('y2', H - 18).style('stroke', '#5a5a5a');
    const g = svg.selectAll('g.row').data(data, (d) => d.isin).join((en) => { const gg = en.append('g').attr('class', 'row'); gg.append('text').attr('class', 'nm'); gg.append('rect').attr('class', 'tot'); gg.append('rect').attr('class', 'ins'); gg.append('text').attr('class', 'vl'); return gg; });
    g.attr('transform', (d, i) => `translate(0,${i * pitch + 6})`);
    g.select('text.nm').attr('x', 0).attr('y', bh - 3).style('fill', '#ffa028').style('font-size', '10.5px').text((d) => d.isin + ' ' + N(d.years, 1) + 'Y');
    const T = (s) => TT.motion() ? s.transition().duration(350).ease(d3.easeCubicOut) : s;
    T(g.select('rect.tot')).attr('x', (d) => x(Math.min(0, d.total))).attr('width', (d) => Math.abs(x(d.total) - x(0))).attr('y', 0).attr('height', bh).style('fill', (d) => d.total >= 0 ? '#22d160' : '#ff3b3b');
    T(g.select('rect.ins')).attr('x', (d) => x(Math.min(0, d.instant))).attr('width', (d) => Math.abs(x(d.instant) - x(0))).attr('y', bh / 2 - 1.5).attr('height', 3).style('fill', '#ffd23c');
    g.select('text.vl').attr('x', W - mr + 6).attr('y', bh - 3).style('fill', '#e8e8e8').style('font-size', '10.5px').text((d) => N(d.total, 2) + '% · ann ' + N(d.ann, 1) + '%');
  }

  // one window for the yield history and the debt monitor
  window.FIwin = { v: 91, L: [[31, '1M'], [91, '3M'], [182, '6M'], [9999, 'All']], from: (last) => window.FIwin.v > 9000 ? '0' : new Date(Date.parse(last + 'T00:00:00Z') - window.FIwin.v * 864e5).toISOString().slice(0, 10) };
  ['fi-win-a', 'fi-win-b'].forEach((n) => dash.draw(n, (el) => { el.replaceChildren(...window.FIwin.L.map(([d, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(window.FIwin.v === d)); b.onclick = () => { window.FIwin.v = d; ['fi-win-a', 'fi-win-b', 'fi-bench', 'tr-sdm', 'tr-sdm-n'].forEach((x) => dash.draw(x)); }; return b; })); }));
  dash.draw('fi-bench', (el) => {
    const h = rows('fi_hist'); if (!h.length) return fail(el, 'No history.');
    const col = { '1Y': C[4], '2Y': C[0], '5Y': C[1], '7Y': C[3] };
    const from = window.FIwin.from(h[h.length - 1].date), S = Object.keys(col).map((k) => ({ name: k, color: col[k], width: 1.8, values: h.filter((r) => r.tenor === k && r.date >= from).map((r) => ({ x: TT.parseD(r.date), y: r.yield })) }));
    S.push({ name: 'TLREF, compounded', color: '#8a8a8a', width: 1.2, dash: true, values: rows('rates').filter((r) => typeof r.tlref === 'number' && r.tarih >= from && r.tarih >= h[0].date).sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r) => ({ x: TT.parseD(r.tarih), y: (Math.pow(1 + r.tlref / 36500, 365) - 1) * 100 })) });
    TT.chart(el, S.filter((s) => s.values.length), { height: 230, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' });
  });
  dash.draw('fi-liq', (el) => {
    const r = rows('fi_liq'); if (!r.length) return fail(el, 'No liquidity data.');
    TT.bars(el, r.map((x) => ({ x: TT.parseD(x.date), y: x.net_bn })), { height: 200, label: 'CBRT net funding, bn TRY (+ lending = deficit, − absorbing = surplus)', color: C[1], yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TRY', signColor: true });
  });
  dash.draw('fi-nr', (el) => {
    const r = rows('nonres').filter((x) => typeof x.gdds_flow === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1);
    if (!r.length) return fail(el, 'No data.');
    TT.bars(el, r.map((x) => ({ x: TT.parseD(x.tarih), y: x.gdds_flow })), { height: 180, label: 'Non-resident weekly net purchases of GDDS, $ mn', color: C[4], yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 0) + ' mn', signColor: true });
  });
  dash.draw('fi-nr-stock', (el) => {
    const r = rows('nonres').filter((x) => typeof x.gdds_stock === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1);
    if (!r.length) return fail(el, 'No data.');
    TT.chart(el, [{ name: 'GDDS stock, $ bn', color: C[0], area: true, values: r.map((x) => ({ x: TT.parseD(x.tarih), y: x.gdds_stock / 1000 })) }, { name: 'Eurobonds, $ bn', color: C[1], values: r.map((x) => ({ x: TT.parseD(x.tarih), y: x.eurobond_stock / 1000 })) }], { height: 170, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn' });
  });
  dash.draw('fi-policy', (tb) => {
    tb.replaceChildren();
    rows('fi_policy').forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.country, r.code === 'TUR' ? 'yl' : 'hi'); cell(tr, PCT(r.rate), 'r');
      tone(cell(tr, BP(r.chg_3m), 'r'), r.chg_3m, true); tone(cell(tr, BP(r.chg_12m), 'r'), r.chg_12m, true);
      const td = tr.insertCell(); const w = 90, h = 18; const s = r.spark; const xs = d3.scaleLinear().domain([0, s.length - 1]).range([1, w - 1]); const ys = d3.scaleLinear().domain(d3.extent(s)[0] === d3.extent(s)[1] ? [s[0] - 1, s[0] + 1] : d3.extent(s)).range([h - 2, 2]);
      const svg = d3.select(td).append('svg').attr('width', w).attr('height', h).attr('aria-hidden', 'true');
      svg.append('path').attr('d', d3.line().x((v, i) => xs(i)).y((v) => ys(v)).curve(d3.curveStepAfter)(s)).style('fill', 'none').style('stroke', r.code === 'TUR' ? '#ffd23c' : '#3cc8f0').style('stroke-width', 1.5);
      cell(tr, window.TTmY(r.as_of), 'r mu');
    });
  });
})();

// ===================== GLOBAL SOVEREIGN MONITOR & TÜRKİYE SOVEREIGN DEBT MONITOR =====================
(function () {
  const P = window.TTparse;
  ['gcpi', 'gca', 'ggdp1', 'ggdp2'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  const R2 = (v) => v == null || isNaN(v) ? null : Math.round(v * 100) / 100;
  const REGION = { USA: 'DM', XM: 'DM', GBR: 'DM', JPN: 'DM', AUS: 'DM', KOR: 'DM', CZE: 'CEE', POL: 'CEE', HUN: 'CEE', TUR: 'CEE', BRA: 'LatAm', MEX: 'LatAm', ZAF: 'EMEA', IND: 'Asia EM', IDN: 'Asia EM', CHN: 'Asia EM' };
  const col = (rows, key) => (rows || []).filter((r) => typeof r[key] === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  dash.calc('gsov', { inputs: ['fi_policy', 'gcpi', 'gca', 'ggdp1', 'ggdp2', 'e_cpi'], title: 'gsov', fn: (pol, cpi, ca, g1, g2, tr) => {
    const gdp = {}; [g1, g2].forEach((rs) => { const last = (rs || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop(); if (last) Object.keys(last).forEach((k) => { if (k !== 'tarih' && typeof last[k] === 'number') gdp[k.replace('IMFGDPUSDN_', '')] = last[k]; }); });
    return (pol || []).map((p) => {
      const cc = p.code === 'XM' ? 'DEU' : p.code;
      const s = col(cpi, 'IMFCPIND_' + cc); let yoy = null, cpiAsOf = null;
      if (s.length) { const l = s[s.length - 1]; const y0 = String(+l.tarih.slice(0, 4) - 1) + l.tarih.slice(4); const b = s.find((r) => r.tarih === y0); if (b) { yoy = R2((l['IMFCPIND_' + cc] / b['IMFCPIND_' + cc] - 1) * 100); cpiAsOf = l.tarih; } }
      if (p.code === 'TUR') { const t = (tr || []).filter((r) => typeof r.headline === 'number').slice(-1)[0]; if (t && String(t.date).slice(0, 7) > String(cpiAsOf || '')) { yoy = R2(t.headline); cpiAsOf = String(t.date).slice(0, 7); } } // TÜİK's release reaches the IMF series weeks later
      const q = p.code === 'XM' ? [] : col(ca, 'IMFCA_' + p.code); const last4 = q.slice(-4);
      const caGdp = last4.length === 4 && gdp[p.code] ? R2(last4.reduce((x, r) => x + r['IMFCA_' + p.code], 0) / 1e9 / gdp[p.code] * 100) : null;
      return { code: p.code, country: p.code === 'XM' ? 'Euro area' : p.country, region: REGION[p.code] || 'Other', policy: p.rate, chg_12m: p.chg_12m, cpi_yoy: yoy, cpi_note: p.code === 'XM' ? 'Germany CPI used' : null, cpi_as_of: cpiAsOf, real_policy: yoy == null ? null : R2(p.rate - yoy), ca_gdp: caGdp, gdp_bn: gdp[p.code] || null };
    });
  } });

  // Türkiye sovereign debt monitor: benchmarks, curve spreads, butterfly, real yield with 1M statistics
  dash.calc('tr_sdm', { inputs: ['fi_hist', 'pka'], title: 'tr_sdm', fn: (h, pka) => {
    const all = Array.from(new Set((h || []).map((r) => r.date))).sort();
    if (!all.length) return [];
    const lim = Date.parse(all[all.length - 1] + 'T00:00:00Z') - 31 * 864e5;
    const dates = all.filter((d) => Date.parse(d + 'T00:00:00Z') >= lim); // statistics over the last month only
    const Y = new Map((h || []).map((r) => [r.date + r.tenor, r.yield])), y = (d, t) => { const v = Y.get(d + t); return v == null ? NaN : v; };
    // two-year real yield: year one at the 12-month expectation, year two at the 24-month one
    // the survey known on that day: a month's survey counts from the 11th of its month
    const PK = (pka || []).filter((r) => typeof r.tufe_12a === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1), ex = (d) => PK.filter((r) => r.tarih.slice(0, 7) + '-11' <= d).pop() || {};
    const e12 = (d) => ex(d).tufe_12a, e2y = (d) => { const e = ex(d); return e.tufe_12a == null ? null : e.tufe_24a == null ? e.tufe_12a : (Math.sqrt((1 + e.tufe_12a / 100) * (1 + e.tufe_24a / 100)) - 1) * 100; };
    const defs = [
      ['Benchmarks', '1Y yield', (d) => y(d, '1Y'), '%'], ['Benchmarks', '2Y yield', (d) => y(d, '2Y'), '%'], ['Benchmarks', '5Y yield', (d) => y(d, '5Y'), '%'], ['Benchmarks', '7Y yield', (d) => y(d, '7Y'), '%'],
      ['Curves', '2s5s', (d) => (y(d, '5Y') - y(d, '2Y')) * 100, 'bp'], ['Curves', '2s7s', (d) => (y(d, '7Y') - y(d, '2Y')) * 100, 'bp'], ['Curves', '5s7s', (d) => (y(d, '7Y') - y(d, '5Y')) * 100, 'bp'], ['Curves', '1s2s', (d) => (y(d, '2Y') - y(d, '1Y')) * 100, 'bp'],
      ['Butterflies', '2s5s7s', (d) => (2 * y(d, '5Y') - y(d, '2Y') - y(d, '7Y')) * 100, 'bp'], ['Butterflies', '1s2s5s', (d) => (2 * y(d, '2Y') - y(d, '1Y') - y(d, '5Y')) * 100, 'bp'],
      ['Real', '1Y real (vs 12M CPI exp.)', (d) => e12(d) == null ? null : ((1 + y(d, '1Y') / 100) / (1 + e12(d) / 100) - 1) * 100, '%'], ['Real', '2Y real (vs 2-year CPI exp.)', (d) => e2y(d) == null ? null : ((1 + y(d, '2Y') / 100) / (1 + e2y(d) / 100) - 1) * 100, '%']
    ];
    return defs.map(([group, name, f, unit]) => {
      const s = dates.map((d) => f(d)).filter((v) => v != null && !isNaN(v));
      if (!s.length) return null;
      const cur = s[s.length - 1], prev = s[s.length - 2], avg = d3.mean(s), sd = d3.deviation(s) || 0;
      return { group, name, unit, value: R2(cur), chg_1d: prev == null ? null : R2(unit === '%' ? (cur - prev) * 100 : cur - prev), low: R2(d3.min(s)), high: R2(d3.max(s)), avg: R2(avg), z: sd ? R2((cur - avg) / sd) : 0, spark: s.map(R2), full: all.map((d) => [d, R2(f(d))]).filter((x) => x[1] != null) };
    }).filter(Boolean);
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const RC = { DM: '#3cc8f0', CEE: '#ffa028', LatAm: '#2ee66b', EMEA: '#c86bff', 'Asia EM': '#ff6b9a', Other: '#8a8a8a' };
  let gsSort = { k: 'real_policy', dir: -1 };

  dash.draw('g-sov', (tb) => {
    tb.replaceChildren();
    const r = rows('gsov').slice().sort((a, b) => ((a[gsSort.k] ?? -1e9) > (b[gsSort.k] ?? -1e9) ? 1 : -1) * gsSort.dir);
    r.forEach((x) => {
      const tr = tb.insertRow();
      const c = cell(tr, x.country, x.code === 'TUR' ? 'yl' : 'hi'); if (x.cpi_note) c.title = x.cpi_note;
      const rg = cell(tr, x.region); rg.style.color = RC[x.region];
      cell(tr, N(x.policy, 2) + '%', 'r'); tone(cell(tr, x.chg_12m == null ? '—' : sgn(x.chg_12m) + N(Math.abs(x.chg_12m), 0), 'r'), x.chg_12m, true);
      cell(tr, x.cpi_yoy == null ? '—' : N(x.cpi_yoy, 1) + '%' + (x.cpi_note ? '*' : ''), 'r');
      tone(cell(tr, x.real_policy == null ? '—' : sgn(x.real_policy) + N(Math.abs(x.real_policy), 2), 'r'), x.real_policy);
      tone(cell(tr, x.ca_gdp == null ? '—' : (Math.abs(x.ca_gdp) < 0.05 ? '' : sgn(x.ca_gdp)) + N(Math.abs(x.ca_gdp), 1) + '%', 'r'), Math.abs(x.ca_gdp) < 0.05 ? 0 : x.ca_gdp);
      cell(tr, x.gdp_bn == null ? '—' : '$' + N(x.gdp_bn / 1000, 2) + 'tn', 'r mu');
      cell(tr, x.cpi_as_of ? TT.mShort(TT.parseD(x.cpi_as_of)) + ' ' + x.cpi_as_of.slice(2, 4) : '—', 'r mu');
    });
  });
  document.addEventListener('click', (e) => { const h = e.target.closest && e.target.closest('th[data-gsort]'); if (!h) return; const k = h.dataset.gsort; gsSort = { k, dir: gsSort.k === k ? -gsSort.dir : -1 }; dash.draw('g-sov'); });

  // Bubble chart: CPI vs policy rate, bubble = GDP
  dash.draw('g-scatter', (el) => {
    d3.select(el).selectAll('*').remove();
    const d = rows('gsov').filter((x) => x.cpi_yoy != null);
    if (!d.length) return;
    const lg = d3.select(el).append('div').attr('class', 'tt-legend');
    Object.keys(RC).filter((k) => d.some((x) => x.region === k)).forEach((k) => lg.append('span').style('--sw', RC[k]).text(k));
    lg.append('span').attr('class', 'dash').style('--sw', '#5a5a5a').text('real rate = 0');
    const W = Math.max(300, el.clientWidth), H = 300, m = { t: 10, r: 16, b: 30, l: 42 };
    const useLog = d3.max(d, (x) => x.policy) > 20;
    const x = (useLog ? d3.scaleSymlog().constant(2) : d3.scaleLinear()).domain([Math.min(0, d3.min(d, (q) => q.cpi_yoy)), d3.max(d, (q) => q.cpi_yoy) * 1.1]).range([m.l, W - m.r]);
    const y = (useLog ? d3.scaleSymlog().constant(2) : d3.scaleLinear()).domain([0, d3.max(d, (q) => q.policy) * 1.1]).range([H - m.b, m.t]);
    const r = d3.scaleSqrt().domain([0, d3.max(d, (q) => q.gdp_bn || 0)]).range([4, 26]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Inflation vs policy rate by country');
    const tv = [0, 1, 2, 5, 10, 20, 30, 40].filter((v) => v <= x.domain()[1]); const tvy = [0, 1, 2, 5, 10, 20, 30, 40].filter((v) => v <= y.domain()[1]);
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(tvy).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(tvy).tickFormat((v) => v + '%').tickSizeOuter(0));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(tv).tickFormat((v) => v + '%').tickSizeOuter(0));
    svg.append('text').attr('x', W - m.r).attr('y', H - 4).attr('text-anchor', 'end').style('fill', '#8a8a8a').style('font-size', '10px').text('CPI y/y →');
    svg.append('text').attr('x', m.l + 4).attr('y', m.t + 8).style('fill', '#8a8a8a').style('font-size', '10px').text('↑ policy rate' + (useLog ? ' (log-like scale)' : ''));
    const lo = Math.max(x.domain()[0], y.domain()[0]), hi = Math.min(x.domain()[1], y.domain()[1]);
    const diag = d3.range(lo, hi, (hi - lo) / 60).concat([hi]);
    svg.append('path').attr('d', d3.line().x((v) => x(v)).y((v) => y(v))(diag)).style('stroke', '#5a5a5a').style('stroke-dasharray', '4 3').style('fill', 'none');
    const anim = TT.anim && TT.motion();
    const g = svg.append('g').selectAll('g').data(d.sort((a, b) => (b.gdp_bn || 0) - (a.gdp_bn || 0))).join('g').attr('transform', (q) => `translate(${x(q.cpi_yoy)},${y(q.policy)})`);
    const c = g.append('circle').attr('r', anim ? 0 : (q) => r(q.gdp_bn || 0)).style('fill', (q) => RC[q.region]).style('fill-opacity', 0.35).style('stroke', (q) => RC[q.region]).style('stroke-width', (q) => q.code === 'TUR' ? 2.5 : 1);
    if (anim) c.transition().delay((q, i) => i * 60).duration(700).ease(d3.easeBackOut).attr('r', (q) => r(q.gdp_bn || 0));
    g.append('text').attr('y', 3).attr('text-anchor', 'middle').style('fill', '#e8e8e8').style('font-size', '9.5px').style('font-weight', (q) => q.code === 'TUR' ? 700 : 400).text((q) => q.code);
    const tip = d3.select(el).append('div').attr('class', 'tt-tip').style('display', 'none');
    g.on('pointerenter', (ev, q) => { tip.selectAll('*').remove(); tip.append('div').attr('class', 'tt-tip-d').text(q.country); tip.append('div').text('Policy ' + N(q.policy, 2) + '% · CPI ' + N(q.cpi_yoy, 1) + '%'); tip.append('div').text('Real policy rate ' + sgn(q.real_policy) + N(Math.abs(q.real_policy), 2) + ' pp'); if (q.ca_gdp != null) tip.append('div').text('Current account ' + N(q.ca_gdp, 1) + '% of GDP'); const [px, py] = d3.pointer(ev, el); tip.style('display', null).style('left', Math.min(px + 12, W - 190) + 'px').style('top', Math.max(0, py - 10) + 'px'); })
      .on('pointerleave', () => tip.style('display', 'none'));
  });

  // Türkiye sovereign debt monitor table with 1M range bars, z-scores and sparklines
  // the monitor over the chosen window
  const sdmW = () => rows('tr_sdm').map((r) => { const f = r.full, from = window.FIwin.from(f[f.length - 1][0]), s = f.filter((x) => x[0] >= from).map((x) => x[1]), avg = d3.mean(s), sd = d3.deviation(s) || 0; return Object.assign({}, r, { low: d3.min(s), high: d3.max(s), avg, z: sd ? (r.value - avg) / sd : 0, pct: d3.mean(s, (v) => v <= r.value ? 1 : 0) * 100, first: f.find((x) => x[0] >= from)[0], spark: s }); });
  dash.draw('tr-sdm-n', (el) => { const R = sdmW(); el.replaceChildren(); if (!R.length) return; const b = (t) => { const x = document.createElement('b'); x.textContent = t; x.style.color = '#ffd23c'; return x; }, v = (r, q) => r.unit === '%' ? N(q, 2) + '%' : sgn(q) + N(Math.abs(q), 0) + ' bp', far = R.filter((r) => Math.abs(r.z) >= 1.5).sort((x, y) => Math.abs(y.z) - Math.abs(x.z)).slice(0, 3);
    el.append('Since ' + TT.dt(R[0].first) + ': '); if (!far.length) { const m = R.slice().sort((x, y) => Math.abs(y.z) - Math.abs(x.z))[0]; el.append('nothing is unusually far from its average; the furthest is ', b(m.name), ' at ' + v(m, m.value) + ' against ' + v(m, m.avg) + '.'); return; }
    far.forEach((r, i) => el.append(i ? '; ' : '', b(r.name), ' at ' + v(r, r.value) + ', ' + (r.z > 0 ? 'high' : 'low') + ' against an average of ' + v(r, r.avg))); el.append('.'); });
  dash.draw('tr-sdm', (tb) => {
    tb.replaceChildren();
    let grp = null;
    sdmW().forEach((r) => {
      if (r.group !== grp) { grp = r.group; const tr = tb.insertRow(); const td = cell(tr, grp.toUpperCase(), 'am'); td.colSpan = 9; td.style.fontSize = '10px'; td.style.letterSpacing = '.06em'; td.style.paddingTop = '6px'; }
      const tr = tb.insertRow(); const isPct = r.unit === '%';
      cell(tr, r.name, 'hi'); cell(tr, isPct ? N(r.value, 2) + '%' : sgn(r.value) + N(Math.abs(r.value), 0) + ' bp', 'r');
      tone(cell(tr, r.chg_1d == null ? '—' : sgn(r.chg_1d) + N(Math.abs(r.chg_1d), 0) + ' bp', 'r'), r.chg_1d, isPct);
      const sp = tr.insertCell(); const w = 80, h = 16; const xs = d3.scaleLinear().domain([0, r.spark.length - 1]).range([1, w - 1]); const ex = d3.extent(r.spark); const ys = d3.scaleLinear().domain(ex[0] === ex[1] ? [ex[0] - 1, ex[0] + 1] : ex).range([h - 2, 2]);
      const s1 = d3.select(sp).append('svg').attr('width', w).attr('height', h).attr('aria-hidden', 'true'); s1.append('path').attr('d', d3.line().x((v, i) => xs(i)).y((v) => ys(v))(r.spark)).style('fill', 'none').style('stroke', '#ffa028').style('stroke-width', 1.3);
      cell(tr, isPct ? N(r.low, 2) : N(r.low, 0), 'r mu');
      const rg = tr.insertCell(); const rw = 90; const rs = d3.scaleLinear().domain([r.low, r.high === r.low ? r.low + 1 : r.high]).range([3, rw - 3]);
      const s2 = d3.select(rg).append('svg').attr('width', rw).attr('height', 12).attr('aria-hidden', 'true');
      s2.append('line').attr('x1', 3).attr('x2', rw - 3).attr('y1', 6).attr('y2', 6).style('stroke', '#3a3a3a').style('stroke-width', 2);
      s2.append('path').attr('d', d3.symbol(d3.symbolDiamond, 30)()).attr('transform', `translate(${rs(r.avg)},6)`).style('fill', '#ffa028');
      s2.append('circle').attr('cx', rs(r.value)).attr('cy', 6).attr('r', 3.5).style('fill', '#3cc8f0');
      cell(tr, isPct ? N(r.high, 2) : N(r.high, 0), 'r mu'); cell(tr, isPct ? N(r.avg, 2) : N(r.avg, 0), 'r');
      const zc = cell(tr, (r.z > 0 ? '+' : '') + N(r.z, 2), 'r'); zc.style.background = Math.abs(r.z) >= 1.5 ? (r.z > 0 ? 'rgba(255,69,69,.35)' : 'rgba(46,230,107,.35)') : '';
    });
  });

  // Security description for the bond selected in the calculator
  const META = { TRT100227T13: ['2025-02-12', '24T2'], TRT131027T36: ['2025-10-15', '24T2'], TRT150328T24: ['2026-03-18', '24T2'], TRT081128T15: ['2023-11-15', '61T2'], TRT120929T12: ['2024-09-18', '61T2'], TRT021030T18: ['2025-10-08', '61T2'], TRT160431T35: ['2026-04-22', '61T2'], TRT051033T12: ['2023-10-18', '121T2'], TRT270934T18: ['2024-10-09', '121T2'], TRB100227T13: ['2026-06-17', '8B'], TRB170327T15: ['2026-04-08', '11B'] };
  window.FIdes = function () {
    const box = document.querySelector('[data-des]'); const sel = document.querySelector('#fi-calc-bond');
    if (!box || !sel) return;
    const r = rows('fi_bonds').find((x) => x.isin === sel.value); if (!r) return;
    const t0 = Date.parse(r.date + 'T00:00:00Z'); const fl = FI.flows(r.isin, r.coupon ? r.coupon / 2 : 0, t0);
    const m = META[r.isin] || [];
    const next = fl.length ? fl[0].t : null, prevCpn = next && r.coupon ? next - 182 * FI.DAY : null;
    const accrued = r.coupon && prevCpn ? (r.coupon / 2) * Math.max(0, (t0 - prevCpn) / FI.DAY) / 182 : 0;
    const items = [
      ['Issuer', 'Republic of Türkiye (Treasury)'], ['ISIN', r.isin], ['CBRT code', m[1] || '—'], ['Currency', 'TRY'],
      ['Type', r.type === 'Bill' ? 'Zero-coupon T-bill' : 'Fixed-coupon bond'], ['Coupon (annual)', r.coupon ? N(r.coupon, 2) + '%' : '—'], ['Frequency', r.type === 'Bill' ? 'At maturity' : 'Semi-annual (182 days)'], ['Day count', 'Act/365'],
      ['Issue date', m[0] ? TT.dt(m[0]) : '—'], ['Maturity', TT.dt(r.maturity)], ['Next coupon', r.coupon && next ? TT.dt(new Date(next)) : '—'], ['Coupons left', r.coupon ? String(fl.length) : '—'],
      ['Accrued (per 100)', r.coupon ? N(accrued, 3) : '0.000'], ['Clean price', N(r.price - accrued, 3)], ['Dirty price', N(r.price, 3)], ['Price source', 'CBRT indicative, ' + TT.dt(r.date)]
    ];
    box.replaceChildren(...items.map(([a, b]) => { const d = document.createElement('div'); const l = document.createElement('div'); l.className = 'l'; l.textContent = a; const v = document.createElement('div'); v.className = 'c'; v.style.color = '#e8e8e8'; v.style.fontSize = '12px'; v.textContent = b; d.append(l, v); return d; }));
  };
})();

// ===================== WORLD BOND MARKETS (US Treasuries, global bond & credit ETFs, risk gauges) =====================
(function () {
  const P = window.TTparse;
  ['gq1', 'gq2', 'gq3', 'us_yh', 'etf_h', 'etf_h2', 'ust_par'].forEach((id) => dash.loader(id, { description: '', fn: P.tsv }));
  const R2 = (v) => v == null || isNaN(v) ? null : Math.round(v * 100) / 100;
  const hist = (h, sym) => { const r = (h || []).find((x) => x.symbol === sym); return r && Array.isArray(r.data) ? r.data.map((d) => ({ date: String(d.date).slice(0, 10), close: d.close })).sort((a, b) => a.date < b.date ? -1 : 1) : []; };
  // Levels and 1D from CNBC benchmark quotes (data/wgb.txt, hourly); 1W–6M changes, trend and 52W range from Yahoo weekly
  // history of the matching Cboe index / CME futures, computed on that series itself so different quoting conventions
  // (e.g. the 13-week bill discount rate vs the 3M bond-equivalent yield) never mix inside one change.
  const UST = [['1M', 1 / 12], ['3M', 0.25, '^IRX'], ['6M', 0.5], ['1Y', 1], ['2Y', 2, '2YY=F'], ['3Y', 3], ['5Y', 5, '^FVX'], ['7Y', 7], ['10Y', 10, '^TNX'], ['20Y', 20], ['30Y', 30, '^TYX']];
  dash.calc('ust', { inputs: ['gq1', 'gq3', 'us_yh', 'wgb', 'ust_par'], title: 'ust', fn: (q1, q3, h, w, par) => {
    // tenors without a Yahoo series take their history from the US Treasury par curve (data/ust_par.txt, daily)
    const pr = (par || []).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(String(r.date))).sort((a, b) => a.date < b.date ? -1 : 1);
    const parAt = (t, days) => { if (!pr.length) return null; const lim = Date.parse(pr[pr.length - 1].date) - days * 864e5; for (let i = pr.length - 1; i >= 0; i--) if (Date.parse(pr[i].date) <= lim) { const v = pr[i][t]; return typeof v === 'number' ? v : null; } return null; };
    const q = (q1 || []).concat(q3 || []);
    const fm = /fetched:\s*(\d{4}-\d{2}-\d{2})/.exec((window.TT_RAW && window.TT_RAW.wgb) || ''); const ref = fm ? Date.parse(fm[1] + 'T00:00:00Z') : Date.now();
    const fresh = (r) => r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)) && ref - Date.parse(r.date + 'T00:00:00Z') <= 4 * 864e5;
    const us = (w || []).filter((r) => r.country === 'United States' && fresh(r));
    return UST.map(([tenor, yrs, sym]) => {
      const c = us.find((r) => r.tenor === tenor); const yq = sym ? q.find((x) => x.symbol === sym) : null;
      const yc = c && typeof c.yield === 'number' ? c.yield : null; const yy = yq && typeof yq.current_price === 'number' ? yq.current_price : null;
      const y = yc != null ? yc : yy; if (y == null) return null;
      const s = sym ? hist(h, sym) : []; const base = yy != null ? yy : y;
      const usePar = !s.length && pr.length && typeof pr[pr.length - 1][tenor] === 'number'; const pbase = usePar ? pr[pr.length - 1][tenor] : null;
      const d = (k, days) => { if (usePar) { const v = parAt(tenor, days); return v == null ? null : Math.round((pbase - v) * 100); } const v = window.TTback(h, sym, k); return v == null ? null : Math.round((base - v) * 100); };
      const d1 = c && typeof c.prev === 'number' && Math.abs(c.yield - c.prev) < 1 ? Math.round((c.yield - c.prev) * 100) : null;
      return { sym, tenor, yrs, yield: y, date: c ? c.date : null, chg_1d: d1, chg_1w: d('w1', 7), chg_1m: d('m1', 30), chg_3m: d('m3', 91), chg_6m: d('m6', 182),
        lo: yq ? yq.week_52_low : usePar ? d3.min(pr.slice(-252), (r) => r[tenor]) : null, hi: yq ? yq.week_52_high : usePar ? d3.max(pr.slice(-252), (r) => r[tenor]) : null, spark: s.length ? s.map((p) => p.close).concat([base]) : usePar ? pr.filter((r, i) => i % 5 === 0 && Date.parse(r.date) >= Date.parse(pr[pr.length - 1].date) - 182 * 864e5).map((r) => r[tenor]).filter((v) => typeof v === 'number') : [],
        src: (yc != null ? 'CNBC benchmark' : sym === '2YY=F' ? 'CME 2Y yield futures' : 'Cboe index') + (sym ? ' · history: ' + sym + ' (Yahoo, weekly)' : usePar ? ' · history: US Treasury par curve (daily)' : '') };
    }).filter(Boolean);
  } });
  dash.calc('ust_spreads', { inputs: ['ust', 'ust_par', 'fi_matrix'], title: 'ust_spreads', fn: (u, par, mx) => {
    const y = (t) => ((u || []).find((r) => r.tenor === t) || {}).yield;
    // history: US Treasury daily par curve, both legs from the same curve and day, last six months
    const pr = (par || []).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(String(r.date))).sort((a, b) => a.date < b.date ? -1 : 1);
    const end = pr.length ? Date.parse(pr[pr.length - 1].date) : 0;
    const ser = (a, b) => { const v = pr.filter((r) => typeof r[a] === 'number' && typeof r[b] === 'number' && Date.parse(r.date) >= end - 183 * 864e5); const f = (r) => Math.round((r[a] - r[b]) * 100);
      const o = v.map(f), m = v.filter((r) => Date.parse(r.date) <= end - 30 * 864e5).pop(); o.ago = m ? f(m) : null; return o; };
    const out = [];
    const add = (name, now, series, note) => { if (now == null || isNaN(now)) return; const ch = series && series.length && series.ago != null ? series[series.length - 1] - series.ago : null; out.push({ name, bp: Math.round(now), chg_1m: ch == null ? null : Math.round(ch), lo: series && series.length ? Math.min(...series, now) : null, hi: series && series.length ? Math.max(...series, now) : null, note }); };
    if (y('2Y') != null && y('5Y') != null) add('UST 2s5s', (y('5Y') - y('2Y')) * 100, ser('5Y', '2Y'));
    if (y('3M') != null && y('10Y') != null) add('UST 3M10Y', (y('10Y') - y('3M')) * 100, ser('10Y', '3M'));
    if (y('2Y') != null && y('10Y') != null) add('UST 2s10s', (y('10Y') - y('2Y')) * 100, ser('10Y', '2Y'));
    if (y('5Y') != null && y('30Y') != null) add('UST 5s30s', (y('30Y') - y('5Y')) * 100, ser('30Y', '5Y'));
    if (y('10Y') != null && y('30Y') != null) add('UST 10s30s', (y('30Y') - y('10Y')) * 100, ser('30Y', '10Y'));
    // Treasuries are quoted semi-annually, the fitted TRY curve is annually compounded: restate TRY on the Treasury basis first
    const m = (t) => { const v = ((mx || []).find((r) => r.tenor === t) || {}).yield; return typeof v === 'number' ? 200 * (Math.sqrt(1 + v / 100) - 1) : null; };
    if (m('2Y') != null && y('2Y') != null) add('TRY 2Y − UST 2Y', (m('2Y') - y('2Y')) * 100, null, 'local-currency differential, both semi-annual');
    if (m('5Y') != null && y('5Y') != null) add('TRY 5Y − UST 5Y', (m('5Y') - y('5Y')) * 100, null, 'local-currency differential, both semi-annual');
    return out;
  } });
  const ETF = [
    ['SHY', 'UST 1-3Y', 'US Treasuries'], ['IEF', 'UST 7-10Y', 'US Treasuries'], ['TLT', 'UST 20Y+', 'US Treasuries'], ['TIP', 'US TIPS (inflation-linked)', 'US Treasuries'], ['AGG', 'US Aggregate', 'US Aggregate'],
    ['LQD', 'USD IG corporates', 'Credit'], ['HYG', 'USD high yield', 'Credit'], ['JNK', 'USD high yield (alt.)', 'Credit'],
    ['BWX', 'Intl treasuries (unhedged)', 'DM ex-US'], ['IGOV', 'Intl treasuries (DM)', 'DM ex-US'], ['BNDX', 'Intl aggregate (USD-hedged)', 'DM ex-US'],
    ['EMB', 'EM sovereign, hard currency', 'Emerging markets'], ['VWOB', 'EM government, hard currency', 'Emerging markets'], ['EMLC', 'EM local-currency bonds', 'Emerging markets']];  // CEW (EM FX basket) and TUR (Türkiye equities) are not bonds: they live in FX and Equities
  dash.calc('gbond_etf', { inputs: ['gq1', 'gq2', 'gq3', 'etf_h', 'etf_h2'], title: 'gbond_etf', fn: (a, b, c, h1, h2) => {
    const h = (h1 || []).concat(h2 || []);
    const q = (a || []).concat(b || [], c || []);
    return ETF.map(([sym, desc, group]) => {
      const r = q.find((x) => x.symbol === sym); if (!r || typeof r.current_price !== 'number') return null;
      const s = hist(h, sym), px = r.current_price; const ret = (k) => { const v = window.TTback(h, sym, k); return v ? R2((px / v - 1) * 100) : null; };
      return { sym, desc, group, px, r1w: ret('w1'), r1m: ret('m1'), r3m: ret('m3'), r6m: ret('m6'), lo: r.week_52_low, hi: r.week_52_high, dy: typeof r.dividend_yield === 'number' ? r.dividend_yield : null, spark: s.map((p) => p.close).concat([px]) };
    }).filter(Boolean);
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const BP = (v) => v == null ? '—' : sgn(v) + N(Math.abs(v), 0);
  const spark = (td, s, color) => { if (!s || s.length < 2) return; const w = 56, h = 16; const x = d3.scaleLinear().domain([0, s.length - 1]).range([1, w - 1]); const e = d3.extent(s); const y = d3.scaleLinear().domain(e[0] === e[1] ? [e[0] - 1, e[0] + 1] : e).range([h - 2, 2]); d3.select(td).append('svg').attr('width', w).attr('height', h).attr('aria-hidden', 'true').append('path').attr('d', d3.line().x((v, i) => x(i)).y((v) => y(v))(s)).style('fill', 'none').style('stroke', color || '#ffa028').style('stroke-width', 1.3); };
  const range = (td, lo, hi, v) => { if (lo == null || hi == null || hi <= lo) { td.textContent = '—'; return; } const w = 64; const x = d3.scaleLinear().domain([lo, hi]).range([3, w - 3]).clamp(true); const s = d3.select(td).append('svg').attr('width', w).attr('height', 12).attr('aria-hidden', 'true'); s.append('line').attr('x1', 3).attr('x2', w - 3).attr('y1', 6).attr('y2', 6).style('stroke', '#3a3a3a').style('stroke-width', 2); s.append('circle').attr('cx', x(v)).attr('cy', 6).attr('r', 3.5).style('fill', '#3cc8f0'); };

  // KPIs for the global strip
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone, r.inv); });
  const u = (t) => rows('ust').find((r) => r.tenor === t);
  kv('g-k-10y', () => { const r = u('10Y'); return r && { text: N(r.yield, 3) + '%' }; });
  kv('g-k-10y-c', () => { const r = u('10Y'); return r && { text: (r.chg_1d == null ? '' : BP(r.chg_1d) + ' bp 1D · ') + BP(r.chg_1w) + ' bp 1W · ' + BP(r.chg_1m) + ' bp 1M', tone: r.chg_1d != null ? r.chg_1d : r.chg_1w, inv: true }; });
  kv('g-k-2s10s', () => { const s = rows('ust_spreads').find((r) => r.name === 'UST 2s10s'); return s && { text: BP(s.bp) + ' bp', tone: s.bp }; });
  kv('g-k-try', () => { const s = rows('ust_spreads').find((r) => r.name === 'TRY 2Y − UST 2Y'); return s && { text: N(s.bp, 0) + ' bp' }; });
  const g = (sym) => rows('gbond_etf').find((r) => r.sym === sym);
  const qv = (sym) => { const all = ['gq2'].flatMap((id) => rows(id)); return all.find((r) => r.symbol === sym); };
  kv('g-k-vix', () => { const r = qv('^VIX'); return r && { text: N(r.current_price, 2) }; });
  kv('g-k-dxy', () => { const r = qv('DX-Y.NYB'); return r && { text: N(r.current_price, 2) }; });
  kv('g-k-emb', () => { const r = g('EMB'); return r && { text: sgn(r.r1m) + N(Math.abs(r.r1m), 2) + '% 1M', tone: r.r1m }; });

  dash.draw('g-ust-curve', (el) => {
    const r = rows('ust'); if (!r.length) return;
    const pts = (f) => r.map((x) => ({ x: x.yrs, y: f(x) })).filter((p) => p.y != null);
    TT.xy(el, [
      { name: 'Today', color: '#ffa028', width: 2.5, dots: true, values: pts((x) => x.yield) },
      { name: '1M ago', color: '#3cc8f0', dash: true, width: 1.5, values: pts((x) => x.chg_1m == null ? null : x.yield - x.chg_1m / 100) },
      { name: '6M ago', color: '#8a8a8a', dash: true, width: 1.5, values: pts((x) => x.chg_6m == null ? null : x.yield - x.chg_6m / 100) }
    ], { height: 230, xFmt: (v) => v === 0 ? '0' : N(v, 0) + 'Y', yFmt: (v) => N(v, 1) + '%', tipX: (v) => N(v, 2) + ' yrs', tipY: (v) => N(v, 3) + '%' });
  });
  dash.draw('g-ust', (tb) => {
    tb.replaceChildren();
    rows('ust').forEach((r) => {
      const tr = tb.insertRow(); const c = cell(tr, 'UST ' + r.tenor, 'hi'); c.title = r.src;
      cell(tr, N(r.yield, 3) + '%', 'r yl');
      ['chg_1d', 'chg_1w', 'chg_1m', 'chg_3m', 'chg_6m'].forEach((k) => tone(cell(tr, BP(r[k]), 'r'), r[k], true));
      spark(tr.insertCell(), r.spark); range(tr.insertCell(), r.lo, r.hi, r.yield);
    });
  });
  dash.draw('g-spreads', (tb) => {
    tb.replaceChildren();
    rows('ust_spreads').forEach((r) => {
      const tr = tb.insertRow(); const c = cell(tr, r.name, r.name.startsWith('TRY') ? 'yl' : 'hi'); if (r.note) c.title = r.note;
      tone(cell(tr, BP(r.bp) + ' bp', 'r'), r.bp); tone(cell(tr, BP(r.chg_1m), 'r'), r.chg_1m);
      cell(tr, r.lo == null ? '—' : BP(r.lo), 'r mu'); cell(tr, r.hi == null ? '—' : BP(r.hi), 'r mu');
    });
  });
  // Normalised performance chart (6M = 100)
  const PERF = [['TLT', '#3cc8f0'], ['TIP', '#7fd4ff'], ['LQD', '#2ee66b'], ['HYG', '#c86bff'], ['BWX', '#ffd23c'], ['EMB', '#ffa028'], ['EMLC', '#ff4545']];
  dash.draw('g-perf', (el) => {
    const r = rows('gbond_etf'); if (!r.length) return;
    const h = dash.data('etf_h').status === 'ok' ? dash.data('etf_h').data : [];
    const series = PERF.map(([sym, color]) => { const x = h.find((q) => q.symbol === sym); if (!x || !Array.isArray(x.data) || !x.data.length) return null; const base = x.data[0].close; return { name: sym, color, width: sym === 'EMB' || sym === 'EMLC' ? 2.2 : 1.5, values: x.data.map((d) => ({ x: TT.parseD(d.date), y: d.close / base * 100 })) }; }).filter(Boolean);
    TT.chart(el, series, { height: 380, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2), refs: [{ y: 100, label: '100' }] });
  });
  dash.draw('g-etf', (tb) => {
    tb.replaceChildren(); let grp = null;
    rows('gbond_etf').forEach((r) => {
      if (r.group !== grp) { grp = r.group; const tr = tb.insertRow(); const td = cell(tr, grp.toUpperCase(), 'am'); td.colSpan = 11; td.style.fontSize = '10px'; td.style.letterSpacing = '.06em'; td.style.paddingTop = '6px'; }
      const tr = tb.insertRow(); cell(tr, r.sym, r.sym === 'TUR' ? 'yl' : 'hi'); cell(tr, r.desc, 'mu'); cell(tr, N(r.px, 2), 'r');
      ['r1w', 'r1m', 'r3m', 'r6m'].forEach((k) => tone(cell(tr, r[k] == null ? '—' : sgn(r[k]) + N(Math.abs(r[k]), 2) + '%', 'r'), r[k]));
      spark(tr.insertCell(), r.spark, (r.r6m || 0) >= 0 ? '#2ee66b' : '#ff4545'); range(tr.insertCell(), r.lo, r.hi, r.px);
      cell(tr, r.dy == null ? '—' : N(r.dy, 2) + '%', 'r');
    });
  });
})();
