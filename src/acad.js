// A · ANALYSIS › REF: research data — Aswath Damodaran's datasets (NYU Stern) and Kenneth French's Data Library (Dartmouth).
// Data: data/acad/ (scripts/academic.py, GitHub Actions weekly). Damodaran: every spreadsheet of the current-data page,
// all regions, every sheet; French: every table of every CSV file (gzip). This screen browses, sorts, charts and compares them.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LOC = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const BASE = 'data/acad/';
  const V = () => new Date().toISOString().slice(0, 10);
  const cache = {};
  function getJ(path) {
    if (cache[path]) return cache[path];
    const p = fetch(BASE + path + '?v=' + V()).then((r) => { if (!r.ok) throw new Error(path + ' · HTTP ' + r.status); return /\.gz$/.test(path) ? r.arrayBuffer().then(gunzip) : r.json(); });
    cache[path] = p; p.catch(() => { delete cache[path]; }); return p;
  }
  function gunzip(buf) { const u = new Uint8Array(buf); if (u[0] === 0x1f && u[1] === 0x8b) return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then((t) => JSON.parse(t)); return JSON.parse(new TextDecoder().decode(u)); }

  // ---------------------------------------------------------------- Damodaran families
  const REGIONS = ['US', 'Europe', 'Japan', 'Aus, NZ & Canada', 'Emerging markets', 'China', 'India', 'Global'];
  const RSHORT = { 'US': 'US', 'Europe': 'EU', 'Japan': 'JP', 'Aus, NZ & Canada': 'AU/NZ/CA', 'Emerging markets': 'EM', 'China': 'CN', 'India': 'IN', 'Global': 'GLB' };
  const FAM = [
    ['Risk & discount rates', [['beta', 'Betas by industry (levered, unlevered, cash-corrected)'], ['totalbeta', 'Total beta (undiversified investor)'], ['wacc', 'Cost of capital by industry'], ['ctryprem', 'Country risk premiums & ERPs'], ['histimpl', 'Implied equity risk premium, US (history)'], ['histretSP', 'Historical returns: stocks, bonds, bills'], ['ratings', 'Synthetic ratings, spreads & interest coverage'], ['mktcaprisk', 'Risk measures by market-cap decile'], ['optvar', 'Standard deviations (equity & firm value)'], ['macro', 'Duration, cyclicality & inflation'], ['macrodur', 'Duration, cyclicality & inflation (detail)']]],
    ['Cash flows & returns', [['margin', 'Operating, net & EBITDA margins'], ['capex', 'Capex, acquisitions, R&D, sales/capital'], ['wcdata', 'Working capital as % of sales'], ['R_D', 'R&D expenditures'], ['taxrate', 'Tax rates by industry'], ['countrytaxrates', 'Marginal tax rate by country'], ['EVA', 'Excess returns (EVA, ROIC − WACC)'], ['leaseeffect', 'Lease-adjusted debt, returns, margins'], ['goodwill', 'Goodwill & impairment'], ['finflows', 'Financing flows']]],
    ['Growth', [['roe', 'Return on equity'], ['fundgr', 'Fundamental growth in EPS'], ['fundgrEB', 'Fundamental growth in EBIT'], ['histgr', 'Historical growth in earnings & revenue']]],
    ['Capital structure & dividends', [['dbtfund', 'Debt ratios & drivers'], ['debtdetails', 'Debt breakdown & book interest rate'], ['divfcfe', 'Dividends & FCFE'], ['divfund', 'Payout & yield with drivers']]],
    ['Multiples', [['pe', 'P/E (current, trailing, forward, PEG)'], ['pbv', 'P/BV, EV/invested capital'], ['ps', 'P/S, EV/sales'], ['vebitda', 'EV/EBIT, EV/EBITDA'], ['mktcapmult', 'Multiples by market-cap decile (US)'], ['countrystats', 'Market multiples by country']]],
    ['Market & corporate', [['Dollar', 'Dollar values (size of market)'], ['MktCap', 'Market-cap changes'], ['Employee', 'Employee statistics'], ['inshold', 'Insider & institutional holdings']]],
  ];
  const FAMNAME = {}; FAM.forEach(([, a]) => a.forEach(([k, n]) => { FAMNAME[k] = n; }));
  const famOf = (id) => {
    const s = id.replace(/(Global|emerg|Europe|Japan|Rest|China|India|US)$/, '');
    return { betas: 'beta', pedata: 'pe', pbvdata: 'pbv', psdata: 'ps' }[s] || (/^ctryprem/.test(s) ? 'ctryprem' : s);
  };

  // ---------------------------------------------------------------- French categories
  function ffCat(f) {
    const n = f.file;
    if (/Breakpoints/i.test(n)) return 'Breakpoints';
    if (/(Developed|Europe|Japan|Asia_Pacific|North_America|Emerging|International|_ex_US|Country)/i.test(n)) return 'International';
    if (/(Factor|Momentum|Reversal)/i.test(n) && !/Portfolios/i.test(n)) return 'Factors';
    if (/Industry/i.test(n)) return 'Industry portfolios';
    if (/^Portfolios_Formed_on|^Port/i.test(n)) return 'Univariate sorts';
    if (/^(6|25|32|100)_/.test(n)) return 'Bivariate & three-way sorts';
    return 'Other';
  }
  const FFC = ['Factors', 'Industry portfolios', 'Univariate sorts', 'Bivariate & three-way sorts', 'International', 'Breakpoints', 'Other'];

  // ---------------------------------------------------------------- state
  const verDate = (v) => { const m = /(\w{3}) (\d{4})/.exec(v); return m ? +m[2] * 12 + 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[1]) / 3 : 0; };
  const S = { idx: null, ver: 'Current', src: 'dam', grp: 'Risk & discount rates', fam: 'beta', reg: 'Emerging markets', sheet: null, sort: null, q: '', col: null, row: null,
    ffc: 'Factors', fff: 'F-F_Research_Data_5_Factors_2x3', fft: 0, ffsel: null, ffmode: 'cum', ffq: '', ffr: '' };

  const CSS = `
  .rf-grid{display:grid;grid-template-columns:300px minmax(0,1fr);gap:6px;align-items:start}@media(max-width:1000px){.rf-grid{grid-template-columns:1fr}}
  .rf-side{position:sticky;top:4px}
  .rf-seg{display:inline-flex;flex-wrap:wrap}.rf-seg button{background:#0b0b0b;border:1px solid var(--ln);color:var(--tx);padding:3px 8px;cursor:pointer;font:inherit;font-size:11px;margin:0 -1px -1px 0}
  .rf-seg button[aria-pressed=true]{background:var(--am);color:#000;border-color:var(--am)}.rf-seg button:disabled{opacity:.3;cursor:default}
  .rf-lbl{color:var(--mu);font-size:10px;text-transform:uppercase;letter-spacing:.06em;margin:8px 0 3px;display:flex;justify-content:space-between}
  .rf-in{background:#0b0b0b;border:1px solid var(--ln);color:var(--tx);padding:4px 6px;width:100%;font:inherit;font-size:11px;box-sizing:border-box}
  .rf-list{max-height:calc(100vh - 360px);min-height:220px;overflow:auto;border:1px solid var(--ln);background:#030303}
  .rf-it{padding:4px 7px;border-bottom:1px solid #141414;cursor:pointer;font-size:11px}.rf-it:hover{background:#141414}.rf-it[aria-selected=true]{background:#2a1a00;box-shadow:inset 2px 0 0 var(--am)}
  .rf-it small{display:block;color:var(--mu);font-size:9.5px}
  .rf-grp{padding:5px 7px 3px;color:var(--am);font-size:9.5px;text-transform:uppercase;letter-spacing:.06em;background:#0a0a0a}
  .rf-tw{max-height:560px;overflow:auto}
  .rf-tb{border-collapse:collapse;font-size:11px;width:100%}.rf-tb th{position:sticky;top:0;background:var(--hd);color:var(--am);padding:4px 6px;text-align:right;cursor:pointer;white-space:normal;vertical-align:bottom;min-width:64px;font-weight:600}
  .rf-tb th:first-child,.rf-tb td:first-child{text-align:left;position:sticky;left:0;background:#050505;min-width:170px}.rf-tb th:first-child{background:var(--hd);z-index:2}
  .rf-tb td{padding:2px 6px;text-align:right;border-bottom:1px solid #121212;white-space:nowrap}.rf-tb tr:hover td{background:#111}.rf-tb tr.sel td{background:#2a1a00}.rf-tb th.sc{color:var(--yl)}.rf-tb td.sc{color:var(--yl)}
  .rf-tb tr.tr td{color:var(--cy)}
  .rf-kv{display:grid;grid-template-columns:minmax(200px,40%) 1fr;gap:2px 10px;font-size:11px}.rf-kv div:nth-child(odd){color:var(--mu)}
  .rf-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px;margin-bottom:6px}.rf-card{background:#080808;border:1px solid #1a1a1a;padding:6px 8px}.rf-card .k{color:var(--mu);font-size:9.5px;text-transform:uppercase}.rf-card .v{font-size:16px;margin-top:2px}.rf-card .c{font-size:10px;color:var(--mu)}
  .rf-chips{display:flex;flex-wrap:wrap;gap:3px}.rf-chips label{display:inline-flex;gap:4px;align-items:center;background:#0b0b0b;border:1px solid var(--ln);padding:2px 6px;font-size:10.5px;cursor:pointer}
  .rf-chips label i{width:10px;height:3px;display:inline-block}
  `;

  dash.draw('rf-root', (el) => {
    if (el.firstChild) return;
    if (!document.getElementById('rf-css')) { const st = document.createElement('style'); st.id = 'rf-css'; st.textContent = CSS; document.head.appendChild(st); }
    el.innerHTML = '<div class="rf-grid"><div class="pn rf-side" id="rf-side"></div><div id="rf-main"></div></div>';
    $('#rf-side').innerHTML = '<div class="bd"><div class="rf-empty mu">loading…</div></div>';
    getJ('index.json').then((idx) => {
      S.idx = idx;
      S.dam = {}; idx.dam.forEach((d) => { const f = famOf(d.id); (S.dam[f] = S.dam[f] || []).push(d); });
      idx.ff.forEach((f) => { f.cat = f.section && FFC.includes(f.section) ? f.section : ffCat(f); });
      (S.dam.ctryprem || []).forEach((d) => { const v = d.id.replace('ctryprem', ''); d.ver = v ? v.replace(/(\D+)(\d+)/, (_, m, y) => m.slice(0, 3) + ' 20' + y) : 'Current'; });
      (S.dam.ctryprem || []).sort((a, b) => (a.ver === 'Current' ? -1 : b.ver === 'Current' ? 1 : verDate(b.ver) - verDate(a.ver)));
      side(); show();
    }).catch((e) => { $('#rf-side').innerHTML = `<div class="bd"><div class="mu" style="padding:30px 10px">Research data not available yet (${esc(e.message)}).<br>GitHub Actions › <b>Research data</b> builds data/acad/.</div></div>`; });
  });

  // ---------------------------------------------------------------- side panel
  function side() {
    const idx = S.idx;
    let h = `<h2><span class="n">REF</span>Research data<span class="s">${esc((idx.asof || '').slice(0, 10))}</span></h2><div class="bd">
      <div class="rf-lbl">Source</div><div class="rf-seg" id="rf-src"><button data-s="dam" aria-pressed="${S.src === 'dam'}">Damodaran · NYU Stern</button><button data-s="ff" aria-pressed="${S.src === 'ff'}">Fama-French · Dartmouth</button></div>`;
    if (S.src === 'dam') {
      const avail = new Set((S.dam[S.fam] || []).map((d) => d.region));
      h += S.fam === 'ctryprem' ? `<div class="rf-lbl">Edition</div><div class="rf-seg" id="rf-reg">${S.dam.ctryprem.map((d) => `<button data-v="${esc(d.ver)}" aria-pressed="${S.ver === d.ver}">${esc(d.ver)}</button>`).join('')}</div>`
        : `<div class="rf-lbl">Region</div><div class="rf-seg" id="rf-reg">${REGIONS.map((r) => `<button data-r="${r}" aria-pressed="${S.reg === r}" ${avail.has(r) || !avail.size ? '' : 'disabled'} title="${r}">${RSHORT[r]}</button>`).join('')}</div>`;
      h += `
        <div class="rf-lbl"><span>Dataset</span><span>${Object.keys(S.dam).length} sets · ${idx.dam.length} files</span></div><input class="rf-in" id="rf-q" placeholder="search datasets" value="${esc(S.q)}">
        <div class="rf-list" id="rf-list" style="margin-top:3px">${FAM.map(([g, a]) => { const it = a.filter(([k, n]) => S.dam[k] && (!S.q || (n + ' ' + k).toLowerCase().includes(S.q.toLowerCase()))); return it.length ? `<div class="rf-grp">${g}</div>` + it.map(([k, n]) => `<div class="rf-it" data-f="${k}" aria-selected="${S.fam === k}">${esc(n)}<small>${S.dam[k].length > 1 ? S.dam[k].map((d) => d.ver || RSHORT[d.region] || d.region).filter((x, i, arr) => arr.indexOf(x) === i).join(' · ') : 'single file'}</small></div>`).join('') : ''; }).join('')}
        ${Object.keys(S.dam).filter((k) => !FAMNAME[k]).map((k) => `<div class="rf-it" data-f="${k}" aria-selected="${S.fam === k}">${esc(S.dam[k][0].title)}<small>${esc(k)}</small></div>`).join('')}</div>
        <p class="note" style="margin-top:6px">All ${idx.dam.length} spreadsheets of <a class="hi" href="${esc(idx.dam_src)}" target="_blank" rel="noopener">Damodaran's current-data page</a>, every sheet kept. Ratios are shown as percentages where the column is a rate.</p>`;
    } else {
      const files = idx.ff.filter((f) => f.cat === S.ffc && (!S.ffq || (f.title + ' ' + f.file).toLowerCase().includes(S.ffq.toLowerCase())));
      h += `<div class="rf-lbl">Category</div><div class="rf-seg" id="rf-ffc">${FFC.filter((c) => idx.ff.some((f) => f.cat === c)).map((c) => `<button data-c="${c}" aria-pressed="${S.ffc === c}">${c}</button>`).join('')}</div>
        <div class="rf-lbl"><span>File</span><span>${files.length} / ${idx.ff.length}</span></div><input class="rf-in" id="rf-ffq" placeholder="search files, e.g. momentum, emerging, 49 industry" value="${esc(S.ffq)}">
        <div class="rf-list" id="rf-fl" style="margin-top:3px">${files.map((f) => `<div class="rf-it" data-ff="${esc(f.id)}" aria-selected="${S.fff === f.id}">${esc(f.title)}<small>${f.tables.length} table${f.tables.length > 1 ? 's' : ''} · ${[...new Set(f.tables.map((t) => t.f))].join('/')} · ${esc((f.tables[0] || {}).a || '').slice(0, 4)}–${esc((f.tables[0] || {}).z || '').slice(0, 4)}</small></div>`).join('')}</div>
        <p class="note" style="margin-top:6px">${idx.ff.length} files of <a class="hi" href="${esc(idx.ff_src)}" target="_blank" rel="noopener">Kenneth French's Data Library</a>; returns in % per period. Daily data are kept for factor files. Every table is also in DATA › XPLR (source FF).</p>`;
    }
    $('#rf-side').innerHTML = h + '</div>';
    const sd = $('#rf-side');
    sd.onclick = (e) => {
      const b = e.target.closest('button,[data-f],[data-ff]'); if (!b || b.disabled) return;
      if (b.dataset.s) { S.src = b.dataset.s; }
      else if (b.dataset.r) { S.reg = b.dataset.r; }
      else if (b.dataset.v) { S.ver = b.dataset.v; }
      else if (b.dataset.f) { S.fam = b.dataset.f; S.sheet = null; S.sort = null; S.col = null; S.row = null; const regs = S.dam[S.fam].map((d) => d.region); if (!regs.includes(S.reg)) S.reg = regs.includes('Emerging markets') ? 'Emerging markets' : regs[0]; }
      else if (b.dataset.c) { S.ffc = b.dataset.c; const cur = S.idx.ff.find((f) => f.id === S.fff); if (!cur || cur.cat !== S.ffc) { const f0 = S.idx.ff.find((f) => f.cat === S.ffc); if (f0) { S.fff = f0.id; S.fft = 0; S.ffsel = null; } } }
      else if (b.dataset.ff) { S.fff = b.dataset.ff; S.fft = 0; S.ffsel = null; }
      side(); show();
    };
    sd.oninput = (e) => { if (e.target.id === 'rf-q') { S.q = e.target.value; const pos = e.target.selectionStart; side(); const i = $('#rf-q'); i.focus(); i.setSelectionRange(pos, pos); } if (e.target.id === 'rf-ffq') { S.ffq = e.target.value; const pos = e.target.selectionStart; side(); const i = $('#rf-ffq'); i.focus(); i.setSelectionRange(pos, pos); } };
  }
  function show() { if (S.src === 'dam') damShow(); else ffShow(); }

  // ---------------------------------------------------------------- Damodaran view
  const pctCol = (name, vals) => {
    if (/^\s*(19|20)\d\d\s*$/.test(name)) return false;
    if (/beta|number|firms|\bcount\b|p\/e|\bpe\b|peg|multiple|ev\/|price\/|\/ebit|\/sales|pbv|\bps\b|sales\/|^year|duration|\$|million|\(x\)|ratio of|coverage ratio|\beps\b|\bdps\b|in basis points|\bmoody|\bs&p rating/i.test(name)) return false;
    const v = vals.filter(isN); if (!v.length) return false;
    return v.filter((x) => Math.abs(x) <= 2.5).length / v.length > 0.9;
  };
  function damFile() { const list = S.dam[S.fam] || []; if (S.fam === 'ctryprem') return list.find((d) => d.ver === S.ver) || list[0]; return list.find((d) => d.region === S.reg) || list.find((d) => d.id === S.fam || d.id === S.fam + 's') || list[0]; }
  function damShow() {
    const meta = damFile(); if (!meta) { $('#rf-main').innerHTML = ''; return; }
    $('#rf-main').innerHTML = `<div class="pn"><div class="bd"><div class="mu" style="padding:30px">loading ${esc(meta.file)}…</div></div></div>`;
    getJ('dam/' + meta.id + '.json').then((d) => damRender(meta, d)).catch((e) => { $('#rf-main').innerHTML = `<div class="pn"><div class="bd dn">${esc(e.message)}</div></div>`; });
  }
  function headerOf(sh) {
    const g = sh.grid; let h = sh.hdr;
    const k = g.slice(0, 200).findIndex((r) => typeof r[0] === 'string' && /^\s*(industry\s*name|industry|country( name)?|year|company name|countries)\s*$/i.test(r[0]) && r.filter((x) => typeof x === 'string').length >= 2);
    if (k >= 0) h = k;
    if (h == null) return null;
    // merge a group-label row above the header when it adds context (e.g. "Effective Tax Rates" over several columns)
    const top = h > 0 ? g[h - 1] : []; let lastTop = null;
    const head = g[h].map((x, j) => { const t = top && top[j]; if (t && typeof t === 'string' && t.length < 60 && !/:$/.test(t)) lastTop = t; return (x == null ? '' : String(x)) || ('col ' + (j + 1)); });
    const rows = []; for (let i = h + 1; i < g.length; i++) { const r = g[i]; if (r.every((x) => x == null)) { if (rows.length) break; continue; } rows.push(r); }
    // a header cell that is really a drop-down value (Damodaran's "Africa" over the region column)
    head.forEach((n, j) => { if (j > 0 && typeof g[h][j] === 'string' && rows.filter((r) => r[j] === g[h][j]).length >= 2) head[j] = /europe|asia|africa|america|caribbean|middle east/i.test(n) ? 'Region' : 'Group'; });
    const notesAfter = g.slice(h + 1 + rows.length).filter((r) => r.some((x) => x != null)).map((r) => r.filter((x) => x != null).join(' · '));
    return { head, rows, pre: g.slice(0, h).filter((r) => r.some((x) => x != null)), notesAfter, lastTop };
  }
  function damRender(meta, d) {
    const sheets = d.sheets;
    if (!S.sheet || !sheets.some((s) => s.name === S.sheet)) { const best = sheets.find((s) => /industry averages|erps by country|historical|country lookup|start here|ratings sheet/i.test(s.name) && s.hdr != null) || sheets.find((s) => s.hdr != null) || sheets[0]; S.sheet = best.name; }
    const sh = sheets.find((s) => s.name === S.sheet);
    const T = headerOf(sh);
    const what = (d.sheets.flatMap((s) => s.grid.slice(0, 12)).find((r) => r && r[0] === 'What is this data?') || []).slice(1).filter(Boolean).join(' · ');
    const upd = (d.sheets.flatMap((s) => s.grid.slice(0, 6)).find((r) => r && /date (of )?update/i.test(String(r[0]))) || [])[1];
    let h = `<div class="pn"><h2><span class="n">REF</span>${esc(FAMNAME[S.fam] || d.title)}<span class="s">${esc(meta.ver || meta.region)} · ${esc(meta.file)}${upd ? ' · updated ' + esc(String(upd).slice(0, 10)) : ''}</span></h2><div class="bd">
      <div class="mu" style="font-size:11px;margin-bottom:6px">${esc(d.title)}${what ? ' — ' + esc(what) : ''} · <a class="hi" href="${esc(meta.url)}" target="_blank" rel="noopener">original file ↗</a>${meta.desc ? ` · <a class="hi" href="${esc(meta.desc)}" target="_blank" rel="noopener">description ↗</a>` : ''}</div>
      <div class="rf-seg" id="rf-sh" style="margin-bottom:6px">${sheets.map((s) => `<button data-sh="${esc(s.name)}" aria-pressed="${s.name === S.sheet}">${esc(s.name)}</button>`).join('')}</div>`;
    if (S.fam === 'ctryprem') h += trCard(d);
    if (!T) {
      h += `<div class="rf-tw"><table class="rf-tb"><tbody>${sh.grid.slice(0, 400).map((r) => `<tr>${r.map((x) => `<td style="text-align:left;white-space:normal">${esc(fmtCell(x))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      $('#rf-main').innerHTML = h + '</div></div>'; wire(meta, d, null); return;
    }
    const ncol = T.head.length;
    const colVals = T.head.map((_, j) => T.rows.map((r) => r[j]));
    const isPct = T.head.map((n, j) => j > 0 && pctCol(n, colVals[j]));
    const numeric = T.head.map((_, j) => colVals[j].filter(isN).length >= Math.max(2, colVals[j].length * 0.5));
    const timeSeries = /^(year|date)/i.test(T.head[0]) && colVals[0].filter(isN).length > 5;
    if (S.col == null || S.col >= ncol || !numeric[S.col]) { S.col = T.head.findIndex((n, j) => numeric[j] && /implied erp \(fcfe\)|^implied erp|^s&p 500 \(includes dividends\)|^beta$|cost of capital|total equity risk premium|^pe$|current pe|ev\/ebitda|pre-tax operating margin|^roe/i.test(n)); if (S.col < 0) S.col = numeric.findIndex((x, j) => x && j > (timeSeries ? 0 : 1)); } if (S.col < 0) S.col = numeric.indexOf(true);
    let rows = T.rows.map((r, i) => ({ r, i }));
    if (S.q2) { const q = S.q2.toLowerCase(); rows = rows.filter((x) => String(x.r[0]).toLowerCase().includes(q)); }
    if (S.sort) { const [j, dir] = S.sort; rows.sort((a, b) => { const x = a.r[j], y = b.r[j]; if (isN(x) && isN(y)) return dir * (x - y); return dir * String(x == null ? '' : x).localeCompare(String(y == null ? '' : y), 'tr'); }); }
    const cell = (x, j) => j === 0 && isN(x) ? String(x) : isN(x) ? (isPct[j] ? nf(x * 100, 2) + '%' : Number.isInteger(x) ? nf(x, 0) : nf(x, Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 100 ? 1 : Math.abs(x) >= 10 ? 2 : 3)) : esc(fmtCell(x));
    if (T.pre.length) h += `<details style="margin-bottom:6px"><summary class="mu" style="cursor:pointer;font-size:11px">Inputs, notes &amp; definitions (${T.pre.length} rows above the table)</summary><div class="rf-kv" style="margin-top:4px">${T.pre.map((r) => { const c = r.filter((x) => x != null); return `<div>${esc(fmtCell(c[0]))}</div><div>${esc(c.slice(1).map((x) => isN(x) && Math.abs(x) < 1 ? nf(x * 100, 2) + '%' : fmtCell(x)).join(' · '))}</div>`; }).join('')}</div></details>`;
    h += `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px"><input class="rf-in" id="rf-q2" style="width:220px" placeholder="filter rows (industry, country, year)" value="${esc(S.q2 || '')}">
      <span class="mu" style="font-size:10.5px">${rows.length} rows · ${ncol} columns · click a header to sort, a row to highlight · chart column: <b class="yl">${esc(T.head[S.col] || '')}</b></span>
      <button class="an-btn" id="rf-csv" style="margin-left:auto">CSV ↓</button>${S.dam[S.fam].length > 1 && !timeSeries ? '<button class="an-btn" id="rf-cmp" title="same row and column in every region">compare regions</button>' : ''}</div>`;
    h += `<div class="rf-tw"><table class="rf-tb"><thead><tr>${T.head.map((n, j) => `<th data-j="${j}" class="${j === S.col ? 'sc' : ''}" title="${esc(n)}">${esc(n)}${S.sort && S.sort[0] === j ? (S.sort[1] > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(({ r, i }) => `<tr data-i="${i}" class="${S.row === i ? 'sel' : ''}${/turkey|türkiye/i.test(String(r[0])) ? ' tr' : ''}">${r.slice(0, ncol).map((x, j) => `<td class="${j === S.col ? 'sc' : ''}">${cell(x, j)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (T.notesAfter.length) h += `<p class="note">${T.notesAfter.slice(0, 6).map(esc).join('<br>')}</p>`;
    h += `<div id="rf-chart" style="margin-top:8px"></div><div id="rf-cmpout"></div>`;
    $('#rf-main').innerHTML = h + '</div></div>';
    wire(meta, d, { T, isPct, numeric, timeSeries, rows });
    damChart(T, isPct, timeSeries);
  }
  const fmtCell = (x) => x == null ? '' : isN(x) ? String(x) : String(x);
  function trCard(d) {
    // Türkiye at a glance from the country-premium workbook
    for (const s of d.sheets) {
      const T = headerOf(s); if (!T) continue;
      const r = T.rows.find((x) => /^turkey|^türkiye/i.test(String(x[0]))); if (!r) continue;
      const cards = T.head.map((n, j) => [n, r[j]]).filter(([n, v], j) => j > 0 && v != null).slice(0, 8);
      return `<div class="rf-lbl">Türkiye · ${esc(s.name)}</div><div class="rf-cards">${cards.map(([n, v]) => `<div class="rf-card"><div class="k">${esc(n)}</div><div class="v">${isN(v) ? (Math.abs(v) < 1 ? nf(v * 100, 2) + '%' : nf(v, 2)) : esc(v)}</div></div>`).join('')}</div>`;
    }
    return '';
  }
  function wire(meta, d, ctx) {
    const m = $('#rf-main');
    m.onclick = (e) => {
      const b = e.target.closest('[data-sh]'); if (b) { S.sheet = b.dataset.sh; S.sort = null; S.col = null; S.row = null; damRender(meta, d); return; }
      const th = e.target.closest('th[data-j]'); if (th && ctx) { const j = +th.dataset.j; if (ctx.numeric[j]) S.col = j; S.sort = S.sort && S.sort[0] === j ? [j, -S.sort[1]] : [j, ctx.numeric[j] ? -1 : 1]; damRender(meta, d); return; }
      const tr = e.target.closest('tr[data-i]'); if (tr) { S.row = +tr.dataset.i; damRender(meta, d); return; }
      if (e.target.id === 'rf-csv' && ctx) { const lines = [ctx.T.head].concat(ctx.rows.map((x) => x.r.slice(0, ctx.T.head.length))).map((r) => r.map((x) => { const s = x == null ? '' : String(x); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines], { type: 'text/csv' })); a.download = meta.id + '_' + S.sheet.replace(/\W+/g, '_') + '.csv'; a.click(); }
      if (e.target.id === 'rf-cmp' && ctx) compareRegions(ctx);
    };
    m.oninput = (e) => { if (e.target.id === 'rf-q2') { S.q2 = e.target.value; const pos = e.target.selectionStart; damRender(meta, d); const i = $('#rf-q2'); i.focus(); i.setSelectionRange(pos, pos); } };
  }
  function damChart(T, isPct, ts) {
    const el = $('#rf-chart'); if (!el || S.col < 0) return;
    const j = S.col, mul = isPct[j] ? 100 : 1, suf = isPct[j] ? '%' : '';
    if (ts) {
      const pts = T.rows.map((r) => [r[0], r[j]]).filter(([a, b]) => isN(a) && isN(b)).map(([a, b]) => ({ x: new Date(Date.UTC(a > 3000 ? 1900 + a / 365.25 : a, 11, 31)), y: b * mul }));
      TT.chart(el, [{ name: T.head[j], color: '#ffd23c', width: 2, values: pts }], { height: 240, yFmt: (v) => nf(v, 1) + suf, tipFmt: (v) => nf(v, 2) + suf });
      return;
    }
    const data = T.rows.map((r, i) => ({ n: String(r[0]), v: isN(r[j]) ? r[j] * mul : null, i })).filter((x) => isN(x.v) && !/^total|^average|market/i.test(x.n));
    data.sort((a, b) => b.v - a.v);
    const sel = data.find((x) => x.i === S.row);
    const show = data.length > 40 ? data.slice(0, 20).concat(sel && data.indexOf(sel) >= 20 && data.indexOf(sel) < data.length - 20 ? [sel] : []).concat(data.slice(-20)) : data;
    const tot = T.rows.find((r) => /^total market|^total|average/i.test(String(r[0])));
    const W = Math.max(320, el.clientWidth), H = 20 + show.length * 15, mg = { t: 8, r: 70, b: 18, l: 230 };
    const x = d3.scaleLinear().domain([Math.min(0, d3.min(show, (d) => d.v)), Math.max(0, d3.max(show, (d) => d.v))]).nice().range([mg.l, W - mg.r]);
    const y = d3.scaleBand().domain(show.map((d) => d.n + '#' + d.i)).range([mg.t, H - mg.b]).padding(0.18);
    el.innerHTML = `<div class="rf-lbl">${esc(T.head[j])} · ${data.length > 40 ? 'top and bottom 20' : 'all rows'}${tot && isN(tot[j]) ? ' · ' + esc(tot[0]) + ': ' + nf(tot[j] * mul, 2) + suf : ''}</div>`;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => nf(v, 1) + suf));
    svg.selectAll('rect').data(show).join('rect').attr('x', (d) => x(Math.min(0, d.v))).attr('width', (d) => Math.max(1, Math.abs(x(d.v) - x(0)))).attr('y', (d) => y(d.n + '#' + d.i)).attr('height', y.bandwidth())
      .style('fill', (d) => d.i === S.row ? '#ffa028' : /turkey/i.test(d.n) ? '#3cc8f0' : d.v >= 0 ? '#2e8a55' : '#a33');
    svg.selectAll('text.n').data(show).join('text').attr('x', mg.l - 5).attr('y', (d) => y(d.n + '#' + d.i) + y.bandwidth() / 2 + 3.5).attr('text-anchor', 'end').text((d) => d.n.length > 38 ? d.n.slice(0, 37) + '…' : d.n).style('fill', (d) => d.i === S.row ? '#ffa028' : '#cfcfcf').style('font-size', '10px');
    svg.selectAll('text.v').data(show).join('text').attr('x', (d) => x(Math.max(0, d.v)) + 4).attr('y', (d) => y(d.n + '#' + d.i) + y.bandwidth() / 2 + 3.5).text((d) => nf(d.v, 2) + suf).style('fill', '#8a8a8a').style('font-size', '9.5px');
  }
  function compareRegions(ctx) {
    const out = $('#rf-cmpout'); const T = ctx.T; const j = S.col;
    const rowName = S.row != null ? String(T.rows[S.row][0]) : null;
    const colName = T.head[j];
    out.innerHTML = '<div class="mu">loading all regions…</div>';
    const files = S.dam[S.fam];
    Promise.all(files.map((f) => getJ('dam/' + f.id + '.json').then((d) => [f, d]).catch(() => [f, null]))).then((arr) => {
      const res = arr.map(([f, d]) => {
        if (!d) return { reg: f.region, v: null };
        const sh = d.sheets.find((s) => s.name.replace(/^D/, '') === S.sheet.replace(/^D/, '')) || d.sheets.find((s) => s.hdr != null && /industry averages/i.test(s.name));
        const TT2 = sh && headerOf(sh); if (!TT2) return { reg: f.region, v: null };
        const jj = TT2.head.findIndex((h) => h === colName); if (jj < 0) return { reg: f.region, v: null };
        const r = rowName ? TT2.rows.find((x) => String(x[0]).toLowerCase() === rowName.toLowerCase()) : TT2.rows.find((x) => /^total market$/i.test(String(x[0]))) || TT2.rows.find((x) => /^total market/i.test(String(x[0])));
        return { reg: f.region, v: r ? r[jj] : null, n: r ? r[0] : null };
      }).sort((a, b) => REGIONS.indexOf(a.reg) - REGIONS.indexOf(b.reg));
      const pct = ctx.isPct[j];
      out.innerHTML = `<div class="rf-lbl">${esc(colName)} · ${esc(rowName || 'Total market')} · by region</div><div class="rf-cards">${res.map((x) => `<div class="rf-card"><div class="k">${esc(x.reg)}</div><div class="v ${x.reg === S.reg ? 'yl' : ''}">${isN(x.v) ? (pct ? nf(x.v * 100, 2) + '%' : nf(x.v, 2)) : '—'}</div></div>`).join('')}</div>`;
    });
  }

  // ---------------------------------------------------------------- Fama-French view
  const PAL = ['#ffd23c', '#3cc8f0', '#2ee66b', '#c86bff', '#ff6b6b', '#ffa028', '#7fd4ff', '#ff9a5c', '#e8e8e8', '#9be564', '#f78fb3', '#a0a0ff'];
  function ffShow() {
    const f = S.idx.ff.find((x) => x.id === S.fff) || S.idx.ff.find((x) => x.cat === S.ffc) || S.idx.ff[0];
    S.fff = f.id; const t = f.tables[S.fft] || f.tables[0];
    $('#rf-main').innerHTML = `<div class="pn"><div class="bd"><div class="mu" style="padding:30px">loading ${esc(f.file)} · ${esc(t.name)}…</div></div></div>`;
    const rfFile = f.cat === 'Factors' || /Breakpoints/i.test(f.file) ? null : { M: 'F-F_Research_Data_Factors__0', A: 'F-F_Research_Data_Factors__1', W: 'F-F_Research_Data_Factors_weekly__0', D: 'F-F_Research_Data_Factors_daily__0' }[t.f];
    Promise.all([getJ(`ff/${f.id}__${t.k}.json.gz`), rfFile ? getJ(`ff/${rfFile}.json.gz`).catch(() => null) : null]).then(([d, r]) => { if (r) { const j = r.c.indexOf('RF'); S.rfmap = j < 0 ? null : new Map(r.d.map((x, i) => [x, r.v[j][i]])); } else S.rfmap = null; ffRender(f, t, d); }).catch((e) => { $('#rf-main').innerHTML = `<div class="pn"><div class="bd dn">${esc(e.message)}</div></div>`; });
  }
  function ffRender(f, t, d) {
    const isRet = !/number of firms|average firm size|sum of be|be\s*\/\s*me|op\b|inv\b|breakpoint|value weight|equal weight.*average|average of/i.test(t.name) || /return/i.test(t.name);
    const asRet = isRet && !/Breakpoints/i.test(f.file);
    if (!S.ffsel || S.ffsel.some((c) => !d.c.includes(c))) S.ffsel = d.c.filter((c) => c !== 'RF').slice(0, Math.min(6, d.c.length));
    const T = d.d.map((s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
    const ppy = { D: 252, W: 52, M: 12, A: 1 }[d.f] || 12;
    const rngYears = { '': 0, '5Y': 5, '10Y': 10, '20Y': 20, '30Y': 30, '50Y': 50 }[S.ffr] || 0;
    const i0 = rngYears ? Math.max(0, T.findIndex((x) => x >= Date.UTC(new Date(T[T.length - 1]).getUTCFullYear() - rngYears, 0, 1))) : 0;
    const rf = d.c.indexOf('RF');
    const stats = (j) => {
      const r = d.v[j].slice(i0).filter(isN); if (r.length < 3) return null;
      const m = d3.mean(r), sd = d3.deviation(r);
      const rfv = f.cat !== 'Factors' && S.rfmap ? d.d.slice(i0).map((x) => S.rfmap.get(x)) : null;
      const ex = rfv ? d.v[j].slice(i0).map((x, k) => isN(x) && isN(rfv[k]) ? x - rfv[k] : null).filter(isN) : null;
      const mex = ex && ex.length ? d3.mean(ex) : null;
      let cum = 1, peak = 1, mdd = 0; d.v[j].slice(i0).forEach((x) => { if (!isN(x)) return; cum *= 1 + x / 100; peak = Math.max(peak, cum); mdd = Math.min(mdd, cum / peak - 1); });
      const n = r.length; const sk = d3.mean(r.map((x) => ((x - m) / sd) ** 3));
      return { n, ann: (Math.pow(cum, ppy / n) - 1) * 100, mean: m * ppy, vol: sd * Math.sqrt(ppy), sharpe: (mex != null ? mex : m) / sd * Math.sqrt(ppy), t: m / (sd / Math.sqrt(n)), min: d3.min(r), max: d3.max(r), mdd: mdd * 100, skew: sk, last: r[r.length - 1] };
    };
    let h = `<div class="pn"><h2><span class="n">REF</span>${esc(f.title)}<span class="s">${esc(f.file)} · ${{ D: 'daily', W: 'weekly', M: 'monthly', A: 'annual' }[d.f] || ''} · ${esc(d.d[0])} → ${esc(d.d[d.d.length - 1])}</span></h2><div class="bd">
      <div class="rf-seg" style="margin-bottom:6px">${f.tables.map((x, k) => `<button data-t="${k}" aria-pressed="${k === S.fft}" title="${esc(x.name)}">${esc(x.name.length > 46 ? x.name.slice(0, 44) + '…' : x.name)} <span class="mu">${x.f}</span></button>`).join('')}</div>
      ${f.notes ? `<details style="margin-bottom:6px"><summary class="mu" style="cursor:pointer;font-size:11px">File notes</summary><p class="note">${esc(f.notes)}</p></details>` : ''}
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:6px">
        <span class="rf-seg" id="rf-mode">${(asRet ? [['cum', 'growth of 1'], ['ret', 'returns'], ['roll', 'rolling 12m / 3y'], ['dd', 'drawdown']] : [['ret', 'values']]).map(([k, l]) => `<button data-m="${k}" aria-pressed="${S.ffmode === k || (!asRet && k === 'ret')}">${l}</button>`).join('')}</span>
        <span class="rf-seg" id="rf-rng">${['', '5Y', '10Y', '20Y', '30Y', '50Y'].map((k) => `<button data-rg="${k}" aria-pressed="${S.ffr === k}">${k || 'all'}</button>`).join('')}</span>
        <button class="an-btn" id="rf-ffcsv" style="margin-left:auto">CSV ↓</button></div>
      <div class="rf-lbl"><span>Series (${d.c.length}) — click to toggle</span><span><a href="#" class="hi" id="rf-all">all</a> · <a href="#" class="hi" id="rf-none">none</a></span></div>
      <div class="rf-chips" id="rf-chips">${d.c.map((c) => { const k = S.ffsel.indexOf(c); return `<label><input type="checkbox" data-c="${esc(c)}" ${k >= 0 ? 'checked' : ''}><i style="background:${k >= 0 ? PAL[k % PAL.length] : '#333'}"></i>${esc(c)}</label>`; }).join('')}</div>
      <div id="rf-ffchart" style="margin-top:8px"></div>`;
    if (asRet) {
      const rows = S.ffsel.map((c) => [c, stats(d.c.indexOf(c))]).filter((x) => x[1]);
      h += `<div class="rf-lbl" style="margin-top:8px"><span>Statistics ${S.ffr ? 'over the last ' + S.ffr : 'over the full history'}</span><span>${f.cat === 'Factors' ? 'Sharpe = mean / volatility (factors are excess or long-short returns)' : S.rfmap ? 'Sharpe on returns over the 1-month T-bill (FF RF)' : 'Sharpe = mean / volatility'}</span></div>
        <div class="rf-tw" style="max-height:none"><table class="rf-tb"><thead><tr><th>Series</th><th>Obs</th><th>Compound p.a.</th><th>Mean p.a.</th><th>Volatility p.a.</th><th>Sharpe</th><th>t-stat (mean)</th><th>Worst</th><th>Best</th><th>Max drawdown</th><th>Skew</th><th>Last</th></tr></thead><tbody>
        ${rows.map(([c, s]) => `<tr><td>${esc(c)}</td><td>${s.n}</td><td>${nf(s.ann, 2)}%</td><td>${nf(s.mean, 2)}%</td><td>${nf(s.vol, 2)}%</td><td>${nf(s.sharpe, 2)}</td><td class="${Math.abs(s.t) > 2 ? 'yl' : ''}">${nf(s.t, 2)}</td><td class="dn">${nf(s.min, 2)}</td><td class="up">${nf(s.max, 2)}</td><td class="dn">${nf(s.mdd, 1)}%</td><td>${nf(s.skew, 2)}</td><td>${nf(s.last, 2)}</td></tr>`).join('')}</tbody></table></div>`;
      if (rows.length > 1) {
        const cols = rows.map(([c]) => d.c.indexOf(c));
        const corr = (a, b) => { const x = [], y = []; d.v[a].slice(i0).forEach((v, k) => { const w = d.v[b][i0 + k]; if (isN(v) && isN(w)) { x.push(v); y.push(w); } }); const mx = d3.mean(x), my = d3.mean(y); let s = 0, sx = 0, sy = 0; x.forEach((v, k) => { s += (v - mx) * (y[k] - my); sx += (v - mx) ** 2; sy += (y[k] - my) ** 2; }); return s / Math.sqrt(sx * sy); };
        h += `<div class="rf-lbl" style="margin-top:8px">Correlation</div><div class="rf-tw" style="max-height:none"><table class="rf-tb" style="width:auto"><thead><tr><th></th>${rows.map(([c]) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${cols.map((a, i) => `<tr><td>${esc(rows[i][0])}</td>${cols.map((b) => { const r = corr(a, b); return `<td style="background:${r >= 0 ? `rgba(46,230,107,${Math.abs(r) * 0.55})` : `rgba(255,69,69,${Math.abs(r) * 0.55})`}">${nf(r, 2)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
    }
    $('#rf-main').innerHTML = h + '</div></div>';
    ffChart(d, T, i0, asRet, ppy);
    const m = $('#rf-main');
    m.onclick = (e) => {
      const b = e.target.closest('button'); if (b) { if (b.dataset.t) { S.fft = +b.dataset.t; S.ffsel = null; ffShow(); return; } if (b.dataset.m) { S.ffmode = b.dataset.m; ffRender(f, t, d); return; } if (b.dataset.rg !== undefined) { S.ffr = b.dataset.rg; ffRender(f, t, d); return; } if (b.id === 'rf-ffcsv') { const lines = [['date'].concat(d.c)].concat(d.d.map((x, i) => [x].concat(d.v.map((a) => isN(a[i]) ? a[i] : '')))).map((r) => r.join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines], { type: 'text/csv' })); a.download = f.id + '_' + S.fft + '.csv'; a.click(); return; } }
      if (e.target.id === 'rf-all') { e.preventDefault(); S.ffsel = d.c.slice(0, 12); ffRender(f, t, d); }
      if (e.target.id === 'rf-none') { e.preventDefault(); S.ffsel = []; ffRender(f, t, d); }
    };
    m.onchange = (e) => { const c = e.target.dataset && e.target.dataset.c; if (c == null) return; S.ffsel = e.target.checked ? S.ffsel.concat([c]) : S.ffsel.filter((x) => x !== c); ffRender(f, t, d); };
  }
  function ffChart(d, T, i0, asRet, ppy) {
    const el = $('#rf-ffchart'); if (!el) return;
    const mode = asRet ? S.ffmode : 'ret';
    const series = S.ffsel.map((c, k) => {
      const j = d.c.indexOf(c); const a = d.v[j]; const pts = [];
      if (mode === 'cum' || mode === 'dd') { let cum = 1, peak = 1; for (let i = i0; i < a.length; i++) { if (!isN(a[i])) continue; cum *= 1 + a[i] / 100; peak = Math.max(peak, cum); pts.push({ x: new Date(T[i]), y: mode === 'cum' ? cum : (cum / peak - 1) * 100 }); } }
      else if (mode === 'roll') { const w = ppy === 1 ? 3 : ppy * (ppy >= 12 ? 3 : 1); for (let i = Math.max(i0, w - 1); i < a.length; i++) { const s = a.slice(i - w + 1, i + 1); if (s.some((x) => !isN(x))) continue; const c2 = s.reduce((p, x) => p * (1 + x / 100), 1); pts.push({ x: new Date(T[i]), y: (Math.pow(c2, ppy / w) - 1) * 100 }); } }
      else { for (let i = i0; i < a.length; i++) if (isN(a[i])) pts.push({ x: new Date(T[i]), y: a[i] }); }
      return { name: c, color: PAL[k % PAL.length], width: 1.6, values: pts };
    }).filter((s) => s.values.length);
    if (!series.length) { el.innerHTML = '<div class="mu" style="padding:20px">Select series above.</div>'; return; }
    const log = mode === 'cum';
    const o = { height: 300, yFmt: (v) => mode === 'cum' ? (v >= 10 ? nf(v, 0) : v >= 1 ? nf(v, 1) : nf(v, 2)) : nf(v, 1) + (asRet ? '%' : ''), tipFmt: (v) => mode === 'cum' ? nf(v, 2) + '×' : nf(v, 2) + (asRet ? '%' : '') };
    if (log) o.log = true;
    TT.chart(el, series, o);
    if (mode === 'roll') el.insertAdjacentHTML('afterbegin', `<div class="mu" style="font-size:10.5px">rolling ${ppy === 1 ? '3-year' : ppy >= 12 ? '3-year (' + (ppy * 3) + ' obs)' : '1-year'} compound return, annualised</div>`);
    if (log) el.insertAdjacentHTML('afterbegin', '<div class="mu" style="font-size:10.5px">growth of 1 invested at the start (log scale)</div>');
  }

  window.TTref = (fam, reg) => { S.src = 'dam'; S.fam = fam; if (reg) S.reg = reg; if (window.TTshow) window.TTshow('analiz', 'REF'); if (S.idx) { side(); show(); } };
})();
