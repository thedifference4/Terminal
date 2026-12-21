// TÜİK · HMB section: data layer for TÜİK SDMX files (tuik/d/<flow>[__M|Q|A].json, fetched by scripts/tuik.py)
// and the data browser that reaches every dataflow. The curated pages (prices, production, jobs, trade,
// provinces) are in tuik2.js. Files: {g, t, f, theme, c:[code.code…], n:[labels], d, v, dims:[{id,name,codes}], fixed}.
(function () {
  const F = window.F45; if (!F) return;
  const { store, LOADERS, ld, N, SG, ML, MY, QL, QY, LN, ln, C, PAL, tone, isN, msg, PD, near, yago, lastN, hidden } = F;
  const VER = window.TT_ASOF || '';
  // ---- loading and indexing ----
  function prepU(j) {
    j.X = j.d.map(PD); j.T = j.X.map(Number); j.I = {}; j.c.forEach((c, i) => { j.I[c] = i; });
    j.P = j.c.map((c) => c.split('.'));
    // the position of each varying dimension in the dotted code
    j.pos = {}; const used = new Set(); const np = j.P.length ? j.P[0].length : 0;
    (j.dims || []).forEach((dm) => {
      const want = Object.keys(dm.codes).sort().join('|');
      for (let i = 0; i < np; i++) { if (used.has(i)) continue; const have = Array.from(new Set(j.P.map((p) => p[i]))).sort().join('|'); if (have === want) { j.pos[dm.id] = i; used.add(i); break; } }
    });
    return j;
  }
  LOADERS['u:'] = (g) => fetch('tuik/d/' + g.slice(2) + '.json.gz?v=' + encodeURIComponent(VER)).then((r) => { if (r.status === 404) throw new Error('not downloaded yet'); if (!r.ok) throw new Error('HTTP ' + r.status); return window.TTgunzip(r); }).then(prepU);
  let metaP = null;
  const meta = () => metaP || (metaP = fetch('tuik/meta/dataflows.json?v=' + encodeURIComponent(VER)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch((e) => { metaP = null; throw e; }));
  // series indices matching a filter {dimId: code | [codes] | RegExp on the label}; '*' = any
  function pick(g, flt) {
    const j = store[g]; if (!j) return [];
    const ks = Object.keys(flt || {});
    return j.c.map((c, i) => i).filter((i) => ks.every((k) => {
      const want = flt[k]; if (want === '*') return true;
      const p = j.pos[k]; const dm = (j.dims || []).find((x) => x.id === k);
      if (p == null) return false; const code = j.P[i][p];
      if (want instanceof RegExp) return want.test(dm.codes[code] || code);
      return Array.isArray(want) ? want.includes(code) : code === want;
    }));
  }
  const ser = (g, i, k) => { const j = store[g]; if (!j || i == null || i < 0) return []; const v = j.v[i], out = []; for (let t = 0; t < v.length; t++) if (v[t] != null) out.push({ x: j.X[t], d: j.d[t], y: v[t] * (k || 1) }); return out; };
  const one = (g, flt, k) => ser(g, pick(g, flt)[0], k);
  const lab = (g, dim, code) => { const j = store[g]; const dm = j && (j.dims || []).find((x) => x.id === dim); return dm ? (dm.codes[code] || code) : code; };
  const codeOf = (g, i, dim) => { const j = store[g]; return j && j.pos[dim] != null ? j.P[i][j.pos[dim]] : null; };
  const U = { prepU, meta, pick, ser, one, lab, codeOf, g: (id) => 'u:' + id };
  window.TU = U;

  // ---- data browser over every dataflow ----
  const FQ = { 'AYLIK': 'monthly', 'ÜÇ AYLIK': 'quarterly', 'YILLIK': 'annual', 'ALTI AYLIK': 'half-yearly', 'HAFTALIK': 'weekly', 'GÜNLÜK': 'daily' };
  const elm = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const fold = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  function seg(items, cur, on) {
    const s = elm('span', 'seg');
    items.forEach(([k, t]) => { const b = elm('button', null, t); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(k === cur)); b.addEventListener('click', () => { s.querySelectorAll('button').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); on(k); }); s.appendChild(b); });
    return s;
  }
  const TRS = [['lv', 'LEVEL'], ['yy', '% Y/Y'], ['pp', '% PERIOD']], RGS = [['5', '5Y'], ['10', '10Y'], ['0', 'ALL']];
  function tr(s, k) {
    if (k === 'yy') return s.map((p) => { const q = near(s, yago(p.x), 20); return q && q.y > 0 && p.y > 0 ? { x: p.x, d: p.d, y: (p.y / q.y - 1) * 100 } : null; }).filter(Boolean);
    if (k === 'pp') return s.map((p, i) => i && s[i - 1].y > 0 && p.y > 0 ? { x: p.x, d: p.d, y: (p.y / s[i - 1].y - 1) * 100 } : null).filter(Boolean);
    return s;
  }
  const dl = (j) => j.f === 'YILLIK' ? (d) => d.slice(0, 4) : j.f === 'ÜÇ AYLIK' ? QL : j.f === 'AYLIK' ? ML : TT.dt;
  function csv(j, idx) {
    const q = (s) => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s;
    const lines = ['date,' + idx.map((i) => q(j.c[i])).join(','), 'name,' + idx.map((i) => q(j.n[i])).join(',')];
    j.d.forEach((d, t) => lines.push(d + ',' + idx.map((i) => j.v[i][t] == null ? '' : j.v[i][t]).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = 'tuik_' + j.g + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function paint(el) {
    const ui = el.__ui, st = el.__st; const g = 'u:' + st.file; const j = store[g]; if (!j) return;
    // dimension filters
    if (ui.cur !== g) {
      ui.cur = g; ui.dims.replaceChildren(); st.flt = {};
      (j.dims || []).forEach((dm) => { if (j.pos[dm.id] == null) return; const s = elm('select'); s.setAttribute('aria-label', dm.name); s.appendChild(new Option(dm.name + ': all (' + Object.keys(dm.codes).length + ')', '*'));
        Object.entries(dm.codes).forEach(([c, l]) => s.appendChild(new Option(l + (l !== c ? '  [' + c + ']' : ''), c)));
        s.addEventListener('change', () => { st.flt[dm.id] = s.value; st.i = null; paint(el); }); ui.dims.appendChild(s); });
      st.i = null;
    }
    let idx = pick(g, st.flt); const q = fold(ui.q2.value); if (q) idx = idx.filter((i) => fold(j.n[i]).includes(q));
    if (st.i == null || !idx.includes(st.i)) st.i = idx.find((i) => j.v[i].some((v) => v != null)); if (st.i == null) st.i = idx[0];
    const fx = Object.entries(j.fixed || {}).map(([k, v]) => k + ': ' + v).join(' · ');
    ui.note.textContent = j.g + ' · ' + (FQ[j.f] || j.f) + ' · ' + j.c.length + ' series, ' + idx.length + ' shown · ' + j.d[0] + ' → ' + j.d[j.d.length - 1] + (fx ? ' · ' + fx : '');
    if (st.i == null) { msg(ui.ch, 'No series match the filters.'); ui.tb.replaceChildren(); return; }
    let s = tr(ser(g, st.i), st.tr); const p = lastN(s);
    if (p && st.rg !== '0') { const t0 = yago(p.x, +st.rg); s = s.filter((x) => +x.x >= t0); }
    const mx = d3.max(s, (x) => Math.abs(x.y)) || 0; const dec = mx < 10 ? 2 : mx < 100 ? 1 : 0;
    const nm = j.n[st.i]; ui.title.textContent = nm + (st.tr === 'yy' ? ' · % change on a year earlier' : st.tr === 'pp' ? ' · % change on the previous period' : '');
    if (!s.length) msg(ui.ch, 'No observations.'); else TT.chart(ui.ch, [ln(nm.length > 80 ? nm.slice(0, 78) + '…' : nm, C.am, s, { width: 2 })], { height: 300, yFmt: (v) => N(v, dec), tipFmt: (v) => N(v, 2), tipDate: j.f === 'ÜÇ AYLIK' ? QL : j.f === 'YILLIK' ? (d) => String(d.getUTCFullYear()) : ML, refs: st.tr === 'lv' ? [] : [{ y: 0, label: '' }] });
    // table of the shown series
    ui.tb.replaceChildren(); const D = dl(j);
    idx.slice(0, 600).forEach((i) => { const v = j.v[i]; let li = v.length - 1; while (li >= 0 && v[li] == null) li--;
      const r = ui.tb.insertRow(); r.dataset.i = i; if (i === st.i) r.className = 'sel'; const td = (t, cls) => { const x = r.insertCell(); x.textContent = t; if (cls) x.className = cls; return x; };
      const n = td(j.n[i], 'nm'); n.title = j.n[i] + '  [' + j.c[i] + ']';
      if (li < 0) { td('—', 'r'); td('', 'r'); td('', 'r'); td('', 'r'); return; }
      td(N(v[li], Math.abs(v[li]) < 100 ? 2 : 1), 'r yl'); td(D(j.d[li]), 'r mu');
      let pi = li - 1; while (pi >= 0 && v[pi] == null) pi--; const ch = pi >= 0 && v[pi] > 0 && v[li] > 0 ? (v[li] / v[pi] - 1) * 100 : null; tone(td(isN(ch) ? SG(ch, 1) + '%' : '—', 'r'), ch);
      const ya = near(ser(g, i), yago(j.X[li]), 20); const cy = ya && ya.y > 0 && v[li] > 0 ? (v[li] / ya.y - 1) * 100 : null; tone(td(isN(cy) ? SG(cy, 1) + '%' : '—', 'r'), cy); });
    if (idx.length > 600) { const r = ui.tb.insertRow(); const c = r.insertCell(); c.colSpan = 5; c.className = 'mu'; c.textContent = (idx.length - 600) + ' more: narrow the filters.'; }
    ui.csv.onclick = () => csv(j, idx);
    ui.calc.onclick = () => { const f = ui.flows.find((x) => (x.files || []).some((y) => y.p.endsWith('/' + st.file + '.json'))); const th = (f && f.theme && f.theme[0]) || 'Diğer';
      const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); if (window.TTshow) window.TTshow('tx', 'XCAL');
      setTimeout(() => window.TTcalc && window.TTcalc.load('main', { s: { A: { src: 'tuik', p: th + '/' + st.file + '.json', item: '^' + esc((window.BDDK ? window.BDDK.fold : fold)(j.n[st.i])) + '$' } }, f: ['A'] }), 400); };
  }
  function open(el, file) {
    const st = el.__st, ui = el.__ui; st.file = file; st.i = null;
    if (location.protocol === 'file:') return msg(ui.ch, 'Open the published page: this data is loaded on demand.');
    msg(ui.ch, 'Loading…'); ld('u:' + file).then(() => paint(el)).catch((e) => msg(ui.ch, 'Could not load this table (' + e.message + ').'));
  }
  function listFlows(el) {
    const ui = el.__ui, st = el.__st; const q = fold(ui.q.value);
    const fl = ui.flows.filter((f) => (!st.th || (f.theme && f.theme[0]) === st.th) && (!q || fold(f.tr + ' ' + f.en + ' ' + f.id + ' ' + (f.theme || []).join(' ')).includes(q)));
    ui.list.replaceChildren();
    let lastT = null;
    fl.slice(0, 400).forEach((f) => { const t2 = (f.theme && f.theme[1]) || ''; if (t2 !== lastT && !q) { lastT = t2; ui.list.appendChild(elm('div', 'note', t2)); }
      const has = (f.files || []).length; const b = elm('button', 'srch-i'); b.type = 'button'; b.textContent = (has ? '' : '· ') + f.tr + (has ? '' : f.skipped ? '  (' + (/no data/.test(f.skipped) ? 'no data at TÜİK' : f.skipped === 'size' ? 'too large to download' : 'revision history, not downloaded') + ')' : '  (not downloaded yet)'); b.title = f.en + ' · ' + f.id + (f.files && f.files[0] ? ' · ' + f.files.map((x) => FQ[x.f] || x.f).join(', ') + ' · ' + f.files[0].first + ' → ' + f.files[0].last : '');
      if (!has) b.style.color = '#666';
      b.addEventListener('click', () => { if (!has) return; ui.files.replaceChildren(); f.files.forEach((x, k) => { const bb = elm('button', null, (FQ[x.f] || x.f) + ' · ' + x.series + ' series'); bb.type = 'button'; bb.setAttribute('aria-pressed', String(k === 0)); bb.addEventListener('click', () => { ui.files.querySelectorAll('button').forEach((y) => y.setAttribute('aria-pressed', String(y === bb))); open(el, x.p.split('/').pop().replace('.json', '')); }); ui.files.appendChild(bb); });
        ui.flow.textContent = f.tr; ui.flow.title = f.en; open(el, f.files[0].p.split('/').pop().replace('.json', '')); ui.ch.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
      ui.list.appendChild(b); });
    ui.cnt.textContent = fl.length + ' tables' + (fl.length > 400 ? ' (first 400 listed)' : '');
  }
  dash.draw('ub-br', {
    mount(el) {
      el.classList.add('br'); const ui = { flows: [] }; el.__ui = ui; el.__st = { th: '', file: null, i: null, flt: {}, tr: 'lv', rg: '10' };
      const top = elm('div', 'br-c'); ui.th = elm('select'); ui.th.setAttribute('aria-label', 'Theme'); ui.q = elm('input', 'srch'); ui.q.placeholder = 'Search the 539 TÜİK tables: e.g. “tüfe”, “işsizlik”, “ihracat”, “il”, “konut”'; ui.cnt = elm('b');
      top.append(elm('b', null, 'THEME'), ui.th, ui.q, ui.cnt);
      ui.list = elm('div', 'srch-r'); ui.list.style.maxHeight = '260px';
      const bar = elm('div', 'br-c'); ui.flow = elm('b', null, '— pick a table —'); ui.files = elm('span', 'seg'); bar.append(ui.flow, ui.files);
      ui.dims = elm('div', 'br-c'); const bar2 = elm('div', 'br-c'); ui.q2 = elm('input', 'srch'); ui.q2.placeholder = 'Filter the series by name'; ui.q2.style.flex = '1 1 220px';
      ui.trs = seg(TRS, 'lv', (k) => { el.__st.tr = k; paint(el); }); ui.rgs = seg(RGS, '10', (k) => { el.__st.rg = k; paint(el); });
      ui.csv = elm('button', 'csv', 'CSV ↓'); ui.csv.type = 'button'; ui.csv.title = 'Download the series shown'; ui.calc = elm('button', 'csv', 'f(x) → calculator'); ui.calc.type = 'button'; ui.calc.title = 'Open this series in the series calculator (TBB section)';
      bar2.append(ui.q2, ui.trs, ui.rgs, ui.csv, ui.calc);
      ui.title = elm('div', 'note'); ui.title.style.color = 'var(--am)'; ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '300px'; ui.note = elm('p', 'note');
      const tw = elm('div', 'tw br-t'); const tbl = elm('table', 'tb'); const th = tbl.createTHead().insertRow(); ['Series (click to chart)', 'Latest', 'Date', 'Δ prev.', 'Δ y/y'].forEach((h, i) => th.appendChild(elm('th', i ? 'r' : null, h))); ui.tb = tbl.createTBody(); tw.appendChild(tbl);
      ui.tb.addEventListener('click', (e) => { const r = e.target.closest('tr'); if (r && r.dataset.i != null) { el.__st.i = +r.dataset.i; paint(el); } });
      ui.q.addEventListener('input', () => listFlows(el)); ui.th.addEventListener('change', () => { el.__st.th = ui.th.value; listFlows(el); });
      ui.q2.addEventListener('input', () => paint(el));
      el.append(top, ui.list, bar, ui.dims, bar2, ui.title, ui.ch, ui.note, tw);
    },
    update(el) {
      if (hidden(el) || el.__loaded) return; el.__loaded = true; const ui = el.__ui;
      if (location.protocol === 'file:') return msg(ui.list, 'Open the published page: the table list is loaded on demand.');
      meta().then((fl) => { ui.flows = fl.slice().sort((a, b) => ((a.theme || []).join('|') + '|' + a.tr).localeCompare((b.theme || []).join('|') + '|' + b.tr, 'tr'));
        const ths = Array.from(new Set(fl.map((f) => (f.theme && f.theme[0]) || ''))).filter(Boolean).sort((a, b) => a.localeCompare(b, 'tr'));
        ui.th.replaceChildren(new Option('All themes (' + fl.length + ')', '')); ths.forEach((t) => ui.th.appendChild(new Option(t + ' (' + fl.filter((f) => f.theme && f.theme[0] === t).length + ')', t)));
        listFlows(el); const st = document.querySelector('[data-draw="ub-stat"]'); if (st) st.textContent = fl.filter((f) => (f.files || []).length).length + ' of ' + fl.length + ' TÜİK tables downloaded so far; the rest are added a few dozen a day, oldest first.';
        const f0 = ui.flows.find((f) => f.id === 'DF_TUFE_SDMX_TT01' && (f.files || []).length) || ui.flows.find((f) => (f.files || []).length); if (f0) { ui.flow.textContent = f0.tr; open(el, f0.files[0].p.split('/').pop().replace('.json', '')); } })
        .catch((e) => { el.__loaded = false; msg(ui.list, 'Could not load the TÜİK table list (' + e.message + ').'); });
    },
  });
})();
