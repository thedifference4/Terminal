// Second-by-second prices between the 5-minute snapshots, from Binance's public market-data websocket.
//   USD/TRY, EUR/TRY, crosses, gram and ounce gold: only the *change* since the snapshot is used (USDT/TRY, EUR/USDT and the
//   gold token PAXG/USDT, now ÷ at the snapshot's own minute), so the levels stay Yahoo's. Gold moves only in COMEX hours.
//   Bitcoin and Ether: BTC/USDT and ETH/USDT directly (24/7).
// A new snapshot (live.js / autorefresh.js → TTupdate) re-anchors. Redraws: only panels fed by these files, every ≥2 s.
(function () {
  if (location.protocol === 'file:' || !window.WebSocket) return;
  const S = ['usdttry', 'eurusdt', 'paxgusdt', 'btcusdt', 'ethusdt'].map((s) => s + '@miniTicker').join('/');
  const URLS = ['wss://data-stream.binance.vision/stream?streams=' + S, 'wss://stream.binance.com:9443/stream?streams=' + S];
  const KLINE = 'https://data-api.binance.vision/api/v3/klines?interval=1m&limit=1&symbol=';
  const FILES = ['fx', 'fxq1', 'crypto', 'cmq1', 'watch'], REL = ['USDTTRY', 'EURUSDT', 'PAXGUSDT'];
  const cur = {}, first = {}, anchors = {}; // anchors: 'SYMBOL@minute' → price at that minute (number) or null while unknown
  let base = null, ws = null, urlI = 0, lastApply = 0, sig = '', timer = null, alive = 0;

  // when a snapshot text was taken (ms): "timestamp:" is UTC, "updated:" is Istanbul
  function taken(t) {
    let m = /^timestamp:\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/m.exec(t); if (m) return Date.parse(m[1] + ':00Z');
    m = /^updated:\s*(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/m.exec(t); return m ? Date.parse(m[1] + 'T' + m[2] + ':00+03:00') : null;
  }
  function anchor(sym, at) {
    const k = sym + '@' + at; if (k in anchors) return anchors[k] || first[sym] || null;
    anchors[k] = null;
    if (at) fetch(KLINE + sym + '&startTime=' + at).then((r) => r.ok ? r.json() : []).then((j) => { const p = j[0] && parseFloat(j[0][1]); if (isFinite(p) && p > 0 && Math.abs(j[0][0] - at) < 3 * 36e5) { anchors[k] = p; apply(); } }).catch(() => {});
    return first[sym] || null;
  }
  function snap() {
    base = {}; FILES.forEach((k) => { const t = window.TTraw && window.TTraw(k); if (typeof t === 'string' && t) base[k] = { t, at: taken(t) }; });
    REL.forEach((s) => { if (cur[s]) first[s] = cur[s]; }); sig = '';
  }
  // COMEX gold: Sunday 18:00 to Friday 17:00 New York, with a daily break 17:00-18:00
  function goldOpen() {
    const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
    const h = +p.hour; if (p.weekday === 'Sat' || h === 17) return false; return p.weekday === 'Sun' ? h >= 18 : p.weekday === 'Fri' ? h < 17 : true;
  }
  // rewrite rows of a ```tsv block: fn(row object) → {column: new text} or null
  function edit(txt, fn) {
    const i = txt.indexOf('```tsv\n'); if (i < 0) return txt;
    const j = txt.indexOf('```', i + 7); const lines = txt.slice(i + 7, j).split('\n'), h = lines[0].split('\t');
    for (let n = 1; n < lines.length; n++) {
      if (!lines[n]) continue; const c = lines[n].split('\t'), o = {}; h.forEach((k, q) => { o[k] = c[q]; });
      const ch = fn(o); if (ch) { Object.keys(ch).forEach((k) => { const q = h.indexOf(k); if (q >= 0) c[q] = ch[k]; }); lines[n] = c.join('\t'); }
    }
    return txt.slice(0, i + 7) + lines.join('\n') + txt.slice(j);
  }
  const times = (s, f, min) => { const v = parseFloat(s); return isFinite(v) ? (v * f).toFixed(Math.max(min || 0, (String(s).split('.')[1] || '').length)) : s; };
  const pct = (s, f) => { const v = parseFloat(s); return isFinite(v) ? (((1 + v / 100) * f - 1) * 100).toFixed(2) : s; };
  function factors(at) {
    const r = (s) => { const a = cur[s] && anchor(s, at); return a ? cur[s] / a : null; };
    const f = r('USDTTRY'), e = r('EURUSDT'), g = goldOpen() ? r('PAXGUSDT') : null;
    return { f, e, g, fe: f && e ? f * e : null, fg: f && g ? f * g : f };
  }
  function apply(force) {
    if (!base) return;
    if (!force && Date.now() - lastApply < 2000) { clearTimeout(timer); timer = setTimeout(() => apply(true), 2000 - (Date.now() - lastApply)); return; }
    const out = {};
    const one = (k, fn) => { if (!base[k]) return; const x = factors(base[k].at); const t = edit(base[k].t, (o) => fn(o, x)); if (t !== base[k].t) out[k] = t; };
    const map = (x) => ({ USD: x.f, GBP: x.f, CHF: x.f, JPY: x.f, EUR: x.fe, 'gram-altin': x.fg, 'USDTRY=X': x.f, 'EURTRY=X': x.fe, 'EURUSD=X': x.e, 'GC=F': x.g, GRAM: x.fg });
    const spot = { 'BTC-USD': cur.BTCUSDT, 'ETH-USD': cur.ETHUSDT };
    one('fx', (o, x) => { const m = map(x)[o.symbol]; return m && { last: times(o.last, m, 4) }; });
    one('fxq1', (o, x) => { const m = map(x)[o.symbol]; return m && { current_price: times(o.current_price, m, 4) }; });
    one('cmq1', (o, x) => (o.symbol === 'GC=F' && x.g ? { current_price: times(o.current_price, x.g, 1) } : null));
    one('crypto', (o) => (spot[o.symbol] ? { price: spot[o.symbol].toFixed(2), exchange: 'binance' } : null));
    one('watch', (o, x) => { const m = spot[o.sym] ? spot[o.sym] / parseFloat(o.last) : map(x)[o.sym]; return m ? { last: times(o.last, m), d1: pct(o.d1, m), w1: pct(o.w1, m), m1: pct(o.m1, m), ytd: pct(o.ytd, m) } : null; });
    const s = JSON.stringify(out); if (s === '{}' || s === sig) return; sig = s; lastApply = Date.now();
    if (window.TTpatch) window.TTpatch(out);
    if (window.TTtape) window.TTtape();
    pill(!!cur.USDTTRY);
  }
  function pill(on) { document.querySelectorAll('[data-fxlive]').forEach((el) => { el.hidden = !on; }); }
  function connect() {
    if (ws || document.visibilityState !== 'visible') return;
    try { ws = new WebSocket(URLS[urlI % URLS.length]); } catch (e) { ws = null; return; }
    ws.onmessage = (ev) => {
      try {
        const d = JSON.parse(ev.data).data; const p = d && parseFloat(d.c); if (!isFinite(p) || p <= 0) return;
        cur[d.s] = p; alive = Date.now(); if (!first[d.s]) first[d.s] = p;
        if (!base) snap();
        apply(false);
      } catch (e) { /* ignore */ }
    };
    ws.onclose = () => { ws = null; pill(false); if (!alive) urlI += 1; setTimeout(connect, 5000); };
    ws.onerror = () => { try { ws.close(); } catch (e) { /* */ } };
  }
  const up = window.TTupdate;
  if (up) window.TTupdate = (files) => { // files the stream has patched are put back to their snapshots first
    const back = {}; if (base) FILES.forEach((k) => { if (base[k] && !(files && k in files)) back[k] = base[k].t; });
    up(Object.assign(back, files)); snap(); apply(true); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') connect(); else if (ws) { try { ws.close(); } catch (e) { /* */ } } });
  document.addEventListener('DOMContentLoaded', () => setTimeout(() => { snap(); connect(); }, 1500));
})();
