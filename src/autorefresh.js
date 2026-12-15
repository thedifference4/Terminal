// Auto-refresh: every data update on GitHub is a new commit on `main`, and each commit republishes the page.
// Every 60 s (while the tab is visible) the page asks GitHub for the latest commit id (a conditional request, so an
// unchanged answer costs nothing against the anonymous API limit). When it changes, the page waits for the site to
// republish (~1.5 min) and reloads with ?v=<commit> so no cache can serve the old copy. The hash (#tab/FUNCTION) is kept.
// It waits while you are typing or have just clicked. Prices in between come in place every ~5 min (live.js).
(function () {
  if (location.protocol === 'file:') return;
  const API = 'https://api.github.com/repos/thedifference4/Terminal/commits/main';
  const IDLE = 20e3, PUBLISH = 100e3;
  let first = null, etag = '', target = null, seenAt = 0, last = Date.now();
  const stat = () => document.getElementById('ar-stat');
  ['keydown', 'pointerdown', 'wheel', 'touchstart'].forEach((e) => window.addEventListener(e, () => { last = Date.now(); }, { passive: true }));
  const busy = () => Date.now() - last < IDLE || (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName));
  // on the Data page (and on A · ANALYSIS) the frames hold their own state (chosen page, sub-tab, series): do not reload under the reader;
  // the new data is picked up when you leave the Data page (or open it again)
  // the same on A · ANALYSIS (DCF, VCR, portfolio tools): stock, filters and assumptions live in the page
  const shown = (id) => { const d = document.getElementById(id); return d && !d.hidden; };
  const HOLD = [['data', 'Data'], ['analiz', 'Analysis']];
  const go = () => { if (!target || Date.now() - seenAt < PUBLISH || busy()) return;
    const h = HOLD.find(([id]) => shown(id));
    if (h) { const s = stat(); if (s) s.textContent = '⟳ yeni veri var · ' + h[1] + ' sayfasından çıkınca yenilenecek'; return; }
    const u = new URL(location.href); u.searchParams.set('v', target.slice(0, 10)); location.replace(u.toString()); };
  async function check() {
    if (document.visibilityState !== 'visible') return;
    try {
      const h = { Accept: 'application/vnd.github.sha' }; if (etag) h['If-None-Match'] = etag;
      const r = await fetch(API, { headers: h, cache: 'no-store' });
      if (r.status === 200) {
        etag = r.headers.get('etag') || ''; const sha = (await r.text()).trim();
        if (first === null) { const v = new URL(location.href).searchParams.get('v'); first = v && sha.startsWith(v) ? sha : (v ? v : sha); }
        if (sha && !sha.startsWith(first) && sha !== target) { target = sha; seenAt = Date.now(); const s = stat(); if (s) s.textContent = '⟳ yeni veri geldi, sayfa yenilenecek…'; }
      }
    } catch (e) { /* offline or limited: try again next minute */ }
    go();
  }
  setInterval(check, 60e3); setInterval(go, 10e3); document.addEventListener('visibilitychange', check); setTimeout(check, 1500);
})();
