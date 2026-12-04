// Economics › TCMB · BDDK · TBB · TÜİK: the makro/ site (copied from efeust96-star/tl-terminal) in a frame, loaded the first time its sub-tab is shown.
(function () {
  const init = () => {
    const eco = document.getElementById('eco'); if (!eco) return;
    const subs = Array.from(eco.querySelectorAll(':scope > .fsub')).filter((s) => s.querySelector('iframe.mk-frame'));
    const load = () => subs.forEach((s) => { const f = s.querySelector('iframe.mk-frame'); if (!eco.hidden && !s.hidden && !f.getAttribute('src')) f.setAttribute('src', f.dataset.src); });
    const mo = new MutationObserver(load);
    [eco].concat(subs).forEach((n) => mo.observe(n, { attributes: true, attributeFilter: ['hidden'] }));
    load();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
