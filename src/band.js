// Scrolling price band (top of the page): data/band.txt, rewritten every ~5 minutes by scripts/livequotes.py and swapped in
// live by live.js. Only items that have a price are shown; the change is against the previous session's close.
(function () {
  const P = window.TTparse;
  dash.loader('band', { description: '', fn: (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : P.tsv(a) });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  dash.draw('band', (el) => {
    const d = dash.data('band'); const r = (d.status === 'ok' && Array.isArray(d.data) ? d.data : []).filter((x) => x.label && isN(x.price) && x.price > 0 && isN(x.chg_pct));
    const box = el.closest('.band'); if (box) box.hidden = !r.length;
    if (!r.length) { el.replaceChildren(); return; }
    const item = (x) => { const s = document.createElement('span'); s.className = 'bi';
      const dec = /\//.test(x.label) && x.label !== 'BIST 100' ? 4 : x.label === 'Bitcoin' ? 0 : 2;
      const up = x.chg_pct > 0.004, dn = x.chg_pct < -0.004;
      s.innerHTML = '<b></b> <span class="p"></span> <span class="c"></span>';
      s.querySelector('b').textContent = x.label; s.querySelector('.p').textContent = L.format(',.' + dec + 'f')(x.price);
      const c = s.querySelector('.c'); c.textContent = (up ? '▲ +' : dn ? '▼ −' : '■ ') + L.format(',.2f')(Math.abs(x.chg_pct)) + '%'; c.classList.add(up ? 'up' : dn ? 'dn' : 'mu'); return s; };
    const track = document.createElement('div'); track.className = 'band-track';
    for (let k = 0; k < 2; k++) r.forEach((x) => track.appendChild(item(x)));  // two copies for a seamless loop
    el.replaceChildren(track);
    track.style.animationDuration = Math.max(40, r.length * 4) + 's';
  });
})();
