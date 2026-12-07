// DATA › CBRT-EVDS · BDDK · TBB · TÜİK: the makro/ site (copied from efeust96-star/tl-terminal) in a frame, loaded the first time its sub-tab is shown.
(function () {
  const init = () => {
    const pg = document.getElementById('data'); if (!pg) return;
    const subs = Array.from(pg.querySelectorAll(':scope > .fsub')).filter((s) => s.querySelector('iframe.mk-frame'));
    // the frames keep their state (page, chosen series, ranges) in their own URL hash; remember it across the automatic
    // page reloads (new data → autorefresh) so a selection is not lost
    const KEY = (s) => 'tt-frame-' + s.dataset.fn;
    const remember = () => subs.forEach((s) => { const f = s.querySelector('iframe.mk-frame'); try { if (f.getAttribute('src') && f.contentWindow && f.contentWindow.location.hash) sessionStorage.setItem(KEY(s), f.contentWindow.location.hash); } catch (e) { /* not loaded */ } });
    window.addEventListener('beforeunload', remember); window.addEventListener('pagehide', remember); setInterval(remember, 5000);
    const srcOf = (s, f) => { let h = ''; try { h = sessionStorage.getItem(KEY(s)) || ''; } catch (e) { /* */ } return h ? f.dataset.src.split('#')[0] + h : f.dataset.src; };
    const load = () => subs.forEach((s) => { const f = s.querySelector('iframe.mk-frame'); if (!pg.hidden && !s.hidden && !f.getAttribute('src')) f.setAttribute('src', srcOf(s, f)); });
    const mo = new MutationObserver(load);
    [pg].concat(subs).forEach((n) => mo.observe(n, { attributes: true, attributeFilter: ['hidden'] }));
    load();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Deep links from the analysis pages into a data browser page: TTdata('TUIK', 'ue', 'CPI')
(function () {
  window.TTdata = (src, pg, f) => {
    if (window.TTshow) window.TTshow('data', src);
    const fr = document.querySelector('#data .fsub[data-fn="' + src + '"] iframe.mk-frame'); if (!fr) return;
    let ok = false; try { if (fr.getAttribute('src') && fr.contentWindow && fr.contentWindow.TTshow) { fr.contentWindow.TTshow(pg, f); ok = true; } } catch (e) { /* not loaded yet */ }
    if (!ok) fr.setAttribute('src', fr.dataset.src.split('#')[0] + '#' + pg + (f ? '/' + f : ''));
  };
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-dd]'); if (!a) return; e.preventDefault(); const [src, pg, f] = a.dataset.dd.split('/'); window.TTdata(src, pg, f); });
})();
