// DERIVATIVES › BSM: Black-Scholes / Garman-Kohlhagen option pricer with Greeks, implied volatility and put-call parity.
// Defaults come from data already on the page: USD/TRY and EUR/TRY spot and the VİOP-implied TRY yield (fx_fwd), the US
// short rate, realised volatility, gram gold (cm_gold_try) and the BIST 100 level (bist). Everything else is computed here.
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 4 : d) + 'f')(v) : '—';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const meta = (id, k) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = new RegExp('^' + k + ':\\s*([-\\d.]+)\\s*$', 'm').exec(t); return m ? parseFloat(m[1]) : null; };
  const npdf = (x) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  const ncdf = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const p = npdf(x) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - p : p; };
  const simpleToCont = (y, days) => isN(y) && days > 0 ? Math.log(1 + y / 100 * days / 365) * 365 / days * 100 : null;

  function price(o) {  // o: S, K, T (years), sig (%), r (%), q (%), all continuous
    const S = o.S, K = o.K, T = Math.max(o.T, 1e-6), s = o.sig / 100, r = o.r / 100, q = o.q / 100;
    if (!(S > 0 && K > 0 && s > 0)) return null;
    const sq = s * Math.sqrt(T), d1 = (Math.log(S / K) + (r - q + s * s / 2) * T) / sq, d2 = d1 - sq;
    const dq = Math.exp(-q * T), dr = Math.exp(-r * T);
    const C = S * dq * ncdf(d1) - K * dr * ncdf(d2), P = K * dr * ncdf(-d2) - S * dq * ncdf(-d1);
    const g = dq * npdf(d1) / (S * sq), vega = S * dq * npdf(d1) * Math.sqrt(T) / 100;
    const thC = (-S * dq * npdf(d1) * s / (2 * Math.sqrt(T)) - r * K * dr * ncdf(d2) + q * S * dq * ncdf(d1)) / 365;
    const thP = (-S * dq * npdf(d1) * s / (2 * Math.sqrt(T)) + r * K * dr * ncdf(-d2) - q * S * dq * ncdf(-d1)) / 365;
    return { d1, d2, C, P, dC: dq * ncdf(d1), dP: dq * (ncdf(d1) - 1), g, vega, thC, thP, rhoC: K * T * dr * ncdf(d2) / 100, rhoP: -K * T * dr * ncdf(-d2) / 100,
      pC: ncdf(d2), pP: ncdf(-d2), F: S * Math.exp((r - q) * T), dr, dq };
  }
  function impliedVol(o, mkt, call) {
    if (!(mkt > 0)) return null; let lo = 0.01, hi = 400;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; const p = price(Object.assign({}, o, { sig: m })); const v = call ? p.C : p.P; if (v > mkt) hi = m; else lo = m; }
    const v = (lo + hi) / 2; return v > 399 || v < 0.02 ? null : v;
  }

  // underlyings and their defaults
  const front = () => rows('fx_fwd').filter((r) => r.pair === 'USDTRY' && isN(r.implied_try_yield)).sort((a, b) => a.days - b.days)[0];
  const tryRate = (days) => { const f = front(); return f ? simpleToCont(f.implied_try_yield, f.days) : 38; };
  const usdRate = () => { const v = meta('fx_fwd', 'usd_rate'); return isN(v) ? v : 4; };
  const fxVol = () => { const v = meta('fx_fwd', 'vol1y'); return Math.max(isN(v) ? v : 0, 8); };
  const UND = {
    usdtry: { name: 'USD/TRY (Garman-Kohlhagen)', S: () => meta('fx_fwd', 'spot_usdtry'), r: tryRate, q: usdRate, sig: fxVol, qLab: 'USD faizi %' },
    eurtry: { name: 'EUR/TRY (Garman-Kohlhagen)', S: () => meta('fx_fwd', 'spot_eurtry'), r: tryRate, q: () => 2, sig: () => Math.max(meta('fx_fwd', 'eur_vol90') || 0, 9), qLab: 'EUR faizi %' },
    gram: { name: 'Gram altın (TRY)', S: () => { const g = rows('cm_gold_try')[0]; return g ? g.gram : null; }, r: tryRate, q: () => 0, sig: () => 18, qLab: 'Kira / getiri %' },
    xu100: { name: 'BIST 100 endeksi', S: () => { const b = dash.data('bist'); const v = b.status === 'ok' && b.data ? parseFloat(b.data.value) : null; return isN(v) ? v : meta('bist', 'value'); }, r: tryRate, q: () => 2.5, sig: () => 30, qLab: 'Temettü verimi %' },
    custom: { name: 'Özel', S: () => 100, r: () => 38, q: () => 0, sig: () => 25, qLab: 'q (temettü / yabancı faiz) %' },
  };
  const st = { und: 'usdtry', S: null, K: null, days: 30, sig: null, r: null, q: null, mkt: null, mktType: 'call', view: 'value', init: false };
  const setDefaults = (keepK) => {
    const u = UND[st.und]; const S = u.S(); st.S = isN(S) ? +S.toFixed(4) : 100;
    if (!keepK) { const F = st.S * Math.exp(((u.r(st.days) || 0) - (u.q() || 0)) / 100 * st.days / 365); const step = st.S > 1000 ? 100 : st.S > 100 ? 1 : st.S > 10 ? 0.5 : 0.01; st.K = Math.round(F / step) * step; }
    st.r = +(u.r(st.days) || 0).toFixed(2); st.q = +(u.q() || 0).toFixed(2); st.sig = +(u.sig() || 20).toFixed(1);
  };
  const cur = () => price({ S: st.S, K: st.K, T: st.days / 365, sig: st.sig, r: st.r, q: st.q });
  const redraw = () => ['bs-greeks', 'bs-chart', 'bs-k-s', 'bs-k-s-c', 'bs-k-c', 'bs-k-c-c', 'bs-k-p', 'bs-k-p-c', 'bs-k-d', 'bs-k-d-c', 'bs-k-v', 'bs-k-v-c', 'bs-k-pcp', 'bs-k-pcp-c'].forEach((n) => window.TTredraw(n));
  const kv = (name, fn) => dash.draw(name, (el) => { if (!st.init) { setDefaults(); st.init = true; } let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r == null ? '—' : r; });
  const dp = () => st.S > 1000 ? 2 : 4;

  kv('bs-k-s', () => N(st.S, dp()));
  kv('bs-k-s-c', () => UND[st.und].name + ' · K ' + N(st.K, dp()) + ' · ' + st.days + ' gün · σ %' + N(st.sig, 1));
  kv('bs-k-c', () => { const p = cur(); return p ? N(p.C, dp()) : null; });
  kv('bs-k-c-c', () => { const p = cur(); return p ? 'kârda bitme olasılığı %' + N(p.pC * 100, 0) + ' (risk-nötr)' : null; });
  kv('bs-k-p', () => { const p = cur(); return p ? N(p.P, dp()) : null; });
  kv('bs-k-p-c', () => { const p = cur(); return p ? 'kârda bitme olasılığı %' + N(p.pP * 100, 0) : null; });
  kv('bs-k-d', () => { const p = cur(); return p ? N(p.dC, 3) + ' / ' + N(p.dP, 3) : null; });
  kv('bs-k-d-c', () => { const p = cur(); return p ? 'gamma ' + N(p.g, 5) + ' · dayanak +1 → call ' + (p.dC >= 0 ? '+' : '') + N(p.dC, 3) : null; });
  kv('bs-k-v', () => { const p = cur(); return p ? N(p.vega, dp()) : null; });
  kv('bs-k-v-c', () => { const p = cur(); return p ? 'oynaklık +1 puan → değer +' + N(p.vega, dp()) + ' · theta/gün ' + N(p.thC, dp()) : null; });
  kv('bs-k-pcp', () => { const p = cur(); return p ? N(p.C - p.P, dp()) : null; });
  kv('bs-k-pcp-c', () => { const p = cur(); return p ? 'C − P = (F − K)·e^(−rT) = ' + N((p.F - st.K) * p.dr, dp()) + ' · F ' + N(p.F, dp()) : null; });

  dash.draw('bs-form', (el) => {
    if (el.childElementCount) return;
    if (!st.init) { setDefaults(); st.init = true; }
    const field = (lab, key, step, opts) => { const l = document.createElement('label'); l.textContent = lab; let inp;
      if (opts) { inp = document.createElement('select'); opts.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; inp.appendChild(o); }); inp.value = st[key]; }
      else { inp = document.createElement('input'); inp.type = 'number'; inp.step = step; inp.value = st[key] == null ? '' : st[key]; }
      inp.dataset.k = key; l.appendChild(inp); el.appendChild(l); return inp; };
    const und = field('Dayanak', 'und', null, Object.entries(UND).map(([k, u]) => [k, u.name]));
    const inputs = [field('Spot (S)', 'S', 'any'), field('Kullanım fiyatı (K)', 'K', 'any'), field('Vadeye gün', 'days', '1'), field('Oynaklık σ %', 'sig', '0.5'),
      field('TL faizi r % (sürekli)', 'r', '0.1'), field('q %', 'q', '0.1'), field('Piyasa prim (IV için)', 'mkt', 'any'), field('Prim türü', 'mktType', null, [['call', 'Alım'], ['put', 'Satım']])];
    const qLab = inputs[5].parentNode; const setQ = () => { qLab.firstChild.textContent = UND[st.und].qLab; };
    const iv = document.createElement('div'); iv.className = 'mu'; iv.style.gridColumn = '1 / -1'; iv.style.fontSize = '11px'; el.appendChild(iv);
    const showIV = () => { const v = impliedVol({ S: st.S, K: st.K, T: st.days / 365, r: st.r, q: st.q }, st.mkt, st.mktType === 'call');
      iv.textContent = st.mkt ? (v ? 'İma oynaklık: %' + N(v, 2) + ' (piyasa primini veren σ) · ' : 'Bu prim modelle uyuşmuyor (arbitraj sınırı dışında) · ') : 'Bir piyasa primi girerseniz ima oynaklığı hesaplanır · ';
      iv.textContent += 'r varsayılanı VİOP ön vadeden çıkan ima TL faizi, sürekli bileşik.'; };
    const sync = () => inputs.forEach((i) => { i.value = st[i.dataset.k] == null ? '' : st[i.dataset.k]; });
    und.addEventListener('change', () => { st.und = und.value; setDefaults(); sync(); setQ(); showIV(); redraw(); });
    inputs.forEach((i) => i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', () => { const k = i.dataset.k; st[k] = i.tagName === 'SELECT' ? i.value : (i.value === '' ? null : parseFloat(i.value)); showIV(); redraw(); }));
    const rs = document.createElement('button'); rs.type = 'button'; rs.textContent = 'Varsayılanlara dön'; rs.style.alignSelf = 'end'; rs.addEventListener('click', () => { setDefaults(); st.mkt = null; sync(); showIV(); redraw(); }); el.appendChild(rs);
    setQ(); showIV();
  });
  dash.draw('bs-greeks', (tb) => {
    tb.replaceChildren(); if (!st.init) { setDefaults(); st.init = true; } const p = cur(); if (!p) return;
    const d = dp();
    [['Değer', N(p.C, d), N(p.P, d), 'Model fiyatı, dayanak birimi başına'], ['Delta', N(p.dC, 4), N(p.dP, 4), 'Dayanak 1 birim artınca değer değişimi; korunma oranı'],
      ['Gamma', N(p.g, 6), N(p.g, 6), 'Dayanak 1 birim artınca deltanın değişimi'], ['Vega', N(p.vega, d), N(p.vega, d), 'Oynaklık 1 puan artınca değer değişimi'],
      ['Theta (gün)', N(p.thC, d), N(p.thP, d), '1 gün geçince değer değişimi'], ['Rho', N(p.rhoC, d), N(p.rhoP, d), 'TL faizi 1 puan artınca değer değişimi'],
      ['Kârda bitme olasılığı', '%' + N(p.pC * 100, 1), '%' + N(p.pP * 100, 1), 'N(d₂) ve N(−d₂), risk-nötr'], ['d₁ / d₂', N(p.d1, 4), N(p.d2, 4), 'Formüldeki ara değerler'],
      ['Forward', N(p.F, d), N(p.F, d), 'F = S·e^((r−q)T); başabaş vade fiyatı']].forEach((r) => {
      const tr = tb.insertRow(); r.forEach((v, i) => { const td = tr.insertCell(); td.textContent = v; td.className = i === 0 ? 'hi' : i === 3 ? 'mu' : 'r'; }); });
  });
  dash.draw('bs-ctl', (el) => {
    if (el.childElementCount) return;
    [['value', 'Değer'], ['delta', 'Delta'], ['gamma', 'Gamma'], ['vega', 'Vega'], ['theta', 'Theta']].forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(st.view === k));
      b.addEventListener('click', () => { st.view = k; el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); window.TTredraw('bs-chart'); }); el.appendChild(b); });
  });
  dash.draw('bs-chart', (el) => {
    el.replaceChildren(); if (!st.init) { setDefaults(); st.init = true; } const p0 = cur(); if (!p0) return;
    const spread = Math.max(st.sig / 100 * Math.sqrt(Math.max(st.days, 1) / 365) * 3, 0.05);
    const xs = d3.range(0, 121).map((i) => st.K * (1 - spread + 2 * spread * i / 120));
    const at = (S) => price({ S, K: st.K, T: st.days / 365, sig: st.sig, r: st.r, q: st.q });
    const pick = { value: (p) => [p.C, p.P], delta: (p) => [p.dC, p.dP], gamma: (p) => [p.g, null], vega: (p) => [p.vega, null], theta: (p) => [p.thC, p.thP] }[st.view];
    const series = [{ name: st.view === 'value' ? 'Alım (bugün)' : 'Alım', color: '#2ee66b', pts: xs.map((S) => [S, pick(at(S))[0]]) }];
    if (pick(p0)[1] != null) series.push({ name: st.view === 'value' ? 'Satım (bugün)' : 'Satım', color: '#ff6b6b', pts: xs.map((S) => [S, pick(at(S))[1]]) });
    if (st.view === 'value') { series.push({ name: 'Alım vade sonu', color: '#2ee66b', dash: true, pts: xs.map((S) => [S, Math.max(S - st.K, 0)]) }); series.push({ name: 'Satım vade sonu', color: '#ff6b6b', dash: true, pts: xs.map((S) => [S, Math.max(st.K - S, 0)]) }); }
    const lg = d3.select(el).append('div').attr('class', 'tt-legend'); series.forEach((s) => lg.append('span').attr('class', s.dash ? 'dash' : null).style('--sw', s.color).text(s.name));
    const W = Math.max(320, el.clientWidth), H = 250, m = { t: 12, r: 14, b: 28, l: 58 };
    const all = series.flatMap((s) => s.pts.map((q) => q[1])).filter(isN);
    const x = d3.scaleLinear().domain(d3.extent(xs)).range([m.l, W - m.r]), y = d3.scaleLinear().domain(d3.extent(all)).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => N(v, Math.abs(v) < 0.1 ? 4 : 2)));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => N(v, st.K > 1000 ? 0 : 2)));
    [[st.K, 'K'], [st.S, 'S']].forEach(([v, t]) => { if (v >= x.domain()[0] && v <= x.domain()[1]) { svg.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', t === 'K' ? '#ffa028' : '#e8e8e8').style('stroke-dasharray', '3,3').style('opacity', 0.6); svg.append('text').attr('x', x(v) + 3).attr('y', m.t + 10).style('fill', '#8a8a8a').style('font-size', '10px').text(t); } });
    series.forEach((s) => svg.append('path').datum(s.pts.filter((q) => isN(q[1]))).attr('d', d3.line().x((q) => x(q[0])).y((q) => y(q[1]))).style('fill', 'none').style('stroke', s.color).style('stroke-width', s.dash ? 1.2 : 2).style('stroke-dasharray', s.dash ? '4,3' : null));
  });
})();
