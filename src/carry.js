// Fixed Income › YAS 5–6: what each TRY government bond earns over a holding period if the curve does not move (carry + roll-down),
// against rolling overnight money at TLREF, and how far its yield may rise before that advantage is gone.
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''], minus: '−' });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const SN = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d) : '—';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const DAY = 864e5, st = { h: 91, cash: 'path' };
  const HZ = [[30, '1 month'], [91, '3 months'], [182, '6 months'], [365, '12 months']];
  const CASH = [['path', 'TLREF, market-priced path'], ['flat', 'TLREF stays where it is'], ['survey', 'TLREF falls to the CBRT survey’s 12-month policy rate']];

  // growth of 1 lira rolled overnight, from today to t years
  function cashFn(kind) {
    const tl = rows('rates').filter((r) => isN(r.tlref)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop(); if (!tl) return null;
    const cc = (r) => 365 * Math.log(1 + r / 100 / 365);
    if (kind === 'path') { const c = window.PRC && window.PRC.curve('TRY-TLREF'); return c ? { g: (t) => 1 / c.df(t), tl: tl.tlref } : null; }
    if (kind === 'survey') { const p = rows('pka').filter((r) => isN(r.ppk_12a)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop(); if (!p) return null;
      return { g: (t) => { let s = 0; const n = Math.max(1, Math.round(t * 365)); for (let i = 0; i < n; i++) s += cc(tl.tlref + (p.ppk_12a - tl.tlref) * Math.min(1, i / 365)) / 365; return Math.exp(s); }, tl: tl.tlref, end: p.ppk_12a }; }
    return { g: (t) => Math.exp(cc(tl.tlref) * t), tl: tl.tlref };
  }
  function calc(h, kind) {
    const FI = window.FI, B = rows('fi_bonds'), cash = cashFn(kind); if (!FI || !B.length || !cash) return null;
    const cv = rows('fi_curves').filter((c) => c.curve === 'Today').sort((a, b) => a.tenor - b.tenor); if (cv.length < 4) return null;
    const at = (t) => { if (t <= cv[0].tenor) return cv[0].yield; for (let i = 1; i < cv.length; i++) if (t <= cv[i].tenor) { const a = cv[i - 1], b = cv[i]; return a.yield + (b.yield - a.yield) * (t - a.tenor) / (b.tenor - a.tenor); } return cv[cv.length - 1].yield; };
    const T = h / 365, G = cash.g(T), hist = {}; rows('fi_bhist').forEach((r) => { (hist[r.isin] = hist[r.isin] || []).push(r); });
    const out = B.map((b) => {
      const t0 = Date.parse(b.date + 'T00:00:00Z'), t1 = t0 + h * DAY, fl = FI.flows(b.isin, b.coupon ? b.coupon / 2 : 0, t0);
      const later = fl.filter((f) => f.t > t1); if (!later.length || b.years - T < 0.08) return null;   // matures inside the horizon
      const y0 = FI.ytm(b.price, fl, t0); if (!isN(y0)) return null;
      // coupons received on the way are put into the same overnight money the bond is compared with
      const cpn = fl.filter((f) => f.t <= t1).reduce((s, f) => s + f.cf * G / cash.g((f.t - t0) / DAY / 365), 0);
      const ret = (y) => ((FI.pv(y, later, t1) + cpn) / b.price - 1) * 100;
      const roll = (at(b.years - T) - at(b.years)) / 100, carry = ret(y0), total = ret(y0 + roll), c = (G - 1) * 100;
      const need = b.price * G - cpn, yb = FI.ytm(need, later, t1); // yield at the horizon that makes the bond equal to cash
      const s = (hist[b.isin] || []).slice().sort((a, x) => a.date < x.date ? -1 : 1).slice(-125), ch = []; for (let i = 1; i < s.length; i++) if (Math.abs(s[i].y - s[i - 1].y) < 3) ch.push((s[i].y - s[i - 1].y) * 100);
      const usual = ch.length >= 40 ? d3.deviation(ch) * Math.sqrt(h * 5 / 7) : null, be = isN(yb) ? (yb - y0 - roll) * 1e4 : null; // measured from the yield an unchanged curve gives at the horizon, so its sign always agrees with `ex`
      return { isin: b.isin, maturity: b.maturity, years: b.years, y: y0 * 100, carry, roll: total - carry, total, cash: c, ex: total - c, left: b.years - T, be, yb: isN(yb) ? yb * 100 : null, usual };
    }).filter(Boolean).sort((a, b) => a.years - b.years);
    return { rows: out, cash: (G - 1) * 100, ann: (Math.pow(G, 1 / T) - 1) * 100, on: 365 * (Math.pow(G, 1 / h) - 1) * 100, tl: cash.tl };
  }
  const NAMES = ['cy-tbl', 'cy-sum', 'cy-ch', 'cy-ctl'];
  const redraw = () => NAMES.forEach((n) => dash.draw(n));
  dash.draw('cy-ctl', (el) => { el.replaceChildren(); const seg = (list, k) => { const s = document.createElement('div'); s.className = 'seg'; s.style.cssText = 'display:inline-flex;flex-wrap:wrap;margin:0 8px 4px 0'; list.forEach(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(st[k] === v)); b.onclick = () => { st[k] = v; redraw(); }; s.appendChild(b); }); el.appendChild(s); }; seg(HZ, 'h'); seg(CASH, 'cash'); });
  dash.draw('cy-tbl', (tb) => { tb.replaceChildren(); const R = calc(st.h, st.cash); if (!R) { const c = tb.insertRow().insertCell(); c.colSpan = 11; c.className = 'mu'; c.textContent = 'Prices or the TLREF curve are not loaded yet.'; return; }
    R.rows.forEach((r) => { const tr = tb.insertRow(), tone = (td, v) => { if (isN(v) && Math.abs(v) >= 0.005) td.classList.add(v > 0 ? 'up' : 'dn'); };
      cell(tr, r.isin, 'hi'); cell(tr, N(r.years, 1), 'r'); cell(tr, N(r.total) + '%', 'r yl'); tone(cell(tr, SN(r.ex), 'r'), r.ex); tone(cell(tr, SN(r.be, 0), 'r'), r.be);
      cell(tr, isN(r.usual) ? '±' + N(r.usual, 0) : '—', 'r mu'); cell(tr, N(r.y) + '%', 'r'); cell(tr, N(r.carry) + '%', 'r'); cell(tr, SN(r.roll) + '%', 'r mu'); cell(tr, N(r.yb) + '%', 'r mu'); cell(tr, TT.dt(r.maturity), 'mu'); }); });
  dash.draw('cy-sum', (el) => { const R = calc(st.h, st.cash); if (!R || !R.rows.length) { el.textContent = ''; return; }
    const lab = HZ.find((x) => x[0] === st.h)[1], win = R.rows.filter((r) => r.ex > 0), best = R.rows.slice().sort((a, b) => b.ex - a.ex)[0], far = R.rows[R.rows.length - 1];
    el.textContent = 'Overnight money earns ' + N(R.cash) + '% in ' + lab + ' (average TLREF ' + N(R.on, 1) + '%, now ' + N(R.tl, 1) + '%). If the yield curve stays as it is, ' + (win.length === 0 ? 'no bond beats that' : win.length === R.rows.length ? 'every bond beats that' : win.length + ' of ' + R.rows.length + ' bonds beat that') + '; '
      + (best.ex > 0 ? 'the best, ' : 'the closest, ') + best.isin + ' (' + N(best.years, 1) + ' years), earns ' + N(best.total) + '%. The longest bond (' + N(far.years, 1) + ' years) ' + (far.be >= 0 ? 'still matches cash if yields rise ' + N(far.be, 0) + ' bp' : 'needs yields to fall ' + N(-far.be, 0) + ' bp just to match cash') + (isN(far.usual) ? '; its usual move over that time is ±' + N(far.usual, 0) + ' bp.' : '.'); });
  dash.draw('cy-ch', (el) => { const R = calc(st.h, st.cash); if (!R || !R.rows.length) { el.replaceChildren(); return; } if (!R.rows.some((r) => r.left >= 0.5)) return; const X = [0, Math.ceil(R.rows[R.rows.length - 1].years)];
    const p = (f) => R.rows.filter((r) => r.left >= 0.5).map((r) => ({ x: r.years, y: f(r) }));
    TT.xy(el, [{ name: 'Yield change that equals cash, bp', color: '#ffa028', width: 1.8, dots: true, values: p((r) => r.be).filter((v) => isN(v.y)) }, { name: 'Usual move, up', color: '#8a8a8a', width: 1, dash: true, values: p((r) => r.usual).filter((v) => isN(v.y)) }, { name: 'Usual move, down', color: '#8a8a8a', width: 1, dash: true, values: p((r) => isN(r.usual) ? -r.usual : null).filter((v) => isN(v.y)) }, { name: 'No change', color: '#4a4a4a', width: 1, values: X.map((x) => ({ x, y: 0 })) }],
      { height: 260, xFmt: (v) => N(v, 0) + 'Y', yFmt: (v) => N(v, 0), tipX: (v) => N(v, 1) + ' years', tipY: (v) => SN(v, 0) + ' bp' }); });
  window.TTcarry = calc;
})();
