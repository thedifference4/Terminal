// Equities › HMAP › US all: every US-listed common stock and ADR (NASDAQ, NYSE, NYSE American; market cap ≥ $50 mn,
// small and micro caps included). Data: data/usall.json on the `usall` branch (scripts/usall.py, TradingView scanner),
// refreshed every 15–20 minutes during the US session on trading days; the page re-reads it every 5 minutes while open.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const BN = (v) => !isN(v) ? '—' : v >= 1e12 ? '$' + N(v / 1e12, 2) + ' tr' : v >= 1e9 ? '$' + N(v / 1e9, 1) + ' mr' : '$' + N(v / 1e6, 0) + ' mn';
  const SRC = 'https://raw.githubusercontent.com/thedifference4/Terminal/usall/data/usall.json';
  const CAPS = [['', 'Hepsi'], ['mega', 'Mega (≥$200 mr)'], ['large', 'Büyük ($10–200 mr)'], ['mid', 'Orta ($2–10 mr)'], ['small', 'Küçük ($300 mn–2 mr)'], ['micro', 'Mikro ($50–300 mn)']];
  const COLM = [['d1', '1 gün', 4], ['w1', '1 hafta', 8], ['m1', '1 ay', 15], ['ytd', 'Yılbaşından', 40], ['y1', '1 yıl', 50], ['tr', 'Teknik derece', 0.6]];
  const st = { d: null, err: '', t: 0, cap: '', sec: '', q: '', color: 'd1', sort: 'mc', dir: -1, page: 0 };
  const COLOR = (s) => !isN(s) ? '#2a2a2a' : s > 0.6 ? '#0f8a3c' : s >= 0.3 ? '#16723a' : s >= 0.1 ? '#22543a' : s > -0.1 ? '#3a3a3a' : s > -0.3 ? '#5c2a2a' : s > -0.6 ? '#8a2626' : '#c42020';
  const visible = () => { const h = document.querySelector('#equity [data-uni="USA"]'); return h && !h.hidden && !h.closest('.fsub').hidden && !document.getElementById('equity').hidden; };
  function load(force) {
    if (!force && st.d && Date.now() - st.t < 5 * 60e3) return;
    st.t = Date.now();
    fetch(SRC + '?t=' + Math.floor(Date.now() / 300e3), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((j) => { st.d = j; st.err = ''; redraw(); (window.USALLwait || []).splice(0).forEach((f) => f(j)); document.dispatchEvent(new CustomEvent('usall-data')); }).catch((e) => { st.err = String(e.message || e); redraw(); });
  }
  setInterval(() => { if (visible() || (window.FAuni && window.FAuni() === 'usall')) load(true); }, 5 * 60e3);
  window.USALLget = (cb) => { if (st.d) { cb(st.d); load(); return; } (window.USALLwait = window.USALLwait || []).push(cb); load(); };
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-uni-btn="USA"]')) setTimeout(() => { load(); redraw(); }, 50); });
  const redraw = () => ['ua-k', 'ua-ctl', 'ua-map', 'ua-head', 'ua-tbl', 'ua-sec'].forEach((n) => window.TTredraw && window.TTredraw(n));
  const all = () => (st.d && st.d.rows) || [];
  const view = () => all().filter((r) => (!st.cap || r.cap === st.cap) && (!st.sec || r.sec === st.sec) && (!st.q || (r.s + ' ' + (r.n || '')).toUpperCase().includes(st.q.toUpperCase())));
  const btn = (el, t, on, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(!!on)); b.onclick = fn; el.appendChild(b); return b; };
  const lab = (el, t) => { const s = document.createElement('span'); s.className = 'mu'; s.style.margin = '0 4px 0 8px'; s.textContent = t; el.appendChild(s); };
  const med = (a) => { const v = a.filter(isN).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };

  dash.draw('ua-k', (el) => {
    if (visible()) load();
    const R = view(), set = (k, v, c) => { const x = el.querySelector('[data-k="' + k + '"]'); if (x) { x.textContent = v; if (c != null) x.className = 'v ' + c; } };
    if (!st.d) { set('n', st.err ? 'yok' : '…'); set('nc', st.err ? 'usall verisi yüklenemedi (' + st.err + ')' : 'yükleniyor'); return; }
    const up = R.filter((r) => r.d1 > 0).length, dn = R.filter((r) => r.d1 < 0).length;
    set('n', N(R.length, 0)); set('nc', 'hisse · güncelleme ' + String(st.d.asof || '').slice(5).replace(/^(\d\d)-(\d\d)/, '$2.$1') + ' İstanbul');
    set('ad', up + ' / ' + dn, up >= dn ? 'up' : 'dn'); set('adc', 'yükselen / düşen · bugün');
    const m1 = med(R.map((r) => r.d1)); set('md', PC(m1, 2), m1 >= 0 ? 'up' : 'dn'); set('mdc', 'medyan günlük değişim');
    const sm = med(all().filter((r) => r.cap === 'small' || r.cap === 'micro').map((r) => r.d1)), lg = med(all().filter((r) => r.cap === 'mega' || r.cap === 'large').map((r) => r.d1));
    set('sl', PC(isN(sm) && isN(lg) ? sm - lg : null, 2), isN(sm) && isN(lg) ? (sm >= lg ? 'up' : 'dn') : ''); set('slc', 'küçük − büyük şirket medyanı · bugün (' + PC(sm, 2) + ' / ' + PC(lg, 2) + ')');
  });
  dash.draw('ua-ctl', (el) => {
    el.replaceChildren(); lab(el, 'Büyüklük:'); CAPS.forEach(([k, t]) => btn(el, t, st.cap === k, () => { st.cap = k; st.page = 0; redraw(); }));
    lab(el, 'Sektör:'); const s = document.createElement('select'); s.innerHTML = '<option value="">Hepsi</option>' + Array.from(new Set(all().map((r) => r.sec).filter(Boolean))).sort().map((x) => '<option' + (x === st.sec ? ' selected' : '') + '>' + x + '</option>').join(''); s.onchange = () => { st.sec = s.value; st.page = 0; redraw(); }; el.appendChild(s);
    lab(el, 'Ara:'); const q = Object.assign(document.createElement('input'), { type: 'text', value: st.q, placeholder: 'kod / ad' }); q.style.width = '110px'; q.oninput = () => { st.q = q.value; st.page = 0; clearTimeout(q.__t); q.__t = setTimeout(() => ['ua-k', 'ua-map', 'ua-tbl', 'ua-sec'].forEach((n) => window.TTredraw(n)), 250); }; el.appendChild(q);
    lab(el, 'Renk:'); COLM.forEach(([k, t]) => btn(el, t, st.color === k, () => { st.color = k; ['ua-ctl', 'ua-map', 'ua-sec'].forEach((n) => window.TTredraw(n)); }));
  });
  dash.draw('ua-map', (el) => {
    el.replaceChildren(); const R = view().filter((r) => isN(r.mc)).sort((a, b) => b.mc - a.mc).slice(0, 500);
    if (!R.length) { el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: st.err ? 'Veri yok: ' + st.err : 'Yükleniyor…' })); return; }
    const sc = (COLM.find((c) => c[0] === st.color) || COLM[0])[2];
    const W = Math.max(600, el.clientWidth || 1200), H = Math.round(Math.max(460, Math.min(700, W * 0.48)));
    const root = d3.hierarchy({ children: Array.from(d3.group(R, (r) => r.sec || 'Other'), ([k, v]) => ({ name: k, children: v })) }).sum((d) => d.mc || 0).sort((a, b) => b.value - a.value);
    d3.treemap().size([W, H]).paddingTop(13).paddingInner(1).round(true)(root);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'ABD hisseleri sektör haritası');
    svg.selectAll('g.s').data(root.children).join('g').each(function (s) { const g = d3.select(this); g.append('rect').attr('x', s.x0).attr('y', s.y0).attr('width', s.x1 - s.x0).attr('height', s.y1 - s.y0).attr('fill', '#0d0d0d').attr('stroke', '#333');
      if (s.x1 - s.x0 > 40) g.append('text').attr('x', s.x0 + 3).attr('y', s.y0 + 10).attr('fill', '#ffa028').attr('font-size', 9.5).text(s.data.name.slice(0, Math.floor((s.x1 - s.x0) / 6))); });
    const lf = svg.selectAll('g.l').data(root.leaves()).join('g').attr('transform', (d) => `translate(${d.x0},${d.y0})`).style('cursor', 'pointer');
    lf.append('rect').attr('width', (d) => Math.max(0, d.x1 - d.x0)).attr('height', (d) => Math.max(0, d.y1 - d.y0)).attr('fill', (d) => { const v = d.data[st.color]; return COLOR(isN(v) ? Math.max(-1, Math.min(1, v / sc)) : null); });
    lf.append('title').text((d) => `${d.data.s} · ${d.data.n || ''}\n${d.data.sec || ''} · ${d.data.ind || ''}\n${BN(d.data.mc)} · $${N(d.data.px, 2)} · 1G ${PC(d.data.d1)} · 1A ${PC(d.data.m1)} · YB ${PC(d.data.ytd)}\nTıkla: Markowitz sepetine ekle`);
    lf.filter((d) => d.x1 - d.x0 > 30 && d.y1 - d.y0 > 16).append('text').attr('x', (d) => (d.x1 - d.x0) / 2).attr('y', (d) => (d.y1 - d.y0) / 2 + 3).attr('text-anchor', 'middle').attr('fill', '#fff').attr('font-weight', 700)
      .attr('font-size', (d) => Math.max(8.5, Math.min(18, (d.x1 - d.x0) / 5))).text((d) => d.data.s);
    lf.on('click', (e, d) => { if (window.STcard && window.STcard(d.data.s, 'us')) return; if (window.MPT) { window.MPT.add(d.data.s, 'us'); flash(d.data.s); } });
  });
  function flash(s) { const n = document.querySelector('[data-k="nc"]'); if (n) n.textContent = s + ' Markowitz sepetine eklendi'; }
  const COLS = [['add', ''], ['s', 'Kod'], ['n', 'Şirket'], ['sec', 'Sektör'], ['cap', 'Büyüklük'], ['mc', 'Piy. değ.', 'r'], ['px', 'Fiyat', 'r'], ['d1', '1G', 'r'], ['w1', '1H', 'r'], ['m1', '1A', 'r'], ['ytd', 'YB', 'r'], ['y1', '1Y', 'r'],
    ['rv', 'Hacim×', 'r'], ['rsi', 'RSI', 'r'], ['tr', 'Teknik', 'r'], ['pe', 'F/K', 'r'], ['pb', 'PD/DD', 'r'], ['dy', 'Temettü', 'r'], ['bt', 'Beta', 'r']];
  dash.draw('ua-head', (tr) => {
    tr.replaceChildren(); COLS.forEach(([k, t, c]) => { const th = document.createElement('th'); th.textContent = t + (st.sort === k ? (st.dir < 0 ? ' ▼' : ' ▲') : ''); if (c) th.className = c; if (k !== 'add') { th.style.cursor = 'pointer'; th.onclick = () => { if (st.sort === k) st.dir = -st.dir; else { st.sort = k; st.dir = ['s', 'n', 'sec', 'cap'].includes(k) ? 1 : -1; } st.page = 0; redraw(); }; } tr.appendChild(th); });
  });
  const PAGE = 200;
  dash.draw('ua-tbl', (tb) => {
    tb.replaceChildren(); const k = st.sort;
    const R = view().sort((a, b) => { const A = a[k], B = b[k]; if (typeof A === 'string' || typeof B === 'string') return String(A || '').localeCompare(String(B || '')) * st.dir; if (!isN(A)) return 1; if (!isN(B)) return -1; return (A - B) * st.dir; });
    const pg = R.slice(st.page * PAGE, (st.page + 1) * PAGE);
    pg.forEach((r) => {
      const tr = tb.insertRow();
      COLS.forEach(([c]) => {
        const td = tr.insertCell(); const v = r[c];
        if (c === 'add') { const on = window.MPT && window.MPT.has(r.s, 'us'); td.innerHTML = `<button type="button" title="Markowitz sepetine ekle" style="font:inherit;background:none;border:1px solid #333;color:${on ? '#2ee66b' : '#ffa028'};cursor:pointer;padding:0 5px">${on ? '✓' : '+'}</button>`; td.firstChild.onclick = () => { window.MPT && window.MPT.add(r.s, 'us'); td.firstChild.textContent = '✓'; td.firstChild.style.color = '#2ee66b'; }; return; }
        if (c === 's') { td.textContent = r.s; td.className = 'hi'; td.title = 'TradingView’da aç'; td.style.cursor = 'pointer'; td.onclick = () => { if (!(window.STcard && window.STcard(r.s, 'us'))) window.open('https://www.tradingview.com/symbols/' + (r.x || 'NASDAQ') + '-' + r.s.replace('.', '_') + '/', '_blank', 'noopener'); }; return; }
        if (c === 'n') { td.textContent = String(r.n || '').slice(0, 30); td.className = 'mu'; return; }
        if (c === 'sec') { td.textContent = String(r.sec || '').slice(0, 22); td.className = 'mu'; return; }
        if (c === 'cap') { td.textContent = { mega: 'mega', large: 'büyük', mid: 'orta', small: 'küçük', micro: 'mikro' }[r.cap] || ''; td.className = 'mu'; return; }
        td.className = 'r';
        if (c === 'mc') td.textContent = BN(v);
        else if (c === 'px') td.textContent = N(v, 2);
        else if (['d1', 'w1', 'm1', 'ytd', 'y1'].includes(c)) { td.textContent = PC(v); td.classList.add(v > 0 ? 'up' : v < 0 ? 'dn' : 'mu'); }
        else if (c === 'rv') { td.textContent = isN(v) ? N(v, 1) + '×' : '—'; if (v >= 2) td.classList.add('yl'); }
        else if (c === 'rsi') { td.textContent = N(v, 0); if (v >= 70) td.classList.add('dn'); else if (v <= 30) td.classList.add('up'); }
        else if (c === 'tr') { td.textContent = isN(v) ? (v > 0 ? '+' : '') + N(v, 2) : '—'; td.style.background = isN(v) ? COLOR(v) : ''; }
        else if (c === 'dy') td.textContent = isN(v) ? N(v, 2) + '%' : '—';
        else td.textContent = N(v, c === 'bt' || c === 'pb' ? 2 : 1);
      });
    });
    const pgn = document.querySelector('[data-draw="ua-pg"]');
    if (pgn) { pgn.replaceChildren(); const tot = Math.ceil(R.length / PAGE); lab(pgn, R.length + ' hisse · sayfa ' + (st.page + 1) + ' / ' + Math.max(1, tot));
      btn(pgn, '‹ önceki', false, () => { if (st.page > 0) { st.page--; window.TTredraw('ua-tbl'); } }); btn(pgn, 'sonraki ›', false, () => { if (st.page < tot - 1) { st.page++; window.TTredraw('ua-tbl'); } }); }
  });
  dash.draw('ua-sec', (tb) => {
    tb.replaceChildren(); const R = view();
    Array.from(d3.group(R, (r) => r.sec || 'Other'), ([s, v]) => { const mc = d3.sum(v, (r) => r.mc || 0); const w = (k) => d3.sum(v.filter((r) => isN(r[k])), (r) => r.mc * r[k]) / (d3.sum(v.filter((r) => isN(r[k])), (r) => r.mc) || 1);
      return { s, n: v.length, mc, d1: w('d1'), m1: w('m1'), ytd: w('ytd'), md: med(v.map((r) => r.d1)), up: v.filter((r) => r.d1 > 0).length }; })
      .sort((a, b) => b.mc - a.mc).forEach((r) => { const tr = tb.insertRow(); const c = (t, cl) => { const td = tr.insertCell(); td.textContent = t; if (cl) td.className = cl; };
        c(r.s); c(N(r.n, 0), 'r mu'); c(BN(r.mc), 'r'); [r.d1, r.m1, r.ytd].forEach((v) => c(PC(v, 2), 'r ' + (v > 0 ? 'up' : v < 0 ? 'dn' : ''))); c(PC(r.md, 2), 'r ' + (r.md > 0 ? 'up' : r.md < 0 ? 'dn' : '')); c(N(r.up / r.n * 100, 0) + '%', 'r'); });
  });
})();
