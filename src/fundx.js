// Funds: the whole TEFAS universe (data/fund_all.txt) — FSCR screener and a fund card that opens when any fund code is clicked.
(function () {
  const P = window.TTparse;
  dash.loader('fund_all', { description: '', fn: P.tsv });
  // TEFAS asset-type codes (dagilimSiraliGetirT columns)
  const LB = { hs: 'Equities', yhs: 'Foreign equities', dt: 'Government bonds', db: 'Government bills', hb: 'Treasury bills', dot: 'FX-linked government bonds', eut: 'Eurobonds',
    kba: 'Government external debt', kibd: 'Government domestic FX debt', kks: 'Government lease certificates', kkstl: 'Government lease certificates (TRY)', kksd: 'Government lease certificates (FX)',
    kksyd: 'Government lease certificates abroad', ost: 'Corporate bonds', fb: 'Commercial paper', bb: 'Bank bills', osdb: 'Corporate external debt', osks: 'Corporate lease certificates',
    oksyd: 'Corporate lease certificates abroad', vdm: 'Asset-backed securities', ybkb: 'Foreign government debt', ybosb: 'Foreign corporate debt', yba: 'Foreign debt securities',
    tr: 'Reverse repo', r: 'Repo', tpp: 'Takasbank money market', bpp: 'Borsa İstanbul money market', btaa: 'BIST committed trades (buy)', btas: 'BIST committed trades (sell)',
    vm: 'Term deposits', vmtl: 'Deposits (TRY)', vmd: 'Deposits (FX)', vmau: 'Deposits (gold)', kh: 'Participation accounts', khtl: 'Participation accounts (TRY)', khd: 'Participation accounts (FX)', khau: 'Participation accounts (gold)',
    km: 'Precious metals', kmbyf: 'Precious-metal ETFs', kmkba: 'Precious-metal government debt', kmkks: 'Precious-metal government lease certificates',
    byf: 'Exchange-traded funds', ybyf: 'Foreign ETFs', yyf: 'Investment fund units', fkb: 'Fund units', gykb: 'Real-estate fund units', gsykb: 'Venture-capital fund units',
    gyy: 'Real-estate investments', gsyy: 'Venture-capital investments', gas: 'Real-estate certificates', vint: 'Futures cash margin', t: 'Derivatives', d: 'Other', ymk: 'Foreign securities' };
  const GR = [['Equity', '#ffa028', ['hs', 'yhs']], ['Government debt', '#3cc8f0', ['dt', 'db', 'hb', 'dot', 'eut', 'kba', 'kibd', 'kks', 'kkstl', 'kksd', 'kksyd', 'ybkb']],
    ['Corporate debt', '#7fd4ff', ['ost', 'fb', 'bb', 'osdb', 'osks', 'oksyd', 'vdm', 'ybosb', 'yba']], ['Cash & money market', '#2ee66b', ['tr', 'r', 'tpp', 'bpp', 'btaa', 'btas', 'vm', 'vmtl', 'vmd', 'kh', 'khtl', 'khd', 'vint']],
    ['Gold & metals', '#ffd23c', ['km', 'kmbyf', 'kmkba', 'kmkks', 'vmau', 'khau']], ['Funds', '#c86bff', ['byf', 'ybyf', 'yyf', 'fkb', 'gykb', 'gsykb']], ['Other', '#8a8a8a', []]];
  const FX = new Set(['yhs', 'eut', 'kba', 'kibd', 'kksd', 'kksyd', 'dot', 'osdb', 'oksyd', 'ybkb', 'ybosb', 'yba', 'vmd', 'khd', 'ybyf', 'ymk']);
  const grpOf = (k) => (GR.find((g) => g[2].includes(k)) || GR[GR.length - 1])[0];
  // TEFAS categories are Turkish: shown in English, the original stays in the tooltip
  const CEN = [['Para Piyasası', 'Money market'], ['Serbest', 'Hedge (free) funds'], ['Borçlanma Araçları', 'Debt securities'], ['Hisse Senedi Yoğun', 'Equity-intensive'], ['Katılım Hisse', 'Participation, equity'], ['Hisse Senedi', 'Equity'], ['Kıymetli Madenler', 'Precious metals'], ['Katılım Değişken', 'Participation, flexible'], ['Katılım Standart', 'Participation, standard'], ['Katılım Katkı', 'Participation, state contribution'], ['Katılım', 'Participation'], ['Fon Sepeti', 'Fund of funds'], ['Değişken', 'Flexible'], ['Karma', 'Balanced'], ['Altın Katılım', 'Gold, participation'], ['Altın', 'Gold'], ['Gümüş', 'Silver'], ['Endeks', 'Index'], ['Yabancı', 'Foreign'], ['Başlangıç Katılım', 'Starter, participation'], ['Başlangıç', 'Starter'], ['Devlet Katkısı', 'State contribution'], ['Dış Borçlanma', 'Eurobonds'], ['Kamu Yabancı Para', 'Government FX debt'], ['Kamu Borçlanma', 'Government debt'], ['Kira Sertifikas', 'Lease certificates'], ['Merkezi Alacağın', 'Receivables (central)'], ['OKS Katılım', 'Auto-enrolment, participation'], ['OKS', 'Auto-enrolment, standard'], ['Standart', 'Standard'], ['Yaşam Döngüsü', 'Life-cycle / target date'], ['Özel Sektör', 'Corporate debt']];
  window.TTfcat = (c) => { const s = String(c || ''), m = CEN.find(([k]) => s.startsWith(k)); return m ? m[1] : s; };
  const KIND = { YAT: 'Investment fund', EMK: 'Pension fund', BYF: 'Exchange-traded fund' };
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => typeof v === 'number' && isFinite(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => typeof v === 'number' && isFinite(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const BN = (v) => typeof v === 'number' && isFinite(v) ? (v >= 1e9 ? N(v / 1e9, 1) + 'bn' : v >= 1e6 ? N(v / 1e6, 0) + 'm' : N(v / 1e3, 0) + 'k') : '—';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const tone = (td, v) => { if (isN(v)) td.classList.add(v > 0 ? 'up' : v < 0 ? 'dn' : 'mu'); };
  const CAP = { r1m: 60, r3m: 120, r6m: 200, ytd: 400, r1y: 400, r3y: 2500, r5y: 10000 }; // past these a TEFAS return is a unit-split artefact
  // size / investors / price not yet refreshed in fund_all: take them from the daily fund files that carry them
  let EXTRA = null;
  const fill = (o) => {
    if (!EXTRA) { EXTRA = {}; ['fq1', 'fq2', 'fq3', 'fmm', 'fdebt', 'fc_hisse', 'fc_degisken', 'fc_katilim', 'fc_sepet', 'fc_serbest', 'fc_bes'].forEach((id) => { const d = dash.data(id); (d.status === 'ok' && Array.isArray(d.data) ? d.data : []).forEach((r) => { const c = r.code || r.symbol; if (c) EXTRA[c] = r; }); }); }
    const r = EXTRA[o.code]; if (!r) return;
    const sz = isN(r.fund_size) ? r.fund_size : r.total_assets; if (!isN(o.size) && isN(sz)) o.size = sz; if (!isN(o.investors) && isN(r.investor_count)) o.investors = r.investor_count;
    if (!isN(o.price) && isN(r.price)) o.price = r.price; if (!isN(o.d1) && isN(r.daily_return)) o.d1 = r.daily_return;
  };
  let DB = null;
  const db = () => {
    if (DB) return DB; const d = dash.data('fund_all'); if (d.status !== 'ok' || !Array.isArray(d.data) || !d.data.length) return null;
    DB = { list: d.data.map((r) => { const o = Object.assign({}, r); o.code = String(r.code); o.name = String(r.name || ''); o.al = String(r.alloc || '').split(';').filter(Boolean).map((x) => { const p = x.split(':'); return [p[0], +p[1]]; }).filter((x) => isFinite(x[1]));
      const g = {}; o.al.forEach(([k, w]) => { const n = grpOf(k); g[n] = (g[n] || 0) + w; }); o.grp = g; Object.entries(CAP).forEach(([k, c]) => { if (isN(o[k]) && !(o[k] > -90 && o[k] < c)) o[k] = null; }); fill(o); o.eq = (g.Equity || 0); o.gold = g['Gold & metals'] || 0; o.fx = o.al.reduce((s, [k, w]) => s + (FX.has(k) ? w : 0), 0); return o; }) };
    DB.by = {}; DB.list.forEach((o) => { DB.by[o.code] = o; });
    DB.cats = [...new Set(DB.list.map((o) => o.kind + '|' + o.category))].sort();
    return DB;
  };
  window.FUdb = db;
  document.addEventListener('tt-data', () => { DB = null; EXTRA = null; });

  // ---------------------------------------------------------------- fund card (modal)
  let box = null;
  function card(code) {
    const D = db(); const o = D && D.by[code]; if (!o) return false;
    if (!box) { box = document.createElement('div'); box.className = 'fu-card'; box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.fu-x')) box.hidden = true; });
      (document.querySelector('.bt') || document.body).appendChild(box); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box) box.hidden = true; }); }
    const peers = D.list.filter((x) => x.kind === o.kind && x.category === o.category);
    const rank = (k) => { const v = peers.filter((x) => isN(x[k])).sort((a, b) => b[k] - a[k]); const i = v.indexOf(o); return i >= 0 ? (i + 1) + ' / ' + v.length : '—'; };
    const med = (k) => { const v = peers.map((x) => x[k]).filter(isN).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
    const tbl = (rows) => '<table class="tb">' + rows.map((r) => '<tr>' + r.map((c, i) => '<td class="' + (i ? 'r' : 'mu') + '">' + c + '</td>').join('') + '</tr>').join('') + '</table>';
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const P2 = [['1M', 'r1m'], ['3M', 'r3m'], ['6M', 'r6m'], ['YTD', 'ytd'], ['1Y', 'r1y'], ['3Y', 'r3y'], ['5Y', 'r5y']];
    const grp = GR.map(([n, c]) => [n, c, o.grp[n] || 0]).filter((x) => x[2] > 0.05);
    const sum = grp.reduce((s, x) => s + x[2], 0) || 1;
    box.innerHTML = '<div class="fu-in"><button class="fu-x" title="Close (Esc)">✕</button>' +
      '<div class="fu-h"><b>' + esc(o.code) + '</b> ' + esc(o.name) + '</div><div class="fu-s">' + esc(KIND[o.kind] || o.kind) + ' · ' + esc(window.TTfcat(o.category)) + (isN(o.risk) ? ' · risk class ' + o.risk + ' of 7' : '') + '</div>' +
      '<div class="fu-g"><div><h3>FACTS</h3>' + tbl([['Price', isN(o.price) ? N(o.price, 6) + ' TRY' : '—'], ['Fund size', BN(o.size) + ' TRY'], ['Investors', N(o.investors, 0)], ['1-day return', PC(o.d1, 2)],
        ['Size & investors as of', esc(String(o.det_date || 'daily fund file'))], ['Funds in category', String(peers.length)]]) +
      '<p class="note"><a href="https://www.tefas.gov.tr/FonAnaliz.aspx?FonKod=' + encodeURIComponent(o.code) + '" target="_blank" rel="noopener">Open on TEFAS ↗</a></p></div>' +
      '<div><h3>RETURNS, TRY · VS CATEGORY</h3><table class="tb"><thead><tr><th></th><th class="r">Fund</th><th class="r">Category median</th><th class="r">Rank</th></tr></thead>' +
        P2.map(([l, k]) => '<tr><td class="mu">' + l + '</td><td class="r ' + (isN(o[k]) ? (o[k] >= 0 ? 'up' : 'dn') : '') + '">' + PC(o[k]) + '</td><td class="r mu">' + PC(med(k)) + '</td><td class="r mu">' + rank(k) + '</td></tr>').join('') + '</table></div></div>' +
      '<h3>PORTFOLIO ALLOCATION' + (o.alloc_date ? ' · ' + esc(String(o.alloc_date)) : '') + '</h3>' +
      (o.al.length ? '<div class="fu-bar">' + grp.map(([n, c, w]) => '<span style="flex:' + w / sum + ';background:' + c + '" title="' + n + ' ' + N(w, 1) + '%"></span>').join('') + '</div>' +
        '<div class="fu-leg">' + grp.map(([n, c, w]) => '<span><i style="background:' + c + '"></i>' + n + ' <b>' + N(w, 1) + '%</b></span>').join('') + (o.fx > 0.5 ? '<span class="mu">FX-linked assets ' + N(o.fx, 1) + '%</span>' : '') + '</div>' +
        '<table class="tb">' + o.al.map(([k, w]) => '<tr><td>' + esc(LB[k] || k.toUpperCase()) + '</td><td class="mu">' + grpOf(k) + '</td><td class="r">' + N(w, 2) + '%</td><td style="width:40%"><div class="fu-w" style="width:' + Math.min(100, Math.abs(w)) + '%"></div></td></tr>').join('') + '</table>'
        : '<p class="note">TEFAS has not published an asset breakdown for this fund in the last few days.</p>') +
      '<p class="note">Source: TEFAS. The breakdown is by asset type as reported daily to TEFAS, not by individual holding; weights can exceed 100% or be negative with repo or derivatives. Category median and rank use every fund of the same TEFAS category.</p></div>';
    box.hidden = false; return true;
  }
  window.FUcard = card;
  // any fund code in any table opens the card
  document.addEventListener('click', (e) => {
    const td = e.target.closest && e.target.closest('td, .fu-code'); if (!td || (box && box.contains(td))) return;
    const t = (td.dataset.fund || td.textContent || '').trim(); if (!/^[A-Z0-9]{3}$/.test(t)) return;
    const D = db(); if (!D || !D.by[t]) return;
    if (!td.closest('#funds') && !td.dataset.fund) return;
    card(t);
  });
  document.addEventListener('mouseover', (e) => {
    const td = e.target.closest && e.target.closest('#funds td'); if (!td || td.classList.contains('fu-code')) return;
    const t = td.textContent.trim(); if (/^[A-Z0-9]{3}$/.test(t)) { const D = db(); if (D && D.by[t]) td.classList.add('fu-code'); }
  });

  // ---------------------------------------------------------------- FSCR screener
  const S = { q: '', kind: 'YAT', cat: '', sort: 'size', dir: -1, min: 0, tilt: '' };
  const COLS = [['code', 'Code'], ['name', 'Fund'], ['category', 'Category'], ['risk', 'Risk', 'r'], ['r1m', '1M', 'r'], ['r3m', '3M', 'r'], ['r6m', '6M', 'r'], ['ytd', 'YTD', 'r'], ['r1y', '1Y', 'r'], ['r3y', '3Y', 'r'],
    ['size', 'Size TRY', 'r'], ['investors', 'Investors', 'r'], ['eq', 'Equity %', 'r'], ['gold', 'Gold %', 'r'], ['fx', 'FX %', 'r']];
  const TILT = { '': 'any portfolio', eq: 'equity ≥ 50%', gold: 'gold & metals ≥ 50%', fx: 'FX-linked ≥ 50%', cash: 'cash & money market ≥ 50%', gov: 'government debt ≥ 50%' };
  const PRESETS = [['Largest', { sort: 'size' }], ['Money market · 1M', { cat: 'Para Piyasası Şemsiye Fonu', sort: 'r1m' }], ['Debt · 1M', { cat: 'Borçlanma Araçları Şemsiye Fonu', sort: 'r1m' }],
    ['Equity · 1Y', { cat: 'Hisse Senedi Şemsiye Fonu', sort: 'r1y' }], ['Precious metals · 1Y', { cat: 'Kıymetli Madenler Şemsiye Fonu', sort: 'r1y' }], ['Participation · 1Y', { cat: 'Katılım Şemsiye Fonu', sort: 'r1y' }],
    ['Pension · 1Y', { kind: 'EMK', sort: 'r1y' }], ['ETFs · 1Y', { kind: 'BYF', sort: 'r1y' }]];
  function filtered() {
    const D = db(); if (!D) return [];
    const q = S.q.trim().toLocaleUpperCase('tr');
    return D.list.filter((o) => (!S.kind || o.kind === S.kind) && (!S.cat || o.category === S.cat) && (!q || o.code.includes(q) || o.name.toLocaleUpperCase('tr').includes(q)) &&
      (!S.min || (isN(o.size) && o.size >= S.min)) &&
      (!S.tilt || (S.tilt === 'eq' ? o.eq >= 50 : S.tilt === 'gold' ? o.gold >= 50 : S.tilt === 'fx' ? o.fx >= 50 : S.tilt === 'cash' ? (o.grp['Cash & money market'] || 0) >= 50 : (o.grp['Government debt'] || 0) >= 50)));
  }
  dash.draw('fu-scr', (el) => {
    const D = db(); el.replaceChildren(); if (!D) { el.textContent = 'Fund universe not loaded yet.'; return; }
    const bar = document.createElement('div'); bar.className = 'fu-ctl';
    const inp = document.createElement('input'); inp.placeholder = 'Search code or name…'; inp.value = S.q;
    const sel = (opts, v, cb) => { const s = document.createElement('select'); opts.forEach(([k, t]) => { const o = document.createElement('option'); o.value = k; o.textContent = t; if (k === v) o.selected = true; s.appendChild(o); }); s.onchange = () => cb(s.value); return s; };
    const kinds = sel([['', 'All types'], ['YAT', 'Investment funds'], ['EMK', 'Pension funds'], ['BYF', 'Exchange-traded funds']], S.kind, (v) => { S.kind = v; S.cat = ''; render(); });
    const cats = () => sel([['', 'All categories']].concat(D.cats.filter((c) => !S.kind || c.startsWith(S.kind + '|')).map((c) => [c.split('|')[1], window.TTfcat(c.split('|')[1]) + (S.kind ? '' : ' (' + c.split('|')[0] + ')')])), S.cat, (v) => { S.cat = v; render(); });
    let catSel = cats();
    const mins = sel([['0', 'any size'], ['1e8', '≥ 100m TRY'], ['1e9', '≥ 1bn TRY'], ['1e10', '≥ 10bn TRY']], String(S.min || 0), (v) => { S.min = +v; render(); });
    const tilt = sel(Object.entries(TILT), S.tilt, (v) => { S.tilt = v; render(); });
    const cnt = document.createElement('span'); cnt.className = 'mu';
    // presets (replace the old FSRT category-leader tables)
    const pre = document.createElement('div'); pre.className = 'seg'; pre.style.margin = '0 0 4px';
    PRESETS.forEach(([t, o]) => { const b = document.createElement('button'); b.textContent = t; const full = Object.assign({ kind: 'YAT', cat: '', sort: 'size' }, o); b.setAttribute('aria-pressed', String(['kind', 'cat', 'sort'].every((k) => S[k] === full[k]) && !S.q && !S.min && !S.tilt));
      b.onclick = () => { Object.assign(S, { q: '', kind: 'YAT', cat: '', sort: 'size', dir: -1, min: 0, tilt: '' }, o); dash.draw('fu-scr'); }; pre.appendChild(b); });
    el.append(pre);
    bar.append(inp, kinds, catSel, mins, tilt, cnt);
    const tw = document.createElement('div'); tw.className = 'tw'; tw.style.maxHeight = '70vh';
    el.append(bar, tw);
    let tmr = 0; inp.oninput = () => { clearTimeout(tmr); tmr = setTimeout(() => { S.q = inp.value; render(); }, 150); };
    function render() {
      const nc = cats(); catSel.replaceWith(nc); catSel = nc;
      const v = filtered(); const k = S.sort;
      v.sort((a, b) => { const x = a[k], y = b[k]; if (typeof x === 'string' || typeof y === 'string') return S.dir * String(x || '').localeCompare(String(y || ''), 'tr'); return (isN(x) ? 0 : 1) - (isN(y) ? 0 : 1) || S.dir * ((x || 0) - (y || 0)); });
      cnt.textContent = v.length + ' funds' + (v.length > 200 ? ' · first 200 shown' : '') + ' · click a code for the card';
      const t = document.createElement('table'); t.className = 'tb sticky';
      const hr = t.createTHead().insertRow();
      COLS.forEach(([c, lab, cl]) => { const th = document.createElement('th'); th.textContent = lab + (S.sort === c ? (S.dir < 0 ? ' ▼' : ' ▲') : ''); if (cl) th.className = cl; th.style.cursor = 'pointer';
        th.onclick = () => { if (S.sort === c) S.dir = -S.dir; else { S.sort = c; S.dir = (c === 'code' || c === 'name' || c === 'category') ? 1 : -1; } render(); }; hr.appendChild(th); });
      const bd = t.createTBody();
      v.slice(0, 200).forEach((o) => { const tr = bd.insertRow();
        COLS.forEach(([c, , cl]) => { const td = tr.insertCell(); const x = o[c];
          if (c === 'code') { td.textContent = o.code; td.className = 'fu-code'; td.dataset.fund = o.code; return; }
          if (c === 'name') { td.textContent = o.name.length > 58 ? o.name.slice(0, 56) + '…' : o.name; td.title = o.name; return; }
          if (c === 'category') { td.textContent = window.TTfcat(o.category); td.title = o.category; td.className = 'mu'; return; }
          td.className = cl || '';
          if (c === 'size') td.textContent = BN(x); else if (c === 'investors') td.textContent = N(x, 0); else if (c === 'risk') td.textContent = isN(x) ? String(x) : '—';
          else if (c === 'eq' || c === 'gold' || c === 'fx') { td.textContent = o.al.length ? N(x, 0) : '—'; td.classList.add('mu'); }
          else { td.textContent = PC(x); tone(td, x); } }); });
      tw.replaceChildren(t);
    }
    render();
  });
  // FSCR 2: category overview from the full universe (median returns, fund count, total size, average asset mix)
  dash.draw('fu-cat', (tb) => {
    const D = db(); tb.replaceChildren(); if (!D) return;
    const med = (a) => { a = a.filter(isN).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
    const by = {}; D.list.forEach((o) => { const k = o.kind + '|' + o.category; (by[k] = by[k] || []).push(o); });
    Object.keys(by).sort().forEach((k) => {
      const a = by[k]; const [kind, cat] = k.split('|'); const tot = a.reduce((s, o) => s + (isN(o.size) ? o.size : 0), 0);
      const wsum = a.reduce((s, o) => s + (isN(o.size) && o.al.length ? o.size : 0), 0);
      const mix = (g) => wsum ? a.reduce((s, o) => s + (isN(o.size) && o.al.length ? o.size * (o.grp[g] || 0) : 0), 0) / wsum : null;
      const tr = tb.insertRow(); const c = (t, cl) => { const td = tr.insertCell(); td.textContent = t; if (cl) td.className = cl; return td; };
      tr.classList.add('mk-go'); tr.title = 'Show these funds in the screener';
      tr.onclick = () => { Object.assign(S, { q: '', kind, cat, sort: 'r1y', dir: -1, min: 0, tilt: '' }); dash.draw('fu-scr'); const h = document.querySelector('[data-draw="fu-scr"]'); if (h) h.closest('.pn').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      c(window.TTfcat(cat), 'cy'); c(kind, 'mu'); c(String(a.length), 'r'); c(tot > 0 ? BN(tot) : '—', 'r');
      ['r1m', 'r3m', 'ytd', 'r1y', 'r3y'].forEach((p) => { const v = med(a.map((o) => o[p])); tone(c(PC(v), 'r'), v); });
      ['Equity', 'Government debt', 'Corporate debt', 'Cash & money market', 'Gold & metals', 'Funds'].forEach((g) => c(N(mix(g), 0), 'r mu'));
    });
  });
  dash.draw('fu-scr-meta', (el) => { const m = /^timestamp:\s*(\S+)/m.exec((window.TT_RAW || {}).fund_all || ''); const w = /^with_size:\s*(\d+)/m.exec((window.TT_RAW || {}).fund_all || ''); const n = /^funds:\s*(\d+)/m.exec((window.TT_RAW || {}).fund_all || '');
    el.textContent = 'TEFAS, ' + (n ? n[1] : '?') + ' funds · updated ' + (m ? m[1].replace('T', ' ').slice(0, 16) : '—') + ' · size known for ' + (w ? w[1] : '?') + ' (refreshed ~450 funds a day, oldest first)'; });
})();
