// Layout filler for side-by-side panels (money markets, fixed income, FX, derivatives): when two columns of a .g.w2 row end at different heights, the
// shorter column's last chart (TT.chart / TT.bars / TT.xy) gets the difference as extra height, or a table marked
// data-fillrows gets extra rows, so no panel ends in an empty block. Runs after every draw pass (tt-run).
(function () {
  const ROOTS = ['#mm', '#fixed', '#fx', '#deriv', '#cmdty', '#eco', '#equity', '#funds', '#credit', '#ship'];
  const LEAF = 'tr, p, .tt-chart, [data-draw="ois-path"], .kv > div, .kv-grid > div, .seg, summary, h2, .tt-empty, .news, .nt';
  const vis = (e) => !e.closest('[hidden]');
  // layout positions (offsetTop chain), not getBoundingClientRect: panels may be mid entry-animation (transform)
  const top = (e) => { let t = 0; while (e) { t += e.offsetTop; e = e.offsetParent; } return t; };
  const hgt = (e) => e.offsetHeight;
  const bottom = (e) => top(e) + hgt(e);
  function contentBottom(col) {
    let b = top(col);
    col.querySelectorAll(LEAF).forEach((e) => { if (!vis(e)) return; const h = hgt(e); if (h > 0) b = Math.max(b, top(e) + h); });
    return b;
  }
  const fillable = (e) => vis(e) && (e.__ttc || e.hasAttribute('data-fillrows'));
  function pass(root) {
    const changed = new Set();
    root.querySelectorAll('.g.w2').forEach((g) => {
      if (!vis(g)) return; const cols = [...g.children].filter(vis); if (cols.length < 2) return;
      const tops = cols.map((c) => Math.round(top(c))); if (new Set(tops).size > 1) return; // stacked on a narrow screen
      const gb = Math.max(...cols.map((c) => bottom(c)));
      cols.forEach((c) => {
        const free = Math.floor(gb - contentBottom(c) - 8); if (free < 18) return;
        const t = [...c.querySelectorAll('.tt-chart, [data-fillrows]')].filter((e) => fillable(e) && e.closest('.g.w2') === g).pop()
          || [...c.querySelectorAll('.tt-chart, [data-fillrows]')].filter(fillable).pop();
        if (!t) { // no chart: spread the gap over the rows of the column's last table (at most 14 px a row)
          const tb = [...c.querySelectorAll('table.tb tbody')].filter((e) => vis(e) && e.closest('.g.w2') === g).pop(); if (!tb || !tb.rows.length) return;
          const add = Math.min(14, free / tb.rows.length); if (add < 1) return;
          [...tb.rows].forEach((r) => { r.dataset.padh = '1'; r.style.height = (r.offsetHeight + add) + 'px'; }); return;
        }
        t.dataset.fillh = (+t.dataset.fillh || 0) + free; changed.add(t);
      });
    });
    return changed;
  }
  const redraw = (els) => { const names = new Set([...els].map((e) => e.dataset.draw).filter(Boolean)); names.forEach((n) => window.TTredraw && window.TTredraw(n)); };
  let busy = false;
  function run() {
    if (busy) return; busy = true;
    try {
      ROOTS.forEach((sel) => {
        const root = document.querySelector(sel); if (!root || !vis(root)) return;
        const subs = [...root.querySelectorAll('.fsub')].filter(vis).concat(root); if (subs.every((s) => s.__fl === s.__dr)) return; // nothing drawn here since the last pass
        const old = [...root.querySelectorAll('[data-fillh]')]; old.forEach((e) => { delete e.dataset.fillh; }); redraw(old);
        root.querySelectorAll('tr[data-padh]').forEach((r) => { r.style.height = ''; delete r.dataset.padh; });
        for (let i = 0; i < 3; i++) { const ch = pass(root); if (!ch.size) break; redraw(ch); }
        subs.forEach((s) => { s.__fl = s.__dr; });
      });
    } finally { busy = false; }
  }
  window.TTfill = run;
  document.addEventListener('tt-run', () => requestAnimationFrame(run));
})();
