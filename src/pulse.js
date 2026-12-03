// Terminal-style ambient motion: blinking LIVE markers and command cursor. Value flashes live in src/tick.js and fire
// only on real changes. Off for reduced motion.
(function () {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  const SEL = 'td.r, td.yl, .kv .v, .ov-tile .v, .tape-in b, .tape-in span';
  const recent = new Set();
  const dirOf = (el) => {
    const own = el.textContent.trim();
    if (/^\+/.test(own) || el.classList.contains('up')) return 'up';
    if (/^[−-]\d/.test(own) || el.classList.contains('dn')) return 'dn';
    const tr = el.closest('tr');
    if (tr) { for (const c of tr.cells) { const t = c.textContent.trim(); if (/^\+\d/.test(t) || c.classList.contains('up')) return 'up'; if (/^[−-]\d/.test(t) || c.classList.contains('dn')) return 'dn'; } }
    const box = el.parentElement && el.parentElement.querySelector('.c');
    if (box) { const t = box.textContent; const m = /([+−-])\d/.exec(t); if (m) return m[1] === '+' ? 'up' : 'dn'; }
    return 'am';
  };
  const visible = (el) => { if (!el.offsetParent) return false; const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0 && el.textContent.trim() && el.textContent.trim() !== '—'; };
  const tick = () => {
    if (document.hidden) return;
    const page = document.querySelector('section.page:not([hidden])'); if (!page) return;
    const pool = Array.from(page.querySelectorAll(SEL)).filter((el) => !recent.has(el) && visible(el));
    const markets = page.id === 'piyasa', n = markets ? 3 : 2;
    for (let i = 0; i < n && pool.length; i++) {
      const el = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      const cls = 'tk-' + dirOf(el);
      el.classList.remove('tk-up', 'tk-dn', 'tk-am'); void el.offsetWidth; el.classList.add(cls);
      recent.add(el); setTimeout(() => { el.classList.remove(cls); recent.delete(el); }, 1400);
    }
  };
  // The random decorative flashes are switched off: numbers now flash only when their value really changes (src/tick.js).
  void tick;

  // blinking block cursor in the command line while it is empty and not focused
  const cmd = document.getElementById('cmd');
  if (cmd) {
    const cur = document.createElement('span'); cur.className = 'cmd-cur blink'; cur.setAttribute('aria-hidden', 'true'); cur.textContent = '█';
    cmd.parentElement.insertBefore(cur, cmd);
    const sync = () => { cur.style.display = document.activeElement === cmd || cmd.value ? 'none' : ''; };
    ['focus', 'blur', 'input'].forEach((ev) => cmd.addEventListener(ev, sync)); sync();
  }
})();
