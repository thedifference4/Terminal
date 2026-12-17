// O · PORTFOLIO › ETF: exchange-traded funds. Compares ETFs that give the same exposure: expense ratio, size, liquidity
// (data/etfall.json), tracking difference and tracking error against a reference (weekly, up to 3 years), and the total
// cost of holding over a chosen period (expense ratio, commissions, bid-ask spread, premium/discount to NAV).
(function () {
  'use strict';
  const S = { list: 'SPY,VOO,IVV,QQQ', ref: 'SPY', yrs: 3, hold: 3, com: 0.05, spr: { }, pd: 0 };
  let ETF = null;
  (() => {
    const P = window.PFcore; if (!P) return;
    P.tab('pf-etf', async (root) => {
      const { nf, pc, esc, kp, mean, sd } = P;
      if (!ETF) ETF = await fetch('data/etfall.json?v=' + new Date().toISOString().slice(0, 10)).then((r) => (r.ok ? r.json() : { rows: [] })).catch(() => ({ rows: [] }));
      const by = new Map((ETF.rows || []).map((r) => [r.s, r]));
      const syms = [...new Set(S.list.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean))].slice(0, 10), ref = S.ref.toUpperCase();
      root.innerHTML = '<div class="pf"><p class="note">hesaplanıyor…</p></div>';
      const D = await window.MPTcore.build([...new Set([ref, ...syms])].map((s) => ({ s, m: 'etf' })), 'USD', S.yrs);
      const has = !D.err, ri = has ? D.syms.findIndex((b) => b.s === ref) : -1;
      const row = (s) => { const e = by.get(s) || {}, i = has ? D.syms.findIndex((b) => b.s === s) : -1; let td = null, te = null, beta = null, corr = null, ann = null;
        if (i >= 0) { const r = D.R[i]; ann = Math.pow(r.reduce((g, x) => g * (1 + x), 1), 52 / r.length) - 1;
          if (ri >= 0 && i !== ri) { const b = D.R[ri], d = r.map((x, t) => x - b[t]); const annB = Math.pow(b.reduce((g, x) => g * (1 + x), 1), 52 / b.length) - 1; td = ann - annB; te = sd(d) * Math.sqrt(52);
            const mb = mean(b), mr = mean(r); let c = 0, vb = 0, vr = 0; b.forEach((x, t) => { c += (x - mb) * (r[t] - mr); vb += (x - mb) ** 2; vr += (r[t] - mr) ** 2; }); beta = c / vb; corr = c / Math.sqrt(vb * vr); } }
        const spr = S.spr[s] != null ? S.spr[s] : (e.aum > 1e10 ? 0.01 : e.aum > 1e9 ? 0.03 : e.aum > 1e8 ? 0.1 : 0.3);
        const er = (e.er || 0) / 100, cost = er * S.hold + 2 * S.com / 100 + spr / 100 + S.pd / 100;
        return { s, e, i, ann, td, te, beta, corr, spr, er, cost, ac: cost / S.hold }; };
      const rows = [ref, ...syms.filter((s) => s !== ref)].map(row);
      const cheap = rows.reduce((a, r) => (r.cost < a.cost ? r : a), rows[0]);
      root.innerHTML = `<div class="pf">
        <div class="bar"><span><span class="lb">ETF'ler</span><input data-k="list" value="${esc(S.list)}" style="width:260px;text-transform:uppercase"></span><span><span class="lb">Referans</span><input data-k="ref" value="${esc(ref)}" style="width:70px;text-transform:uppercase"></span>
          <span><span class="lb">Geçmiş</span>${P.seg([[1, '1y'], [2, '2y'], [3, '3y']], S.yrs, 'y')}</span><span><span class="lb">Elde tutma</span><input type="number" step="0.5" data-k="hold" value="${S.hold}"> yıl</span>
          <span><span class="lb">Komisyon (tek yön)</span><input type="number" step="0.01" data-k="com" value="${S.com}"> %</span><span><span class="lb">Prim/iskonto etkisi</span><input type="number" step="0.01" data-k="pd" value="${S.pd}"> %</span></div>
        ${kp([['En düşük toplam maliyet', esc(cheap.s), pc(cheap.cost, 2) + ' · ' + nf(S.hold, 1) + ' yıl'], ['Referans', esc(ref), has ? P.dstr(D.dates[0]) + ' – ' + P.dstr(D.dates[D.dates.length - 1]) : esc(D.err || '')]])}
        <div class="bx"><h4>Karşılaştırma</h4><div class="tw"><table class="tb"><thead><tr><th>ETF</th><th>Ad · ihraççı</th><th class="r">Gider oranı</th><th class="r">Varlık (AUM)</th><th class="r">Günlük hacim</th><th class="r">Yıllık getiri</th><th class="r">İzleme farkı</th><th class="r">İzleme hatası</th><th class="r">Beta / korelasyon</th><th class="r">Alış-satış farkı % (düzenle)</th><th class="r">Toplam maliyet</th><th class="r">Yıllık maliyet</th></tr></thead><tbody>
          ${rows.map((r) => `<tr${r.s === cheap.s ? ' style="background:#1d1505"' : ''}><td class="hi">${esc(r.s)}${r.s === ref ? ' <span class="mu">ref</span>' : ''}</td><td class="mu">${esc((r.e.n || '—').slice(0, 40))}${r.e.iss ? ' · ' + esc(String(r.e.iss).split(',')[0]) : ''}</td><td class="r">${r.e.er != null ? nf(r.e.er, 2) + '%' : '—'}</td>
            <td class="r">${r.e.aum ? nf(r.e.aum / 1e9, 1) + ' mlr $' : '—'}</td><td class="r">${r.e.vol ? nf(r.e.vol / 1e6, 1) + ' mn' : '—'}</td><td class="r">${pc(r.ann)}</td><td class="r ${r.td < 0 ? 'dn' : ''}">${r.td == null ? '—' : nf(r.td * 1e4, 0) + ' bp'}</td><td class="r">${r.te == null ? '—' : nf(r.te * 1e4, 0) + ' bp'}</td>
            <td class="r">${r.beta == null ? '—' : nf(r.beta, 3) + ' / ' + nf(r.corr, 4)}</td><td class="r"><input type="number" step="0.01" data-spr="${esc(r.s)}" value="${r.spr}" style="width:56px"></td><td class="r"><b>${pc(r.cost, 2)}</b></td><td class="r">${pc(r.ac, 3)}</td></tr>`).join('')}</tbody></table></div>
          <p class="note">İzleme farkı: ETF'nin yıllık getirisi − referansın (aynı endeksi izleyen ETF'ler için ağırlıklı olarak gider oranı farkı). İzleme hatası: haftalık getiri farklarının yıllık standart sapması. Referans bir ETF olduğundan bu, endekse göre değil referansa göre sapmadır. Toplam maliyet = gider oranı × süre + 2 × komisyon + alış-satış farkı + prim/iskonto etkisi; varsayılan spreadler AUM'a göre kaba tahmindir, kendi gözleminizi girin.</p></div>
        <div class="g2"><div class="bx"><h4>Toplam maliyet ve elde tutma süresi</h4><div data-k="hc"></div><p class="note">Kısa sürede işlem maliyetleri (spread, komisyon) baskındır; uzun sürede gider oranı. Bu yüzden kısa vadeli taktik kullanımda en likit ETF, uzun vadeli çekirdek yatırımda en ucuz gider oranlı ETF öne çıkar.</p></div>
          <div class="bx"><h4>ETF mekaniği · özet</h4><ul style="margin:0;padding-left:16px;line-height:1.55">
            <li><b>Yaratma / itfa:</b> yetkili katılımcılar (AP) dayanak sepeti fona verip ETF payı alır (ya da tersi). Ayni işlem, fiyatı NAV'a yakın tutar ve ABD'de vergi verimliliği sağlar.</li>
            <li><b>Prim / iskonto:</b> ETF fiyatı ile NAV arasındaki fark; dayanak piyasa kapalıyken (yabancı hisse, tahvil), stres dönemlerinde ve AP'lerin çekildiği anlarda açılır.</li>
            <li><b>İzleme hatası kaynakları:</b> gider oranı, örnekleme (endeksin tamamını tutmama), nakit bekletme, endeks değişiklikleri, temettü zamanlaması, menkul kıymet ödünç geliri (farkı azaltabilir), vergi.</li>
            <li><b>Alış-satış farkı:</b> dayanak varlıkların likiditesi, ETF'nin işlem hacmi, piyasa yapıcı rekabeti, oynaklık ve dayanak piyasanın açık olup olmaması belirler.</li>
            <li><b>Riskler:</b> karşı taraf (sentetik ETF, ödünç), likidite uyumsuzluğu, kaldıraçlı / ters ETF'lerde günlük yeniden dengeleme kaybı, fonun kapanması.</li>
            <li><b>Portföy kullanımları:</b> nakdi hızla piyasaya sokma (equitization), taktik varlık dağılımı, faktör / tema maruziyeti, riskten korunma, yönetici geçişlerinde geçici maruziyet (transition), dinamik dağılım.</li></ul></div></div>
      </div>`;
      const qq = (k) => root.querySelector('[data-k="' + k + '"]');
      qq('list').onchange = (e) => { S.list = e.target.value; P.put({}); }; qq('ref').onchange = (e) => { S.ref = e.target.value.trim().toUpperCase() || 'SPY'; P.put({}); };
      ['hold', 'com', 'pd'].forEach((k) => { qq(k).onchange = (e) => { S[k] = +e.target.value || 0; P.put({}); }; });
      root.querySelectorAll('[data-y]').forEach((b) => { b.onclick = () => { S.yrs = +b.dataset.y; P.put({}); }; });
      root.querySelectorAll('[data-spr]').forEach((i) => { i.onchange = () => { S.spr[i.dataset.spr] = +i.value || 0; P.put({}); }; });
      const cols = ['#ffa028', '#3cc8f0', '#2ee66b', '#c86bff', '#ff6b9a', '#e8e8e8', '#ffd400'];
      P.xy(qq('hc'), rows.map((r, k) => ({ name: r.s, color: cols[k % cols.length], pts: d3.range(0.25, 10.01, 0.25).map((h) => [h, (r.er * h + 2 * S.com / 100 + r.spr / 100 + S.pd / 100) / h * 100]) })),
        { height: 220, xf: (v) => nf(v, 0) + 'y', yf: (v) => nf(v, 2) + '%', xl: 'elde tutma (yıl)', yl: 'yıllık toplam maliyet' });
    });
  })();
})();
