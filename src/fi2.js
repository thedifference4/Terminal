// Fixed Income, part 2: world bonds (WB/IYC), rate expectations (WIRP), central bank decisions,
// sovereign CDS and ratings (WCDS/CRPR), structured products (MTGE), issuance (NIM), credit and news.
(function () {
  const P = window.TTparse;
  ['wgb', 'cds', 'ratings', 'tr_ratings', 'news', 'futs1', 'futs2', 'struct'].forEach((id) => dash.loader(id, { description: '', fn: P.tsv }));
  ['debt', 'ibs'].forEach((id) => dash.loader(id, { description: '', fn: P.md(null) }));
  const R2 = (v) => v == null || isNaN(v) ? null : Math.round(v * 100) / 100;
  const num = (v) => typeof v === 'number' ? v : (v == null || v === '' ? null : Number(String(v).replace(',', '.')));

  // Rating scale -> notch (AAA = 1 ... D = 22)
  const SP = ['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'BB-', 'B+', 'B', 'B-', 'CCC+', 'CCC', 'CCC-', 'CC', 'C', 'D'];
  const MO = ['Aaa', 'Aa1', 'Aa2', 'Aa3', 'A1', 'A2', 'A3', 'Baa1', 'Baa2', 'Baa3', 'Ba1', 'Ba2', 'Ba3', 'B1', 'B2', 'B3', 'Caa1', 'Caa2', 'Caa3', 'Ca', 'C', 'D'];
  const notch = (r, moody) => { if (!r) return null; const i = (moody ? MO : SP).indexOf(String(r).trim()); return i < 0 ? null : i + 1; };
  window.FIrating = { SP, MO, notch };
  const ALIAS = { 'Turkey': 'Türkiye' };
  const nm = (c) => ALIAS[c] || c;
  // our own daily readings (data/wgb_hist.txt, lazy): {country|tenor: [[ms, yield], …]}
  let hM = null; const wbHist = window.TTwbHist = () => { const t = (window.TT_RAW || {}).wgb_hist || ''; if (hM && hM.n === t.length) return hM.v; const v = {}; if (t) { const b = t.split('```tsv\n')[1].split('```')[0].trim().split('\n').map((l) => l.split('\t')); b.slice(1).forEach((r) => b[0].forEach((c, i) => { if (i && r[i]) (v[c] = v[c] || []).push([Date.parse(r[0]), +r[i]]); })); } hM = { n: t.length, v }; return v; };
  // change in bp of a country's yield over n days; the reading compared with may be at most four days older than asked
  const wbChg = (c, t, y, asof, n) => { const a = wbHist()[c + '|' + t]; if (!a || y == null || !asof) return null; const lim = Date.parse(asof) - n * 864e5, p = a.filter((x) => x[0] <= lim).pop(); return p && lim - p[0] <= 4 * 864e5 && Math.abs(y - p[1]) < 5 ? Math.round((y - p[1]) * 100) : null; };

  // World government bond monitor: one row per country
  dash.calc('wb', { inputs: ['wgb', 'cds', 'ratings', 'ust'], title: 'wb', fn: (w, cds, rat, ust) => {
    const u10 = (ust || []).find((r) => r.tenor === '10Y') || {}; // the US has a real close series: same changes as WB 3
    const by = {};
    (w || []).forEach((r) => { const c = r.country; (by[c] = by[c] || { country: nm(c), raw: c, group: r.group, t: {} }).t[r.tenor] = { y: num(r.yield), p: num(r.prev), date: String(r.date || ''), src: r.src || '' }; });
    const fm = /fetched:\s*(\d{4}-\d{2}-\d{2})/.exec((window.TT_RAW && window.TT_RAW.wgb) || ''); const ref = fm ? Date.parse(fm[1] + 'T00:00:00Z') : Date.now();
    const age = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) ? Math.round((ref - Date.parse(d + 'T00:00:00Z')) / 864e5) : 99;
    // keep one quote date per country: tenors more than 4 days older than the country's newest quote are dropped, so a
    // fresh 2Y is never set against a week-old 5Y in the curve and spread columns
    Object.values(by).forEach((o) => { const ds = Object.values(o.t).map((v) => v.date).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort(); const top = ds.pop();
      if (top) Object.keys(o.t).forEach((k) => { const d = o.t[k].date; if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Date.parse(top) - Date.parse(d) > 4 * 864e5) delete o.t[k]; }); });
    const us = by['United States'], de = by['Germany'];
    const y = (o, t) => o && o.t[t] ? o.t[t].y : null;
    return Object.values(by).filter((o) => ['2Y', '5Y', '10Y', '30Y'].some((k) => o.t[k] && o.t[k].y != null)).map((o) => {
      const c = (cds || []).find((x) => x.country === o.raw) || {}; const rt = (rat || []).find((x) => x.country === o.raw) || {};
      const y10 = y(o, '10Y'), p10 = o.t['10Y'] ? o.t['10Y'].p : null;
      const t10 = o.t['10Y'] || Object.values(o.t).sort((a, b) => (a.date < b.date ? 1 : -1))[0] || {};
      const asof = t10.date || ''; const stale = age(asof) > 4; // weekend + holiday tolerance
      return {
        country: o.country, raw: o.raw, group: o.group, y3m: y(o, '3M'), y2: y(o, '2Y'), y5: y(o, '5Y'), y10, y30: y(o, '30Y'),
        w10: stale ? null : wbChg(o.raw, '10Y', y10, asof, 7), m10: stale ? null : wbChg(o.raw, '10Y', y10, asof, 30),
        // our own reading of the day before comes first: the feed's previous close of European bonds rolls to the same day in the evening
        chg10: !stale && wbChg(o.raw, '10Y', y10, asof, 1) != null ? wbChg(o.raw, '10Y', y10, asof, 1) : !stale && y10 != null && p10 != null && Math.abs(y10 - p10) <= 1 ? Math.round((y10 - p10) * 100) : null, // >100 bp in a day = bad previous quote
        s2s10: y10 != null && y(o, '2Y') != null ? Math.round((y10 - y(o, '2Y')) * 100) : null,
        s5s30: y(o, '30Y') != null && y(o, '5Y') != null ? Math.round((y(o, '30Y') - y(o, '5Y')) * 100) : null,
        vs_ust: y10 != null && y(us, '10Y') != null ? Math.round((y10 - y(us, '10Y')) * 100) : null,
        vs_bund: y10 != null && y(de, '10Y') != null ? Math.round((y10 - y(de, '10Y')) * 100) : null,
        ...(o.raw === 'United States' ? { chg10: u10.chg_1d, w10: u10.chg_1w, m10: u10.chg_1m } : {}),
        asof, src: t10.src || '', sp: rt.sp || c.sp || null, moodys: rt.moodys || null, fitch: rt.fitch || null, cds: num(c.cds5y), stale
      };
    });
  } });

  // Fed funds and SOFR futures: implied rate path
  const MON = { F: 0, G: 1, H: 2, J: 3, K: 4, M: 5, N: 6, Q: 7, U: 8, V: 9, X: 10, Z: 11 };
  const parseFut = (sym) => { const m = /^(ZQ|SR3)([FGHJKMNQUVXZ])(\d{2})\./.exec(sym || ''); return m ? { kind: m[1], date: new Date(Date.UTC(2000 + Number(m[3]), MON[m[2]], 1)) } : null; };
  dash.calc('wirp', { inputs: ['futs1', 'futs2', 'fi_policy'], title: 'wirp', fn: (a, b, pol) => {
    const us = (pol || []).find((p) => p.code === 'USA');
    const out = [];
    (a || []).concat(b || []).forEach((r) => { const f = parseFut(r.symbol); if (!f || typeof r.current_price !== 'number') return; out.push({ symbol: r.symbol, kind: f.kind === 'ZQ' ? 'Fed funds (1M)' : 'SOFR (3M)', date: f.date.toISOString().slice(0, 10), price: r.current_price, rate: Math.round((100 - r.current_price) * 1e4) / 1e4, lo: r.week_52_low, hi: r.week_52_high, volume: r.volume }); });
    out.sort((x, y) => x.date < y.date ? -1 : 1);
    const ff0 = out.find((x) => x.kind.startsWith('Fed'));
    out.forEach((x) => { x.vs_front = ff0 && x.kind.startsWith('Fed') ? Math.round((x.rate - ff0.rate) * 100) : null; x.vs_policy = us ? Math.round((x.rate - us.rate) * 100) : null; });
    return out;
  } });

  // Last policy move per central bank (BIS monthly series)
  dash.calc('cb_moves', { inputs: ['polrates1', 'polrates2', 'fi_policy'], title: 'cb_moves', fn: (a, b, pol) => {
    const s = {}; [a, b].forEach((rs) => (rs || []).forEach((r) => Object.keys(r).forEach((k) => { if (k === 'tarih' || typeof r[k] !== 'number') return; (s[k.replace('BISPOLFAIZ_', '')] = s[k.replace('BISPOLFAIZ_', '')] || []).push({ d: r.tarih, v: r[k] }); })));
    return Object.keys(s).map((code) => {
      const x = s[code].sort((p, q) => p.d < q.d ? -1 : 1); let last = null, moves = 0, hikes = 0, cuts = 0;
      for (let i = 1; i < x.length; i++) if (x[i].v !== x[i - 1].v) { last = { d: x[i].d, from: x[i - 1].v, to: x[i].v }; moves++; if (x[i].v > x[i - 1].v) hikes++; else cuts++; }
      const p = (pol || []).find((q) => q.code === code) || {};
      // decisions after the last month-end come from the BIS daily series (same source as the policy-rate table)
      if (code !== 'CHN' && p.since && typeof p.prev === 'number' && p.prev !== p.rate) {
        const nu = String(p.since).slice(0, 7) > String(x[x.length - 1].d).slice(0, 7); if (nu) { moves++; if (p.rate > p.prev) hikes++; else cuts++; }
        if (!last || String(p.since) >= String(last.d).slice(0, 7)) last = { d: p.since, from: p.prev, to: p.rate };
      }
      if (code === 'CHN') last = null;
      return { code, country: p.country || code, rate: typeof p.rate === 'number' ? p.rate : x[x.length - 1].v, as_of: p.as_of || x[x.length - 1].d, last_date: last ? last.d : null, last_bp: last ? Math.round((last.to - last.from) * 100) : null, hikes, cuts, stance: !last ? 'On hold' : (last.to > last.from ? 'Tightening' : 'Easing') };
    }).sort((p, q) => (q.last_date || '') < (p.last_date || '') ? -1 : 1);
  } });

  // Sovereign CDS with ratings
  dash.calc('cds_tbl', { inputs: ['cds', 'ratings', 'wb'], title: 'cds_tbl', fn: (c, rat, wb) => (c || []).map((r) => {
    const rt = (rat || []).find((x) => x.country === r.country) || {}; const w = (wb || []).find((x) => x.raw === r.country) || {};
    const ns = [notch(rt.sp || r.sp), notch(rt.moodys, true), notch(rt.fitch)].filter((v) => v != null);
    return { country: nm(r.country), raw: r.country, sp: rt.sp || r.sp, moodys: rt.moodys || null, fitch: rt.fitch || null, avg_notch: ns.length ? R2(d3.mean(ns)) : null, cds: num(r.cds5y), var1m: num(r.var1m) === 0 && num(r.var6m) === 0 ? null : num(r.var1m), var6m: num(r.var1m) === 0 && num(r.var6m) === 0 ? null : num(r.var6m), pd: num(r.cds5y) == null ? null : R2((1 - Math.exp(-5 * num(r.cds5y) / 1e4 / 0.6)) * 100), date: r.date, y10: w.y10 == null ? null : w.y10 };
  }).filter((r) => r.cds != null) });

  // Debt issuance and outstanding (CBRT securities statistics, weekly; HMB domestic debt stock, monthly)
  dash.calc('nim', { inputs: ['debt'], title: 'nim', fn: (d) => (d || []).filter((r) => typeof r.DIBSVADE_C5_ST === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1).map((r, i, arr) => ({
    date: r.tarih, dibs: r.DIBSVADE_C5_ST / 1e6, dibs_short: r.DIBSVADE_C3_ST / 1e6, dibs_chg: i ? (r.DIBSVADE_C5_ST - arr[i - 1].DIBSVADE_C5_ST) / 1e3 : null,
    ebond_sov: r.EBONDYAZDEG_ST / 1e3, corp_nf: r.YIOSBAYAZDEG_S11T / 1e3, corp_bank: r.YIOSBAYAZDEG_S122T / 1e3, corp_ofi: r.YIOSBAYAZDEG_S125T / 1e3,
    ebond_nf: r.YDOSBAYAZDEG_S11T / 1e3, ebond_bank: r.YDOSBAYAZDEG_S122T / 1e3
  })) });
  dash.calc('nim_tbl', { inputs: ['nim'], title: 'nim_tbl', fn: (n) => {
    if (!n || !n.length) return [];
    const L = n[n.length - 1], back = (k) => n.length > k ? n[n.length - 1 - k] : null;
    const defs = [['Government domestic debt securities (TRY bonds & bills)', 'dibs', 'TRY tn', 1], ['  of which <1Y remaining', 'dibs_short', 'TRY tn', 1], ['Sovereign Eurobonds', 'ebond_sov', '$ bn', 0],
      ['Corporate bonds, non-financial (TRY)', 'corp_nf', 'TRY bn', 0], ['Bank bonds & bills (TRY)', 'corp_bank', 'TRY bn', 0], ['Other financial intermediaries (TRY)', 'corp_ofi', 'TRY bn', 0],
      ['Corporate Eurobonds, non-financial', 'ebond_nf', '$ bn', 0], ['Bank Eurobonds', 'ebond_bank', '$ bn', 0]];
    return defs.map(([name, k, unit]) => { const c = (b) => b && b[k] ? R2((L[k] / b[k] - 1) * 100) : null; return { name, unit, value: L[k], c1w: c(back(1)), c1m: c(back(4)), c6m: c(n[0]), spark: n.map((r) => r[k]), date: L.date }; });
  } });

  const DESC = { MBB: ['Agency MBS', 'US agency mortgage pass-throughs'], VMBS: ['Agency MBS', 'US agency mortgage pass-throughs'], CMBS: ['CMBS', 'Agency/investment-grade commercial MBS'], JAAA: ['CLO', 'AAA-rated CLO tranches (floating)'], BKLN: ['Leveraged loans', 'Senior secured bank loans (floating)'], FLOT: ['IG floaters', 'Investment-grade floating-rate notes'],
    'ZF=F': ['UST futures', '5-year Treasury note, front contract'], 'UB=F': ['UST futures', 'Ultra Treasury bond, front contract'], 'ZT=F': ['UST futures', '2-year Treasury note, front contract'] };
  dash.calc('mtge', { inputs: ['struct', 'futs2', 'gq3'], title: 'mtge', fn: (s, f2, q3) => {
    const all = (s || []).concat((f2 || []).filter((r) => r.symbol === 'ZT=F'), (q3 || []).filter((r) => ['ZN=F', 'ZB=F'].includes(r.symbol)));
    const seen = {};
    return all.filter((r) => DESC[r.symbol] || ['ZN=F', 'ZB=F'].includes(r.symbol)).filter((r) => !seen[r.symbol] && (seen[r.symbol] = 1)).map((r) => {
      const d = DESC[r.symbol] || ['UST futures', r.symbol === 'ZN=F' ? '10-year Treasury note, front contract' : 'Treasury bond, front contract'];
      const lo = r.week_52_low, hi = r.week_52_high, px = r.current_price;
      return { symbol: r.symbol, group: d[0], desc: d[1], px, lo, hi, pos: lo != null && hi > lo ? R2((px - lo) / (hi - lo) * 100) : null, from_hi: hi ? R2((px / hi - 1) * 100) : null, dy: typeof r.dividend_yield === 'number' ? r.dividend_yield : null };
    });
  } });

  // Credit: yield pick-up of credit ETFs over Treasuries (trailing distribution yields, a rough proxy only)
  dash.calc('credit_pick', { inputs: ['gbond_etf', 'mtge'], title: 'credit_pick', fn: (e, m) => {
    const all = (e || []).concat(m || []); const dy = (s) => { const r = all.find((x) => (x.sym || x.symbol) === s); return r ? r.dy : null; };
    const base = dy('IEF'), sh = dy('SHY');
    return [['LQD', 'USD investment grade', base], ['HYG', 'USD high yield', base], ['JNK', 'USD high yield (alt.)', base], ['EMB', 'EM sovereign USD', base], ['VWOB', 'EM government USD', base], ['EMLC', 'EM local currency', base], ['MBB', 'Agency MBS', base], ['JAAA', 'AAA CLO', sh], ['BKLN', 'Leveraged loans', sh]]
      .map(([s, n, b]) => ({ sym: s, name: n, dy: dy(s), bench: b === sh ? 'SHY' : 'IEF', pick: dy(s) != null && b != null ? Math.round((dy(s) - b) * 100) : null })).filter((r) => r.dy != null);
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const BP = (v) => v == null || isNaN(v) ? '—' : sgn(v) + N(Math.abs(v), 0);
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v, inv) => { const x = inv ? -v : v; el.classList.toggle('up', typeof v === 'number' && x > 0); el.classList.toggle('dn', typeof v === 'number' && x < 0); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const PCT = (v, d) => v == null || isNaN(v) ? '—' : N(v, d == null ? 2 : d) + '%';
  const rcol = (n) => n == null ? '#8a8a8a' : n <= 4 ? '#2ee66b' : n <= 7 ? '#7fd4ff' : n <= 10 ? '#ffd23c' : n <= 13 ? '#ffa028' : '#ff4545';
  const ratingCell = (tr, r, moody) => { const c = cell(tr, r || '—', 'r'); c.style.color = rcol(window.FIrating.notch(r, moody)); return c; };
  const spark = (td, s, color) => { s = (s || []).filter((v) => v != null); if (s.length < 2) return; const w = 64, h = 16; const x = d3.scaleLinear().domain([0, s.length - 1]).range([1, w - 1]); const e = d3.extent(s); const y = d3.scaleLinear().domain(e[0] === e[1] ? [e[0] - 1, e[0] + 1] : e).range([h - 2, 2]); d3.select(td).append('svg').attr('width', w).attr('height', h).attr('aria-hidden', 'true').append('path').attr('d', d3.line().x((v, i) => x(i)).y((v) => y(v))(s)).style('fill', 'none').style('stroke', color || '#ffa028').style('stroke-width', 1.3); };
  const rangeBar = (td, lo, hi, v) => { if (lo == null || hi == null || hi <= lo) { td.textContent = '—'; return; } const w = 70; const x = d3.scaleLinear().domain([lo, hi]).range([3, w - 3]).clamp(true); const s = d3.select(td).append('svg').attr('width', w).attr('height', 12).attr('aria-hidden', 'true'); s.append('line').attr('x1', 3).attr('x2', w - 3).attr('y1', 6).attr('y2', 6).style('stroke', '#3a3a3a').style('stroke-width', 2); s.append('circle').attr('cx', x(v)).attr('cy', 6).attr('r', 3.5).style('fill', '#3cc8f0'); };
  const tip = (el) => { let t = d3.select(el).select('.tt-tip'); if (t.empty()) t = d3.select(el).append('div').attr('class', 'tt-tip'); return t.style('display', 'none'); };
  const showTip = (t, el, ev, lines) => { t.selectAll('*').remove(); lines.forEach((l, i) => t.append('div').attr('class', i ? null : 'tt-tip-d').text(l)); const [px, py] = d3.pointer(ev, el); t.style('display', null).style('left', Math.min(px + 12, el.clientWidth - 200) + 'px').style('top', Math.max(0, py - 10) + 'px'); };
  const anim = () => TT.anim && TT.motion();
  const MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const my = (iso, long) => { const d = TT.parseD(iso); return MS[d.getUTCMonth()] + ' ' + (long ? d.getUTCFullYear() : String(d.getUTCFullYear()).slice(2)); };
  const ISO = { 'United States': 'US', 'United Kingdom': 'UK', 'South Korea': 'KR', 'South Africa': 'ZA', 'Switzerland': 'CH', 'Sweden': 'SE', 'Denmark': 'DK', 'Germany': 'DE', 'Netherlands': 'NL', 'Finland': 'FI', 'Australia': 'AU', 'Ireland': 'IE', 'Austria': 'AT', 'Portugal': 'PT', 'Japan': 'JP', 'Spain': 'ES', 'China': 'CN', 'Canada': 'CA', 'Belgium': 'BE', 'Greece': 'GR', 'Italy': 'IT', 'Israel': 'IL', 'India': 'IN', 'France': 'FR', 'Indonesia': 'ID', 'Mexico': 'MX', 'Brazil': 'BR', 'Egypt': 'EG' };

  // ---------- WB: world government bond desk: table, card of the picked country ----------
  let wbFilter = 'ALL', wbSort = { k: 'y10', dir: -1 }, wbSel = 'Turkey';
  const inGroup = (r) => !r.stale && (wbFilter === 'ALL' || r.group === wbFilter || (wbFilter === 'DM' && (r.group === 'US' || r.group === 'EZ')));
  const Y = (v) => v == null ? '—' : N(v, v >= 10 ? 2 : 3);
  const wbPick = (c) => { wbSel = c; dash.draw('wb-table'); dash.draw('wb-card'); if (matchMedia('(max-width:1100px)').matches) document.querySelector('[data-draw="wb-card"]').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  dash.draw('wb-table', (t) => {
    t.replaceChildren(); const R = rows('wb'), month = R.filter((r) => r.m10 != null).length >= 10, hd = t.createTHead().insertRow(), tb = t.createTBody();
    [['country', 'Country', ''], ['y2', '2Y', 'r'], ['y5', '5Y', 'r'], ['y10', '10Y', 'r'], ['y30', '30Y', 'r'], ['chg10', '1D', 'r', '10-year yield, change in bp from the last reading of the day before'], ['w10', '1W', 'r', '10-year yield, change in bp over a week'], month && ['m10', '1M', 'r', '10-year yield, change in bp over a month'], ['s2s10', '2s10s', 'r', '10-year minus 2-year yield, bp'], ['vs_ust', 'vs UST', 'r', '10-year yield minus the US 10-year, bp'], ['sp', 'S&P', 'r'], ['moodys', 'Moody’s', 'r'], ['fitch', 'Fitch', 'r'], ['cds', '5Y CDS', 'r', 'bp']].filter(Boolean).forEach(([k, n, c, tip]) => { const th = document.createElement('th'); th.className = c; th.textContent = n + (wbSort.k === k ? (wbSort.dir < 0 ? ' ▼' : ' ▲') : ''); if (tip) th.title = tip; th.style.cursor = 'pointer'; th.onclick = () => { wbSort = { k, dir: wbSort.k === k ? -wbSort.dir : k === 'country' ? 1 : -1 }; dash.draw('wb-table'); }; hd.appendChild(th); });
    const val = (r) => ['sp', 'moodys', 'fitch'].includes(wbSort.k) ? (r[wbSort.k] ? -window.FIrating.notch(r[wbSort.k], wbSort.k === 'moodys') : null) : r[wbSort.k];
    R.filter(inGroup).sort((a, b) => { const x = val(a), y = val(b); if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * wbSort.dir; }).forEach((r) => {
      const tr = tb.insertRow(); tr.className = 'mk-go' + (r.raw === wbSel ? ' bk-on' : ''); tr.tabIndex = 0; tr.onclick = () => wbPick(r.raw); tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wbPick(r.raw); } };
      cell(tr, r.country, r.raw === 'Turkey' ? 'yl' : 'hi').title = 'quote of ' + TT.dt(r.asof) + (r.src ? ', ' + r.src : '');
      ['y2', 'y5', 'y10', 'y30'].forEach((k) => cell(tr, Y(r[k]), 'r' + (k === 'y10' ? ' yl' : '')));
      ['chg10', 'w10'].concat(month ? ['m10'] : []).forEach((k) => tone(cell(tr, BP(r[k]), 'r'), r[k], true));
      tone(cell(tr, BP(r.s2s10), 'r'), r.s2s10); cell(tr, BP(r.vs_ust), 'r');
      ratingCell(tr, r.sp); ratingCell(tr, r.moodys, true); ratingCell(tr, r.fitch); cell(tr, r.cds == null ? '—' : N(r.cds, 0), 'r');
    });
  });
  document.addEventListener('click', (e) => { const f = e.target.closest && e.target.closest('[data-wbf]'); if (f) { wbFilter = f.dataset.wbf; document.querySelectorAll('[data-wbf]').forEach((x) => x.setAttribute('aria-pressed', String(x === f))); dash.draw('wb-table'); } });
  dash.draw('wb-sum', (e) => { const R = rows('wb').filter((r) => !r.stale && r.y10 != null); if (!R.length) { e.textContent = ''; return; } e.replaceChildren(); const b = (t) => { const x = document.createElement('b'); x.textContent = t; x.style.color = '#ffd23c'; return x; };
    const W = R.filter((r) => r.w10 != null), us = R.find((r) => r.raw === 'United States'), de = R.find((r) => r.raw === 'Germany'), D = W.filter((r) => r.group !== 'EM'), up = D.filter((r) => r.w10 > 0).length, mx = (a, s) => a.slice().sort((x, y) => (y.w10 - x.w10) * s)[0];
    if (W.length > 8 && D.length) { e.append('Over the past week 10-year yields rose in ', b(up + ' of ' + D.length + ' developed markets'), ' (median ' + BP(d3.median(D, (r) => r.w10)) + ' bp). Largest rise: ' + mx(W, 1).country + ' (' + BP(mx(W, 1).w10) + ' bp); ' + (mx(W, -1).w10 < 0 ? 'largest fall: ' : 'smallest rise: ') + mx(W, -1).country + ' (' + BP(mx(W, -1).w10) + ' bp). '); }
    if (us && de) e.append('US Treasuries pay ', b(N(us.vs_bund, 0) + ' bp'), ' more than Bunds at 10 years.'); });
  dash.draw('wb-card', (box) => {
    box.replaceChildren(); const R = rows('wb'), r = R.find((x) => x.raw === wbSel && !x.stale) || R.find((x) => x.raw === 'United States'); if (!r) { box.textContent = 'No yields yet.'; return; }
    const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }, tr = r.raw === 'Turkey', us = R.find((x) => x.raw === 'United States') || {}, G = { US: 'Developed', DM: 'Developed', EZ: 'Euro area', EM: 'Emerging' }[r.group];
    const h = el('div', 'bk-h'); h.append(el('b', null, r.country), el('span', 'yl', G), el('span', 'mu', 'quotes of ' + TT.dt(r.asof) + (r.src ? ' · ' + r.src.replace(' (old)', '') : ''))); box.append(h);
    const s = []; const same = R.filter((x) => !x.stale && x.raw !== r.raw && x.y10 != null && x.group === r.group), hi = same.filter((x) => x.y10 > r.y10).length;
    if (r.y10 != null) s.push('Its 10-year bond yields ' + Y(r.y10) + '%' + (r.w10 == null ? '' : r.w10 ? ', ' + N(Math.abs(r.w10), 0) + ' bp ' + (r.w10 > 0 ? 'more' : 'less') + ' than a week ago' : ', the same as a week ago') + (r.raw === 'United States' ? '.' : ', and ' + N(Math.abs(r.vs_ust), 0) + ' bp ' + (r.vs_ust >= 0 ? 'more' : 'less') + ' than the US 10-year.')); else s.push('There is no current 10-year quote.');
    if (r.s2s10 != null) s.push(r.s2s10 < 0 ? 'The curve is inverted: two-year money costs ' + N(-r.s2s10, 0) + ' bp more than ten-year.' : 'Ten-year money costs ' + N(r.s2s10, 0) + ' bp more than two-year.');
    if (r.y10 != null && r.group !== 'US' && same.length > 3) s.push(hi ? 'Among ' + (same.length + 1) + ' ' + (r.group === 'EZ' ? 'euro-area' : r.group === 'EM' ? 'emerging' : 'other developed') + ' markets here it ranks ' + (hi + 1) + ' by yield, highest first.' : 'It is the highest yield among ' + (same.length + 1) + ' ' + (r.group === 'EZ' ? 'euro-area' : r.group === 'EM' ? 'emerging' : 'other developed') + ' markets here.');
    if (tr) s.push('Quoted semi-annually, like US Treasuries; GOVT shows the same bonds at annual compounding, 3–4 points higher.'); box.append(el('p', 'bk-v', s.join(' ')));
    const kvb = el('div', 'kv bk-kv'), add = (l, v, c, tn, inv) => { const d = el('div'); d.append(el('div', 'l', l)); const y = el('div', 'v', v); if (tn != null) tone(y, tn, inv); d.append(y, el('div', 'c', c || ' ')); kvb.append(d); };
    add('10Y', Y(r.y10) + (r.y10 == null ? '' : '%'), BP(r.chg10) + ' bp 1D · ' + BP(r.w10) + ' bp 1W'); add('2Y', Y(r.y2) + (r.y2 == null ? '' : '%'), '2s10s ' + BP(r.s2s10) + ' bp'); add('vs US / Bund 10Y', BP(r.vs_ust), 'bp · vs Bund ' + BP(r.vs_bund));
    add('Ratings', r.sp || '—', 'Moody’s ' + (r.moodys || '—') + ' · Fitch ' + (r.fitch || '—')); add('5Y CDS', r.cds == null ? '—' : N(r.cds, 0) + ' bp', r.cds == null ? 'not quoted here' : 'dollar default risk' + (() => { const h = rows('cds_hist').filter((x) => x.country === (r.country === 'Türkiye' ? 'Turkey' : r.country)).map((x) => String(x.date)).sort().pop(); return h ? ' · quote of ' + TT.dt(h) : ''; })()); add('30Y', Y(r.y30) + (r.y30 == null ? '' : '%'), r.s5s30 == null ? '' : '5s30s ' + BP(r.s5s30) + ' bp'); box.append(kvb);
    const cur = (c, name, color, w, dash_) => ({ name, color, width: w, dots: !dash_, dash: dash_, values: curveOf(c) }), S = [cur(r.raw, r.country, '#ffa028', 2.2)]; if (!tr && r.y10 < 20) { if (r.raw !== 'United States') S.push(cur('United States', 'United States', '#ff6b9a', 1.3, true)); if (r.raw !== 'Germany') S.push(cur('Germany', 'Germany', '#3cc8f0', 1.3, true)); }
    if (S[0].values.length > 2) { box.append(el('div', 'bk-sub', 'Yield curve' + (S.length > 1 ? ' against the US and Germany' : ''))); const c = el('div', 'tt-chart'); c.style.minHeight = '180px'; box.append(c); TT.xy(c, S.filter((x) => x.values.length > 1), { height: 180, xFmt: (v) => v === 0 ? '0' : N(v, 0) + 'Y', yFmt: (v) => N(v, 1) + '%', tipX: (v) => (v < 1 ? N(v * 12, 0) + 'M' : N(v, 0) + 'Y'), tipY: (v) => N(v, 3) + '%' }); }
    // the US has a year of daily par yields; everyone else our own readings since 3 Dec 2026
    const usp = r.raw === 'United States' ? rows('ust_par').filter((x) => /^\d{4}-/.test(String(x.date)) && typeof x['10Y'] === 'number').sort((a, b) => a.date < b.date ? -1 : 1).map((x) => ({ x: TT.parseD(x.date), y: x['10Y'] })) : null, H = usp && usp.length ? usp : (window.TTwbHist()[r.raw + '|10Y'] || []).map(([x, y]) => ({ x: new Date(x), y }));
    if (H.length > 3) { box.append(el('div', 'bk-sub', '10-year yield, ' + (usp && usp.length ? 'last year (Treasury par curve)' : 'daily since ' + TT.dt(H[0].x)))); const c = el('div', 'tt-chart'); c.style.minHeight = '140px'; box.append(c); TT.chart(c, [{ name: '10Y', color: '#ffa028', width: 1.6, values: H }], { height: S[0].values.length > 2 ? 140 : 260, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 3) + '%' }); }
  });

  // IYC: compare curves across countries
  const IYC_ALL = [['United States', '#ff6b9a'], ['Germany', '#3cc8f0'], ['United Kingdom', '#2ee66b'], ['France', '#c86bff'], ['Italy', '#ffa028'], ['Japan', '#e8e8e8'], ['Canada', '#7fd4ff'], ['Australia', '#ffd23c'], ['Brazil', '#9be15d'], ['Mexico', '#ff9a5c'], ['South Africa', '#d0a3ff'], ['Turkey', '#ffd23c']];
  const iycSel = { 'United States': true, 'Germany': true, 'United Kingdom': true, 'Japan': true, 'Italy': true, 'France': false, 'Canada': false, 'Australia': false, 'Brazil': false, 'Mexico': false, 'South Africa': false, 'Turkey': false };
  const curveOf = (c) => { const w = rows('wgb').filter((r) => r.country === c && typeof r.yield === 'number'), top = w.map((r) => r.date).sort().pop(); return w.filter((r) => T[r.tenor] != null && Date.parse(top) - Date.parse(r.date) <= 4 * 864e5).map((r) => ({ x: T[r.tenor], y: r.yield })).sort((a, b) => a.x - b.x); };
  const T = { '3M': 0.25, '6M': 0.5, '1Y': 1, '2Y': 2, '3Y': 3, '5Y': 5, '7Y': 7, '10Y': 10, '20Y': 20, '30Y': 30 };
  dash.draw('iyc-btns', (el) => {
    el.replaceChildren(...IYC_ALL.map(([c, color]) => { const b = document.createElement('button'); b.dataset.iyc = c; b.setAttribute('aria-pressed', String(!!iycSel[c])); b.textContent = c === 'Turkey' ? 'TÜRKİYE' : c.toUpperCase(); b.style.setProperty('--sw', color); return b; }));
  });
  dash.draw('iyc', (el) => {
    const series = IYC_ALL.filter(([c]) => iycSel[c]).map(([c, color]) => ({ name: c === 'Turkey' ? 'Türkiye' : c, color, dots: true, width: 2, values: curveOf(c) })).filter((s) => s.values.length > 1);
    if (!series.length) { d3.select(el).selectAll('*').remove(); return; }
    TT.xy(el, series, { height: 185, xFmt: (v) => v === 0 ? '0' : N(v, 0) + 'Y', yFmt: (v) => N(v, 1) + '%', tipX: (v) => (v < 1 ? N(v * 12, 0) + 'M' : N(v, 0) + 'Y'), tipY: (v) => N(v, 3) + '%' });
  });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-iyc]'); if (!b) return; iycSel[b.dataset.iyc] = !iycSel[b.dataset.iyc]; b.setAttribute('aria-pressed', String(iycSel[b.dataset.iyc])); TT.anim = true; dash.draw('iyc'); TT.anim = false; });

  dash.draw('wb-age', (el) => {
    const raw = (window.TT_RAW && window.TT_RAW.wgb) || ''; const m = /fetched:\s*(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(raw);
    const w = rows('wb'); const st = w.filter((r) => r.stale).length;
    el.textContent = m ? 'Updated ' + m[3] + '.' + m[2] + '.' + m[1] + ' ' + m[4] + ':' + m[5] + (st ? ' · ' + st + ' of ' + w.length + ' countries without a quote in the last four days are left out (' + w.filter((r) => r.stale).map((r) => r.country).join(', ') + ') ·' : ' ·') : '';
  });
  // KPIs on the WB page
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone, r.inv); });
  const wbRow = (c) => rows('wb').find((r) => r.raw === c);
  [['de', 'Germany'], ['uk', 'United Kingdom'], ['jp', 'Japan'], ['it', 'Italy'], ['fr', 'France'], ['us', 'United States']].forEach(([k, c]) => {
    kv('wb-k-' + k, () => { const r = wbRow(c); return r && { text: N(r.y10, 3) + '%' }; });
    kv('wb-k-' + k + '-c', () => { const r = wbRow(c); return r && { text: (r.chg10 == null ? '—' : BP(r.chg10) + ' bp') + ' 1D · ' + (c === 'Germany' ? 'vs UST ' + BP(r.vs_ust) : 'vs Bund ' + BP(r.vs_bund)), tone: r.chg10, inv: true }; });
  });

  // ---------- WIRP: implied policy path ----------
  dash.draw('wirp-chart', (el) => {
    const r = rows('wirp'); if (!r.length) return;
    const pol = rows('fi_policy').find((p) => p.code === 'USA');
    const s = [['Fed funds (1M)', '#ffa028'], ['SOFR (3M)', '#3cc8f0']].map(([k, color]) => ({ name: k + ' futures, implied', color, width: 2.2, values: r.filter((x) => x.kind === k).map((x) => ({ x: TT.parseD(x.date), y: x.rate })) }));
    TT.chart(el, s, { height: 250, yFmt: (v) => N(v, 2) + '%', tipFmt: (v) => N(v, 3) + '%', refs: pol ? [{ y: pol.rate, label: 'Fed target midpoint ' + N(pol.rate, 3) + '% (range ' + N(pol.rate - 0.125, 2) + '–' + N(pol.rate + 0.125, 2) + '%)' }] : [] });
  });
  dash.draw('wirp-table', (tb) => {
    tb.replaceChildren();
    rows('wirp').forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.symbol.replace('.CBT', '').replace('.CME', ''), 'hi'); cell(tr, r.kind, 'mu'); cell(tr, my(r.date)); cell(tr, N(r.price, 3), 'r');
      cell(tr, N(r.rate, 3) + '%', 'r yl'); tone(cell(tr, BP(r.vs_policy), 'r'), r.vs_policy, true); tone(cell(tr, r.vs_front == null ? '—' : BP(r.vs_front), 'r'), r.vs_front, true);
      cell(tr, r.vs_policy == null ? '—' : (r.vs_policy / 25 >= 0 ? '+' : '') + N(r.vs_policy / 25, 1), 'r');
    });
  });
  dash.draw('cb-moves', (tb) => {
    tb.replaceChildren();
    rows('cb_moves').forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.country, r.code === 'TUR' ? 'yl' : 'hi'); cell(tr, PCT(r.rate, 2), 'r');
      cell(tr, r.last_date ? my(r.last_date, true) : 'no move in window', r.last_date ? '' : 'mu');
      tone(cell(tr, r.last_bp == null ? '—' : BP(r.last_bp) + ' bp', 'r'), r.last_bp, true);
      const st = cell(tr, r.stance); st.className = r.stance === 'Tightening' ? 'dn' : r.stance === 'Easing' ? 'up' : 'mu';
      cell(tr, r.hikes + ' / ' + r.cuts, 'r mu');
    });
  });

  // ---------- WCDS / CRPR ----------
  dash.draw('cds-bars', (el) => {
    d3.select(el).selectAll('*').remove();
    const d = rows('cds_tbl').filter((r) => r.cds < 2000).sort((a, b) => b.cds - a.cds);
    const ex = rows('cds_tbl').filter((r) => r.cds >= 2000);
    if (!d.length) return;
    const W = Math.max(300, el.clientWidth), rowH = 15, m = { t: 6, r: 64, b: 22, l: 104 }, H = m.t + m.b + d.length * rowH;
    const x = d3.scaleLinear().domain([0, d3.max(d, (r) => r.cds) * 1.05]).range([m.l, W - m.r]).nice();
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', '5-year sovereign CDS by country');
    svg.append('g').attr('class', 'grid').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickSize(-(H - m.t - m.b)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => v + ' bp').tickSizeOuter(0));
    const g = svg.append('g').selectAll('g').data(d).join('g').attr('transform', (r, i) => `translate(0,${m.t + i * rowH})`);
    g.append('text').attr('x', m.l - 6).attr('y', rowH / 2 + 3.5).attr('text-anchor', 'end').style('fill', (r) => r.raw === 'Turkey' ? '#ffd23c' : '#cfcfcf').style('font-size', '10.5px').text((r) => r.country);
    const b = g.append('rect').attr('x', m.l).attr('y', 2).attr('height', rowH - 4).style('fill', (r) => rcol(window.FIrating.notch(r.sp))).style('opacity', 0.85).attr('width', anim() ? 0 : (r) => Math.max(1, x(r.cds) - m.l));
    if (anim()) b.transition().delay((r, i) => i * 18).duration(600).ease(d3.easeCubicOut).attr('width', (r) => Math.max(1, x(r.cds) - m.l));
    g.append('text').attr('x', (r) => x(r.cds) + 4).attr('y', rowH / 2 + 3.5).style('fill', '#e8e8e8').style('font-size', '10px').text((r) => N(r.cds, 0) + ' · ' + (r.sp || ''));
    if (ex.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Off scale: ' + ex.map((r) => r.country + ' ' + N(r.cds, 0) + ' bp').join(', ') + '.'; el.appendChild(p); }
  });
  let cdsSort = { k: 'cds', dir: -1 };
  dash.draw('cds-table', (tb) => {
    tb.replaceChildren();
    rows('cds_tbl').slice().sort((a, b) => ((a[cdsSort.k] ?? -1e9) > (b[cdsSort.k] ?? -1e9) ? 1 : -1) * cdsSort.dir).forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.country, r.raw === 'Turkey' ? 'yl' : 'hi');
      ratingCell(tr, r.sp); ratingCell(tr, r.moodys, true); ratingCell(tr, r.fitch);
      cell(tr, N(r.cds, r.cds < 100 ? 1 : 0), 'r yl'); tone(cell(tr, r.var1m == null ? '—' : sgn(r.var1m) + N(Math.abs(r.var1m), 1) + '%', 'r'), r.var1m, true); tone(cell(tr, r.var6m == null ? '—' : sgn(r.var6m) + N(Math.abs(r.var6m), 1) + '%', 'r'), r.var6m, true);
      cell(tr, N(r.pd, 1) + '%', 'r'); cell(tr, r.y10 == null ? '—' : N(r.y10, 2) + '%', 'r mu'); cell(tr, r.date, 'r mu');
    });
  });
  document.addEventListener('click', (e) => { const h = e.target.closest && e.target.closest('th[data-cdss]'); if (!h) return; const k = h.dataset.cdss; cdsSort = { k, dir: cdsSort.k === k ? -cdsSort.dir : -1 }; dash.draw('cds-table'); });

  // CDS vs average rating notch (log scale), Türkiye highlighted
  dash.draw('cds-scatter', (el) => {
    d3.select(el).selectAll('*').remove();
    const d = rows('cds_tbl').filter((r) => r.avg_notch != null && r.cds > 0 && r.cds < 2000);
    if (!d.length) return;
    const W = Math.max(300, el.clientWidth), H = 280, m = { t: 10, r: 16, b: 34, l: 46 };
    const x = d3.scaleLinear().domain([0.5, d3.max(d, (r) => r.avg_notch) + 0.8]).range([m.l, W - m.r]);
    const y = d3.scaleLog().domain([5, d3.max(d, (r) => r.cds) * 1.4]).range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'CDS versus credit rating');
    const yt = [5, 10, 20, 50, 100, 200, 500].filter((v) => v <= y.domain()[1]);
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(yt).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(yt).tickFormat((v) => v).tickSizeOuter(0));
    const xt = d3.range(1, Math.floor(x.domain()[1]) + 1);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(xt).tickFormat((v) => window.FIrating.SP[v - 1]).tickSizeOuter(0)).selectAll('text').style('font-size', '9px');
    svg.append('text').attr('x', m.l + 4).attr('y', m.t + 8).style('fill', '#8a8a8a').style('font-size', '10px').text('↑ 5Y CDS, bp (log)');
    svg.append('text').attr('x', W - m.r).attr('y', H - 2).attr('text-anchor', 'end').style('fill', '#8a8a8a').style('font-size', '10px').text('average rating (S&P scale) →');
    // fitted line: log(cds) on notch
    const xs = d.map((r) => r.avg_notch), ys = d.map((r) => Math.log(r.cds)); const mx = d3.mean(xs), my = d3.mean(ys);
    const bb = d3.sum(xs.map((v, i) => (v - mx) * (ys[i] - my))) / d3.sum(xs.map((v) => (v - mx) ** 2)); const aa = my - bb * mx;
    svg.append('path').attr('d', d3.line().x((v) => x(v)).y((v) => y(Math.exp(aa + bb * v)))(d3.range(1, x.domain()[1], 0.25))).style('stroke', '#5a5a5a').style('stroke-dasharray', '4 3').style('fill', 'none');
    const t = tip(el);
    const g = svg.append('g').selectAll('g').data(d).join('g').attr('transform', (r) => `translate(${x(r.avg_notch)},${y(r.cds)})`);
    g.append('circle').attr('r', (r) => r.raw === 'Turkey' ? 6 : 4).style('fill', (r) => rcol(r.avg_notch)).style('fill-opacity', 0.75).style('stroke', (r) => r.raw === 'Turkey' ? '#fff' : 'none');
    g.append('text').attr('x', 6).attr('y', 3).style('fill', (r) => r.raw === 'Turkey' ? '#ffd23c' : '#9a9a9a').style('font-size', '9px').text((r) => r.raw === 'Turkey' ? 'TÜRKİYE' : (ISO[r.raw] || r.country.slice(0, 3).toUpperCase()));
    g.on('pointerenter', (ev, r) => { const fair = Math.exp(aa + bb * r.avg_notch); showTip(t, el, ev, [r.country, 'CDS ' + N(r.cds, 0) + ' bp · ' + [r.sp, r.moodys, r.fitch].filter(Boolean).join(' / '), 'Rating-implied ' + N(fair, 0) + ' bp → ' + (r.cds > fair ? 'trades wide by ' : 'trades tight by ') + N(Math.abs(r.cds - fair), 0) + ' bp']); }).on('pointerleave', () => t.style('display', 'none'));
  });
  dash.draw('tr-ratings', (tb) => {
    tb.replaceChildren();
    rows('tr_ratings').forEach((r) => {
      const tr = tb.insertRow(); cell(tr, /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? TT.dt(r.date) : my(r.date + '-01', true)); cell(tr, r.agency, 'hi');
      ratingCell(tr, r.rating, r.agency === "Moody's"); const o = cell(tr, r.outlook); o.className = r.outlook === 'positive' ? 'up' : r.outlook === 'negative' ? 'dn' : 'mu';
      const a = cell(tr, r.action); if (/upgrad/i.test(r.action)) a.className = 'up'; else if (/downgrad/i.test(r.action)) a.className = 'dn';
    });
  });
  const cdsRow = (c) => rows('cds_tbl').find((r) => r.raw === c);
  kv('cr-k-tr', () => { const r = cdsRow('Turkey'); return r && { text: N(r.cds, 0) + ' bp' }; });
  kv('cr-k-tr-c', () => { const r = cdsRow('Turkey'); return r && { text: (r.var1m == null ? '' : sgn(r.var1m) + N(Math.abs(r.var1m), 1) + '% 1M · ') + 'implied 5Y default prob. ' + N(r.pd, 1) + '%', tone: r.var1m, inv: true }; });
  kv('cr-k-rt', () => ({ text: 'BB- / Ba3 / BB-' }));
  [['us', 'United States'], ['fr', 'France'], ['it', 'Italy'], ['br', 'Brazil']].forEach(([k, c]) => kv('cr-k-' + k, () => { const r = cdsRow(c); return r && { text: N(r.cds, 0) + ' bp', tone: r.var1m, inv: true }; }));

  // ---------- MTGE / futures ----------
  dash.draw('mtge-table', (tb) => {
    tb.replaceChildren(); let grp = null;
    // keep each group together (the source interleaves UST futures rows)
    const order = []; rows('mtge').forEach((r) => { if (!order.includes(r.group)) order.push(r.group); });
    rows('mtge').slice().sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)).forEach((r) => {
      if (r.group !== grp) { grp = r.group; const tr = tb.insertRow(); const td = cell(tr, grp.toUpperCase(), 'am'); td.colSpan = 7; td.style.fontSize = '10px'; td.style.letterSpacing = '.06em'; td.style.paddingTop = '6px'; }
      const tr = tb.insertRow(); cell(tr, r.symbol, 'hi'); cell(tr, r.desc, 'mu'); cell(tr, N(r.px, r.px > 100 && r.group === 'UST futures' ? 4 : 2), 'r');
      rangeBar(tr.insertCell(), r.lo, r.hi, r.px); cell(tr, r.pos == null ? '—' : N(r.pos, 0) + '%', 'r');
      tone(cell(tr, r.from_hi == null ? '—' : N(r.from_hi, 2) + '%', 'r'), r.from_hi);
      cell(tr, r.dy == null ? '—' : N(r.dy, 2) + '%', 'r');
    });
  });
  dash.draw('credit-pick', (tb) => {
    tb.replaceChildren();
    rows('credit_pick').forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.sym, 'hi'); cell(tr, r.name, 'mu'); cell(tr, N(r.dy, 2) + '%', 'r'); cell(tr, r.bench, 'r mu');
      const td = cell(tr, BP(r.pick) + ' bp', 'r'); tone(td, r.pick);
      const bar = tr.insertCell(); const w = 90; const xs = d3.scaleLinear().domain([-100, 400]).range([0, w]).clamp(true);
      const s = d3.select(bar).append('svg').attr('width', w).attr('height', 10).attr('aria-hidden', 'true');
      s.append('line').attr('x1', xs(0)).attr('x2', xs(0)).attr('y1', 0).attr('y2', 10).style('stroke', '#5a5a5a');
      s.append('rect').attr('x', Math.min(xs(0), xs(r.pick))).attr('width', Math.abs(xs(r.pick) - xs(0))).attr('y', 2).attr('height', 6).style('fill', r.pick >= 0 ? '#ffa028' : '#3cc8f0');
    });
  });

  // ---------- NIM: debt stock and issuance ----------
  dash.draw('nim-dibs', (el) => {
    const n = rows('nim'); if (!n.length) return;
    TT.bars(el, n.filter((r) => r.dibs_chg != null).map((r) => ({ x: TT.parseD(r.date), y: r.dibs_chg })), { height: 200, label: 'Weekly change in government domestic debt outstanding (net issuance less redemptions), bn TRY', color: '#ffa028', yFmt: (v) => N(v, 0), tipFmt: (v) => sgn(v) + N(Math.abs(v), 1) + ' bn TRY', signColor: true });
  });
  dash.draw('nim-dibs-stock', (el) => {
    const n = rows('nim'); if (!n.length) return;
    TT.chart(el, [{ name: 'Government domestic debt securities outstanding, TRY tn', color: '#ffa028', values: n.map((r) => ({ x: TT.parseD(r.date), y: r.dibs })) }, { name: 'of which <1Y remaining', color: '#3cc8f0', values: n.map((r) => ({ x: TT.parseD(r.date), y: r.dibs_short })) }], { height: 170, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn' });
  });
  dash.draw('nim-ibs', (el) => {
    const d = rows('ibs').filter((r) => typeof r.KB_A09 === 'number').sort((a, b) => a.tarih < b.tarih ? -1 : 1);
    if (!d.length) return;
    TT.chart(el, [{ name: 'Domestic debt stock, total', color: '#ffa028', width: 2.2, values: d.map((r) => ({ x: TT.parseD(r.tarih), y: r.KB_A09 / 1e9 })) }, { name: 'Bonds', color: '#3cc8f0', values: d.map((r) => ({ x: TT.parseD(r.tarih), y: r.KB_A01 / 1e9 })) }], { height: 190, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TRY' });
  });
  dash.draw('nim-table', (tb) => {
    tb.replaceChildren();
    rows('nim_tbl').forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.name, r.name.startsWith('  ') ? 'mu' : 'hi'); cell(tr, N(r.value, r.unit.endsWith('tn') ? 2 : 1) + ' ' + r.unit, 'r');
      ['c1w', 'c1m', 'c6m'].forEach((k) => { const v = r[k] == null || Math.abs(r[k]) < 0.05 ? (r[k] == null ? null : 0) : r[k]; tone(cell(tr, v == null ? '—' : sgn(v) + N(Math.abs(v), 1) + '%', 'r'), v); });
      spark(tr.insertCell(), r.spark);
    });
  });
  dash.draw('corp-tr', (el) => {
    const n = rows('nim'); if (!n.length) return;
    TT.chart(el, [['Banks', 'corp_bank', '#3cc8f0'], ['Other financial intermediaries', 'corp_ofi', '#c86bff'], ['Non-financial corporates', 'corp_nf', '#ffa028']].map(([name, k, color]) => ({ name, color, values: n.map((r) => ({ x: TT.parseD(r.date), y: r[k] })) })), { height: 220, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TRY' });
  });

  // ---------- NEWS ----------
  let newsTag = 'All';
  dash.draw('news-tags', (el) => {
    const tags = ['All'].concat(Array.from(new Set(rows('news').map((r) => r.tag))));
    el.replaceChildren(...tags.map((t) => { const b = document.createElement('button'); b.dataset.ntag = t; b.setAttribute('aria-pressed', String(t === newsTag)); b.textContent = t.toUpperCase(); return b; }));
  });
  dash.draw('news-list', (tb) => {
    tb.replaceChildren();
    rows('news').filter((r) => newsTag === 'All' || r.tag === newsTag).sort((a, b) => a.date < b.date ? 1 : -1).forEach((r) => {
      const tr = tb.insertRow(); cell(tr, /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? TT.dShort(TT.parseD(r.date)) : r.date, 'mu'); const tg = cell(tr, r.tag); tg.className = 'am';
      const td = tr.insertCell(); const a = document.createElement('a'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = r.title; a.className = 'nlink'; td.appendChild(a);
      cell(tr, r.source, 'mu');
    });
  });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ntag]'); if (!b) return; newsTag = b.dataset.ntag; document.querySelectorAll('[data-ntag]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); dash.draw('news-list'); });

})();

// ---------- FI page: data status strip and GOVT summary ----------
(function () {
  const rows = (id) => { const d = dash.data(id); return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const raw = (id) => (window.TT_RAW && window.TT_RAW[id]) || '';
  const iso = (s) => { s = String(s || ''); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return m[1] + '-' + m[2] + '-' + m[3]; m = /^(\d{2})-(\d{2})-(\d{4})/.exec(s); return m ? m[3] + '-' + m[2] + '-' + m[1] : null; };
  const lastRow = (id) => rows(id).map((r) => iso(r.tarih || r.date)).filter(Boolean).sort().pop() || null;
  const meta = (id) => { const m = /^(?:fetched|updated|timestamp|snapshot):\s*(\d{4}-\d{2}-\d{2})/m.exec(raw(id)) || /snapshot (\d{4}-\d{2}-\d{2})/.exec(raw(id)) || /last update (\d{1,2} \w{3} \d{4})/.exec(raw(id)); if (!m) return null; return /^\d{4}/.test(m[1]) ? m[1] : new Date(m[1] + ' UTC').toISOString().slice(0, 10); };
  // label, date getter, days after which the source counts as late (weekends included)
  const SRC = [
    ['TRY bonds & bills', () => lastRow('bonds'), 4, 'CBRT EVDS, weekdays 10:05 / 16:05'],
    ['CBRT funding', () => lastRow('funding'), 4, 'CBRT EVDS'],
    ['Debt stock', () => lastRow('debt'), 12, 'CBRT securities statistics, weekly (Thursday)'],
    ['Non-residents', () => lastRow('nonres'), 12, 'CBRT securities statistics, weekly (Thursday)'],
    ['World yields', () => meta('wgb'), 3, 'CNBC + central banks, hourly on weekdays'],
    ['UST history', () => meta('us_yh'), 4, 'Yahoo Finance weekly closes, hourly feed'],
    ['Bond ETFs', () => meta('gq1'), 3, 'Yahoo Finance quotes'],
    ['News', () => meta('news'), 3, 'Google News RSS, four times a day'],
    ['CDS, Türkiye', () => rows('cds_hist').filter((r) => r.country === 'Turkey').map((r) => iso(r.date)).filter(Boolean).sort().pop() || null, 5, 'Investing.com, read hourly on weekdays; the date is that of the quote, which the source publishes one or two days late'],
    ['Ratings', () => meta('ratings'), 120, 'compiled snapshot (manual); agency actions are rare'],
  ];
  dash.draw('fi-status', (el) => {
    el.replaceChildren();
    const now = Date.now();
    SRC.forEach(([label, get, late, note], i) => {
      const d = get(); const age = d ? Math.floor((now - Date.parse(d + 'T00:00:00Z')) / 864e5) : null;
      const s = document.createElement('span'); s.className = 'fis'; s.title = note + (age != null ? ' · ' + age + ' day(s) old' : '');
      s.textContent = label + ' ';
      const b = document.createElement('b'); b.textContent = d ? d.slice(8, 10) + '.' + d.slice(5, 7) : 'n/a';
      b.style.color = age == null ? '#8a8a8a' : age > late ? '#ffa028' : '#2ee66b'; s.appendChild(b); el.appendChild(s);
    });
  });

  dash.draw('fi-status-s', (el) => { const now = Date.now(), D = SRC.map(([label, get, late]) => { const d = get(); return { label, d, late: d && Math.floor((now - Date.parse(d + 'T00:00:00Z')) / 864e5) > late }; }), last = D.map((x) => x.d).filter(Boolean).sort().pop(), L = D.filter((x) => x.late); el.replaceChildren(); el.title = L.length ? 'Late: ' + L.map((x) => x.label).join(', ') : 'Dates of all sources'; const b = document.createElement('b'); b.textContent = L.length ? '● ' + L.length + ' late' : '●'; b.style.color = L.length ? '#ffa028' : '#2ee66b'; el.append('Data ' + (last ? last.slice(8, 10) + '.' + last.slice(5, 7) : '') + ' ', b); });
  document.addEventListener('click', (e) => { const d = document.querySelector('.fidat[open]'); if (d && !d.contains(e.target)) d.open = false; });

  dash.draw('fi-sum', (el) => {
    const mx = rows('fi_matrix'), y = (t) => mx.find((r) => r.tenor === t) || null;
    const a = y('2Y'), b = y('7Y'), s3 = y('3M'); el.replaceChildren();
    if (!a || !b) { el.textContent = 'Not enough bond prices to fit the TRY curve.'; return; }
    const k = document.createElement('span'); k.className = 'k'; k.textContent = 'SUMMARY'; el.appendChild(k);
    const add = (t, bold) => { const e = document.createElement(bold ? 'b' : 'span'); e.textContent = t; el.appendChild(e); };
    const P = (v) => TT.pct ? TT.pct(v) : v.toFixed(2) + '%'; const B = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v)) + ' bp';
    const sl = (b.yield - a.yield) * 100;
    add('TRY curve (annually compounded, fitted) is ' + (sl < -25 ? 'inverted' : sl > 25 ? 'upward sloping' : 'flat') + ': 2Y '); add(P(a.yield), 1); add(', 7Y '); add(P(b.yield), 1); add(' (2s7s ' + B(sl) + ').');
    if (a.chg_1m != null && b.chg_1m != null) {
      const d2 = a.chg_1m, d7 = b.chg_1m, ds = d7 - d2, up = (d2 + d7) / 2 > 0;
      const shape = Math.abs((d2 + d7) / 2) < 10 ? (ds > 10 ? 'steepened' : ds < -10 ? 'flattened' : 'was little changed') : (ds > 10 ? (up ? 'bear steepening' : 'bull steepening') : ds < -10 ? (up ? 'bear flattening' : 'bull flattening') : (up ? 'parallel sell-off' : 'parallel rally'));
      add(' Over the month 2Y ' + B(d2) + ', 7Y ' + B(d7) + ': '); add(shape, 1); add('.');
    }
    const op = (rows('ois_path')[0] || {}); const n = op.now;
    if (s3 && n) { add(' 3M '); add(P(s3.yield), 1); add(' vs CBRT funding ' + P(n.aofm) + (op.policy != null ? ' and policy rate ' + P(op.policy) : '') + '.'); }
    const r1 = rows('tr_sdm').find((r) => r.name && r.name.indexOf('1Y real') === 0);
    if (r1) { add(' 1Y real yield '); add(P(r1.value), 1); add(' against the 12-month CPI expectation.'); }
    const bd = rows('fi_bonds').filter((r) => r.type === 'Bond' && r.rich_cheap != null);
    if (bd.length > 3) {
      const ch = bd.reduce((m, r) => r.rich_cheap > m.rich_cheap ? r : m), ri = bd.reduce((m, r) => r.rich_cheap < m.rich_cheap ? r : m);
      add(' Cheapest to the curve '); add(ch.isin + ' (' + B(ch.rich_cheap) + ')', 1); add(', richest '); add(ri.isin + ' (' + B(ri.rich_cheap) + ')', 1); add('.');
    }
  });
})();

