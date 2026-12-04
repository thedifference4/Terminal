// Series workbench ('x-calc'): pick up to four series A–D from any TBB or BDDK file (bank / group / table, item, column)
// and plot formulas of them: A/B*100, A-B, d(A), yoy(A), q(A) … Up to three formulas are drawn together.
// Parser: numbers, A–D, + - * / ^, parentheses, and the functions listed in FN. Series are aligned on the union of dates.
(function () {
  const F = window.F45, B = window.BDDK; if (!F || !B) return;
  const { store, ld, N, SG, ML, QL, MY, QY, LN, ln, C, PAL, isN, msg, hidden, PD } = F;
  const SRC = { tbb: 'TBB', bddk: 'BDDK', tcmb: 'TCMB-EVDS', tuik: 'TÜİK' }, PFX = { tbb: 't:', bddk: 'b:', tcmb: 'e:', tuik: 'k:' };
  const LET = ['A', 'B', 'C', 'D'];
  // ---------- expression engine ----------
  // values are arrays aligned on ctx.d (dates); scalars are numbers
  const map2 = (a, b, f) => { const n = Array.isArray(a) ? a.length : b.length; const out = new Array(n); for (let i = 0; i < n; i++) { const x = Array.isArray(a) ? a[i] : a, y = Array.isArray(b) ? b[i] : b; out[i] = isN(x) && isN(y) ? f(x, y) : null; } return out; };
  const map1 = (a, f) => Array.isArray(a) ? a.map((x) => isN(x) ? f(x) : null) : (isN(a) ? f(a) : null);
  function yearAgo(ctx) {
    if (ctx._ya) return ctx._ya;
    const T = ctx.d.map((d) => PD(d).getTime()); const out = new Array(T.length).fill(-1);
    for (let i = 0; i < T.length; i++) {
      const t = PD(ctx.d[i]); const want = Date.UTC(t.getUTCFullYear() - 1, t.getUTCMonth(), t.getUTCDate());
      let best = -1, bd = 1e18; for (let j = i - 1; j >= 0; j--) { const dd = Math.abs(T[j] - want); if (dd < bd) { bd = dd; best = j; } if (T[j] < want - 40 * 864e5) break; }
      if (best >= 0 && bd <= 20 * 864e5) out[i] = best;
    }
    return (ctx._ya = out);
  }
  const lagN = (a, n) => a.map((_, i) => i - n >= 0 ? a[i - n] : null);
  const FN = {
    d: { n: 1, f: (c, a) => map2(a, lagN(a, 1), (x, y) => x - y), h: 'change on the previous period' },
    pct: { n: 1, f: (c, a) => map2(a, lagN(a, 1), (x, y) => y > 0 && x > 0 ? (x / y - 1) * 100 : null), h: '% change on the previous period' },
    yoy: { n: 1, f: (c, a) => { const ya = yearAgo(c); return a.map((x, i) => ya[i] >= 0 && isN(x) && a[ya[i]] > 0 && x > 0 ? (x / a[ya[i]] - 1) * 100 : null); }, h: '% change on a year earlier' },
    dy: { n: 1, f: (c, a) => { const ya = yearAgo(c); return a.map((x, i) => ya[i] >= 0 && isN(x) && isN(a[ya[i]]) ? x - a[ya[i]] : null); }, h: 'change on a year earlier' },
    lag: { n: 2, f: (c, a, k) => lagN(a, Math.round(k)), h: 'value k periods earlier: lag(A,4)' },
    ma: { n: 2, f: (c, a, k) => a.map((_, i) => { k = Math.round(k); if (i < k - 1) return null; let s = 0; for (let j = i - k + 1; j <= i; j++) { if (!isN(a[j])) return null; s += a[j]; } return s / k; }), h: 'moving average of k periods: ma(A,4)' },
    sum: { n: 2, f: (c, a, k) => a.map((_, i) => { k = Math.round(k); if (i < k - 1) return null; let s = 0; for (let j = i - k + 1; j <= i; j++) { if (!isN(a[j])) return null; s += a[j]; } return s; }), h: 'rolling sum of k periods: sum(q(A),4)' },
    q: { n: 1, f: (c, a) => a.map((x, i) => { if (!isN(x)) return null; const y = PD(c.d[i]).getUTCFullYear(); if (i === 0 || PD(c.d[i - 1]).getUTCFullYear() !== y) return PD(c.d[i]).getUTCMonth() <= 2 ? x : null; return isN(a[i - 1]) ? x - a[i - 1] : null; }), h: 'single-period flow from a year-to-date figure (income statements)' },
    ann: { n: 1, f: (c, a) => { const ya = yearAgo(c); return a.map((x, i) => { if (!isN(x)) return null; const t = PD(c.d[i]); if (t.getUTCMonth() === 11) return x; const j = ya[i]; if (j < 0 || !isN(a[j])) return null; const dec = c.d.findIndex((d) => d.startsWith(String(t.getUTCFullYear() - 1) + '-12')); return dec >= 0 && isN(a[dec]) ? x + a[dec] - a[j] : null; }); }, h: 'last-12-months sum from a year-to-date figure' },
    avg: { n: 1, f: (c, a) => { const ya = yearAgo(c); return a.map((x, i) => ya[i] >= 0 && isN(x) && isN(a[ya[i]]) ? (x + a[ya[i]]) / 2 : null); }, h: 'average of now and a year earlier (for ratios like ROE)' },
    log: { n: 1, f: (c, a) => map1(a, (x) => x > 0 ? Math.log(x) : null), h: 'natural log' },
    abs: { n: 1, f: (c, a) => map1(a, Math.abs), h: 'absolute value' },
    idx: { n: 1, f: (c, a) => { const b = a.find(isN); return map1(a, (x) => b ? x / b * 100 : null); }, h: 'index, first value = 100' },
    cum: { n: 1, f: (c, a) => { let s = 0; return a.map((x) => isN(x) ? (s += x) : null); }, h: 'cumulative sum' },
    min: { n: 2, f: (c, a, b) => map2(a, b, Math.min), h: 'smaller of two' },
    max: { n: 2, f: (c, a, b) => map2(a, b, Math.max), h: 'larger of two' },
  };
  function tokenize(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) { let j = i; while (j < s.length && /[0-9.eE]/.test(s[j])) j++; out.push({ t: 'n', v: parseFloat(s.slice(i, j).replace(',', '.')) }); i = j; continue; }
      if (/[A-Za-z]/.test(ch)) { let j = i; while (j < s.length && /[A-Za-z0-9]/.test(s[j])) j++; out.push({ t: 'id', v: s.slice(i, j) }); i = j; continue; }
      if ('+-*/^(),'.includes(ch)) { out.push({ t: ch }); i++; continue; }
      throw new Error('unexpected “' + ch + '”');
    }
    return out;
  }
  function parse(src) {
    const tk = tokenize(src); let p = 0;
    const peek = () => tk[p], eat = (t) => { if (!tk[p] || tk[p].t !== t) throw new Error('expected “' + t + '”'); return tk[p++]; };
    function expr() { let a = term(); while (peek() && (peek().t === '+' || peek().t === '-')) { const o = tk[p++].t; a = { o, a, b: term() }; } return a; }
    function term() { let a = pow(); while (peek() && (peek().t === '*' || peek().t === '/')) { const o = tk[p++].t; a = { o, a, b: pow() }; } return a; }
    function pow() { let a = unary(); if (peek() && peek().t === '^') { p++; a = { o: '^', a, b: pow() }; } return a; }
    function unary() { if (peek() && peek().t === '-') { p++; return { o: 'neg', a: unary() }; } if (peek() && peek().t === '+') { p++; return unary(); } return atom(); }
    function atom() {
      const t = peek(); if (!t) throw new Error('formula ends too early');
      if (t.t === 'n') { p++; return { n: t.v }; }
      if (t.t === '(') { p++; const e = expr(); eat(')'); return e; }
      if (t.t === 'id') {
        p++; const v = t.v;
        if (/^[A-Da-d]$/.test(v) && !(peek() && peek().t === '(' && FN[v.toLowerCase()])) return { s: v.toUpperCase() };   // d(A) is the function, d or D alone the series
        const fn = FN[v.toLowerCase()]; if (!fn) throw new Error('unknown name “' + v + '”');
        eat('('); const args = [expr()]; while (peek() && peek().t === ',') { p++; args.push(expr()); } eat(')');
        if (args.length !== fn.n) throw new Error(v + '() takes ' + fn.n + ' argument' + (fn.n > 1 ? 's' : ''));
        return { f: v.toLowerCase(), args };
      }
      throw new Error('unexpected “' + t.t + '”');
    }
    const e = expr(); if (p < tk.length) throw new Error('unexpected “' + (tk[p].v || tk[p].t) + '”'); return e;
  }
  function evaluate(node, ctx) {
    if ('n' in node) return node.n;
    if (node.s) { const v = ctx.S[node.s]; if (!v) throw new Error('series ' + node.s + ' is not set'); return v; }
    if (node.f) { const fn = FN[node.f]; const args = node.args.map((a) => evaluate(a, ctx)); if (!Array.isArray(args[0])) throw new Error(node.f + '() needs a series'); return fn.f(ctx, ...args); }
    const a = evaluate(node.a, ctx); if (node.o === 'neg') return map1(a, (x) => -x);
    const b = evaluate(node.b, ctx);
    if (node.o === '+') return map2(a, b, (x, y) => x + y);
    if (node.o === '-') return map2(a, b, (x, y) => x - y);
    if (node.o === '*') return map2(a, b, (x, y) => x * y);
    if (node.o === '/') return map2(a, b, (x, y) => y ? x / y : null);
    if (node.o === '^') return map2(a, b, (x, y) => Math.pow(x, y));
  }
  // ---------- UI ----------
  const elm = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const PRESETS = [['A', 'A'], ['A / B', 'A/B'], ['A / B × 100', 'A/B*100'], ['A − B', 'A-B'], ['A + B', 'A+B'], ['Δ A', 'd(A)'], ['% Δ A', 'pct(A)'], ['% y/y A', 'yoy(A)'], ['Δ y/y A', 'dy(A)'], ['quarter flow', 'q(A)'], ['12-month sum', 'ann(A)'], ['return on avg', 'ann(A)/avg(B)*100'], ['A / B, % y/y', 'yoy(A/B)'], ['index', 'idx(A)']];
  const KEY = 'tt-calc-';
  function save(el) { try { localStorage.setItem(KEY + el.dataset.id, JSON.stringify(el.__st)); } catch (e) { /* */ } }
  function load(el) { try { return JSON.parse(localStorage.getItem(KEY + el.dataset.id) || 'null'); } catch (e) { return null; } }
  function slotUI(el, L) {
    const st = el.__st.s[L], row = elm('div', 'br-c'); row.dataset.slot = L;
    const tag = elm('b', 'calc-l', L); const src = elm('select'); Object.keys(SRC).forEach((k) => src.appendChild(new Option(SRC[k], k)));
    const tb = elm('select'), fl = elm('select'), q = elm('input', 'srch'), it = elm('select'), co = elm('select'), clr = elm('button', 'csv', '×');
    q.type = 'search'; q.placeholder = 'filter items'; q.style.width = '120px'; clr.type = 'button'; clr.title = 'Clear ' + L;
    row.append(tag, src, tb, fl, q, it, co, clr);
    const ui = { row, src, tb, fl, q, it, co };
    const files = () => (el.__files[st.src] || []);
    const fillTb = () => { tb.replaceChildren(); const dirs = []; files().forEach((f) => { const d = f.p.split('/').slice(0, -1).join('/'); if (!dirs.includes(d)) dirs.push(d); }); dirs.forEach((d) => { const f = files().find((x) => x.p.startsWith(d + '/')); tb.appendChild(new Option(dirLabel(st.src, d, f), d)); }); };
    const fillFl = () => { fl.replaceChildren(); files().filter((f) => f.p.split('/').slice(0, -1).join('/') === st.dir).forEach((f) => fl.appendChild(new Option(fileLabel(st.src, f), f.p))); };
    const fillIt = () => { const g = PFX[st.src] + st.p.replace(/\.json$/, ''), j = store[g]; it.replaceChildren(); co.replaceChildren(); if (!j) return; const fq = B.fold(q.value || ''); j.items.forEach((x, i) => { if (!fq || B.fold(x.n).includes(fq) || i === st.i) it.appendChild(new Option(x.n.length > 90 ? x.n.slice(0, 88) + '…' : x.n, i)); }); j.cols.forEach((c, k) => co.appendChild(new Option(c, k))); if (st.k == null || st.k >= j.cols.length) st.k = j.cols.length - 1; it.value = st.i; co.value = st.k; co.hidden = j.cols.length < 2; };
    ui.refresh = () => {
      row.classList.toggle('off', !st.on); tag.title = st.on ? 'In use: click to switch off' : 'Not used: pick a series or click to switch on';
      src.value = st.src; fillTb(); if (!st.dir || !Array.from(tb.options).some((o) => o.value === st.dir)) st.dir = tb.options[0] ? tb.options[0].value : '';
      tb.value = st.dir; fillFl(); if (!st.p || !Array.from(fl.options).some((o) => o.value === st.p)) st.p = fl.options[0] ? fl.options[0].value : ''; fl.value = st.p;
      if (!st.p) return; const g = PFX[st.src] + st.p.replace(/\.json$/, '');
      if (store[g]) fillIt(); else { it.replaceChildren(new Option('loading…', '')); ld(g).then(() => { fillIt(); run(el); }).catch((e) => { it.replaceChildren(new Option(e.message, '')); }); }
    };
    const touch = () => { st.on = true; row.classList.remove('off'); };
    src.addEventListener('change', () => { touch(); st.src = src.value; st.dir = ''; st.p = ''; st.i = 0; st.k = null; ensureIdx(el, st.src).then(() => { ui.refresh(); run(el); }); });
    tb.addEventListener('change', () => { touch(); st.dir = tb.value; const keep = st.p.split('/').pop(); const same = files().find((f) => f.p === st.dir + '/' + keep); st.p = same ? same.p : ''; st.i = 0; st.k = null; ui.refresh(); run(el); });
    fl.addEventListener('change', () => { touch(); const g0 = PFX[st.src] + st.p.replace(/\.json$/, ''), name = store[g0] && store[g0].items[st.i] ? store[g0].items[st.i].n : null; st.p = fl.value; const g = PFX[st.src] + st.p.replace(/\.json$/, ''); ld(g).then(() => { if (name) { const i = store[g].items.findIndex((x) => x.n === name); st.i = i >= 0 ? i : 0; } ui.refresh(); run(el); }); });
    q.addEventListener('input', fillIt);
    it.addEventListener('change', () => { touch(); st.i = +it.value; run(el); });
    co.addEventListener('change', () => { touch(); st.k = +co.value; run(el); });
    clr.addEventListener('click', () => { st.on = false; ui.refresh(); run(el); });
    tag.addEventListener('click', () => { st.on = !st.on; ui.refresh(); run(el); });
    return ui;
  }
  const FAMS = { s18: 'Bank statements · solo, TFRS 9 (2018 →)', k18: 'Bank statements · consolidated, TFRS 9 (2018 →)', s02: 'Bank statements · solo (2002–2017)', k02: 'Bank statements · consolidated (2002–2017)', q88: 'Bank statements · quarterly summary (1988–2001)', e01: 'Bank statements · inflation-adjusted (2001–02)' };
  function dirLabel(src, d, f) {
    if (src === 'tbb') { if (d.startsWith('m/')) return FAMS[d.slice(2)] || d; if (d === 'b') return 'Provinces and regions (yearly)'; if (d === 'r') return 'Risk Merkezi (monthly)'; }
    if (src === 'tcmb') { const c = (el0Cat || {})[d]; return c ? c.replace(/\s*\([^)]*\)\s*$/, '').toLocaleLowerCase('tr').replace(/(^|[\s,-])(\S)/g, (m, a, b) => a + b.toLocaleUpperCase('tr')) : d; }
    if (src === 'bddk') { const k = { m: 'Monthly · ', w: 'Weekly · ', d: 'Daily · ', f: 'FinTürk · ', b: 'Non-banks · ' }[d[0]] || ''; return k + (f ? (f.title || d) + (d.includes('_usd') ? ' (USD)' : '') : d); }
    return d;
  }
  function fileLabel(src, f) {
    if (src === 'tbb' && f.p.startsWith('m/')) { const id = f.p.split('/').pop().replace('.json', ''); return (id[0] === 'g' ? '◆ ' : '') + (f.group || id); }
    if (src === 'tbb' || src === 'tcmb' || src === 'tuik') return f.title || f.p;
    return f.group || f.p.split('/').pop();
  }
  let el0Cat = null;
  function ensureIdx(el, src) {
    if (el.__files[src]) return Promise.resolve();
    return B.idx(src).then((ix) => {
      let fs = ix.files.slice();
      if (src === 'tuik') fs.sort((a, b) => a.cat.localeCompare(b.cat, 'tr') || a.title.localeCompare(b.title, 'tr'));
      if (src === 'tcmb') { el0Cat = ix.cat; fs.sort((a, b) => a.cat.localeCompare(b.cat) || a.title.localeCompare(b.title, 'tr')); }
      if (src === 'tbb') fs.sort((a, b) => { const ga = a.p.includes('/g') ? 0 : 1, gb = b.p.includes('/g') ? 0 : 1; return a.p.split('/').slice(0, -1).join('/').localeCompare(b.p.split('/').slice(0, -1).join('/')) || ga - gb || String(a.group || a.title).localeCompare(String(b.group || b.title), 'tr'); });
      el.__files[src] = fs;
    }).catch(() => { el.__files[src] = []; });
  }
  function seriesOf(el, L) {
    const st = el.__st.s[L]; if (!st.on || !st.p) return null;
    const g = PFX[st.src] + st.p.replace(/\.json$/, ''), j = store[g]; if (!j || !j.items[st.i]) return null;
    const v = j.v[j.I[st.i + ':' + st.k]]; if (!v) return null;
    return { d: j.d, v, name: j.items[st.i].n, col: j.cols[st.k], file: j.meta.group || j.meta.title || st.p, unit: j.meta.evds ? [1, ''] : B.unitOf(j, st.k, j.items[st.i].n), f: j.f };
  }
  // one series onto months, quarters (dated by their last month, like the bank statements) or years: avg, end or sum
  function conv(s, fq) {
    const [to, how] = fq.split(':'); const key = (d) => { const y = d.slice(0, 4), m = +d.slice(5, 7); if (to === 'monthly') return y + '-' + d.slice(5, 7) + '-01'; if (to === 'quarterly') { const qm = s.f === 'quarterly' && m % 3 === 1 ? m + 2 : Math.ceil(m / 3) * 3; return y + '-' + String(qm).padStart(2, '0') + '-01'; } return y + '-12-01'; };
    const acc = new Map(); s.d.forEach((d, i) => { const x = s.v[i]; if (!isN(x)) return; const k = key(d); const a = acc.get(k) || { n: 0, s: 0, l: null }; a.n++; a.s += x; a.l = x; acc.set(k, a); });
    const d = Array.from(acc.keys()).sort(); return Object.assign({}, s, { d, v: d.map((k) => { const a = acc.get(k); return how === 'sum' ? a.s : how === 'end' ? a.l : a.s / a.n; }), f: to });
  }
  function run(el) {
    const ui = el.__ui, st = el.__st; save(el);
    const S = {}; LET.forEach((L) => { S[L] = seriesOf(el, L); });
    ui.leg.replaceChildren(); LET.forEach((L) => { if (!S[L]) return; const p = elm('div', 'calc-s'); const b = elm('b', null, L + ' '); p.append(b, S[L].file + ' · ' + S[L].name + (S[L].col && S[L].col !== 'TOPLAM' && S[L].col !== 'Toplam' && S[L].col !== 'Değer' ? ' · ' + S[L].col : '') + ' · ' + (S[L].unit[1] === 'TL' ? 'million TL' : S[L].unit[1] === '%' ? 'per cent' : S[L].unit[1] === 'n' ? 'number' : S[L].unit[1] || 'EVDS')); ui.leg.appendChild(p); });
    const used = LET.filter((L) => S[L]);
    if (!used.length) { msg(ui.ch, 'Pick a series for A to start.'); ui.tb.replaceChildren(); return; }
    // frequency: series of different frequencies are put on the lowest one (average), or on the one chosen
    const RK = { daily: 1, weekly: 2, monthly: 3, quarterly: 4, 'half-yearly': 5, yearly: 6 };
    let fq = st.fq || 'auto';
    if (fq === 'auto') { const fs = used.map((L) => S[L].f || 'daily'); if (new Set(fs).size > 1) { const lo = fs.reduce((a, b) => (RK[b] || 1) > (RK[a] || 1) ? b : a); fq = (lo === 'half-yearly' ? 'yearly' : lo === 'weekly' || lo === 'daily' ? 'monthly' : lo) + ':avg'; } }
    if (fq !== 'auto' && fq !== 'raw') used.forEach((L) => { S[L] = conv(S[L], fq); });
    const dates = Array.from(new Set(used.flatMap((L) => S[L].d))).sort();
    const ctx = { d: dates, S: {} };
    used.forEach((L) => { const m = new Map(S[L].d.map((d, i) => [d, S[L].v[i]])); ctx.S[L] = dates.map((d) => { const x = m.get(d); return x == null ? null : x; }); });
    const out = []; ui.err.textContent = '';
    st.f.forEach((fx, i) => {
      if (!fx.trim()) return;
      try { let v = evaluate(parse(fx), ctx); if (!Array.isArray(v)) v = dates.map(() => v); out.push({ fx, v, c: i === 0 ? C.am : i === 1 ? C.cy : C.pk }); }
      catch (e) { ui.err.textContent += 'Formula ' + (i + 1) + ': ' + e.message + '. '; }
    });
    let t0 = -Infinity; if (st.rg !== '0') { const lastT = Math.max(...out.flatMap((o) => o.v.map((x, i) => isN(x) ? PD(dates[i]).getTime() : -Infinity))); t0 = lastT - (+st.rg) * 365.25 * 864e5; }
    const mx = Math.max(0, ...out.flatMap((o) => o.v.filter(isN).map(Math.abs)));
    const sc = mx >= 1e6 ? [1e-6, ' (×10⁶)'] : mx >= 1e4 ? [1e-3, ' (×10³)'] : [1, ''];
    const ser = out.map((o) => ln(o.fx + sc[1], o.c, dates.map((d, i) => ({ x: PD(d), y: isN(o.v[i]) ? o.v[i] * sc[0] : null })).filter((p) => isN(p.y) && +p.x >= t0), { width: 2.2, step: st.ty === 'step' }));
    const freq = S[used[0]].f, o = freq === 'monthly' ? { tipDate: ML, xFmt: MY } : freq === 'quarterly' ? { tipDate: QL, xFmt: QY } : freq === 'yearly' ? { tipDate: (d) => String(PD(d).getUTCFullYear()), xFmt: (d) => String(d.getUTCFullYear()) } : {};
    if (!ser.some((s) => s.values.length)) msg(ui.ch, 'No observations: check the formula and the series.');
    else if (st.ty === 'bar' && ser.length === 1) TT.bars ? TT.bars(ui.ch, ser[0].values.map((p) => ({ x: p.x, y: p.y })), Object.assign({ height: 320, yFmt: (v) => N(v, 1) }, o)) : LN(ui.ch, ser, Object.assign({ height: 320 }, o));
    else LN(ui.ch, ser, Object.assign({ height: 320, yFmt: (v) => N(v, Math.abs(v) < 10 ? 2 : Math.abs(v) < 100 ? 1 : 0), tipFmt: (v) => N(v, 3), refs: [{ y: 0, label: '' }] }, o));
    // table: last 12 observations of each formula and series
    ui.tb.replaceChildren(); const head = ui.tb.createTHead().insertRow(), body = ui.tb.createTBody();
    const idx = dates.map((d, i) => i).filter((i) => out.some((o) => isN(o.v[i]))).slice(-12);
    const lbl = (d) => freq === 'monthly' ? ML(d) : freq === 'quarterly' ? QL(d) : freq === 'yearly' ? d.slice(0, 4) : TT.dt(d);
    head.appendChild(elm('th', null, '')); idx.forEach((i) => head.appendChild(elm('th', 'r', lbl(dates[i]))));
    out.forEach((o) => { const tr = body.insertRow(); const c0 = tr.insertCell(); c0.textContent = o.fx; c0.className = 'am'; idx.forEach((i) => { const c = tr.insertCell(); c.className = 'r'; c.textContent = isN(o.v[i]) ? N(o.v[i], Math.abs(o.v[i]) < 100 ? 2 : 0) : '—'; }); });
    used.forEach((L) => { const tr = body.insertRow(); const c0 = tr.insertCell(); c0.textContent = L; c0.className = 'mu'; idx.forEach((i) => { const c = tr.insertCell(); c.className = 'r mu'; const x = ctx.S[L][i]; c.textContent = isN(x) ? N(x, Math.abs(x) < 100 ? 2 : 0) : '—'; }); });
    el.__last = { dates, out, ctx, used };
  }
  function csv(el) {
    const L = el.__last; if (!L) return; const q = (x) => /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
    const lines = ['date,' + L.out.map((o) => q(o.fx)).concat(L.used).join(',')];
    L.dates.forEach((d, i) => lines.push(d + ',' + L.out.map((o) => isN(o.v[i]) ? o.v[i] : '').concat(L.used.map((k) => isN(L.ctx.S[k][i]) ? L.ctx.S[k][i] : '')).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = 'formula.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  dash.draw('x-calc', {
    mount(el) {
      const def = { s: { A: { on: true, src: el.dataset.src || 'tbb', dir: el.dataset.dir || '', p: el.dataset.p || '', i: +(el.dataset.i || 0), k: null }, B: { on: !!el.dataset.pb, src: el.dataset.src || 'tbb', dir: el.dataset.dir || '', p: el.dataset.pb || el.dataset.p || '', i: +(el.dataset.ib || 0), k: null }, C: { on: false, src: el.dataset.src || 'tbb' }, D: { on: false, src: el.dataset.src || 'tbb' } }, f: [el.dataset.f || 'A', '', ''], rg: '0', ty: 'line' };
      el.__st = load(el) || def; el.__files = {};
      const ui = {}; el.__ui = ui;
      ui.slots = elm('div'); ui.fx = elm('div', 'br-c'); ui.pre = elm('div', 'br-c calc-pre'); ui.err = elm('div', 'calc-err'); ui.leg = elm('div', 'calc-leg');
      ui.inputs = [0, 1, 2].map((i) => { const x = elm('input', 'srch calc-f'); x.type = 'text'; x.placeholder = i ? 'formula ' + (i + 1) + ' (optional)' : 'formula, e.g. A/B*100'; x.value = el.__st.f[i] || ''; x.addEventListener('change', () => { el.__st.f[i] = x.value; run(el); }); x.addEventListener('keydown', (e) => { if (e.key === 'Enter') { el.__st.f[i] = x.value; run(el); } }); return x; });
      const fb = elm('b', null, 'f(x)'); ui.fx.append(fb, ...ui.inputs);
      const rg = elm('select'); [['0', 'all'], ['2', '2 years'], ['5', '5 years'], ['10', '10 years']].forEach(([k, t]) => rg.appendChild(new Option(t, k))); rg.value = el.__st.rg; rg.addEventListener('change', () => { el.__st.rg = rg.value; run(el); });
      const ty = elm('select'); [['line', 'lines'], ['step', 'steps'], ['bar', 'bars (one formula)']].forEach(([k, t]) => ty.appendChild(new Option(t, k))); ty.value = el.__st.ty; ty.addEventListener('change', () => { el.__st.ty = ty.value; run(el); });
      const dl = elm('button', 'csv', 'CSV ↓'); dl.type = 'button'; dl.addEventListener('click', () => csv(el));
      const fq = elm('select'); fq.title = 'Frequency: series of different frequencies are converted to the lowest one (average) unless you choose'; [['auto', 'frequency: auto'], ['raw', 'as stored'], ['monthly:avg', 'monthly · average'], ['monthly:end', 'monthly · end of month'], ['monthly:sum', 'monthly · sum'], ['quarterly:avg', 'quarterly · average'], ['quarterly:end', 'quarterly · end of quarter'], ['quarterly:sum', 'quarterly · sum'], ['yearly:avg', 'yearly · average'], ['yearly:end', 'yearly · end of year'], ['yearly:sum', 'yearly · sum']].forEach(([k, t]) => fq.appendChild(new Option(t, k))); fq.value = el.__st.fq || 'auto'; fq.addEventListener('change', () => { el.__st.fq = fq.value; run(el); }); ui.fq = fq;
      ui.fx.append(fq, rg, ty, dl);
      PRESETS.forEach(([t, f]) => { const b = elm('button', null, t); b.type = 'button'; b.title = f; b.addEventListener('click', () => { el.__st.f[0] = f; ui.inputs[0].value = f; run(el); }); ui.pre.appendChild(b); });
      const help = elm('details', 'calc-help'); const sm = elm('summary', null, 'functions'); help.appendChild(sm);
      const hl = elm('div'); hl.innerHTML = Object.entries(FN).map(([k, v]) => '<code>' + k + '(' + (v.n > 1 ? 'A,k' : 'A') + ')</code> ' + v.h).join(' · ') + ' · operators <code>+ − × / ^</code>, numbers and brackets; formulas apply to whole series, aligned by date.';
      help.appendChild(hl);
      ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '330px';
      const tw = elm('div', 'tw'); ui.tb = elm('table', 'tb'); tw.appendChild(ui.tb);
      el.append(ui.slots, ui.fx, ui.pre, help, ui.err, ui.leg, ui.ch, tw);
      return ui;
    },
    update(el) {
      if (!el.__ui || hidden(el)) return;
      if (el.__ready) return run(el);
      el.__ready = true; const srcs = Array.from(new Set(LET.map((L) => el.__st.s[L].src || 'tbb')));
      msg(el.__ui.ch, 'Loading the file lists…');
      Promise.all(srcs.concat(['tbb', 'bddk', 'tcmb', 'tuik']).map((s) => ensureIdx(el, s).catch(() => null))).then(() => {
        el.__ui.slotUI = LET.map((L) => { el.__st.s[L] = Object.assign({ on: false, src: 'tbb', dir: '', p: '', i: 0, k: null }, el.__st.s[L]); return slotUI(el, L); });
        el.__ui.slots.replaceChildren(...el.__ui.slotUI.map((u) => u.row));
        el.__ui.slotUI.forEach((u) => u.refresh()); run(el);
      });
    }
  });
  // load a preset into a calculator: TTcalc.load('main', { s: { A: {src, p, item: 'name regexp', col}, B: … }, f: ['A/B*100'] })
  function loadPreset(id, pr) {
    const el = document.querySelector('[data-draw="x-calc"][data-id="' + id + '"]'); if (!el || !el.__st) return;
    const st = el.__st; st.f = (pr.f || ['A']).concat(['', '', '']).slice(0, 3); st.fq = pr.fq || 'auto'; if (el.__ui.fq) el.__ui.fq.value = st.fq;
    const jobs = LET.map((L) => {
      const q = pr.s && pr.s[L]; st.s[L] = st.s[L] || {}; if (!q) { st.s[L].on = false; return Promise.resolve(); }
      const g = PFX[q.src || 'tbb'] + q.p.replace(/\.json$/, '');
      return ld(g).then(() => { const j = store[g]; const re = new RegExp(q.item || '.', 'i'); let i = j.items.findIndex((x) => re.test(B.fold(x.n))); if (i < 0) i = 0; const k = q.col == null ? j.cols.length - 1 : Math.max(0, j.cols.findIndex((c) => B.fold(c) === B.fold(q.col))); Object.assign(st.s[L], { on: true, src: q.src || 'tbb', dir: q.p.split('/').slice(0, -1).join('/'), p: q.p, i, k }); }).catch(() => { st.s[L].on = false; });
    });
    Promise.all(jobs.concat(['tbb', 'bddk', 'tcmb', 'tuik'].map((s) => ensureIdx(el, s).catch(() => null)))).then(() => {
      if (el.__ui.inputs) el.__ui.inputs.forEach((x, i) => { x.value = st.f[i] || ''; });
      if (el.__ui.slotUI) el.__ui.slotUI.forEach((u) => u.refresh());
      run(el); el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  window.TTcalc = { parse, evaluate, FN, load: loadPreset };
})();
