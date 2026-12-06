// Quant library shared by the pricing functions (FIXED INCOME › YAS/OAS1/BVAL/YT, DERIVATIVES › ICVS/SWPM/OVME/OVDV/OMON/
// CDSW/OVCV/MARS). Pure functions only: no DOM, no data loading. Everything is in decimals (0.05 = 5%) and years (ACT/365).
window.Q = (function () {
  const DAY = 864e5, Y = 365;
  const isN = (v) => typeof v === 'number' && isFinite(v);

  // ---------- normal distribution (W. J. Cody erfc, ~1e-15) ----------
  const npdf = (x) => Math.exp(-0.5 * x * x) / 2.5066282746310002;
  function ncdf(x) {
    const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.5 * z);
    const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? 1 - r / 2 : r / 2;
  }
  // inverse normal (Acklam)
  function ninv(p) {
    if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const pl = 0.02425; let q, r;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    q = p - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  // bivariate normal is not needed; Gaussian copula LHP uses ncdf/ninv only

  // ---------- root finding ----------
  function brent(f, a, b, tol = 1e-10, it = 200) {
    let fa = f(a), fb = f(b); if (!isN(fa) || !isN(fb)) return null; if (fa * fb > 0) return null;
    let c = a, fc = fa, d = b - a, e = d;
    for (let i = 0; i < it; i++) {
      if (fb * fc > 0) { c = a; fc = fa; d = b - a; e = d; }
      if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
      const tol1 = 2e-16 * Math.abs(b) + tol / 2, xm = (c - b) / 2;
      if (Math.abs(xm) <= tol1 || fb === 0) return b;
      if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
        let p, q, r; const s = fb / fa;
        if (a === c) { p = 2 * xm * s; q = 1 - s; } else { q = fa / fc; r = fb / fc; p = s * (2 * xm * q * (q - r) - (b - a) * (r - 1)); q = (q - 1) * (r - 1) * (s - 1); }
        if (p > 0) q = -q; p = Math.abs(p);
        if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) { e = d; d = p / q; } else { d = xm; e = d; }
      } else { d = xm; e = d; }
      a = b; fa = fb; b += Math.abs(d) > tol1 ? d : (xm > 0 ? tol1 : -tol1); fb = f(b);
    }
    return b;
  }
  const solve = (f, lo, hi) => { let a = lo, b = hi; for (let k = 0; k < 8; k++) { const r = brent(f, a, b); if (r != null) return r; a = a - (b - a); b = b + (b - a) / 2; } return null; };

  // ---------- discount curve: nodes [{t, df}], log-linear DF (= piecewise-flat forwards) or linear zero ----------
  function Curve(name, nodes, o = {}) {
    const n = nodes.filter((p) => isN(p.t) && isN(p.df) && p.df > 0).sort((a, b) => a.t - b.t);
    if (!n.length || n[0].t > 0) n.unshift({ t: 0, df: 1 });
    const mode = o.interp || 'loglinear';
    const zc = (p) => p.t > 0 ? -Math.log(p.df) / p.t : 0;
    function df(t) {
      if (t <= 0) return 1;
      let i = 1; while (i < n.length - 1 && n[i].t < t) i++;
      const a = n[i - 1], b = n[i];
      if (t >= b.t) { // flat forward beyond the last node
        const f = n.length > 1 ? -Math.log(b.df / a.df) / (b.t - a.t || 1) : 0; return b.df * Math.exp(-f * (t - b.t));
      }
      const w = (t - a.t) / (b.t - a.t);
      if (mode === 'linearzero') { const za = a.t > 0 ? zc(a) : zc(b), zb = zc(b); return Math.exp(-(za + w * (zb - za)) * t); }
      return Math.exp(Math.log(a.df) + w * (Math.log(b.df) - Math.log(a.df)));
    }
    const zero = (t) => t > 0 ? -Math.log(df(t)) / t : (n[1] ? zc(n[1]) : 0);  // continuous
    const zeroA = (t) => Math.exp(zero(t)) - 1;                                // annual compounding
    const fwd = (t1, t2) => t2 > t1 ? (df(t1) / df(t2) - 1) / (t2 - t1) : null;  // simple forward
    const fwdInst = (t) => -Math.log(df(t + 1 / Y) / df(t)) * Y;
    // par swap rate for a fixed leg paying `freq` times a year, start ts, end te (single curve)
    function par(te, freq = 1, ts = 0) { const sch = schedule(ts, te, freq); let a = 0; sch.forEach((p) => { a += p.tau * df(p.t2); }); return a > 0 ? (df(ts) - df(te)) / a : null; }
    return { name, nodes: n, df, zero, zeroA, fwd, fwdInst, par, interp: mode, meta: o.meta || {}, shift: (bp) => Curve(name + ' ' + (bp > 0 ? '+' : '') + bp + 'bp', n.map((p) => ({ t: p.t, df: p.df * Math.exp(-bp / 1e4 * p.t) })), o) };
  }
  // regular schedule backwards from the end date, in year fractions
  function schedule(ts, te, freq) {
    const step = 1 / freq, out = []; let t2 = te;
    while (t2 > ts + 1e-9) { const t1 = Math.max(ts, t2 - step); if (t2 - t1 > 1e-6) out.unshift({ t1, t2, tau: t2 - t1 }); t2 = t1; }
    return out;
  }

  // ---------- vanilla rate options ----------
  function black(F, K, T, vol, call, df = 1) {  // lognormal; vol decimal
    if (!(F > 0 && K > 0 && T > 0 && vol > 0)) return null;
    const s = vol * Math.sqrt(T), d1 = (Math.log(F / K) + s * s / 2) / s, d2 = d1 - s;
    const v = call ? F * ncdf(d1) - K * ncdf(d2) : K * ncdf(-d2) - F * ncdf(-d1);
    return { pv: df * v, delta: df * (call ? ncdf(d1) : ncdf(d1) - 1), vega: df * F * npdf(d1) * Math.sqrt(T), d1, d2 };
  }
  function bachelier(F, K, T, nvol, call, df = 1) {  // normal; nvol decimal (0.01 = 100 bp)
    if (!(T > 0 && nvol > 0)) return null;
    const s = nvol * Math.sqrt(T), d = (F - K) / s;
    const v = call ? (F - K) * ncdf(d) + s * npdf(d) : (K - F) * ncdf(-d) + s * npdf(d);
    return { pv: df * v, delta: df * (call ? ncdf(d) : ncdf(d) - 1), vega: df * Math.sqrt(T) * npdf(d), d };
  }
  // Hagan et al. (2002) SABR lognormal implied vol
  function sabr(F, K, T, a, b, r, n) {
    if (!(F > 0 && K > 0 && a > 0)) return null;
    const fk = F * K, lfk = Math.log(F / K), fkb = Math.pow(fk, (1 - b) / 2);
    const z = n / a * fkb * lfk, xz = Math.abs(z) < 1e-8 ? 1 : z / Math.log((Math.sqrt(1 - 2 * r * z + z * z) + z - r) / (1 - r));
    const den = fkb * (1 + Math.pow(1 - b, 2) / 24 * lfk * lfk + Math.pow(1 - b, 4) / 1920 * Math.pow(lfk, 4));
    const corr = 1 + (Math.pow(1 - b, 2) / 24 * a * a / Math.pow(fk, 1 - b) + r * b * n * a / (4 * fkb) + (2 - 3 * r * r) / 24 * n * n) * T;
    return a / den * xz * corr;
  }
  // rough normal-vol equivalent of a lognormal vol (used only to pre-fill inputs)
  const lnToNormal = (F, K, T, vol) => vol * Math.sqrt(Math.max(F * K, 0));

  // ---------- Black-Scholes-Merton (equity / FX, continuous r and q) ----------
  function bs(S, K, T, vol, r, q, call) {
    if (!(S > 0 && K > 0 && T > 0 && vol > 0)) return null;
    const s = vol * Math.sqrt(T), d1 = (Math.log(S / K) + (r - q + vol * vol / 2) * T) / s, d2 = d1 - s, dq = Math.exp(-q * T), dr = Math.exp(-r * T);
    const pv = call ? S * dq * ncdf(d1) - K * dr * ncdf(d2) : K * dr * ncdf(-d2) - S * dq * ncdf(-d1);
    return { pv, delta: call ? dq * ncdf(d1) : dq * (ncdf(d1) - 1), gamma: dq * npdf(d1) / (S * s), vega: S * dq * npdf(d1) * Math.sqrt(T),
      theta: (-S * dq * npdf(d1) * vol / (2 * Math.sqrt(T)) + (call ? -r * K * dr * ncdf(d2) + q * S * dq * ncdf(d1) : r * K * dr * ncdf(-d2) - q * S * dq * ncdf(-d1))),
      rho: call ? K * T * dr * ncdf(d2) : -K * T * dr * ncdf(-d2), d1, d2 };
  }
  const bsIV = (pv, S, K, T, r, q, call) => solve((v) => bs(S, K, T, v, r, q, call).pv - pv, 0.001, 5);

  return { DAY, Y, isN, npdf, ncdf, ninv, brent, solve, Curve, schedule, black, bachelier, sabr, lnToNormal, bs, bsIV };
})();
