// O · PORTFOLIO › BTST: backtesting and simulation of allocation rules on the basket. Walk-forward (rolling window):
// at each rebalance the weights use only the past L weeks (no look-ahead), drift between rebalances, and pay a cost
// on turnover. Rules: equal weight (rebalanced / buy and hold), inverse volatility, risk parity, minimum variance,
// maximum Sharpe (tangency, long-only, means shrunk to the cross-sectional average), momentum (top half by trailing
// return) and the benchmark. Outputs: metrics, equity and drawdown curves, turnover, the worst benchmark episodes in the
// sample (historical scenario analysis) and a lookback × rebalance sensitivity grid (data-snooping check).
(function () {
  'use strict';
  const S = { L: 52, reb: 4, bps: 10, sel: 'rp', show: ['ew', 'iv', 'rp', 'mv', 'ms', 'mom', 'bench'] };
  const RULES = [['ew', 'Eşit ağırlık (dengelenen)', '#e8e8e8'], ['bh', 'Eşit ağırlık · al ve tut', '#9a9a9a'], ['iv', 'Ters oynaklık', '#3cc8f0'], ['rp', 'Risk paritesi', '#2ee66b'],
    ['mv', 'En düşük varyans', '#c86bff'], ['ms', 'En yüksek Sharpe (teğet)', '#ff6b9a'], ['mom', 'Momentum (ilk yarı)', '#ffd400'], ['bench', 'Gösterge', '#ffa028']];
  (() => {
    const P = window.PFcore; if (!P) return;
    const covw = (R, a, b) => { const n = R.length, T = b - a, m = R.map((r) => { let s = 0; for (let t = a; t < b; t++) s += r[t]; return s / T; });
      const C = R.map((ri, i) => R.map((rj, j) => { let s = 0; for (let t = a; t < b; t++) s += (ri[t] - m[i]) * (rj[t] - m[j]); return s / (T - 1); }));
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) C[i][j] *= 0.9; return { m, C }; };
    function tangency(m, C, cap) { const g = P.mean(m), mu = m.map((x) => 0.5 * x + 0.5 * g); let w = P.inv(C).map((r) => P.dot(r, mu)).map((x) => Math.max(0, x));
      let s = w.reduce((a, x) => a + x, 0); if (!s) return m.map(() => 1 / m.length); w = w.map((x) => x / s); return window.MPTcore.projCap(w, Math.max(cap, 1 / m.length + 1e-9)); }
    function rule(k, R, t, L, cap) { const n = R.length, a = Math.max(0, t - L);
      if (k === 'ew' || k === 'bh') return new Array(n).fill(1 / n);
      const { m, C } = covw(R, a, t);
      if (k === 'iv') { const w = C.map((r, i) => 1 / Math.sqrt(r[i])); const s = w.reduce((x, y) => x + y, 0); return w.map((x) => x / s); }
      if (k === 'rp') return P.riskParity(C);
      if (k === 'mv') return window.MPTcore.solve(m, C, 0, Math.max(cap, 1 / n + 1e-9));
      if (k === 'ms') return tangency(m, C, cap);
      if (k === 'mom') { const tr = R.map((r) => { let g = 1; for (let u = a; u < t; u++) g *= 1 + r[u]; return g; }); const cut = [...tr].sort((x, y) => y - x)[Math.max(0, Math.ceil(n / 2) - 1)]; const w = tr.map((x) => (x >= cut ? 1 : 0)); const s = w.reduce((x, y) => x + y, 0); return w.map((x) => x / s); }
      return new Array(n).fill(1 / n); }
    function run(k, D, L, reb, bps, cap) {
      const R = D.R, n = R.length, T = R[0].length; if (T <= L + 4) return null;
      if (k === 'bench') return D.rb ? { r: D.rb.slice(L), to: 0 } : null;
      let w = null, out = [], to = 0, nreb = 0;
      for (let t = L; t < T; t++) {
        if (w === null || (k !== 'bh' && (t - L) % reb === 0)) { const nw = rule(k, R, t, L, cap); const d = w ? nw.reduce((s, x, i) => s + Math.abs(x - w[i]), 0) : 1; to += w ? d / 2 : 0; nreb++; out.push(-(w ? d : 1) * bps / 1e4); w = nw; } else out.push(0);
        const r = w.reduce((s, x, i) => s + x * R[i][t], 0); out[out.length - 1] = (1 + out[out.length - 1]) * (1 + r) - 1;
        const g = w.map((x, i) => x * (1 + R[i][t])), s = g.reduce((a, x) => a + x, 0); w = g.map((x) => x / s);
      }
      return { r: out, to: to / ((T - L) / 52), nreb };
    }
    P.tab('pf-btst', async (root) => {
      const { nf, pc, esc, kp, q, mean } = P;
      root.innerHTML = '<div class="pf"><div data-k="bar"></div><p class="note">hesaplanıyor…</p></div>'; P.bar(root.querySelector('[data-k="bar"]'), { noW: true });
      const D = await P.portfolio(); if (D.err) { root.querySelector('.note').textContent = D.err; return; }
      const cap = D.st.cap, res = {}; RULES.forEach(([k]) => { res[k] = run(k, D, S.L, S.reb, S.bps, cap); });
      const t0 = S.L, met = RULES.filter(([k]) => res[k]).map(([k, l, c]) => { const r = res[k].r, s = P.stats(r, D.rf); return { k, l, c, s, to: res[k].to, worst: Math.min(...r), cvar: -mean(r.filter((x) => x <= q(r, 0.05))) }; });
      const best = met.filter((m) => m.k !== 'bench').reduce((a, m) => ((m.s.sh || -9) > (a.s.sh || -9) ? m : a), met[0]);
      root.innerHTML = `<div class="pf"><div data-k="bar"></div>
        <div class="bar"><span><span class="lb">Geriye bakış</span>${P.seg([[13, '13h'], [26, '26h'], [52, '52h'], [104, '104h']], S.L, 'L')}</span><span><span class="lb">Dengeleme</span>${P.seg([[1, 'haftalık'], [4, 'aylık'], [13, 'çeyreklik'], [26, '6 ayda bir']], S.reb, 'rb')}</span>
          <span><span class="lb">İşlem maliyeti</span>${P.seg([[0, '0'], [10, '10 bp'], [25, '25 bp'], [50, '50 bp']], S.bps, 'bp')}</span><span class="mu">test ${P.dstr(D.dates[t0 + 1])} – ${P.dstr(D.dates[D.dates.length - 1])} · ${D.R[0].length - t0} hafta · ${D.syms.length} varlık</span></div>
        ${kp([['En iyi Sharpe', esc(best.l), 'Sharpe ' + nf(best.s.sh, 2) + ' · CAGR ' + pc(best.s.cagr)], ['Gösterge', esc(D.bench.s), res.bench ? 'Sharpe ' + nf(P.stats(res.bench.r, D.rf).sh, 2) : 'veri yok'], ['Risksiz faiz', pc(D.rf), D.st.cur]])}
        <div class="bx"><h4>Sonuçlar · yıllıklandırılmış</h4><div class="tw"><table class="tb"><thead><tr><th>Kural</th><th class="r">Yıllık getiri (CAGR)</th><th class="r">Oynaklık</th><th class="r">Sharpe</th><th class="r">Sortino</th><th class="r">Azami düşüş</th><th class="r">Calmar</th><th class="r">En kötü hafta</th><th class="r">CVaR %95 (haftalık)</th><th class="r">Çarpıklık</th><th class="r">Yıllık devir</th></tr></thead><tbody>
          ${met.map((m) => `<tr${m.k === best.k ? ' style="background:#1d1505"' : ''}><td><span style="color:${m.c}">■</span> ${esc(m.l)}</td><td class="r">${pc(m.s.cagr)}</td><td class="r">${pc(m.s.vol)}</td><td class="r"><b>${nf(m.s.sh, 2)}</b></td><td class="r">${nf(m.s.so, 2)}</td><td class="r dn">${pc(m.s.dd)}</td><td class="r">${nf(m.s.calmar, 2)}</td><td class="r">${pc(m.worst)}</td><td class="r">${pc(m.cvar)}</td><td class="r">${nf(m.s.skew, 2)}</td><td class="r">${m.k === 'bench' ? '—' : pc(m.to, 0)}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="g2"><div class="bx"><h4>Değer (başlangıç = 100)</h4><div class="tt-chart" data-k="eq" style="min-height:260px"></div></div><div class="bx"><h4>Düşüş (drawdown)</h4><div class="tt-chart" data-k="dd" style="min-height:260px"></div></div></div>
        <div class="g2"><div class="bx"><h4>Tarihsel senaryolar · göstergenin en kötü 4 haftalık dönemleri</h4><div data-k="sc"></div></div>
          <div class="bx"><h4>Duyarlılık · Sharpe, geriye bakış × dengeleme · ${P.seg(RULES.filter(([k]) => !['bench', 'bh', 'ew'].includes(k)).map(([k, l]) => [k, l.split(' (')[0]]), S.sel, 'sel')}</h4><div data-k="grid"><p class="note">hesaplanıyor…</p></div></div></div>
        <p class="note">Yürüyen pencere (walk-forward): her dengelemede yalnız o tarihe kadarki ${S.L} haftalık veri kullanılır, sonraki hafta uygulanır; ağırlıklar dengelemeler arasında fiyatla kayar; maliyet devir × ${S.bps} bp. Dikkat: (1) <b>hayatta kalma yanlılığı</b> — sepet bugün seçildi, geçmişte batanlar yok; (2) <b>veri madenciliği</b> — çok sayıda kural ve parametre denendiğinde en iyisi şans eseri iyi görünür, duyarlılık tablosunda sonuç parametreyle çok değişiyorsa güvenmeyin; (3) kısa örneklem (en fazla 3 yıl haftalık) tek bir piyasa rejimini temsil eder; (4) vergi, kayma ve likidite dahil değil. Monte Carlo simülasyonu için MC sekmesine bakın.</p>
      </div>`;
      P.bar(root.querySelector('[data-k="bar"]'), { noW: true });
      const qq = (k) => root.querySelector('[data-k="' + k + '"]');
      root.querySelectorAll('[data-L]').forEach((b) => { b.onclick = () => { S.L = +b.dataset.L; P.put({}); }; });
      root.querySelectorAll('[data-rb]').forEach((b) => { b.onclick = () => { S.reb = +b.dataset.rb; P.put({}); }; });
      root.querySelectorAll('[data-bp]').forEach((b) => { b.onclick = () => { S.bps = +b.dataset.bp; P.put({}); }; });
      root.querySelectorAll('[data-sel]').forEach((b) => { b.onclick = () => { S.sel = b.dataset.sel; P.put({}); }; });
      const X = (i) => P.xOf(D, t0 + i);
      TT.chart(qq('eq'), met.map((m) => { let e = 100; return { name: m.l, color: m.c, width: m.k === 'bench' ? 2.4 : 1.5, dash: m.k === 'bh', values: [{ x: P.xOf(D, t0 - 1), y: 100 }].concat(res[m.k].r.map((r, i) => ({ x: X(i), y: (e *= 1 + r) }))) }; }), { height: 260, yFmt: (v) => nf(v, 0), tipFmt: (v) => nf(v, 1) });
      TT.chart(qq('dd'), met.map((m) => ({ name: m.l, color: m.c, width: m.k === 'bench' ? 2 : 1.2, values: P.ddSeries(res[m.k].r).map((d, i) => ({ x: X(i), y: d * 100 })) })), { height: 260, yFmt: (v) => nf(v, 0) + '%', tipFmt: (v) => nf(v, 1) + '%' });
      // worst non-overlapping 4-week windows of the benchmark (or equal weight if no benchmark)
      const ref = res.bench || res.ew, win = 4, sc = [];
      const w4 = ref.r.map((_, i) => (i + win <= ref.r.length ? ref.r.slice(i, i + win).reduce((g, x) => g * (1 + x), 1) - 1 : Infinity));
      const used = new Set(); [...w4.keys()].sort((a, b) => w4[a] - w4[b]).forEach((i) => { if (sc.length >= 4 || !isFinite(w4[i])) return; for (let k = i - win + 1; k < i + win; k++) if (used.has(k)) return; used.add(i); sc.push(i); });
      qq('sc').innerHTML = `<table class="tb"><thead><tr><th>Dönem</th>${met.map((m) => `<th class="r" style="color:${m.c}">${esc(m.l.split(' (')[0])}</th>`).join('')}</tr></thead><tbody>
        ${sc.map((i) => `<tr><td class="mu">${P.dstr(D.dates[t0 + i + 1])} – ${P.dstr(D.dates[t0 + i + win])}</td>${met.map((m) => { const g = res[m.k].r.slice(i, i + win).reduce((a, x) => a * (1 + x), 1) - 1; return `<td class="r ${g < 0 ? 'dn' : 'up'}">${pc(g)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>
        <p class="note">Tarihsel senaryo analizi: kuralların göstergenin en sert düştüğü 4 haftalık dönemlerde nasıl davrandığı. Daha uzun geçmişli krizler için RISK sekmesindeki faktör tabanlı senaryolara bakın.</p>`;
      // sensitivity grid
      await new Promise((r) => setTimeout(r, 20));
      const Ls = [13, 26, 39, 52, 78, 104].filter((l) => l < D.R[0].length - 20), Rs = [1, 4, 13, 26], grid = Ls.map((l) => Rs.map((rb) => { const o = run(S.sel, D, l, rb, S.bps, cap); return o ? P.stats(o.r, D.rf).sh : null; }));
      const vals = grid.flat().filter(P.isN), lo = Math.min(...vals), hi = Math.max(...vals);
      const col = (v) => { if (!P.isN(v)) return ''; const t = (v - lo) / ((hi - lo) || 1); return `background:rgba(${Math.round(230 - 180 * t)},${Math.round(80 + 140 * t)},70,.35)`; };
      qq('grid').innerHTML = `<table class="tb"><thead><tr><th>Geriye bakış \\ dengeleme</th>${Rs.map((r) => `<th class="r">${r === 1 ? 'haftalık' : r + ' hafta'}</th>`).join('')}</tr></thead><tbody>
        ${Ls.map((l, i) => `<tr><td>${l} hafta</td>${grid[i].map((v) => `<td class="r" style="${col(v)}">${nf(v, 2)}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="note">Farklı başlangıç tarihleri nedeniyle hücreler tam karşılaştırılabilir değildir (uzun geriye bakış daha geç başlar). Sharpe'ın parametrelerle ${nf(hi - lo, 2)} aralığında oynaması, tek bir "en iyi" ayara güvenmenin riskini gösterir.</p>`;
    });
  })();
})();
