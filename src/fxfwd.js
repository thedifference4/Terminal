// FX › FRD: market forwards from VİOP USD/TRY futures (data/fx_fwd.txt, fx_path.txt, fx_fwd_hist.txt; written by scripts/fxfwd.py on GitHub Actions).
// 1) curve: premium, implied annual depreciation, implied TRY yield by covered interest parity, forward-forward yields
// 2) CBRT path: piecewise-constant overnight rate fitted to the forward-forward yields; FedWatch-style meeting probabilities
// 3) lognormal USD/TRY distribution: P(S_T > K) = N(d2), d2 = (ln(F/K) − σ²T/2) / (σ√T), F = VİOP forward, σ = chosen volatility
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['fx_fwd', 'fx_path', 'fx_fwd_hist'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const BP = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 0) + ' bp' : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const meta = (id, k) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = new RegExp('^' + k + ':\\s*(.*)$', 'm').exec(t); if (!m) return null; const v = parseFloat(m[1]); return isFinite(v) && /^[-\d.]+$/.test(m[1].trim()) ? v : m[1].trim(); };
  const D = (s) => new Date(s + 'T00:00:00Z');
  const usd = () => rows('fx_fwd').filter((r) => r.pair === 'USDTRY' && isN(r.price)).sort((a, b) => a.days - b.days);
  const eur = () => rows('fx_fwd').filter((r) => r.pair === 'EURTRY' && isN(r.price)).sort((a, b) => a.days - b.days);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const lab = (r) => { const d = D(r.expiry); return MON[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2); };
  const dtx = (s) => { const d = D(s); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  // normal CDF (Abramowitz–Stegun 26.2.17)
  const Phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
  const PhiInv = (p) => { let lo = -8, hi = 8; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
  const st = { vol: 'long', custom: 10, mat: null, step: 100, K: null };
  const VOLS = [['long', 'Since 2004'], ['vol30', '30D'], ['vol90', '90D'], ['vol1y', '1Y'], ['vol_ewma', 'EWMA'], ['stress', 'Stress 15%'], ['custom', 'Custom']];
  const sigma = () => { if (st.vol === 'stress') return 15; if (st.vol === 'custom') return st.custom; if (st.vol === 'long') { const l = window.TTfxVol && window.TTfxVol(); return isN(l) ? l : 15; } const v = meta('fx_fwd', st.vol); return isN(v) ? v : null; };
  const pAbove = (F, K, s, T) => { if (!(F > 0 && K > 0 && s > 0 && T > 0)) return null; const sv = s / 100 * Math.sqrt(T); return Phi((Math.log(F / K) - sv * sv / 2) / sv); };
  const quant = (F, s, T, p) => { const sv = s / 100 * Math.sqrt(T); return F * Math.exp(-sv * sv / 2 + sv * PhiInv(p)); };
  const redrawAll = () => ['fp-prob', 'fp-fan', 'fp-k-vol', 'fp-k-vol-c', 'fp-ppk', 'fp-ppk-bars', 'fp-k-ppk', 'fp-k-ppk-c'].forEach((n) => window.TTredraw(n));
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r == null ? '—' : r; });

  // KPIs
  kv('fp-k-spot', () => { const v = meta('fx_fwd', 'spot_usdtry'); return isN(v) ? N(v, 4) : null; });
  kv('fp-k-spot-c', () => { const u = meta('fx_fwd', 'updated'); return u ? 'spot USD/TRY · ' + u : null; });
  kv('fp-k-front', () => { const r = usd()[0]; return r ? N(r.price, 4) : null; });
  kv('fp-k-front-c', () => { const r = usd()[0]; return r ? r.code + ' · ' + r.days + ' days · premium ' + PC(r.prem_pct, 2) : null; });
  kv('fp-k-dep', () => { const r = usd().find((x) => x.days >= 330) || usd().slice(-1)[0]; return r ? PC(r.ann_dep_pct) : null; });
  kv('fp-k-dep-c', () => { const r = usd().find((x) => x.days >= 330) || usd().slice(-1)[0]; return r ? 'implied annual TRY depreciation · ' + lab(r) + ' contract ' + N(r.price, 2) : null; });
  const nearC = () => usd().find((r) => r.days >= 20) || usd()[0]; // the last weeks of a contract turn one kuruş into hundreds of bp
  kv('fp-k-y', () => { const r = nearC(); return r && isN(r.implied_try_yield) ? N(r.implied_try_yield, 1) + '%' : null; });
  kv('fp-k-y-c', () => { const t = meta('fx_path', 'tlref'); const r = nearC(); return r ? 'implied TRY yield, ' + lab(r) + ' contract · TLREF ' + N(t, 2) + '%' + (isN(t) ? ' (gap ' + BP((r.implied_try_yield - t) * 100) + ')' : '') : null; });
  const stepOf = (m) => m.change_bp; // step measured from today's effective funding (TLREF ≈ AWFC), then meeting to meeting
  const onFx = () => { const p = document.getElementById('fx'); return p && !p.hidden; }, priced = () => { const o = rows('ois_path')[0]; return o && o.now && o.now.meets[0]; };
  kv('fp-k-ppk', () => { const om = onFx() && priced(); if (om) return N(om.policy, 2) + '%'; const m = rows('fx_path')[0]; return m ? BP(stepOf(m)) : null; });
  kv('fp-k-ppk-c', () => { const m = rows('fx_path')[0]; if (!m) return null; const pr = probs(stepOf(m), st.step); if (document.getElementById('fx') && !document.getElementById('fx').hidden) { const o = rows('ois_path')[0]; const om = o && o.now && o.now.meets[0]; const pol = meta('fx_path', 'policy');
    return 'rate after ' + dtx(m.meeting) + ' in bills and bonds · policy rate ' + N(pol, 2) + '% · VİOP fit ' + N(m.rate_after, 2) + '% (error ' + N(meta('fx_path', 'rmse_bp'), 0) + ' bp)'; }
    return dtx(m.meeting) + ' MPC · vs current funding rate · ' + pr.map((x) => N(x.p * 100, 0) + '%' + ' ' + x.lab).join(' / '); });
  kv('fp-k-vol', () => { const s = sigma(); return isN(s) ? N(s, 1) + '%' : null; });
  kv('fp-k-vol-c', () => { const j = meta('fx_fwd', 'jump_days_pct'); return 'annualised volatility (' + (VOLS.find((v) => v[0] === st.vol) || [0, ''])[1] + ') · 1Y realised ' + N(meta('fx_fwd', 'vol1y'), 1) + '%' + (isN(j) ? ' · days with |move| > 2%: ' + N(j, 1) + '%' : ''); });

  // Curve charts
  dash.draw('fp-curve', (el) => {
    const u = usd(); const S = meta('fx_fwd', 'spot_usdtry'); const today = meta('fx_fwd', 'updated');
    const t0 = today ? new Date(String(today).slice(0, 10) + 'T00:00:00Z') : null;
    const sp = isN(S) && t0 ? [{ x: t0, y: S }] : [];
    const e = eur(); const Se = meta('fx_fwd', 'spot_eurtry');
    TT.chart(el, [{ name: 'USD/TRY VİOP futures', color: '#ffa028', width: 2.4, dots: true, values: sp.concat(u.map((r) => ({ x: D(r.expiry), y: r.price }))) },
      { name: 'EUR/TRY VİOP futures', color: '#3cc8f0', width: 1.6, dots: true, values: (isN(Se) && t0 ? [{ x: t0, y: Se }] : []).concat(e.map((r) => ({ x: D(r.expiry), y: r.price }))) }],
    { height: 250, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 3), empty: 'No VİOP data: waiting for data/fx_fwd.txt (GitHub Actions).' });
  });
  // contracts with less than 10 mn TRY traded are left out of the yield chart: their last price is stale and the
  // forward-forward between neighbouring illiquid contracts swings by several hundred bp
  const LIQ_TL = 10e6, liquid = (r) => isN(r.volume_tl) && r.volume_tl >= LIQ_TL;
  dash.draw('fp-yield', (el) => {
    const u = usd().filter((r) => liquid(r) && isN(r.implied_try_yield)); const t = meta('fx_path', 'tlref');
    const ff = []; let pv = null; const t0 = D(String(meta('fx_fwd', 'updated')).slice(0, 10));
    u.forEach((r) => { const y1 = pv ? pv.implied_try_yield / 100 : 0, d1 = pv ? pv.days : 0; const f = ((1 + r.implied_try_yield / 100 * r.days / 365) / (1 + y1 * d1 / 365) - 1) * 365 / (r.days - d1) * 100;
      if (isFinite(f)) { ff.push({ x: pv ? D(pv.expiry) : t0, y: f }); ff.push({ x: D(r.expiry), y: f }); } pv = r; });
    TT.chart(el, [{ name: 'Implied TRY yield (to expiry)', color: '#ffd23c', width: 2.2, dots: true, values: u.map((r) => ({ x: D(r.expiry), y: r.implied_try_yield })) },
      { name: 'Forward-forward (period)', color: '#ff6b6b', width: 1.6, values: ff },
      { name: 'Implied annual depreciation', color: '#8a8aff', width: 1.4, dash: true, values: u.map((r) => ({ x: D(r.expiry), y: r.ann_dep_pct })) }],
    { height: 250, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', refs: isN(t) ? [{ y: t, label: 'TLREF ' + N(t, 2) + '%' }] : [] });
  });
  dash.draw('fp-tbl', (tb) => {
    tb.replaceChildren(); const r = usd().concat(eur());
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 11; td.className = 'mu'; td.textContent = 'No VİOP data.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); if (!liquid(x)) { tr.style.opacity = 0.5; tr.title = 'under 10 mn TRY traded: last price may be stale'; } const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const k = c(x.code, 'hi'); k.style.fontWeight = 700; c(dtx(x.expiry), 'mu'); c(String(x.days), 'r mu'); c(N(x.price, 4), 'r');
      const ch = c(PC(x.change, 2), 'r'); ch.classList.toggle('up', x.change > 0); ch.classList.toggle('dn', x.change < 0);
      c(isN(x.volume_tl) ? N(x.volume_tl / 1e6, 1) + ' mn' : '—', 'r mu'); c(PC(x.prem_pct, 2), 'r'); c(PC(x.ann_dep_pct, 1), 'r yl');
      c(isN(x.implied_try_yield) ? N(x.implied_try_yield, 2) + '%' : '—', 'r'); c(isN(x.fwd_fwd) ? N(x.fwd_fwd, 2) + '%' : '—', 'r mu'); });
  });

  // CBRT meeting path and probabilities
  function probs(chg, step) {
    if (!isN(chg)) return [];
    const a = Math.abs(chg) / step, n = Math.floor(a), f = a - n, sgn = chg < 0 ? '−' : '+';
    const name = (k) => k === 0 ? 'hold' : sgn + (k * step) + ' bp';
    const out = [{ lab: name(n + 1), p: f }, { lab: name(n), p: 1 - f }].filter((x) => x.p > 0.005);
    return out.sort((x, y) => y.p - x.p);
  }
  dash.draw('fp-ctl', (el) => {
    if (el.childElementCount) return;
    const lbl = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
    const btn = (t, key, val) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.k = key; b.setAttribute('aria-pressed', String(st[key] === val));
      b.addEventListener('click', () => { st[key] = val; el.querySelectorAll('button[data-k="' + key + '"]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); redrawAll(); }); el.appendChild(b); };
    lbl('Step:'); [50, 100, 150, 250].forEach((s) => btn(s + ' bp', 'step', s));
  });
  dash.draw('fp-ppk', (tb) => {
    tb.replaceChildren(); const r = rows('fx_path'); const pol = meta('fx_path', 'policy');
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 6; td.className = 'mu'; td.textContent = 'Path not available (no VİOP curve or TLREF).'; return; }
    r.forEach((m) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const stp = stepOf(m);
      const af = meta('fx_path', 'aofm'), cum = isN(af) ? Math.round((m.rate_after - af) * 100) : m.cum_bp;
      c(dtx(m.meeting), 'hi'); c(N(m.rate_after, 2) + '%', 'r'); const k = c(BP(cum), 'r'); k.classList.toggle('up', cum < 0); k.classList.toggle('dn', cum > 0); // as in PPK 1: lower rates green
      const a = c(BP(stp), 'r'); a.classList.toggle('up', stp < 0); a.classList.toggle('dn', stp > 0);
      c(isN(m.vs_policy_bp) ? BP(m.vs_policy_bp) : '—', 'r mu'); c(probs(stp, st.step).map((x) => N(x.p * 100, 0) + '%' + ' ' + x.lab).join(' · '), 'mu'); });
  });
  dash.draw('fp-ppk-bars', (el) => {
    const r = rows('fx_path'); if (!r.length) { el.replaceChildren(); return; }
    TT.hbars(el, r.map((m) => ({ label: dtx(m.meeting), v: stepOf(m), color: stepOf(m) < 0 ? '#2ee66b' : '#ff4545' })), { lw: 110, rh: 24, fmt: (v) => BP(v) });
  });
  kv('fp-path-note', () => { const b = meta('fx_path', 'basis'), e = meta('fx_path', 'rmse_bp'), n = meta('fx_path', 'n_obs'), t = meta('fx_path', 'tlref'), d = meta('fx_path', 'tlref_date'),
      pol = meta('fx_path', 'policy'), af = meta('fx_path', 'aofm'), bs = meta('fx_path', 'basis_src'), ff = meta('fx_path', 'free_first');
    if (!isN(b)) return null;
    return 'Today: policy rate ' + N(pol, 2) + '%, CBRT average funding cost ' + N(af, 2) + '%, TLREF ' + N(t, 2) + '% (' + d + '). The path starts from today\'s TLREF; the "Step" column is the change in the implied overnight rate at each meeting, the first one measured from today’s effective funding (AWFC ' + N(af, 2) + '%); “vs policy rate” compares the path with the official ' + N(pol, 2) + '% 1-week repo rate. ' +
      'VİOP implied yield − TLREF basis ' + BP(b * 100) + ' (' + bs + ') · ' + n + ' forward-forward observations · fit error ' + N(e, 0) + ' bp' +
      (isN(ff) ? ' · With a free basis the first meeting would come out at ' + N(ff, 2) + '% (old method: the basis absorbed the 300 bp corridor tightening).' : '') + (e > 75 ? ' · ⚠ weak fit: read the path as direction only.' : ''); });

  // Probability panel
  dash.draw('fp-pctl', (el) => {
    if (el.childElementCount) return;
    const lbl = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
    lbl('Volatility:');
    VOLS.forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.k = 'vol'; b.setAttribute('aria-pressed', String(st.vol === k));
      b.addEventListener('click', () => { st.vol = k; el.querySelectorAll('button[data-k="vol"]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); redrawAll(); }); el.appendChild(b); });
    const inp = document.createElement('input'); inp.type = 'number'; inp.step = '0.5'; inp.min = '0.5'; inp.value = String(st.custom); inp.title = 'Custom annual volatility, %'; inp.style.width = '60px'; inp.style.marginLeft = '4px';
    inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (v > 0) { st.custom = v; if (st.vol === 'custom') redrawAll(); } }); el.appendChild(inp);
    lbl('Strike (K):'); const k = document.createElement('input'); k.type = 'number'; k.step = '0.5'; k.placeholder = 'e.g. 60'; k.style.width = '80px';
    k.addEventListener('input', () => { const v = parseFloat(k.value); st.K = v > 0 ? v : null; window.TTredraw('fp-prob'); }); el.appendChild(k);
  });
  dash.draw('fp-prob', (tb) => {
    tb.replaceChildren(); const u = usd(); const s = sigma(); const S = meta('fx_fwd', 'spot_usdtry');
    const thead = tb.closest('table').tHead; const MULT = [0.98, 1.02, 1.05, 1.10, 1.20]; // P(> F) left out: about 50% by construction
    if (thead) { const h = thead.rows[0]; h.replaceChildren(); ['Expiry', 'Forward', 'P5', 'P25', 'Median', 'P75', 'P95'].concat(st.K ? ['P(> ' + N(st.K, 2) + ')'] : []).concat(MULT.map((m) => 'P(> F' + (m === 1 ? '' : (m > 1 ? '+' : '−') + N(Math.abs(m - 1) * 100, 0) + '%') + ')'))
      .forEach((t, i) => { const th = document.createElement('th'); th.textContent = t; if (i) th.className = 'r'; h.appendChild(th); }); }
    if (!u.length || !isN(s)) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 13; td.className = 'mu'; td.textContent = 'No data.'; return; }
    u.forEach((r) => { const T = r.days / 365, F = r.price; const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c(lab(r) + ' (' + r.days + 'd)', 'hi'); c(N(F, 2), 'r'); [0.05, 0.25, 0.5, 0.75, 0.95].forEach((p) => c(N(quant(F, s, T, p), 2), 'r' + (p === 0.5 ? '' : ' mu')));
      const cell = (K) => { const p = pAbove(F, K, s, T); const td = c(isN(p) ? N(p * 100, p < 0.01 ? 2 : 0) + '%' : '—', 'r'); if (isN(p)) td.style.background = 'rgba(255,160,40,' + (0.08 + 0.5 * p).toFixed(2) + ')'; td.title = 'K = ' + N(K, 2) + (isN(S) ? ' (vs spot ' + PC((K / S - 1) * 100) + ')' : ''); };
      if (st.K) cell(st.K); MULT.forEach((m) => cell(F * m)); });
  });
  dash.draw('fp-fan', (el) => {
    const u = usd(); const s = sigma(); const S = meta('fx_fwd', 'spot_usdtry'); const t0 = D(String(meta('fx_fwd', 'updated') || '').slice(0, 10));
    if (!u.length || !isN(s)) { el.replaceChildren(); return; }
    const band = (p) => [{ x: t0, y: S }].concat(u.map((r) => ({ x: D(r.expiry), y: quant(r.price, s, r.days / 365, p) })));
    TT.chart(el, [{ name: 'P95', color: '#ff4545', width: 1.2, dash: true, values: band(0.95) }, { name: 'P75', color: '#ffa028', width: 1.2, dash: true, values: band(0.75) },
      { name: 'Forward', color: '#ffd23c', width: 2.4, dots: true, values: [{ x: t0, y: S }].concat(u.map((r) => ({ x: D(r.expiry), y: r.price }))) },
      { name: 'P25', color: '#2ee66b', width: 1.2, dash: true, values: band(0.25) }, { name: 'P5', color: '#3cc8f0', width: 1.2, dash: true, values: band(0.05) }].concat(st.K ? [] : []),
    { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2), refs: st.K ? [{ y: st.K, label: 'K ' + N(st.K, 2) }] : [] });
  });
  dash.draw('fp-hist', (el) => {
    const h = rows('fx_fwd_hist').filter((r) => r.date);
    TT.chart(el, [{ name: 'Implied TRY yield, nearest contract with 20 days or more', color: '#ffd23c', width: 2, values: h.map((r) => ({ x: D(r.date), y: r.d1 >= 20 ? r.y1 : r.y2 })) },
      { name: 'Implied rate after next MPC', color: '#ff6b6b', width: 2, values: h.map((r) => ({ x: D(r.date), y: r.next_rate })) },
      { name: 'Implied rate at the end of the path', color: '#2ee66b', width: 1.6, dash: true, values: h.map((r) => ({ x: D(r.date), y: r.end_rate })) }],
    { height: 200, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', empty: 'History builds up: one row is added each day.' });
  });
})();
