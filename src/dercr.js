// Derivatives (volatility monitor, index & FX futures basis) and Credit (Türkiye loan rates, loan growth, non-performing loans).
(function () {
  const P = window.TTparse;
  ['volq1', 'volq2', 'volh', 'spxd'].forEach((id) => dash.loader(id, { description: '', fn: P.tsv }));
  ['cr_rates', 'cr_loans'].forEach((id) => dash.loader(id, { description: '', fn: P.md() }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const R2 = (v) => isN(v) ? Math.round(v * 100) / 100 : null;
  const asof = () => { const m = /(\d{2})\.(\d{2})\.(\d{4})/.exec(String(window.TT_ASOF || '')); return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : new Date(); };
  const hist = (h, sym) => { const r = (h || []).find((x) => x.symbol === sym); return r && Array.isArray(r.data) ? r.data.filter((d) => isN(d.close)).map((d) => ({ date: String(d.date).slice(0, 10), close: d.close })) : []; };

  // ---- Volatility ----
  const VOL = { '^VIX9D': ['S&P 500 · 9-day', 'Equity', 9], '^VIX': ['S&P 500 · 30-day (VIX)', 'Equity', 30], '^VIX3M': ['S&P 500 · 3-month', 'Equity', 93], '^VIX6M': ['S&P 500 · 6-month', 'Equity', 182], '^VIX1Y': ['S&P 500 · 1-year', 'Equity', 365],
    '^VXN': ['Nasdaq 100', 'Equity', 30], '^VXD': ['Dow Jones', 'Equity', 30], '^VXEEM': ['Emerging markets (EEM)', 'Equity', 30], '^VVIX': ['Vol of VIX (VVIX)', 'Vol-of-vol', 30], '^SKEW': ['S&P 500 tail skew (SKEW)', 'Skew', 30],
    '^MOVE': ['US Treasury (MOVE)', 'Rates', 30], '^VXTLT': ['20Y+ Treasury ETF (TLT)', 'Rates', 30], '^OVX': ['Crude oil (USO)', 'Commodities', 30], '^GVZ': ['Gold (GLD)', 'Commodities', 30], '^VXSLV': ['Silver (SLV)', 'Commodities', 30] };
  window.DVOL = VOL;
  dash.calc('dv_tbl', { inputs: ['volq1', 'volq2', 'volh'], title: 'dv_tbl', fn: (a, b, h) => [].concat(a || [], b || []).filter((q) => isN(q.current_price) && VOL[q.symbol]).map((q) => {
    const s = hist(h, q.symbol), back = (k) => window.TTback(h, q.symbol, k);
    const hi = isN(q.week_52_high) && q.week_52_high > 0 ? q.week_52_high : null, lo = isN(q.week_52_low) && q.week_52_low > 0.3 * q.current_price ? q.week_52_low : null; // Yahoo occasionally reports an impossible 52-week low (VXD 2.4)
    return { sym: q.symbol, name: VOL[q.symbol][0], cls: VOL[q.symbol][1], days: VOL[q.symbol][2], v: q.current_price, hi, lo, pct52: hi && lo && hi > lo ? R2((q.current_price - lo) / (hi - lo) * 100) : null, w1: back('w1') != null ? R2(q.current_price - back('w1')) : null, m1: back('m1') != null ? R2(q.current_price - back('m1')) : null, spark: s.map((x) => x.close) };
  }) });
  dash.calc('dv_term', { inputs: ['dv_tbl'], title: 'dv_term', fn: (t) => (t || []).filter((r) => /^\^VIX(9D|3M|6M|1Y)?$/.test(r.sym)).sort((a, b) => a.days - b.days) });
  // Realised vs implied
  dash.calc('dv_rv', { inputs: ['spxd', 'dv_tbl'], title: 'dv_rv', fn: (h, t) => {
    const imp = (s) => ((t || []).find((r) => r.sym === s) || {}).v;
    return [['^GSPC', 'S&P 500', '^VIX'], ['^NDX', 'Nasdaq 100', '^VXN']].map(([sym, name, vs]) => {
      const s = hist(h, sym); const r = []; for (let i = 1; i < s.length; i++) r.push(Math.log(s[i].close / s[i - 1].close));
      const rv = (n) => { const x = r.slice(-n); if (x.length < Math.min(n, 5)) return null; const m = d3.mean(x); return R2(Math.sqrt(d3.sum(x.map((v) => (v - m) ** 2)) / (x.length - 1)) * Math.sqrt(252) * 100); };
      const big = r.length ? R2(d3.max(r.map(Math.abs)) * 100) : null;
      const roll = s.map((p, i) => { if (i < 10) return null; const x = r.slice(i - 10, i); const m = d3.mean(x); return { date: p.date, rv10: R2(Math.sqrt(d3.sum(x.map((v) => (v - m) ** 2)) / (x.length - 1)) * Math.sqrt(252) * 100) }; }).filter(Boolean);
      const iv = imp(vs), rv20 = rv(20);
      return { sym, name, implied: iv, implied_sym: vs, rv10: rv(10), rv20, vrp: isN(iv) && isN(rv20) ? R2(iv - rv20) : null, maxmove: big, n: r.length, roll, move1d: isN(iv) ? R2(iv / Math.sqrt(252)) : null };
    });
  } });

  // ---- Futures basis ----
  const thirdFri = (y, m) => { const d = new Date(Date.UTC(y, m, 1)); const off = (5 - d.getUTCDay() + 7) % 7; return new Date(Date.UTC(y, m, 1 + off + 14)); };
  const nextQ = (t) => { for (let k = 0; k < 6; k++) { const y = t.getUTCFullYear() + Math.floor((t.getUTCMonth() + k) / 12), m = (t.getUTCMonth() + k) % 12; if (m % 3 !== 2) continue; const e = thirdFri(y, m); if (e > t) return e; } return null; };
  const fxExp = (e) => new Date(+e - 4 * 864e5); // CME FX futures stop two business days before the third Wednesday, i.e. the Monday before
  // assumed dividend yields (%, approximate; used only for the fair-basis column)
  const DIVY = { 'ES=F': 1.2, 'NQ=F': 0.7, 'YM=F': 1.7, 'RTY=F': 1.3, 'NKD=F': 1.6 };
  // Same-minute snapshot of CME futures (front and next quarterly) and cash from scripts/options.py. Calendar-spread carry
  // (next ÷ front) uses two futures quoted together, so it is free of the stale-cash problem; basis against cash is shown
  // only when the cash print is within 15 minutes of the futures print.
  const FB = () => { try { return JSON.parse((window.TT_RAW || {}).futbasis || 'null') || {}; } catch (e) { return {}; } };
  const futRows = (roots, fxMode, extra) => { const fb = FB(), px = fb.px || {}, con = fb.contracts || {}; const t0 = Date.parse((fb.asof || '').replace(' ', 'T') + ':00+03:00');
    return roots.map(([root, name, dv, pc]) => { const c = con[root]; if (!c || !c.legs || c.legs.length < 2) return null;
      const [l1, l2] = c.legs, p1 = px[l1[0]], p2 = px[l2[0]], cs = px[c.cash]; if (!p1) return null;
      const F1 = p1[0], F2 = p2 ? p2[0] : null, e1 = Date.parse(l1[1]), e2 = Date.parse(l2[1]), d1 = Math.max(1, Math.round((e1 - (isFinite(t0) ? t0 : Date.now())) / 864e5)), dd = Math.round((e2 - e1) / 864e5);
      let S = cs ? cs[0] : null; if (S != null && c.inv) S = 1 / S;
      const sync = cs && Math.abs(Date.parse(cs[1]) - Date.parse(p1[1])) <= 15 * 6e4;
      const lag2 = p2 ? Math.abs(Date.parse(p2[1]) - Date.parse(p1[1])) / 6e4 : null; const carry = isN(F2) && dd > 0 && lag2 <= 60 ? R2((F2 / F1 - 1) * 360 / dd * 100) : null;
      return Object.assign({ root, name, c1: l1[0].split('.')[0], c2: l2[0].split('.')[0], F1, F2, S: sync ? S : null, Sstale: !sync && S != null ? S : null, t1: p1[1], ts: cs ? cs[1] : null, d1, dd, carry,
        basis: sync ? R2(F1 - S) : null, basis_pct: sync ? R2((F1 / S - 1) * 100) : null, spread: isN(F2) && lag2 <= 60 ? F2 - F1 : null, old2: isN(F2) && lag2 > 60 ? p2[1] : null }, extra ? extra(dv, pc) : {}); }).filter(Boolean); };
  dash.calc('df_eq', { inputs: ['gq1'], title: 'df_eq', fn: (g) => { const tb = ((g || []).find((r) => r.symbol === '^IRX') || {}).current_price;
    return futRows([['ES', 'E-mini S&P 500', 1.2], ['NQ', 'E-mini Nasdaq 100', 0.7], ['YM', 'E-mini Dow', 1.7], ['RTY', 'E-mini Russell 2000', 1.3], ['NKD', 'Nikkei 225 (USD)', 1.6]], false, (dv) => ({ dy: dv, tbill: tb }))
      .map((r) => Object.assign(r, { fair: isN(r.S) && isN(tb) ? R2(r.S * (tb - r.dy) / 100 * r.d1 / 360) : null, div_implied: isN(tb) && isN(r.carry) ? R2(tb - r.carry) : null })); } });
  dash.calc('df_fx', { inputs: ['fi_policy'], title: 'df_fx', fn: (pol) => { const bis = (() => { try { return JSON.parse((window.TT_RAW || {}).mmdesk || 'null').us.policy; } catch (e) { return {}; } })(), P2 = (c) => c === 'CHE' ? (bis.CH || {}).rate : ((pol || []).find((r) => r.code === c) || {}).rate; const us = P2('USA');
    return futRows([['6E', 'EUR/USD', 0, 'XM'], ['6B', 'GBP/USD', 0, 'GBR'], ['6S', 'CHF/USD', 0, 'CHE'], ['6A', 'AUD/USD', 0, 'AUS'], ['6C', 'CAD/USD', 0, 'CAN']], true, (dv, pc) => ({ policy: isN(us) && isN(P2(pc)) ? R2(us - P2(pc)) : null })); } });

  // ---- Credit (Türkiye) ----
  const wk = (rows) => (rows || []).filter((r) => r.tarih).sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  dash.calc('cr_r', { inputs: ['cr_rates', 'inflation'], title: 'cr_r', fn: (rows, inf) => {
    const cs = (inf || []).filter((r) => isN(r.rate)).sort((a, b) => a.date < b.date ? -1 : 1);
    // CPI print in force for each week: the latest month that ended before the week (published early the next month)
    const cpiAt = (d) => { let c = null; cs.forEach((x) => { const t = TT.parseD(x.date); const pub = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 3)); if (pub <= TT.parseD(d)) c = x; }); return c; };
    return wk(rows).map((r) => { const cpi = cpiAt(r.tarih); return ({ date: r.tarih, cons: r.KTFTUK, gpl: r.KTF101, auto: r.KTF11, house: r.KTF12, comm: r.KTF17, comm_x: r.KTF18, comm_usd: r.KTF17_USD, comm_eur: r.KTF17_EUR, dep: r.TRY_MT06, dep_usd: r.USD_MT06,
      sp_comm: isN(r.KTF17) && isN(r.TRY_MT06) ? R2(r.KTF17 - r.TRY_MT06) : null, sp_cons: isN(r.KTFTUK) && isN(r.TRY_MT06) ? R2(r.KTFTUK - r.TRY_MT06) : null,
      real_comm: isN(r.KTF17) && cpi ? R2(((1 + r.KTF17 / 100) / (1 + cpi.rate / 100) - 1) * 100) : null, real_dep: isN(r.TRY_MT06) && cpi ? R2(((1 + r.TRY_MT06 / 100) / (1 + cpi.rate / 100) - 1) * 100) : null, cpi: cpi ? cpi.rate : null }); });
  } });
  const LK = { total: 'HPBITABLO6_1', cons: 'HPBITABLO6_2', house: 'HPBITABLO6_3', auto: 'HPBITABLO6_7', gpl: 'HPBITABLO6_11', card: 'HPBITABLO6_16', comm: 'HPBITABLO6_20', ccard: 'HPBITABLO6_33', npl_cons: 'HPBITABLO6_50', npl_comm: 'HPBITABLO6_55' };
  dash.calc('cr_l', { inputs: ['cr_loans'], title: 'cr_l', fn: (rows) => {
    const s = wk(rows);
    return s.map((r, i) => { const o = { date: r.tarih };
      Object.entries(LK).forEach(([k, c]) => { o[k] = isN(r[c]) ? r[c] * 1000 : null; const b13 = i >= 13 ? s[i - 13][c] : null, b52 = i >= 52 ? s[i - 52][c] : null; o[k + '_13'] = isN(r[c]) && isN(b13) && b13 ? R2((Math.pow(r[c] / b13, 52 / 13) - 1) * 100) : null; o[k + '_52'] = isN(r[c]) && isN(b52) && b52 ? R2((r[c] / b52 - 1) * 100) : null; });
      const nc = r[LK.npl_cons], nm = r[LK.npl_comm], c = r[LK.cons];
      o.npl_cons_r = isN(nc) && isN(c) ? R2(nc / (c + nc) * 100) : null; o.npl_comm_r = isN(nm) && isN(r[LK.comm]) ? R2(nm / (r[LK.comm] + nm) * 100) : null;
      o.npl_r = isN(nc) && isN(nm) && isN(r[LK.total]) ? R2((nc + nm) / (r[LK.total] + nc + nm) * 100) : null;
      return o; });
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const PC = (v, d) => !isN(v) ? '—' : sgn(v) + N(Math.abs(v), d == null ? 1 : d) + '%';
  const SN = (v, d) => !isN(v) ? '—' : sgn(v) + N(Math.abs(v), d == null ? 2 : d);
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.004); el.classList.toggle('dn', isN(v) && v < -0.004); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const D = (s) => TT.parseD(s);
  const spark = (td, s, color) => { s = (s || []).filter(isN); if (s.length < 2) return; const w = 70, h = 16; const x = d3.scaleLinear().domain([0, s.length - 1]).range([1, w - 1]); const e = d3.extent(s); const y = d3.scaleLinear().domain(e[0] === e[1] ? [e[0] - 1, e[0] + 1] : e).range([h - 2, 2]); d3.select(td).append('svg').attr('width', w).attr('height', h).attr('aria-hidden', 'true').append('path').attr('d', d3.line().x((v, i) => x(i)).y((v) => y(v))(s)).style('fill', 'none').style('stroke', color || '#ffa028').style('stroke-width', 1.3); };
  const pctBar = (td, p) => { if (!isN(p)) { td.textContent = '—'; return; } const w = 70; const s = d3.select(td).append('svg').attr('width', w).attr('height', 12).attr('aria-hidden', 'true'); s.append('rect').attr('x', 2).attr('y', 4).attr('width', w - 4).attr('height', 4).style('fill', '#2a2a2a'); s.append('rect').attr('x', 2).attr('y', 4).attr('width', (w - 4) * Math.max(0, Math.min(100, p)) / 100).attr('height', 4).style('fill', p > 75 ? '#ff4545' : p > 40 ? '#ffa028' : '#2ee66b'); };
  const V = (s) => rows('dv_tbl').find((r) => r.sym === s);
  const FBs = () => { try { return JSON.parse((window.TT_RAW || {}).futbasis || 'null') || {}; } catch (e) { return {}; } };
  const line = (name, id, specs, o) => dash.draw(name, (el) => { const s = rows(id); if (!s.length) return; TT.chart(el, specs.map(([lbl, k, color, w, dash2]) => ({ name: lbl, color, width: w || 1.8, dash: dash2, values: s.filter((r) => isN(r[k])).map((r) => ({ x: D(r.date), y: r[k] })) })).filter((x) => x.values.length), Object.assign({ height: 220, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, o || {})); });

  // ===== Derivatives KPIs =====
  kv('dv-k-term-c', () => { const a = V('^VIX'), b = V('^VIX3M'); const q = a && b ? a.v / b.v : null; return a && b && { text: 'VIX ÷ VIX3M = ' + N(q, 2) + (q >= 1.05 ? ', backwardation (stress)' : q > 1 ? ', slightly inverted (watch)' : ', contango (calm)'), tone: b.v - a.v }; });

  // VOL
  dash.draw('dv-term', (el) => { const t = rows('dv_term'); if (!t.length) return; TT.xy(el, [{ name: 'VIX term structure, today', color: '#ffa028', width: 2.4, dots: true, values: t.map((r) => ({ x: r.days, y: r.v })) }], { height: 220, xFmt: (v) => v + 'd', yFmt: (v) => N(v, 1), tipX: (v) => N(v, 0) + ' days', tipY: (v) => N(v, 2) }); });
  dash.draw('dv-table', (tb) => {
    tb.replaceChildren(); let g = null; const ord = ['Equity', 'Vol-of-vol', 'Skew', 'Rates', 'Commodities'];
    rows('dv_tbl').slice().sort((a, b) => ord.indexOf(a.cls) - ord.indexOf(b.cls) || a.days - b.days).forEach((r) => {
      if (r.cls !== g) { g = r.cls; const tr = tb.insertRow(); const td = cell(tr, g.toUpperCase(), 'am'); td.colSpan = 9; td.style.fontSize = '10px'; td.style.paddingTop = '6px'; }
      const tr = tb.insertRow(); cell(tr, r.sym.replace('^', ''), 'yl'); cell(tr, r.name, 'hi'); cell(tr, N(r.v, 2), 'r'); tone(cell(tr, SN(r.w1), 'r'), -(r.w1 || 0)); tone(cell(tr, SN(r.m1), 'r'), -(r.m1 || 0)); cell(tr, r.lo == null ? '—' : N(r.lo, 1), 'r mu'); cell(tr, r.hi == null ? '—' : N(r.hi, 1), 'r mu'); pctBar(tr.insertCell(), r.pct52); spark(tr.insertCell(), r.spark, '#ffa028');
    });
  });
  dash.draw('dv-rv', (tb) => {
    tb.replaceChildren();
    rows('dv_rv').forEach((r) => { const tr = tb.insertRow(); cell(tr, r.name, 'hi'); cell(tr, r.implied_sym.replace('^', '') + ' ' + N(r.implied, 2), 'r yl'); cell(tr, N(r.rv10, 1) + '%', 'r'); cell(tr, N(r.rv20, 1) + '%', 'r'); tone(cell(tr, SN(r.vrp, 1), 'r'), r.vrp); cell(tr, '±' + N(r.move1d, 2) + '%', 'r'); cell(tr, N(r.maxmove, 2) + '%', 'r mu'); });
  });
  dash.draw('dv-rvc', (el) => {
    let rh = null; try { rh = JSON.parse((window.TT_RAW || {}).risk_hist || 'null'); } catch (e) { rh = null; } const S = (rh && rh.series) || {};
    const rv20 = (px) => { const out = []; for (let i = 21; i < px.length; i++) { const r = []; for (let j = i - 19; j <= i; j++) r.push(Math.log(px[j][1] / px[j - 1][1])); const m = d3.mean(r); out.push({ x: D(px[i][0]), y: Math.sqrt(d3.sum(r.map((v) => (v - m) ** 2)) / 19) * Math.sqrt(252) * 100 }); } return out; };
    const lv = (k) => (S[k] || []).map((p) => ({ x: D(p[0]), y: p[1] }));
    if (S['^VIX'] && S.SPY) { TT.chart(el, [{ name: 'VIX', color: '#ffa028', width: 2, values: lv('^VIX') }, { name: 'S&P 500 realised 20D', color: '#ffa028', width: 1.4, dash: true, values: rv20(S.SPY) },
      { name: 'VXN', color: '#3cc8f0', width: 1.6, values: lv('^VXN') }, { name: 'Nasdaq 100 realised 20D', color: '#3cc8f0', width: 1.2, dash: true, values: S.QQQ ? rv20(S.QQQ) : [] }].filter((x) => x.values.length), { height: 220, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }); return; }
    const r = rows('dv_rv'); if (!r.length) return; // fallback until the first options.py run: one month of closes
    TT.chart(el, [{ name: 'S&P 500 realised vol, 10-day', color: '#ffa028', width: 2, values: r[0].roll.map((p) => ({ x: D(p.date), y: p.rv10 })) }], { height: 200, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });

  // FMON
  dash.draw('df-eq', (tb) => {
    tb.replaceChildren(); const r = rows('df_eq'); if (!r.length) { const td = tb.insertRow().insertCell(); td.colSpan = 12; td.className = 'mu'; td.textContent = 'Waiting for the futures snapshot (scripts/options.py, GitHub Actions, US session).'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); cell(tr, x.root, 'yl'); cell(tr, x.name, 'hi'); cell(tr, x.c1, 'mu'); cell(tr, N(x.F1, 2), 'r');
      const sc = cell(tr, isN(x.S) ? N(x.S, 2) : '—', 'r mu'); if (!isN(x.S)) sc.title = 'Cash market not trading at the snapshot time, so no basis is shown';
      tone(cell(tr, isN(x.basis) ? SN(x.basis, 2) : '—', 'r'), x.basis); cell(tr, isN(x.fair) ? SN(x.fair, 1) : '—', 'r mu'); cell(tr, x.d1 + 'd', 'r mu');
      cell(tr, x.c2 + ' ' + N(x.F2, 2), 'r mu'); tone(cell(tr, PC(x.carry, 2), 'r yl'), 0); cell(tr, isN(x.tbill) ? N(x.tbill, 2) + '%' : '—', 'r mu'); cell(tr, PC(x.div_implied, 2), 'r'); });
  });
  dash.draw('df-fx', (tb) => {
    tb.replaceChildren(); const r = rows('df_fx'); if (!r.length) { const td = tb.insertRow().insertCell(); td.colSpan = 9; td.className = 'mu'; td.textContent = 'Waiting for the futures snapshot.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); cell(tr, x.root, 'yl'); cell(tr, x.name, 'hi'); cell(tr, x.c1 + ' ' + N(x.F1, 4), 'r'); const c2 = cell(tr, x.c2 + ' ' + N(x.F2, 4) + (x.old2 ? '*' : ''), 'r mu'); if (x.old2) c2.title = 'Last traded ' + x.old2.replace('T', ' ').replace('Z', ' UTC') + ', too long before the front contract for a rate gap'; cell(tr, isN(x.S) ? N(x.S, 4) : isN(x.Sstale) ? N(x.Sstale, 4) : '—', 'r mu');
      tone(cell(tr, isN(x.spread) ? SN(x.spread * 1e4, 1) : '—', 'r'), x.spread); cell(tr, x.dd + 'd', 'r mu'); tone(cell(tr, PC(x.carry, 2), 'r yl'), x.carry); cell(tr, isN(x.policy) ? SN(x.policy, 2) + '%' : '—', 'r');
      const gap = isN(x.carry) && isN(x.policy) ? x.carry - x.policy : null; cell(tr, isN(gap) ? SN(gap, 2) : '—', 'r mu'); });
  });
  dash.draw('df-asof', (el) => { const fb = FBs(); el.textContent = fb.asof ? 'Snapshot ' + fb.asof + ' Istanbul · ' + fb.source : 'Waiting for the first snapshot (GitHub Actions, weekdays during the US session).'; });

  // ===== Credit KPIs =====
  const LR = (id, k) => { const v = rows(id).filter((r) => isN(r[k])); return v.length ? v[v.length - 1] : null; };
  const PR = (id, k, n) => { const v = rows(id).filter((r) => isN(r[k])); return v.length > n ? v[v.length - 1 - n] : null; };
  const wkd = (r) => r ? TT.dShort(D(r.date)) : '';
  [['cr-k-comm', 'comm', 'TL commercial loans'], ['cr-k-cons', 'cons', 'TL consumer loans'], ['cr-k-dep', 'dep', 'TL deposits']].forEach(([n, k, lbl]) => {
    kv(n, () => { const r = LR('cr_r', k); return r && { text: N(r[k], 2) + '%' }; });
    kv(n + '-c', () => { const r = LR('cr_r', k), p = PR('cr_r', k, 4); return r && { text: lbl + ' · ' + SN(p ? r[k] - p[k] : null, 2) + ' 4W · ' + wkd(r), tone: p ? -(r[k] - p[k]) : 0 }; });
  });
  kv('cr-k-sp', () => { const r = LR('cr_r', 'sp_comm'); return r && { text: N(r.sp_comm * 100, 0) + 'bp' }; });
  kv('cr-k-sp-c', () => { const r = LR('cr_r', 'real_comm'); return r && { text: 'commercial − deposit · real loan rate ' + N(r.real_comm, 1) + '%' }; });
  kv('cr-k-gr', () => { const r = LR('cr_l', 'total_13'); return r && { text: N(r.total_13, 1) + '%' }; });
  kv('cr-k-gr-c', () => { const r = LR('cr_l', 'total_52'); return r && { text: 'loan growth 13W ann. · y/y ' + N(r.total_52, 1) + '%' }; });
  kv('cr-k-npl', () => { const r = LR('cr_l', 'npl_r'); return r && { text: N(r.npl_r, 2) + '%' }; });
  kv('cr-k-npl-c', () => { const r = LR('cr_l', 'npl_r'), p = PR('cr_l', 'npl_r', 13); return r && { text: 'NPL ratio · ' + SN(p ? r.npl_r - p.npl_r : null, 2) + 'pp 13W', tone: p ? -(r.npl_r - p.npl_r) : 0 }; });

  // TRCR
  line('cr-rates', 'cr_r', [['Consumer (GPL + auto + housing)', 'cons', '#ffa028', 2], ['General-purpose incl. overdraft', 'gpl', '#ff6b6b', 1.4, true], ['Housing', 'house', '#2ee66b', 1.6], ['Auto', 'auto', '#7fd4ff', 1.2, true], ['Commercial', 'comm', '#c86bff', 2], ['TL deposits (all maturities)', 'dep', '#ffd23c', 2]], { height: 240 });
  line('cr-spread', 'cr_r', [['Commercial − deposit', 'sp_comm', '#c86bff', 2], ['Consumer − deposit', 'sp_cons', '#ffa028', 2]], { height: 190, yFmt: (v) => N(v, 0) + 'pp', tipFmt: (v) => N(v, 2) + 'pp' });
  line('cr-fx', 'cr_r', [['USD commercial loans', 'comm_usd', '#3cc8f0', 2], ['EUR commercial loans', 'comm_eur', '#2ee66b', 1.6], ['USD deposits', 'dep_usd', '#ffd23c', 1.6, true]], { height: 190, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%' });
  dash.draw('cr-rtab', (tb) => {
    tb.replaceChildren(); const s = rows('cr_r'); if (!s.length) return; const a = s[s.length - 1], b = s[s.length - 5], c = s[s.length - 14], y = s[0];
    [['Consumer loans (GPL + auto + housing)', 'cons'], ['General-purpose incl. overdraft', 'gpl'], ['Auto loans', 'auto'], ['Housing loans', 'house'], ['Commercial loans', 'comm'], ['Commercial ex overdraft & corporate cards', 'comm_x'], ['Commercial loans, USD', 'comm_usd'], ['Commercial loans, EUR', 'comm_eur'], ['TL deposits', 'dep'], ['USD deposits', 'dep_usd']].forEach(([n, k]) => {
      const tr = tb.insertRow(); cell(tr, n, 'hi'); cell(tr, N(a[k], 2) + '%', 'r yl'); [b, c, y].forEach((p) => { const ch = p && isN(p[k]) && isN(a[k]) ? a[k] - p[k] : null; tone(cell(tr, SN(ch, 2), 'r'), ch == null ? null : -ch); }); spark(tr.insertCell(), s.map((r) => r[k]), '#ffa028');
    });
    const h = tb.closest('table').querySelector('thead tr'); if (h && y) h.children[4].textContent = 'Since ' + TT.dShort(D(y.date)) + ' ' + y.date.slice(2, 4);
  });
  dash.draw('cr-growth', (el) => { const s = rows('cr_l').filter((r) => isN(r.total_13)); if (!s.length) return; const f = (k, n, c, w, d2) => ({ name: n, color: c, width: w, dash: d2, values: s.filter((r) => isN(r[k])).map((r) => ({ x: D(r.date), y: r[k] })) }); TT.chart(el, [f('total_13', 'Total loans', '#ffd23c', 2.4), f('comm_13', 'Commercial', '#c86bff', 1.8), f('cons_13', 'Consumer', '#ffa028', 1.8), f('card_13', 'Personal credit cards', '#ff6b6b', 1.2, true), f('house_13', 'Housing', '#2ee66b', 1.2, true)], { height: 230, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }); });
  dash.draw('cr-gtab', (tb) => {
    tb.replaceChildren(); const s = rows('cr_l'); if (!s.length) return; const a = s[s.length - 1];
    [['Total loans to residents', 'total'], ['Commercial loans', 'comm'], ['Corporate credit cards', 'ccard'], ['Consumer loans', 'cons'], ['General-purpose loans', 'gpl'], ['Personal credit cards', 'card'], ['Housing loans', 'house'], ['Auto loans', 'auto'], ['NPL, consumer', 'npl_cons'], ['NPL, commercial & other', 'npl_comm']].forEach(([n, k]) => {
      const tr = tb.insertRow(); cell(tr, n, 'hi'); cell(tr, N(a[k] / 1e12, 2), 'r yl'); [['13', 40], ['52', 40]].forEach(([w]) => tone(cell(tr, PC(a[k + '_' + w]), 'r'), /npl/.test(k) ? -(a[k + '_' + w] || 0) : a[k + '_' + w])); cell(tr, a.total ? N(a[k] / a.total * 100, 1) + '%' : '—', 'r mu'); spark(tr.insertCell(), s.slice(-26).map((r) => r[k]), /npl/.test(k) ? '#ff6b6b' : '#ffa028');
    });
  });
  line('cr-npl', 'cr_l', [['NPL ratio, total', 'npl_r', '#ffd23c', 2.4], ['Consumer', 'npl_cons_r', '#ffa028', 1.8], ['Commercial & other', 'npl_comm_r', '#c86bff', 1.8]], { height: 220, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%' });
  line('cr-real', 'cr_r', [['Real commercial loan rate', 'real_comm', '#c86bff', 2], ['Real TL deposit rate', 'real_dep', '#ffd23c', 2]], { height: 190, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', refs: [{ y: 0, label: '0' }] });
})();
