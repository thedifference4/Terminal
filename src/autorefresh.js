// In-place refresh. build.py writes data/manifest.txt: a hash per data file and one hash for the code. Every 60 s (while the
// tab is visible) the page reads it, downloads only the data files whose hash changed and swaps them in (TTupdate): no reload,
// so the open tab, scroll position, filters and half-typed inputs stay as they are.
// A real reload is needed only when the code itself changed or the calendar day turned. It then happens out of sight: when the
// tab goes to the background, after 30 minutes without input, or when the status text is clicked.
(function () {
  if (location.protocol === 'file:' || !window.TT_MAN) return;
  const have = Object.assign({}, window.TT_MAN.files), CODE = window.TT_MAN.code, DAY = window.TT_MAN.asof.slice(0, 10);
  const IDLE = 1500, AWAY = 30 * 60e3, LIVE_FRESH = 20 * 60e3;
  let last = Date.now(), running = false, reload = false;
  const $ = (id) => document.getElementById(id);
  const say = (t) => { const s = $('ar-stat'); if (s) s.textContent = t; };
  ['keydown', 'pointerdown', 'wheel', 'touchstart', 'scroll'].forEach((e) => window.addEventListener(e, () => { last = Date.now(); }, { passive: true, capture: true }));
  // typing in a field of a panel: wait, a redraw could replace the field. The command line on top is never redrawn.
  const typing = () => { const a = document.activeElement; return !!a && a.id !== 'cmd' && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName); };
  const quiet = async () => { for (let i = 0; i < 40; i++) { if (Date.now() - last > IDLE && !typing()) return true; await new Promise((r) => setTimeout(r, 1000)); } return false; };
  // Data and Analysis keep state in the page: never reload under the reader there
  const hold = () => ['data', 'analiz', 'port'].some((id) => { const d = $(id); return d && !d.hidden; });
  const doReload = () => { const u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36)); location.replace(u.toString()); };
  const sha = async (t) => { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(t)); return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 12); };
  // swap texts in and redraw while keeping the page and every scrolled box where they are
  window.TTswap = (files) => {
    const y = window.scrollY, x = window.scrollX, boxes = [];
    document.querySelectorAll('section.page:not([hidden]) *').forEach((el) => { if (el.scrollTop || el.scrollLeft) boxes.push([el, el.scrollTop, el.scrollLeft]); });
    window.TTupdate(files);
    boxes.forEach(([el, t, l]) => { el.scrollTop = t; el.scrollLeft = l; });
    if (window.scrollY !== y || window.scrollX !== x) window.scrollTo(x, y);
  };
  async function check() {
    if (document.visibilityState !== 'visible' || running) return; running = true;
    try {
      const r = await fetch('data/manifest.txt', { cache: 'no-cache' }); if (!r.ok) return;
      const m = await r.json(); if (!m || !m.files) return;
      if (m.code !== CODE || m.asof.slice(0, 10) !== DAY) reload = true;
      // live.js refreshes the quote files more often than the page build: leave those alone while live prices are flowing
      const lv = window.TT_LIVE, fresh = lv && Date.now() - lv.at < LIVE_FRESH ? lv.keys : [];
      Object.keys(window.TTlazy || {}).forEach((k) => { if (m.files[k]) have[k] = window.TT_MAN.files[k] = m.files[k]; }); // not downloaded yet: the first read takes the new version
      const ids = Object.keys(m.files).filter((k) => m.files[k] !== have[k] && !fresh.includes(k));
      const out = {};
      await Promise.all(ids.map(async (k) => {
        const q = await fetch('data/' + k + '.txt?v=' + m.files[k]); if (!q.ok) return;
        const t = (await q.text()).replace(/\r\n?/g, '\n'); if (await sha(t) === m.files[k]) out[k] = t; // a half-published site: retried next minute
      }));
      if (Object.keys(out).length) {
        if (!(await quiet())) return;
        window.TT_ASOF = m.asof; window.TTswap(out); Object.keys(out).forEach((k) => { have[k] = m.files[k]; });
        const p = m.asof.split(' '); if ($('ar-d')) $('ar-d').textContent = p[0]; if ($('ar-t')) $('ar-t').textContent = p[1];
      }
      if (reload) { say('⟳ yeni sürüm · yüklemek için dokunun'); if (Date.now() - last > AWAY && !hold()) doReload(); }
    } catch (e) { /* offline: try again next minute */ } finally { running = false; }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); else if (reload && !hold() && !typing()) doReload(); });
  document.addEventListener('click', (e) => { if (reload && e.target.closest && e.target.closest('#ar-stat')) doReload(); });
  setInterval(check, 60e3); setTimeout(check, 5000);
})();
