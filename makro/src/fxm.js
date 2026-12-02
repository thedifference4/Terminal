// Page 6 (Exchange rates and precious metals, EVDS category 25): every CBRT indicative and effective rate,
// a currency table, a converter, real effective exchange rates, gold, silver and Brent.
// Uses the on-demand data layer of page 4 (window.F45); data live in data45/bie_<group>.json.
(function () {
  const F = window.F45; if (!F) return;
  const { D, S, near, yago, yoy, lastN, N, SG, ML, MY, LN, STK, ln, C, PAL, tone, heatBg, isN, msg, PD, store, hidden, ld } = F;
  const M = { tipDate: ML, xFmt: MY };
  const DK = 'dkdovytl', EF = 'dkefkytl', AU = 'altinbistbul', AG = 'gumusbistbul', BR = 'brentpetrol', MK = 'mkaltytl', RE = 'rktufey', RU = 'rkufey', CPI = 'tukfiy2003';
  const rate = (cur, side) => S(DK, 'DK.' + cur + '.' + (side || 'A') + '.YTL');
  const usd = () => rate('USD'), eur = () => rate('EUR');
  const zipS = (a, b, f) => { const m = new Map(b.map((p) => [+p.x, p.y])); return a.map((p) => { const q = m.get(+p.x); const y = isN(q) ? f(p.y, q) : null; return isN(y) ? { x: p.x, d: p.d, y } : null; }).filter(Boolean); };
  const basket = () => zipS(usd(), eur(), (u, e) => (u + e) / 2);
  const since = (s, d) => s.filter((p) => p.d >= d);
  // monthly average of a daily series
  const mavg = (s) => { const m = new Map(); s.forEach((p) => { const k = p.d.slice(0, 7); const a = m.get(k) || [0, 0]; a[0] += p.y; a[1]++; m.set(k, a); }); return Array.from(m.entries()).sort().map(([k, a]) => ({ x: PD(k + '-01'), d: k + '-01', y: a[0] / a[1] })); };
  const chg = (s, days) => { const p = lastN(s); if (!p) return null; const t = +p.x - days * 864e5; let q = null; for (let i = s.length - 1; i >= 0; i--) if (+s[i].x <= t) { q = s[i]; break; } return q && q.y ? (p.y / q.y - 1) * 100 : null; };
  const ytd = (s) => { const p = lastN(s); if (!p) return null; const y0 = p.d.slice(0, 4); let q = null; for (let i = s.length - 1; i >= 0; i--) if (s[i].d.slice(0, 4) < y0) { q = s[i]; break; } return q && q.y ? (p.y / q.y - 1) * 100 : null; };
  const d1 = (s) => { const n = s.length; return n > 1 && s[n - 2].y ? (s[n - 1].y / s[n - 2].y - 1) * 100 : null; };
  const DT = (x) => TT.dt(x);
  const P = (v, d) => isN(v) ? SG(v, d == null ? 1 : d) + '%' : '—';
  const LOG = (s) => s.filter((p) => p.y > 0).map((p) => ({ x: p.x, d: p.d, y: Math.log10(p.y) }));
  const logFmt = (v) => { const x = Math.pow(10, v); return x >= 1000 ? N(x, 0) : x >= 1 ? N(x, x >= 100 ? 0 : 2) : x.toPrecision(2); };
  const vol = (s, n) => { const r = s.map((p, i) => i ? { x: p.x, d: p.d, y: Math.log(p.y / s[i - 1].y) } : null).filter(Boolean); return r.map((p, i) => { if (i < n - 1) return null; const w = r.slice(i - n + 1, i + 1).map((q) => q.y); const m = d3.mean(w); const sd = Math.sqrt(d3.sum(w, (v) => (v - m) * (v - m)) / (n - 1)); return { x: p.x, d: p.d, y: sd * Math.sqrt(252) * 100 }; }).filter(Boolean); };
  const gtl = () => S(AU, 'ALTINPIYASA.KAP02', { k: 1e-3 }), gus = () => S(AU, 'ALTINPIYASA.KAP03'), sus = () => S(AG, 'GUMUSPIYASA.KAP03');

  // ---------- currencies of the CBRT table ----------
  const ORDER = ['USD', 'EUR', 'GBP', 'CHF', 'JPY', 'CNY', 'RUB', 'SAR', 'AED', 'QAR', 'KWD', 'AZN', 'KZT', 'CAD', 'AUD', 'SEK', 'NOK', 'DKK', 'BGN', 'RON', 'PKR', 'IRR', 'KRW', 'XDR'];
  function curList() {
    const j = store[DK]; if (!j) return [];
    if (j.__cur) return j.__cur;
    const L = j.d.length - 1, cut = j.d[Math.max(0, L - 30)];
    const out = [];
    j.c.forEach((c, i) => {
      const m = /^TP\.DK\.([A-Z]{3})\.A\.YTL$/.exec(c); if (!m) return;
      const v = j.v[i]; let t = v.length - 1; while (t >= 0 && v[t] == null) t--; if (t < 0 || j.d[t] < cut) return;
      const nm = j.n[i].replace(/\s+/g, ' ').replace(/^\([A-Z]{3}\)\s*/, '').replace(/\s*\(Döviz Alış\)\s*$/, '').trim();
      out.push({ k: m[1], n: nm, per: /^100 /.test(nm) ? 100 : 1, nm: nm.replace(/^100 /, '') });
    });
    out.sort((a, b) => { const ia = ORDER.indexOf(a.k), ib = ORDER.indexOf(b.k); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.k.localeCompare(b.k); });
    return (j.__cur = out);
  }
  let CUR = 'USD'; try { CUR = localStorage.getItem('tt-fxcur') || 'USD'; } catch (e) { /* */ }
  const pickCur = (k) => { CUR = k; try { localStorage.setItem('tt-fxcur', k); } catch (e) { /* */ } if (window.TTredraw) window.TTredraw('fx-one'); const el = document.querySelector('[data-draw="fx-one"]'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  // ---------- KPIs ----------
  const kv = (id, gs, fn) => D(id, gs, (el) => { const r = fn(); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  const fxK = (id, s, dec, lab) => { kv(id, [DK], () => { const p = lastN(s()); return p && { text: N(p.y, dec) }; }); kv(id + '-c', [DK], () => { const x = s(), p = lastN(x); return p && { text: lab + ' · ' + DT(p.x) + ' · 1d ' + P(d1(x), 2) + ' · YTD ' + P(ytd(x)) + ' · 1y ' + P(chg(x, 365), 0), tone: d1(x), inv: true }; }); };
  fxK('fx-k-usd', usd, 4, 'CBRT buying rate');
  fxK('fx-k-eur', eur, 4, 'CBRT buying rate');
  fxK('fx-k-bas', basket, 4, '0.5 USD + 0.5 EUR');
  fxK('fx-k-gbp', () => rate('GBP'), 4, 'CBRT buying rate');
  kv('fx-k-eu', [DK], () => { const p = lastN(S(DK, 'DK.EUR.C.YTL')); return p && { text: N(p.y, 4) }; });
  kv('fx-k-eu-c', [DK], () => { const s = S(DK, 'DK.EUR.C.YTL'), p = lastN(s); return p && { text: 'dollars per euro · ' + DT(p.x) + ' · YTD ' + P(ytd(s)) + ' · 1y ' + P(chg(s, 365)), tone: d1(s) }; });
  kv('fx-k-reer', [RE], () => { const p = lastN(S(RE, 'RK.T1.Y')); return p && { text: N(p.y, 1) }; });
  kv('fx-k-reer-c', [RE], () => { const s = S(RE, 'RK.T1.Y'), p = lastN(s), q = near(s, yago(p.x), 20); return p && { text: 'CPI-based, 2025 = 100 · ' + ML(p.x) + ' · 1y ' + P(q ? (p.y / q.y - 1) * 100 : null) + (p.y > 100 ? ' · lira stronger than 2025' : ' · lira weaker than 2025'), tone: q ? p.y - q.y : null }; });
  const mK = (id, g, s, dec, lab, pre) => { kv(id, [g], () => { const p = lastN(s()); return p && { text: (pre || '') + N(p.y, dec) }; }); kv(id + '-c', [g], () => { const x = s(), p = lastN(x); return p && { text: lab + ' · ' + DT(p.x) + ' · YTD ' + P(ytd(x), 0) + ' · 1y ' + P(chg(x, 365), 0), tone: d1(x) }; }); };
  mK('fx-k-gtl', AU, gtl, 0, 'Borsa İstanbul close');
  mK('fx-k-gus', AU, gus, 0, 'Borsa İstanbul close', '$');
  mK('fx-k-sil', AG, sus, 2, 'Borsa İstanbul close', '$');
  mK('fx-k-brent', BR, () => S(BR, 'BRENTPETROL.EUBP'), 2, 'USD per barrel', '$');
  kv('fx-k-cum', [MK], () => { const p = lastN(S(MK, 'MK.CUM.YTL')); return p && { text: N(p.y, 0) + ' TL' }; });
  kv('fx-k-cum-c', [MK], () => { const s = S(MK, 'MK.CUM.YTL'), p = lastN(s), q = near(s, yago(p.x), 20); return p && { text: 'Cumhuriyet gold coin, Ankara · ' + ML(p.x) + ' · 1y ' + P(q ? (p.y / q.y - 1) * 100 : null, 0) }; });
  kv('fx-k-vol', [DK], () => { const p = lastN(vol(usd(), 30)); return p && { text: N(p.y, 1) + '%' }; });
  kv('fx-k-vol-c', [DK], () => { const v = vol(usd(), 30), p = lastN(v), y = v.filter((q) => +q.x > +p.x - 365 * 864e5); return p && { text: 'USD/TRY, 30-day realised, annualised · 1y range ' + N(d3.min(y, (q) => q.y), 1) + '–' + N(d3.max(y, (q) => q.y), 1) + '%', tone: p.y - d3.mean(y, (q) => q.y), inv: true }; });

  D('fx-story', [DK, AU, RE, CPI, BR], (el) => {
    const u = usd(), p = lastN(u), b = basket();
    const cpi = S(CPI, 'GENENDEKS.T1'), cp = lastN(yoy(cpi)), dep = lastN(yoy(mavg(u)));
    const g = gtl(), gp = lastN(g), r = S(RE, 'RK.T1.Y'), rp = lastN(r), rq = rp && near(r, yago(rp.x), 20);
    const L = [];
    if (p) L.push(['LIRA', 'On ' + DT(p.x) + ' the CBRT bought dollars at ' + N(p.y, 4) + ' TL and euros at ' + N(lastN(eur()).y, 4) + ' TL. The basket is ' + P(ytd(b)) + ' this year and ' + P(chg(b, 365), 0) + ' on a year ago.' + (cp && dep ? ' Over twelve months the dollar’s monthly average rose ' + N(dep.y, 1) + '% while consumer prices rose ' + N(cp.y, 1) + '% (' + ML(cp.x) + '): the lira ' + (dep.y < cp.y ? 'gained' : 'lost') + ' value in real terms.' : '')]);
    if (rp) L.push(['REAL RATE', 'The CPI-based real effective exchange rate stood at ' + N(rp.y, 1) + ' in ' + ML(rp.x) + ' (2025 = 100)' + (rq ? ', ' + (rp.y > rq.y ? 'up ' : 'down ') + N(Math.abs((rp.y / rq.y - 1) * 100), 1) + '% on a year earlier' : '') + '.']);
    if (gp) L.push(['GOLD', 'Gold closed at ' + N(gp.y, 0) + ' TL a gram and $' + N(lastN(gus()).y, 0) + ' an ounce on Borsa İstanbul (' + DT(gp.x) + '), ' + P(chg(g, 365), 0) + ' in lira over a year.']);
    el.replaceChildren(...L.map(([h, t]) => { const q = document.createElement('p'); q.className = 'story'; const bb = document.createElement('b'); bb.textContent = h; q.append(bb, ' ' + t); return q; }));
  });
  dash.draw('fxm-asof', (el) => { if (hidden(el)) return; const G = (F.G45 || []).filter((r) => String(r[1]).startsWith('25')); el.textContent = 'Data: CBRT EVDS category 25 (exchange rates and precious metals) · ' + G.length + ' groups · CBRT indicative rates are announced around 15:30 on business days; this page is rebuilt every weekday morning.'; });

  // ---------- KUR ----------
  D('fx-main', [DK], (el) => LN(el, [ln('USD/TRY', C.am, since(usd(), '2019-01-01'), { width: 2.2 }), ln('EUR/TRY', C.cy, since(eur(), '2019-01-01'), { width: 2.2 }), ln('Basket', C.wh, since(basket(), '2019-01-01'), { dash: true, width: 1.4 })], { height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 4) }));
  D('fx-dep', [DK, CPI], (el) => { const f = '2006-01-01'; LN(el, [ln('USD/TRY', C.am, since(yoy(mavg(usd())), f), { width: 2 }), ln('Basket', C.cy, since(yoy(mavg(basket())), f), { width: 2 }), ln('Consumer prices', C.rd, since(yoy(S(CPI, 'GENENDEKS.T1')), f), { width: 2.4, dash: true })], Object.assign({ height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '' }] }, M)); });
  dash.draw('fx-tbl', (el) => {
    if (hidden(el)) return;
    if (!store[DK] || !store[EF]) { msg(el, 'Loading…'); Promise.all([ld(DK), ld(EF)]).then(() => window.TTredraw && window.TTredraw('fx-tbl')).catch((e) => msg(el, 'Could not load data (' + e.message + ').')); return; }
    const L = curList(); const tw = document.createElement('div'); tw.className = 'tw'; const t = document.createElement('table'); t.className = 'tb hm'; tw.appendChild(t);
    const H = ['Code', 'Currency', 'Buy', 'Sell', 'Banknote sell', '1 day', '1 week', '1 month', 'YTD', '1 year', '5 years', 'Per US dollar'];
    const hr = t.createTHead().insertRow(); H.forEach((h, i) => { const th = document.createElement('th'); th.textContent = h; if (i > 1) th.className = 'r'; hr.appendChild(th); });
    const tb = t.createTBody(); const us = usd();
    L.forEach((c) => {
      const s = rate(c.k), p = lastN(s); if (!p) return; const sl = lastN(rate(c.k, 'S')), ef = lastN(S(EF, 'DK.' + c.k + '.S.EF.YTL'));
      const tr = tb.insertRow(); tr.style.cursor = 'pointer'; tr.title = 'Chart ' + c.k + '/TRY'; tr.addEventListener('click', () => pickCur(c.k));
      const td = (x, cls) => { const q = tr.insertCell(); q.textContent = x; if (cls) q.className = cls; return q; };
      td(c.k, 'am'); td(c.n);
      const dec = p.y < 1 ? 5 : 4; td(N(p.y, dec), 'r yl'); td(sl ? N(sl.y, dec) : '—', 'r'); td(ef && ef.y ? N(ef.y, dec) : '—', 'r mu');
      [[d1(s), 1.5], [chg(s, 7), 3], [chg(s, 30), 6], [ytd(s), 25], [chg(s, 365), 30], [chg(s, 1826), 150]].forEach(([v, k]) => { const q = td(P(v, Math.abs(v) >= 100 ? 0 : 1), 'r'); q.style.background = heatBg(isN(v) ? -v : null, k); });
      const u = near(us, +p.x, 3); const per = u && p.y ? u.y / (p.y / c.per) : null; td(c.k === 'USD' ? '1' : isN(per) ? N(per, per >= 100 ? 0 : 4) : '—', 'r mu');
    });
    el.replaceChildren(tw);
  });
  dash.draw('fx-one', {
    mount(el) {
      const ui = {}; el.__ui = ui; const bar = document.createElement('div'); bar.className = 'br-c';
      ui.s = document.createElement('select'); ui.rg = document.createElement('select'); [['1', '1 year'], ['3', '3 years'], ['5', '5 years'], ['0', 'since 2005']].forEach(([k, t]) => ui.rg.appendChild(new Option(t, k))); ui.rg.value = '3';
      const b = document.createElement('b'); b.textContent = 'CURRENCY'; bar.append(b, ui.s, ui.rg); ui.k = document.createElement('div'); ui.k.className = 'note'; ui.k.style.margin = '4px 0';
      ui.g = document.createElement('div'); ui.g.className = 'g w2'; ui.c1 = document.createElement('div'); ui.c1.className = 'tt-chart'; ui.c1.style.minHeight = '300px'; ui.c2 = document.createElement('div'); ui.c2.className = 'tt-chart'; ui.c2.style.minHeight = '300px'; ui.g.append(ui.c1, ui.c2);
      el.append(bar, ui.k, ui.g);
      ui.s.addEventListener('change', () => { CUR = ui.s.value; try { localStorage.setItem('tt-fxcur', CUR); } catch (e) { /* */ } paintOne(el); }); ui.rg.addEventListener('change', () => paintOne(el));
      return ui;
    },
    update(el) { if (!el.__ui || hidden(el)) return; Promise.all([ld(DK), ld(EF)]).then(() => paintOne(el)).catch((e) => msg(el.__ui.c1, 'Could not load data (' + e.message + ').')); }
  });
  function paintOne(el) {
    const ui = el.__ui, L = curList(); if (!ui.s.options.length) L.forEach((c) => ui.s.appendChild(new Option(c.k + ' · ' + c.nm, c.k)));
    if (!L.some((c) => c.k === CUR)) CUR = 'USD'; ui.s.value = CUR; const c = L.find((x) => x.k === CUR);
    const yrs = +ui.rg.value, s = rate(CUR), p = lastN(s); if (!p) return msg(ui.c1, 'No data.');
    const from = yrs ? new Date(+p.x - yrs * 365.25 * 864e5).toISOString().slice(0, 10) : '2005-01-01';
    const sel = rate(CUR, 'S'), eb = S(EF, 'DK.' + CUR + '.A.EF.YTL').filter((q) => q.y > 0), es = S(EF, 'DK.' + CUR + '.S.EF.YTL').filter((q) => q.y > 0);
    ui.k.textContent = c.n + ' · ' + DT(p.x) + ' · buy ' + N(p.y, 4) + ' TL' + (c.per > 1 ? ' per 100' : '') + ' · 1d ' + P(d1(s), 2) + ' · 1m ' + P(chg(s, 30)) + ' · YTD ' + P(ytd(s)) + ' · 1y ' + P(chg(s, 365)) + ' · 5y ' + P(chg(s, 1826), 0);
    LN(ui.c1, [ln(CUR + '/TRY buy', C.am, since(s, from), { width: 2.2 }), ln('sell', C.cy, since(sel, from), { dash: true }), ln('banknote buy', C.gy, since(eb, from), { width: 1 }), ln('banknote sell', C.pu, since(es, from), { width: 1 })], { height: 300, yFmt: (v) => N(v, v < 1 ? 3 : v < 10 ? 2 : 0), tipFmt: (v) => N(v, 4) });
    const us = usd(); const cross = CUR === 'USD' ? zipS(eur(), us, (e, u) => e / u) : zipS(s, us, (a, u) => (a / c.per) / u);
    const spread = zipS(es, eb, (a, b2) => b2 ? (a / b2 - 1) * 100 : null).filter((q) => q.y >= 0 && q.y < 50);
    const sp = lastN(spread); if (sp) ui.k.textContent += ' · banknote spread ' + N(sp.y, 2) + '%';
    LN(ui.c2, [ln(CUR === 'USD' ? 'EUR in dollars (EUR/USD)' : CUR + ' in dollars (higher = stronger than USD)', C.wh, since(cross, from), { width: 2 })], { height: 300, yFmt: (v) => N(v, v < 1 ? 4 : 2), tipFmt: (v) => N(v, 4) });
  }
  D('fx-cross', [DK], (el) => {
    const us = usd(), p = lastN(us); if (!p) return; const t0 = +p.x - 365 * 864e5;
    const ser = ['EUR', 'GBP', 'CHF', 'JPY', 'CNY', 'RUB', 'SAR', 'AZN'].map((k, i) => { const x = zipS(rate(k), us, (a, u) => a / u).filter((q) => +q.x >= t0); const b = x[0]; return ln(k, PAL[i], b ? x.map((q) => ({ x: q.x, d: q.d, y: q.y / b.y * 100 })) : [], { width: i < 2 ? 2.2 : 1.4 }); });
    LN(el, ser, { height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '' }] });
  });
  D('fx-vol', [DK], (el) => { const u = since(usd(), '2017-01-01'); LN(el, [ln('30 business days', C.am, vol(u, 30), { width: 2 }), ln('90 business days', C.cy, vol(u, 90), { width: 2 }), ln('EUR/TRY, 30 days', C.gy, vol(since(eur(), '2017-01-01'), 30), { dash: true })], { height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }); });
  dash.draw('fx-conv', {
    mount(el) {
      const ui = {}; el.__ui = ui; const bar = document.createElement('div'); bar.className = 'br-c';
      ui.a = document.createElement('input'); ui.a.type = 'number'; ui.a.value = '1000'; ui.a.className = 'srch'; ui.a.style.width = '110px';
      ui.f = document.createElement('select'); ui.t = document.createElement('select'); ui.d = document.createElement('input'); ui.d.type = 'date'; ui.d.className = 'srch';
      ui.sw = document.createElement('button'); ui.sw.type = 'button'; ui.sw.textContent = '⇄'; ui.sw.title = 'Swap';
      const b = document.createElement('b'); b.textContent = 'CONVERT'; const on = document.createElement('span'); on.textContent = 'on'; on.className = 'mu';
      bar.append(b, ui.a, ui.f, ui.sw, ui.t, on, ui.d); ui.r = document.createElement('div'); ui.r.className = 'calc-out'; ui.r.style.cssText = 'font-size:20px;color:var(--am);margin:8px 0 2px';
      ui.n = document.createElement('div'); ui.n.className = 'note'; ui.ch = document.createElement('div'); ui.ch.className = 'tt-chart'; ui.ch.style.minHeight = '220px';
      el.append(bar, ui.r, ui.n, ui.ch);
      [ui.a, ui.f, ui.t, ui.d].forEach((x) => x.addEventListener('input', () => paintConv(el)));
      ui.sw.addEventListener('click', () => { const x = ui.f.value; ui.f.value = ui.t.value; ui.t.value = x; paintConv(el); });
      return ui;
    },
    update(el) { if (!el.__ui || hidden(el)) return; ld(DK).then(() => paintConv(el)).catch((e) => msg(el.__ui.ch, 'Could not load data (' + e.message + ').')); }
  });
  function paintConv(el) {
    const ui = el.__ui, L = curList(); const j = store[DK];
    if (!ui.f.options.length) { [{ k: 'TRY', nm: 'Türk Lirası' }].concat(L).forEach((c) => { ui.f.appendChild(new Option(c.k + ' · ' + c.nm, c.k)); ui.t.appendChild(new Option(c.k + ' · ' + c.nm, c.k)); }); ui.f.value = 'USD'; ui.t.value = 'TRY'; ui.d.max = j.d[j.d.length - 1]; ui.d.min = j.d[0]; ui.d.value = j.d[j.d.length - 1]; }
    const per = (k) => (L.find((c) => c.k === k) || { per: 1 }).per;
    const tl = (k) => k === 'TRY' ? null : rate(k).map((p) => ({ x: p.x, d: p.d, y: p.y / per(k) }));
    const at = (s, d) => { if (!s) return { y: 1, d }; let q = null; for (let i = s.length - 1; i >= 0; i--) if (s[i].d <= d) { q = s[i]; break; } return q; };
    const d = ui.d.value || j.d[j.d.length - 1], A = +ui.a.value || 0, f = ui.f.value, t = ui.t.value;
    const pf = at(tl(f), d), pt = at(tl(t), d); if (!pf || !pt) { ui.r.textContent = 'No rate on that date.'; return; }
    const r = pf.y / pt.y; ui.r.textContent = N(A, 2) + ' ' + f + ' = ' + N(A * r, A * r >= 100 ? 2 : 4) + ' ' + t;
    ui.n.textContent = '1 ' + f + ' = ' + N(r, 6) + ' ' + t + ' · 1 ' + t + ' = ' + N(1 / r, 6) + ' ' + f + ' · CBRT indicative buying rates of ' + (f !== 'TRY' ? pf.d : pt.d) + ' (the last business day on or before the date chosen).';
    const sf = tl(f), st2 = tl(t); const one = sf && st2 ? zipS(sf, st2, (a, b) => a / b) : sf ? sf : st2.map((p) => ({ x: p.x, d: p.d, y: 1 / p.y }));
    const end = PD(d), from = new Date(+end - 365 * 864e5).toISOString().slice(0, 10);
    LN(ui.ch, [ln(f + '/' + t + ', the year to ' + d, C.am, one.filter((p) => p.d >= from && p.d <= d), { width: 2 })], { height: 220, yFmt: (v) => N(v, v < 10 ? 3 : 1), tipFmt: (v) => N(v, 5) });
  }

  // ---------- REER ----------
  D('fx-reer', [RE, RU], (el) => LN(el, [ln('CPI-based', C.am, S(RE, 'RK.T1.Y'), { width: 2.4 }), ln('Domestic PPI-based', C.cy, S(RU, 'RK.U01.Y'), { width: 1.8 })], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '2025' }] }, M)));
  D('fx-reer2', [RE], (el) => LN(el, [ln('vs developed economies', C.cy, S(RE, 'RK.T3.Y'), { width: 2 }), ln('vs emerging economies', C.pu, S(RE, 'RK.T2.Y'), { width: 2 }), ln('all partners', C.wh, S(RE, 'RK.T1.Y'), { dash: true })], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '' }] }, M)));
  D('fx-real', [DK, CPI], (el) => {
    const u = mavg(usd()), cpi = S(CPI, 'GENENDEKS.T1'), cl = lastN(cpi); const m = new Map(cpi.map((p) => [p.d, p.y]));
    const real = u.map((p) => { const c = m.get(p.d); return c ? { x: p.x, d: p.d, y: p.y * cl.y / c } : null; }).filter(Boolean);
    LN(el, [ln('USD/TRY, monthly average', C.am, u, { width: 2 }), ln('in ' + ML(cl.x) + ' lira (deflated by CPI)', C.cy, real, { width: 2.4 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' TL' }, M));
  });
  D('fx-reerchg', [RE], (el) => { const s = yoy(S(RE, 'RK.T1.Y')).filter((p) => p.d >= '2010-01-01'); TT.bars(el, s.map((p) => ({ x: p.x, y: p.y })), { height: 300, signColor: true, label: 'CPI-based REER, % y/y (+ = real appreciation)', yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => SG(v, 1) + '%' }); });

  // ---------- GOLD ----------
  D('fx-gold', [AU], (el) => { const g = gtl(); const ma = g.map((p, i) => i < 49 ? null : { x: p.x, d: p.d, y: d3.mean(g.slice(i - 49, i + 1), (q) => q.y) }).filter(Boolean); LN(el, [ln('Gold, TL per gram', C.yl, g, { width: 2.2 }), ln('50-day average', C.gy, ma, { dash: true })], { height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' TL' }); });
  D('fx-goldyy', [AU, DK], (el) => { const f = '2019-07-01'; LN(el, [ln('Gold in TL', C.yl, since(yoy(mavg(gtl())), f), { width: 2.4 }), ln('Gold in USD', C.am, since(yoy(mavg(gus())), f), { width: 2 }), ln('USD/TRY', C.cy, since(yoy(mavg(usd())), f), { dash: true })], Object.assign({ height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '' }] }, M)); });
  D('fx-silver', [AG, AU], (el) => { const s = sus(), r = zipS(gus(), s, (g, x) => x ? g / x : null); LN(el, [ln('Silver, USD/oz', C.wh, s, { width: 2 }), ln('Gold/silver ratio', C.yl, r, { width: 1.6, dash: true })], { height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) }); });
  D('fx-gvol', [AU], (el) => { const sum = (code) => { const m = new Map(); S(AU, code).forEach((p) => { const k = p.d.slice(0, 7); m.set(k, (m.get(k) || 0) + p.y); }); return m; }; const a = sum('ALTINPIYASA.MIKT02'), b = sum('ALTINPIYASA.MIKT03'); const ks = Array.from(new Set([...a.keys(), ...b.keys()])).sort(); STK(el, ks.map((k) => ({ x: PD(k + '-01'), tl: (a.get(k) || 0) / 1e3, us: (b.get(k) || 0) / 1e3 })), [{ key: 'tl', label: 'TL/kg contract', color: C.yl }, { key: 'us', label: 'USD/oz contract', color: C.am }], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' t' }, M)); });
  D('fx-cum', [MK], (el) => LN(el, [ln('Cumhuriyet coin, TL', C.yl, LOG(S(MK, 'MK.CUM.YTL')), { width: 2 }), ln('Bullion, TL per gram', C.am, LOG(S(MK, 'MK.KUL.YTL')), { width: 2 }), ln('Reşat coin, TL', C.gy, LOG(S(MK, 'MK.RES.YTL')), { dash: true })], Object.assign({ height: 300, yFmt: logFmt, tipFmt: (v) => logFmt(v) + ' TL' }, M)));
  D('fx-lon', [MK], (el) => LN(el, [ln('London gold, USD/oz', C.yl, LOG(S(MK, 'MK.LON.YTL')), { width: 2.2 })], Object.assign({ height: 300, yFmt: logFmt, tipFmt: (v) => '$' + logFmt(v) }, M)));
  D('fx-gimp', ['goldimprt'], (el) => { const s = S('goldimprt', 'GOLDIMPRT.V1', { k: 1e-3 }).filter((p) => p.d >= '2013-01-01'); STK(el, s.map((p, i) => ({ x: p.x, v: p.y, l: i >= 11 ? d3.sum(s.slice(i - 11, i + 1), (q) => q.y) / 12 : null })), [{ key: 'v', label: 'monthly imports, tonnes', color: C.yl }], Object.assign({ line: 'l', lineLabel: '12-month average', height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' t' }, M)); });
  D('fx-mint', ['altinadt'], (el) => { const r12 = (s) => s.map((p, i) => i < 11 ? null : { x: p.x, d: p.d, y: d3.sum(s.slice(i - 11, i + 1), (q) => q.y) / 1e3 }).filter(Boolean); LN(el, [ln('Ziynet (jewellery) coins', C.yl, r12(S('altinadt', 'ALTINADT.TOPL1')), { width: 2.2 }), ln('Sikke (investment) coins', C.am, r12(S('altinadt', 'ALTINADT.TOPL2')), { width: 2 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + 'k' }, M)); });

  // ---------- OIL ----------
  D('fx-brent', [BR], (el) => LN(el, [ln('Brent, USD/bbl', C.am, S(BR, 'BRENTPETROL.EUBP'), { width: 1.8 })], { height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 2) }));
  D('fx-brtl', [BR, DK], (el) => { const t = zipS(S(BR, 'BRENTPETROL.EUBP'), usd(), (b, u) => b * u); LN(el, [ln('Brent, TL per barrel', C.am, since(t, '2018-01-01'), { width: 1.8 })], { height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' TL' }); });
})();
