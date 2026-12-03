// FX › FWDP: market forwards from VİOP USD/TRY futures (data/fx_fwd.txt, fx_path.txt, fx_fwd_hist.txt; written by scripts/fxfwd.py on GitHub Actions).
// 1) curve: premium, implied annual depreciation, implied TRY yield by covered interest parity, forward-forward yields
// 2) CBRT path: piecewise-constant overnight rate fitted to the forward-forward yields; FedWatch-style meeting probabilities
// 3) lognormal USD/TRY distribution: P(S_T > K) = N(d2), d2 = (ln(F/K) − σ²T/2) / (σ√T), F = VİOP forward, σ = chosen volatility
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['fx_fwd', 'fx_path', 'fx_fwd_hist'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const BP = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 0) + ' bp' : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const meta = (id, k) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = new RegExp('^' + k + ':\\s*(.*)$', 'm').exec(t); if (!m) return null; const v = parseFloat(m[1]); return isFinite(v) && /^[-\d.]+$/.test(m[1].trim()) ? v : m[1].trim(); };
  const D = (s) => new Date(s + 'T00:00:00Z');
  const usd = () => rows('fx_fwd').filter((r) => r.pair === 'USDTRY' && isN(r.price)).sort((a, b) => a.days - b.days);
  const eur = () => rows('fx_fwd').filter((r) => r.pair === 'EURTRY' && isN(r.price)).sort((a, b) => a.days - b.days);
  const MON = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const lab = (r) => { const d = D(r.expiry); return MON[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2); };
  const dtx = (s) => { const d = D(s); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  // normal CDF (Abramowitz–Stegun 26.2.17)
  const Phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
  const PhiInv = (p) => { let lo = -8, hi = 8; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
  const st = { vol: 'vol1y', custom: 10, mat: null, step: 100, K: null };
  const VOLS = [['vol30', '30G'], ['vol90', '90G'], ['vol1y', '1Y'], ['vol_ewma', 'EWMA'], ['stress', 'Stres %15'], ['custom', 'Özel']];
  const sigma = () => { if (st.vol === 'stress') return 15; if (st.vol === 'custom') return st.custom; const v = meta('fx_fwd', st.vol); return isN(v) ? v : null; };
  const pAbove = (F, K, s, T) => { if (!(F > 0 && K > 0 && s > 0 && T > 0)) return null; const sv = s / 100 * Math.sqrt(T); return Phi((Math.log(F / K) - sv * sv / 2) / sv); };
  const quant = (F, s, T, p) => { const sv = s / 100 * Math.sqrt(T); return F * Math.exp(-sv * sv / 2 + sv * PhiInv(p)); };
  const redrawAll = () => ['fp-prob', 'fp-fan', 'fp-k-vol', 'fp-k-vol-c', 'fp-ppk', 'fp-ppk-bars', 'fp-k-ppk', 'fp-k-ppk-c'].forEach((n) => window.TTredraw(n));
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r == null ? '—' : r; });

  // KPIs
  kv('fp-k-spot', () => { const v = meta('fx_fwd', 'spot_usdtry'); return isN(v) ? N(v, 4) : null; });
  kv('fp-k-spot-c', () => { const u = meta('fx_fwd', 'updated'); return u ? 'spot USD/TRY · ' + u : null; });
  kv('fp-k-front', () => { const r = usd()[0]; return r ? N(r.price, 4) : null; });
  kv('fp-k-front-c', () => { const r = usd()[0]; return r ? r.code + ' · ' + r.days + ' gün · prim ' + PC(r.prem_pct, 2) : null; });
  kv('fp-k-dep', () => { const r = usd().find((x) => x.days >= 330) || usd().slice(-1)[0]; return r ? PC(r.ann_dep_pct) : null; });
  kv('fp-k-dep-c', () => { const r = usd().find((x) => x.days >= 330) || usd().slice(-1)[0]; return r ? 'ima yıllık TL değer kaybı · ' + lab(r) + ' vadesi ' + N(r.price, 2) : null; });
  kv('fp-k-y', () => { const r = usd()[0]; return r && isN(r.implied_try_yield) ? '%' + N(r.implied_try_yield, 1) : null; });
  kv('fp-k-y-c', () => { const t = meta('fx_path', 'tlref'); const r = usd()[0]; return r ? 'ön vade ima TL getirisi · TLREF %' + N(t, 2) + (isN(t) ? ' (fark ' + BP((r.implied_try_yield - t) * 100) + ')' : '') : null; });
  const stepOf = (m) => isN(m.policy_step_bp) ? m.policy_step_bp : m.change_bp;
  kv('fp-k-ppk', () => { const m = rows('fx_path')[0]; return m ? BP(stepOf(m)) : null; });
  kv('fp-k-ppk-c', () => { const m = rows('fx_path')[0]; if (!m) return null; const pr = probs(stepOf(m), st.step); return dtx(m.meeting) + ' PPK · politika faizine göre · ' + pr.map((x) => '%' + N(x.p * 100, 0) + ' ' + x.lab).join(' / '); });
  kv('fp-k-vol', () => { const s = sigma(); return isN(s) ? '%' + N(s, 1) : null; });
  kv('fp-k-vol-c', () => { const j = meta('fx_fwd', 'jump_days_pct'); return 'yıllık oynaklık (' + (VOLS.find((v) => v[0] === st.vol) || [0, ''])[1] + ') · 1Y gerçekleşen %' + N(meta('fx_fwd', 'vol1y'), 1) + (isN(j) ? ' · |günlük| > %2 olan gün oranı %' + N(j, 1) : ''); });

  // Curve charts
  dash.draw('fp-curve', (el) => {
    const u = usd(); const S = meta('fx_fwd', 'spot_usdtry'); const today = meta('fx_fwd', 'updated');
    const t0 = today ? new Date(String(today).slice(0, 10) + 'T00:00:00Z') : null;
    const sp = isN(S) && t0 ? [{ x: t0, y: S }] : [];
    const e = eur(); const Se = meta('fx_fwd', 'spot_eurtry');
    TT.chart(el, [{ name: 'USD/TRY VİOP vadeli', color: '#ffa028', width: 2.4, dots: true, values: sp.concat(u.map((r) => ({ x: D(r.expiry), y: r.price }))) },
      { name: 'EUR/TRY VİOP vadeli', color: '#3cc8f0', width: 1.6, dots: true, values: (isN(Se) && t0 ? [{ x: t0, y: Se }] : []).concat(e.map((r) => ({ x: D(r.expiry), y: r.price }))) }],
    { height: 250, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 3), empty: 'VİOP verisi yok: data/fx_fwd.txt bekleniyor (GitHub Actions · KAP and VIOP feeds).' });
  });
  dash.draw('fp-yield', (el) => {
    const u = usd(); const t = meta('fx_path', 'tlref');
    const ff = []; let prev = null; u.forEach((r) => { if (isN(r.fwd_fwd)) { ff.push({ x: prev || D(String(meta('fx_fwd', 'updated')).slice(0, 10)), y: r.fwd_fwd }); ff.push({ x: D(r.expiry), y: r.fwd_fwd }); } prev = D(r.expiry); });
    TT.chart(el, [{ name: 'İma TL getirisi (vade sonuna kadar)', color: '#ffd23c', width: 2.2, dots: true, values: u.map((r) => ({ x: D(r.expiry), y: r.implied_try_yield })) },
      { name: 'Forward-forward (dönemlik)', color: '#ff6b6b', width: 1.6, values: ff },
      { name: 'Yıllık ima değer kaybı', color: '#8a8aff', width: 1.4, dash: true, values: u.map((r) => ({ x: D(r.expiry), y: r.ann_dep_pct })) }],
    { height: 250, yFmt: (v) => '%' + N(v, 0), tipFmt: (v) => '%' + N(v, 2), refs: isN(t) ? [{ y: t, label: 'TLREF %' + N(t, 2) }] : [] });
  });
  dash.draw('fp-tbl', (tb) => {
    tb.replaceChildren(); const r = usd().concat(eur());
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 11; td.className = 'mu'; td.textContent = 'VİOP verisi yok.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const k = c(x.code, 'hi'); k.style.fontWeight = 700; c(dtx(x.expiry), 'mu'); c(String(x.days), 'r mu'); c(N(x.price, 4), 'r');
      const ch = c(PC(x.change, 2), 'r'); ch.classList.toggle('up', x.change > 0); ch.classList.toggle('dn', x.change < 0);
      c(isN(x.volume_tl) ? N(x.volume_tl / 1e6, 1) + ' mn' : '—', 'r mu'); c(PC(x.prem_pct, 2), 'r'); c(PC(x.ann_dep_pct, 1), 'r yl');
      c(isN(x.implied_try_yield) ? '%' + N(x.implied_try_yield, 2) : '—', 'r'); c(isN(x.fwd_fwd) ? '%' + N(x.fwd_fwd, 2) : '—', 'r mu'); });
  });

  // CBRT meeting path and probabilities
  function probs(chg, step) {
    if (!isN(chg)) return [];
    const a = Math.abs(chg) / step, n = Math.floor(a), f = a - n, sgn = chg < 0 ? '−' : '+';
    const name = (k) => k === 0 ? 'sabit' : sgn + (k * step) + ' bp';
    const out = [{ lab: name(n + 1), p: f }, { lab: name(n), p: 1 - f }].filter((x) => x.p > 0.005);
    return out.sort((x, y) => y.p - x.p);
  }
  dash.draw('fp-ctl', (el) => {
    if (el.childElementCount) return;
    const lbl = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
    const btn = (t, key, val) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.k = key; b.setAttribute('aria-pressed', String(st[key] === val));
      b.addEventListener('click', () => { st[key] = val; el.querySelectorAll('button[data-k="' + key + '"]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); redrawAll(); }); el.appendChild(b); };
    lbl('Adım:'); [50, 100, 150, 250].forEach((s) => btn(s + ' bp', 'step', s));
  });
  dash.draw('fp-ppk', (tb) => {
    tb.replaceChildren(); const r = rows('fx_path'); const pol = meta('fx_path', 'policy');
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 6; td.className = 'mu'; td.textContent = 'Patika hesaplanamadı (VİOP eğrisi ya da TLREF yok).'; return; }
    r.forEach((m) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const stp = stepOf(m);
      c(dtx(m.meeting), 'hi'); c('%' + N(m.rate_after, 2), 'r'); c(isN(m.vs_policy_bp) ? BP(m.vs_policy_bp) : '—', 'r mu');
      const a = c(BP(stp), 'r'); a.classList.toggle('dn', stp < 0); a.classList.toggle('up', stp > 0);
      c(BP(m.change_bp), 'r mu'); c(probs(stp, st.step).map((x) => '%' + N(x.p * 100, 0) + ' ' + x.lab).join(' · '), 'mu'); });
  });
  dash.draw('fp-ppk-bars', (el) => {
    const r = rows('fx_path'); if (!r.length) { el.replaceChildren(); return; }
    TT.hbars(el, r.map((m) => ({ label: dtx(m.meeting), v: stepOf(m), color: stepOf(m) < 0 ? '#2ee66b' : '#ff4545' })), { lw: 110, rh: 24, fmt: (v) => BP(v) });
  });
  kv('fp-path-note', () => { const b = meta('fx_path', 'basis'), e = meta('fx_path', 'rmse_bp'), n = meta('fx_path', 'n_obs'), t = meta('fx_path', 'tlref'), d = meta('fx_path', 'tlref_date'),
      pol = meta('fx_path', 'policy'), af = meta('fx_path', 'aofm'), bs = meta('fx_path', 'basis_src'), ff = meta('fx_path', 'free_first');
    if (!isN(b)) return null;
    return 'Bugün: politika faizi %' + N(pol, 2) + ', TCMB ortalama fonlama maliyeti %' + N(af, 2) + ', TLREF %' + N(t, 2) + ' (' + d + '). Patika bugünkü TLREF\'ten başlar; "Adım" sütunu, TCMB\'nin toplantıdan sonra yeniden politika faiziyle fonladığı varsayımıyla ima politika faizindeki değişimdir (ilk toplantıda %' + N(pol, 2) + '\'e göre). ' +
      'VİOP ima getirisi − TLREF farkı ' + BP(b * 100) + ' (' + bs + ') · ' + n + ' forward-forward gözlem · uyum hatası ' + N(e, 0) + ' bp' +
      (isN(ff) ? ' · Farkı serbest bıraksaydık ilk toplantı sonrası %' + N(ff, 2) + ' çıkardı (eski yöntem: fark 300 bp\'lik koridor sıkılaştırmasını yutuyordu).' : '') + (e > 75 ? ' · ⚠ uyum zayıf, patika yalnızca yön göstergesidir.' : ''); });

  // Probability panel
  dash.draw('fp-pctl', (el) => {
    if (el.childElementCount) return;
    const lbl = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
    lbl('Oynaklık:');
    VOLS.forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.k = 'vol'; b.setAttribute('aria-pressed', String(st.vol === k));
      b.addEventListener('click', () => { st.vol = k; el.querySelectorAll('button[data-k="vol"]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); redrawAll(); }); el.appendChild(b); });
    const inp = document.createElement('input'); inp.type = 'number'; inp.step = '0.5'; inp.min = '0.5'; inp.value = String(st.custom); inp.title = 'Özel yıllık oynaklık, %'; inp.style.width = '60px'; inp.style.marginLeft = '4px';
    inp.addEventListener('input', () => { const v = parseFloat(inp.value); if (v > 0) { st.custom = v; if (st.vol === 'custom') redrawAll(); } }); el.appendChild(inp);
    lbl('Eşik kur (K):'); const k = document.createElement('input'); k.type = 'number'; k.step = '0.5'; k.placeholder = 'ör. 60'; k.style.width = '80px';
    k.addEventListener('input', () => { const v = parseFloat(k.value); st.K = v > 0 ? v : null; window.TTredraw('fp-prob'); }); el.appendChild(k);
  });
  dash.draw('fp-prob', (tb) => {
    tb.replaceChildren(); const u = usd(); const s = sigma(); const S = meta('fx_fwd', 'spot_usdtry');
    const thead = tb.closest('table').tHead; const MULT = [0.98, 1, 1.02, 1.05, 1.10, 1.20];
    if (thead) { const h = thead.rows[0]; h.replaceChildren(); ['Vade', 'Forward', 'P5', 'P25', 'Medyan', 'P75', 'P95'].concat(st.K ? ['P(> ' + N(st.K, 2) + ')'] : []).concat(MULT.map((m) => 'P(> F' + (m === 1 ? '' : (m > 1 ? '+' : '−') + N(Math.abs(m - 1) * 100, 0) + '%') + ')'))
      .forEach((t, i) => { const th = document.createElement('th'); th.textContent = t; if (i) th.className = 'r'; h.appendChild(th); }); }
    if (!u.length || !isN(s)) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 13; td.className = 'mu'; td.textContent = 'Veri yok.'; return; }
    u.forEach((r) => { const T = r.days / 365, F = r.price; const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c(lab(r) + ' (' + r.days + 'g)', 'hi'); c(N(F, 2), 'r'); [0.05, 0.25, 0.5, 0.75, 0.95].forEach((p) => c(N(quant(F, s, T, p), 2), 'r' + (p === 0.5 ? '' : ' mu')));
      const cell = (K) => { const p = pAbove(F, K, s, T); const td = c(isN(p) ? '%' + N(p * 100, p < 0.01 ? 2 : 0) : '—', 'r'); if (isN(p)) td.style.background = 'rgba(255,160,40,' + (0.08 + 0.5 * p).toFixed(2) + ')'; td.title = 'K = ' + N(K, 2) + (isN(S) ? ' (spota göre ' + PC((K / S - 1) * 100) + ')' : ''); };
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
    TT.chart(el, [{ name: 'Ön vade ima TL getirisi', color: '#ffd23c', width: 2, values: h.map((r) => ({ x: D(r.date), y: r.y1 })) },
      { name: 'Sonraki PPK sonrası ima oran', color: '#ff6b6b', width: 2, values: h.map((r) => ({ x: D(r.date), y: r.next_rate })) },
      { name: 'Patika sonu ima oran', color: '#2ee66b', width: 1.6, dash: true, values: h.map((r) => ({ x: D(r.date), y: r.end_rate })) }],
    { height: 200, yFmt: (v) => '%' + N(v, 0), tipFmt: (v) => '%' + N(v, 2), empty: 'Geçmiş birikiyor: her gün bir satır eklenir.' });
  });
})();
