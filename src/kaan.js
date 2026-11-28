// KAAN tab: a friendly Galatasaray-vs-Fenerbahçe joke page on top of real BIST club-stock data.
// Prices are real (Yahoo Finance via Borsa); ratings, headlines and the "pain index" are jokes, not advice.
(function () {
  const P = window.TTparse;
  ['kq', 'kh1y', 'kh1m'].forEach((id) => dash.loader(id, { description: '', fn: P.tsv }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const R2 = (v) => isN(v) ? Math.round(v * 100) / 100 : null;
  const CLUBS = { GSRAY: { name: 'Galatasaray', color: '#ff4545', note: 'GÜÇLÜ AL', why: 'Avrupa fatihi henüz fiyatlanmadı' },
    FENER: { name: 'Fenerbahçe', color: '#ffd23c', note: 'SAT', why: 'Gerekçe: Kaan satıyor' },
    BJKAS: { name: 'Beşiktaş', color: '#d0d0d0', note: 'TUT', why: 'Komşuya saygı, pozisyona mesafe' },
    TSPOR: { name: 'Trabzonspor', color: '#3cc8f0', note: 'TUT', why: 'Karadeniz primi dahil' } };
  window.KAAN_CLUBS = CLUBS;
  const closes = (rows, s) => { const r = (rows || []).find((x) => x.symbol === s); return r && Array.isArray(r.data) ? r.data.filter((d) => isN(d.close)).map((d) => ({ date: String(d.date).slice(0, 10), close: d.close })) : []; };
  dash.calc('k_tbl', { inputs: ['kq', 'kh1m', 'kh1y'], title: 'k_tbl', fn: (q, m, y) => {
    const t = (q || []).filter((r) => CLUBS[r.symbol] && isN(r.current_price)).map((r) => {
      const c1 = closes(m, r.symbol), cy = closes(y, r.symbol);
      const px = r.current_price;
      return { sym: r.symbol, name: CLUBS[r.symbol].name, color: CLUBS[r.symbol].color, note: CLUBS[r.symbol].note, why: CLUBS[r.symbol].why, px, mcap: r.market_cap, pb: r.pb_ratio, pe: isN(r.pe_ratio) ? r.pe_ratio : null, hi: r.week_52_high, lo: r.week_52_low,
        from_hi: isN(r.week_52_high) ? R2((px / r.week_52_high - 1) * 100) : null, to_lo: isN(r.week_52_low) ? R2((px / r.week_52_low - 1) * 100) : null,
        m1: c1.length ? R2((px / c1[0].close - 1) * 100) : null, y1: cy.length ? R2((px / cy[0].close - 1) * 100) : null, spark: c1.map((d) => d.close), hist1m: c1, hist1y: cy };
    }).sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
    t.forEach((r, i) => { r.rank = i + 1; });
    return t;
  } });
  // Fener Acı Endeksi: how bad the day looks from the other side of the derby
  dash.calc('k_pain', { inputs: ['k_tbl'], title: 'k_pain', fn: (t) => {
    const g = (t || []).find((r) => r.sym === 'GSRAY'), f = (t || []).find((r) => r.sym === 'FENER'); if (!g || !f) return [];
    const cl = (v) => Math.max(0, Math.min(100, v));
    const parts = [
      ['52 haftalık zirveden düşüş', cl(Math.abs(Math.min(0, f.from_hi || 0)) * 1.4), (f.from_hi || 0).toFixed(0) + '%'],
      ['Son 1 ay Cimbom\'a göre', cl(50 + ((g.m1 || 0) - (f.m1 || 0)) * 5), ((f.m1 || 0) - (g.m1 || 0) >= 0 ? '+' : '') + ((f.m1 || 0) - (g.m1 || 0)).toFixed(1) + ' puan'],
      ['Kârlılık (F/K)', f.pe == null ? 100 : cl(f.pe * 3), f.pe == null ? 'zarar · F/K yok' : 'F/K ' + f.pe.toFixed(1) + '×'],
      ['Defterine ödenen prim', cl(((f.pb || 1) - 0.5) * 80), 'P/DD ' + (f.pb || 0).toFixed(2) + '×']];
    const score = Math.round(d3.mean(parts, (p) => p[1]));
    return [{ score, parts, label: score >= 75 ? 'AKUT' : score >= 55 ? 'KRONİK' : score >= 35 ? 'HAFİF SIZI' : 'FENER BUGÜN ŞANSLI' }];
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const PC = (v) => isN(v) ? sgn(v) + N(Math.abs(v), 1) + '%' : '—';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.004); el.classList.toggle('dn', isN(v) && v < -0.004); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const C = (s) => rows('k_tbl').find((r) => r.sym === s);
  const BN = (v) => isN(v) ? N(v / 1e9, 1) + ' mlr TL' : '—';
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const onlyProfit = () => { const t = rows('k_tbl'); const g = C('GSRAY'); return g && g.pe != null && t.every((r) => r.sym === 'GSRAY' || r.pe == null); };

  kv('kn-k-big', () => { const g = C('GSRAY'); return g && { text: g.pe != null ? N(g.pe, 1) + '×' : '#' + g.rank }; });
  kv('kn-k-big-c', () => { const g = C('GSRAY'); return g && { text: g.pe != null ? (onlyProfit() ? 'GSRAY F/K · dört büyükte kâr eden tek kulüp' : 'GSRAY F/K · kâr eden dev') : 'piyasa değeri sırası · ' + BN(g.mcap) }; });
  kv('kn-k-ratio', () => { const f = C('FENER'), g = C('GSRAY'); return f && g && isN(f.pb) && isN(g.pb) && { text: N(f.pb / g.pb, 1) + '×' }; });
  kv('kn-k-ratio-c', () => { const f = C('FENER'), g = C('GSRAY'); return f && g && { text: 'Fener defterine Cimbom\'dan bu kadar pahalı (P/DD)' }; });
  kv('kn-k-gs', () => { const g = C('GSRAY'); return g && { text: N(g.px) + ' TL' }; });
  kv('kn-k-gs-c', () => { const g = C('GSRAY'); return g && { text: '1A ' + PC(g.m1) + ' · not: ' + g.note, tone: g.m1 }; });
  kv('kn-k-fener', () => { const f = C('FENER'); return f && { text: N(f.px) + ' TL' }; });
  kv('kn-k-fener-c', () => { const f = C('FENER'); return f && { text: '1A ' + PC(f.m1) + ' · zirveden ' + PC(f.from_hi), tone: f.m1 }; });
  kv('kn-k-pb', () => { const g = C('GSRAY'); return g && { text: N(g.pb) + '×' }; });
  kv('kn-k-pb-c', () => { const g = C('GSRAY'); return g && { text: isN(g.pb) && g.pb < 1 ? 'Şampiyon, defterin %' + N(g.pb * 100, 0) + '\'ine indirimde' : 'GSRAY P/DD' }; });
  kv('kn-k-pain', () => { const p = rows('k_pain')[0]; return p && { text: p.score + '/100' }; });
  kv('kn-k-pain-c', () => { const p = rows('k_pain')[0]; return p && { text: 'Fener Acı Endeksi · ' + p.label }; });

  dash.draw('kn-tbl', (tb) => {
    tb.replaceChildren();
    rows('k_tbl').forEach((r) => {
      const tr = tb.insertRow(); if (r.sym === 'GSRAY') tr.className = 'kn-gs';
      cell(tr, r.rank + '.', 'mu'); const s = cell(tr, r.sym, ''); s.style.color = r.color; s.style.fontWeight = 700; cell(tr, r.name, 'hi');
      cell(tr, N(r.px), 'r yl'); cell(tr, BN(r.mcap), 'r'); cell(tr, isN(r.pb) ? N(r.pb) + '×' : '—', 'r'); cell(tr, r.pe != null ? N(r.pe, 1) + '×' : 'zarar', r.pe != null ? 'r up' : 'r mu');
      tone(cell(tr, PC(r.m1), 'r'), r.m1); tone(cell(tr, PC(r.y1), 'r'), r.y1); tone(cell(tr, PC(r.from_hi), 'r'), r.from_hi);
      const n = cell(tr, r.note, 'r'); n.className = 'r ' + (r.note === 'GÜÇLÜ AL' ? 'up' : r.note === 'SAT' ? 'dn' : 'am'); n.style.fontWeight = 700;
      cell(tr, r.why, 'mu').style.fontSize = '10.5px';
    });
  });
  dash.draw('kn-league', (el) => {
    const t = rows('k_tbl').slice().sort((a, b) => (a.pb || 9) - (b.pb || 9)); if (!t.length) return;
    TT.hbars(el, t.map((r, i) => ({ label: (i + 1) + '. ' + r.name, v: r.pb, color: r.color, hl: r.sym === 'GSRAY' })), { lw: 150, rh: 24, fmt: (v) => N(v, 2) + '×' });
  });
  dash.draw('kn-league-s', (el) => { const f = C('FENER'), g = C('GSRAY'); el.textContent = f && g && f.mcap > g.mcap ? 'P/DD, düşük = ucuz · piyasa değerinde Fener önde: kazanabildiği tek lig' : 'P/DD, düşük = ucuz · tartışmaya kapalı'; });
  const reb = (h) => h.length ? h.map((d) => ({ x: TT.parseD(d.date), y: d.close / h[0].close * 100 })) : [];
  const lines = (key) => (el) => {
    const t = rows('k_tbl'); if (!t.length) return;
    const order = ['FENER', 'BJKAS', 'TSPOR', 'GSRAY'];
    TT.chart(el, order.map((s) => t.find((r) => r.sym === s)).filter(Boolean).map((r) => ({ name: r.sym === 'GSRAY' ? 'GSRAY (Kaan\'ın portföyü)' : r.sym === 'FENER' ? 'FENER (komşu)' : r.name, color: r.color, width: r.sym === 'GSRAY' ? 3 : 1.4, dash: r.sym === 'FENER', values: reb(r[key]) })),
      { height: 230, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), refs: [{ y: 100, label: '100' }] });
  };
  dash.draw('kn-1m', lines('hist1m'));
  dash.draw('kn-1y', lines('hist1y'));

  dash.draw('kn-pain', (el) => {
    el.replaceChildren(); const p = rows('k_pain')[0]; if (!p) return;
    const head = document.createElement('div'); head.className = 'ov-gauge';
    head.innerHTML = `<div class="ov-gl" style="color:${p.score >= 55 ? 'var(--dn)' : 'var(--am)'}">${p.label} · ${p.score}/100</div><div class="ov-gb kn-gb"><span style="left:${p.score}%"></span></div><div class="ov-gs">0 = Fenerli arkadaş sakin · 100 = telefonu kapattı</div>`;
    el.appendChild(head);
    const t = document.createElement('table'); t.className = 'tb'; const tb = t.createTBody(); el.appendChild(t);
    p.parts.forEach(([n, v, s]) => { const tr = tb.insertRow(); cell(tr, n, 'hi'); cell(tr, s, 'r yl'); const td = tr.insertCell(); td.style.width = '45%'; const b = document.createElement('div'); b.className = 'kn-bar'; b.style.width = Math.round(v) + '%'; td.appendChild(b); cell(tr, Math.round(v) + '', 'r mu'); });
  });

  dash.draw('kn-wire', (el) => {
    el.replaceChildren(); const f = C('FENER'), g = C('GSRAY'); if (!f || !g) return;
    const now = (window.TT_ASOF || '').slice(11, 16) || '09:35';
    const h = [];
    h.push(onlyProfit() ? 'GALATASARAY DÖRT BÜYÜKTE KÂR EDEN TEK KULÜP: F/K ' + N(g.pe, 1) + '×. "EN BÜYÜK" SLOGAN DEĞİL, BİLANÇO' : g.rank === 1 ? 'CİMBOM PİYASA DEĞERİNDE ZİRVEDE (' + BN(g.mcap) + ')' : 'GALATASARAY ŞAMPİYONLUKLARI SAYMAKTAN PİYASA DEĞERİNE BAKMAYA VAKİT BULAMADI');
    if (isN(g.pb) && g.pb < 1) h.push('GSRAY DEFTER DEĞERİNİN %' + N(g.pb * 100, 0) + '\'İNDEN İŞLEM GÖRÜYOR: KAAN "BU BİR DÜŞÜŞ DEĞİL, İNDİRİM SEZONU" DEDİ VE SEPETİ DOLDURDU');
    if (isN(f.from_hi)) h.push('FENER 52 HAFTALIK ZİRVESİNİN ' + PC(f.from_hi) + ' ALTINDA; SARI-LACİVERT CEPHE "TEKNİK MOLA" AÇIKLAMASI YAPTI');
    if (isN(f.pb) && isN(g.pb) && f.pb > g.pb) h.push('PİYASA FENER\'İN DEFTERİNE ' + N(f.pb, 1) + '×, CİMBOM\'UNKİNE ' + N(g.pb, 1) + '× ÖDÜYOR: ANALİSTLER "AYNI PARAYA ' + N(f.pb / g.pb, 1) + ' KAT GALATASARAY"');
    if (f.pe == null) h.push('FENER BİLANÇOSUNDA F/K HESAPLANAMADI; MUHASEBE DEPARTMANI "ÖNCE KÂR, SONRA ORAN" DİYOR');
    if (isN(f.mcap) && isN(g.mcap) && f.mcap > g.mcap) h.push('FENER PİYASA DEĞERİNDE ÖNDE (' + BN(f.mcap) + '); KAAN: "KUPA MÜZESİ BİLANÇODA YOK"');
    if (isN(f.y1) && isN(g.y1)) h.push(g.y1 >= f.y1 ? '1 YILDA GSRAY ' + PC(g.y1) + ', FENER ' + PC(f.y1) + ': CİMBOM FARKI AÇTI' : '1 YILDA GSRAY ' + PC(g.y1) + ', FENER ' + PC(f.y1) + ': KAAN BUNA "SAĞLIKLI KONSOLİDASYON" DİYOR');
    if (isN(f.m1) && isN(g.m1)) h.push(g.m1 >= f.m1 ? 'SON 1 AYDA CİMBOM FENER\'İ ' + N(g.m1 - f.m1, 1) + ' PUAN GERİDE BIRAKTI; KADIKÖY YORUM YAPMAYI REDDETTİ' : 'SON 1 AYDA FENER ÖNDE (' + PC(f.m1) + '); ANALİSTLER: "TEKNİK TEPKİ, ERKEN SEVİNMESİNLER"');
    h.push('KAAN: "BU SEZON DA BİZİM" — TERMİNAL AÇIKLAMAYI ARŞİVE ALDI, KUPA DOLABI GENİŞLETİLİYOR');
    h.push('ANALİSTLER: KAAN\'IN SARSILMAZ İYİMSERLİĞİ, GERÇEKLE DESTEKLENEN NADİR BİR VARLIK');
    h.push('KAAN PORTFÖYÜNÜ ÇEŞİTLENDİRME ÖNERİSİNİ REDDETTİ: "TEK HİSSE, TEK AŞK, CİMBOM"');
    h.push('TCMB FAİZİ DEĞERLENDİRİYOR; KAAN\'IN BEKLENTİLERİ İSE AVRUPA KUPALARI KADAR YÜKSEK');
    h.forEach((t, i) => { const d = document.createElement('div'); d.className = 'kn-hl'; const tm = document.createElement('span'); tm.className = 'kn-t'; tm.textContent = i === 0 ? now : '•'; const x = document.createElement('span'); x.textContent = t; d.append(tm, x); el.appendChild(d); });
  });

  dash.draw('kn-alerts', (el) => {
    el.replaceChildren(); const f = C('FENER'), g = C('GSRAY'); if (!f || !g) return;
    const a = [];
    if (onlyProfit()) a.push(['high', 'KÂRLI DEV', 'Galatasaray dört büyükte F/K\'sı olan tek kulüp (' + N(g.pe, 1) + '×)']);
    if (g.rank === 1) a.push(['high', 'ZİRVE', 'Galatasaray piyasa değerinde 1. sırada (' + BN(g.mcap) + ')']);
    if (isN(f.pb) && isN(g.pb) && f.pb > g.pb) a.push(['high', 'PRİM', 'Fener defterine Cimbom\'dan ' + N(f.pb / g.pb, 1) + ' kat pahalı (P/DD)']);
    if (isN(g.pb) && g.pb < 1) a.push(['medium', 'İNDİRİM', 'GSRAY defter değerinin altında: P/DD ' + N(g.pb) + '× · Kaan sepeti dolduruyor']);
    if (isN(f.to_lo) && f.to_lo < 12) a.push(['medium', 'DİP', 'FENER 52 haftalık dibe %' + N(f.to_lo, 1) + ' uzaklıkta']);
    if (isN(g.m1) && isN(f.m1) && f.m1 > g.m1) a.push(['low', 'DİKKAT', 'FENER son 1 ayda GSRAY\'den iyi (' + PC(f.m1) + ' vs ' + PC(g.m1) + '); muhtemelen geçici']);
    a.push(['low', 'KAAN', 'Kaan\'ın bu sayfayı açma olasılığı: yüksek. Ekran görüntüsünü gruba atma olasılığı: çok yüksek.']);
    a.forEach(([lv, k, t]) => { const d = document.createElement('div'); d.className = lv; const b = document.createElement('span'); b.className = 'lv'; b.textContent = lv === 'high' ? 'HIGH' : lv === 'medium' ? 'MED' : 'LOW'; const kk = document.createElement('span'); kk.className = 'k'; kk.textContent = k; const m = document.createElement('span'); m.textContent = t; d.append(b, kk, m); el.appendChild(d); });
  });
})();
