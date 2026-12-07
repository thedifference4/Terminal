// Pricing functions built on window.Q (src/qlib.js):
//   DERIVATIVES › ICVS  curve builder and curve-source settings (the curves every other function discounts on)
//   DERIVATIVES › SWPM  swaps, caps/floors and European swaptions (Black, Bachelier, SABR)
//   FIXED INCOME › YAS  adds G-, I-, Z-spread and par-par asset-swap spread to the bond calculator (window.PRC.yasSpreads)
// Curves come only from data already on the page:
//   TRY-TLREF  overnight path implied by T-bills and the bond curve (ois_path, bill richness removed), then the fitted
//              government curve plus a constant spread beyond the last modelled MPC
//   TRY-GOVT   Nelson-Siegel fit of CBRT bond prices (fi_curves), annual compounding, used as zero rates
//   USD-SOFR   Fed funds front month, the SOFR 3M futures strip (no convexity adjustment), then UST par yields + spread
//   USD-UST    US Treasury par yields used as zero rates (CNBC / Cboe)
(function () {
  const Q = window.Q, isN = Q.isN, DAY = Q.DAY;
  const LC = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? LC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PCT = (v, d) => isN(v) ? N(v * 100, d == null ? 3 : d) + '%' : '—';
  const BP = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 1) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const today = () => { const t = new Date(); return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); };
  const yf = (ms, t0) => (ms - t0) / DAY / 365;
  const ISO = (ms) => new Date(ms).toISOString().slice(0, 10);
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.setAttribute(k, v); }); (kids || []).forEach((c) => e.appendChild(c)); return e; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };

  // ---------- curve builders ----------
  const S = { interp: 'loglinear' };
  function govt() {
    const c = rows('fi_curves').filter((r) => r.curve === 'Today' && isN(r.tenor) && isN(r.yield)).sort((a, b) => a.tenor - b.tenor); if (!c.length) return null;
    const ins = c.filter((r) => [0.25, 0.5, 1, 2, 3, 5, 7, 10].some((t) => Math.abs(r.tenor - t) < 0.01)).map((r) => ({ type: 'NS fit', label: N(r.tenor, 2) + 'Y', t: r.tenor, quote: r.yield, unit: '% ann. comp.', src: 'Nelson-Siegel fit of CBRT bond prices' }));
    const bonds = rows('fi_bonds').map((b) => ({ type: b.type === 'Bill' ? 'T-bill' : 'Bond', label: b.isin, t: b.years, quote: b.ytm, unit: '% ann. comp.', src: 'CBRT indicative price ' + b.date }));
    return Q.Curve('TRY-GOVT', c.map((r) => ({ t: r.tenor, df: Math.pow(1 + r.yield / 100, -r.tenor) })), { interp: S.interp, meta: { ccy: 'TRY', asof: (rows('fi_bonds')[0] || {}).date, ins: ins.concat(bonds), daycount: 'ACT/365, annual compounding', use: 'G-spread; long end of TRY-TLREF' } });
  }
  function tryOis() {
    const o = rows('ois_path')[0], n = o && o.now; if (!n) return null;
    const t0 = n.t0, b = (n.basis_bp || 0) / 100, cc = (onPct) => 365 * Math.log(1 + onPct / 100 / 365);
    const ins = [{ type: 'O/N fixing', label: 'TLREF', t: 0, quote: n.tlref, unit: '% simple O/N', src: 'BIST TLREF ' + (n.date || '') }];
    let t = 0, lg = 0, r = cc(n.tlref); const nodes = [];
    n.meets.forEach((m) => { const tm = yf(Date.parse(m.date + 'T00:00:00Z'), t0); if (tm <= t) return; lg -= r * (tm - t); nodes.push({ t: tm, df: Math.exp(lg) }); t = tm; const on = m.on - b; r = cc(on);
      ins.push({ type: 'MPC step', label: m.date, t: tm, quote: on, unit: '% O/N after the meeting', src: m.src === 'bills' ? 'T-bills (richness removed)' : 'bond curve' }); });
    const tl = t + 0.25; lg -= r * 0.25; nodes.push({ t: tl, df: Math.exp(lg) });
    const g = govt();
    if (g) { const s = -lg / tl - g.zero(tl); [3, 4, 5, 7, 10].filter((x) => x > tl).forEach((x) => { nodes.push({ t: x, df: Math.exp(-(g.zero(x) + s) * x) }); ins.push({ type: 'Govt + spread', label: x + 'Y', t: x, quote: (Math.exp(g.zero(x) + s) - 1) * 100, unit: '% ann. comp.', src: 'TRY-GOVT + ' + N(s * 1e4, 0) + ' bp (joins the MPC path)' }); }); }
    return Q.Curve('TRY-TLREF', nodes, { interp: S.interp, meta: { ccy: 'TRY', asof: n.date, ins, daycount: 'ACT/365, daily-compounded O/N', use: 'discounting and projection for TRY (TLREF OIS-equivalent)' } });
  }
  const imm = (y, m) => { const d = new Date(Date.UTC(y, m, 1)); const w = d.getUTCDay(); return Date.UTC(y, m, 1 + ((3 - w + 7) % 7) + 14); };  // 3rd Wednesday
  function ustPar() { return rows('ust').filter((r) => isN(r.yrs) && isN(r.yield)).sort((a, b) => a.yrs - b.yrs); }
  function usdUst() {
    const u = ustPar(); if (!u.length) return null;
    return Q.Curve('USD-UST', u.map((r) => ({ t: r.yrs, df: Math.pow(1 + r.yield / 200, -2 * r.yrs) })), { interp: S.interp, meta: { ccy: 'USD', ins: u.map((r) => ({ type: 'UST par', label: r.tenor, t: r.yrs, quote: r.yield, unit: '% s.a. (par, used as zero)', src: r.src || '' })), daycount: 'ACT/365, semi-annual', use: 'G-spread for USD bonds; long end of USD-SOFR' } });
  }
  function usdSofr() {
    const w = rows('wirp'); const t0 = today(); if (!w.length) return null;
    const ff = w.filter((x) => x.kind === 'Fed funds (1M)').sort((a, b) => a.date < b.date ? -1 : 1)[0];
    const sr = w.filter((x) => x.kind === 'SOFR (3M)' && isN(x.rate)).sort((a, b) => a.date < b.date ? -1 : 1);
    if (!ff && !sr.length) return null;
    const ins = []; const nodes = []; let t = 0, lg = 0;
    const r0 = ff ? ff.rate : sr[0].rate; ins.push({ type: 'FF future', label: ff ? ff.symbol : '—', t: 0, quote: r0, unit: '% (month average)', src: 'CME 30-day Fed funds' });
    sr.forEach((x) => { const y = +x.date.slice(0, 4), m = +x.date.slice(5, 7) - 1; const s = yf(imm(y, m), t0), e = yf(imm(y + (m + 3 >= 12 ? 1 : 0), (m + 3) % 12), t0); if (e <= 0) return;
      const ss = Math.max(s, 0); if (ss > t) { lg -= Math.log(1 + r0 / 100 / 365) * 365 * (ss - t) * (t === 0 ? 1 : 1); nodes.push({ t: ss, df: Math.exp(lg) }); t = ss; }
      if (e <= t) return; const c = Math.log(1 + x.rate / 100 * (e - s)) / (e - s); lg -= c * (e - t); nodes.push({ t: e, df: Math.exp(lg) }); t = e;
      ins.push({ type: 'SOFR future', label: x.symbol, t: e, quote: x.rate, unit: '% 3M compounded', src: 'CME 3M SOFR, ' + ISO(imm(y, m)) + ' → ' + ISO(imm(y + (m + 3 >= 12 ? 1 : 0), (m + 3) % 12)) }); });
    const u = usdUst();
    if (u && t > 0) { const s = -lg / t - u.zero(t); ustPar().filter((r) => r.yrs > t + 0.25).forEach((r) => { nodes.push({ t: r.yrs, df: Math.exp(-(u.zero(r.yrs) + s) * r.yrs) }); ins.push({ type: 'UST + spread', label: r.tenor, t: r.yrs, quote: r.yield, unit: '% UST par', src: 'UST ' + (s >= 0 ? '+' : '') + N(s * 1e4, 0) + ' bp (joins the futures strip); no SOFR swap quotes in the free sources' }); }); }
    return Q.Curve('USD-SOFR', nodes, { interp: S.interp, meta: { ccy: 'USD', asof: ISO(t0), ins, daycount: 'ACT/360 money market → ACT/365 here', use: 'discounting and projection for USD (SOFR OIS); futures not convexity-adjusted' } });
  }
  const BUILD = { 'TRY-TLREF': tryOis, 'TRY-GOVT': govt, 'USD-SOFR': usdSofr, 'USD-UST': usdUst };
  const LABEL = { 'TRY-TLREF': 'TRY TLREF OIS-equivalent (bills + bonds)', 'TRY-GOVT': 'TRY government zero (Nelson-Siegel)', 'USD-SOFR': 'USD SOFR (futures + UST)', 'USD-UST': 'USD Treasury (par as zero)' };
  const curve = (k) => { try { return BUILD[k] ? BUILD[k]() : null; } catch (e) { console.warn('curve', k, e); return null; } };

  // ---------- FIXED INCOME › YAS: spreads for the selected bond ----------
  // fl: [{t: ms, cf}] per 100 nominal, t0 settlement (ms), y annual-compounded yield (decimal), dirty price per 100
  window.PRC = {
    curve, LABEL,
    yasSpreads(fl, t0, y, dirty) {
      const ois = curve('TRY-TLREF'), g = curve('TRY-GOVT'); if (!fl || !fl.length) return [];
      const T = yf(fl[fl.length - 1].t, t0), cf = fl.map((f) => ({ t: yf(f.t, t0), cf: f.cf }));
      const out = [];
      if (g) { const gp = Math.exp(g.zero(T)) - 1; out.push(['G-spread (govt curve)', BP((y - gp) * 1e4) + ' bp']); }
      if (ois) {
        const sw = ois.par(T, 1); out.push(['I-spread (TLREF swap)', isN(sw) ? BP((y - sw) * 1e4) + ' bp' : '—']);
        const pv = (s) => cf.reduce((a, p) => a + p.cf * ois.df(p.t) * Math.exp(-s * p.t), 0) - dirty;
        const z = Q.solve(pv, -0.5, 0.5); out.push(['Z-spread (TLREF, cont.)', isN(z) ? BP(z * 1e4) + ' bp' : '—']);
        const pc = cf.reduce((a, p) => a + p.cf * ois.df(p.t), 0), ann = Q.schedule(0, T, 1).reduce((a, p) => a + p.tau * ois.df(p.t2), 0);
        out.push(['ASW par-par (TLREF)', ann > 0 ? BP((pc - dirty) / 100 / ann * 1e4) + ' bp' : '—']);
      }
      return out;
    },
  };

  // ---------- DERIVATIVES › ICVS ----------
  const IC = { k: 'TRY-TLREF', view: 'zero' };
  const TEN = [['1M', 1 / 12], ['3M', 0.25], ['6M', 0.5], ['1Y', 1], ['2Y', 2], ['3Y', 3], ['5Y', 5], ['7Y', 7], ['10Y', 10]];
  dash.draw('icvs-ctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1';
    const s1 = el('select', { id: 'icvs-curve' }); Object.keys(BUILD).forEach((k) => s1.appendChild(el('option', { value: k, text: LABEL[k] })));
    const s2 = el('select', { id: 'icvs-interp' }); [['loglinear', 'Log-linear DF (flat forwards)'], ['linearzero', 'Linear zero rates']].forEach(([v, t]) => s2.appendChild(el('option', { value: v, text: t })));
    const s3 = el('select', { id: 'icvs-view' }); [['zero', 'Zero rate'], ['fwd', '3M forward'], ['df', 'Discount factor']].forEach(([v, t]) => s3.appendChild(el('option', { value: v, text: t })));
    box.append(el('label', { text: 'Curve' }, [s1]), el('label', { text: 'Interpolation' }, [s2]), el('label', { text: 'Chart' }, [s3]));
    s1.addEventListener('change', () => { IC.k = s1.value; redrawIC(); }); s2.addEventListener('change', () => { S.interp = s2.value; redrawIC(); redrawSW(); }); s3.addEventListener('change', () => { IC.view = s3.value; redrawIC(); });
  });
  const redrawIC = () => ['icvs-chart', 'icvs-ins', 'icvs-tbl', 'icvs-src'].forEach((n) => dash.draw(n));
  dash.draw('icvs-chart', (el2) => {
    const c = curve(IC.k); if (!c) { el2.innerHTML = '<div class="tt-empty">No data for this curve yet.</div>'; return; }
    const tmax = Math.min(10, Math.max(2, c.nodes[c.nodes.length - 1].t)); const xs = d3.range(0.02, tmax + 1e-9, tmax / 120);
    const f = IC.view === 'df' ? (t) => c.df(t) : IC.view === 'fwd' ? (t) => c.fwd(t, t + 0.25) * 100 : (t) => c.zeroA(t) * 100;
    const ser = [{ name: (IC.view === 'df' ? 'Discount factor' : IC.view === 'fwd' ? '3M simple forward, %' : 'Zero rate, % annual comp.') + ' · ' + c.name, color: '#ffa028', width: 2, values: xs.map((t) => ({ x: t, y: f(t) })) }];
    if (IC.view !== 'df') ser.push({ name: 'Nodes', color: '#3cc8f0', dots: true, width: 0, values: c.nodes.filter((p) => p.t > 0 && p.t <= tmax).map((p) => ({ x: p.t, y: f(p.t) })) });
    TT.xy(el2, ser, { height: 260, xFmt: (v) => v < 1 ? Math.round(v * 12) + 'M' : N(v, 0) + 'Y', yFmt: (v) => IC.view === 'df' ? N(v, 2) : N(v, 1) + '%', tipX: (v) => N(v, 2) + 'Y', tipY: (v) => IC.view === 'df' ? N(v, 5) : N(v, 3) + '%' });
  });
  dash.draw('icvs-tbl', (tb) => {
    tb.replaceChildren(); const c = curve(IC.k); if (!c) return;
    TEN.forEach(([l, t]) => { const tr = tb.insertRow(); cell(tr, l, 'hi'); cell(tr, N(c.df(t), 6), 'r'); cell(tr, PCT(c.zeroA(t)), 'r'); cell(tr, PCT(c.zero(t)), 'r mu'); cell(tr, PCT(c.fwd(t, t + 0.25)), 'r'); cell(tr, t >= 1 ? PCT(c.par(t, 1)) : '—', 'r yl'); });
  });
  dash.draw('icvs-ins', (tb) => {
    tb.replaceChildren(); const c = curve(IC.k); if (!c) return;
    // the MPC path is listed in full on Money Markets › PPK; here it collapses to one summary row with a link
    const ins = c.meta.ins || [], mpc = ins.filter((x) => x.type === 'MPC step');
    if (mpc.length > 2) { const tr = tb.insertRow(); cell(tr, 'MPC path', 'mu'); const td = cell(tr, mpc.length + ' meetings to ' + mpc[mpc.length - 1].label, 'hi'); cell(tr, N(mpc[mpc.length - 1].t, 2) + 'Y', 'r mu');
      cell(tr, N(mpc[0].quote, 2) + ' → ' + N(mpc[mpc.length - 1].quote, 2), 'r'); cell(tr, '% O/N', 'mu'); const s2 = tr.insertCell(); const a2 = document.createElement('a'); a2.href = '#'; a2.dataset.gofn = 'mm/PPK'; a2.textContent = 'full path: Money Markets › PPK'; s2.appendChild(a2); }
    ins.filter((x) => !(mpc.length > 2 && x.type === 'MPC step')).forEach((x) => { const tr = tb.insertRow(); cell(tr, x.type, 'mu'); cell(tr, x.label, 'hi'); cell(tr, isN(x.t) ? N(x.t, 2) + 'Y' : '—', 'r mu'); cell(tr, isN(x.quote) ? N(x.quote, 3) : '—', 'r'); cell(tr, x.unit || '', 'mu'); cell(tr, x.src || '', 'mu').style.fontSize = '10px'; });
  });
  dash.draw('icvs-src', (tb) => {
    tb.replaceChildren();
    Object.keys(BUILD).forEach((k) => { const c = curve(k); const tr = tb.insertRow(); cell(tr, k, 'hi'); cell(tr, c ? c.meta.ccy : '—'); cell(tr, c ? (c.meta.ins || []).length + ' inputs' : 'no data', 'r');
      cell(tr, S.interp === 'loglinear' ? 'log-linear DF' : 'linear zero', 'mu'); cell(tr, c ? c.meta.daycount : '—', 'mu'); cell(tr, c ? c.meta.use : '—', 'mu'); });
  });

  // ---------- DERIVATIVES › SWPM ----------
  const SW = { disc: 'TRY-TLREF', proj: 'TRY-TLREF', N: 10e6, start: 0, ten: 2, freq: 1, side: 'pay', K: '', cK: '', ctype: 'cap', cmodel: 'black', cvol: '', cten: 2, sExp: 1, sTen: 2, sK: '', sType: 'payer', smodel: 'black', svol: '', beta: 0.5, rho: -0.3, nu: 0.4 };
  const redrawSW = () => ['swpm-ctl', 'swpm-out', 'swpm-cf', 'swpm-cap', 'swpm-capt', 'swpm-swo', 'swpm-smile'].forEach((n) => dash.draw(n));
  const num = (v, d) => { const x = parseFloat(String(v).replace(',', '.')); return isN(x) ? x : d; };
  function field(lbl, key, opts) {
    let inp;
    if (opts && opts.choices) { inp = el('select'); opts.choices.forEach(([v, t]) => inp.appendChild(el('option', { value: v, text: t }))); inp.value = SW[key]; }
    else { inp = el('input', { type: 'text', value: SW[key], placeholder: (opts && opts.ph) || '' }); }
    inp.addEventListener('change', () => { SW[key] = inp.tagName === 'SELECT' ? inp.value : inp.value; ['swpm-out', 'swpm-cf', 'swpm-cap', 'swpm-capt', 'swpm-swo', 'swpm-smile'].forEach((n) => dash.draw(n)); });
    return el('label', { text: lbl }, [inp]);
  }
  const curves = Object.keys(BUILD).map((k) => [k, LABEL[k]]);
  dash.draw('swpm-ctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1';
    box.append(field('Discount curve', 'disc', { choices: curves }), field('Projection curve', 'proj', { choices: curves }), field('Notional', 'N'), field('Forward start (years)', 'start'),
      field('Tenor (years)', 'ten'), field('Fixed payments / year', 'freq', { choices: [['1', 'Annual'], ['2', 'Semi-annual'], ['4', 'Quarterly']] }), field('Side', 'side', { choices: [['pay', 'Pay fixed'], ['rec', 'Receive fixed']] }), field('Fixed rate % (blank = par)', 'K', { ph: 'par' }));
  });
  function swap() {
    const d = curve(SW.disc), p = curve(SW.proj); if (!d || !p) return null;
    const Nn = num(SW.N, 1e7), ts = Math.max(0, num(SW.start, 0)), te = ts + Math.max(0.25, num(SW.ten, 2)), fq = +SW.freq || 1;
    const fx = Q.schedule(ts, te, fq), fl = Q.schedule(ts, te, 4);
    const ann = fx.reduce((a, q) => a + q.tau * d.df(q.t2), 0);
    const flPV = fl.reduce((a, q) => a + p.fwd(q.t1, q.t2) * q.tau * d.df(q.t2), 0);
    const par = flPV / ann, K = SW.K === '' ? par : num(SW.K, par * 100) / 100, sg = SW.side === 'pay' ? 1 : -1;
    const npv = sg * Nn * (flPV - K * ann);
    const bump = (c, b) => c.shift(b);
    const d2 = bump(d, 1), p2 = bump(p, 1), ann2 = fx.reduce((a, q) => a + q.tau * d2.df(q.t2), 0), fl2 = fl.reduce((a, q) => a + p2.fwd(q.t1, q.t2) * q.tau * d2.df(q.t2), 0);
    const dv01 = sg * Nn * (fl2 - K * ann2) - npv;
    return { d, p, Nn, ts, te, fx, fl, ann, flPV, par, K, sg, npv, dv01 };
  }
  const kvGrid = (box, items) => box.replaceChildren(...items.map(([a, b, t]) => el('div', {}, [el('div', { cls: 'l', text: a }), el('div', { cls: 'v' + (t > 0 ? ' up' : t < 0 ? ' dn' : ''), text: b })])));
  dash.draw('swpm-out', (box) => {
    const s = swap(); if (!s) { box.textContent = 'Curves not loaded yet.'; return; }
    kvGrid(box, [['Par fixed rate', PCT(s.par)], ['NPV (' + s.d.meta.ccy + ')', N(s.npv, 0), s.npv], ['DV01 (+1 bp, cont. zero)', N(s.dv01, 0), s.dv01], ['Annuity (PV of 1 on the fixed leg)', N(s.ann, 4)],
      ['Fixed leg PV', N(s.K * s.ann * s.Nn, 0)], ['Float leg PV', N(s.flPV * s.Nn, 0)], ['Fixed rate used', PCT(s.K)], ['Discount / projection', s.d.name + ' / ' + s.p.name]]);
  });
  dash.draw('swpm-cf', (tb) => {
    tb.replaceChildren(); const s = swap(); if (!s) return;
    const ts = new Set(s.fx.map((q) => q.t2.toFixed(4)).concat(s.fl.map((q) => q.t2.toFixed(4)))); const t0 = today();
    [...ts].map(Number).sort((a, b) => a - b).forEach((t) => {
      const fq = s.fx.find((q) => Math.abs(q.t2 - t) < 1e-6), lq = s.fl.find((q) => Math.abs(q.t2 - t) < 1e-6);
      const fixed = fq ? -s.sg * s.K * fq.tau * s.Nn : 0, flt = lq ? s.sg * s.p.fwd(lq.t1, lq.t2) * lq.tau * s.Nn : 0, df = s.d.df(t);
      const tr = tb.insertRow(); cell(tr, ISO(t0 + t * 365 * DAY), 'hi'); cell(tr, N(t, 3), 'r mu'); cell(tr, lq ? PCT(s.p.fwd(lq.t1, lq.t2)) : '—', 'r'); cell(tr, fq ? N(fixed, 0) : '—', 'r'); cell(tr, lq ? N(flt, 0) : '—', 'r'); cell(tr, N(df, 5), 'r mu'); cell(tr, N((fixed + flt) * df, 0), 'r yl');
    });
  });
  // caps and floors on the projection curve's 3M forwards, discounted on the discount curve
  function capfloor() {
    const d = curve(SW.disc), p = curve(SW.proj); if (!d || !p) return null;
    const Nn = num(SW.N, 1e7), te = Math.max(0.5, num(SW.cten, 2)), sch = Q.schedule(0, te, 4).slice(1);  // first caplet is already fixed
    const ann = sch.reduce((a, q) => a + q.tau * d.df(q.t2), 0), atm = sch.reduce((a, q) => a + p.fwd(q.t1, q.t2) * q.tau * d.df(q.t2), 0) / ann;
    const K = SW.cK === '' ? atm : num(SW.cK, atm * 100) / 100, call = SW.ctype === 'cap', nrm = SW.cmodel === 'bachelier';
    const vol = SW.cvol === '' ? (nrm ? 0.01 * Math.max(1, atm * 100 / 4) : 0.25) : num(SW.cvol, 25) / (nrm ? 1e4 : 100);
    const lets = sch.map((q) => { const F = p.fwd(q.t1, q.t2), r = nrm ? Q.bachelier(F, K, q.t1, vol, call, d.df(q.t2)) : Q.black(F, K, q.t1, vol, call, d.df(q.t2)); return Object.assign({}, q, { F, pv: r ? r.pv * q.tau * Nn : null, vega: r ? r.vega * q.tau * Nn : null }); });
    const pv = lets.reduce((a, x) => a + (x.pv || 0), 0), vega = lets.reduce((a, x) => a + (x.vega || 0), 0);
    return { d, p, Nn, K, atm, vol, nrm, lets, pv, vega, ann, call };
  }
  dash.draw('swpm-capctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1';
    box.append(field('Type', 'ctype', { choices: [['cap', 'Cap'], ['floor', 'Floor']] }), field('Maturity (years)', 'cten'), field('Strike % (blank = ATM)', 'cK', { ph: 'ATM' }),
      field('Model', 'cmodel', { choices: [['black', 'Black (lognormal)'], ['bachelier', 'Bachelier (normal)']] }), field('Vol: % lognormal or bp normal', 'cvol', { ph: 'auto' }));
  });
  dash.draw('swpm-cap', (box) => {
    const c = capfloor(); if (!c) { box.textContent = 'Curves not loaded yet.'; return; }
    kvGrid(box, [['Premium (' + c.d.meta.ccy + ')', N(c.pv, 0)], ['Premium, % of notional', PCT(c.pv / c.Nn)], ['Running, bp a year', N(c.pv / c.Nn / c.ann * 1e4, 1)], ['ATM strike (cap rate)', PCT(c.atm)],
      ['Strike used', PCT(c.K)], ['Vol used', c.nrm ? N(c.vol * 1e4, 0) + ' bp normal' : N(c.vol * 100, 1) + '% lognormal'], ['Vega per 1 vol pt', N(c.vega * (c.nrm ? 1e-4 : 0.01), 0)], ['Caplets', String(c.lets.length)]]);
  });
  dash.draw('swpm-capt', (tb) => {
    tb.replaceChildren(); const c = capfloor(); if (!c) return; const t0 = today();
    c.lets.forEach((x) => { const tr = tb.insertRow(); cell(tr, ISO(t0 + x.t1 * 365 * DAY) + ' → ' + ISO(t0 + x.t2 * 365 * DAY), 'hi'); cell(tr, PCT(x.F), 'r'); cell(tr, N(c.d.df(x.t2), 5), 'r mu'); cell(tr, N(x.pv, 0), 'r yl'); });
  });
  // European swaptions: forward swap rate and annuity from the curves; Black, Bachelier or SABR
  function swaption() {
    const d = curve(SW.disc), p = curve(SW.proj); if (!d || !p) return null;
    const Nn = num(SW.N, 1e7), Te = Math.max(0.05, num(SW.sExp, 1)), ten = Math.max(0.5, num(SW.sTen, 2)), fq = +SW.freq || 1;
    const fx = Q.schedule(Te, Te + ten, fq), fl = Q.schedule(Te, Te + ten, 4);
    const ann = fx.reduce((a, q) => a + q.tau * d.df(q.t2), 0), F = fl.reduce((a, q) => a + p.fwd(q.t1, q.t2) * q.tau * d.df(q.t2), 0) / ann;
    const K = SW.sK === '' ? F : num(SW.sK, F * 100) / 100, call = SW.sType === 'payer', m = SW.smodel;
    const volIn = SW.svol === '' ? (m === 'bachelier' ? 0.01 * Math.max(1, F * 100 / 4) : 0.25) : num(SW.svol, 25) / (m === 'bachelier' ? 1e4 : 100);
    let vol = volIn, alpha = null;
    if (m === 'sabr') { // calibrate alpha so the SABR ATM vol equals the input lognormal vol
      const b = num(SW.beta, 0.5), r = num(SW.rho, -0.3), n = num(SW.nu, 0.4);
      alpha = Q.solve((a) => Q.sabr(F, F, Te, a, b, r, n) - volIn, 1e-4, 5); vol = alpha ? Q.sabr(F, K, Te, alpha, b, r, n) : null;
    }
    const res = m === 'bachelier' ? Q.bachelier(F, K, Te, vol, call, ann) : Q.black(F, K, Te, vol, call, ann);
    const nv = res && m !== 'bachelier' ? Q.solve((s) => Q.bachelier(F, K, Te, s, call, ann).pv - res.pv, 1e-6, 0.5) : vol;
    return { d, p, Nn, Te, ten, F, K, ann, vol, volIn, alpha, res, nv, call, m };
  }
  dash.draw('swpm-swoctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1';
    box.append(field('Type', 'sType', { choices: [['payer', 'Payer'], ['receiver', 'Receiver']] }), field('Expiry (years)', 'sExp'), field('Underlying tenor (years)', 'sTen'), field('Strike % (blank = ATM)', 'sK', { ph: 'ATM' }),
      field('Model', 'smodel', { choices: [['black', 'Black (lognormal)'], ['bachelier', 'Bachelier (normal)'], ['sabr', 'SABR (Hagan)']] }), field('Vol: % lognormal or bp normal (SABR: ATM %)', 'svol', { ph: 'auto' }),
      field('SABR β', 'beta'), field('SABR ρ', 'rho'), field('SABR ν (vol of vol)', 'nu'));
  });
  dash.draw('swpm-swo', (box) => {
    const s = swaption(); if (!s || !s.res) { box.textContent = s ? 'Check the inputs (vol and strike must be positive for Black/SABR).' : 'Curves not loaded yet.'; return; }
    kvGrid(box, [['Premium (' + s.d.meta.ccy + ')', N(s.res.pv * s.Nn, 0)], ['Premium, bp of notional', N(s.res.pv * 1e4, 1)], ['Forward swap rate', PCT(s.F)], ['Strike', PCT(s.K)],
      ['Annuity', N(s.ann, 4)], ['Vol used', s.m === 'bachelier' ? N(s.vol * 1e4, 0) + ' bp normal' : N(s.vol * 100, 2) + '% lognormal'], ['Equivalent normal vol', isN(s.nv) ? N(s.nv * 1e4, 0) + ' bp' : '—'],
      ['Delta (per 1 of notional)', N(s.res.delta, 3)], ['Vega per 1 vol pt', N(s.res.vega * (s.m === 'bachelier' ? 1e-4 : 0.01) * s.Nn, 0)], ['SABR α (calibrated)', s.alpha ? N(s.alpha, 4) : '—']]);
  });
  dash.draw('swpm-smile', (el2) => {
    const s = swaption(); if (!s || !(s.F > 0)) { el2.innerHTML = '<div class="tt-empty">Smile needs a positive forward rate.</div>'; return; }
    const b = num(SW.beta, 0.5), r = num(SW.rho, -0.3), n = num(SW.nu, 0.4);
    const a = s.alpha || Q.solve((x) => Q.sabr(s.F, s.F, s.Te, x, b, r, n) - (s.m === 'bachelier' ? 0.25 : s.volIn), 1e-4, 5); if (!a) return;
    const ks = d3.range(-0.4, 0.4001, 0.02).map((m) => s.F * (1 + m)).filter((k) => k > 0);
    TT.xy(el2, [{ name: 'SABR lognormal vol, %', color: '#ffa028', width: 2, values: ks.map((k) => ({ x: k * 100, y: Q.sabr(s.F, k, s.Te, a, b, r, n) * 100 })) },
      { name: 'ATM forward', color: '#3cc8f0', dots: true, width: 0, values: [{ x: s.F * 100, y: Q.sabr(s.F, s.F, s.Te, a, b, r, n) * 100 }] }],
    { height: 220, xFit: true, xFmt: (v) => N(v, 1) + '%', yFmt: (v) => N(v, 0) + '%', tipX: (v) => 'strike ' + N(v, 2) + '%', tipY: (v) => N(v, 2) + '%' });
  });
})();
