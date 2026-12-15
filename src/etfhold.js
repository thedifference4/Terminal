// ETF holdings: what each ETF holds and which ETFs hold a given stock. Data: data/dcf/etfv.json (scripts/etfval.py, Yahoo
// Finance fund modules: the 10 largest holdings with weights, sector and asset mix) for every US-listed ETF of the universe.
// Mounted in Equities › HMAP › ETF holdings ([data-etfh] hosts); window.ETFH.holders(sym) feeds the stock cards and
// A · ANALYSIS › VCR. Live 1-day moves of the holdings come from the all-US snapshot (usall.js) when it is loaded.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const LOC = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BN = (v) => !isN(v) ? '—' : v >= 1e12 ? '$' + nf(v / 1e12, 2) + ' tr' : v >= 1e9 ? '$' + nf(v / 1e9, 1) + ' mr' : '$' + nf(v / 1e6, 0) + ' mn';
  const key = (s) => String(s || '').toUpperCase().replace('-', '.').replace(/\.IS$/, '');
  let P = null, D = null, INV = null;
  const load = () => P || (P = fetch('data/dcf/etfv.json?v=' + new Date().toISOString().slice(0, 13), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((j) => { D = j; INV = new Map(); Object.entries(j.rows || {}).forEach(([e, x]) => (x.top || []).forEach(([s, n, w]) => { if (!s || !isN(w)) return; const k = key(s); if (!INV.has(k)) INV.set(k, []); INV.get(k).push({ e, w, n, aum: x.aum || x.aum_tv }); })); return j; })
    .catch((e) => { P = null; throw e; }));
  const aum = (x) => x.aum || x.aum_tv;
  // ETFs holding sym (top-10 positions), by dollar exposure
  const holders = (sym) => (INV && INV.get(key(sym)) || []).map((h) => Object.assign({ usd: isN(h.aum) ? h.aum * h.w : null, name: (D.rows[h.e] || {}).n }, h)).sort((a, b) => (b.usd || 0) - (a.usd || 0) || b.w - a.w);
  let LIVE = null; // symbol -> {d1, sec, n} from the all-US snapshot
  const live = () => { if (LIVE || !window.USALLget) return; window.USALLget((j) => { LIVE = new Map((j.rows || []).map((r) => [r.s, r])); document.querySelectorAll('[data-etfh-on]').forEach((h) => h.__draw && h.__draw()); }); };
  const COL = (v) => !isN(v) ? '#2a2a2a' : v > 3 ? '#0f8a3c' : v > 1 ? '#16723a' : v > 0.2 ? '#22543a' : v > -0.2 ? '#3a3a3a' : v > -1 ? '#5c2a2a' : v > -3 ? '#8a2626' : '#c42020';
  const CLS = [['', 'Hepsi'], ['Hisse', 'Hisse'], ['Sabit getiri', 'Tahvil'], ['Emtia', 'Emtia'], ['Kripto & döviz', 'Kripto & döviz'], ['Alternatif', 'Alternatif'], ['Çok varlıklı', 'Çok varlıklı']];
  const CSS = `.eh{display:grid;grid-template-columns:300px 1fr;gap:4px;align-items:start}@media(max-width:1000px){.eh{grid-template-columns:1fr}}
.eh .bx{border:1px solid var(--ln);background:#0b0b0b;padding:6px 8px;margin-bottom:4px}.eh h4{margin:0 0 4px;font-size:10px;color:var(--am);letter-spacing:.06em;text-transform:uppercase}
.eh input{font:inherit;font-size:11px;background:#000;color:var(--yl);border:1px solid #3a3a3a;padding:3px 5px;width:100%;box-sizing:border-box}
.eh .seg{display:flex;flex-wrap:wrap;gap:2px;margin:4px 0}.eh .seg button{font:inherit;font-size:10.5px;background:#141414;color:var(--mu);border:1px solid #2a2a2a;padding:3px 7px;cursor:pointer}.eh .seg button[aria-pressed=true]{background:var(--am);color:#000;border-color:var(--am)}
.eh .ls{max-height:520px;overflow:auto;border-top:1px solid #222;margin-top:4px}.eh .ls div{display:grid;grid-template-columns:58px 1fr 64px;gap:4px;padding:2px 3px;cursor:pointer;font-size:11px;border-bottom:1px solid #161616}
.eh .ls div:hover,.eh .ls div.on{background:#1d1505}.eh .ls b{color:var(--am)}.eh .ls span{color:var(--mu);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.eh .ls i{font-style:normal;text-align:right;color:var(--mu)}
.eh .hd{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;margin-bottom:4px}.eh .hd .t{font-size:15px;color:var(--am);font-weight:700}.eh .hd .s{color:var(--mu);font-size:11px}
.eh .tm text{pointer-events:none}.eh tr[data-x]{cursor:pointer}.eh tr[data-x]:hover{background:#1d1505}`;

  function mount(root) {
    if (!document.getElementById('eh-css')) { const s = document.createElement('style'); s.id = 'eh-css'; s.textContent = CSS; document.head.appendChild(s); }
    const S = { mode: 'etf', cls: 'Hisse', q: '', sel: 'SPY', stock: 'NVDA', sq: '' };
    root.innerHTML = `<div class="eh"><div><div class="bx"><div class="seg" data-k="mode"></div><div data-k="left"></div></div></div><div data-k="right"><p class="note">Yükleniyor…</p></div></div>`;
    const q = (k) => root.querySelector('[data-k="' + k + '"]');
    const seg = (el, items, cur, fn) => { el.innerHTML = items.map(([v, l]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join(''); el.onclick = (e) => { const b = e.target.closest('button'); if (b) fn(b.dataset.v); }; };
    const fold = (x) => String(x || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
    function left() {
      seg(q('mode'), [['etf', 'ETF ne tutuyor?'], ['stock', 'Hisseyi hangi ETF tutuyor?']], S.mode, (v) => { S.mode = v; left(); right(); });
      const L = q('left');
      if (S.mode === 'etf') {
        const f = fold(S.q), list = Object.entries(D.rows).filter(([s, x]) => (x.top || []).length && (!S.cls || x.cls === S.cls) && (!f || fold(s).includes(f) || fold(x.n).includes(f) || fold(x.cat).includes(f) || fold(x.fam || x.iss).includes(f))).sort((a, b) => (aum(b[1]) || 0) - (aum(a[1]) || 0));
        L.innerHTML = `<div class="seg" data-k="cls"></div><input data-k="q" placeholder="ETF ara: kod / ad / kategori / ihraççı" value="${esc(S.q)}">
          <div class="ls">${list.slice(0, 500).map(([s, x]) => `<div data-e="${s}"${s === S.sel ? ' class="on"' : ''} title="${esc(x.n)}"><b>${s}</b><span>${esc(x.n)}</span><i>${BN(aum(x))}</i></div>`).join('') || '<p class="note">Eşleşen ETF yok.</p>'}</div>
          <p class="note" style="margin-top:4px">${list.length} ETF (varlık listesi olanlar) · büyüklüğe göre</p>`;
        seg(q('cls'), CLS, S.cls, (v) => { S.cls = v; left(); });
        L.querySelectorAll('[data-e]').forEach((r) => { r.onclick = () => { S.sel = r.dataset.e; left(); right(); }; });
      } else {
        const top = Array.from(INV.entries()).map(([k, a]) => [k, a.length, d3.sum(a, (h) => (isN(h.aum) ? h.aum * h.w : 0))]).sort((a, b) => b[2] - a[2]);
        const f = fold(S.sq), list = f ? top.filter(([k]) => fold(k).includes(f) || fold((INV.get(k)[0] || {}).n).includes(f)) : top;
        L.innerHTML = `<input data-k="q" placeholder="Hisse ara: NVDA, AAPL, Apple…" value="${esc(S.sq)}">
          <div class="ls">${list.slice(0, 500).map(([k, n, usd]) => `<div data-s="${esc(k)}"${k === S.stock ? ' class="on"' : ''} title="${esc((INV.get(k)[0] || {}).n)}"><b>${esc(k)}</b><span>${n} ETF · ${esc((INV.get(k)[0] || {}).n || '')}</span><i>${BN(usd)}</i></div>`).join('')}</div>
          <p class="note" style="margin-top:4px">Sağ sütun: ETF’lerin bu hisseye ayırdığı tahmini tutar (ağırlık × ETF büyüklüğü).</p>`;
        L.querySelectorAll('[data-s]').forEach((r) => { r.onclick = () => { S.stock = r.dataset.s; left(); right(); }; });
      }
      const qi = q('q'); qi.oninput = () => { if (S.mode === 'etf') S.q = qi.value; else S.sq = qi.value; const p = qi.selectionStart; left(); const n = q('q'); n.focus(); n.setSelectionRange(p, p); };
      qi.onkeydown = (e) => { if (e.key === 'Enter' && S.mode === 'stock' && qi.value.trim()) { S.stock = key(qi.value.trim()); right(); } };
    }
    function treemap(el, items) {
      el.innerHTML = ''; const W = Math.max(420, el.clientWidth || 800), H = 300;
      const root2 = d3.hierarchy({ children: items }).sum((d) => Math.max(0, d.w)); d3.treemap().size([W, H]).paddingInner(2)(root2);
      const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('class', 'tm').attr('role', 'img').attr('aria-label', 'ETF içeriği');
      const g = svg.selectAll('g').data(root2.leaves()).join('g').attr('transform', (d) => `translate(${d.x0},${d.y0})`).style('cursor', (d) => d.data.other ? 'default' : 'pointer');
      g.append('rect').attr('width', (d) => d.x1 - d.x0).attr('height', (d) => d.y1 - d.y0).attr('fill', (d) => d.data.other ? '#1c1c1c' : COL(d.data.d1)).attr('stroke', '#000');
      g.append('title').text((d) => d.data.s + ' · ' + d.data.n + ' · ağırlık %' + nf(d.data.w * 100, 2) + (isN(d.data.d1) ? ' · 1G ' + nf(d.data.d1, 2) + '%' : ''));
      g.append('text').attr('x', 5).attr('y', 15).attr('fill', '#fff').attr('font-size', (d) => Math.max(9, Math.min(16, (d.x1 - d.x0) / 6))).attr('font-weight', 700).text((d) => (d.x1 - d.x0 > 34 && d.y1 - d.y0 > 18 ? d.data.s : ''));
      g.append('text').attr('x', 5).attr('y', 30).attr('fill', '#ddd').attr('font-size', 10).text((d) => (d.x1 - d.x0 > 50 && d.y1 - d.y0 > 34 ? '%' + nf(d.data.w * 100, 1) + (isN(d.data.d1) ? '  ' + (d.data.d1 > 0 ? '+' : '') + nf(d.data.d1, 1) + '%' : '') : ''));
      g.on('click', (e, d) => { if (!d.data.other) { S.mode = 'stock'; S.stock = key(d.data.s); left(); right(); } });
    }
    function right() {
      const R = q('right');
      if (S.mode === 'etf') {
        const x = D.rows[S.sel]; if (!x) { R.innerHTML = '<p class="note">ETF seçin.</p>'; return; }
        const top = (x.top || []).filter((h) => isN(h[2])), tw = d3.sum(top, (h) => h[2]);
        const items = top.map(([s, n, w]) => { const lv = LIVE && LIVE.get(key(s)); return { s, n, w, d1: lv ? lv.d1 : null, sec: lv ? lv.sec : '' }; });
        if (tw < 0.999) items.push({ s: 'Diğer', n: 'listelenmeyen varlıklar', w: 1 - tw, other: 1 });
        const wd1 = items.filter((i) => !i.other && isN(i.d1)), cd = wd1.length ? d3.sum(wd1, (i) => i.w * i.d1) / d3.sum(wd1, (i) => i.w) : null;
        R.innerHTML = `<div class="bx"><div class="hd"><span class="t">${esc(S.sel)}</span><span>${esc(x.n || '')}</span><span class="s">${esc(x.cat || x.cls || '')} · ${esc(x.fam || x.iss || '')} · ${BN(aum(x))} · gider %${nf(isN(x.er) ? x.er * 100 : x.er_tv, 2)}</span>
          <span class="s" style="margin-left:auto">ilk 10 varlık portföyün %${nf(tw * 100, 1)}’i${isN(cd) ? ' · bugün ilk 10’un ağırlıklı hareketi ' + (cd > 0 ? '+' : '') + nf(cd, 2) + '%' : ''}</span></div>
          <div data-k="tm"></div></div>
          <div class="bx"><h4>Varlıklar</h4><div class="tw"><table class="tb"><thead><tr><th>Kod</th><th>Ad</th><th class="r">Ağırlık</th><th></th><th class="r">Tutar (tahmini)</th><th class="r">1G</th><th>Sektör</th><th class="r">Bu hisseyi tutan ETF</th></tr></thead><tbody>${items.filter((i) => !i.other).map((i) => `<tr data-x="${esc(key(i.s))}"><td class="hi">${esc(i.s)}</td><td class="mu">${esc(i.n)}</td><td class="r">%${nf(i.w * 100, 2)}</td><td><span style="display:inline-block;height:8px;background:var(--am);width:${Math.round(i.w / (top[0] ? top[0][2] : 1) * 90)}px"></span></td><td class="r">${BN(isN(aum(x)) ? aum(x) * i.w : null)}</td><td class="r ${isN(i.d1) ? (i.d1 > 0 ? 'up' : i.d1 < 0 ? 'dn' : '') : ''}">${isN(i.d1) ? (i.d1 > 0 ? '+' : '') + nf(i.d1, 2) + '%' : '—'}</td><td class="mu">${esc(i.sec || '')}</td><td class="r mu">${(INV.get(key(i.s)) || []).length}</td></tr>`).join('')}</tbody></table></div></div>
          <div class="g w2"><div class="bx"><h4>Sektör dağılımı</h4>${bars(x.sec, SECN)}</div><div class="bx"><h4>Varlık dağılımı</h4>${bars(x.pos, SECN, 1)}</div></div>
          <p class="note">Kaynak: Yahoo Finance fon verileri (en büyük 10 varlık ve ağırlıkları; tam liste ihraççıların sitelerinde). Tutar = ağırlık × ETF’in yönetilen varlığı (yaklaşık). 1G renkleri ABD seansında canlı hisse verisinden. Bir hisseye tıklayınca o hisseyi tutan ETF’ler açılır. Haftada bir güncellenir.</p>`;
        treemap(q('tm'), items);
        R.querySelectorAll('tr[data-x]').forEach((r) => { r.onclick = () => { S.mode = 'stock'; S.stock = r.dataset.x; left(); right(); }; });
      } else {
        const H = holders(S.stock), lv = LIVE && LIVE.get(S.stock), tot = d3.sum(H, (h) => h.usd || 0);
        R.innerHTML = `<div class="bx"><div class="hd"><span class="t">${esc(S.stock)}</span><span>${esc((H[0] || {}).n || (lv && lv.n) || '')}</span><span class="s">${H.length} ETF’in en büyük 10 varlığı arasında · ETF’lerdeki tahmini toplam tutar ${BN(tot)}${lv && isN(lv.mc) ? ' · piyasa değerinin %' + nf(tot / lv.mc * 100, 1) + '’i' : ''}</span>
          ${window.STcard ? `<span class="s" style="margin-left:auto"><a href="#" data-card="1">hisse kartı →</a></span>` : ''}</div>
          ${H.length ? '' : '<p class="note">Bu hisse hiçbir ETF’in ilk 10 varlığı arasında değil (ya da kod farklı yazılıyor).</p>'}
          <div class="tw"><table class="tb"><thead><tr><th>ETF</th><th>Ad</th><th class="r">Ağırlık</th><th></th><th class="r">ETF büyüklüğü</th><th class="r">Bu hisseye tutar</th><th>Sınıf</th></tr></thead><tbody>${H.map((h) => { const x = D.rows[h.e] || {}; return `<tr data-x="${esc(h.e)}"><td class="hi">${esc(h.e)}</td><td class="mu">${esc(x.n || '')}</td><td class="r">%${nf(h.w * 100, 2)}</td><td><span style="display:inline-block;height:8px;background:var(--am);width:${Math.round(Math.min(1, h.w / 0.25) * 90)}px"></span></td><td class="r">${BN(h.aum)}</td><td class="r">${BN(h.usd)}</td><td class="mu">${esc(x.cls || '')}</td></tr>`; }).join('')}</tbody></table></div></div>
          <p class="note">Yalnız ETF’lerin en büyük 10 varlığına bakılır (Yahoo Finance); hisse bir ETF’te daha küçük ağırlıkla bulunuyorsa burada görünmez. Satıra tıklayınca ETF’in içeriği açılır.</p>`;
        R.querySelectorAll('tr[data-x]').forEach((r) => { r.onclick = () => { S.mode = 'etf'; S.sel = r.dataset.x; S.cls = ''; left(); right(); }; });
        const c = R.querySelector('[data-card]'); if (c) c.onclick = (e) => { e.preventDefault(); window.STcard(S.stock, 'us'); };
      }
    }
    const draw = () => { left(); right(); };
    root.__draw = draw;
    load().then(() => { live(); draw(); }).catch((e) => { q('right').innerHTML = '<p class="note">ETF verisi yok (' + esc(e.message) + ').</p>'; });
  }
  const SECN = { realestate: 'Gayrimenkul', consumer_cyclical: 'Döngüsel tüketim', basic_materials: 'Temel malzeme', consumer_defensive: 'Defansif tüketim', technology: 'Teknoloji', communication_services: 'İletişim', financial_services: 'Finans', utilities: 'Kamu hizmetleri', industrials: 'Sanayi', energy: 'Enerji', healthcare: 'Sağlık', stock: 'Hisse', bond: 'Tahvil', cash: 'Nakit', other: 'Diğer', preferred: 'İmtiyazlı', convertible: 'Dönüştürülebilir' };
  function bars(o, names, scale) { const e = Object.entries(o || {}).filter(([, v]) => isN(v) && v > 0.0005).sort((a, b) => b[1] - a[1]); if (!e.length) return '<p class="note">Veri yok.</p>'; const mx = scale || d3.max(e, (x) => x[1]);
    return '<table class="tb">' + e.map(([k, v]) => `<tr><td>${esc(names[k] || k)}</td><td style="width:55%"><span style="display:inline-block;height:9px;background:var(--am);width:${Math.round(v / mx * 100)}%"></span></td><td class="r">%${nf(v * 100, 1)}</td></tr>`).join('') + '</table>'; }
  window.ETFH = { load, holders: (s) => (INV ? holders(s) : []), ready: () => !!INV };
  const hosts = () => document.querySelectorAll('[data-etfh]:not([data-etfh-on])');
  const tick = () => hosts().forEach((h) => { if (h.offsetParent !== null) { h.setAttribute('data-etfh-on', '1'); mount(h); } });
  document.addEventListener('click', () => setTimeout(tick, 60)); document.addEventListener('tt-run', tick); document.addEventListener('DOMContentLoaded', () => setTimeout(tick, 900));
})();
