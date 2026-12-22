// Markets › MKT: market watch. A dense quote board (last, 1D, 1W, YTD, 3-month sparkline) across Türkiye, equities, rates, FX,
// commodities, volatility and crypto; today's movers and breadth in BIST 100 and Nasdaq 100; key 3-month charts; calendar, headlines
// and central banks. Prices: data/watch.txt (scripts/livequotes.py, refreshed with the live prices every ~5 minutes); Türkiye bonds,
// TLREF, CDS and European/Japanese 10Y yields from the rest of the terminal.
(function () {
  const P = window.TTparse;
  dash.loader('watch', { description: '', fn: P.tsv });
  dash.loader('refrates', { description: '', fn: P.tsv });
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => typeof v === 'number' && isFinite(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const sg = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const PC = (v) => isN(v) ? sg(v) + N(Math.abs(v), Math.abs(v) >= 100 ? 1 : 2) + '%' : '—';
  const BP = (v) => isN(v) ? sg(v) + N(Math.abs(v), 1) : '—';
  const tone = (td, v, inv) => { if (!isN(v) || Math.abs(v) < 0.005) return; td.classList.add((inv ? -v : v) > 0 ? 'up' : 'dn'); };

  // where a row leads when clicked
  const GO = { tr: ['equity'], us: ['equity', 'WEI'], eu: ['equity', 'WEI'], as: ['equity', 'WEI'], rt: ['fixed', 'WB'], fx: ['fx', 'WCRS'], cm: ['cmdty', 'GLCO'], vo: ['deriv', 'VOL'], cr: ['fx'] };
  const GO_LAB = { 'USD/TRY': ['fx', 'FXC'], 'EUR/TRY': ['fx', 'FXC'], 'Gram gold, TRY': ['cmdty', 'METL'], 'Türkiye 2Y': ['fixed', 'GOVT'], 'Türkiye 10Y': ['fixed', 'GOVT'],
    'TLREF O/N': ['mm', 'BTMM'], 'Türkiye 5Y CDS': ['credit', 'CRPR'], 'Bund 10Y': ['fixed', 'WB'], 'Gilt 10Y': ['fixed', 'WB'], 'JGB 10Y': ['fixed', 'WB'] };
  const SEC = [['tr', 'Türkiye'], ['us', 'US equities'], ['eu', 'Europe'], ['as', 'Asia & EM'], ['rt', 'Rates · yields %, changes bp'], ['fx', 'FX'], ['cm', 'Commodities · front month'], ['vo', 'Volatility'], ['cr', 'Crypto · USD'], ['ir', 'Money market · reference rates %, changes bp']];

  const TODAY = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10); // Istanbul date
  // rows from the rest of the terminal, in the same shape as watch rows
  function extra() {
    const out = [];
    const sdm = rows('tr_sdm');
    [['2Y yield', 'Türkiye 2Y'], ['10Y yield', 'Türkiye 10Y']].forEach(([k, lab]) => {
      const r = sdm.find((x) => x.name === k); if (!r || !isN(r.value)) return; const s = (r.spark || []).filter(isN);
      const b = (n) => s.length > n ? (r.value - s[s.length - 1 - n]) * 100 : null;
      const mv = b(1), sd = s.length > 20 ? d3.deviation(s.slice(-62).map((v, i, a) => i ? (v - a[i - 1]) * 100 : null).filter(isN)) : null;
      out.push({ grp: 'tr', label: lab, kind: 'y', dec: 2, last: r.value, d1: mv, soft: isN(mv) && isN(sd) && Math.abs(mv) <= 1.5 * sd, w1: b(5), ytd: null, spark: s.slice(-66), note: 'fitted benchmark, annually compounded (GOVT) · a grey 1D is within the usual noise of the curve fit' });
    });
    const tl = rows('rates').filter((r) => isN(r.tlref)).sort((a, b) => a.tarih < b.tarih ? -1 : 1);
    if (tl.length) { const s = tl.map((r) => r.tlref), l = s[s.length - 1], b = (n) => s.length > n ? (l - s[s.length - 1 - n]) * 100 : null; out.push({ grp: 'tr', label: 'TLREF O/N', kind: 'y', dec: 2, last: l, d1: b(1), w1: b(5), spark: s.slice(-66) }); }
    rows('refrates').filter((r) => /^(SOFR|EFFR|€STR|SONIA)$/.test(String(r.label))).forEach((r) => { /* full table in MONEY MKTS › USMM 2 */ const sp = String(r.spark || '').split(',').map(Number).filter(isFinite);
      out.push({ grp: 'ir', label: String(r.label), kind: 'y', dec: /EURIBOR|€STR|SONIA/.test(r.label) ? 3 : 2, last: r.last, d1: isN(r.d1) ? r.d1 : null, w1: isN(r.w1) ? r.w1 : null, ytd: null, spark: sp, note: (r.note || '') + (r.date ? ' · ' + r.date : '') }); });
    const cds = rows('cds').find((r) => /^Turkey|^Türkiye/.test(String(r.country)));
    if (cds && isN(cds.cds5y)) out.push({ grp: 'tr', label: 'Türkiye 5Y CDS', kind: 'c', dec: 0, last: cds.cds5y, d1: null, w1: null, ytd: null, note: 'bp · weekly source, 1M change ' + PC(cds.var1m) + ' · as of ' + (cds.date || '') });
    const wb = rows('wb');
    [['Germany', 'Bund 10Y'], ['United Kingdom', 'Gilt 10Y'], ['Japan', 'JGB 10Y']].forEach(([c, lab]) => { const r = wb.find((x) => x.country === c); if (r && isN(r.y10)) out.push({ grp: 'rt', label: lab, kind: 'y', dec: 3, last: r.y10, d1: isN(r.chg10) ? r.chg10 : null, note: 'CNBC / central-bank close' }); });
    return out;
  }
  const board = () => {
    const w = rows('watch').map((r) => { const sp = r.spark && Array.isArray(r.spark.v) ? r.spark : { d: [], v: Array.isArray(r.spark) ? r.spark : [] }; return Object.assign({}, r, { label: String(r.label), grp: String(r.grp), spark: sp.v, sparkD: sp.d }); });
    // Treasuries: CNBC bond-equivalent yields as on the Fixed Income tab (Yahoo's ^IRX is a discount rate and trails by a session)
    const ust = rows('ust'); w.forEach((r) => { const m = /^UST (\d+[MY])$/.exec(r.label), u = m && ust.find((x) => x.tenor === m[1]); if (!u || !isN(u.yield) || !u.date) return;
      Object.assign(r, { last: u.yield, d1: isN(u.chg_1d) ? u.chg_1d : r.d1, w1: isN(u.chg_1w) ? u.chg_1w : r.w1, asof: u.date, note: 'CNBC benchmark yield · ' + u.date }); });
    const all = w.concat(extra());
    const ord = (r) => { const i = w.indexOf(r); return i >= 0 ? i : 1000; };
    return SEC.map(([g, t]) => [g, t, all.filter((r) => r.grp === g).sort((a, b) => {
      // Türkiye: indices, then bonds and money, then FX and gold
      if (g === 'tr') { const k = (x) => ({ 'BIST 100': 0, 'BIST 30': 1, 'BIST Banks': 2, 'Türkiye 2Y': 3, 'Türkiye 10Y': 4, 'TLREF O/N': 5, 'Türkiye 5Y CDS': 6, 'USD/TRY': 7, 'EUR/TRY': 8, 'Gram gold, TRY': 9 })[x.label] ?? 20; return k(a) - k(b); }
      if (g === 'rt') { const k = (x) => ({ 'UST 3M': 0, 'UST 5Y': 1, 'UST 10Y': 2, 'UST 30Y': 3, 'Bund 10Y': 4, 'Gilt 10Y': 5, 'JGB 10Y': 6 })[x.label] ?? 20; return k(a) - k(b); }
      return ord(a) - ord(b); })]).filter((x) => x[2].length);
  };
  const spark = (td, s, up) => {
    s = (s || []).filter(isN); if (s.length < 3) return;
    const w = 46, h = 15, x = d3.scaleLinear().domain([0, s.length - 1]).range([1, w - 1]), y = d3.scaleLinear().domain(d3.extent(s)).range([h - 2, 2]);
    const svg = d3.select(td).append('svg').attr('width', w).attr('height', h).attr('aria-hidden', 'true');
    svg.append('path').attr('d', d3.line().x((_, i) => x(i)).y((v) => y(v))(s)).attr('fill', 'none').attr('stroke', up ? 'var(--up)' : 'var(--dn)').attr('stroke-width', 1.1);
  };
  dash.draw('mk-board', (el) => {
    el.replaceChildren(); const B = board(); if (!B.length) { el.textContent = 'Market watch data not loaded yet.'; return; }
    B.forEach(([g, title, list]) => {
      const sec = document.createElement('section'); const h = document.createElement('h3'); h.textContent = title; sec.appendChild(h);
      const t = document.createElement('table'); t.className = 'tb mk-t';
      t.innerHTML = '<thead><tr><th></th><th class="r">Last</th><th class="r">1D</th><th class="r">1W</th><th class="r">YTD</th><th class="r">3M</th></tr></thead>';
      const bd = t.createTBody();
      list.forEach((r) => {
        const tr = bd.insertRow(); const y = r.kind === 'y', c = r.kind === 'c', inv = y || c || r.label === 'USD/TRY' || r.label === 'EUR/TRY' || g === 'vo';
        const go = GO_LAB[r.label] || GO[g]; if (go) { tr.classList.add('mk-go'); tr.onclick = () => window.TTshow && window.TTshow(go[0], go[1]); }
        tr.title = r.label + (r.note ? ' · ' + r.note : '') + (go ? ' · click to open' : '');
        const c0 = tr.insertCell(); c0.textContent = r.label; c0.className = 'mk-n';
        const c1 = tr.insertCell(); c1.className = 'r mk-l'; c1.textContent = N(r.last, isN(r.dec) ? Math.min(+r.dec, 4) : 2);
        [['d1', 'mk-d'], ['w1', ''], ['ytd', '']].forEach(([k, cl]) => { const td = tr.insertCell(); td.className = 'r ' + cl; const v = r[k]; td.textContent = y ? BP(v) : c ? '—' : PC(v); if (k === 'd1' && r.soft) td.classList.add('mu'); else tone(td, v, inv);
          if (k === 'd1' && r.asof && String(r.asof).slice(0, 10) < TODAY()) { td.style.opacity = 0.6; td.title = 'Last close: ' + String(r.asof).slice(0, 10); } });
        const s = tr.insertCell(); s.className = 'r'; const sp = (r.spark || []).filter(isN); const upS = sp.length > 1 ? ((sp[sp.length - 1] >= sp[0]) !== inv) : true; spark(s, sp, upS);
        if (sp.length > 4) { s.style.cursor = 'zoom-in'; s.title = 'Tıkla: büyüt'; s.addEventListener('click', (e) => { e.stopPropagation(); bigChart(r.label, r, sp, y, inv, upS); }); }
      });
      sec.appendChild(t); el.appendChild(sec);
    });
  });
  dash.draw('mk-asof', (el) => { const m = /^updated:\s*(.+)$/m.exec((window.TT_RAW || {}).watch || ''); el.textContent = 'Prices as of ' + (m ? m[1] : '—') + '; BIST and US stocks ~15 min delayed. A dimmed 1D is the previous session. Click a row to open its tab'; });

  // top strip: the eight numbers most desks keep in view, with today's move
  const K = [['mk-k1', 'BIST 100', 'tr'], ['mk-k2', 'USD/TRY', 'tr'], ['mk-k3', 'Türkiye 2Y', 'tr'], ['mk-k4', 'S&P 500', 'us'], ['mk-k5', 'UST 10Y', 'rt'], ['mk-k6', 'EUR/USD', 'fx'], ['mk-k7', 'Brent', 'cm'], ['mk-k8', 'Gold', 'cm']];
  K.forEach(([id, lab]) => {
    const get = () => { for (const [, , list] of board()) { const r = list.find((x) => x.label === lab); if (r) return r; } return null; };
    dash.draw(id, (el) => { const r = get(); el.textContent = r ? N(r.last, r.kind === 'y' ? 2 : isN(r.dec) ? Math.min(+r.dec, 4) : 2) + (r.kind === 'y' ? '%' : '') : '—'; });
    dash.draw(id + '-c', (el) => { const r = get(); el.replaceChildren(); if (!r) { el.textContent = '—'; return; } const inv = r.kind === 'y' || lab === 'USD/TRY';
      const a = document.createElement('span'); a.textContent = '1D ' + (r.kind === 'y' ? BP(r.d1) + ' bp' : PC(r.d1)); if (r.soft) a.className = 'mu'; else tone(a, r.d1, inv);
      const b = document.createElement('span'); b.className = 'mu'; b.textContent = ' · ' + (isN(r.ytd) ? 'YTD ' + (r.kind === 'y' ? BP(r.ytd) + ' bp' : PC(r.ytd)) : isN(r.w1) ? '1W ' + (r.kind === 'y' ? BP(r.w1) + ' bp' : PC(r.w1)) : ''); el.append(a, b); });
  });

  // movers and breadth from the heatmap screens (BIST 100 and Nasdaq 100 constituents, 1-day change)
  const movers = (id, src, link) => dash.draw(id, (el) => {
    el.replaceChildren(); const r = rows(src).filter((x) => isN(x.chg1d)); if (!r.length) { el.textContent = 'No constituent data.'; return; }
    const up = r.filter((x) => x.chg1d > 0).length, dn = r.filter((x) => x.chg1d < 0).length, ma = r.filter((x) => isN(x.ma50) && isN(x.price));
    const ab = ma.length ? ma.filter((x) => x.price > x.ma50).length / ma.length * 100 : null;
    const s = r.slice().sort((a, b) => b.chg1d - a.chg1d), med = s[Math.floor(s.length / 2)].chg1d;
    const br = document.createElement('div'); br.className = 'mk-br';
    br.innerHTML = '<span><b class="up">' + up + '</b> up</span><span><b class="dn">' + dn + '</b> down</span><span>median <b>' + PC(med) + '</b></span>' + (ab != null ? '<span>above 50-day avg <b>' + N(ab, 0) + '%</b></span>' : '');
    const bar = document.createElement('div'); bar.className = 'mk-ad'; bar.innerHTML = '<i class="u" style="flex:' + up + '"></i><i class="d" style="flex:' + dn + '"></i>';
    const g = document.createElement('div'); g.className = 'mk-mv';
    [['Leaders', s.slice(0, 7)], ['Laggards', s.slice(-7).reverse()]].forEach(([t, list]) => {
      const tb = document.createElement('table'); tb.className = 'tb'; tb.innerHTML = '<thead><tr><th>' + t + '</th><th class="r">Last</th><th class="r">1D</th><th class="r">1M</th></tr></thead>';
      const bd = tb.createTBody(); list.forEach((x) => { const tr = bd.insertRow(); tr.title = String(x.name || x.symbol); tr.classList.add('mk-go'); tr.onclick = () => window.TTshow && window.TTshow(link[0], link[1]);
        const a = tr.insertCell(); a.textContent = String(x.symbol).replace('.IS', ''); a.className = 'cy'; const b = tr.insertCell(); b.className = 'r'; b.textContent = N(x.price, x.price > 1000 ? 0 : 2);
        const c = tr.insertCell(); c.className = 'r'; c.textContent = PC(x.chg1d); tone(c, x.chg1d); const d = tr.insertCell(); d.className = 'r mu'; d.textContent = PC(x.chg1m); });
      g.appendChild(tb); });
    el.append(br, bar, g);
  });
  movers('mk-mv-bist', 'heat_bist', ['heat', 'BIST']);
  movers('mk-mv-ndx', 'heat_ndx', ['heat', 'NDX']);

  // enlarged view of a key chart (click on a small chart)
  let big = null;
  function bigChart(lab, r, s, y, inv, up) {
    if (!big) {
      big = document.createElement('div'); big.className = 'fu-card mk-big';
      big.addEventListener('click', (e) => { if (e.target === big || e.target.closest('.fu-x')) big.hidden = true; });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && big) big.hidden = true; });
      (document.querySelector('.bt') || document.body).appendChild(big);
    }
    big.innerHTML = '<div class="fu-in"><button class="fu-x" title="Kapat (Esc)">✕</button><div class="fu-h"><b>' + lab.replace(/</g, '') + '</b></div><div class="tt-chart" style="min-height:440px"></div></div>';
    big.hidden = false;
    const c = big.querySelector('.tt-chart');
    // dates: from the row when it has them, otherwise business days back from today
    let xs = r.sparkD && r.sparkD.length === s.length ? r.sparkD.map((d) => TT.parseD(d)) : null;
    if (!xs) { xs = []; const d = new Date(); d.setHours(0, 0, 0, 0); while (xs.length < s.length) { if (d.getDay() % 6) xs.unshift(new Date(d)); d.setDate(d.getDate() - 1); } }
    TT.chart(c, [{ name: lab, color: up ? '#2ee66b' : '#ff4545', width: 2, area: true, values: s.map((v, i) => ({ x: xs[i], y: v })) }],
      { height: 440, legend: false, yFmt: (v) => N(v, Math.abs(v) >= 1000 ? 0 : 2), tipFmt: (v) => N(v, Math.abs(v) >= 1000 ? 0 : 3) });
  }

  // key charts: 3 months of daily closes
  const CH = [['BIST 100', 'tr'], ['USD/TRY', 'tr'], ['Gram gold, TRY', 'tr'], ['S&P 500', 'us'], ['UST 10Y', 'rt'], ['Dollar index', 'fx'], ['Brent', 'cm'], ['Gold', 'cm']];
  dash.draw('mk-charts', (el) => {
    el.replaceChildren(); const B = board(); const all = B.flatMap((x) => x[2]);
    CH.forEach(([lab]) => {
      const r = all.find((x) => x.label === lab); if (!r || !r.sparkD || r.sparkD.length !== (r.spark || []).length) return; const s = r.spark; if (s.length < 5) return;
      const box = document.createElement('div'); box.className = 'mk-ch';
      const y = r.kind === 'y', inv = y || lab === 'USD/TRY', ch = (s[s.length - 1] / s[0] - 1) * 100, chb = (s[s.length - 1] - s[0]) * 100;
      const h = document.createElement('div'); h.className = 'mk-chh';
      h.innerHTML = '<b></b><span class="v"></span><span class="c"></span>'; h.children[0].textContent = lab; h.children[1].textContent = N(r.last, y ? 2 : isN(r.dec) ? Math.min(+r.dec, 4) : 2) + (y ? '%' : '');
      h.children[2].textContent = '3M ' + (y ? BP(chb) + ' bp' : PC(ch)); tone(h.children[2], y ? chb : ch, inv);
      const c = document.createElement('div'); c.className = 'tt-chart'; c.style.minHeight = '120px';
      box.append(h, c); el.appendChild(box);
      const up = (s[s.length - 1] >= s[0]) !== inv;
      box.style.cursor = 'zoom-in'; box.title = 'Tıkla: büyüt';
      box.addEventListener('click', (e) => { if (e.target.closest('button,a')) return; bigChart(lab, r, s, y, inv, up); });
      TT.chart(c, [{ name: lab, color: up ? '#2ee66b' : '#ff4545', width: 1.6, area: true, values: s.map((v, i) => ({ x: TT.parseD(r.sparkD[i]), y: v })) }],
        { height: 120, legend: false, yFmt: (v) => N(v, Math.abs(v) >= 1000 ? 0 : 2), tipFmt: (v) => N(v, Math.abs(v) >= 1000 ? 0 : 3) });
    });
  });
})();
