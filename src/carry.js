// Engine of Fixed Income › YAS (src/bonddesk.js): what each TRY government bond earns over a holding period if the curve does not move (carry + roll-down),
// against rolling overnight money at TLREF, and how far its yield may rise before that advantage is gone.
// o: { end: TLREF in 12 months (kind 'mine'), shift: (years) => bp the curve moves by the end, tb / tc: tax on bond gains / on overnight money, fractions }
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const DAY = 864e5;

  // growth of 1 lira rolled overnight, from today to t years
  function cashFn(kind, end) {
    const tl = rows('rates').filter((r) => isN(r.tlref)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop(); if (!tl) return null;
    const cc = (r) => 365 * Math.log(1 + r / 100 / 365);
    if (kind === 'path') { const c = window.PRC && window.PRC.curve('TRY-TLREF'); return c ? { g: (t) => 1 / c.df(t), tl: tl.tlref } : null; }
    if (kind === 'survey' || kind === 'mine') { const p = kind === 'mine' ? { ppk_12a: end } : rows('pka').filter((r) => isN(r.ppk_12a)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop(); if (!p || !isN(p.ppk_12a)) return null;
      return { g: (t) => { let s = 0; const n = Math.max(1, Math.round(t * 365)); for (let i = 0; i < n; i++) s += cc(tl.tlref + (p.ppk_12a - tl.tlref) * Math.min(1, i / 365)) / 365; return Math.exp(s); }, tl: tl.tlref, end: p.ppk_12a }; }
    return { g: (t) => Math.exp(cc(tl.tlref) * t), tl: tl.tlref };
  }
  function calc(h, kind, o) {
    o = o || {}; const tb = o.tb || 0, tc = o.tc || 0, FI = window.FI, B = rows('fi_bonds'), cash = cashFn(kind, o.end); if (!FI || !B.length || !cash) return null;
    const cv = rows('fi_curves').filter((c) => c.curve === 'Today').sort((a, b) => a.tenor - b.tenor); if (cv.length < 4) return null;
    const at = (t) => { if (t <= cv[0].tenor) return cv[0].yield; for (let i = 1; i < cv.length; i++) if (t <= cv[i].tenor) { const a = cv[i - 1], b = cv[i]; return a.yield + (b.yield - a.yield) * (t - a.tenor) / (b.tenor - a.tenor); } return cv[cv.length - 1].yield; };
    const T = h / 365, G = cash.g(T), c = (G - 1) * (1 - tc) * 100, hist = {}; rows('fi_bhist').forEach((r) => { (hist[r.isin] = hist[r.isin] || []).push(r); });
    const out = B.map((b) => {
      const t0 = Date.parse(b.date + 'T00:00:00Z'), t1 = t0 + h * DAY, fl = FI.flows(b.isin, b.coupon ? b.coupon / 2 : 0, t0);
      const later = fl.filter((f) => f.t > t1), done = !later.length; // done: matures inside the horizon, the money then goes overnight
      const y0 = FI.ytm(b.price, fl, t0); if (!isN(y0)) return null;
      // coupons received on the way are put into the same overnight money the bond is compared with
      const paid = fl.filter((f) => f.t <= t1), cpn = d3.sum(paid, (f) => f.cf), grow = d3.sum(paid, (f) => f.cf * (G / cash.g((f.t - t0) / DAY / 365) - 1)) * (1 - tc);
      const ret = (y) => (((done ? 0 : FI.pv(y, later, t1)) + cpn - b.price) * (1 - tb) + grow) / b.price * 100;
      const roll = (at(b.years - T) - at(b.years)) / 100, carry = ret(y0), mv = done || !o.shift ? 0 : o.shift(Math.max(0, b.years - T)), still = ret(y0 + roll), total = ret(y0 + roll + mv / 1e4);
      const need = b.price + (b.price * c / 100 - grow) / (1 - tb) - cpn, yb = done ? null : FI.ytm(need, later, t1); // yield at the horizon that makes the bond equal to cash
      const s = (hist[b.isin] || []).slice().sort((a, x) => a.date < x.date ? -1 : 1).slice(-125), ch = []; for (let i = 1; i < s.length; i++) if (Math.abs(s[i].y - s[i - 1].y) < 3) ch.push((s[i].y - s[i - 1].y) * 100);
      const usual = ch.length >= 40 ? d3.deviation(ch) * Math.sqrt(h * 5 / 7) : null, be = isN(yb) ? (yb - y0 - roll) * 1e4 - mv : null; // measured from the yield an unchanged curve gives at the horizon, so its sign always agrees with `ex`
      return { isin: b.isin, maturity: b.maturity, years: b.years, y: y0 * 100, carry, roll: done ? 0 : still - carry, mv, move: total - still, done, total, at: done ? null : (bp) => ret(y0 + roll + (mv + bp) / 1e4), cash: c, ex: total - c, left: b.years - T, be, yb: isN(yb) ? yb * 100 : null, usual };
    }).filter(Boolean).sort((a, b) => a.years - b.years);
    return { rows: out, cash: c, gross: (G - 1) * 100, ann: (Math.pow(G, 1 / T) - 1) * 100, on: 365 * (Math.pow(G, 1 / h) - 1) * 100, tl: cash.tl };
  }
  window.TTcarry = calc; window.TTcash = cashFn;
})();
