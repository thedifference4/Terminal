// Page 7 (Expectation and tendency surveys, EVDS category 10): market participants, sectoral and household
// inflation expectations, real sector confidence and business tendency, confidence indices, bank lending survey.
// Uses the on-demand data layer of page 4 (window.F45); data live in data45/bie_<group>.json.
(function () {
  const F = window.F45; if (!F) return;
  const { D, S, near, yago, yoy, lastN, N, SG, ML, MY, QL, QY, LN, ln, C, PAL, tone, heatBg, isN, msg, PD, store, hidden } = F;
  const M = { tipDate: ML, xFmt: MY }, Q = { tipDate: QL, xFmt: QY };
  const PK = 'pkauo', UB = 'urbek', EB = 'enfbek', HB = 'hanebek', CPI = 'tukfiy2003', RK = 'rkgema', IY = 'iyama', BK = 'bkea';
  const pk = (c) => S(PK, 'PKAUO.' + c + '.U');
  const cpiY = () => yoy(S(CPI, 'GENENDEKS.T1'));
  const P = (v, d) => isN(v) ? N(v, d == null ? 1 : d) + '%' : '—';
  const prev = (s) => s.length > 1 ? s[s.length - 2] : null;
  const ago = (s) => { const p = lastN(s); return p ? near(s, yago(p.x), 20) : null; };
  const since = (s, d) => s.filter((p) => p.d >= d);
  const elm = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const tail = (n) => { const m = /\(([^()]*)\)\s*$/.exec(n); return m ? m[1] : n; };
  const cap = (s) => s.toLocaleLowerCase('tr').replace(/(^|[\s/(,-])(\S)/g, (m, a, b) => a + b.toLocaleUpperCase('tr'));
  // horizontal bars: rows [{l, v, c?}]
  function bars(el, rows, o) {
    o = o || {}; const mx = d3.max(rows, (r) => Math.abs(r.v)) || 1; const t = elm('div', 'rk'); t.style.maxHeight = 'none';
    rows.forEach((r) => { const row = elm('div', 'rk-r'); row.style.cursor = 'default'; row.innerHTML = '<span class="rk-l"></span><span class="rk-t"><i></i></span><span class="rk-v"></span>'; row.children[0].textContent = r.l; const b = row.querySelector('i'); b.style.left = '0'; b.style.width = (Math.abs(r.v) / mx * 100) + '%'; if (r.c) b.style.background = r.c; row.children[2].textContent = (o.fmt || ((v) => N(v, 1) + '%'))(r.v); t.appendChild(row); });
    el.replaceChildren(t); if (o.note) el.appendChild(elm('p', 'note', o.note));
  }
  const story = (el, L) => el.replaceChildren(...L.filter(Boolean).map(([h, t]) => { const p = elm('p', 'story'); p.append(elm('b', null, h), ' ' + t); return p; }));

  // ---------- KPIs ----------
  const kv = (id, gs, fn) => D(id, gs, (el) => { const r = fn(); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  const dlt = (s) => { const p = lastN(s), q = prev(s); return p && q ? p.y - q.y : null; };
  kv('sv-k-p12', [PK], () => { const p = lastN(pk('S01.E')); return p && { text: P(p.y, 2) }; });
  kv('sv-k-p12-c', [PK], () => { const s = pk('S01.E'), p = lastN(s); return p && { text: 'CPI 12 months ahead · ' + ML(p.x) + ' · Δ ' + SG(dlt(s), 2) + 'pp · 24m ' + P(lastN(pk('S01.F')).y) + ' · 5y ' + P(lastN(pk('S01.G')).y), tone: dlt(s), inv: true }; });
  kv('sv-k-pye', [PK], () => { const p = lastN(pk('S01.D')); return p && { text: P(p.y, 2) }; });
  kv('sv-k-pye-c', [PK], () => { const s = pk('S01.D'), p = lastN(s), n = lastN(pk('S01.I')); return p && { text: 'CPI at end-' + p.d.slice(0, 4) + ' · Δ ' + SG(dlt(s), 2) + 'pp · end-' + (+p.d.slice(0, 4) + 1) + ' ' + (n ? P(n.y) : '—'), tone: dlt(s), inv: true }; });
  const pol = () => { const a = pk('S04.C'), b = pk('S04.A'); const m = new Map(b.map((p) => [p.d, p])); a.forEach((p) => m.set(p.d, p)); return Array.from(m.values()).sort((x, y) => x.x - y.x); };
  kv('sv-k-pol', [PK], () => { const p = lastN(pk('S04.H')); return p && { text: P(p.y, 2) }; });
  kv('sv-k-pol-c', [PK], () => { const p = lastN(pk('S04.H')), c = lastN(pol()), d = lastN(pk('S04.D')); return p && { text: 'policy rate at year-end · next meeting ' + P(c && c.y, 2) + ' · 12m ' + P(d && d.y, 2) }; });
  kv('sv-k-fx', [PK], () => { const p = lastN(pk('S05.C')); return p && { text: N(p.y, 2) }; });
  kv('sv-k-fx-c', [PK, 'dkdovytl'], () => { const p = lastN(pk('S05.C')), u = lastN(S('dkdovytl', 'DK.USD.A.YTL')); return p && { text: 'USD/TRY in 12 months · implies ' + SG(u ? (p.y / u.y - 1) * 100 : null, 1) + '% on today’s ' + (u ? N(u.y, 2) : '—') }; });
  kv('sv-k-gdp', [PK], () => { const p = lastN(pk('S07.A')); return p && { text: P(p.y, 2) }; });
  kv('sv-k-gdp-c', [PK], () => { const p = lastN(pk('S07.A')), n = lastN(pk('S07.B')), c = lastN(pk('S06.A')); return p && { text: 'GDP growth ' + p.d.slice(0, 4) + ' · next year ' + P(n && n.y) + ' · current account ' + (c ? (c.y < 0 ? '−$' : '$') + N(Math.abs(c.y) / 1e3, 1) + ' bn' : '—'), tone: dlt(pk('S07.A')) }; });
  kv('sv-k-hh', [EB], () => { const p = lastN(S(EB, 'ENFBEK.HBA12ENF')); return p && { text: P(p.y, 1) }; });
  kv('sv-k-hh-c', [EB], () => { const s = S(EB, 'ENFBEK.HBA12ENF'), r = lastN(S(EB, 'ENFBEK.HBA3ENF')); return lastN(s) && { text: 'households, 12m ahead · Δ ' + SG(dlt(s), 1) + 'pp · ' + P(r && r.y, 0) + ' expect inflation to rise', tone: dlt(s), inv: true }; });
  kv('sv-k-iya', [EB], () => { const p = lastN(S(EB, 'ENFBEK.IYA12ENF')); return p && { text: P(p.y, 1) }; });
  kv('sv-k-iya-c', [EB], () => { const s = S(EB, 'ENFBEK.IYA12ENF'), q = ago(s); return lastN(s) && { text: 'manufacturers, 12m ahead · ' + ML(lastN(s).x) + ' · 1y ago ' + P(q && q.y), tone: dlt(s), inv: true }; });
  const conf = (id, g, code, lab) => { kv(id, [g], () => { const p = lastN(S(g, code)); return p && { text: N(p.y, 1) }; }); kv(id + '-c', [g], () => { const s = S(g, code), p = lastN(s), q = ago(s); return p && { text: lab + ' · ' + ML(p.x) + ' · Δ ' + SG(dlt(s), 1) + ' · 1y ' + SG(q ? p.y - q.y : null, 1), tone: dlt(s) }; }); };
  conf('sv-k-rk', RK, 'GY1.N2.MA', 'CBRT, seasonally adjusted');
  conf('sv-k-eko', 'ekoguvend', 'EKONGUV.EKGE', 'TÜİK');
  conf('sv-k-cons', 'mbgven2', 'TG2.Y01', 'TÜİK–CBRT');
  conf('sv-k-ser', 'hizsektarnd', 'HIZMSEKTARND.HSGE', 'seasonally adjusted');
  kv('sv-k-bk', [BK], () => { const p = lastN(S(BK, 'BKEA.S001')); return p && { text: SG(p.y, 1) }; });
  kv('sv-k-bk-c', [BK], () => { const p = lastN(S(BK, 'BKEA.S001')), n = lastN(S(BK, 'BKEA.S042')); return p && { text: 'net % of banks tightening for firms · ' + QL(p.x) + ' · next 3m ' + SG(n && n.y, 1), tone: p.y, inv: true }; });

  D('sv-story', [PK, EB, RK, 'ekoguvend', CPI], (el) => {
    const e = lastN(pk('S01.E')), c = lastN(cpiY()), h = lastN(S(EB, 'ENFBEK.HBA12ENF')), f = lastN(S(EB, 'ENFBEK.IYA12ENF')), r = lastN(S(RK, 'GY1.N2.MA')), ye = lastN(pk('S01.D')), pr = lastN(pk('S04.H'));
    story(el, [
      e && ['INFLATION', 'In the ' + ML(e.x) + ' survey market participants expected ' + N(e.y, 1) + '% inflation over the next twelve months' + (c ? ', against ' + N(c.y, 1) + '% now (' + ML(c.x) + ')' : '') + '; ' + N(ye.y, 1) + '% at the end of ' + ye.d.slice(0, 4) + '.' + (h && f ? ' Households expect ' + N(h.y, 1) + '% and manufacturers ' + N(f.y, 1) + '%.' : '')],
      pr && ['RATES', 'They see the policy rate at ' + N(pr.y, 2) + '% at year-end and ' + N(lastN(pk('S04.D')).y, 2) + '% in twelve months.'],
      r && ['FIRMS', 'Real sector confidence is ' + N(r.y, 1) + ' (seasonally adjusted; 100 = neutral), ' + (r.y >= 100 ? 'above' : 'below') + ' the neutral line.'],
    ]);
  });
  dash.draw('svy-asof', (el) => { if (hidden(el)) return; const G = (F.G45 || []).filter((r) => String(r[1]).startsWith('10')); el.textContent = 'Data: CBRT EVDS category 10 (expectation and tendency surveys) · ' + G.length + ' groups · surveys are published monthly (bank lending survey quarterly).'; });

  // ---------- PKA ----------
  D('sv-p-cpi', [PK, CPI], (el) => LN(el, [ln('12 months ahead', C.am, pk('S01.E'), { width: 2.4 }), ln('24 months ahead', C.cy, pk('S01.F'), { width: 2 }), ln('5 years ahead', C.pu, pk('S01.G'), { width: 2 }), ln('Actual CPI inflation', C.rd, since(cpiY(), '2013-01-01'), { dash: true, width: 1.6 })], Object.assign({ height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, M)));
  D('sv-p-ye', [PK, CPI], (el) => {
    // one line per target year: the current-year answer in that year and the next-year answer in the year before
    const cur = pk('S01.D'), nxt = pk('S01.I'), act = cpiY(); const yrs = Array.from(new Set(cur.map((p) => +p.d.slice(0, 4)))).filter((y) => y >= 2019);
    const ser = yrs.map((y, i) => ln(String(y), PAL[i % PAL.length], nxt.filter((p) => +p.d.slice(0, 4) === y - 1).concat(cur.filter((p) => +p.d.slice(0, 4) === y)), { width: 1.8 }));
    const dec = act.filter((p) => p.d.slice(5, 7) === '12' && +p.d.slice(0, 4) >= 2019); ser.push(ln('Actual (December)', C.wh, dec, { dash: true, width: 1.2 }));
    LN(el, ser, Object.assign({ height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, M));
  });
  D('sv-p-pol', [PK, 'apifon'], (el) => {
    const m = new Map(); S('apifon', 'APIFON4').forEach((p) => { const k = p.d.slice(0, 7); const a = m.get(k) || [0, 0]; a[0] += p.y; a[1]++; m.set(k, a); });
    const act = Array.from(m.entries()).sort().map(([k, a]) => ({ x: PD(k + '-01'), d: k + '-01', y: a[0] / a[1] }));
    LN(el, [ln('Next meeting / month-end', C.cy, pol(), { width: 1.6 }), ln('Year-end', C.am, pk('S04.H'), { width: 2.2 }), ln('12 months ahead', C.pu, pk('S04.D'), { width: 2 }), ln('24 months ahead', C.gr, pk('S04.E'), { width: 1.6 }), ln('Actual funding cost (monthly avg)', C.wh, since(act, '2013-01-01'), { dash: true })], Object.assign({ height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, M));
  });
  D('sv-p-fx', [PK, 'dkdovytl'], (el) => {
    const e = pk('S05.C').map((p) => { const d = new Date(+p.x); d.setUTCFullYear(d.getUTCFullYear() + 1); return { x: d, d: d.toISOString().slice(0, 10), y: p.y }; });
    const m = new Map(); S('dkdovytl', 'DK.USD.A.YTL').forEach((p) => { const k = p.d.slice(0, 7); m.set(k, p.y); }); // month-end rate
    const act = Array.from(m.entries()).sort().map(([k, y]) => ({ x: PD(k + '-01'), d: k + '-01', y })).filter((p) => p.d >= '2014-01-01');
    LN(el, [ln('Actual USD/TRY (month-end)', C.am, act, { width: 2.2 }), ln('Expected a year earlier', C.cy, e, { width: 2, dash: true })], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 3) }, M));
  });
  D('sv-p-gdp', [PK], (el) => LN(el, [ln('GDP growth, this year', C.am, pk('S07.A'), { width: 2.2 }), ln('GDP growth, next year', C.cy, pk('S07.B'), { width: 2 }), ln('Current account this year, $10 bn', C.pu, pk('S06.A').map((p) => ({ x: p.x, d: p.d, y: p.y / 1e4 })), { dash: true })], Object.assign({ height: 300, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2), refs: [{ y: 0, label: '' }] }, M)));
  D('sv-p-dis', [UB], (el) => { const g = (k) => S(UB, 'BEK.S01.E.' + k); const md = g('M'), sd = g('S'); const z = (s, k) => { const m = new Map(sd.map((p) => [p.d, p.y])); return s.map((p) => isN(m.get(p.d)) ? { x: p.x, d: p.d, y: p.y + k * m.get(p.d) } : null).filter(Boolean); };
    LN(el, [ln('Median', C.am, md, { width: 2.4 }), ln('+1 st. dev.', C.cy, z(g('A'), 1), { dash: true }), ln('−1 st. dev.', C.cy, z(g('A'), -1), { dash: true }), ln('Highest', C.gy, g('B'), { width: 1 }), ln('Lowest', C.gy, g('K'), { width: 1 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, M)); });
  D('sv-p-err', [PK, CPI], (el) => {
    const e = new Map(pk('S01.E').map((p) => { const d = new Date(+p.x); d.setUTCFullYear(d.getUTCFullYear() + 1); return [d.toISOString().slice(0, 7), p.y]; }));
    const rows = cpiY().filter((p) => e.has(p.d.slice(0, 7))).map((p) => ({ x: p.x, d: p.d, a: p.y, e: e.get(p.d.slice(0, 7)), m: p.y - e.get(p.d.slice(0, 7)) }));
    F.STK(el, rows.map((r) => ({ x: r.x, m: r.m, a: r.a })), [{ key: 'm', label: 'Surprise: actual − expected (pp)', color: C.pk }], Object.assign({ line: 'a', lineLabel: 'Actual inflation', height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), signColors: [C.rd, C.gr] }, M));
  });
  D('sv-p-prob', ['bekodtufeyeni'], (el) => {
    const j = store.bekodtufeyeni; const rows = []; let last = null;
    j.c.forEach((c, i) => { const n = j.n[i]; const m = /^\(([^)]+)\)\s*12 Ay/.exec(n); if (!m || /Gözlem/.test(m[1])) return; const v = j.v[i]; let t = v.length - 1; while (t >= 0 && v[t] == null) t--; if (t < 0) return; last = last == null ? t : Math.max(last, t); rows.push({ l: m[1].replace(/\.00/g, '').replace(/\.99/g, '.9') + '%', i }); });
    const out = rows.map((r) => ({ l: r.l, v: j.v[r.i][last] })).filter((r) => isN(r.v)); let a = out.findIndex((r) => r.v > 0.5), b = out.length - 1; while (b > a && !(out[b].v > 0.5)) b--;
    bars(el, out.slice(Math.max(0, a - 1), b + 2).map((r) => ({ l: r.l, v: r.v, c: C.am })), { note: 'Survey of ' + ML(j.X[last]) + '. Ranges with almost no weight are left out.' });
  });
  D('sv-p-tbl', [PK], (el) => {
    const j = store[PK]; el.replaceChildren();
    j.c.forEach((c, i) => { const s = S(PK, c.replace(/^TP\./, '')); const p = lastN(s); if (!p || p.d < j.d[j.d.length - 1].slice(0, 4)) return; const q = prev(s), y = ago(s); const tr = el.insertRow(); const td = (x, cl) => { const z = tr.insertCell(); z.textContent = x; if (cl) z.className = cl; return z; };
      const big = Math.abs(p.y) > 1000, f = (v) => isN(v) ? (big ? N(v / 1e3, 1) + ' bn$' : N(v, 2)) : '—';
      td(j.n[i].replace(/\s+/g, ' ')); td(f(p.y), 'r yl'); td(f(q && q.y), 'r mu'); tone(td(q ? SG(big ? (p.y - q.y) / 1e3 : p.y - q.y, 2) : '—', 'r'), q ? p.y - q.y : null); td(f(y && y.y), 'r mu'); td(y ? SG(big ? (p.y - y.y) / 1e3 : p.y - y.y, 2) : '—', 'r'); });
    const capEl = el.closest('.pn').querySelector('[data-cap]'); if (capEl) capEl.textContent = 'Survey of ' + ML(j.X[j.X.length - 1]) + '. Expectations in %, the dollar in TL, the current account in billions of dollars.';
  });

  // ---------- ENF ----------
  D('sv-e-all', [EB, CPI, PK], (el) => LN(el, [ln('Households', C.pk, S(EB, 'ENFBEK.HBA12ENF'), { width: 2.2 }), ln('Manufacturers', C.cy, S(EB, 'ENFBEK.IYA12ENF'), { width: 2.2 }), ln('Market participants', C.am, S(EB, 'ENFBEK.PKA12ENF'), { width: 2.2 }), ln('Actual CPI inflation', C.wh, since(cpiY(), '2015-01-01'), { dash: true })], Object.assign({ height: 340, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, M)));
  D('sv-e-hh', [EB], (el) => LN(el, [ln('expect inflation to rise', C.rd, S(EB, 'ENFBEK.HBA3ENF'), { width: 2.2 }), ln('expect inflation to fall', C.gr, S(EB, 'ENFBEK.HBA1ENF'), { width: 2.2 })], Object.assign({ height: 340, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, M)));
  const lastCol = (g, re) => { const j = store[g]; const out = []; let t0 = -1; j.c.forEach((c, i) => { if (!re.test(c)) return; const v = j.v[i]; let t = v.length - 1; while (t >= 0 && v[t] == null) t--; if (t > t0) t0 = t; out.push(i); }); return { j, idx: out, t: t0 }; };
  D('sv-e-dist', ['hanebekdag'], (el) => { const { j, idx, t } = lastCol('hanebekdag', /HANEBEKDAG\.D\d+$/); bars(el, idx.map((i) => ({ l: (/^\(([^)]+)\)/.exec(j.n[i]) || [, j.n[i]])[1].replace(/\.00/g, '').replace(/\.99/g, '.9') + '%', v: j.v[i][t], c: C.pk })).filter((r) => isN(r.v)), { note: 'Survey of ' + ML(j.X[t]) + '.' }); });
  D('sv-e-inv', [HB], (el) => { const { j, idx, t } = lastCol(HB, /HAN20[A-Z]$/); bars(el, idx.map((i) => ({ l: cap(tail(j.n[i])), v: j.v[i][t], c: C.yl })).filter((r) => isN(r.v)).sort((a, b) => b.v - a.v), { note: 'Survey of ' + ML(j.X[t]) + '.' }); });
  D('sv-e-up', [HB], (el) => {
    const a = lastCol(HB, /HAN15[A-Z]$/), b = lastCol(HB, /HAN16[A-Z]$/); const j = a.j;
    const rows = a.idx.map((i, k) => ({ l: cap(tail(j.n[i])), v: j.v[i][a.t], w: b.idx[k] != null ? j.v[b.idx[k]][b.t] : null })).filter((r) => isN(r.v)).sort((x, y) => y.v - x.v);
    const box = elm('div'); const h1 = elm('div', 'note', 'Rose most in the last 12 months'); const b1 = elm('div'); const h2 = elm('div', 'note', 'Expected to rise most in the next 12 months'); const b2 = elm('div'); box.append(h1, b1, h2, b2); el.replaceChildren(box);
    bars(b1, rows.map((r) => ({ l: r.l, v: r.v, c: C.rd }))); bars(b2, rows.filter((r) => isN(r.w)).map((r) => ({ l: r.l, v: r.w, c: C.or })), { note: 'Survey of ' + ML(j.X[a.t]) + '. Each household picks two groups.' });
  });
  D('sv-e-hx', [HB], (el) => LN(el, [ln('House prices, % in 12 months', C.am, S(HB, 'HANEBEK.HAN18A'), { width: 2.2 }), ln('USD/TRY in 12 months, TL', C.cy, S(HB, 'HANEBEK.HAN19A'), { width: 2.2 }), ln('Inflation, % in 12 months', C.pk, S(HB, 'HANEBEK.HAN14A'), { dash: true })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) }, M)));

  // ---------- RKG ----------
  D('sv-r-rkge', [RK, 'rkgey2'], (el) => LN(el, [ln('Seasonally adjusted', C.am, S(RK, 'GY1.N2.MA'), { width: 2.4 }), ln('Unadjusted', C.gy, S('rkgey2', 'GY1.N2'), { dash: true })], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: 'neutral' }] }, M)));
  D('sv-r-cmp', [RK], (el) => {
    const j = store[RK]; el.replaceChildren();
    j.c.forEach((c, i) => { const s = S(RK, c.replace(/^TP\./, '')), p = lastN(s); if (!p) return; const q = prev(s), y = ago(s); const ten = s.filter((x) => +x.x > +p.x - 3652 * 864e5); const av = d3.mean(ten, (x) => x.y);
      const tr = el.insertRow(); const td = (x, cl) => { const z = tr.insertCell(); z.textContent = x; if (cl) z.className = cl; return z; };
      td(j.n[i].replace(/-MA/, '').replace(/^\d\.(\d\.)?\s*/, ''), i ? null : 'am'); td(N(p.y, 1), 'r yl'); tone(td(q ? SG(p.y - q.y, 1) : '—', 'r'), q ? p.y - q.y : null); tone(td(y ? SG(p.y - y.y, 1) : '—', 'r'), y ? p.y - y.y : null); td(N(av, 1), 'r mu'); const z = td(SG(p.y - av, 1), 'r'); z.style.background = heatBg(p.y - av, 10); });
  });
  const iy = (k) => S(IY, 'IYAMA.' + k + '.MA');
  D('sv-r-act', [IY], (el) => LN(el, [ln('Output, next 3 months', C.am, iy('S05'), { width: 2.2 }), ln('Total orders, next 3 months', C.cy, iy('S17'), { width: 1.8 }), ln('Export orders, next 3 months', C.pu, iy('S12'), { width: 1.8 }), ln('Employment, next 3 months', C.gr, iy('S07'), { width: 1.8 }), ln('Investment, next 12 months', C.yl, iy('S23'), { dash: true })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 0, label: '' }] }, M)));
  D('sv-r-prc', [IY], (el) => LN(el, [ln('Selling prices, next 3 months', C.am, iy('S06'), { width: 2.4 }), ln('Domestic selling prices, next 3 months', C.or, iy('S22'), { width: 1.6, dash: true }), ln('Unit costs, last 3 months', C.rd, iy('S24'), { width: 2 }), ln('Unit costs, next 3 months', C.pk, iy('S25'), { width: 1.8 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }, M)));
  const bal = (g, pre) => { const a = S(g, pre + '.S05.A'), c = new Map(S(g, pre + '.S05.C').map((p) => [p.d, p.y])); const b = a.map((p) => isN(c.get(p.d)) ? { x: p.x, d: p.d, y: p.y - c.get(p.d) } : null).filter(Boolean); return b.map((p, i) => i < 5 ? null : { x: p.x, d: p.d, y: d3.mean(b.slice(i - 5, i + 1), (q) => q.y) }).filter(Boolean); };
  D('sv-r-grp', ['cdur2', 'cndu2', 'intm2', 'inve2', 'fobe2'], (el) => LN(el, [['cdur2', 'Durable consumer goods'], ['cndu2', 'Non-durable consumer goods'], ['intm2', 'Intermediate goods'], ['inve2', 'Investment goods'], ['fobe2', 'Food and beverages']].map(([g, l], i) => ln(l, PAL[i], since(bal(g, 'IYA.' + g.toUpperCase()), '2012-01-01'), { width: 1.8 })), Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 0, label: '' }] }, M)));
  D('sv-r-size', ['iyabgs2s', 'iyabgs3s', 'iyabgs4s'], (el) => LN(el, [['iyabgs2s', 'Under 250 employees'], ['iyabgs3s', '250–499 employees'], ['iyabgs4s', '500 and more']].map(([g, l], i) => ln(l, PAL[i], since(bal(g, g.toUpperCase()), '2012-01-01'), { width: 2 })), Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 0, label: '' }] }, M)));
  D('sv-r-tbl', [IY], (el) => {
    const j = store[IY]; el.replaceChildren();
    j.c.forEach((c, i) => { const s = S(IY, c.replace(/^TP\./, '')), p = lastN(s); if (!p) return; const q = prev(s), y = ago(s);
      const tr = el.insertRow(); const td = (x, cl) => { const z = tr.insertCell(); z.textContent = x; if (cl) z.className = cl; return z; };
      td(j.n[i].replace(/^\d+\.\(DENGE\)\s*/, '').replace(/_MA$/, '')); td(N(p.y, 1), 'r yl'); tone(td(q ? SG(p.y - q.y, 1) : '—', 'r'), q ? p.y - q.y : null); tone(td(y ? SG(p.y - y.y, 1) : '—', 'r'), y ? p.y - y.y : null); td(N(d3.min(s, (x) => x.y), 1), 'r mu'); td(N(d3.max(s, (x) => x.y), 1), 'r mu'); });
    const capEl = el.closest('.pn').querySelector('[data-cap]'); if (capEl) capEl.textContent = 'Balance = % up − % down, seasonally adjusted · ' + ML(j.X[j.X.length - 1]) + '.';
  });

  // ---------- GUV ----------
  const CONF = [['ekoguvend', 'EKONGUV.EKGE', 'Economic confidence', C.wh], ['mbgven2', 'TG2.Y01', 'Consumers', C.pk], [RK, 'GY1.N2.MA', 'Real sector', C.am], ['hizsektarnd', 'HIZMSEKTARND.HSGE', 'Services', C.cy], ['parkticendarnd', 'PARKTICENDARND.PTSGE', 'Retail', C.gr], ['insatsekguvarnd', 'INSATSEKGUVARND.ISGE', 'Construction', C.pu], ['fhge', 'FHGE.S01', 'Financial services', C.yl]];
  D('sv-g-all', CONF.slice(0, 6).map((x) => x[0]), (el) => LN(el, CONF.slice(0, 6).map(([g, c, l, col], i) => ln(l, col, since(S(g, c), '2012-01-01'), { width: i ? 1.6 : 2.6 })), Object.assign({ height: 340, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '' }] }, M)));
  D('sv-g-heat', CONF.map((x) => x[0]), (el) => {
    const all = CONF.map(([g, c, l]) => ({ l, s: S(g, c) })); const end = d3.max(all, (r) => r.s.length ? +lastN(r.s).x : 0); const ms = []; for (let k = 11; k >= 0; k--) { const d = new Date(end); d.setUTCMonth(d.getUTCMonth() - k); ms.push(d.toISOString().slice(0, 7)); }
    const t = elm('table', 'tb hm'); const h = t.createTHead().insertRow(); h.appendChild(elm('th', null, 'Index')); ms.forEach((m, i) => h.appendChild(elm('th', 'r', MY(PD(m + '-01'))))); h.appendChild(elm('th', 'r', 'Avg'));
    const b = t.createTBody();
    all.forEach((r) => { const mu = d3.mean(r.s, (p) => p.y), sd = d3.deviation(r.s, (p) => p.y) || 1; const m = new Map(r.s.map((p) => [p.d.slice(0, 7), p.y])); const tr = b.insertRow(); const c0 = tr.insertCell(); c0.textContent = r.l; ms.forEach((k) => { const v = m.get(k); const c = tr.insertCell(); c.className = 'r'; c.textContent = isN(v) ? N(v, 0) : ''; c.title = r.l + ' · ' + k + ' · ' + (isN(v) ? N(v, 1) : '—'); c.style.background = heatBg(isN(v) ? (v - mu) / sd : null, 1.5); }); const ca = tr.insertCell(); ca.className = 'r mu'; ca.textContent = N(mu, 0); });
    const tw = elm('div', 'tw'); tw.appendChild(t); el.replaceChildren(tw);
  });
  D('sv-g-cons', ['mbgven2'], (el) => LN(el, [['TG2.Y01', 'Consumer confidence', C.wh, 2.6], ['TG2.Y03', 'Own finances, next 12m', C.am, 1.6], ['TG2.Y05', 'General economy, next 12m', C.cy, 1.6], ['TG2.Y08', 'Good time for durables', C.pu, 1.6], ['TG2.Y12', 'Likely to save, next 12m', C.gr, 1.4]].map(([c, l, col, w]) => ln(l, col, S('mbgven2', c), { width: w })), Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }, M)));
  D('sv-g-pr', ['hizsektarnd', 'parkticendarnd', 'insatsekguvarnd', IY], (el) => LN(el, [ln('Services', C.cy, S('hizsektarnd', 'HIZMSEKTARND.UCSFB'), { width: 2 }), ln('Retail', C.gr, S('parkticendarnd', 'PARKTICENDARND.UCSFB'), { width: 2 }), ln('Construction', C.pu, S('insatsekguvarnd', 'INSATSEKGUVARND.UCSFB'), { width: 2 }), ln('Manufacturing', C.am, iy('S06').map((p) => ({ x: p.x, d: p.d, y: p.y + 100 })).filter((p) => p.d >= '2011-01-01'), { width: 2 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '' }] }, M)));
  D('sv-g-fin', ['fhge'], (el) => LN(el, [['FHGE.S01', 'Financial services, all', C.yl, 2.4], ['FHGE.S05', 'Financial service activities (64)', C.cy, 1.6], ['FHGE.S09', 'Insurance and pensions (65)', C.pu, 1.6], ['FHGE.S04', 'Demand, next 3 months', C.gr, 1.2]].map(([c, l, col, w]) => ln(l, col, S('fhge', c), { width: w })), Object.assign({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '' }] }, M)));
  D('sv-g-ser', ['hizsektarnd', 'parkticendarnd', 'insatsekguvarnd'], (el) => LN(el, [ln('Services confidence', C.cy, S('hizsektarnd', 'HIZMSEKTARND.HSGE'), { width: 2.2 }), ln('Services demand, next 3m', C.cy, S('hizsektarnd', 'HIZMSEKTARND.UCHTB'), { dash: true }), ln('Retail confidence', C.gr, S('parkticendarnd', 'PARKTICENDARND.PTSGE'), { width: 2.2 }), ln('Retail sales, next 3m', C.gr, S('parkticendarnd', 'PARKTICENDARND.UCIHB'), { dash: true }), ln('Construction confidence', C.pu, S('insatsekguvarnd', 'INSATSEKGUVARND.ISGE'), { width: 2.2 })], Object.assign({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '' }] }, M)));

  // ---------- BKEA ----------
  const bk = (n) => S(BK, 'BKEA.S' + String(n).padStart(3, '0'));
  const fwd = (s) => s.map((p) => { const d = new Date(+p.x); d.setUTCMonth(d.getUTCMonth() + 3); return { x: d, d: d.toISOString().slice(0, 10), y: p.y }; });
  D('sv-b-std', [BK], (el) => LN(el, [ln('Overall, last 3 months', C.am, bk(1), { width: 2.4 }), ln('Expected next 3 months (shifted forward)', C.am, fwd(bk(42)), { dash: true }), ln('SMEs', C.cy, bk(2), { width: 1.4 }), ln('Large firms', C.pu, bk(3), { width: 1.4 })], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1), refs: [{ y: 0, label: '' }] }, Q)));
  D('sv-b-dem', [BK], (el) => LN(el, [ln('Overall, last 3 months', C.gr, bk(24), { width: 2.4 }), ln('Expected next 3 months (shifted forward)', C.gr, fwd(bk(49)), { dash: true }), ln('TL loans', C.cy, bk(29), { width: 1.4 }), ln('FX loans', C.pu, bk(30), { width: 1.4 })], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1), refs: [{ y: 0, label: '' }] }, Q)));
  D('sv-b-why', [BK], (el) => LN(el, [[31, 'Fixed investment', C.am], [32, 'Inventories, working capital', C.cy], [34, 'Debt restructuring', C.rd], [35, 'Internal financing', C.gr], [36, 'Loans from other banks', C.pu]].map(([n, l, col]) => ln(l, col, bk(n), { width: 1.8 })), Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1), refs: [{ y: 0, label: '' }] }, Q)));
  D('sv-b-hh', [BK], (el) => LN(el, [[56, 'Mortgages', C.am], [57, 'Vehicle loans', C.cy], [58, 'Other consumer loans', C.pu]].map(([n, l, col]) => ln(l, col, bk(n), { width: 2 })), Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1), refs: [{ y: 0, label: '' }] }, Q)));
})();
