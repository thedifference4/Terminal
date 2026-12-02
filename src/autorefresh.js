// Auto-refresh: data is rebuilt on GitHub every 15 minutes (prices, heatmap) and hourly (KAP, news), and each rebuild
// republishes index.html. Every 2 minutes the page asks the server whether index.html changed (ETag / Last-Modified);
// when it did, the page reloads itself — the hash (#tab/FUNCTION) is kept, so you stay on the same screen.
// It waits while you are typing or have just clicked, and only runs while the tab is visible.
(function () {
  if (location.protocol === 'file:') return;
  const EVERY = 120e3, IDLE = 20e3;
  let first = null, last = Date.now(), pending = false;
  const stat = () => document.getElementById('ar-stat');
  ['keydown', 'pointerdown', 'wheel', 'touchstart'].forEach((e) => window.addEventListener(e, () => { last = Date.now(); }, { passive: true }));
  const busy = () => Date.now() - last < IDLE || (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName));
  const sig = (r) => (r.headers.get('etag') || '') + '|' + (r.headers.get('last-modified') || '');
  async function check() {
    if (document.visibilityState !== 'visible') return;
    try {
      const r = await fetch(location.pathname + '?_=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
      if (!r.ok) return;
      const s = sig(r); if (s === '|') return;
      if (first === null) first = s;
      const t = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      if (s !== first) pending = true;
      if (stat()) stat().textContent = pending ? '⟳ yeni veri, yenileniyor…' : '⟳ otomatik · kontrol ' + t;
      if (pending && !busy()) location.reload();
    } catch (e) { /* offline: try again later */ }
  }
  setInterval(check, EVERY); setInterval(() => { if (pending && !busy()) location.reload(); }, 15e3);
  document.addEventListener('visibilitychange', check); setTimeout(check, 3000);
})();
