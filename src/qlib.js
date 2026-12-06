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
  // implied vol; null when the price is outside the no-arbitrage bounds (below intrinsic or above the spot/strike cap)
  const bsIV = (pv, S, K, T, r, q, call) => {
    if (!(pv > 0 && S > 0 && K > 0 && T > 0)) return null;
    const lo = Math.max(0, call ? S * Math.exp(-q * T) - K * Math.exp(-r * T) : K * Math.exp(-r * T) - S * Math.exp(-q * T)), hi = call ? S * Math.exp(-q * T) : K * Math.exp(-r * T);
    if (pv <= lo + 1e-10 || pv >= hi) return null;
    const f = (v) => bs(S, K, T, Math.max(v, 1e-4), r, q, call).pv - pv; if (f(0.001) > 0 || f(5) < 0) return null;
    try { const v = solve(f, 0.001, 5); return isN(v) && v > 0.0011 && v < 4.99 ? v : null; } catch (e) { return null; }
  };


  // ---------- complex numbers (for Heston) ----------
  const cx = (re, im = 0) => ({ re, im });
  const cadd = (a, b) => cx(a.re + b.re, a.im + b.im), csub = (a, b) => cx(a.re - b.re, a.im - b.im);
  const cmul = (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
  const cexp = (a) => { const e = Math.exp(a.re); return cx(e * Math.cos(a.im), e * Math.sin(a.im)); };
  const clog = (a) => cx(Math.log(Math.hypot(a.re, a.im)), Math.atan2(a.im, a.re));
  const csqrt = (a) => { const r = Math.hypot(a.re, a.im), m = Math.sqrt((r + a.re) / 2), n = Math.sqrt(Math.max(0, (r - a.re) / 2)); return cx(m, a.im < 0 ? -n : n); };
  const csc = (a, k) => cx(a.re * k, a.im * k);

  // ---------- Cox-Ross-Rubinstein binomial tree (European or American) ----------
  function crr(S, K, T, vol, r, q, call, american, n = 400) {
    if (!(S > 0 && K > 0 && T > 0 && vol > 0)) return null;
    const dt = T / n, u = Math.exp(vol * Math.sqrt(dt)), d = 1 / u, p = (Math.exp((r - q) * dt) - d) / (u - d), disc = Math.exp(-r * dt);
    if (!(p > 0 && p < 1)) return null;
    const v = new Float64Array(n + 1);
    for (let j = 0; j <= n; j++) { const st = S * Math.pow(u, j) * Math.pow(d, n - j); v[j] = Math.max(call ? st - K : K - st, 0); }
    for (let i = n - 1; i >= 0; i--) for (let j = 0; j <= i; j++) { let x = disc * (p * v[j + 1] + (1 - p) * v[j]); if (american) { const st = S * Math.pow(u, j) * Math.pow(d, i - j); x = Math.max(x, call ? st - K : K - st); } v[j] = x; }
    return { pv: v[0] };
  }

  // ---------- Heston (1993), Lewis (2001) single-integral form, "little trap" characteristic function ----------
  // phi(u): characteristic function of ln(S_T / F_T); params v0, kappa, theta, sigma (vol of variance), rho
  function hestonPhi(u, T, h) {
    const { v0, kappa: k, theta: th, sigma: s, rho } = h;
    const iu = cmul(cx(0, 1), u), a = csub(cx(k), csc(iu, rho * s));
    const d = csqrt(cadd(cmul(a, a), csc(cadd(iu, cmul(u, u)), s * s)));
    const g = cdiv(csub(a, d), cadd(a, d)), e = cexp(csc(d, -T));
    const C = csc(csub(csc(csub(a, d), T), csc(clog(cdiv(csub(cx(1), cmul(g, e)), csub(cx(1), g))), 2)), k * th / (s * s));
    const D = cmul(csc(csub(a, d), 1 / (s * s)), cdiv(csub(cx(1), e), csub(cx(1), cmul(g, e))));
    return cexp(cadd(C, csc(D, v0)));
  }
  function heston(S, K, T, r, q, h, call) {
    if (!(S > 0 && K > 0 && T > 0 && h.v0 > 0 && h.sigma > 0)) return null;
    const F = S * Math.exp((r - q) * T), df = Math.exp(-r * T), kk = Math.log(F / K);
    let I = 0; const U = 200, n = 4000, du = U / n;
    for (let j = 0; j <= n; j++) { const u = j * du + 1e-9, ph = hestonPhi(cx(u, -0.5), T, h), e = cexp(cx(0, u * kk)), z = cmul(e, ph); const w = j === 0 || j === n ? 0.5 : 1; I += w * z.re / (u * u + 0.25); }
    I *= du;
    const C = df * (F - Math.sqrt(F * K) / Math.PI * I);
    return { pv: call ? C : C - df * (F - K) };
  }

  // ---------- Monte Carlo (GBM exact steps or Heston full-truncation Euler), antithetic, seeded ----------
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function gauss(u) { let s = 0, z; do { const a = u() * 2 - 1, b = u() * 2 - 1; s = a * a + b * b; if (s > 0 && s < 1) { z = a * Math.sqrt(-2 * Math.log(s) / s); return z; } } while (true); }
  // o: { S, K, T, r, q, vol, call, payoff: 'vanilla'|'digital'|'barrier'|'asian', barrier: { type: 'uo'|'ui'|'do'|'di', H }, rebate, paths, steps, heston, seed }
  function mc(o) {
    const n = Math.max(1000, o.paths || 20000), m = Math.max(1, o.steps || 100), dt = o.T / m, df = Math.exp(-o.r * o.T), U = rng(o.seed || 12345), h = o.heston;
    const pay = (path, avg, hit) => {
      const ST = path; let x;
      if (o.payoff === 'digital') x = (o.call ? ST > o.K : ST < o.K) ? (o.cash || 1) : 0;
      else if (o.payoff === 'asian') x = Math.max(o.call ? avg - o.K : o.K - avg, 0);
      else x = Math.max(o.call ? ST - o.K : o.K - ST, 0);
      if (o.payoff === 'barrier') { const t = o.barrier.type; const knocked = hit; if ((t === 'uo' || t === 'do') && knocked) x = o.rebate || 0; if ((t === 'ui' || t === 'di') && !knocked) x = o.rebate || 0; }
      return x;
    };
    let sum = 0, sum2 = 0;
    for (let i = 0; i < n / 2; i++) {
      const zs = new Float64Array(m), zv = h ? new Float64Array(m) : null;
      for (let k = 0; k < m; k++) { zs[k] = gauss(U); if (h) zv[k] = gauss(U); }
      let pair = 0;
      for (const sg of [1, -1]) {
        let S = o.S, v = h ? h.v0 : 0, A = 0, hit = false; const H = o.barrier && o.barrier.H, up = o.barrier && (o.barrier.type === 'uo' || o.barrier.type === 'ui');
        for (let k = 0; k < m; k++) {
          if (h) { const vp = Math.max(v, 0), z1 = sg * zv[k], z2 = sg * (h.rho * zv[k] + Math.sqrt(1 - h.rho * h.rho) * zs[k]); S *= Math.exp((o.r - o.q - 0.5 * vp) * dt + Math.sqrt(vp * dt) * z2); v += h.kappa * (h.theta - vp) * dt + h.sigma * Math.sqrt(vp * dt) * z1; }
          else S *= Math.exp((o.r - o.q - 0.5 * o.vol * o.vol) * dt + o.vol * Math.sqrt(dt) * sg * zs[k]);
          A += S; if (H && ((up && S >= H) || (!up && S <= H))) hit = true;
        }
        const x = pay(S, A / m, hit); pair += x / 2;
      }
      sum += pair; sum2 += pair * pair;
    }
    const k = n / 2, mean = sum / k, se = Math.sqrt(Math.max(0, sum2 / k - mean * mean) / k);
    return { pv: df * mean, se: df * se, paths: n };
  }

  // ---------- Hull-White one-factor trinomial tree (Hull & White 1994), fitted to a discount curve ----------
  // returns a tree object; price(cfAt, exercise) helpers are built by the callers (callable bonds, Bermudan swaptions)
  function hwTree(curve, T, a, sigma, n) {
    n = n || Math.max(60, Math.min(400, Math.round(T * 50)));
    const dt = T / n, dx = sigma * Math.sqrt(3 * dt), jmax = Math.max(1, Math.ceil(0.1835 / (a * dt))), M = -a * dt;
    const pr = (j) => { // [pu, pm, pd, shift] with branching type
      const x = j * M; if (j >= jmax) return [7 / 6 + (x * x + 3 * x) / 2, -1 / 3 - x * x - 2 * x, 1 / 6 + (x * x + x) / 2, -1];
      if (j <= -jmax) return [1 / 6 + (x * x - x) / 2, -1 / 3 - x * x + 2 * x, 7 / 6 + (x * x - 3 * x) / 2, 1];
      return [1 / 6 + (x * x + x) / 2, 2 / 3 - x * x, 1 / 6 + (x * x - x) / 2, 0];
    };
    const P = Array.from({ length: 2 * jmax + 1 }, (_, k) => pr(k - jmax));
    const alpha = new Float64Array(n); let Qd = new Map([[0, 1]]); const width = [];
    for (let i = 0; i < n; i++) {
      const w = Math.min(i, jmax); width.push(w);
      let s = 0; for (let j = -w; j <= w; j++) s += (Qd.get(j) || 0) * Math.exp(-j * dx * dt);
      alpha[i] = (Math.log(s) - Math.log(curve.df((i + 1) * dt))) / dt;
      const nq = new Map();
      for (let j = -w; j <= w; j++) { const q = Qd.get(j) || 0; if (!q) continue; const [pu, pm, pd, sh] = P[j + jmax], dd = Math.exp(-(alpha[i] + j * dx) * dt), c = j + sh;
        [[c + 1, pu], [c, pm], [c - 1, pd]].forEach(([k, p]) => nq.set(k, (nq.get(k) || 0) + q * p * dd)); }
      Qd = nq;
    }
    width.push(Math.min(n, jmax));
    // backward induction: vals at step i+1 (array over j in [-w, w]) -> step i, with optional spread
    function back(i, next, spread) {
      const w = width[i], w1 = width[i + 1], out = new Float64Array(2 * w + 1);
      for (let j = -w; j <= w; j++) { const [pu, pm, pd, sh] = P[j + jmax], c = j + sh, g = (k) => next[Math.max(-w1, Math.min(w1, k)) + w1];
        out[j + w] = Math.exp(-(alpha[i] + j * dx + (spread || 0)) * dt) * (pu * g(c + 1) + pm * g(c) + pd * g(c - 1)); }
      return out;
    }
    return { n, dt, dx, jmax, alpha, width, back, rate: (i, j) => alpha[i] + j * dx };
  }
  // bond price on the tree at every node of step i (pays cashflows [{t, cf}] after step i): used for exercise values
  function hwCallable(curve, o) {
    // o: { T, cfs: [{t, cf}], calls: [{t, px}] (holder pays px to call, issuer option), puts: [{t, px}], a, sigma, spread }
    const tr = hwTree(curve, o.T, o.a, o.sigma, o.n); const n = tr.n, dt = tr.dt;
    const at = (t) => Math.min(n, Math.max(0, Math.round(t / dt)));
    const cfBy = new Map(); o.cfs.forEach((c) => { const k = at(c.t); cfBy.set(k, (cfBy.get(k) || 0) + c.cf); });
    const callBy = new Map((o.calls || []).map((c) => [at(c.t), c.px])), putBy = new Map((o.puts || []).map((c) => [at(c.t), c.px]));
    let v = new Float64Array(2 * tr.width[n] + 1).fill(cfBy.get(n) || 0), vs = new Float64Array(v); // vs: straight bond
    for (let i = n - 1; i >= 0; i--) {
      v = tr.back(i, v, o.spread); vs = tr.back(i, vs, o.spread);
      const c = cfBy.get(i) || 0, cp = callBy.get(i), pp = putBy.get(i);
      for (let k = 0; k < v.length; k++) { let x = v[k]; if (i > 0) { if (cp != null) x = Math.min(x, cp); if (pp != null) x = Math.max(x, pp); } v[k] = x + (i > 0 ? c : 0); vs[k] += i > 0 ? c : 0; }
    }
    return { pv: v[0], straight: vs[0], tree: tr };
  }
  // Bermudan swaption: right to enter a swap (fixed K, freq) ending at Tend on each exercise time
  function hwBermudan(curve, o) {
    // o: { ex: [t...], Tend, K, freq, payer, a, sigma }
    const T = o.Tend, tr = hwTree(curve, T, o.a, o.sigma, o.n), n = tr.n, dt = tr.dt, at = (t) => Math.min(n, Math.max(0, Math.round(t / dt)));
    const sch = schedule(Math.min(...o.ex), T, o.freq), cpn = new Map(); sch.forEach((p) => { const k = at(p.t2); cpn.set(k, (cpn.get(k) || 0) + o.K * p.tau); });
    const exs = new Set(o.ex.map(at)); let B = new Float64Array(2 * tr.width[n] + 1).fill(1 + (cpn.get(n) || 0)), V = new Float64Array(B.length);
    for (let i = n - 1; i >= 0; i--) {
      B = tr.back(i, B); V = tr.back(i, V);
      if (exs.has(i)) for (let k = 0; k < V.length; k++) V[k] = Math.max(V[k], o.payer ? 1 - B[k] : B[k] - 1);
      const c = cpn.get(i) || 0; if (c) for (let k = 0; k < B.length; k++) B[k] += c;
    }
    return { pv: V[0] };
  }

  // ---------- ISDA standard CDS model (simplified: quarterly premium, accrual on default, piecewise-flat hazard) ----------
  // survival Q(t) from hazards [{t, h}] (piecewise constant up to each t)
  const surv = (hz, t) => { let lg = 0, t0 = 0; for (const x of hz) { const e = Math.min(t, x.t); if (e > t0) lg -= x.h * (e - t0); t0 = x.t; if (t <= x.t) return Math.exp(lg); } const last = hz[hz.length - 1]; return Math.exp(lg - last.h * (t - t0)); };
  function cdsLegs(curve, hz, T, R, cpn) {
    const sch = schedule(0, T, 4); let rpv = 0, prot = 0;
    sch.forEach((p) => { const q1 = surv(hz, p.t1), q2 = surv(hz, p.t2), df = curve.df(p.t2);
      rpv += p.tau * df * q2 + p.tau / 2 * df * (q1 - q2);  // premium + accrual on default
      const k = 6; for (let j = 0; j < k; j++) { const a = p.t1 + p.tau * j / k, b = p.t1 + p.tau * (j + 1) / k; prot += (1 - R) * curve.df((a + b) / 2) * (surv(hz, a) - surv(hz, b)); } });
    return { rpv01: rpv, prot, par: prot / rpv, upfront: prot - (cpn || 0) * rpv };
  }
  // bootstrap hazards so each quoted par spread prices to zero; quotes [{t, s}] in decimals
  function cdsBootstrap(curve, quotes, R) {
    const hz = []; quotes.slice().sort((a, b) => a.t - b.t).forEach((qt) => {
      const h = solve((x) => { const tmp = hz.concat([{ t: qt.t, h: x }]); const l = cdsLegs(curve, tmp, qt.t, R); return l.prot - qt.s * l.rpv01; }, 1e-6, 3);
      hz.push({ t: qt.t, h: isN(h) ? h : (hz.length ? hz[hz.length - 1].h : qt.s / (1 - R)) });
    });
    return hz;
  }
  // Gaussian copula, large homogeneous pool: E[min(L, K)] for pool default probability p, recovery R, correlation rho
  function lhpEL(p, R, rho, K) {
    if (p <= 0) return 0; const c = ninv(Math.min(p, 1 - 1e-12)), sr = Math.sqrt(rho), s1 = Math.sqrt(1 - rho); let acc = 0, w = 0;
    for (let i = -80; i <= 80; i++) { const z = i / 10, wt = npdf(z); const L = (1 - R) * ncdf((c - sr * z) / s1); acc += wt * Math.min(L, K); w += wt; }
    return acc / w;
  }
  // tranche [A, D] with base correlations rhoA, rhoD: par spread and upfront for a running coupon, over the index hazard curve
  function tranche(curve, hz, T, R, A, D, rhoA, rhoD, cpn) {
    const sch = schedule(0, T, 4); let prot = 0, rpv = 0, prev = 0;
    const EL = (t, K, rho) => K <= 0 ? 0 : lhpEL(1 - surv(hz, t), R, rho, K);
    sch.forEach((p) => { const el = (EL(p.t2, D, rhoD) - EL(p.t2, A, rhoA)) / (D - A); const df = curve.df(p.t2); prot += (el - prev) * df; rpv += p.tau * df * (1 - (el + prev) / 2); prev = el; });
    return { par: prot / rpv, upfront: prot - cpn * rpv, rpv01: rpv, el: prev };
  }

  // ---------- convertible bond: Tsiveriotis-Fernandes binomial tree (equity part at r, cash part at r + credit spread) ----------
  // o: { S, vol, r, q, cs, T, face, cpn (annual), freq, cr (conversion ratio), callPx, callFrom, trigger (soft call, x conv. price), putPx, putAt, dil }
  function convertible(o, n = 300) {
    const dt = o.T / n, u = Math.exp(o.vol * Math.sqrt(dt)), d = 1 / u, p = (Math.exp((o.r - o.q) * dt) - d) / (u - d);
    if (!(p > 0 && p < 1)) return null;
    const cr = o.cr * (1 - (o.dil || 0)), cpnAt = new Map(); schedule(0, o.T, o.freq || 2).forEach((x) => { const k = Math.round(x.t2 / dt); cpnAt.set(k, (cpnAt.get(k) || 0) + o.face * o.cpn * x.tau); });
    let V = new Float64Array(n + 1), B = new Float64Array(n + 1);  // total value, cash-only part
    for (let j = 0; j <= n; j++) { const S = o.S * Math.pow(u, 2 * j - n), conv = cr * S, red = o.face + (cpnAt.get(n) || 0); if (conv > red) { V[j] = conv; B[j] = 0; } else { V[j] = red; B[j] = red; } }
    for (let i = n - 1; i >= 0; i--) {
      const t = i * dt, c = i > 0 ? (cpnAt.get(i) || 0) : 0;
      for (let j = 0; j <= i; j++) {
        const S = o.S * Math.pow(u, 2 * j - i), cb = Math.exp(-(o.r + o.cs) * dt) * (p * B[j + 1] + (1 - p) * B[j]), eq = Math.exp(-o.r * dt) * (p * (V[j + 1] - B[j + 1]) + (1 - p) * (V[j] - B[j]));
        let v = cb + eq + c, b = cb + c; const conv = cr * S;
        if (o.putPx && t >= (o.putAt || 0) - 1e-9 && i > 0 && v < o.putPx) { v = o.putPx; b = o.putPx; }
        const callable = o.callPx && t >= (o.callFrom || 0) - 1e-9 && i > 0 && (!o.trigger || conv >= o.trigger * o.face);
        if (callable && v > Math.max(o.callPx, conv)) { v = Math.max(o.callPx, conv); b = conv >= o.callPx ? 0 : o.callPx; }
        if (conv > v) { v = conv; b = 0; }
        V[j] = v; B[j] = b;
      }
    }
    return { pv: V[0], cash: B[0] };
  }

  // ---------- mortgage / ABS pool cash flows (YT / VAC) ----------
  // o: { bal, wac, net, wam (months), cpr | psa, cdr, sev, lag }
  function poolFlows(o) {
    const out = []; let bal = o.bal; const r = o.wac / 12; let wal = 0, tot = 0, dfl = [];
    for (let m = 1; m <= o.wam && bal > 1e-6; m++) {
      const rem = o.wam - m + 1, sched = r > 0 ? bal * r / (1 - Math.pow(1 + r, -rem)) : bal / rem, int = bal * r, prin = Math.min(bal, sched - int);
      const cpr = o.psa != null ? Math.min(0.06 * m / 30, 0.06) * o.psa / 100 : o.cpr, smm = 1 - Math.pow(1 - cpr, 1 / 12), mdr = 1 - Math.pow(1 - (o.cdr || 0), 1 / 12);
      const def = (bal - prin) * mdr, pre = (bal - prin - def) * smm, loss = def * (o.sev || 0), rec = def - loss;
      const netInt = bal * o.net / 12, pr = prin + pre + rec;
      out.push({ m, bal, sched: prin, prepay: pre, def, loss, rec, int: netInt, cf: netInt + pr, cpr });
      wal += m / 12 * pr; tot += pr; bal = bal - prin - pre - def;
    }
    return { flows: out, wal: tot > 0 ? wal / tot : null };
  }

  return { surv, cdsLegs, cdsBootstrap, lhpEL, tranche, convertible, poolFlows, crr, heston, mc, hwTree, hwCallable, hwBermudan, DAY, Y, isN, npdf, ncdf, ninv, brent, solve, Curve, schedule, black, bachelier, sabr, lnToNormal, bs, bsIV };
})();
