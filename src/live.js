// Live prices: every 60 s (while the tab is visible) ask GitHub for data/live.json on the `live` branch, which
// scripts/livequotes.py rewrites every ~5 minutes. When it is newer, the quote files are swapped in and every panel redraws
// in place (no page reload). Conditional requests (ETag) keep this well inside GitHub's anonymous API limit.
(function () {
  if (location.protocol === 'file:') return;
  const URL = 'https://api.github.com/repos/thedifference4/Terminal/contents/data/live.json?ref=live';
  let etag = '', seen = ''; const sent = {};
  const stat = () => document.getElementById('ar-stat');
  async function poll() {
    if (document.visibilityState !== 'visible') return;
    try {
      const h = { Accept: 'application/vnd.github.raw+json' }; if (etag) h['If-None-Match'] = etag;
      const r = await fetch(URL, { headers: h, cache: 'no-store' });
      if (r.status === 304 || !r.ok) return;
      etag = r.headers.get('etag') || '';
      const j = await r.json();
      if (!j || !j.files || j.updated_iso === seen) return;
      seen = j.updated_iso;
      window.TT_LIVE = { at: Date.parse(j.updated_iso) || 0, keys: Object.keys(j.files) }; // autorefresh.js: which quote files are live
      const ch = {}; Object.keys(j.files).forEach((k) => { if (j.files[k] !== sent[k]) ch[k] = sent[k] = j.files[k]; });
      if (Object.keys(ch).length) (window.TTswap || window.TTupdate)(ch);
      const s = stat(); if (s && !/sürüm/.test(s.textContent)) s.textContent = '⚡ fiyatlar ' + j.updated.slice(-5);
    } catch (e) { /* offline or rate-limited: try again next minute */ }
  }
  setInterval(poll, 60e3); document.addEventListener('visibilitychange', poll); setTimeout(poll, 2000);
})();
