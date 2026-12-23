// Fixed Income › YAS 4: did bonds that looked cheap against the fitted curve go on to earn more than the curve?
// Every weekday of the price history: gap of each fixed-coupon bond to that day's Nelson-Siegel fit (the page's "vs curve"), bought at the next
// session's price and held h sessions. Gain = the bond's return minus the return of the same cash flows priced on the fitted curve of both days,
// so moves of the curve itself drop out. Bonds that end with under half a year to run are left out: a small price error is a large yield there.
(function () {
  const DAY = 864e5, isN = (v) => typeof v === 'number' && isFinite(v), pT = (s) => Date.parse(s + 'T00:00:00Z');
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''], minus: '−' }), N = (v, d) => isN(v) ? L.format(',.' + d + 'f')(v) : '—';
  const SN = (v, d) => { if (!isN(v)) return '—'; const t = N(Math.abs(v), d); return (+t.replace(/,/g, '') === 0 ? '' : v > 0 ? '+' : '−') + t; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const st = { h: 20 }, BK = [['cheap20', 'Cheap by 20 bp or more', (r) => r >= 20], ['cheap10', 'Cheap by 10–20 bp', (r) => r >= 10 && r < 20], ['mid', 'Within 10 bp', (r) => r > -10 && r < 10], ['rich10', 'Rich by 10–20 bp', (r) => r <= -10 && r > -20], ['rich20', 'Rich by 20 bp or more', (r) => r <= -20]];
  let memo = null;
  function panel() {
    const B = rows('bonds'), key = [B.length, rows('bills').length, rows('coupons1').length, rows('coupons2').length].join('|'); if (memo && memo.key === key) return memo; const FI = window.FI; if (!FI || B.length < 60) return null;
    const wk = (r) => { const d = new Date(pT(r.tarih)).getUTCDay(); return d && d !== 6; }, srt = (a) => a.filter((r) => /^\d{4}-/.test(String(r.tarih)) && wk(r)).sort((a2, b) => a2.tarih < b.tarih ? -1 : 1), cp = {};
    ['coupons1', 'coupons2'].forEach((id) => { const l = rows(id).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop(); if (l) Object.keys(l).forEach((k) => { if (k !== 'tarih' && isN(l[k])) cp[k.replace(/_ORAN$/, '')] = l[k]; }); });
    const bills = srt(rows('bills')); let bi = -1;
    const D = srt(B).map((r) => {
      const t0 = pT(r.tarih), p = {}, pts = []; Object.keys(r).forEach((k) => { if (k === 'tarih' || !isN(r[k]) || cp[k] == null) return; const fl = FI.flows(k, cp[k], t0), y = FI.ytm(r[k], fl, t0); if (!isN(y)) return; p[k] = { P: r[k], fl, t: (FI.mat(k) - t0) / DAY / 365, y: y * 100 }; pts.push({ t: p[k].t, y: p[k].y }); });
      while (bi + 1 < bills.length && bills[bi + 1].tarih <= r.tarih) bi++; const b = bills[bi]; if (b) Object.keys(b).forEach((k) => { if (!/^TRB/.test(k) || !isN(b[k])) return; const t = (FI.mat(k) - pT(b.tarih)) / DAY / 365; if (t > 7 / 365) pts.push({ t, y: (Math.pow(100 / b[k], 1 / t) - 1) * 100 }); });
      const f = FI.nsFit(pts); if (f) Object.values(p).forEach((x) => { x.res = (x.y - f.y(x.t)) * 100; x.C = FI.pv(f.y(x.t) / 100, x.fl, t0); }); return { d: r.tarih, t0, p, f }; });
    return (memo = { key, D, by: {} });
  }
  window.TTpanel = panel;
  function test(h) {
    const M = panel(); if (!M) return null; if (M.by[h]) return M.by[h]; const D = M.D, C = [];
    for (let i = 0; i + 1 + h < D.length; i++) { const s = D[i], a = D[i + 1], b = D[i + 1 + h]; Object.keys(s.p).forEach((k) => { const q = s.p[k], x = a.p[k], z = b.p[k]; if (!x || !z || z.t < 0.5 || !isN(q.res) || !isN(x.C) || !isN(z.C)) return; const c = d3.sum(x.fl.filter((f) => f.t <= b.t0), (f) => f.cf); C.push({ i, r: q.res, g: ((z.P + c) / x.P - (z.C + c) / x.C) * 100, e: z.res }); }); }
    const out = BK.map(([id, name, f]) => { const g = C.filter((c) => f(c.r)); return { id, name, n: g.length, win: g.length ? d3.mean(g, (c) => c.g > 0 ? 1 : 0) * 100 : null, g: d3.mean(g, (c) => c.g), from: d3.mean(g, (c) => c.r), to: d3.mean(g, (c) => c.e) }; });
    return (M.by[h] = { rows: out, n: C.length, from: D[0].d, to: D[D.length - 1].d, periods: Math.floor((D.length - 1) / (h + 1)), h });
  }
  window.TTrctest = (rc) => { const t = test(20); if (!t || !isN(rc)) return null; const b = t.rows.find((x, i) => BK[i][2](rc)); return b && b.n >= 30 ? b : null; };
  dash.draw('rc-ctl', (el) => { el.replaceChildren(...[[10, '2 weeks'], [20, '4 weeks'], [40, '8 weeks']].map(([h, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(st.h === h)); b.onclick = () => { st.h = h; ['rc-ctl', 'rc-sum', 'rc-tbl'].forEach((n) => dash.draw(n)); }; return b; })); });
  dash.draw('rc-sum', (el) => { const t = test(st.h); if (!t) { el.textContent = 'Not enough price history yet.'; return; } const c = t.rows[0], r = t.rows[4]; if (c.n < 30 || r.n < 30) { el.textContent = 'Too few bonds have been 20 bp or more away from the curve to judge.'; return; }
    const W = c.win >= 60 && c.g > 0 && r.g < 0, big = Math.abs(c.g) >= 0.25, b = document.createElement('b'); b.style.color = '#ffd23c'; b.textContent = W ? (big ? 'Yes. ' : 'Yes, but by very little. ') : 'Not reliably. ';
    el.replaceChildren(b, 'Bonds at least 20 bp cheap beat the curve in ' + N(c.win, 0) + '% of cases, by ' + SN(c.g, 2) + '% of price on average; bonds at least 20 bp rich did so in ' + N(r.win, 0) + '% (' + SN(r.g, 2) + '%).' + (W && !big ? ' That is little next to the cost of buying and selling: use it to choose between two similar bonds, not as a reason to trade.' : '')); });
  dash.draw('rc-tbl', (tb) => { tb.replaceChildren(); const t = test(st.h); if (!t) return; t.rows.forEach((r) => { const tr = tb.insertRow(); cell(tr, r.name, 'hi'); cell(tr, N(r.n, 0), 'r mu'); cell(tr, isN(r.win) ? N(r.win, 0) + '%' : '—', 'r'); const g = cell(tr, isN(r.g) ? SN(r.g, 2) + '%' : '—', 'r'); if (Math.abs(r.g) >= 0.005) g.classList.add(r.g > 0 ? 'up' : 'dn'); cell(tr, r.n ? SN(r.from, 0) + ' → ' + SN(r.to, 0) : '—', 'r mu'); }); const n = document.querySelector('[data-rc-n]'); if (n) n.textContent = N(t.n, 0) + ' cases since ' + TT.dt(t.from) + ', but they overlap: only about ' + t.periods + ' separate periods, so read the numbers as a tendency.'; });
})();
