// Equities › SCRN (screener with one-click ideas), TMAP (market-cap treemap by sector), BT (strategy backtester) and the
// price chart inside the stock card. Ideas from open-source terminals (wickline: screener ideas, heatmap, strategy tester;
// freqtrade: backtest metrics and look-ahead-safe execution; OpenTerminal: chart with indicators in the quote panel),
// rebuilt on our own files: data/heat_* (technicals), data/fa_* (fundamentals), data/px/<SYM>.tsv (daily OHLCV, pxhist.yml).
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const S = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 2) : '—';
  const rows = (id) => { const d = dash.data(id); return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const ud = (v) => isN(v) ? (v > 0 ? 'up' : v < 0 ? 'dn' : '') : '';
  const TRM = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const tFmt = (d) => d.getMonth() === 0 && d.getDate() <= 7 ? String(d.getFullYear()) : TRM[d.getMonth()] + (d.getDate() > 7 ? ' ' + d.getDate() : '');
  const cell = (tr, t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
  const btn = (el, label, on, fn, title) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(!!on)); if (title) b.title = title; b.onclick = fn; el.appendChild(b); return b; };
  const lab = (el, t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
  const card = (s, mk) => window.STcard && window.STcard(s, mk);
  const COLOR = (s) => !isN(s) ? '#2a2a2a' : s > 0.5 ? '#0f8a3c' : s >= 0.3 ? '#16723a' : s >= 0.1 ? '#22543a' : s > -0.1 ? '#3a3a3a' : s > -0.3 ? '#5c2a2a' : s > -0.5 ? '#8a2626' : '#c42020';

  // ---------- price history (data/px/<SYM>.tsv) ----------
  const pxCache = new Map();
  const PX = {
    load(sym) {
      if (pxCache.has(sym)) return pxCache.get(sym);
      const p = fetch('data/px/' + encodeURIComponent(sym) + '.tsv?v=' + new Date().toISOString().slice(0, 13), { cache: 'no-cache' })
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then((t) => t.trim().split('\n').slice(1).map((l) => { const c = l.split('\t'); return { d: new Date(c[0] + 'T00:00:00'), ds: c[0], o: +c[1], h: +c[2], l: +c[3], c: +c[4], v: +c[5] || 0 }; }).filter((r) => isFinite(r.c) && r.c > 0));
      p.catch(() => pxCache.delete(sym));
      pxCache.set(sym, p); return p;
    },
    index: null,
    list() {
      if (!PX.index) PX.index = fetch('data/px/index.txt?v=' + new Date().toISOString().slice(0, 13), { cache: 'no-cache' }).then((r) => r.ok ? r.text() : '').then((t) => t.split('\n').slice(1).filter(Boolean)).catch(() => []);
      return PX.index;
    },
  };
  window.PX = PX;

  // ---------- indicators ----------
  const sma = (a, n) => a.map((_, i) => i + 1 < n ? NaN : a.slice(i + 1 - n, i + 1).reduce((s, x) => s + x, 0) / n);
  const ema = (a, n) => { const k = 2 / (n + 1); let e = NaN; return a.map((x, i) => (e = i === 0 ? x : x * k + e * (1 - k))); };
  function rsi(a, n) {
    const out = new Array(a.length).fill(NaN); let g = 0, l = 0;
    for (let i = 1; i < a.length; i++) {
      const d = a[i] - a[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
      if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); }
    }
    return out;
  }
  function atr(px, n) { const tr = px.map((r, i) => i === 0 ? r.h - r.l : Math.max(r.h - r.l, Math.abs(r.h - px[i - 1].c), Math.abs(r.l - px[i - 1].c))); const out = []; let a = NaN; tr.forEach((t, i) => { a = i < n ? (i === n - 1 ? tr.slice(0, n).reduce((s, x) => s + x, 0) / n : NaN) : (a * (n - 1) + t) / n; out.push(a); }); return out; }
  function supertrend(px, n, m) {
    const a = atr(px, n), dir = new Array(px.length).fill(0); let ub = NaN, lb = NaN, d = 1;
    px.forEach((r, i) => {
      if (!isFinite(a[i])) return; const mid = (r.h + r.l) / 2, u = mid + m * a[i], l = mid - m * a[i];
      ub = !isFinite(ub) || u < ub || px[i - 1].c > ub ? u : ub; lb = !isFinite(lb) || l > lb || px[i - 1].c < lb ? l : lb;
      if (d === 1 && r.c < lb) d = -1; else if (d === -1 && r.c > ub) d = 1; dir[i] = d;
    });
    return dir;
  }

  // ---------- strategies: position wanted after the close of bar i (1 long, 0 flat). Executed at the next bar's open. ----------
  const STRATS = {
    sma: { name: 'Hareketli ortalama kesişimi (SMA)', p: [['Hızlı', 20], ['Yavaş', 50]], f: (px, [a, b]) => { const c = px.map((r) => r.c), f = sma(c, a), s = sma(c, b); return c.map((_, i) => f[i] > s[i] ? 1 : 0); } },
    ema: { name: 'Üssel ortalama kesişimi (EMA)', p: [['Hızlı', 12], ['Yavaş', 26]], f: (px, [a, b]) => { const c = px.map((r) => r.c), f = ema(c, a), s = ema(c, b); return c.map((_, i) => i >= b && f[i] > s[i] ? 1 : 0); } },
    rsi: { name: 'RSI dönüş (aşırı satımda al, aşırı alımda sat)', p: [['Periyot', 14], ['Al <', 30], ['Sat >', 70]], f: (px, [n, lo, hi]) => { const r = rsi(px.map((x) => x.c), n); let pos = 0; return r.map((v) => { if (v < lo) pos = 1; else if (v > hi) pos = 0; return pos; }); } },
    macd: { name: 'MACD sinyal kesişimi', p: [['Hızlı', 12], ['Yavaş', 26], ['Sinyal', 9]], f: (px, [a, b, s]) => { const c = px.map((r) => r.c), ea = ema(c, a), eb = ema(c, b), m = ea.map((x, i) => x - eb[i]), sg = ema(m, s); return m.map((x, i) => i >= b + s && x > sg[i] ? 1 : 0); } },
    donch: { name: 'Kırılım (Donchian: N gün zirvesi al, M gün dibi sat)', p: [['Giriş N', 20], ['Çıkış M', 10]], f: (px, [n, m]) => { let pos = 0; return px.map((r, i) => { if (i > n && r.c > d3.max(px.slice(i - n, i), (x) => x.h)) pos = 1; else if (i > m && r.c < d3.min(px.slice(i - m, i), (x) => x.l)) pos = 0; return pos; }); } },
    st: { name: 'Supertrend', p: [['ATR', 10], ['Çarpan', 3]], f: (px, [n, m]) => supertrend(px, n, m).map((d) => d > 0 ? 1 : 0) },
    bb: { name: 'Bollinger ortalamaya dönüş (alt bantta al, ortada sat)', p: [['Periyot', 20], ['Std', 2]], f: (px, [n, k]) => { const c = px.map((r) => r.c), m = sma(c, n); let pos = 0; return c.map((x, i) => { if (i < n) return 0; const sd = d3.deviation(c.slice(i + 1 - n, i + 1)); if (x < m[i] - k * sd) pos = 1; else if (x > m[i]) pos = 0; return pos; }); } },
    trend: { name: '200 günlük ortalamanın üstünde tut', p: [['Ortalama', 200]], f: (px, [n]) => { const c = px.map((r) => r.c), m = sma(c, n); return c.map((x, i) => x > m[i] ? 1 : 0); } },
    hold: { name: 'Al ve tut', p: [], f: (px) => px.map(() => 1) },
  };

  function backtest(px, want, costBps) {
    // signal at close i → trade at open i+1; daily mark-to-market at close; cost per side in bps of traded value
    const cost = costBps / 1e4; let pos = 0, eq = 1, peak = 1, maxdd = 0, entry = null; const curve = [], dd = [], trades = [], rets = [];
    for (let i = 0; i < px.length; i++) {
      const r = px[i]; let day = 1;
      if (i > 0) {
        const tgt = want[i - 1];
        if (tgt !== pos) {
          if (tgt === 1) { day *= (1 - cost) * r.c / r.o; entry = { d: r.ds, px: r.o, i }; } else { day *= px[i - 1].c ? r.o / px[i - 1].c * (1 - cost) : 1; if (entry) trades.push({ in: entry.d, out: r.ds, pin: entry.px, pout: r.o, ret: (r.o / entry.px) * (1 - cost) * (1 - cost) - 1, days: i - entry.i }); entry = null; }
          pos = tgt;
        } else if (pos === 1) day *= r.c / px[i - 1].c;
      }
      eq *= day; rets.push(day - 1); peak = Math.max(peak, eq); const d = eq / peak - 1; maxdd = Math.min(maxdd, d);
      curve.push(eq); dd.push(d);
    }
    if (entry) { const r = px[px.length - 1]; trades.push({ in: entry.d, out: '(açık)', pin: entry.px, pout: r.c, ret: r.c / entry.px * (1 - cost) - 1, days: px.length - 1 - entry.i, open: true }); }
    const n = px.length, yrs = (px[n - 1].d - px[0].d) / 3.156e10, tot = eq - 1;
    const m = d3.mean(rets), sd = d3.deviation(rets), dn = d3.deviation(rets.map((x) => Math.min(0, x)));
    const wins = trades.filter((t) => t.ret > 0), loss = trades.filter((t) => t.ret <= 0);
    const gp = d3.sum(wins, (t) => t.ret), gl = -d3.sum(loss, (t) => t.ret);
    const bh = px[n - 1].c / px[0].c - 1; let bpk = px[0].c, bdd = 0; px.forEach((r) => { bpk = Math.max(bpk, r.c); bdd = Math.min(bdd, r.c / bpk - 1); });
    return { curve, dd, trades, pos: want[n - 1], last: want, tot, cagr: yrs > 0 ? Math.pow(eq, 1 / yrs) - 1 : NaN, maxdd, sharpe: sd ? m / sd * Math.sqrt(252) : NaN, sortino: dn ? m / dn * Math.sqrt(252) : NaN,
      win: trades.length ? wins.length / trades.length : NaN, pf: gl ? gp / gl : (gp ? Infinity : NaN), avg: trades.length ? d3.mean(trades, (t) => t.ret) : NaN, exposure: d3.mean(want.slice(0, n - 1)), bh, bhdd: bdd, calmar: bdd && maxdd ? (Math.pow(eq, 1 / yrs) - 1) / -maxdd : NaN };
  }

  // ---------- merged stock rows for SCRN / TMAP ----------
  const SETS = [['heat_bist', 'BIST 100', 'bist', 'fa_bist'], ['heat_bistx', 'BIST dışı · hacim', 'bist', 'fa_bist'], ['heat_ndx', 'Nasdaq-100', 'us', 'fa_ndx'], ['heat_usx', 'ABD · hacim', 'us', 'fa_ndx']];
  function merged() {
    const out = [];
    SETS.forEach(([id, label, mk, faid]) => {
      const fa = new Map(rows(faid).map((r) => [String(r.symbol), r]));
      rows(id).forEach((t) => { const f = fa.get(String(t.symbol)) || {}; const fund = isN(f.fscore) ? (f.fscore - 50) / 50 : null;
        out.push(Object.assign({}, t, { uni: label, mk, sector: f.sector || t.sector || '', mcap: f.mcap, pe: f.pe, pb: f.pb, roe: f.roe, dy: f.dy, pe_rel: f.pe_rel, fscore: f.fscore, fund, comb: isN(fund) && isN(t.rating) ? 0.5 * t.rating + 0.5 * fund : null, rev_g: f.rev_g, eps_g: f.eps_g })); });
    });
    return out;
  }

  // ---------- SCRN ----------
  const IDEAS = [
    ['all', 'Tümü', () => true, null],
    ['gain', 'Günün kazananları', (x) => x.chg1d > 0, 'chg1d'],
    ['lose', 'Günün kaybedenleri', (x) => x.chg1d < 0, '-chg1d'],
    ['vol', 'Olağandışı hacim (≥2×)', (x) => x.relvol >= 2, 'relvol'],
    ['hi52', '52 hafta zirvesine yakın (≤%3)', (x) => isN(x.hi52) && x.hi52 >= -3, 'hi52'],
    ['lo52', 'Zirveden %40+ aşağıda', (x) => isN(x.hi52) && x.hi52 <= -40, '-hi52'],
    ['os', 'RSI aşırı satım (≤30)', (x) => x.rsi <= 30, '-rsi'],
    ['ob', 'RSI aşırı alım (≥70)', (x) => x.rsi >= 70, 'rsi'],
    ['golden', 'Golden cross', (x) => x.cross === 'golden', 'rating'],
    ['death', 'Death cross', (x) => x.cross === 'death', '-rating'],
    ['trend', 'Güçlü yükseliş trendi', (x) => x.price > x.ma200 && x.adx >= 25 && x.pdi > x.mdi, 'adx'],
    ['cheap', 'Sektörüne göre ucuz ve kârlı', (x) => isN(x.pe_rel) && x.pe_rel <= -20 && x.roe >= 15 && x.pe > 0, '-pe_rel'],
    ['qual', 'Temeli güçlü + teknik pozitif', (x) => x.fscore >= 65 && x.rating >= 0.1, 'comb'],
    ['div', 'Temel güçlü, fiyat zayıf', (x) => x.fund >= 0.2 && x.rating <= -0.2, 'fund'],
    ['divx', 'Fiyat güçlü, temel zayıf', (x) => isN(x.fund) && x.fund <= -0.2 && x.rating >= 0.2, 'rating'],
  ];
  const sc = { idea: 'all', uni: '', sector: '', q: '', sort: 'chg1d', dir: -1 };
  const COLS = [['symbol', 'Kod'], ['uni', 'Liste'], ['sector', 'Sektör'], ['price', 'Fiyat', 'r'], ['chg1d', '1G', 'r'], ['chg1w', '1H', 'r'], ['chg1m', '1A', 'r'], ['hi52', '52H zirveye', 'r'], ['rsi', 'RSI', 'r'], ['relvol', 'Hacim×', 'r'], ['adx', 'ADX', 'r'], ['rating', 'Teknik', 'r'], ['fscore', 'Temel', 'r'], ['comb', 'Birleşik', 'r'], ['pe', 'F/K', 'r'], ['pb', 'PD/DD', 'r'], ['roe', 'ROE', 'r'], ['mcap', 'Piy. değ.', 'r']];
  function scView() {
    const all = merged(); const idea = IDEAS.find((i) => i[0] === sc.idea) || IDEAS[0];
    let r = all.filter((x) => (!sc.uni || x.uni === sc.uni) && (!sc.sector || x.sector === sc.sector) && (!sc.q || (x.symbol + ' ' + (x.name || '')).toUpperCase().includes(sc.q.toUpperCase())));
    const counts = Object.fromEntries(IDEAS.map((i) => [i[0], r.filter(i[2]).length]));
    r = r.filter(idea[2]);
    let key = sc.sort, dir = sc.dir;
    if (sc.sortAuto !== false && idea[3]) { key = idea[3].replace('-', ''); dir = idea[3][0] === '-' ? 1 : -1; }
    const g = (x) => key === 'symbol' || key === 'uni' || key === 'sector' ? String(x[key] || '') : isN(x[key]) ? x[key] : null;
    r.sort((a, b) => { const A = g(a), B = g(b); if (A === null) return 1; if (B === null) return -1; return (typeof A === 'string' ? A.localeCompare(B) : A - B) * dir; });
    return { r, counts, all };
  }
  dash.draw('sc-ctl', (el) => {
    el.replaceChildren(); const { counts, all } = scView();
    const a = document.createElement('div'); a.className = 'nw-bar'; a.style.marginBottom = '4px';
    IDEAS.forEach(([k, t]) => btn(a, t + ' · ' + counts[k], sc.idea === k, () => { sc.idea = k; sc.sortAuto = true; redrawSc(); }));
    const b = document.createElement('div'); b.className = 'nw-bar';
    lab(b, 'Liste:'); btn(b, 'Hepsi', !sc.uni, () => { sc.uni = ''; redrawSc(); }); SETS.forEach(([, l]) => btn(b, l, sc.uni === l, () => { sc.uni = l; redrawSc(); }));
    lab(b, 'Sektör:'); const sel = document.createElement('select'); sel.innerHTML = '<option value="">Hepsi</option>' + Array.from(new Set(all.map((x) => x.sector).filter(Boolean))).sort((x, y) => x.localeCompare(y, 'tr')).map((s) => '<option' + (s === sc.sector ? ' selected' : '') + '>' + s.replace(/</g, '') + '</option>').join(''); sel.onchange = () => { sc.sector = sel.value; redrawSc(); }; b.appendChild(sel);
    lab(b, 'Ara:'); const q = Object.assign(document.createElement('input'), { type: 'text', value: sc.q, placeholder: 'kod / ad' }); q.style.width = '120px'; q.oninput = () => { sc.q = q.value; clearTimeout(q.__t); q.__t = setTimeout(() => window.TTredraw('sc-tbl'), 200); }; b.appendChild(q);
    el.append(a, b);
  });
  dash.draw('sc-head', (tr) => {
    tr.replaceChildren(); COLS.forEach(([k, t, c]) => { const th = document.createElement('th'); th.textContent = t + (sc.sortAuto === false && sc.sort === k ? (sc.dir < 0 ? ' ▼' : ' ▲') : ''); if (c) th.className = c; th.style.cursor = 'pointer'; th.onclick = () => { if (sc.sort === k && sc.sortAuto === false) sc.dir = -sc.dir; else { sc.sort = k; sc.dir = k === 'symbol' || k === 'uni' || k === 'sector' ? 1 : -1; } sc.sortAuto = false; redrawSc(); }; tr.appendChild(th); });
  });
  dash.draw('sc-tbl', (tb) => {
    tb.replaceChildren(); const { r } = scView();
    const k = document.querySelector('[data-draw="sc-n"]'); if (k) k.textContent = r.length + ' hisse';
    if (!r.length) { const td = tb.insertRow().insertCell(); td.colSpan = COLS.length; td.className = 'mu'; td.textContent = 'Bu fikre uyan hisse yok.'; return; }
    r.slice(0, 300).forEach((x) => {
      const tr = tb.insertRow(); const c0 = cell(tr, x.symbol, 'hi'); c0.title = (x.name || '') + ' · tıkla: hisse kartı'; c0.style.cursor = 'pointer'; c0.onclick = () => card(x.symbol, x.mk);
      cell(tr, x.uni, 'mu'); cell(tr, (x.sector || '').slice(0, 22), 'mu'); cell(tr, N(x.price), 'r yl');
      ['chg1d', 'chg1w', 'chg1m'].forEach((q) => cell(tr, PC(x[q]), 'r ' + ud(x[q])));
      cell(tr, PC(x.hi52), 'r ' + (x.hi52 >= -3 ? 'up' : x.hi52 <= -40 ? 'dn' : 'mu'));
      cell(tr, N(x.rsi, 0), 'r ' + (x.rsi >= 70 ? 'dn' : x.rsi <= 30 ? 'up' : ''));
      cell(tr, isN(x.relvol) ? N(x.relvol, 1) + '×' : '—', 'r ' + (x.relvol >= 2 ? 'yl' : 'mu')); cell(tr, N(x.adx, 0), 'r mu');
      [x.rating, null, x.comb].forEach((v, i) => { if (i === 1) { const td = cell(tr, N(x.fscore, 0), 'r'); td.style.color = !isN(x.fscore) ? '' : x.fscore >= 60 ? 'var(--up)' : x.fscore <= 40 ? 'var(--dn)' : ''; return; } const td = cell(tr, S(v), 'r'); td.style.background = isN(v) ? COLOR(v) : ''; });
      cell(tr, N(x.pe, 1), 'r'); cell(tr, N(x.pb, 2), 'r'); cell(tr, PC(x.roe), 'r ' + ud(x.roe));
      cell(tr, isN(x.mcap) ? (x.mk === 'us' ? '$' : '') + N(x.mcap / 1e9, 1) + ' mr' : '—', 'r mu');
    });
  });
  const redrawSc = () => ['sc-ctl', 'sc-head', 'sc-tbl'].forEach((n) => window.TTredraw(n));

  // ---------- TMAP ----------
  const tm = { uni: 'bist', color: 'chg1d' };
  const TMC = [['chg1d', '1 gün'], ['chg1w', '1 hafta'], ['chg1m', '1 ay'], ['hi52', '52H zirveye'], ['rating', 'Teknik'], ['fund', 'Temel'], ['comb', 'Birleşik']];
  const tmScale = (k) => k === 'chg1d' ? 4 : k === 'chg1w' ? 8 : k === 'chg1m' ? 15 : k === 'hi52' ? 40 : 1;
  const tmCol = (k, v) => { if (!isN(v)) return '#2a2a2a'; const s = k === 'hi52' ? (v + 20) / 20 : v / tmScale(k); return COLOR(Math.max(-1, Math.min(1, s)) * 0.9 + (s > 0 ? 0.05 : s < 0 ? -0.05 : 0)); };
  dash.draw('tm-ctl', (el) => {
    el.replaceChildren(); lab(el, 'Evren:'); btn(el, 'BIST 100', tm.uni === 'bist', () => { tm.uni = 'bist'; redrawTm(); }); btn(el, 'Nasdaq-100', tm.uni === 'ndx', () => { tm.uni = 'ndx'; redrawTm(); });
    lab(el, 'Renk:'); TMC.forEach(([k, t]) => btn(el, t, tm.color === k, () => { tm.color = k; redrawTm(); }));
  });
  dash.draw('tm-map', (el) => {
    el.replaceChildren(); const id = tm.uni === 'bist' ? 'heat_bist' : 'heat_ndx';
    const r = merged().filter((x) => x.uni === (tm.uni === 'bist' ? 'BIST 100' : 'Nasdaq-100') && isN(x.mcap) && x.mcap > 0);
    if (!r.length) { el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'Veri yok (data/' + id + '.txt + piyasa değeri).' })); return; }
    const W = Math.max(600, el.clientWidth || 1200), H = Math.round(Math.max(460, Math.min(720, W * 0.5)));
    const by = d3.group(r, (x) => x.sector || 'Diğer');
    const root = d3.hierarchy({ children: Array.from(by, ([k, v]) => ({ name: k, children: v })) }).sum((d) => d.mcap || 0).sort((a, b) => b.value - a.value);
    d3.treemap().size([W, H]).paddingTop(14).paddingInner(1).paddingOuter(1).round(true)(root);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Piyasa değerine göre sektör haritası');
    svg.selectAll('g.sec').data(root.children).join('g').each(function (s) {
      const g = d3.select(this);
      g.append('rect').attr('x', s.x0).attr('y', s.y0).attr('width', s.x1 - s.x0).attr('height', s.y1 - s.y0).attr('fill', '#0d0d0d').attr('stroke', '#333');
      if (s.x1 - s.x0 > 40) g.append('text').attr('x', s.x0 + 4).attr('y', s.y0 + 10).attr('fill', '#ffa028').attr('font-size', 9.5).text((s.data.name + ' · ' + N(s.value / root.value * 100, 1) + '%').slice(0, Math.floor((s.x1 - s.x0) / 6)));
    });
    const leaf = svg.selectAll('g.lf').data(root.leaves()).join('g').attr('transform', (d) => 'translate(' + d.x0 + ',' + d.y0 + ')').style('cursor', 'pointer').on('click', (e, d) => card(d.data.symbol, d.data.mk));
    leaf.append('rect').attr('width', (d) => Math.max(0, d.x1 - d.x0)).attr('height', (d) => Math.max(0, d.y1 - d.y0)).attr('fill', (d) => tmCol(tm.color, d.data[tm.color]));
    leaf.append('title').text((d) => d.data.symbol + ' · ' + (d.data.name || '') + '\n' + d.data.sector + '\nPiyasa değeri ' + N(d.data.mcap / 1e9, 1) + ' mr · 1G ' + PC(d.data.chg1d) + ' · 1H ' + PC(d.data.chg1w) + ' · 1A ' + PC(d.data.chg1m) + '\nTeknik ' + S(d.data.rating) + ' · Temel ' + N(d.data.fscore, 0) + ' · Birleşik ' + S(d.data.comb) + '\nTıkla: hisse kartı');
    leaf.filter((d) => d.x1 - d.x0 > 34 && d.y1 - d.y0 > 18).append('text').attr('x', (d) => (d.x1 - d.x0) / 2).attr('y', (d) => (d.y1 - d.y0) / 2 - ((d.y1 - d.y0) > 34 ? 3 : -4)).attr('text-anchor', 'middle').attr('fill', '#fff')
      .attr('font-size', (d) => Math.max(9, Math.min(20, (d.x1 - d.x0) / 5))).attr('font-weight', 700).text((d) => d.data.symbol);
    leaf.filter((d) => d.x1 - d.x0 > 40 && d.y1 - d.y0 > 34).append('text').attr('x', (d) => (d.x1 - d.x0) / 2).attr('y', (d) => (d.y1 - d.y0) / 2 + Math.max(9, Math.min(16, (d.x1 - d.x0) / 7)))
      .attr('text-anchor', 'middle').attr('fill', '#e8e8e8').attr('font-size', (d) => Math.max(8.5, Math.min(13, (d.x1 - d.x0) / 7))).text((d) => { const v = d.data[tm.color]; return ['rating', 'fund', 'comb'].includes(tm.color) ? S(v) : PC(v); });
  });
  dash.draw('tm-sec', (tb) => {
    tb.replaceChildren(); const r = merged().filter((x) => x.uni === (tm.uni === 'bist' ? 'BIST 100' : 'Nasdaq-100') && isN(x.mcap));
    const tot = d3.sum(r, (x) => x.mcap) || 1;
    Array.from(d3.group(r, (x) => x.sector || 'Diğer'), ([k, v]) => { const w = d3.sum(v, (x) => x.mcap); const wa = (f) => d3.sum(v.filter((x) => isN(x[f])), (x) => x.mcap * x[f]) / (d3.sum(v.filter((x) => isN(x[f])), (x) => x.mcap) || 1); return { k, n: v.length, w, d: wa('chg1d'), wk: wa('chg1w'), m: wa('chg1m'), best: v.slice().sort((a, b) => (b.chg1d || -99) - (a.chg1d || -99))[0] }; })
      .sort((a, b) => b.w - a.w).forEach((s) => {
        const tr = tb.insertRow(); cell(tr, s.k, ''); cell(tr, String(s.n), 'r mu'); cell(tr, N(s.w / tot * 100, 1) + '%', 'r');
        [s.d, s.wk, s.m].forEach((v) => cell(tr, PC(v, 2), 'r ' + ud(v))); const b = cell(tr, s.best ? s.best.symbol + ' ' + PC(s.best.chg1d) : '—', 'hi'); if (s.best) { b.style.cursor = 'pointer'; b.onclick = () => card(s.best.symbol, s.best.mk); }
      });
  });
  const redrawTm = () => ['tm-ctl', 'tm-map', 'tm-sec'].forEach((n) => window.TTredraw(n));

  // ---------- BT ----------
  const bt = { sym: 'THYAO', strat: 'sma', params: {}, cost: 10, period: 504, res: null, px: null, err: '', busy: false, scan: null, scanBusy: false };
  const pv = (k) => (bt.params[k] || STRATS[k].p.map((x) => x[1]));
  function runBt() {
    bt.busy = true; bt.err = ''; redrawBt();
    PX.load(bt.sym).then((px) => { const p = px.slice(-bt.period); const want = STRATS[bt.strat].f(p, pv(bt.strat)); bt.px = p; bt.res = backtest(p, want, bt.cost); bt.busy = false; redrawBt(); })
      .catch((e) => { bt.err = bt.sym + ' için fiyat geçmişi yok (' + e.message + ').'; bt.res = null; bt.busy = false; redrawBt(); });
  }
  dash.draw('bt-ctl', (el) => {
    if (el.__m) return; el.__m = true; el.classList.add('nw-bar');
    lab(el, 'Hisse:'); const s = Object.assign(document.createElement('input'), { type: 'text', value: bt.sym }); s.style.cssText = 'width:90px;text-transform:uppercase'; s.setAttribute('list', 'bt-list');
    const dl = Object.assign(document.createElement('datalist'), { id: 'bt-list' }); PX.list().then((l) => l.forEach((x) => { const o = document.createElement('option'); o.value = x; dl.appendChild(o); }));
    s.onchange = () => { bt.sym = s.value.trim().toUpperCase(); runBt(); }; el.append(s, dl);
    lab(el, 'Strateji:'); const st = document.createElement('select'); st.innerHTML = Object.entries(STRATS).map(([k, v]) => '<option value="' + k + '">' + v.name + '</option>').join(''); st.value = bt.strat;
    const pw = document.createElement('span');
    const drawP = () => { pw.replaceChildren(); STRATS[bt.strat].p.forEach(([n], i) => { lab(pw, n); const x = Object.assign(document.createElement('input'), { type: 'number', value: pv(bt.strat)[i], step: 'any' }); x.style.width = '54px'; x.onchange = () => { const a = pv(bt.strat).slice(); a[i] = +x.value; bt.params[bt.strat] = a; runBt(); }; pw.appendChild(x); }); };
    st.onchange = () => { bt.strat = st.value; drawP(); runBt(); }; el.append(st, pw); drawP();
    lab(el, 'Komisyon (baz puan, tek yön):'); const c = Object.assign(document.createElement('input'), { type: 'number', value: bt.cost, step: 1 }); c.style.width = '50px'; c.onchange = () => { bt.cost = +c.value || 0; runBt(); }; el.appendChild(c);
    lab(el, 'Dönem:'); const per = document.createElement('select'); per.innerHTML = [[126, '6 ay'], [252, '1 yıl'], [504, '2 yıl']].map(([v, t]) => '<option value="' + v + '"' + (v === bt.period ? ' selected' : '') + '>' + t + '</option>').join(''); per.onchange = () => { bt.period = +per.value; runBt(); }; el.appendChild(per);
    setTimeout(runBt, 50);
  });
  const KP = [['Strateji getirisi', (r) => PC(r.tot * 100), (r) => ud(r.tot)], ['Al-tut getirisi', (r) => PC(r.bh * 100), (r) => ud(r.bh)], ['Yıllık (CAGR)', (r) => PC(r.cagr * 100), (r) => ud(r.cagr)], ['Azami düşüş', (r) => PC(r.maxdd * 100) + ' (al-tut ' + PC(r.bhdd * 100, 0) + ')', () => 'dn'],
    ['Sharpe · Sortino', (r) => N(r.sharpe, 2) + ' · ' + N(r.sortino, 2)], ['İşlem · kazanma oranı', (r) => r.trades.length + ' · ' + (isN(r.win) ? N(r.win * 100, 0) + '%' : '—')], ['Kâr faktörü · ort. işlem', (r) => (isFinite(r.pf) ? N(r.pf, 2) : '∞') + ' · ' + PC(r.avg * 100)], ['Piyasada kalma', (r) => N(r.exposure * 100, 0) + '%'],
    ['Bugünkü durum', (r) => r.pos ? 'POZİSYONDA (al)' : 'NAKİTTE (bekle)', (r) => r.pos ? 'up' : 'mu']];
  dash.draw('bt-kpi', (el) => {
    el.replaceChildren(); const r = bt.res; if (bt.busy) { el.textContent = 'Hesaplanıyor…'; return; } if (bt.err) { el.textContent = bt.err; return; } if (!r) return;
    const g = document.createElement('div'); g.className = 'sc-top';
    KP.forEach(([l, f, c]) => { const d = document.createElement('div'); d.className = 'sc-ch'; d.innerHTML = '<span>' + l + '</span><b class="' + (c ? c(r) : '') + '">' + f(r) + '</b>'; g.appendChild(d); }); el.appendChild(g);
  });
  dash.draw('bt-chart', (el) => {
    el.replaceChildren(); const r = bt.res, px = bt.px; if (!r || !px) return;
    const W = Math.max(500, el.clientWidth || 900), H1 = 250, H2 = 150, H3 = 80, m = { l: 52, r: 10, t: 8, b: 18 };
    const x = d3.scaleTime().domain(d3.extent(px, (d) => d.d)).range([m.l, W - m.r]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H1 + H2 + H3 + 30).attr('role', 'img').attr('aria-label', 'Backtest grafiği');
    const ax = (g, y, h, f) => { g.append('g').attr('transform', 'translate(0,' + (h) + ')').call(d3.axisBottom(x).ticks(8).tickSizeOuter(0).tickFormat(tFmt)).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
      g.append('g').attr('transform', 'translate(' + m.l + ',0)').call(d3.axisLeft(y).ticks(4).tickFormat(f)).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333')); };
    // price + trades
    const y1 = d3.scaleLinear().domain(d3.extent(px, (d) => d.c)).nice().range([H1 - m.b, m.t]); const g1 = svg.append('g'); ax(g1, y1, H1 - m.b, (v) => N(v, v < 10 ? 2 : 0));
    g1.append('path').attr('d', d3.line().x((d) => x(d.d)).y((d) => y1(d.c))(px)).attr('fill', 'none').attr('stroke', '#ffa028').attr('stroke-width', 1.2);
    r.trades.forEach((t) => { const a = px.find((p) => p.ds === t.in), b = t.open ? null : px.find((p) => p.ds === t.out);
      if (a) g1.append('path').attr('d', d3.symbol(d3.symbolTriangle, 46)()).attr('transform', 'translate(' + x(a.d) + ',' + (y1(t.pin) + 9) + ')').attr('fill', '#2ee66b').append('title').text('AL ' + t.in + ' · ' + N(t.pin));
      if (b) g1.append('path').attr('d', d3.symbol(d3.symbolTriangle, 46)()).attr('transform', 'translate(' + x(b.d) + ',' + (y1(t.pout) - 9) + ') rotate(180)').attr('fill', '#ff4d4d').append('title').text('SAT ' + t.out + ' · ' + N(t.pout) + ' · işlem ' + PC(t.ret * 100)); });
    g1.append('text').attr('x', m.l + 4).attr('y', m.t + 10).attr('fill', '#888').attr('font-size', 10).text(bt.sym + ' kapanış · ▲ al (ertesi gün açılış) · ▼ sat');
    // equity vs buy & hold
    const bh = px.map((p) => p.c / px[0].c); const y2 = d3.scaleLinear().domain(d3.extent(r.curve.concat(bh))).nice().range([H1 + H2 - m.b, H1 + m.t]); const g2 = svg.append('g'); ax(g2, y2, H1 + H2 - m.b, (v) => N((v - 1) * 100, 0) + '%');
    g2.append('path').attr('d', d3.line().x((d, i) => x(px[i].d)).y((d) => y2(d))(bh)).attr('fill', 'none').attr('stroke', '#777').attr('stroke-dasharray', '3 3');
    g2.append('path').attr('d', d3.line().x((d, i) => x(px[i].d)).y((d) => y2(d))(r.curve)).attr('fill', 'none').attr('stroke', '#2ee66b').attr('stroke-width', 1.5);
    g2.append('text').attr('x', m.l + 4).attr('y', H1 + m.t + 10).attr('fill', '#888').attr('font-size', 10).text('Getiri eğrisi · yeşil strateji · kesikli al-tut');
    // drawdown
    const y3 = d3.scaleLinear().domain([d3.min(r.dd), 0]).nice().range([H1 + H2 + H3 + 10 - m.b, H1 + H2 + m.t]); const g3 = svg.append('g'); ax(g3, y3, H1 + H2 + H3 + 10 - m.b, (v) => N(v * 100, 0) + '%');
    g3.append('path').attr('d', d3.area().x((d, i) => x(px[i].d)).y0(y3(0)).y1((d) => y3(d))(r.dd)).attr('fill', 'rgba(255,77,77,.35)').attr('stroke', '#ff4d4d').attr('stroke-width', 0.8);
    g3.append('text').attr('x', m.l + 4).attr('y', H1 + H2 + m.t + 10).attr('fill', '#888').attr('font-size', 10).text('Düşüş (zirveden)');
  });
  dash.draw('bt-trades', (tb) => {
    tb.replaceChildren(); const r = bt.res; if (!r) return;
    r.trades.slice().reverse().forEach((t, i) => { const tr = tb.insertRow(); cell(tr, String(r.trades.length - i), 'mu'); cell(tr, t.in, ''); cell(tr, t.out, t.open ? 'yl' : ''); cell(tr, N(t.pin), 'r'); cell(tr, N(t.pout), 'r'); cell(tr, String(t.days), 'r mu'); cell(tr, PC(t.ret * 100), 'r ' + ud(t.ret)); });
  });
  // scan the same strategy over a whole list
  function runScan(list) {
    bt.scanBusy = true; bt.scan = []; redrawBt();
    const syms = list === 'ndx' ? rows('heat_ndx').map((r) => String(r.symbol)) : rows('heat_bist').map((r) => String(r.symbol));
    let k = 0; const next = () => {
      if (k >= syms.length) { bt.scanBusy = false; redrawBt(); return; }
      const s = syms[k++];
      PX.load(s).then((px) => { const p = px.slice(-bt.period); if (p.length > 60) { const w = STRATS[bt.strat].f(p, pv(bt.strat)); const r = backtest(p, w, bt.cost); const ch = w[w.length - 1] !== w[w.length - 2]; bt.scan.push({ s, r, sig: ch ? (w[w.length - 1] ? 'YENİ AL' : 'YENİ SAT') : (w[w.length - 1] ? 'pozisyonda' : 'nakitte'), mk: list === 'ndx' ? 'us' : 'bist' }); } })
        .catch(() => {}).then(() => { if (k % 10 === 0) window.TTredraw('bt-scan'); next(); });
    }; for (let i = 0; i < 4; i++) next();
  }
  dash.draw('bt-scan-ctl', (el) => {
    el.replaceChildren(); el.classList.add('nw-bar');
    btn(el, bt.scanBusy ? 'Taranıyor… ' + (bt.scan || []).length : 'BIST 100’de tara', false, () => { if (!bt.scanBusy) runScan('bist'); });
    btn(el, 'Nasdaq-100’de tara', false, () => { if (!bt.scanBusy) runScan('ndx'); });
    lab(el, 'Seçili strateji ve parametrelerle; sıralama Sharpe oranına göre. Koda tıkla: o hisseyi test et.');
  });
  dash.draw('bt-scan', (tb) => {
    tb.replaceChildren(); const s = (bt.scan || []).slice().sort((a, b) => (isN(b.r.sharpe) ? b.r.sharpe : -9) - (isN(a.r.sharpe) ? a.r.sharpe : -9));
    s.forEach((x) => { const tr = tb.insertRow(); const c = cell(tr, x.s, 'hi'); c.style.cursor = 'pointer'; c.onclick = () => { bt.sym = x.s; const i = document.querySelector('[data-draw="bt-ctl"] input'); if (i) i.value = x.s; runBt(); document.querySelector('[data-draw="bt-chart"]').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      cell(tr, PC(x.r.tot * 100), 'r ' + ud(x.r.tot)); cell(tr, PC(x.r.bh * 100), 'r ' + ud(x.r.bh)); cell(tr, PC((x.r.tot - x.r.bh) * 100), 'r ' + ud(x.r.tot - x.r.bh)); cell(tr, PC(x.r.maxdd * 100), 'r dn'); cell(tr, N(x.r.sharpe, 2), 'r'); cell(tr, String(x.r.trades.length), 'r mu'); cell(tr, isN(x.r.win) ? N(x.r.win * 100, 0) + '%' : '—', 'r'); cell(tr, x.sig, x.sig === 'YENİ AL' ? 'up' : x.sig === 'YENİ SAT' ? 'dn' : x.sig === 'pozisyonda' ? '' : 'mu'); });
  });
  const redrawBt = () => ['bt-kpi', 'bt-chart', 'bt-trades', 'bt-scan-ctl', 'bt-scan'].forEach((n) => window.TTredraw(n));

  // ---------- price chart in the stock card ----------
  window.STchart = function (el, sym) {
    el.innerHTML = '<div class="nw-bar sc-rng"></div><div class="sc-cv mu">Fiyat geçmişi yükleniyor…</div>';
    const bar = el.querySelector('.sc-rng'), cv = el.querySelector('.sc-cv'); let n = 126;
    PX.load(sym).then((all) => {
      const draw = () => {
        bar.replaceChildren(); [[63, '3A'], [126, '6A'], [252, '1Y'], [504, '2Y']].forEach(([v, t]) => btn(bar, t, n === v, () => { n = v; draw(); }));
        lab(bar, 'mum grafik · SMA50 (mavi) · SMA200 (mor) · hacim');
        const c = all.map((r) => r.c), m50 = sma(c, 50), m200 = sma(c, 200), off = Math.max(0, all.length - n), px = all.slice(off);
        cv.replaceChildren(); cv.className = 'sc-cv';
        const W = Math.max(420, cv.clientWidth || el.clientWidth || 900), H = 230, HV = 46, m = { l: 48, r: 8, t: 6, b: 18 };
        const x = d3.scaleBand().domain(px.map((r) => r.ds)).range([m.l, W - m.r]).padding(0.25);
        const lo = d3.min(px, (r) => r.l), hi = d3.max(px, (r) => r.h); const y = d3.scaleLinear().domain([lo, hi]).nice().range([H - m.b, m.t]);
        const yv = d3.scaleLinear().domain([0, d3.max(px, (r) => r.v) || 1]).range([H + HV, H + 4]);
        const svg = d3.select(cv).append('svg').attr('width', W).attr('height', H + HV + 4).attr('role', 'img').attr('aria-label', sym + ' fiyat grafiği');
        svg.append('g').attr('transform', 'translate(' + m.l + ',0)').call(d3.axisLeft(y).ticks(5).tickFormat((v) => N(v, v < 10 ? 2 : 0))).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
        const step = Math.ceil(px.length / 8); svg.append('g').attr('transform', 'translate(0,' + (H - m.b) + ')').call(d3.axisBottom(x).tickValues(px.filter((_, i) => i % step === 0).map((r) => r.ds)).tickFormat((d) => d.slice(5).split('-').reverse().join('.') + (n > 252 ? '.' + d.slice(2, 4) : ''))).call((s) => s.selectAll('text').attr('fill', '#888')).call((s) => s.selectAll('line,path').attr('stroke', '#333'));
        const g = svg.append('g'), bw = x.bandwidth();
        px.forEach((r) => { const up = r.c >= r.o, col = up ? '#2ee66b' : '#ff4d4d', cx = x(r.ds) + bw / 2;
          g.append('line').attr('x1', cx).attr('x2', cx).attr('y1', y(r.h)).attr('y2', y(r.l)).attr('stroke', col).attr('stroke-width', 1);
          g.append('rect').attr('x', x(r.ds)).attr('width', Math.max(1, bw)).attr('y', y(Math.max(r.o, r.c))).attr('height', Math.max(1, Math.abs(y(r.o) - y(r.c)))).attr('fill', up ? 'rgba(46,230,107,.85)' : 'rgba(255,77,77,.85)');
          g.append('rect').attr('x', x(r.ds)).attr('width', Math.max(1, bw)).attr('y', yv(r.v)).attr('height', Math.max(0, H + HV - yv(r.v))).attr('fill', up ? 'rgba(46,230,107,.3)' : 'rgba(255,77,77,.3)'); });
        [[m50, '#3cc8f0'], [m200, '#c86bff']].forEach(([a, col]) => { const pts = px.map((r, i) => [x(r.ds) + bw / 2, a[off + i]]).filter((p) => isFinite(p[1])); if (pts.length) svg.append('path').attr('d', d3.line()(pts.map((p) => [p[0], y(p[1])]))).attr('fill', 'none').attr('stroke', col).attr('stroke-width', 1.2); });
        const last = px[px.length - 1], first = px[0];
        svg.append('text').attr('x', W - m.r).attr('y', m.t + 10).attr('text-anchor', 'end').attr('fill', last.c >= first.c ? '#2ee66b' : '#ff4d4d').attr('font-size', 11).text('dönem ' + PC((last.c / first.c - 1) * 100) + ' · son ' + last.ds.split('-').reverse().join('.'));
        // hover readout
        const hov = svg.append('text').attr('x', m.l + 4).attr('y', m.t + 10).attr('fill', '#ccc').attr('font-size', 10.5);
        svg.append('rect').attr('x', m.l).attr('y', 0).attr('width', W - m.l - m.r).attr('height', H + HV).attr('fill', 'transparent').on('mousemove', (e) => { const [mx] = d3.pointer(e); const i = Math.max(0, Math.min(px.length - 1, Math.floor((mx - m.l) / (x.step())))); const r = px[i]; hov.text(r.ds.split('-').reverse().join('.') + '  A ' + N(r.o) + '  Y ' + N(r.h) + '  D ' + N(r.l) + '  K ' + N(r.c) + '  hacim ' + N(r.v / 1e6, 1) + ' mn'); }).on('mouseleave', () => hov.text(''));
      };
      draw();
    }).catch(() => { cv.textContent = 'Bu hisse için fiyat geçmişi henüz yok (her gün 23:40’ta güncellenir).'; });
  };
})();
