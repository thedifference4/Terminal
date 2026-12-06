// DERIVATIVES › CDSW (ISDA-style CDS pricing and index tranches) and OVCV (convertible bonds);
// FIXED INCOME › BVAL (evaluated prices for TRY bonds) and YT (mortgage / ABS pool cash flows, prepayment and default).
(function () {
  const Q = window.Q, isN = Q.isN;
  const LC = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? LC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.setAttribute(k, v); }); (kids || []).forEach((c) => e.appendChild(c)); return e; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const num = (v, d) => { const x = parseFloat(String(v).replace(',', '.')); return isN(x) ? x : d; };
  const kvGrid = (box, items) => box.replaceChildren(...items.map(([a, b, t]) => el('div', {}, [el('div', { cls: 'l', text: a }), el('div', { cls: 'v' + (t > 0 ? ' up' : t < 0 ? ' dn' : ''), text: b })])));
  const curveFor = (k) => window.PRC && window.PRC.curve(k);
  const curveOpts = () => Object.keys(window.PRC.LABEL).map((k) => [k, window.PRC.LABEL[k]]);
  // generic form builder bound to a state object; `on` lists the draws to refresh
  function form(box, st, defs, on) {
    if (box.dataset.built) return; box.dataset.built = '1';
    defs.forEach(([lbl, key, ch, ph]) => { let inp; if (ch) { inp = el('select'); (typeof ch === 'function' ? ch() : ch).forEach(([v, t]) => inp.appendChild(el('option', { value: v, text: t }))); } else inp = el('input', { type: 'text', placeholder: ph || '' });
      inp.value = st[key] == null ? '' : st[key]; inp.dataset.k = key;
      inp.addEventListener('change', () => { st[key] = inp.value; if (st.onChange) st.onChange(key, box); on.forEach((n) => dash.draw(n)); });
      box.appendChild(el('label', { text: lbl }, [inp])); });
  }

  // ---------- CDSW ----------
  const CD = { ref: 'Türkiye', curve: 'USD-SOFR', R: 40, T: 5, cpn: 100, N: 10e6, s1: '', s3: '', s5: '', s7: '', s10: '' };
  const cdsRows = () => rows('cds').filter((r) => isN(r.cds5y)).sort((a, b) => a.country < b.country ? -1 : 1);
  const s5Of = () => { const r = cdsRows().find((x) => x.country === CD.ref || (CD.ref === 'Türkiye' && /T(ü|u)rk/.test(x.country))); return r ? r.cds5y : 250; };
  function cds() {
    const c = curveFor(CD.curve); if (!c) return null; const R = num(CD.R, 40) / 100;
    const s5 = num(CD.s5, s5Of()); const q = [[1, CD.s1], [3, CD.s3], [5, s5], [7, CD.s7], [10, CD.s10]].filter(([, v]) => v !== '' && isN(num(v, NaN))).map(([t, v]) => ({ t, s: num(v, s5) / 1e4 }));
    const hz = Q.cdsBootstrap(c, q.length ? q : [{ t: 5, s: s5 / 1e4 }], R), T = num(CD.T, 5), cp = num(CD.cpn, 100) / 1e4, Nn = num(CD.N, 1e7);
    const L = Q.cdsLegs(c, hz, T, R, cp), up = Q.cdsLegs(c, Q.cdsBootstrap(c, (q.length ? q : [{ t: 5, s: s5 / 1e4 }]).map((x) => ({ t: x.t, s: x.s + 1e-4 })), R), T, R, cp);
    return { c, hz, R, T, cp, Nn, L, cs01: (up.upfront - L.upfront) * Nn, s5, q };
  }
  dash.draw('cdsw-ctl', (box) => form(box, CD, [['Reference entity', 'ref', () => [['Türkiye', 'Türkiye (sovereign)']].concat(cdsRows().filter((r) => !/T(ü|u)rk/.test(r.country)).map((r) => [r.country, r.country + ' · ' + N(r.cds5y, 0) + ' bp'])).concat([['Custom', 'Custom']])],
    ['Discount curve', 'curve', curveOpts], ['Recovery %', 'R'], ['Maturity (years)', 'T'], ['Standard coupon (bp)', 'cpn', [['100', '100 bp'], ['500', '500 bp'], ['25', '25 bp']]], ['Notional', 'N'],
    ['1Y spread (bp)', 's1', null, 'flat'], ['3Y spread (bp)', 's3', null, 'flat'], ['5Y spread (bp)', 's5', null, 'from data'], ['7Y spread (bp)', 's7', null, 'flat'], ['10Y spread (bp)', 's10', null, 'flat']], ['cdsw-out', 'cdsw-hz', 'cdsw-chart']));
  dash.draw('cdsw-out', (box) => {
    const r = cds(); if (!r) { box.textContent = 'Curve not loaded yet.'; return; }
    kvGrid(box, [['Par spread', N(r.L.par * 1e4, 1) + ' bp'], ['Upfront (points)', N(r.L.upfront * 100, 3), -r.L.upfront], ['Upfront cash', N(r.L.upfront * r.Nn, 0)], ['Clean price', N(100 - r.L.upfront * 100, 3)],
      ['Risky PV01 (RPV01)', N(r.L.rpv01, 4)], ['CS01 (+1 bp all spreads)', N(r.cs01, 0)], ['Default probability to maturity', N((1 - Q.surv(r.hz, r.T)) * 100, 2) + '%'], ['5Y spread used', N(r.s5, 1) + ' bp']]);
  });
  dash.draw('cdsw-hz', (tb) => {
    tb.replaceChildren(); const r = cds(); if (!r) return;
    [1, 2, 3, 5, 7, 10].forEach((t) => { const tr = tb.insertRow(); const h = r.hz.find((x) => t <= x.t + 1e-9) || r.hz[r.hz.length - 1]; cell(tr, t + 'Y', 'hi'); cell(tr, N(Q.surv(r.hz, t) * 100, 2) + '%', 'r'); cell(tr, N((1 - Q.surv(r.hz, t)) * 100, 2) + '%', 'r yl'); cell(tr, N(h.h * 1e4, 1) + ' bp', 'r mu'); cell(tr, N(Q.cdsLegs(r.c, r.hz, t, r.R).par * 1e4, 1) + ' bp', 'r'); });
  });
  dash.draw('cdsw-chart', (el2) => {
    const r = cds(); if (!r) return; const xs = d3.range(0, 10.01, 0.25);
    TT.xy(el2, [{ name: 'Survival probability, %', color: '#2ee66b', width: 2, values: xs.map((t) => ({ x: t, y: Q.surv(r.hz, t) * 100 })) }, { name: 'Cumulative default probability, %', color: '#ff6b6b', width: 2, values: xs.map((t) => ({ x: t, y: (1 - Q.surv(r.hz, t)) * 100 })) }],
      { height: 200, xFmt: (v) => N(v, 0) + 'Y', yFmt: (v) => N(v, 0) + '%', tipX: (v) => N(v, 2) + 'Y', tipY: (v) => N(v, 2) + '%' });
  });
  // index tranches, base correlation
  const TR = { idx: 60, T: 5, R: 40, curve: 'USD-SOFR', det: '3,7,15,100', bc: '25,35,45,60', eqc: 500 };
  dash.draw('cdsw-tctl', (box) => form(box, TR, [['Index spread (bp)', 'idx'], ['Maturity (years)', 'T'], ['Recovery %', 'R'], ['Discount curve', 'curve', curveOpts], ['Detachments % (comma)', 'det'], ['Base correlations % (comma)', 'bc'], ['Equity running coupon (bp)', 'eqc']], ['cdsw-tr']));
  dash.draw('cdsw-tr', (tb) => {
    tb.replaceChildren(); const c = curveFor(TR.curve); if (!c) return; const R = num(TR.R, 40) / 100, T = num(TR.T, 5);
    const hz = Q.cdsBootstrap(c, [{ t: T, s: num(TR.idx, 60) / 1e4 }], R);
    const det = String(TR.det).split(',').map((x) => num(x, NaN) / 100).filter(isN), bc = String(TR.bc).split(',').map((x) => num(x, NaN) / 100).filter(isN);
    let a = 0, ra = 0;
    det.forEach((d, i) => { const rd = Math.min(0.99, Math.max(0.001, bc[i] != null ? bc[i] : bc[bc.length - 1] || 0.3)); const eq = a === 0, cpn = eq ? num(TR.eqc, 500) / 1e4 : 0;
      const t = Q.tranche(c, hz, T, R, a, d, ra || rd, rd, cpn); const tr = tb.insertRow();
      cell(tr, N(a * 100, 0) + '–' + N(d * 100, 0) + '%', 'hi'); cell(tr, N(rd * 100, 0) + '%', 'r mu'); cell(tr, N(t.el * 100, 2) + '%', 'r'); cell(tr, eq ? N(t.upfront * 100, 2) + ' pts + ' + N(cpn * 1e4, 0) + ' bp' : N(t.par * 1e4, 1) + ' bp', 'r yl');
      a = d; ra = rd; });
  });

  // ---------- OVCV ----------
  const CV = { S: 100, vol: 30, curve: 'USD-SOFR', cs: 300, q: 1, T: 5, face: 100, cpn: 2, freq: 2, cr: 0.8, callPx: '', callFrom: 3, trigger: 130, putPx: '', putAt: 3, dil: 0 };
  dash.draw('ovcv-ctl', (box) => form(box, CV, [['Stock price', 'S'], ['Equity vol %', 'vol'], ['Rate curve', 'curve', curveOpts], ['Credit spread (bp)', 'cs'], ['Dividend yield %', 'q'], ['Maturity (years)', 'T'], ['Face', 'face'], ['Coupon % (annual)', 'cpn'],
    ['Coupons / year', 'freq', [['1', '1'], ['2', '2'], ['4', '4']]], ['Conversion ratio (shares per bond)', 'cr'], ['Call price (blank = none)', 'callPx', null, 'none'], ['Callable from (years)', 'callFrom'], ['Soft-call trigger, % of face in parity', 'trigger'],
    ['Put price (blank = none)', 'putPx', null, 'none'], ['Put date (years)', 'putAt'], ['Dilution %', 'dil']], ['ovcv-out', 'ovcv-chart']));
  const cvIn = (over) => { const c = curveFor(CV.curve), T = num(CV.T, 5); const r = c ? c.zero(T) : 0.04;
    return Object.assign({ S: num(CV.S, 100), vol: num(CV.vol, 30) / 100, r, q: num(CV.q, 0) / 100, cs: num(CV.cs, 300) / 1e4, T, face: num(CV.face, 100), cpn: num(CV.cpn, 0) / 100, freq: +CV.freq || 2, cr: num(CV.cr, 1),
      callPx: CV.callPx === '' ? null : num(CV.callPx, null), callFrom: num(CV.callFrom, 0), trigger: num(CV.trigger, 0) / 100, putPx: CV.putPx === '' ? null : num(CV.putPx, null), putAt: num(CV.putAt, 0), dil: num(CV.dil, 0) / 100 }, over || {}); };
  dash.draw('ovcv-out', (box) => {
    const o = cvIn(), v = Q.convertible(o); if (!v) { box.textContent = 'Check the inputs.'; return; }
    const floor = Q.convertible(Object.assign({}, o, { cr: 0 })).pv, parity = o.cr * (1 - o.dil) * o.S, h = o.S * 0.01;
    const up = Q.convertible(cvIn({ S: o.S + h })).pv, dn = Q.convertible(cvIn({ S: o.S - h })).pv, vg = Q.convertible(cvIn({ vol: o.vol + 0.01 })).pv, c10 = Q.convertible(cvIn({ cs: o.cs + 0.001 })).pv;
    kvGrid(box, [['Fair value', N(v.pv, 3)], ['Bond floor', N(floor, 3)], ['Parity (conversion value)', N(parity, 3)], ['Conversion premium', N((v.pv / parity - 1) * 100, 1) + '%'], ['Premium over floor', N((v.pv / floor - 1) * 100, 1) + '%'],
      ['Delta (per share, ratio-adj.)', N((up - dn) / (2 * h) / Math.max(o.cr, 1e-9), 3)], ['Gamma', N((up - 2 * v.pv + dn) / (h * h), 5)], ['Vega (1 vol pt)', N(vg - v.pv, 3)], ['Credit +10 bp', N(c10 - v.pv, 3)], ['Rate used', N(o.r * 100, 3) + '%']]);
  });
  dash.draw('ovcv-chart', (el2) => {
    const o = cvIn(), xs = d3.range(0.3, 2.01, 0.05).map((m) => o.S * m), floor = Q.convertible(Object.assign({}, o, { cr: 0 })).pv;
    TT.xy(el2, [{ name: 'Convertible value', color: '#ffa028', width: 2, values: xs.map((S) => ({ x: S, y: (Q.convertible(cvIn({ S }), 150) || {}).pv })).filter((p) => isN(p.y)) },
      { name: 'Parity', color: '#3cc8f0', dash: true, width: 1.2, values: xs.map((S) => ({ x: S, y: o.cr * (1 - o.dil) * S })) }, { name: 'Bond floor', color: '#8a8a8a', dash: true, width: 1.2, values: xs.map((S) => ({ x: S, y: floor })) }],
    { height: 230, xFit: true, xFmt: (v) => N(v, 0), yFmt: (v) => N(v, 0), tipX: (v) => 'stock ' + N(v, 2), tipY: (v) => N(v, 2) });
  });

  // ---------- YT / VAC ----------
  const YT = { bal: 100e6, wac: 6.5, net: 6.0, wam: 348, model: 'psa', speed: 150, cdr: 0.5, sev: 35, px: 98, curve: 'USD-SOFR' };
  dash.draw('yt-ctl', (box) => form(box, YT, [['Pool balance', 'bal'], ['WAC % (gross)', 'wac'], ['Net coupon % (pass-through)', 'net'], ['WAM (months)', 'wam'], ['Prepayment model', 'model', [['psa', 'PSA %'], ['cpr', 'CPR %']]], ['Prepayment speed', 'speed'],
    ['Default rate CDR %', 'cdr'], ['Loss severity %', 'sev'], ['Price (per 100)', 'px'], ['Spread curve', 'curve', curveOpts]], ['yt-out', 'yt-chart', 'yt-scn', 'yt-tbl']));
  const pool = (speed) => { const s = speed == null ? num(YT.speed, 100) : speed; return Q.poolFlows({ bal: 100, wac: num(YT.wac, 6.5) / 100, net: num(YT.net, 6) / 100, wam: Math.round(num(YT.wam, 360)), psa: YT.model === 'psa' ? s : null, cpr: YT.model === 'cpr' ? s / 100 : null, cdr: num(YT.cdr, 0) / 100, sev: num(YT.sev, 0) / 100 }); };
  // monthly-compounded yield for a price; bond-equivalent (semi-annual) shown
  const yieldOf = (f, px) => { const y = Q.solve((r) => f.flows.reduce((a, x) => a + x.cf / Math.pow(1 + r / 12, x.m), 0) - px, -0.5, 2); return isN(y) ? 2 * (Math.pow(1 + y / 12, 6) - 1) : null; };
  const priceOf = (f, beq) => { const r = 12 * (Math.pow(1 + beq / 2, 1 / 6) - 1); return f.flows.reduce((a, x) => a + x.cf / Math.pow(1 + r / 12, x.m), 0); };
  dash.draw('yt-out', (box) => {
    const f = pool(); const px = num(YT.px, 100), y = yieldOf(f, px), c = curveFor(YT.curve);
    const z = c ? Q.solve((s) => f.flows.reduce((a, x) => a + x.cf * c.df(x.m / 12) * Math.exp(-s * x.m / 12), 0) - px, -0.3, 0.3) : null;
    const loss = f.flows.reduce((a, x) => a + x.loss, 0), dur = (() => { if (!isN(y)) return null; const p1 = priceOf(f, y + 0.0001), p0 = priceOf(f, y - 0.0001); return (p0 - p1) / (2 * px * 0.0001); })();
    kvGrid(box, [['Yield (bond-equivalent)', isN(y) ? N(y * 100, 3) + '%' : '—'], ['WAL (years)', N(f.wal, 2)], ['Z-spread vs ' + YT.curve, isN(z) ? N(z * 1e4, 0) + ' bp' : '—'], ['Effective duration (static)', N(dur, 2)],
      ['Cumulative loss, % of pool', N(loss, 2) + '%'], ['Cash flows', f.flows.length + ' months'], ['Pool balance', N(num(YT.bal, 1e8), 0)], ['Model', YT.model === 'psa' ? N(num(YT.speed, 100), 0) + ' PSA' : N(num(YT.speed, 6), 1) + ' CPR']]);
  });
  dash.draw('yt-chart', (el2) => {
    const f = pool(); if (!f.flows.length) return; const yrs = d3.group(f.flows, (x) => Math.ceil(x.m / 12));
    const agg = [...yrs.entries()].map(([y, a]) => ({ y, sched: d3.sum(a, (x) => x.sched), pre: d3.sum(a, (x) => x.prepay), int: d3.sum(a, (x) => x.int), loss: d3.sum(a, (x) => x.loss), bal: a[0].bal }));
    TT.xy(el2, [{ name: 'Balance at start of year, % of pool', color: '#ffa028', width: 2, values: agg.map((a) => ({ x: a.y, y: a.bal })) }, { name: 'Prepayments, % of pool', color: '#3cc8f0', width: 1.6, values: agg.map((a) => ({ x: a.y, y: a.pre })) },
      { name: 'Scheduled principal', color: '#2ee66b', width: 1.6, values: agg.map((a) => ({ x: a.y, y: a.sched })) }, { name: 'Interest', color: '#c792ea', width: 1.6, values: agg.map((a) => ({ x: a.y, y: a.int })) }, { name: 'Losses', color: '#ff6b6b', width: 1.6, values: agg.map((a) => ({ x: a.y, y: a.loss })) }],
    { height: 240, xFmt: (v) => 'Y' + N(v, 0), yFmt: (v) => N(v, 0), tipX: (v) => 'year ' + N(v, 0), tipY: (v) => N(v, 2) });
  });
  dash.draw('yt-scn', (tb) => {
    tb.replaceChildren(); const px = num(YT.px, 100), base = num(YT.speed, 100), mult = [0.25, 0.5, 1, 2, 3, 4];
    mult.forEach((m) => { const sp = base * m, f = pool(sp), y = yieldOf(f, px); const tr = tb.insertRow(); cell(tr, YT.model === 'psa' ? N(sp, 0) + ' PSA' : N(sp, 1) + ' CPR', m === 1 ? 'yl' : 'hi'); cell(tr, N(f.wal, 2), 'r'); cell(tr, isN(y) ? N(y * 100, 3) + '%' : '—', 'r'); cell(tr, N(f.flows.length / 12, 1) + 'Y', 'r mu'); });
  });
  dash.draw('yt-tbl', (tb) => {
    tb.replaceChildren(); const f = pool(), scale = num(YT.bal, 1e8) / 100;
    d3.groups(f.flows, (x) => Math.ceil(x.m / 12)).forEach(([y, a]) => { const tr = tb.insertRow(); cell(tr, 'Year ' + y, 'hi'); cell(tr, N(a[0].bal * scale, 0), 'r mu'); cell(tr, N(d3.sum(a, (x) => x.int) * scale, 0), 'r'); cell(tr, N(d3.sum(a, (x) => x.sched) * scale, 0), 'r');
      cell(tr, N(d3.sum(a, (x) => x.prepay) * scale, 0), 'r'); cell(tr, N(d3.sum(a, (x) => x.loss) * scale, 0), 'r'); cell(tr, N(d3.mean(a, (x) => x.cpr) * 100, 1) + '%', 'r mu'); });
  });

  // ---------- BVAL: evaluated prices for TRY bonds ----------
  dash.calc('bval', { inputs: ['fi_bonds', 'fi_curves'], title: 'bval', fn: (bonds, curves) => {
    const FI = window.FI; if (!FI || !bonds || !bonds.length) return [];
    const fit = (curves || []).filter((c) => c.curve === 'Today').sort((a, b) => a.tenor - b.tenor);
    const fitAt = (t) => { if (!fit.length) return null; let lo = fit[0], hi = fit[fit.length - 1]; for (const c of fit) { if (c.tenor <= t) lo = c; if (c.tenor >= t) { hi = c; break; } } return hi.tenor === lo.tenor ? lo.yield : lo.yield + (hi.yield - lo.yield) * (t - lo.tenor) / (hi.tenor - lo.tenor); };
    const today = Date.now();
    return bonds.map((b) => {
      const t0 = Date.parse(b.date + 'T00:00:00Z'), fl = FI.flows(b.isin, b.coupon ? b.coupon / 2 : 0, t0); if (!fl || !fl.length) return null;
      const px = (y) => isN(y) ? FI.pv(y / 100, fl, t0) : null;
      const fy = fitAt(b.years), curvePx = px(fy);
      const peers = bonds.filter((x) => x.isin !== b.isin && x.type === b.type).sort((x, y) => Math.abs(x.years - b.years) - Math.abs(y.years - b.years)).slice(0, 2);
      let cy = null; if (peers.length === 2) { const [a, c] = peers.sort((x, y) => x.years - y.years); cy = c.years === a.years ? (a.ytm + c.ytm) / 2 : a.ytm + (c.ytm - a.ytm) * (b.years - a.years) / (c.years - a.years); } else if (peers.length) cy = peers[0].ytm;
      if (peers.length && Math.abs(peers[0].years - b.years) > 1.5) cy = null;
      const compPx = px(cy), age = Math.max(0, (today - t0) / 864e5);
      const wq = age <= 1 ? 0.6 : age <= 3 ? 0.45 : 0.25, wc = 0.25, wp = compPx != null ? 1 - wq - wc : 0;
      const val = (wq * b.price + wc * (curvePx != null ? curvePx : b.price) + wp * (compPx != null ? compPx : b.price)) / (wq + wc + wp);
      // disagreement in price terms (bp of price), so a short bill with a small price gap is not penalised for its large yield gap
      const vy = FI.ytm(val, fl, t0), disp = Math.max(Math.abs(b.price - (curvePx != null ? curvePx : b.price)), Math.abs(b.price - (compPx != null ? compPx : b.price))) / b.price * 1e4;
      const score = Math.max(1, Math.min(10, Math.round(10 - disp / 10 - Math.max(0, age - 1) * 0.5)));
      return { isin: b.isin, type: b.type, maturity: b.maturity, years: b.years, quote: b.price, curvePx, compPx, val, vy: vy != null ? vy * 100 : null, disp, score, age, peers: peers.map((p) => p.isin).join(', ') };
    }).filter(Boolean);
  } });
  dash.draw('bval-tbl', (tb) => {
    tb.replaceChildren();
    rows('bval').forEach((r) => { const tr = tb.insertRow(); cell(tr, r.isin, r.type === 'Bill' ? 'cy' : 'hi'); cell(tr, TT.dt(r.maturity), 'mu'); cell(tr, N(r.quote, 3), 'r'); cell(tr, N(r.curvePx, 3), 'r mu'); cell(tr, N(r.compPx, 3), 'r mu');
      cell(tr, N(r.val, 3), 'r yl'); cell(tr, N(r.vy, 2) + '%', 'r'); cell(tr, N(r.disp, 0), 'r mu'); const s = cell(tr, String(r.score), 'r'); s.style.color = r.score >= 8 ? '#2ee66b' : r.score >= 5 ? '#ffd23c' : '#ff6b6b'; cell(tr, r.peers, 'mu').style.fontSize = '10px'; });
  });
})();
