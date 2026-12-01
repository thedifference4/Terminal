// Page 5 (Real sector statistics, EVDS category 50): production and turnover, capacity use, housing and
// construction, firms' FX position, sector balance sheets 2009–2025 and productivity. Uses the on-demand
// data layer of page 4 (window.F45); data live in data45/bie_<group>.json.
(function () {
  const { D, S, F, col, near, yago, yoy, roll, ann, from, lastN, N, SG, big, ML, QL, MY, QY, LN, STK, ln, C, PAL, tone, heatBg, isN, ok, z, msg, PD, store } = window.F45;
  // codes inside a group share a prefix ("TSANAYMT2021.", "IN.RH2.", "UREN."); panels address series by the rest
  const pre = (g) => { const j = store[g]; if (j.__p != null) return j.__p; const cs = j.c.map((c) => c.replace(/^TP\./, '')); let p = cs[0]; cs.forEach((c) => { while (p && !c.startsWith(p)) p = p.slice(0, -1); }); const k = p.lastIndexOf('.'); j.__p = cs.length > 1 ? (k >= 0 ? p.slice(0, k + 1) : '') : (cs[0].includes('.') ? cs[0].slice(0, cs[0].lastIndexOf('.') + 1) : ''); return j.__p; };
  const V = (g, t, o) => S(g, pre(g) + t, o);
  const FX = (g, fn, fr) => F(g, (q, d) => fn((t) => q(pre(g) + t), d), fr);
  const nameOf = (g, t) => { const j = store[g]; const i = j.I[pre(g) + t]; return i == null ? t : j.n[i]; };
  const M = { tipDate: ML, xFmt: MY }, Q = { tipDate: QL, xFmt: QY, pad: 0.2 };
  const P = (v) => N(v, 0) + '%', P1 = (v) => N(v, 1) + '%';
  const K = (key, label, color) => ({ key, label, color });
  const td = (tr, t, cls) => { const c = tr.insertCell(); c.textContent = t; if (cls) c.className = cls; if (String(t).length > 38) c.title = t; return c; };
  const yo = (s, fr) => from(yoy(s), fr);
  const mm = (s) => s.map((p, i) => i ? { x: p.x, d: p.d, y: (p.y / s[i - 1].y - 1) * 100 } : null).filter(Boolean);
  const r12 = (s) => roll(s, 12);
  const short = (n) => n.replace(/\s*\((?:Sanayi Üretim Endeksi|MA, TA|TA|İstihdam endeksi|Çalışılan saat endeksi|Brüt ücret-maaş endeksi)[^)]*\)\s*/g, '').replace(/\s+-\s*(Toplam|Yurt İçi|Yurt Dışı) Ciro.*$/, '').trim();
  const T15 = '2015-01-01';

  // ---------- KPIs ----------
  const kv = (id, gs, fn) => D(id, gs, (el) => { const r = fn(); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  const ipCA = () => V('tsanaytkvm2021', 'BCD'), ipSA = () => V('tsanaymt2021', 'BCD');
  kv('r-k-ip', ['tsanaytkvm2021'], () => { const p = lastN(yoy(ipCA())); return p && { text: SG(p.y, 1) + '%', tone: p.y }; });
  kv('r-k-ip-c', ['tsanaymt2021'], () => { const s = ipSA(), p = lastN(s), m = lastN(mm(s)), q = s[s.length - 4]; return p && { text: 'industrial production y/y · ' + ML(p.x) + ' · m/m ' + SG(m.y, 1) + '% · 3m ' + SG((p.y / q.y - 1) * 100, 1) + '%', tone: m.y }; });
  kv('r-k-kko', ['kkoisma'], () => { const p = lastN(V('kkoisma', 'MA')); return p && { text: N(p.y, 1) + '%' }; });
  kv('r-k-kko-c', ['kkoisma'], () => { const s = V('kkoisma', 'MA'), p = lastN(s), q = near(s, yago(p.x)); return p && { text: 'capacity use, SA · ' + ML(p.x) + ' · 1y ' + SG(p.y - q.y, 1) + 'pp', tone: p.y - q.y }; });
  kv('r-k-srv', ['huetakvm'], () => { const p = lastN(yoy(V('huetakvm', 'HNXK'))); return p && { text: SG(p.y, 1) + '%', tone: p.y }; });
  kv('r-k-srv-c', ['huemevtkvm'], () => { const s = V('huemevtkvm', 'HNXK'), m = lastN(mm(s)); return m && { text: 'services production y/y · ' + ML(m.x) + ' · m/m ' + SG(m.y, 1) + '%', tone: m.y }; });
  kv('r-k-cns', ['insaaturtkvm'], () => { const p = lastN(yoy(V('insaaturtkvm', 'F'))); return p && { text: SG(p.y, 1) + '%', tone: p.y }; });
  kv('r-k-cns-c', ['insaaturtkvm'], () => { const b = lastN(yoy(V('insaaturtkvm', 'F41'))), c = lastN(yoy(V('insaaturtkvm', 'F42'))); return b && { text: 'construction y/y · buildings ' + SG(b.y, 0) + '% · civil eng. ' + SG(c.y, 0) + '%' }; });
  const el30 = () => { const s = V('elektuketim', 'TKT1'); const p = lastN(s); if (!p) return null; const t = +p.x, a = s.filter((q) => +q.x > t - 30 * 864e5), b = s.filter((q) => +q.x > yago(t) - 30 * 864e5 && +q.x <= yago(t)); if (a.length < 25 || b.length < 25) return null; return { p, g: (d3.mean(a, (q) => q.y) / d3.mean(b, (q) => q.y) - 1) * 100 }; };
  kv('r-k-el', ['elektuketim'], () => { const r = el30(); return r && { text: SG(r.g, 1) + '%', tone: r.g }; });
  kv('r-k-el-c', ['elektuketim'], () => { const s = V('elektuketim', 'URTYB'), g = V('elektuketim', 'URT'); const a = d3.sum(s.slice(-30), (q) => q.y), b = d3.sum(g.slice(-30), (q) => q.y); return b && { text: 'power use, last 30 days y/y · renewables ' + N(a / b * 100, 0) + '% of output' }; });
  const hs = () => r12(V('akonutsat1', 'KTRTOPLAM'));
  kv('r-k-hs', ['akonutsat1'], () => { const p = lastN(hs()); return p && { text: N(p.y / 1e6, 2) + ' mn' }; });
  kv('r-k-hs-c', ['akonutsat1', 'akonutsat2'], () => { const s = hs(), p = lastN(s), q = near(s, yago(p.x)), m = lastN(r12(V('akonutsat2', 'KTRTOPLAM'))); return p && { text: 'house sales, 12m · y/y ' + SG((p.y / q.y - 1) * 100, 0) + '% · mortgage ' + N(m.y / p.y * 100, 0) + '%', tone: p.y - q.y }; });
  const prm = () => r12(V('inyprh2', 'TOPLAM.TOP.D'));
  kv('r-k-prm', ['inyprh2'], () => { const p = lastN(prm()); return p && { text: N(p.y / 1e3, 0) + 'k' }; });
  kv('r-k-prm-c', ['inyprh2', 'inypkl2'], () => { const s = prm(), p = lastN(s), q = near(s, yago(p.x)), k = lastN(r12(V('inypkl2', 'TOPLAM.TOP.D'))); return p && { text: 'dwellings permitted, 12m · y/y ' + SG((p.y / q.y - 1) * 100, 0) + '% · completed ' + N(k.y / 1e3, 0) + 'k', tone: p.y - q.y }; });
  const auto = () => r12(FX('uroto', (q) => ({ v: ['S08', 'S09', 'S10', 'S11', 'S12', 'S13', 'S14'].reduce((a, k) => a + z(q(k)), 0) })).map((r) => ({ x: r.x, d: r.d, y: r.v })));
  kv('r-k-auto', ['uroto'], () => { const p = lastN(auto()); return p && { text: N(p.y / 1e6, 2) + ' mn' }; });
  kv('r-k-auto-c', ['uroto'], () => { const s = auto(), p = lastN(s), q = near(s, yago(p.x)); return p && { text: 'motor vehicles made, 12m · ' + ML(p.x) + ' · y/y ' + SG((p.y / q.y - 1) * 100, 0) + '%', tone: p.y - q.y }; });
  const co = () => FX('ackap2', (q) => isN(q('AC2.TOP.A')) ? { o: q('AC2.TOP.A'), c: z(q('KAP2.TOP.A')) } : null);
  kv('r-k-co', ['ackap2'], () => { const r = co(), o = lastN(r12(col(r, 'o'))), c = lastN(r12(col(r, 'c'))); return o && { text: N(o.y / 1e3, 1) + 'k' }; });
  kv('r-k-co-c', ['ackap2'], () => { const r = co(), o = r12(col(r, 'o')), c = lastN(r12(col(r, 'c'))), p = lastN(o), q = near(o, yago(p.x)); return p && { text: 'companies founded, 12m · y/y ' + SG((p.y / q.y - 1) * 100, 0) + '% · closed ' + N(c.y / 1e3, 1) + 'k', tone: p.y - q.y }; });
  kv('r-k-fx', ['fdvy'], () => { const p = lastN(V('fdvy', 'FDVY37')); return p && { text: (p.y < 0 ? '−$' : '$') + N(Math.abs(p.y) / 1e3, 1) + ' bn', tone: p.y }; });
  kv('r-k-fx-c', ['fdvy'], () => { const p = lastN(V('fdvy', 'FDVY40')), s = V('fdvy', 'FDVY37'), a = lastN(s), q = near(s, yago(a.x)); return p && { text: 'firms’ net FX position · ' + ML(p.x) + ' · short-term ' + SG(p.y / 1e3, 1) + ' · 1y ' + SG((a.y - q.y) / 1e3, 1) }; });
  kv('r-k-to', ['ciroendtea'], () => { const p = lastN(yoy(V('ciroendtea', 'TC.BCFNXK'))); return p && { text: SG(p.y, 0) + '%' }; });
  kv('r-k-to-c', ['ciroendtea'], () => { const a = lastN(yoy(V('ciroendtea', 'YIC.BC'))), b = lastN(yoy(V('ciroendtea', 'YDC.BC'))); return a && { text: 'turnover y/y, nominal · industry home ' + SG(a.y, 0) + '% · abroad ' + SG(b.y, 0) + '%' }; });
  kv('r-k-prd', ['ursaat21'], () => { const p = lastN(yoy(V('ursaat21', 'S01.2021'))); return p && { text: SG(p.y, 1) + '%', tone: p.y }; });
  kv('r-k-prd-c', ['urkisi21', 'ursaat21'], () => { const a = lastN(yoy(V('urkisi21', 'K01.2021'))), b = lastN(V('ursaat21', 'S01.2021')); return a && { text: 'industry output per hour y/y · ' + QL(b.x) + ' · per worker ' + SG(a.y, 1) + '%' }; });

  D('r-story', ['tsanaytkvm2021', 'tsanaymt2021', 'kkoisma', 'huetakvm', 'akonutsat1', 'akonutsat2', 'inyprh2', 'fdvy', 'elektuketim', 'ackap2', 'ursaat21'], (el) => {
    const L = [];
    const ip = lastN(yoy(ipCA())), s = ipSA(), p3 = s[s.length - 1], q3 = s[s.length - 4], k = lastN(V('kkoisma', 'MA'));
    if (ip) L.push(['INDUSTRY', 'Industrial output in ' + ML(ip.x) + ' was ' + (ip.y >= 0 ? 'up ' : 'down ') + N(Math.abs(ip.y), 1) + '% on a year earlier (calendar-adjusted) and ' + SG((p3.y / q3.y - 1) * 100, 1) + '% over three months (seasonally adjusted). Factories ran at ' + N(k.y, 1) + '% of capacity.']);
    const sv = lastN(yoy(V('huetakvm', 'HNXK')));
    if (sv) L.push(['SERVICES', 'Services production is ' + (sv.y >= 0 ? 'up ' : 'down ') + N(Math.abs(sv.y), 1) + '% y/y (' + ML(sv.x) + ').']);
    const h = hs(), hp = lastN(h), hq = near(h, yago(hp.x)), m = lastN(r12(V('akonutsat2', 'KTRTOPLAM'))), pr = lastN(prm());
    if (hp) L.push(['HOUSING', N(hp.y / 1e6, 2) + ' mn homes changed hands in the 12 months to ' + ML(hp.x) + ' (' + SG((hp.y / hq.y - 1) * 100, 0) + '% y/y); only ' + N(m.y / hp.y * 100, 0) + '% with a mortgage. Permits were issued for ' + N(pr.y / 1e3, 0) + 'k new dwellings.']);
    const e = el30(); if (e) L.push(['POWER', 'Electricity use over the last 30 days was ' + SG(e.g, 1) + '% on a year earlier, a real-time read on activity.']);
    const fx = lastN(V('fdvy', 'FDVY37')), st = lastN(V('fdvy', 'FDVY40'));
    if (fx) L.push(['FX', 'Non-financial firms owe $' + N(-fx.y / 1e3, 0) + ' bn more in foreign currency than they hold, but their short-term position is ' + (st.y >= 0 ? 'positive ($' + N(st.y / 1e3, 1) + ' bn)' : 'negative') + ': the gap is long-term debt.']);
    const o = r12(col(co(), 'o')), op = lastN(o), c = lastN(r12(col(co(), 'c')));
    if (op) L.push(['FIRMS', N(op.y / 1e3, 1) + 'k companies were founded and ' + N(c.y / 1e3, 1) + 'k closed over the last 12 months.']);
    const pd = lastN(yoy(V('ursaat21', 'S01.2021')));
    if (pd) L.push(['PRODUCTIVITY', 'Output per hour worked in industry is ' + (pd.y >= 0 ? 'up ' : 'down ') + N(Math.abs(pd.y), 1) + '% y/y (' + QL(pd.x) + ').']);
    el.replaceChildren(...L.map(([h2, t]) => { const p = document.createElement('p'); p.className = 'story'; const b = document.createElement('b'); b.textContent = h2; p.append(b, ' ' + t); return p; }));
  });

  // ---------- FXP · firms' FX assets and liabilities ----------
  const bn = (k) => (q) => z(q(k)) / 1e3;
  D('r-x-pos', ['fdvy'], (el) => LN(el, [ln('Liabilities', C.rd, V('fdvy', 'FDVY12', { k: 1e-3 }), { width: 2.5 }), ln('Assets', C.gr, V('fdvy', 'FDVY01', { k: 1e-3 }), { width: 2.5 }), ln('Net position', C.am, V('fdvy', 'FDVY37', { k: 1e-3 }), { width: 2.5 }), ln('Short-term net position', C.cy, V('fdvy', 'FDVY40', { k: 1e-3 }), { dash: true })], { yFmt: (v) => (v < 0 ? '−$' : '$') + N(Math.abs(v), 0), tipFmt: (v) => SG(v, 1) + ' $ bn', refs: [{ y: 0, label: '' }], height: 300 }));
  D('r-x-liab', ['fdvy'], (el) => STK(el, FX('fdvy', (q) => isN(q('FDVY12')) ? { b: bn('FDVY16')(q) + bn('FDVY19')(q), n: bn('FDVY22')(q) + bn('FDVY26')(q), f: bn('FDVY27')(q), m: bn('FDVY32')(q), dv: bn('FDVY50')(q), a: bn('FDVY01')(q) } : null, T15),
    [K('b', 'Loans from Turkish banks', C.am), K('n', 'Leasing, factoring, finance cos.', C.yl), K('f', 'Loans from abroad', C.rd), K('m', 'Import payables', C.pu), K('dv', 'Derivatives', C.gy)], Object.assign({ line: 'a', lineLabel: 'FX assets', yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 300 }, M)));
  D('r-x-ast', ['fdvy'], (el) => STK(el, FX('fdvy', (q) => isN(q('FDVY01')) ? { dh: bn('FDVY03')(q), da: bn('FDVY04')(q), s: bn('FDVY05')(q), r: bn('FDVY10')(q), i: bn('FDVY11')(q), dv: bn('FDVY47')(q) } : null, T15),
    [K('dh', 'Deposits at Turkish banks', C.cy), K('da', 'Deposits abroad', C.bl), K('r', 'Export receivables', C.gr), K('i', 'Direct investment abroad', C.pu), K('s', 'Securities', C.yl), K('dv', 'Derivatives', C.gy)], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 300 }, M)));
  D('r-x-st', ['fdvy'], (el) => LN(el, [ln('Short-term FX assets', C.gr, V('fdvy', 'FDVY38', { k: 1e-3, from: '2008-01-01' }), { width: 2.5 }), ln('Short-term FX liabilities', C.rd, V('fdvy', 'FDVY39', { k: 1e-3, from: '2008-01-01' }), { width: 2.5 }), ln('Net', C.am, V('fdvy', 'FDVY40', { k: 1e-3, from: '2008-01-01' }))], { yFmt: (v) => (v < 0 ? '−$' : '$') + N(Math.abs(v), 0), tipFmt: (v) => SG(v, 1) + ' $ bn', refs: [{ y: 0, label: '' }], height: 280 }));
  D('r-x-ext', ['fdvy'], (el) => STK(el, FX('fdvy', (q) => isN(q('FDVY27')) ? { s: bn('FDVY28')(q), l1: bn('FDVY30')(q), l2: bn('FDVY31')(q) } : null, T15),
    [K('s', 'Short-term loans', C.rd), K('l1', 'Long-term, due within a year', C.am), K('l2', 'Long-term, due later', C.cy)], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', height: 280 }, M)));
  D('r-x-chg', ['fdvy'], (el) => { const a = V('fdvy', 'FDVY01'), l = V('fdvy', 'FDVY12'), n = V('fdvy', 'FDVY37');
    const r = n.map((p) => { const q = near(n, yago(p.x)), aa = a.find((x) => x.d === p.d), a0 = q && a.find((x) => x.d === q.d), ll = l.find((x) => x.d === p.d), l0 = q && l.find((x) => x.d === q.d); return q && aa && a0 && ll && l0 ? { x: p.x, d: p.d, da: (aa.y - a0.y) / 1e3, dl: -(ll.y - l0.y) / 1e3, n: (p.y - q.y) / 1e3 } : null; }).filter(Boolean);
    STK(el, from(r, T15), [K('da', 'Change in FX assets', C.gr), K('dl', 'Change in FX liabilities (− = more debt)', C.rd)], Object.assign({ line: 'n', lineLabel: 'Change in net position', yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1) + ' $ bn', height: 280 }, M)); });

  // ---------- KKO · capacity utilisation ----------
  D('r-u-lvl', ['kko2', 'kkoisma'], (el) => { const s = V('kkoisma', 'MA'); const avg = d3.mean(s, (p) => p.y);
    LN(el, [ln('Seasonally adjusted', C.am, s, { width: 2.5 }), ln('Unadjusted', C.gy, V('kko2', 'TOP'), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: avg, label: 'average since 2007: ' + N(avg, 1) + '%' }], height: 280 }); });
  D('r-u-grp', ['kko2'], (el) => LN(el, [['INTM', 'Intermediate goods', C.cy], ['INVE', 'Investment goods', C.am], ['CDUR', 'Durable consumer goods', C.pk], ['CNDU', 'Non-durable consumer goods', C.gr], ['FOBE', 'Food & beverages', C.yl]].map(([k, l, c]) => ln(l, c, V('kko2', k, { from: T15 }))), { yFmt: P, tipFmt: P1, height: 280 }));
  const KD = () => { const j = store.kko2; return j.c.map((c) => c.replace(/^TP\./, '')).filter((c) => /IS\.\d\d$/.test(c)).map((c) => c.slice(pre('kko2').length)); };
  D('r-u-tbl', ['kko2'], (tb) => {
    const rows = KD().map((k) => { const s = V('kko2', k), p = lastN(s); if (!p) return null; const q = near(s, yago(p.x)), w = s.filter((x) => +x.x > yago(p.x, 5)), a = d3.mean(w, (x) => x.y); return { k, n: nameOf('kko2', k).replace(/^\d+_/, ''), v: p.y, q: q && q.y, a, g: p.y - a, d: p.d }; }).filter(Boolean).sort((a, b) => b.v - a.v);
    tb.replaceChildren();
    rows.forEach((r) => { const tr = tb.insertRow(); const c0 = td(tr, r.k + ' ' + r.n, 'mu'); c0.dataset.open = 'kko2:' + pre('kko2') + r.k;
      const cb = tr.insertCell(); cb.innerHTML = '<div class="hb"><i style="width:' + Math.max(0, Math.min(100, r.v)).toFixed(1) + '%"></i></div>'; td(tr, N(r.v, 1) + '%', 'r yl');
      tone(td(tr, isN(r.q) ? SG(r.v - r.q, 1) : '—', 'r'), isN(r.q) ? r.v - r.q : null); td(tr, N(r.a, 1) + '%', 'r mu'); const g = td(tr, SG(r.g, 1), 'r'); g.style.background = heatBg(r.g, 10); });
  });
  D('r-u-br', ['kko2'], (el) => {
    const ks = KD(), ss = ks.map((k) => V('kko2', k));
    const dates = ss[0].map((p) => p.d).filter((d) => d >= '2012-01-01');
    const v = dates.map((d) => { let up = 0, n = 0; ss.forEach((s) => { const i = s.findIndex((p) => p.d === d); if (i < 60) return; const a = d3.mean(s.slice(i - 60, i), (p) => p.y); n++; if (s[i].y > a) up++; }); return n ? { x: PD(d), y: up / n * 100 } : null; }).filter(Boolean);
    LN(el, [ln('Share of manufacturing branches running above their own 5-year average', C.am, v, { width: 2.5 })], { yFmt: P, tipFmt: P, refs: [{ y: 50, label: '50%' }], height: 260 });
  });

  // ---------- HOUS · housing and construction ----------
  D('r-h-sal', ['akonutsat3', 'akonutsat4', 'akonutsat1'], (el) => { const a = new Map(V('akonutsat3', 'KTRTOPLAM').map((p) => [p.d, p.y])), sa = new Map(V('akonutsat1', 'KMA').map((p) => [p.d, p.y]));
    STK(el, V('akonutsat4', 'KTRTOPLAM').map((p) => ({ x: p.x, d: p.d, f: (a.get(p.d) || 0) / 1e3, s: p.y / 1e3, sa: sa.has(p.d) ? sa.get(p.d) / 1e3 : null })), [K('f', 'First-hand (new) homes', C.am), K('s', 'Second-hand homes', C.cy)],
      Object.assign({ line: 'sa', lineLabel: 'Total, seasonally adjusted', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + 'k', height: 300 }, M)); });
  D('r-h-mort', ['akonutsat1', 'akonutsat2', 'akonutsat3'], (el) => { const t = r12(V('akonutsat1', 'KTRTOPLAM')), m = new Map(r12(V('akonutsat2', 'KTRTOPLAM')).map((p) => [p.d, p.y])), f = new Map(r12(V('akonutsat3', 'KTRTOPLAM')).map((p) => [p.d, p.y]));
    LN(el, [ln('Mortgage share, 12m', C.am, t.map((p) => ({ x: p.x, y: m.get(p.d) / p.y * 100 })), { width: 2.5 }), ln('First-hand share, 12m', C.cy, t.map((p) => ({ x: p.x, y: f.get(p.d) / p.y * 100 })), { width: 2.5 }), ln('Sales, 12m, % y/y', C.gy, yoy(t), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }], height: 300 }); });
  D('r-h-prov', ['akonutsat1', 'akonutsat2', 'akonutsat3'], (tb) => {
    const j = store.akonutsat1, pr = pre('akonutsat1');
    const ks = j.c.map((c) => c.replace(/^TP\./, '').slice(pr.length)).filter((k) => /^KTR[0-9A-C]\d\d$/.test(k));
    const sum12 = (g, k) => { const s = V(g, k), L = s.length; return L >= 24 ? [d3.sum(s.slice(L - 12), (p) => p.y), d3.sum(s.slice(L - 24, L - 12), (p) => p.y), s[L - 1].d] : null; };
    const T = sum12('akonutsat1', 'KTRTOPLAM');
    const rows = ks.map((k) => { const a = sum12('akonutsat1', k), m = sum12('akonutsat2', k), f = sum12('akonutsat3', k); return a ? { k, n: nameOf('akonutsat1', k).split('_')[0], v: a[0], g: (a[0] / a[1] - 1) * 100, m: m ? m[0] / a[0] * 100 : null, f: f ? f[0] / a[0] * 100 : null } : null; }).filter(Boolean).sort((a, b) => b.v - a.v);
    const tg = (T[0] / T[1] - 1) * 100, mx = rows[0].v;
    tb.replaceChildren(); const tw = tb.closest('.tw'); if (tw) { tw.style.maxHeight = '560px'; tw.style.overflow = 'auto'; }
    const add = (r, tot) => { const tr = tb.insertRow(); const c0 = td(tr, r.n, tot ? 'hi' : 'mu'); c0.dataset.open = 'akonutsat1:' + pr + r.k;
      td(tr, N(r.v, 0), 'r' + (tot ? ' yl' : '')); td(tr, N(r.v / T[0] * 100, 1) + '%', 'r'); const cb = tr.insertCell(); if (!tot) cb.innerHTML = '<div class="hb"><i style="width:' + (r.v / mx * 100).toFixed(1) + '%"></i></div>';
      const g = td(tr, SG(r.g, 0) + '%', 'r'); if (!tot) g.style.background = heatBg(r.g - tg, 25); td(tr, isN(r.m) ? N(r.m, 0) + '%' : '—', 'r'); td(tr, isN(r.f) ? N(r.f, 0) + '%' : '—', 'r'); };
    const tm = sum12('akonutsat2', 'KTRTOPLAM'), tf = sum12('akonutsat3', 'KTRTOPLAM');
    add({ k: 'KTRTOPLAM', n: 'Türkiye · 12 months to ' + ML(T[2]), v: T[0], g: tg, m: tm[0] / T[0] * 100, f: tf[0] / T[0] * 100 }, true);
    rows.forEach((r) => add(r));
  });
  D('r-h-com', ['akonutsat1', 'akonutsat2'], (el) => LN(el, [ln('Commercial property sales, 12m (thousand)', C.pu, r12(V('akonutsat1', 'TRTOPLAM')).map((p) => ({ x: p.x, y: p.y / 1e3 })), { width: 2.5 }), ln('… with a mortgage', C.am, r12(V('akonutsat2', 'TRTOPLAM')).map((p) => ({ x: p.x, y: p.y / 1e3 })), { dash: true })], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + 'k', height: 280 }));
  D('r-h-prm', ['inyprh2', 'inypkl2'], (el) => LN(el, [ln('Building permits (planned)', C.am, r12(V('inyprh2', 'TOPLAM.TOP.D')).map((p) => ({ x: p.x, y: p.y / 1e3 })), { width: 2.5 }), ln('Occupancy permits (completed)', C.cy, r12(V('inypkl2', 'TOPLAM.TOP.D')).map((p) => ({ x: p.x, y: p.y / 1e3 })), { width: 2.5 })], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + 'k dwellings', height: 300 }));
  const BT = [['APT', 'Apartment blocks', C.am], ['EV', 'Single-family houses', C.yl], ['HALK', 'Communal residences', C.br], ['OFIS', 'Offices', C.cy], ['TOPTAN', 'Shops & retail', C.bl], ['SANAYI', 'Industrial & warehouses', C.gr], ['OTEL', 'Hotels', C.pk], ['KAMU', 'Education, health, culture', C.pu], ['TRAFIK', 'Transport & communication', C.te], ['DIGER', 'Other non-residential', C.gy]];
  const typ = (g) => (el) => { const ss = BT.map(([t]) => r12(V(g, t + '.TOP.B'))); const m = ss.map((s) => new Map(s.map((p) => [p.d, p.y])));
    STK(el, from(ss[0].map((p) => Object.assign({ x: p.x, d: p.d }, Object.fromEntries(BT.map(([t], i) => [t, (m[i].get(p.d) || 0) / 1e6])))), '2011-01-01'), BT.map(([t, l, c]) => K(t, l, c)), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' mn m²', height: 300 }, M)); };
  D('r-h-typ', ['inyprh2'], typ('inyprh2'));
  D('r-h-own', ['inyprh2'], (el) => { const o = [['OZE', 'Private', C.am], ['DEV', 'Public', C.cy], ['KOP', 'Building cooperatives', C.gr]]; const ss = o.map(([k]) => new Map(r12(V('inyprh2', 'TOPLAM.' + k + '.D')).map((p) => [p.d, p.y / 1e3])));
    STK(el, from(r12(V('inyprh2', 'TOPLAM.TOP.D')).map((p) => Object.assign({ x: p.x, d: p.d }, Object.fromEntries(o.map(([k], i) => [k, ss[i].get(p.d) || 0])))), '2011-01-01'), o.map(([k, l, c]) => K(k, l, c)), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + 'k dwellings', height: 280 }, M)); });

  // ---------- ACT · production, turnover and other activity data ----------
  D('r-a-ip', ['tsanaymt2021'], (el) => LN(el, [ln('Total industry', C.wh, V('tsanaymt2021', 'BCD', { from: T15 }), { width: 2.5 }), ln('Manufacturing', C.am, V('tsanaymt2021', 'C', { from: T15 })), ln('Mining', C.br, V('tsanaymt2021', 'B', { from: T15 })), ln('Electricity & gas', C.cy, V('tsanaymt2021', 'D', { from: T15 }))], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), height: 280 }));
  D('r-a-ipy', ['tsanaytkvm2021', 'tsanaymt2021'], (el) => { const s = ipSA(); const q3 = s.map((p, i) => i < 3 ? null : { x: p.x, d: p.d, y: (Math.pow(p.y / s[i - 3].y, 4) - 1) * 100 }).filter(Boolean);
    LN(el, [ln('% y/y, calendar-adjusted', C.am, yo(ipCA(), T15), { width: 2.5 }), ln('3-month change, annualised (SA)', C.cy, from(q3, T15), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }], height: 280 }); });
  D('r-a-mig', ['tsanaymt2021'], (el) => LN(el, [['MIGCAG', 'Capital goods', C.am], ['MIGING', 'Intermediate goods', C.cy], ['MIGDCOG', 'Durable consumer goods', C.pk], ['MIGNDCOG', 'Non-durable consumer goods', C.gr], ['MIGNRGXE', 'Energy', C.yl]].map(([k, l, c]) => ln(l, c, V('tsanaymt2021', k, { from: '2019-01-01' }))), { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), height: 280 }));
  D('r-a-tech', ['tsanaymt2021'], (el) => LN(el, [['CHTC', 'High technology', C.pu], ['CHTCM', 'Medium-high technology', C.cy], ['CLTCM', 'Medium-low technology', C.am], ['CLTC', 'Low technology', C.gy]].map(([k, l, c]) => ln(l, c, V('tsanaymt2021', k, { from: '2019-01-01' }), { width: k === 'CHTC' ? 2.5 : 2 })), { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), height: 280 }));
  D('r-a-heat', ['tsanaytkvm2021'], (tb) => {
    const j = store.tsanaytkvm2021, pr = pre('tsanaytkvm2021');
    const ks = ['BCD', 'C'].concat(j.c.map((c) => c.replace(/^TP\./, '').slice(pr.length)).filter((k) => /^C\d\d$/.test(k)));
    const tot = V('tsanaytkvm2021', 'BCD'); const dates = tot.slice(-12).map((p) => p.d);
    const head = tb.closest('table').tHead; head.replaceChildren(); const h = head.insertRow(); const th = (t, c) => { const e = document.createElement('th'); e.textContent = t; if (c) e.className = c; h.appendChild(e); };
    th('Branch (% y/y, calendar-adjusted)'); dates.forEach((d) => th(MY(PD(d)), 'r'));
    tb.replaceChildren();
    ks.forEach((k) => { const s = yoy(V('tsanaytkvm2021', k)); const m = new Map(s.map((p) => [p.d, p.y])); const tr = tb.insertRow(); const c0 = td(tr, (/^C\d\d$/.test(k) ? k.slice(1) + ' ' : '') + short(nameOf('tsanaytkvm2021', k)).replace(/ \(Sanayi.*$/, ''), /^C\d\d$/.test(k) ? 'mu' : 'hi'); c0.dataset.open = 'tsanaytkvm2021:' + pr + k;
      dates.forEach((d) => { const v = m.get(d); const c = td(tr, isN(v) ? SG(v, 0) : '—', 'r'); if (isN(v)) c.style.background = heatBg(v, 20); }); });
  });
  D('r-a-srv', ['huemevtkvm'], (el) => LN(el, [['HNXK', 'All business services', C.wh], ['H', 'Transport & storage', C.cy], ['I', 'Accommodation & food', C.pk], ['J', 'Information & communication', C.pu], ['L', 'Real estate', C.yl], ['M', 'Professional & technical', C.am], ['N', 'Administrative & support', C.gr]].map(([k, l, c]) => ln(l, c, V('huemevtkvm', k, { from: '2019-01-01' }), { width: k === 'HNXK' ? 2.5 : 1.5 })), { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), height: 300 }));
  D('r-a-cns', ['insaaturmevtk'], (el) => LN(el, [['F', 'Construction', C.wh], ['F41', 'Buildings', C.am], ['F42', 'Civil engineering', C.cy], ['F43', 'Specialised work', C.gr]].map(([k, l, c]) => ln(l, c, V('insaaturmevtk', k), { width: k === 'F' ? 2.5 : 2 })), { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), height: 280 }));
  D('r-a-to', ['ciroendtea'], (el) => LN(el, [ln('Industry, construction, trade & services', C.wh, yo(V('ciroendtea', 'TC.BCFNXK'), '2017-01-01'), { width: 2.5 }), ln('Industry: home market', C.am, yo(V('ciroendtea', 'YIC.BC'), '2017-01-01')), ln('Industry: exports', C.cy, yo(V('ciroendtea', 'YDC.BC'), '2017-01-01')), ln('Trade', C.pk, yo(V('ciroendtea', 'TC.G'), '2017-01-01'), { dash: true }), ln('Services', C.gr, yo(V('ciroendtea', 'TC.HNXK'), '2017-01-01'), { dash: true })], { yFmt: P, tipFmt: P1, refs: [{ y: 0, label: '' }], height: 280 }));
  D('r-a-auto', ['uroto'], (el) => { const g = (ks) => (q) => ks.reduce((a, k) => a + z(q(k)), 0); const r = FX('uroto', (q) => isN(q('S08')) ? { c: g(['S08'])(q), l: g(['S11'])(q), b: g(['S12', 'S13', 'S14'])(q), t: g(['S09', 'S10'])(q), tr: g(['S31'])(q) } : null);
    const ks = ['c', 'l', 'b', 't', 'tr']; const rs = r.map((x, i) => i < 11 ? null : Object.assign({ x: x.x, d: x.d }, Object.fromEntries(ks.map((k) => [k, d3.sum(r.slice(i - 11, i + 1), (q) => q[k]) / 1e3])))).filter(Boolean);
    STK(el, from(rs, '2008-01-01'), [K('c', 'Cars', C.am), K('l', 'Light trucks (vans)', C.cy), K('b', 'Buses & minibuses', C.pu), K('t', 'Trucks & tractor-trailers', C.gr), K('tr', 'Farm tractors', C.yl)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + 'k', height: 280, pad: 0.05 }, M)); });
  D('r-a-el', ['elektuketim'], (el) => {
    const s = V('elektuketim', 'TKT1'); const ma = s.map((p, i) => i < 6 ? null : { x: p.x, d: p.d, y: d3.mean(s.slice(i - 6, i + 1), (q) => q.y) / 1e3 }).filter(Boolean);
    const p = lastN(ma); if (!p) return msg(el, 'No data.'); const t0 = +p.x - 365 * 864e5;
    const shift = (n) => ma.filter((q) => +q.x > yago(t0, n) && +q.x <= yago(+p.x, n)).map((q) => { const x = new Date(+q.x); x.setUTCFullYear(x.getUTCFullYear() + n); return { x, y: q.y }; });
    LN(el, [ln('Last 12 months', C.am, ma.filter((q) => +q.x > t0), { width: 2.5 }), ln('A year earlier', C.cy, shift(1)), ln('Two years earlier', C.gy, shift(2), { dash: true })], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' GWh/day', height: 280, continuous: true });
  });
  D('r-a-ren', ['elektuketim'], (el) => { const g = V('elektuketim', 'URT'), r = new Map(V('elektuketim', 'URTYB').map((p) => [p.d, p.y]));
    const v = g.map((p, i) => i < 29 ? null : { x: p.x, y: d3.sum(g.slice(i - 29, i + 1), (q) => z(r.get(q.d))) / d3.sum(g.slice(i - 29, i + 1), (q) => q.y) * 100 }).filter(Boolean);
    LN(el, [ln('Renewable share of electricity generation, 30-day', C.gr, v, { width: 2 })], { yFmt: P, tipFmt: P1, height: 260 }); });
  D('r-a-co', ['ackap2'], (el) => { const r = FX('ackap2', (q) => isN(q('AC2.TOP.A')) ? { o: q('AC2.TOP.A'), c: z(q('KAP2.TOP.A')), l: z(q('AC2.LTD.A')), a: z(q('AC2.ANO.A')), k: z(q('AC2.KOP.A')) } : null); const k12 = (k) => r12(col(r, k)).map((p) => ({ x: p.x, y: p.y / 1e3 }));
    LN(el, [ln('Founded', C.gr, k12('o'), { width: 2.5 }), ln('Closed', C.rd, k12('c'), { width: 2.5 }), ln('… limited companies founded', C.cy, k12('l'), { dash: true }), ln('… joint-stock companies founded', C.am, k12('a'), { dash: true })], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + 'k (12m)', height: 280 }); });

  // ---------- PRDV · productivity and labour input (quarterly) ----------
  D('r-p-ind', ['ursaat21', 'urkisi21'], (el) => LN(el, [ln('Industry: output per hour', C.am, V('ursaat21', 'S01.2021'), { width: 2.5 }), ln('Industry: output per worker', C.am, V('urkisi21', 'K01.2021'), { dash: true }), ln('Manufacturing: per hour', C.cy, V('ursaat21', 'S03.2021'), { width: 2.5 }), ln('Manufacturing: per worker', C.cy, V('urkisi21', 'K03.2021'), { dash: true })], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), height: 280 }));
  D('r-p-tbl', ['ursaat21', 'urkisi21'], (tb) => { const j = store.ursaat21; tb.replaceChildren();
    j.c.forEach((c, i) => { const ks = c.replace(/^TP\./, '').slice(pre('ursaat21').length), kk = ks.replace(/^S/, 'K'); const a = V('ursaat21', ks), b = V('urkisi21', kk), p = lastN(a); if (!p) return; const ya = lastN(yoy(a)), yb = lastN(yoy(b)), y5 = near(a, yago(p.x, 5));
      const tr = tb.insertRow(); const top = i < 9; const c0 = td(tr, j.n[i], top ? 'hi' : 'mu'); c0.dataset.open = 'ursaat21:' + c; td(tr, N(p.y, 1), 'r');
      [ya && ya.y, yb && yb.y, y5 ? (Math.pow(p.y / y5.y, 1 / 5) - 1) * 100 : null].forEach((v, k) => { const x = td(tr, isN(v) ? SG(v, 1) + '%' : '—', 'r'); if (isN(v)) x.style.background = heatBg(v, k === 2 ? 5 : 10); }); });
    const cap = tb.closest('.bd') && tb.closest('.bd').querySelector('[data-cap]'); const p = lastN(V('ursaat21', 'S01.2021')); if (cap && p) cap.textContent = 'Index 2021 = 100, ' + QL(p.x) + '. Last column: average annual change over five years.'; });
  const LI = [['BN', 'Business economy', C.wh], ['BE', 'Industry (excl. construction)', C.am], ['F', 'Construction', C.cy], ['G', 'Trade', C.pk], ['HNXK', 'Business services', C.gr]];
  D('r-p-lab', ['isgucgrdmtea'], (el) => LN(el, LI.map(([k, l, c]) => ln(l, c, V('isgucgrdmtea', 'IST.' + k), { width: k === 'BN' ? 2.5 : 2 })).concat([ln('Hours worked, business economy', C.wh, V('isgucgrdmtea', 'CSAAT.BN'), { dash: true })]), { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), height: 280 }));
  D('r-p-wage', ['isgucgrdtea'], (el) => LN(el, LI.map(([k, l, c]) => ln(l, c, yo(V('isgucgrdtea', 'BRTUC.' + k), '2012-01-01'), { width: k === 'BN' ? 2.5 : 1.5 })), { yFmt: P, tipFmt: P1, height: 280 }));
  D('r-p-emp', ['isgucgrdtea'], (tb) => {
    const j = store.isgucgrdtea, pr = pre('isgucgrdtea');
    const ks = j.c.map((c) => c.replace(/^TP\./, '').slice(pr.length)).filter((k) => /^IST\.([A-Z]{1,2}|HNXK|MSTS)$/.test(k));
    const dates = V('isgucgrdtea', 'IST.BN').slice(-8).map((p) => p.d);
    const head = tb.closest('table').tHead; head.replaceChildren(); const h = head.insertRow(); const th = (t, c) => { const e = document.createElement('th'); e.textContent = t; if (c) e.className = c; h.appendChild(e); };
    th('Sector · employment, % y/y'); dates.forEach((d) => th(QY(PD(d)), 'r')); th('Wages y/y', 'r');
    tb.replaceChildren();
    ks.forEach((k) => { const m = new Map(yoy(V('isgucgrdtea', k)).map((p) => [p.d, p.y])); const tr = tb.insertRow(); const c0 = td(tr, short(nameOf('isgucgrdtea', k)), ['IST.BN', 'IST.BE', 'IST.GN'].includes(k) ? 'hi' : 'mu'); c0.dataset.open = 'isgucgrdtea:' + pr + k;
      dates.forEach((d) => { const v = m.get(d); const c = td(tr, isN(v) ? SG(v, 1) : '—', 'r'); if (isN(v)) c.style.background = heatBg(v, 8); });
      const w = lastN(yoy(V('isgucgrdtea', k.replace('IST.', 'BRTUC.')))); td(tr, w ? SG(w.y, 0) + '%' : '—', 'r mu'); });
  });

  // ---------- BS09 / BS25 · sector balance sheets (annual, NACE) ----------
  const BS = {
    BS09: { b: 'sekbil', r: { cur: 'sekbila01a', acid: 'sekbila02a', cash: 'sekbila03a', debt: 'sekbilb01a', eq: 'sekbilb02a', stbank: 'sekbilb13a', bank: 'sekbilb14a', ca: 'sekbilb15a', tang: 'sekbilb16a', rec: 'sekbilc02a', wc: 'sekbilc03a', roa: 'sekbild01d', opm: 'sekbild02a', gm: 'sekbild02b', nm: 'sekbild02c', opx: 'sekbild02e', fin: 'sekbild02f' }, k: { tpn: 'sekbiltpn', ypn: 'sekbilypn', tpgn: 'sekbiltpgn', ypgn: 'sekbilypgn', tga: 'sekbiltga' } },
    BS25: { b: 'sekbila', r: { cur: 'sekbilaa01a', acid: 'sekbilaa02a', cash: 'sekbilaa03a', debt: 'sekbilab01a', eq: 'sekbilab02a', stbank: 'sekbilab13a', bank: 'sekbilab14a', ca: 'sekbilab15a', tang: 'sekbilab16a', rec: 'sekbilac02a', wc: 'sekbilac03a', pay: 'sekbilay01a', roa: 'sekbilad01d', opm: 'sekbilad02a', gm: 'sekbilad02b', nm: 'sekbilad02c', opx: 'sekbilad02e', fin: 'sekbilad02f' }, k: { tpn: 'sekbilatpn', ypn: 'sekbilaypn', tpgn: 'sekbilatpgn', ypgn: 'sekbilaypgn', tga: 'sekbilatga' } }
  };
  const ITEMS = [['Balance sheet (₺ bn)'], ['1122', 'Total assets'], ['1001', 'Current assets'], ['1057', 'Fixed assets'], ['3001', 'Short-term liabilities'], ['3051', 'Long-term liabilities'], ['3086', 'Equity'],
    ['Income statement (₺ bn)'], ['5001', 'Gross sales'], ['5009', 'Net sales'], ['5010', 'Cost of sales'], ['5015', 'Gross profit'], ['5016', 'Operating expenses'], ['5020', 'Operating profit'], ['5039', 'Financing expenses'], ['5051', 'Tax and legal provisions'], ['5050', 'Net profit']];
  const RAT = [['Ratios'], ['cur', 'Current ratio (%)'], ['acid', 'Acid-test ratio (%)'], ['cash', 'Cash ratio (%)'], ['debt', 'Liabilities ÷ assets (%)'], ['eq', 'Equity ÷ assets (%)'], ['bank', 'Bank loans ÷ liabilities (%)'], ['stbank', 'ST bank loans ÷ ST liabilities (%)'], ['ca', 'Current assets ÷ assets (%)'], ['tang', 'Tangible fixed assets ÷ assets (%)'], ['rec', 'Receivables turnover (times)'], ['wc', 'Working-capital / current-asset turnover (times)'], ['pay', 'Payables turnover (times)'], ['gm', 'Gross margin (%)'], ['opm', 'Operating margin (%)'], ['nm', 'Net margin (%)'], ['opx', 'Operating expenses ÷ sales (%)'], ['fin', 'Financing (interest) expenses ÷ sales (%)'], ['roa', 'Return on assets (%)'],
    ['Bank credit (sector risk, ₺ bn)'], ['tpn', 'Cash loans in TL'], ['ypn', 'Cash loans in FX'], ['tga', 'Non-performing loans'], ['tpgn', 'Non-cash loans in TL'], ['ypgn', 'Non-cash loans in FX']];
  const gOf = (cfg, k) => cfg.r[k] || cfg.k[k] || (/^\d{4}$/.test(k) ? cfg.b + k : null);
  const bsGroups = (cfg) => ITEMS.concat(RAT).map((r) => r.length > 1 && gOf(cfg, r[0])).filter(Boolean).filter((g) => window.F45.G45.some((x) => x[0] === 'bie_' + g));
  const val = (g, sec, d) => { const j = store[g]; if (!j) return null; const i = j.I[pre(g) + sec]; if (i == null) return null; const t = j.d.indexOf(d); return t < 0 ? null : j.v[i][t]; };
  const SECT = (g) => { const j = store[g], p = pre(g); return j.c.map((c, i) => ({ k: c.replace(/^TP\./, '').slice(p.length), n: j.n[i] })).filter((s) => s.k !== 'GENEL'); };
  const lastD = (g) => { const j = store[g]; return j.d[j.d.length - 1]; };
  Object.entries(BS).forEach(([fn, cfg]) => {
    const id = fn.toLowerCase();
    // economy-wide trends
    D('r-' + id + '-gen', [cfg.r.eq, cfg.r.bank, cfg.r.opm, cfg.r.nm, cfg.r.fin, cfg.r.roa], (el) => LN(el, [['eq', 'Equity ÷ assets', C.gr], ['bank', 'Bank loans ÷ liabilities', C.cy], ['opm', 'Operating margin', C.am], ['nm', 'Net margin', C.yl], ['fin', 'Financing expenses ÷ sales', C.rd], ['roa', 'Return on assets', C.pu]].map(([k, l, c]) => ln(l, c, V(cfg.r[k], 'GENEL'), { width: 2.5, dots: fn === 'BS25' })), { yFmt: P, tipFmt: P1, height: 280, continuous: false }));
    D('r-' + id + '-risk', [cfg.k.tpn, cfg.k.ypn, cfg.k.tpgn, cfg.k.ypgn, cfg.k.tga], (el) => { const yrs = store[cfg.k.tpn].d;
      STK(el, yrs.map((d) => ({ x: PD(d), d, tpn: z(val(cfg.k.tpn, 'GENEL', d)) / 1e9, ypn: z(val(cfg.k.ypn, 'GENEL', d)) / 1e9, tpgn: z(val(cfg.k.tpgn, 'GENEL', d)) / 1e9, ypgn: z(val(cfg.k.ypgn, 'GENEL', d)) / 1e9, tga: z(val(cfg.k.tga, 'GENEL', d)) / 1e9 })),
        [K('tpn', 'Cash loans, TL', C.am), K('ypn', 'Cash loans, FX', C.cy), K('tga', 'Non-performing', C.rd), K('tpgn', 'Guarantees etc., TL', C.yl), K('ypgn', 'Guarantees etc., FX', C.bl)], { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280, tipDate: (x) => String(x.getUTCFullYear()), xFmt: (x) => String(x.getUTCFullYear()), pad: 0.3 }); });
    // scorecard by NACE section
    const SC = [['1122', 'Assets ₺ bn', 'b'], ['5009', 'Sales ₺ bn', 'b'], ['g', 'Sales growth', 'g'], ['opm', 'Op. margin', 'p'], ['nm', 'Net margin', 'p'], ['fin', 'Fin. exp. ÷ sales', 'p'], ['eq', 'Equity ÷ assets', 'p'], ['cur', 'Current ratio', 'p0'], ['fxs', 'FX share of bank loans', 'p'], ['npl', 'NPL ratio', 'p']];
    D('r-' + id + '-sc', bsGroups(cfg), (tb) => {
      const ga = cfg.b + '1122', ds = store[ga].d, d = ds[ds.length - 1], d0 = ds[ds.length - 2];
      const secs = [{ k: 'GENEL', n: 'All sectors' }].concat(SECT(ga).filter((s) => /^[A-Z]$/.test(s.k)));
      const cell = (s, c) => { if (c === 'g') { const a = val(cfg.b + '5009', s, d), b = val(cfg.b + '5009', s, d0); return a && b ? (a / b - 1) * 100 : null; } if (c === 'fxs') { const t = val(cfg.k.tpn, s, d), y = val(cfg.k.ypn, s, d); return isN(t) && isN(y) && t + y > 0 ? y / (t + y) * 100 : null; } if (c === 'npl') { const t = z(val(cfg.k.tpn, s, d)), y = z(val(cfg.k.ypn, s, d)), n = z(val(cfg.k.tga, s, d)); return t + y + n > 0 ? n / (t + y + n) * 100 : null; } const g = gOf(cfg, c); return g ? val(g, s, d) : null; };
      const grid = secs.map((s) => SC.map(([c]) => cell(s.k, c)));
      const head = tb.closest('table').tHead; head.replaceChildren(); const h = head.insertRow(); const th = (t, c) => { const e = document.createElement('th'); e.textContent = t; if (c) e.className = c; h.appendChild(e); };
      th('NACE section · ' + d.slice(0, 4)); SC.forEach(([, l]) => th(l, 'r'));
      tb.replaceChildren();
      secs.forEach((s, i) => { const tr = tb.insertRow(); const all = s.k === 'GENEL'; const c0 = td(tr, (all ? '' : s.k + ' ') + s.n.replace(/^[A-Z] - /, '').replace(/^.*-Genel$/, 'All sectors'), all ? 'hi' : 'mu'); c0.title = s.n;
        SC.forEach(([c, , f], k) => { const v = grid[i][k]; const x = td(tr, !isN(v) ? '—' : f === 'b' ? N(v / 1e6, 0) : f === 'g' ? SG(v, 0) + '%' : f === 'p0' ? N(v, 0) + '%' : N(v, 1) + '%', 'r' + (all ? ' yl' : ''));
          if (!all && isN(v) && f !== 'b') { const base = grid[0][k]; const good = ['opm', 'nm', 'eq', 'cur', 'g'].includes(c) ? 1 : ['fin', 'npl', 'fxs'].includes(c) ? -1 : 0; if (good && isN(base)) x.style.background = heatBg(good * (v - base), c === 'cur' ? 60 : c === 'g' ? 40 : 10); } }); });
    });
    // ranking bars for a chosen measure, every NACE section or division
    dash.draw('r-' + id + '-rank', (el) => {
      if (window.F45.hidden(el)) return;
      const st = el.__st || (el.__st = { m: 'opm', lv: 'S' });
      const MS = RAT.filter((r) => r.length > 1 && gOf(cfg, r[0])).concat([['1122', 'Total assets (₺ bn)'], ['5009', 'Net sales (₺ bn)']]);
      const g = gOf(cfg, st.m);
      window.F45.need('r-' + id + '-rank', el, [g], () => {
        el.replaceChildren();
        const bar = document.createElement('div'); bar.className = 'br-c';
        const sel = document.createElement('select'); MS.forEach(([k, l]) => sel.appendChild(new Option(l, k))); sel.value = st.m; sel.addEventListener('change', () => { st.m = sel.value; TTredraw('r-' + id + '-rank'); });
        const sg = document.createElement('span'); sg.className = 'seg'; [['S', 'SECTIONS'], ['D', 'DIVISIONS']].forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(k === st.lv)); b.addEventListener('click', () => { st.lv = k; TTredraw('r-' + id + '-rank'); }); sg.appendChild(b); });
        const d = lastD(g); const cap = document.createElement('span'); cap.className = 'mu'; cap.textContent = d.slice(0, 4) + ' · bar length ∝ value · dashed line: all sectors';
        bar.append(sel, sg, cap);
        const money = /^\d{4}$/.test(st.m) || cfg.k[st.m];
        const rows = SECT(g).filter((s) => st.lv === 'S' ? /^[A-Z]$/.test(s.k) : /^\d\d$/.test(s.k)).map((s) => ({ k: s.k, n: s.n.replace(/^[A-Z0-9]+ - /, ''), v: val(g, s.k, d) })).filter((r) => isN(r.v)).sort((a, b) => b.v - a.v);
        const all = val(g, 'GENEL', d);
        const lo = Math.min(0, d3.min(rows, (r) => r.v)), hi = Math.max(0, d3.max(rows, (r) => r.v), isN(all) ? all : 0), span = hi - lo || 1;
        const box = document.createElement('div'); box.className = 'rk';
        rows.forEach((r) => { const row = document.createElement('div'); row.className = 'rk-r'; row.dataset.open = g + ':' + pre(g) + r.k; row.title = r.n;
          const lab = document.createElement('span'); lab.className = 'rk-l'; lab.textContent = r.k + ' ' + r.n;
          const tr = document.createElement('span'); tr.className = 'rk-t'; const b = document.createElement('i'); const x0 = (Math.min(0, r.v) - lo) / span * 100, w = Math.abs(r.v) / span * 100; b.style.left = x0 + '%'; b.style.width = Math.max(0.5, w) + '%'; if (r.v < 0) b.className = 'neg';
          if (isN(all) && !money) { const m = document.createElement('u'); m.style.left = ((all - lo) / span * 100) + '%'; tr.appendChild(m); }
          tr.appendChild(b);
          const v = document.createElement('span'); v.className = 'rk-v'; v.textContent = money ? N(r.v / 1e6, 0) : N(r.v, 1);
          row.append(lab, tr, v); box.appendChild(row); });
        el.append(bar, box);
      });
    });
    // sector explorer: every item, every year, any section or division
    dash.draw('r-' + id + '-ex', (el) => {
      if (window.F45.hidden(el)) return;
      const gs = bsGroups(cfg);
      window.F45.need('r-' + id + '-ex', el, gs, () => {
        const st = el.__st || (el.__st = { s: 'C' });
        const ga = cfg.b + '1122', ds = store[ga].d;
        el.replaceChildren();
        const bar = document.createElement('div'); bar.className = 'br-c';
        const sel = document.createElement('select'); sel.appendChild(new Option('All sectors (GENEL)', 'GENEL')); SECT(ga).forEach((s) => sel.appendChild(new Option((/^[A-Z]$/.test(s.k) ? '' : '  · ') + s.n, s.k))); sel.value = st.s;
        sel.addEventListener('change', () => { st.s = sel.value; TTredraw('r-' + id + '-ex'); });
        bar.append(document.createTextNode(''), sel); el.appendChild(bar);
        const tw = document.createElement('div'); tw.className = 'tw'; const t = document.createElement('table'); t.className = 'tb'; const h = t.createTHead().insertRow();
        const th = (x, c) => { const e = document.createElement('th'); e.textContent = x; if (c) e.className = c; h.appendChild(e); };
        th('Item'); ds.forEach((d) => th(d.slice(0, 4), 'r'));
        const tb = t.createTBody();
        ITEMS.concat(RAT).forEach((r) => {
          const tr = tb.insertRow();
          if (r.length === 1) { const c = td(tr, r[0], 'hi'); c.colSpan = ds.length + 1; return; }
          const g = gOf(cfg, r[0]); if (!g || !store[g]) { tb.deleteRow(-1); return; }
          const c0 = td(tr, '  ' + r[1], 'mu'); c0.dataset.open = g + ':' + pre(g) + st.s;
          const money = /^\d{4}$/.test(r[0]) || cfg.k[r[0]];
          ds.forEach((d) => { const v = val(g, st.s, d); td(tr, !isN(v) ? '—' : money ? N(v / 1e6, 1) : N(v, 1), 'r'); });
        });
        tw.appendChild(t); el.appendChild(tw);
      });
    });
  });
})();
