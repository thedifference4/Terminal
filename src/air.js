// LOGISTICS › HVLM (DHMİ airport statistics) and HAVA (live flight map). Data: data/flights.txt (scripts/flights.py, daily).
// HVLM: KPIs, monthly passengers / y-y change (months differenced from DHMİ's cumulative files), full airport table. HAVA: adsb.lol globe.
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || !isFinite(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const PC = (v) => isN(v) ? sgn(v) + N(Math.abs(v), 1) + '%' : '—';
  const pch = (a, b) => isN(a) && isN(b) && b ? (a / b - 1) * 100 : null;
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.004); el.classList.toggle('dn', isN(v) && v < -0.004); };
  const tr = (tb) => { const t = tb.insertRow(); return (x, cls) => { const td = t.insertCell(); td.textContent = x; if (cls) td.className = cls; return td; }; };
  const empty = (el, msg) => { el.replaceChildren(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const NOD = 'DHMİ verisi henüz yok: data/flights.txt bekleniyor (Actions › Flight radar).';
  const MN = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const MNF = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  let FC = null, FS = null;
  const DH = () => { const s = (window.TT_RAW || {}).flights || ''; if (s !== FS) { FS = s; try { FC = s.trim() ? (JSON.parse(s).dhmi || null) : null; } catch (e) { FC = null; } } return FC; };
  const up = (s) => String(s).replace(/İ/g, 'I').replace(/ı/g, 'I').toUpperCase();
  // sheet → { name: { a:[iç,dış,top 2025], b:[... 2026], p:[% iç,dış,top] } }
  const sheet = (name) => { const d = DH(), out = {}, order = []; if (!d || !d.sheets || !d.sheets[name]) return { map: out, order };
    d.sheets[name].forEach((r) => { if (r && typeof r[0] === 'string' && r.length >= 10 && r.slice(1, 10).every((c) => c == null || isN(c))) { const k = r[0].trim(); out[k] = { a: r.slice(1, 4), b: r.slice(4, 7), p: r.slice(7, 10) }; order.push(k); } });
    return { map: out, order }; };
  const TOT = 'TÜRKİYE GENELİ';
  const PX = () => sheet('YOLCU'), CG = () => sheet('KARGO'), AC = () => sheet('TİCARİ UÇAK');
  const find = (s, pre) => { const k = s.order.find((n) => up(n).startsWith(up(pre))); return k ? s.map[k] : null; };
  const ptot = (s) => s.map[TOT] || null;
  const label = () => { const d = DH(); return d ? MNF[d.month - 1] + ' ' + d.year + ' sonu' : ''; };
  const mil = (v) => N(v / 1e6, 1) + ' mn';

  // ---------- KPI ----------
  const K = (name, sheetFn, f, sub) => { kv(name, () => { const t = ptot(sheetFn()); return t && { text: f(t.b[2]) }; }); kv(name + '-c', () => { const t = ptot(sheetFn()); return t && { text: sub + ' · y/y ' + PC(t.p[2]), tone: t.p[2] }; }); };
  K('hv-k-pax', PX, mil, 'toplam yolcu');
  kv('hv-k-int', () => { const t = ptot(PX()); return t && { text: mil(t.b[1]) }; });
  kv('hv-k-int-c', () => { const t = ptot(PX()); return t && { text: 'dış hat yolcu · y/y ' + PC(t.p[1]), tone: t.p[1] }; });
  kv('hv-k-dom', () => { const t = ptot(PX()); return t && { text: mil(t.b[0]) }; });
  kv('hv-k-dom-c', () => { const t = ptot(PX()); return t && { text: 'iç hat yolcu · y/y ' + PC(t.p[0]), tone: t.p[0] }; });
  K('hv-k-cg', CG, (v) => N(v / 1000, 0) + ' bin t', 'kargo (ton)');
  K('hv-k-ac', AC, (v) => N(v / 1000, 0) + ' bin', 'ticari uçak');
  kv('hv-k-ist', () => { const t = find(PX(), 'İstanbul (*)'); return t && { text: mil(t.b[2]) }; });
  kv('hv-k-ist-c', () => { const t = find(PX(), 'İstanbul (*)'); return t && { text: 'İstanbul (IST) · y/y ' + PC(t.p[2]), tone: t.p[2] }; });
  dash.draw('hv-asof', (el) => { el.textContent = DH() ? label() + ' · yılbaşından bu yana' : ''; });

  // ---------- monthly series (differenced cumulative) ----------
  // returns [{m, a:[iç,dış,top 2025], b:[... 2026]}] for months whose predecessor is present
  const monthly = (sh, ap) => { const d = DH(); if (!d || !d.series) return []; const get = (m) => (((d.series[m] || {})[sh] || {})[ap]) || null; const out = [];
    for (let m = 1; m <= 12; m++) { const c = get(m); if (!c) continue; const p = m === 1 ? [0, 0, 0, 0, 0, 0] : get(m - 1); if (!p) continue; out.push({ m, a: c.slice(0, 3).map((v, i) => v - p[i]), b: c.slice(3, 6).map((v, i) => v - p[3 + i]) }); }
    return out; };
  const X = (m) => new Date(2026, m - 1, 15);
  dash.draw('hv-pax', (el) => {
    const s = monthly('YOLCU', 'TR'); if (s.length < 2) return empty(el, DH() ? 'Aylık seri birikiyor.' : NOD);
    TT.chart(el, [{ name: '2025', color: '#8a8aff', width: 1.6, dash: true, values: s.map((r) => ({ x: X(r.m), y: r.a[2] / 1e6 })) }, { name: '2026', color: '#ffa028', width: 2.6, values: s.map((r) => ({ x: X(r.m), y: r.b[2] / 1e6 })) },
      { name: '2026 dış hat', color: '#3cc8f0', width: 1.4, values: s.map((r) => ({ x: X(r.m), y: r.b[1] / 1e6 })) }, { name: '2026 iç hat', color: '#2ee66b', width: 1.4, values: s.map((r) => ({ x: X(r.m), y: r.b[0] / 1e6 })) }],
      { height: 240, yFmt: (v) => N(v, 0) + ' mn', tipFmt: (v) => N(v, 2) + ' mn' });
  });
  dash.draw('hv-yoy', (el) => {
    const mk = (sh, name, color, w, i) => { const s = monthly(sh, 'TR'); return { name, color, width: w, values: s.filter((r) => isN(pch(r.b[i], r.a[i]))).map((r) => ({ x: X(r.m), y: pch(r.b[i], r.a[i]) })) }; };
    const ser = [mk('YOLCU', 'Yolcu · dış hat', '#3cc8f0', 2.2, 1), mk('YOLCU', 'Yolcu · iç hat', '#2ee66b', 1.6, 0), mk('KARGO', 'Kargo (ton)', '#ffa028', 2.2, 2), mk('TİCARİ UÇAK', 'Ticari uçak', '#e8e8e8', 1.2, 2)];
    if (!ser[0].values.length) return empty(el, DH() ? 'Aylık seri birikiyor.' : NOD);
    TT.chart(el, ser, { height: 240, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '0' }] });
  });
  dash.draw('hv-ap-m', (tb) => { // monthly table for the main airports (passengers, y/y)
    tb.replaceChildren(); const d = DH(); if (!d || !d.series) { const td = tr(tb)(NOD, 'mu'); td.colSpan = 8; return; }
    const A = [['TR', 'Türkiye'], ['IST', 'İstanbul'], ['SAW', 'Sabiha Gökçen'], ['AYT', 'Antalya'], ['ESB', 'Ankara'], ['ADB', 'İzmir']];
    const last = monthly('YOLCU', 'TR').slice(-3); if (!last.length) { const td = tr(tb)('Aylık seri birikiyor.', 'mu'); td.colSpan = 8; return; }
    const hd = tb.parentNode.tHead.rows[0]; hd.replaceChildren(); const th = (t, r) => { const e = document.createElement('th'); e.textContent = t; if (r) e.className = 'r'; hd.appendChild(e); }; th('Havalimanı'); last.forEach((r) => { th(MN[r.m - 1] + ' yolcu', 1); th('y/y', 1); });
    A.forEach(([k, nm]) => { const s = monthly('YOLCU', k), c = tr(tb); c(nm, 'hi'); last.forEach((r) => { const x = s.find((z) => z.m === r.m); c(x ? mil(x.b[2]) : '—', 'r yl'); tone(c(x ? PC(pch(x.b[2], x.a[2])) : '—', 'r'), x ? pch(x.b[2], x.a[2]) : null); }); });
  });

  // ---------- airport league table ----------
  const SKIP = ['TOPLAM', 'GENEL', 'TRANSIT'];
  const bytes = (v, big, sm) => !isN(v) ? '—' : v >= 1e6 ? N(v / 1e6, 2) + ' mn' : v >= 1e3 ? N(v / 1e3, big) + ' bin' : N(v, sm);
  dash.draw('hv-tbl', (tb) => {
    tb.replaceChildren(); const px = PX(); if (!px.order.length) { const td = tr(tb)(NOD, 'mu'); td.colSpan = 10; return; }
    const cg = CG(), ac = AC(); const rows = px.order.filter((n) => !SKIP.some((s) => up(n).includes(s)) && px.map[n].b[2] > 0).sort((a, b) => px.map[b].b[2] - px.map[a].b[2]);
    const mx = px.map[rows[0]].b[2], tot = ptot(px);
    const row = (nm, p, g, a, bold) => { const c = tr(tb); const n = c(nm.replace(/\s*\(\*\)/, ''), 'hi'); if (bold) n.style.fontWeight = 700;
      const x = c(bytes(p.b[2], 0, 0), 'r yl'); const w = Math.max(1, Math.round(p.b[2] / mx * 100)); if (!bold) x.style.background = 'linear-gradient(90deg, rgba(255,160,40,.28) ' + w + '%, transparent ' + w + '%)'; tone(c(PC(p.p[2]), 'r'), p.p[2]);
      c(isN(p.b[1]) && p.b[2] ? N(p.b[1] / p.b[2] * 100, 0) + '%' : '—', 'r mu'); tone(c(PC(p.p[1]), 'r'), p.p[1]);
      c(g ? bytes(g.b[2], 0, 0) + (g.b[2] < 1e3 ? ' t' : ' t') : '—', 'r'); tone(c(g ? PC(g.p[2]) : '—', 'r'), g ? g.p[2] : null); c(a ? bytes(a.b[2], 0, 0) : '—', 'r'); tone(c(a ? PC(a.p[2]) : '—', 'r'), a ? a.p[2] : null); };
    if (tot) row('TÜRKİYE', tot, ptot(cg), ptot(ac), true);
    rows.forEach((nm) => row(nm, px.map[nm], cg.map[nm], ac.map[nm]));
  });
  dash.draw('hv-src', (el) => { const d = DH(); el.textContent = d ? 'Kaynak: DHMİ havalimanı istatistikleri (dosya ' + d.id + '). ' + label() + '; yılbaşından bu yana kümülatif ve kesin değil. Aylık seriler, ardışık ayların kümülatif dosyalarının farkıdır (geçmiş ay revizeleri dahil değildir). Yük = bagaj + kargo + posta; kargo ayrı sütundur. İstanbul = IST; Atatürk kapalı.' : NOD; });

  // ---------- HAVA: adsb.lol live globe ----------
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
    f.src = 'https://globe.adsb.lol/?lat=' + a[1] + '&lon=' + a[2] + '&zoom=' + a[3] + '&hideSidebar&hideButtons';
    el.replaceChildren(f);
  });
})();
