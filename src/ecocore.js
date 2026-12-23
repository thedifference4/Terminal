// Economics › INFL 7–11 and GDP 4–6: underlying inflation (TÜİK s.a., median, trimmed mean, diffusion), special CPI aggregates,
// producer prices by main industrial group, non-agricultural GDP, domestic demand and contributions. Data: data/eco_core.txt,
// computed on GitHub Actions by scripts/ecocore.py from makro/tuik and makro/data.
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''], minus: '−' });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const D = (s) => TT.parseD(s);
  const mo = (d) => d ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+String(d).slice(5, 7) - 1] + ' ' + String(d).slice(0, 4) : '';
  dash.loader('eco_core', { description: '', fn: (r) => { try { return [JSON.parse(r && r.answer != null ? r.answer : r)]; } catch (e) { return []; } } });
  const get = (k) => { const d = dash.data('eco_core'); const o = d.status === 'ok' && d.data && d.data[0]; return o && o[k] ? o[k] : null; };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const tone = (el, v, good) => { if (!isN(v) || !good) return; el.classList.toggle('up', v * good > 0.004); el.classList.toggle('dn', v * good < -0.004); };
  const head = (tb, cols) => { const h = tb.closest('table').querySelector('thead tr'); if (!h) return; h.replaceChildren(); cols.forEach((t, i) => { const th = document.createElement('th'); th.textContent = t; if (i) th.className = 'r'; h.appendChild(th); }); };
  const lines = (name, src, specs, o) => dash.draw(name, (el) => {
    const c = get(src); if (!c) return; const s = o && o.since ? c.rows.filter((r) => String(r.date || r.q || '') >= o.since) : c.rows;
    TT.chart(el, specs.map(([lbl, k, color, w, dsh]) => ({ name: lbl, color, width: w || 1.8, dash: dsh, values: s.filter((r) => isN(r[k])).map((r) => ({ x: D(r.date || qd(r.q)), y: r[k] })) })).filter((x) => x.values.length),
      Object.assign({ height: 230, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, o || {}));
  });
  const qd = (q) => q ? q.slice(0, 4) + '-' + String((+q.slice(-1)) * 3 - 2).padStart(2, '0') + '-01' : null;

  // ---------- INFL 7: underlying trend ----------
  dash.draw('ic-trend', (el) => {
    const c = get('cpi'); if (!c) return; const s = c.rows.filter((r) => r.date >= '2024-01-01');
    const f = (k, n, col, w, dsh) => ({ name: n, color: col, width: w, dash: dsh, values: s.filter((r) => isN(r[k])).map((r) => ({ x: D(r.date), y: r[k] })) });
    TT.chart(el, [f('cpi_3m', 'Headline CPI (TÜİK s.a.)', '#ffd23c', 1.4, true), f('b_3m', 'Core B (TÜİK s.a.)', '#ffa028', 2), f('c_3m', 'Core C (TÜİK s.a.)', '#ff9a5c', 1.4, true),
      f('med_3m', 'Median', '#3cc8f0', 2), f('trim_3m', 'Trimmed mean (15%)', '#2ee66b', 2)], { height: 250, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' });
  });
  dash.draw('ic-trend-n', (el) => {
    const c = get('cpi'); const r = c && c.rows[c.rows.length - 1]; if (!r) { el.textContent = '—'; return; }
    el.textContent = mo(r.date) + ' · 3-month annualised: median ' + N(r.med_3m, 1) + '%, trimmed mean ' + N(r.trim_3m, 1) + '%, core B ' + N(r.b_3m, 1) + '%, core C ' + N(r.c_3m, 1) + '%, headline ' + N(r.cpi_3m, 1) + '%';
  });

  // ---------- INFL 8: monthly s.a. table ----------
  dash.draw('ic-sa', (tb) => {
    tb.replaceChildren(); const c = get('cpi'); if (!c) return; const s = c.rows.slice(-7);
    head(tb, ['m/m %, seasonally adjusted'].concat(s.map((r) => mo(r.date))));
    [['Headline CPI · TÜİK', 'cpi_sa'], ['Core B · TÜİK', 'b_sa'], ['Core C · TÜİK', 'c_sa'], ['Services · TÜİK', 'svc_sa'], ['Core goods · TÜİK', 'goods_sa'],
      ['Median', 'median'], ['Trimmed mean (15%)', 'trim'], ['Diffusion: rising − falling, % of basket', 'diff', 1], ['Diffusion, services', 'diff_svc', 1]].forEach(([n, k, d1]) => {
      const tr = tb.insertRow(); cell(tr, n, 'hi');
      s.forEach((r, i) => { const td = cell(tr, isN(r[k]) ? N(r[k], d1 ? 0 : 2) : '—', 'r' + (i === s.length - 1 ? ' yl' : '')); });
    });
  });
  // ---------- INFL 9: diffusion ----------
  dash.draw('ic-diff', (el) => { const c = get('cpi'); if (!c) return; const s = c.rows.filter((r) => r.date >= '2020-01-01'); TT.chart(el, [['All items', 'diff', '#ffd23c', 2], ['Services', 'diff_svc', '#c86bff', 1.6]].map(([n, k, col, w]) => ({ name: n, color: col, width: w, values: s.filter((r) => isN(r[k])).map((r) => ({ x: D(r.date), y: r[k] })) })), { height: 200, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' pts', refs: [{ y: 0, label: '0' }] }); });

  // ---------- INFL 10: special aggregates ----------
  dash.draw('ic-groups', (tb) => {
    tb.replaceChildren(); const c = get('cpi'); if (!c) return;
    head(tb, ['Special CPI aggregates', 'm/m ' + mo(c.last), 'm/m ' + mo(c.prev), 's.a. ' + mo(c.last), 's.a. ' + mo(c.prev), 'y/y ' + mo(c.last), 'y/y ' + mo(c.prev), 'Δ pp', 'y/y ' + mo(c.yago)]);
    c.table.forEach((r) => {
      const tr = tb.insertRow(); const top = !/^·|^A ·|^D ·|^E ·|^F ·/.test(r.name);
      cell(tr, r.name, top ? 'hi' : 'mu');
      cell(tr, N(r.mom), 'r yl'); cell(tr, N(r.mom_prev), 'r'); cell(tr, N(r.sa), 'r yl'); cell(tr, N(r.sa_prev), 'r'); cell(tr, N(r.yoy), 'r yl'); cell(tr, N(r.yoy_prev), 'r');
      const ch = isN(r.yoy) && isN(r.yoy_prev) ? r.yoy - r.yoy_prev : null; const td = cell(tr, ch == null ? '—' : sgn(ch) + N(Math.abs(ch)), 'r'); tone(td, ch, -1);
      cell(tr, N(r.yoy_yago), 'r mu');
    });
  });

  // ---------- INFL 11: producer prices ----------
  dash.draw('ic-ppi', (tb) => {
    tb.replaceChildren(); const p = get('ppi'); if (!p) return;
    head(tb, ['Domestic PPI', 'm/m ' + mo(p.last), 'previous', 'y/y', 'previous', 'Δ pp', 'a year ago']);
    p.table.forEach((r, i) => {
      const tr = tb.insertRow(); cell(tr, (i ? '· ' : '') + r.name, i ? '' : 'hi');
      cell(tr, N(r.mom), 'r yl'); cell(tr, N(r.mom_prev), 'r'); cell(tr, N(r.yoy), 'r yl'); cell(tr, N(r.yoy_prev), 'r');
      const ch = isN(r.yoy) && isN(r.yoy_prev) ? r.yoy - r.yoy_prev : null; const td = cell(tr, ch == null ? '—' : sgn(ch) + N(Math.abs(ch)), 'r'); tone(td, ch, -1);
      cell(tr, N(r.yoy_yago), 'r mu');
    });
    const last = p.rows[p.rows.length - 1];
    if (last) { const tr = tb.insertRow(); cell(tr, '12-month average D-PPI (reference for administered prices and tax indexation)', 'am'); const td = cell(tr, N(last.mma) + '%', 'r yl'); td.colSpan = 6; }
  });
  lines('ic-ppi-ch', 'ppi', [['Domestic PPI', 'yoy', '#ffd23c', 2.2], ['12-month average', 'mma', '#ffd23c', 1.2, true], ['Intermediate', 'Intermediate goods', '#3cc8f0', 1.4], ['Energy', 'Energy', '#ff6b6b', 1.4],
    ['Durable consumer', 'Durable consumer goods', '#2ee66b', 1.4], ['Non-durable consumer', 'Non-durable consumer goods', '#c86bff', 1.4], ['Capital goods', 'Capital goods', '#ff9a5c', 1.4]], { height: 220, since: String(new Date().getUTCFullYear() - 4) }); // last four-plus years: the 2022 energy spike (400%) flattened everything else

  // ---------- GDP 4: non-agricultural GDP ----------
  dash.draw('gc-nonagri', (el) => {
    const g = get('gdp'); if (!g) return; const s = g.rows.filter((r) => r.q >= '2022');
    const f = (k, n, col, w, dsh) => ({ name: n, color: col, width: w, dash: dsh, values: s.filter((r) => isN(r[k])).map((r) => ({ x: D(qd(r.q)), y: r[k] })) });
    TT.chart(el, [f('gdp_yy', 'GDP', '#ffd23c', 2.2), f('nonagri_yy', 'GDP excluding agriculture', '#3cc8f0', 2), f('fdd_yy', 'Final domestic demand', '#c86bff', 1.6), f('core_svc_yy', 'Core services (trade, transport, hospitality)', '#2ee66b', 1.4, true)],
      { height: 230, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '0' }] });
  });

  // ---------- GDP 5: contributions (stacked) ----------
  dash.draw('gc-contrib', (el) => {
    const g = get('gdp'); if (!g) return; const s = g.rows.filter((r) => r.q >= '2023' && isN(r.cons_c));
    d3.select(el).selectAll('*').remove(); if (!s.length) return;
    const K = [['cons_c', 'Private consumption', '#3cc8f0'], ['gov_c', 'Government consumption', '#7fd4ff'], ['inv_c', 'Investment', '#2ee66b'], ['stock_c', 'Inventories & discrepancy', '#ffa028'], ['nx_c', 'Net exports', '#c86bff']];
    const lg = d3.select(el).append('div').attr('class', 'tt-legend'); K.forEach(([, n, c]) => lg.append('span').style('--sw', c).text(n)); lg.append('span').style('--sw', '#ffd23c').text('GDP y/y');
    const W = Math.max(260, el.clientWidth), H = 250, m = { t: 6, r: 14, b: 22, l: 40 };
    const stacks = s.map((r) => { let p = 0, n = 0; return { q: r.q, gdp: r.gdp_yy, parts: K.map(([k, , c]) => { const v = r[k] || 0; const y0 = v >= 0 ? p : n; if (v >= 0) p += v; else n += v; return { k, c, v, y0, y1: y0 + v }; }), lo: 0, hi: 0 }; });
    stacks.forEach((b) => { b.lo = Math.min(0, ...b.parts.map((x) => Math.min(x.y0, x.y1)), b.gdp || 0); b.hi = Math.max(0, ...b.parts.map((x) => Math.max(x.y0, x.y1)), b.gdp || 0); });
    const x = d3.scaleBand().domain(s.map((r) => r.q)).range([m.l, W - m.r]).padding(0.22);
    const y = d3.scaleLinear().domain([d3.min(stacks, (b) => b.lo), d3.max(stacks, (b) => b.hi)]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Contributions to GDP growth');
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => N(v, 0)).tickSizeOuter(0));
    const every = Math.max(1, Math.ceil(s.length / Math.max(2, Math.floor((W - m.l - m.r) / 52))));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(x.domain().filter((q, i, a) => (a.length - 1 - i) % every === 0)).tickFormat((q) => q.replace(' Q', 'Q').slice(2)).tickSizeOuter(0));
    const tip = d3.select(el).append('div').attr('class', 'tt-tip').style('display', 'none');
    const gb = svg.append('g').selectAll('g').data(stacks).join('g');
    gb.selectAll('rect').data((b) => b.parts.map((p) => Object.assign({ q: b.q }, p))).join('rect').attr('x', (d) => x(d.q)).attr('width', x.bandwidth())
      .attr('y', (d) => y(Math.max(d.y0, d.y1))).attr('height', (d) => Math.abs(y(d.y0) - y(d.y1))).style('fill', (d) => d.c);
    svg.append('g').selectAll('circle').data(stacks.filter((b) => isN(b.gdp))).join('circle').attr('cx', (b) => x(b.q) + x.bandwidth() / 2).attr('cy', (b) => y(b.gdp)).attr('r', 3.2).style('fill', '#ffd23c').style('stroke', '#000');
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', '#666');
    gb.append('rect').attr('x', (b) => x(b.q)).attr('width', x.bandwidth()).attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
      .on('pointerenter', (ev, b) => { tip.selectAll('*').remove(); tip.append('div').attr('class', 'tt-tip-d').text(b.q + ' · GDP ' + N(b.gdp, 1) + '%'); b.parts.forEach((p) => tip.append('div').text(K.find((k) => k[0] === p.k)[1] + ': ' + sgn(p.v) + N(Math.abs(p.v), 1) + ' pp')); tip.style('display', null).style('top', '20px').style('left', Math.min(x(b.q) + 12, W - 200) + 'px'); })
      .on('pointerleave', () => tip.style('display', 'none'));
  });

  // ---------- GDP 6: table ----------
  dash.draw('gc-table', (tb) => {
    tb.replaceChildren(); const g = get('gdp'); if (!g) return; const s = g.rows.slice(-6);
    head(tb, ['% / pp'].concat(s.map((r) => r.q)));
    const grp = (t) => { const tr = tb.insertRow(); const td = cell(tr, t.toUpperCase(), 'am'); td.colSpan = s.length + 1; td.style.fontSize = '10px'; td.style.paddingTop = '6px'; };
    const row = (n, k, pp) => { const tr = tb.insertRow(); cell(tr, n, 'hi'); s.forEach((r, i) => { const td = cell(tr, isN(r[k]) ? (pp ? sgn(r[k]) + N(Math.abs(r[k]), 1) : N(r[k], 1)) : '—', 'r' + (i === s.length - 1 ? ' yl' : '')); if (pp || /_qq$/.test(k)) tone(td, r[k], 1); }); };
    grp('Production side');
    row('GDP, y/y', 'gdp_yy'); row('GDP, q/q s.a.', 'gdp_qq'); row('Agriculture, y/y', 'agri_yy'); row('Agriculture, contribution to y/y (pp)', 'agri_c', true);
    row('GDP excluding agriculture, y/y', 'nonagri_yy'); row('GDP excluding agriculture, q/q s.a.', 'nonagri_qq'); row('Core services, y/y', 'core_svc_yy'); row('Core services, q/q s.a.', 'core_svc_qq');
    grp('Expenditure side');
    row('Final domestic demand, y/y', 'fdd_yy'); row('Final domestic demand, q/q s.a.', 'fdd_qq'); row('Domestic demand (incl. inventories), y/y', 'dd_yy');
    grp('Contributions to y/y growth (pp)');
    row('Private consumption', 'cons_c', true); row('Government consumption', 'gov_c', true); row('Investment', 'inv_c', true); row('Inventories & statistical discrepancy', 'stock_c', true);
    row('Domestic demand', 'dd_c', true); row('Net exports', 'nx_c', true);
  });

  // ---------- INFL 13: scenarios. Inputs: cpi.scen of data/eco_core.txt ----------
  // m/m = seasonally adjusted trend + the month's seasonal factor + any one-off; y/y is chained from the last published y/y
  // forecast for the running year, interim targets after it: data/cbrt_targets.txt (scripts/cbrtrep.py reads every new Inflation Report)
  const CBRT = (() => { let t = null; try { t = JSON.parse((window.TT_RAW || {}).cbrt_targets || 'null'); } catch (e) { t = null; } if (!t || !t.target) return { asof: '12 Nov 2026', ye: { 2026: 29.5, 2027: 21, 2028: 13.5 } }; const y = {}; Object.entries(Object.assign({}, t.target, t.fc)).forEach(([k, v]) => { y[k] = v; }); return { asof: TT.dt(t.date), ye: y }; })();
  const sc = { a: null, b: null, k: 0, m: null };
  const scBase = () => { const c = get('cpi'), b = c && c.scen; if (!b || !b.mom || b.mom.length < 13) return null;
    const y0 = +b.last.slice(0, 4), m0 = +b.last.slice(5, 7), H = 24 - m0; // to December of next year
    const months = []; for (let h = 1; h <= H; h++) { const t = m0 - 1 + h; months.push(y0 + Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0') + '-01'); }
    return { b, y0, m0, H, months }; };
  const scPath = (B, tr) => { const past = B.b.mom.slice(-12).map((x) => x[1]); let y = 1 + B.b.yoy / 100;
    return B.months.map((d, i) => { const m = tr(i, d) + B.b.seas[+d.slice(5, 7) - 1]; past.push(m); y *= (1 + m / 100) / (1 + past[i] / 100); return { date: d, m, y: (y - 1) * 100 }; }); };
  const solve = (f, goal) => { let lo = -2, hi = 12; for (let i = 0; i < 50; i++) { const x = (lo + hi) / 2; if (f(x) < goal) lo = x; else hi = x; } return (lo + hi) / 2; };
  const survey = (B) => { const r = dash.data('pka'); const p = (r.status === 'ok' && Array.isArray(r.data) ? r.data : []).filter((x) => isN(x.tufe_12a) && isN(x.tufe_ys)).sort((a, b) => (a.tarih < b.tarih ? -1 : 1)).pop(); if (!p) return null;
    const sm = String(p.tarih).slice(0, 7), sy = +sm.slice(0, 4); const ye = B.months.findIndex((d) => d.slice(0, 7) === sy + '-12'), ah = B.months.findIndex((d) => d.slice(0, 7) === (sy + 1) + sm.slice(4)); if (ah < 0) return null;
    const x1 = ye >= 0 ? solve((x) => scPath(B, () => x)[ye].y, p.tufe_ys) : null;
    const x2 = ah > ye ? solve((x) => scPath(B, (i) => (i <= ye ? x1 : x))[ah].y, p.tufe_12a) : x1;
    return { path: scPath(B, (i) => (i <= ye ? x1 : x2)), trend: x2, asof: sm }; };
  window.TTcpiPath = () => { const B = scBase(), s = B && survey(B); return s ? s.path : null; };
  const mine = (B) => { if (sc.a == null) { sc.a = Math.round(B.b.trend * 20) / 20; sc.b = 1.25; } if (!B.months.includes(sc.m)) sc.m = B.months.find((d) => d.slice(5, 7) === '01') || B.months[0];
    return scPath(B, (i, d) => sc.a + (sc.b - sc.a) * Math.min(1, i / 11) + (d === sc.m ? sc.k : 0)); };
  const scAll = () => { const B = scBase(); if (!B) return null; return { B, S: [['Current trend continues', '#ffa028', scPath(B, () => B.b.trend)], ['Survey-consistent', '#3cc8f0', (survey(B) || {}).path], ['Your scenario', '#2ee66b', mine(B)]].filter((x) => x[2]) }; };
  const scDraw = () => ['is-ch', 'is-tbl', 'is-need', 'is-sum'].forEach((n) => window.TTredraw(n));
  dash.draw('is-ctl', (el) => { const B = scBase(); if (!B) { el.replaceChildren(); return; } mine(B); if (el.dataset.last === B.b.last && el.childElementCount) return; el.dataset.last = B.b.last; el.replaceChildren();
    const rng = (txt, k, mn, mx, st, f) => { const l = document.createElement('label'), b = document.createElement('b'), i = document.createElement('input'); Object.assign(i, { type: 'range', min: mn, max: mx, step: st }); i.value = sc[k]; const lab = () => { b.textContent = ' ' + f(sc[k]); }; lab(); i.oninput = () => { sc[k] = +i.value; lab(); scDraw(); }; l.append(txt, b, i); el.appendChild(l); };
    rng('Monthly trend now', 'a', 0, 4, 0.05, (v) => N(v, 2) + '%'); rng('Monthly trend in a year', 'b', 0, 4, 0.05, (v) => N(v, 2) + '%'); rng('One-off price shock', 'k', -1, 5, 0.25, (v) => sgn(v) + N(Math.abs(v), 2) + ' pp');
    const l = document.createElement('label'), se = document.createElement('select'); B.months.forEach((d) => { const o = document.createElement('option'); o.value = d; o.textContent = mo(d); o.selected = d === sc.m; se.appendChild(o); }); se.onchange = () => { sc.m = se.value; scDraw(); }; l.append('Month of the shock', se); el.appendChild(l); });
  dash.draw('is-ch', (el) => { const A = scAll(); if (!A) return; const c = get('cpi'), h = dash.data('e_cpi'), past = (h.status === 'ok' ? h.data : []).filter((r) => isN(r.headline)).slice(-13), j = { x: D(A.B.b.last), y: A.B.b.yoy }; if (!c) return;
    TT.chart(el, [{ name: 'Annual CPI inflation, published', color: '#e8e8e8', width: 2.2, values: past.map((r) => ({ x: D(r.date), y: r.headline })) }].concat(A.S.map(([n, col, p], i) => ({ name: n, color: col, width: i === 2 ? 2.4 : 1.8, dash: i < 2, values: [j].concat(p.map((r) => ({ x: D(r.date), y: r.y }))) }))),
      { height: 260, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }); });
  dash.draw('is-tbl', (tb) => { const A = scAll(); tb.replaceChildren(); if (!A) return; A.B.months.forEach((d, i) => { const tr = tb.insertRow(); cell(tr, mo(d), 'hi'); for (let k = 0; k < 3; k++) { const p = A.S[k] && A.S[k][2][i]; cell(tr, p ? N(p.m, 2) : '—', 'r mu'); cell(tr, p ? N(p.y, 1) + '%' : '—', k === 2 ? 'r yl' : 'r'); } }); });
  dash.draw('is-need', (tb) => { const A = scAll(); tb.replaceChildren(); if (!A) return; const B = A.B, n = B.H - 1, y1 = B.y0 + 1, tgt = CBRT.ye[y1];
    Array.from(new Set([15, 20, 25, 30].concat(tgt || []))).sort((a, b) => a - b).forEach((g) => { const x = solve((v) => scPath(B, () => v)[n].y, g), p = scPath(B, () => x).slice(-12), avg = (Math.pow(p.reduce((q, r) => q * (1 + r.m / 100), 1), 1 / 12) - 1) * 100;
      const tr = tb.insertRow(); cell(tr, N(g, g % 1 ? 1 : 0) + '%' + (g === tgt ? ' · CBRT interim target' : ''), g === tgt ? 'yl' : 'hi'); cell(tr, N(avg, 2) + '%', 'r'); const d = x - B.b.trend; tone(cell(tr, sgn(d) + N(Math.abs(d), 2) + ' pp', 'r'), d, 1); }); });
  dash.draw('is-sum', (el) => { const A = scAll(); if (!A) { el.textContent = '—'; return; } const B = A.B, ye = B.months.findIndex((d) => d.slice(5, 7) === '12'), t = A.S[0][2], m = A.S[A.S.length - 1][2], e = m.length - 1, ms = B.b.miss || {};
    const old = Date.now() - Date.parse(CBRT.asof + ' UTC') > 95 * 864e5; // four reports a year: February, May, August, November
    el.textContent = (old ? 'Note: the CBRT targets used here are from the Inflation Report of ' + CBRT.asof + ' and a newer report should be out. ' : '') + 'Your scenario ends ' + B.months[ye].slice(0, 4) + ' at ' + N(m[ye].y, 1) + '%' + (e > ye ? ' and ' + B.months[e].slice(0, 4) + ' at ' + N(m[e].y, 1) + '%' : '') + '; if the last three months’ pace (' + N(B.b.trend, 2) + '% a month, seasonally adjusted) simply continued, ' + N(t[e].y, 1) + '%.'
      + (ms[12] ? ' Treat these as arithmetic, not forecasts: over the last three years, assuming the current pace would continue missed by ' + N((ms[3] || [])[0], 1) + ' points three months ahead and ' + N(ms[12][0], 1) + ' points a year ahead, on average.' : ''); });
  document.addEventListener('tt-data', () => { const e = document.querySelector('[data-draw="is-ctl"]'); if (e) delete e.dataset.last; });
})();
