// CBRT (TCMB) page: where the banking system's TRY liquidity surplus/deficit comes from (analytical balance sheet),
// balance-sheet structure, and reserves (gross, net, net excluding swaps, IRFCL composition).
//
// Liquidity identity (analytical balance sheet, every item in thousand TRY, holds to rounding):
//   OMO position (P.2Ba, + = CBRT absorbing = surplus, − = CBRT lending = deficit)
//   = (Foreign assets − FX liabilities) + Treasury claims + Credit to banks + Other items + Valuation
//     − Currency in circulation − Required reserves (TRY) − Banks' free deposits − Public deposits − Funds & non-bank deposits
(function () {
  const P = window.TTparse;
  dash.loader('cb_ab', { description: '', fn: P.md(null) });
  dash.loader('cb_res', { description: '', fn: P.md(null) });
  dash.loader('cb_irfcl', { description: '', fn: P.md(null) });
  dash.loader('cb_liqd', { description: '', fn: P.md(null) });
  // daily CBRT net funding, bn TRY (+ = CBRT lending = deficit)
  dash.calc('fi_liq', { inputs: ['cb_liqd'], title: 'fi_liq', fn: (d) => (d || []).filter((r) => typeof r.APIFON3 === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r) => ({ date: r.tarih, net_bn: r.APIFON3 / 1000 })) });
  const isN = (v) => typeof v === 'number' && !isNaN(v);
  const tn = (v) => v / 1e9; // thousand TRY -> trillion TRY

  // Components of the liquidity position: [key, label, colour, fn(row) in thousand TRY]
  const COMP = [
    ['nfa', 'Net foreign assets', '#2ee66b', (r) => r.AB_A02 - r.AB_A10],
    ['trs', 'Treasury securities', '#3cc8f0', (r) => r.AB_A05],
    ['crb', 'Credit to banks (rediscount etc.)', '#4f7cff', (r) => r.AB_A06 + (r.AB_A061 || 0)],
    ['oth', 'Other assets, net', '#c86bff', (r) => r.AB_A07],
    ['val', 'Valuation account', '#ffd23c', (r) => r.AB_A08],
    ['cur', 'Currency in circulation', '#ff4545', (r) => -r.AB_A17],
    ['rr', 'Required reserves (TRY)', '#ff8c42', (r) => -r.AB_A19],
    ['free', 'Banks’ free deposits', '#ff6b9a', (r) => -r.AB_A20],
    ['pub', 'Public deposits', '#a0a0a0', (r) => -r.AB_A25],
    ['fnd', 'Funds & non-bank deposits', '#6b6b6b', (r) => -(r.AB_A21 + r.AB_A22)]
  ];
  window.CB_COMP = COMP;

  dash.calc('cb_w', { inputs: ['cb_ab', 'cb_res', 'cb_irf'], title: 'cb_w', fn: (ab, res, irf) => {
    const rs = {}; (res || []).forEach((r) => { rs[r.tarih] = r; });
    let prev = null;
    const out = (ab || []).filter((r) => isN(r.AB_A02) && isN(r.AB_A24)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r) => {
      const o = { date: r.tarih, usd: r.DK_USD_A_YTL, liq: tn(r.AB_A24) };
      COMP.forEach(([k, , , f]) => { o[k] = tn(f(r)); });
      const usd = r.DK_USD_A_YTL;
      o.rm = tn(r.AB_A17 + r.AB_A19 + r.AB_A20 + r.AB_A21 + r.AB_A22);
      o.nda = o.rm - o.nfa;
      o.cic = tn(r.AB_A17); o.rrq = tn(r.AB_A19); o.frd = tn(r.AB_A20); o.pubd = tn(r.AB_A25); o.trs_tn = tn(r.AB_A05);
      // FX liabilities and net reserves in $ bn (thousand TRY / USDTRY / 1e6)
      const D = (v) => isN(usd) && isN(v) ? v / usd / 1e6 : null;
      o.fa_usd = D(r.AB_A02); o.fxl_ext = D(r.AB_A11); o.fxl_bank = D(r.AB_A14); o.fxl_pub = D(r.AB_A10 - r.AB_A11 - r.AB_A14);
      // Net reserves as the CBRT itself defines them (stand-by/programme balance sheet, item 2A "net international
      // reserves" = gross FX reserves − banks' FX deposits − IMF/SDR allocation − other FX liabilities); this is the figure
      // quoted in the press. The analytical-balance-sheet measure (foreign assets − all FX liabilities, i.e. also netting
      // the Treasury's and other public FX deposits) is stricter and kept as nir_ab.
      o.nir_ab = D(r.AB_A02 - r.AB_A10);
      // the programme balance sheet is published a week after the analytical one: until it arrives, carry the
      // last CBRT-definition figure forward by the week's change in the analytical measure (flagged as an estimate)
      o.nir = isN(r.AB_N06) ? D(r.AB_N06) : (prev && prev.nir != null && o.nir_ab != null && prev.nir_ab != null ? prev.nir + (o.nir_ab - prev.nir_ab) : o.nir_ab);
      o.nir_est = !isN(r.AB_N06);
      prev = o;
      const s = rs[r.tarih];
      if (s) {
        o.gross = isN(s.AB_TOPLAM) ? s.AB_TOPLAM / 1000 : null; o.gold = isN(s.AB_C1) ? s.AB_C1 / 1000 : null; o.fx = isN(s.AB_C2) ? s.AB_C2 / 1000 : null;
        o.sw_buy = isN(s.SWAPTEKTAR_TOTALSTOKALIMYONLU) ? s.SWAPTEKTAR_TOTALSTOKALIMYONLU / 1000 : 0;
        o.sw_sell = isN(s.SWAPTEKTAR_TOTALSTOKSATIMYONLU) ? s.SWAPTEKTAR_TOTALSTOKSATIMYONLU / 1000 : 0;
        o.sw_net = o.sw_buy - o.sw_sell;
        o.nir_xm = o.nir != null ? o.nir - o.sw_net : null;
      }
      return o;
    });
    // Swaps outside the market book: the CBRT's swap lines with other central banks (Qatar, China, UAE, Korea…).
    // They are not in the weekly swap statistics; the month-end IRFCL (item 2.2, short positions in FX forwards and
    // swaps against TRY) holds them together with the buy-direction market swaps, so lines = IRFCL 2.2 − buy-direction
    // stock at that month-end. Weeks after the latest IRFCL keep the latest figure. Net reserves excluding swaps, the
    // figure quoted in the press and by bank economists, = net reserves − net market swaps − central-bank swap lines.
    const lines = {};
    (irf || []).forEach((m) => { if (!isN(m.fwd)) return; const ym = m.date.slice(0, 7); const w = out.filter((o) => o.date.slice(0, 7) === ym && o.sw_buy != null).pop(); if (w) lines[ym] = -m.fwd - w.sw_buy; });
    const ks = Object.keys(lines).sort(); let k = 0, cur = null;
    out.forEach((o) => { const ym = o.date.slice(0, 7); while (k < ks.length && ks[k] < ym) cur = lines[ks[k++]]; const same = lines[ym];
      // for a month whose IRFCL is out, the previous month-end figure applies within the month (the line can change at month-end)
      o.sw_cb = cur != null ? Math.max(0, cur) : (same != null ? Math.max(0, same) : null); o.sw_cb_m = cur != null ? ks[k - 1] : null;
      o.nir_xs = o.nir_xm != null ? o.nir_xm - (o.sw_cb || 0) : null; });
    return out;
  } });

  // Gross reserves can be a week ahead of / behind the balance sheet: keep its own series
  dash.calc('cb_gross', { inputs: ['cb_res'], title: 'cb_gross', fn: (res) => (res || []).filter((r) => isN(r.AB_TOPLAM)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r) => ({ date: r.tarih, gross: r.AB_TOPLAM / 1000, gold: r.AB_C1 / 1000, fx: r.AB_C2 / 1000 })) });

  dash.calc('cb_irf', { inputs: ['cb_irfcl'], title: 'cb_irf', fn: (m) => (m || []).filter((r) => isN(r.REZVARPD_K3)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r) => ({
    date: r.tarih, sec: r.REZVARPD_K3 / 1000, dep: r.REZVARPD_K4 / 1000, imf: ((r.REZVARPD_K8 || 0) + (r.REZVARPD_K9 || 0)) / 1000, gold: r.REZVARPD_K10 / 1000, fwd: isN(r.DOVVARNC_K14) ? r.DOVVARNC_K14 / 1000 : null
  })) });

  // Month-end net reserves (last business day, at that day's USD/TRY) and net of every FX forward/swap
  // position in the IRFCL (2.2 net short positions: CBRT market swaps, swap lines with other central banks, forwards)
  dash.loader('cb_m', { description: '', fn: P.md(null) });
  dash.calc('cb_mend', { inputs: ['cb_m', 'cb_irf'], title: 'cb_mend', fn: (m, irf) => {
    const f = {}; (irf || []).forEach((r) => { f[r.date.slice(0, 7)] = r.fwd; });
    return (m || []).filter((r) => isN(r.AB_A02) && isN(r.AB_A10) && isN(r.DK_USD_A_YTL)).sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r) => {
      const nir = (isN(r.AB_N06) ? r.AB_N06 : r.AB_A02 - r.AB_A10) / r.DK_USD_A_YTL / 1e6, fw = f[r.tarih.slice(0, 7)];
      return { date: r.tarih, nir, fwd: isN(fw) ? fw : null, nir_all: isN(fw) ? nir + fw : null };
    });
  } });

  // Change table: contribution of each item to the change in the liquidity position
  dash.calc('cb_chg', { inputs: ['cb_w'], title: 'cb_chg', fn: (w) => {
    if (!w || w.length < 2) return [];
    const L = w[w.length - 1];
    const back = (n) => w[Math.max(0, w.length - 1 - n)];
    const ye = w.filter((r) => r.date < L.date.slice(0, 4) + '-01-01').pop() || w[0];
    const yago = w.filter((r) => r.date <= (Number(L.date.slice(0, 4)) - 1) + L.date.slice(4)).pop() || w[0];
    const row = (k, label, color) => ({ key: k, label, color, level: L[k], d1w: L[k] - back(1)[k], d4w: L[k] - back(4)[k], dytd: L[k] - ye[k], d1y: L[k] - yago[k] });
    const out = COMP.map(([k, label, color]) => row(k, label, color));
    out.push(Object.assign(row('liq', 'Liquidity surplus (+) / deficit (−)', '#ffa028'), { total: true }));
    out.ytd_from = ye.date; out.y_from = yago.date; out.date = L.date;
    return out.map((r) => Object.assign(r, { asof: L.date, ytd_from: ye.date, y_from: yago.date }));
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const S = (v, d) => v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d);
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const last = (id, k) => { const r = rows(id).filter((x) => typeof x[k] === 'number'); return r.length ? r[r.length - 1] : null; };
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone, r.inv); });
  const fail = (el, msg) => { d3.select(el).selectAll('*').remove(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = msg; el.appendChild(p); };
  const PD = (s) => TT.parseD(s);

  // Signed stacked columns with an optional line overlay.
  // data: [{x:Date, v:{key:value}, line:number}], keys: [{key,label,color}]
  function stack(el, data, keys, o) {
    o = o || {};
    d3.select(el).selectAll('*').remove();
    if (!data.length) return fail(el, 'No data.');
    const lg = d3.select(el).append('div').attr('class', 'tt-legend');
    keys.forEach((k) => lg.append('span').style('--sw', k.color).text(k.label));
    if (o.lineLabel) lg.append('span').attr('class', 'dash').style('--sw', o.lineColor || '#e8e8e8').text(o.lineLabel);
    const W = Math.max(280, el.clientWidth), H = o.height || 300;
    const segs = data.map((d) => { let up = 0, dn = 0; return keys.map((k) => { const v = d.v[k.key] || 0; const y0 = v >= 0 ? up : dn; if (v >= 0) up += v; else dn += v; return { d, k, v, y0, y1: y0 + v }; }); });
    const lo = d3.min(segs.flat(), (s) => Math.min(s.y0, s.y1)), hi = d3.max(segs.flat(), (s) => Math.max(s.y0, s.y1));
    const ln = data.map((d) => d.line).filter((v) => v != null);
    const y = d3.scaleLinear().domain([Math.min(lo, d3.min(ln) || 0, 0), Math.max(hi, d3.max(ln) || 0, 0)]).nice();
    const yF = o.yFmt || ((v) => N(v, 1)), tF = o.tipFmt || ((v) => S(v, 2));
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', el.getAttribute('aria-label') || 'Stacked columns');
    const gy = svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(6).tickFormat(yF));
    let ml = 0; gy.selectAll('text').each(function () { ml = Math.max(ml, this.getComputedTextLength()); });
    const m = { t: 8, r: 12, b: 22, l: Math.ceil(ml) + 12 };
    y.range([H - m.b, m.t]);
    gy.attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(yF).tickSizeOuter(0));
    svg.insert('g', ':first-child').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(W - m.l - m.r)).tickFormat(''));
    const x = d3.scaleBand().domain(data.map((d) => +d.x)).range([m.l, W - m.r]).padding(o.pad == null ? 0.18 : o.pad);
    const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor((W - m.l - m.r) / 62))));
    const span = (data[data.length - 1].x - data[0].x) / 864e5; const xF = o.xFmt || (span > 250 ? TT.mShort : TT.dShort);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(x.domain().filter((d, i) => i % every === 0)).tickFormat((d) => xF(new Date(d))).tickSizeOuter(0));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', '#8a8a8a');
    const anim = TT.anim && TT.motion();
    const r = svg.append('g').selectAll('rect').data(segs.flat()).join('rect')
      .attr('x', (s) => x(+s.d.x)).attr('width', x.bandwidth()).style('fill', (s) => o.signColors ? (s.v >= 0 ? o.signColors[0] : o.signColors[1]) : s.k.color).style('opacity', 0.92)
      .attr('y', (s) => anim ? y(0) : y(Math.max(s.y0, s.y1))).attr('height', (s) => anim ? 0 : Math.abs(y(s.y0) - y(s.y1)));
    if (anim) r.transition().delay((s, i) => Math.floor(i / keys.length) * 12).duration(500).ease(d3.easeCubicOut).attr('y', (s) => y(Math.max(s.y0, s.y1))).attr('height', (s) => Math.abs(y(s.y0) - y(s.y1)));
    if (ln.length) {
      const pts = data.filter((d) => d.line != null);
      svg.append('path').datum(pts).attr('d', d3.line().x((d) => x(+d.x) + x.bandwidth() / 2).y((d) => y(d.line))).style('fill', 'none').style('stroke', o.lineColor || '#e8e8e8').style('stroke-width', 2);
      svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (d) => x(+d.x) + x.bandwidth() / 2).attr('cy', (d) => y(d.line)).attr('r', data.length > 60 ? 1.8 : 2.8).style('fill', o.lineColor || '#e8e8e8');
    }
    const tip = d3.select(el).append('div').attr('class', 'tt-tip').style('display', 'none');
    const rule = svg.append('rect').style('fill', '#ffa028').style('opacity', 0.12).style('display', 'none');
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px] = d3.pointer(ev);
        const i = Math.max(0, Math.min(data.length - 1, Math.floor((px - m.l) / ((W - m.l - m.r) / data.length))));
        const d = data[i];
        rule.style('display', null).attr('x', x(+d.x) - 1).attr('width', x.bandwidth() + 2).attr('y', m.t).attr('height', H - m.t - m.b);
        tip.selectAll('*').remove();
        tip.append('div').attr('class', 'tt-tip-d').text((o.tipDate || TT.dt)(d.x));
        if (o.lineLabel && d.line != null) tip.append('div').style('font-weight', 700).text(o.lineLabel + ': ' + tF(d.line));
        keys.slice().reverse().forEach((k) => { const v = d.v[k.key]; if (v == null) return; tip.append('div').html('<span style="color:' + k.color + '">■</span> ' + k.label + ': ' + tF(v)); });
        const bw = el.clientWidth, cx = x(+d.x); tip.style('display', null).style('top', '26px');
        const tw = tip.node().offsetWidth; tip.style('left', (cx + 16 + tw > bw ? cx - tw - 10 : cx + 16) + 'px');
      })
      .on('pointerleave', () => { tip.style('display', 'none'); rule.style('display', 'none'); });
  }
  window.TT.stack = stack;
  const keysOf = () => window.CB_COMP.map(([key, label, color]) => ({ key, label, color }));
  const W = () => rows('cb_w');

  // ---- KPIs ----
  kv('cb-k-liq', () => { const l = W()[W().length - 1]; return l && { text: S(l.liq, 2) + ' tn', tone: l.liq }; });
  kv('cb-k-liq-c', () => { const w = W(); const l = w[w.length - 1], p = w[w.length - 2]; return l && p && { text: (l.liq >= 0 ? 'surplus' : 'deficit') + ' · ' + S(l.liq - p.liq, 2) + ' tn w/w · ' + TT.dShort(PD(l.date)) }; });
  kv('cb-k-day', () => { const r = last('fi_liq', 'net_bn'); return r && { text: S(-r.net_bn / 1000, 2) + ' tn', tone: -r.net_bn }; });
  kv('cb-k-day-c', () => { const r = last('fi_liq', 'net_bn'); return r && { text: 'daily OMO position · ' + TT.dShort(PD(r.date)) }; });
  kv('cb-k-gross', () => { const r = last('cb_gross', 'gross'); return r && { text: '$' + N(r.gross, 1) + ' bn' }; });
  kv('cb-k-gross-c', () => { const g = rows('cb_gross'); const l = g[g.length - 1], p = g[g.length - 2]; return l && p && { text: S(l.gross - p.gross, 1) + ' bn w/w · ' + TT.dShort(PD(l.date)), tone: l.gross - p.gross }; });
  kv('cb-k-nir', () => { const r = last('cb_w', 'nir'); return r && { text: '$' + N(r.nir, 1) + ' bn' }; });
  kv('cb-k-nir-c', () => { const w = W().filter((x) => x.nir != null); const l = w[w.length - 1], p = w[w.length - 2]; return l && p && { text: S(l.nir - p.nir, 1) + ' bn w/w · ' + TT.dShort(PD(l.date)) + (l.nir_est ? ' · estimate' : ''), tone: l.nir - p.nir }; });
  kv('cb-k-nxs', () => { const r = last('cb_w', 'nir_xs'); return r && { text: '$' + N(r.nir_xs, 1) + ' bn' }; });
  kv('cb-k-nxs-c', () => { const r = last('cb_w', 'nir_xs'); return r && { text: 'market swaps net ' + S(r.sw_net, 1) + ' · central-bank swap lines ' + N(r.sw_cb, 1) + ' bn' }; });
  kv('cb-k-gold', () => { const r = last('cb_gross', 'gold'); return r && { text: N(r.gold / r.gross * 100, 1) + '%' }; });
  kv('cb-k-gold-c', () => { const r = last('cb_gross', 'gold'); return r && { text: 'gold $' + N(r.gold, 1) + ' bn · FX $' + N(r.fx, 1) + ' bn' }; });

  // ---- CBLQ: sources of the liquidity position ----
  dash.draw('cb-liq-stack', (el) => {
    const w = W(); if (!w.length) return fail(el, 'No balance-sheet data.');
    const ks = keysOf();
    stack(el, w.map((r) => ({ x: PD(r.date), v: Object.fromEntries(ks.map((k) => [k.key, r[k.key]])), line: r.liq })), ks, { height: 340, yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 2) + ' tn', lineLabel: 'Net liquidity (+ surplus / − deficit)', lineColor: '#ffa028' });
  });
  dash.draw('cb-liq-flow', (el) => {
    const w = W(); if (w.length < 2) return fail(el, 'No data.');
    const ks = keysOf(); const n = Math.min(w.length - 1, Number(el.dataset.weeks || 26));
    // sign flipped (× −1): bars above zero drain TRY liquidity, i.e. raise the CBRT's net funding; the line is the change in net funding
    const d = w.slice(-n - 1).slice(1).map((r, i) => { const p = w[w.length - n - 1 + i]; return { x: PD(r.date), v: Object.fromEntries(ks.map((k) => [k.key, -(r[k.key] - p[k.key])])), line: -(r.liq - p.liq) }; });
    stack(el, d, ks, { height: 300, yFmt: (v) => N(v, 1), tipFmt: (v) => S(v, 2) + ' tn', lineLabel: 'Change in CBRT net funding (− change in net liquidity)', lineColor: '#ffa028', tipDate: (x) => 'week to ' + TT.dt(x) });
  });
  dash.draw('cb-liq-table', (tb) => {
    tb.replaceChildren();
    const r = rows('cb_chg'); if (!r.length) return;
    r.forEach((x) => {
      const tr = tb.insertRow(); if (x.total) tr.style.borderTop = '1px solid #ffa028';
      const c = cell(tr, '', x.total ? 'am' : 'hi'); c.innerHTML = '<span style="color:' + x.color + '">■</span> ' + x.label;
      cell(tr, S(x.level, 2), 'r ' + (x.total ? 'yl' : ''));
      ['d1w', 'd4w', 'dytd', 'd1y'].forEach((k) => tone(cell(tr, S(x[k], 2), 'r'), x[k]));
    });
    const cap = tb.closest('table').previousElementSibling; if (cap && cap.dataset.cap) cap.textContent = 'tn TRY · as of ' + TT.dt(PD(r[0].asof)) + ' · YTD from ' + TT.dt(PD(r[0].ytd_from)) + ' · 1Y from ' + TT.dt(PD(r[0].y_from));
  });
  dash.draw('cb-liq-bars', (el) => {
    const v = rows('cb_chg').filter((x) => !x.total); if (!v.length) return fail(el, 'No data.');
    const k = el.dataset.k || 'dytd';
    d3.select(el).selectAll('*').remove();
    const Wd = Math.max(280, el.clientWidth), rh = 20, m = { t: 6, r: 56, b: 18, l: 200 }, H = m.t + m.b + rh * v.length;
    const x = d3.scaleLinear().domain(d3.extent(v.map((d) => d[k]).concat([0]))).nice().range([m.l, Wd - m.r]);
    const svg = d3.select(el).append('svg').attr('width', Wd).attr('height', H).attr('role', 'img').attr('aria-label', 'Contributions to the change in liquidity');
    svg.append('g').attr('class', 'grid').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickSize(-(H - m.t - m.b)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((t) => N(t, 1)).tickSizeOuter(0));
    const g = svg.append('g').selectAll('g').data(v).join('g').attr('transform', (d, i) => `translate(0,${m.t + i * rh})`);
    g.append('text').attr('x', m.l - 6).attr('y', rh / 2 + 4).attr('text-anchor', 'end').style('fill', '#c8c8c8').style('font-size', '11px').text((d) => d.label);
    g.append('rect').attr('x', (d) => x(Math.min(0, d[k]))).attr('width', (d) => Math.abs(x(d[k]) - x(0))).attr('y', 3).attr('height', rh - 6).style('fill', (d) => d.color);
    g.append('text').attr('x', (d) => x(Math.max(0, d[k])) + 4).attr('y', rh / 2 + 4).style('fill', '#e8e8e8').style('font-size', '10.5px').text((d) => S(d[k], 2));
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', '#8a8a8a');
  });
  dash.draw('cb-liq-daily', (el) => {
    const r = rows('fi_liq'); if (!r.length) return fail(el, 'No daily data.');
    TT.bars(el, r.map((x) => ({ x: PD(x.date), y: -x.net_bn / 1000 })), { height: 190, label: 'Daily OMO position, tn TRY (+ surplus: CBRT absorbing · − deficit: CBRT lending)', color: '#ffa028', yFmt: (v) => N(v, 1), tipFmt: (v) => S(v, 2) + ' tn TRY', signColor: true });
  });

  // ---- CBBS: analytical balance sheet ----
  dash.draw('cb-bs-rm', (el) => {
    const w = W(); if (!w.length) return fail(el, 'No data.');
    const ks = [{ key: 'cic', label: 'Currency in circulation', color: '#ff4545' }, { key: 'rrq', label: 'Required reserves (TRY)', color: '#ff8c42' }, { key: 'frd', label: 'Banks’ free deposits', color: '#ff6b9a' }];
    stack(el, w.map((r) => ({ x: PD(r.date), v: { cic: r.cic, rrq: r.rrq, frd: r.frd }, line: r.rm })), ks, { height: 280, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn', lineLabel: 'Reserve money', lineColor: '#e8e8e8' });
  });
  dash.draw('cb-bs-nfa', (el) => {
    const w = W(); if (!w.length) return fail(el, 'No data.');
    const s = (name, k, color, o) => Object.assign({ name, color, values: w.map((r) => ({ x: PD(r.date), y: r[k] })) }, o || {});
    TT.chart(el, [s('Reserve money', 'rm', '#e8e8e8', { width: 2.4 }), s('Net foreign assets', 'nfa', '#2ee66b'), s('Net domestic assets', 'nda', '#3cc8f0'), s('Net liquidity (OMO)', 'liq', '#ffa028', { dash: true })], { height: 280, yFmt: (v) => N(v, 1), tipFmt: (v) => S(v, 2) + ' tn', refs: [{ y: 0, label: '' }] });
  });
  dash.draw('cb-bs-fxl', (el) => {
    const w = W().filter((r) => r.fxl_ext != null); if (!w.length) return fail(el, 'No data.');
    const ks = [{ key: 'ext', label: 'External liabilities', color: '#c86bff' }, { key: 'bank', label: 'Banks’ FX deposits (FX RR, swaps)', color: '#3cc8f0' }, { key: 'pub', label: 'Public & other FX deposits', color: '#a0a0a0' }];
    stack(el, w.map((r) => ({ x: PD(r.date), v: { ext: r.fxl_ext, bank: r.fxl_bank, pub: r.fxl_pub }, line: r.fa_usd })), ks, { height: 280, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineLabel: 'Foreign assets', lineColor: '#2ee66b' });
  });
  dash.draw('cb-bs-pub', (el) => {
    const w = W(); if (!w.length) return fail(el, 'No data.');
    const s = (name, k, color, o) => Object.assign({ name, color, values: w.map((r) => ({ x: PD(r.date), y: r[k] })) }, o || {});
    TT.chart(el, [s('Public deposits at CBRT', 'pubd', '#a0a0a0', { area: true }), s('Treasury securities held', 'trs_tn', '#3cc8f0'), s('Credit to banks (rediscount etc.)', 'crb', '#4f7cff')], { height: 240, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn' });
  });
  dash.draw('cb-bs-table', (tb) => {
    tb.replaceChildren();
    const ab = rows('cb_ab').filter((r) => typeof r.AB_A02 === 'number'); if (ab.length < 2) return;
    const g = (r, k) => r && typeof r['AB_' + k] === 'number' ? r['AB_' + k] : 0;
    const F = {
      A03: (r) => g(r, 'A05') + g(r, 'A06') + g(r, 'A061') + g(r, 'A07'),
      A16: (r) => g(r, 'A17') + g(r, 'A19') + g(r, 'A20') + g(r, 'A21') + g(r, 'A22')
    };
    const val = (r, k) => F[k] ? F[k](r) : g(r, k);
    const list = [
      ['ASSETS', null], ['Foreign assets', 'A02'], ['Domestic assets', 'A03'], ['  Treasury claims', 'A05'], ['  Credit to banks', 'A06'], ['  Other items', 'A07'], ['Valuation account', 'A08'],
      ['LIABILITIES', null], ['Total FX liabilities', 'A10'], ['  External', 'A11'], ['  Banks\u2019 FX deposits', 'A14'], ['Reserve money', 'A16'], ['  Currency in circulation', 'A17'], ['  Required reserves (TRY)', 'A19'], ['  Free deposits', 'A20'], ['Open market operations (net)', 'A24'], ['Public deposits', 'A25']
    ];
    const A = ab[ab.length - 1], pv = ab[ab.length - 2], p4v = ab[Math.max(0, ab.length - 5)];
    list.forEach(([lbl, k]) => {
      const tr = tb.insertRow();
      if (!k) { const td = cell(tr, lbl, 'am'); td.colSpan = 4; td.style.fontSize = '10px'; td.style.paddingTop = '6px'; return; }
      const v = val(A, k);
      cell(tr, lbl, lbl.startsWith('  ') ? 'mu' : 'hi');
      cell(tr, N(v / 1e9, 2), 'r');
      [pv, p4v].forEach((q) => cell(tr, S((v - val(q, k)) / 1e9, 2), 'r'));
    });
  });

  // ---- CBRS: reserves ----
  dash.draw('cb-rs-stack', (el) => {
    const g = rows('cb_gross'); if (!g.length) return fail(el, 'No reserves data.');
    const nir = {}; W().forEach((r) => { nir[r.date] = r; });
    const ks = [{ key: 'gold', label: 'Gold', color: '#ffd23c' }, { key: 'fx', label: 'FX', color: '#3cc8f0' }];
    stack(el, g.map((r) => ({ x: PD(r.date), v: { gold: r.gold, fx: r.fx }, line: nir[r.date] ? nir[r.date].nir : null })), ks, { height: 300, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', lineLabel: 'Net reserves', lineColor: '#2ee66b' });
  });
  dash.draw('cb-rs-net', (el) => {
    const w = W().filter((r) => r.nir != null); if (!w.length) return fail(el, 'No data.');
    const g = rows('cb_gross');
    TT.chart(el, [
      { name: 'Gross reserves', color: '#e8e8e8', values: g.map((r) => ({ x: PD(r.date), y: r.gross })) },
      { name: 'Net reserves', color: '#2ee66b', width: 2.4, values: w.map((r) => ({ x: PD(r.date), y: r.nir })) },
      { name: 'Net reserves, analytical balance sheet (also nets public FX deposits)', color: '#2ee66b', dash: true, values: w.map((r) => ({ x: PD(r.date), y: r.nir_ab })) },
      { name: 'Net reserves excl. swaps (market + central-bank swap lines)', color: '#ff6b9a', width: 2.2, values: w.filter((r) => r.nir_xs != null).map((r) => ({ x: PD(r.date), y: r.nir_xs })) },
      { name: 'Net reserves excl. market swaps only', color: '#ff6b9a', dash: true, values: w.map((r) => ({ x: PD(r.date), y: r.nir_xm })) },
      { name: 'Net reserves excl. all swaps & forwards (month-end, IRFCL)', color: '#ff4545', dash: true, dots: true, values: rows('cb_mend').filter((r) => r.nir_all != null && r.date >= w[0].date.slice(0, 7)).map((r) => { const d = PD(r.date); return { x: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)), y: r.nir_all }; }) }
    ], { height: 280, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', refs: [{ y: 0, label: '' }] });
  });
  dash.draw('cb-rs-chg', (el) => {
    const w = W().filter((r) => r.nir != null); if (w.length < 2) return fail(el, 'No data.');
    TT.bars(el, w.slice(1).map((r, i) => ({ x: PD(r.date), y: r.nir - w[i].nir })), { height: 170, label: 'Weekly change in net reserves, $ bn', color: '#2ee66b', yFmt: (v) => N(v, 0), tipFmt: (v) => S(v, 2) + ' $ bn', signColor: true });
  });
  dash.draw('cb-rs-swap', (el) => {
    const w = W().filter((r) => r.sw_buy != null); if (!w.length) return fail(el, 'No data.');
    const ks = [{ key: 'buy', label: 'Buy-direction stock (CBRT receives FX)', color: '#2ee66b' }, { key: 'sell', label: 'Sell-direction stock (CBRT gives FX/gold)', color: '#ff4545' }];
    stack(el, w.map((r) => ({ x: PD(r.date), v: { buy: r.sw_buy, sell: -r.sw_sell }, line: r.sw_net })), ks, { height: 220, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => S(v, 2) + ' $ bn', lineLabel: 'Net swap stock', lineColor: '#e8e8e8' });
  });
  dash.draw('cb-rs-irf', (el) => {
    const m = rows('cb_irf'); if (!m.length) return fail(el, 'No IRFCL data.');
    const ks = [{ key: 'gold', label: 'Gold', color: '#ffd23c' }, { key: 'sec', label: 'Securities', color: '#4f7cff' }, { key: 'dep', label: 'Currency & deposits', color: '#3cc8f0' }, { key: 'imf', label: 'SDRs + IMF position', color: '#c86bff' }, { key: 'fwd', label: 'Net FX forwards/swaps vs TRY (IRFCL 2.2)', color: '#ff4545' }];
    stack(el, m.map((r) => ({ x: PD(r.date), v: { gold: r.gold, sec: r.sec, dep: r.dep, imf: r.imf, fwd: r.fwd }, line: r.gold + r.sec + r.dep + r.imf + (r.fwd || 0) })), ks, { height: 300, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => S(v, 1) + ' $ bn', lineLabel: 'Reserve assets net of 2.2 drains', lineColor: '#e8e8e8', tipDate: (x) => TT.mShort(x) + ' ' + x.getUTCFullYear() });
  });
  dash.draw('cb-rs-table', (tb) => {
    tb.replaceChildren();
    const w = W().filter((r) => r.nir != null), g = rows('cb_gross'); if (!w.length || !g.length) return;
    const back = (s, n) => s[Math.max(0, s.length - 1 - n)];
    const ye = (s) => s.filter((r) => r.date < s[s.length - 1].date.slice(0, 4) + '-01-01').pop() || s[0];
    const me = rows('cb_mend').filter((r) => r.nir_all != null);
    [['Gross reserves', g, 'gross'], ['  Gold', g, 'gold'], ['  FX', g, 'fx'], ['Net reserves', w, 'nir'], ['  Analytical balance sheet measure', w, 'nir_ab'], ['Net CBRT market swap stock', w, 'sw_net'], ['Central-bank swap lines (IRFCL)', w, 'sw_cb'], ['Net reserves excl. market swaps', w, 'nir_xm'], ['Net reserves excl. swaps', w, 'nir_xs'], ['Net reserves excl. all swaps & forwards (month-end)', me, 'nir_all'], ['Banks’ FX deposits at CBRT', w, 'fxl_bank']].forEach(([lbl, s, k]) => {
      if (!s.length) return;
      const L = s[s.length - 1]; const tr = tb.insertRow();
      cell(tr, lbl, lbl.startsWith('  ') ? 'mu' : 'hi'); cell(tr, '$' + N(L[k], 1), 'r yl');
      const mon = k === 'nir_all';
      [1, 4].forEach((n) => mon ? cell(tr, '—', 'r mu') : tone(cell(tr, S(L[k] - back(s, n)[k], 1), 'r'), L[k] - back(s, n)[k]));
      tone(cell(tr, S(L[k] - ye(s)[k], 1), 'r'), L[k] - ye(s)[k]);
      cell(tr, mon ? TT.mShort(PD(L.date)) + ' end' : TT.dShort(PD(L.date)), 'r mu');
    });
  });
})();
