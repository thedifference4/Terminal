// Black-Litterman (1992) for ETFs: mounted in O · PORTFOLIO › BL and Equities › HMAP › Black-Litterman ([data-bl] hosts).
// Universe: ETFs only (US-listed and BIST, data/etfall.json from scripts/etfall.py); own basket and views, kept in the browser.
// Prior: market-implied equilibrium excess returns π = δ·Σ·w_mkt (shown plus the risk-free rate), with w_mkt the ETFs' assets under management (AUM) and δ the
// risk-aversion coefficient. Views: absolute ("X returns q% a year") or relative ("A beats B by q% a year"), each with a
// confidence c; Ω_k = (1/c − 1)·P_k·τΣ·P_kᵀ (a view held with 100% confidence is met exactly, 0% leaves the prior).
// Posterior: μ_BL = π + τΣPᵀ(PτΣPᵀ + Ω)⁻¹(q − Pπ); Σ_BL = Σ + τΣ − τΣPᵀ(PτΣPᵀ + Ω)⁻¹PτΣ.
// Weights: unconstrained w* = (δΣ_BL)⁻¹μ_BL (normalised to 100%) and long-only with the per-ETF cap
// (max μᵀw − δ/2·wᵀΣw on the capped simplex). Σ: weekly returns × 52, correlations shrunk 10% (same inputs as Markowitz).
(function () {
  'use strict';
  const C = () => window.MPTcore;
  const KEY = 'tt-bl-basket-v1', VKEY = 'tt-bl-views-v1';
  const DEF = [['SPY', 'etf'], ['QQQ', 'etf'], ['IWM', 'etf'], ['EFA', 'etf'], ['EEM', 'etf'], ['TLT', 'etf'], ['IEF', 'etf'], ['LQD', 'etf'], ['GLD', 'etf'], ['VNQ', 'etf']];
  const PRE = [
    ['Çok varlıklı (hisse · tahvil · altın)', DEF],
    ['ABD sektörleri', ['XLK', 'XLF', 'XLE', 'XLV', 'XLI', 'XLY', 'XLP', 'XLU', 'XLB', 'XLC'].map((s) => [s, 'etf'])],
    ['Ülkeler', ['SPY', 'EWJ', 'EWG', 'EWU', 'FXI', 'INDA', 'EWZ', 'TUR', 'EWY', 'EWT'].map((s) => [s, 'etf'])],
    ['Tahvil merdiveni', ['SHY', 'IEF', 'TLT', 'TIP', 'LQD', 'HYG', 'EMB', 'MBB'].map((s) => [s, 'etf'])],
  ];
  const ld = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } document.dispatchEvent(new Event('bl-basket')); };
  const basket = () => ld(KEY, DEF.map(([s, m]) => ({ s, m }))).filter((x) => x && x.s);
  const views = () => ld(VKEY, [{ t: 'rel', a: 'QQQ', b: 'SPY', q: 2, c: 50 }, { t: 'abs', a: 'GLD', q: 8, c: 40 }]);
  let ETF = null, ERP = 0.045;
  fetch('data/acad/ref.json').then((r) => r.json()).then((j) => { if (j && j.mature_erp) ERP = j.mature_erp; }).catch(() => {});
  const etfs = () => ETF || (ETF = fetch('data/etfall.json?v=' + new Date().toISOString().slice(0, 10), { cache: 'no-cache' }).then((r) => r.ok ? r.json() : { rows: [] }).catch(() => ({ rows: [] })));

  // ---- small linear algebra ----
  const T = (A) => A[0].map((_, j) => A.map((r) => r[j]));
  const mul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0)));
  const mvec = (A, v) => A.map((r) => r.reduce((s, x, j) => s + x * v[j], 0));
  function inv(A) { const n = A.length, M = A.map((r, i) => r.concat(A.map((_, j) => (i === j ? 1 : 0))));
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]];
      const d = M[c][c] || 1e-12; for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; } }
    return M.map((r) => r.slice(n)); }

  function bl(D, wm, V, tau, delta, rf) { // π, μ are excess returns over rf; absolute views are given as total returns
    const n = D.mu.length, S = D.S, pi = mvec(S, wm).map((x) => x * delta);
    const idx = new Map(D.syms.map((b, i) => [b.s, i]));
    const vv = V.filter((v) => idx.has(v.a) && (v.t === 'abs' || (idx.has(v.b) && v.b !== v.a)) && isFinite(v.q));
    if (!vv.length) return { pi, mu: pi.slice(), Sb: S.map((r) => r.map((x) => x * (1 + tau))), used: [] };
    const P = vv.map((v) => { const r = new Array(n).fill(0); r[idx.get(v.a)] = 1; if (v.t === 'rel') r[idx.get(v.b)] = -1; return r; });
    const q = vv.map((v) => v.q / 100 - (v.t === 'abs' ? rf : 0));
    const tS = S.map((r) => r.map((x) => x * tau)), PtS = mul(P, tS), PtSPt = mul(PtS, T(P));
    const Om = PtSPt.map((r, i) => r.map((x, j) => (i === j ? Math.max(1e-10, (1 / Math.max(0.01, Math.min(0.999, vv[i].c / 100)) - 1) * x) : 0)));
    const K = inv(PtSPt.map((r, i) => r.map((x, j) => x + Om[i][j])));
    const gap = q.map((x, i) => x - mvec([P[i]], pi)[0]);
    const tSPt = T(PtS); // τΣPᵀ  (n×k)
    const adj = mvec(tSPt, mvec(K, gap));
    const mu = pi.map((x, i) => x + adj[i]);
    const corr = mul(mul(tSPt, K), PtS);
    const Sb = S.map((r, i) => r.map((x, j) => x + tS[i][j] - corr[i][j]));
    return { pi, mu, Sb, used: vv };
  }

  function mount(root) {
    const M = C(); if (!M) return; M.css();
    const { nf, pc, esc } = M;
    const S = { cur: 'USD', years: 3, tau: 0.05, delta: 2.5, cap: 0.4, D: null, err: '', busy: false, wm: null, aum: null };
    root.innerHTML = `<div class="mpt"><div><div class="bx"><h4>ETF sepeti (yalnız ETF)</h4><div class="chips" data-k="chips"></div>
      <div style="display:flex;gap:3px;margin-top:5px"><input data-k="add" placeholder="ETF ekle: SPY, TLT, GLDTR…" list="bl-dl-${root.id}" style="flex:1;text-transform:uppercase"></div><datalist id="bl-dl-${root.id}"></datalist>
      <div class="seg" style="margin-top:5px" data-k="pre"></div></div>
      <div class="bx"><h4>Görüşler</h4><div data-k="views"></div><div class="seg" style="margin-top:5px"><button data-k="vabs">+ Mutlak görüş</button><button data-k="vrel">+ Göreli görüş</button></div>
      <p class="note" style="margin:4px 0 0">Mutlak: “GLD yılda %8 getirir”. Göreli: “QQQ, SPY’den yılda %2 daha iyi”. Güven %100’e yaklaştıkça görüş tam uygulanır, %0’a yaklaştıkça piyasa dengesi kalır.</p></div>
      <div class="bx"><h4>Ayarlar</h4><div class="seg" data-k="tau"></div><div class="seg" style="margin-top:4px" data-k="del"></div><div class="seg" style="margin-top:4px" data-k="cap"></div><div class="seg" style="margin-top:4px" data-k="cur"></div><div class="seg" style="margin-top:4px" data-k="yrs"></div></div></div>
      <div><div class="kp" data-k="kp"></div>
      <div class="bx"><h4>Ağırlık değişimi · piyasa (AUM) → Black-Litterman</h4><div data-k="wch"></div></div>
      <div class="bx"><h4>Beklenen getiri değişimi · denge (π) → görüşlerle (μ_BL)</h4><div data-k="rch"></div></div>
      <div class="bx"><h4>Ayrıntı</h4><div class="tw"><table class="tb"><thead><tr><th>ETF</th><th>Ad</th><th class="r">AUM</th><th class="r">Piyasa ağırlığı</th><th class="r">Denge getirisi π</th><th class="r">Geçmiş ortalama</th><th class="r">BL getirisi</th><th class="r">Δ getiri</th><th class="r">BL ağırlığı (yalnız alım)</th><th class="r">Δ ağırlık</th><th class="r">Sınırsız BL ağırlığı</th><th class="r">Risk</th></tr></thead><tbody data-k="tbl"></tbody></table></div></div>
      <p class="note">Black-Litterman: Markowitz’in geçmiş ortalamalara aşırı duyarlılığını gidermek için başlangıç noktası olarak piyasanın kendi ağırlıklarından (burada ETF’lerin yönetilen varlıkları, AUM) geri çözülen denge getirilerini (π = δ·Σ·w) alır, sonra yatırımcının görüşlerini güven düzeyleriyle harmanlar. Görüş yoksa portföy piyasa ağırlıklarıdır; görüş eklendikçe ağırlıklar yalnız görüşlerin ilgilendirdiği yönde ve güvenle orantılı değişir. τ: denge tahminindeki belirsizlik; δ: risk iştahsızlığı (yüksek δ daha temkinli). Kovaryans: haftalık düzeltilmiş kapanışlar (Yahoo Finance), ×52, korelasyonlar %10 büzülür; TL ETF’ler USD/TRY ile çevrilir. Görüşler tarayıcınızda saklanır. Yatırım tavsiyesi değildir.</p></div></div>`;
    const q = (k) => root.querySelector('[data-k="' + k + '"]');
    const seg = (el, items, cur, fn) => { el.innerHTML = items.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join(''); el.onclick = (e) => { const b = e.target.closest('button'); if (b) fn(b.dataset.v); }; };
    const chips = () => { const b = basket(); q('chips').innerHTML = b.length ? b.map((x, i) => `<span class="chip"><b>${esc(x.s)}</b><i>${x.m === 'bist' ? 'BIST' : 'ABD'}</i><button data-i="${i}" title="Çıkar">✕</button></span>`).join('') + ' <button class="chip" data-clear="1" style="cursor:pointer">Temizle</button>' : '<span class="mu">Sepet boş.</span>'; };
    q('chips').onclick = (e) => { const x = e.target.closest('button'); if (!x) return; if (x.dataset.clear) sv(KEY, []); else { const b = basket(); b.splice(+x.dataset.i, 1); sv(KEY, b); } };
    seg(q('pre'), PRE.map(([l], i) => [i, l]), -1, (i) => sv(KEY, PRE[+i][1].map(([s, m]) => ({ s, m }))));
    const addSym = async (raw) => {
      const s = raw.trim().toUpperCase().replace(/\.IS$/, ''); if (!s) return;
      const E = await etfs(), r = (E.rows || []).find((x) => x.s === s);
      if (!r) { q('add').value = ''; q('add').placeholder = s + ' ETF listesinde yok'; return; }
      const b = basket(); if (!b.some((x) => x.s === s)) { b.push({ s, m: r.m === 'bist' ? 'bist' : 'etf' }); sv(KEY, b); } q('add').value = '';
    };
    q('add').addEventListener('keydown', (e) => { if (e.key === 'Enter') addSym(q('add').value); });
    q('add').addEventListener('focus', () => { const dl = root.querySelector('datalist'); if (dl.childElementCount) return; etfs().then((E) => { const f = document.createDocumentFragment(); (E.rows || []).forEach((r) => { const o = document.createElement('option'); o.value = r.s; o.label = (r.n || '').slice(0, 60); f.appendChild(o); }); dl.appendChild(f); }); });
    const vEdit = () => {
      const V = views(), syms = basket().map((x) => x.s), opt = (cur) => syms.map((s) => `<option${s === cur ? ' selected' : ''}>${esc(s)}</option>`).join('');
      q('views').innerHTML = V.length ? V.map((v, i) => `<div data-i="${i}" style="display:flex;flex-wrap:wrap;gap:3px;align-items:center;border-bottom:1px solid #1d1d1d;padding:3px 0">
        <select data-f="a">${opt(v.a)}</select>${v.t === 'rel' ? `<span class="mu">,</span><select data-f="b">${opt(v.b)}</select><span class="mu">’den yılda</span>` : '<span class="mu">yılda</span>'}
        <input data-f="q" type="number" step="0.5" value="${v.q}" style="width:58px"><span class="mu">%${v.t === 'rel' ? ' daha iyi' : ' getirir'}</span>
        <span class="mu" style="margin-left:4px">güven</span><input data-f="c" type="range" min="5" max="100" value="${v.c}" style="width:80px"><b data-f="cl">%${v.c}</b><button data-del="1" title="Sil" style="background:none;border:0;color:#888;cursor:pointer">✕</button></div>`).join('') : '<span class="mu">Görüş yok: sonuç piyasa (AUM) ağırlıklarıdır.</span>';
    };
    q('views').addEventListener('input', (e) => { const row = e.target.closest('[data-i]'); if (!row) return; const V = views(), v = V[+row.dataset.i], f = e.target.dataset.f; if (!f) return;
      v[f] = f === 'q' || f === 'c' ? +e.target.value : e.target.value; if (f === 'c') row.querySelector('[data-f=cl]').textContent = '%' + v.c; localStorage.setItem(VKEY, JSON.stringify(V)); clearTimeout(q('views').__t); q('views').__t = setTimeout(show, 120); });
    q('views').addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') show(); });
    q('views').addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (!d) return; const V = views(); V.splice(+d.closest('[data-i]').dataset.i, 1); localStorage.setItem(VKEY, JSON.stringify(V)); vEdit(); show(); });
    const addView = (t) => { const s = basket().map((x) => x.s); if (!s.length) return; const V = views(); V.push(t === 'rel' ? { t, a: s[0], b: s[1] || s[0], q: 2, c: 50 } : { t, a: s[0], q: 6, c: 50 }); localStorage.setItem(VKEY, JSON.stringify(V)); vEdit(); show(); };
    q('vabs').onclick = () => addView('abs'); q('vrel').onclick = () => addView('rel');
    const ctl = () => {
      seg(q('tau'), [[0.025, 'τ 0,025'], [0.05, 'τ 0,05'], [0.1, 'τ 0,10'], [0.25, 'τ 0,25']], S.tau, (v) => { S.tau = +v; show(); });
      seg(q('del'), [['imp', 'δ piyasadan (ERP / σ²)'], [1.5, 'δ 1,5 (cesur)'], [2.5, 'δ 2,5'], [3.5, 'δ 3,5'], [5, 'δ 5 (temkinli)']], S.delta, (v) => { S.delta = v === 'imp' ? v : +v; show(); });
      seg(q('cap'), [[1, 'Sınırsız'], [0.5, 'ETF başı ≤ %50'], [0.4, '≤ %40'], [0.25, '≤ %25']], S.cap, (v) => { S.cap = +v; show(); });
      seg(q('cur'), [['USD', 'USD bazında'], ['TRY', 'TL bazında']], S.cur, (v) => { S.cur = v; run(); });
      seg(q('yrs'), [[1, 'Geçmiş 1 yıl'], [2, '2 yıl'], [3, '3 yıl']], S.years, (v) => { S.years = +v; run(); });
    };
    const bars = (el, rows, keys, cols, labels, fmt) => {
      el.innerHTML = ''; const W = Math.max(420, el.clientWidth || 800), H = 230, m = { l: 46, r: 10, t: 18, b: 28 };
      const x0 = d3.scaleBand().domain(rows.map((r) => r.s)).range([m.l, W - m.r]).padding(0.25), x1 = d3.scaleBand().domain(keys).range([0, x0.bandwidth()]).padding(0.08);
      const ext = d3.extent(rows.flatMap((r) => keys.map((k) => r[k])).concat([0])), y = d3.scaleLinear().domain(ext).nice().range([H - m.b, m.t]);
      const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img');
      const ax = (g, a) => g.call(a).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
      ax(svg.append('g').attr('transform', `translate(0,${y(0)})`), d3.axisBottom(x0).tickSize(0)).selectAll('text').attr('dy', '1.2em');
      ax(svg.append('g').attr('transform', `translate(${m.l},0)`), d3.axisLeft(y).ticks(5).tickFormat(fmt));
      const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x0(r.s)},0)`);
      g.selectAll('rect').data((r) => keys.map((k, i) => ({ k, v: r[k], i, r }))).join('rect').attr('x', (d) => x1(d.k)).attr('width', x1.bandwidth()).attr('y', (d) => y(Math.max(0, d.v))).attr('height', (d) => Math.abs(y(d.v) - y(0))).attr('fill', (d) => cols[d.i])
        .append('title').text((d) => d.r.s + ' · ' + labels[d.i] + ': ' + fmt(d.v));
      labels.forEach((t, i) => { svg.append('rect').attr('x', m.l + 6 + i * 150).attr('y', 3).attr('width', 10).attr('height', 8).attr('fill', cols[i]); svg.append('text').attr('x', m.l + 20 + i * 150).attr('y', 11).attr('fill', '#aaa').attr('font-size', 10).text(t); });
    };
    function show() {
      ctl(); chips(); const kp = q('kp'), D = S.D;
      if (S.busy) { kp.innerHTML = '<div style="grid-column:1/-1">Hesaplanıyor…</div>'; return; }
      if (S.err || !D) { kp.innerHTML = '<div style="grid-column:1/-1">' + esc(S.err || 'En az 2 ETF ekleyin.') + '</div>'; ['wch', 'rch', 'tbl'].forEach((k) => { q(k).innerHTML = ''; }); return; }
      const n = D.mu.length, rf = M.rfOf(S.cur), wm = S.wm, V = views();
      // δ implied by the market: δ = (E[R_m] − r_f) / σ_m², with the mature-market equity risk premium (Damodaran) and the AUM portfolio's variance
      const vm = wm.reduce((a, x, i) => a + x * mvec(D.S, wm)[i], 0), dl = S.delta === 'imp' ? Math.max(0.5, Math.min(10, ERP / Math.max(1e-6, vm))) : S.delta;
      const R0 = bl(D, wm, V, S.tau, dl, rf), R = Object.assign({}, R0, { pi: R0.pi.map((x) => x + rf), mu: R0.mu.map((x) => x + rf) });
      const cap = Math.max(S.cap, 1 / n + 1e-6), wl = M.solve(R0.mu, R.Sb, 2 / dl, cap, wm.map((x) => Math.min(cap, x)));
      let wu = mvec(inv(R.Sb.map((r) => r.map((x) => x * dl))), R0.mu); const su = d3.sum(wu); wu = Math.abs(su) > 1e-9 ? wu.map((x) => x / su) : wu;
      const st = (mu, Sg, w) => { const r = M.dot(mu, w), v = Math.sqrt(Math.max(0, M.dot(w, M.mv(Sg, w)))); return { r, v, sh: v ? (r - rf) / v : null }; }; // mu: total returns
      const a = st(R.mu, R.Sb, wm), b = st(R.mu, R.Sb, wl), turn = d3.sum(wl.map((x, i) => Math.abs(x - wm[i]))) / 2;
      kp.innerHTML = [['Piyasa portföyü · beklenen getiri / risk', pc(a.r) + ' / ' + pc(a.v)], ['BL portföyü · beklenen getiri / risk', pc(b.r) + ' / ' + pc(b.v), b.r >= a.r ? 'up' : 'dn'], ['Sharpe · piyasa → BL', nf(a.sh, 2) + ' → ' + nf(b.sh, 2)], ['Ağırlık değişimi (devir)', pc(turn, 0)]]
        .map(([l, v, c]) => `<div><span>${l}</span><b class="${c || ''}">${v}</b></div>`).join('') +
        `<div style="grid-column:1/-1" class="mu">${R.used.length} görüş uygulandı${V.length > R.used.length ? ' (' + (V.length - R.used.length) + ' görüş sepette olmayan ETF içerdiği için atlandı)' : ''} · τ ${nf(S.tau, 3)} · δ ${nf(dl, 2)}${S.delta === "imp" ? " (piyasadan: ERP " + pc(ERP) + ")" : ""} · rf ${pc(rf)} · ${D.dates.length} hafta · ${S.cur}${D.miss.length ? ' · fiyat geçmişi olmayan: ' + esc(D.miss.join(', ')) : ''}${S.aum ? '' : ' · AUM bulunamadı, piyasa ağırlıkları eşit alındı'}</div>`;
      const rows = D.syms.map((x, i) => ({ s: x.s, wm: wm[i], wl: wl[i], pi: R.pi[i], mu: R.mu[i] }));
      bars(q('wch'), rows, ['wm', 'wl'], ['#5f6b7a', '#ffa028'], ['Piyasa (AUM) ağırlığı', 'Black-Litterman ağırlığı'], (v) => nf(v * 100, 0) + '%');
      bars(q('rch'), rows, ['pi', 'mu'], ['#5f6b7a', '#3cc8f0'], ['Denge getirisi π', 'Görüşlerle BL getirisi'], (v) => nf(v * 100, 1) + '%');
      const E = S.etfmap || new Map();
      q('tbl').innerHTML = D.syms.map((x, i) => { const e = E.get(x.s) || {}, dm = R.mu[i] - R.pi[i], dw = wl[i] - wm[i];
        return `<tr><td class="hi">${esc(x.s)}</td><td class="mu" style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.n || '')}</td><td class="r mu">${e.aum ? (e.aum >= 1e12 ? '$' + nf(e.aum / 1e12, 2) + ' tr' : e.aum >= 1e9 ? '$' + nf(e.aum / 1e9, 1) + ' mr' : '$' + nf(e.aum / 1e6, 0) + ' mn') : '—'}</td><td class="r">${pc(wm[i])}</td><td class="r">${pc(R.pi[i])}</td><td class="r mu">${pc(D.mu[i])}</td><td class="r hi">${pc(R.mu[i])}</td><td class="r ${dm > 1e-4 ? 'up' : dm < -1e-4 ? 'dn' : 'mu'}">${dm > 0 ? '+' : ''}${pc(dm, 2)}</td><td class="r">${pc(wl[i])}</td><td class="r ${dw > 5e-4 ? 'up' : dw < -5e-4 ? 'dn' : 'mu'}">${dw > 0 ? '+' : ''}${pc(dw)}</td><td class="r mu">${pc(wu[i])}</td><td class="r">${pc(Math.sqrt(D.S[i][i]))}</td></tr>`; }).join('');
    }
    let tok = 0;
    async function run() {
      const b = basket(), my = ++tok; vEdit();
      if (b.length < 2) { S.D = null; S.err = ''; show(); return; }
      S.busy = true; show();
      const [D, E] = await Promise.all([M.build(b, S.cur, S.years), etfs()]); if (my !== tok) return; S.busy = false;
      if (D.err) { S.err = D.err.replace('hissenin', 'ETF’nin'); S.D = null; show(); return; }
      S.etfmap = new Map((E.rows || []).map((r) => [r.s, r]));
      const aum = D.syms.map((x) => (S.etfmap.get(x.s) || {}).aum), has = aum.filter((v) => v > 0);
      S.aum = has.length > 0;
      const fill = has.length ? d3.median(has) : 1, w = aum.map((v) => (v > 0 ? v : fill)), sw = d3.sum(w);
      S.wm = w.map((x) => x / sw); S.err = ''; S.D = D; show();
    }
    document.addEventListener('bl-basket', () => { if (root.offsetParent !== null) run(); else root.__stale = 1; });
    root.__run = run; run();
  }
  window.BL = { add(s, m) { const b = basket(); if (!b.some((x) => x.s === s)) { b.push({ s, m: m === 'bist' ? 'bist' : 'etf' }); sv(KEY, b); } }, has: (s) => basket().some((x) => x.s === s) };
  const hosts = () => document.querySelectorAll('[data-bl]:not([data-bl-on])');
  const tick = () => { hosts().forEach((h) => { if (h.offsetParent !== null && window.MPTcore) { h.setAttribute('data-bl-on', '1'); mount(h); } });
    document.querySelectorAll('[data-bl-on]').forEach((h) => { if (h.__stale && h.offsetParent !== null) { h.__stale = 0; h.__run && h.__run(); } }); };
  document.addEventListener('click', () => setTimeout(tick, 60)); document.addEventListener('tt-run', tick); document.addEventListener('DOMContentLoaded', () => setTimeout(tick, 900));
})();
