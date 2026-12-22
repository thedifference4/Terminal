// FIXED INCOME › AUCR (auction desk: coming, results, card), DEBT (rollover, debt service vs borrowing,
// repayment wall, cash balance, cost and maturity of borrowing) and EURO (Türkiye eurobonds priced off UST / Bund,
// FX-denominated DİBS and gold issues, FX redemption profile, debt stock by currency).
// Data: data/hazine.json (scripts/hazine.py: hmb.gov.tr press releases, borrowing strategy and statistics files) and
// data/eurobond.json + eurobond_hist.json (scripts/eurobond.py), both GitHub Actions.
(function () {
  const Q = window.Q, isN = (v) => typeof v === 'number' && isFinite(v);
  const LC = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? LC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const SN = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const json = (id) => { try { return JSON.parse((window.TT_RAW || {})[id] || 'null'); } catch (e) { return null; } };
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.setAttribute(k, v); }); (kids || []).forEach((c) => e.appendChild(c)); return e; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const kvGrid = (box, items) => box.replaceChildren(...items.map(([a, b, sub, t]) => el('div', {}, [el('div', { cls: 'l', text: a }), el('div', { cls: 'v' + (t > 0 ? ' up' : t < 0 ? ' dn' : ''), text: b }), el('div', { cls: 'c', text: sub || '' })])));
  const empty = (tb, n, msg) => { const td = tb.insertRow().insertCell(); td.colSpan = n; td.className = 'mu'; td.textContent = msg; };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ymL = (ym) => MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(2, 4);
  const dL = (d) => d ? d.slice(8, 10) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + d.slice(2, 4) : '—';
  const today = new Date().toISOString().slice(0, 10);
  const tenor = (d) => !isN(d) ? '—' : d < 350 ? Math.round(d / 30.4) + 'M' : (Math.abs(d / 364 - Math.round(d / 364)) < 0.08 ? Math.round(d / 364) : N(d / 364, 1)) + 'Y';
  const days = (a, b) => a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : null;
  const HZ = () => json('hazine') || {}, ST = () => HZ().stats || {};
  const INS = [[/Sabit Kuponlu/i, 'Fixed-coupon bond'], [/Hazine Bonosu/i, 'T-bill'], [/Kuponsuz/i, 'Zero-coupon bond'], [/TLREF/i, 'TLREF FRN'], [/TÜFE/i, 'CPI-linked bond'], [/Değişken/i, 'FRN'], [/Kira/i, 'Lease certificate'], [/Altın/i, 'Gold bond']];
  const ins = (s) => (INS.find(([re]) => re.test(s || '')) || [null, s || '—'])[1];
  const fxq = (sym) => ((rows('fxq1').concat(rows('fxq2'))).find((r) => r.symbol === sym) || {}).current_price;
  const usdtry = () => fxq('USDTRY=X') || (json('futbasis') ? null : null);
  const eurusd = () => fxq('EURUSD=X') || 1.08;

  // ---------- small grouped / stacked bar chart with an optional line on a right axis ----------
  function gbars(host, cats, series, o) {
    o = o || {}; d3.select(host).selectAll('*').remove(); if (!cats.length) return;
    const lg = d3.select(host).append('div').attr('class', 'tt-legend');
    series.forEach((s) => lg.append('span').style('--sw', s.color).text(s.name)); if (o.line) lg.append('span').attr('class', 'dash').style('--sw', o.line.color).text(o.line.name);
    const W = Math.max(280, host.clientWidth), H = o.height || 230, m = { t: 8, r: o.line ? 46 : 14, b: 24, l: 48 };
    const x0 = d3.scaleBand().domain(cats.map((c) => c.k)).range([m.l, W - m.r]).padding(0.18);
    const x1 = d3.scaleBand().domain(series.map((s, i) => i)).range([0, x0.bandwidth()]).padding(0.08);
    const val = (s, i) => isN(s.values[i]) ? s.values[i] : 0;
    let lo = 0, hi = 0;
    cats.forEach((c, i) => { if (o.stack) { let p = 0, n = 0; series.forEach((s) => { const v = val(s, i); if (v >= 0) p += v; else n += v; }); hi = Math.max(hi, p); lo = Math.min(lo, n); } else series.forEach((s) => { hi = Math.max(hi, val(s, i)); lo = Math.min(lo, val(s, i)); }); });
    const y = d3.scaleLinear().domain([lo, hi || 1]).nice().range([H - m.b, m.t]);
    const yF = o.yFmt || ((v) => N(v, 0)), tF = o.tipFmt || yF;
    const svg = d3.select(host).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.label || 'Bar chart');
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(yF).tickSizeOuter(0));
    const every = Math.max(1, Math.ceil(cats.length / Math.max(2, Math.floor((W - m.l - m.r) / 52))));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x0).tickValues(cats.filter((c, i) => i % every === 0 || i === cats.length - 1).map((c) => c.k)).tickFormat((k) => (cats.find((c) => c.k === k) || {}).label || k).tickSizeOuter(0));
    const g = svg.append('g');
    cats.forEach((c, i) => {
      let p = 0, n = 0;
      series.forEach((s, j) => {
        const v = s.values[i]; if (!isN(v)) return;
        let y0, y1, x, w;
        if (o.stack) { if (v >= 0) { y0 = p; y1 = p + v; p += v; } else { y0 = n + v; y1 = n; n += v; } x = x0(c.k); w = x0.bandwidth(); } else { y0 = Math.min(0, v); y1 = Math.max(0, v); x = x0(c.k) + x1(j); w = x1.bandwidth(); }
        g.append('rect').attr('x', x).attr('width', w).attr('y', y(y1)).attr('height', Math.max(0.5, y(y0) - y(y1))).style('fill', s.color).style('opacity', c.fut ? 0.45 : 0.9).attr('stroke', c.fut ? s.color : null).attr('stroke-dasharray', c.fut ? '2,2' : null);
      });
    });
    if (lo < 0) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', '#666');
    if (o.line) {
      const lv = o.line.values, ext = d3.extent(lv.filter(isN).concat(o.line.refs || []));
      const y2 = d3.scaleLinear().domain([Math.min(ext[0], o.line.min == null ? ext[0] : o.line.min), Math.max(ext[1], o.line.max == null ? ext[1] : o.line.max)]).nice().range([H - m.b, m.t]);
      svg.append('g').attr('class', 'axis').attr('transform', `translate(${W - m.r},0)`).call(d3.axisRight(y2).ticks(4).tickFormat(o.line.fmt || ((v) => N(v, 0))).tickSizeOuter(0));
      (o.line.refs || []).forEach((r) => svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y2(r)).attr('y2', y2(r)).attr('stroke', o.line.color).attr('stroke-dasharray', '1,3').style('opacity', 0.7));
      const pts = cats.map((c, i) => [x0(c.k) + x0.bandwidth() / 2, lv[i]]).filter((p) => isN(p[1]));
      svg.append('path').attr('d', d3.line().x((p) => p[0]).y((p) => y2(p[1]))(pts)).attr('fill', 'none').attr('stroke', o.line.color).attr('stroke-width', 1.6).attr('stroke-dasharray', '4,2');
      svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => p[0]).attr('cy', (p) => y2(p[1])).attr('r', 2.4).style('fill', o.line.color);
    }
    const tip = d3.select(host).append('div').attr('class', 'tt-tip').style('display', 'none');
    svg.append('g').selectAll('rect').data(cats).join('rect').attr('x', (c) => x0(c.k) - 2).attr('width', x0.bandwidth() + 4).attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
      .on('pointerenter', (ev, c) => { const i = cats.indexOf(c); tip.selectAll('*').remove(); tip.append('div').attr('class', 'tt-tip-d').text(c.label + (c.fut ? ' (plan)' : ''));
        series.forEach((s) => tip.append('div').text(s.name + ': ' + (isN(s.values[i]) ? tF(s.values[i]) : '—'))); if (o.line) tip.append('div').text(o.line.name + ': ' + (isN(o.line.values[i]) ? (o.line.tip || o.line.fmt || ((v) => N(v, 1)))(o.line.values[i]) : '—'));
        tip.style('display', null).style('top', '8px').style('left', Math.min(W - 190, x0(c.k) + 10) + 'px'); })
      .on('pointerleave', () => tip.style('display', 'none'));
  }

  // ======================= AUCR =======================
  const rollM = () => ((ST().rollover || {}).monthly || []).map(([ym, svc, pr, int, bor, ratio, fx]) => ({ ym, svc, pr, int, bor, ratio, fx }));
  const cashM = () => (ST().cash || []).map(([ym, v]) => Object.assign({ ym }, v));
  const strat = () => HZ().strategy || {};
  function aucKpis() {
    const r = rollM(), last = r[r.length - 1], y = last ? last.ym.slice(0, 4) : null, ytd = r.filter((x) => x.ym.slice(0, 4) === y);
    const ytdR = ytd.length ? d3.sum(ytd, (x) => x.bor) / d3.sum(ytd, (x) => x.svc) * 100 : null;
    const s = strat(), f = s.fin || {}, svc3 = f.dom_service ? d3.sum(f.dom_service) : null, bor3 = f.dom_borrowing ? d3.sum(f.dom_borrowing) : null;
    const dp = ST().dproj, xp = ST().xproj, fx = usdtry();
    const sum12 = (p, k) => p && p[k] ? d3.sum(p[k].filter(isN).slice(0, 12)) : null;
    const a = (HZ().auctions || []).slice(-1)[0];
    const c = (ST().cost || []).slice(-1)[0], mt = (ST().avgmat || []).slice(-1)[0];
    return { last, ytdR, y, ytdN: ytd.length, svc3, bor3, d12: isN(sum12(dp, 'principal')) ? (sum12(dp, 'principal') + sum12(dp, 'interest')) / 1e6 : null, x12: isN(sum12(xp, 'principal')) ? (sum12(xp, 'principal') + sum12(xp, 'interest')) / 1e3 : null, fx, a, c, mt, s };
  }
  dash.draw('au-k', (box) => {
    const k = aucKpis();
    if (!k.last) { box.textContent = 'Waiting for the first run of scripts/hazine.py (GitHub Actions).'; return; }
    kvGrid(box, [
      ['Rollover, ' + (k.last ? ymL(k.last.ym) : '—'), k.last ? N(k.last.ratio, 1) + '%' : '—', k.last ? 'borrowed ' + N(k.last.bor, 0) + ' vs service ' + N(k.last.svc, 0) + ' bn' : '', k.last ? k.last.ratio - 100 : 0],
      ['Rollover ' + (k.y || '') + ' YTD', N(k.ytdR, 1) + '%', k.ytdN + ' months · official, cash basis', isN(k.ytdR) ? k.ytdR - 100 : 0],
      ['Plan, next 3 months', isN(k.svc3) ? N(k.bor3 / k.svc3 * 100, 1) + '%' : '—', isN(k.svc3) ? N(k.bor3, 0) + ' bn borrowing vs ' + N(k.svc3, 0) + ' bn service' : '', isN(k.svc3) ? k.bor3 - k.svc3 : 0],
      ['Domestic service, next 12M', isN(k.d12) ? 'TRY ' + N(k.d12, 2) + ' tn' : '—', 'principal + interest · HMB projection ' + (ST().dproj ? ymL(ST().dproj.made) : '')],
      ['External service, next 12M', isN(k.x12) ? 'USD ' + N(k.x12, 1) + ' bn' : '—', isN(k.x12) && isN(k.fx) ? '≈ TRY ' + N(k.x12 * k.fx / 1e3, 2) + ' tn at spot' : ''],
      ['Cost of cash borrowing', k.c && isN(k.c[5]) ? N(k.c[5], 1) + '%' : '—', k.c ? ymL(k.c[0]) + ' · YTD ' + N(k.c[6], 1) + '% compounded' : ''],
      ['Avg maturity of borrowing', k.mt && isN(k.mt[5]) ? N(k.mt[5], 1) + ' mo' : '—', k.mt ? ymL(k.mt[0]) + ' · YTD ' + N(k.mt[6], 1) + ' months' : '']]);
  });

  // AUCR: auctions
  const cls = (a) => { const d = ins(a.desc), t = days(a.value, a.mat); if (/T-bill|Zero/.test(d)) return 'bill'; if (/Fixed/.test(d)) return t < 1100 ? 'f2' : t < 2500 ? 'f5' : 'f10'; if (/TLREF|FRN/.test(d)) return 'frn'; if (/CPI/.test(d)) return 'cpi'; return 'oth'; };
  dash.draw('au-ych', (host) => {
    const A = HZ().auctions || []; const S = [['bill', 'T-bills', '#3cc8f0'], ['f2', 'Fixed ~2Y', '#ffa028'], ['f5', 'Fixed ~5Y', '#2ee66b'], ['f10', 'Fixed ~10Y', '#c792ea'], ['frn', 'TLREF / FRN', '#ff6b6b']];
    TT.chart(host, S.map(([k, n, c]) => ({ name: n, color: c, width: 1.4, dots: true, values: A.filter((a) => cls(a) === k && isN(a.y)).map((a) => ({ x: new Date(a.date + 'T00:00:00Z'), y: a.y })) })).filter((s) => s.values.length),
      { height: 220, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', empty: 'No auctions yet.' });
  });

  // AUCR 2: scorecard. Each auction is held against earlier auctions of the same kind, not against a fixed bar: the auction yield
  // sits above the CBRT value almost every time, so only a gap larger than usual says something about demand
  const CLN = { bill: 'Bill', f2: 'Fixed ~2Y', f5: 'Fixed ~5Y', f10: 'Fixed ~10Y', frn: 'Floating', cpi: 'CPI-linked' };
  let scM = null; document.addEventListener('tt-data', () => { scM = null; });
  const scores = () => {
    const A = (HZ().auctions || []).filter((a) => CLN[cls(a)]); if (!A.length || !window.FIauct) return [];
    const key = A.length + '|' + A[A.length - 1].isin + '|' + rows('bonds').length; if (scM && scM.key === key) return scM.v;
    const M = new Map(window.FIauct(A.filter((a) => /bill|^f\d/.test(cls(a)))).map((x) => [x.date + x.isin, x]));
    const L = A.map((a) => { const m = M.get(a.date + a.isin) || {}; return { a, k: cls(a), y: a.y, yc: isN(m.y) ? m.y : a.y, conc: isN(m.conc) ? m.conc : null, src: m.src, market: m.market, later: isN(m.later) ? m.later : null, tail: isN(a.ymax) && isN(a.y) ? (a.ymax - a.y) * 100 : null, cv: isN(a.comp_bids) && a.comp ? a.comp_bids / a.comp : a.cover, comp: a.comp }; });
    L.forEach((x, i) => { const P = L.slice(0, i).filter((p) => p.k === x.k && Date.parse(x.a.date) - Date.parse(p.a.date) <= 400 * 864e5), med = (f) => { const v = P.map(f).filter(isN); return v.length >= 3 ? d3.median(v) : null; };
      x.uc = med((p) => p.conc); x.ut = med((p) => p.tail); x.uv = med((p) => p.cv);
      // a TRY-small competitive sale makes cover and tail meaningless
      const small = isN(x.comp) && x.comp < 1000, s = [];
      if (isN(x.conc) && isN(x.uc)) s.push(x.conc > x.uc + 10 ? -1 : x.conc < x.uc - 10 ? 1 : 0);
      if (!small && isN(x.cv) && isN(x.uv)) s.push(x.cv < x.uv * 0.85 ? -1 : x.cv > x.uv * 1.15 ? 1 : 0);
      if (!small && isN(x.tail) && isN(x.ut)) s.push(x.tail > x.ut + 5 ? -1 : x.tail < x.ut - 5 ? 1 : 0);
      x.sum = s.length >= 2 ? d3.sum(s) : null; x.n = s.length; x.verdict = x.sum == null ? null : x.sum <= -2 ? 'Weak' : x.sum === -1 ? 'A bit weak' : x.sum === 0 ? 'Usual' : x.sum === 1 ? 'A bit strong' : 'Strong'; });
    scM = { key, v: L }; return L;
  };
  window.TTauct = scores;
  // Auction desk: what is coming, what was sold, and the card of the one picked
  const AU = { f: 'all', sel: null }, KF = [['all', 'All'], ['fix', 'Fixed coupon'], ['bill', 'Bills'], ['frn', 'Floating'], ['cpi', 'CPI-linked']];
  const inF = (k) => AU.f === 'all' || (AU.f === 'fix' ? /^f\d/.test(k) : k === AU.f);
  const kOf = (d, t) => /lease|gold|usd|eur/i.test(d) ? 'oth' : /bill|zero/i.test(d) ? 'bill' : /fixed/i.test(d) ? (t < 1100 ? 'f2' : t < 2500 ? 'f5' : 'f10') : /tlref|floating/i.test(d) ? 'frn' : /cpi/i.test(d) ? 'cpi' : 'oth';
  const TYPES = [['Sabit Kuponlu', /fixed/i], ['Bono|Kuponsuz', /bill|zero/i], ['TLREF', /tlref-/i], ['TÜFE', /cpi/i], ['Değişken', /floating/i]];
  const same = (a, c) => a.mat === c.mat && TYPES.some(([x, y]) => new RegExp(x, 'i').test(a.desc) && y.test(c.desc));
  const med = (v) => { const x = v.filter(isN); return x.length >= 3 ? d3.median(x) : null; };
  // calendar rows still to come, joined to the bond they re-open and to the redemptions of the settlement day
  const coming = () => { const s = strat(), L = scores(), red = new Map((s.redemptions || []).map((r) => [r[0], r[3]]));
    return (s.calendar || []).filter((c) => c.date >= today && !(HZ().auctions || []).some((a) => a.date === c.date && same(a, c))).map((c) => { const E = /auction/i.test(c.method) ? L.filter((x) => same(x.a, c)) : [], e = E[E.length - 1], k = kOf(c.desc, c.days), P = L.filter((x) => x.k === k && Date.parse(c.date) - Date.parse(x.a.date) <= 400 * 864e5), b = e && rows('fi_bonds').find((r) => r.isin === e.a.isin), lk = e && rows('fi_linkers').find((r) => r.isin === e.a.isin);
      return { up: true, id: c.date + c.desc + c.mat, c, k, isin: e ? e.a.isin : null, last: e, E, now: b ? b.ytm : lk ? lk.real : null, nowD: b ? b.date : lk ? lk.date : null, uc: /^(f\d+|bill)$/.test(k) ? med(P.map((x) => x.conc)) : null, uv: med(P.map((x) => x.cv)), ut: med(P.map((x) => x.tail)), red: red.get(c.value), inD: days(today, c.date) }; }); };
  const done = () => scores().slice().reverse().map((x) => Object.assign({ id: x.a.date + x.a.isin }, x));
  const picked = () => { const D = done(), U = coming(); return D.concat(U).find((x) => x.id === AU.sel) || D[0] || U[0]; };
  const inDays = (n) => n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';
  const seg = (box, L, cur, on) => { const g = el('span', { cls: 'seg' }); L.forEach(([k, t]) => { const b = el('button', { text: t, type: 'button', 'aria-pressed': String(cur === k) }); b.onclick = () => on(k); g.append(b); }); box.append(g); };
  const pick = (id) => { AU.sel = id; ['au-up', 'au-res', 'au-card'].forEach((n) => dash.draw(n)); if (matchMedia('(max-width:1100px)').matches) document.querySelector('[data-draw="au-card"]').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  const row = (tb, x) => { const p = picked(), tr = tb.insertRow(); tr.className = 'mk-go' + (p && p.id === x.id ? ' bk-on' : ''); tr.tabIndex = 0; tr.onclick = () => pick(x.id); tr.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(x.id); } }; return tr; };
  // colour of a measure against its usual level: +1 worse for the Treasury, −1 better
  const BAD = { conc: (a, u) => a > u + 10 ? 1 : a < u - 10 ? -1 : 0, cv: (a, u) => a < u * 0.85 ? 1 : a > u * 1.15 ? -1 : 0, tail: (a, u) => a > u + 5 ? 1 : a < u - 5 ? -1 : 0 };
  const tone = (c, f, v, u) => { if (isN(v) && isN(u)) { const b = BAD[f](v, u); if (b) c.classList.add(b > 0 ? 'dn' : 'up'); } return c; };

  dash.draw('au-ctl', (box) => { box.replaceChildren(); const w = el('span', { cls: 'bk-g' }, [el('span', { cls: 'mu', text: 'Show' })]); seg(w, KF, AU.f, (k) => { AU.f = k; ['au-ctl', 'au-up', 'au-res'].forEach((n) => dash.draw(n)); }); box.append(w); });
  dash.draw('au-sum', (e) => { e.replaceChildren(); const L = scores(), U = coming(), s = strat(); if (!L.length) { e.textContent = 'No auction results yet.'; return; }
    const b = (t) => { const x = el('b', { text: t }); x.style.color = '#ffd23c'; return x; }, D = L[L.length - 1].a.date, R = L.filter((x) => x.a.date.slice(0, 7) === D.slice(0, 7)), i = (s.months || []).indexOf(D.slice(0, 7)), plan = i >= 0 ? ((s.fin || {}).dom_borrowing || [])[i] : null;
    e.append(FULL[+D.slice(5, 7) - 1] + ' auctions raised ', b('TRY ' + N(d3.sum(R, (x) => x.a.sold) / 1e3, 0) + ' bn'), isN(plan) ? ' against ' + N(plan, 0) + ' bn of domestic borrowing planned for the month. ' : '. ');
    const F = L.filter((x) => /^f/.test(x.k) && isN(x.conc)), n = Math.min(6, Math.floor(F.length / 2)); if (n >= 3) { const m = (v, f) => d3.mean(v.map(f).filter(isN)), a = F.slice(-n), z = F.slice(-2 * n, -n); e.append('In its last ' + n + ' fixed-coupon auctions the Treasury paid on average ', b(N(m(a, (x) => x.conc), 0) + ' bp over the market'), ' (' + N(m(z, (x) => x.conc), 0) + ' bp in the ' + n + ' before) and drew bids of ' + N(m(a, (x) => x.cv), 2) + '× the amount sold (' + N(m(z, (x) => x.cv), 2) + '×). '); }
    const u = U.find((x) => /auction/i.test(x.c.method)); if (u) e.append('Next: ', b(u.c.desc + ' ' + tenor(u.c.days) + ', ' + dL(u.c.date)), ' (' + inDays(u.inD) + ').'); });
  dash.draw('au-up', (tb) => { tb.replaceChildren(); const U = coming().filter((x) => inF(x.k)); if (!U.length) { empty(tb, 8, (strat().calendar || []).length ? 'Nothing of this kind left in the published calendar.' : 'No borrowing strategy parsed yet.'); return; }
    U.forEach((x) => { const tr = row(tb, x); cell(tr, dL(x.c.date), 'mu'); cell(tr, x.c.desc, 'yl'); cell(tr, tenor(x.c.days), 'r'); cell(tr, dL(x.c.mat), 'mu'); cell(tr, x.c.method + (x.c.kind ? ' · ' + x.c.kind.toLowerCase() : ''), 'mu'); cell(tr, x.isin || '—', x.isin ? 'hi' : 'mu'); cell(tr, isN(x.now) ? N(x.now) + '%' : '—', 'r'); cell(tr, isN(x.red) ? N(x.red / 1e3, 0) : '—', 'r mu'); }); });
  dash.draw('au-up-n', (p) => { const s = strat(), M = (s.months || []).slice(1).map((m) => FULL[+m.slice(5, 7) - 1]); p.textContent = s.date ? 'Borrowing strategy published ' + dL(s.date) + (M.length ? '; the ' + M.join(' and ') + ' calendars are provisional.' : '.') : ''; });
  dash.draw('au-res', (tb) => { tb.replaceChildren(); const D = done().filter((x) => inF(x.k)); if (!D.length) { empty(tb, 11, 'No auction results yet.'); return; }
    D.forEach((x) => { const tr = row(tb, x), u = (f, d, sg) => isN(f) ? 'usual for this kind: ' + (sg ? SN(f, d) : N(f, d)) : ''; cell(tr, dL(x.a.date), 'mu'); cell(tr, x.a.isin, 'hi'); cell(tr, CLN[x.k] || ins(x.a.desc), 'yl'); cell(tr, tenor(days(x.a.value, x.a.mat)), 'r mu'); cell(tr, N(x.a.y) + '%', 'r');
      tone(cell(tr, isN(x.conc) ? SN(x.conc, 0) + (x.src === 'curve' ? '*' : '') : '—', 'r'), 'conc', x.conc, x.uc).title = u(x.uc, 0, true); tone(cell(tr, isN(x.cv) ? N(x.cv) + '×' : '—', 'r'), 'cv', x.cv, x.uv).title = u(x.uv, 2); tone(cell(tr, N(x.tail, 0), 'r'), 'tail', x.tail, x.ut).title = u(x.ut, 0);
      cell(tr, N(x.a.sold / 1e3, 1), 'r'); cell(tr, x.verdict || '—', x.sum < 0 ? 'dn' : x.sum > 0 ? 'up' : 'mu'); cell(tr, isN(x.later) ? SN(x.later, 0) : '—', 'r mu'); }); });

  // the bond's own market yield with its auctions on top
  const MK = { bill: 'bill', frn: 'tl', cpi: 'cpi' };
  function bondChart(box, isin, k, E) { const H = window.TTbhist ? window.TTbhist(isin, MK[k] || 'fix') : null; if (!H || H[0].length < 5) return; const flo = k === 'frn', u = flo ? '' : '%', t0 = H[0][0].date;
    box.append(el('div', { cls: 'bk-sub', text: (flo ? 'Price' : k === 'cpi' ? 'Real yield' : 'Yield') + ' in the market and at its auctions' })); const c = el('div', { cls: 'tt-chart' }); c.style.minHeight = '150px'; box.append(c);
    TT.chart(c, [{ name: 'CBRT value', color: '#ffa028', width: 1.6, values: H[0].map((x) => ({ x: TT.parseD(x.date), y: x.v })) }, { name: 'Auction average', color: '#ffffff', width: 0.01, dots: true, values: E.filter((x) => x.a.date >= t0).map((x) => ({ x: TT.parseD(x.a.date), y: flo ? x.a.px : x.yc })) }].filter((s) => s.values.length), { height: 200, yFmt: (v) => N(v, k === 'cpi' || flo ? 1 : 0) + u, tipFmt: (v) => N(v) + u }); }
  const kvs = (items) => { const g = el('div', { cls: 'kv bk-kv' }); kvGrid(g, items); return g; };
  dash.draw('au-card', (box) => { box.replaceChildren(); const x = picked(); if (!x) { box.textContent = 'No auctions yet.'; return; }
    const head = (t, k, sub) => { const kk = el('span', { text: k, cls: 'yl' }), h = el('div', { cls: 'bk-h' }, [el('b', { text: t }), kk, el('span', { cls: 'mu', text: sub })]); box.append(h); }, say = (S) => box.append(el('p', { cls: 'bk-v', text: S.filter(Boolean).join(' ') }));
    const table = (H, R) => { const t = el('table', { cls: 'tb' }), h = t.createTHead().insertRow(), b = t.createTBody(); H.forEach((q, i) => h.appendChild(el('th', { text: q, cls: i ? 'r' : '' }))); R.forEach((r) => { const tr = b.insertRow(); r.forEach((q, i) => { const c = cell(tr, Array.isArray(q) ? q[0] : q, i ? 'r' : 'mu'); if (Array.isArray(q) && q[1]) c.classList.add(q[1]); }); }); box.append(t); };
    if (x.up) { const c = x.c, auc = /auction/i.test(c.method), i = (strat().months || []).indexOf(c.date.slice(0, 7)), f = strat().fin || {}, tgt = ((auc ? f.auctions : f.direct_sales) || [])[i], n = (strat().calendar || []).filter((q) => q.date.slice(0, 7) === c.date.slice(0, 7) && /auction/i.test(q.method) === auc).length;
      head(x.isin || 'New issue', c.desc, [tenor(c.days), 'matures ' + dL(c.mat), c.method + (c.kind ? ', ' + c.kind.toLowerCase() : ''), dL(c.date) + ' (' + inDays(x.inD) + ')', 'settles ' + dL(c.value)].join(' · '));
      say([auc ? (x.last ? 'A re-opening of a bond already in the market' + (isN(x.last.a.stock) ? ' (TRY ' + N(x.last.a.stock / 1e3, 0) + ' bn outstanding after its last auction)' : '') + '.' : 'A new bond, so there is no market yield for it yet.') : 'Sold directly at terms the Treasury sets, without an auction.', isN(x.now) && isN(x.uc) ? 'It yields ' + N(x.now) + '% in the market. Auctions of this kind have usually ended ' + N(Math.abs(x.uc), 0) + ' bp ' + (x.uc >= 0 ? 'above' : 'below') + ' the market, which would mean about ' + N(x.now + x.uc / 100, 1) + '% at today’s yields. That is arithmetic, not a forecast.' : '', isN(x.red) ? 'On the settlement day the Treasury repays TRY ' + N(x.red / 1e3, 0) + ' bn of domestic debt.' : '']);
      box.append(kvs([[x.k === 'cpi' ? 'Real yield now' : 'Market yield now', isN(x.now) ? N(x.now) + '%' : '—', x.nowD ? 'CBRT value, ' + dL(x.nowD) : 'no quoted yield'], ['Last auction', x.last ? (x.k === 'frn' ? N(x.last.a.px) : N(x.last.a.y) + '%') : '—', x.last ? dL(x.last.a.date) + (x.k === 'frn' ? ' · price' : '') + (x.last.verdict ? ' · ' + x.last.verdict.toLowerCase() : '') : 'none for this bond'], ['Repaid at settlement', isN(x.red) ? N(x.red / 1e3, 0) + ' bn' : '—', dL(c.value)],
        ['Usual bid/cover', isN(x.uv) ? N(x.uv) + '×' : '—', 'this kind, 13 months'], ['Usual tail', isN(x.ut) ? N(x.ut, 0) + ' bp' : '—', 'highest accepted − average'], [auc ? 'Auctions planned' : 'Direct sales planned', isN(tgt) ? N(tgt, 0) + ' bn' : '—', ymL(c.date) + ' · ' + n + (auc ? ' auctions' : ' sales')]]));
      if (x.isin) bondChart(box, x.isin, x.k, x.E); if (x.E.length) earlier(box, x.E, null, 'Earlier auctions of this bond'); return; }
    const a = x.a, E = scores().filter((q) => q.a.isin === a.isin), P = scores().filter((q) => q.k === x.k && q.a.date < a.date), pv = P[P.length - 1] || {}, pa = pv.a || {}, w = [], sh = (q) => q.sold ? q.rot / q.sold * 100 : null, H = window.TTbhist && x.k !== 'frn' ? window.TTbhist(a.isin, MK[x.k] || 'fix')[0] : [], nowY = H.length ? H[H.length - 1] : null;
    head(a.isin, CLN[x.k] || ins(a.desc), [ins(a.desc), tenor(days(a.value, a.mat)), 'auctioned ' + dL(a.date), 'TRY ' + N(a.sold / 1e3, 1) + ' bn sold', isN(a.stock) ? N(a.stock / 1e3, 0) + ' bn outstanding after' : ''].filter(Boolean).join(' · '));
    const cmp = (f, v, u, hi, lo) => { if (isN(v) && isN(u)) { const b = BAD[f](v, u); if (b) w.push(b > 0 ? hi : lo); } }; cmp('conc', x.conc, x.uc, 'the Treasury paid more over the market than usual', 'the Treasury paid less over the market than usual'); cmp('cv', x.cv, x.uv, 'fewer bids came in per lira sold', 'more bids came in per lira sold'); cmp('tail', x.tail, x.ut, 'the last accepted bids were further from the average', 'accepted bids were closer together');
    say([(x.verdict ? 'Demand: ' + x.verdict.toLowerCase() + ' for this kind of auction' : 'Not enough comparable figures to judge demand') + (x.verdict && w.length ? ': ' + w.join('; ') + '.' : '.'), isN(x.later) ? 'Five sessions later it yielded ' + N(Math.abs(x.later), 0) + ' bp ' + (x.later < 0 ? 'less, so auction buyers were ahead on price.' : x.later > 0 ? 'more, so auction buyers were behind on price.' : 'less or more.') : '', nowY && nowY.date > a.date ? 'It now yields ' + N(nowY.v) + '%, ' + N(Math.abs(nowY.v - x.yc) * 100, 0) + ' bp ' + (nowY.v < x.yc ? 'below' : 'above') + ' the auction' + (Math.abs(x.yc - x.a.y) >= 0.03 ? ' (' + N(x.yc) + '% on this page’s 365-day basis; the Treasury annualises on 364).' : '.') : '']);
    const col = (f, v, u, t) => { const b = isN(v) && isN(u) ? BAD[f](v, u) : 0; return [t, b > 0 ? 'dn' : b < 0 ? 'up' : '']; }, bn = (v) => isN(v) ? N(v / 1e3, 1) : '—', pc = (v) => isN(v) ? N(v, 0) + '%' : '—', X = (v) => isN(v) ? N(v) + '×' : '—', Y = (v) => isN(v) ? N(v) + '%' : '—';
    table(['', 'This auction', 'Usual', 'Previous' + (pa.date ? ', ' + dL(pa.date) : '')], [[x.k === 'cpi' ? 'Average real yield' : 'Average yield', Y(a.y), '—', Y(pa.y)], ['Over the market, bp', col('conc', x.conc, x.uc, SN(x.conc, 0)), SN(x.uc, 0), SN(pv.conc, 0)], ['Bids ÷ sales, competitive', col('cv', x.cv, x.uv, X(x.cv)), X(x.uv), X(pv.cv)], ['Tail, bp', col('tail', x.tail, x.ut, N(x.tail, 0)), N(x.ut, 0), N(pv.tail, 0)], ['Competitive sales, TRY bn', bn(a.comp), bn(med(P.map((q) => q.a.comp))), bn(pa.comp)], ['Non-competitive share', pc(sh(a)), pc(med(P.map((q) => sh(q.a)))), pc(sh(pa))], ['Total sold, TRY bn', bn(a.sold), bn(med(P.map((q) => q.a.sold))), bn(pa.sold)]]);
    bondChart(box, a.isin, x.k, E); if (E.length > 1) earlier(box, E.filter((q) => q !== x && q.a.date !== a.date), x.k, 'Other auctions of this bond'); });
  function earlier(box, E, k, title) { if (!E.length) return; box.append(el('div', { cls: 'bk-sub', text: title })); const w = el('div', { cls: 'tw' }); w.style.cssText = 'max-height:132px;overflow:auto'; const t = el('table', { cls: 'tb sticky' }), h = t.createTHead().insertRow(), b = t.createTBody(); ['Date', 'Yield', 'Over market, bp', 'Bid/cover', 'Sold, TRY bn', 'Demand'].forEach((q, i) => h.appendChild(el('th', { text: q, cls: i && i < 5 ? 'r' : '' })));
    E.slice().reverse().forEach((x) => { const tr = b.insertRow(); cell(tr, dL(x.a.date), 'mu'); cell(tr, N(x.a.y) + '%', 'r'); cell(tr, SN(x.conc, 0), 'r'); cell(tr, isN(x.cv) ? N(x.cv) + '×' : '—', 'r'); cell(tr, N(x.a.sold / 1e3, 1), 'r'); cell(tr, x.verdict || '—', x.sum < 0 ? 'dn' : x.sum > 0 ? 'up' : 'mu'); }); w.append(t); box.append(w); }
  dash.draw('au-sc-ch', (host) => { const L = scores(); TT.chart(host, [['f2', '#ffa028'], ['f5', '#2ee66b'], ['f10', '#c792ea']].map(([k, c]) => ({ name: CLN[k], color: c, width: 1.4, dots: true, values: L.filter((x) => x.k === k && isN(x.conc)).map((x) => ({ x: new Date(x.a.date + 'T00:00:00Z'), y: x.conc })) })).filter((s) => s.values.length), { height: 230, yFmt: (v) => N(v, 0), tipFmt: (v) => SN(v, 0) + ' bp', refs: [{ y: 0, label: 'market value' }], empty: 'No auctions yet.' }); });

  // DEBT 1–3: borrowing vs domestic debt service (history + plan)
  const RB = { n: 24 };
  dash.draw('au-rb-ctl', (box) => { box.replaceChildren(); const w = el('span', { cls: 'bk-g' }, [el('span', { cls: 'mu', text: 'History' })]); seg(w, [[12, '12M'], [24, '24M'], [36, '36M'], [60, '5Y']], RB.n, (k) => { RB.n = k; ['au-rb-ctl', 'au-rb', 'au-rb-tbl'].forEach((n) => dash.draw(n)); }); box.append(w); });
  const rbData = () => {
    const r = rollM().slice(-RB.n), s = strat(), f = s.fin || {}, last = r.length ? r[r.length - 1].ym : '';
    const plan = (s.months || []).map((ym, i) => ({ ym, svc: (f.dom_service || [])[i], bor: (f.dom_borrowing || [])[i], pr: (f.dom_principal || [])[i], int: (f.dom_interest || [])[i], fut: true })).filter((p) => p.ym > last && isN(p.svc));
    return r.map((x) => Object.assign({}, x, { fut: false })).concat(plan).map((x) => Object.assign(x, { ratio: isN(x.ratio) ? x.ratio : isN(x.svc) && x.svc ? x.bor / x.svc * 100 : null }));
  };
  dash.draw('au-rb', (host) => {
    const d = rbData(); if (!d.length) { host.innerHTML = '<div class="tt-empty">No rollover data yet.</div>'; return; }
    gbars(host, d.map((x) => ({ k: x.ym, label: ymL(x.ym), fut: x.fut })), [{ name: 'Domestic borrowing', color: '#3cc8f0', values: d.map((x) => x.bor) }, { name: 'Domestic debt service (principal + interest)', color: '#ffa028', values: d.map((x) => x.svc) }],
      { height: 250, yFmt: (v) => N(v, 0), tipFmt: (v) => 'TRY ' + N(v, 1) + ' bn', label: 'Borrowing vs debt service', line: { name: 'Rollover ratio, %', color: '#ffd23c', values: d.map((x) => x.ratio), fmt: (v) => N(v, 0) + '%', refs: [100], min: 50 } });
  });
  dash.draw('au-rb-tbl', (tb) => {
    tb.replaceChildren(); const d = rbData().slice().reverse(); const cash = new Map(cashM().map((c) => [c.ym, c]));
    d.forEach((x) => { const c = cash.get(x.ym) || {}, tr = tb.insertRow(); if (x.fut) tr.style.opacity = 0.75;
      cell(tr, ymL(x.ym) + (x.fut ? ' (plan)' : ''), x.fut ? 'yl' : 'hi'); cell(tr, N(x.pr, 1), 'r mu'); cell(tr, N(x.int, 1), 'r mu'); cell(tr, N(x.svc, 1), 'r'); cell(tr, N(x.bor, 1), 'r');
      const net = isN(x.bor) && isN(x.svc) ? x.bor - x.svc : null; const nc = cell(tr, SN(net, 1), 'r'); nc.className = 'r ' + (net >= 0 ? 'up' : 'dn');
      const rc = cell(tr, isN(x.ratio) ? N(x.ratio, 1) + '%' : '—', 'r'); rc.className = 'r ' + (x.ratio >= 100 ? 'up' : 'dn');
      cell(tr, isN(c.xuse) ? N(c.xuse / 1e3, 1) : '—', 'r mu'); cell(tr, isN(c.xpay) ? N(c.xpay / 1e3, 1) : '—', 'r mu'); cell(tr, x.fx ? 'FX/gold' : '', 'mu'); });
  });
  dash.draw('au-rb-yr', (tb) => {
    tb.replaceChildren(); const by = d3.rollups(rollM(), (v) => ({ svc: d3.sum(v, (x) => x.svc), bor: d3.sum(v, (x) => x.bor), pr: d3.sum(v, (x) => x.pr), int: d3.sum(v, (x) => x.int), n: v.length }), (x) => x.ym.slice(0, 4)).sort((a, b) => b[0] - a[0]).slice(0, 8);
    by.forEach(([y, v]) => { const tr = tb.insertRow(); cell(tr, y + (v.n < 12 ? ' (' + v.n + 'M)' : ''), 'hi'); cell(tr, N(v.pr, 0), 'r mu'); cell(tr, N(v.int, 0), 'r mu'); cell(tr, N(v.svc, 0), 'r'); cell(tr, N(v.bor, 0), 'r'); const r = v.bor / v.svc * 100; const c = cell(tr, N(r, 1) + '%', 'r'); c.className = 'r ' + (r >= 100 ? 'up' : 'dn'); cell(tr, N(v.int / v.svc * 100, 0) + '%', 'r mu'); });
  });
  dash.draw('au-tl-note', (p) => { const n = (ST().rollover || {}).tl_note; p.textContent = n ? 'HMB: ' + n.replace(/\d{4} yılı ([^\s]+) ayında TL cinsi iç borç çevirme oranı %([\d,]+)['’]d[ıiuü]r\.?/, (m, a, b) => 'TRY-denominated rollover only, ' + ({ Ocak: 'January', Şubat: 'February', Mart: 'March', Nisan: 'April', Mayıs: 'May', Haziran: 'June', Temmuz: 'July', Ağustos: 'August', Eylül: 'September', Ekim: 'October', Kasım: 'November', Aralık: 'December' }[a] || a) + ': ' + b.replace(',', '.') + '%.') : ''; });

  // DEBT 4: repayment wall, next 12 months
  dash.draw('au-wall', (host) => {
    const dp = ST().dproj, xp = ST().xproj, fx = usdtry(); if (!dp) { host.innerHTML = '<div class="tt-empty">No projection yet.</div>'; return; }
    const idx = dp.months.map((m, i) => i).filter((i) => isN(dp.principal[i]) || isN(dp.interest[i])).slice(0, 12), ms = idx.map((i) => dp.months[i]);
    const xi = (m, k) => { if (!xp) return null; const j = xp.months.indexOf(m); return j >= 0 && isN(xp[k][j]) && isN(fx) ? xp[k][j] * fx / 1e3 : null; };
    gbars(host, ms.map((m) => ({ k: m, label: ymL(m) })), [{ name: 'Domestic principal', color: '#ffa028', values: idx.map((i) => dp.principal[i] / 1e3) }, { name: 'Domestic interest', color: '#ffd23c', values: idx.map((i) => dp.interest[i] / 1e3) },
      { name: 'External principal + interest (at spot USD/TRY)', color: '#3cc8f0', values: ms.map((m) => { const a = xi(m, 'principal'), b = xi(m, 'interest'); return isN(a) || isN(b) ? (a || 0) + (b || 0) : null; }) }],
    { stack: true, height: 230, yFmt: (v) => N(v, 0), tipFmt: (v) => 'TRY ' + N(v, 1) + ' bn', label: 'Debt service projection' });
  });
  dash.draw('au-wall-note', (p) => { const dp = ST().dproj, xp = ST().xproj; p.textContent = 'HMB projections made in ' + (dp ? ymL(dp.made) : '—') + ' (domestic, TRY) and ' + (xp ? ymL(xp.made) : '—') + ' (external, USD, converted at today’s USD/TRY ' + N(usdtry(), 2) + '). Existing debt only: new borrowing adds to later months.'; });

  // DEBT 5: Treasury cash balance
  dash.draw('au-cash', (tb) => {
    tb.replaceChildren(); const c = cashM().slice(-12).reverse(); if (!c.length) { empty(tb, 8, 'No cash data yet.'); return; }
    c.forEach((x) => { const tr = tb.insertRow(); cell(tr, ymL(x.ym), 'hi'); [x.rev, x.exp, x.int].forEach((v) => cell(tr, N(v / 1e3, 1), 'r'));
      [x.prim, x.cash].forEach((v) => { const k = cell(tr, SN(v / 1e3, 1), 'r'); k.className = 'r ' + (v >= 0 ? 'up' : 'dn'); });
      const n = cell(tr, SN(x.dnet / 1e3, 1), 'r'); n.className = 'r ' + (x.dnet >= 0 ? 'up' : 'dn'); cell(tr, SN(x.xnet / 1e3, 1), 'r mu'); });
  });

  // DEBT 6: cost and maturity of new borrowing
  dash.draw('au-cost', (host) => {
    const c = (ST().cost || []).filter((r) => isN(r[5])), m = (ST().avgmat || []).filter((r) => isN(r[5])); const D = (ym) => new Date(ym + '-15T00:00:00Z');
    TT.chart(host, [{ name: 'Cost of cash borrowing, monthly, % compounded', color: '#ffa028', width: 2, values: c.map((r) => ({ x: D(r[0]), y: r[5] })) }, { name: 'Year to date', color: '#ffa028', dash: true, width: 1.2, values: c.map((r) => ({ x: D(r[0]), y: r[6] })) }],
      { height: 190, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' });
  });
  dash.draw('au-mat', (host) => {
    const m = (ST().avgmat || []).filter((r) => isN(r[5])); const D = (ym) => new Date(ym + '-15T00:00:00Z');
    TT.chart(host, [{ name: 'Average maturity of cash borrowing, months', color: '#3cc8f0', width: 2, values: m.map((r) => ({ x: D(r[0]), y: r[5] })) }, { name: 'Fixed-rate issues', color: '#2ee66b', width: 1.2, values: m.map((r) => ({ x: D(r[0]), y: r[3] })).filter((p) => isN(p.y)) }],
      { height: 150, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' months' });
  });

  // ======================= EURO =======================
  const EB = () => json('eurobond') || {}, EH = () => json('eurobond_hist') || {};
  const ustCurve = () => { const pr = rows('ust_par').filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(String(r.date))).sort((a, b) => a.date < b.date ? -1 : 1); const l = pr[pr.length - 1]; if (!l) return [];
    return [['1M', 1 / 12], ['3M', 0.25], ['6M', 0.5], ['1Y', 1], ['2Y', 2], ['3Y', 3], ['5Y', 5], ['7Y', 7], ['10Y', 10], ['20Y', 20], ['30Y', 30]].map(([k, t]) => [t, l[k]]).filter((p) => isN(p[1])); };
  const bundCurve = () => { const T = { '6M': 0.5, '1Y': 1, '2Y': 2, '3Y': 3, '5Y': 5, '7Y': 7, '10Y': 10, '20Y': 20, '30Y': 30 }; return rows('wgb').filter((r) => r.country === 'Germany' && T[r.tenor] && isN(r.yield)).map((r) => [T[r.tenor], r.yield]).sort((a, b) => a[0] - b[0]); };
  const interp = (c, t) => { if (!c.length) return null; if (t <= c[0][0]) return c[0][1]; if (t >= c[c.length - 1][0]) return c[c.length - 1][1]; for (let i = 1; i < c.length; i++) if (c[i][0] >= t) { const [a, ya] = c[i - 1], [b, yb] = c[i]; return ya + (yb - ya) * (t - a) / (b - a); } return null; };
  // yield to maturity on the dirty mid price; USD semi-annual, EUR annual coupons; settlement T+2
  function ytm(b) {
    const f = b.ccy === 'USD' ? 2 : 1, settle = Date.now() + 2 * 864e5, mat = Date.parse(b.mat + 'T00:00:00Z'), mid = (b.bid + b.ask) / 2; if (!(mat > settle) || !isN(mid)) return null;
    const cf = []; let d = new Date(mat); while (+d > settle) { cf.push([(+d - settle) / 864e5 / 365.25, b.cpn / f + (cf.length ? 0 : 100)]); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 12 / f, d.getUTCDate())); }
    const pv = (y) => d3.sum(cf, ([t, a]) => a * Math.pow(1 + y / f, -f * t));
    let y; try { y = Q.solve((v) => pv(v) - mid, -0.05, 0.6); } catch (e) { return null; } if (!isN(y)) return null;
    const dur = -(pv(y + 1e-4) - pv(y - 1e-4)) / 2e-4 / pv(y);
    return { y: y * 100, dur, T: (mat - settle) / 864e5 / 365.25, mid };
  }
  const bonds = () => {
    const e = EB(), list = new Map((ST().ebonds || []).map((b) => [b.isin, b])), ust = ustCurve(), bund = bundCurve(), H = EH(), ds = Object.keys(H).sort(), lastD = ds[ds.length - 1];
    const prev = (n) => { const i = ds.indexOf(lastD); return i - n >= 0 ? H[ds[i - n]] : null; }, p1 = prev(1), p5 = ds.length > 5 ? prev(5) : ds.length > 1 ? H[ds[0]] : null;
    return (e.bonds || []).map((b) => { const r = ytm(b) || {}, o = list.get(b.isin) || {}, bm = b.ccy === 'USD' ? interp(ust, r.T) : interp(bund, r.T);
      const ch = (p) => p && p[b.isin] && isN(p[b.isin][2]) && isN(b.yld) ? (b.yld - p[b.isin][2]) * 100 : null;
      return Object.assign({}, b, r, { out: o.amt, outUsd: o.usd, taps: o.taps, first: o.first, bm, spr: isN(r.y) && isN(bm) ? (r.y - bm) * 100 : null, d1: ch(p1), d5: ch(p5) }); }).filter((b) => isN(b.y)).sort((a, b) => a.T - b.T);
  };
  const usdAt = (B, t) => { const u = B.filter((b) => b.ccy === 'USD'); return { y: interp(u.map((b) => [b.T, b.y]), t), s: interp(u.map((b) => [b.T, b.spr]).filter((p) => isN(p[1])), t) }; };
  dash.draw('eu-k', (box) => {
    const B = bonds(); if (!B.length) { box.textContent = 'Waiting for the first run of scripts/eurobond.py (GitHub Actions).'; return; }
    const a5 = usdAt(B, 5), a10 = usdAt(B, 10), cds = (rows('cds').find((r) => r.country === 'Turkey') || {}).cds5y;
    const ccy = ((ST().ccy || {}).rows || []).slice(-1)[0];
    const outE = d3.sum(ST().ebonds || [], (b) => b.ccy === 'USD' ? b.amt : b.ccy === 'EUR' ? b.amt * eurusd() : b.usd) / 1e3;
    const fxo = fxOut();
    kvGrid(box, [['USD curve, 5Y', N(a5.y, 2) + '%', 'spread to UST ' + N(a5.s, 0) + ' bp'], ['USD curve, 10Y', N(a10.y, 2) + '%', 'spread to UST ' + N(a10.s, 0) + ' bp'],
      ['CDS 5Y vs bond spread', isN(cds) ? N(cds, 0) + ' bp' : '—', isN(cds) && isN(a5.s) ? 'basis (CDS − bond) ' + SN(cds - a5.s, 0) + ' bp' : ''],
      ['Eurobonds outstanding', 'USD ' + N(outE, 1) + ' bn', (ST().ebonds || []).length + ' lines · EUR at spot ' + N(eurusd(), 4)],
      ['FX-denominated DİBS', 'USD ' + N(fxo.usd / 1e9, 1) + ' bn', 'EUR ' + N(fxo.eur / 1e9, 2) + ' bn · lease certificates incl.'], ['Gold DİBS outstanding', N(fxo.gold / 1e6, 1) + ' t', 'gold bonds and gold lease certificates'],
      ['FX share of central gov. debt', ccy ? N(ccy[4] / ccy[5] * 100, 1) + '%' : '—', ccy ? ymL(ccy[0]) + ' · TRY ' + N(ccy[4] / 1e3, 2) + ' tn of ' + N(ccy[5] / 1e3, 2) + ' tn' : ''],
      ['Prices as of', EB().asof || '—', 'bank bid/ask, dirty']]);
  });
  const EU = { ccy: 'USD' };
  dash.draw('eu-ctl', (box) => { box.replaceChildren(); const w = el('span', { cls: 'bk-g' }, [el('span', { cls: 'mu', text: 'Currency' })]); seg(w, [['USD', 'USD (vs UST)'], ['EUR', 'EUR (vs Bund)'], ['all', 'All']], EU.ccy, (k) => { EU.ccy = k; ['eu-ctl', 'eu-tbl', 'eu-curve'].forEach((n) => dash.draw(n)); }); box.append(w); });
  dash.draw('eu-tbl', (tb) => {
    tb.replaceChildren(); const B = bonds().filter((b) => EU.ccy === 'all' || b.ccy === EU.ccy); if (!B.length) { empty(tb, 12, 'No eurobond prices yet.'); return; }
    B.forEach((b) => { const tr = tb.insertRow(); cell(tr, b.isin, 'hi'); cell(tr, b.ccy + ' ' + N(b.cpn, 3), 'r'); cell(tr, dL(b.mat), 'mu'); cell(tr, N(b.T, 1), 'r mu'); cell(tr, isN(b.out) ? N(b.out, 0) : '—', 'r mu');
      cell(tr, N(b.bid, 2), 'r'); cell(tr, N(b.ask, 2), 'r'); cell(tr, N(b.y, 2), 'r yl').title = 'yield printed by the bank: ' + N(b.yld, 2) + '%'; cell(tr, N(b.spr, 0), 'r'); cell(tr, N(b.dur, 1), 'r mu');
      [b.d1, b.d5].forEach((v) => { const c = cell(tr, isN(v) ? SN(v, 0) : '—', 'r'); if (isN(v)) c.className = 'r ' + (v > 0 ? 'dn' : v < 0 ? 'up' : ''); }); });
  });
  dash.draw('eu-curve', (host) => {
    const B = bonds(), show = (c) => EU.ccy === 'all' || EU.ccy === c, S = [];
    if (show('USD')) { S.push({ name: 'Türkiye USD eurobonds', color: '#ffa028', width: 1.6, dots: true, values: B.filter((b) => b.ccy === 'USD').map((b) => ({ x: b.T, y: b.y })) }); S.push({ name: 'US Treasury par curve', color: '#3cc8f0', width: 1.2, dash: true, values: ustCurve().filter((p) => p[0] >= 0.5).map(([x, y]) => ({ x, y })) }); }
    if (show('EUR')) { S.push({ name: 'Türkiye EUR eurobonds', color: '#2ee66b', width: 1.6, dots: true, values: B.filter((b) => b.ccy === 'EUR').map((b) => ({ x: b.T, y: b.y })) }); S.push({ name: 'German Bund curve', color: '#c792ea', width: 1.2, dash: true, values: bundCurve().map(([x, y]) => ({ x, y })) }); }
    TT.xy(host, S.filter((s) => s.values.length), { height: 275, xFit: true, xFmt: (v) => N(v, 0) + 'Y', yFmt: (v) => N(v, 1) + '%', tipX: (v) => N(v, 1) + ' years', tipY: (v) => N(v, 2) + '%' });
  });
  dash.draw('eu-spread', (host) => {
    const B = bonds(); TT.xy(host, [{ name: 'USD: spread to UST, bp', color: '#ffa028', width: 1.6, dots: true, values: B.filter((b) => b.ccy === 'USD' && isN(b.spr)).map((b) => ({ x: b.T, y: b.spr })) }, { name: 'EUR: spread to Bund, bp', color: '#2ee66b', width: 1.6, dots: true, values: B.filter((b) => b.ccy === 'EUR' && isN(b.spr)).map((b) => ({ x: b.T, y: b.spr })) }].filter((s) => s.values.length),
      { height: 215, xFit: true, xFmt: (v) => N(v, 0) + 'Y', yFmt: (v) => N(v, 0), tipX: (v) => N(v, 1) + ' years', tipY: (v) => N(v, 0) + ' bp' });
  });

  // FX-denominated DİBS / gold
  const fxIss = () => (ST().fx_issues || []).map((x) => Object.assign({}, x, { ccy: /Altın/i.test(x.type) ? 'XAU' : /Avro|Euro/i.test(x.type) ? 'EUR' : 'USD', ann: isN(x.rate) ? x.rate * 2 : null }));
  function fxOut() { const o = { usd: 0, eur: 0, gold: 0 }; fxIss().filter((x) => x.mat > today).forEach((x) => { if (x.ccy === 'XAU') o.gold += x.amt || 0; else if (x.ccy === 'EUR') o.eur += x.amt || 0; else o.usd += x.amt || 0; }); return o; }
  // US Treasury par yield at a maturity on a given day (data/ust_par.txt); today's eurobond yield says nothing about a coupon set months ago
  const ustOn = (d, T) => { const r = rows('ust_par').filter((x) => /^\d{4}-/.test(String(x.date)) && String(x.date) <= d).sort((a, b) => a.date < b.date ? -1 : 1).pop(); if (!r || Date.parse(d) - Date.parse(r.date) > 7 * 864e5) return null;
    return interp([[1 / 12, r['1M']], [0.25, r['3M']], [0.5, r['6M']], [1, r['1Y']], [2, r['2Y']], [3, r['3Y']], [5, r['5Y']]].filter((p) => isN(p[1])), T); };
  dash.draw('eu-fx', (tb) => {
    tb.replaceChildren(); const I = fxIss().slice().reverse().slice(0, 40), B = bonds(); if (!I.length) { empty(tb, 10, 'No FX / gold issues yet.'); return; }
    I.forEach((x) => { const tr = tb.insertRow(), live = x.mat > today; if (!live) tr.style.opacity = 0.55;
      cell(tr, dL(x.date), 'mu'); cell(tr, x.isin, 'hi'); cell(tr, /Kira/i.test(x.type) ? (x.ccy === 'XAU' ? 'Gold lease cert.' : x.ccy + ' lease cert.') : x.ccy === 'XAU' ? 'Gold bond' : x.ccy + ' bond', 'yl'); cell(tr, tenor(x.days), 'r'); cell(tr, dL(x.mat), 'mu');
      cell(tr, N(x.rate, 2) + '%', 'r mu'); cell(tr, N(x.ann, 2) + '%', 'r');
      const T = x.days / 365.25, eb = x.ccy === 'USD' ? ustOn(x.date, T) : null; cell(tr, isN(eb) ? N(eb, 2) + '%' : '—', 'r mu'); cell(tr, isN(eb) && isN(x.ann) ? SN((x.ann - eb) * 100, 0) : '—', 'r');
      cell(tr, x.ccy === 'XAU' ? N(x.amt / 1e3, 0) + ' kg' : x.ccy + ' ' + N(x.amt / 1e6, 0) + ' mn', 'r'); cell(tr, live ? 'outstanding' : 'redeemed', 'mu'); });
  });
  dash.draw('eu-fx-next', (tb) => {
    tb.replaceChildren(); const c = (strat().calendar || []).filter((x) => /USD|EUR|Gold/.test(x.desc) && x.date >= today); if (!c.length) { empty(tb, 4, 'No FX or gold sales in the current 3-month calendar.'); return; }
    c.forEach((x) => { const tr = tb.insertRow(); cell(tr, dL(x.date), 'hi'); cell(tr, x.desc, 'yl'); cell(tr, tenor(x.days), 'r'); cell(tr, x.method, 'mu'); });
  });
  // redemption profile of FX debt by year
  dash.draw('eu-wall', (host) => {
    const eu = eurusd(), y0 = +today.slice(0, 4), Y = d3.range(y0, y0 + 16), E = {}, F = {};
    (ST().ebonds || []).forEach((b) => { const y = +String(b.mat).slice(0, 4); const v = b.ccy === 'USD' ? b.amt : b.ccy === 'EUR' ? b.amt * eu : b.usd; if (String(b.mat) > today) E[y] = (E[y] || 0) + v / 1e3; });
    fxIss().filter((x) => x.mat > today && x.ccy !== 'XAU').forEach((x) => { const y = +x.mat.slice(0, 4); F[y] = (F[y] || 0) + (x.ccy === 'EUR' ? x.amt * eu : x.amt) / 1e9; });
    gbars(host, Y.map((y) => ({ k: String(y), label: String(y) })), [{ name: 'Eurobond principal, USD bn', color: '#ffa028', values: Y.map((y) => E[y] || 0) }, { name: 'Domestic FX bonds & lease certificates, USD bn', color: '#3cc8f0', values: Y.map((y) => F[y] || 0) }],
      { stack: true, height: 210, yFmt: (v) => N(v, 0), tipFmt: (v) => 'USD ' + N(v, 2) + ' bn', label: 'FX debt redemptions' });
  });
  // debt stock by currency
  dash.draw('eu-ccy', (host) => {
    const r = ((ST().ccy || {}).rows || []).filter((x) => isN(x[3]) && isN(x[4])); const D = (ym) => new Date(ym + '-15T00:00:00Z');
    TT.chart(host, [{ name: 'TRY-denominated, TRY tn', color: '#ffa028', width: 2, values: r.map((x) => ({ x: D(x[0]), y: x[3] / 1e3 })) }, { name: 'FX-denominated, TRY tn', color: '#3cc8f0', width: 2, values: r.map((x) => ({ x: D(x[0]), y: x[4] / 1e3 })) },
      { name: 'of which domestic FX (FX DİBS, gold)', color: '#2ee66b', width: 1.2, dash: true, values: r.filter((x) => isN(x[2])).map((x) => ({ x: D(x[0]), y: (x[4] - x[2]) / 1e3 })) }], { height: 210, yFmt: (v) => N(v, 1), tipFmt: (v) => 'TRY ' + N(v, 2) + ' tn' });
  });
  dash.draw('eu-ccy-sh', (host) => {
    const r = ((ST().ccy || {}).rows || []).filter((x) => isN(x[4]) && isN(x[5])); const D = (ym) => new Date(ym + '-15T00:00:00Z');
    TT.chart(host, [{ name: 'FX-denominated share of central government debt, %', color: '#ff6b6b', width: 2, values: r.map((x) => ({ x: D(x[0]), y: x[4] / x[5] * 100 })) }], { height: 140, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });
})();
