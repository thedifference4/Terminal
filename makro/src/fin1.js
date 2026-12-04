// Page 4 (Monetary & financial statistics, EVDS category 45), part 1: the on-demand data layer,
// shared helpers, the data browser that reaches every one of the 7,772 series, the series search,
// the page KPIs and the story. Data live in data45/bie_<group>.json and are fetched only when shown.
(function () {
  const VER = window.TT_ASOF || '';
  const G45 = window.TT_G45 || []; // [group, category, title, frequency, start]
  const store = {}, pend = {};
  const PD = (s) => new Date(String(s).slice(0, 10) + 'T00:00:00Z');
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const ok = (...v) => v.every(isN);
  const z = (v) => isN(v) ? v : 0;
  function prep(j) {
    j.X = j.d.map(PD); j.T = j.X.map(Number); j.I = {};
    j.c.forEach((c, i) => { j.I[c.replace(/^TP\./, '')] = i; });
    return j;
  }
  const LOADERS = {}; // prefix -> function(g) returning a promise of a prepared group (used by the BDDK pages)
  function ld(g) {
    if (store[g]) return Promise.resolve(store[g]);
    const lp = Object.keys(LOADERS).find((p) => g.startsWith(p));
    if (lp && !pend[g]) pend[g] = LOADERS[lp](g).then((j) => (store[g] = j)).catch((e) => { delete pend[g]; throw e; });
    if (!pend[g]) {
      pend[g] = fetch('data45/bie_' + g + '.json?v=' + encodeURIComponent(VER))
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then((j) => (store[g] = prep(j)))
        .catch((e) => { delete pend[g]; throw e; });
    }
    return pend[g];
  }
  const hidden = (el) => !el.isConnected || el.getClientRects().length === 0;
  function msg(el, t) {
    if (el.tagName === 'TBODY') { el.replaceChildren(); const td = el.insertRow().insertCell(); td.colSpan = 12; td.className = 'mu'; td.textContent = t; return; }
    if (el.dataset.kv) { el.textContent = t === 'Loading…' ? '…' : '—'; return; }
    d3.select(el).selectAll('*').remove(); el.textContent = '';
    const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = t; el.appendChild(p);
  }
  function need(name, el, gs, fn) {
    if (hidden(el)) return;
    const miss = gs.filter((g) => !store[g]);
    if (!miss.length) { try { fn(); } catch (e) { console.error(name, e); msg(el, 'Could not draw this panel.'); } return; }
    if (location.protocol === 'file:') { msg(el, 'Open the published page: this data is loaded on demand.'); return; }
    msg(el, 'Loading…');
    Promise.all(miss.map(ld)).then(() => { if (window.TTredraw) window.TTredraw(name); }).catch((e) => msg(el, 'Could not load data (' + e.message + ').'));
  }
  const D = (name, gs, fn) => dash.draw(name, (el) => need(name, el, gs, () => fn(el)));

  // ---- series access ----
  function S(g, code, o) {
    o = o || {}; const j = store[g]; const i = j && j.I[code]; if (i == null) return [];
    const v = j.v[i], k = o.k || 1, out = [];
    for (let t = 0; t < v.length; t++) { if (v[t] == null || (o.from && j.d[t] < o.from)) continue; out.push({ x: j.X[t], d: j.d[t], y: v[t] * k }); }
    return out;
  }
  // rows over a group's dates: fn(get, d) -> object or null
  function F(g, fn, from) {
    const j = store[g]; const out = []; if (!j) return out;
    for (let t = 0; t < j.d.length; t++) {
      if (from && j.d[t] < from) continue;
      const get = (code) => { const i = j.I[code]; if (i == null) return null; const v = j.v[i][t]; return v == null ? null : v; };
      const r = fn(get, j.d[t]); if (r) { r.x = j.X[t]; r.d = j.d[t]; out.push(r); } // keys x and d are reserved for the date
    }
    return out;
  }
  const col = (rows, k) => rows.filter((r) => isN(r[k])).map((r) => ({ x: r.x, d: r.d, y: r[k] }));
  function bis(T, t) { let lo = 0, hi = T.length; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] < t) lo = m + 1; else hi = m; } return lo; }
  function near(s, t, tol) {
    const T = s.__T || (s.__T = s.map((p) => +p.x)); const i = bis(T, t); let b = null, bd = Infinity;
    for (const k of [i - 1, i]) if (k >= 0 && k < s.length) { const dd = Math.abs(T[k] - t); if (dd < bd) { bd = dd; b = s[k]; } }
    return bd <= (tol == null ? 5 : tol) * 864e5 ? b : null;
  }
  function last(s, t) { const T = s.__T || (s.__T = s.map((p) => +p.x)); const i = bis(T, t + 1) - 1; return i >= 0 ? s[i] : null; }
  const yago = (x, n) => { const d = new Date(+x); d.setUTCFullYear(d.getUTCFullYear() - (n || 1)); return +d; };
  // % change on a year earlier ('d': difference instead)
  function yoy(s, mode) {
    return s.map((p) => { const q = near(s, yago(p.x)); if (!q) return null; const y = mode === 'd' ? p.y - q.y : (q.y > 0 && p.y > 0 ? (p.y / q.y - 1) * 100 : null); return isN(y) ? { x: p.x, d: p.d, y } : null; }).filter(Boolean);
  }
  const roll = (s, n) => s.map((p, i) => i < n - 1 ? null : { x: p.x, d: p.d, y: d3.sum(s.slice(i - n + 1, i + 1), (q) => q.y) }).filter(Boolean);
  const ann = (s, n, per) => s.map((p, i) => i < n || !(s[i - n].y > 0) ? null : { x: p.x, d: p.d, y: (Math.pow(p.y / s[i - n].y, per / n) - 1) * 100 }).filter(Boolean);
  const from = (s, d) => s.filter((p) => p.d >= d);
  const lastN = (s) => s.length ? s[s.length - 1] : null;
  // implied USD/TRY: FX deposits subject to reserve requirements in TL ÷ in USD (weekly, 2016–)
  function usd() {
    if (usd.c && usd.n === store.zorundth) return usd.c;
    const a = S('zorundth', 'ZORUNDTH.KB8'), b = new Map(S('zorundth', 'ZORUNDTH.KB7').map((p) => [p.d, p.y]));
    usd.n = store.zorundth; usd.c = a.map((p) => b.get(p.d) ? { x: p.x, d: p.d, y: p.y / b.get(p.d) } : null).filter(Boolean);
    return usd.c;
  }
  // rate at the end of the period that starts at date d (months long)
  function usdEnd(d, months) { const e = PD(d); e.setUTCMonth(e.getUTCMonth() + (months || 1)); const p = last(usd(), +e - 864e5); return p && +p.x >= +PD(d) - 10 * 864e5 ? p.y : null; }

  // ---- formatting ----
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => !isN(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const SG = (v, d) => { if (!isN(v)) return '—'; const zz = Math.abs(v) < 0.5 * Math.pow(10, -(d == null ? 1 : d)); return (zz ? '' : v > 0 ? '+' : '−') + N(zz ? 0 : Math.abs(v), d); };
  const big = (v) => { const a = Math.abs(v); return a >= 1e12 ? N(v / 1e12, 2) + ' tn' : a >= 1e9 ? N(v / 1e9, 1) + ' bn' : a >= 1e6 ? N(v / 1e6, 1) + ' mn' : a >= 1e3 ? N(v / 1e3, 1) + ' k' : N(v, a < 10 ? 2 : 0); };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ML = (s) => { const d = typeof s === 'string' ? PD(s) : s; return MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const QL = (s) => { const d = typeof s === 'string' ? PD(s) : s; return 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) + ' ' + d.getUTCFullYear(); };
  const WL = (s) => 'w/e ' + TT.dt(s);
  const MY = (d) => MON[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2);
  const QY = (d) => 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1) + ' ' + String(d.getUTCFullYear()).slice(2);
  function unitOf(g, name) {
    name = name || '';
    if (/Safi Gram/i.test(name)) return [1, 'n'];
    if (/^(pyrepo|pyintbnk|apifon|bisttlref|onrepofbap|fxswap|pydibs)$/.test(g) && /Faiz|\(%\)|Maliyeti|Oran/i.test(name)) return [1, '%'];
    if (/^(apifon|ppibsm)$/.test(g)) return [1e6, 'TL'];
    if (/^(tldov|tluzvdov|swaptektarf)$/.test(g)) return [1e6, '$'];
    if (g === 'onrepofbap' || g === 'pydovef' && /Hacim/.test(name)) return g === 'onrepofbap' ? [1, 'TL'] : [1, '$'];
    if (g === 'fxswap') return /USD/.test(name) ? [1, '$'] : [1, '%'];
    if (g === 'pydovef') return /Adet/.test(name) ? [1, 'n'] : [1, 'idx'];
    if (g === 'bisttlref') return [1, 'idx'];
    if (g === 'mkbrgn') return /Hacmi/.test(name) ? [1e3, 'TL'] : /Miktar/.test(name) ? [1e3, 'n'] : [1, 'idx'];
    if (/milyar ABD/i.test(name)) return [1e9, '$'];
    if (/milyar TL/i.test(name)) return [1e9, 'TL'];
    if (/Milyon ABD/i.test(name)) return [1e6, '$'];
    if (g === 'zorundth') return /TL Karşılığı/.test(name) ? [1e6, 'TL'] : [1e6, '$'];
    if (g === 'kybkatfon') return /Türk Lirası/.test(name) ? [1e6, 'TL'] : [1e6, '$'];
    if (/^(mknethar|ebond|ydosba|ydesg|hpbitablo4|hpbitablo5)/.test(g)) return [1e6, '$'];
    if (/^(dibs|yiosba|yiesg)/.test(g)) return [1e6, 'TL'];
    if (/^(kt\d|mt\d|fs101|reesavans)/.test(g)) return [1, '%'];
    if (/^(kavramsal|kartmetre)/.test(g)) return [1, 'idx'];
    if (/^sekbila?[cy]\d/.test(g)) return [1, 'idx'];
    if (/^sekbila?[abd]\d/.test(g)) return [1, '%'];
    if (/^sekbil/.test(g)) return [1e3, 'TL'];
    if (g === 'fdvy' || /^(brutdb|netdisborc|kvdbs)/.test(g)) return [1e6, '$'];
    if (/^kko/.test(g)) return [1, '%'];
    if (/^(tsanay|ciroend|hue|insaatur|isgucgrd|urkisi|ursaat)/.test(g)) return [1, 'idx'];
    if (/^(akonutsat|uroto|elektuketim)/.test(g)) return [1, 'n'];
    if (/^(inyp|ackap)/.test(g)) return /\(TL\)|Sermaye TL/.test(name) ? [1, 'TL'] : [1, 'n'];
    if (g === 'kkislade') return [1, 'n'];
    // exchange rates, metals, surveys and the macro groups used by the calculators: values as published
    if (/^(goldimprt|altinadt|altingr|uraltin)$/.test(g) || /Gözlem Sayısı|Adet|Sayısı/i.test(name)) return [1, 'n'];
    if (/^(dk|rk|redkur|brent|mkalt|altinbist|gumusbist|platinbist|paladiumbist)/.test(g)) return [1, 'idx'];
    if (/\(%|%\)|Oran|Olasılı|DENGE|Beklenti/i.test(name) && /^(pkauo|urbek|bekod|enfbek|hanebek|iya|bkea|cdur|cndu|cons|fobe|intm|inve)/.test(g)) return [1, '%'];
    if (/^(pkauo|urbek|bekod|enfbek|hanebek|rkge|iya|cdur|cndu|cons2|fobe|intm|inve|mbgven|ekoguv|hizsekt|parktic|insatsek|fhge|fhany|bkea|tukfiy|tufe|kfe|gsyzhend|cli2)/.test(g)) return [1, 'idx'];
    return [1e3, 'TL'];
  }
  const UNAME = { 1: '', 1e3: 'thousand', 1e6: 'million', 1e9: 'billion' };
  const unitText = (u) => u[1] === '%' ? 'per cent' : u[1] === 'idx' ? 'index' : u[1] === 'n' ? 'number' : (u[1] === '$' ? 'USD ' : 'TL ') + UNAME[u[0]];
  function scaler(cur, mx) {
    if (cur === '%') return { k: 1, u: '%' };
    if (cur === 'idx') return { k: 1, u: 'index' };
    const p = cur === '$' ? '$ ' : '', sx = cur === 'TL' ? ' TL' : '';
    if (mx >= 1e12) return { k: 1e-12, u: p + 'tn' + sx };
    if (mx >= 1e9) return { k: 1e-9, u: p + 'bn' + sx };
    if (mx >= 1e6) return { k: 1e-6, u: p + 'mn' + sx };
    if (mx >= 1e3) return { k: 1e-3, u: p + 'thousand' + sx };
    return { k: 1, u: (p + sx).trim() };
  }
  const fmtB = (v, cur) => !isN(v) ? '—' : cur === '%' ? N(v, 2) + '%' : cur === 'idx' ? N(v, 1) : cur === '$' ? (v < 0 ? '−$' : '$') + big(Math.abs(v)) : cur === 'TL' ? big(v) + ' TL' : big(v);

  // ---- chart wrappers ----
  function LN(el, series, o) {
    o = o || {};
    const s = series.filter((q) => q && q.values && q.values.length);
    if (!s.length) return msg(el, 'No data.');
    TT.chart(el, s, Object.assign({ height: 260 }, o, { yFmt: o.yFmt || ((v) => N(v, o.dec == null ? 0 : o.dec)), tipFmt: o.tipFmt || ((v) => N(v, 2)) }));
  }
  // rows [{x, ...}] -> stacked columns; keys [{key,label,color}]
  function STK(el, rows, keys, o) {
    o = o || {};
    const r = rows.filter((x) => keys.some((k) => isN(x[k.key])));
    if (!r.length) return msg(el, 'No data.');
    TT.stack(el, r.map((x) => ({ x: x.x, v: Object.fromEntries(keys.map((k) => [k.key, isN(x[k.key]) ? x[k.key] : null])), line: o.line ? (isN(x[o.line]) ? x[o.line] : null) : null })), keys,
      Object.assign({ height: 300, pad: 0.15 }, o, { yFmt: o.yFmt || ((v) => N(v, o.dec == null ? 0 : o.dec)), tipFmt: o.tipFmt || ((v) => N(v, 2)) }));
  }
  const ln = (name, color, values, o) => Object.assign({ name, color, values }, o || {});
  const C = { am: '#ffa028', cy: '#3cc8f0', wh: '#e8e8e8', pu: '#c86bff', gr: '#2ee66b', pk: '#ff6b9a', yl: '#ffd23c', rd: '#ff4545', bl: '#4f7cff', or: '#ff8c42', te: '#00b3a4', gy: '#8a8a8a', br: '#a0522d', dk: '#3a3a3a', ol: '#9acd32' };
  const PAL = [C.am, C.cy, C.pu, C.gr, C.pk, C.yl, C.bl, C.or, C.te, C.rd, C.br, C.ol, C.gy, C.wh];
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', isN(v) && x > 0); el.classList.toggle('dn', isN(v) && x < 0); };
  // heat cell colour: v relative to scale s, diverging around 0 (or sequential when seq)
  function heatBg(v, s, seq) {
    if (!isN(v) || !s) return '';
    const a = Math.max(-1, Math.min(1, v / s));
    if (seq) return 'rgba(255,160,40,' + (0.08 + 0.6 * Math.abs(a)).toFixed(2) + ')';
    return a >= 0 ? 'rgba(46,230,107,' + (0.06 + 0.5 * a).toFixed(2) + ')' : 'rgba(255,69,69,' + (0.06 + 0.5 * -a).toFixed(2) + ')';
  }

  window.F45 = { store, LOADERS, ld, need, D, S, F, col, near, last, yago, yoy, roll, ann, from, lastN, usd, usdEnd, N, SG, big, ML, QL, WL, MY, QY, LN, STK, ln, C, PAL, tone, heatBg, isN, ok, z, msg, PD, unitOf, scaler, fmtB, hidden, G45 };

  // ---- data browser: every group of a screen, every series, four transforms, CSV ----
  const SCREEN = { 3001: 'ANB', 3002: 'MKT', 3003: 'MBS', 3004: 'WVZ', 4501: 'MNY', 4502: 'WKLY', 4503: 'SEC', 4504: 'NBFI', 4505: 'RATE', 4506: 'RRQ', 4507: 'FINA', 4508: 'CARD', 5001: 'KKO', 5002: 'HOUS', 5003: 'ACT', 5004: 'BS25', 5005: 'FXP', 5006: 'BS09', 5007: 'PRDV', 2501: 'KUR', 2502: 'GOLD', 2503: 'GOLD', 2504: 'REER', 1001: 'BKEA', 1002: 'GUV', 1003: 'RKG', 1004: 'PKA', 1005: 'ENF', 1006: 'GUV', 1007: 'ENF', 1009: 'GUV' };
  const pageOf = (cat) => String(cat).startsWith('50') ? 'real' : String(cat).startsWith('30') ? 'tcmb' : String(cat).startsWith('25') ? 'fxm' : String(cat).startsWith('10') ? 'svy' : 'fin';
  const screenOf = (cat) => SCREEN[String(cat).slice(0, 4)];
  const FREQ = { 'AYLIK': 'monthly', 'HAFTALIK(CUMA)': 'weekly', 'ÜÇ AYLIK': 'quarterly', 'GÜNLÜK': 'daily', 'YILLIK': 'annual', 'İŞ GÜNÜ': 'business days' };
  const fq = (f) => FREQ[f] || (f || '').toLowerCase();
  const TRS = [['lv', 'LEVEL'], ['yy', '% Y/Y'], ['dy', 'Δ Y/Y'], ['pp', '% PERIOD']];
  const RGS = [['2', '2Y'], ['5', '5Y'], ['10', '10Y'], ['0', 'ALL']];
  const elm = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  function seg(items, cur, on) {
    const s = elm('span', 'seg');
    items.forEach(([k, t]) => { const b = elm('button', null, t); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(k === cur)); b.addEventListener('click', () => { s.querySelectorAll('button').forEach((q) => q.setAttribute('aria-pressed', String(q === b))); on(k); }); s.appendChild(b); });
    return s;
  }
  function transform(s, tr, cur) {
    if (tr === 'yy') return cur === '%' ? yoy(s, 'd') : yoy(s);
    if (tr === 'dy') return yoy(s, 'd');
    if (tr === 'pp') return s.map((p, i) => i === 0 ? null : { x: p.x, d: p.d, y: cur === '%' ? p.y - s[i - 1].y : (s[i - 1].y > 0 && p.y > 0 ? (p.y / s[i - 1].y - 1) * 100 : null) }).filter((p) => p && isN(p.y));
    return s;
  }
  const trLabel = (tr, cur) => tr === 'lv' ? '' : tr === 'pp' ? (cur === '%' ? 'change on previous period, pp' : '% change on previous period') : tr === 'yy' ? (cur === '%' ? 'change on a year earlier, pp' : '% change on a year earlier') : 'change on a year earlier';
  function brPaint(el) {
    const ui = el.__ui, st = el.__st, j = store[st.g];
    if (!j) return;
    if (ui.cur !== st.g) {
      ui.cur = st.g; ui.s.replaceChildren(); ui.s2.replaceChildren(); ui.s2.appendChild(new Option('— compare with: none —', ''));
      j.c.forEach((c, i) => { const k = c.replace(/^TP\./, ''); const n = j.n[i] + '  [' + k + ']'; ui.s.appendChild(new Option(n, k)); ui.s2.appendChild(new Option(n, k)); });
      ui.g.value = 'bie_' + st.g;
    }
    if (!st.s || j.I[st.s] == null) { const i = j.c.findIndex((c, k) => j.v[k].some((v) => v != null)); st.s = j.c[Math.max(0, i)].replace(/^TP\./, ''); }
    if (st.s2 && j.I[st.s2] == null) st.s2 = '';
    ui.s.value = st.s; ui.s2.value = st.s2 || '';
    const nm = (k) => j.n[j.I[k]];
    const mk = (k) => { const u = unitOf(st.g, nm(k)); return { k, u, s: S(st.g, k, { k: u[0] }) }; };
    const A = mk(st.s), B = st.s2 ? mk(st.s2) : null;
    const cur = A.u[1];
    let ta = transform(A.s, st.tr, cur), tb = B ? transform(B.s, st.tr, B.u[1]) : null;
    const lastX = lastN(A.s) ? +lastN(A.s).x : Date.now();
    if (st.rg !== '0') { const t0 = yago(lastX, +st.rg); ta = ta.filter((p) => +p.x >= t0); if (tb) tb = tb.filter((p) => +p.x >= t0); }
    let sc = { k: 1, u: st.tr === 'lv' || st.tr === 'dy' ? '' : (cur === '%' ? 'pp' : '%') };
    if (st.tr === 'lv' || st.tr === 'dy') { const mx = d3.max(ta.concat(tb && B.u[1] === cur ? tb : []), (p) => Math.abs(p.y)) || 0; sc = scaler(cur, mx); if (st.tr === 'dy' && cur === '%') sc = { k: 1, u: 'pp' }; }
    const sB = B && (st.tr === 'lv' || st.tr === 'dy') && B.u[1] !== cur ? scaler(B.u[1], d3.max(tb, (p) => Math.abs(p.y)) || 0) : sc;
    const sh = (n) => n.length > 70 ? n.slice(0, 68) + '…' : n;
    const ser = [ln(sh(nm(st.s)) + (sc.u ? ' (' + sc.u + ')' : ''), C.am, ta.map((p) => ({ x: p.x, y: p.y * sc.k })), { width: 2 })];
    if (B) ser.push(ln(sh(nm(st.s2)) + (sB.u ? ' (' + sB.u + ')' : ''), C.cy, tb.map((p) => ({ x: p.x, y: p.y * sB.k }))));
    const mx = d3.max(ser.flatMap((q) => q.values), (p) => Math.abs(p.y)) || 0;
    const dec = mx < 10 ? 2 : mx < 100 ? 1 : 0;
    if (!ser[0].values.length) msg(ui.ch, 'No observations in this range.');
    else TT.chart(ui.ch, ser, { height: 280, yFmt: (v) => N(v, dec), tipFmt: (v) => N(v, 2), refs: st.tr === 'lv' ? [] : [{ y: 0, label: '' }] });
    const row = G45.find((r) => r[0] === 'bie_' + st.g) || [];
    ui.note.textContent = 'TP.' + st.s + ' · ' + fq(j.f) + ' · unit: ' + unitText(A.u) + (st.tr !== 'lv' ? ' · shown: ' + trLabel(st.tr, cur) : '') + ' · EVDS group ' + st.g + ' (' + (row[1] || j.cat) + '), ' + j.c.length + ' series, stored from ' + (j.d[0] || '') + (B && B.u[1] !== cur ? ' · the compared series is in ' + unitText(B.u) : '');
    // snapshot table of the whole group
    ui.tb.replaceChildren();
    j.c.forEach((c, i) => {
      const k = c.replace(/^TP\./, ''), v = j.v[i]; let li = v.length - 1; while (li >= 0 && v[li] == null) li--;
      const tr = ui.tb.insertRow(); tr.dataset.k = k; if (k === st.s) tr.className = 'sel';
      const u = unitOf(st.g, j.n[i]);
      const td = (t, cls) => { const x = tr.insertCell(); x.textContent = t; if (cls) x.className = cls; return x; };
      td(k, 'mu'); const tn = td(j.n[i], 'nm'); tn.title = j.n[i];
      if (li < 0) { td('—', 'r'); td('', 'r'); td('', 'r'); td('', 'r'); return; }
      const val = v[li] * u[0];
      td(fmtB(val, u[1]), 'r'); td(fq(j.f) === 'annual' ? j.d[li].slice(0, 4) : fq(j.f) === 'quarterly' ? QL(j.d[li]) : fq(j.f) === 'monthly' ? ML(j.d[li]) : TT.dt(j.d[li]), 'r mu');
      let pi = li - 1; while (pi >= 0 && v[pi] == null) pi--;
      const ch = pi < 0 ? null : u[1] === '%' ? v[li] - v[pi] : v[pi] > 0 && v[li] > 0 ? (v[li] / v[pi] - 1) * 100 : null;
      tone(td(isN(ch) ? SG(ch, 1) + (u[1] === '%' ? ' pp' : '%') : '—', 'r'), ch);
      const ya = near(S(st.g, k), yago(j.X[li]));
      const cy = !ya ? null : u[1] === '%' ? v[li] - ya.y : ya.y > 0 && v[li] > 0 ? (v[li] / ya.y - 1) * 100 : null;
      tone(td(isN(cy) ? SG(cy, 1) + (u[1] === '%' ? ' pp' : '%') : '—', 'r'), cy);
    });
  }
  function brLoad(el) {
    const st = el.__st, ui = el.__ui;
    if (store[st.g]) return brPaint(el);
    if (location.protocol === 'file:') return msg(ui.ch, 'Open the published page: this data is loaded on demand.');
    msg(ui.ch, 'Loading…');
    ld(st.g).then(() => brPaint(el)).catch((e) => msg(ui.ch, 'Could not load data (' + e.message + ').'));
  }
  function csv(g) {
    const j = store[g]; if (!j) return;
    const q = (s) => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    const lines = ['date,' + j.c.map(q).join(','), 'name,' + j.n.map(q).join(',')];
    j.d.forEach((d, t) => lines.push(d + ',' + j.v.map((v) => v[t] == null ? '' : v[t]).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = 'evds_' + g + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  dash.draw('f-br', {
    mount(el) {
      const cats = (el.dataset.cats || '').split(',').filter(Boolean);
      const groups = G45.filter((r) => cats.some((c) => String(r[1]).startsWith(c)));
      const ui = { groups };
      el.classList.add('br');
      const bar = elm('div', 'br-c');
      ui.g = elm('select'); ui.g.setAttribute('aria-label', 'Data group');
      groups.forEach((r) => ui.g.appendChild(new Option(r[2] + ' · ' + fq(r[3]), r[0])));
      ui.s = elm('select'); ui.s.setAttribute('aria-label', 'Series');
      ui.s2 = elm('select'); ui.s2.setAttribute('aria-label', 'Compare with');
      const st = () => el.__st;
      ui.g.addEventListener('change', () => { Object.assign(st(), { g: ui.g.value.replace(/^bie_/, ''), s: null, s2: '' }); brLoad(el); });
      ui.s.addEventListener('change', () => { st().s = ui.s.value; brLoad(el); });
      ui.s2.addEventListener('change', () => { st().s2 = ui.s2.value; brLoad(el); });
      const dl = elm('button', 'csv', 'CSV ↓'); dl.type = 'button'; dl.title = 'Download every series of this group'; dl.addEventListener('click', () => csv(st().g));
      bar.append(elm('b', null, groups.length + ' GROUPS'), ui.g, ui.s, ui.s2);
      const bar2 = elm('div', 'br-c');
      ui.trs = seg(TRS, 'lv', (k) => { st().tr = k; brLoad(el); }); ui.rgs = seg(RGS, '5', (k) => { st().rg = k; brLoad(el); });
      bar2.append(ui.trs, ui.rgs, dl);
      ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '300px';
      ui.note = elm('p', 'note');
      const tw = elm('div', 'tw br-t'); const tbl = elm('table', 'tb'); const th = tbl.createTHead().insertRow();
      ['Code', 'Series (click to chart)', 'Latest', 'Date', 'Δ prev.', 'Δ y/y'].forEach((h, i) => { const c = elm('th', i > 1 ? 'r' : null, h); th.appendChild(c); });
      ui.tb = tbl.createTBody(); tw.appendChild(tbl);
      ui.tb.addEventListener('click', (e) => { const tr = e.target.closest('tr'); if (tr && tr.dataset.k) { st().s = tr.dataset.k; brLoad(el); ui.ch.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
      el.append(bar, bar2, ui.ch, ui.note, tw);
      el.__ui = ui;
      return ui;
    },
    update(el) {
      const ui = el.__ui; if (!ui || !ui.groups.length) return;
      el.__st = Object.assign({ g: ui.groups[0][0].replace(/^bie_/, ''), s: null, s2: '', tr: 'lv', rg: '5' }, el.__st || {});
      ui.trs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === el.__st.tr)));
      ui.rgs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === el.__st.rg)));
      if (hidden(el)) return;
      brLoad(el);
    }
  });
  function openSeries(g, code) {
    g = g.replace(/^bie_/, ''); const row = G45.find((r) => r[0] === 'bie_' + g); if (!row) return;
    const fn = screenOf(row[1]), pg = pageOf(row[1]);
    const br = document.querySelector('#' + pg + ' .fsub[data-fn="' + fn + '"] [data-draw="f-br"]');
    if (br) br.__st = Object.assign(br.__st || {}, { g, s: code ? code.replace(/^TP\./, '') : null, s2: '' });
    if (window.TTshow) window.TTshow(pg, fn);
    if (br) setTimeout(() => br.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }
  window.F45.open = openSeries;
  // panels carry data-src="group" headers: clicking the code chip opens the group in the browser
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-open]'); if (!a) return; e.preventDefault(); const [g, c] = a.dataset.open.split(':'); openSeries(g, c); });

  // ---- search across all series ----
  let IDX = null, idxP = null;
  const fold = (s) => String(s).toLocaleLowerCase('tr').replace(/[ıi̇]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a');
  function index() {
    if (IDX) return Promise.resolve(IDX);
    if (!idxP) idxP = fetch('data45/series.tsv?v=' + encodeURIComponent(VER)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then((t) => {
      const title = Object.fromEntries(G45.map((r) => [r[0], r[2]])), catOf = Object.fromEntries(G45.map((r) => [r[0], String(r[1]).slice(0, 2)]));
      IDX = t.split('\n').filter(Boolean).map((l) => { const c = l.split('\t'); return { g: c[0], c: c[1], n: c[2], f: c[3], t: title[c[0]] || '', p: catOf[c[0]], k: fold(c[1] + ' ' + c[2] + ' ' + (title[c[0]] || '')) }; }).filter((r) => title[r.g]);
      return IDX;
    }).catch((e) => { idxP = null; throw e; });
    return idxP;
  }
  dash.draw('f-search', {
    mount(el) {
      const box = elm('div', 'br-c');
      const pre = el.dataset.cat || '45', ng = G45.filter((r) => String(r[1]).startsWith(pre)).length;
      const inp = elm('input', 'srch'); inp.type = 'search'; inp.placeholder = 'Search every series of the ' + ng + ' groups on this page (Turkish names, e.g. ' + (el.dataset.eg || '"konut", "kıymetli maden", "DIBS", "KKM"') + ')'; inp.setAttribute('aria-label', 'Search series');
      const info = elm('span', 'mu');
      box.append(inp, info);
      const out = elm('div', 'srch-r');
      el.append(box, out);
      let t;
      const run = () => {
        const q = fold(inp.value.trim()); out.replaceChildren();
        if (q.length < 2) { info.textContent = ''; return; }
        info.textContent = 'searching…';
        index().then((ix) => {
          const toks = q.split(/\s+/);
          const hits = ix.filter((r) => r.p === pre && toks.every((w) => r.k.includes(w)));
          info.textContent = N(hits.length, 0) + ' match' + (hits.length === 1 ? '' : 'es') + (hits.length > 60 ? ' · first 60 shown' : '');
          hits.slice(0, 60).forEach((r) => {
            const a = elm('button', 'srch-i'); a.type = 'button';
            a.append(elm('span', 'am', r.c.replace(/^TP\./, '')), elm('span', null, ' ' + r.n), elm('span', 'mu', ' · ' + r.t + ' · ' + fq(r.f)));
            a.addEventListener('click', () => openSeries(r.g, r.c)); out.appendChild(a);
          });
        }).catch((e) => { info.textContent = location.protocol === 'file:' ? 'Search works on the published page.' : 'Could not load the index (' + e.message + ').'; });
      };
      inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 160); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = out.querySelector('button'); if (b) b.click(); } e.stopPropagation(); });
      return {};
    },
    update() {}
  });
})();

// ---- page KPIs and story ----
(function () {
  const { D, S, F, col, near, yago, yoy, roll, ann, lastN, N, SG, ML, QL, tone, isN, z, store } = window.F45;
  const kv = (id, gs, fn) => D(id, gs, (el) => { const r = fn(); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  const ago = (s, t, n) => near(s, yago(t, n));
  const w = (s, k) => s.length > k ? s[s.length - 1 - k] : null;
  // M3 growth (weekly)
  const m3 = () => S('hpbitablo1', 'HPBITABLO1.18');
  kv('f-k-m3', ['hpbitablo1'], () => { const s = yoy(m3()), p = lastN(s); return p && { text: N(p.y, 1) + '%' }; });
  kv('f-k-m3-c', ['hpbitablo1', 'kavramsal'], () => { const p = lastN(m3()), a = lastN(yoy(S('kavramsal', 'KAVRAMSAL.ARIM3.INDX'))); return p && { text: 'M3 y/y · ₺' + N(p.y / 1e9, 1) + ' tn · FX-adjusted ' + N(a && a.y, 1) + '%' }; });
  // dollarization incl. gold
  const dol = () => F('hpbitablo2', (g) => isN(g('HPBITABLO2.6')) && isN(g('HPBITABLO2.3')) ? { r: g('HPBITABLO2.6') / (g('HPBITABLO2.3') + g('HPBITABLO2.6')) * 100, fx: g('HPBITABLO2.10') / 1e3 } : null);
  kv('f-k-dol', ['hpbitablo2'], () => { const p = lastN(dol()); return p && { text: N(p.r, 1) + '%' }; });
  kv('f-k-dol-c', ['hpbitablo2'], () => { const s = dol(), p = lastN(s), q = w(s, 13); return p && { text: 'FX share of residents’ deposits · $' + N(p.fx, 1) + ' bn' + (q ? ' · 13w ' + SG(p.r - q.r, 1) + 'pp' : ''), tone: q ? p.r - q.r : 0, inv: true }; });
  const gold = () => F('hpbitablo4', (g) => isN(g('HPBITABLO4.7')) ? { v: (g('HPBITABLO4.7') + z(g('HPBITABLO4.12'))) / 1e3, h: g('HPBITABLO4.7') / 1e3, usd: (z(g('HPBITABLO4.4')) + z(g('HPBITABLO4.9'))) / 1e3, tot: g('HPBITABLO4.2') / 1e3 } : null);
  kv('f-k-gold', ['hpbitablo4'], () => { const p = lastN(gold()); return p && { text: '$' + N(p.v, 1) + ' bn' }; });
  kv('f-k-gold-c', ['hpbitablo4'], () => { const p = lastN(gold()); return p && { text: N(p.v / p.tot * 100, 0) + '% of residents’ FX deposits · USD $' + N(p.usd, 1) + ' bn' }; });
  // TL loans
  const tll = () => S('hpbitablo2', 'HPBITABLO2.24');
  kv('f-k-loan', ['hpbitablo2'], () => { const p = lastN(yoy(tll())); return p && { text: N(p.y, 1) + '%' }; });
  kv('f-k-loan-c', ['hpbitablo2'], () => { const a = lastN(ann(tll(), 13, 52)), f = lastN(yoy(S('hpbitablo2', 'HPBITABLO2.28'))); return a && { text: 'TL loans y/y · 13w annualised ' + N(a.y, 0) + '%' + (f ? ' · FX loans (TL) ' + SG(f.y, 0) + '%' : '') }; });
  // NPL
  const npl = () => F('hpbitablo6', (g) => isN(g('HPBITABLO6.50')) && isN(g('HPBITABLO6.2')) ? { all: (g('HPBITABLO6.50') + g('HPBITABLO6.55')) / (g('HPBITABLO6.1') + g('HPBITABLO6.50') + g('HPBITABLO6.55')) * 100, con: g('HPBITABLO6.50') / (g('HPBITABLO6.2') + g('HPBITABLO6.50')) * 100, com: g('HPBITABLO6.55') / (g('HPBITABLO6.19') + g('HPBITABLO6.55')) * 100, card: g('HPBITABLO6.54') / (g('HPBITABLO6.16') + g('HPBITABLO6.54')) * 100 } : null);
  kv('f-k-npl', ['hpbitablo6'], () => { const s = npl(), p = lastN(s); return p && { text: N(p.all, 2) + '%' }; });
  kv('f-k-npl-c', ['hpbitablo6'], () => { const s = npl(), p = lastN(s), q = w(s, 52) || s[0]; return p && { text: 'NPL ratio · consumer ' + N(p.con, 1) + '% · cards ' + N(p.card, 1) + '% · 1y ' + SG(p.all - q.all, 2) + 'pp', tone: p.all - q.all, inv: true }; });
  // KKM
  kv('f-k-kkm', ['kkm'], () => { const p = lastN(S('kkm', 'KKM.K1')); return p && { text: p.y < 1 ? '$' + N(p.y * 1e3, 0) + ' mn' : '$' + N(p.y, 1) + ' bn' }; });
  kv('f-k-kkm-c', ['kkm'], () => { const s = S('kkm', 'KKM.K1'), p = lastN(s), pk = s.reduce((a, b) => b.y > a.y ? b : a, s[0]); return p && { text: 'FX-protected deposits, ' + ML(p.x) + ' · peak $' + N(pk.y, 1) + ' bn (' + ML(pk.x) + ')' }; });
  // rates
  const dr = () => S('mt100h', 'TRY.MT06'), cr = () => S('kt100h', 'KTF17');
  kv('f-k-dep', ['mt100h'], () => { const p = lastN(dr()); return p && { text: N(p.y, 2) + '%' }; });
  kv('f-k-dep-c', ['mt100h'], () => { const s = dr(), p = lastN(s), q = w(s, 13); return p && { text: 'TL deposit rate (new) · 13w ' + SG(p.y - q.y, 2) + 'pp · 1m ' + N(lastN(S('mt100h', 'TRY.MT01')).y, 1) + '%', tone: p.y - q.y }; });
  kv('f-k-cl', ['kt100h'], () => { const p = lastN(cr()); return p && { text: N(p.y, 2) + '%' }; });
  kv('f-k-cl-c', ['kt100h'], () => { const a = lastN(S('kt100h', 'KTF10')), h = lastN(S('kt100h', 'KTF12')); return a && { text: 'TL commercial loans (new) · personal ' + N(a.y, 1) + '% · housing ' + N(h.y, 1) + '%' }; });
  kv('f-k-spr', ['kt100h', 'mt100h'], () => { const a = lastN(cr()), b = near(dr(), +a.x, 3); return a && b && { text: SG(a.y - b.y, 2) + ' pp' }; });
  kv('f-k-spr-c', ['kt100h', 'mt100h'], () => { const c = cr(), d = dr(); const p = lastN(c), q = w(c, 52); const b = near(d, +p.x, 3), b2 = q && near(d, +q.x, 3); return p && { text: 'commercial loan − deposit rate · a year ago ' + (b2 ? SG(q.y - b2.y, 1) + 'pp' : '—') }; });
  // non-residents
  const nr = () => S('mknethar', 'MKNETHAR.M20');
  kv('f-k-nr', ['mknethar'], () => { const s = roll(nr(), 4), p = lastN(s); return p && { text: (p.y >= 0 ? '+' : '−') + '$' + N(Math.abs(p.y) / 1e3, 2) + ' bn', tone: p.y }; });
  kv('f-k-nr-c', ['mknethar'], () => { const e = lastN(roll(S('mknethar', 'MKNETHAR.M7'), 4)), b = lastN(roll(S('mknethar', 'MKNETHAR.M8'), 4)), y = lastN(roll(nr(), 52)); return e && { text: 'non-residents, 4 weeks · equities ' + SG(e.y / 1e3, 2) + ' · GDDS ' + SG(b.y / 1e3, 2) + ' · 52w ' + SG(y.y / 1e3, 1) }; });
  // cards
  const card = () => roll(S('kkhartut', 'KKHARTUT.KT1'), 4);
  kv('f-k-card', ['kkhartut'], () => { const p = lastN(yoy(card())); return p && { text: N(p.y, 1) + '%' }; });
  kv('f-k-card-c', ['kkhartut', 'kartmetre'], () => { const p = lastN(card()), r = lastN(yoy(S('kartmetre', 'KARTMETRE.D2'))); return p && { text: 'card spending, 4w y/y · ₺' + N(p.y / 1e9, 2) + ' tn · real index ' + (r ? SG(r.y, 1) + '% (' + ML(r.x) + ')' : '—'), tone: r && r.y }; });
  // household net financial worth
  kv('f-k-hh', ['finhestnks14'], () => { const p = lastN(S('finhestnks14', 'FINHESTNKS14.ZP1')); return p && { text: '₺' + N(p.y / 1e9, 1) + ' tn' }; });
  kv('f-k-hh-c', ['finhestnks14'], () => { const s = S('finhestnks14', 'FINHESTNKS14.ZP1'), p = lastN(s), q = near(s, yago(p.x)); return p && { text: 'households’ net financial worth, ' + QL(p.x) + (q ? ' · y/y ' + SG((p.y / q.y - 1) * 100, 0) + '%' : '') }; });

  // ---- story ----
  D('f-story', ['hpbitablo1', 'kavramsal', 'hpbitablo2', 'hpbitablo4', 'hpbitablo6', 'mt100h', 'kt100h', 'mknethar', 'kkm', 'kkhartut', 'kartmetre', 'reesavans'], (el) => {
    const L = [];
    const m = lastN(yoy(m3())), a = lastN(yoy(S('kavramsal', 'KAVRAMSAL.ARIM3.INDX'))), m13 = lastN(ann(m3(), 13, 52));
    if (m) L.push(['MONEY', 'Broad money (M3) is growing ' + N(m.y, 0) + '% a year (' + N(m13 && m13.y, 0) + '% annualised over the last 13 weeks); stripping out the lira’s fall against FX deposits, growth is ' + N(a && a.y, 0) + '%.']);
    const d = dol(), dp = lastN(d), dq = d.length > 52 ? d[d.length - 53] : d[0], gp = lastN(gold());
    if (dp) L.push(['FX', N(dp.r, 1) + '% of residents’ deposits are in foreign currency or gold (' + (dp.r < dq.r ? 'down' : 'up') + ' ' + N(Math.abs(dp.r - dq.r), 1) + 'pp from ' + ML(dq.x) + '). Gold accounts are $' + N(gp.v, 0) + ' bn, ' + (gp.v > gp.usd ? 'more than' : 'less than') + ' the $' + N(gp.usd, 0) + ' bn held in dollars.']);
    const k = lastN(S('kkm', 'KKM.K1')), kp = S('kkm', 'KKM.K1').reduce((x, y) => y.y > x.y ? y : x, { y: 0 });
    if (k) L.push(['KKM', 'FX-protected deposits are down to ' + (k.y < 1 ? '$' + N(k.y * 1e3, 0) + ' mn' : '$' + N(k.y, 1) + ' bn') + ' from a $' + N(kp.y, 0) + ' bn peak in ' + ML(kp.x) + ': the scheme has been all but unwound.']);
    const l = lastN(yoy(tll())), n = lastN(npl());
    if (l) L.push(['CREDIT', 'TL loans are up ' + N(l.y, 0) + '% on a year earlier; the NPL ratio is ' + N(n.all, 2) + '%, with credit cards (' + N(n.card, 1) + '%) and personal loans leading.']);
    const dp2 = lastN(dr()), cp = lastN(cr()), rd = lastN(S('reesavans', 'REESAVANS.RIO'));
    if (dp2) L.push(['RATES', 'New TL deposits pay ' + N(dp2.y, 1) + '% and commercial loans cost ' + N(cp.y, 1) + '%' + (rd ? '; the CBRT rediscount rate is ' + N(rd.y, 2) + '%' : '') + '.']);
    const f = lastN(roll(nr(), 13));
    if (f) L.push(['FLOWS', 'Non-residents ' + (f.y >= 0 ? 'bought' : 'sold') + ' a net $' + N(Math.abs(f.y) / 1e3, 1) + ' bn of Turkish securities over the last 13 weeks.']);
    const c = lastN(yoy(card())), r = lastN(yoy(S('kartmetre', 'KARTMETRE.D2')));
    if (c) L.push(['SPENDING', 'Card spending is up ' + N(c.y, 0) + '% y/y in nominal terms' + (r ? '; the BKM real index is ' + (r.y >= 0 ? 'up ' : 'down ') + N(Math.abs(r.y), 1) + '% (' + ML(r.x) + ').' : '.')]);
    el.replaceChildren(...L.map(([h, t]) => { const p = document.createElement('p'); p.className = 'story'; const b = document.createElement('b'); b.textContent = h; p.append(b, ' ' + t); return p; }));
  });
})();
