// Minimal offline runtime: runs the terminal's loaders, calculations and drawings on embedded data.
(function () {
  const RAW = window.TT_RAW || {};
  const loaders = {}, calcs = {}, draws = {}, ondata = [], cache = {};
  // Large files (window.TT_LAZY, build.py) are not in the page: the first read returns '' and starts the download; when it
  // arrives the panels redraw. window.TTneed(id) → promise of the text.
  const pend = {}, arrived = {}; let batch = null;
  const flush = () => { batch = null; const f = Object.assign({}, arrived); Object.keys(arrived).forEach((k) => { delete arrived[k]; }); fresh(Object.keys(f)); (window.TTswap || window.TTupdate)(f); };
  window.TTlazy = {};   // id -> true while it has not been downloaded
  window.TTneed = (id) => {
    if (!window.TTlazy[id]) return Promise.resolve(RAW[id] || '');
    return pend[id] || (pend[id] = fetch('data/' + id + '.txt?v=' + ((window.TT_MAN && window.TT_MAN.files[id]) || Date.now()))
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then((t) => { t = t.replace(/\r\n?/g, '\n'); if (window.TTlazy[id]) { RAW[id] = t; arrived[id] = t; if (!batch) batch = setTimeout(flush, 60); } return RAW[id]; })
      .catch((e) => { console.warn('data/' + id, String(e)); setTimeout(() => { delete pend[id]; }, 15e3); return ''; }));
  };
  (window.TT_LAZY || []).forEach((id) => { window.TTlazy[id] = true;
    Object.defineProperty(RAW, id, { configurable: true, enumerable: true, get: () => { into(id); window.TTneed(id); return ''; },
      set: (v) => { delete window.TTlazy[id]; Object.defineProperty(RAW, id, { configurable: true, enumerable: true, writable: true, value: v }); } }); });
  // which raw files each result and each panel was built from (window.TTpatch redraws only what a changed file feeds)
  const deps = {}, ddeps = {}, stack = [];
  const into = (id) => { const top = stack[stack.length - 1]; if (top) { top.add(id); (deps[id] || []).forEach((x) => top.add(x)); } };
  function get(id) {
    if (cache[id]) { into(id); return cache[id]; }
    const mine = new Set(); stack.push(mine);
    try { return compute(id); } finally { stack.pop(); deps[id] = mine; into(id); }
  }
  function compute(id) {
    let res;
    try {
      if (Object.prototype.hasOwnProperty.call(RAW, id)) {
        const v = RAW[id]; if (window.TTlazy[id]) return (cache[id] = { status: 'missing', data: [] }); // on its way
        const out = loaders[id] ? loaders[id]({ answer: v, items: [v], args: {} }) : v;
        const rows = Array.isArray(out) ? out : (out.rows || out.data || []);
        res = { status: 'ok', data: rows, columns: out.columns };
      } else if (calcs[id]) {
        const c = calcs[id];
        const ins = c.inputs.map((i) => { const d = get(i); return d.status === 'ok' ? d.data : []; });
        res = { status: 'ok', data: c.fn.apply(null, ins) };
      } else res = { status: 'missing', data: [] };
    } catch (e) { console.error(id, e); res = { status: 'error', data: [], message: String(e) }; }
    return (cache[id] = res);
  }
  window.dash = {
    colors: ['#ffa028', '#3cc8f0', '#e8e8e8', '#c86bff', '#2ee66b', '#ff6b9a'],
    loader: (id, o) => { loaders[id] = o.fn; },
    calc: (id, o) => { calcs[id] = o; },
    draw: (name, fn) => { if (fn === undefined) { redraw(name); return; } draws[name] = fn; },
    onData: (fn) => { ondata.push(fn); },
    data: get,
    refresh: () => {}, params: () => ({}), setParams: () => {}, resetParams: () => {}, setLink: () => {}
  };
  function drawOne(n, el) {
    const d = draws[n]; if (!d) return;
    if (el.__cls === undefined) { el.__cls = el.className; el.__blank = !el.childElementCount; }
    const mine = ddeps[n] || (ddeps[n] = new Set()); stack.push(mine);
    try {
      if (typeof d === 'function') d(el);
      else { if (!el.__m) { el.__m = true; el.__made = d.mount ? d.mount(el) : undefined; } if (d.update) d.update(el, el.__made); }
    } catch (e) { console.error(n, e); } finally { stack.pop(); }
  }
  // only panels on screen are drawn: hidden tabs / sub-functions are drawn when they are opened (TTshow / FIfn call run)
  const shown = (el) => !el.closest('[hidden]');
  function redraw(n) { document.querySelectorAll('[data-draw="' + n + '"]').forEach((el) => { if (shown(el)) drawOne(n, el); }); }
  window.TTredraw = redraw;
  function run() {
    ondata.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    const by = {};
    document.querySelectorAll('[data-draw]').forEach((el) => { if (shown(el)) (by[el.dataset.draw] = by[el.dataset.draw] || []).push(el); });
    Object.keys(draws).forEach((n) => { if (by[n]) by[n].forEach((el) => drawOne(n, el)); });
    document.dispatchEvent(new Event('tt-run'));
  }
  window.TTrun = run;
  // Some panels build their content once and then leave it. When a large file arrives for the first time, empty the panels
  // that were drawn without it, so that the next draw builds them again.
  function fresh(keys) {
    Object.keys(ddeps).filter((n) => typeof draws[n] === 'function' && keys.some((k) => ddeps[n].has(k))).forEach((n) => document.querySelectorAll('[data-draw="' + n + '"]').forEach((el) => {
      if (el.__blank && !el.contains(document.activeElement)) { el.replaceChildren(); delete el.dataset.built; delete el.__m; if (el.__cls !== undefined) el.className = el.__cls; } })); // the "no data" state may have changed the class
  }
  // live updates: replace raw file texts, forget every parsed / calculated result, redraw
  window.TTupdate = (files) => { Object.keys(files || {}).forEach((k) => { RAW[k] = files[k]; }); Object.keys(cache).forEach((k) => { delete cache[k]; });
    document.dispatchEvent(new CustomEvent('tt-data', { detail: Object.keys(files || {}) })); run(); }; // tt-data: modules drop what they derived from the old texts
  // light live patch (src/fxstream.js): swap raw texts and redraw only the visible tab's tables and KPIs (charts are skipped)
  window.TTpatch = (files) => {
    const ks = Object.keys(files || {}), hit = (s) => !s || ks.some((k) => s.has(k));
    ks.forEach((k) => { RAW[k] = files[k]; }); Object.keys(cache).forEach((k) => { if (ks.includes(k) || hit(deps[k])) delete cache[k]; });
    const sec = document.querySelector('section.page:not([hidden])');
    Object.keys(draws).filter((n) => hit(ddeps[n])).forEach((n) => document.querySelectorAll('[data-draw="' + n + '"]').forEach((el) => {
      if (el.classList.contains('tt-chart') || !(sec && sec.contains(el)) && !el.closest('.kv')) return;
      drawOne(n, el);
    }));
    document.dispatchEvent(new Event('tt-run'));
  };
  window.TTraw = (k) => RAW[k];
  document.addEventListener('DOMContentLoaded', () => {
    run();
    let w = window.innerWidth, t;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (window.innerWidth !== w) { w = window.innerWidth; run(); } }, 150); });
  });
})();

// Reference close for 1W / 1M / 3M / 6M changes. The weekly files carry dated daily closes in their `ref` column (scripts/autodata.py);
// without it, the last weekly point at or before that calendar date is used. Counting weekly points back gave a "1W" of only two sessions on a Tuesday.
window.TTback = function (rows, sym, key) {
  var r = (rows || []).find(function (x) { return x.symbol === sym; }); if (!r) return null;
  var ref = r.ref; if (typeof ref === 'string' && ref.charAt(0) === '{') { try { ref = JSON.parse(ref); } catch (e) { ref = null; } }
  if (ref && typeof ref[key] === 'number') return ref[key];
  var s = (Array.isArray(r.data) ? r.data : []).filter(function (d) { return typeof d.close === 'number'; }); if (!s.length) return null;
  var end = new Date(String(s[s.length - 1].date).slice(0, 10) + 'T00:00:00Z');
  if (key === 'w1') end.setUTCDate(end.getUTCDate() - 7); else end.setUTCMonth(end.getUTCMonth() - ({ m1: 1, m3: 3, m6: 6 })[key]);
  var lim = end.toISOString().slice(0, 10), v = null; s.forEach(function (d) { if (String(d.date).slice(0, 10) <= lim) v = d.close; });
  return v == null && key === 'm6' ? s[0].close : v;
};

// 'YYYY-MM…' → 'Jan 2027' (TT.mShort already adds a year to January, for chart axes)
// EVDS tables that hold weekly rows (the Friday value, with YEARWEEK) and, from Nov 2026, daily rows as well. The daily rows leave out the Fridays
// that already had a weekly row, so both kinds are needed: every date once, oldest first, nothing after today.
window.TTdays = function (rows, ok) { var m = new Map(), t = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10); (rows || []).forEach(function (r) { if (r.tarih <= t && ok(r) && !(m.has(r.tarih) && r.YEARWEEK)) m.set(r.tarih, r); }); return Array.from(m.values()).sort(function (a, b) { return a.tarih < b.tarih ? -1 : 1; }); };
window.TTmY = function (s) { s = String(s || ''); var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+s.slice(5, 7) - 1]; return m ? m + ' ' + s.slice(0, 4) : s; };
