// Price-tick animation (TradingView style): after every redraw, numbers that changed since the last time they were on
// screen flash green (up) or red (down) and the digits that changed stay coloured for a moment. Covers the KPI row,
// every numeric table cell and the price band of the visible tab. Previous values survive the automatic page reload
// (sessionStorage), so a reload with new data animates too.
(function () {
  const SKEY = 'tt-ticks-v1', HOLD = 2600;
  let prev = {};
  try { prev = JSON.parse(sessionStorage.getItem(SKEY) || '{}') || {}; } catch (e) { prev = {}; }
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Parse "1.234,56", "1,234.56", "%29,77", "−4,2 bp", "+0.17%" → number (direction only needs consistency)
  function num(t) {
    let s = String(t).replace(/−/g, '-').replace(/[^\d.,\-]/g, '');
    if (!/\d/.test(s)) return null;
    const neg = s.indexOf('-') === 0; s = s.replace(/-/g, '');
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc > -1 && ld > -1) { s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); }
    else if (lc > -1) { s = (s.match(/,/g).length > 1 || /^\d{1,3},\d{3}$/.test(s)) ? s.replace(/,/g, '') : s.replace(',', '.'); }
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    const v = parseFloat(s); return isFinite(v) ? (neg ? -v : v) : null;
  }
  const visible = () => document.querySelector('section.page:not([hidden])');
  function targets() {
    const out = [], sec = visible(), used = {};
    const kv = (root, pre) => root && root.querySelectorAll('.kv .v[data-draw]').forEach((el) => { if (el.offsetParent) out.push([pre + el.dataset.draw, el]); });
    kv(sec, 'k:');
    if (sec) sec.querySelectorAll('tbody[data-draw]').forEach((tb) => {
      if (!tb.offsetParent) return;
      Array.from(tb.rows).forEach((tr, ri) => {
        let rk = tr.cells[0] ? tr.cells[0].textContent.trim().slice(0, 40) || String(ri) : String(ri);
        const u = tb.dataset.draw + ':' + rk; used[u] = (used[u] || 0) + 1; if (used[u] > 1) rk += '#' + used[u]; // rows that start with the same date or name are different rows
        Array.from(tr.cells).forEach((td, ci) => { if (ci && /\d/.test(td.textContent) && td.textContent.length < 40) out.push(['t:' + tb.dataset.draw + ':' + rk + ':' + ci, td]); });
      });
    });
    document.querySelectorAll('.band .band-track .bi').forEach((bi, i) => { const b = bi.querySelector('b'), p = bi.querySelector('.p'); if (b && p) out.push(['b:' + b.textContent + ':' + (i % 2), p]); });
    return out;
  }
  function mark(el, oldT, newT) {
    const a = num(oldT), b = num(newT); if (a == null || b == null || a === b) return;
    const up = b > a;
    el.classList.add(up ? 'tkf-up' : 'tkf-dn');
    // colour only the changed tail of the number, like a ticker board
    if (el.childNodes.length === 1 && el.firstChild.nodeType === 3) {
      let i = 0; while (i < oldT.length && i < newT.length && oldT[i] === newT[i]) i += 1;
      while (i > 0 && /[\d]/.test(newT[i - 1]) && /[\d]/.test(newT[i])) i -= 1; // start at the first changed digit
      i = Math.max(0, Math.min(i, newT.length - 1));
      const s = document.createElement('span'); s.className = up ? 'tq-up' : 'tq-dn'; s.textContent = newT.slice(i);
      el.textContent = newT.slice(0, i); el.appendChild(s);
      setTimeout(() => { if (s.isConnected) { el.textContent = newT; } }, HOLD);
    }
    setTimeout(() => el.classList.remove('tkf-up', 'tkf-dn'), HOLD);
  }
  function scan() {
    const seen = {}, ch = [];
    targets().forEach(([k, el]) => { const t = el.textContent.trim(); seen[k] = t; if (k in prev && prev[k] !== t) ch.push([el, prev[k], t]); });
    if (ch.length) { ch.forEach(([el]) => el.classList.remove('tkf-up', 'tkf-dn')); void document.body.offsetWidth; ch.forEach((x) => mark(...x)); } // one layout for all flashes
    Object.assign(prev, seen);
    try { sessionStorage.setItem(SKEY, JSON.stringify(prev)); } catch (e) { prev = seen; }
  }
  window.TTtickScan = scan;
  document.addEventListener('tt-run', () => setTimeout(scan, 30));
  // tab / function switches show other panels: scan them too (no flash unless their numbers changed meanwhile)
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.tabs button, .fnbar button')) setTimeout(scan, 120); });
  if (reduce) document.documentElement.classList.add('tk-reduce');
})();
