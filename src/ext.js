// Additions: freight (NAVL), TÜİK foreign trade in USD (DTIC), foreign flows + reserves (FX/FLOW) and the global ALERT strip.
// FLOW and ALERT run on data the page already has (nonres, reserves, fxops, usd, xu100_hist, rates, bist).
// NAVL needs data/nav_q.txt + data/nav_h.txt (Borsa, us market); DTIC needs data/trade.txt (EVDS, monthly). Until they exist the panels say so.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a); // missing file → empty, not an error
  ['nav_q', 'nav_h'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  dash.loader('trade', { description: '', fn: opt(P.md()) });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || !isFinite(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const PC = (v) => isN(v) ? sgn(v) + N(Math.abs(v), 1) + '%' : '—';
  const SG = (v, d, u) => isN(v) ? sgn(v) + N(Math.abs(v), d) + (u || '') : '—';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.004); el.classList.toggle('dn', isN(v) && v < -0.004); };
  const D = (s) => TT.parseD(s);
  const empty = (el, msg) => { el.replaceChildren(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const tr = (tb) => { const t = tb.insertRow(); return (x, cls) => { const td = t.insertCell(); td.textContent = x; if (cls) td.className = cls; return td; }; };
  const byDate = (a, k) => a.slice().sort((x, y) => (x[k] < y[k] ? -1 : 1));
  const d10 = (s) => String(s).slice(0, 10);
  const pch = (a, b) => isN(a) && isN(b) && b ? (a / b - 1) * 100 : null;

  // ---------- 1. NAVL: freight & shipping equities ----------
  const NAV = { BDRY: ['Kuru dökme navlun (Capesize/Panamax/Supramax vadeli)', '#ffa028'], BWET: ['Tanker navlunu (ham petrol/ürün vadeli)', '#ff4545'], ZIM: ['ZIM · konteyner hattı', '#3cc8f0'], MATX: ['Matson · konteyner (Pasifik)', '#8a8aff'], DAC: ['Danaos · konteyner kiralama', '#c86bff'], SBLK: ['Star Bulk · dökme yük', '#e8e8e8'], FRO: ['Frontline · tanker', '#ff6b9a'] };
  const navHist = (s) => { const r = rows('nav_h').find((x) => x.symbol === s); return r && Array.isArray(r.data) ? r.data.filter((d) => isN(d.close)).map((d) => ({ date: d10(d.date), close: d.close })) : []; };
  dash.calc('nav_tbl', { inputs: ['nav_q', 'nav_h'], title: 'nav_tbl', fn: (q) => (q || []).filter((r) => NAV[r.symbol] && isN(r.current_price)).map((r) => {
    const h = navHist(r.symbol), px = r.current_price; const at = (days) => { if (!h.length) return null; const t = Date.parse(h[h.length - 1].date) - days * 864e5; const c = h.filter((x) => Date.parse(x.date) <= t); return c.length ? c[c.length - 1].close : null; };
    return { sym: r.symbol, name: NAV[r.symbol][0], color: NAV[r.symbol][1], px, hi: r.week_52_high, lo: r.week_52_low, m1: pch(px, at(30)), m3: pch(px, at(91)), y1: h.length ? pch(px, h[0].close) : null, hist: h };
  }) });
  const navOk = () => rows('nav_tbl').length > 0;
  const NAVMSG = 'Navlun verisi henüz yok: data/nav_q.txt ve data/nav_h.txt bekleniyor (Borsa, us: BDRY, BWET, ZIM, MATX, DAC, SBLK, FRO).';
  kv('nv-k-dry', () => { const r = rows('nav_tbl').find((x) => x.sym === 'BDRY'); return r && { text: N(r.px, 2) + ' $' }; });
  kv('nv-k-dry-c', () => { const r = rows('nav_tbl').find((x) => x.sym === 'BDRY'); return r && { text: 'kuru dökme navlun · 1A ' + PC(r.m1), tone: r.m1 }; });
  dash.draw('nv-tbl', (tb) => {
    tb.replaceChildren(); if (!navOk()) { const c = tr(tb); const td = c(NAVMSG, 'mu'); td.colSpan = 8; return; }
    rows('nav_tbl').forEach((r) => { const c = tr(tb); const s = c(r.sym); s.style.color = r.color; s.style.fontWeight = 700; c(r.name, 'hi'); c(N(r.px, 2), 'r yl'); tone(c(PC(r.m1), 'r'), r.m1); tone(c(PC(r.m3), 'r'), r.m3); tone(c(PC(r.y1), 'r'), r.y1);
      const pos = isN(r.hi) && isN(r.lo) && r.hi > r.lo ? (r.px - r.lo) / (r.hi - r.lo) * 100 : null; c(isN(pos) ? N(pos, 0) + '%' : '—', 'r mu'); c(N(r.lo, 2) + ' – ' + N(r.hi, 2), 'r mu'); });
  });
  dash.draw('nv-chart', (el) => {
    if (!navOk()) return empty(el, NAVMSG);
    TT.chart(el, rows('nav_tbl').filter((r) => r.hist.length).map((r) => ({ name: r.sym, color: r.color, width: ['BDRY', 'BWET'].includes(r.sym) ? 2.6 : 1.2, dash: !['BDRY', 'BWET'].includes(r.sym), values: r.hist.map((d) => ({ x: D(d.date), y: d.close / r.hist[0].close * 100 })) })),
      { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '100' }] });
  });

  // ---------- 2. DTIC: TÜİK foreign trade, USD ----------
  // EVDS series (monthly). Columns are matched by name, so the exact codes can change without touching this file.
  dash.calc('dt_trade', { inputs: ['trade'], title: 'dt_trade', fn: (r) => {
    r = byDate((r || []).filter((x) => x.tarih), 'tarih'); if (!r.length) return [];
    const cols = Object.keys(r[0]);
    const pick = (re, not) => cols.find((c) => re.test(c) && !(not && not.test(c)));
    const ce = pick(/IHRACAT|IHR|EXPORT/i, /BIRIM|DEGER_END|MIKTAR|UNIT/i), ci = pick(/ITHALAT|ITH|IMPORT/i, /BIRIM|DEGER_END|MIKTAR|UNIT/i);
    if (!ce || !ci) return [];
    const med = d3.median(r, (x) => x[ce]); const div = [1, 1e3, 1e6, 1e9].find((d) => med / d < 60) || 1e9; // → $bn/month
    const o = r.filter((x) => isN(x[ce]) && isN(x[ci])).map((x) => ({ date: x.tarih, m: x.tarih.slice(0, 7), exp: x[ce] / div, imp: x[ci] / div }));
    o.forEach((x, i) => { const y = o.find((z) => z.m === (+x.m.slice(0, 4) - 1) + x.m.slice(4)); x.exp_y = y ? pch(x.exp, y.exp) : null; x.imp_y = y ? pch(x.imp, y.imp) : null; x.bal = x.exp - x.imp; x.cov = x.exp / x.imp * 100;
      if (i >= 11) { const w = o.slice(i - 11, i + 1); x.exp12 = d3.sum(w, (z) => z.exp); x.imp12 = d3.sum(w, (z) => z.imp); x.bal12 = x.exp12 - x.imp12; } });
    return o;
  } });
  const DTMSG = 'TÜİK dış ticaret verisi henüz yok: data/trade.txt bekleniyor (EVDS, aylık ihracat ve ithalat toplamı, USD).';
  dash.draw('dt-usd', (el) => {
    const t = rows('dt_trade'); if (!t.length) return empty(el, DTMSG);
    const f = (k, n, c, w, ds) => ({ name: n, color: c, width: w, dash: ds, values: t.filter((x) => isN(x[k])).map((x) => ({ x: D(x.date), y: x[k] })) });
    TT.chart(el, [f('exp12', 'İhracat 12A', '#2ee66b', 2.4), f('imp12', 'İthalat 12A', '#ff6b6b', 2.4), f('bal12', 'Dış ticaret dengesi 12A', '#ffd23c', 1.6, true)], { height: 230, yFmt: (v) => '$' + N(v, 0) + 'mr', tipFmt: (v) => '$' + N(v, 1) + 'mr', refs: [{ y: 0, label: '0' }] });
  });
  dash.draw('dt-tbl', (tb) => {
    tb.replaceChildren(); const t = rows('dt_trade'); if (!t.length) { const c = tr(tb); const td = c(DTMSG, 'mu'); td.colSpan = 8; return; }
    const ton = (window.TTship && window.TTship.mon) || [];
    t.slice().reverse().slice(0, 13).forEach((x) => { const c = tr(tb); const s = ton.find((z) => z.m === x.m);
      c(x.m, 'hi'); c(N(x.exp, 1), 'r yl'); tone(c(PC(x.exp_y), 'r'), x.exp_y); c(N(x.imp, 1), 'r'); tone(c(PC(x.imp_y), 'r'), -(x.imp_y || 0)); tone(c(SG(x.bal, 1), 'r'), x.bal); c(N(x.cov, 1) + '%', 'r');
      const gap = s && isN(s.exp_y) && isN(x.exp_y) ? x.exp_y - s.exp_y : null; c(s ? PC(s.exp_y) : '—', 'r mu'); c(isN(gap) ? SG(gap, 1, ' puan') : '—', 'r mu'); });
  });
  kv('dt-k-last', () => { const t = rows('dt_trade'); const x = t[t.length - 1]; return x && { text: '$' + N(x.exp, 1) + 'mr' }; });
  kv('dt-k-last-c', () => { const t = rows('dt_trade'); const x = t[t.length - 1]; return x && { text: 'ihracat ' + x.m + ' · yıllık ' + PC(x.exp_y), tone: x.exp_y }; });

  // ---------- 3–4. FLOW: foreign flows + reserves ----------
  const nearest = (arr, date) => { let b = null; for (const x of arr) { if (x.date <= date) b = x; else break; } return b; };
  dash.calc('fl_week', { inputs: ['nonres', 'reserves', 'fx_ops', 'usd', 'xu100_hist'], title: 'fl_week', fn: (nr, rz, ops, usd, xu) => {
    nr = byDate((nr || []).filter((x) => isN(x.gdds_stock)), 'tarih'); rz = byDate((rz || []).filter((x) => isN(x.toplam)), 'tarih');
    const U = byDate((usd || []).filter((x) => isN(x.close)).map((x) => ({ date: d10(x.date), close: x.close })), 'date');
    const X = byDate((xu || []).filter((x) => isN(x.close)).map((x) => ({ date: d10(x.date), close: x.close })), 'date');
    const O = (ops || []).slice();
    const dates = Array.from(new Set(nr.map((x) => x.tarih).concat(rz.map((x) => x.tarih)))).sort();
    let prev = null;
    return dates.map((d) => {
      const n = nr.find((x) => x.tarih === d), z = rz.find((x) => x.tarih === d), sw = nearest(O, d);
      const o = { date: d, bond_stock: n ? n.gdds_stock / 1000 : null, bond_flow: n && isN(n.gdds_flow) ? n.gdds_flow / 1000 : null, eq_stock: n && isN(n.equity_stock) ? n.equity_stock / 1000 : null, eb_stock: n && isN(n.eurobond_stock) ? n.eurobond_stock / 1000 : null,
        gross: z ? z.toplam / 1000 : null, gold: z && isN(z.altin) ? z.altin / 1000 : null, fx: z && isN(z.doviz) ? z.doviz / 1000 : null, swap: sw && isN(sw.swap_buy) ? sw.swap_buy : null };
      o.ex_swap = isN(o.gross) ? o.gross - (o.swap || 0) : null;
      if (prev) {
        o.d_gross = isN(o.gross) && isN(prev.gross) ? o.gross - prev.gross : null; o.d_exswap = isN(o.ex_swap) && isN(prev.ex_swap) ? o.ex_swap - prev.ex_swap : null;
        o.d_gold = isN(o.gold) && isN(prev.gold) ? o.gold - prev.gold : null; o.d_fx = isN(o.fx) && isN(prev.fx) ? o.fx - prev.fx : null;
        // equity: stock change minus price effect (BIST 100 in USD) ≈ net purchases by non-residents
        const x1 = nearest(X, d), x0 = nearest(X, prev.date), u1 = nearest(U, d), u0 = nearest(U, prev.date);
        if (isN(o.eq_stock) && isN(prev.eq_stock) && x1 && x0 && u1 && u0 && x1.date > prev.date) { const r = (x1.close / u1.close) / (x0.close / u0.close) - 1; o.eq_flow = o.eq_stock - prev.eq_stock * (1 + r); o.xu_usd = r * 100; }
      }
      prev = o; return o;
    });
  } });
  const FL = () => rows('fl_week'), FLL = () => { const f = FL(); return f[f.length - 1]; };
  const sumN = (k, n) => d3.sum(FL().slice(-n), (x) => x[k] || 0);
  kv('fl-k-bond', () => { const x = FLL(); return x && isN(x.bond_flow) && { text: SG(x.bond_flow * 1000, 0, ' mn $') }; });
  kv('fl-k-bond-c', () => { const x = FLL(); return x && { text: 'yabancı DİBS, hafta ' + TT.dt(x.date) + ' · 4H ' + SG(sumN('bond_flow', 4), 2, ' mr $'), tone: x.bond_flow }; });
  kv('fl-k-eq', () => { const x = FL().filter((r) => isN(r.eq_flow)).pop(); return x && { text: SG(x.eq_flow * 1000, 0, ' mn $') }; });
  kv('fl-k-eq-c', () => { const x = FL().filter((r) => isN(r.eq_flow)).pop(); return x && { text: 'yabancı hisse, fiyat etkisi hariç (tahmin) · 4H ' + SG(sumN('eq_flow', 4), 2, ' mr $'), tone: x.eq_flow }; });
  kv('fl-k-res', () => { const x = FL().filter((r) => isN(r.gross)).pop(); return x && { text: '$' + N(x.gross, 1) + 'mr' }; });
  kv('fl-k-res-c', () => { const x = FL().filter((r) => isN(r.gross)).pop(); return x && { text: 'brüt rezerv · haftalık ' + SG(x.d_gross, 1, ' mr $') + ' · 4H ' + SG(sumN('d_gross', 4), 1), tone: x.d_gross }; });
  kv('fl-k-ex', () => { const x = FL().filter((r) => isN(r.ex_swap)).pop(); return x && { text: '$' + N(x.ex_swap, 1) + 'mr' }; });
  kv('fl-k-ex-c', () => { const x = FL().filter((r) => isN(r.ex_swap)).pop(); return x && { text: 'brüt − TCMB alım yönlü swap stoku ($' + N(x.swap || 0, 1) + 'mr)' }; });
  dash.draw('fl-flows', (el) => {
    const f = FL().filter((x) => isN(x.bond_flow) || isN(x.eq_flow)); if (!f.length) return empty(el, 'Veri yok.');
    TT.chart(el, [{ name: 'DİBS akışı, mr $', color: '#3cc8f0', width: 2.2, dots: true, values: f.map((x) => ({ x: D(x.date), y: x.bond_flow })) }, { name: 'Hisse akışı (fiyat etkisi hariç), mr $', color: '#ffa028', width: 2.2, dots: true, values: f.map((x) => ({ x: D(x.date), y: isN(x.eq_flow) ? x.eq_flow : null })) }],
      { height: 230, yFmt: (v) => N(v, 1), tipFmt: (v) => SG(v, 2, ' mr $'), refs: [{ y: 0, label: '0' }] });
  });
  dash.draw('fl-stocks', (el) => {
    const f = FL().filter((x) => isN(x.bond_stock)); if (!f.length) return empty(el, 'Veri yok.');
    const s = (k, n, c, w) => ({ name: n, color: c, width: w, values: f.filter((x) => isN(x[k])).map((x) => ({ x: D(x.date), y: x[k] })) });
    TT.chart(el, [s('eq_stock', 'Hisse', '#ffa028', 2), s('eb_stock', 'Eurobond', '#c86bff', 1.6), s('bond_stock', 'DİBS', '#3cc8f0', 2)], { height: 230, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + 'mr' });
  });
  dash.draw('fl-res', (el) => {
    const f = FL().filter((x) => isN(x.gross)); if (!f.length) return empty(el, 'Veri yok.');
    const s = (k, n, c, w, ds) => ({ name: n, color: c, width: w, dash: ds, values: f.filter((x) => isN(x[k])).map((x) => ({ x: D(x.date), y: x[k] })) });
    TT.chart(el, [s('gross', 'Brüt rezerv', '#ffd23c', 2.4), s('ex_swap', 'Swap hariç (yaklaşık)', '#2ee66b', 1.8, true), s('fx', 'Döviz', '#3cc8f0', 1.4), s('gold', 'Altın', '#ffa028', 1.4)], { height: 230, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + 'mr' });
  });
  dash.draw('fl-tbl', (tb) => {
    tb.replaceChildren();
    FL().slice().reverse().slice(0, 12).forEach((x) => { const c = tr(tb);
      c(TT.dt(x.date), 'hi'); tone(c(SG(isN(x.bond_flow) ? x.bond_flow * 1000 : null, 0), 'r'), x.bond_flow); tone(c(SG(isN(x.eq_flow) ? x.eq_flow * 1000 : null, 0), 'r'), x.eq_flow); tone(c(PC(x.xu_usd), 'r mu'), x.xu_usd);
      c(isN(x.gross) ? N(x.gross, 1) : '—', 'r yl'); tone(c(SG(x.d_gross, 2), 'r'), x.d_gross); tone(c(SG(x.d_gold, 2), 'r mu'), x.d_gold); tone(c(SG(x.d_fx, 2), 'r mu'), x.d_fx); c(isN(x.ex_swap) ? N(x.ex_swap, 1) : '—', 'r'); });
  });

  // ---------- 5. ALERT strip (global) ----------
  dash.loader('stories', { description: '', fn: (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : window.TTparse.tsv(a) });
  // Headline stories (scripts/stories.py) rotate: weight-3 stories always run; the rest are a window of 10 that moves by 5 every 30 minutes.
  const SLOT = 30 * 60 * 1000;
  function stories() {
    const all = rows('stories').filter((x) => x.headline);
    const fixed = all.filter((x) => Number(x.weight) >= 3), pool = all.filter((x) => Number(x.weight) < 3).sort((p, q) => Number(q.weight) - Number(p.weight) || String(p.id).localeCompare(String(q.id)));
    const slot = Math.floor(Date.now() / SLOT), n = pool.length, k = Math.min(10, n), pick = [];
    for (let i = 0; i < k; i += 1) pick.push(pool[(slot * 5 + i) % n]);
    return fixed.concat(pick).map((x) => ({ lv: 'story', k: String(x.tag), t: String(x.headline), src: String(x.src || 'veri'), page: x.page, fn: x.fn }));
  }
  const ymd = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const TT_today = () => ymd(new Date());
  const TT_ago = (n) => ymd(new Date(Date.now() - n * 864e5));
  const TH = { usd: 0.75, xu: 3, tlref_bp: 50, res_bn: 3, bond_mn: 500, eq_mn: 300, chk: 15 };
  // News-style Turkish: number + case suffix ("%29,77'ye", "142 milyar dolardan"), month locatives
  const WD = { 1: 'bir', 2: 'iki', 3: 'üç', 4: 'dört', 5: 'beş', 6: 'altı', 7: 'yedi', 8: 'sekiz', 9: 'dokuz', 10: 'on', 20: 'yirmi', 30: 'otuz', 40: 'kırk', 50: 'elli', 60: 'altmış', 70: 'yetmiş', 80: 'seksen', 90: 'doksan' };
  const CS = { bir: ["'e", "'de", "'den"], iki: ["'ye", "'de", "'den"], 'üç': ["'e", "'te", "'ten"], 'dört': ["'e", "'te", "'ten"], 'beş': ["'e", "'te", "'ten"], 'altı': ["'ya", "'da", "'dan"],
    yedi: ["'ye", "'de", "'den"], sekiz: ["'e", "'de", "'den"], dokuz: ["'a", "'da", "'dan"], on: ["'a", "'da", "'dan"], yirmi: ["'ye", "'de", "'den"], otuz: ["'a", "'da", "'dan"],
    'kırk': ["'a", "'ta", "'tan"], elli: ["'ye", "'de", "'den"], 'altmış': ["'a", "'ta", "'tan"], 'yetmiş': ["'e", "'te", "'ten"], seksen: ["'e", "'de", "'den"], doksan: ["'a", "'da", "'dan"],
    'yüz': ["'e", "'de", "'den"], bin: ["'e", "'de", "'den"], milyon: ["'a", "'da", "'dan"], 'sıfır': ["'a", "'da", "'dan"] };
  const lastWord = (txt) => { const t = String(txt).replace(/[.%+−\s]/g, ''); const [i, f] = t.split(','); const part = f && f.replace(/0+$/, '') ? f.replace(/0+$/, '') : i; const n = parseInt(part, 10) || 0;
    return !n ? 'sıfır' : n % 10 ? WD[n % 10] : n % 100 ? WD[n % 100] : n % 1000 ? 'yüz' : n % 1e6 ? 'bin' : 'milyon'; };
  const EK = (txt, c) => txt + CS[lastWord(txt)][{ e: 0, de: 1, den: 2 }[c]];
  const PCT = (v, d) => '%' + N(Math.abs(v), d == null ? 1 : d);
  const NAMES = { 'USD/TRY': ['Dolar/TL', 4], 'EUR/TRY': ['Euro/TL', 4], 'GBP/TRY': ['Sterlin/TL', 4], 'EUR/USD': ['Euro/dolar paritesi', 4], 'DXY': ['Dolar endeksi', 2], 'Gram altın': ['Gram altın', 2, ' liradan'],
    'Ons altın': ['Altının onsu', 2, ' dolardan'], 'Gümüş': ['Gümüşün onsu', 2, ' dolardan'], 'Platin': ['Platinin onsu', 2, ' dolardan'], 'Brent': ["Brent petrolün varili", 2, ' dolardan'],
    'BIST 100': ['BIST 100 endeksi', 0, ' puandan'], 'BIST 30': ['BIST 30 endeksi', 0, ' puandan'], 'S&P 500': ["ABD'de S&P 500 endeksi", 0, ' puandan'], 'Nasdaq 100': ['Nasdaq 100 endeksi', 0, ' puandan'],
    'DAX': ["Almanya'da DAX endeksi", 0, ' puandan'], 'Bitcoin': ['Bitcoin', 0, ' dolardan'] };
  const CTRY = { TR: "Türkiye'de", US: "ABD'de", EU: "Euro Bölgesi'nde", DE: "Almanya'da", GB: "İngiltere'de", JP: "Japonya'da", CN: "Çin'de" };
  const AYS = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const TRD = (d) => { const m = /(\d{4})-(\d{2})-(\d{2})/.exec(String(d)); return m ? (+m[3]) + ' ' + AYS[+m[2]] : String(d); };
  function alerts() {
    const a = [], seenA = new Set(); const add = (lv, k, t, src, url) => { const key = k + '|' + t; if (seenA.has(key)) return; seenA.add(key); a.push({ lv, k, t, src: src || 'veri', url }); };
    const u = byDate(rows('usd').filter((x) => isN(x.close)), 'date');
    if (u.length > 1) { const r = pch(u[u.length - 1].close, u[u.length - 2].close); if (Math.abs(r) >= TH.usd) add('high', 'DOLAR/TL', 'Dolar/TL günlük bazda ' + PCT(r, 2) + ' ' + (r > 0 ? 'yükselerek ' : 'düşerek ') + EK(N(u[u.length - 1].close, 4), 'e') + ' ' + (r > 0 ? 'çıktı.' : 'geriledi.'));
      const w = u.length > 5 ? pch(u[u.length - 1].close, u[u.length - 6].close) : null; if (isN(w) && Math.abs(w) >= 2) add('medium', 'DOLAR/TL', 'Dolar/TL son beş işlem gününde ' + PCT(w) + (w > 0 ? ' değer kazandı; TL üzerindeki baskı sürüyor.' : ' geriledi; TL toparlanıyor.')); }
    const b = rows('bist')[0]; if (b && isN(b.change_percent) && Math.abs(b.change_percent) >= TH.xu) add(Math.abs(b.change_percent) >= 5 ? 'high' : 'medium', 'BORSA', "Borsa İstanbul'da BIST 100 endeksi günü " + PCT(b.change_percent) + (b.change_percent > 0 ? ' yükselişle ' : ' düşüşle ') + EK(N(b.value, 0), 'den') + ' puandan tamamladı.');
    const rt = byDate(rows('rates').filter((x) => isN(x.tlref)), 'tarih'); if (rt.length > 1) { const d = (rt[rt.length - 1].tlref - rt[rt.length - 2].tlref) * 100; if (Math.abs(d) >= TH.tlref_bp) add('high', 'TLREF', 'Gecelik referans faiz TLREF bir günde ' + N(Math.abs(d), 0) + ' baz puan ' + (d > 0 ? 'yükselerek ' : 'düşerek ') + EK(PCT(rt[rt.length - 1].tlref, 2), 'e') + (d > 0 ? ' çıktı; fonlama koşulları sıkılaştı.' : ' indi; fonlama koşulları gevşedi.')); }
    const f = FL(); const x = f.filter((r) => isN(r.d_gross)).pop();
    if (x && Math.abs(x.d_gross) >= TH.res_bn) add(x.d_gross < 0 ? 'high' : 'low', 'TCMB REZERV', 'TCMB brüt rezervleri ' + TRD(x.date) + ' ile biten haftada ' + N(Math.abs(x.d_gross), 1) + ' milyar dolar ' + (x.d_gross < 0 ? 'eridi.' : 'arttı.'));
    const r4 = f.slice(-4).filter((r) => isN(r.d_gross)); if (r4.length === 4 && d3.sum(r4, (r) => r.d_gross) <= -10) add('high', 'TCMB REZERV', 'Rezervlerdeki erime son dört haftada ' + N(Math.abs(d3.sum(r4, (r) => r.d_gross)), 1) + ' milyar dolara ulaştı.');
    const y = f.filter((r) => isN(r.bond_flow)).pop(); if (y && Math.abs(y.bond_flow * 1000) >= TH.bond_mn) add(y.bond_flow < 0 ? 'medium' : 'low', 'YABANCI', 'Yabancı yatırımcılar geçen hafta devlet tahvillerinde ' + N(Math.abs(y.bond_flow * 1000), 0) + ' milyon dolarlık net ' + (y.bond_flow < 0 ? 'satış yaptı.' : 'alım yaptı.'));
    const e = f.filter((r) => isN(r.eq_flow)).pop(); if (e && Math.abs(e.eq_flow * 1000) >= TH.eq_mn) add(e.eq_flow < 0 ? 'medium' : 'low', 'YABANCI', 'Yabancıların hisse senedi piyasasında geçen hafta fiyat etkisinden arındırılmış ' + N(Math.abs(e.eq_flow * 1000), 0) + ' milyon dolarlık net ' + (e.eq_flow < 0 ? 'satış yaptığı' : 'alım yaptığı') + ' tahmin ediliyor.');
    const S = window.TTship; if (S && S.chk) S.chk.forEach((c) => { if (isN(c.yoy) && Math.abs(c.yoy) >= TH.chk * (c.id === 'chokepoint3' ? 1 : 2)) add(c.id === 'chokepoint3' || c.id === 'chokepoint6' ? 'medium' : 'low', 'DENİZ TRAFİĞİ', 'Gemi geçişleri ' + c.name + ' hattında geçen yılın ' + PCT(c.yoy, 0) + ' ' + (c.yoy < 0 ? 'altında' : 'üzerinde') + ' seyrediyor; son yedi günün ortalaması günde ' + N(c.n7, 0) + ' gemi.'); });
    if (S && S.tr) { const l = S.tr[S.tr.length - 1], p = S.tr.find((z) => z.t === l.t - 364 * 864e5); const r = p ? pch(l.export_7, p.export_7) : null; if (isN(r) && Math.abs(r) >= 20) add('low', 'DENİZ İHRACATI', "Türkiye'nin deniz yoluyla ihracat tonajı geçen yıla göre " + PCT(r, 0) + (r > 0 ? ' arttı.' : ' azaldı.')); }
    const nv = rows('nav_tbl').find((z) => z.sym === 'BDRY'); if (nv && isN(nv.m1) && Math.abs(nv.m1) >= 20) add('low', 'NAVLUN', 'Kuru yük navlunları son bir ayda ' + PCT(nv.m1, 0) + (nv.m1 > 0 ? ' yükseldi; ithal hammadde taşıma maliyeti artıyor.' : ' düştü.'));
    // ---- live and frequently refreshed data (band every 5 min, heat maps every 15 min, KAP hourly, news hourly)
    const BAND = { 'USD/TRY': [0.5, 1], 'EUR/TRY': [0.8, 1.5], 'GBP/TRY': [1, 2], 'EUR/USD': [0.8, 1.5], 'DXY': [0.8, 1.5], 'Gram altın': [2, 3.5], 'Ons altın': [2, 3.5], 'Gümüş': [3, 5],
      'Platin': [3, 5], 'Brent': [3, 5], 'BIST 100': [2.5, 4], 'BIST 30': [2.5, 4], 'S&P 500': [1.5, 3], 'Nasdaq 100': [2, 3.5], 'DAX': [1.5, 3], 'Bitcoin': [5, 8] };
    rows('band').forEach((r) => { const th = BAND[r.label], nm = NAMES[r.label]; if (!th || !nm || !isN(r.chg_pct)) return; const m = Math.abs(r.chg_pct); if (m < th[0]) return;
      const px = N(r.price, nm[1]), up = r.chg_pct > 0;
      add(m >= th[1] ? 'high' : 'medium', String(r.label).toLocaleUpperCase('tr-TR'), nm[0] + ' günlük ' + PCT(r.chg_pct) + (up ? ' yükselişle ' : ' düşüşle ') + (nm[2] ? px + nm[2] : EK(px, 'den')) + ' işlem görüyor.', 'canlı'); });
    const vix = rows('volq1').find((r) => r.symbol === '^VIX'); if (vix && isN(vix.current_price) && vix.current_price >= 20) add(vix.current_price >= 25 ? 'high' : 'medium', 'VIX', "Wall Street'in korku endeksi VIX " + EK(N(vix.current_price, 1), 'e') + (vix.current_price >= 25 ? ' yükseldi; piyasalarda stres belirginleşti.' : ' çıktı; yatırımcılar tedirgin.'), 'canlı');
    const heat = (id, label, loc, th) => {
      const h = rows(id).filter((r) => r.symbol && isN(r.chg1d)); if (!h.length) return;
      const up = h.filter((r) => r.chg1d >= th).sort((p, q) => q.chg1d - p.chg1d).slice(0, 4), dn = h.filter((r) => r.chg1d <= -th).sort((p, q) => p.chg1d - q.chg1d).slice(0, 4);
      if (up.length) add(up[0].chg1d >= 2 * th ? 'medium' : 'low', label + ' ▲', loc + ' günün yıldızları: ' + up.map((r) => r.symbol + ' ' + PCT(r.chg1d)).join(', ') + ' değer kazandı.', 'ısı');
      if (dn.length) add(dn[0].chg1d <= -2 * th ? 'high' : 'medium', label + ' ▼', loc + ' satış baskısı: ' + dn.map((r) => r.symbol + ' ' + PCT(r.chg1d)).join(', ') + ' değer kaybetti.', 'ısı');
      const v = h.filter((r) => isN(r.relvol) && r.relvol >= 3).sort((p, q) => q.relvol - p.relvol).slice(0, 3); if (v.length) add('low', label + ' HACİM', v.map((r) => r.symbol).join(', ') + (v.length > 1 ? ' hisselerinde' : ' hissesinde') + ' işlem hacmi olağanın ' + N(v[0].relvol, 1) + ' katına kadar çıktı.', 'ısı');
      const gc = h.filter((r) => r.cross === 'golden').map((r) => r.symbol), dc = h.filter((r) => r.cross === 'death').map((r) => r.symbol);
      if (gc.length) add('low', 'ALTIN KESİŞİM', loc + ' ' + gc.slice(0, 5).join(', ') + (gc.length > 1 ? ' hisselerinde' : ' hissesinde') + " 50 günlük ortalama 200 günlüğü yukarı kesti; teknik analistler bunu yükseliş sinyali olarak okuyor.", 'ısı');
      if (dc.length) add('low', 'ÖLÜM KESİŞİMİ', loc + ' ' + dc.slice(0, 5).join(', ') + (dc.length > 1 ? ' hisselerinde' : ' hissesinde') + ' 50 günlük ortalama 200 günlüğün altına indi.', 'ısı');
    };
    heat('heat_bist', 'BIST 100', "BIST 100'de", 5); heat('heat_ndx', 'NASDAQ', "Nasdaq'ta", 5);
    const bx = rows('heat_bistx').filter((r) => isN(r.relvol)).sort((p, q) => q.relvol - p.relvol)[0]; if (bx && bx.relvol >= 4) add('low', 'BIST 100 DIŞI', 'BIST 100 dışında günün hacim lideri ' + bx.symbol + ': işlem hacmi ortalamanın ' + N(bx.relvol, 1) + ' katına çıktı, hisse günü ' + PCT(bx.chg1d) + (bx.chg1d >= 0 ? ' yükselişle' : ' düşüşle') + ' geçiriyor.', 'ısı');
    const fa = rows('fa_bist'); if (fa.length) { const fm = new Map(fa.map((r) => [String(r.symbol), r]));
      const st = rows('heat_bist').filter((r) => isN(r.rating) && fm.has(String(r.symbol)) && isN(fm.get(String(r.symbol)).fscore)).map((r) => ({ s: r.symbol, c: 0.5 * r.rating + 0.5 * (fm.get(String(r.symbol)).fscore - 50) / 50 }));
      const top = st.filter((x) => x.c > 0.5).sort((p, q) => q.c - p.c).slice(0, 4); if (top.length) add('low', 'TEMEL+TEKNİK', top.map((x) => x.s).join(', ') + ' hem bilanço hem fiyat göstergelerinde güçlü sinyal veriyor.', 'skor'); }
    const today = TT_today();
    const kap = rows('kap').filter((r) => String(r.date) === today);
    const KAPT = [['Birleşme', 'high', 'birleşme'], ['Halka arz', 'medium', 'halka arz'], ['Sermaye', 'medium', 'sermaye artırımı'], ['Temettü', 'medium', 'kâr payı'], ['Ortak işlemi', 'medium', 'ortak işlemi'],
      ['Geri alım', 'low', 'pay geri alımı'], ['Yeni iş', 'low', 'yeni iş ilişkisi'], ['Yatırım', 'low', 'yatırım'], ['Satış', 'low', 'varlık satışı']];
    KAPT.forEach(([t, lv, w]) => { const c = [...new Set(kap.filter((r) => r.type === t).map((r) => r.code))]; if (c.length) add(lv, 'KAP', c.length === 1 ? c[0] + ", KAP'a " + w + ' açıklaması yaptı.' : c.slice(0, 6).join(', ') + (c.length > 6 ? ' ve ' + (c.length - 6) + ' şirket daha' : '') + " bugün KAP'a " + w + ' bildirimi gönderdi.', 'kap'); });
    const HOT = /faiz|enflasyon|TÜFE|dolar|kur\b|Merkez Bankası|TCMB|rezerv|zam|vergi|borsa|BIST|petrol|altın|savaş|ateşkes|saldırı|deprem|seçim|Fed\b|ECB|yaptırım|grev|iflas|rekor|kriz|resesyon|tarife|gümrük|asgari ücret|not (artırımı|indirimi)|Moody|Fitch|S&P/i;
    const NOISE = /öldür|cinayet|bıçak|kaza|maç|gol|transfer|magazin/i;
    rows('gundem').filter((r) => r.category !== 'Spor' && String(r.date) >= TT_ago(1) && HOT.test(r.headline) && !NOISE.test(r.headline)).slice(0, 5)
      .forEach((r) => add('low', 'GÜNDEM', r.headline + ' (' + (r.source || r.category) + ')', 'haber', r.url));
    ['cal_this', 'cal_global'].forEach((id) => rows(id).filter((r) => String(r.date) === today && r.importance === 'high' && r.actual != null && String(r.actual) !== '').slice(0, 4)
      .forEach((r) => add('medium', 'VERİ', (CTRY[r.country] || r.country + ':') + ' ' + String(r.event).replace(/\s*\(-\)\s*$/, '').replace(/\s+/g, ' ') + ' ' + r.actual + ' olarak açıklandı' + (r.forecast != null && String(r.forecast) !== '' ? '; beklenti ' + r.forecast + ' idi' : '') + (r.previous != null && String(r.previous) !== '' ? ', önceki değer ' + r.previous : '') + '.', 'takvim')));
    const o = { high: 0, medium: 1, low: 2 }; return a.sort((p, q) => o[p.lv] - o[q.lv]);
  }
  window.TTalerts = alerts;
  const notifyOn = () => { try { return localStorage.getItem('tl-notify') === '1'; } catch (e) { return false; } };
  function notify(list) {
    if (!notifyOn() || !('Notification' in window) || Notification.permission !== 'granted') return;
    let seen = {}; try { seen = JSON.parse(localStorage.getItem('tl-seen') || '{}'); } catch (e) { /* ignore */ }
    list.filter((x) => x.lv !== 'low').forEach((x) => { const key = x.k + '|' + x.t; if (seen[key]) return; seen[key] = Date.now(); try { new Notification('Ağababa · ' + x.k, { body: x.t, tag: key }); } catch (e) { /* ignore */ } });
    Object.keys(seen).forEach((k) => { if (Date.now() - seen[k] > 7 * 864e5) delete seen[k]; });
    try { localStorage.setItem('tl-seen', JSON.stringify(seen)); } catch (e) { /* ignore */ }
  }
  // Ticker: one item steps to the left edge, then holds for HOLD ms so it can be read; hover pauses. Rebuilt on every data update, keeping the item on screen.
  const HOLD = 5000, MOVE = 700; let tick = null, curKey = '';
  const keyOf = (x) => x.k + '|' + x.t;
  // About one item in three carries the agency byline; stable per headline (simple string hash)
  const sig = (k) => { let h = 0; for (let i = 0; i < k.length; i += 1) h = (h * 31 + k.charCodeAt(i)) | 0; return Math.abs(h) % 3 === 0; };
  function runTicker(view, track) {
    clearTimeout(tick);
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = () => {
      if (!track.isConnected) return;
      if (track.scrollWidth <= view.clientWidth + 4 || track.children.length < 2) { tick = setTimeout(step, HOLD); return; }
      if (view.matches(':hover')) { tick = setTimeout(step, 400); return; }
      const first = track.firstElementChild, w = first.getBoundingClientRect().width + 28;
      const done = () => { track.style.transition = 'none'; track.style.transform = 'translateX(0)'; track.appendChild(first); curKey = track.firstElementChild.dataset.key || ''; tick = setTimeout(step, HOLD); };
      if (reduce) { done(); return; }
      track.style.transition = 'transform ' + MOVE + 'ms ease-in-out'; track.style.transform = 'translateX(' + (-w) + 'px)';
      tick = setTimeout(done, MOVE + 20);
    };
    tick = setTimeout(step, HOLD);
  }
  let lastSlot = Math.floor(Date.now() / SLOT);
  setInterval(() => { const sl = Math.floor(Date.now() / SLOT); if (sl !== lastSlot) { lastSlot = sl; window.TTredraw && window.TTredraw('al-strip'); } }, 60000);
  dash.draw('al-strip', (el) => {
    const al = alerts(), st = stories(); el.replaceChildren();
    // critical alerts first, then stories and the other alerts alternating
    const hiA = al.filter((x) => x.lv === 'high'), rest = al.filter((x) => x.lv !== 'high'), mix = [];
    for (let i = 0; i < Math.max(rest.length, st.length); i += 1) { if (st[i]) mix.push(st[i]); if (rest[i]) mix.push(rest[i]); }
    const list = hiA.concat(mix);
    const hi = hiA.length;
    const lab = document.createElement('span'); lab.className = 'al-lab'; lab.textContent = al.length ? 'ALERT ' + al.length + (hi ? ' · ' + hi + ' kritik' : '') + (st.length ? ' · ' + st.length + ' başlık' : '') : (st.length ? 'GÜNDEM · ' + st.length : 'ALERT · sakin'); el.appendChild(lab);
    const view = document.createElement('span'); view.className = 'al-view';
    const track = document.createElement('span'); track.className = 'al-track';
    let items = list.slice(); const i0 = items.findIndex((x) => keyOf(x) === curKey); if (i0 > 0) items = items.slice(i0).concat(items.slice(0, i0));
    items.forEach((x) => {
      const s = document.createElement(x.url ? 'a' : 'span'); s.className = 'al-it ' + x.lv; s.dataset.key = keyOf(x);
      if (x.url) { s.href = x.url; s.target = '_blank'; s.rel = 'noopener'; }
      else if (x.page && window.TTshow) { s.classList.add('go'); s.title = 'İlgili sekmeyi aç'; s.addEventListener('click', () => window.TTshow(x.page, x.fn || undefined)); }
      const g = document.createElement('i'); g.className = 'al-src'; g.textContent = x.src;
      const k = document.createElement('b'); k.textContent = x.k; s.append(g, k, document.createTextNode(' ' + x.t));
      if (x.src !== 'haber' && sig(keyOf(x))) { const ag = document.createElement('i'); ag.className = 'al-ag'; ag.textContent = ' (Kaan Haber Ajansı)'; s.appendChild(ag); }
      track.appendChild(s); });
    if (!list.length) { const s = document.createElement('span'); s.className = 'mu'; s.textContent = 'eşik aşan hareket yok · kur ±%' + TH.usd + ', BIST ±%' + TH.xu + ', TLREF ±' + TH.tlref_bp + 'bp, rezerv ±$' + TH.res_bn + 'mr/hafta, yabancı akış, boğaz trafiği, canlı fiyatlar, KAP, haberler'; track.appendChild(s); }
    view.appendChild(track); el.appendChild(view);
    if ('Notification' in window) { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'al-bell'; bt.textContent = notifyOn() ? '🔔 bildirim açık' : '🔕 bildirim'; bt.title = 'Sayfa açıkken yeni HIGH/MED uyarıları masaüstü bildirimi olarak gönderir';
      bt.addEventListener('click', async () => { const on = !notifyOn(); if (on && Notification.permission !== 'granted') { const p = await Notification.requestPermission(); if (p !== 'granted') return; } try { localStorage.setItem('tl-notify', on ? '1' : '0'); } catch (e) { /* ignore */ } window.TTredraw('al-strip'); });
      el.appendChild(bt); }
    curKey = items.length ? keyOf(items[0]) : '';
    runTicker(view, track);
    notify(al);
  });
  document.addEventListener('tt-ship', () => { ['al-strip', 'dt-tbl'].forEach((n) => window.TTredraw && window.TTredraw(n)); });
})();
