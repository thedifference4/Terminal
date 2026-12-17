// O · PORTFOLIO › ACTV: analysis of active portfolio management. The fundamental law (IR = TC · IC · √BR), the optimal
// amount of active risk (σ_A* = IR / SR_B · σ_B) and the Sharpe ratio of benchmark + active (√(SR_B² + IR²)), strategies
// compared through IC and breadth, and an ex-post evaluation of the basket portfolio against its benchmark
// (active return, tracking error, information ratio, Sharpe, Treynor, Jensen's alpha, M², capture ratios).
(function () {
  'use strict';
  const S = { ic: 0.05, br: 100, tc: 0.6, sa: 0.04, srb: 0.4, sb: 0.16, strat: [['Piyasa zamanlaması (çeyreklik)', 0.10, 4, 1], ['Sektör rotasyonu (aylık, 10 sektör)', 0.05, 120, 0.8], ['Hisse seçimi (300 hisse, yılda 1)', 0.03, 300, 0.5], ['Kantitatif çok faktör (1000 hisse, aylık)', 0.02, 12000, 0.4]] };
  (() => {
    const P = window.PFcore; if (!P) return;
    P.tab('pf-actv', async (root) => {
      const { nf, pc, esc, kp, mean, sd } = P;
      const IR = S.tc * S.ic * Math.sqrt(S.br), ER = IR * S.sa, saOpt = IR / S.srb * S.sb, srP = Math.sqrt(S.srb ** 2 + IR ** 2);
      const inp = (k, v, st, lab, unit) => `<label>${lab}</label><span><input type="number" step="${st}" data-a="${k}" value="${v}"> ${unit || ''}</span>`;
      root.innerHTML = `<div class="pf"><div data-k="bar"></div>
        <div class="g2"><div class="bx"><h4>Aktif yönetimin temel yasası · hesaplayıcı</h4><div class="g2"><div class="fm">
          ${inp('ic', S.ic, 0.01, 'Bilgi katsayısı (IC)', '')}${inp('br', S.br, 1, 'Genişlik (BR, yılda bağımsız karar)', '')}${inp('tc', S.tc, 0.05, 'Aktarım katsayısı (TC)', '')}
          ${inp('sa', +(S.sa * 100).toFixed(2), 0.5, 'Aktif risk (izleme hatası)', '%')}${inp('srb', S.srb, 0.05, 'Gösterge Sharpe oranı', '')}${inp('sb', +(S.sb * 100).toFixed(2), 1, 'Gösterge oynaklığı', '%')}</div>
          <div>${kp([['Bilgi oranı IR = TC·IC·√BR', nf(IR, 2)], ['Beklenen aktif getiri', pc(ER, 2), 'IR × aktif risk'], ['En iyi aktif risk σ_A*', pc(saOpt), 'IR / SR_B × σ_B'], ['Portföy Sharpe (en iyide)', nf(srP, 2), '√(SR_B² + IR²) · gösterge ' + nf(S.srb, 2)]])}</div></div>
          <p class="note">IC: tahminlerin gerçekleşen aktif getirilerle korelasyonu (beceri). BR: yılda verilen bağımsız aktif karar sayısı. TC: kısıtların (açığa satış yasağı, ağırlık sınırları) tahminleri pozisyona aktarma oranı; kısıtsız 1, tipik uzun-yalnız portföyde 0,3–0,6. Yasa, IR'ın beceri ile kararların sayısının karekökünün çarpımı olduğunu söyler: aynı IR'a ya az ama isabetli kararla ya da çok sayıda zayıf sinyalle ulaşılır. Kararların gerçekten bağımsız olmaması BR'ı, dolayısıyla beklenen IR'ı abartır.</p></div>
        <div class="bx"><h4>IR ve genişlik · farklı beceri düzeyleri (TC ${nf(S.tc, 2)})</h4><div data-k="c1"></div>
          <h4 style="margin-top:6px">Portföy Sharpe'ı ve aktif risk · en iyisi σ_A*</h4><div data-k="c2"></div></div></div>
        <div class="bx"><h4>Stratejileri karşılaştır · aynı yasa ile (satırlar düzenlenebilir)</h4><table class="tb"><thead><tr><th>Strateji</th><th class="r">IC</th><th class="r">BR</th><th class="r">TC</th><th class="r">IR</th><th class="r">σ_A* (SR_B ${nf(S.srb, 2)}, σ_B ${pc(S.sb, 0)})</th><th class="r">Beklenen aktif getiri (σ_A*)</th></tr></thead><tbody>
          ${S.strat.map(([l, ic, br, tc], i) => { const ir = tc * ic * Math.sqrt(br), so = ir / S.srb * S.sb; return `<tr><td>${esc(l)}</td><td class="r"><input type="number" step="0.01" data-s="${i}:1" value="${ic}"></td><td class="r"><input type="number" step="1" data-s="${i}:2" value="${br}"></td><td class="r"><input type="number" step="0.05" data-s="${i}:3" value="${tc}"></td><td class="r"><b>${nf(ir, 2)}</b></td><td class="r">${pc(so)}</td><td class="r">${pc(ir * so)}</td></tr>`; }).join('')}</tbody></table>
          <p class="note">Piyasa zamanlaması yüksek IC ister, çünkü yılda az karar verilir; hisse seçimi düşük IC ile de iyi bir IR'a ulaşabilir. σ_A* çok yüksekse pratikte izleme hatası limitleri ve kaldıraç kısıtları devreye girer.</p></div>
        <div class="bx"><h4>Gerçekleşen performans · sepet portföyü vs gösterge</h4><div data-k="ep"><p class="note">hesaplanıyor…</p></div></div>
      </div>`;
      P.bar(root.querySelector('[data-k="bar"]'));
      const qq = (k) => root.querySelector('[data-k="' + k + '"]');
      root.querySelectorAll('[data-a]').forEach((i) => { i.onchange = () => { const k = i.dataset.a; S[k] = (+i.value || 0) / (k === 'sa' || k === 'sb' ? 100 : 1); P.put({}); }; });
      root.querySelectorAll('[data-s]').forEach((i) => { i.onchange = () => { const [r, c] = i.dataset.s.split(':').map(Number); S.strat[r][c] = +i.value || 0; P.put({}); }; });
      const brs = d3.range(1, 101).map((x) => Math.round(Math.pow(10, x / 25))).filter((v, i, a) => a.indexOf(v) === i);
      P.xy(qq('c1'), [[0.02, '#3cc8f0'], [0.05, '#ffa028'], [0.10, '#c86bff']].map(([ic, c]) => ({ name: 'IC ' + nf(ic, 2), color: c, pts: brs.map((b) => [Math.log10(b), S.tc * ic * Math.sqrt(b)]) })),
        { height: 200, xf: (v) => nf(Math.pow(10, v), 0), yf: (v) => nf(v, 1), xl: 'genişlik (log ölçek)', yl: 'IR', dots: [[Math.log10(Math.max(1, S.br)), IR, 'siz', '#fff']] });
      const mB = S.srb * S.sb, sas = d3.range(0, 0.2501, 0.0025);
      P.xy(qq('c2'), [{ name: 'Sharpe (gösterge + aktif)', color: '#ffa028', pts: sas.map((s) => [s * 100, (mB + IR * s) / Math.sqrt(S.sb ** 2 + s * s)]) }],
        { height: 180, xf: (v) => nf(v, 0) + '%', yf: (v) => nf(v, 2), xl: 'aktif risk σ_A', yl: 'Sharpe', dots: [[saOpt * 100, srP, 'σ_A* ' + pc(saOpt), '#fff'], [S.sa * 100, (mB + IR * S.sa) / Math.sqrt(S.sb ** 2 + S.sa ** 2), 'seçilen', '#3cc8f0']] });
      // ex post
      const D = await P.portfolio(); const el = qq('ep');
      if (D.err) { el.innerHTML = `<p class="note">${esc(D.err)}</p>`; return; }
      if (!D.rb) { el.innerHTML = '<p class="note">Gösterge fiyat geçmişi bulunamadı (' + esc(D.bench.s) + ').</p>'; return; }
      const rp = D.rp, rb = D.rb, ar = rp.map((x, t) => x - rb[t]), sp = P.stats(rp, D.rf), sb = P.stats(rb, D.rf);
      const mb = mean(rb), mp = mean(rp); let c = 0, v = 0; rb.forEach((x, t) => { c += (x - mb) * (rp[t] - mp); v += (x - mb) ** 2; }); const beta = c / v;
      const te = sd(ar) * Math.sqrt(52), aAnn = mean(ar) * 52, ir = aAnn / te, jensen = mp * 52 - (D.rf + beta * (mb * 52 - D.rf)), treyP = (mp * 52 - D.rf) / beta, treyB = mb * 52 - D.rf;
      const m2 = D.rf + sp.sh * sb.vol, up = rb.map((x, t) => [x, rp[t]]).filter(([x]) => x > 0), dn = rb.map((x, t) => [x, rp[t]]).filter(([x]) => x < 0);
      const cap = (a) => mean(a.map((p) => p[1])) / mean(a.map((p) => p[0]));
      el.innerHTML = `${kp([['Aktif getiri (yıllık)', pc(aAnn), 'portföy ' + pc(sp.mAnn) + ' · gösterge ' + pc(sb.mAnn), aAnn >= 0 ? 'up' : 'dn'], ['İzleme hatası (aktif risk)', pc(te)], ['Bilgi oranı (ex post)', nf(ir, 2), 'aktif getiri / izleme hatası'],
          ['Sharpe · portföy / gösterge', nf(sp.sh, 2) + ' / ' + nf(sb.sh, 2)], ['Beta', nf(beta, 2)], ['Jensen alfası', pc(jensen), 'CAPM\'e göre fazla getiri', jensen >= 0 ? 'up' : 'dn'],
          ['Treynor · portföy / gösterge', pc(treyP) + ' / ' + pc(treyB)], ['M² (gösterge riskinde getiri)', pc(m2), 'gösterge ' + pc(sb.mAnn)], ['Yükseliş / düşüş yakalama', nf(cap(up) * 100, 0) + '% / ' + nf(cap(dn) * 100, 0) + '%', '100\'ün altı düşüşte koruma'],
          ['Aktif isabet oranı', pc(ar.filter((x) => x > 0).length / ar.length, 0), 'göstergeyi geçen haftalar'], ['Bu IR ile σ_A*', pc(ir / Math.max(0.01, sb.sh) * sb.vol), 'gösterge Sharpe\'ı gerçekleşen']])}
        <div class="tt-chart" data-k="cum" style="min-height:220px"></div>
        <p class="note">Sepet ağırlıkları (${esc(P.WM.find((x) => x[0] === D.st.wm)[1])}) bugünkü ağırlıklardır ve geçmişe uygulanmıştır: bu bir geriye dönük kontrol, gerçek bir yönetici sicili değildir (ileriye bakma yanlılığı içerebilir). IR, Sharpe'tan farklı olarak göstergeye göre fazla getiriyi aktif riske böler: Sharpe toplam riski, IR yalnız göstergeden sapmanın riskini ölçer.</p>`;
      let ca = 1; TT.chart(el.querySelector('[data-k="cum"]'), [{ name: 'Birikimli aktif getiri (portföy / gösterge − 1)', color: '#ffa028', width: 2, values: ar.map((x, t) => { ca *= (1 + rp[t]) / (1 + rb[t]); return { x: P.xOf(D, t), y: (ca - 1) * 100 }; }) }], { height: 220, yFmt: (v) => nf(v, 0) + '%', tipFmt: (v) => nf(v, 1) + '%', refs: [{ y: 0, label: '', color: '#444' }] });
    });
  })();
})();
