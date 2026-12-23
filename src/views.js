// Panels that share one place on the page: <div class="sw" data-sw="id"><div class="swv" data-v="Name">panels</div>…</div>.
// The buttons go into the title of the first panel of each view. The choice is kept in the browser. With data-card, a click on a row of the table next to it brings the first view (the card) back.
(function () {
  let S = {}; try { S = JSON.parse(localStorage.getItem('tt-views')) || {}; } catch (e) { S = {}; }
  const views = (w) => Array.from(w.children).filter((v) => v.classList.contains('swv'));
  function set(w, name, focus) { const V = views(w), v = V.find((x) => x.dataset.v === name) || V[0]; if (!v || !v.hidden) return; V.forEach((x) => { x.hidden = x !== v; }); S[w.dataset.sw] = v.dataset.v; try { localStorage.setItem('tt-views', JSON.stringify(S)); } catch (e) { /* storage blocked */ }
    new Set(Array.from(v.querySelectorAll('[data-draw]'), (e) => e.dataset.draw)).forEach((n) => window.TTredraw(n)); // hidden panels are not drawn (src/shim.js)
    if (focus) { const b = v.querySelector('.swb [aria-pressed="true"]'); if (b) b.focus({ preventScroll: true }); } }
  const init = () => { document.querySelectorAll('.sw').forEach((w) => { const V = views(w), keep = V.find((v) => v.dataset.v === S[w.dataset.sw]) || V[0];
      V.forEach((v) => { v.hidden = v !== keep; const h = v.querySelector('h2'), g = document.createElement('span'); g.className = 'swb'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'What to show here'); V.forEach((x) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.dataset.v; b.title = Array.from(x.querySelectorAll('h2'), (t) => t.dataset.t || t.childNodes[0].textContent + ' ' + (t.childNodes[1] ? t.childNodes[1].textContent : '')).join('\n'); b.setAttribute('aria-pressed', String(x === v)); b.onclick = () => set(w, x.dataset.v, true); g.append(b); }); h.append(g); }); });
    // capture: the row is replaced while its own click is handled
    document.addEventListener('click', (e) => { const r = e.target.closest && e.target.closest('tbody tr'), d = r && r.closest('.bk-desk'), w = d && d.querySelector(':scope > .sw[data-card]'); const v0 = r && r.closest('.swv'); if (w && !w.contains(r) && !e.target.closest('a') && !(v0 && v0 !== views(v0.parentElement)[0])) set(w, views(w)[0].dataset.v); }, true); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
