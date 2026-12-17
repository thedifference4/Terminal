// O · PORTFOLIO › RISK: market risk of the basket portfolio. VaR and CVaR (expected shortfall) by the parametric
// (variance–covariance), historical-simulation and Monte Carlo methods; component / marginal VaR; a rolling VaR
// backtest (exceptions, Kupiec test); sensitivity to the benchmark (beta); historical stress scenarios priced through the
// portfolio's Fama-French factor exposures (daily factors since 1963), and a custom shock.
(function () {
  'use strict';
  const C = () => window.PFcore;
  const Z = { 0.95: 1.6449, 0.99: 2.3263, 0.975: 1.96 };
  const EPIS = [['Ekim 1987 çöküşü', '1987-10-05', '1987-10-19'], ['Dot-com çöküşü', '2000-03-24', '2002-10-09'], ['11 Eylül', '2001-09-10', '2001-09-21'],
    ['Küresel finans krizi', '2007-10-09', '2009-03-09'], ['Lehman haftaları', '2008-09-12', '2008-11-20'], ['ABD not indirimi 2011', '2011-07-22', '2011-10-03'],
    ['Çin / petrol 2015-16', '2015-08-17', '2016-02-11'], ['2018 4. çeyrek', '2018-09-20', '2018-12-24'], ['COVID çöküşü', '2020-02-19', '2020-03-23'],
    ['COVID toparlanması', '2020-03-23', '2020-06-08'], ['2022 faiz şoku', '2022-01-03', '2022-10-12'], ['2023-24 rallisi', '2023-10-27', '2024-07-16']];
  const S = { amt: 100000, cl: 0.95, h: 1, n: 10000, shock: -20 };
  (() => {
    const P = C(); if (!P) return;
    P.tab('pf-risk', async (root) => {
      const { nf, pc, esc, kp, mean, sd, q, mv, dot, chol, randn, ols } = P;
      root.innerHTML = '<div class="pf"><div data-k="bar"></div><p class="note">hesaplanıyor…</p></div>';
      P.bar(root.querySelector('[data-k="bar"]'));
      const D = await P.portfolio(); if (D.err) { root.querySelector('.note').textContent = D.err; return; }
      const z = Z[S.cl], h = S.h, A = S.amt, w = D.w, n = w.length;
      const Sw = D.S.map((r) => r.map((x) => x / 52)), sigW = Math.sqrt(dot(w, mv(Sw, w))), muW = D.rp.reduce((a, x) => a + x, 0) / D.rp.length;
      // parametric (zero mean: standard practice for short horizons; the mean-adjusted figure is shown in the table)
      const pVaR = z * sigW * Math.sqrt(h), pVaRm = pVaR - muW * h, pES = sigW * Math.sqrt(h) * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) / (1 - S.cl);
      // historical: overlapping h-week returns of today's weights over the sample
      const hr = []; for (let t = 0; t + h <= D.rp.length; t++) { let g = 1; for (let k = 0; k < h; k++) g *= 1 + D.rp[t + k]; hr.push(g - 1); }
      const hq = q(hr, 1 - S.cl), hVaR = -hq, hES = -mean(hr.filter((x) => x <= hq));
      // Monte Carlo: multivariate normal weekly returns (sample means, covariance), compounded over h weeks
      const L = chol(Sw), mus = D.R.map((r) => mean(r)), sims = [];
      for (let s = 0; s < S.n; s++) { let g = 1; for (let k = 0; k < h; k++) { const e = Array.from({ length: n }, randn); let r = 0; for (let i = 0; i < n; i++) { let x = mus[i]; for (let j = 0; j <= i; j++) x += L[i][j] * e[j]; r += w[i] * x; } g *= 1 + r; } sims.push(g - 1); }
      const mq = q(sims, 1 - S.cl), mVaR = -mq, mES = -mean(sims.filter((x) => x <= mq));
      // component VaR (parametric): CVaR_i = w_i · (Σw)_i / σ_p · z · √h
      const m = mv(Sw, w), comp = w.map((x, i) => x * m[i] / sigW * z * Math.sqrt(h)), marg = m.map((x) => x / sigW * z * Math.sqrt(h));
      // beta to the benchmark
      const rb = D.rb, beta = rb ? (() => { const mb = mean(rb), mp = mean(D.rp); let c = 0, v = 0; rb.forEach((x, t) => { c += (x - mb) * (D.rp[t] - mp); v += (x - mb) ** 2; }); return c / v; })() : null;
      const st = P.stats(D.rp, D.rf);
      // rolling VaR backtest: 52-week historical VaR (1 week, chosen level) vs the next week's return
      const win = 52, bt = []; for (let t = win; t < D.rp.length; t++) { const v = -q(D.rp.slice(t - win, t), 1 - S.cl); bt.push({ t, v, r: D.rp[t], x: D.rp[t] < -v }); }
      const ex = bt.filter((b) => b.x).length, N = bt.length, p0 = 1 - S.cl, ph = ex / Math.max(1, N);
      const ll = (p, x, n2) => (n2 - x) * Math.log(1 - p) + (x ? x * Math.log(p) : 0);
      const LR = N && ex < N ? -2 * (ll(p0, ex, N) - (ex ? ll(ph, ex, N) : N * Math.log(1))) : null;
      const erfc = (u) => { const k = 1 / (1 + 0.5 * u); return k * Math.exp(-u * u - 1.26551223 + k * (1.00002368 + k * (0.37409196 + k * (0.09678418 + k * (-0.18628806 + k * (0.27886807 + k * (-1.13520398 + k * (1.48851587 + k * (-0.82215223 + k * 0.17087277))))))))); };
      const pv = LR == null ? null : erfc(Math.sqrt(Math.max(0, LR) / 2)); // χ²(1) survival
      const H = h === 1 ? '1 hafta' : h === 4 ? '1 ay' : h === 13 ? '3 ay' : h + ' hafta';
      const cur = D.st.cur, money = (x) => nf(x * A, 0) + ' ' + cur;
      root.innerHTML = `<div class="pf"><div data-k="bar"></div>
        <div class="bar"><span><span class="lb">Tutar</span><input type="number" data-k="amt" value="${A}" style="width:110px"> ${cur}</span><span><span class="lb">Güven</span>${P.seg([[0.95, '%95'], [0.99, '%99']], S.cl, 'cl')}</span>
        <span><span class="lb">Ufuk</span>${P.seg([[1, '1 hafta'], [4, '1 ay'], [13, '3 ay']], S.h, 'h')}</span><span class="mu">${P.dstr(D.dates[0])} – ${P.dstr(D.dates[D.dates.length - 1])} · ${D.rp.length} haftalık getiri · ${D.syms.length} varlık</span></div>
        ${kp([['VaR · parametrik', pc(pVaR), money(pVaR) + ' · ' + H], ['VaR · tarihsel', pc(hVaR), money(hVaR)], ['VaR · Monte Carlo', pc(mVaR), money(mVaR) + ' · ' + nf(S.n, 0) + ' senaryo'],
          ['CVaR (beklenen kayıp) · tarihsel', pc(hES), money(hES)], ['Yıllık oynaklık', pc(st.vol), 'Sharpe ' + nf(st.sh, 2)], ['Azami düşüş', pc(st.dd), P.dstr(D.dates[st.ddStart + 1]) + ' → ' + P.dstr(D.dates[st.ddEnd + 1]), 'dn'],
          ['Beta · ' + esc(D.bench.s), nf(beta, 2), rb ? 'gösterge −10% → portföy ' + pc(beta * -0.1) : 'gösterge verisi yok'], ['Çarpıklık / basıklık', nf(st.skew, 2) + ' / ' + nf(st.kurt, 1), 'normalde 0 / 0; basıklık > 0 kalın kuyruk']])}
        <div class="g2"><div class="bx"><h4>VaR ve CVaR · üç yöntem</h4><table class="tb"><thead><tr><th>Yöntem</th><th class="r">VaR</th><th class="r">Tutar</th><th class="r">CVaR</th><th class="r">Tutar</th></tr></thead><tbody>
          <tr><td>Parametrik (varyans-kovaryans, ortalama 0)</td><td class="r">${pc(pVaR, 2)}</td><td class="r">${money(pVaR)}</td><td class="r">${pc(pES, 2)}</td><td class="r">${money(pES)}</td></tr>
          <tr><td class="mu">Parametrik, ortalama dahil</td><td class="r mu">${pc(pVaRm, 2)}</td><td class="r mu">${money(pVaRm)}</td><td></td><td></td></tr>
          <tr><td>Tarihsel simülasyon</td><td class="r">${pc(hVaR, 2)}</td><td class="r">${money(hVaR)}</td><td class="r">${pc(hES, 2)}</td><td class="r">${money(hES)}</td></tr>
          <tr><td>Monte Carlo (çok değişkenli normal)</td><td class="r">${pc(mVaR, 2)}</td><td class="r">${money(mVaR)}</td><td class="r">${pc(mES, 2)}</td><td class="r">${money(mES)}</td></tr></tbody></table>
          <p class="note">VaR: ${H} içinde %${nf(S.cl * 100, 0)} olasılıkla aşılmayacak kayıp. CVaR: VaR aşıldığında ortalama kayıp. Tarihsel yöntem bugünkü ağırlıkları geçmiş haftalara uygular (kalın kuyrukları korur, ama yalnız örneklemdeki olayları bilir); parametrik ve Monte Carlo normal dağılım varsayar, kuyruğu hafife alabilir.</p>
          <div data-k="hist"></div></div>
        <div class="bx"><h4>Bileşen VaR · riske katkı</h4><table class="tb"><thead><tr><th>Varlık</th><th class="r">Ağırlık</th><th class="r">Marjinal VaR</th><th class="r">Bileşen VaR</th><th class="r">Katkı</th></tr></thead><tbody>
          ${D.syms.map((b, i) => ({ b, i })).sort((a, b2) => comp[b2.i] - comp[a.i]).map(({ b, i }) => `<tr><td class="hi">${esc(b.s)}</td><td class="r">${pc(w[i])}</td><td class="r">${pc(marg[i], 2)}</td><td class="r">${pc(comp[i], 2)}</td><td class="r">${pc(comp[i] / pVaR)}</td></tr>`).join('')}
          <tr class="tot"><td><b>Toplam</b></td><td class="r">100%</td><td></td><td class="r"><b>${pc(pVaR, 2)}</b></td><td class="r">100%</td></tr></tbody></table>
          <div data-k="cb"></div><p class="note">Bileşen VaR'ların toplamı portföy VaR'ına eşittir. Ağırlığından büyük katkı yapan varlık riski yoğunlaştırır; marjinal VaR, o varlığa 1 birim daha yatırınca VaR'ın ne kadar arttığını gösterir.</p></div></div>
        <div class="g2"><div class="bx"><h4>VaR geriye dönük testi · ${win} haftalık tarihsel VaR, 1 hafta</h4><div class="tt-chart" data-k="vbt" style="min-height:230px"></div>
          <p class="note">${N} haftada ${ex} aşım; beklenen ${nf(N * p0, 1)} (%${nf(p0 * 100, 0)}). Kupiec testi: LR ${nf(LR, 2)}, p ${nf(pv, 3)} → ${pv == null ? '—' : pv < 0.05 ? '<span class="dn">model reddedilir (aşım sayısı beklenenden anlamlı farklı)</span>' : '<span class="up">model reddedilmez</span>'}.</p></div>
        <div class="bx"><h4>Stres senaryoları · Fama-French faktör duyarlılıkları üzerinden</h4><div data-k="sc"><p class="note">faktör verisi yükleniyor…</p></div></div></div>
      </div>`;
      P.bar(root.querySelector('[data-k="bar"]'));
      const qq = (k) => root.querySelector('[data-k="' + k + '"]');
      qq('amt').onchange = (e) => { S.amt = +e.target.value || 100000; P.put({}); };
      root.querySelectorAll('[data-cl]').forEach((b) => { b.onclick = () => { S.cl = +b.dataset.cl; P.put({}); }; });
      root.querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => { S.h = +b.dataset.h; P.put({}); }; });
      P.hbars(qq('cb'), D.syms.map((b, i) => ({ l: b.s, v: comp[i] / pVaR })).sort((a, b) => b.v - a.v), (v) => pc(v), { ml: 70 });
      // histogram of weekly returns with VaR lines
      (() => { const el = qq('hist'), W = Math.max(300, el.clientWidth || 420), Hh = 150, mg = { l: 30, r: 10, t: 6, b: 22 }; const r = D.rp;
        const x = d3.scaleLinear().domain(d3.extent(r)).nice().range([mg.l, W - mg.r]); const bins = d3.bin().domain(x.domain()).thresholds(30)(r);
        const y = d3.scaleLinear().domain([0, d3.max(bins, (b) => b.length)]).range([Hh - mg.b, mg.t]); const svg = d3.select(el).append('svg').attr('width', W).attr('height', Hh);
        svg.selectAll('rect').data(bins).join('rect').attr('x', (b) => x(b.x0) + 0.5).attr('width', (b) => Math.max(0, x(b.x1) - x(b.x0) - 1)).attr('y', (b) => y(b.length)).attr('height', (b) => Hh - mg.b - y(b.length)).attr('fill', (b) => (b.x1 <= q(r, 1 - S.cl) ? '#ff5a5a' : '#3a6f8f'));
        svg.append('g').attr('transform', `translate(0,${Hh - mg.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => nf(v * 100, 0) + '%')).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
        const v1 = q(r, 1 - S.cl); svg.append('line').attr('x1', x(v1)).attr('x2', x(v1)).attr('y1', mg.t).attr('y2', Hh - mg.b).attr('stroke', '#ffa028').attr('stroke-dasharray', '3 2');
        svg.append('text').attr('x', x(v1) + 3).attr('y', mg.t + 9).attr('fill', '#ffa028').attr('font-size', 10).text('haftalık VaR %' + nf(S.cl * 100, 0)); })();
      TT.chart(qq('vbt'), [{ name: 'Haftalık getiri', color: '#3cc8f0', width: 1, values: bt.map((b) => ({ x: P.xOf(D, b.t), y: b.r * 100 })) },
        { name: '−VaR (önceki 52 hafta)', color: '#ffa028', width: 1.8, values: bt.map((b) => ({ x: P.xOf(D, b.t), y: -b.v * 100 })) }], { height: 230, yFmt: (v) => nf(v, 0) + '%', tipFmt: (v) => nf(v, 2) + '%' });
      // stress scenarios
      try {
        const F = await P.factors('us5m'); const Y = [], X = [];
        D.rp.forEach((r, t) => { const f = F.map.get(D.dates[t + 1]); if (f) { Y.push(r - f.rf); X.push(f.f); } });
        if (Y.length < 30) throw new Error('faktör verisiyle ortak hafta sayısı yetersiz');
        const o = ols(Y, X), betas = o.b.slice(1);
        const yb = [], xb = []; if (rb) rb.forEach((r, t) => { const f = F.map.get(D.dates[t + 1]); if (f) { yb.push(r - f.rf); xb.push(f.f); } });
        const ob = yb.length > 30 ? ols(yb, xb) : null;
        const [FA, FB] = await Promise.all([P.getFF(P.FFSETS.us5m[0]), P.getFF(P.FFSETS.us5m[1])]);
        const mom = new Map(FB.d.map((d, i) => [d, FB.v[0][i]]));
        const cum = (d0, d1) => { const g = F.cols.map(() => 1); FA.d.forEach((d, i) => { if (d <= d0 || d > d1) return; FA.c.forEach((c, j) => { const k = F.cols.indexOf(c); if (k >= 0) g[k] *= 1 + FA.v[j][i] / 100; }); const mv2 = mom.get(d); if (mv2 != null) g[F.cols.length - 1] *= 1 + mv2 / 100; }); return g.map((x) => x - 1); };
        const rows = EPIS.map(([l, a, b]) => { const f = cum(a, b); return { l, a, b, mk: f[0], p: dot(betas, f), bb: ob ? dot(ob.b.slice(1), f) : null }; });
        const el = qq('sc');
        el.innerHTML = `<table class="tb"><thead><tr><th>Senaryo</th><th>Dönem</th><th class="r">Piyasa (Mkt−RF)</th><th class="r">Portföy (tahmini)</th><th class="r">${esc(D.bench.s)} (tahmini)</th><th class="r">Tutar</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td>${r.l}</td><td class="mu">${P.dstr(r.a)} – ${P.dstr(r.b)}</td><td class="r ${r.mk < 0 ? 'dn' : 'up'}">${pc(r.mk)}</td><td class="r ${r.p < 0 ? 'dn' : 'up'}"><b>${pc(r.p)}</b></td><td class="r">${pc(r.bb)}</td><td class="r">${nf(r.p * A, 0)}</td></tr>`).join('')}
          <tr><td>Özel şok: piyasa <input type="number" data-k="shk" value="${S.shock}" style="width:56px">%</td><td class="mu">diğer faktörler 0</td><td class="r">${pc(S.shock / 100)}</td><td class="r"><b>${pc(betas[0] * S.shock / 100)}</b></td><td class="r">${ob ? pc(ob.b[1] * S.shock / 100) : '—'}</td><td class="r">${nf(betas[0] * S.shock / 100 * A, 0)}</td></tr></tbody></table>
          <p class="note">Portföyün haftalık fazla getirisi ${F.label} faktörlerine regresyonla açıklandı (R² ${nf(o.r2, 2)}; betalar: ${F.cols.map((c, i) => c + ' ' + nf(betas[i], 2)).join(', ')}). Her senaryoda faktörlerin o dönemdeki birikimli getirisi betalarla çarpılır: doğrusal yaklaşım; korelasyonların krizde değişmesini, opsiyon benzeri getirileri ve özgül riski içermez. Faktörler ABD piyasasına aittir; BIST ve TL bazında sonuç kaba bir göstergedir.</p>`;
        el.querySelector('[data-k="shk"]').onchange = (e) => { S.shock = +e.target.value || -20; P.put({}); };
      } catch (e) { qq('sc').innerHTML = `<p class="note">Senaryolar hesaplanamadı: ${esc(e.message)}</p>`; }
    });
  })();
})();
