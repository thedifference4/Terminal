// O · PORTFOLIO › MACRO: economics and investment markets (US, FRED). How the economy reaches asset prices: default-free
// rates (yield curve, real yields, breakeven inflation, term premium), expected cash flows (growth, output gap) and
// risk premiums (credit spreads, VIX, implied equity risk premium); the business-cycle phase and what each phase has
// typically meant for policy rates, the curve, credit and equities. Data: data/fred.json (scripts/fred.py), Damodaran ERP.
(function () {
  'use strict';
  let FD = null; const S = { yr: 20 };
  const PH = {
    rec: ['Toparlanma (erken genişleme)', 'Çıktı açığı negatif ama kapanıyor', 'Politika faizi düşük, sonra yükselmeye başlar', 'Eğri dik (kısa faiz düşük)', 'Spreadler daralır, yüksek getirili tahvil iyi', 'Hisseler, döngüsel ve küçük şirketler güçlü'],
    exp: ['Geç genişleme', 'Çıktı açığı pozitif ve büyüyor', 'Merkez bankası faiz artırır', 'Eğri yassılaşır', 'Spreadler dar, risk iştahı yüksek', 'Hisse getirileri yavaşlar, emtia ve enflasyon korumalı varlıklar öne çıkar'],
    slw: ['Yavaşlama', 'Çıktı açığı pozitif ama daralıyor', 'Faiz zirvede; indirime hazırlık', 'Eğri düz ya da ters', 'Spreadler açılmaya başlar', 'Defansif hisseler ve uzun vadeli devlet tahvili göreli iyi'],
    con: ['Daralma', 'Çıktı açığı negatif ve büyüyor', 'Faiz hızla indirilir', 'Eğri yeniden dikleşir (kısa faiz düşer)', 'Spreadler geniş, temerrüt artar', 'Hisseler dipte; uzun vadeli devlet tahvili en iyi varlık'],
  };
  (() => {
    const P = window.PFcore; if (!P) return;
    P.tab('pf-macro', async (root) => {
      const { nf, esc, kp } = P;
      if (!FD) { root.innerHTML = '<div class="pf"><p class="note">FRED verisi yükleniyor…</p></div>'; FD = await fetch('data/fred.json?v=' + new Date().toISOString().slice(0, 13)).then((r) => (r.ok ? r.json() : null)).catch(() => null); }
      if (!FD) { root.innerHTML = '<div class="pf"><p class="note">FRED verisi henüz yok. FRED, GitHub sunucularından anahtarsız indirmeyi engelliyor: repo ayarlarına ücretsiz bir FRED_API_KEY eklendiğinde "FRED macro" iş akışı veriyi çeker ve bu ekran dolar.</p></div>'; return; }
      const ref = await fetch('data/acad/ref.json').then((r) => r.json()).catch(() => ({}));
      const s = FD.s, D = (k) => (s[k] ? s[k].d.map((d, i) => ({ x: new Date(d + 'T00:00:00Z'), y: s[k].v[i] })) : []);
      const last = (k) => { const a = s[k]; return a && a.v.length ? { v: a.v[a.v.length - 1], d: a.d[a.d.length - 1] } : { v: null, d: '' }; };
      const at = (k, back) => { const a = s[k]; if (!a) return null; const t = new Date(a.d[a.d.length - 1]); t.setUTCDate(t.getUTCDate() - back); const iso = t.toISOString().slice(0, 10); let r = null; a.d.forEach((d, i) => { if (d <= iso) r = a.v[i]; }); return r; };
      const yoy = (k) => { const a = s[k]; if (!a) return []; const m = new Map(a.d.map((d, i) => [d, a.v[i]])); return a.d.map((d, i) => { const p = m.get((+d.slice(0, 4) - 1) + d.slice(4)); return p ? { x: new Date(d + 'T00:00:00Z'), y: (a.v[i] / p - 1) * 100 } : null; }).filter(Boolean); };
      const sub = (A, B) => { const m = new Map(B.map((p) => [+p.x, p.y])); return A.filter((p) => m.has(+p.x)).map((p) => ({ x: p.x, y: p.y - m.get(+p.x) })); };
      const from = new Date(); from.setUTCFullYear(from.getUTCFullYear() - S.yr); const cut = (a) => a.filter((p) => p.x >= from);
      // recessions (NBER) as shaded bands
      const bands = []; (() => { const a = s.USREC; if (!a) return; let st = null; a.d.forEach((d, i) => { if (a.v[i] === 1 && !st) st = d; if (a.v[i] !== 1 && st) { bands.push({ x0: new Date(st + 'T00:00:00Z'), x1: new Date(d + 'T00:00:00Z'), color: 'rgba(255,255,255,0.07)' }); st = null; } }); if (st) bands.push({ x0: new Date(st + 'T00:00:00Z'), x1: new Date(), color: 'rgba(255,255,255,0.07)' }); })();
      // output gap and cycle phase
      const gap = (() => { const a = s.GDPC1, b = s.GDPPOT; if (!a || !b) return []; const m = new Map(b.d.map((d, i) => [d, b.v[i]])); return a.d.map((d, i) => (m.get(d) ? { x: new Date(d + 'T00:00:00Z'), y: (a.v[i] / m.get(d) - 1) * 100 } : null)).filter(Boolean); })();
      const g1 = gap[gap.length - 1], g0 = gap[gap.length - 3];
      const ph = !g1 ? null : g1.y < 0 ? (g1.y > (g0 ? g0.y : g1.y) ? 'rec' : 'con') : (g1.y > (g0 ? g0.y : g1.y) ? 'exp' : 'slw');
      const L = (k) => last(k).v, sl = L('DGS10') - L('DGS2'), sl3 = L('DGS10') - L('DGS3MO');
      const mon = (k) => { const m = new Map(); D(k).forEach((p) => m.set(p.x.toISOString().slice(0, 7), p.y)); return [...m].map(([k2, v]) => ({ x: new Date(k2 + '-01T00:00:00Z'), y: v })); };
      const rr = sub(mon('DFF'), yoy('PCEPILFE')); // monthly: Fed funds (last week of the month) − core PCE y/y
      const potg = yoy('GDPPOT').filter((p) => p.x <= new Date());  // CBO's projection runs ten years ahead
      const erp = ref.mature_erp; const ey = P.isN(erp) && P.isN(L('DGS10')) ? L('DGS10') + erp * 100 : null;
      const curve = (back) => [[0.25, 'DGS3MO'], [2, 'DGS2'], [5, 'DGS5'], [10, 'DGS10'], [30, 'DGS30']].map(([m, k]) => [m, back ? at(k, back) : L(k)]).filter((p) => P.isN(p[1]));
      root.innerHTML = `<div class="pf">
        <div class="bar"><span><span class="lb">Dönem</span>${P.seg([[5, '5y'], [10, '10y'], [20, '20y'], [40, '40y']], S.yr, 'yr')}</span><span class="mu">FRED · son güncelleme ${esc(FD.asof)} UTC · gölgeli alanlar NBER resesyonları</span></div>
        ${kp([['Politika faizi (Fed funds)', nf(L('DFF'), 2) + '%'], ['10y Hazine', nf(L('DGS10'), 2) + '%', '2y ' + nf(L('DGS2'), 2) + '%'], ['Eğim 10y−2y', nf(sl * 100, 0) + ' bp', '10y−3a ' + nf(sl3 * 100, 0) + ' bp', sl < 0 ? 'dn' : 'up'],
          ['10y reel faiz (TIPS)', nf(L('DFII10'), 2) + '%'], ['10y başabaş enflasyon', nf(L('T10YIE'), 2) + '%', '5y5y ' + nf(L('T5YIFR'), 2) + '%'], ['Vade primi 10y', nf(L('THREEFYTP10'), 2) + '%', 'Kim-Wright'],
          ['Yatırım yapılabilir spread', nf(L('BAMLC0A0CM') * 100, 0) + ' bp'], ['Yüksek getiri spread', nf(L('BAMLH0A0HYM2') * 100, 0) + ' bp'], ['VIX', nf(L('VIXCLS'), 1)],
          ['Resesyon olasılığı', nf(L('RECPROUSM156N'), 1) + '%', 'yumuşatılmış, ' + esc(last('RECPROUSM156N').d)], ['Çıktı açığı', g1 ? nf(g1.y, 1) + '%' : '—', g1 ? g1.x.toISOString().slice(0, 7) : ''], ['Döngü evresi', ph ? PH[ph][0] : '—', ph ? PH[ph][1] : '']])}
        <div class="g2"><div class="bx"><h4>Getiri eğrisi · bugün, 3 ay ve 1 yıl önce</h4><div data-k="yc"></div><p class="note">Eğrinin eğimi döngünün evresini yansıtır: genişlemenin başında dik, merkez bankası sıkılaştırdıkça yassı, resesyon öncesinde çoğu zaman ters.</p></div>
          <div class="bx"><h4>Eğim · 10y−2y ve 10y−3 ay</h4><div class="tt-chart" data-k="sl" style="min-height:220px"></div></div></div>
        <div class="g2"><div class="bx"><h4>10 yıllık nominal faiz = reel faiz + başabaş enflasyon · vade primi</h4><div class="tt-chart" data-k="nr" style="min-height:220px"></div><p class="note">Başabaş (nominal − TIPS) beklenen enflasyon + enflasyon risk primi − TIPS likidite primidir. Vade primi, uzun tahvil tutmanın kısa faizi yenilemeye göre ek getirisidir; resesyon korkusunda tahviller hedge işlevi gördüğünde negatife iner.</p></div>
          <div class="bx"><h4>Reel kısa faiz ve trend büyüme</h4><div class="tt-chart" data-k="rr" style="min-height:220px"></div><p class="note">Uzun dönemde reel kısa faiz ekonominin trend (potansiyel) büyümesiyle ilişkilidir: büyüme yüksek ve istikrarsızsa yatırımcılar daha yüksek reel faiz ister. Reel faiz = Fed funds − çekirdek PCE enflasyonu (yıllık).</p></div></div>
        <div class="g2"><div class="bx"><h4>Kredi spreadleri ve volatilite</h4><div class="tt-chart" data-k="cs" style="min-height:220px"></div><p class="note">Spreadler beklenen temerrüt kaybı + risk primidir; resesyonlarda açılır, toparlanmada daralır. Kredi duyarlı tahviller en iyi getiriyi döngünün başında verir.</p></div>
          <div class="bx"><h4>Enflasyon · TÜFE, çekirdek, başabaş</h4><div class="tt-chart" data-k="in" style="min-height:220px"></div></div></div>
        <div class="g2"><div class="bx"><h4>Çıktı açığı ve işsizlik açığı</h4><div class="tt-chart" data-k="gp" style="min-height:220px"></div></div>
          <div class="bx"><h4>Döngü evreleri ve varlık davranışı · tipik örüntü</h4><table class="tb"><thead><tr><th>Evre</th><th>Ekonomi</th><th>Politika faizi</th><th>Eğri</th><th>Kredi</th><th>Hisseler / diğer</th></tr></thead><tbody>
            ${Object.entries(PH).map(([k, r]) => `<tr${k === ph ? ' style="background:#1d1505"' : ''}><td class="hi">${r[0]}</td>${r.slice(1).map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
            <p class="note">Evre, çıktı açığının işaretine ve son iki çeyrekteki yönüne göre belirlenir (basit kural). Hisse değerlemesi: beklenen getiri ≈ 10y faiz + hisse risk primi. Damodaran'ın ima edilen ERP'si ${P.isN(erp) ? nf(erp * 100, 2) + '%' : '—'} → ABD hisseleri için ima edilen beklenen getiri ${P.isN(ey) ? nf(ey, 2) + '%' : '—'}. Ekonomik veriler fiyatları ancak üç kanaldan etkiler: risksiz faizler, beklenen nakit akışları (büyüklük ve zamanlama) ve risk primleri; fiyatı hareket ettiren veri değil, beklentiden sapmasıdır.</p></div></div>
      </div>`;
      const qq = (k) => root.querySelector('[data-k="' + k + '"]');
      root.querySelectorAll('[data-yr]').forEach((b) => { b.onclick = () => { S.yr = +b.dataset.yr; P.put({}); }; });
      const o = (yf) => ({ height: 220, bands: bands.filter((b) => b.x1 >= from), yFmt: yf || ((v) => nf(v, 1) + '%'), tipFmt: (v) => nf(v, 2) });
      P.xy(qq('yc'), [{ name: '1 yıl önce', color: '#666', dash: true, pts: curve(365) }, { name: '3 ay önce', color: '#3cc8f0', pts: curve(91) }, { name: 'bugün', color: '#ffa028', w: 2.4, pts: curve(0) }], { height: 220, xf: (v) => nf(v, 0) + 'y', yf: (v) => nf(v, 1) + '%', xl: 'vade (yıl)', yl: 'getiri' });
      TT.chart(qq('sl'), [{ name: '10y−2y', color: '#ffa028', width: 1.6, values: cut(sub(D('DGS10'), D('DGS2'))) }, { name: '10y−3 ay', color: '#3cc8f0', width: 1.2, values: cut(sub(D('DGS10'), D('DGS3MO'))) }], Object.assign(o(), { refs: [{ y: 0, label: '', color: '#666' }] }));
      TT.chart(qq('nr'), [{ name: '10y nominal', color: '#ffa028', width: 2, values: cut(D('DGS10')) }, { name: '10y reel (TIPS)', color: '#3cc8f0', width: 1.4, values: cut(D('DFII10')) }, { name: '10y başabaş', color: '#2ee66b', width: 1.4, values: cut(D('T10YIE')) }, { name: 'vade primi', color: '#c86bff', width: 1.2, dash: true, values: cut(D('THREEFYTP10')) }], o());
      TT.chart(qq('rr'), [{ name: 'Reel Fed funds', color: '#ffa028', width: 1.8, values: cut(rr) }, { name: 'Potansiyel büyüme (yıllık)', color: '#3cc8f0', width: 1.4, values: cut(potg) }], Object.assign(o(), { refs: [{ y: 0, label: '', color: '#666' }] }));
      TT.chart(qq('cs'), [{ name: 'Yüksek getiri OAS', color: '#ff6b9a', width: 1.6, values: cut(D('BAMLH0A0HYM2')) }, { name: 'Yatırım yapılabilir OAS', color: '#3cc8f0', width: 1.4, values: cut(D('BAMLC0A0CM')) }, { name: 'Baa − 10y', color: '#e8e8e8', width: 1, dash: true, values: cut(D('BAA10Y')) }, { name: 'VIX / 10', color: '#ffa028', width: 1, values: cut(D('VIXCLS').map((p) => ({ x: p.x, y: p.y / 10 }))) }], o());
      TT.chart(qq('in'), [{ name: 'TÜFE (yıllık)', color: '#ffa028', width: 1.8, values: cut(yoy('CPIAUCSL')) }, { name: 'Çekirdek TÜFE', color: '#3cc8f0', width: 1.4, values: cut(yoy('CPILFESL')) }, { name: '10y başabaş', color: '#2ee66b', width: 1.2, dash: true, values: cut(D('T10YIE')) }], o());
      const ug = (() => { const a = s.UNRATE, b = s.NROU; if (!a || !b) return []; return a.d.map((d, i) => { let n = null; b.d.forEach((e, j) => { if (e <= d) n = b.v[j]; }); return n == null ? null : { x: new Date(d + 'T00:00:00Z'), y: a.v[i] - n }; }).filter(Boolean); })();
      TT.chart(qq('gp'), [{ name: 'Çıktı açığı (GSYH / potansiyel − 1)', color: '#ffa028', width: 2, values: cut(gap) }, { name: 'İşsizlik − doğal oran', color: '#3cc8f0', width: 1.4, values: cut(ug) }], Object.assign(o(), { refs: [{ y: 0, label: '', color: '#666' }] }));
    });
  })();
})();
