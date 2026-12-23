// DERIVATIVES › OVME (equity / FX option valuation: Black-Scholes, CRR binomial, Heston, Monte Carlo; vanilla, American,
// digital, barrier, Asian) with OVSM scenario grid; DERIVATIVES › SWPM 4 Bermudan swaption on a Hull-White tree;
// FIXED INCOME › OAS1 callable / putable bond OAS on a Hull-White trinomial tree.
(function () {
  const Q = window.Q, isN = Q.isN;
  const LC = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? LC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const meta = (id, k) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = new RegExp('^' + k + ':\\s*([-\\d.]+)\\s*$', 'm').exec(t); return m ? parseFloat(m[1]) : null; };
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.setAttribute(k, v); }); (kids || []).forEach((c) => e.appendChild(c)); return e; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const num = (v, d) => { const x = parseFloat(String(v).replace(',', '.')); return isN(x) ? x : d; };
  const kvGrid = (box, items) => box.replaceChildren(...items.map(([a, b, t]) => el('div', {}, [el('div', { cls: 'l', text: a }), el('div', { cls: 'v' + (t > 0 ? ' up' : t < 0 ? ' dn' : ''), text: b })])));
  const curveFor = (k) => window.PRC && window.PRC.curve(k);
  const tryZero = (T) => { const c = curveFor('TRY-TLREF'); return c ? c.zero(Math.max(T, 1 / 365)) * 100 : 38; };
  const usdZero = (T) => { const c = curveFor('USD-SOFR'); return c ? c.zero(Math.max(T, 1 / 365)) * 100 : 4; };
  const etPx = (s) => { const r = rows('et_tbl').find((x) => x.sym === s); return r ? r.px : null; };
  // default volatility: listed options at the money, the expiry nearest to the chosen one (src/pricing4.js); otherwise the last year's daily closes
  const chVol = (s, T) => { const o = window.TTopt, u = o && o.chains().und[s]; if (!u) return null; const e = u.exps.slice().sort((a, b) => Math.abs(a.T - T) - Math.abs(b.T - T))[0], v = e && o.ivAt(o.smile(e), e.F); return isN(v) ? v * 100 : null; };
  let RHc = null; const hs = (s) => { const raw = (window.TT_RAW || {}).risk_hist || ''; if (!RHc || RHc.k !== raw.length) { let v = {}; try { v = JSON.parse(raw).series || {}; } catch (e) { v = {}; } RHc = { k: raw.length, v }; } return RHc.v[s] || []; };
  const hLast = (s) => { const h = hs(s); return h.length ? h[h.length - 1][1] : null; }, hVol = (s) => { const h = hs(s); if (h.length < 60) return null; const r = []; for (let i = 1; i < h.length; i++) r.push(Math.log(h[i][1] / h[i - 1][1])); return d3.deviation(r) * Math.sqrt(252) * 100; };
  const wPx = (s) => { const r = rows('watch').find((x) => x.sym === s); return r && isN(r.last) ? r.last : r && isN(r.px) ? r.px : hLast(s); };

  // ---------- OVME ----------
  const UND = {
    usdtry: { n: 'USD/TRY (OVML · Garman-Kohlhagen)', S: () => meta('fx_fwd', 'spot_usdtry'), r: tryZero, q: usdZero, vol: () => Math.max(meta('fx_fwd', 'vol1y') || 0, 8), qn: 'USD rate %' },
    eurtry: { n: 'EUR/TRY (OVML)', S: () => meta('fx_fwd', 'spot_eurtry'), r: tryZero, q: () => 2, vol: () => Math.max(meta('fx_fwd', 'eur_vol90') || 0, 9), qn: 'EUR rate %' },
    eurusd: { n: 'EUR/USD (OVML)', S: () => { const r = rows('fx_tbl').find((x) => /EUR\/USD/.test(x.name || x.pair || '')); return r && isN(r.px || r.last) ? (r.px || r.last) : wPx('EURUSD=X') || 1.08; }, r: usdZero, q: () => 2, vol: () => hVol('EURUSD=X') || 7, qn: 'EUR rate %' },
    gram: { n: 'Gram gold (TRY)', S: () => { const g = rows('cm_gold_try')[0]; return g ? g.gram : null; }, r: tryZero, q: () => 0, vol: (T) => chVol('GLD', T) || hVol('GLD') || 18, qn: 'lease rate %' },
    xu100: { n: 'BIST 100', S: () => { const b = dash.data('bist'); const v = b.status === 'ok' && b.data ? parseFloat(b.data.value) : null; return isN(v) ? v : wPx('XU100.IS'); }, r: tryZero, q: () => 2, vol: () => hVol('XU100.IS') || 30, qn: 'dividend yield %' },
    spy: { n: 'SPY (S&P 500 ETF)', S: () => etPx('SPY'), r: usdZero, q: () => 1.2, vol: (T) => chVol('SPY', T) || 18, qn: 'dividend yield %' },
    qqq: { n: 'QQQ (Nasdaq-100 ETF)', S: () => etPx('QQQ'), r: usdZero, q: () => 0.6, vol: (T) => chVol('QQQ', T) || 22, qn: 'dividend yield %' },
    gld: { n: 'GLD (gold ETF)', S: () => etPx('GLD'), r: usdZero, q: () => 0, vol: (T) => chVol('GLD', T) || 16, qn: 'lease rate %' },
    custom: { n: 'Custom', S: () => 100, r: () => 5, q: () => 0, vol: () => 20, qn: 'q %' },
  };
  const O = { und: 'usdtry', S: null, K: null, days: 90, vol: null, r: null, q: null, cp: 'call', ex: 'european', pay: 'vanilla', btype: 'uo', H: '', model: 'bs',
    v0: '', kappa: 2, theta: '', sv: 0.3, rho: -0.5, paths: 20000, init: false };
  const def = (keepK) => {
    const u = UND[O.und], T = O.days / 365, S = u.S(); O.S = isN(S) ? +S.toFixed(S > 1000 ? 2 : 4) : 100;
    O.r = +(u.r(T) || 0).toFixed(3); O.q = +(u.q(T) || 0).toFixed(3); O.vol = +(u.vol(T) || 20).toFixed(2);
    if (!keepK) { const F = O.S * Math.exp((O.r - O.q) / 100 * T); const st = O.S > 1000 ? 100 : O.S > 100 ? 1 : O.S > 10 ? 0.5 : 0.005; O.K = +(Math.round(F / st) * st).toFixed(4); }
  };
  const hp = () => { const v = O.vol / 100; return { v0: num(O.v0, v * v), kappa: num(O.kappa, 2), theta: num(O.theta, v * v), sigma: Math.max(num(O.sv, 0.5), 1e-4), rho: Math.max(-0.999, Math.min(0.999, num(O.rho, -0.5))) }; };
  // one valuation; s = { S, vol, T } overrides for Greeks / scenarios
  function value(s, model, fast) {
    const S = s.S, K = O.K, T = Math.max(s.T, 1 / 3650), vol = s.vol / 100, r = O.r / 100, q = O.q / 100, call = O.cp === 'call';
    const exotic = O.pay !== 'vanilla', am = O.ex === 'american';
    if (model === 'bs') { if (exotic || am) return null; const x = Q.bs(S, K, T, vol, r, q, call); return x && { pv: x.pv }; }
    if (model === 'crr') { if (exotic) return null; return Q.crr(S, K, T, vol, r, q, call, am, fast ? 200 : 600); }
    if (model === 'heston') { if (exotic || am) return null; const h = hp(); return Q.heston(S, K, T, r, q, Object.assign({}, h, s.vol !== O.vol ? { v0: Math.pow(s.vol / 100, 2) * h.v0 / Math.pow(O.vol / 100, 2), theta: h.theta * Math.pow(s.vol / O.vol, 2) } : {}), call); }
    if (model === 'mc' || model === 'mch') {
      if (am) return null;
      const H = num(O.H, O.S * (O.btype[0] === 'u' ? 1.1 : 0.9));
      return Q.mc({ S, K, T, r, q, vol, call, payoff: O.pay, barrier: { type: O.btype, H }, paths: fast ? 6000 : num(O.paths, 20000), steps: Math.max(20, Math.min(252, Math.round(T * 252))), heston: model === 'mch' ? hp() : null, seed: 7 });
    }
    return null;
  }
  const greeks = (model) => {
    const T = O.days / 365, b = { S: O.S, vol: O.vol, T }, v0 = value(b, model); if (!v0) return null;
    const h = O.S * 0.01, up = value(Object.assign({}, b, { S: O.S + h }), model), dn = value(Object.assign({}, b, { S: O.S - h }), model);
    const vu = value(Object.assign({}, b, { vol: O.vol + 1 }), model), th = value(Object.assign({}, b, { T: T - 1 / 365 }), model);
    return { pv: v0.pv, se: v0.se, delta: up && dn ? (up.pv - dn.pv) / (2 * h) : null, gamma: up && dn ? (up.pv - 2 * v0.pv + dn.pv) / (h * h) : null, vega: vu ? vu.pv - v0.pv : null, theta: th ? th.pv - v0.pv : null };
  };
  window.TTovme = () => O;
  const MODELS = [['bs', 'Black-Scholes(-Merton)'], ['crr', 'Binomial (CRR)'], ['heston', 'Heston'], ['mc', 'Monte Carlo (GBM)'], ['mch', 'Monte Carlo (Heston)']];
  const redraw = () => ['ovme-out', 'ovme-cmp', 'ovme-chart', 'ovsm-grid', 'ovme-k'].forEach((n) => dash.draw(n)) || (window.TTstr && window.TTstr());
  dash.draw('ovme-ctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1'; if (!O.init) { def(); O.init = true; }
    const inputs = {};
    // option chains load after the page: take the priced volatility over as soon as it is there, unless one was typed in
    document.addEventListener('tt-data', () => { if (O.tv) return; const v = UND[O.und].vol(O.days / 365); if (isN(v) && +v.toFixed(2) !== O.vol) { O.vol = +v.toFixed(2); if (inputs.vol) inputs.vol.value = O.vol; redraw(); } });
    const f = (lbl, key, ch, ph) => { let inp; if (ch) { inp = el('select'); ch.forEach(([v, t]) => inp.appendChild(el('option', { value: v, text: t }))); } else inp = el('input', { type: 'text', placeholder: ph || '' });
      inp.value = O[key] == null ? '' : O[key]; inputs[key] = inp; const lab = el('label', { text: lbl }, [inp]);
      inp.addEventListener('change', () => { O[key] = ch ? inp.value : (inp.value === '' ? '' : num(inp.value, O[key])); if (key === 'vol') O.tv = true; if (key === 'und') O.tv = false; if (key === 'und' || key === 'days') { def(key === 'days'); ['S', 'K', 'r', 'q', 'vol'].forEach((k) => { inputs[k].value = O[k]; }); qL(); } redraw(); });
      box.appendChild(lab); return lab; };
    f('Underlying', 'und', Object.entries(UND).map(([k, u]) => [k, u.n])); f('Spot', 'S'); f('Strike', 'K'); f('Days to expiry', 'days'); f('Vol % (BS/CRR/MC; Heston ATM)', 'vol');
    f('Domestic rate % (cont.)', 'r'); const ql = f('q %', 'q'); const qL = () => { ql.firstChild.textContent = UND[O.und].qn + ' (cont.)'; }; qL();
    f('Call / put', 'cp', [['call', 'Call'], ['put', 'Put']]); f('Exercise', 'ex', [['european', 'European'], ['american', 'American']]);
    f('Payoff', 'pay', [['vanilla', 'Vanilla'], ['digital', 'Digital (cash-or-nothing, 1)'], ['barrier', 'Barrier'], ['asian', 'Asian (arithmetic average)']]);
    f('Barrier type', 'btype', [['uo', 'Up-and-out'], ['ui', 'Up-and-in'], ['do', 'Down-and-out'], ['di', 'Down-and-in']]); f('Barrier level', 'H', null, 'auto ±10%');
    f('Model', 'model', MODELS); f('Heston v0 (variance)', 'v0', null, 'vol²'); f('Heston κ', 'kappa'); f('Heston θ', 'theta', null, 'vol²'); f('Heston σ (vol of var)', 'sv'); f('Heston ρ', 'rho'); f('MC paths', 'paths');
  });
  const dp = () => O.S > 1000 ? 2 : 4;
  dash.draw('ovme-out', (box) => {
    if (!O.init) { def(); O.init = true; }
    const g = greeks(O.model); const note = O.pay !== 'vanilla' && !/^mc/.test(O.model) ? 'Exotic payoffs need Monte Carlo.' : O.ex === 'american' && O.model !== 'crr' ? 'American exercise needs the binomial tree.' : null;
    if (!g) { box.textContent = note || 'Check the inputs.'; return; }
    kvGrid(box, [['Value', N(g.pv, dp()) + (isN(g.se) ? ' ± ' + N(g.se, dp()) : '')], ['% of spot', N(g.pv / O.S * 100, 3) + '%'], ['Delta', N(g.delta, 4)], ['Gamma', N(g.gamma, 6)], ['Vega (1 vol pt)', N(g.vega, dp())], ['Theta (1 day)', N(g.theta, dp())],
      ['Forward', N(O.S * Math.exp((O.r - O.q) / 100 * O.days / 365), dp())], ['Model', (MODELS.find((m) => m[0] === O.model) || [])[1]], ...(() => { const mk = O.und === 'usdtry' && window.TThorz && window.TThorz.usdAt ? window.TThorz.usdAt('fwd', O.days) : null; return isN(mk) ? [['VİOP future, same day', N(mk, dp())]] : []; })()]);
  });
  dash.draw('ovme-cmp', (tb) => {
    tb.replaceChildren(); if (!O.init) return; const T = O.days / 365, b = { S: O.S, vol: O.vol, T };
    MODELS.forEach(([k, n]) => { const v = value(b, k); const tr = tb.insertRow(); cell(tr, n, k === O.model ? 'yl' : 'hi'); cell(tr, v ? N(v.pv, dp()) : '—', 'r'); cell(tr, v && isN(v.se) ? '± ' + N(v.se, dp()) : '', 'r mu');
      cell(tr, !v ? (O.pay !== 'vanilla' && !/^mc/.test(k) ? 'vanilla only' : O.ex === 'american' ? 'European only' : '') : k === 'bs' ? 'closed form' : k === 'crr' ? '600 steps' : k === 'heston' ? 'Fourier (Lewis), ν=' + N(hp().sigma, 2) + ', ρ=' + N(hp().rho, 2) : num(O.paths, 20000) + ' paths, antithetic', 'mu'); });
  });
  dash.draw('ovme-chart', (el2) => {
    if (!O.init) return; const T = O.days / 365, xs = d3.range(-0.25, 0.2501, 0.025).map((m) => O.S * (1 + m)), mdl = O.model === 'mc' || O.model === 'mch' ? O.model : O.model;
    const pay = (S) => O.pay === 'digital' ? ((O.cp === 'call' ? S > O.K : S < O.K) ? 1 : 0) : Math.max(O.cp === 'call' ? S - O.K : O.K - S, 0);
    TT.xy(el2, [{ name: 'Value today (' + (MODELS.find((m) => m[0] === mdl) || [])[1] + ')', color: '#ffa028', width: 2, values: xs.map((S) => { const v = value({ S, vol: O.vol, T }, mdl, true); return { x: S, y: v ? v.pv : null }; }).filter((p) => isN(p.y)) },
      { name: 'Payoff at expiry' + (O.pay === 'barrier' || O.pay === 'asian' ? ' (vanilla)' : ''), color: '#8a8a8a', dash: true, width: 1.2, values: xs.map((S) => ({ x: S, y: pay(S) })) }],
    { height: 230, xFit: true, xFmt: (v) => N(v, O.S > 1000 ? 0 : 2), yFmt: (v) => N(v, O.S > 1000 ? 0 : 2), tipX: (v) => 'spot ' + N(v, dp()), tipY: (v) => N(v, dp()) });
  });
  // OVSM: P&L grid, spot shift x vol shift, at a horizon
  const OS = { hz: 0 };
  dash.draw('ovsm-ctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1';
    const s = el('select'); [[0, 'Today'], [7, '+1 week'], [30, '+1 month']].forEach(([v, t]) => s.appendChild(el('option', { value: v, text: t }))); s.addEventListener('change', () => { OS.hz = +s.value; dash.draw('ovsm-grid'); });
    box.appendChild(el('label', { text: 'Horizon' }, [s]));
  });
  dash.draw('ovsm-grid', (tb) => {
    tb.replaceChildren(); if (!O.init) return; const T = O.days / 365, mdl = O.model === 'heston' || O.model === 'mch' ? (O.ex === 'american' ? 'crr' : 'heston') : O.model;
    const base = value({ S: O.S, vol: O.vol, T }, mdl, true); if (!base) return;
    const sh = [-20, -10, -5, -2, 0, 2, 5, 10, 20], vs = [-10, -5, 0, 5, 10];
    const hd = tb.insertRow(); cell(hd, 'Vol ↓ · Spot →', 'mu'); sh.forEach((x) => cell(hd, (x > 0 ? '+' : '') + x + '%', 'r mu'));
    vs.forEach((dv) => { const tr = tb.insertRow(); cell(tr, (dv > 0 ? '+' : '') + dv + ' vol', 'hi');
      sh.forEach((x) => { const v = value({ S: O.S * (1 + x / 100), vol: Math.max(1, O.vol + dv), T: Math.max(T - OS.hz / 365, 1 / 3650) }, mdl, true); const pl = v ? v.pv - base.pv : null;
        const c = cell(tr, isN(pl) ? N(pl, dp()) : '—', 'r'); if (isN(pl)) { c.style.background = pl > 0 ? 'rgba(46,230,107,' + Math.min(0.45, Math.abs(pl) / base.pv * 0.4) + ')' : 'rgba(255,59,59,' + Math.min(0.45, Math.abs(pl) / base.pv * 0.4) + ')'; } }); });
  });

  // ---------- SWPM 4: Bermudan swaption (Hull-White) ----------
  const BM = { exFirst: 1, ten: 3, K: '', payer: 'payer', a: 0.05, sig: '', curve: 'TRY-TLREF', freq: 1 };
  dash.draw('swpm-bctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1';
    const f = (lbl, key, ch, ph) => { let inp; if (ch) { inp = el('select'); ch.forEach(([v, t]) => inp.appendChild(el('option', { value: v, text: t }))); } else inp = el('input', { type: 'text', placeholder: ph || '' }); inp.value = BM[key];
      inp.addEventListener('change', () => { BM[key] = inp.value; dash.draw('swpm-berm'); }); box.appendChild(el('label', { text: lbl }, [inp])); };
    f('Curve', 'curve', Object.keys(window.PRC.LABEL).map((k) => [k, window.PRC.LABEL[k]])); f('Type', 'payer', [['payer', 'Payer'], ['receiver', 'Receiver']]); f('First exercise (years)', 'exFirst'); f('Final maturity (years)', 'ten');
    f('Fixed payments / year', 'freq', [['1', 'Annual'], ['2', 'Semi-annual']]); f('Strike % (blank = ATM)', 'K', null, 'ATM'); f('HW mean reversion a', 'a'); f('HW normal vol σ (bp)', 'sig', null, 'auto');
  });
  dash.draw('swpm-berm', (box) => {
    const c = curveFor(BM.curve); if (!c) { box.textContent = 'Curve not loaded yet.'; return; }
    const t1 = Math.max(0.25, num(BM.exFirst, 1)), T = Math.max(t1 + 0.5, num(BM.ten, 3)), fq = +BM.freq || 1;
    const sch = Q.schedule(t1, T, fq), ann = sch.reduce((a, p) => a + p.tau * c.df(p.t2), 0), F = (c.df(t1) - c.df(T)) / ann;
    const K = BM.K === '' ? F : num(BM.K, F * 100) / 100, a = Math.max(0.001, num(BM.a, 0.05)), sig = BM.sig === '' ? Math.max(0.005, F * 0.25) : num(BM.sig, 100) / 1e4;
    const ex = [t1].concat(sch.slice(0, -1).map((p) => p.t2)), payer = BM.payer === 'payer';
    const berm = Q.hwBermudan(c, { ex, Tend: T, K, freq: fq, payer, a, sigma: sig }), euro = Q.hwBermudan(c, { ex: [t1], Tend: T, K, freq: fq, payer, a, sigma: sig });
    kvGrid(box, [['Bermudan (bp of notional)', N(berm.pv * 1e4, 1)], ['European, first date only', N(euro.pv * 1e4, 1)], ['Switch option value', N((berm.pv - euro.pv) * 1e4, 1) + ' bp'], ['Forward swap rate (first date)', N(F * 100, 3) + '%'],
      ['Strike', N(K * 100, 3) + '%'], ['Exercise dates', String(ex.length)], ['HW a / σ', N(a, 3) + ' / ' + N(sig * 1e4, 0) + ' bp'], ['Curve', c.name]]);
  });

  // ---------- FIXED INCOME › OAS1 ----------
  const OA = { curve: 'TRY-TLREF', cpn: '', freq: 2, mat: 5, px: '', callFirst: 2, callPx: 100, kind: 'call', a: 0.05, sig: '', bond: '' };
  const bondList = () => rows('fi_bonds').filter((b) => b.type === 'Bond');
  dash.draw('oas-ctl', (box) => {
    if (box.dataset.built) return; box.dataset.built = '1';
    const f = (lbl, key, ch, ph) => { let inp; if (ch) { inp = el('select'); ch.forEach(([v, t]) => inp.appendChild(el('option', { value: v, text: t }))); } else inp = el('input', { type: 'text', placeholder: ph || '' }); inp.value = OA[key];
      inp.addEventListener('change', () => { OA[key] = inp.value; if (key === 'bond') { const b = bondList().find((x) => x.isin === inp.value); if (b) { OA.cpn = b.coupon; OA.mat = b.years; OA.px = b.price; OA.freq = 2; box.querySelectorAll('input,select').forEach((x) => { if (x.dataset.k && OA[x.dataset.k] != null) x.value = OA[x.dataset.k]; }); } } ['oas-out', 'oas-chart'].forEach((n) => dash.draw(n)); });
      inp.dataset.k = key; box.appendChild(el('label', { text: lbl }, [inp])); };
    f('Start from a TRY bond (optional)', 'bond', [['', '— hypothetical bond —']].concat(bondList().map((b) => [b.isin, b.isin + ' · ' + N(b.coupon, 2) + '% · ' + N(b.years, 1) + 'Y'])));
    f('Discount curve', 'curve', Object.keys(window.PRC.LABEL).map((k) => [k, window.PRC.LABEL[k]])); f('Coupon % (annual)', 'cpn', null, 'par'); f('Coupons / year', 'freq', [['1', '1'], ['2', '2'], ['4', '4']]); f('Maturity (years)', 'mat');
    f('Dirty price (blank = no-option fair value)', 'px', null, 'fair'); f('Embedded option', 'kind', [['call', 'Callable (issuer)'], ['put', 'Putable (holder)'], ['none', 'None (straight)']]); f('First exercise (years)', 'callFirst'); f('Exercise price', 'callPx');
    f('HW mean reversion a', 'a'); f('HW normal vol σ (bp)', 'sig', null, 'auto');
  });
  function oas() {
    const c = curveFor(OA.curve); if (!c) return null;
    const fq = +OA.freq || 2, T = Math.max(0.5, num(OA.mat, 5)), sch = Q.schedule(0, T, fq), parC = (1 - c.df(T)) / sch.reduce((a, p) => a + p.tau * c.df(p.t2), 0);
    const cp = OA.cpn === '' ? parC : num(OA.cpn, parC * 100) / 100, cfs = sch.map((p, i) => ({ t: p.t2, cf: 100 * cp * p.tau + (i === sch.length - 1 ? 100 : 0) }));
    const a = Math.max(0.001, num(OA.a, 0.05)), sig = OA.sig === '' ? Math.max(0.005, c.zero(Math.min(T, 2)) * 0.25) : num(OA.sig, 100) / 1e4, t1 = num(OA.callFirst, 2), xp = num(OA.callPx, 100);
    const ex = sch.filter((p) => p.t2 >= t1 - 1e-9 && p.t2 < T - 1e-9).map((p) => ({ t: p.t2, px: xp }));
    const opt = OA.kind === 'call' ? { calls: ex } : OA.kind === 'put' ? { puts: ex } : {};
    const run = (s, crv) => Q.hwCallable(crv || c, Object.assign({ T, cfs, a, sigma: sig, spread: s, n: Math.max(80, Math.min(300, Math.round(T * 40))) }, opt));
    const base = run(0), px = OA.px === '' ? base.pv : num(OA.px, base.pv);
    const s = Q.solve((x) => run(x).pv - px, -0.3, 0.3); if (!isN(s)) return { c, err: 'No OAS fits this price.' };
    const at = run(s), up = run(s, c.shift(10)), dn = run(s, c.shift(-10));
    const oad = (dn.pv - up.pv) / (2 * px * 0.001), oac = (up.pv + dn.pv - 2 * at.pv) / (px * 0.001 * 0.001);
    const zs = Q.solve((x) => cfs.reduce((acc, f) => acc + f.cf * c.df(f.t) * Math.exp(-x * f.t), 0) - px, -0.3, 0.3);
    return { c, T, cp, cfs, a, sig, px, oas: s, z: zs, opt: at.straight - at.pv, straight: at.straight, oad, oac, ex: ex.length };
  }
  dash.draw('oas-out', (box) => {
    const r = oas(); if (!r) { box.textContent = 'Curve not loaded yet.'; return; } if (r.err) { box.textContent = r.err; return; }
    kvGrid(box, [['OAS', N(r.oas * 1e4, 1) + ' bp'], ['Z-spread (no option)', N(r.z * 1e4, 1) + ' bp'], ['Option cost (Z − OAS)', N((r.z - r.oas) * 1e4, 1) + ' bp'], ['Option value (per 100)', N(OA.kind === 'put' ? -r.opt : r.opt, 3)],
      ['Option-adjusted duration', N(r.oad, 3)], ['Option-adjusted convexity', N(r.oac, 2)], ['Price used', N(r.px, 3)], ['Coupon', N(r.cp * 100, 3) + '%'], ['Exercise dates', String(r.ex)], ['HW a / σ', N(r.a, 3) + ' / ' + N(r.sig * 1e4, 0) + ' bp']]);
  });
  dash.draw('oas-chart', (el2) => {
    const r = oas(); if (!r || r.err) return; const pts = d3.range(-300, 301, 50);
    const val = (bp, opt) => { const c2 = r.c.shift(bp); return Q.hwCallable(c2, Object.assign({ T: r.T, cfs: r.cfs, a: r.a, sigma: r.sig, spread: r.oas, n: 100 }, opt ? (OA.kind === 'call' ? { calls: r.cfs.filter((f) => f.t >= num(OA.callFirst, 2) - 1e-9 && f.t < r.T - 1e-9).map((f) => ({ t: f.t, px: num(OA.callPx, 100) })) } : OA.kind === 'put' ? { puts: r.cfs.filter((f) => f.t >= num(OA.callFirst, 2) - 1e-9 && f.t < r.T - 1e-9).map((f) => ({ t: f.t, px: num(OA.callPx, 100) })) } : {}) : {})).pv; };
    TT.xy(el2, [{ name: 'With the option', color: '#ffa028', width: 2, values: pts.map((b) => ({ x: b, y: val(b, true) })) }, { name: 'Straight bond', color: '#8a8a8a', dash: true, width: 1.4, values: pts.map((b) => ({ x: b, y: val(b, false) })) }],
      { height: 220, xFit: true, xFmt: (v) => (v > 0 ? '+' : '') + v + ' bp', yFmt: (v) => N(v, 0), tipX: (v) => 'curve ' + (v > 0 ? '+' : '') + v + ' bp', tipY: (v) => N(v, 3) });
  });
})();
