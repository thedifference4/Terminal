// 7 · ECONOMICS › INFL › Monthly changes table (CPIM): monthly price changes of TÜİK's special-aggregate CPI indicators (özel kapsamlı TÜFE göstergeleri,
// 2025=100) and the headline index, as a years × months table, with an item picker and an item card.
// Data: data/cpi_oktg.txt (EVDS bie_oktug2025 + TP.TUKFIY2025.GENEL, scripts/evds.py, daily workflow).
(function () {
  'use strict';
  const P = window.TTparse;
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nf = (v, d) => isN(v) ? v.toLocaleString('tr-TR', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }) : '—';
  const MON = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  // key, label, level, parent, note
  const ITEMS = [
    ['TUKFIY2025_GENEL', 'TÜFE – Genel', 0, null, 'Tüketici fiyat endeksinin tamamı: hanehalkının tükettiği bütün mal ve hizmetler, 2025 harcama ağırlıklarıyla.'],
    ['FE25_OKTG02', 'A. Mevsimlik ürünler hariç TÜFE', 0, null, 'Fiyatı mevsime göre sert dalgalanan ürünler (taze meyve-sebze, mevsimlik giyim gibi) çıkarılmış TÜFE.'],
    ['FE25_OKTG03', 'B. İşlenmemiş gıda, enerji, alkollü içki, tütün ve altın hariç', 0, null, 'TCMB\'nin izlediği iki ana çekirdek göstergeden biri: oynak ve yönetilen kalemler dışarıda, işlenmiş gıda içeride.'],
    ['FE25_OKTG04', 'C. Enerji, gıda ve alkolsüz içecek, alkollü içki, tütün ve altın hariç', 0, null, 'En dar çekirdek enflasyon göstergesi: fiyat katılığını ve talep koşullarını en iyi yansıtan ölçü olarak izlenir.'],
    ['FE25_OKTG05', 'D. İşlenmemiş gıda, alkollü içki ve tütün hariç', 0, null, 'Enerji ve işlenmiş gıdayı içeren, B\'den geniş bir çekirdek ölçü.'],
    ['FE25_OKTG06', 'E. Alkollü içki ve tütün hariç', 0, null, 'Vergi ayarlamalarıyla sıçrayan alkol ve tütün dışındaki tüm TÜFE.'],
    ['FE25_OKTG07', 'F. Yönetilen-yönlendirilen fiyatlar hariç', 0, null, 'Kamunun belirlediği veya yönlendirdiği fiyatlar (enerji tarifeleri, alkol-tütün vergileri, bazı hizmetler) çıkarılmış TÜFE.'],
    ['FE25_OKTG08', '2. Mallar', 0, null, 'TÜFE\'deki tüm mallar: enerji, gıda ve enerji-gıda dışı mallar.'],
    ['FE25_OKTG09', '2.1 Enerji', 1, 'FE25_OKTG08', 'Elektrik, doğalgaz, akaryakıt ve diğer yakıtlar. Petrol fiyatı, kur ve tarife ayarlamalarına duyarlı.'],
    ['FE25_OKTG10', '2.2 Gıda ve alkolsüz içecekler', 1, 'FE25_OKTG08', 'İşlenmemiş ve işlenmiş gıda ile alkolsüz içecekler.'],
    ['FE25_OKTG11', '2.2.1 İşlenmemiş gıda', 2, 'FE25_OKTG10', 'Taze meyve-sebze ve diğer işlenmemiş gıda (et, yumurta, süt gibi). Hava koşulları ve arz şoklarına açık.'],
    ['FE25_OKTG12', '2.2.1.1 Taze meyve ve sebze', 3, 'FE25_OKTG11', 'TÜFE\'nin en oynak kalemi; güçlü mevsimsellik taşır.'],
    ['FE25_OKTG13', '2.2.1.2 Diğer işlenmemiş gıda', 3, 'FE25_OKTG11', 'Kırmızı et, tavuk, yumurta, süt, bakliyat gibi işlenmemiş gıdalar.'],
    ['FE25_OKTG14', '2.2.2 İşlenmiş gıda', 2, 'FE25_OKTG10', 'Ekmek, tahıllar ve diğer işlenmiş gıdalar. Maliyet (girdi, enerji, ücret) ve kur geçişini yansıtır.'],
    ['FE25_OKTG15', '2.2.2.1 Ekmek ve tahıllar', 3, 'FE25_OKTG14', 'Ekmek, un, makarna, pirinç ve diğer tahıl ürünleri.'],
    ['FE25_OKTG16', '2.2.2.2 Diğer işlenmiş gıda', 3, 'FE25_OKTG14', 'Süt ürünleri, yağlar, şeker, hazır gıdalar ve diğer işlenmiş ürünler.'],
    ['FE25_OKTG17', '2.3 Enerji ve gıda dışı mallar', 1, 'FE25_OKTG08', 'Temel mallar ile alkollü içki, tütün ve altın.'],
    ['FE25_OKTG18', '2.3.1 Temel mallar', 2, 'FE25_OKTG17', 'Giyim, dayanıklı mallar ve diğer temel mallar. Kur geçişinin en net görüldüğü grup.'],
    ['FE25_OKTG19', '2.3.1.1 Giyim ve ayakkabı', 3, 'FE25_OKTG18', 'Belirgin mevsimsellik: sezon sonu indirimleri (Ocak-Şubat, Temmuz-Ağustos) ve yeni sezon artışları.'],
    ['FE25_OKTG20', '2.3.1.2 Dayanıklı mallar (altın hariç)', 3, 'FE25_OKTG18', 'Otomobil, beyaz eşya, mobilya, elektronik. Kur ve ÖTV değişikliklerine duyarlı.'],
    ['FE25_OKTG21', '2.3.1.3 Diğer temel mallar', 3, 'FE25_OKTG18', 'Kişisel bakım, ilaç, kırtasiye, ev bakım ürünleri gibi diğer mallar.'],
    ['FE25_OKTG22', '2.3.2 Alkollü içecekler, tütün ve altın', 2, 'FE25_OKTG17', 'Vergi ayarlamaları (ÖTV) ve altın fiyatıyla hareket eden kalemler.'],
    ['FE25_OKTG23', '3. Hizmet', 0, null, 'Kira, lokanta-otel, ulaştırma, haberleşme ve diğer hizmetler. Ataletin (geçmiş enflasyona endeksleme) en güçlü olduğu grup.'],
    ['FE25_OKTG24', '3.1 Kira', 1, 'FE25_OKTG23', 'Gerçek kira. Sözleşme yenilemeleriyle geçmiş enflasyonu yavaş ve kalıcı biçimde yansıtır.'],
    ['FE25_OKTG25', '3.2 Lokanta ve oteller', 1, 'FE25_OKTG23', 'Yeme-içme ve konaklama hizmetleri. Gıda, ücret ve kira maliyetlerini taşır.'],
    ['FE25_OKTG26', '3.3 Ulaştırma hizmetleri', 1, 'FE25_OKTG23', 'Toplu taşıma, taksi, uçak bileti, araç bakım. Akaryakıt ve yönetilen fiyatlara duyarlı.'],
    ['FE25_OKTG27', '3.4 Haberleşme hizmetleri', 1, 'FE25_OKTG23', 'Telefon, internet ve posta hizmetleri.'],
    ['FE25_OKTG28', '3.5 Diğer hizmetler', 1, 'FE25_OKTG23', 'Sağlık, eğitim, eğlence-kültür, sigorta, kişisel bakım ve diğer hizmetler.'],
  ];
  const BY = Object.fromEntries(ITEMS.map((x) => [x[0], x]));
  const S = { k: 'TUKFIY2025_GENEL', rows: null };
  try { const h = (location.hash.match(/[#&]cpim=([A-Z0-9_]+)/) || [])[1]; if (h && BY[h]) S.k = h; } catch (e) { /* ignore */ }

  dash.loader('cpi_oktg', { description: '', fn: P.md() });
  // INFL sub-tabs: summary charts | monthly table. Opening a pane redraws what it holds (hidden panels are not drawn).
  function isub(k) {
    const f = document.querySelector('#eco .fsub[data-fn="INFL"]'); if (!f) return;
    f.querySelectorAll('[data-isub]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.isub === k)));
    f.querySelectorAll('[data-isubp]').forEach((d) => { d.hidden = d.dataset.isubp !== k; });
    if (window.TTrun) window.TTrun();
    try { sessionStorage.setItem('infl-sub', k); } catch (e) { /* ignore */ }
  }
  window.TTinflSub = isub;
  const st0 = document.createElement('style'); st0.textContent = '.isub-bar{display:flex;gap:3px;margin:4px 0}.isub-bar button{font:inherit;font-size:11px;background:#111;color:var(--mu);border:1px solid #2a2a2a;padding:4px 10px;cursor:pointer}.isub-bar button[aria-selected=true]{background:var(--am);color:#000;border-color:var(--am);font-weight:700}';
  document.head.appendChild(st0);
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.isub-bar [data-isub]'); if (b) isub(b.dataset.isub); });
  document.addEventListener('DOMContentLoaded', () => { let k = null; try { k = /[#&]cpim=/.test(location.hash) ? 'tab' : sessionStorage.getItem('infl-sub'); } catch (e) { /* ignore */ } if (k === 'tab') isub('tab'); });
  const qd = (t) => { const m = String(t || '').match(/^(\d{4})-(\d{1,2})/); return m ? [+m[1], +m[2]] : null; };
  // series of one item: [{y, m, v}] sorted, plus month-on-month and year-on-year changes
  function series(k) {
    const a = (S.rows || []).map((r) => { const d = qd(r.tarih); return d && isN(r[k]) ? { y: d[0], m: d[1], v: r[k] } : null; }).filter(Boolean).sort((p, q) => p.y - q.y || p.m - q.m);
    const at = {}; a.forEach((p) => { at[p.y * 12 + p.m] = p.v; });
    a.forEach((p) => { const i = p.y * 12 + p.m; p.mom = isN(at[i - 1]) ? (p.v / at[i - 1] - 1) * 100 : null; p.yoy = isN(at[i - 12]) ? (p.v / at[i - 12] - 1) * 100 : null; p.ytd = isN(at[p.y * 12]) ? (p.v / at[p.y * 12] - 1) * 100 : null; });
    return { a, at };
  }

  const CSS = `.cp-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:6px}
.cp-top>span{flex:1 1 320px}.cp-top label{margin-left:auto}.cp-top select{font:inherit;font-size:12px;background:#000;color:var(--yl);border:1px solid var(--am);padding:4px 6px;max-width:520px}
.cp-g{display:grid;grid-template-columns:minmax(300px,420px) 1fr;gap:6px;margin-bottom:6px}@media(max-width:1000px){.cp-g{grid-template-columns:1fr}}
.cp-card{border:1px solid var(--ln);background:#0b0b0b;padding:8px 10px;font-size:11.5px;line-height:1.5}.cp-card h3{margin:0 0 4px;color:var(--am);font-size:13px}
.cp-card .path{color:var(--mu);font-size:10.5px;margin-bottom:4px}.cp-k{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin-top:6px}.cp-k>div{border:1px solid #222;padding:4px 6px}
.cp-k .l{color:var(--mu);font-size:9.5px;letter-spacing:.04em}.cp-k .v{font-size:15px;color:var(--yl);font-weight:700}.cp-k .c{font-size:10px;color:var(--mu)}
.cp-tb{border-collapse:collapse;width:100%;font-size:11.5px}.cp-tb th{color:var(--am);font-weight:600;padding:3px 5px;text-align:right;border-bottom:1px solid #444;position:sticky;top:0;background:#000}
.cp-tb th:first-child,.cp-tb td:first-child{text-align:left}.cp-tb td{padding:3px 5px;text-align:right;border-bottom:1px solid #161616;font-variant-numeric:tabular-nums}
.cp-tb td.y{color:var(--am);font-weight:700}.cp-tb td.t{border-left:1px solid #444;font-weight:700;color:#fff}.cp-tb tr.ft td{border-top:1px solid #444;color:var(--mu)}.cp-tb tr.ft td:first-child{color:var(--am)}
.cp-tb td.na{color:#333}`;

  let ROOT = null;
  dash.draw('cpim-root', (el) => {
    const d = dash.data('cpi_oktg'), rows = d.status === 'ok' && Array.isArray(d.data) ? d.data : [];
    if (ROOT === el && el.firstChild && rows === S.rows) { chart(); return; }
    ROOT = el; S.rows = rows;
    if (!$('#cp-css')) { const st = document.createElement('style'); st.id = 'cp-css'; st.textContent = CSS; document.head.appendChild(st); }
    if (!rows.some((r) => isN(r.FE25_OKTG04))) { el.innerHTML = '<p class="note">Özel kapsamlı TÜFE verisi henüz yok: günlük EVDS işi data/cpi_oktg.txt dosyasını doldurduğunda burada görünür.</p>'; return; }
    render();
  });

  function render() {
    const el = ROOT;
    const opts = ITEMS.map(([k, l, lv]) => `<option value="${k}"${k === S.k ? ' selected' : ''}>${'  '.repeat(lv)}${esc(l)}</option>`).join('');
    el.innerHTML = `<div class="pn"><h2><span class="n">CPIM 1</span>TÜFE özel kapsamlı göstergeler · aylık fiyat değişimi<span class="s">% · TÜİK, 2025=100 · EVDS</span></h2><div class="bd">
      <div class="cp-top"><span class="mu" style="font-size:11px">Satırlar yıllar, sütunlar aylar: her hücre bir önceki aya göre % değişim. Sağdaki iki sütun: yıl sonu (Aralık/Aralık) ve yılbaşından bu yana.</span>
      <label style="font-size:11px;color:var(--am)">Kalem <select id="cp-sel">${opts}</select></label></div>
      <div class="cp-g"><div class="cp-card" id="cp-card"></div><div><div class="tt-chart" id="cp-ch" style="min-height:230px"></div></div></div>
      <div class="tw" style="max-height:640px;overflow:auto"><table class="cp-tb" id="cp-tb"></table></div>
      <details class="nt"><summary>Yöntem &amp; kaynak</summary><p class="note">Kaynak: TÜİK Tüketici Fiyat Endeksi, özel kapsamlı TÜFE göstergeleri (2025=100), TCMB EVDS veri grubu bie_oktug2025 ve genel endeks TP.TUKFIY2025.GENEL; seriler 2005'ten başlar, bu yüzden ilk aylık değişim Şubat 2005'tir. Aylık değişim = endeksin bir önceki aya oranı − 1. Renk: tablodaki tüm hücrelerin dağılımına göre, düşükten (yeşil) yükseğe (kırmızı). Alttaki satırlar her ayın yıllar boyunca ortalaması ve medyanı (mevsimsellik), son beş yıl ortalaması da ayrıca. Veri her iş günü EVDS'den yenilenir.</p></details>
      </div></div>`;
    $('#cp-sel').onchange = (e) => { S.k = e.target.value; try { history.replaceState(null, '', '#eco/INFL&cpim=' + S.k); } catch (x) { /* file:// */ } card(); table(); chart(); };
    card(); table(); chart();
  }

  function heat(v, lo, hi) {
    if (!isN(v)) return '';
    const t = Math.max(0, Math.min(1, (v - lo) / ((hi - lo) || 1)));
    const c = t < 0.5 ? [46 + (230 - 46) * t * 2, 160 + (190 - 160) * t * 2, 87 - 60 * t * 2] : [230 + 15 * (t - 0.5) * 2, 190 - 140 * (t - 0.5) * 2, 27 + 20 * (t - 0.5) * 2];
    return `background:rgba(${c.map(Math.round).join(',')},${0.18 + 0.42 * Math.abs(t - 0.5) * 2});`;
  }
  function table() {
    const { a } = series(S.k); const tb = $('#cp-tb'); if (!tb) return;
    const years = [...new Set(a.map((p) => p.y))].sort((x, y) => y - x);
    const cell = {}; a.forEach((p) => { cell[p.y + '-' + p.m] = p; });
    const vals = a.map((p) => p.mom).filter(isN).sort((x, y) => x - y);
    const q = (f) => vals.length ? vals[Math.min(vals.length - 1, Math.floor(f * vals.length))] : 0;
    const lo = q(0.05), hi = q(0.95);
    let h = `<thead><tr><th>Yıl</th>${MON.map((m) => `<th>${m}</th>`).join('')}<th style="border-left:1px solid #444">Yıl (Ara/Ara)</th><th>Yılbaşından</th></tr></thead><tbody>`;
    years.forEach((y) => {
      const dec = cell[y + '-12'], prevDec = cell[(y - 1) + '-12'];
      const last = [...Array(12).keys()].reverse().map((i) => cell[y + '-' + (i + 1)]).find(Boolean);
      const yr = dec && prevDec ? (dec.v / prevDec.v - 1) * 100 : null;
      const ytd = last && prevDec ? (last.v / prevDec.v - 1) * 100 : null;
      h += `<tr><td class="y">${y}</td>${MON.map((_, i) => { const p = cell[y + '-' + (i + 1)]; const v = p && p.mom; return isN(v) ? `<td style="${heat(v, lo, hi)}">${nf(v)}</td>` : '<td class="na">·</td>'; }).join('')}<td class="t">${nf(yr)}</td><td>${dec ? '' : nf(ytd)}</td></tr>`;
    });
    const col = (i, ys) => a.filter((p) => p.m === i + 1 && isN(p.mom) && (!ys || ys.includes(p.y))).map((p) => p.mom);
    const avg = (x) => x.length ? x.reduce((s, v) => s + v, 0) / x.length : null;
    const med = (x) => { if (!x.length) return null; const s = [...x].sort((p, q2) => p - q2); const n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2; };
    const last5 = years.filter((y) => cell[y + '-12']).slice(0, 5);
    h += `<tr class="ft"><td>Ortalama</td>${MON.map((_, i) => `<td>${nf(avg(col(i)))}</td>`).join('')}<td class="t"></td><td></td></tr>`;
    h += `<tr class="ft"><td>Medyan</td>${MON.map((_, i) => `<td>${nf(med(col(i)))}</td>`).join('')}<td class="t"></td><td></td></tr>`;
    h += `<tr class="ft"><td>Son 5 yıl ort.</td>${MON.map((_, i) => `<td>${nf(avg(col(i, last5)))}</td>`).join('')}<td class="t"></td><td></td></tr>`;
    tb.innerHTML = h + '</tbody>';
  }
  function card() {
    const it = BY[S.k], { a } = series(S.k), L = a[a.length - 1]; const c = $('#cp-card'); if (!c || !L) return;
    const H = series('TUKFIY2025_GENEL').a; const HL = H.find((p) => p.y === L.y && p.m === L.m);
    const path = []; let p = it[3]; while (p) { path.unshift(BY[p][1]); p = BY[p][3]; }
    const kids = ITEMS.filter((x) => x[3] === S.k).map((x) => x[1]);
    const ok = a.filter((x) => isN(x.mom));
    const mx = ok.reduce((m, x) => (!m || x.mom > m.mom ? x : m), null), mn = ok.reduce((m, x) => (!m || x.mom < m.mom ? x : m), null);
    const l3 = a.slice(-3).map((x) => x.mom).filter(isN); const ann3 = l3.length === 3 ? (Math.pow(l3.reduce((s, v) => s * (1 + v / 100), 1), 4) - 1) * 100 : null;
    const sameM = a.filter((x) => x.m === L.m && x.y < L.y && isN(x.mom)).map((x) => x.mom); const avgM = sameM.length ? sameM.reduce((s, v) => s + v, 0) / sameM.length : null;
    const dl = (x, y) => isN(x) && isN(y) ? (x - y > 0 ? '+' : '') + nf(x - y) + ' pp' : '—';
    const per = `${MON[L.m - 1]} ${L.y}`;
    c.innerHTML = `<h3>${esc(it[1])}</h3><div class="path">${path.length ? esc(path.join(' › ')) + ' › ' : ''}${esc(it[1])} · EVDS TP.${S.k.replace('_', '.')}</div>
      <div>${esc(it[4])}</div>${kids.length ? `<div class="mu" style="margin-top:4px">Alt kalemler: ${esc(kids.join(' · '))}</div>` : ''}
      <div class="cp-k">
        <div><div class="l">AYLIK · ${per}</div><div class="v">%${nf(L.mom)}</div><div class="c">genel TÜFE ${HL && S.k !== 'TUKFIY2025_GENEL' ? '%' + nf(HL.mom) + ' · fark ' + dl(L.mom, HL.mom) : ''}</div></div>
        <div><div class="l">YILLIK</div><div class="v">%${nf(L.yoy, 1)}</div><div class="c">${HL && S.k !== 'TUKFIY2025_GENEL' ? 'genel %' + nf(HL.yoy, 1) + ' · ' + dl(L.yoy, HL.yoy) : '12 aylık'}</div></div>
        <div><div class="l">YILBAŞINDAN</div><div class="v">%${nf(L.m === 12 ? (a.find((x) => x.y === L.y && x.m === 12) || {}).yoy : L.ytd, 1)}</div><div class="c">${L.y - 1} sonundan bu yana</div></div>
        <div><div class="l">SON 3 AY, YILLIKLANDIRILMIŞ</div><div class="v">%${nf(ann3, 1)}</div><div class="c">mevsimsellikten arındırılmamış</div></div>
        <div><div class="l">${MON[L.m - 1].toUpperCase()} ORTALAMASI</div><div class="v">%${nf(avgM)}</div><div class="c">${sameM.length} yılın aynı ayı · bu yıl ${dl(L.mom, avgM)}</div></div>
        <div><div class="l">ENDEKS (2025=100)</div><div class="v">${nf(L.v)}</div><div class="c">en yüksek aylık %${nf(mx && mx.mom)} (${mx ? MON[mx.m - 1] + ' ' + mx.y : ''}) · en düşük %${nf(mn && mn.mom)} (${mn ? MON[mn.m - 1] + ' ' + mn.y : ''})</div></div>
      </div>`;
  }
  function chart() {
    const el = $('#cp-ch'); if (!el || !S.rows) return;
    const dt = (p) => new Date(Date.UTC(p.y, p.m - 1, 15));
    const s1 = series(S.k).a.filter((p) => isN(p.yoy)).map((p) => ({ x: dt(p), y: p.yoy }));
    const ser = [{ name: BY[S.k][1] + ' · yıllık %', color: '#ffa028', width: 2.2, values: s1 }];
    if (S.k !== 'TUKFIY2025_GENEL') ser.push({ name: 'TÜFE genel · yıllık %', color: '#8a8a8a', width: 1.2, dash: true, values: series('TUKFIY2025_GENEL').a.filter((p) => isN(p.yoy)).map((p) => ({ x: dt(p), y: p.yoy })) });
    TT.chart(el, ser, { height: 230, yFmt: (v) => v.toFixed(0) + '%', tipFmt: (v) => nf(v, 1) + '%', log: false });
  }
})();
