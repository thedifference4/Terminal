// Engine of Fixed Income › YAS (src/bonddesk.js): floating-rate Treasury bonds as an investment: margin over overnight money and expected yield to maturity.
// TLREF-linked: every coupon after the first is the compounded return of the BIST TLREF index over the period, spread zero (checked:
// eight coupons of 2025–26 reproduced within 0.01). Floating (değişken faizli): the coupon is fixed in advance at the average compound
// yield of the lira auctions of up to two years in the 91 days before (Dec 2026 coupon of TRT050630T11, 18.24, reproduced exactly).
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v), DAY = 864e5;
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const pT = (s) => { s = String(s); return /^\d{4}-/.test(s) ? Date.parse(s.slice(0, 10) + 'T00:00:00Z') : Date.UTC(+s.slice(6, 10), +s.slice(3, 5) - 1, +s.slice(0, 2)); };
  // value of 1 lira rolled at TLREF since the start of the table, at any day
  function index() {
    const m = new Map(); ['rates_hist', 'rates'].forEach((id) => rows(id).forEach((r) => { const v = isN(r.tlref) ? r.tlref : r.BISTTLREF_ORAN; if (isN(v)) m.set(pT(r.tarih), v); }));
    const d = Array.from(m.keys()).sort((a, b) => a - b); if (d.length < 30) return null; const I = [1]; for (let i = 1; i < d.length; i++) I.push(I[i - 1] * (1 + m.get(d[i - 1]) * (d[i] - d[i - 1]) / DAY / 36500));
    return { first: d[0], at: (t) => { let i = d3.bisectRight(d, t) - 1; if (i < 0) return null; return I[i] * (1 + m.get(d[i]) * (t - d[i]) / DAY / 36500); } };
  }
  function calc() {
    const FI = window.FI, X = index(), c = window.PRC && window.PRC.curve('TRY-TLREF'), cv = rows('fi_curves').filter((r) => r.curve === 'Today').sort((a, b) => a.tenor - b.tenor), F = rows('fi_frn'); if (!FI || !X || !c || cv.length < 4 || !F.length) return [];
    const interp = (k) => (t) => { if (t <= cv[0].tenor) return cv[0][k]; for (let i = 1; i < cv.length; i++) if (t <= cv[i].tenor) { const a = cv[i - 1], b = cv[i]; return a[k] + (b[k] - a[k]) * (t - a.tenor) / (b.tenor - a.tenor); } return cv[cv.length - 1][k]; };
    const gov = interp('yield'), bench = interp('bench'), g = (t) => t <= 0 ? 1 : 1 / c.df(t);
    const fwd = (a, w) => (Math.pow(Math.pow(1 + gov(a + w) / 100, a + w) / Math.pow(1 + gov(a) / 100, a), 1 / w) - 1); // forward yield of a w-year bond in a years
    const meta = {}; ((/^meta:\s*(.+)$/m.exec((window.TT_RAW || {}).frn || '') || [])[1] || '').split(';').forEach((x) => { const [i, d, k] = x.trim().split(/\s+/); if (i && d) meta[i] = { issue: pT(d), kind: k }; });
    return F.map((r) => {
      const t0 = pT(r.date), T = pT(r.maturity), step = (r.quarterly ? 91 : 182) * DAY, M = meta[r.isin], tl = !!M; if (!isN(r.price) || !isN(r.cpn) || T - t0 < 60 * DAY) return null;
      const ends = []; for (let t = T; t > t0; t -= step) ends.unshift(t);
      const yr = (t) => (t - t0) / DAY / 365, flows = [];
      ends.forEach((b, i) => { const a = b - step; let k;
        if (i === 0) { const fixed = !tl || a <= M.issue + 5 * DAY; if (fixed) k = r.cpn / 100; else { const I0 = X.at(a), I1 = X.at(t0); k = I0 && a >= X.first ? I1 / I0 * g(yr(b)) - 1 : r.cpn / 100; } }
        else k = tl ? g(yr(b)) / g(yr(a)) - 1 : Math.pow(1 + fwd(yr(a), 1.7), step / DAY / 365) - 1;
        flows.push({ t: yr(b), cf: k * 100 + (b === T ? 100 : 0) }); });
      const root = (f) => { let lo = -0.5, hi = 2; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) > r.price) lo = m; else hi = m; } return (lo + hi) / 2; };
      const y = root((m) => d3.sum(flows, (f) => f.cf / Math.pow(1 + m, f.t))), dm = root((m) => d3.sum(flows, (f) => f.cf / g(f.t) / Math.pow(1 + m, f.t))), yrs = yr(T), fx = bench(yrs);
      return { isin: r.isin, kind: tl ? 'TLREF' : 'Auction rate', years: yrs, price: r.price, chg: r.chg_1d, cpn: r.coupon, next: new Date(ends[0]).toISOString().slice(0, 10), maturity: r.maturity, y: y * 100, dm: dm * 1e4, fixed: fx, diff: (y * 100 - fx) * 100, flows, date: r.date, quarterly: r.quarterly };
    }).filter(Boolean).sort((a, b) => a.years - b.years);
  }
  window.TTfrn = calc; window.TTtlref = index;
})();
