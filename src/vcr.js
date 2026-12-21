// A · ANALYSIS › VCR: value creation. ROIC, RONIC and WACC, realised growth, actual vs required reinvestment, the
// enterprise-to-equity bridge and the debt tax shield (APV) over time, for one company, one sector or a whole exchange,
// always placed against its sector and exchange (median, quartiles, percentile).
// Data: data/dcf/vc.json (scripts/valcr.py, run after scripts/dcfdata.py in the DCF workflow). The company's forward APV and
// model bridge come from the DCF engine (window.TTdcfCompute in analiz.js), with the DCF page's assumptions.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LOC = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const pc = (v, d) => isN(v) ? '%' + nf(v, d == null ? 1 : d) : '—';
  const sg = (v, d) => isN(v) ? (v > 0 ? '+' : '') + nf(v, d == null ? 1 : d) : '—';
  const mn = (v) => isN(v) ? nf(v, Math.abs(v) >= 1e4 ? 0 : 1) : '—';
  const tone = (v, lo, hi) => !isN(v) ? '' : v > (hi || 0) ? 'up' : v < (lo || 0) ? 'dn' : '';
  const C = { co: '#ffa028', ro: '#3cc8f0', med: '#e8e8e8', q: '#444', ex: '#8a8a8a', w: '#ff6b9a', req: '#c86bff' };
  let WANT = null; try { const h = (location.hash.match(/[#&]vcr=([^&]+)/) || [])[1]; if (h) WANT = decodeURIComponent(h); } catch (e) { /* ignore */ }
  const S = { d: null, err: null, m: 'BIST', sec: '', u: '', q: '', subj: null, eng: null, sort: ['roic_r', -1], from: 0 };
  try { S.from = +sessionStorage.getItem('vc-from') || 0; } catch (e) { /* ignore */ }
  const CSS = `.vc-grid{display:grid;grid-template-columns:300px 1fr;gap:4px;align-items:start}@media(max-width:900px){.vc-grid{grid-template-columns:1fr}}
.vc-pick .bd{padding:6px}.vc-pick select,.vc-pick input{font:inherit;font-size:11px;background:#000;color:var(--yl);border:1px solid #3a3a3a;padding:3px 5px;width:100%;margin-bottom:4px}
.vc-seg{display:flex;gap:2px;margin-bottom:4px}.vc-seg button,.vc-btn{font:inherit;font-size:10px;background:#141414;color:var(--mu);border:1px solid #2a2a2a;padding:3px 7px;cursor:pointer}
.vc-seg button[aria-pressed=true]{background:var(--am);color:#000;border-color:var(--am)}.vc-btn{color:var(--am);width:100%;text-align:left;margin-bottom:3px}.vc-btn:hover{border-color:var(--am)}
.vc-list{max-height:560px;overflow:auto;border-top:1px solid #222}.vc-list div{display:grid;grid-template-columns:62px 1fr 52px;gap:4px;padding:2px 3px;cursor:pointer;font-size:11px;border-bottom:1px solid #161616}
.vc-list div:hover,.vc-list div.on{background:#1d1505}.vc-list b{color:var(--am)}.vc-list span{color:var(--mu);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.vc-list i{font-style:normal;text-align:right}
.vc-hd{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;padding:6px 8px;border:1px solid var(--ln);background:#0b0b0b;margin-bottom:4px}.vc-hd .t{font-size:15px;color:var(--am);font-weight:700}.vc-hd .s{color:var(--mu);font-size:11px}
.vc-g2{display:grid;grid-template-columns:1fr 1fr;gap:4px}@media(max-width:1100px){.vc-g2{grid-template-columns:1fr}}
.vc-read{margin:4px 0 0;padding-left:16px;font-size:11.5px;line-height:1.55}.vc-tb td.r,.vc-tb th.r{text-align:right}.vc-tb tr.tot td{border-top:1px solid #444;color:var(--yl);font-weight:700}.vc-tb tr.sub td{color:var(--mu)}
.vc-tb th[data-k]{cursor:pointer}.vc-tb tr[data-s]{cursor:pointer}.vc-tb tr[data-s]:hover{background:#1d1505}`;

  // ---------------------------------------------------------------- data access
  const Y = () => S.d.years;
  const NS = () => S.d.years.length + 1;                 // year slots + LTM
  const LT = () => S.d.years.length;                     // index of the LTM slot
  const xOf = (i, ltm) => i < LT() ? new Date(Date.UTC(Y()[i], 11, 31)) : ltm ? new Date(Date.UTC(Math.floor(ltm), Math.round((ltm % 1) * 12) - 1, 28)) : null;
  const pts = (a, ltm, clip) => (a || []).map((y, i) => ({ x: xOf(i, ltm), y: isN(y) ? (clip ? Math.max(clip[0], Math.min(clip[1], y)) : y) : null })).filter((p) => p.x && p.y != null && p.x.getUTCFullYear() >= S.from);
  const sub = (a, b) => (a || []).map((x, i) => isN(x) && b && isN(b[i]) ? x - b[i] : null);
  const medOf = (xs) => { const v = xs.filter(isN).sort((p, q) => p - q); return v.length ? v[v.length >> 1] : null; };
  const lastI = (a) => { for (let i = (a || []).length - 1; i >= 0; i--) if (isN(a[i])) return i; return -1; };
  const lastV = (a) => { const i = lastI(a); return i >= 0 ? a[i] : null; };
  const grp = (m, sec) => S.d.agg[sec ? m + '|' + sec : m];
  const members = (m, sec) => Object.entries(S.d.co).filter(([, c]) => !c.fin && c.m === m && (!sec || c.sec === sec));
  const UNI = { BIST: [['', 'All'], ['BIST100', 'BIST 100'], ['BISTX', 'BIST Tüm-100']], US: [['', 'All'], ['NDX', 'Nasdaq-100'], ['USX', 'US large caps'], ['USALL', 'Other US · mid, small & micro']] };
  const LIST = () => window.TTdcfList || null;   // DCF stock list (has the universe tag) as a fallback for older vc.json
  const uOf = (s, c) => c.u || (() => { const l = LIST(); const r = l && l.find((x) => x.s === s); return r ? r.u : ''; })();
  function pctile(k, i, m, sec, v) {
    const xs = members(m, sec).map(([, c]) => c[k] && c[k][i]).filter(isN); if (!isN(v) || xs.length < 3) return null;
    return Math.round(xs.filter((x) => x < v).length / xs.length * 100);
  }
  window.TTvcCSS = CSS;  // shared with FCST (fcst.js)
  const KEYL = { roic_r: 'ROIC (real)', ronic_r: 'RONIC (real, incremental)', g_r: 'Revenue growth (real)', rr: 'Reinvestment rate, actual', rr_req: 'Reinvestment rate, required (g / ROIC)', ts_n: 'Interest tax shield / NOPAT' };

  // ---------------------------------------------------------------- shell
  let ROOT = null;
  dash.draw('vc-root', (el) => {
    if (ROOT === el && el.firstChild) { if (S.subj && !/^etf/.test(S.subj.t)) charts(); return; }
    ROOT = el;
    if (!document.getElementById('vc-css')) { const st = document.createElement('style'); st.id = 'vc-css'; st.textContent = CSS; document.head.appendChild(st); }
    el.innerHTML = '<div class="vc-grid"><div class="pn vc-pick"><h2><span class="n">VCR</span>Company, sector or exchange</h2><div class="bd" id="vc-pick">loading…</div></div><div id="vc-main"></div></div>';
    $('#vc-main').innerHTML = '<div class="pn"><div class="bd"><p class="note">Value creation: does the company earn more on its capital (ROIC) than that capital costs (WACC), does new capital earn enough (RONIC), is it reinvesting what its growth requires, and what growth does the price today (P/E, EV/NOPAT) already assume? BIST history from FY2009. Pick a company, a sector or a whole exchange on the left.</p></div></div>';
    fetch('data/dcf/vc.json?v=' + new Date().toISOString().slice(0, 13), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('vc.json · HTTP ' + r.status); return r.json(); }).then((d) => {
      Object.values(d.co).forEach((c) => { if (c.o) { [...d.keys, ...d.amt].forEach((k) => { if (c[k]) c[k] = Array(c.o).fill(null).concat(c[k]); }); delete c.o; } });
      S.d = d; pick();
      if (!window.TTdcfList && !Object.values(d.co).some((c) => c.u)) fetch('data/dcf/list.json', { cache: 'no-cache' }).then((r) => r.json()).then((l) => { window.TTdcfList = window.TTdcfList || l.rows; pick(); }).catch(() => {});
      const k = WANT; if (k && /^ETF:/.test(k)) { S.m = 'ETF'; pick(); openEtf(k.slice(4)); } else if (k === 'ETF') { S.m = 'ETF'; pick(); openEtfAll(); } else if (k && S.d.co[k]) openCo(k); else if (k && S.d.agg[k]) openGrp(...k.split('|')); else openGrp('BIST');
    }).catch((e) => { $('#vc-pick').innerHTML = `<p class="note">No value-creation data yet (${esc(e.message)}). The DCF data workflow builds data/dcf/vc.json.</p>`; });
  });

  function pick() {
    if (S.m === 'ETF') return pickEtf();
    const secs = [...new Set(members(S.m).map(([, c]) => c.sec).filter(Boolean))].sort();
    const fold = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
    const q = fold(S.q);
    const list = members(S.m, S.sec).filter(([s, c]) => (!S.u || uOf(s, c) === S.u) && (!q || fold(s).includes(q) || fold(c.n).includes(q))).sort((a, b) => (b[1].mc || 0) - (a[1].mc || 0));
    const on = S.subj && S.subj.t === 'co' ? S.subj.k : null;
    $('#vc-pick').innerHTML = `<div class="vc-seg">${MKTS()}</div>
      <div class="vc-seg" style="flex-wrap:wrap">${UNI[S.m].map(([u, l]) => `<button data-u="${u}" aria-pressed="${S.u === u}">${l}</button>`).join('')}</div>
      <select id="vc-sec"><option value="">All sectors</option>${secs.map((s) => `<option${s === S.sec ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
      <button class="vc-btn" data-g="${S.m}">▸ Analyse the whole exchange (${grp(S.m) ? grp(S.m).n : 0} companies)</button>
      ${S.sec ? `<button class="vc-btn" data-g="${S.m}|${esc(S.sec)}">▸ Analyse the sector: ${esc(S.sec)} (${grp(S.m, S.sec) ? grp(S.m, S.sec).n : 0})</button>` : ''}
      <input id="vc-q" placeholder="search company / ticker" value="${esc(S.q)}">
      <div class="vc-list">${list.slice(0, 400).map(([s, c]) => { const r = lastV(c.roic_r), w = c.w && c.w.wacc_r; return `<div data-s="${s}"${s === on ? ' class="on"' : ''} title="${esc(c.n)} · ${esc(c.sec)}"><b>${s}</b><span>${esc(c.n)}</span><i class="${tone(isN(r) && isN(w) ? r - w : null)}">${pc(r, 1)}</i></div>`; }).join('') || `<p class="note" style="padding:6px">${S.u === 'USALL' ? 'Diğer ABD hisselerinin (orta, küçük, mikro; ~3.300 şirket) mali tabloları DCF veri işiyle her çalışmada ~40 dakikalık dilimlerle ekleniyor; liste kademeli olarak dolacak.' : 'Eşleşen şirket yok.'}</p>`}</div>
      <p class="note" style="margin-top:4px">Right column: latest real ROIC, green above the company's real WACC. Banks, insurers and holdings are valued on book equity (DCF › residual income) and are left out here.</p>`;
    const P = $('#vc-pick');
    P.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { S.m = b.dataset.m; S.sec = ''; S.u = ''; pick(); if (S.m === 'ETF') openEtfAll(); else openGrp(S.m); }; });
    P.querySelectorAll('[data-u]').forEach((b) => { b.onclick = () => { S.u = b.dataset.u; pick(); }; });
    $('#vc-sec').onchange = (e) => { S.sec = e.target.value; pick(); if (S.sec) openGrp(S.m, S.sec); else openGrp(S.m); };
    P.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => openGrp(...b.dataset.g.split('|')); });
    const qi = $('#vc-q'); qi.oninput = () => { S.q = qi.value; const pos = qi.selectionStart; pick(); const n = $('#vc-q'); n.focus(); n.setSelectionRange(pos, pos); };
    P.querySelectorAll('.vc-list [data-s]').forEach((r) => { r.onclick = () => openCo(r.dataset.s); });
  }
  const MKTS = () => ['BIST', 'US', 'ETF'].map((m) => `<button data-m="${m}" aria-pressed="${S.m === m}">${m === 'BIST' ? 'Borsa İstanbul' : m === 'US' ? 'ABD (tüm borsalar)' : 'ETF'}</button>`).join('');
  const hash = (k) => { try { history.replaceState(null, '', '#analiz/VCR&vcr=' + encodeURIComponent(k)); } catch (e) { /* file:// */ } };

  // ---------------------------------------------------------------- company
  function openCo(sym) {
    const c = S.d.co[sym]; if (!c || c.fin) return;
    if (S.m !== c.m) { S.m = c.m; S.sec = ''; }
    S.subj = { t: 'co', k: sym, c, sec: grp(c.m, c.sec), ex: grp(c.m) }; S.eng = null; hash(sym); pick();
    const w = c.w, iR = lastI(c.roic_r), r = c.roic_r[iR], ron = lastV(c.ronic_r), spread = isN(r) && isN(w.wacc_r) ? r - w.wacc_r : null;
    const pR = pctile('roic_r', iR, c.m, c.sec, r);
    $('#vc-main').innerHTML = `<div class="vc-hd"><span class="t">${sym}</span><span>${esc(c.n)}</span><span class="s">${esc(c.sec)} · ${esc(c.ind)} · ${c.m === 'BIST' ? 'Borsa İstanbul' : 'US'} · amounts in ${c.cur} mn</span>
        <span class="s" style="margin-left:auto"><a href="#" data-dcf="${sym}">DCF valuation →</a></span></div>
      <div class="kv">${[['ROIC (REAL)', pc(r), (iR === LT() ? 'LTM' : 'FY' + Y()[iR]) + (isN(pR) ? ' · sector pctl ' + pR : ''), tone(spread)],
        ['WACC (REAL, TODAY)', pc(w.wacc_r), 'USD ' + pc(w.wacc) + ' · β ' + nf(w.beta, 2) + ' · D/V ' + pc(w.dw, 0)],
        ['ECONOMIC SPREAD', isN(spread) ? sg(spread) + ' pp' : '—', isN(spread) ? (spread > 0 ? 'creates value' : 'destroys value') : '', tone(spread)],
        ['RONIC (REAL)', pc(ron), 'return on new capital, 2–3y'],
        ['GROWTH (REAL)', pc(lastV(c.g_r)), 'revenue, latest year'],
        ['REINVESTMENT', pc(lastV(c.rr), 0), 'required ' + pc(lastV(c.rr_req), 0)]].map(([l, v, cc, t]) => `<div><div class="l">${l}</div><div class="v ${t || ''}">${v}</div><div class="c">${cc}</div></div>`).join('')}</div>
      ${panels()}`;
    readCo(); charts(); tables(); etfHolders(sym);
    if (window.TTdcfCompute) window.TTdcfCompute(sym).then((e) => { if (!S.subj || S.subj.k !== sym) return; S.eng = e; tables(); }).catch((e) => { const x = $('#vc-apv'); if (x) x.innerHTML = `<p class="note">DCF engine: ${esc(e.message)}</p>`; });
  }

  // ---------------------------------------------------------------- sector / exchange
  function openGrp(m, sec) {
    const a = grp(m, sec); if (!a) return;
    if (S.m !== m) S.m = m; if (sec && S.sec !== sec) S.sec = sec;
    S.subj = { t: sec ? 'sec' : 'ex', k: sec ? m + '|' + sec : m, m, secN: sec, a, sec: sec ? a : null, ex: grp(m) }; S.eng = null; hash(S.subj.k); pick();
    const L = (k) => lastV(a.med[k]), r = lastV(a.sum.roic), w = a.med.wacc_r[LT()];
    $('#vc-main').innerHTML = `<div class="vc-hd"><span class="t">${sec ? esc(sec) : m === 'BIST' ? 'Borsa İstanbul' : 'US market'}</span><span class="s">${sec ? (m === 'BIST' ? 'Borsa İstanbul' : 'US') + ' sector · ' : 'whole exchange · '}${a.n} non-financial companies · market cap ${nf(a.mc / 1e3, 0)} bn ${m === 'BIST' ? 'TRY' : 'USD'}</span></div>
      <div class="kv">${[['ROIC, AGGREGATE', pc(r), 'Σ NOPAT / Σ invested capital'], ['ROIC, MEDIAN', pc(L('roic_r')), 'IQR ' + pc(lastV(a.q1.roic_r)) + ' – ' + pc(lastV(a.q3.roic_r))],
        ['WACC, MEDIAN (REAL)', pc(w), 'today'], ['SPREAD (MEDIAN)', isN(L('roic_r')) && isN(w) ? sg(L('roic_r') - w) + ' pp' : '—', 'median ROIC − median WACC', tone(L('roic_r') - w)],
        ['GROWTH (REAL)', pc(lastV(a.sum.g)), 'aggregate revenue · median ' + pc(L('g_r'))], ['REINVESTMENT', pc(lastV(a.sum.rr), 0), 'aggregate · median required ' + pc(L('rr_req'), 0)]].map(([l, v, cc, t]) => `<div><div class="l">${l}</div><div class="v ${t || ''}">${v}</div><div class="c">${cc}</div></div>`).join('')}</div>
      ${panels()}
      <div class="pn" style="margin-top:4px"><h2><span class="n">VCR 7</span>Companies<span class="s">latest values · click a header to sort, a row to open the company</span></h2><div class="bd"><div class="tw" style="max-height:520px;overflow:auto"><table class="tb vc-tb sticky" id="vc-mem"></table></div></div></div>`;
    readGrp(); charts(); tables(); memTable();
  }

  function panels() {
    const co = S.subj.t === 'co';
    const per = [[0, 'All years'], [new Date().getUTCFullYear() - 10, 'Last 10y'], [new Date().getUTCFullYear() - 5, 'Last 5y']];
    return `<div class="vc-seg" id="vc-per" style="margin-top:4px">${per.map(([v, l]) => `<button data-f="${v}" aria-pressed="${S.from === v}">${l}</button>`).join('')}<span class="mu" style="font-size:10px;align-self:center;margin-left:6px">${S.subj.c && S.subj.c.m === 'US' || S.subj.m === 'US' ? 'US statements cover the last 4–5 fiscal years' : 'BIST: FY2009 → LTM · shaded: historical-cost years with 20%+ inflation (ROIC reads high) and the FY2022–23 switch to IAS 29'}</span></div>
    <div class="vc-g2" style="margin-top:4px">
      <div class="pn"><h2><span class="n">VCR 1</span>Returns vs cost of capital<span class="s">real, % · ${co ? 'company vs sector median and quartiles, exchange median' : 'aggregate, median and quartiles'}</span></h2><div class="bd"><div class="tt-chart" id="vc-c1" style="min-height:260px"></div><ul class="vc-read" id="vc-read"></ul></div></div>
      <div class="pn"><h2><span class="n">VCR 2</span>Realised growth<span class="s">real revenue growth, %</span></h2><div class="bd"><div class="tt-chart" id="vc-c2" style="min-height:260px"></div><p class="note">TRY: to FY2021 nominal growth deflated by average CPI; from FY2024 IAS 29 growth deflated by December CPI; FY2022–23 left out (basis switch). US: nominal less 2.3% long-run inflation.</p></div></div>
      <div class="pn"><h2><span class="n">VCR 3</span>Reinvestment: actual vs required<span class="s">% of NOPAT</span></h2><div class="bd"><div class="tt-chart" id="vc-c3" style="min-height:260px"></div><p class="note">Actual = change in invested capital / NOPAT (in this year's prices for TRY), so leased and acquired assets count, not only capex. Required = growth / ROIC (3-year averages): what the growth achieved would have needed at the return the business earns. Actual well above required: capital is going in faster than returns come out (or new capital earns less); below: growth from better returns or pricing. Clipped at −150% / +400%.</p></div></div>
      <div class="pn"><h2><span class="n">VCR 4</span>Debt tax shield (APV component)<span class="s">interest × tax rate, % of NOPAT</span></h2><div class="bd"><div class="tt-chart" id="vc-c4" style="min-height:260px"></div></div></div>
    </div>
    <div class="vc-g2" style="margin-top:4px">
      <div class="pn"><h2><span class="n">VCR 9</span>Economic spread &amp; economic profit<span class="s">ROIC − WACC (real, pp) · profit above the cost of capital</span></h2><div class="bd"><div class="tt-chart" id="vc-c5" style="min-height:240px"></div><div class="tw" id="vc-ep"></div></div></div>
      <div class="pn"><h2><span class="n">VCR 10</span>P/E and EV/NOPAT over time<span class="s">year-end price × today's share count ÷ earnings</span></h2><div class="bd"><div class="tt-chart" id="vc-c6" style="min-height:240px"></div><p class="note">P/E = market cap ÷ net income to parent (loss years and P/E above 200 left out). EV/NOPAT = (market cap + debt − cash − investments + minorities) ÷ NOPAT: the multiple the value-driver formula explains (VCR 11). BIST prices from 2007 (split-adjusted, so rights issues can distort older years); US from the weekly price file.</p></div></div>
    </div>
    <div class="pn" style="margin-top:4px"><h2><span class="n">VCR 11</span>What the price implies<span class="s">value driver: EV/NOPAT = (1 − g / RONIC) / (WACC − g), real</span></h2><div class="bd"><div class="tw" id="vc-imp"></div></div></div>
    <div class="vc-g2" style="margin-top:4px">
      <div class="pn"><h2><span class="n">VCR 5</span>Enterprise value → equity value<span class="s">bridge, ${co ? S.subj.c.cur : S.subj.m === 'BIST' ? 'TRY' : 'USD'} mn</span></h2><div class="bd"><div class="tw" id="vc-br"></div></div></div>
      <div class="pn"><h2><span class="n">VCR 6</span>${co ? 'APV over time' : 'Position'}<span class="s">${co ? 'unlevered value + tax shields, forecast years (DCF assumptions)' : 'latest values vs the exchange'}</span></h2><div class="bd"><div class="tw" id="vc-apv">${co ? '<p class="note">running the DCF engine…</p>' : ''}</div></div></div>
    </div>
    ${co ? '<div class="pn" style="margin-top:4px"><h2><span class="n">VCR 7</span>Where the company stands<span class="s">latest value vs its sector and exchange</span></h2><div class="bd"><div class="tw" id="vc-pos"></div></div></div>' : ''}
    <details class="nt"><summary>Definitions &amp; method</summary><p class="note">NOPAT = EBIT × (1 − 25%). Invested capital = total equity + financial debt (incl. leases where reported) − cash − short-term investments, averaged over the year. ROIC = NOPAT / invested capital; for TRY reports from FY2023 (IAS 29, inflation-adjusted) the ratio is already real and last year's capital is restated by the year's CPI first; historical-cost years to FY2021 (statements back to 2008) get the same restatement as an approximation, but fixed assets stay at old cost, so ROIC reads high when inflation is high (shaded years); FY2022 is stored as the restated IAS 29 comparative and is compared with neither neighbour. RONIC = change in NOPAT / change in invested capital over 3 years (2 if history is short), in this year's prices; skipped when capital moved less than 3%. WACC today = rf (US 10y) + β (Blume-adjusted regression) × (mature ERP + country risk premium = CDS × Damodaran equity/bond volatility ratio); Kd = rf + CDS + synthetic-rating spread from interest cover; weights at market value; converted to real with 2.3% US inflation, so it compares with real ROIC in both TRY and USD. WACC history (VCR 1, 9): each year-end's US 10y yield and Damodaran implied ERP, Turkey's country premium from its Moody's rating then (today's default spread for that rating × the volatility ratio), the company's current beta and rating spread, and debt weights at that year-end's market value; an approximation for comparing with ROIC through time. Economic profit = (ROIC − WACC) × average invested capital. P/E and EV/NOPAT use year-end prices × today's share count. Medians and quartiles are across the companies with a value that year; aggregates are sums of the same companies in both years. Companies reporting in USD (e.g. THY, Pegasus) are deflated like TRY reporters, which overstates their real growth. Source: KAP statements (İş Yatırım), SEC XBRL; market inputs as on the DCF page.</p></details>`;
  }

  // ---------------------------------------------------------------- charts
  function charts() {
    const s = S.subj; if (!s || !$('#vc-c1')) return;
    const co = s.t === 'co', c = s.c, a = s.a, ltm = co ? c.ltm : null;
    const ln = (name, color, values, o) => Object.assign({ name, color, values, width: 1.6 }, o || {});
    const band = (g, k, pre) => g ? [ln(pre + ' median', C.med, pts(g.med[k]), { dash: true, width: 1.4 }), ln(pre + ' Q1', C.q, pts(g.q1[k]), { dash: true, width: 1 }), ln(pre + ' Q3', C.q, pts(g.q3[k]), { dash: true, width: 1 })] : [];
    const exMed = (k) => s.ex && (co || s.t === 'sec') ? [ln('Exchange median', C.ex, pts(s.ex.med[k]), { dash: true, width: 1 })] : [];
    const fmt = { yFmt: (v) => nf(v, 0) + '%', tipFmt: (v) => nf(v, 1) + '%', height: 260, xTickFmt: (x) => (x.getUTCMonth() === 11 ? 'FY' : 'LTM ') + String(x.getUTCFullYear()).slice(2) };
    document.querySelectorAll('#vc-per button').forEach((b) => { b.onclick = () => { S.from = +b.dataset.f; try { sessionStorage.setItem('vc-from', S.from); } catch (e) { /* ignore */ } document.querySelectorAll('#vc-per button').forEach((x) => x.setAttribute('aria-pressed', x === b)); charts(); }; });
    const bist = (co ? c.m : s.m) === 'BIST';
    const bands = bist ? [...(S.d.hc || []).filter((y) => y <= 2021 && (S.d.cpi || {})[y] >= 20).map((y) => ({ y, color: 'rgba(255,160,40,0.10)' })), { y: 2022, color: 'rgba(255,255,255,0.07)' }, { y: 2023, color: 'rgba(255,255,255,0.07)' }]
      .filter((b) => b.y >= S.from).map((b) => ({ x0: new Date(Date.UTC(b.y, 6, 1)), x1: new Date(Date.UTC(b.y + 1, 5, 30)), color: b.color })) : [];
    const draw = (id, ser, o) => { const el = $(id); if (!el) return; const ss = ser.filter((x) => x.values.length); if (!ss.length) { el.innerHTML = '<p class="note">Not enough history.</p>'; return; }
      const xs = [...new Set(ss.flatMap((x) => x.values.map((p) => +p.x)))].sort((a, b) => a - b).map((t) => new Date(t));
      TT.chart(el, ss, Object.assign({ xTicks: xs, bands }, fmt, o || {})); };
    const W = co ? c.w.wacc_r : a.med.wacc_r[LT()];
    const wref = [];
    const mult = { yFmt: (v) => nf(v, 0) + 'x', tipFmt: (v) => nf(v, 1) + 'x', height: 240 };
    if (co) {
      draw('#vc-c1', [ln('ROIC ' + s.k, C.co, pts(c.roic_r, ltm), { width: 2.6, dots: true }), ln('WACC ' + s.k, C.w, pts(c.wh, ltm), { width: 2, dots: true }), ln('RONIC ' + s.k, C.ro, pts(c.ronic_r, ltm, [-100, 150]), { dots: true, width: 1.4 }), ...band(s.sec, 'roic_r', 'Sector ROIC'), ...exMed('roic_r')], { refs: wref });
      draw('#vc-c5', [ln('Spread ' + s.k, C.co, pts(sub(c.roic_r, c.wh), ltm, [-40, 60]), { width: 2.6, dots: true }), ln('Sector median spread', C.med, pts(s.sec && sub(s.sec.med.roic_r, s.sec.med.wh), null, [-40, 60]), { dash: true, width: 1.4 }), ln('Exchange median spread', C.ex, pts(s.ex && sub(s.ex.med.roic_r, s.ex.med.wh), null, [-40, 60]), { dash: true, width: 1 })], { refs: [{ y: 0, label: 'value line', color: '#666' }], yFmt: (v) => sg(v, 0), tipFmt: (v) => sg(v, 1) + ' pp', height: 240 });
      draw('#vc-c6', [ln('P/E ' + s.k, C.co, pts(c.pe, ltm, [0, 120]), { width: 2.6, dots: true }), ln('EV/NOPAT ' + s.k, C.ro, pts(c.evn, ltm, [0, 120]), { width: 1.6, dots: true }), ln('Sector median P/E', C.med, pts(s.sec && s.sec.med.pe), { dash: true, width: 1.4 }), ln('Exchange median P/E', C.ex, pts(s.ex && s.ex.med.pe), { dash: true, width: 1 })], mult);
      draw('#vc-c2', [ln('Growth ' + s.k, C.co, pts(c.g_r, ltm), { width: 2.6, dots: true }), ...band(s.sec, 'g_r', 'Sector'), ...exMed('g_r')], { refs: [{ y: 0, label: '', color: '#444' }] });
      draw('#vc-c3', [ln('Actual ' + s.k, C.co, pts(c.rr, ltm, [-150, 400]), { width: 2.6, dots: true }), ln('Required ' + s.k, C.req, pts(c.rr_req, ltm, [-150, 400]), { width: 1.8, dots: true }), ln('Sector median, actual', C.med, pts(s.sec && s.sec.med.rr, null, [-150, 400]), { dash: true, width: 1.2 }), ln('Sector median, required', C.ex, pts(s.sec && s.sec.med.rr_req, null, [-150, 400]), { dash: true, width: 1 })], { refs: [{ y: 0, label: '', color: '#444' }] });
      draw('#vc-c4', [ln('Tax shield / NOPAT ' + s.k, C.co, pts(c.ts_n, ltm), { width: 2.6, dots: true }), ...band(s.sec, 'ts_n', 'Sector'), ...exMed('ts_n')]);
    } else {
      const P = s.t === 'sec' ? 'Sector' : 'Exchange';
      draw('#vc-c1', [ln('ROIC aggregate', C.co, pts(a.sum.roic), { width: 2.6, dots: true }), ln('WACC median', C.w, pts(a.med.wh), { width: 2, dots: true }), ln('RONIC median', C.ro, pts(a.med.ronic_r, null, [-100, 150]), { dots: true, width: 1.4 }), ...band(a, 'roic_r', P + ' ROIC'), ...exMed('roic_r')], { refs: wref });
      draw('#vc-c5', [ln('Aggregate ROIC − median WACC', C.co, pts(sub(a.sum.roic, a.med.wh), null, [-40, 60]), { width: 2.6, dots: true }), ln('Median ROIC − median WACC', C.med, pts(sub(a.med.roic_r, a.med.wh), null, [-40, 60]), { dash: true, width: 1.4 }), ...(s.t === 'sec' ? [ln('Exchange (median)', C.ex, pts(sub(s.ex.med.roic_r, s.ex.med.wh), null, [-40, 60]), { dash: true, width: 1 })] : [])], { refs: [{ y: 0, label: 'value line', color: '#666' }], yFmt: (v) => sg(v, 0), tipFmt: (v) => sg(v, 1) + ' pp', height: 240 });
      draw('#vc-c6', [ln('P/E aggregate', C.co, pts(a.sum.pe, null, [0, 120]), { width: 2.6, dots: true }), ...band(a, 'pe', P + ' P/E'), ln('EV/NOPAT median', C.ro, pts(a.med.evn, null, [0, 120]), { width: 1.4, dots: true }), ...exMed('pe')], mult);
      draw('#vc-c2', [ln('Growth aggregate', C.co, pts(a.sum.g), { width: 2.6, dots: true }), ...band(a, 'g_r', P), ...exMed('g_r')], { refs: [{ y: 0, label: '', color: '#444' }] });
      draw('#vc-c3', [ln('Actual, aggregate', C.co, pts(a.sum.rr, null, [-150, 400]), { width: 2.6, dots: true }), ln('Actual, median', C.med, pts(a.med.rr, null, [-150, 400]), { dash: true, width: 1.4 }), ln('Required, median', C.req, pts(a.med.rr_req, null, [-150, 400]), { width: 1.8, dots: true })], { refs: [{ y: 0, label: '', color: '#444' }] });
      draw('#vc-c4', [ln('Tax shield / NOPAT, aggregate', C.co, pts(a.sum.ts_n), { width: 2.6, dots: true }), ...band(a, 'ts_n', P), ...exMed('ts_n')]);
    }
    epTable(); implied();
  }

  // ---------------------------------------------------------------- economic profit and the price's implied growth
  function epTable() {
    const s = S.subj, el = $('#vc-ep'); if (!s || !el) return;
    const co = s.t === 'co', src = co ? s.c : s.a.sum, cur = co ? s.c.cur : s.m === 'BIST' ? 'TRY' : 'USD';
    const idx = Y().map((y, i) => i).filter((i) => isN(src.ep[i]) && src.ep[i] !== 0 && Y()[i] >= S.from).slice(-7);
    if (co && isN(src.ep[LT()])) idx.push(LT());
    if (!idx.length) { el.innerHTML = ''; return; }
    const lab = (i) => i === LT() ? 'LTM' : 'FY' + String(Y()[i]).slice(2);
    const fy = idx.filter((i) => i !== LT()), cum = d3.sum(fy, (i) => src.ep[i]);
    const share = isN(src.nopat[idx[idx.length - 1]]) && src.nopat[idx[idx.length - 1]] > 0 ? src.ep[idx[idx.length - 1]] / src.nopat[idx[idx.length - 1]] * 100 : null;
    el.innerHTML = `<table class="tb vc-tb">${th(['', ...idx.map(lab), 'Σ FY'])}${tr(['Economic profit, ' + cur + ' mn', ...idx.map((i) => `<span class="${tone(src.ep[i])}">${mn(src.ep[i])}</span>`), `<b class="${tone(cum)}">${mn(cum)}</b>`])}${tr(['NOPAT', ...idx.map((i) => mn(src.nopat[i])), ''], 'sub')}</table>
      <p class="note">Economic profit = (ROIC − WACC) × invested capital: the profit left after paying for all the capital. Latest: ${pc(share, 0)} of NOPAT. ${co ? '' : 'Group: sum of the companies\' own economic profits. '}TRY amounts in each year's prices.</p>`;
  }
  function implied() {
    const s = S.subj, el = $('#vc-imp'); if (!s || !el) return;
    const co = s.t === 'co', c = s.c, a = s.a;
    const W = co ? c.w.wacc_r : a.med.wh[LT()], src = co ? c : a.sum;
    const rr = co ? c.roic_r : a.sum.roic, rs = rr.slice(0, LT() + 1).filter(isN).slice(-3), R = rs.length ? d3.mean(rs) : null;
    const nopat = isN(src.nopat[LT()]) ? src.nopat[LT()] : src.nopat[lastI(src.nopat.slice(0, LT()))];
    const ev = co ? c.w.ev : a.ev, M = isN(ev) && isN(nopat) && nopat > 0 ? ev / nopat : null;
    const pe = co ? c.pe[LT()] : a.sum.pe[LT()];
    const peH = medOf((co ? c.pe : a.sum.pe).slice(0, LT()).filter((x, i) => Y()[i] >= new Date().getUTCFullYear() - 6));
    const peS = co && s.sec ? s.sec.med.pe[LT()] : s.t === 'sec' && s.ex ? s.ex.med.pe[LT()] : null;
    if (!isN(W) || !isN(M)) { el.innerHTML = '<p class="note">Needs positive NOPAT, an enterprise value and a WACC.</p>'; return; }
    const w = W / 100, Rr = isN(R) ? R / 100 : null;
    const just = (g, ron) => g < w - 0.0025 && ron > 0 ? (1 - g / ron) / (w - g) : null;
    const gImp = (ron) => { const den = M - 1 / ron; return ron > 0 && den > 0 ? (M * w - 1) / den : null; };
    const ss = 1 / w, gv = 1 - ss / M;
    const gs = [0, 0.01, 0.02, 0.03, 0.04, 0.05].filter((g) => g < w - 0.0025);
    const rons = [['RONIC = WACC (no value created)', w], ...(isN(Rr) && Rr > 0 ? [['RONIC = ROIC, 3y avg (' + pc(R) + ')', Rr]] : []), ['RONIC = 2 × WACC', 2 * w]];
    let h = `<div class="kv">${[['EV / NOPAT', nf(M, 1) + 'x', (co ? 'today\'s EV ÷ ' : 'Σ EV ÷ Σ ') + 'LTM NOPAT'], ['P/E', isN(pe) ? nf(pe, 1) + 'x' : '—', (isN(peH) ? 'own 6y median ' + nf(peH, 1) + 'x' : '') + (isN(peS) ? (isN(peH) ? ' · ' : '') + (co ? 'sector' : 'exchange') + ' median ' + nf(peS, 1) + 'x' : '')],
      ['NO-GROWTH VALUE', nf(ss, 1) + 'x', '1 ÷ WACC (' + pc(W) + ')'], ['VALUE FROM GROWTH', pc(gv * 100, 0), 'share of EV above no-growth value', tone(gv * 100)],
      ['IMPLIED REAL GROWTH', isN(Rr) && isN(gImp(Rr)) ? pc(gImp(Rr) * 100) : '—', isN(Rr) && Rr <= w ? 'ROIC ' + pc(R) + ' ≤ WACC: growth at these returns lowers value, so it cannot explain a price above ' + nf(ss, 1) + 'x' : 'perpetual, if new capital earns ROIC ' + pc(R)], ['… IF RONIC = 2×WACC', isN(gImp(2 * w)) ? pc(gImp(2 * w) * 100) : '—', 'more growth needed when returns are lower']].map(([l, v, cc, t]) => `<div><div class="l">${l}</div><div class="v ${t || ''}">${v}</div><div class="c">${cc}</div></div>`).join('')}</div>`;
    h += `<table class="tb vc-tb" style="margin-top:6px">${th(['Justified EV/NOPAT', ...gs.map((g) => 'g ' + pc(g * 100, 0))])}${rons.map(([l, r]) => tr([l, ...gs.map((g) => { const v = just(g, r); return isN(v) ? `<span class="${v < M ? 'dn' : 'up'}">${nf(v, 1)}x</span>` : '—'; })])).join('')}</table>
      <p class="note">Green: the formula gives more than the market pays (${nf(M, 1)}x), red: less. With RONIC = WACC growth adds nothing and every cell equals 1 ÷ WACC; only returns above WACC turn growth into value. "Implied real growth" solves the formula for g at today's multiple. All real; uses trailing NOPAT, so a fast grower's multiple looks richer than on next year's NOPAT. ${co ? 'P/E is on net income, so leverage and non-operating items move it away from EV/NOPAT.' : ''}</p>`;
    el.innerHTML = h;
  }

  // ---------------------------------------------------------------- reading
  function bullets(r, w, ron, g, rr, req, pR, who) {
    const b = [];
    if (isN(r) && isN(w)) b.push(r > w ? `<span class="up">ROIC ${pc(r)} &gt; WACC ${pc(w)}</span>: ${who} earns ${nf(r - w)} pp above its cost of capital, so growth adds value.` : `<span class="dn">ROIC ${pc(r)} &lt; WACC ${pc(w)}</span>: ${who} earns ${nf(w - r)} pp below its cost of capital; growth on these returns would destroy value.`);
    if (isN(ron) && isN(r)) b.push(`New capital earns ${pc(ron)} (RONIC) vs ${pc(r)} on the existing base: returns are ${ron > r + 2 ? '<span class="up">improving at the margin</span>' : ron < r - 2 ? '<span class="dn">fading at the margin</span>' : 'stable at the margin'}${isN(w) ? (ron > w ? ', and new investment still clears WACC.' : ', and new investment does <span class="dn">not</span> clear WACC.') : '.'}`);
    if (isN(rr) && isN(req)) b.push(`Reinvested ${pc(rr, 0)} of NOPAT vs ${pc(req, 0)} required for its ${pc(g)} real growth: ${rr > req + 15 ? 'investing ahead of growth (capacity build-up or low returns on new capital)' : rr < req - 15 ? 'growing on less capital than its returns imply (efficiency, pricing or under-investment)' : 'investment in line with growth'}.`);
    if (isN(pR)) b.push(`ROIC is at the ${pR}th percentile of its sector.`);
    return b.map((x) => `<li>${x}</li>`).join('');
  }
  function history(r, w, pe, who) {
    const yrs = Y().map((y, i) => i).filter((i) => isN(r[i]) && isN(w[i]));
    const b = [];
    if (yrs.length >= 4) { const up = yrs.filter((i) => r[i] > w[i]).length; b.push(`Since FY${Y()[yrs[0]]} ${who} earned above its cost of capital in <b>${up} of ${yrs.length}</b> years (average spread ${sg(d3.mean(yrs, (i) => r[i] - w[i]))} pp).`); }
    const pv = pe.slice(0, LT()).map((x, i) => ({ x, y: Y()[i] })).filter((o) => isN(o.x)), now = pe[LT()];
    if (isN(now) && pv.length >= 3) { const m = medOf(pv.map((o) => o.x)); b.push(`P/E ${nf(now, 1)}x vs a median of ${nf(m, 1)}x over FY${pv[0].y}–${String(pv[pv.length - 1].y).slice(2)}: ${now > m * 1.25 ? '<span class="dn">priced above its own history</span>' : now < m * 0.8 ? '<span class="up">priced below its own history</span>' : 'in line with its own history'} (VCR 10–11).`); }
    return b.map((x) => `<li>${x}</li>`).join('');
  }
  function readCo() { const c = S.subj.c, iR = lastI(c.roic_r); $('#vc-read').innerHTML = bullets(c.roic_r[iR], c.w.wacc_r, lastV(c.ronic_r), lastV(c.g_r), lastV(c.rr), lastV(c.rr_req), pctile('roic_r', iR, c.m, c.sec, c.roic_r[iR]), 'the company') + history(c.roic_r, c.wh, c.pe, 'the company'); }
  function readGrp() { const a = S.subj.a; $('#vc-read').innerHTML = bullets(lastV(a.med.roic_r), a.med.wacc_r[LT()], lastV(a.med.ronic_r), lastV(a.sum.g), lastV(a.sum.rr), lastV(a.med.rr_req), null, 'the median company') + history(a.sum.roic, a.med.wh, a.sum.pe, 'the group (aggregate)'); }

  // ---------------------------------------------------------------- tables
  const th = (h) => `<tr>${h.map((x, i) => `<th${i ? ' class="r"' : ''}>${x}</th>`).join('')}</tr>`;
  const tr = (cells, cls) => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map((x, i) => `<td${i ? ' class="r"' : ''}>${x}</td>`).join('')}</tr>`;
  function tables() {
    const s = S.subj; if (!s) return;
    const co = s.t === 'co', src = co ? s.c : s.a.sum;
    // bridge: historical balance-sheet items per year + market (and model) value today
    const idx = Y().map((y, i) => i).filter((i) => isN(src.debt[i]) || isN(src.cash[i])).slice(-4);
    const ltmI = isN(src.debt[LT()]) ? LT() : null; if (ltmI != null) idx.push(ltmI);
    const lab = (i) => i === LT() ? (co && s.c.ltm ? 'LTM ' + Math.round((s.c.ltm % 1) * 12) + '/' + String(Math.floor(s.c.ltm)).slice(2) : 'Latest') : 'FY' + Y()[i];
    const L = idx.length ? idx[idx.length - 1] : null;
    const mc = co ? s.c.mc : s.a.mc, evM = co ? s.c.w.ev : s.a.ev;
    const E = S.eng && !S.eng.bank ? S.eng : null, F = E && E.F, u = 1e6;
    const col = (k, sign) => idx.map((i) => mn(isN(src[k][i]) ? sign * src[k][i] : null));
    const mk = (k, sign) => L == null ? '—' : mn(isN(src[k][L]) ? sign * src[k][L] : null);
    const head = ['', ...idx.map(lab), 'Market today', ...(co ? ['DCF model'] : [])];
    const rows = [
      ['<b>Enterprise value</b>', ...idx.map((i) => isN(src.mcy && src.mcy[i]) && i !== LT() ? mn(src.mcy[i] + (src.debt[i] || 0) - (src.cash[i] || 0) - (src.nonop[i] || 0) + (src.mi[i] || 0)) : '—'), mn(evM), ...(co ? [F ? mn(F.ev / u) : '…'] : [])],
      ['+ Cash &amp; short-term investments', ...col('cash', 1), mk('cash', 1), ...(co ? [F ? mn((E.E.fcfe.cash0 || 0) / u) : '…'] : [])],
      ['+ Non-operating investments', ...col('nonop', 1), mk('nonop', 1), ...(co ? [F ? mn(F.nonop / u) : '…'] : [])],
      ['− Financial debt (incl. leases)', ...col('debt', -1), mk('debt', -1), ...(co ? [F ? mn(-(F.nd + (E.E.fcfe.cash0 || 0)) / u) : '…'] : [])],
      ['− Minority interests', ...col('mi', -1), mk('mi', -1), ...(co ? [F ? mn(-F.mi / u) : '…'] : [])]];
    const eqRow = ['<b>= Equity value</b>', ...idx.map((i) => isN(src.mcy && src.mcy[i]) && i !== LT() ? mn(src.mcy[i]) : '—'), mn(mc), ...(co ? [F ? mn(F.eq / u) : '…'] : [])];
    const bookRow = ['Book equity (parent)', ...idx.map((i) => mn(src.eqP[i])), mk('eqP', 1), ...(co ? [''] : [])];
    let h = `<table class="tb vc-tb">${th(head)}${rows.map((r, k) => tr(r, k ? '' : 'tot')).join('')}${tr(eqRow, 'tot')}${tr(bookRow, 'sub')}`;
    if (co) {
      const sh = s.c.sh;
      h += tr(['÷ Shares (mn)', ...idx.map(() => ''), mn(sh / u), F ? mn(F.sh / u) : '…'], 'sub') + tr(['<b>= Value per share</b>', ...idx.map(() => ''), nf(s.c.px, 2), F ? nf(F.ps, 2) : '…'], 'tot');
    }
    const nd = L != null ? (src.debt[L] || 0) - (src.cash[L] || 0) - (src.nonop[L] || 0) + (src.mi[L] || 0) : null;
    h += '</table>';
    const ndev = isN(nd) && isN(evM) && evM ? nd / evM * 100 : null;
    const secND = (() => { const g = co ? s.sec : null; if (!g) return null; const xs = members(s.c.m, s.c.sec).map(([, c]) => { const n = (c.debt[L] || 0) - (c.cash[L] || 0) - (c.nonop[L] || 0) + (c.mi[L] || 0); return c.w && c.w.ev ? n / c.w.ev * 100 : null; }).filter(isN).sort((x, y) => x - y); return xs.length ? xs[xs.length >> 1] : null; })();
    h += `<p class="note">Net claims ahead of shareholders (debt − cash − investments + minorities) = <b>${pc(ndev)}</b> of today's enterprise value${isN(secND) ? `; sector median ${pc(secND)}` : ''}. Historical columns value the equity at that year-end's market cap (EV = market cap + debt − cash − investments + minorities; — where no price is stored), with book equity below; the market column prices the equity at today's market cap${co ? ', the model column is the FCFF valuation with the DCF page\'s assumptions' + (E && E.edited ? ' (your edited ones)' : '') : ''}. TRY figures before FY2022 are historical cost.</p>`;
    $('#vc-br').innerHTML = h;
    if (co) { apvTable(); posTable(); } else posGrp();
  }
  function apvTable() {
    const el = $('#vc-apv'); if (!el) return; const E = S.eng; if (!E) return;
    if (E.bank) { el.innerHTML = '<p class="note">Valued on book equity (bank / holding): no APV.</p>'; return; }
    const Y1 = E.E.Y, o = E.E.apv, u = 1e6, k = (a) => a.map((x) => mn(x / u));
    const cum = []; Y1.pvTS.reduce((a, x, i) => (cum[i] = a + x), 0);
    let h = `<table class="tb vc-tb">${th(['', ...Y1.year.map(String)])}`;
    [['FCFF', k(Y1.fcff)], ['Ku (unlevered)', Y1.ku.map((x) => pc(x)), 'sub'], ['PV of FCFF at Ku', k(Y1.pvU)], ['Debt', k(Y1.debt), 'sub'], ['Interest', k(Y1.int), 'sub'], ['Tax shield (t × interest)', k(Y1.ts)], ['PV of tax shield', k(Y1.pvTS)], ['Cumulative PV of tax shields', k(cum), 'tot']].forEach(([l, a, c]) => { h += tr([l, ...a], c); });
    h += '</table>';
    const tot = o.vU + o.pvTS;
    h += `<table class="tb vc-tb" style="max-width:460px;margin-top:6px">${tr(['Unlevered firm value (FCFF at Ku, incl. terminal)', mn(o.vU / u)])}${tr(['+ PV of tax shields (incl. terminal ' + mn(o.tvTS / u) + ')', mn(o.pvTS / u)])}${tr(['= Levered firm value (APV)', mn(tot / u)], 'tot')}${tr(['Tax shields as share of APV', pc(tot ? o.pvTS / tot * 100 : null)], 'sub')}${tr(['FCFF enterprise value (WACC)', mn(S.eng.F.ev / u)], 'sub')}${tr(['APV value per share', nf(o.ps, 2)], 'tot')}</table>
      <p class="note">Forecast years and assumptions as on the DCF page${E.edited ? ' (your edited inputs)' : ' (suggested inputs)'}; tax shields discounted at Ku. VCR 4 shows the same shield over past years, from the reported interest expense.</p>`;
    $('#vc-apv').innerHTML = h;
  }
  function posTable() {
    const s = S.subj, c = s.c; const el = $('#vc-pos'); if (!el) return;
    let h = `<table class="tb vc-tb">${th(['Metric', s.k, 'Sector Q1', 'Sector median', 'Sector Q3', 'Percentile in sector', 'Exchange median', 'Year'])}`;
    Object.keys(KEYL).forEach((k) => { const i = lastI(c[k]); if (i < 0) return h += tr([KEYL[k], '—', '', '', '', '', '', '']);
      const g = s.sec, p = pctile(k, i, c.m, c.sec, c[k][i]);
      h += tr([KEYL[k], `<b>${pc(c[k][i])}</b>`, pc(g && g.q1[k][i]), pc(g && g.med[k][i]), pc(g && g.q3[k][i]), isN(p) ? p : '—', pc(s.ex.med[k][i]), i === LT() ? 'LTM' : 'FY' + Y()[i]]); });
    [['pe', 'P/E'], ['evn', 'EV/NOPAT']].forEach(([k, l]) => { const i = lastI(c[k]); if (i < 0) return; const g = s.sec, p = pctile(k, i, c.m, c.sec, c[k][i]), x = (v) => isN(v) ? nf(v, 1) + 'x' : '—';
      h += tr([l, `<b>${x(c[k][i])}</b>`, x(g && g.q1[k][i]), x(g && g.med[k][i]), x(g && g.q3[k][i]), isN(p) ? p : '—', x(s.ex.med[k][i]), i === LT() ? 'LTM' : 'FY' + Y()[i]]); });
    h += tr(['WACC (real, today)', `<b>${pc(c.w.wacc_r)}</b>`, pc(s.sec && s.sec.q1.wacc_r[LT()]), pc(s.sec && s.sec.med.wacc_r[LT()]), pc(s.sec && s.sec.q3.wacc_r[LT()]), '', pc(s.ex.med.wacc_r[LT()]), 'today']);
    el.innerHTML = h + `</table><p class="note">Sector = ${esc(c.sec)} on ${c.m === 'BIST' ? 'Borsa İstanbul' : 'the US list'} (${s.sec ? s.sec.n : 0} companies). Percentile: share of sector companies below this value in the same year.</p>`;
  }
  function posGrp() {
    const s = S.subj, a = s.a, el = $('#vc-apv'); if (!el) return;
    let h = `<table class="tb vc-tb">${th(['Metric', 'Aggregate', 'Q1', 'Median', 'Q3', ...(s.t === 'sec' ? ['Exchange median'] : []), 'N'])}`;
    const AG = { roic_r: 'roic', g_r: 'g', rr: 'rr', ts_n: 'ts_n' };
    Object.keys(KEYL).forEach((k) => { const i = lastI(a.med[k]); if (i < 0) return;
      h += tr([KEYL[k], AG[k] ? pc(a.sum[AG[k]][lastI(a.sum[AG[k]])]) : '', pc(a.q1[k][i]), `<b>${pc(a.med[k][i])}</b>`, pc(a.q3[k][i]), ...(s.t === 'sec' ? [pc(s.ex.med[k][i])] : []), a.cnt[k][i]]); });
    [['pe', 'P/E', 'pe'], ['evn', 'EV/NOPAT']].forEach(([k, l, ag]) => { const i = lastI(a.med[k]); if (i < 0) return; const x = (v) => isN(v) ? nf(v, 1) + 'x' : '—';
      h += tr([l, ag ? x(a.sum[ag][lastI(a.sum[ag])]) : '', x(a.q1[k][i]), `<b>${x(a.med[k][i])}</b>`, x(a.q3[k][i]), ...(s.t === 'sec' ? [x(s.ex.med[k][i])] : []), a.cnt[k][i]]); });
    h += tr(['WACC (real, today)', '', pc(a.q1.wacc_r[LT()]), `<b>${pc(a.med.wacc_r[LT()])}</b>`, pc(a.q3.wacc_r[LT()]), ...(s.t === 'sec' ? [pc(s.ex.med.wacc_r[LT()])] : []), a.cnt.wacc_r[LT()]]);
    h += '</table>';
    // APV view of the group over time: debt, interest tax shield, t × debt (PV of a permanent shield)
    const t = s.m === 'BIST' ? 0.25 : 0.23, idx = Y().map((y, i) => i).filter((i) => isN(a.sum.debt[i]) && a.sum.debt[i] > 0 && a.sum.nopat[i] > 0).slice(-5);
    h += `<table class="tb vc-tb" style="margin-top:6px">${th(['Tax shield over time', ...idx.map((i) => 'FY' + Y()[i])])}${tr(['Financial debt', ...idx.map((i) => mn(a.sum.debt[i]))], 'sub')}${tr(['NOPAT', ...idx.map((i) => mn(a.sum.nopat[i]))], 'sub')}${tr(['Tax shield / NOPAT', ...idx.map((i) => pc(a.sum.ts_n[i]))])}${tr(['PV of permanent shield (t × debt)', ...idx.map((i) => mn(t * a.sum.debt[i]))], 'tot')}</table>
      <p class="note">APV splits value into the business without debt plus the tax saved on interest. For a constant debt level the shield is worth t × D. ${s.m === 'BIST' ? 'TRY amounts in each year\'s prices.' : ''}</p>`;
    el.innerHTML = h;
  }
  function memTable() {
    const s = S.subj, el = $('#vc-mem'); if (!el) return;
    const cols = [['s', 'Company'], ...(s.t === 'ex' ? [['sec', 'Sector']] : []), ['roic_r', 'ROIC'], ['ronic_r', 'RONIC'], ['wacc_r', 'WACC'], ['spr', 'Spread'], ['g_r', 'Growth'], ['rr', 'Reinv.'], ['rr_req', 'Req. reinv.'], ['ts_n', 'Shield/NOPAT'], ['pe', 'P/E'], ['evn', 'EV/NOPAT'], ['mc', 'Mkt cap, bn']];
    const rows = members(s.m, s.secN).map(([k, c]) => { const r = lastV(c.roic_r); return { s: k, n: c.n, sec: c.sec, roic_r: r, ronic_r: lastV(c.ronic_r), wacc_r: c.w.wacc_r, spr: isN(r) && isN(c.w.wacc_r) ? r - c.w.wacc_r : null, g_r: lastV(c.g_r), rr: lastV(c.rr), rr_req: lastV(c.rr_req), ts_n: lastV(c.ts_n), pe: c.pe ? c.pe[LT()] : null, evn: c.evn ? c.evn[LT()] : null, mc: c.mc ? c.mc / 1e3 : null }; });
    const [k, d] = S.sort; rows.sort((x, y) => { const a = x[k], b = y[k]; if (typeof a === 'string' || typeof b === 'string') return d * String(a || '').localeCompare(String(b || '')); return (isN(a) ? (isN(b) ? d * (a - b) : -1) : 1); });
    el.innerHTML = `<thead><tr>${cols.map(([c, l], i) => `<th data-k="${c}"${i ? ' class="r"' : ''}>${l}${S.sort[0] === c ? (S.sort[1] > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr data-s="${r.s}">${cols.map(([c], i) => i === 0 ? `<td><b class="yl">${r.s}</b> <span class="mu">${esc(String(r.n).slice(0, 34))}</span></td>` : c === 'sec' ? `<td class="r mu">${esc(r.sec)}</td>` : `<td class="r ${c === 'spr' ? tone(r.spr) : ''}">${c === 'mc' ? nf(r.mc, 1) : c === 'pe' || c === 'evn' ? (isN(r[c]) ? nf(r[c], 1) + 'x' : '—') : c === 'spr' ? sg(r.spr) : pc(r[c], c.startsWith('rr') ? 0 : 1)}</td>`).join('')}</tr>`).join('')}</tbody>`;
    el.querySelectorAll('th[data-k]').forEach((h) => { h.onclick = () => { S.sort = [h.dataset.k, S.sort[0] === h.dataset.k ? -S.sort[1] : -1]; memTable(); }; });
    el.querySelectorAll('tr[data-s]').forEach((r) => { r.onclick = () => openCo(r.dataset.s); });
  }

  function etfHolders(sym) {
    if (!window.ETFH) return;
    window.ETFH.load().then(() => { if (!S.subj || S.subj.k !== sym) return; const H = window.ETFH.holders(sym); const m = $('#vc-main'); if (!m || !H.length) return;
      const tot = d3.sum(H, (h) => h.usd || 0), BNx = (v) => !isN(v) ? '—' : v >= 1e9 ? '$' + nf(v / 1e9, 1) + ' mr' : '$' + nf(v / 1e6, 0) + ' mn';
      const d = document.createElement('div'); d.className = 'pn'; d.style.marginTop = '4px';
      d.innerHTML = `<h2><span class="n">VCR 8</span>Bu şirketi tutan ETF’ler<span class="s">${H.length} ETF’in en büyük 10 varlığı arasında · tahmini toplam ${BNx(tot)} · satıra tıklayınca ETF açılır</span></h2><div class="bd"><div class="tw" style="max-height:320px;overflow:auto"><table class="tb vc-tb"><thead><tr><th>ETF</th><th>Ad</th><th class="r">Ağırlık</th><th class="r">ETF büyüklüğü</th><th class="r">Bu şirkete tutar</th></tr></thead><tbody>${H.slice(0, 60).map((h) => `<tr data-e="${esc(h.e)}" style="cursor:pointer"><td class="hi">${esc(h.e)}</td><td class="mu">${esc(h.name || '')}</td><td class="r">${pc(h.w * 100, 2)}</td><td class="r">${BNx(h.aum)}</td><td class="r">${BNx(h.usd)}</td></tr>`).join('')}</tbody></table></div></div>`;
      m.appendChild(d); d.querySelectorAll('tr[data-e]').forEach((r) => { r.onclick = () => openEtf(r.dataset.e); }); }).catch(() => {});
  }
  // ---------------------------------------------------------------- ETFs (data/dcf/etfv.json, scripts/etfval.py)
  // Look-through value creation: the ETF's top holdings matched to the companies above (vc.json), weighted by holding:
  // ROIC (real, latest), WACC (real, today), spread, real growth; coverage = matched weight / weight of the listed holdings.
  const ECLS = [['', 'Hepsi'], ['Hisse', 'Hisse'], ['Sabit getiri', 'Tahvil'], ['Emtia', 'Emtia'], ['Kripto & döviz', 'Kripto & döviz'], ['Alternatif', 'Alternatif'], ['Çok varlıklı', 'Çok varlıklı']];
  const ES = { d: null, err: null, cls: '', mk: '', sort: ['aum', -1] };
  const etfLoad = () => ES.p || (ES.p = fetch('data/dcf/etfv.json?v=' + new Date().toISOString().slice(0, 13), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('etfv.json · HTTP ' + r.status); return r.json(); })
    .then((j) => { ES.d = j.rows || {}; ES.asof = j.asof; Object.values(ES.d).forEach((e) => { e.lt = look(e); }); return ES.d; }).catch((e) => { ES.err = e.message; ES.p = null; throw e; }));
  function look(e) {
    const top = (e.top || []).filter((h) => isN(h[2]) && h[2] > 0); if (!top.length || !S.d) return null;
    let W = 0, wr = 0, ww = 0, wg = 0, cw = 0, cg = 0; const tot = d3.sum(top, (h) => h[2]);
    top.forEach(([sy, , w]) => { const k = String(sy).replace('-', '.').replace(/\.IS$/, ''); const c = S.d.co[k]; if (!c || c.fin) return; const r = lastV(c.roic_r), wa = c.w && c.w.wacc_r; if (!isN(r) || !isN(wa)) return;
      W += w; wr += w * Math.max(-50, Math.min(100, r)); ww += w * wa; const g = lastV(c.g_r); if (isN(g)) { cg += w; wg += w * Math.max(-50, Math.min(100, g)); } cw += w; });
    if (!W) return { cov: 0, topw: tot };
    return { roic: wr / W, wacc: ww / W, spread: wr / W - ww / W, g: cg ? wg / cg : null, cov: cw / tot, topw: tot };
  }
  const BN = (v) => !isN(v) ? '—' : v >= 1e12 ? '$' + nf(v / 1e12, 2) + ' tr' : v >= 1e9 ? '$' + nf(v / 1e9, 1) + ' mr' : '$' + nf(v / 1e6, 0) + ' mn';
  const aumOf = (e) => e.aum || e.aum_tv, erOf = (e) => isN(e.er) ? e.er * 100 : e.er_tv;
  const fold2 = (x) => String(x || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  function etfList() { const q = fold2(S.q); return Object.entries(ES.d || {}).filter(([s, e]) => (!ES.cls || e.cls === ES.cls) && (!ES.mk || e.m === ES.mk) && (!q || fold2(s).includes(q) || fold2(e.n).includes(q) || fold2(e.cat).includes(q) || fold2(e.fam || e.iss).includes(q))); }
  function pickEtf() {
    const P = $('#vc-pick');
    if (!ES.d) { P.innerHTML = `<div class="vc-seg">${MKTS()}</div><p class="note">${ES.err ? 'ETF verisi yok (' + esc(ES.err) + ').' : 'ETF verisi yükleniyor…'}</p>`; P.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { S.m = b.dataset.m; pick(); if (S.m === 'ETF') openEtfAll(); else openGrp(S.m); }; }); etfLoad().then(() => { if (S.m === 'ETF') { pick(); if (!S.subj || !/^etf/.test(S.subj.t)) openEtfAll(); } }).catch(() => pick()); return; }
    const list = etfList().sort((a, b) => (aumOf(b[1]) || 0) - (aumOf(a[1]) || 0)), on = S.subj && S.subj.t === 'etf' ? S.subj.k : null;
    P.innerHTML = `<div class="vc-seg">${MKTS()}</div>
      <div class="vc-seg" style="flex-wrap:wrap">${ECLS.map(([v, l]) => `<button data-c="${v}" aria-pressed="${ES.cls === v}">${l}</button>`).join('')}</div>
      <div class="vc-seg">${[['', 'Hepsi'], ['etf', 'ABD'], ['bist', 'BIST']].map(([v, l]) => `<button data-k2="${v}" aria-pressed="${ES.mk === v}">${l}</button>`).join('')}</div>
      <button class="vc-btn" data-all="1">▸ Karşılaştır: ${list.length} ETF${ES.cls ? ' · ' + esc(ES.cls) : ''}</button>
      <input id="vc-q" placeholder="ETF ara: kod / ad / kategori / ihraççı" value="${esc(S.q)}">
      <div class="vc-list">${list.slice(0, 500).map(([s, e]) => { const l = e.lt; return `<div data-e="${s}"${s === on ? ' class="on"' : ''} title="${esc(e.n)} · ${esc(e.cat || e.cls || '')}"><b>${s}</b><span>${esc(e.n)}</span><i class="${tone(l && l.cov > 0.3 ? l.spread : null)}">${l && l.cov > 0.3 ? sg(l.spread) : isN(e.eq && e.eq.pe) ? 'F/K ' + nf(e.eq.pe, 0) : ''}</i></div>`; }).join('') || '<p class="note" style="padding:6px">Eşleşen ETF yok.</p>'}</div>
      <p class="note" style="margin-top:4px">Sağ sütun: içindeki şirketlerden hesaplanan ROIC − WACC farkı (puan; yeşil: değer yaratan şirketlere yatırım), kapsama yetersizse F/K. ${Object.keys(ES.d).length} ETF · ${esc(ES.asof || '')}</p>`;
    P.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { S.m = b.dataset.m; S.sec = ''; S.u = ''; pick(); if (S.m === 'ETF') openEtfAll(); else openGrp(S.m); }; });
    P.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { ES.cls = b.dataset.c; pick(); openEtfAll(); }; });
    P.querySelectorAll('[data-k2]').forEach((b) => { b.onclick = () => { ES.mk = b.dataset.k2; pick(); openEtfAll(); }; });
    P.querySelector('[data-all]').onclick = () => openEtfAll();
    const qi = $('#vc-q'); qi.oninput = () => { S.q = qi.value; const pos = qi.selectionStart; pick(); const n = $('#vc-q'); n.focus(); n.setSelectionRange(pos, pos); };
    P.querySelectorAll('.vc-list [data-e]').forEach((r) => { r.onclick = () => openEtf(r.dataset.e); });
  }
  const kvs = (a) => `<div class="kv">${a.map(([l, v, cc, t]) => `<div><div class="l">${l}</div><div class="v ${t || ''}">${v}</div><div class="c">${cc || ''}</div></div>`).join('')}</div>`;
  const hbar = (o, scale) => { const e = Object.entries(o || {}).filter(([, v]) => isN(v) && v > 0).sort((a, b) => b[1] - a[1]); if (!e.length) return '<p class="note">Veri yok.</p>'; const mx = scale || d3.max(e, (x) => x[1]);
    return '<table class="tb vc-tb">' + e.map(([k, v]) => `<tr><td>${esc(SECN[k] || k)}</td><td style="width:55%"><span style="display:inline-block;height:9px;background:var(--am);width:${Math.round(v / mx * 100)}%"></span></td><td class="r">${pc(v * 100)}</td></tr>`).join('') + '</table>'; };
  const SECN = { realestate: 'Gayrimenkul', consumer_cyclical: 'Döngüsel tüketim', basic_materials: 'Temel malzeme', consumer_defensive: 'Defansif tüketim', technology: 'Teknoloji', communication_services: 'İletişim', financial_services: 'Finans', utilities: 'Kamu hizmetleri', industrials: 'Sanayi', energy: 'Enerji', healthcare: 'Sağlık',
    stock: 'Hisse', bond: 'Tahvil', cash: 'Nakit', other: 'Diğer', preferred: 'İmtiyazlı', convertible: 'Dönüştürülebilir', us_government: 'ABD devlet', bb: 'BB', aa: 'AA', aaa: 'AAA', a: 'A', bbb: 'BBB', below_b: 'B altı', b: 'B', other_rat: 'Diğer' };
  async function openEtf(sym) {
    S.m = 'ETF'; if (!ES.d) { try { await etfLoad(); } catch (e) { return pick(); } }
    const e = ES.d[sym]; if (!e) return;
    S.subj = { t: 'etf', k: sym }; hash('ETF:' + sym); pick();
    const l = e.lt, eq = e.eq || {}, bd = e.bd || {}, bond = (e.pos && e.pos.bond > 0.5) || e.cls === 'Sabit getiri';
    const k1 = bond
      ? [['VADE (DURATION)', isN(bd.dur) ? nf(bd.dur, 1) + ' yıl' : '—', 'faiz duyarlılığı'], ['ORT. VADE', isN(bd.mat) ? nf(bd.mat, 1) + ' yıl' : '—', 'kalan vade'], ['KREDİ KALİTESİ', isN(bd.cq) ? nf(bd.cq, 0) : '—', 'Yahoo puanı (düşük: daha yüksek not)'], ['DAĞITIM VERİMİ', isN(e.yld) ? pc(e.yld * 100, 2) : '—', 'son 12 ay']]
      : [['ROIC (İÇERİK, REEL)', l && l.cov ? pc(l.roic) : '—', l && l.cov ? 'ilk 10 varlığın ağırlıklı ortalaması' : 'şirketler VCR’da yok', tone(l && l.spread)], ['WACC (İÇERİK, REEL)', l && l.cov ? pc(l.wacc) : '—', 'aynı şirketler, bugün'],
        ['EKONOMİK FARK', l && l.cov ? sg(l.spread) + ' puan' : '—', l && l.cov ? (l.spread > 0 ? 'değer yaratan şirketler' : 'değer yok eden şirketler') : '', tone(l && l.spread)], ['KAPSAMA', l ? pc(l.cov * 100, 0) : '—', l ? 'ilk 10 varlık portföyün ' + pc(l.topw * 100, 0) + '’i' : 'varlık listesi yok']];
    const k2 = [['F/K', nf(eq.pe, 1), 'varlıkların ağırlıklı'], ['PD/DD', nf(eq.pb, 2), 'F/S ' + nf(eq.ps, 2) + ' · F/NA ' + nf(eq.pcf, 1)], ['DAĞITIM VERİMİ', isN(e.yld) ? pc(e.yld * 100, 2) : '—', 'son 12 ay'], ['GİDER ORANI', isN(erOf(e)) ? pc(erOf(e), 2) : '—', 'yıllık · devir ' + (isN(e.to) ? pc(e.to * 100, 0) : '—')],
      ['YÖNETİLEN VARLIK', BN(aumOf(e)), (e.fam || e.iss || '') + (e.inc ? ' · kuruluş ' + e.inc.slice(0, 4) : '')], ['GETİRİ', isN(e.y1) ? sg(e.y1) + '%' : '—', '1 yıl · 3Y ort. ' + (isN(e.r3) ? pc(e.r3 * 100) : '—') + ' · β ' + nf(e.beta, 2)]];
    const top = (e.top || []).map(([sy, nm, w]) => { const k = String(sy).replace('-', '.').replace(/\.IS$/, ''), c = S.d.co[k]; const r = c && !c.fin ? lastV(c.roic_r) : null, wa = c && c.w ? c.w.wacc_r : null;
      return `<tr${c && !c.fin ? ` data-s="${k}"` : ''}><td class="hi">${esc(sy)}</td><td class="mu">${esc(nm)}</td><td class="r">${pc(w * 100, 2)}</td><td class="r">${pc(r)}</td><td class="r">${pc(wa)}</td><td class="r ${tone(isN(r) && isN(wa) ? r - wa : null)}">${isN(r) && isN(wa) ? sg(r - wa) : '—'}</td><td class="r">${c ? pc(lastV(c.g_r)) : '—'}</td><td class="mu">${c ? esc(c.sec || '') : c === undefined ? 'VCR’da yok' : ''}</td></tr>`; }).join('');
    $('#vc-main').innerHTML = `<div class="vc-hd"><span class="t">${esc(sym)}</span><span>${esc(e.n || '')}</span><span class="s">${esc(e.cat || e.cls || '')} · ${e.m === 'bist' ? 'Borsa İstanbul' : 'ABD'}${e.fam || e.iss ? ' · ' + esc(e.fam || e.iss) : ''}</span>
      <span class="s" style="margin-left:auto"><a href="#" data-addp="1">+ portföy sepeti</a> · <a href="#" data-addb="1">+ Black-Litterman</a></span></div>
      ${kvs(k1)}${kvs(k2)}
      <div class="pn" style="margin-top:4px"><h2><span class="n">ETF 1</span>En büyük 10 varlık · içerikten değer yaratımı<span class="s">şirket VCR’da varsa ROIC, WACC (reel) ve fark · satıra tıklayınca şirket açılır</span></h2><div class="bd"><div class="tw"><table class="tb vc-tb"><thead><tr><th>Kod</th><th>Ad</th><th class="r">Ağırlık</th><th class="r">ROIC</th><th class="r">WACC</th><th class="r">Fark</th><th class="r">Büyüme (reel)</th><th>Sektör</th></tr></thead><tbody>${top || '<tr><td colspan="8" class="mu">Yahoo bu ETF için varlık listesi vermiyor' + (e.m === 'bist' ? ' (BIST ETF’leri)' : '') + '.</td></tr>'}</tbody></table></div></div></div>
      <div class="vc-g2" style="margin-top:4px"><div class="pn"><h2><span class="n">ETF 2</span>Sektör dağılımı</h2><div class="bd">${hbar(e.sec)}</div></div>
      <div class="pn"><h2><span class="n">ETF 3</span>Varlık dağılımı${e.rat && Object.keys(e.rat).length ? ' · kredi notları' : ''}</h2><div class="bd">${hbar(e.pos, 1)}${e.rat && Object.keys(e.rat).length ? '<div style="margin-top:6px"></div>' + hbar(e.rat, 1) : ''}</div></div></div>
      <p class="note">Kaynak: Yahoo Finance fon verileri (varlıklar, ağırlıklı değerleme, sektör ve varlık dağılımı, tahvil süresi), TradingView (AUM, sınıf, getiriler); şirket ROIC ve WACC değerleri bu sayfanın şirket verisinden (KAP / SEC / Yahoo mali tabloları). İçerikten değer yaratımı yalnız Yahoo’nun verdiği en büyük 10 varlıkla hesaplanır; finansal şirketler (banka, sigorta) ROIC ile ölçülmediği için dışarıda kalır. ETF verisi DCF veri işiyle (günde birkaç kez) güncellenir; her ETF haftada bir yenilenir.</p>`;
    const m = $('#vc-main');
    m.querySelectorAll('tr[data-s]').forEach((r) => { r.style.cursor = 'pointer'; r.onclick = () => { S.q = ''; openCo(r.dataset.s); }; });
    m.querySelector('[data-addp]').onclick = (ev) => { ev.preventDefault(); if (window.MPT) window.MPT.add(sym, e.m === 'bist' ? 'bist' : 'etf'); ev.target.textContent = '✓ portföy sepetinde'; };
    m.querySelector('[data-addb]').onclick = (ev) => { ev.preventDefault(); if (window.BL) window.BL.add(sym, e.m); ev.target.textContent = '✓ Black-Litterman sepetinde'; };
  }
  async function openEtfAll() {
    S.m = 'ETF'; if (!ES.d) { try { await etfLoad(); } catch (e) { return pick(); } }
    S.subj = { t: 'etfall', k: 'ETF' }; hash('ETF'); pick();
    const L = etfList(), lt = L.map(([, e]) => e.lt).filter((x) => x && x.cov > 0.3);
    const med = (f) => d3.median(L.map(([, e]) => f(e)).filter(isN));
    $('#vc-main').innerHTML = `<div class="vc-hd"><span class="t">ETF</span><span class="s">${L.length} ETF${ES.cls ? ' · ' + esc(ES.cls) : ''}${ES.mk ? ' · ' + (ES.mk === 'bist' ? 'BIST' : 'ABD') : ''} · ${esc(ES.asof || '')}</span></div>
      ${kvs([['ETF SAYISI', nf(L.length, 0), lt.length + ' tanesinde içerik ROIC kapsaması > %30'], ['MEDYAN F/K', nf(med((e) => e.eq && e.eq.pe), 1), 'PD/DD ' + nf(med((e) => e.eq && e.eq.pb), 2)], ['MEDYAN GİDER ORANI', pc(med(erOf), 2), 'yıllık'],
        ['MEDYAN İÇERİK ROIC', pc(d3.median(lt, (x) => x.roic)), 'WACC ' + pc(d3.median(lt, (x) => x.wacc))], ['DEĞER YARATANLAR', lt.length ? pc(lt.filter((x) => x.spread > 0).length / lt.length * 100, 0) : '—', 'içerik ROIC > WACC'], ['TOPLAM AUM', BN(d3.sum(L, ([, e]) => aumOf(e) || 0)), 'listedeki ETF’ler']])}
      <div class="pn" style="margin-top:4px"><h2><span class="n">ETF 4</span>Değerleme ve içerikten değer yaratımı<span class="s">en büyük 600 · başlığa tıklayınca sıralar · satıra tıklayınca ETF açılır</span></h2><div class="bd"><div class="tw" style="max-height:620px;overflow:auto"><table class="tb vc-tb sticky" id="vc-etf"></table></div></div></div>
      <p class="note">İçerik ROIC/WACC: ETF’in en büyük 10 varlığının bu sayfadaki şirket verisiyle eşleşen kısmı (kapsama sütunu). F/K, PD/DD ve F/S Yahoo’nun varlık ağırlıklı değerleridir (getirilerden çarpana çevrildi).</p>`;
    etfTable(L);
  }
  function etfTable(L) {
    const el = $('#vc-etf'); if (!el) return;
    const COLS = [['s', 'ETF'], ['n', 'Ad'], ['cls', 'Sınıf'], ['aum', 'AUM'], ['er', 'Gider %'], ['pe', 'F/K'], ['pb', 'PD/DD'], ['ps', 'F/S'], ['roic', 'İçerik ROIC'], ['wacc', 'WACC'], ['spread', 'Fark'], ['cov', 'Kapsama'], ['yld', 'Verim %'], ['y1', '1Y %']];
    const val = (s, e, k) => ({ s, n: e.n, cls: e.cls, aum: aumOf(e), er: erOf(e), pe: e.eq && e.eq.pe, pb: e.eq && e.eq.pb, ps: e.eq && e.eq.ps, roic: e.lt && e.lt.cov ? e.lt.roic : null, wacc: e.lt && e.lt.cov ? e.lt.wacc : null, spread: e.lt && e.lt.cov ? e.lt.spread : null, cov: e.lt ? e.lt.cov * 100 : null, yld: isN(e.yld) ? e.yld * 100 : null, y1: e.y1 }[k]);
    const [k, d] = ES.sort;
    const R = L.map(([s, e]) => COLS.reduce((o, [c]) => (o[c] = val(s, e, c), o), {})).sort((a, b) => { const x = a[k], y = b[k]; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * d; }).slice(0, 600);
    el.innerHTML = '<thead><tr>' + COLS.map(([c, t]) => `<th data-k="${c}" class="${['s', 'n', 'cls'].includes(c) ? '' : 'r'}">${t}${k === c ? (d < 0 ? ' ▼' : ' ▲') : ''}</th>`).join('') + '</tr></thead><tbody>' +
      R.map((r) => `<tr data-e="${esc(r.s)}"><td class="hi">${esc(r.s)}</td><td class="mu" style="max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.n)}</td><td class="mu">${esc(r.cls || '')}</td><td class="r">${BN(r.aum)}</td><td class="r">${nf(r.er, 2)}</td><td class="r">${nf(r.pe, 1)}</td><td class="r">${nf(r.pb, 2)}</td><td class="r">${nf(r.ps, 2)}</td><td class="r">${nf(r.roic, 1)}</td><td class="r">${nf(r.wacc, 1)}</td><td class="r ${tone(r.spread)}">${sg(r.spread)}</td><td class="r mu">${nf(r.cov, 0)}</td><td class="r">${nf(r.yld, 2)}</td><td class="r ${tone(r.y1)}">${sg(r.y1)}</td></tr>`).join('') + '</tbody>';
    el.querySelectorAll('th[data-k]').forEach((h) => { h.onclick = () => { ES.sort = [h.dataset.k, ES.sort[0] === h.dataset.k ? -ES.sort[1] : -1]; etfTable(L); }; });
    el.querySelectorAll('tr[data-e]').forEach((r) => { r.onclick = () => openEtf(r.dataset.e); });
  }
  window.TTvcr = (k) => { if (window.TTshow) window.TTshow('analiz', 'VCR'); if (S.d) { if (S.d.co[k]) openCo(k); else if (S.d.agg[k]) openGrp(...k.split('|')); } };
})();
