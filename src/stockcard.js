// Stock card (modal): opens when a stock is clicked in Isı haritası › HMAP, NDX, BISTX, USX and TEMEL (tiles and table codes).
// Joins the technical row (data/heat_*.txt), the fundamental row (data/fa_bist / fa_ndx, BIST statements from KAP) and,
// for BIST, the fund ownership from data/fund_hold_top.txt. Same look as the fund card (src/fundx.js, .fu-card).
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const S = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 2) : '—';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const LABEL = (s) => !isN(s) ? '—' : s > 0.5 ? 'Strong positive' : s >= 0.1 ? 'Positive' : s <= -0.5 ? 'Strong negative' : s <= -0.1 ? 'Negative' : 'Neutral';
  const COLOR = (s) => !isN(s) ? '#2a2a2a' : s > 0.5 ? '#0f8a3c' : s >= 0.3 ? '#16723a' : s >= 0.1 ? '#22543a' : s > -0.1 ? '#3a3a3a' : s > -0.3 ? '#5c2a2a' : s > -0.5 ? '#8a2626' : '#c42020';
  const VOTES = [['v_sma20', 'SMA20'], ['v_sma50', 'SMA50'], ['v_sma200', 'SMA200'], ['v_st', 'Supertrend'], ['v_adx', 'ADX/DMI'], ['v_ichi', 'Ichimoku'], ['v_psar', 'Parabolic SAR'],
    ['v_rsi', 'RSI(14)'], ['v_stoch', 'Stochastic'], ['v_cci', 'CCI(20)'], ['v_macd', 'MACD'], ['v_mom', 'Momentum'], ['v_mfi', 'MFI(14)'], ['v_obv', 'OBV']];
  const HEAT = { hb: ['heat_bist', 'BIST 100', 'bist'], hx: ['heat_bistx', 'BIST ex-100', 'bist'], hn: ['heat_ndx', 'Nasdaq-100', 'us'], hu: ['heat_usx', 'US · ex-NDX', 'us'] };
  const rows = (id) => { const d = dash.data(id); return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const find = (id, s) => rows(id).find((r) => String(r.symbol) === s);
  const PER = (p) => { const m = /^(\d{4})\/(\d{2})$/.exec(String(p || '')); return m ? m[1] + '/' + ({ '03': 'Q1', '06': 'Q2', '09': 'Q3', '12': 'Q4' }[m[2]] || m[2]) : '—'; };

  function locate(sym, ctx) {
    // ctx: 'bist' | 'us' | '' ; technical row from the matching heat files, fundamentals from fa_*
    const order = ctx === 'us' ? ['hn', 'hu', 'hb', 'hx'] : ['hb', 'hx', 'hn', 'hu'];
    let tech = null, src = null;
    for (const k of order) { const r = find(HEAT[k][0], sym); if (r) { tech = r; src = HEAT[k]; break; } }
    const U = window.FAusall;
    if (!tech && U && U.tech(sym) && ctx !== 'bist') { tech = U.tech(sym); src = ['usall', 'US · all stocks', 'us']; }
    const mkt = src ? src[2] : ctx || 'bist';
    const fa = find(mkt === 'us' ? 'fa_ndx' : 'fa_bist', sym) || (mkt === 'us' && U ? U.fa(sym) : null) || (ctx ? null : find(mkt === 'us' ? 'fa_bist' : 'fa_ndx', sym));
    if (!tech && !fa) return null;
    return { sym, tech, src, fa, mkt, cur: mkt === 'us' ? '$' : 'TL' };
  }

  // −1…+1 gauge with a marker
  const gauge = (v, lab) => '<div class="sc-g"><div class="sc-gl">' + esc(lab) + '</div><div class="sc-gb"><span style="left:' + (isN(v) ? (v + 1) / 2 * 100 : 50) + '%;background:' + COLOR(v) + '"></span></div><div class="sc-gv" style="color:' + (isN(v) ? (v >= 0.1 ? 'var(--up)' : v <= -0.1 ? 'var(--dn)' : 'var(--tx)') : 'var(--mu)') + '">' + S(v) + ' <small>' + LABEL(v) + '</small></div></div>';
  const pill = (v, lab) => '<div class="sc-p"><span>' + esc(lab) + '</span><div><i style="width:' + (isN(v) ? Math.max(2, Math.min(100, v)) : 0) + '%;background:' + (isN(v) ? (v >= 60 ? '#16a34a' : v >= 40 ? '#a3a3a3' : '#dc2626') : '#333') + '"></i></div><b>' + N(v, 0) + '</b></div>';
  const tbl = (r) => '<table class="tb">' + r.map((x) => '<tr><td class="mu">' + x[0] + '</td><td class="r' + (x[2] ? ' ' + x[2] : '') + '">' + x[1] + '</td>' + (x.length > 3 ? '<td class="r mu">' + x[3] + '</td>' : '') + '</tr>').join('') + '</table>';
  const ud = (v) => isN(v) ? (v > 0 ? 'up' : v < 0 ? 'dn' : '') : '';
  const BN = (v, cur) => !isN(v) ? '—' : (cur === '$' ? '$' : '') + (Math.abs(v) >= 1e12 ? N(v / 1e12, 2) + 'tn' : Math.abs(v) >= 1e9 ? N(v / 1e9, 1) + 'bn' : N(v / 1e6, 0) + 'm') + (cur === '$' ? '' : ' TL');

  let box = null;
  function open(sym, ctx) {
    const o = locate(sym, ctx); if (!o) return false;
    if (!box) {
      box = document.createElement('div'); box.className = 'fu-card sc-card';
      box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.fu-x')) box.hidden = true; const g = e.target.closest('[data-sc-go]'); if (g) { box.hidden = true; if (window.TTshow) window.TTshow('funds', 'FHLD'); } });
      (document.querySelector('.bt') || document.body).appendChild(box);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box) box.hidden = true; });
    }
    const t = o.tech || {}, f = o.fa || {}, cur = o.cur;
    const name = t.name || f.name || '';
    const fund = isN(f.fscore) ? (f.fscore - 50) / 50 : null, tech = isN(t.rating) ? t.rating : null;
    const comb = isN(fund) && isN(tech) ? 0.5 * tech + 0.5 * fund : null;
    const vs = (ma) => isN(ma) && ma && isN(t.price) ? (t.price / ma - 1) * 100 : null;
    const price = isN(t.price) ? t.price : f.price;
    // header
    let h = '<div class="fu-in"><button class="fu-x" title="Kapat (Esc)">✕</button>' +
      '<div class="fu-h"><b>' + esc(sym) + '</b> ' + esc(name) + ' <a href="#" class="hi" data-dcf="' + esc(sym) + '" title="Open A · ANALYSIS › DCF for this stock" style="font-size:11px;margin-left:8px">DCF / analysis →</a></div>' +
      '<div class="fu-s">' + esc([f.sector, o.src ? o.src[1] : '', o.mkt === 'us' ? 'Nasdaq / NYSE' : 'Borsa İstanbul'].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="sc-top"><div class="sc-px">' + N(price) + ' <small>' + (cur === '$' ? 'USD' : 'TL') + '</small></div>' +
      [['1D', t.chg1d], ['1W', t.chg1w], ['1M', t.chg1m]].map(([l, v]) => '<div class="sc-ch"><span>' + l + '</span><b class="' + ud(v) + '">' + PC(v) + '</b></div>').join('') +
      (isN(f.mcap) ? '<div class="sc-ch"><span>Market cap</span><b>' + BN(f.mcap, cur) + '</b></div>' : '') +
      (isN(t.hi52) ? '<div class="sc-ch"><span>From 52W high</span><b class="' + ud(t.hi52) + '">' + PC(t.hi52) + '</b></div>' : '') + '</div>' +
      '<div class="sc-gs">' + gauge(comb, 'Combined (½ technical + ½ fundamental)') + gauge(tech, 'Technical rating') + gauge(fund, 'Fundamental score ' + (isN(f.fscore) ? N(f.fscore, 0) + '/100' : '')) + '</div><div class="sc-chart"></div>';
    // technical
    let L1 = '<div><h3>TECHNICAL</h3>';
    if (o.tech) {
      L1 += '<div class="sc-votes">' + VOTES.filter(([k]) => isN(t[k])).map(([k, n]) => '<span class="' + (t[k] > 0 ? 'up' : t[k] < 0 ? 'dn' : 'mu') + '">' + (t[k] > 0 ? '▲' : t[k] < 0 ? '▼' : '•') + ' ' + n + '</span>').join('') + '</div>' +
        tbl([['Trend / oscillator rating', S(t.ma_rating) + ' / ' + S(t.osc_rating)],
          ['RSI(14)', N(t.rsi, 1) + (isN(t.rsi) ? (t.rsi >= 70 ? ' · overbought' : t.rsi <= 30 ? ' · oversold' : '') : ''), isN(t.rsi) ? (t.rsi >= 70 ? 'dn' : t.rsi <= 30 ? 'up' : '') : ''],
          ['Stochastic %K · CCI · MFI', N(t.stoch_k, 0) + ' · ' + N(t.cci, 0) + ' · ' + N(t.mfi, 0)],
          ['ADX (+DI / −DI)', isN(t.adx) ? N(t.adx, 0) + ' (' + N(t.pdi, 0) + ' / ' + N(t.mdi, 0) + ')' + (t.adx >= 25 ? (t.pdi > t.mdi ? ' · strong uptrend' : ' · strong downtrend') : '') : '—'],
          ['MACD histogram', N(t.macd_hist, 3), ud(t.macd_hist)],
          ['Distance to the 20/50/200-day averages', PC(vs(t.ma20)) + ' / ' + PC(vs(t.ma50)) + ' / ' + PC(vs(t.ma200))],
          ['Ichimoku · Supertrend · SAR', (isN(t.ichimoku) ? (t.ichimoku > 0 ? 'above cloud' : t.ichimoku < 0 ? 'below cloud' : 'in cloud') : '—') + ' · ' + (isN(t.supertrend) ? (t.supertrend > 0 ? '▲' : '▼') : '—') + ' · ' + (isN(t.psar) ? (t.price > t.psar ? '▲ ' : '▼ ') + N(t.psar) : '—')],
          ['Bollinger %B · ATR %', N(t.bbp, 2) + ' · ' + N(t.atrp, 1)],
          ['Volume (against 20-day average)', isN(t.relvol) ? N(t.relvol, 1) + '×' : '—', isN(t.relvol) && t.relvol >= 2 ? 'yl' : ''],
          ['SMA50 / SMA200 cross', t.cross === 'golden' ? 'Golden cross (last 10 days)' : t.cross === 'death' ? 'Death cross (last 10 days)' : '—', t.cross === 'golden' ? 'up' : t.cross === 'death' ? 'dn' : ''],
          ['Trend', esc({ 'yükseliş': 'rising', 'düşüş': 'falling', yatay: 'flat' }[t.trend] || t.trend || '—')]]);
    } else L1 += '<p class="note">This stock is not in the technical heat-map universe.</p>';
    L1 += '</div>';
    // fundamentals
    let R1 = '<div><h3>FUNDAMENTAL' + (f.fsrc === 'K' ? ' · KAP ' + PER(f.fper) + ' · trailing 12 months' : f.fsrc === 'T' ? ' · TradingView' : '') + '</h3>';
    if (o.fa) {
      R1 += '<div class="sc-ps">' + pill(f.s_val, 'Valuation') + pill(f.s_prof, 'Profitability') + pill(f.s_growth, 'Growth') + pill(f.s_health, 'Health') + pill(f.s_cash, 'Cash flow') + '</div>' +
        '<table class="tb"><thead><tr><th></th><th class="r">Stock</th><th class="r">Sector median</th></tr></thead>' +
        [['P/E', N(f.pe, 1), N(f.sec_pe, 1)], ['P/B', N(f.pb, 2), N(f.sec_pb, 2)], ['EV/EBITDA', N(f.ev_ebitda, 1), N(f.sec_ev, 1)], ['PEG', N(f.peg, 2), ''], ['P/S · P/FCF', N(f.ps, 2) + ' · ' + N(f.p_fcf, 1), '']]
          .map(([a, b, c]) => '<tr><td class="mu">' + a + '</td><td class="r">' + b + '</td><td class="r mu">' + c + '</td></tr>').join('') + '</table>' +
        tbl([['ROE · ROA · ROIC', PC(f.roe) + ' · ' + PC(f.roa) + ' · ' + PC(f.roic)],
          ['Gross · operating · net margin', PC(f.gross_margin) + ' · ' + PC(f.op_margin) + ' · ' + PC(f.net_margin)],
          ['Revenue / profit growth', PC(f.rev_g) + ' / ' + PC(f.eps_g), ud(f.eps_g)],
          ['Debt / equity · current ratio', N(f.de, 2) + ' · ' + N(f.cr, 2)],
          ['Dividend yield', PC(f.dy, 2)],
          ['Piotroski F · Altman Z', N(f.piotroski, 0) + '/9 · ' + N(f.altman, 1)]].concat(f.fsrc === 'K' ? [
          ['Net profit (12M) · last quarter', BN(f.net_ttm) + ' · ' + BN(f.q_net), ud(f.net_ttm)],
          ['Sales · EBITDA (12M)', BN(f.sales_ttm) + ' · ' + BN(f.ebitda_ttm)],
          ['Equity · net debt', BN(f.equity) + ' · ' + BN(f.net_debt)],
          ['Net FX position / equity · export share', PC(f.fxpos, 0) + ' · ' + (isN(f.exp_share) ? N(f.exp_share, 0) + '%' : '—'), isN(f.fxpos) && f.fxpos <= -50 ? 'dn' : '']] : [])
          .concat(isN(f.cfo_ttm) ? [
            ['Operating cash flow · capex', BN(f.cfo_ttm) + ' · ' + BN(f.capex_ttm), ud(f.cfo_ttm)],
            ['Free cash flow · FCF yield', BN(f.fcf_ttm) + ' · ' + PC(f.fcf_yield), ud(f.fcf_ttm)],
            ['OCF / net profit · OCF / EBITDA', (isN(f.cfo_ni) ? N(f.cfo_ni, 2) + '×' : '—') + ' · ' + (isN(f.cash_conv) ? N(f.cash_conv, 0) + '%' : '—'), isN(f.cfo_ni) ? (f.cfo_ni >= 1 ? 'up' : f.cfo_ni < 0.5 ? 'dn' : '') : ''],
            ['Net debt / EBITDA · interest cover', (isN(f.nd_ebitda) ? (f.nd_ebitda < 0 ? 'net nakit' : N(f.nd_ebitda, 1) + '×') : '—') + ' · ' + (isN(f.int_cov) ? N(f.int_cov, 1) + '×' : '—')],
            ['Last-quarter net profit / sales (y/y)', (TTturn(f.q_turn) || PC(f.q_net_yoy, 0)) + ' / ' + PC(f.q_sales_yoy, 0), f.q_turn === 'zarardan kâra' ? 'up' : f.q_turn === 'kârdan zarara' ? 'dn' : ud(f.q_net_yoy)],
            ['Cash-flow score', isN(f.cf_score) ? N(f.cf_score, 0) + '/100' : '—', isN(f.cf_score) ? (f.cf_score >= 60 ? 'up' : f.cf_score <= 40 ? 'dn' : '') : '']] : []));
    } else R1 += '<p class="note">' + (o.mkt === 'us' ? 'No fundamental data for this stock yet (US fundamentals: Nasdaq-100 and, in Equities › FA › US companies, every US company).' : 'No fundamental data for this stock.') + '</p>';
    R1 += '</div>';
    // fund ownership (BIST)
    let F1 = '';
    const fh = o.mkt === 'bist' ? find('fund_hold_top', sym) : null;
    if (fh) {
      const hs = String(fh.holders || '').split(',').filter(Boolean).map((x) => x.split(':'));
      F1 = '<h3>HELD BY FUNDS · KAP PORTFOLIO REPORTS</h3><div class="sc-top"><div class="sc-ch"><span>Value held by funds</span><b>' + BN(fh.value) + '</b></div><div class="sc-ch"><span>Funds holding</span><b>' + N(fh.funds, 0) + '</b></div>' +
        (isN(f.mcap) && f.mcap > 0 ? '<div class="sc-ch"><span>Share of market cap</span><b>' + N(fh.value / f.mcap * 100, 2) + '%</b></div>' : '') +
        '<div class="sc-ch"><span>Largest weight</span><b>' + hs.map(([c, w]) => esc(c) + ' ' + N(+w, 1) + '%').join(' · ') + '</b></div></div>' +
        '<p class="note"><a href="#" data-sc-go="1">All funds holding this stock: Funds &amp; ETFs › FHLD ↗</a></p>';
    }
    const links = o.mkt === 'us'
      ? '<a href="https://www.tradingview.com/symbols/' + encodeURIComponent(sym) + '/" target="_blank" rel="noopener">TradingView ↗</a>'
      : '<a href="https://www.tradingview.com/symbols/BIST-' + encodeURIComponent(sym) + '/" target="_blank" rel="noopener">TradingView ↗</a> · <a href="https://www.kap.org.tr/tr/arama/' + encodeURIComponent(sym) + '" target="_blank" rel="noopener">KAP ↗</a> · <a href="https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/sirket-karti.aspx?hisse=' + encodeURIComponent(sym) + '" target="_blank" rel="noopener">İş Yatırım company card ↗</a>';
    h += '<div class="fu-g">' + L1 + R1 + '</div>' + F1 + '<p class="note">' + links + '</p>' +
      '<p class="note">Technical: daily closes, 14 indicators, TradingView Technical Ratings rules (−1…+1). Fundamental: 0–100 percentile within the pool; BIST financials from KAP reports. Combined score = ½ technical + ½ (fundamental − 50) / 50.</p></div>';
    box.innerHTML = h; box.hidden = false; box.scrollTop = 0;
    const ch = box.querySelector('.sc-chart'); if (ch && window.STchart) window.STchart(ch, sym);
    if (window.ETFH && o.mkt === 'us') window.ETFH.load().then(() => { const H = window.ETFH.holders(sym); if (!H.length || box.hidden || box.__sym !== sym) return;
      const tot = H.reduce((a, h) => a + (h.usd || 0), 0), d = document.createElement('div');
      d.innerHTML = '<h3>HELD BY ETFs · TOP-10 POSITIONS</h3><div class="sc-top"><div class="sc-ch"><span>ETFs holding it</span><b>' + H.length + '</b></div><div class="sc-ch"><span>Held through ETFs (est.)</span><b>' + BN(tot) + '</b></div>' +
        '<div class="sc-ch"><span>Largest</span><b>' + H.slice(0, 6).map((h) => esc(h.e) + ' ' + N(h.w * 100, 1) + '%').join(' · ') + '</b></div></div><p class="note"><a href="#" data-sc-etf="1">All ETFs holding it: Equities › OPT › ETF holdings ↗</a></p>';
      const anchor = box.querySelector('.fu-g'); if (anchor) anchor.after(d);
      d.querySelector('[data-sc-etf]').onclick = (e) => { e.preventDefault(); box.hidden = true; if (window.TTshow) window.TTshow('equity', 'OPT'); setTimeout(() => { const b = document.querySelector('[data-uni-btn="ETFH"]'); if (b) b.click(); }, 80); }; }).catch(() => {});
    box.__sym = sym;
    return true;
  }
  window.STcard = open;

  // clicks in the heatmap tab: tiles (first <b> is the code) and table rows (first cell)
  document.addEventListener('click', (e) => {
    const sec = e.target.closest && e.target.closest('#equity .fsub[data-fn="HMAP"], #equity .fsub[data-fn="FA"], #heat'); if (!sec) return;
    let sym = '', host = null;
    const tile = e.target.closest('.ht-tile');
    if (tile) { const b = tile.querySelector('b'); sym = b ? b.textContent.trim() : ''; host = tile.parentElement; }
    else {
      const td = e.target.closest('td'); if (!td) return;
      const tr = td.parentElement; if (!tr || !tr.parentElement || tr.parentElement.tagName !== 'TBODY') return;
      sym = (tr.cells[0].textContent || '').trim(); host = tr.parentElement;
      if (td !== tr.cells[0] && !td.classList.contains('hi')) return; // only the code cell, so other cells stay selectable
    }
    if (!/^[A-Z0-9.\-]{1,8}$/.test(sym)) return;
    const d = (host && host.closest('[data-draw]') || host || {}).dataset || {};
    const k = String(d.draw || '').slice(0, 2);
    let ctx = HEAT[k] ? HEAT[k][2] : '';
    if (!ctx && /^fa/.test(d.draw || '')) ctx = window.FAuni && /^(ndx|usall)$/.test(window.FAuni()) ? 'us' : 'bist';
    if (open(sym, ctx)) e.preventDefault();
  });
})();
