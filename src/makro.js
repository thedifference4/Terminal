// E · TCMB·EVDS and B · BDDK tabs: the makro/ site (copied from efeust96-star/tl-terminal) in a frame, loaded the first time its tab opens.
(function () {
  const load = (sec) => { const f = sec && sec.querySelector('iframe.mk-frame'); if (f && !f.getAttribute('src') && !sec.hidden) f.setAttribute('src', f.dataset.src); };
  const init = () => ['evds', 'bddk', 'tbb'].forEach((id) => { const s = document.getElementById(id); if (!s) return; load(s);
    new MutationObserver(() => load(s)).observe(s, { attributes: true, attributeFilter: ['hidden'] }); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
