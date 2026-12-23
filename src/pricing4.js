// DERIVATIVES › OMON (listed option chains with implied vols and Greeks), OVDV (volatility surface: smiles, ATM term
// structure, risk reversals and butterflies) and MARS (portfolio risk: historical and parametric VaR, expected shortfall,
// contributions and stress tests). Chains and the one-year factor history come from scripts/options.py (Yahoo Finance,
// GitHub Actions); until its first run MARS falls back to the weekly series already on the page.
(function () {
  const Q = window.Q, isN = Q.isN;
  const LC = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? LC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.setAttribute(k, v); }); (kids || []).forEach((c) => e.appendChild(c)); return e; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const num = (v, d) => { const x = parseFloat(String(v).replace(',', '.')); return isN(x) ? x : d; };
  const kvGrid = (box, items) => box.replaceChildren(...items.map(([a, b, t]) => el('div', {}, [el('div', { cls: 'l', text: a }), el('div', { cls: 'v' + (t > 0 ? ' up' : t < 0 ? ' dn' : ''), text: b })])));
  const json = (id) => { try { return JSON.parse((window.TT_RAW || {})[id] || 'null'); } catch (e) { return null; } };
  const DIV = { SPY: 1.2, QQQ: 0.6, IWM: 1.3, GLD: 0, TLT: 3.8 };
  const today = () => { const t = new Date(); return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); };
  const usdR = (T) => { const c = window.PRC && window.PRC.curve('USD-SOFR'); return c ? c.zero(Math.max(T, 1 / 365)) : 0.04; };

  // ---------- chains with recomputed IV and Greeks ----------
  let CH = null; document.addEventListener('tt-data', () => { CH = null; });
  function chains() {
    if (CH) return CH; const o = json('options'); if (!o || !o.und) return (CH = { asof: null, und: {} });
    const out = { asof: o.asof, und: {} };
    Object.entries(o.und).forEach(([s, u]) => {
      const q = (DIV[s] || 0) / 100;
      out.und[s] = { spot: u.spot, q, asof: u.asof || o.asof, exps: u.exps.map((e) => {
        const tq = Date.parse(String(u.asof || o.asof).replace(' ', 'T') + ':00+03:00'), T = Math.max((Date.parse(e.exp + 'T21:00:00Z') - (isFinite(tq) ? tq : Date.now())) / 864e5 / 365, 1 / 365), r = usdR(T), D = Math.exp(-r * T);
        // forward implied by put-call parity on the strikes nearest the spot (median), instead of an assumed dividend yield
        const mid = (x) => x && x[1] > 0 && x[2] > 0 ? (x[1] + x[2]) / 2 : null;
        const pm = new Map((e.p || []).map((x) => [x[0], mid(x)]));
        const cand = (e.c || []).map((x) => { const c = mid(x), pp = pm.get(x[0]); return isN(c) && isN(pp) ? { K: x[0], F: x[0] + (c - pp) / D } : null; }).filter(Boolean).sort((a, b) => Math.abs(a.K - u.spot) - Math.abs(b.K - u.spot)).slice(0, 6).map((x) => x.F).sort((a, b) => a - b);
        const Fpar = cand.length >= 3 ? cand[Math.floor(cand.length / 2)] : null;
        const F = isN(Fpar) && Math.abs(Fpar / u.spot - 1) < 0.1 ? Fpar : u.spot * Math.exp((r - q) * T), S0 = F * D; // S0 = forward discounted at r: Black-76 on the forward
        const qi = Math.log(u.spot / S0) / T; // implied carry: dividends (and borrow) priced in
        const leg = (arr, call) => (arr || []).map(([K, bid, ask, last, vol, oi, yiv]) => {
          const md = bid > 0 && ask > 0 ? (bid + ask) / 2 : last; const iv = md > 0 ? Q.bsIV(md, S0, K, T, r, 0, call) : null;
          const g = isN(iv) ? Q.bs(S0, K, T, iv, r, 0, call) : null, sc = S0 / u.spot;
          return { K, bid, ask, last, vol, oi, yiv, mid: md, iv, delta: g ? g.delta * sc : null, gamma: g ? g.gamma * sc * sc : null, vega: g ? g.vega / 100 : null, theta: g ? g.theta / 365 : null };
        });
        return { exp: e.exp, T, r, F, qi, fsrc: isN(Fpar) && F === Fpar ? 'parity' : 'model', days: Math.round(T * 365), c: leg(e.c, true), p: leg(e.p, false) };
      }) };
    });
    return (CH = out);
  }
  // OTM smile per expiry: puts below the forward, calls above
  const smile = (e) => e.p.filter((x) => x.K < e.F && isN(x.iv)).map((x) => ({ K: x.K, iv: x.iv, d: x.delta })).concat(e.c.filter((x) => x.K >= e.F && isN(x.iv)).map((x) => ({ K: x.K, iv: x.iv, d: x.delta }))).sort((a, b) => a.K - b.K);
  const ivAt = (sm, K) => { if (!sm.length) return null; if (K <= sm[0].K) return sm[0].iv; if (K >= sm[sm.length - 1].K) return sm[sm.length - 1].iv; for (let i = 1; i < sm.length; i++) if (sm[i].K >= K) { const a = sm[i - 1], b = sm[i], w = (Math.log(K) - Math.log(a.K)) / (Math.log(b.K) - Math.log(a.K)); return a.iv + w * (b.iv - a.iv); } return null; };
  const ivAtDelta = (e, dTarget, call) => { const arr = (call ? e.c : e.p).filter((x) => isN(x.delta) && isN(x.iv)); if (!arr.length) return null; return arr.reduce((a, x) => Math.abs(x.delta - dTarget) < Math.abs(a.delta - dTarget) ? x : a).iv; };
  const OM = { und: 'SPY', exp: null, range: 10 };
  const emptyMsg = 'No option chains yet: the GitHub Actions job (scripts/options.py) fills them on its first run, weekdays during the US session.';
  dash.draw('omon-ctl', (box) => {
    const c = chains(); const unds = Object.keys(c.und); box.replaceChildren(); if (!unds.length) return;
    if (!c.und[OM.und]) OM.und = unds[0]; const u = c.und[OM.und]; if (!OM.exp || !u.exps.some((e) => e.exp === OM.exp)) OM.exp = (u.exps.find((e) => e.days >= 20) || u.exps[0]).exp;
    const s1 = el('select'); unds.forEach((k) => s1.appendChild(el('option', { value: k, text: k }))); s1.value = OM.und;
    const s2 = el('select'); u.exps.forEach((e) => s2.appendChild(el('option', { value: e.exp, text: e.exp + ' (' + e.days + 'd)' }))); s2.value = OM.exp;
    const s3 = el('select'); [[5, '±5%'], [10, '±10%'], [20, '±20%']].forEach(([v, t]) => s3.appendChild(el('option', { value: v, text: t }))); s3.value = OM.range;
    s1.addEventListener('change', () => { OM.und = s1.value; OM.exp = null; ['omon-ctl', 'omon-k', 'omon-tbl', 'ovdv-smile', 'ovdv-term', 'ovdv-grid'].forEach((n) => dash.draw(n)); });
    s2.addEventListener('change', () => { OM.exp = s2.value; ['omon-k', 'omon-tbl'].forEach((n) => dash.draw(n)); });
    s3.addEventListener('change', () => { OM.range = +s3.value; dash.draw('omon-tbl'); });
    box.append(el('label', { text: 'Underlying' }, [s1]), el('label', { text: 'Expiry' }, [s2]), el('label', { text: 'Strikes' }, [s3]));
  });
  window.TTopt = { chains, smile, ivAt, ivAtDelta };
  const curExp = () => { const c = chains(), u = c.und[OM.und]; return u ? { u, e: u.exps.find((x) => x.exp === OM.exp) || u.exps[0] } : null; };
  dash.draw('omon-k', (box) => {
    const x = curExp(); if (!x) { box.replaceChildren(); return; } const { u, e } = x, sm = smile(e), atm = ivAt(sm, e.F);
    const oiC = d3.sum(e.c, (r) => r.oi), oiP = d3.sum(e.p, (r) => r.oi), c25 = ivAtDelta(e, 0.25, true), p25 = ivAtDelta(e, -0.25, false);
    kvGrid(box, [['Spot', N(u.spot, 2)], ['Forward (' + e.fsrc + ')', N(e.F, 2)], ['ATM implied vol', isN(atm) ? N(atm * 100, 1) + '%' : '—'], ['25Δ risk reversal', isN(c25) && isN(p25) ? N((c25 - p25) * 100, 1) + ' vol' : '—'],
      ['25Δ butterfly', isN(c25) && isN(p25) && isN(atm) ? N(((c25 + p25) / 2 - atm) * 100, 1) + ' vol' : '—'], ['Put/call open interest', oiC ? N(oiP / oiC, 2) : '—'], ['Days · implied div. yield', e.days + ' · ' + N(e.qi * 100, 2) + '%'], ['Quotes as of', u.asof || '—']]);
  });
  dash.draw('omon-tbl', (tb) => {
    tb.replaceChildren(); const x = curExp(); if (!x) { const td = tb.insertRow().insertCell(); td.colSpan = 13; td.className = 'mu'; td.textContent = emptyMsg; return; }
    const { u, e } = x, lo = u.spot * (1 - OM.range / 100), hi = u.spot * (1 + OM.range / 100);
    const ks = [...new Set(e.c.concat(e.p).map((r) => r.K))].filter((k) => k >= lo && k <= hi).sort((a, b) => a - b);
    const atmK = ks.reduce((a, k) => Math.abs(k - e.F) < Math.abs(a - e.F) ? k : a, ks[0]);
    ks.forEach((k) => { const c = e.c.find((r) => r.K === k) || {}, p = e.p.find((r) => r.K === k) || {}; const tr = tb.insertRow(); if (k === atmK) tr.style.background = 'rgba(255,160,40,0.12)';
      const itmC = k < u.spot, itmP = k > u.spot;
      [[c.bid, 2], [c.ask, 2], [c.iv != null ? c.iv * 100 : null, 1], [c.delta, 2], [c.oi, 0]].forEach(([v, d]) => cell(tr, N(v, d), 'r' + (itmC ? ' yl' : '')));
      cell(tr, N(k, k < 100 ? 1 : 0), 'hi'); [[p.bid, 2], [p.ask, 2], [p.iv != null ? p.iv * 100 : null, 1], [p.delta, 2], [p.oi, 0]].forEach(([v, d]) => cell(tr, N(v, d), 'r' + (itmP ? ' yl' : ''))); });
    const bx = tb.closest('.tw'), ar = [...tb.rows].find((r) => r.style.background); if (bx && ar) bx.scrollTop = Math.max(0, ar.offsetTop - bx.clientHeight / 2); // open at the money
  });

  // ---------- OVDV ----------
  
  const COLS = ['#ffa028', '#3cc8f0', '#2ee66b', '#c792ea', '#ff6b6b', '#ffd23c', '#8a8a8a', '#7fd4ff'];
  dash.draw('ovdv-smile', (el2) => {
    const u = chains().und[OM.und]; if (!u) { el2.innerHTML = '<div class="tt-empty">' + emptyMsg + '</div>'; return; }
    TT.xy(el2, u.exps.filter((e) => e.days >= 5 || u.exps.length < 3).map((e, i) => ({ name: e.exp + ' (' + e.days + 'd)', color: COLS[i % COLS.length], width: 1.6, values: smile(e).map((x) => ({ x: x.K / e.F * 100, y: x.iv * 100 })) })),
      { height: 260, xFit: true, xFmt: (v) => N(v, 0) + '%', yFmt: (v) => N(v, 0) + '%', tipX: (v) => 'strike ' + N(v, 1) + '% of forward', tipY: (v) => N(v, 2) + '%' });
  });
  dash.draw('ovdv-term', (el2) => {
    const u = chains().und[OM.und]; if (!u) { el2.replaceChildren(); return; }
    const pts = u.exps.map((e) => { const sm = smile(e), atm = ivAt(sm, e.F), c25 = ivAtDelta(e, 0.25, true), p25 = ivAtDelta(e, -0.25, false); return { d: e.days, atm, rr: isN(c25) && isN(p25) ? (c25 - p25) : null, bf: isN(c25) && isN(p25) && isN(atm) ? (c25 + p25) / 2 - atm : null }; });
    TT.xy(el2, [{ name: 'ATM vol, %', color: '#ffa028', width: 2, dots: true, values: pts.filter((p) => isN(p.atm)).map((p) => ({ x: p.d, y: p.atm * 100 })) }, { name: '25Δ risk reversal, vol', color: '#ff6b6b', width: 1.6, dots: true, values: pts.filter((p) => isN(p.rr)).map((p) => ({ x: p.d, y: p.rr * 100 })) },
      { name: '25Δ butterfly, vol', color: '#2ee66b', width: 1.6, dots: true, values: pts.filter((p) => isN(p.bf)).map((p) => ({ x: p.d, y: p.bf * 100 })) }], { height: 220, xFmt: (v) => N(v, 0) + 'd', yFmt: (v) => N(v, 0), tipX: (v) => N(v, 0) + ' days', tipY: (v) => N(v, 2) });
  });
  dash.draw('ovdv-grid', (tb) => {
    tb.replaceChildren(); const u = chains().und[OM.und]; if (!u) return; const M = [80, 90, 95, 97.5, 100, 102.5, 105, 110, 120];
    const hd = tb.insertRow(); cell(hd, 'Expiry · strike % of fwd →', 'mu'); M.forEach((m) => cell(hd, N(m, m % 1 ? 1 : 0) + '%', 'r mu'));
    u.exps.forEach((e) => { const sm = smile(e), tr = tb.insertRow(); cell(tr, e.exp + ' (' + e.days + 'd)', 'hi');
      M.forEach((m) => { const K = e.F * m / 100, v = sm.length && K >= sm[0].K * 0.98 && K <= sm[sm.length - 1].K * 1.02 ? ivAt(sm, K) : null; const c = cell(tr, isN(v) ? N(v * 100, 1) : '—', 'r'); if (isN(v)) c.style.background = 'rgba(255,160,40,' + Math.min(0.5, Math.max(0.05, (v - 0.08) * 1.2)) + ')'; }); });
  });

  // ---------- MARS ----------
  // risk factors: daily closes from risk_hist.txt when available, otherwise the weekly series already on the page
  const FAC = [['XU100.IS', 'BIST 100', 'TRY'], ['USDTRY=X', 'USD/TRY', 'TRY'], ['EURTRY=X', 'EUR/TRY', 'TRY'], ['SPY', 'S&P 500 (SPY)', 'USD'], ['QQQ', 'Nasdaq-100 (QQQ)', 'USD'], ['IWM', 'Russell 2000 (IWM)', 'USD'], ['EEM', 'EM equities (EEM)', 'USD'],
    ['GLD', 'Gold (GLD)', 'USD'], ['GC=F', 'Gold futures', 'USD'], ['CL=F', 'WTI crude', 'USD'], ['TLT', 'UST 20Y+ (TLT)', 'USD'], ['IEF', 'UST 7–10Y (IEF)', 'USD'], ['HYG', 'US high yield (HYG)', 'USD'], ['LQD', 'US IG (LQD)', 'USD'], ['EMB', 'EM sovereign $ (EMB)', 'USD'], ['EURUSD=X', 'EUR/USD', 'USD']];
  function weeklyFallback(sym) {
    const alias = { GLD: 'GC=F' }; const ids = ['etf_h', 'etf_h2', 'fxh1', 'fxh2', 'fxh3', 'cmh1', 'cmh2', 'cmh3']; for (const id of ids) { const r = rows(id).find((x) => x.symbol === (alias[sym] || sym)); if (r && Array.isArray(r.data) && r.data.length > 10) return r.data.map((p) => [String(p.date).slice(0, 10), p.close]); }
    if (sym === 'USDTRY=X') { const u = rows('usd_w').filter((x) => isN(x.DK_USD_A_YTL)); if (u.length) return u.map((x) => [x.tarih, x.DK_USD_A_YTL]); }
    return null;
  }
  function series() {
    const rh = json('risk_hist'), out = {}; let freq = 'daily';
    FAC.forEach(([s]) => { const d = rh && rh.series && rh.series[s]; if (d && d.length > 60) out[s] = d; });
    if (Object.keys(out).length < 4) { freq = 'weekly'; FAC.forEach(([s]) => { const d = weeklyFallback(s); if (d) out[s] = d; }); }
    return { s: out, freq, asof: rh && rh.asof };
  }
  const MR = { base: 'TRY', conf: 99, hz: 1, pos: [['XU100.IS', 'lin', 1e6, '', '', ''], ['USDTRY=X', 'lin', 2e6, '', '', ''], ['SPY', 'lin', 1.5e6, '', '', ''], ['GLD', 'lin', 5e5, '', '', ''], ['TLT', 'lin', -5e5, '', '', ''], ['SPY', 'opt', -1, 'put', 0.95, 60]] };
  // position: [factor, kind ('lin' = value exposure in base ccy | 'opt' = option, qty in units of the underlying), amount, call/put, strike as % of spot, days]
  function marsCalc() {
    const S = series(), ccy0 = (s) => (FAC.find((f) => f[0] === s) || [])[2] || 'USD'; const syms = [...new Set(MR.pos.map((p) => p[0]).concat(MR.pos.some((p) => S.s[p[0]] && ccy0(p[0]) !== MR.base) ? ['USDTRY=X'] : []))].filter((s) => S.s[s]); if (!syms.length) return null;
    const usd = S.s['USDTRY=X'];
    const maps = syms.map((s) => new Map(S.s[s])); const dates = [...maps[0].keys()].filter((d) => maps.every((m) => m.has(d))).sort();
    if (dates.length < 15) return { err: 'Not enough overlapping history for these factors.' };
    const lvl = (s, i) => S.s[s] ? new Map(S.s[s]).get(dates[i]) : null;
    const ret = {}; syms.forEach((s, k) => { const m = maps[k]; ret[s] = dates.slice(1).map((d, i) => Math.log(m.get(d) / m.get(dates[i]))); });
    const T = dates.length - 1, h = MR.hz * (S.freq === 'weekly' ? 1 / 5 : 1), sc = Math.sqrt(Math.max(h, 1e-9));
    const last = (s) => S.s[s][S.s[s].length - 1][1], fxNow = usd ? usd[usd.length - 1][1] : null;
    const ccyOf = (s) => (FAC.find((f) => f[0] === s) || [])[2] || 'USD';
    const toBase = (v, s) => { const c = ccyOf(s); if (c === MR.base) return v; if (!fxNow) return v; return MR.base === 'TRY' ? v * fxNow : v / fxNow; };
    // P&L of each position for a vector of factor log-returns (and the FX move when the position is in the other currency)
    const pnl = (p, r) => { const s = p[0], x = r[s] || 0;
      const fx = ccyOf(s) === MR.base ? 0 : (MR.base === 'TRY' ? 1 : -1) * (r['USDTRY=X'] || 0); // a USD asset held in TRY (or a TRY asset in USD) also moves with USD/TRY
      if (p[1] === 'lin') { const v = num(p[2], 0); return v * (Math.exp(x + fx) - 1); }
      const S0 = last(s), S1 = S0 * Math.exp(x), K = S0 * num(p[4], 1), Td = num(p[5], 30) / 365, vol = 0.2, call = p[3] === 'call', rr = 0.04;
      const v0 = Q.bs(S0, K, Td, vol, rr, 0, call).pv, v1 = Q.bs(S1, K, Math.max(Td - h / 252, 1 / 3650), vol, rr, 0, call).pv; return toBase(num(p[2], 0) * 100 * (v1 * Math.exp(fx) - v0), s); };
    // the linear exposures are entered in the base currency; the FX move is included through the USD/TRY factor when held
    const scen = d3.range(T).map((i) => { const r = {}; syms.forEach((s) => { r[s] = ret[s][i] * sc; }); return MR.pos.reduce((a, p) => a + (S.s[p[0]] ? pnl(p, r) : 0), 0); });
    const sorted = scen.slice().sort((a, b) => a - b), q = (1 - MR.conf / 100), idx = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
    const hVaR = -sorted[idx], es = -d3.mean(sorted.slice(0, idx + 1)); // VaR = loss quantile, ES = mean of the losses at or beyond it
    // parametric (delta-normal): exposure vector and covariance of log-returns
    const exp = {}; MR.pos.forEach((p) => { if (!S.s[p[0]]) return; const e = p[1] === 'lin' ? num(p[2], 0) : (() => { const S0 = last(p[0]), K = S0 * num(p[4], 1), g = Q.bs(S0, K, num(p[5], 30) / 365, 0.2, 0.04, 0, p[3] === 'call'); return toBase(num(p[2], 0) * 100 * g.delta * S0, p[0]); })(); exp[p[0]] = (exp[p[0]] || 0) + e; if (ccyOf(p[0]) !== MR.base && S.s['USDTRY=X']) { const v = p[1] === 'lin' ? num(p[2], 0) : toBase(num(p[2], 0) * 100 * Q.bs(last(p[0]), last(p[0]) * num(p[4], 1), num(p[5], 30) / 365, 0.2, 0.04, 0, p[3] === 'call').pv, p[0]); exp['USDTRY=X'] = (exp['USDTRY=X'] || 0) + (MR.base === 'TRY' ? 1 : -1) * v; } });
    const mu = {}; syms.forEach((s) => { mu[s] = d3.mean(ret[s]); });
    const cov = (a, b) => d3.sum(ret[a].map((x, i) => (x - mu[a]) * (ret[b][i] - mu[b]))) / (T - 1);
    const C = {}; syms.forEach((a) => { C[a] = {}; syms.forEach((b) => { C[a][b] = cov(a, b) * h; }); });
    const sig = Math.sqrt(Math.max(0, d3.sum(syms, (a) => d3.sum(syms, (b) => (exp[a] || 0) * (exp[b] || 0) * C[a][b]))));
    const z = Q.ninv(MR.conf / 100), pVaR = z * sig;
    const contrib = syms.map((a) => ({ s: a, e: exp[a] || 0, c: sig > 0 ? z * (exp[a] || 0) * d3.sum(syms, (b) => (exp[b] || 0) * C[a][b]) / sig : 0, vol: Math.sqrt(C[a][a] / h) * Math.sqrt(S.freq === 'weekly' ? 52 : 252) }));
    const gross = d3.sum(MR.pos, (p) => p[1] === 'lin' ? Math.abs(num(p[2], 0)) : 0);
    return { S, syms, dates, scen, hVaR, es, pVaR, contrib, exp, gross, freq: S.freq, h, pnl, last };
  }
  const STRESS = [['Lira shock: USD/TRY +20%, BIST −15%', { 'USDTRY=X': 0.2, 'EURTRY=X': 0.2, 'XU100.IS': -0.15 }], ['Global risk-off: equities −20%, HY −8%, gold +5%, USTs +4%', { 'SPY': -0.2, 'QQQ': -0.25, 'IWM': -0.25, 'EEM': -0.2, 'HYG': -0.08, 'LQD': -0.03, 'GLD': 0.05, 'GC=F': 0.05, 'TLT': 0.04, 'IEF': 0.02, 'XU100.IS': -0.2, 'USDTRY=X': 0.08, 'EMB': -0.08 }],
    ['Rates +100 bp (US)', { 'TLT': -0.16, 'IEF': -0.075, 'LQD': -0.08, 'HYG': -0.035, 'EMB': -0.07, 'SPY': -0.05, 'QQQ': -0.08 }], ['Oil +30%', { 'CL=F': 0.3, 'SPY': -0.03, 'USDTRY=X': 0.03 }], ['Dollar +10%', { 'EURUSD=X': -0.1, 'USDTRY=X': 0.1, 'EURTRY=X': 0, 'GLD': -0.05, 'GC=F': -0.05, 'EEM': -0.08 }],
    ['Aug 2018 replay: USD/TRY +40%, BIST −20%', { 'USDTRY=X': 0.4, 'EURTRY=X': 0.4, 'XU100.IS': -0.2, 'EEM': -0.05 }]];
  dash.draw('mars-ctl', (box) => {
    box.replaceChildren(); const S = series();
    const s1 = el('select'); [['TRY', 'TRY'], ['USD', 'USD']].forEach(([v, t]) => s1.appendChild(el('option', { value: v, text: t }))); s1.value = MR.base;
    const s2 = el('select'); [[95, '95%'], [99, '99%']].forEach(([v, t]) => s2.appendChild(el('option', { value: v, text: t }))); s2.value = MR.conf;
    const s3 = el('select'); [[1, '1 day'], [5, '1 week'], [10, '10 days']].forEach(([v, t]) => s3.appendChild(el('option', { value: v, text: t }))); s3.value = MR.hz;
    [[s1, 'base'], [s2, 'conf'], [s3, 'hz']].forEach(([s, k]) => s.addEventListener('change', () => { MR[k] = k === 'base' ? s.value : +s.value; marsDraw(); }));
    box.append(el('label', { text: 'Base currency' }, [s1]), el('label', { text: 'Confidence' }, [s2]), el('label', { text: 'Horizon' }, [s3]), el('div', { cls: 'mu', text: 'History: ' + (S.freq === 'daily' ? 'daily, 1 year (' + (S.asof || '') + ')' : 'weekly fallback, ~6 months (daily history arrives with the first options.py run)') }));
  });
  const marsDraw = () => ['mars-pos', 'mars-out', 'mars-contrib', 'mars-stress', 'mars-hist'].forEach((n) => dash.draw(n));
  dash.draw('mars-pos', (tb) => {
    tb.replaceChildren(); const S = series();
    MR.pos.forEach((p, i) => { const tr = tb.insertRow();
      const fs = el('select'); FAC.forEach(([s, n]) => fs.appendChild(el('option', { value: s, text: n + (S.s[s] ? '' : ' (no history)') }))); fs.value = p[0];
      const ks = el('select'); [['lin', 'Linear (value)'], ['opt', 'Option (contracts ×100)']].forEach(([v, t]) => ks.appendChild(el('option', { value: v, text: t }))); ks.value = p[1];
      const am = el('input', { type: 'text', value: p[2] }), cp = el('select'); [['call', 'Call'], ['put', 'Put']].forEach(([v, t]) => cp.appendChild(el('option', { value: v, text: t }))); cp.value = p[3] || 'call';
      const kk = el('input', { type: 'text', value: p[4], placeholder: 'K/S' }), dd = el('input', { type: 'text', value: p[5], placeholder: 'days' }), del = el('button', { text: '×', title: 'Remove' });
      [[fs, 0], [ks, 1], [am, 2], [cp, 3], [kk, 4], [dd, 5]].forEach(([e, k]) => { e.addEventListener('change', () => { p[k] = e.value; marsDraw(); }); const td = tr.insertCell(); td.appendChild(e); });
      del.addEventListener('click', () => { MR.pos.splice(i, 1); marsDraw(); }); tr.insertCell().appendChild(del);
      if (p[1] === 'lin') { cp.disabled = true; kk.disabled = true; dd.disabled = true; } });
    const tr = tb.insertRow(), add = el('button', { text: '+ Add position' }); add.addEventListener('click', () => { MR.pos.push(['SPY', 'lin', 1e6, '', '', '']); marsDraw(); }); const td = tr.insertCell(); td.colSpan = 7; td.appendChild(add);
  });
  dash.draw('mars-out', (box) => {
    const r = marsCalc(); if (!r) { box.textContent = 'No history for these factors yet.'; return; } if (r.err) { box.textContent = r.err; return; }
    kvGrid(box, [['Historical VaR ' + MR.conf + '%', N(r.hVaR, 0) + ' ' + MR.base], ['Expected shortfall', N(r.es, 0) + ' ' + MR.base], ['Parametric VaR ' + MR.conf + '%', N(r.pVaR, 0) + ' ' + MR.base], ['Gross linear exposure', N(r.gross, 0) + ' ' + MR.base],
      ['VaR / gross', r.gross ? N(r.hVaR / r.gross * 100, 2) + '%' : '—'], ['Scenarios', r.scen.length + ' ' + r.freq + ' moves'], ['Horizon', MR.hz + (MR.hz === 1 ? ' day' : ' days')], ['Window', r.dates[0] + ' → ' + r.dates[r.dates.length - 1]]]);
  });
  dash.draw('mars-contrib', (tb) => {
    tb.replaceChildren(); const r = marsCalc(); if (!r || r.err) return;
    r.contrib.sort((a, b) => b.c - a.c).forEach((x) => { const tr = tb.insertRow(); cell(tr, (FAC.find((f) => f[0] === x.s) || [x.s, x.s])[1], 'hi'); cell(tr, N(x.e, 0), 'r'); cell(tr, N(x.vol * 100, 1) + '%', 'r mu'); cell(tr, N(x.c, 0), 'r yl'); cell(tr, r.pVaR ? N(x.c / r.pVaR * 100, 1) + '%' : '—', 'r'); });
  });
  dash.draw('mars-stress', (tb) => {
    tb.replaceChildren(); const r = marsCalc(); if (!r || r.err) return;
    STRESS.forEach(([n, sh]) => { const lr = {}; Object.entries(sh).forEach(([k, v]) => { lr[k] = Math.log(1 + v); }); const pl = MR.pos.reduce((a, p) => a + (p[1] === 'lin' || r.S.s[p[0]] ? r.pnl(p, lr) : 0), 0);
      const tr = tb.insertRow(); cell(tr, n, 'hi'); const c = cell(tr, N(pl, 0) + ' ' + MR.base, 'r'); c.className = 'r ' + (pl >= 0 ? 'up' : 'dn'); cell(tr, r.gross ? N(pl / r.gross * 100, 2) + '%' : '—', 'r mu'); });
  });
  dash.draw('mars-hist', (el2) => {
    const r = marsCalc(); if (!r || r.err) { el2.replaceChildren(); return; }
    const pts = r.dates.slice(1).map((d, i) => ({ x: TT.parseD(d), y: r.scen[i] })).filter((p) => p.x);
    TT.bars(el2, pts, { label: 'Portfolio P&L on each historical move (' + MR.base + ', ' + MR.hz + '-day horizon), VaR line = −' + N(r.hVaR, 0), signColor: true, height: 180, yFmt: (v) => N(v / 1000, 0) + 'k', tipFmt: (v) => N(v, 0) + ' ' + MR.base, refs: [{ y: -r.hVaR, label: 'VaR ' + MR.conf + '%' }] });
  });
})();
