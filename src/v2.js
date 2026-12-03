// v2 workspace (v2/index.html): no category tabs. The screen is 1–4 panels; any of the ~95 functions (each .fsub block of
// the classic page, plus every category's key-figure strip) loads into the active panel from the command line, which
// autocompletes code, title and category. Function blocks are moved, not copied, so all existing calc/draw code works
// unchanged. Layout and panel contents persist (localStorage) and are in the URL (#ws=L4:GOVT,OIS,WB,NEWS).
(function () {
  if (!document.documentElement.classList.contains('v2')) return;
  const CAT = { piyasa: 'Markets', equity: 'Equities', fixed: 'Fixed income', fx: 'FX', cmdty: 'Commodities', deriv: 'Derivatives', mm: 'Money markets', eco: 'Economics', funds: 'Funds & ETFs', credit: 'Credit', private: 'Private markets', ship: 'Logistics', heat: 'Heatmaps', news: 'News' };
  const KCODE = { piyasa: 'MKTK', equity: 'EQK', fx: 'FXK', cmdty: 'CMK', deriv: 'DVK', mm: 'MMK', eco: 'ECK', funds: 'FUK', credit: 'CRK', private: 'PMK', ship: 'SHK', news: 'NWK' };
  const LAYOUTS = { L1: 1, L2: 2, L3: 3, L4: 4 };
  const hash0 = location.hash; // read before nav.js rewrites it
  const fns = {}; const order = [];
  let st = { l: 'L4', codes: [], act: 0 };
  const panels = []; let grid, cmd, list, dir, sel = 0, hits = [];

  function catalog() {
    document.querySelectorAll('section.page').forEach((sec) => {
      const cat = CAT[sec.id] || sec.id; const bar = sec.querySelector(':scope > .fnbar');
      if (bar && KCODE[sec.id]) { // key-figure strip above the function bar becomes its own function
        const pre = []; for (let n = sec.firstChild; n && n !== bar; n = n.nextSibling) pre.push(n);
        if (pre.some((n) => n.nodeType === 1)) {
          const w = document.createElement('div'); w.className = 'fsub v2k'; w.dataset.fn = KCODE[sec.id]; pre.forEach((n) => w.appendChild(n)); sec.insertBefore(w, bar);
          add(KCODE[sec.id], 'Key figures', cat, sec.id, w);
        }
      }
      (bar ? Array.from(bar.querySelectorAll('button[data-fn]')) : []).forEach((b) => {
        const code = b.dataset.fn; const node = sec.querySelector(':scope > .fsub[data-fn="' + code + '"]'); if (!node) return;
        const t = b.cloneNode(true); const k = t.querySelector('b'); if (k) k.remove();
        add(code, t.textContent.trim(), cat, sec.id, node);
      });
    });
  }
  function add(code, title, cat, page, node) { if (fns[code]) return; fns[code] = { code, title, cat, page, node, home: node.parentNode }; order.push(code); }

  let rt = 0; const redraw = () => { clearTimeout(rt); rt = setTimeout(() => { TT.anim = false; if (window.TTrun) window.TTrun(); }, 40); };
  function save() {
    try { localStorage.setItem('v2-ws', JSON.stringify(st)); } catch (e) { /* storage blocked */ }
    try { history.replaceState(null, '', '#ws=' + st.l + ':' + st.codes.join(',')); } catch (e) { /* file:// */ }
  }
  function frame(node) { node.querySelectorAll('iframe[data-src]').forEach((f) => { if (!f.getAttribute('src')) f.setAttribute('src', f.dataset.src); }); }
  function load(code, i) {
    const f = fns[code]; if (!f) return false;
    if (i == null) i = st.act;
    const j = st.codes.indexOf(code);
    if (j === i) { setAct(i); return true; }
    const old = st.codes[i];
    if (j >= 0 && j < LAYOUTS[st.l]) { st.codes[j] = old; put(j); } // already on screen: swap the two panels
    else if (j >= 0) st.codes[j] = old;
    st.codes[i] = code; put(i); setAct(i); save(); redraw();
    return true;
  }
  function put(i) {
    const p = panels[i], code = st.codes[i], f = fns[code];
    Array.from(p.bd.children).forEach((n) => { const g = fns[n.dataset.fn]; if (g && st.codes.indexOf(g.code) !== i) { n.hidden = true; g.home.appendChild(n); } });
    if (!f) { p.code.textContent = '—'; p.title.textContent = 'empty · type a function'; p.cat.textContent = ''; return; }
    p.code.textContent = f.code; p.title.textContent = f.title; p.cat.textContent = f.cat;
    if (f.node.parentNode !== p.bd) p.bd.appendChild(f.node);
    f.node.hidden = false; frame(f.node); p.bd.scrollTop = 0;
  }
  function setAct(i) { st.act = i; panels.forEach((p, k) => p.el.classList.toggle('act', k === i)); save(); }
  function layout(l) {
    if (!LAYOUTS[l]) return; st.l = l; grid.className = 'v2-grid ' + l;
    panels.forEach((p, k) => { p.el.hidden = k >= LAYOUTS[l]; });
    if (st.act >= LAYOUTS[l]) st.act = 0;
    document.querySelectorAll('.v2-lay button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === l)));
    setAct(st.act); size(); redraw();
  }
  function size() {
    if (innerWidth < 800 || st.l === 'L1') { grid.style.height = ''; return; } // one panel: the page itself scrolls
    grid.style.height = Math.max(420, innerHeight - grid.getBoundingClientRect().top - 6) + 'px';
  }
  function resolve(v) {
    v = String(v || '').trim().toUpperCase().replace(/\s*<?GO>?$/, ''); if (!v) return null;
    if (fns[v]) return v;
    const a = (window.TTalias || {})[v];
    if (a) { if (a[1] && fns[a[1]]) return a[1]; return order.find((c) => fns[c].page === a[0] && !fns[c].node.classList.contains('v2k')) || order.find((c) => fns[c].page === a[0]) || null; }
    return null;
  }
  function search(q) {
    q = q.trim().toUpperCase(); if (!q) return [];
    const r = [];
    order.forEach((c) => { const f = fns[c]; const s = (f.title + ' ' + f.cat).toUpperCase();
      const k = c === q ? 0 : c.startsWith(q) ? 1 : c.includes(q) ? 2 : s.includes(q) ? 3 : -1; if (k >= 0) r.push([k, c]); });
    const a = (window.TTalias || {})[q]; const ac = a && resolve(q); if (ac && !r.some((x) => x[1] === ac)) r.push([0.5, ac]);
    return r.sort((x, y) => x[0] - y[0]).slice(0, 14).map((x) => x[1]);
  }
  function showList() {
    hits = search(cmd.value); sel = 0; list.replaceChildren(); list.hidden = !hits.length;
    hits.forEach((c, i) => { const f = fns[c]; const d = document.createElement('div'); d.className = 'v2-hit' + (i === sel ? ' on' : '');
      d.innerHTML = '<b></b><span></span><i></i>'; d.children[0].textContent = c; d.children[1].textContent = f.title; d.children[2].textContent = f.cat;
      d.onmousedown = (e) => { e.preventDefault(); pick(c); }; list.appendChild(d); });
  }
  function mark() { Array.from(list.children).forEach((d, i) => d.classList.toggle('on', i === sel)); }
  function pick(c) { if (c && load(c)) { cmd.value = ''; list.hidden = true; cmd.classList.remove('bad'); cmd.blur(); } else cmd.classList.add('bad'); }
  function directory(i) {
    if (i != null) setAct(i);
    dir.replaceChildren(); const by = {};
    order.forEach((c) => { (by[fns[c].cat] = by[fns[c].cat] || []).push(c); });
    const h = document.createElement('div'); h.className = 'v2-dh'; h.textContent = 'FUNCTION DIRECTORY · loads into panel ' + (st.act + 1) + ' · Esc to close'; dir.appendChild(h);
    const g = document.createElement('div'); g.className = 'v2-dg'; dir.appendChild(g);
    Object.keys(by).forEach((cat) => { const box = document.createElement('div'); const t = document.createElement('h3'); t.textContent = cat; box.appendChild(t);
      by[cat].forEach((c) => { const a = document.createElement('button'); a.innerHTML = '<b></b><span></span>'; a.children[0].textContent = c; a.children[1].textContent = fns[c].title;
        if (st.codes.slice(0, LAYOUTS[st.l]).includes(c)) a.classList.add('on'); a.onclick = () => { dir.hidden = true; load(c); }; box.appendChild(a); });
      g.appendChild(box); });
    dir.hidden = false;
  }
  function step(d) { const c = st.codes[st.act], f = fns[c]; if (!f) return; const same = order.filter((x) => fns[x].page === f.page); load(same[(same.indexOf(c) + d + same.length) % same.length]); }

  function build() {
    catalog();
    const top = document.querySelector('.cmdline'); const old = document.getElementById('cmd');
    cmd = old.cloneNode(true); old.replaceWith(cmd); // drops the classic page's command handlers
    cmd.placeholder = 'Function code or words (GOVT, OIS, swap, inflation…) · Enter loads into the active panel · ? directory · 1–4 panel · [ ] next/prev';
    const lay = document.createElement('div'); lay.className = 'v2-lay';
    lay.innerHTML = '<button data-l="L1" title="One panel">▣</button><button data-l="L2" title="Two panels">◫</button><button data-l="L3" title="One large, two small">⊞</button><button data-l="L4" title="Four panels">▦</button><button class="v2-dirb" title="All functions (?)">☰ FUNCTIONS</button>';
    top.appendChild(lay);
    lay.querySelectorAll('button[data-l]').forEach((b) => { b.onclick = () => layout(b.dataset.l); });
    lay.querySelector('.v2-dirb').onclick = () => directory();
    list = document.createElement('div'); list.className = 'v2-list'; list.hidden = true; top.appendChild(list);
    dir = document.createElement('div'); dir.className = 'v2-dir'; dir.hidden = true; dir.onclick = (e) => { if (e.target === dir) dir.hidden = true; };
    grid = document.createElement('div'); grid.className = 'v2-grid';
    for (let i = 0; i < 4; i++) {
      const el = document.createElement('div'); el.className = 'v2p';
      el.innerHTML = '<header><span class="v2n">' + (i + 1) + '</span><b class="v2c"></b><span class="v2t"></span><span class="v2cat"></span><button class="v2max" title="Fill the screen / back">⤢</button></header><div class="v2bd"></div>';
      const p = { el, bd: el.querySelector('.v2bd'), code: el.querySelector('.v2c'), title: el.querySelector('.v2t'), cat: el.querySelector('.v2cat') };
      el.addEventListener('pointerdown', () => { if (st.act !== i) setAct(i); });
      el.querySelector('.v2c').onclick = () => directory(i); el.querySelector('.v2t').onclick = () => directory(i);
      el.querySelector('.v2max').onclick = (e) => { e.stopPropagation(); if (st.l === 'L1' && st.prev) { const pv = st.prev; st.prev = null; layout(pv); } else { st.prev = st.l; if (i !== 0) { const a = st.codes[0]; st.codes[0] = st.codes[i]; st.codes[i] = a; put(0); put(i); } st.act = 0; layout('L1'); } };
      panels.push(p); grid.appendChild(el);
    }
    const anchor = document.querySelector('section.page'); anchor.parentNode.insertBefore(grid, anchor); (document.querySelector('.bt') || document.body).appendChild(dir);

    cmd.addEventListener('input', showList);
    cmd.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 120));
    cmd.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { cmd.value = ''; list.hidden = true; cmd.blur(); return; }
      if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); sel = (sel + 1) % hits.length; mark(); return; }
      if (e.key === 'ArrowUp' && hits.length) { e.preventDefault(); sel = (sel - 1 + hits.length) % hits.length; mark(); return; }
      if (e.key === 'Enter') { e.preventDefault(); pick(resolve(cmd.value) || hits[sel]); }
    });
    window.addEventListener('keydown', (e) => { // capture: the classic page's single-key tab shortcuts are replaced
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && !dir.hidden) { dir.hidden = true; return; }
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      const k = e.key; let done = true;
      if (/^[1-4]$/.test(k)) { const i = +k - 1; if (i < LAYOUTS[st.l]) setAct(i); }
      else if (k === '/') { e.preventDefault(); cmd.focus(); }
      else if (k === '?') directory();
      else if (k === ']' || k === '.') step(1);
      else if (k === '[' || k === ',') step(-1);
      else if (/^[0-9a-zA-Z]$/.test(k) && !dir.hidden) done = false;
      else if (/^[a-zA-Z0]$/.test(k)) { cmd.focus(); cmd.value = ''; done = false; } // typing anywhere starts a command
      else done = false;
      if (done) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    // links elsewhere on the page (tiles, alerts) that jump to a classic tab load the function into the active panel instead
    window.TTshow = (page, fn) => { const c = (fn && fns[fn]) ? fn : order.find((x) => fns[x].page === page); if (c) load(c); };
    window.FIfn = (fn) => load(fn); window.TTgo = (t) => { const c = resolve(t); return c ? load(c) : false; };
    const mon = document.querySelector('.tabs .mon'); if (mon && mon.getAttribute('aria-pressed') === 'true') mon.click();

    let saved = null; try { saved = JSON.parse(localStorage.getItem('v2-ws') || 'null'); } catch (e) { /* ignore */ }
    const m = /^#ws=(L[1-4]):([A-Z0-9,]*)/.exec(hash0 || '');
    const legacy = /^#(\w+)(?:\/(\w+))?/.exec(hash0 || '');
    const def = ['MKT', 'GOVT', 'FXC', 'GNDM'].map((c) => fns[c] ? c : order[0]);
    st.codes = m ? m[2].split(',') : (saved && saved.codes) || def;
    st.l = m ? m[1] : (saved && LAYOUTS[saved.l] ? saved.l : 'L4'); st.act = (saved && saved.act) || 0;
    st.codes = [0, 1, 2, 3].map((i) => fns[st.codes[i]] ? st.codes[i] : def[i]);
    st.codes = st.codes.filter((c, i) => st.codes.indexOf(c) === i); while (st.codes.length < 4) st.codes.push(order.find((c) => !st.codes.includes(c)));
    if (!m && legacy && CAT[legacy[1]]) { const c = (legacy[2] && fns[legacy[2]]) ? legacy[2] : order.find((x) => fns[x].page === legacy[1]); if (c) { st.l = 'L1'; const j = st.codes.indexOf(c); if (j > 0) st.codes[j] = st.codes[0]; st.codes[0] = c; st.act = 0; } }
    document.querySelectorAll('section.page').forEach((s) => { s.querySelectorAll(':scope > .fsub').forEach((x) => { x.hidden = true; }); });
    [0, 1, 2, 3].forEach(put); layout(st.l); save();
    let lw = []; const ro = new ResizeObserver(() => { const w = panels.map((p) => p.bd.clientWidth); if (w.join() !== lw.join()) { lw = w; redraw(); } });
    panels.forEach((p) => ro.observe(p.bd));
    window.addEventListener('resize', size);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(build, 0)); else build();
})();
