// FLIGHT RADAR tab: air traffic as a high-frequency read on Türkiye's trade, tourism and airport load.
// data/flights.txt (scripts/flights.py via GitHub Actions): adsb.lol live snapshot every 15 min + 14-day history + DHMİ monthly sheets.
// data/air_q.txt + data/air_h.txt (quotes.py / market.py): airline, airport and air-cargo equities.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['air_q', 'air_h'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || !isFinite(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const PC = (v) => isN(v) ? sgn(v) + N(Math.abs(v), 1) + '%' : '—';
  const pch = (a, b) => isN(a) && isN(b) && b ? (a / b - 1) * 100 : null;
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.004); el.classList.toggle('dn', isN(v) && v < -0.004); };
  const tr = (tb) => { const t = tb.insertRow(); return (x, cls) => { const td = t.insertCell(); td.textContent = x; if (cls) td.className = cls; return td; }; };
  const empty = (el, msg) => { el.replaceChildren(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const msgRow = (tb, msg, n) => { const td = tr(tb)(msg, 'mu'); td.colSpan = n; };
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const TS = (t) => new Date(String(t).replace(' ', 'T') + ':00+03:00');
  let FC = null, FS = null;
  const F = () => { const s = (window.TT_RAW || {}).flights || ''; if (s !== FS) { FS = s; try { FC = s.trim() ? JSON.parse(s) : null; } catch (e) { FC = null; } } return FC || {}; };
  const LV = () => F().live;
  const NOLIVE = 'Canlı uçuş verisi henüz yok: data/flights.txt bekleniyor (Actions › Flight radar).';
  const med = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // same-hour median over the previous 7 days → "doluluk" (load vs normal for this hour)
  const norm = (pick) => { const h = F().hist || []; if (h.length < 2) return null; const last = h[h.length - 1], hr = last.t.slice(11, 13), t0 = TS(last.t) - 7 * 864e5;
    return med(h.slice(0, -1).filter((z) => z.t.slice(11, 13) === hr && TS(z.t) >= t0).map(pick).filter(isN)); };

  // ---------- KPIs ----------
  kv('fl-k-air', () => LV() && { text: N(LV().airborne, 0) });
  kv('fl-k-air-c', () => { const n = norm((z) => z.air); const p = LV() && pch(LV().airborne, n); return LV() && { text: 'TR hava sahası · normale göre ' + PC(p), tone: p }; });
  kv('fl-k-cr', () => LV() && { text: N(LV().cruise, 0) });
  kv('fl-k-cr-c', () => LV() && { text: '≥25.000 ft · büyük kısmı transit' });
  kv('fl-k-cg', () => LV() && { text: N(LV().cargo_n, 0) });
  kv('fl-k-cg-c', () => { const n = norm((z) => z.cg); const p = LV() && pch(LV().cargo_n, n); return LV() && { text: 'kargo uçuşu · normale göre ' + PC(p), tone: p }; });
  kv('fl-k-ist', () => { const a = LV() && LV().airports.IST; return a && { text: N(a.ground + a.low, 0) }; });
  kv('fl-k-ist-c', () => { const a = LV() && LV().airports.IST; const n = norm((z) => z.ap && z.ap.IST ? z.ap.IST[0] + z.ap.IST[1] : null); const p = a && pch(a.ground + a.low, n); return a && { text: 'İstanbul yer + iniş/kalkış · ' + PC(p), tone: p }; });
  kv('fl-k-upd', () => LV() && { text: LV().updated.slice(11) });
  kv('fl-k-upd-c', () => LV() && { text: LV().updated.slice(0, 10) + ' · adsb.lol' });

  // ---------- CANLI ----------
  dash.draw('fl-ap', (tb) => {
    tb.replaceChildren(); const lv = LV(); if (!lv) return msgRow(tb, NOLIVE, 7);
    Object.entries(lv.airports).sort((a, b) => (b[1].ground + b[1].low) - (a[1].ground + a[1].low)).forEach(([k, a]) => {
      const n = norm((z) => z.ap && z.ap[k] ? z.ap[k][0] + z.ap[k][1] : null), cur = a.ground + a.low, ld = isN(n) && n > 0 ? cur / n * 100 : null;
      const c = tr(tb); const s = c(k); s.style.fontWeight = 700; s.style.color = 'var(--cy)'; c(a.name, 'hi'); c(N(a.ground, 0), 'r'); c(N(a.low, 0), 'r'); c(N(cur, 0), 'r yl'); c(N(n, 0), 'r mu');
      const d = c(isN(ld) ? N(ld, 0) + '%' : '—', 'r'); tone(d, isN(ld) ? ld - 100 : null);
    });
  });
  dash.draw('fl-hist', (el) => {
    const h = F().hist || []; if (h.length < 3) return empty(el, h.length ? 'Geçmiş birikiyor: her 15 dakikada bir nokta eklenir.' : NOLIVE);
    const f = (k, n, c, w) => ({ name: n, color: c, width: w, values: h.filter((z) => isN(z[k])).map((z) => ({ x: TS(z.t), y: z[k] })) });
    TT.chart(el, [f('air', 'Havada (TR)', '#3cc8f0', 2.2), f('cr', 'Seyir ≥25.000 ft', '#8a8aff', 1.2), f('cg', 'Kargo', '#ffa028', 1.6)], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) });
  });

  // ---------- KRGO ----------
  dash.draw('fl-cargo', (tb) => {
    tb.replaceChildren(); const lv = LV(); if (!lv) return msgRow(tb, NOLIVE, 5); if (!lv.cargo.length) return msgRow(tb, 'Şu an Türkiye üzerinde izlenen kargo uçuşu yok.', 5);
    lv.cargo.forEach((x) => { const c = tr(tb); const s = c(x.cs); s.style.fontWeight = 700; c(x.op, 'hi'); c(x.type || '—'); c(isN(x.alt) ? N(x.alt, 0) + ' ft' : '—', 'r'); c(N(x.lat, 2) + ', ' + N(x.lon, 2), 'r mu'); });
  });
  dash.draw('fl-ops', (tb) => {
    tb.replaceChildren(); const lv = LV(); if (!lv) return msgRow(tb, NOLIVE, 2);
    lv.ops.forEach(([k, n]) => { const c = tr(tb); c(k, 'hi'); c(N(n, 0), 'r yl'); });
  });

  // ---------- HVLM: DHMİ monthly (raw sheets; rows for the main airports + totals) ----------
  const KEYS = ['İSTANBUL', 'SABİHA', 'ANTALYA', 'ESENBOĞA', 'ANKARA', 'ADNAN', 'İZMİR', 'DALAMAN', 'BODRUM', 'TRABZON', 'GAZİANTEP', 'ADANA', 'TOPLAM'];
  const up = (s) => String(s).toLocaleUpperCase('tr');
  const fmtC = (v) => isN(v) ? (Math.abs(v) < 1000 && !Number.isInteger(v) ? N(v, 1) : N(v, 0)) : (v == null ? '' : String(v));
  dash.draw('fl-dhmi', (el) => {
    const d = F().dhmi; el.replaceChildren();
    if (!d || !d.sheets) return empty(el, 'DHMİ aylık istatistikleri henüz yok: data/flights.txt içindeki dhmi bölümü bekleniyor.');
    Object.entries(d.sheets).forEach(([name, rows]) => {
      const hdr = rows.filter((r) => r.filter((c) => typeof c === 'string' && c.trim()).length >= 3).slice(0, 2);
      const body = rows.filter((r) => { const t = r.find((c) => typeof c === 'string' && c.trim()); return t && KEYS.some((k) => up(t).includes(k)) && r.some(isN); }).slice(0, 30);
      if (!body.length) return;
      const h = document.createElement('h3'); h.className = 'mu'; h.style.margin = '8px 0 2px'; h.textContent = name; el.appendChild(h);
      const w = document.createElement('div'); w.className = 'tw'; const t = document.createElement('table'); t.className = 'tb'; w.appendChild(t); el.appendChild(w);
      const th = t.createTHead(); hdr.forEach((r) => { const x = th.insertRow(); r.forEach((c) => { const e = document.createElement('th'); e.textContent = c == null ? '' : String(c).replace(/\s+/g, ' ').trim(); x.appendChild(e); }); });
      const pc = (hdr[0] || []).findIndex((c) => /%/.test(String(c))); const tb = t.createTBody(); body.forEach((r) => { const c = tr(tb); r.forEach((v, i) => { const td = c(fmtC(v), isN(v) ? 'r' : 'hi'); if (isN(v) && pc >= 0 && i >= pc) tone(td, v); }); });
    });
    if (!el.childElementCount) empty(el, 'DHMİ dosyasında havalimanı satırı bulunamadı.');
    const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Kaynak: DHMİ havalimanı istatistikleri (TÜMÜ.xlsx, dosya ' + d.id + '). Rakamlar yılbaşından bu yana kümülatif ve geçicidir.'; el.appendChild(p);
  });

  // ---------- HISSE: airlines, airports, air cargo ----------
  const EQ = { 'THYAO.IS': ['Türk Hava Yolları', '#ff4545'], 'PGSUS.IS': ['Pegasus', '#ffd23c'], 'TAVHL.IS': ['TAV Havalimanları', '#3cc8f0'], 'CLEBI.IS': ['Çelebi · yer hizmetleri, kargo', '#2ee66b'], 'DOCO.IS': ['DO & CO · ikram', '#c86bff'],
    JETS: ['Küresel havayolu ETF', '#e8e8e8'], FDX: ['FedEx · hava kargo', '#ffa028'], UPS: ['UPS · hava kargo', '#b08a5a'], 'LHA.DE': ['Lufthansa', '#8a8aff'], 'AF.PA': ['Air France-KLM', '#ff6b9a'] };
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const hist = (s) => { const r = rows('air_h').find((x) => x.symbol === s); return r && Array.isArray(r.data) ? r.data.filter((d) => isN(d.close)).map((d) => ({ date: String(d.date).slice(0, 10), close: d.close })) : []; };
  dash.calc('air_tbl', { inputs: ['air_q', 'air_h'], title: 'air_tbl', fn: (q) => (q || []).filter((r) => EQ[r.symbol] && isN(r.current_price)).map((r) => {
    const h = hist(r.symbol), px = r.current_price; const at = (days) => { if (!h.length) return null; const t = Date.parse(h[h.length - 1].date) - days * 864e5; const c = h.filter((x) => Date.parse(x.date) <= t); return c.length ? c[c.length - 1].close : null; };
    return { sym: r.symbol.replace('.IS', ''), name: EQ[r.symbol][0], color: EQ[r.symbol][1], cur: r.currency || '', px, m1: pch(px, at(30)), m3: pch(px, at(91)), y1: h.length ? pch(px, h[0].close) : null, hist: h, tr: r.symbol.endsWith('.IS') };
  }) });
  const EQMSG = 'Hisse verisi henüz yok: data/air_q.txt ve data/air_h.txt bir sonraki fiyat güncellemesinde dolar.';
  dash.draw('fl-eq', (tb) => {
    tb.replaceChildren(); const r0 = rows('air_tbl'); if (!r0.length) return msgRow(tb, EQMSG, 7);
    r0.forEach((r) => { const c = tr(tb); const s = c(r.sym); s.style.color = r.color; s.style.fontWeight = 700; c(r.name, 'hi'); c(N(r.px, 2), 'r yl'); c(r.cur, 'mu'); tone(c(PC(r.m1), 'r'), r.m1); tone(c(PC(r.m3), 'r'), r.m3); tone(c(PC(r.y1), 'r'), r.y1); });
  });
  dash.draw('fl-eq-chart', (el) => {
    const r0 = rows('air_tbl').filter((r) => r.hist.length); if (!r0.length) return empty(el, EQMSG);
    TT.chart(el, r0.map((r) => ({ name: r.sym, color: r.color, width: r.tr ? 2.2 : 1.1, dash: !r.tr, values: r.hist.map((d) => ({ x: TT.parseD(d.date), y: d.close / r.hist[0].close * 100 })) })),
      { height: 260, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '100' }] });
  });

  // ---------- MAP: adsb.lol live globe ----------
  const AREAS = { TR: ['Türkiye', 39.0, 35.0, 6], IST: ['İstanbul', 41.1, 29.0, 9], AYT: ['Antalya', 36.9, 30.8, 9], ESB: ['Ankara', 40.1, 33.0, 9], ADB: ['İzmir', 38.3, 27.2, 9], EUR: ['Avrupa–Asya koridoru', 42.0, 32.0, 5] };
  let area = 'TR';
  dash.draw('fl-map-btn', (el) => {
    if (el.childElementCount) return;
    Object.entries(AREAS).forEach(([k, a]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.area = k; b.textContent = a[0]; b.setAttribute('aria-pressed', String(k === area)); b.addEventListener('click', () => { area = k; el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.area === k))); window.TTredraw('fl-map'); }); el.appendChild(b); });
  });
  dash.draw('fl-map', (el) => {
    if (el.offsetParent === null || el.dataset.area === area) return;
    el.dataset.area = area; const a = AREAS[area];
    const f = document.createElement('iframe'); f.title = 'Canlı uçuş haritası · ' + a[0]; f.loading = 'lazy'; f.style.cssText = 'width:100%;height:600px;border:0;display:block;background:#0a0a0a';
    f.src = `https://globe.adsb.lol/?lat=${a[1]}&lon=${a[2]}&zoom=${a[3]}&hideSidebar&hideButtons`;
    el.replaceChildren(f);
  });
})();
