// BDDK section, part 1: the data layer and the data browser.
// Files under bddk/ (written by scripts/bddk.py on GitHub's runners) hold one table each: items × columns × periods.
// They are loaded on demand through F45's loader hook as groups named 'b:<path>' (e.g. 'b:m/t01/sektor'),
// so every F45 helper (S, F, need, D, yoy …) works on them. Series codes are '<item>:<column>' indices.
(function () {
  const F = window.F45; if (!F) return;
  const { store, LOADERS, ld, N, SG, ML, QL, tone, isN, msg, PD, scaler, fmtB, hidden, C, ln, yago, near, lastN } = F;
  const BV = String(Math.floor(Date.now() / 36e5)); // the BDDK files change hourly while the history backfills
  const fold = (s) => String(s).toLocaleLowerCase('tr').replace(/[ıi̇]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[âà]/g, 'a').replace(/î/g, 'i');
  const normD = (d) => d.length === 7 ? d + '-01' : d;
  function prep(raw, g) {
    const items = raw.items, cols = raw.cols && raw.cols.length ? raw.cols : ['Değer'];
    const dates = Object.keys(raw.rows).sort();
    const j = { g, meta: raw, items, cols, d: dates.map(normD), c: [], n: [], v: [], I: {}, f: raw.n && dates.length > 1 ? freqOf(dates) : '' };
    j.X = j.d.map(PD); j.T = j.X.map(Number);
    items.forEach((it, i) => cols.forEach((c, k) => {
      const code = i + ':' + k; j.I[code] = j.c.length; j.c.push(code); j.n.push(it.n + (cols.length > 1 ? ' · ' + c : ''));
      j.v.push(dates.map((d) => { const r = raw.rows[d][i]; const v = r == null ? null : Array.isArray(r) ? r[k] : (k === 0 ? r : null); return v == null ? null : v; }));
    }));
    j.fold = items.map((it) => fold(it.n));
    return j;
  }
  function freqOf(ds) {
    if (ds[0].length === 10) { const gap = (PD(ds[ds.length - 1]) - PD(ds[0])) / 864e5 / (ds.length - 1); return gap > 4 ? 'weekly' : 'daily'; }
    const m = ds.slice(-6).map((d) => +d.slice(5, 7)); return m.every((x) => x % 3 === 0) && ds.length > 3 ? 'quarterly' : 'monthly';
  }
  LOADERS['b:'] = (g) => fetch('bddk/' + g.slice(2) + '.json.gz?v=' + BV).then((r) => { if (r.status === 404) throw new Error('not downloaded yet: the BDDK history is still being fetched'); if (!r.ok) throw new Error('HTTP ' + r.status); return window.TTgunzip(r); }).then((raw) => prep(raw, g));
  // the TBB files (tbb/) use the same format: groups 't:<path>'
  LOADERS['t:'] = (g) => fetch('tbb/' + g.slice(2) + '.json.gz?v=' + BV).then((r) => { if (r.status === 404) throw new Error('not downloaded yet: the TBB history is still being fetched'); if (!r.ok) throw new Error('HTTP ' + r.status); return window.TTgunzip(r); }).then((raw) => prep(raw, g));
  // whole EVDS datagroups (data45/, page 4's files) as tables with one column: groups 'e:<category>/<datagroup>'
  const EVF = { 'AYLIK': 'monthly', 'ÜÇ AYLIK': 'quarterly', 'YILLIK': 'yearly', 'ALTI AYLIK': 'half-yearly' };
  LOADERS['e:'] = (g) => fetch((g.startsWith('tuik:') ? 'tuik/d/' + g.slice(5) : 'data45/' + g.split('/').pop()) + (g.startsWith('tuik:') ? '.json.gz?v=' : '.json?v=') + encodeURIComponent(window.TT_ASOF || '')).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return window.TTgunzip(r); }).then((x) => {
    const qe = x.f === 'ÜÇ AYLIK';   // EVDS dates a quarter by its first month, the bank statements by the last: use the last
    const rows = {}; x.d.forEach((d, t) => { const m = +d.slice(5, 7); rows[qe && m % 3 === 1 ? d.slice(0, 5) + String(m + 2).padStart(2, '0') + '-01' : d] = x.v.map((v) => v[t]); });
    const j = prep({ items: x.n.map((n, i) => ({ n: n || x.c[i], code: x.c[i] })), cols: ['Değer'], rows, title: x.t, group: x.t, unit: '', evds: true }, g);
    j.f = EVF[x.f] || (/HAFTA/.test(x.f) ? 'weekly' : 'daily'); return j;
  });
  function evdsIdx() {
    const cat = {}; (window.TT_CAT || []).forEach(([c, n]) => { cat[c] = n; });
    return { asof: window.TT_ASOF || '', cat, files: (window.TT_G45 || []).map(([dg, c, t, f, f0]) => ({ p: c + '/' + dg + '.json', title: t, group: t, freq: f, first: f0, cat: c })) };
  }
  // TÜİK dataflows (tuik/d/, the same shape as data45/): groups 'k:<theme>/<file>'
  LOADERS['k:'] = (g) => LOADERS['e:']('tuik:' + g.split('/').pop());
  function tuikIdx() {
    return fetch('tuik/meta/dataflows.json?v=' + BV).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((fl) => {
      const FQ = { 'AYLIK': 'monthly', 'ÜÇ AYLIK': 'quarterly', 'YILLIK': 'yearly', 'ALTI AYLIK': 'half-yearly', 'HAFTALIK': 'weekly', 'GÜNLÜK': 'daily' };
      const files = []; fl.forEach((f) => (f.files || []).forEach((x) => { const th = (f.theme && f.theme[0]) || 'Diğer'; files.push({ p: th + '/' + x.p.split('/').pop(), title: f.tr + ((f.files.length > 1) ? ' · ' + (FQ[x.f] || x.f) : ''), group: f.tr, cat: th, first: x.first, last: x.last }); }));
      return { asof: '', files };
    });
  }
  const IDX = {}, idxP = {};
  function idx(src) {
    src = src || 'bddk';
    if (src === 'tcmb' && !IDX.tcmb) IDX.tcmb = evdsIdx();
    if (IDX[src]) return Promise.resolve(IDX[src]);
    if (src === 'tuik' && !idxP.tuik) idxP.tuik = tuikIdx().then((j) => (IDX.tuik = j)).catch((e) => { idxP.tuik = null; throw e; });
    if (!idxP[src]) idxP[src] = fetch(src + '/index.json?v=' + BV).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((j) => (IDX[src] = j)).catch((e) => { idxP[src] = null; throw e; });
    return idxP[src];
  }
  const PFX = { bddk: 'b:', tbb: 't:', tcmb: 'e:', tuik: 'k:' };
  const gOf = (el, p) => PFX[(el && el.dataset.src) || 'bddk'] + p.replace(/\.json$/, '');
  // ---- access by name ----
  // item: index, or a regexp / string matched against the folded item names (first match wins; '^…$' for exact)
  function itemOf(g, item) {
    const j = store[g]; if (!j) return -1;
    if (typeof item === 'number') return item;
    const list = Array.isArray(item) ? item : [item];
    for (const q of list) {
      const re = q instanceof RegExp ? new RegExp(q.source, 'i') : new RegExp(fold(q).replace(/[.*+?()[\]{}|\\]/g, (c) => c === '|' ? '|' : '\\' + c), 'i');
      const i = j.fold.findIndex((n) => re.test(n)); if (i >= 0) return i;
    }
    return -1;
  }
  function colOf(g, col) {
    const j = store[g]; if (!j) return -1;
    if (col == null) return j.cols.length - 1;
    if (typeof col === 'number') return col < 0 ? j.cols.length + col : col;
    const k = j.cols.findIndex((c) => fold(c) === fold(col)); return k >= 0 ? k : j.cols.findIndex((c) => fold(c).includes(fold(col)));
  }
  // series of one item and column: [{x, d, y}]; o.k scales, o.from filters by date
  function s(g, item, col, o) {
    const i = itemOf(g, item), k = colOf(g, col); if (i < 0 || k < 0) return [];
    return F.S(g, i + ':' + k, o);
  }
  // sum of several items (missing ones count as zero only if at least one is present)
  function sum(g, items, col, o) {
    const m = new Map();
    items.forEach((it) => s(g, it, col, o).forEach((p) => { const q = m.get(p.d); if (q) q.y += p.y; else m.set(p.d, { x: p.x, d: p.d, y: p.y }); }));
    return Array.from(m.values()).sort((a, b) => a.x - b.x);
  }
  // pointwise combine series: fn(a, b, …) on matching dates
  function zip(fn, ...ss) {
    const maps = ss.map((q) => new Map(q.map((p) => [p.d, p.y])));
    return ss[0].map((p) => { const v = fn(...maps.map((m) => m.get(p.d))); return isN(v) ? { x: p.x, d: p.d, y: v } : null; }).filter(Boolean);
  }
  const ratio = (a, b, k) => zip((x, y) => isN(x) && isN(y) && y ? x / y * (k == null ? 100 : k) : null, a, b);
  // monthly year-to-date flows (P&L) -> single-month flows and 12-month rolling sums
  function ytdMonthly(ser) { return ser.map((p, i) => { const m = p.x.getUTCMonth(); const prev = ser[i - 1]; if (m === 0) return { x: p.x, d: p.d, y: p.y }; if (!prev || prev.x.getUTCMonth() !== m - 1) return null; return { x: p.x, d: p.d, y: p.y - prev.y }; }).filter(Boolean); }
  function ytd12(ser) {
    const by = new Map(ser.map((p) => [p.d.slice(0, 7), p.y]));
    return ser.map((p) => { const y = p.x.getUTCFullYear(), m = p.x.getUTCMonth() + 1; if (m === 12) return { x: p.x, d: p.d, y: p.y }; const dec = by.get((y - 1) + '-12'), ly = by.get((y - 1) + '-' + String(m).padStart(2, '0')); return isN(dec) && isN(ly) ? { x: p.x, d: p.d, y: p.y + dec - ly } : null; }).filter(Boolean);
  }
  // units: what one stored number means in a file
  function unitOf(j, k, name) {
    const u = fold(j.meta.unit || ''), c = fold(j.cols[k] || ''), n = fold(name || '');
    if (/sayisi|\(adet\)|\(kisi\)|\(gun\)/.test(n)) return [1, 'n'];
    if (/\(%\)|oran|rasyo|\(yuzde\)/.test(n) && !/tutar/.test(n)) return [1, '%'];
    if (/rasyo|yuzde|oran/.test(c) || /yuzde/.test(u)) return [1, '%'];
    if (/adet|sayi|^kisi/.test(c)) return [1, 'n'];
    if (/milyon/.test(c)) return [1e6, 'TL'];
    const cur = /usd/.test(u) || j.meta.cur === 'USD' ? '$' : 'TL';
    if (/bin/.test(u)) return [1e3, cur];
    if (/milyon/.test(u)) return [1e6, cur];
    return [1, j.meta.cur === 'USD' ? '$' : j.meta.unit ? cur : 'n'];
  }
  const B = { idx, prep, fold, itemOf, colOf, s, sum, zip, ratio, ytdMonthly, ytd12, unitOf, normD, BV };
  window.BDDK = B;

  // ---- data browser: every BDDK file, every item and column, four transforms, CSV ----
  const elm = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function seg(items, cur, on) {
    const sg = elm('span', 'seg');
    items.forEach(([k, t]) => { const b = elm('button', null, t); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(k === cur)); b.addEventListener('click', () => { sg.querySelectorAll('button').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); on(k); }); sg.appendChild(b); });
    return sg;
  }
  const TRS = [['lv', 'LEVEL'], ['yy', '% Y/Y'], ['dy', 'Δ Y/Y'], ['pp', '% PERIOD']];
  const RGS = [['2', '2Y'], ['5', '5Y'], ['10', '10Y'], ['0', 'ALL']];
  function transform(sr, tr, cur) {
    if (tr === 'yy') return cur === '%' ? F.yoy(sr, 'd') : F.yoy(sr);
    if (tr === 'dy') return F.yoy(sr, 'd');
    if (tr === 'pp') return sr.map((p, i) => i === 0 ? null : { x: p.x, d: p.d, y: cur === '%' ? p.y - sr[i - 1].y : (sr[i - 1].y > 0 && p.y > 0 ? (p.y / sr[i - 1].y - 1) * 100 : null) }).filter((p) => p && isN(p.y));
    return sr;
  }
  const DS = { m: 'Monthly bulletin', w: 'Weekly bulletin', d: 'Daily bulletin', f: 'FinTürk (provinces)', b: 'Non-bank financial institutions' };
  const DST = { m: 'TBB financial statements', b: 'TBB regional statistics', r: 'TBB Risk Merkezi' };
  const fileLabel = (f) => f.p.startsWith('m/') ? (f.title + (f.cur === 'USD' ? ' (USD)' : '')) : f.p.startsWith('b/') ? f.group + ' · ' + f.title : f.title;
  const dateLbl = (j, i) => j.f === 'monthly' ? ML(j.d[i]) : j.f === 'quarterly' ? QL(j.d[i]) : TT.dt(j.d[i]);
  function paint(el) {
    const ui = el.__ui, st = el.__st, g = gOf(el, st.p), j = store[g];
    if (!j) return;
    if (ui.cur !== g) {
      ui.cur = g; ui.it.replaceChildren(); ui.it2.replaceChildren(); ui.it2.appendChild(new Option('— compare with: none —', ''));
      j.items.forEach((it, i) => { const t = (it.f === 'i' ? '   ' : '') + it.n; ui.it.appendChild(new Option(t, i)); ui.it2.appendChild(new Option(t, i)); });
      ui.col.replaceChildren(); j.cols.forEach((c, k) => ui.col.appendChild(new Option(c, k)));
      if (st.k == null || st.k >= j.cols.length) st.k = j.cols.length - 1;
      if (st.i == null || st.i >= j.items.length) st.i = 0;
    }
    ui.it.value = st.i; ui.it2.value = st.i2 == null ? '' : st.i2; ui.col.value = st.k; ui.col.hidden = j.cols.length < 2;
    const k = +st.k, u = unitOf(j, k, j.items[st.i].n), cur = u[1];
    const A = F.S(g, st.i + ':' + k, { k: u[0] }), Bs = st.i2 !== '' && st.i2 != null ? F.S(g, st.i2 + ':' + k, { k: u[0] }) : null;
    let ta = transform(A, st.tr, cur), tb = Bs ? transform(Bs, st.tr, cur) : null;
    const lastX = lastN(A) ? +lastN(A).x : Date.now();
    if (st.rg !== '0') { const t0 = yago(lastX, +st.rg); ta = ta.filter((p) => +p.x >= t0); if (tb) tb = tb.filter((p) => +p.x >= t0); }
    let sc = { k: 1, u: st.tr === 'lv' || st.tr === 'dy' ? '' : (cur === '%' ? 'pp' : '%') };
    if (st.tr === 'lv' || st.tr === 'dy') { const mx = d3.max(ta.concat(tb || []), (p) => Math.abs(p.y)) || 0; sc = scaler(cur === 'n' ? '' : cur, mx); if (cur === '%') sc = { k: 1, u: st.tr === 'dy' ? 'pp' : '%' }; }
    const sh = (n) => n.length > 70 ? n.slice(0, 68) + '…' : n;
    const ser = [ln(sh(j.items[st.i].n) + (sc.u ? ' (' + sc.u + ')' : ''), C.am, ta.map((p) => ({ x: p.x, y: p.y * sc.k })), { width: 2 })];
    if (tb) ser.push(ln(sh(j.items[st.i2].n), C.cy, tb.map((p) => ({ x: p.x, y: p.y * sc.k }))));
    const mx = d3.max(ser.flatMap((q) => q.values), (p) => Math.abs(p.y)) || 0, dec = mx < 10 ? 2 : mx < 100 ? 1 : 0;
    if (!ser[0].values.length) msg(ui.ch, 'No observations in this range.');
    else TT.chart(ui.ch, ser, { height: 280, yFmt: (v) => N(v, dec), tipFmt: (v) => N(v, 2), refs: st.tr === 'lv' ? [] : [{ y: 0, label: '' }] });
    ui.note.textContent = ((el.dataset.src === 'tbb' ? DST : DS)[st.p[0]] || '') + ' · ' + (j.meta.title || '') + ' · ' + (j.meta.group || '') + ' · column: ' + j.cols[k] + ' · unit: ' + (j.meta.unit || (cur === '%' ? 'per cent' : '—')) + ' · ' + j.f + ', ' + j.d.length + ' periods from ' + dateLbl(j, 0) + ' · file ' + (el.dataset.src || 'bddk') + '/' + st.p;
    ui.tb.replaceChildren();
    const tw = (t, cls, tr) => { const x = tr.insertCell(); x.textContent = t; if (cls) x.className = cls; return x; };
    j.items.forEach((it, i) => {
      const v = j.v[j.I[i + ':' + k]]; let li = v.length - 1; while (li >= 0 && v[li] == null) li--;
      const u = unitOf(j, k, it.n), cur = u[1];
      const tr = ui.tb.insertRow(); tr.dataset.i = i; if (i === +st.i) tr.className = 'sel';
      tw(it.s != null ? String(it.s) : '', 'mu', tr); const tn = tw((it.f === 'i' ? '  ' : '') + it.n, 'nm' + (it.f === 'b' ? ' am' : ''), tr); tn.title = it.n;
      if (li < 0) { tw('—', 'r', tr); tw('', 'r', tr); tw('', 'r', tr); tw('', 'r', tr); return; }
      tw(fmtB(v[li] * u[0], cur === 'n' ? '' : cur), 'r', tr); tw(dateLbl(j, li), 'r mu', tr);
      let pi = li - 1; while (pi >= 0 && v[pi] == null) pi--;
      const ch = pi < 0 ? null : cur === '%' ? v[li] - v[pi] : v[pi] > 0 && v[li] > 0 ? (v[li] / v[pi] - 1) * 100 : null;
      tone(tw(isN(ch) ? SG(ch, 1) + (cur === '%' ? ' pp' : '%') : '—', 'r', tr), ch);
      const ya = near(F.S(g, i + ':' + k), yago(j.X[li]), j.f === 'weekly' ? 4 : j.f === 'daily' ? 4 : 20);
      const cy = !ya ? null : cur === '%' ? v[li] - ya.y : ya.y > 0 && v[li] > 0 ? (v[li] / ya.y - 1) * 100 : null;
      tone(tw(isN(cy) ? SG(cy, 1) + (cur === '%' ? ' pp' : '%') : '—', 'r', tr), cy);
    });
  }
  function load(el) {
    const st = el.__st, ui = el.__ui; const g = gOf(el, st.p);
    if (store[g]) return paint(el);
    if (location.protocol === 'file:') return msg(ui.ch, 'Open the published page: this data is loaded on demand.');
    msg(ui.ch, 'Loading…');
    ld(g).then(() => paint(el)).catch((e) => msg(ui.ch, 'Could not load data (' + e.message + ').'));
  }
  function csv(p, el) {
    const g = gOf(el, p), j = store[g]; if (!j) return;
    const q = (x) => /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
    const lines = ['date,' + j.n.map(q).join(',')];
    j.d.forEach((d, t) => lines.push(d + ',' + j.v.map((v) => v[t] == null ? '' : v[t]).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = ((el && el.dataset.src) || 'bddk') + '_' + p.replace(/\.json$/, '').replace(/\//g, '_') + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  dash.draw('b-br', {
    mount(el) {
      const ui = { files: [] };
      el.classList.add('br');
      const bar = elm('div', 'br-c');
      ui.t = elm('select'); ui.t.setAttribute('aria-label', 'Table');
      ui.gr = elm('select'); ui.gr.setAttribute('aria-label', 'Bank group');
      ui.col = elm('select'); ui.col.setAttribute('aria-label', 'Column');
      ui.it = elm('select'); ui.it.setAttribute('aria-label', 'Item');
      ui.it2 = elm('select'); ui.it2.setAttribute('aria-label', 'Compare with');
      ui.cnt = elm('b', null, '…');
      const st = () => el.__st;
      const pick = () => { const f = ui.files.find((x) => x.p === ui.gr.value) || ui.files.find((x) => x.dir === ui.t.value); return f; };
      ui.t.addEventListener('change', () => { const same = ui.files.filter((x) => x.dir === ui.t.value); const keep = same.find((x) => x.p.split('/').pop() === st().p.split('/').pop()); fillGroups(el, ui.t.value); ui.gr.value = (keep || same[0]).p; Object.assign(st(), { p: ui.gr.value, i: 0, i2: '', k: null }); ui.cur = null; load(el); });
      ui.gr.addEventListener('change', () => { Object.assign(st(), { p: ui.gr.value }); ui.cur = null; load(el); });
      ui.col.addEventListener('change', () => { st().k = +ui.col.value; load(el); });
      ui.it.addEventListener('change', () => { st().i = +ui.it.value; load(el); });
      ui.it2.addEventListener('change', () => { st().i2 = ui.it2.value === '' ? '' : +ui.it2.value; load(el); });
      const dl = elm('button', 'csv', 'CSV ↓'); dl.type = 'button'; dl.title = 'Download this table (every item and column)'; dl.addEventListener('click', () => csv(st().p, el));
      bar.append(ui.cnt, ui.t, ui.gr, ui.col);
      const bar2 = elm('div', 'br-c');
      ui.trs = seg(TRS, 'lv', (k) => { st().tr = k; load(el); }); ui.rgs = seg(RGS, '5', (k) => { st().rg = k; load(el); });
      bar2.append(ui.it, ui.it2, ui.trs, ui.rgs, dl);
      ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '300px';
      ui.note = elm('p', 'note');
      const tw = elm('div', 'tw br-t'); const tbl = elm('table', 'tb'); const th = tbl.createTHead().insertRow();
      ['#', 'Item (click to chart)', 'Latest', 'Date', 'Δ prev.', 'Δ y/y'].forEach((h, i) => th.appendChild(elm('th', i > 1 ? 'r' : null, h)));
      ui.tb = tbl.createTBody(); tw.appendChild(tbl);
      ui.tb.addEventListener('click', (e) => { const tr = e.target.closest('tr'); if (tr && tr.dataset.i != null) { st().i = +tr.dataset.i; load(el); ui.ch.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
      el.append(bar, bar2, ui.ch, ui.note, tw);
      el.__ui = ui;
      return ui;
    },
    update(el) {
      const ui = el.__ui; if (!ui || hidden(el)) return;
      if (!ui.files.length) {
        if (location.protocol === 'file:') return msg(ui.ch, 'Open the published page: this data is loaded on demand.');
        idx(el.dataset.src).then((ix) => {
          const pre = (el.dataset.ds || '').split(',');
          ui.files = ix.files.filter((f) => pre.some((p) => f.p.startsWith(p))).map((f) => Object.assign({ dir: f.p.split('/').slice(0, -1).join('/') }, f));
          if (!ui.files.length) return msg(ui.ch, 'This bulletin is still being downloaded; it will appear here within a few hours.');
          const dirs = []; ui.files.forEach((f) => { if (!dirs.includes(f.dir)) dirs.push(f.dir); });
          ui.t.replaceChildren(); dirs.forEach((d) => { const f = ui.files.find((x) => x.dir === d); ui.t.appendChild(new Option(fileLabel(f), d)); });
          ui.cnt.textContent = dirs.length + ' TABLES · ' + ui.files.length + ' FILES';
          const p0 = el.dataset.p && ui.files.find((f) => f.p === el.dataset.p) ? el.dataset.p : ui.files[0].p;
          el.__st = Object.assign({ p: p0, i: 0, i2: '', k: null, tr: 'lv', rg: '5' }, el.__st || {});
          const f0 = ui.files.find((f) => f.p === el.__st.p); ui.t.value = f0.dir; fillGroups(el, f0.dir); ui.gr.value = f0.p;
          load(el);
        }).catch((e) => msg(ui.ch, 'Could not load the BDDK index (' + e.message + ').'));
        return;
      }
      load(el);
    }
  });
  function fillGroups(el, dir) {
    const ui = el.__ui; ui.gr.replaceChildren();
    ui.files.filter((f) => f.dir === dir).forEach((f) => ui.gr.appendChild(new Option((f.group || f.p.split('/').pop()) + ' · ' + (f.n || 0) + ' periods', f.p)));
    ui.gr.hidden = ui.gr.options.length < 2;
  }
  // open a file / item in the browser of the screen that holds it
  B.open = function (p, item) {
    const src = p.startsWith('tbb:') ? 'tbb' : 'bddk'; if (src === 'tbb') p = p.slice(4);
    const el = Array.from(document.querySelectorAll('[data-draw="b-br"]')).find((x) => (x.dataset.src || 'bddk') === src && (x.dataset.ds || '').split(',').some((q) => p.startsWith(q)));
    if (!el) return;
    const sec = el.closest('section.page'), fs = el.closest('.fsub');
    if (window.TTshow) window.TTshow(sec.id, fs && fs.dataset.fn);
    el.__st = Object.assign(el.__st || { tr: 'lv', rg: '5' }, { p, i: 0, i2: '', k: null });
    const ui = el.__ui; if (ui) ui.cur = null;
    const go = () => { if (ui && ui.files.length) { const f = ui.files.find((x) => x.p === p); if (f) { ui.t.value = f.dir; fillGroups(el, f.dir); ui.gr.value = p; } } const g = gOf(el, p); ld(g).then(() => { if (item != null) el.__st.i = Math.max(0, itemOf(g, item)); paint(el); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }); };
    setTimeout(go, 60);
  };
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-bopen]'); if (!a) return; e.preventDefault(); const [p, it] = a.dataset.bopen.split('|'); B.open(p, it); });
})();
