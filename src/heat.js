// H · ISI HARİTASI: technical heatmap for BIST 100 (data/heat_bist.txt) and Nasdaq-100 (data/heat_ndx.txt).
// New files (scripts/heatmap.py on GitHub Actions) carry 14 voting indicators (TradingView Technical Ratings rules) and context metrics.
// Old 4-metric files (Borsa MCP get_technical_analysis) still render: their score is computed here from MA20/MA50/MACD/RSI.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  const SETS = [['heat_bist', 'hb'], ['heat_ndx', 'hn'], ['heat_bistx', 'hx'], ['heat_usx', 'hu']];
  SETS.forEach(([id]) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 1) + '%' : '—';
  const VOTES = [['v_sma20', 'SMA20', 'ma'], ['v_sma50', 'SMA50', 'ma'], ['v_sma200', 'SMA200', 'ma'], ['v_st', 'Supertrend', 'ma'], ['v_adx', 'ADX/DMI', 'ma'],
    ['v_ichi', 'Ichimoku', 'ma'], ['v_psar', 'Parabolic SAR', 'ma'],
    ['v_rsi', 'RSI(14)', 'osc'], ['v_stoch', 'Stochastic', 'osc'], ['v_cci', 'CCI(20)', 'osc'], ['v_macd', 'MACD', 'osc'], ['v_mom', 'Momentum', 'osc'],
    ['v_mfi', 'MFI(14)', 'osc'], ['v_obv', 'OBV', 'osc']];
  const TREND = { bullish: 'rising', bearish: 'falling', neutral: 'flat', yukselis: 'rising', dusus: 'falling', 'yükseliş': 'rising', 'düşüş': 'falling', yatay: 'flat' };
  // rating in [−1, 1]; TradingView bands
  const LABEL = (s) => !isN(s) ? '—' : s > 0.5 ? 'Strong positive' : s >= 0.1 ? 'Positive' : s <= -0.5 ? 'Strong negative' : s <= -0.1 ? 'Negative' : 'Neutral';
  const COLOR = (s) => !isN(s) ? '#2a2a2a' : s > 0.5 ? '#0f8a3c' : s >= 0.3 ? '#16723a' : s >= 0.1 ? '#22543a' : s > -0.1 ? '#3a3a3a' : s > -0.3 ? '#5c2a2a' : s > -0.5 ? '#8a2626' : '#c42020';
  function legacy(r) { let s = 0, n = 0; const px = r.price; const add = (v) => { s += v; n += 1; };
    if (isN(r.ma20)) add(px > r.ma20 ? 1 : -1); if (isN(r.ma50)) add(px > r.ma50 ? 1 : -1); if (isN(r.macd_hist)) add(r.macd_hist > 0 ? 1 : r.macd_hist < 0 ? -1 : 0); if (isN(r.rsi)) add(r.rsi >= 55 ? 1 : r.rsi <= 45 ? -1 : 0);
    return n ? s / n : null; }
  const prep = (id) => {
    const d = dash.data(id); if (d.status !== 'ok' || !Array.isArray(d.data)) return [];
    return d.data.filter((r) => r.symbol && isN(r.price)).map((r) => {
      const o = Object.assign({}, r); o.full = isN(r.rating); o.score = o.full ? r.rating : legacy(r);
      o.vs20 = isN(r.ma20) && r.ma20 ? (r.price / r.ma20 - 1) * 100 : null; o.vs50 = isN(r.ma50) && r.ma50 ? (r.price / r.ma50 - 1) * 100 : null; o.vs200 = isN(r.ma200) && r.ma200 ? (r.price / r.ma200 - 1) * 100 : null;
      o.trendTr = TREND[String(r.trend || '').toLowerCase()] || (r.trend || '—'); o.zone = isN(r.rsi) ? (r.rsi >= 70 ? 'overbought' : r.rsi <= 30 ? 'oversold' : '') : ''; return o;
    });
  };
  const meta = (id) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = /updated:\s*(.*)/.exec(t); return m ? m[1] : ''; };
  const state = {}; SETS.forEach(([id]) => { state[id] = { sort: id.endsWith('x') ? 'relvol' : 'score', filter: '', color: 'score' }; });
  const CHG_COLOR = (v) => !isN(v) ? '#2a2a2a' : v >= 3 ? '#0f8a3c' : v >= 1 ? '#16723a' : v > 0 ? '#22543a' : v > -1 ? '#5c2a2a' : v > -3 ? '#8a2626' : '#c42020';

  SETS.forEach(([id, k]) => {
    const kv = (name, fn) => dash.draw(name, (el) => { const r = prep(id); el.textContent = r.length ? fn(r) : '—'; });
    const cnt = (r, f) => r.filter(f).length;
    kv(k + '-k-n', (r) => String(r.length));
    kv(k + '-k-n-c', (r) => { const u = meta(id); return (r[0] && r[0].full ? (isN(r[0].v_ichi) || isN(r[0].v_psar) ? '14' : '10') + '-indicator rating' : 'Old 4-indicator rating') + (u ? ' · ' + u : ''); });
    kv(k + '-k-pos', (r) => cnt(r, (x) => x.score >= 0.1) + ' / ' + cnt(r, (x) => x.score <= -0.1));
    kv(k + '-k-pos-c', (r) => 'positive / negative · strong: ' + cnt(r, (x) => x.score > 0.5) + ' / ' + cnt(r, (x) => x.score <= -0.5));
    kv(k + '-k-rsi', (r) => N(d3.mean(r.filter((x) => isN(x.rsi)), (x) => x.rsi), 1));
    kv(k + '-k-rsi-c', (r) => 'average RSI(14) · oversold ' + cnt(r, (x) => isN(x.rsi) && x.rsi <= 30) + ', overbought ' + cnt(r, (x) => isN(x.rsi) && x.rsi >= 70));
    kv(k + '-k-a200', (r) => { const q = r.filter((x) => isN(x.vs200)); return q.length ? N(cnt(q, (x) => x.vs200 > 0) / q.length * 100, 0) + '%' : N(cnt(r, (x) => isN(x.vs50) && x.vs50 > 0) / r.length * 100, 0) + '%'; });
    kv(k + '-k-a200-c', (r) => { const q = r.filter((x) => isN(x.vs200)); return (q.length ? 'Above 200-day average' : 'Above 50-day average') + ' · 50-day ' + N(cnt(r, (x) => isN(x.vs50) && x.vs50 > 0) / r.length * 100, 0) + '% · 20-day ' + N(cnt(r, (x) => isN(x.vs20) && x.vs20 > 0) / r.length * 100, 0) + '%'; });
    kv(k + '-k-adx', (r) => { const q = r.filter((x) => isN(x.adx)); return q.length ? String(cnt(q, (x) => x.adx >= 25)) : '—'; });
    kv(k + '-k-adx-c', (r) => { const q = r.filter((x) => isN(x.adx) && x.adx >= 25); return q.length ? 'strong trend (ADX ≥ 25): ' + cnt(q, (x) => x.pdi > x.mdi) + ' up, ' + cnt(q, (x) => x.pdi <= x.mdi) + ' down' : 'no ADX data'; });
    kv(k + '-k-vol', (r) => { const q = r.filter((x) => isN(x.relvol)); return q.length ? String(cnt(q, (x) => x.relvol >= 2)) : '—'; });
    kv(k + '-k-vol-c', (r) => { const q = r.filter((x) => isN(x.relvol)).sort((a, b) => b.relvol - a.relvol).slice(0, 4); return q.length ? 'volume 2× the 20-day average · ' + q.map((x) => x.symbol + ' ' + N(x.relvol, 1) + '×').join(', ') : 'volume data arrives with the new format'; });

    dash.draw(k + '-ctl', (el) => {
      if (el.childElementCount) return; const st = state[id];
      const mk = (label, key, val) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.k = key; b.dataset.v = val; b.setAttribute('aria-pressed', String(st[key] === val));
        b.addEventListener('click', () => { st[key] = val; el.querySelectorAll('button[data-k="' + key + '"]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === val))); [k + '-grid', k + '-tbl'].forEach((n) => window.TTredraw(n)); }); el.appendChild(b); };
      const lab = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
      lab('Colour:'); mk('Technical rating', 'color', 'score'); mk('Daily %', 'color', 'chg1d'); mk('Weekly %', 'color', 'chg1w');
      lab('Sort:'); mk('Rating', 'sort', 'score'); mk('RSI', 'sort', 'rsi'); mk('1D %', 'sort', 'chg1d'); mk('1W %', 'sort', 'chg1w'); mk('Volume', 'sort', 'relvol'); mk('A–Z', 'sort', 'az');
      lab('Show:'); mk('All', 'filter', ''); mk('Positive', 'filter', 'pos'); mk('Negative', 'filter', 'neg'); mk('Oversold', 'filter', 'os'); mk('Overbought', 'filter', 'ob'); mk('Strong trend', 'filter', 'adx'); mk('Volume spike', 'filter', 'vol'); mk('Above the cloud', 'filter', 'cloud'); mk('Golden cross', 'filter', 'gc'); mk('Death cross', 'filter', 'dc'); mk('Near 52-week high', 'filter', 'hi');
    });
    const view = () => {
      const st = state[id]; let r = prep(id);
      const F = { pos: (x) => x.score >= 0.1, neg: (x) => x.score <= -0.1, os: (x) => isN(x.rsi) && x.rsi <= 30, ob: (x) => isN(x.rsi) && x.rsi >= 70, adx: (x) => isN(x.adx) && x.adx >= 25, vol: (x) => isN(x.relvol) && x.relvol >= 2, hi: (x) => isN(x.hi52) && x.hi52 >= -5, cloud: (x) => x.ichimoku === 1, gc: (x) => x.cross === 'golden', dc: (x) => x.cross === 'death' }[st.filter];
      if (F) r = r.filter(F);
      const g = (x, key) => isN(x[key]) ? x[key] : -1e9;
      return r.sort(st.sort === 'az' ? (a, b) => a.symbol.localeCompare(b.symbol) : (a, b) => g(b, st.sort) - g(a, st.sort) || g(b, 'rsi') - g(a, 'rsi'));
    };
    dash.draw(k + '-grid', (el) => {
      el.replaceChildren(); const r = view(), st = state[id];
      if (!prep(id).length) return el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'No heat-map data (data/' + id + '.txt).' }));
      if (!r.length) return el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'No stock fits this filter.' }));
      r.forEach((x) => {
        const t = document.createElement('div'); t.className = 'ht-tile'; t.style.background = st.color === 'score' ? COLOR(x.score) : CHG_COLOR(x[st.color]);
        const votes = VOTES.filter(([v]) => isN(x[v])).map(([v, n]) => n + ' ' + (x[v] > 0 ? '▲' : x[v] < 0 ? '▼' : '•')).join(' · ');
        t.title = x.symbol + (x.name ? ' · ' + x.name : '') + '\nFiyat ' + N(x.price) + ' · 1D ' + PC(x.chg1d) + ' · 1W ' + PC(x.chg1w) + ' · 1M ' + PC(x.chg1m) +
          '\nRating ' + N(x.score, 2) + ' (' + LABEL(x.score) + ')' + (x.full ? ' · trend ' + N(x.ma_rating, 2) + ' / oscillator ' + N(x.osc_rating, 2) : '') +
          '\nRSI ' + N(x.rsi, 1) + (x.zone ? ' (' + x.zone + ')' : '') + (isN(x.stoch_k) ? ' · Stok %K ' + N(x.stoch_k, 0) : '') + (isN(x.cci) ? ' · CCI ' + N(x.cci, 0) : '') + (isN(x.adx) ? ' · ADX ' + N(x.adx, 0) : '') + (isN(x.mfi) ? ' · MFI ' + N(x.mfi, 0) : '') +
          (isN(x.ichimoku) ? '\nIchimoku: ' + (x.ichimoku > 0 ? 'above the cloud' : x.ichimoku < 0 ? 'below the cloud' : 'inside the cloud') + (isN(x.psar) ? ' · SAR ' + N(x.psar) + (x.price > x.psar ? ' (below, rising)' : ' (above, falling)') : '') : '') + (x.cross ? '\n' + (x.cross === 'golden' ? 'Golden cross: SMA50 crossed above SMA200 in the last 10 days' : 'Death cross: SMA50 crossed below SMA200 in the last 10 days') : '') +
          '\n20G ' + PC(x.vs20) + ' · 50G ' + PC(x.vs50) + (isN(x.vs200) ? ' · 200G ' + PC(x.vs200) : '') + (isN(x.turnover) ? '\nCiro ' + N(x.turnover / 1e6, 0) + 'm ' + (id === 'heat_usx' ? '$' : 'TL') + (isN(x.relvol_adj) ? ' · volume vs session ' + N(x.relvol_adj, 1) + '× avg' : '') : '') + (isN(x.relvol) ? '\nHacim ' + N(x.relvol, 1) + '× avg · from 52W high ' + PC(x.hi52) + ' · ATR %' + N(x.atrp, 1) : '') + (votes ? '\n' + votes : '');
        t.title = x.symbol + (x.name ? ' · ' + x.name : '') + ' · ' + LABEL(x.score) + ' ' + N(x.score, 2) + ' · RSI ' + N(x.rsi, 0) + '\nClick: stock card';
        const s = document.createElement('b'); s.textContent = x.symbol;
        const v = document.createElement('span'); v.textContent = st.color === 'score' ? (x.full ? LABEL(x.score).replace('Strong positive', 'Positive +').replace('Strong negative', 'Negative −') : 'RSI ' + N(x.rsi, 0)) : PC(x[st.color]);
        const z = document.createElement('i'); z.textContent = 'RSI ' + N(x.rsi, 0) + (isN(x.chg1d) && st.color === 'score' ? ' · ' + PC(x.chg1d) : '');
        t.append(s, v, z); if (x.zone) t.classList.add(x.rsi >= 70 ? 'ob' : 'os'); if (isN(x.relvol) && x.relvol >= 2) t.classList.add('vol'); el.appendChild(t);
      });
    });
    dash.draw(k + '-breadth', (el) => {
      const r = prep(id).filter((x) => x.full); if (!r.length) return el.replaceChildren(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'The per-indicator breakdown arrives with the 10-indicator data.' }));
      TT.hbars(el, VOTES.map(([v, n]) => { const q = r.filter((x) => isN(x[v])); return { label: n, v: q.length ? (cnt(q, (x) => x[v] > 0) - cnt(q, (x) => x[v] < 0)) / q.length * 100 : 0 }; }), { lw: 110, rh: 20, fmt: (v) => (v > 0 ? '+' : '') + N(v, 0) + ' net %' });
    });
    dash.draw(k + '-tbl', (tb) => {
      tb.replaceChildren();
      view().forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
        const ud = (td, v) => { td.classList.toggle('up', isN(v) && v > 0); td.classList.toggle('dn', isN(v) && v < 0); return td; };
        const s = c(x.symbol, 'hi'); s.style.fontWeight = 700; s.title = (x.name || '') + ' · click: stock card'; c(N(x.price), 'r yl');
        ud(c(PC(x.chg1d), 'r'), x.chg1d); ud(c(PC(x.chg1w), 'r'), x.chg1w); ud(c(PC(x.chg1m), 'r'), x.chg1m);
        const sc = c(isN(x.score) ? (x.score > 0 ? '+' : '') + N(x.score, 2) : '—', 'r'); sc.style.background = COLOR(x.score); sc.style.color = '#fff'; sc.title = LABEL(x.score);
        const rs = c(N(x.rsi, 0), 'r'); if (isN(x.rsi)) rs.classList.add(x.rsi >= 70 ? 'dn' : x.rsi <= 30 ? 'up' : 'x');
        c(N(x.stoch_k, 0), 'r mu'); c(N(x.cci, 0), 'r mu'); const ad = c(isN(x.adx) ? N(x.adx, 0) + (x.pdi > x.mdi ? '▲' : '▼') : '—', 'r mu'); if (isN(x.adx) && x.adx >= 25) ad.classList.add(x.pdi > x.mdi ? 'up' : 'dn');
        ud(c(N(x.macd_hist, 2), 'r mu'), x.macd_hist); ud(c(PC(x.vs20), 'r'), x.vs20); ud(c(PC(x.vs50), 'r'), x.vs50); ud(c(PC(x.vs200), 'r'), x.vs200);
        c(isN(x.supertrend) ? (x.supertrend > 0 ? '▲' : '▼') : '—', 'r ' + (x.supertrend > 0 ? 'up' : x.supertrend < 0 ? 'dn' : 'mu'));
        c(isN(x.ichimoku) ? (x.ichimoku > 0 ? '▲' : x.ichimoku < 0 ? '▼' : '•') : '—', 'r ' + (x.ichimoku > 0 ? 'up' : x.ichimoku < 0 ? 'dn' : 'mu'));
        c(isN(x.psar) ? (x.price > x.psar ? '▲' : '▼') : '—', 'r ' + (isN(x.psar) ? (x.price > x.psar ? 'up' : 'dn') : 'mu'));
        const mf = c(N(x.mfi, 0), 'r mu'); if (isN(x.mfi)) mf.classList.add(x.mfi >= 80 ? 'dn' : x.mfi <= 20 ? 'up' : 'x');
        c(N(x.bbp, 2), 'r mu'); const rv = c(isN(x.relvol) ? N(x.relvol, 1) + '×' : '—', 'r'); if (x.relvol >= 2) rv.classList.add('yl');
        c(PC(x.hi52), 'r mu'); c(isN(x.atrp) ? N(x.atrp, 1) : '—', 'r mu'); c(x.trendTr, 'mu');
        const cr = c(x.cross === 'golden' ? 'Golden' : x.cross === 'death' ? 'Death' : '', x.cross === 'golden' ? 'up' : 'dn'); cr.title = x.cross ? 'SMA50 / SMA200 cross, last 10 days' : ''; });
    });
  });
})();
