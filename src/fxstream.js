// Live TRY stream between the 5-minute snapshots: a Binance market-data websocket (USDT/TRY and EUR/USDT, ~1 update per
// second) moves USD/TRY, EUR/TRY and the other TRY crosses on the page in real time. The stream is used only for the
// *change* since the latest Yahoo snapshot (anchor), so the levels stay Yahoo's: shown = snapshot × (USDT/TRY now ÷ USDT/TRY
// when the snapshot arrived). A new snapshot from live.js re-anchors. Redraws are limited to the visible tab, every ≥2 s.
(function () {
  if (location.protocol === 'file:' || !window.WebSocket) return;
  const URLS = ['wss://data-stream.binance.vision/stream?streams=usdttry@miniTicker/eurusdt@miniTicker',
    'wss://stream.binance.com:9443/stream?streams=usdttry@miniTicker/eurusdt@miniTicker'];
  const FILES = ['fx', 'fxq1'];
  let base = null, anc = {}, cur = {}, ws = null, urlI = 0, lastApply = 0, lastF = 1, lastG = 1, timer = null, alive = 0;

  function snap() { base = {}; FILES.forEach((k) => { const t = window.TTraw && window.TTraw(k); if (typeof t === 'string') base[k] = t; }); anc = Object.assign({}, cur); }
  // scale the price column of a markdown+tsv quote file, row by row
  function scale(txt, col, fac) {
    const i = txt.indexOf('```tsv\n'); if (i < 0) return txt;
    const j = txt.indexOf('```', i + 7); const lines = txt.slice(i + 7, j).split('\n');
    const h = lines[0].split('\t'), sc = h.indexOf('symbol'), pc = h.indexOf(col); if (sc < 0 || pc < 0) return txt;
    for (let n = 1; n < lines.length; n++) {
      const c = lines[n].split('\t'); const f = fac[c[sc]]; const v = parseFloat(c[pc]);
      if (f && isFinite(v)) { const dp = Math.max(4, (c[pc].split('.')[1] || '').length); c[pc] = (v * f).toFixed(dp); lines[n] = c.join('\t'); }
    }
    return txt.slice(0, i + 7) + lines.join('\n') + txt.slice(j);
  }
  function apply(force) {
    if (!base || !anc.USDTTRY || !cur.USDTTRY) return;
    const f = cur.USDTTRY / anc.USDTTRY, g = anc.EURUSDT && cur.EURUSDT ? cur.EURUSDT / anc.EURUSDT : 1;
    if (!force && Math.abs(f - lastF) < 2e-6 && Math.abs(g - lastG) < 2e-6) return;
    if (!force && Date.now() - lastApply < 2000) { clearTimeout(timer); timer = setTimeout(() => apply(true), 2000 - (Date.now() - lastApply)); return; }
    lastApply = Date.now(); lastF = f; lastG = g;
    const out = {};
    if (base.fx) out.fx = scale(base.fx, 'last', { USD: f, EUR: f * g, GBP: f, CHF: f, JPY: f, 'gram-altin': f });
    if (base.fxq1) out.fxq1 = scale(base.fxq1, 'current_price', { 'USDTRY=X': f, 'EURTRY=X': f * g, 'EURUSD=X': g });
    if (window.TTpatch) window.TTpatch(out);
    pill(true);
  }
  function pill(on) {
    document.querySelectorAll('[data-fxlive]').forEach((el) => { el.hidden = !on; });
  }
  function connect() {
    if (ws || document.visibilityState !== 'visible') return;
    try { ws = new WebSocket(URLS[urlI % URLS.length]); } catch (e) { ws = null; return; }
    ws.onmessage = (ev) => {
      try {
        const d = JSON.parse(ev.data).data; const p = parseFloat(d.c); if (!d || !isFinite(p)) return;
        cur[d.s] = p; alive = Date.now();
        if (!anc[d.s]) anc[d.s] = p; // first sighting anchors to the current snapshot
        if (!base) snap();
        apply(false);
      } catch (e) { /* ignore */ }
    };
    ws.onclose = () => { ws = null; pill(false); if (!alive) urlI += 1; setTimeout(connect, 5000); };
    ws.onerror = () => { try { ws.close(); } catch (e) { /* */ } };
  }
  // a new Yahoo snapshot (live.js → TTupdate) becomes the new anchor
  const up = window.TTupdate;
  if (up) window.TTupdate = (files) => { up(files); if (files && (files.fx || files.fxq1)) { snap(); lastF = 1; lastG = 1; } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') connect(); else if (ws) { try { ws.close(); } catch (e) { /* */ } } });
  document.addEventListener('DOMContentLoaded', () => setTimeout(() => { snap(); connect(); }, 1500));
})();
