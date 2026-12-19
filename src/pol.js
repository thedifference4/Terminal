// POL · geopolitics & policy page. Data: data/pol.json (scripts/pol.py, GitHub Actions three times a day).
// Sub-tabs (fsub hosts [data-pol="…"]): OZET summary & Türkiye risk gauge, GND news themes (GDELT volume & tone),
// TRP Türkiye politics (polls, governance), GPRC country geopolitical risk, SAV defence, energy & hedges (markets,
// military spending), HBR news & analysis (Turkish headlines, think tanks).
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? L.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const pc = (v, d) => isN(v) ? (v > 0 ? '+' : '') + nf(v, d == null ? 1 : d) + '%' : '—';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cl = (v) => isN(v) ? (v > 0 ? 'up' : v < 0 ? 'dn' : '') : '';
  const mean = (a) => { const v = (a || []).filter(isN); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const chg = (v, k) => { const a = (v || []).filter(isN); if (a.length < 2 * k) return null; const x = mean(a.slice(-k)), y = mean(a.slice(-2 * k, -k)); return y ? (x / y - 1) * 100 : null; };
  let P = null, PR = null;
  const load = (force) => { if (PR && !force) return PR; PR = fetch('data/pol.json?v=' + Date.now().toString(36).slice(0, -4), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((j) => (P = j)); return PR; };
  const CSS = `.pol .g2{display:grid;grid-template-columns:1fr 1fr;gap:4px}.pol .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}@media(max-width:1100px){.pol .g2,.pol .g3{grid-template-columns:1fr}}
.pol .bx{border:1px solid var(--ln);background:#0b0b0b;padding:6px 8px;margin-bottom:4px}.pol h4{margin:0 0 5px;font-size:10px;color:var(--am);letter-spacing:.06em;text-transform:uppercase;display:flex;gap:8px;align-items:baseline}.pol h4 span{color:var(--mu);text-transform:none;letter-spacing:0;font-weight:400}
.pol .brief li{margin:3px 0;line-height:1.45}.pol .gauge{display:flex;gap:14px;align-items:center}.pol .gv{font-size:42px;font-weight:700;line-height:1}
.pol .seg{display:flex;flex-wrap:wrap;gap:2px;margin:0 0 5px}.pol .seg button{font:inherit;font-size:10.5px;background:#141414;color:var(--mu);border:1px solid #2a2a2a;padding:3px 7px;cursor:pointer}.pol .seg button[aria-pressed=true]{background:var(--am);color:#000;border-color:var(--am)}
.pol .nl a{display:block;color:var(--tx,#ddd);text-decoration:none;padding:5px 2px;border-bottom:1px solid #161616;font-size:12px}.pol .nl a:hover{background:#1d1505}.pol .nl a span{display:block;color:var(--mu);font-size:10.5px;margin-top:1px}.pol .nl a i{font-style:normal;color:var(--cy,#3cc8f0);margin-left:6px}
.pol tr[data-k]{cursor:pointer}.pol tr[data-k]:hover,.pol tr.on{background:#1d1505}.pol .tag{display:inline-block;border:1px solid #333;color:var(--mu);font-size:9.5px;padding:0 4px;margin-left:4px}`;
  const css = () => { if (!document.getElementById('pol-css')) { const s = document.createElement('style'); s.id = 'pol-css'; s.textContent = CSS; document.head.appendChild(s); } };
  const ax = (g, a) => g.call(a).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
  // multi-line chart: series [{n, d:[dates], v:[values], c}]
  function lines(el, series, o) {
    o = o || {}; el.innerHTML = ''; const W = Math.max(320, el.clientWidth || 600), H = o.h || 220, m = { l: 40, r: 10, t: 16, b: 22 };
    const S = series.map((s) => ({ n: s.n, c: s.c, w: s.w, pts: s.d.map((d, i) => [new Date(d.length === 7 ? d + '-15' : d), s.v[i]]).filter((p) => isN(p[1]) && !isNaN(p[0])) })).filter((s) => s.pts.length > 1);
    if (!S.length) { el.innerHTML = '<p class="note">Veri yok.</p>'; return; }
    const x = d3.scaleTime().domain(d3.extent(S.flatMap((s) => s.pts.map((p) => p[0])))).range([m.l, W - m.r]);
    const ext = d3.extent(S.flatMap((s) => s.pts.map((p) => p[1])).concat(o.zero ? [0] : []));
    const y = d3.scaleLinear().domain(ext).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.label || 'grafik');
    ax(svg.append('g').attr('transform', `translate(0,${H - m.b})`), d3.axisBottom(x).ticks(Math.min(8, W / 80)));
    ax(svg.append('g').attr('transform', `translate(${m.l},0)`), d3.axisLeft(y).ticks(5).tickFormat((v) => nf(v, Math.abs(ext[1] - ext[0]) < 5 ? 1 : 0)));
    if (o.ref != null) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(o.ref)).attr('y2', y(o.ref)).attr('stroke', '#666').attr('stroke-dasharray', '3 3');
    S.forEach((s) => svg.append('path').attr('d', d3.line().x((p) => x(p[0])).y((p) => y(p[1]))(s.pts)).attr('fill', 'none').attr('stroke', s.c || '#ffa028').attr('stroke-width', s.w || 1.6));
    if (S.length > 1) S.forEach((s, i) => { svg.append('rect').attr('x', m.l + 6 + i * 100).attr('y', 2).attr('width', 10).attr('height', 3).attr('fill', s.c); svg.append('text').attr('x', m.l + 20 + i * 100).attr('y', 7).attr('fill', '#aaa').attr('font-size', 10).text(s.n); });
    const fo = svg.append('g').style('display', 'none'), ln = fo.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#555'), tx = fo.append('text').attr('fill', '#ddd').attr('font-size', 10).attr('y', m.t + 8);
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
      .on('mousemove', (e) => { const [mx] = d3.pointer(e), d = x.invert(mx); fo.style('display', null); ln.attr('x1', mx).attr('x2', mx);
        const vals = S.map((s) => { const i = d3.bisector((p) => p[0]).center(s.pts, d); return s.n ? s.n + ' ' + nf(s.pts[i][1], 1) : nf(s.pts[i][1], 1); }); tx.attr('x', Math.min(mx + 6, W - 200)).text(d3.timeFormat('%d.%m.%Y')(d) + ' · ' + vals.join(' · ')); })
      .on('mouseleave', () => fo.style('display', 'none'));
  }
  const spark = (v, col) => { const a = (v || []).filter(isN); if (a.length < 2) return ''; const lo = Math.min(...a), hi = Math.max(...a), r = hi - lo || 1; return `<svg width="90" height="18" viewBox="0 0 90 18"><polyline fill="none" stroke="${col}" stroke-width="1.2" points="${a.map((x, i) => (i / (a.length - 1) * 90).toFixed(1) + ',' + (17 - (x - lo) / r * 16).toFixed(1)).join(' ')}"/></svg>`; };
  const news = (A, tagk) => (A || []).map((a) => `<a href="${esc(a.u)}" target="_blank" rel="noopener">${esc(a.t)}${a.x ? `<span style="color:#aaa">${esc(a.x.slice(0, 200))}</span>` : ''}<span>${esc(a.s || '')} · ${esc(a.d || '')}${tagk && a[tagk] ? (Array.isArray(a[tagk]) ? a[tagk] : [a[tagk]]).map((t) => `<b class="tag">${esc(t)}</b>`).join('') : ''}</span></a>`).join('') || '<p class="note">Haber yok.</p>';
  const COL = ['#ffa028', '#3cc8f0', '#2ee66b', '#ff4d4d', '#c77dff', '#ffd36b', '#8ecae6', '#f4978e', '#b5e48c', '#aaa'];
  const PCOL = { AKP: '#f5a623', CHP: '#e3342f', MHP: '#b8312f', DEM: '#8e44ad', 'İYİ': '#3cc8f0', YRP: '#2ecc71', ZP: '#7f8c8d', 'TİP': '#c0392b', DEVA: '#1abc9c', GP: '#16a085' };

  // ---------------------------------------------------------------- views
  const V = {};
  V.OZET = (el) => {
    const R = P.risk || {}, g = R.gauge, col = !isN(g) ? '#888' : g >= 70 ? '#ff4d4d' : g >= 45 ? '#ffa028' : '#2ee66b';
    el.innerHTML = `<div class="g2"><div class="bx"><h4>Günün özeti <span>${esc(P.asof)} · sayılardan kurallarla üretilir</span></h4><ul class="brief">${(P.brief || []).map((b) => `<li>${esc(b)}</li>`).join('') || '<li class="mu">Özet yok.</li>'}</ul></div>
      <div class="bx"><h4>Türkiye jeopolitik risk göstergesi <span>0 sakin · 100 gergin</span></h4><div class="gauge"><div class="gv" style="color:${col}">${isN(g) ? nf(g, 0) : '—'}</div>
      <table class="tb" style="flex:1">${(R.comp || []).map((c) => `<tr><td>${esc(c.n)}</td><td class="r">${nf(c.v, c.u === 'bp' ? 0 : 2)}${c.u === 'bp' ? ' bp' : c.u || ''}</td><td style="width:90px"><span style="display:inline-block;height:7px;width:${Math.round(c.p || 0)}%;background:${(c.p || 0) >= 70 ? '#ff4d4d' : (c.p || 0) >= 45 ? '#ffa028' : '#2ee66b'}"></span></td><td class="r mu">${nf(c.p, 0)}</td><td class="mu">${esc(c.d || '')}</td></tr>`).join('')}</table></div>
      <p class="note">Her bileşen 0–100: CDS Türkiye’nin 2018–2025 aralığına göre (200 bp = 0, 700 bp = 100); GPR, haber tonu (ters) ve USD/TRY oynaklığı son 3 yılın yüzdeliği. Gösterge bileşenlerin ortalaması.</p></div></div>
      <div class="g2"><div class="bx"><h4>Küresel jeopolitik risk · günlük <span>GPR (Caldara &amp; Iacoviello), 7 günlük ort.</span></h4><div data-c="gprd"></div></div>
      <div class="bx"><h4>Türkiye jeopolitik riski · aylık <span>GPR ülke endeksi</span></h4><div data-c="gprt"></div></div></div>
      <div class="g2"><div class="bx"><h4>Küresel GPR · tehdit ve eylem <span>aylık, 1985–2019 = 100</span></h4><div data-c="gprm"></div></div>
      <div class="bx"><h4>Ekonomi politikası belirsizliği <span>küresel, aylık (Baker, Bloom &amp; Davis)</span></h4><div data-c="epu"></div></div></div>`;
    const q = (k) => el.querySelector('[data-c="' + k + '"]'), G = P.gpr || {};
    if (G.d) lines(q('gprd'), [{ n: 'GPR', d: G.d.d, v: G.d.ma7 || G.d.v, c: '#ffa028' }], { h: 200 });
    if (G.c && G.c.TUR) lines(q('gprt'), [{ n: 'Türkiye', d: G.c.TUR.d, v: G.c.TUR.v, c: '#e3342f' }], { h: 200 });
    if (G.m) { const k = G.m.d.length - 240; lines(q('gprm'), [{ n: 'GPR', d: G.m.d.slice(k), v: G.m.gpr.slice(k), c: '#ffa028' }, { n: 'Tehdit', d: G.m.d.slice(k), v: (G.m.threat || []).slice(k), c: '#3cc8f0', w: 1 }, { n: 'Eylem', d: G.m.d.slice(k), v: (G.m.act || []).slice(k), c: '#ff4d4d', w: 1 }], { h: 200, ref: 100 }); }
    const E = P.epu || {}; if (E.g) lines(q('epu'), [{ n: 'Küresel', d: E.g.d.slice(-120), v: E.g.v.slice(-120), c: '#c77dff' }].concat(E.us ? [] : []), { h: 200 });
  };
  const TS = { k: 'trgr' };
  V.GND = (el) => {
    const T = P.themes || {}, rows = Object.entries(T).map(([k, e]) => ({ k, e, c7: chg(e.v, 7), c30: chg(e.v, 30), t7: mean((e.t || []).slice(-7)), g7: mean((e.gs || []).slice(-7)), g90: mean((e.gs || []).slice(-90)), f7: mean((e.cf || []).slice(-7)) }));
    if (!T[TS.k] && rows[0]) TS.k = rows[0].k;
    const e = T[TS.k] || {}, ld = (e.d || [])[(e.d || []).length - 1];
    el.innerHTML = `<div class="g2"><div class="bx"><h4>Gündem temaları <span>GDELT olay verisi: dünya basınında ülke çiftleri arasındaki olaylar · günlük · satıra tıklayın · son gün ${esc(ld || '—')}</span></h4><div class="tw"><table class="tb"><thead><tr><th>Tema</th><th class="r">Haber payı 7g</th><th class="r">30g</th><th>Pay (son 90 gün)</th><th class="r">Ton 7g</th><th class="r">Goldstein 7g</th><th class="r">90g</th><th class="r">Çatışma payı 7g</th><th>Goldstein</th></tr></thead><tbody>
      ${rows.map((r) => `<tr data-k="${r.k}" class="${r.k === TS.k ? 'on' : ''}"><td>${r.e.g === 'tr' ? '<b class="tag" style="color:var(--am);border-color:var(--am);margin:0 4px 0 0">TR</b>' : ''}${esc(r.e.n)}</td><td class="r ${cl(r.c7)}">${pc(r.c7, 0)}</td><td class="r ${cl(r.c30)}">${pc(r.c30, 0)}</td><td>${spark((r.e.v || []).slice(-90), '#ffa028')}</td><td class="r ${cl(r.t7)}">${nf(r.t7, 2)}</td><td class="r ${cl(r.g7)}">${nf(r.g7, 2)}</td><td class="r mu">${nf(r.g90, 2)}</td><td class="r">${isN(r.f7) ? nf(r.f7, 0) + '%' : '—'}</td><td>${spark((r.e.gs || []).slice(-90), '#3cc8f0')}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">Haber payı: temanın olaylarını aktaran haberlerin, o gün kodlanan tüm olay haberleri içindeki payı (binde); sütunlar son 7 (30) günün önceki 7 (30) güne göre değişimi. Ton: −10 çok olumsuz … +10 çok olumlu. Goldstein: olayların çatışma–işbirliği ölçeği (−10 savaş … +10 ittifak). Çatışma payı: sözlü ve fiili çatışma olaylarının (CAMEO dörtlü sınıf 3–4) payı. Kaynak: GDELT Project günlük olay dosyaları.</p></div>
      <div class="bx"><h4>${esc(e.n || '')}</h4><div class="g2"><div><h4>Haber payı (‰) · 7g ort.</h4><div data-c="v"></div></div><div><h4>Goldstein · 7g ort.</h4><div data-c="g"></div></div><div><h4>Ton · 7g ort.</h4><div data-c="t"></div></div><div><h4>Çatışma payı (%) · 7g ort.</h4><div data-c="f"></div></div></div>
      <h4 style="margin-top:6px">Son haberler <span>Google News, son 3 gün</span></h4><div class="nl">${news(e.a)}</div></div></div>`;
    const ma = (a) => (a || []).map((_, i) => mean(a.slice(Math.max(0, i - 6), i + 1)));
    lines(el.querySelector('[data-c=v]'), [{ d: e.d || [], v: ma(e.v), c: '#ffa028' }], { h: 140 });
    lines(el.querySelector('[data-c=g]'), [{ d: e.d || [], v: ma(e.gs), c: '#3cc8f0' }], { h: 140, ref: 0 });
    lines(el.querySelector('[data-c=t]'), [{ d: e.d || [], v: ma(e.t), c: '#c77dff' }], { h: 140, ref: 0 });
    lines(el.querySelector('[data-c=f]'), [{ d: e.d || [], v: ma(e.cf), c: '#ff4d4d' }], { h: 140 });
    el.querySelectorAll('tr[data-k]').forEach((r) => { r.onclick = () => { TS.k = r.dataset.k; V.GND(el); }; });
  };
  const TP = { ind: 'rule-of-law-index' };
  V.TRP = (el) => {
    const pl = P.polls, W = P.wgi;
    el.innerHTML = `<div class="bx"><h4>Seçim anketleri <span>${pl ? esc(pl.src) + ' · son ' + pl.rows.length + ' anket · 10 anketlik hareketli ortalama' : ''}</span></h4><div data-c="pl">${pl ? '' : '<p class="note">Şu an otomatik okunabilen güncel bir anket tablosu yok (Wikipedia’da bir sonraki seçim için anket derlemesi henüz bulunmuyor). Tablo açıldığında burada kendiliğinden görünür.</p>'}</div></div>
      <div class="g2"><div class="bx"><h4>Son anketler</h4><div class="tw" style="max-height:340px;overflow:auto"><table class="tb"><thead><tr><th>Tarih</th><th>Firma</th>${pl ? pl.parties.slice(0, 7).map((p) => `<th class="r">${esc(p)}</th>`).join('') : ''}</tr></thead><tbody>${pl ? pl.rows.slice(-40).reverse().map((r) => `<tr><td class="mu">${esc(r.d)}</td><td>${esc(r.f)}</td>${pl.parties.slice(0, 7).map((p) => `<td class="r">${nf(r[p], 1)}</td>`).join('')}</tr>`).join('') : ''}</tbody></table></div></div>
      <div class="bx"><h4>Yönetişim ve demokrasi göstergeleri <span>${W ? esc(W.src || '') : ''} · son yıl</span></h4><div class="seg" data-c="ind"></div><div data-c="wr"></div><div data-c="wt"></div></div></div>`;
    if (pl && pl.rows.length) {
      const ps = pl.parties.slice(0, 6), roll = (p) => { const r = pl.rows.filter((x) => isN(x[p])); return { d: r.map((x) => x.d), v: r.map((x, i) => mean(r.slice(Math.max(0, i - 9), i + 1).map((z) => z[p]))) }; };
      lines(el.querySelector('[data-c=pl]'), ps.map((p, i) => Object.assign({ n: p, c: PCOL[p] || COL[i] }, roll(p))), { h: 260 });
    }
    if (W && W.ind) {
      const seg = el.querySelector('[data-c=ind]'); seg.innerHTML = Object.entries(W.ind).map(([k, o]) => `<button data-i="${k}" aria-pressed="${k === TP.ind}">${esc(o.n)}</button>`).join('');
      seg.onclick = (e) => { const b = e.target.closest('button'); if (b) { TP.ind = b.dataset.i; V.TRP(el); } };
      const I = W.ind[TP.ind] || Object.values(W.ind)[0], last = Object.entries(I.v).map(([c, s]) => { const ys = Object.keys(s).sort(); return { c, n: W.names[c] || c, y: ys[ys.length - 1], v: s[ys[ys.length - 1]] }; }).filter((x) => isN(x.v)).sort((a, b) => b.v - a.v);
      const mx = d3.max(last, (x) => Math.abs(x.v)) || 1, bad = /corruption/.test(TP.ind);
      const wr = el.querySelector('[data-c=wr]'); wr.innerHTML = '<div style="max-height:300px;overflow:auto"><table class="tb">' + last.map((x) => `<tr${x.c === 'TUR' ? ' style="color:var(--am)"' : ''}><td>${esc(x.n)}</td><td style="width:50%"><span style="display:inline-block;height:7px;width:${Math.abs(x.v) / mx * 100}%;background:${x.c === 'TUR' ? '#ffa028' : bad ? '#8a2626' : '#2e6b45'}"></span></td><td class="r">${nf(x.v, mx > 5 ? 0 : 2)}</td><td class="mu">${x.y}</td></tr>`).join('') + '</table></div>';
      const tr = I.v.TUR || {}, gr = I.v.GRC || {}, pl2 = I.v.POL || {};
      lines(el.querySelector('[data-c=wt]'), [{ n: 'Türkiye', d: Object.keys(tr).map((y) => y + '-06-30'), v: Object.values(tr), c: '#e3342f' }, { n: 'Yunanistan', d: Object.keys(gr).map((y) => y + '-06-30'), v: Object.values(gr), c: '#3cc8f0' }, { n: 'Polonya', d: Object.keys(pl2).map((y) => y + '-06-30'), v: Object.values(pl2), c: '#aaa', w: 1 }], { h: 170 });
    }
  };
  V.GPRC = (el) => {
    const C = (P.gpr || {}).c || {}, rows = Object.entries(C).map(([k, c]) => { const v = c.v.filter(isN); return { k, n: c.n, last: v[v.length - 1], y1: mean(v.slice(-12)), y5: mean(v.slice(-60)), d: c.d[c.d.length - 1], v }; }).sort((a, b) => b.last - a.last);
    el.innerHTML = `<div class="g2"><div class="bx"><h4>Ülke jeopolitik risk endeksleri <span>GPR ülke endeksi: ülkeyi riskle birlikte anan haberlerin payı (%) · aylık</span></h4><div class="tw" style="max-height:620px;overflow:auto"><table class="tb"><thead><tr><th>Ülke</th><th class="r">Son ay</th><th class="r">12 ay ort.</th><th class="r">5 yıl ort.</th><th class="r">Son / 5 yıl</th><th>10 yıl</th></tr></thead><tbody>
      ${rows.map((r) => `<tr data-k="${r.k}"${r.k === 'TUR' ? ' style="color:var(--am)"' : ''}><td>${esc(r.n)}</td><td class="r">${nf(r.last, 2)}</td><td class="r">${nf(r.y1, 2)}</td><td class="r mu">${nf(r.y5, 2)}</td><td class="r ${cl(r.last / r.y5 - 1)}">${isN(r.y5) && r.y5 ? '×' + nf(r.last / r.y5, 2) : '—'}</td><td>${spark(r.v, r.k === 'TUR' ? '#e3342f' : '#888')}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="bx"><h4>Karşılaştırma <span>satıra tıklayarak ülke ekleyip çıkarın</span></h4><div data-c="c"></div><p class="note">Kaynak: Caldara, D. ve Iacoviello, M. (2022), “Measuring Geopolitical Risk”, American Economic Review. Son veri: ${esc(rows[0] ? rows[0].d : '—')}.</p></div></div>`;
    const sel = (V.GPRC.sel = V.GPRC.sel || ['TUR', 'RUS', 'ISR', 'CHN']);
    lines(el.querySelector('[data-c=c]'), sel.filter((k) => C[k]).map((k, i) => ({ n: C[k].n, d: C[k].d, v: C[k].v, c: k === 'TUR' ? '#e3342f' : COL[(i + 1) % COL.length] })), { h: 320 });
    el.querySelectorAll('tr[data-k]').forEach((r) => { r.onclick = () => { const i = sel.indexOf(r.dataset.k); if (i >= 0) sel.splice(i, 1); else sel.push(r.dataset.k); V.GPRC(el); }; });
  };
  V.SAV = (el) => {
    const M = P.mkt || [], G = [['bist', 'BIST savunma'], ['us', 'ABD savunma'], ['eu', 'Avrupa savunma'], ['etf', 'Savunma ETF’leri'], ['hedge', 'Jeopolitik korunma: enerji, altın, oynaklık, kur']];
    const tb = (g) => `<table class="tb"><thead><tr><th>Varlık</th><th class="r">Son</th><th class="r">1G</th><th class="r">1H</th><th class="r">1A</th><th class="r">YB</th><th class="r">1Y</th><th>1 yıl</th></tr></thead><tbody>${M.filter((m) => m.g === g).map((m) => `<tr><td>${esc(m.n)} <span class="mu">${esc(m.s)}</span></td><td class="r">${nf(m.px, m.px > 100 ? 1 : 2)}</td><td class="r ${cl(m.d1)}">${pc(m.d1)}</td><td class="r ${cl(m.w1)}">${pc(m.w1)}</td><td class="r ${cl(m.m1)}">${pc(m.m1)}</td><td class="r ${cl(m.ytd)}">${pc(m.ytd)}</td><td class="r ${cl(m.y1)}">${pc(m.y1, 0)}</td><td>${spark(m.wk && m.wk.v, (m.y1 || 0) >= 0 ? '#2ee66b' : '#ff4d4d')}</td></tr>`).join('')}</tbody></table>`;
    const Mi = P.mil || {}, I = Mi.ind || {}, gdp = I['MS.MIL.XPND.GD.ZS'], ex = I['MS.MIL.XPRT.KD'];
    el.innerHTML = `<div class="g2">${G.slice(0, 4).map(([g, n]) => `<div class="bx"><h4>${n}</h4>${tb(g)}</div>`).join('')}</div><div class="bx"><h4>${G[4][1]}</h4>${tb('hedge')}</div>
      <div class="bx"><h4>Savunma hisseleri ve petrol · 1 yıl, başlangıç = 100</h4><div data-c="rel"></div></div>
      <div class="g2"><div class="bx"><h4>NATO ülkeleri askeri harcama <span>% GSYH · son yıl · %2 hedefi kesikli çizgi</span></h4><div data-c="nato"></div></div>
      <div class="bx"><h4>Türkiye: askeri harcama <span>SIPRI · % GSYH ve sabit fiyatlarla USD</span></h4><div data-c="trm"></div><div data-c="tre"></div></div></div>
      <p class="note">Piyasa: Yahoo Finance (günlük kapanış). Askeri harcama: SIPRI (Our World in Data üzerinden).</p>`;
    const rb = (s) => { const m = M.find((x) => x.s === s); if (!m || !m.wk) return null; const b = m.wk.v.find(isN); return { n: m.n, d: m.wk.d, v: m.wk.v.map((x) => isN(x) ? x / b * 100 : null) }; };
    lines(el.querySelector('[data-c=rel]'), [['ASELS.IS', '#e3342f'], ['ITA', '#3cc8f0'], ['EUAD', '#2ee66b'], ['RHM.DE', '#c77dff'], ['BZ=F', '#ffa028']].map(([s, c]) => Object.assign({ c }, rb(s) || { n: s, d: [], v: [] })), { h: 240, ref: 100 });
    if (gdp) {
      const NA = Mi.nato || [], last = NA.map((c) => { const s = gdp.v[c] || {}, ys = Object.keys(s).sort(); return { c, n: (Mi.names || {})[c] || c, v: s[ys[ys.length - 1]], y: ys[ys.length - 1] }; }).filter((x) => isN(x.v)).sort((a, b) => b.v - a.v);
      const e2 = el.querySelector('[data-c=nato]'), W = Math.max(320, e2.clientWidth || 600), H = 14 * last.length + 20, x = d3.scaleLinear().domain([0, d3.max(last, (d) => d.v) * 1.05]).range([110, W - 40]);
      const svg = d3.select(e2).append('svg').attr('width', W).attr('height', H);
      last.forEach((d, i) => { svg.append('text').attr('x', 104).attr('y', 14 * i + 11).attr('text-anchor', 'end').attr('fill', d.c === 'TUR' ? '#ffa028' : '#aaa').attr('font-size', 10).text(d.n);
        svg.append('rect').attr('x', 110).attr('y', 14 * i + 3).attr('width', x(d.v) - 110).attr('height', 10).attr('fill', d.c === 'TUR' ? '#ffa028' : d.v >= 2 ? '#2e6b45' : '#5c2a2a');
        svg.append('text').attr('x', x(d.v) + 4).attr('y', 14 * i + 11).attr('fill', '#ccc').attr('font-size', 10).text(nf(d.v, 2) + '% · ' + d.y); });
      svg.append('line').attr('x1', x(2)).attr('x2', x(2)).attr('y1', 0).attr('y2', H - 10).attr('stroke', '#fff').attr('stroke-dasharray', '3 3');
      const tr = gdp.v.TUR || {}; lines(el.querySelector('[data-c=trm]'), [{ n: 'Türkiye % GSYH', d: Object.keys(tr).map((y) => y + '-06-30'), v: Object.values(tr), c: '#ffa028' }, { n: 'Yunanistan', d: Object.keys(gdp.v.GRC || {}).map((y) => y + '-06-30'), v: Object.values(gdp.v.GRC || {}), c: '#3cc8f0', w: 1 }], { h: 170, ref: 2 });
    }
    const usd = I['MS.MIL.XPND.CD']; if (ex && ex.v.TUR) { const s = ex.v.TUR; lines(el.querySelector('[data-c=tre]'), [{ n: 'Türkiye silah ihracatı (TIV, mn)', d: Object.keys(s).map((y) => y + '-06-30'), v: Object.values(s).map((v) => v / 1e6), c: '#2ee66b' }], { h: 150 }); } else if (usd && usd.v.TUR) { const s = usd.v.TUR; lines(el.querySelector('[data-c=tre]'), [{ n: 'Türkiye askeri harcama (mr USD, sabit)', d: Object.keys(s).map((y) => y + '-06-30'), v: Object.values(s).map((v) => v / 1e9), c: '#2ee66b' }, { n: 'Yunanistan', d: Object.keys(usd.v.GRC || {}).map((y) => y + '-06-30'), v: Object.values(usd.v.GRC || {}).map((v) => v / 1e9), c: '#3cc8f0', w: 1 }], { h: 150 }); }
  };
  const HS = { tag: '', src: '', tt: '' };
  V.HBR = (el) => {
    const TN = P.trnews || [], TK = P.tanks || [], tags = Array.from(new Set(TN.map((a) => a.g))).filter(Boolean), ttags = Array.from(new Set(TK.flatMap((a) => a.g || []))), srcs = Array.from(new Set(TK.map((a) => a.s)));
    const tn = TN.filter((a) => !HS.tag || a.g === HS.tag), tk = TK.filter((a) => (!HS.src || a.s === HS.src) && (!HS.tt || (a.g || []).includes(HS.tt)));
    el.innerHTML = `<div class="g2"><div class="bx"><h4>Türkçe haberler <span>dış politika, savunma, güvenlik · Google News · son 3 gün · ${TN.length} başlık</span></h4><div class="seg" data-c="t1"><button data-v="" aria-pressed="${!HS.tag}">Hepsi</button>${tags.map((t) => `<button data-v="${esc(t)}" aria-pressed="${HS.tag === t}">${esc(t)}</button>`).join('')}</div><div class="nl" style="max-height:700px;overflow:auto">${news(tn.slice(0, 150), 'g')}</div></div>
      <div class="bx"><h4>Analizler <span>düşünce kuruluşları ve politika yayınları · ${TK.length} yazı</span></h4><div class="seg" data-c="t2"><button data-v="" aria-pressed="${!HS.tt}">Tüm konular</button>${ttags.map((t) => `<button data-v="${esc(t)}" aria-pressed="${HS.tt === t}">${esc(t)}</button>`).join('')}</div>
      <div class="seg" data-c="t3"><button data-v="" aria-pressed="${!HS.src}">Tüm kaynaklar</button>${srcs.map((t) => `<button data-v="${esc(t)}" aria-pressed="${HS.src === t}">${esc(t)}</button>`).join('')}</div><div class="nl" style="max-height:650px;overflow:auto">${news(tk.slice(0, 150), 'g')}</div></div></div>`;
    const bind = (k, f) => { el.querySelector('[data-c=' + k + ']').onclick = (e) => { const b = e.target.closest('button'); if (b) { HS[f] = b.dataset.v; V.HBR(el); } }; };
    bind('t1', 'tag'); bind('t2', 'tt'); bind('t3', 'src');
  };

  function draw(h) { const fn = h.dataset.pol; css(); h.classList.add('pol');
    if (!P) { h.innerHTML = '<p class="note">Yükleniyor…</p>'; load().then(() => draw(h)).catch((e) => { h.innerHTML = '<p class="note">Veri yok (data/pol.json · ' + esc(e.message) + '). İlk veri GitHub’da üretiliyor.</p>'; PR = null; }); return; }
    try { V[fn](h); h.__drawn = P.asof; } catch (e) { h.innerHTML = '<p class="note">Çizim hatası: ' + esc(e.message) + '</p>'; } }
  const tick = () => document.querySelectorAll('[data-pol]').forEach((h) => { if (h.offsetParent !== null && (!h.__drawn || (P && h.__drawn !== P.asof))) draw(h); });
  document.addEventListener('click', () => setTimeout(tick, 60)); document.addEventListener('tt-run', tick); document.addEventListener('DOMContentLoaded', () => setTimeout(tick, 900));
  window.addEventListener('hashchange', () => setTimeout(tick, 80));
  setInterval(() => { const pg = document.getElementById('pol'); if (pg && !pg.hidden) load(true).then(tick).catch(() => {}); }, 30 * 60e3);
})();
