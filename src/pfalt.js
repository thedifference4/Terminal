// O · PORTFOLIO › ALT: asset allocation with alternative investments. Capital market assumptions (editable, illustrative)
// with each asset class's exposure to five risk factors (equity, rates, credit, inflation, illiquidity); covariance from
// the factor model (BΣ_FBᵀ + specific); mean-variance optimisation at a target volatility with per-asset limits and a cap
// on illiquid assets, traditional vs with alternatives, factor risk decomposition, return desmoothing, and liquidity
// planning for private-equity commitments (Takahashi-Alexander model: capital calls, distributions, NAV, unfunded).
(function () {
  'use strict';
  const FAC = ['Hisse', 'Faiz', 'Kredi', 'Enflasyon', 'Likiditesizlik'];
  const FV = [0.16, 0.065, 0.04, 0.035, 0.06];
  const FC = [[1, -0.2, 0.5, 0.1, 0.4], [-0.2, 1, -0.1, -0.4, 0], [0.5, -0.1, 1, 0, 0.4], [0.1, -0.4, 0, 1, 0], [0.4, 0, 0.4, 0, 1]];
  // name, exp. return, vol, max weight, illiquid, alt, betas [eq, rates, credit, infl, illiq]
  const A0 = [['Küresel hisse', 7.0, 16, 100, 0, 0, [1, 0, 0, 0, 0]], ['Devlet tahvili (orta vade)', 4.3, 6, 100, 0, 0, [0, 1, 0, 0, 0]], ['Yatırım yapılabilir kredi', 5.0, 6.5, 50, 0, 0, [0.1, 0.8, 0.6, 0, 0]],
    ['Yüksek getirili kredi', 6.5, 9, 20, 0, 0, [0.35, 0.3, 1.2, 0, 0]], ['Enflasyona endeksli tahvil', 4.2, 5.5, 30, 0, 0, [0, 0.8, 0, 0.6, 0]],
    ['Gayrimenkul (özel, çekirdek)', 6.5, 12, 20, 1, 1, [0.45, 0.3, 0, 0.4, 0.5]], ['Özel sermaye (PE)', 9.0, 22, 20, 1, 1, [1.2, 0, 0, 0, 1]], ['Özel kredi', 8.0, 10, 15, 1, 1, [0.4, 0, 1, 0, 0.6]],
    ['Hedge fon (çeşitlendirilmiş)', 5.5, 7, 20, 0, 1, [0.3, 0, 0.2, 0, 0]], ['Altyapı', 7.0, 12, 15, 1, 1, [0.5, 0.2, 0, 0.5, 0.5]], ['Emtia', 4.5, 17, 10, 0, 1, [0.2, 0, 0, 1, 0]], ['Altın', 4.0, 15, 10, 0, 1, [0, 0, 0, 0.6, 0]]];
  const KEY = 'tt-pf-alt-v1';
  const S = (() => { try { return Object.assign({ A: A0.map((a) => a.slice()), tv: 10, ill: 30, rf: 3.5, ta: { c: 5, L: 12, G: 12, B: 2.5, rc1: 25, rc2: 33, rc: 50, gp: 6, yrs: 20, tgt: 15 }, ds: { v: 6, r: 0.6 } }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { A: A0.map((a) => a.slice()), tv: 10, ill: 30, rf: 3.5 }; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
  (() => {
    const P = window.PFcore; if (!P) return;
    const SF = FC.map((r, i) => r.map((c, j) => c * FV[i] * FV[j]));
    function cov(A) { const B = A.map((a) => a[6]); const sys = B.map((bi) => B.map((bj) => P.dot(bi, P.mv(SF, bj))));
      return A.map((a, i) => A.map((_, j) => (i === j ? Math.max(sys[i][i], (a[2] / 100) ** 2) : sys[i][j]))); }
    function opt(A, ix, tv, ill) { // max μw − λ/2 wΣw on {0 ≤ w ≤ max, Σw = 1, Σ illiquid ≤ ill}; λ searched so that σ ≈ target
      const mu = ix.map((i) => A[i][1] / 100), Sg = cov(ix.map((i) => A[i])), cap = ix.map((i) => A[i][3] / 100), il = ix.map((i) => A[i][4]);
      const proj = (v) => { let lo = Math.min(...v) - 1, hi = Math.max(...v) + 1; for (let k = 0; k < 60; k++) { const t = (lo + hi) / 2, s = v.reduce((a, x, i) => a + Math.max(0, Math.min(cap[i], x - t)), 0); if (s > 1) lo = t; else hi = t; }
        let w = v.map((x, i) => Math.max(0, Math.min(cap[i], x - (lo + hi) / 2))); const si = w.reduce((a, x, i) => a + (il[i] ? x : 0), 0);
        if (si > ill + 1e-9) { const f = ill / si, ex = si - ill, room = w.map((x, i) => (il[i] ? 0 : cap[i] - x)), rs = room.reduce((a, x) => a + x, 0); w = w.map((x, i) => (il[i] ? x * f : x + (rs ? room[i] / rs * ex : 0))); } return w; };
      const solve = (lam) => { let w = proj(mu.map(() => 1 / mu.length)); const Lp = lam * Math.max(...Sg.map((r) => r.reduce((a, x) => a + Math.abs(x), 0))) + 1e-6;
        for (let it = 0; it < 2000; it++) { const g = P.mv(Sg, w).map((x, i) => mu[i] - lam * x); w = proj(w.map((x, i) => x + g[i] / Lp)); } return w; };
      const vol = (w) => Math.sqrt(P.dot(w, P.mv(Sg, w)));
      let lo = Math.log(0.3), hi = Math.log(300), w = null; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; w = solve(Math.exp(m)); if (vol(w) > tv) lo = m; else hi = m; }
      const r = P.dot(mu, w), v = vol(w), B = ix.map((i) => A[i][6]), bp = FAC.map((_, k) => P.dot(w, B.map((b) => b[k]))), fv = P.dot(bp, P.mv(SF, bp));
      const fc = bp.map((b, k) => b * P.mv(SF, bp)[k] / (v * v));
      return { w, r, v, ill: P.dot(w, il), fc, spec: 1 - fv / (v * v), ix };
    }
    P.tab('pf-alt', async (root) => {
      const { nf, pc, esc, kp } = P; const A = S.A, rf = S.rf / 100;
      const trad = A.map((a, i) => i).filter((i) => !A[i][5]), all = A.map((_, i) => i);
      const O1 = opt(A, trad, S.tv / 100, 0), O2 = opt(A, all, S.tv / 100, S.ill / 100);
      const Sg = cov(A), eqv = Sg[0][0];
      // Takahashi-Alexander
      const T = S.ta, yrs = T.yrs, vint = [], tot = []; let port = 100;
      for (let y = 0; y < yrs; y++) { vint.push({ c: T.c / 100 * port, paid: 0, nav: 0, age: 0 }); let calls = 0, dist = 0, nav = 0, unf = 0;
        vint.forEach((v) => { v.age++; const rc = v.age === 1 ? T.rc1 / 100 : v.age === 2 ? T.rc2 / 100 : T.rc / 100; const cc = v.age <= T.L ? rc * (v.c - v.paid) : 0; v.paid += cc;
          const rd = Math.min(1, Math.pow(Math.min(v.age, T.L) / T.L, T.B)); const grown = v.nav * (1 + T.G / 100); const dd = v.age >= T.L ? grown : rd * grown; v.nav = grown + cc - dd; calls += cc; dist += dd; nav += v.nav; unf += Math.max(0, v.c - v.paid); });
        port = port * (1 + T.gp / 100); tot.push({ y: y + 1, nav: nav / port * 100, unf: unf / port * 100, net: (calls - dist) / port * 100, calls: calls / port * 100, dist: dist / port * 100 }); }
      const dsv = S.ds.v * Math.sqrt((1 + S.ds.r) / (1 - S.ds.r));
      const cell = (i, k, st) => `<input type="number" step="${st}" data-c="${i}:${k}" value="${A[i][k]}" style="width:56px">`;
      root.innerHTML = `<div class="pf">
        <div class="bar"><span><span class="lb">Hedef oynaklık</span><input type="number" step="0.5" data-g="tv" value="${S.tv}"> %</span><span><span class="lb">Likit olmayan üst sınır</span><input type="number" step="1" data-g="ill" value="${S.ill}"> %</span>
          <span><span class="lb">Risksiz faiz</span><input type="number" step="0.1" data-g="rf" value="${S.rf}"> %</span><button data-k="reset" style="font:inherit;font-size:10.5px;background:#141414;color:var(--am);border:1px solid #333;padding:3px 8px;cursor:pointer">varsayımları sıfırla</button></div>
        ${kp([['Geleneksel · beklenen getiri', pc(O1.r), 'oynaklık ' + pc(O1.v) + ' · Sharpe ' + nf((O1.r - rf) / O1.v, 2)], ['Alternatiflerle · beklenen getiri', pc(O2.r), 'oynaklık ' + pc(O2.v) + ' · Sharpe ' + nf((O2.r - rf) / O2.v, 2), O2.r > O1.r ? 'up' : ''],
          ['Fark (aynı risk)', nf((O2.r - O1.r) * 1e4, 0) + ' bp', 'çeşitlendirme ve likiditesizlik primi'], ['Likit olmayan pay', pc(O2.ill), 'üst sınır ' + nf(S.ill, 0) + '%'], ['Hisse faktörü riski · alternatiflerle', pc(O2.fc[0]), 'geleneksel ' + pc(O1.fc[0])]])}
        <div class="bx"><h4>Sermaye piyasası varsayımları · düzenlenebilir (örnek değerler, uzun vade, USD)</h4><div class="tw"><table class="tb"><thead><tr><th>Varlık sınıfı</th><th class="r">Beklenen getiri %</th><th class="r">Oynaklık %</th><th class="r">Azami ağırlık %</th><th class="r">Likit değil</th>${FAC.map((f) => `<th class="r">β ${f}</th>`).join('')}<th class="r">Hisse ile korelasyon</th><th class="r">Geleneksel</th><th class="r">Alternatiflerle</th></tr></thead><tbody>
          ${A.map((a, i) => `<tr${a[5] ? ' style="background:#0f1a14"' : ''}><td class="hi">${esc(a[0])}${a[5] ? ' <span class="mu">(alternatif)</span>' : ''}</td><td class="r">${cell(i, 1, 0.1)}</td><td class="r">${cell(i, 2, 0.5)}</td><td class="r">${cell(i, 3, 5)}</td><td class="r"><input type="checkbox" data-c="${i}:4" ${a[4] ? 'checked' : ''}></td>
            ${a[6].map((b, k) => `<td class="r"><input type="number" step="0.1" data-b="${i}:${k}" value="${b}" style="width:46px"></td>`).join('')}<td class="r">${nf(Sg[0][i] / Math.sqrt(eqv * Sg[i][i]), 2)}</td><td class="r">${pc(O1.ix.includes(i) ? O1.w[O1.ix.indexOf(i)] : 0)}</td><td class="r"><b>${pc(O2.w[i])}</b></td></tr>`).join('')}</tbody></table></div>
          <p class="note">Bu değerler gösterim amaçlı uzun dönem varsayımlardır; kendi kurumunuzun sermaye piyasası varsayımlarını (CMA) girin. Özel piyasa oynaklıkları "düzeltilmiş" (desmoothed) olmalıdır. Kovaryans beş risk faktöründen kurulur (faktör oynaklıkları ${FV.map((v, k) => FAC[k] + ' ' + pc(v, 1)).join(', ')}): korelasyonu aynı faktörü taşıyan varlıklar birbirine benzer; özel sermaye, hisse faktörüyle kaldıraçlı bir hisse gibi davranır.</p></div>
        <div class="g2"><div class="bx"><h4>Faktör risk ayrıştırması · varyansa katkı</h4><div class="g2"><div><div class="mu">Geleneksel</div><div data-k="f1"></div></div><div><div class="mu">Alternatiflerle</div><div data-k="f2"></div></div></div>
          <p class="note">Geleneksel sınıflandırma (hisse / tahvil / alternatif) farklı görünen varlıkların aynı riski taşıdığını gizler. Risk tabanlı yaklaşım fırsat kümesini faktörlerle tanımlar: alternatiflerin çoğu hisse ve likiditesizlik faktörü ekler; gerçek çeşitlendirme faiz ve enflasyon faktörlerinden gelir.</p></div>
          <div class="bx"><h4>Getiri düzleştirmesinin giderilmesi (desmoothing)</h4><div class="fm"><label>Gözlenen oynaklık %</label><span><input type="number" step="0.5" data-d="v" value="${S.ds.v}"></span><label>Birinci derece otokorelasyon ρ</label><span><input type="number" step="0.05" data-d="r" value="${S.ds.r}"></span></div>
            ${kp([['Gerçek (düzeltilmiş) oynaklık', nf(dsv, 1) + '%', '× ' + nf(dsv / S.ds.v, 2)]])}
            <p class="note">Ekspertiz değerlemeli varlıklarda (özel gayrimenkul, PE, altyapı) raporlanan getiriler geçmiş değerlere yaslandığı için düzleşir: oynaklık ve hisseyle korelasyon olduğundan düşük görünür. Geltner düzeltmesi: r_gerçek = (r_t − ρ·r_t−1)/(1 − ρ); AR(1) süreçte σ_gerçek = σ_gözlenen·√((1+ρ)/(1−ρ)).</p></div></div>
        <div class="bx"><h4>Likidite planlaması · özel sermaye taahhütleri (Takahashi-Alexander)</h4>
          <div class="bar" style="margin:0 0 4px">${[['c', 'Yıllık taahhüt (% portföy)', 0.5], ['L', 'Fon ömrü (yıl)', 1], ['G', 'Fon büyümesi %', 0.5], ['B', 'Dağıtım eğrisi (bow)', 0.1], ['rc1', '1. yıl çağrı %', 1], ['rc2', '2. yıl çağrı %', 1], ['rc', 'Sonraki yıllar çağrı %', 1], ['gp', 'Toplam portföy büyümesi %', 0.5], ['tgt', 'Hedef PE payı %', 0.5]].map(([k, l, st]) => `<span><span class="lb">${l}</span><input type="number" step="${st}" data-t="${k}" value="${T[k]}" style="width:60px"></span>`).join('')}</div>
          <div class="g2"><div data-k="ta1"></div><div data-k="ta2"></div></div>
          <p class="note">Her yıl portföyün %${nf(T.c, 1)}'i kadar yeni fona taahhüt verilir. Çağrılar ödenmemiş taahhüdün bir oranıdır; dağıtımlar NAV × (yaş / ömür)^bow. NAV hedef paya ancak yıllar içinde ulaşır ("J-eğrisi"), ödenmemiş taahhütler likit varlıklardan karşılanmalıdır: ilk yıllarda net nakit çıkışı, sonra net giriş. Hedefi tutturmak için taahhütler NAV'ın üzerinde verilmelidir (overcommitment); bu da kriz döneminde çağrılar artıp dağıtımlar durduğunda likidite riski yaratır.</p></div>
      </div>`;
      const qq = (k) => root.querySelector('[data-k="' + k + '"]'), redo = () => { save(); P.put({}); };
      root.querySelectorAll('[data-g]').forEach((i) => { i.onchange = () => { S[i.dataset.g] = +i.value || 0; redo(); }; });
      root.querySelectorAll('[data-c]').forEach((i) => { i.onchange = () => { const [r, k] = i.dataset.c.split(':').map(Number); A[r][k] = i.type === 'checkbox' ? (i.checked ? 1 : 0) : +i.value || 0; redo(); }; });
      root.querySelectorAll('[data-b]').forEach((i) => { i.onchange = () => { const [r, k] = i.dataset.b.split(':').map(Number); A[r][6][k] = +i.value || 0; redo(); }; });
      root.querySelectorAll('[data-d]').forEach((i) => { i.onchange = () => { const k = i.dataset.d; S.ds[k] = +i.value || 0; if (k === 'r') S.ds.r = Math.max(-0.95, Math.min(0.95, S.ds.r)); redo(); }; });
      root.querySelectorAll('[data-t]').forEach((i) => { i.onchange = () => { T[i.dataset.t] = +i.value || 0; redo(); }; });
      qq('reset').onclick = () => { S.A = A0.map((a) => a.slice().map((x) => (Array.isArray(x) ? x.slice() : x))); redo(); };
      const fr = (O) => FAC.map((f, k) => ({ l: f, v: O.fc[k] })).concat([{ l: 'Özgül', v: O.spec, c: '#3cc8f0' }]);
      P.hbars(qq('f1'), fr(O1), (v) => pc(v), { ml: 90 }); P.hbars(qq('f2'), fr(O2), (v) => pc(v), { ml: 90 });
      P.xy(qq('ta1'), [{ name: 'PE NAV', color: '#ffa028', w: 2.2, pts: tot.map((t) => [t.y, t.nav]) }, { name: 'Ödenmemiş taahhüt', color: '#3cc8f0', pts: tot.map((t) => [t.y, t.unf]) }, { name: 'hedef', color: '#666', dash: true, pts: [[1, T.tgt], [yrs, T.tgt]] }], { height: 220, xf: (v) => nf(v, 0), yf: (v) => nf(v, 0) + '%', xl: 'yıl', yl: '% portföy' });
      P.xy(qq('ta2'), [{ name: 'Çağrılar', color: '#ff6b9a', pts: tot.map((t) => [t.y, -t.calls]) }, { name: 'Dağıtımlar', color: '#2ee66b', pts: tot.map((t) => [t.y, t.dist]) }, { name: 'Net nakit akışı', color: '#fff', w: 2.2, pts: tot.map((t) => [t.y, -t.net]) }], { height: 220, xf: (v) => nf(v, 0), yf: (v) => nf(v, 1) + '%', xl: 'yıl', yl: '% portföy (+ giriş)' });
    });
  })();
})();
