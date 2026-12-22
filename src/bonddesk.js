// Fixed Income › YAS: bond desk. One table of every lira Treasury bond (fixed, bills, TLREF, auction-rate, CPI-linked) on one measure,
// the return over a chosen period against overnight money, and next to it the card of the bond picked in the table.
// Engines: src/carry.js (fixed), src/frn.js (floaters), fi_linkers in src/fi.js, scores of src/treasury.js (auctions).
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v), DAY = 864e5;
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''], minus: '−' });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const SN = (v, d) => { if (!isN(v)) return '—'; const t = N(Math.abs(v), d); return (+t.replace(/,/g, '') === 0 ? '' : v > 0 ? '+' : '−') + t; };
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const pT = (s) => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z');
  const HZ = [[30, '1M', '1 month'], [91, '3M', '3 months'], [182, '6M', '6 months'], [365, '12M', '12 months']];
  const CASH = [['path', 'Market-priced path'], ['flat', 'TLREF stays'], ['survey', 'CBRT survey path']];
  const KIND = { fix: ['Fixed', '#ffa028'], bill: ['Bill', '#3cc8f0'], tl: ['TLREF', '#2ee66b'], auc: ['Auction rate', '#c86bff'], cpi: ['CPI-linked', '#ff6b9a'] };
  const st = { h: 91, cash: 'path', f: 'all', sort: 'ex', dir: -1, sel: null, win: 183, amt: 1e6 };

  // ---------- model ----------
  // reference CPI of the linkers at a day, continued with the monthly path that matches the CBRT survey
  function cpiRef() {
    const m = {}; rows('eco_cpi').forEach((r) => { const k = /^(\d{4})-(\d{1,2})/.exec(String(r.tarih)), v = r.TUKFIY2025_GENEL; if (k && isN(v)) m[+k[1] * 12 + +k[2] - 1] = v; });
    const p = window.TTcpiPath && window.TTcpiPath(); if (p) p.forEach((x) => { const k = +x.date.slice(0, 4) * 12 + +x.date.slice(5, 7) - 1; if (!(k in m) && m[k - 1]) m[k] = m[k - 1] * (1 + x.m / 100); });
    return (t) => { const d = new Date(t), k = d.getUTCFullYear() * 12 + d.getUTCMonth(), a = m[k - 3], b = m[k - 2]; if (!a || !b) return null; const n = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); return a + (d.getUTCDate() - 1) / n * (b - a); };
  }
  function model() {
    const C = window.TTcarry && window.TTcarry(st.h, st.cash); if (!C) return null;
    const T = st.h / 365, G = 1 + C.cash / 100, by = new Map(C.rows.map((r) => [r.isin, r])), out = [];
    rows('fi_bonds').forEach((b) => { const c = by.get(b.isin) || {}; out.push({ isin: b.isin, k: b.type === 'Bill' ? 'bill' : 'fix', maturity: b.maturity, years: b.years, price: b.price, y: b.ytm, d1: b.chg_1d, d30: b.chg_1m, rc: b.rich_cheap, tot: c.total, ex: c.ex, be: c.left >= 0.25 ? c.be : null, usual: c.usual, at: c.at, src: b, c }); });
    (window.TTfrn ? window.TTfrn() : []).forEach((r) => { const tot = (G * Math.pow(1 + r.dm / 1e4, T) - 1) * 100; out.push({ isin: r.isin, k: r.kind === 'TLREF' ? 'tl' : 'auc', maturity: r.maturity, years: r.years, price: r.price, y: r.y, tot, ex: tot - C.cash, dm: r.dm, src: r }); });
    const ref = cpiRef(), p = rows('pka').filter((x) => isN(x.tufe_12a) && isN(x.tufe_24a)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop();
    rows('fi_linkers').forEach((r) => { const t0 = pT(r.date), a = ref(t0), b = ref(t0 + st.h * DAY), tot = a && b ? (Math.pow(1 + r.real / 100, T) * b / a - 1) * 100 : null, h = r.hist, fresh = r.repriced && t0 - pT(r.repriced) <= 31 * DAY, prev = h[h.length - 2], mon = h.filter((x) => pT(x.date) <= t0 - 30 * DAY).pop();
      const infl = p ? (Math.pow((1 + p.tufe_12a / 100) * Math.pow(1 + p.tufe_24a / 100, Math.max(0, r.years - 1)), 1 / Math.max(1, r.years)) - 1) * 100 : null;
      out.push({ isin: r.isin, k: 'cpi', maturity: r.maturity, years: r.years, price: null, real: r.real, y: isN(infl) ? ((1 + r.real / 100) * (1 + infl / 100) - 1) * 100 : null, infl, stale: !fresh, d1: fresh && prev ? Math.round((r.real - prev.real) * 100) : null, d30: fresh && mon ? Math.round((r.real - mon.real) * 100) : null, tot, ex: isN(tot) ? tot - C.cash : null, src: r }); });
    const lk = rows('linkers').filter((r) => r.tarih).sort((a, b) => a.tarih < b.tarih ? -1 : 1).pop() || {}; out.forEach((r) => { if (r.k === 'cpi' && isN(lk[r.isin])) r.price = lk[r.isin]; });
    return { rows: out, cash: C };
  }
  let memo = null; const M = () => { const key = [st.h, st.cash, rows('fi_bonds').length, rows('fi_linkers').length, rows('fi_frn').length, (rows('fi_bonds')[0] || {}).date, !!(window.TTcpiPath && window.TTcpiPath())].join('|'); if (!memo || memo.key !== key || !memo.v) memo = { key, v: model() }; return memo.v; };
  document.addEventListener('tt-data', () => { memo = null; });
  const redraw = (all) => (all ? ['bk-ctl', 'bk-sum', 'bk-tbl', 'bk-card', 'bk-map'] : ['bk-tbl', 'bk-card', 'bk-map']).forEach((n) => dash.draw(n));
  const lab = () => HZ.find((x) => x[0] === st.h);
  const list = () => { const m = M(); if (!m) return []; const g = (r) => st.sort === 'k' ? r.k : st.sort === 'maturity' || st.sort === 'isin' ? r[st.sort] : r[st.sort]; return m.rows.filter((r) => st.f === 'all' || r.k === st.f || (st.f === 'fix' && r.k === 'bill')).sort((a, b) => { const x = g(a), y = g(b); if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * st.dir || a.years - b.years; }); };
  const picked = () => { const m = M(); if (!m) return null; return m.rows.find((r) => r.isin === st.sel) || list().find((r) => r.k === 'fix' && isN(r.ex)) || m.rows[0]; };

  // ---------- controls and headline ----------
  dash.draw('bk-ctl', (box) => { box.replaceChildren(); const seg = (t, L2, k, f) => { const w = el('span', 'bk-g'); w.appendChild(el('span', 'mu', t)); const s = el('span', 'seg'); L2.forEach((x) => { const b = el('button', null, x[1]); b.type = 'button'; b.setAttribute('aria-pressed', String(st[k] === x[0])); if (x[2]) b.title = x[2]; b.onclick = () => { st[k] = x[0]; redraw(true); if (f) f(); }; s.appendChild(b); }); w.appendChild(s); box.appendChild(w); };
    seg('Hold for', HZ, 'h'); seg('Overnight money', CASH, 'cash'); seg('Show', [['all', 'All'], ['fix', 'Fixed & bills'], ['tl', 'TLREF'], ['auc', 'Auction rate'], ['cpi', 'CPI-linked']], 'f'); });
  dash.draw('bk-sum', (e) => { const m = M(); if (!m) { e.textContent = 'Prices or the TLREF curve are not loaded yet.'; return; } const f = m.rows.filter((r) => (r.k === 'fix' || r.k === 'bill') && isN(r.ex)), w = f.filter((r) => r.ex > 0), all = m.rows.filter((r) => isN(r.ex)).sort((a, b) => b.ex - a.ex)[0], best = f.slice().sort((a, b) => b.ex - a.ex)[0]; e.replaceChildren();
    const b = (t) => { const x = el('b', null, t); x.style.color = '#ffd23c'; return x; }; if (!best) return;
    e.append('Overnight money earns ', b(N(m.cash.cash) + '%'), ' in ' + lab()[2] + '. If yields stay where they are, ', b(w.length ? w.length + ' of ' + f.length + ' fixed-coupon bonds and bills beat it' : 'no fixed-coupon bond or bill beats it'), '; the ' + (w.length ? 'best' : 'closest') + ' is ' + best.isin + ' (' + SN(best.ex) + ' pp).');
    if (all && all.isin !== best.isin) e.append(' Across all types ', b(all.isin), ' (' + KIND[all.k][0] + ') comes first: ' + SN(all.ex) + ' pp.'); });

  // ---------- table ----------
  const COLS = [['isin', 'Bond', ''], ['k', 'Type', ''], ['maturity', 'Maturity', ''], ['years', 'Years', 'r'], ['price', 'Price', 'r', 'CBRT indicative value, dirty, per 100'], ['y', 'Yield', 'r', 'annual, to maturity; floaters on the market-priced TLREF path, CPI-linked bonds with the inflation of the CBRT survey (≈)'], ['d1', '1D', 'r', 'yield change, bp (real yield for CPI-linked bonds)'], ['d30', '1M', 'r', 'yield change, bp'], ['rc', 'vs curve', 'r', 'bp above (cheap) or below (rich) the fitted curve'], ['tot', 'Return', 'r', 'over the chosen period if the curve, margins and real yields do not move'], ['ex', 'vs overnight', 'r', 'return minus overnight money, percentage points'], ['be', 'Room', 'r', 'move of the curve, bp, after which the bond only equals overnight money; negative = yields have to fall']];
  dash.draw('bk-tbl', (t) => {
    t.replaceChildren(); const R = list(), sel = picked(), hd = t.createTHead().insertRow(), bd = t.createTBody();
    COLS.forEach(([k, n, c, tip]) => { const th = el('th', c, (k === 'tot' ? lab()[1] + ' return' : n) + (st.sort === k ? (st.dir < 0 ? ' ▼' : ' ▲') : '')); if (tip) th.title = tip; th.style.cursor = 'pointer'; th.onclick = () => { if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = ['isin', 'k', 'maturity', 'years'].includes(k) ? 1 : -1; } dash.draw('bk-tbl'); }; hd.appendChild(th); });
    if (!R.length) { const c = cell(bd.insertRow(), 'Prices or the TLREF curve are not loaded yet.', 'mu'); c.colSpan = COLS.length; return; }
    const mx = d3.max(R, (r) => Math.abs(r.ex || 0)) || 1;
    R.forEach((r) => { const tr = bd.insertRow(); tr.className = 'mk-go' + (sel && r.isin === sel.isin ? ' bk-on' : ''); if (r.stale) { tr.style.opacity = 0.55; tr.title = 'The real yield behind the CBRT value has not moved for over a month'; } tr.tabIndex = 0; const pick = () => { st.sel = r.isin; dash.draw('bk-tbl'); dash.draw('bk-card'); dash.draw('bk-map'); const s = document.querySelector('#fi-calc-bond'); if (s && Array.from(s.options).some((o) => o.value === r.isin)) { s.value = r.isin; s.dispatchEvent(new Event('change')); } if (matchMedia('(max-width:1100px)').matches) document.querySelector('[data-draw="bk-card"]').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
      tr.onclick = pick; tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
      const bp = (v, inv) => { const c = cell(tr, SN(v, 0), 'r'); if (isN(v) && Math.abs(v) >= 0.5) c.classList.add((inv ? -v : v) > 0 ? 'up' : 'dn'); };
      cell(tr, r.isin, 'hi'); const k = cell(tr, KIND[r.k][0]); k.style.color = KIND[r.k][1]; cell(tr, TT.dt(r.maturity), 'mu'); cell(tr, N(r.years, 1), 'r'); cell(tr, N(r.price), 'r mu'); cell(tr, (r.k === 'cpi' && isN(r.y) ? '≈' : '') + N(r.y) + '%', 'r yl'); bp(r.d1, true); bp(r.d30, true); bp(r.rc); cell(tr, N(r.tot) + (isN(r.tot) ? '%' : ''), 'r');
      const x = cell(tr, SN(r.ex), 'r'); if (isN(r.ex)) { x.classList.add(r.ex > 0 ? 'up' : 'dn'); const w = Math.abs(r.ex) / mx * 100; x.style.background = `linear-gradient(to left, ${r.ex > 0 ? 'rgba(46,230,107,.2)' : 'rgba(255,69,69,.2)'} ${w}%, transparent ${w}%)`; } bp(r.be); });
  });

  // ---------- card ----------
  function history(r) { // [{date, v}], label
    if (r.k === 'fix') return [rows('fi_bhist').filter((x) => x.isin === r.isin).map((x) => ({ date: x.date, v: x.y })), 'Yield to maturity'];
    if (r.k === 'cpi') return [r.src.hist.map((x) => ({ date: x.date, v: x.real })), 'Real yield'];
    if (r.k === 'bill') { const T = pT(r.maturity); return [rows('bills').filter((x) => isN(x[r.isin])).sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((x) => ({ date: x.tarih, v: (Math.pow(100 / x[r.isin], 365 * DAY / (T - pT(x.tarih))) - 1) * 100 })).filter((x) => { const d = new Date(pT(x.date)).getUTCDay(); return d && d !== 6; }), 'Yield']; }
    return [rows('frn').filter((x) => isN(x[r.isin])).sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((x) => ({ date: x.tarih, v: x[r.isin] })), 'Dirty price'];
  }
  window.TTbhist = (isin, k) => k === 'cpi' ? (() => { const l = rows('fi_linkers').find((r) => r.isin === isin); return l ? history({ isin, k, src: l }) : [[], '']; })() : history({ isin, k, maturity: new Date(window.FI.mat(isin)).toISOString().slice(0, 10) });
  dash.draw('bk-card', (box) => {
    box.replaceChildren(); const m = M(), r = picked(); if (!r) { box.textContent = 'Pick a bond in the table.'; return; }
    const A = (window.TTauct ? window.TTauct() : []).filter((x) => x.a.isin === r.isin), stock = A.length ? A[A.length - 1].a.stock : null, fx = r.k === 'fix', FI = window.FI, days = lab()[2];
    // title
    const h = el('div', 'bk-h'); h.append(el('b', null, r.isin)); const kd = el('span', null, KIND[r.k][0]); kd.style.color = KIND[r.k][1]; h.append(kd); const cp = fx || r.k === 'tl' || r.k === 'auc' ? r.src.coupon || r.src.cpn : r.k === 'cpi' ? r.src.coupon : null;
    h.append(el('span', 'mu', [cp ? N(cp) + '% ' + (r.k === 'cpi' ? 'real coupon' : fx ? 'coupon' : 'current coupon') : 'no coupon', 'matures ' + TT.dt(r.maturity), N(r.years, 1) + ' years', stock ? 'TRY ' + N(stock / 1e3, 0) + ' bn outstanding' : ''].filter(Boolean).join(' · '))); box.append(h);
    // verdict
    const v = el('p', 'bk-v'); const s = [];
    if (isN(r.ex)) s.push('Held for ' + days + ' it returns ' + N(r.tot) + '%, ' + N(Math.abs(r.ex)) + ' points ' + (r.ex >= 0 ? 'more' : 'less') + ' than overnight money, if ' + (r.k === 'cpi' ? 'its real yield stays put and inflation follows the CBRT survey' : fx || r.k === 'bill' ? 'the curve does not move' : 'its price keeps the same margin') + '.'); else s.push('It matures within ' + days + ' or too soon after to compare.');
    if (r.stale) s.push('The CBRT value has not been repriced for over a month, so these figures are only indicative.');
    if (isN(r.be)) s.push(r.be >= 0 ? 'Yields can rise ' + N(r.be, 0) + ' bp before overnight money wins' + (isN(r.usual) ? '; a usual move in that time is ' + N(r.usual, 0) + ' bp either way.' : '.') : 'Yields have to fall ' + N(-r.be, 0) + ' bp for it to catch up' + (isN(r.usual) ? '; a usual move in that time is ' + N(r.usual, 0) + ' bp either way.' : '.'));
    if (isN(r.rc) && Math.abs(r.rc) >= 15) s.push('It yields ' + N(Math.abs(r.rc), 0) + ' bp ' + (r.rc > 0 ? 'more' : 'less') + ' than the curve around it.'); if (isN(r.dm)) s.push('To maturity it pays ' + N(Math.abs(r.dm), 0) + ' bp a year ' + (r.dm >= 0 ? 'over' : 'below') + ' TLREF.'); if (r.k === 'cpi' && isN(r.src.be)) s.push('It beats a fixed bond of the same maturity if inflation averages more than ' + N(r.src.be, 1) + '% a year.'); v.textContent = s.join(' '); box.append(v);
    // numbers
    const kv = el('div', 'kv bk-kv'), add = (l, x, c, tone) => { const d = el('div'); d.append(el('div', 'l', l)); const y = el('div', 'v', x); if (isN(tone) && tone) y.classList.add(tone > 0 ? 'up' : 'dn'); d.append(y, el('div', 'c', c || ' ')); kv.append(d); };
    add('Yield', (r.k === 'cpi' ? '≈' : '') + N(r.y) + '%', isN(r.d1) ? SN(r.d1, 0) + ' bp 1D' + (isN(r.d30) ? ' · ' + SN(r.d30, 0) + ' bp 1M' : '') : r.k === 'tl' || r.k === 'auc' ? 'on the priced TLREF path' : ''); add(lab()[1] + ' return', N(r.tot) + (isN(r.tot) ? '%' : ''), 'overnight ' + N(m.cash.cash) + '%'); add('vs overnight', SN(r.ex) + (isN(r.ex) ? ' pp' : ''), 'after ' + days, r.ex);
    if (fx || r.k === 'bill') { add('Room', SN(r.be, 0) + (isN(r.be) ? ' bp' : ''), isN(r.usual) ? 'usual move ±' + N(r.usual, 0) : '', r.be); add('Carry + roll', N(r.c.carry) + ' ' + SN(r.c.roll), 'percent, ' + days); add('Mod. duration', N(r.src.mod_dur), 'DV01 TRY ' + N(r.src.dv01, 0) + ' per mn'); }
    else if (r.k === 'cpi') { add('Real yield', N(r.real) + '%', 'last repriced ' + (r.src.repriced ? TT.dt(r.src.repriced) : 'over 4 months ago')); add('Break-even', N(r.src.be, 1) + '%', 'inflation, fixed bond ' + N(r.src.nominal, 1) + '%'); add('Index ratio', N(r.src.ratio, 4), 'principal so far'); }
    else { add('Over TLREF', SN(r.dm, 0) + ' bp', 'a year, to maturity', r.dm); add('Fixed bond', N(r.src.fixed) + '%', 'same maturity: ' + SN(r.src.diff, 0) + ' bp'); add('Next coupon', TT.dt(r.src.next), N(r.src.cpn) + (r.k === 'tl' ? '% so far set or provisional' : '%')); }
    box.append(kv);
    // history
    const [H, hl] = history(r); if (H.length > 5) { const end = pT(H[H.length - 1].date), span = (end - pT(H[0].date)) / DAY, W = H.filter((x) => pT(x.date) >= end - st.win * DAY), cur = H[H.length - 1].v, pct = d3.mean(W, (x) => x.v <= cur ? 1 : 0) * 100;
      const hh = el('div', 'bk-sub'); hh.append(el('span', null, hl)); const sg = el('span', 'seg'); [[91, '3M'], [183, '6M'], [400, 'All']].forEach(([d, t]) => { const b = el('button', null, t); b.type = 'button'; b.setAttribute('aria-pressed', String(st.win === d)); b.onclick = () => { st.win = d; dash.draw('bk-card'); }; sg.append(b); }); hh.append(sg); if (r.k !== 'tl' && r.k !== 'auc') hh.append(el('span', 'mu', 'range ' + N(d3.min(W, (x) => x.v)) + '–' + N(d3.max(W, (x) => x.v)) + '% · at or above ' + N(pct, 0) + '% of days')); box.append(hh);
      const c = el('div', 'tt-chart'); c.style.minHeight = '150px'; box.append(c); const p = r.k === 'tl' || r.k === 'auc'; TT.chart(c, [{ name: hl, color: KIND[r.k][1], width: 1.8, values: W.map((x) => ({ x: TT.parseD(x.date), y: x.v })) }], { height: 150, yFmt: (y) => N(y, span < 60 || p || r.k === 'cpi' ? 1 : 0) + (p ? '' : '%'), tipFmt: (y) => N(y) + (p ? '' : '%') }); }
    // what if
    if (r.at) { box.append(el('div', 'bk-sub', 'If the curve moves within ' + days)); const t = el('table', 'tb'), a = t.createTHead().insertRow(), b = t.createTBody(), S = [-300, -200, -100, 0, 100, 200, 300]; a.appendChild(el('th', null, 'Move, bp')); S.forEach((x) => a.appendChild(el('th', 'r', SN(x, 0)))); const r1 = b.insertRow(), r2 = b.insertRow(); cell(r1, 'Return', 'mu'); cell(r2, 'vs overnight, pp', 'mu'); S.forEach((x) => { const y = r.at(x); cell(r1, N(y, 1) + '%', 'r'); const d = y - m.cash.cash; cell(r2, SN(d, 1), 'r ' + (d >= 0 ? 'up' : 'dn')); }); box.append(t); }
    // money
    if (isN(r.price) && isN(r.tot)) { const w = el('div', 'bk-sub'); w.append(el('span', null, 'In lira')); const i = el('input'); i.type = 'text'; i.inputMode = 'numeric'; i.value = N(st.amt, 0); i.setAttribute('aria-label', 'Amount invested, TRY'); w.append(i); const o = el('span', 'mu'); const go = () => { const x = st.amt; o.textContent = 'buys ' + N(x / r.price * 100, 0) + ' nominal · after ' + days + ': bond ' + N(x * (1 + r.tot / 100), 0) + ' · overnight ' + N(x * (1 + m.cash.cash / 100), 0) + ' · ' + SN(x * r.ex / 100, 0); }; go(); i.oninput = () => { const x = +i.value.replace(/[^\d]/g, ''); if (x > 0) { st.amt = x; go(); } }; i.onblur = () => { i.value = N(st.amt, 0); }; w.append(o); box.append(w); }
    // auctions
    if (A.length) { box.append(el('div', 'bk-sub', 'Auctions of this bond')); const w = el('div', 'tw'); w.style.maxHeight = '132px'; w.style.overflow = 'auto'; const t = el('table', 'tb sticky'), a = t.createTHead().insertRow(), b = t.createTBody(); const fl = r.k === 'tl' || r.k === 'auc'; ['Date', fl ? 'Price' : r.k === 'cpi' ? 'Real yield' : 'Yield', 'Over market, bp', 'Bid/cover', 'Sold, TRY bn', 'Demand'].forEach((x, i) => a.appendChild(el('th', i && i < 5 ? 'r' : null, x))); A.slice().reverse().forEach((x) => { const tr = b.insertRow(); cell(tr, TT.dt(x.a.date), 'mu'); cell(tr, fl ? N(x.a.px) : N(x.y) + '%', 'r'); cell(tr, SN(x.conc, 0), 'r'); cell(tr, N(x.cv) + '×', 'r'); cell(tr, N(x.a.sold / 1e3, 1), 'r'); cell(tr, x.verdict || '—', x.sum < 0 ? 'dn' : x.sum > 0 ? 'up' : 'mu'); }); w.append(t); box.append(w); }
  });

  // ---------- map ----------
  dash.draw('bk-map', (e) => { const m = M(); if (!m) { e.replaceChildren(); return; } const sel = picked(), R = m.rows.filter((r) => isN(r.ex) && (st.f === 'all' || r.k === st.f || (st.f === 'fix' && r.k === 'bill'))); if (!R.length) { e.replaceChildren(); return; }
    const S = Object.keys(KIND).map((k) => ({ name: KIND[k][0], color: KIND[k][1], dots: true, width: 0, values: R.filter((r) => r.k === k).map((r) => ({ x: r.years, y: r.ex })).sort((a, b) => a.x - b.x) })).filter((s) => s.values.length), X = [0, Math.ceil(d3.max(R, (r) => r.years))];
    S.push({ name: 'Overnight money', color: '#8a8a8a', width: 1, dash: true, values: X.map((x) => ({ x, y: 0 })) }); if (sel && isN(sel.ex) && R.includes(sel)) S.push({ name: sel.isin, color: '#ffffff', dots: true, width: 0, values: [{ x: sel.years, y: sel.ex }] });
    TT.xy(e, S, { height: 250, xFmt: (v) => N(v, 0) + 'Y', yFmt: (v) => SN(v, 1), tipX: (v) => N(v, 1) + ' years', tipY: (v) => SN(v) + ' pp vs overnight' }); });
  // charts inside a closed drawer have no width: draw them when it opens
  document.addEventListener('toggle', (e) => { if (e.target.matches && e.target.matches('details.bk-tools') && e.target.open) e.target.querySelectorAll('[data-draw]').forEach((x) => dash.draw(x.dataset.draw)); }, true);
})();
