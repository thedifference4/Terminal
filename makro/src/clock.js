// Istanbul clock in the header
(function () {
  dash.draw('saat', { mount: (el) => { const f = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }); const t = () => { el.textContent = f.format(new Date()); }; t(); return setInterval(t, 1000); }, update: () => {}, unmount: (el, id) => clearInterval(id) });
})();
