// O · PORTFOLIO › FACT: multifactor models. Time-series regressions of each holding, the portfolio and the benchmark on
// Fama-French factors (market, size, value, profitability, investment, momentum; weekly, compounded from daily data),
// return attribution (alpha + factor contributions), risk decomposition (factor vs specific), active exposures and active
// risk vs the benchmark, rolling exposures, and an APT-style expected return from factor premiums the user can edit.
(function () {
  'use strict';
  const S = { set: 'us5m', prem: null, roll: 'Mkt-RF' };
  (() => {
    const P = window.PFcore; if (!P) return;
    P.tab('pf-fact', async (root) => {
      const { nf, pc, esc, kp, mean, sd, ols, dot } = P;
      root.innerHTML = '<div class="pf"><div data-k="bar"></div><p class="note">hesaplanıyor…</p></div>'; P.bar(root.querySelector('[data-k="bar"]'));
      const [D, F] = await Promise.all([P.portfolio(), P.factors(S.set)]); if (D.err) { root.querySelector('.note').textContent = D.err; return; }
      const idx = [], X = [], RF = []; D.rp.forEach((_, t) => { const f = F.map.get(D.dates[t + 1]); if (f) { idx.push(t); X.push(f.f); RF.push(f.rf); } });
      if (idx.length < 30) { root.querySelector('.note').textContent = 'Faktör verisiyle ortak hafta sayısı yetersiz (' + idx.length + '). Faktörler ' + F.last + ' tarihine kadar.'; return; }
      const K = F.cols.length, ex = (r) => idx.map((t, k) => r[t] - RF[k]);
      const reg = (r) => { const o = ols(ex(r), X); return { a: o.b[0] * 52, b: o.b.slice(1), t: o.t, r2: o.r2, e: o.e, ta: o.t[0] }; };
      const rows = D.syms.map((b, i) => ({ l: b.s, ...reg(D.R[i]) })); const pr = { l: 'PORTFÖY', ...reg(D.rp) }; const br = D.rb ? { l: D.bench.s, ...reg(D.rb) } : null;
      // factor covariance (weekly) and means
      const fm = F.cols.map((_, k) => mean(X.map((x) => x[k]))), SF = F.cols.map((_, i) => F.cols.map((_, j) => { let s = 0; X.forEach((x) => { s += (x[i] - fm[i]) * (x[j] - fm[j]); }); return s / (X.length - 1); }));
      const SFb = (b) => SF.map((r) => dot(r, b));
      const vp = sd(ex(D.rp)) ** 2, fvar = dot(pr.b, SFb(pr.b)), spec = Math.max(0, vp - fvar), contrib = pr.b.map((b, k) => b * SFb(pr.b)[k] / vp);
      const attr = pr.b.map((b, k) => b * fm[k] * 52), tot = mean(ex(D.rp)) * 52;
      // active
      let act = null; if (D.rb) { const ar = idx.map((t) => D.rp[t] - D.rb[t]); const o = ols(ar, X); const ab = o.b.slice(1); const te2 = sd(ar) ** 2; const fte = dot(ab, SFb(ab));
        act = { ab, a: o.b[0] * 52, te: Math.sqrt(te2 * 52), ftShare: Math.min(1, fte / te2), ir: mean(ar) * 52 / (Math.sqrt(te2 * 52) || 1), ar: mean(ar) * 52, attr: ab.map((b, k) => b * fm[k] * 52) }; }
      if (!S.prem) S.prem = await P.premiums(S.set);
      const prem = F.cols.map((c) => (S.prem[c] != null ? S.prem[c] : 0));
      const rfA = D.rf, apt = (b) => rfA + dot(b, prem);
      const star = (t) => (Math.abs(t) > 2 ? '' : ' class="mu"');
      root.innerHTML = `<div class="pf"><div data-k="bar"></div>
        <div class="bar"><span><span class="lb">Faktör modeli</span>${P.seg(Object.entries(P.FFSETS).map(([k, v]) => [k, v[2]]), S.set, 'fs')}</span><span class="mu">${P.dstr(D.dates[idx[0] + 1])} – ${P.dstr(D.dates[idx[idx.length - 1] + 1])} · ${idx.length} hafta (faktörler ${P.dstr(F.last)} tarihine kadar)</span></div>
        ${kp([['Piyasa betası', nf(pr.b[0], 2), 't ' + nf(pr.t[1], 1)], ['Alfa (yıllık)', pc(pr.a), 't ' + nf(pr.ta, 1) + (Math.abs(pr.ta) < 2 ? ' · anlamlı değil' : ''), pr.a >= 0 ? 'up' : 'dn'], ['R²', nf(pr.r2, 2), 'faktörlerin açıkladığı varyans'],
          ['Faktör riski payı', pc(fvar / vp), 'özgül ' + pc(spec / vp)], ...(act ? [['Aktif getiri (yıllık)', pc(act.ar), 'vs ' + esc(D.bench.s), act.ar >= 0 ? 'up' : 'dn'], ['İzleme hatası', pc(act.te), 'faktör kaynaklı ' + pc(act.ftShare)], ['Bilgi oranı', nf(act.ir, 2), 'aktif getiri / izleme hatası']] : [])])}
        <div class="bx"><h4>Faktör duyarlılıkları (beta) · haftalık fazla getiri regresyonu</h4><div class="tw"><table class="tb"><thead><tr><th>Varlık</th><th class="r">Alfa (yıllık)</th>${F.cols.map((c) => `<th class="r">${esc(c)}</th>`).join('')}<th class="r">R²</th><th class="r">APT beklenen getiri</th><th class="r">Gerçekleşen (yıllık ort.)</th></tr></thead><tbody>
          ${[pr].concat(br ? [br] : [], rows).map((r, i) => `<tr${i < (br ? 2 : 1) ? ' style="background:#1d1505"' : ''}><td class="hi">${esc(r.l)}</td><td class="r"${star(r.ta)}>${pc(r.a)}</td>${r.b.map((b, k) => `<td class="r"${star(r.t[k + 1])}>${nf(b, 2)}</td>`).join('')}<td class="r">${nf(r.r2, 2)}</td><td class="r">${pc(apt(r.b))}</td><td class="r">${pc(mean(ex(i === 0 ? D.rp : i === 1 && br ? D.rb : D.R[i - (br ? 2 : 1)])) * 52 + rfA)}</td></tr>`).join('')}</tbody></table></div>
          <p class="note">Mkt−RF piyasa, SMB küçük − büyük, HML değer − büyüme, RMW güçlü − zayıf kârlılık, CMA tutucu − agresif yatırım, Mom kazananlar − kaybedenler. Soluk değerler istatistiksel olarak anlamlı değil (|t| &lt; 2). APT beklenen getiri = risksiz faiz (${pc(rfA)}) + Σ beta × faktör primi.</p></div>
        <div class="g3"><div class="bx"><h4>Getiri ayrıştırması · portföy (yıllık)</h4><div data-k="attr"></div><p class="note">Fazla getiri ${pc(tot)} = alfa ${pc(pr.a)} + faktör katkıları (beta × faktörün dönem ortalaması). </p></div>
          <div class="bx"><h4>Risk ayrıştırması · varyansa katkı</h4><div data-k="risk"></div><p class="note">Toplam varyans = faktör varyansı (βᵀΣβ) + özgül varyans. Katkılar toplamı faktör payını verir.</p></div>
          <div class="bx"><h4>Aktif faktör maruziyeti · portföy − ${esc(D.bench.s)}</h4><div data-k="act"></div><p class="note">${act ? `Aktif risk² = aktif faktör riski² + aktif özgül risk². İzleme hatasının ${pc(act.ftShare)}'i faktör bahislerinden, kalanı varlık seçiminden geliyor.` : 'Gösterge verisi yok.'}</p></div></div>
        <div class="g2"><div class="bx"><h4>Kayan 52 haftalık maruziyet · ${P.seg(F.cols.map((c) => [c, c]), S.roll, 'rl')}</h4><div class="tt-chart" data-k="roll" style="min-height:220px"></div></div>
          <div class="bx"><h4>APT · faktör primleri (yıllık, düzenlenebilir)</h4><div class="fm">${F.cols.map((c, k) => `<label>${esc(c)}</label><span><input type="number" step="0.1" data-pr="${esc(c)}" value="${(prem[k] * 100).toFixed(2)}"> %</span>`).join('')}</div>
          <p class="note">Varsayılanlar: 1963'ten bu yana günlük faktör getirilerinin yıllık aritmetik ortalaması (Kenneth French veri kütüphanesi). Kendi beklentinizi girince tablodaki "APT beklenen getiri" sütunu yeniden hesaplanır. Çok faktörlü modelde beklenen getiri yalnız sistematik risklere (betalara) bağlıdır; özgül risk çeşitlendirmeyle yok olduğu için primi yoktur.</p>
          <button class="seg" data-k="rp" style="margin-top:4px;background:#141414;color:var(--am);border:1px solid #333;padding:3px 8px;cursor:pointer">uzun dönem ortalamalarına dön</button></div></div>
      </div>`;
      P.bar(root.querySelector('[data-k="bar"]'));
      const qq = (k) => root.querySelector('[data-k="' + k + '"]');
      root.querySelectorAll('[data-fs]').forEach((b) => { b.onclick = () => { S.set = b.dataset.fs; S.prem = null; S.roll = 'Mkt-RF'; P.put({}); }; });
      root.querySelectorAll('[data-rl]').forEach((b) => { b.onclick = () => { S.roll = b.dataset.rl; P.put({}); }; });
      root.querySelectorAll('[data-pr]').forEach((i) => { i.onchange = () => { S.prem[i.dataset.pr] = (+i.value || 0) / 100; P.put({}); }; });
      qq('rp').onclick = () => { S.prem = null; P.put({}); };
      P.hbars(qq('attr'), [{ l: 'Alfa', v: pr.a, c: '#3cc8f0' }].concat(F.cols.map((c, k) => ({ l: c, v: attr[k] }))).concat([{ l: 'Toplam fazla getiri', v: tot, c: '#fff' }]), (v) => pc(v), { ml: 120 });
      P.hbars(qq('risk'), F.cols.map((c, k) => ({ l: c, v: contrib[k] })).concat([{ l: 'Özgül', v: spec / vp, c: '#3cc8f0' }]), (v) => pc(v), { ml: 80 });
      if (act) P.hbars(qq('act'), F.cols.map((c, k) => ({ l: c, v: act.ab[k] })), (v) => nf(v, 2), { ml: 80 });
      const k = Math.max(0, F.cols.indexOf(S.roll)), pts = [], bpts = [];
      for (let e = 52; e <= idx.length; e += 1) { const y = ex(D.rp).slice(e - 52, e), x = X.slice(e - 52, e); pts.push({ x: P.xOf(D, idx[e - 1]), y: ols(y, x).b[k + 1] });
        if (D.rb) bpts.push({ x: P.xOf(D, idx[e - 1]), y: ols(idx.slice(e - 52, e).map((t, j) => D.rb[t] - RF[e - 52 + j]), x).b[k + 1] }); }
      TT.chart(qq('roll'), [{ name: 'Portföy · ' + S.roll, color: '#ffa028', width: 2, values: pts }].concat(bpts.length ? [{ name: D.bench.s, color: '#8a8a8a', width: 1.2, dash: true, values: bpts }] : []), { height: 220, yFmt: (v) => nf(v, 1), tipFmt: (v) => nf(v, 2), refs: [{ y: 0, label: '', color: '#444' }] });
    });
  })();
})();
