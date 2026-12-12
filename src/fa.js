// H · ISI HARİTASI › TEMEL: fundamental score (data/fa_bist.txt, data/fa_ndx.txt from scripts/fundamentals.py)
// joined with the unchanged technical rating of data/heat_bist / heat_bistx / heat_ndx, mixed 50/50.
// Fundamental 0–100 → −1…+1 as (f − 50) / 50; combined = 0.5 × technical + 0.5 × fundamental.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['fa_bist', 'fa_ndx', 'fa_sec_bist', 'fa_sec_ndx'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const S = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 2) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const LABEL = (s) => !isN(s) ? '—' : s > 0.5 ? 'Strong positive' : s >= 0.1 ? 'Positive' : s <= -0.5 ? 'Strong negative' : s <= -0.1 ? 'Negative' : 'Neutral';
  const COLOR = (s) => !isN(s) ? '#2a2a2a' : s > 0.5 ? '#0f8a3c' : s >= 0.3 ? '#16723a' : s >= 0.1 ? '#22543a' : s > -0.1 ? '#3a3a3a' : s > -0.3 ? '#5c2a2a' : s > -0.5 ? '#8a2626' : '#c42020';
  const UNI = {
    bist: { heat: 'heat_bist', fa: 'fa_bist', sec: 'fa_sec_bist', label: 'BIST 100', cur: 'TL' },
    bistx: { heat: 'heat_bistx', fa: 'fa_bist', sec: 'fa_sec_bist', label: 'BIST ex-100 · volume leaders', cur: 'TL' },
    ndx: { heat: 'heat_ndx', fa: 'fa_ndx', sec: 'fa_sec_ndx', label: 'Nasdaq-100', cur: '$' },
    usall: { heat: 'usall', fa: 'fa_us', sec: 'fa_sec_us', label: 'ABD · tüm şirketler (VCR evreni)', cur: '$', lazy: 1 },
  };
  // US all: fundamentals data/fa_us.txt + fa_sec_us.txt (read on demand), technical rating and prices from the live
  // all-US snapshot (usall branch, scripts/usall.py; window.USALLget in usall.js), refreshed during the US session
  const LZ = { fa_us: null, fa_sec_us: null, usall: null }, LZT = {};
  const lazyTxt = (id) => { if (LZT[id]) return; LZT[id] = 1;
    fetch('data/' + id + '.txt?v=' + new Date().toISOString().slice(0, 13), { cache: 'no-cache' }).then((r) => r.ok ? r.text() : '').then((t) => {
      if (!t) return; (window.TT_RAW = window.TT_RAW || {})[id] = t; const o = P.tsv({ answer: t }); LZ[id] = Array.isArray(o) ? o : (o && o.rows) || []; redraw(); }).catch(() => {}); };
  const lazyLoad = () => { lazyTxt('fa_us'); lazyTxt('fa_sec_us');
    if (!LZT.usall && window.USALLget) { LZT.usall = 1; window.USALLget((j) => { LZ.usall = (j.rows || []).map((r) => ({ symbol: r.s, name: r.n, price: r.px, chg1d: r.d1, chg1w: r.w1, chg1m: r.m1, rsi: r.rsi, rating: r.tr, cap: r.cap })); redraw(); }); } };
  document.addEventListener('usall-data', () => { if (st.uni === 'usall') { LZT.usall = 0; lazyLoad(); } });
  window.FAusall = { fa: (s) => (LZ.fa_us || []).find((r) => String(r.symbol) === s), tech: (s) => (LZ.usall || []).find((r) => r.symbol === s) };
  const CAP = 600;   // tiles / table rows drawn for the ~3,900-stock US pool (the best by the chosen sort)
  const st = { uni: 'bist', color: 'comb', sort: 'comb', filter: '', cap: '', q: '' };
  window.FAuni = () => st.uni;
  const rows = (id) => { if (id in LZ) { lazyLoad(); return LZ[id] || []; } const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const meta = (id) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = /updated:\s*(.*)/.exec(t); return m ? m[1] : ''; };
  const legacy = (r) => { let s = 0, n = 0; const add = (v) => { s += v; n += 1; }; const px = r.price;
    if (isN(r.ma20)) add(px > r.ma20 ? 1 : -1); if (isN(r.ma50)) add(px > r.ma50 ? 1 : -1); if (isN(r.macd_hist)) add(r.macd_hist > 0 ? 1 : r.macd_hist < 0 ? -1 : 0); if (isN(r.rsi)) add(r.rsi >= 55 ? 1 : r.rsi <= 45 ? -1 : 0);
    return n ? s / n : null; };
  function data(u) {
    const U = UNI[u || st.uni]; const fa = new Map(rows(U.fa).map((r) => [String(r.symbol), r]));
    return rows(U.heat).filter((r) => r.symbol && isN(r.price)).map((h) => {
      const f = fa.get(String(h.symbol)) || {};
      const tech = isN(h.rating) ? h.rating : legacy(h);
      const fund = isN(f.fscore) ? (f.fscore - 50) / 50 : null;
      const comb = isN(tech) && isN(fund) ? 0.5 * tech + 0.5 * fund : null;
      return Object.assign({}, f, { symbol: String(h.symbol), name: h.name || f.name || '', cap: h.cap, price: h.price, chg1d: h.chg1d, chg1w: h.chg1w, chg1m: h.chg1m, rsi: h.rsi, tech, fund, comb,
        cheap: isN(f.pe_rel) ? -f.pe_rel : null,
        val: isN(f.s_val) ? (f.s_val - 50) / 50 : null, prof: isN(f.s_prof) ? (f.s_prof - 50) / 50 : null, growth: isN(f.s_growth) ? (f.s_growth - 50) / 50 : null, health: isN(f.s_health) ? (f.s_health - 50) / 50 : null, cash: isN(f.s_cash) ? (f.s_cash - 50) / 50 : null });
    });
  }
  const FILTER = { both: (x) => x.tech >= 0.1 && x.fund >= 0.1, bothneg: (x) => x.tech <= -0.1 && x.fund <= -0.1, div: (x) => isN(x.tech) && isN(x.fund) && x.tech * x.fund < 0 && Math.abs(x.tech - x.fund) >= 0.4, pos: (x) => x.comb >= 0.1, neg: (x) => x.comb <= -0.1 };
  function view() {
    let r = data(); if (FILTER[st.filter]) r = r.filter(FILTER[st.filter]);
    if (st.uni === 'usall') { if (st.cap) r = r.filter((x) => x.cap === st.cap); const q = (st.q || '').trim().toUpperCase(); if (q) r = r.filter((x) => x.symbol.includes(q) || String(x.name || '').toUpperCase().includes(q)); }
    const g = (x) => isN(x[st.sort]) ? x[st.sort] : -1e9;
    return r.sort(st.sort === 'az' ? (a, b) => a.symbol.localeCompare(b.symbol) : (a, b) => g(b) - g(a) || a.symbol.localeCompare(b.symbol));
  }
  const redraw = () => ['fa-grid', 'fa-tbl', 'fa-scatter', 'fa-ctl', 'fa-sec', 'fa-sec-bars'].concat(KPI).forEach((n) => window.TTredraw(n));
  const KPI = ['fa-k-n', 'fa-k-n-c', 'fa-k-f', 'fa-k-f-c', 'fa-k-c', 'fa-k-c-c', 'fa-k-top', 'fa-k-top-c', 'fa-k-agr', 'fa-k-agr-c', 'fa-k-bot', 'fa-k-bot-c'];

  const kv = (name, fn) => dash.draw(name, (el) => { const r = data(); el.textContent = r.length ? fn(r) : '—'; });
  const cnt = (r, f) => r.filter(f).length;
  kv('fa-k-n', (r) => String(r.length));
  kv('fa-k-n-c', (r) => UNI[st.uni].label + ' · temel verisi ' + cnt(r, (x) => isN(x.fund)) + ' stocks');
  kv('fa-k-f', (r) => N(d3.mean(r.filter((x) => isN(x.fscore)), (x) => x.fscore), 0));
  kv('fa-k-f-c', () => 'average fundamental score (0–100, pool median ≈ 50) · ' + (meta(UNI[st.uni].fa) || '—'));
  kv('fa-k-c', (r) => cnt(r, (x) => x.comb >= 0.1) + ' / ' + cnt(r, (x) => x.comb <= -0.1));
  kv('fa-k-c-c', (r) => 'combined positive / negative · strong: ' + cnt(r, (x) => x.comb > 0.5) + ' / ' + cnt(r, (x) => x.comb <= -0.5));
  kv('fa-k-top', (r) => r.filter((x) => isN(x.comb)).sort((a, b) => b.comb - a.comb).slice(0, 3).map((x) => x.symbol).join(' · ') || '—');
  kv('fa-k-top-c', (r) => 'highest combined score · ' + r.filter((x) => isN(x.comb)).sort((a, b) => b.comb - a.comb).slice(0, 3).map((x) => S(x.comb)).join(' / '));
  kv('fa-k-agr', (r) => cnt(r, FILTER.both) + ' / ' + cnt(r, FILTER.bothneg));
  kv('fa-k-agr-c', (r) => 'technical and fundamental both positive / both negative · divergent ' + cnt(r, FILTER.div));
  kv('fa-k-bot', (r) => r.filter((x) => isN(x.comb)).sort((a, b) => a.comb - b.comb).slice(0, 3).map((x) => x.symbol).join(' · ') || '—');
  kv('fa-k-bot-c', () => 'lowest combined score');

  dash.draw('fa-ctl', (el) => {
    el.replaceChildren();
    const lab = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
    const mk = (label, key, val) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(st[key] === val));
      b.addEventListener('click', () => { st[key] = val; redraw(); }); el.appendChild(b); };
    lab('Universe:'); mk('BIST 100', 'uni', 'bist'); mk('BIST ex-100 · volume', 'uni', 'bistx'); mk('Nasdaq-100', 'uni', 'ndx'); mk('ABD · tüm şirketler (VCR)', 'uni', 'usall');
    if (st.uni === 'usall') { lab('Size:'); [['', 'All'], ['mega', 'Mega'], ['large', 'Large'], ['mid', 'Mid'], ['small', 'Small'], ['micro', 'Micro']].forEach(([v, t]) => mk(t, 'cap', v));
      const q = Object.assign(document.createElement('input'), { type: 'text', value: st.q || '', placeholder: 'kod / ad' }); q.style.cssText = 'width:100px;margin-left:6px;font:inherit;font-size:11px;background:#000;color:var(--yl);border:1px solid #3a3a3a;padding:1px 4px';
      q.oninput = () => { st.q = q.value; clearTimeout(q.__t); q.__t = setTimeout(() => ['fa-grid', 'fa-tbl', 'fa-scatter'].concat(KPI).forEach((n) => window.TTredraw(n)), 250); }; el.appendChild(q); }
    lab('Colour:'); mk('Combined', 'color', 'comb'); mk('Fundamental', 'color', 'fund'); mk('Technical', 'color', 'tech');
    lab('Sort:'); mk('Combined', 'sort', 'comb'); mk('Fundamental', 'sort', 'fund'); mk('Technical', 'sort', 'tech'); mk('Valuation', 'sort', 'val'); mk('Profitability', 'sort', 'prof'); mk('Growth', 'sort', 'growth'); mk('Health', 'sort', 'health'); mk('Cash flow', 'sort', 'cash'); mk('Cheap for its sector', 'sort', 'cheap'); mk('A–Z', 'sort', 'az');
    lab('Show:'); mk('All', 'filter', ''); mk('Combined +', 'filter', 'pos'); mk('Combined −', 'filter', 'neg'); mk('Both +', 'filter', 'both'); mk('Both −', 'filter', 'bothneg'); mk('Divergent', 'filter', 'div');
  });
  const PER = (p) => { const m = /^(\d{4})\/(\d{2})$/.exec(String(p || '')); return m ? m[1] + '/' + ({ '03': 'Q1', '06': 'Q2', '09': 'Q3', '12': 'Q4' }[m[2]] || m[2]) : '—'; };
  const BN = (v) => isN(v) ? (Math.abs(v) >= 1e9 ? N(v / 1e9, 1) + ' mr TL' : N(v / 1e6, 0) + ' mn TL') : '—';
  const tip = (x) => x.symbol + (x.name ? ' · ' + x.name : '') + (x.sector ? '\n' + x.sector : '') +
    '\nCombined ' + S(x.comb) + ' (' + LABEL(x.comb) + ') = ½ teknik ' + S(x.tech) + ' + ½ temel ' + S(x.fund) +
    '\nTemel skor ' + N(x.fscore, 0) + '/100 · valuation ' + N(x.s_val, 0) + ' · profitability ' + N(x.s_prof, 0) + ' · growth ' + N(x.s_growth, 0) + ' · health ' + N(x.s_health, 0) + ' · cash flow ' + N(x.s_cash, 0) +
    '\nF/K ' + N(x.pe, 1) + ' · PD/DD ' + N(x.pb, 2) + ' · EV/EBITDA ' + N(x.ev_ebitda, 1) + ' · ROE ' + PC(x.roe) + ' · net marj ' + PC(x.net_margin) +
    '\nSector median: P/E ' + N(x.sec_pe, 1) + ' · PD/DD ' + N(x.sec_pb, 2) + ' · EV/EBITDA ' + N(x.sec_ev, 1) + (isN(x.pe_rel) ? ' · stock P/E vs sector ' + PC(x.pe_rel, 0) : '') +
    '\nPEG ' + N(x.peg, 2) + ' · F/SNA ' + N(x.p_fcf, 1) + ' · ROIC ' + PC(x.roic) + ' · Piotroski ' + N(x.piotroski, 0) + '/9 · Altman Z ' + N(x.altman, 1) +
    '\nRevenue growth ' + PC(x.rev_g) + ' · EPS growth ' + PC(x.eps_g) + ' · debt/equity ' + N(x.de, 2) + ' · dividend ' + PC(x.dy, 2) +
    (x.fsrc === 'K' ? '\nKAP ' + PER(x.fper) + ' · son 12 ay net kâr ' + BN(x.net_ttm) + ' · sales ' + BN(x.sales_ttm) + (isN(x.ebitda_ttm) ? ' · EBITDA ' + BN(x.ebitda_ttm) : '') + ' · equity ' + BN(x.equity) + (isN(x.net_debt) ? ' · net debt ' + BN(x.net_debt) : '') + (isN(x.q_net) ? ' · last-quarter net profit ' + BN(x.q_net) : '') + (isN(x.fxpos) ? ' · net FX pos./equity ' + PC(x.fxpos, 0) : '') : '\nFinancials: TradingView (no KAP data)') +
    '\nFiyat ' + N(x.price) + ' · 1G ' + PC(x.chg1d) + ' · 1A ' + PC(x.chg1m);
  dash.draw('fa-grid', (el) => {
    el.replaceChildren(); const r = view();
    if (!data().length) return el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: st.uni === 'usall' ? 'ABD verisi yükleniyor… (data/fa_us.txt + usall)' : 'No data (data/' + UNI[st.uni].heat + '.txt, data/' + UNI[st.uni].fa + '.txt).' }));
    if (!r.length) return el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'No stock fits this filter.' }));
    const all = r.length; if (st.uni === 'usall' && all > CAP) r.length = CAP;
    r.forEach((x) => {
      const t = document.createElement('div'); t.className = 'ht-tile'; t.style.background = COLOR(x[st.color]); t.title = x.symbol + (x.name ? ' · ' + x.name : '') + ' · combined ' + S(x.comb) + '\nClick: stock card';
      const b = document.createElement('b'); b.textContent = x.symbol;
      const v = document.createElement('span'); v.textContent = S(x[st.color]);
      const i = document.createElement('i'); i.textContent = 'T ' + S(x.tech) + ' · F ' + S(x.fund);
      t.append(b, v, i); el.appendChild(t);
    });
    if (r.length < all) el.appendChild(Object.assign(document.createElement('div'), { className: 'mu', textContent: `${all} hisseden sıralamaya göre ilk ${r.length} gösteriliyor · büyüklük, arama ve “Show” filtreleriyle daraltın`, style: 'flex-basis:100%;font-size:11px;padding:4px' }));
  });
  dash.draw('fa-scatter', (el) => {
    el.replaceChildren(); let r = view().filter((x) => isN(x.tech) && isN(x.fund)); if (st.uni === 'usall') r = r.slice(0, CAP); if (!r.length) return;
    const W = Math.max(320, el.clientWidth || 520), H = 360, m = { l: 40, r: 12, t: 12, b: 34 };
    const x = d3.scaleLinear().domain([-1, 1]).range([m.l, W - m.r]), y = d3.scaleLinear().domain([-1, 1]).range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Fundamental and technical score distribution');
    const q = [[0, 1, 'Teknik + · Temel −', 'start'], [1, 1, 'Both positive', 'end'], [0, -1, 'Both negative', 'start'], [1, -1, 'Temel + · Teknik −', 'end']];
    q.forEach(([qx, qy, t, a]) => svg.append('text').attr('x', qx ? W - m.r - 4 : m.l + 4).attr('y', qy > 0 ? m.t + 12 : H - m.b - 6).attr('text-anchor', a).attr('fill', '#777').attr('font-size', 10).text(t));
    svg.append('g').attr('transform', 'translate(0,' + y(0) + ')').attr('stroke', '#444').append('line').attr('x1', m.l).attr('x2', W - m.r);
    svg.append('g').attr('transform', 'translate(' + x(0) + ',0)').attr('stroke', '#444').append('line').attr('y1', m.t).attr('y2', H - m.b);
    svg.append('g').attr('transform', 'translate(0,' + (H - m.b) + ')').call(d3.axisBottom(x).ticks(5)).attr('color', '#888');
    svg.append('g').attr('transform', 'translate(' + m.l + ',0)').call(d3.axisLeft(y).ticks(5)).attr('color', '#888');
    svg.append('text').attr('x', W - m.r).attr('y', H - 4).attr('text-anchor', 'end').attr('fill', '#aaa').attr('font-size', 10).text('temel skor →');
    svg.append('text').attr('x', 4).attr('y', m.t - 2).attr('fill', '#aaa').attr('font-size', 10).text('↑ teknik derece');
    const g = svg.append('g');
    r.forEach((d) => {
      const c = g.append('g').attr('transform', 'translate(' + x(d.fund) + ',' + y(d.tech) + ')');
      c.append('circle').attr('r', 4).attr('fill', COLOR(d.comb)).attr('stroke', '#ddd').attr('stroke-width', 0.6).append('title').text(tip(d));
      if (r.length <= 40 || Math.abs(d.comb) > 0.45) c.append('text').attr('x', 6).attr('y', 3).attr('fill', '#ccc').attr('font-size', 9).text(d.symbol);
    });
  });
  dash.draw('fa-tbl', (tb) => {
    tb.replaceChildren();
    (st.uni === 'usall' ? view().slice(0, CAP) : view()).forEach((x) => {
      const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const ud = (td, v) => { td.classList.toggle('up', isN(v) && v > 0); td.classList.toggle('dn', isN(v) && v < 0); return td; };
      const s = c(x.symbol, 'hi'); s.style.fontWeight = 700; s.title = (x.name || '') + (x.sector ? ' · ' + x.sector : '');
      c(x.sector || '—', 'mu');
      const cb = c(S(x.comb), 'r'); cb.style.background = COLOR(x.comb); cb.style.color = '#fff'; cb.style.fontWeight = 700;
      c(LABEL(x.comb), x.comb >= 0.1 ? 'up' : x.comb <= -0.1 ? 'dn' : 'mu');
      const te = c(S(x.tech), 'r'); te.style.background = COLOR(x.tech); te.style.color = '#fff';
      const fu = c(S(x.fund), 'r'); fu.style.background = COLOR(x.fund); fu.style.color = '#fff';
      ['s_val', 's_prof', 's_growth', 's_health', 's_cash'].forEach((k) => { const td = c(N(x[k], 0), 'r'); if (isN(x[k])) td.classList.add(x[k] >= 60 ? 'up' : x[k] <= 40 ? 'dn' : 'mu'); });
      c(isN(x.pe) ? (x.pe > 0 ? N(x.pe, 1) : 'zarar') : '—', 'r mu'); c(N(x.sec_pe, 1), 'r mu');
      const rel = c(isN(x.pe_rel) ? PC(x.pe_rel, 0) : '—', 'r'); if (isN(x.pe_rel)) rel.classList.add(x.pe_rel <= -20 ? 'up' : x.pe_rel >= 20 ? 'dn' : 'mu');
      c(N(x.pb, 2), 'r mu'); c(isN(x.ev_ebitda) ? (x.ev_ebitda > 0 ? N(x.ev_ebitda, 1) : 'neg.') : '—', 'r mu');
      ud(c(PC(x.roe), 'r'), x.roe); ud(c(PC(x.net_margin), 'r'), x.net_margin); ud(c(PC(x.rev_g, 0), 'r'), x.rev_g); ud(c(PC(x.eps_g, 0), 'r'), x.eps_g);
      c(N(x.de, 2), 'r mu'); c(isN(x.dy) ? N(x.dy, 2) + '%' : '—', 'r mu'); c(N(x.peg, 2), 'r mu'); ud(c(PC(x.roic), 'r'), x.roic);
      const pf = c(isN(x.piotroski) ? N(x.piotroski, 0) : '—', 'r'); if (isN(x.piotroski)) pf.classList.add(x.piotroski >= 7 ? 'up' : x.piotroski <= 3 ? 'dn' : 'mu');
      const fx = c(isN(x.fxpos) ? PC(x.fxpos, 0) : '—', 'r'); if (isN(x.fxpos)) fx.classList.add(x.fxpos <= -50 ? 'dn' : x.fxpos >= 20 ? 'up' : 'mu');
      c(isN(x.exp_share) ? N(x.exp_share, 0) + '%' : '—', 'r mu');
      const pr = c(x.fsrc === 'K' ? PER(x.fper) : x.fsrc === 'T' ? 'TV' : '—', x.fsrc === 'K' ? 'mu' : 'dn'); pr.title = x.fsrc === 'K' ? 'KAP finansal raporu, ' + PER(x.fper) + ' period (trailing 12 months)' : 'No KAP data: TradingView';
      c(isN(x.mcap) ? N(x.mcap / 1e9, 1) : '—', 'r mu');
      ud(c(PC(x.chg1d), 'r'), x.chg1d);
    });
  });
  // Sector view: medians over the whole pool (BIST: ~575 stocks; Nasdaq-100)
  const SEC = { pe: 'Medyan F/K', pe_w: 'Weighted P/E', pb: 'Medyan PD/DD', ev_ebitda: 'Median EV/EBITDA', roe: 'Medyan ROE', fscore: 'Fundamental score' };
  st.secm = 'pe';
  const secRows = () => rows(UNI[st.uni].sec).filter((r) => r.sector);
  dash.draw('fa-sec', (tb) => {
    tb.replaceChildren(); const r = secRows();
    if (!r.length) { const td = tb.insertRow().insertCell(); td.colSpan = 13; td.className = 'mu'; td.textContent = 'Waiting for sector data (fundamentals.yml).'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const s0 = c(x.sector, 'hi'); s0.style.fontWeight = 700; c(String(x.n) + (st.uni !== 'ndx' && st.uni !== 'usall' ? ' (' + x.n100 + ')' : ''), 'r mu'); c(isN(x.mcap) ? N(x.mcap / 1e9, 0) : '—', 'r mu');
      c(N(x.pe, 1), 'r yl'); c(N(x.pe_w, 1), 'r'); c(N(x.pb, 2), 'r'); c(N(x.ev_ebitda, 1), 'r'); c(PC(x.roe), 'r'); c(PC(x.net_margin), 'r'); c(PC(x.rev_g, 0), 'r'); c(isN(x.dy) ? N(x.dy, 2) + '%' : '—', 'r mu');
      const fs = c(N(x.fscore, 0), 'r'); if (isN(x.fscore)) fs.classList.add(x.fscore >= 55 ? 'up' : x.fscore <= 45 ? 'dn' : 'mu');
      c((x.cheap ? '↓ ' + x.cheap : '') + (x.rich ? '  ↑ ' + x.rich : ''), 'mu'); });
  });
  dash.draw('fa-sec-ctl', (el) => {
    el.replaceChildren();
    Object.entries(SEC).forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(st.secm === k));
      b.addEventListener('click', () => { st.secm = k; window.TTredraw('fa-sec-ctl'); window.TTredraw('fa-sec-bars'); }); el.appendChild(b); });
  });
  dash.draw('fa-sec-bars', (el) => {
    const k = st.secm, r = secRows().filter((x) => isN(x[k]) && x.sector !== 'Diğer' && x.sector !== 'Miscellaneous' && x.n >= 4).sort((a, b) => a[k] - b[k]);
    if (!r.length) { el.replaceChildren(); return; }
    const pct = k === 'roe', d = k === 'pb' ? 2 : k === 'fscore' ? 0 : 1;
    TT.hbars(el, r.map((x) => ({ label: x.sector, v: x[k], color: k === 'fscore' || k === 'roe' ? (x[k] >= (k === 'roe' ? 0 : 50) ? '#2ee66b' : '#ff4545') : '#ffa028' })), { lw: 170, rh: 20, fmt: (v) => (pct ? '%' : '') + N(v, d) });
  });
})();
