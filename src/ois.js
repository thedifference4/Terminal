// TLREF OIS & MPC pricing (Money Markets › PPK / TLC).
// Market-implied policy path: piecewise-constant overnight rate between MPC meetings, fitted by least squares to
// T-bill discount factors (exact, high weight) and, beyond the last bill, to the fitted government bond curve.
// Everything is compared on the same basis: overnight rates are daily-compounded (like TLREF); policy-rate
// equivalents are 1-week simple (like the CBRT funding rate).
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const R2 = (v) => isN(v) ? Math.round(v * 100) / 100 : null;
  const DAY = 864e5;
  const T = (s) => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z');
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  // CBRT MPC dates: official to Jun 2027 (TCMB calendar); later dates assumed from the usual 8-meeting pattern
  const MPC = [['2026-07-23', 1], ['2026-09-10', 1], ['2026-10-22', 1], ['2026-12-10', 1], ['2027-01-21', 1], ['2027-03-18', 1], ['2027-04-22', 1], ['2027-06-10', 1], ['2027-07-22', 0], ['2027-09-09', 0], ['2027-10-21', 0], ['2027-12-09', 0], ['2028-01-20', 0], ['2028-03-16', 0], ['2028-04-20', 0], ['2028-06-08', 0], ['2028-07-20', 0], ['2028-09-07', 0], ['2028-10-19', 0], ['2028-12-07', 0]];
  const H_DAYS = 745;
  // rate conversions (rates in %, c = continuously compounded decimal)
  const onToC = (on) => 365 * Math.log(1 + on / 36500);
  const cToOn = (c) => (Math.exp(c / 365) - 1) * 36500;
  const wkToOn = (w) => 365 * (Math.pow(1 + w * 7 / 36500, 1 / 7) - 1) * 100;
  const onToWk = (on) => (Math.pow(1 + on / 36500, 7) - 1) * 36500 / 7;
  const effToOn = (y) => 365 * (Math.pow(1 + y / 100, 1 / 365) - 1) * 100;
  window.OISconv = { wkToOn, onToWk, effToOn };
  ['bills_hist', 'rates_hist'].forEach((id) => dash.loader(id, { description: '', fn: window.TTparse.md() }));
  const mergeBills = (h, b) => { const m = {}; (h || []).concat(b || []).forEach((r) => { if (!r || !r.tarih) return; m[r.tarih] = Object.assign(m[r.tarih] || { tarih: r.tarih }, ...Object.keys(r).filter((k) => /^TRB/.test(k) && isN(r[k])).map((k) => ({ [k]: r[k] }))); }); return Object.values(m).sort((a, b2) => a.tarih < b2.tarih ? -1 : 1); };
  const mergeRates = (h, r) => { const m = {}; (h || []).forEach((x) => { if (isN(x.APIFON4)) m[x.tarih] = { tarih: x.tarih, tlref: isN(x.BISTTLREF_ORAN) ? x.BISTTLREF_ORAN : null, aofm: x.APIFON4 }; }); (r || []).forEach((x) => { if (isN(x.aofm)) m[x.tarih] = { tarih: x.tarih, tlref: isN(x.tlref) ? x.tlref : null, aofm: x.aofm }; }); return Object.values(m).sort((a, b) => a.tarih < b.tarih ? -1 : 1); };

  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]]; if (Math.abs(M[c][c]) < 1e-14) return null;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  // Bootstrap the path. obs: [{d: days, ldf: ln DF, w}], stubOn: expected O/N until the first meeting (daily comp %)
  function bootstrap(t0, obs, stubOn) {
    const meets = MPC.map(([d, off]) => ({ date: d, off, d: Math.round((T(d) - t0) / DAY) })).filter((m) => m.d > 0 && m.d < H_DAYS);
    if (!meets.length || !obs.length) return null;
    const b = meets.map((m) => m.d).concat([H_DAYS]), K = meets.length, sc = onToC(stubOn);
    const ov = (d, k) => Math.max(0, Math.min(d, b[k + 1]) - b[k]) / 365; // years of period k inside [0, d]
    const A = Array.from({ length: K }, () => Array(K).fill(0)), y = Array(K).fill(0);
    obs.forEach((o) => {
      const a = meets.map((_, k) => ov(o.d, k)); const rhs = -o.ldf - sc * Math.min(o.d, b[0]) / 365; const w2 = o.w * o.w;
      for (let i = 0; i < K; i++) { y[i] += w2 * a[i] * rhs; for (let j = 0; j < K; j++) A[i][j] += w2 * a[i] * a[j]; }
    });
    const lam = 0.06; // smoothness between consecutive meetings
    for (let k = 1; k < K; k++) { A[k][k] += lam; A[k - 1][k - 1] += lam; A[k][k - 1] -= lam; A[k - 1][k] -= lam; }
    const lam0 = 0.06; A[0][0] += lam0; y[0] += lam0 * sc; // tie the first period loosely to the stub
    const f = solve(A, y); if (!f) return null;
    const fit = obs.map((o) => { const c = sc * Math.min(o.d, b[0]) / 365 + meets.reduce((s, _, k) => s + f[k] * ov(o.d, k), 0); return { d: o.d, w: o.w, mkt: R2(cToOn(-o.ldf / o.d * 365)), model: R2(cToOn(c / o.d * 365)) }; });
    return { meets: meets.map((m, k) => Object.assign({}, m, { on: cToOn(f[k]) })), fit, stubOn };
  }

  const billObs = (row, t0) => row ? Object.keys(row).filter((k) => /^TRB\d{6}/.test(k) && isN(row[k])).map((k) => { const d = Math.round((FI.mat(k) - t0) / DAY); return { kod: k, d, ldf: Math.log(row[k] / 100), w: 12, price: row[k] }; }).filter((o) => o.d >= 7) : [];
  const curveObs = (grid, minD) => (grid || []).filter((g) => g.tenor * 365 > minD + 25 && g.tenor * 365 <= H_DAYS).map((g) => ({ d: Math.round(g.tenor * 365), ldf: -g.tenor * Math.log(1 + g.yield / 100), w: 1, src: 'curve' }));
  const sortRows = (rs) => (rs || []).slice().sort((a, b) => a.tarih < b.tarih ? -1 : 1);
  const asOfRow = (rs, d, keyTest) => { const r = sortRows(rs).filter((x) => x.tarih <= d && keyTest(x)); return r[r.length - 1] || null; };

  dash.calc('ois_path', { inputs: ['bills', 'fi_curves', 'rates', 'pka', 'ois_hist', 'polrates1'], title: 'ois_path', fn: (bills, curves, rates, pka, hist, pol) => {
    const done = (hist || []).filter((r) => r.gap_bp != null); const lastDone = done.length ? T(done[done.length - 1].date) : 0;
    const recent = done.filter((r) => T(r.date) > lastDone - 182 * DAY); const gap = recent.length ? d3.median(recent, (r) => r.gap_bp) : null;
    const hasBill = (r) => Object.keys(r).some((k) => /^TRB/.test(k) && isN(r[k]));
    const rr = sortRows(rates).filter((r) => isN(r.tlref) && isN(r.aofm));
    const build = (label, curveName, gapBp) => {
      const g = (curves || []).filter((c) => c.curve === curveName); if (!g.length) return null;
      const date = g[0].date; const brow = asOfRow(bills, date, hasBill); if (!brow) return null;
      const t0 = T(brow.tarih);
      const rhist = rr.filter((r) => r.tarih <= date).slice(-20); if (!rhist.length) return null;
      const aofm = rhist[rhist.length - 1].aofm, aOn = wkToOn(aofm);
      const basis = d3.median(rhist, (r) => r.tlref - wkToOn(r.aofm)); // TLREF vs AWFC on an overnight basis
      // bill-richness adjustment: full up to 3 months, fading linearly to zero at one year (beyond that bonds carry term premium instead)
      const fade = (d) => d <= 91 ? 1 : Math.max(0, 1 - (d - 91) / 274);
      const adjObs = (o) => gapBp ? Object.assign({}, o, { ldf: o.ldf + gapBp * fade(o.d) / 1e4 * o.d / 365 }) : o;
      const bo = billObs(brow, t0).map(adjObs); const lastBill = d3.max(bo, (o) => o.d) || 0;
      const obs = bo.concat(curveObs(g, lastBill).map(adjObs));
      const res = bootstrap(t0, obs, aOn + basis); if (!res) return null;
      let prev = aofm;
      const meets = res.meets.map((m) => { const pol = onToWk(m.on - basis); const o = { date: m.date, official: !!m.off, days: m.d, on: R2(m.on), policy: R2(pol), chg_bp: Math.round((pol - prev) * 100), cum_bp: Math.round((pol - aofm) * 100), src: m.d <= lastBill ? 'bills' : 'bond curve' }; prev = pol; return o; });
      return { label, date: brow.tarih, t0, aofm, aofm_on: R2(aOn), basis_bp: Math.round(basis * 100), tlref: rhist[rhist.length - 1].tlref, stub_on: R2(aOn + basis), last_bill_days: lastBill, last_bill_date: iso(t0 + lastBill * DAY), meets, fit: res.fit, bills: bo };
    };
    // T-bills trade rich to the overnight rate (banks hold them for liquidity): over the last six months of completed windows
    // they priced the 3-month O/N |gap| below what TLREF then averaged. That bias is removed from every bill before fitting,
    // otherwise it shows up as phantom cuts at the next meetings. The unadjusted fit is kept as 'raw' for comparison.
    const adj = gap != null && gap < 0 ? gap : 0;
    const now = build('Today', 'Today', adj), ago = build('1M ago', '1M ago', adj), raw = build('Today', 'Today');
    const pr = sortRows((pol || []).map((r) => Object.assign({ tarih: r.tarih || r.date }, r))).filter((r) => isN(r.BISPOLFAIZ_TUR)).pop();
    const policy = pr ? pr.BISPOLFAIZ_TUR : null;
    const p = sortRows(pka).filter((r) => isN(r.ppk_ilk)).pop() || null;
    return [{ now, ago, raw, policy, adj_bp: Math.round(adj), survey: p, gap_bp: gap != null ? Math.round(gap) : null, gap_n: recent.length, gap_all: done.length ? Math.round(d3.median(done, (r) => r.gap_bp)) : null, gap_from: recent.length ? recent[0].date : null, gap_to: recent.length ? recent[recent.length - 1].date : null }];
  } });

  // Curve in overnight terms: bills, bonds, fitted curve and the path-implied average
  dash.calc('ois_curve', { inputs: ['egri', 'fi_bonds', 'fi_curves', 'ois_path'], title: 'ois_curve', fn: (egri, bonds, curves, path) => {
    const out = [];
    (egri || []).forEach((b) => out.push({ kind: 'Bill', code: b.kod, maturity: b.vade, days: b.gun, price: b.fiyat, simple: b.ois_esdegeri, on: b.ima_ortalama_on, fwd: b.ima_forward_on }));
    (bonds || []).filter((b) => b.type === 'Bond' && b.years <= 3.2).forEach((b) => out.push({ kind: 'Bond', code: b.isin, maturity: b.maturity, days: b.date ? Math.round((T(b.maturity) - T(b.date)) / DAY) : Math.round(b.years * 365), price: b.price, coupon: b.coupon, ytm: b.ytm, on: R2(effToOn(b.ytm)) }));
    (curves || []).filter((c) => c.curve === 'Today' && c.tenor <= 3).forEach((c) => out.push({ kind: 'Fitted', days: Math.round(c.tenor * 365), on: R2(effToOn(c.yield)) }));
    const P = path && path[0] && path[0].now;
    if (P) { // average O/N implied by the fitted step path, to show fit quality
      const b = P.meets.map((m) => m.days); const stub = P.stub_on;
      for (let d = 15; d <= Math.min(H_DAYS, 3 * 365); d += 15) {
        let c = onToC(stub) * Math.min(d, b[0]); P.meets.forEach((m, k) => { const e = k + 1 < b.length ? b[k + 1] : H_DAYS; c += onToC(m.on) * Math.max(0, Math.min(d, e) - m.days); });
        out.push({ kind: 'Path', days: d, on: R2(cToOn(c / d)) });
      }
    }
    return out.sort((a, b) => a.days - b.days);
  } });

  // 3-month constant-maturity bill-implied O/N, its track record against the TLREF that was actually realised
  dash.calc('ois_hist', { inputs: ['bills_hist', 'bills', 'rates_hist', 'rates'], title: 'ois_hist', fn: (bh, bills, rh, rates) => {
    const R = mergeRates(rh, rates); if (!R.length) return [];
    const lastT = T(R[R.length - 1].tarih);
    // daily carry-forward series of TLREF and AWFC (overnight equivalent) by calendar day
    const day = {}; let ti = 0, cur = null;
    for (let t = T(R[0].tarih); t <= lastT; t += DAY) { while (ti < R.length && T(R[ti].tarih) <= t) { const r = R[ti]; cur = { tl: isN(r.tlref) ? r.tlref : (cur ? cur.tl : null), aw: wkToOn(r.aofm) }; ti++; } day[t] = cur; }
    const N = 91;
    return mergeBills(bh, bills).map((row) => {
      const t0 = T(row.tarih); const o = billObs(row, t0).sort((a, b2) => a.d - b2.d); if (!o.length) return null;
      let ldf; const lo = o.filter((x) => x.d <= N).pop(), hi = o.find((x) => x.d >= N);
      if (lo && hi && hi.d !== lo.d) ldf = lo.ldf + (hi.ldf - lo.ldf) * (N - lo.d) / (hi.d - lo.d); else { const x = hi || lo; ldf = x.ldf / x.d * N; }
      const on = cToOn(-ldf / N * 365); const d0 = day[t0];
      let real = null; if (t0 + (N - 1) * DAY <= lastT) { let sum = 0, k = 0; for (let i = 0; i < N; i++) { const v = day[t0 + i * DAY]; if (v && isN(v.tl)) { sum += onToC(v.tl); k++; } } if (k > N * 0.9) real = cToOn(sum / k); }
      return { date: row.tarih, cm3: R2(on), tlref: d0 ? d0.tl : null, aofm_on: d0 ? R2(d0.aw) : null, spread_bp: d0 ? Math.round((on - d0.aw) * 100) : null, real3: R2(real), gap_bp: real != null ? Math.round((on - real) * 100) : null };
    }).filter(Boolean);
  } });
})();

(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || isNaN(v) ? '—' : L.format(',.' + (d == null ? 2 : d) + 'f')(v);
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '±';
  const BP = (v) => isN(v) ? sgn(v) + N(Math.abs(v), 0) : '—';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.004); el.classList.toggle('dn', isN(v) && v < -0.004); };
  const cell = (tr, text, cls) => { const td = tr.insertCell(); td.textContent = text; if (cls) td.className = cls; return td; };
  const P = () => (rows('ois_path')[0] || {});
  const D = (s) => new Date(String(s).slice(0, 10) + 'T00:00:00Z');
  const fmtD = d3.utcFormat('%d %b %y'), fmtDs = d3.utcFormat('%d %b');
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const at = (p, months) => { if (!p || !p.meets.length) return null; const t = p.t0 + months * 30.44 * 864e5; const m = p.meets.filter((x) => D(x.date) <= t).pop(); return m || null; };

  // KPIs and summary
  kv('ois-k-awfc-c', () => { const p = P().now; return p && { text: 'O/N equivalent ' + N(p.aofm_on) + '%' }; });
  kv('ois-k-gap', () => { const p = P(); return isN(p.gap_bp) && { text: BP(p.gap_bp) + ' bp', tone: p.gap_bp }; });
  kv('ois-k-gap-c', () => { const p = P(); return isN(p.gap_bp) && { text: '3M bills vs realised TLREF · 6M median · 1Y ' + BP(p.gap_all) }; });
  kv('ois-k-m1', () => { const p = P().now; const m = p && p.meets[0]; return m && { text: BP(m.chg_bp) + ' bp', tone: -m.chg_bp }; });
  kv('ois-k-m1-c', () => { const p = P(); const m = p.now && p.now.meets[0]; return m && { text: 'vs today’s funding rate · ' + fmtDs(D(m.date)) + ' MPC → ' + N(m.policy) + '%' + (isN(p.policy) ? ' (' + BP(Math.round((m.policy - p.policy) * 100)) + ' bp vs the ' + N(p.policy) + '% policy rate)' : '') + ' · ' + (() => { const q = polls().filter((z) => z.meeting === m.date); return q.length ? 'economists ' + N(q[0].median) + '% (' + q.map((z) => z.source).join(', ') + ')' : 'survey ' + (p.survey ? N(p.survey.ppk_ilk) + '%' : '—'); })() }; });
  kv('ois-k-6m', () => { const m = at(P().now, 6.5); return m && { text: BP(m.cum_bp) + ' bp', tone: -m.cum_bp }; });
  kv('ois-k-6m-c', () => { const m = at(P().now, 6.5); return m && { text: 'cumulative to ' + fmtD(D(m.date)) + ' · policy ' + N(m.policy) + '%' }; });
  kv('ois-k-12', () => { const m = at(P().now, 12); return m && { text: N(m.policy) + '%' }; });
  kv('ois-k-12-c', () => { const p = P(); const m = at(p.now, 12); return m && { text: 'market policy in 12M · survey ' + (p.survey ? N(p.survey.ppk_12a) + '%' : '—'), tone: p.survey ? p.survey.ppk_12a - m.policy : null }; });
  dash.draw('ois-sum', (el) => {
    const p = P(), n = p.now; el.replaceChildren(); if (!n) { el.textContent = 'Not enough market data to build the policy path.'; return; }
    const m1 = n.meets[0], m6 = at(n, 6.5), m12 = at(n, 12), s = p.survey;
    const k = document.createElement('span'); k.className = 'k'; k.textContent = 'SUMMARY'; el.appendChild(k);
    const add = (t, b) => { const e = document.createElement(b ? 'b' : 'span'); e.textContent = t; el.appendChild(e); };
    add('CBRT funding rate '); add(N(n.aofm) + '%', 1); add(' (TLREF ' + N(n.tlref) + '%), policy rate ' + (isN(p.policy) ? N(p.policy) + '%' : '—') + '. After removing the usual bill richness (' + Math.abs(p.adj_bp || 0) + ' bp), bills and bonds price the funding rate '); add(BP(m1.chg_bp) + ' bp', 1); add(' lower after the ' + fmtDs(D(m1.date)) + ' meeting, i.e. ' + N(m1.policy) + '% in 1-week repo terms' + (isN(p.policy) ? ' (' + BP(Math.round((m1.policy - p.policy) * 100)) + ' bp vs the policy rate)' : '') + '; part of this is the funding rate returning from the top of the corridor towards the policy rate');
    if (m6) { add(', '); add(BP(m6.cum_bp) + ' bp', 1); add(' in total by ' + fmtD(D(m6.date))); }
    if (m12) { add(' and a policy rate of '); add(N(m12.policy) + '%', 1); add(' in a year'); }
    const pq = polls().filter((z) => z.meeting === m1.date);
    if (pq.length) { add('. Economists polled before the meeting (' + pq.map((z) => z.source + ', ' + fmtDs(D(z.date)) + ', n=' + z.n).join('; ') + ') expect '); add(N(pq[0].median) + '%', 1); add(' (' + pq[0].detail + ')'); }
    add('. CBRT survey (' + (s ? d3.utcFormat('%B %Y')(D(s.tarih)) : '—') + '): '); add(s ? N(s.ppk_ilk) + '%' : '—', 1); add(' at the next meeting, '); add(s ? N(s.ppk_12a) + '%' : '—', 1); add(' in 12 months.');
  });

  dash.draw('ois-bias', (el) => {
    const p = P(), n = p.now; el.replaceChildren(); if (!n) return; const add = (t, b) => { const e = document.createElement(b ? 'b' : 'span'); e.textContent = t; el.appendChild(e); };
    if (p.raw && p.raw.meets[0]) { add('Unadjusted bills would imply '); add(BP(p.raw.meets[0].chg_bp) + ' bp', 1); add(', but over the past six months bills priced the 3-month overnight rate ' + Math.abs(p.gap_bp || 0) + ' bp below what TLREF then averaged; the yellow line in the chart removes that bias (fully up to 3 months, fading out by one year). Beyond ' + fmtD(new Date(n.t0 + n.last_bill_days * 864e5)) + ', the last bill, the path comes from bonds and includes term premium.'); }
  });

  // PPK 2: policy path chart. Last four months of what happened (TLREF, CBRT funding) next to the next twelve months the
  // market prices (step path between meetings), with survey and economist-poll markers. Raw bills / 1M ago are toggles.
  const PX = { raw: false, ago: false };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ppkx]'); if (!b) return; PX[b.dataset.ppkx] = !PX[b.dataset.ppkx]; b.setAttribute('aria-pressed', String(PX[b.dataset.ppkx])); dash.draw('ois-path'); });
  const polls = () => { try { const j = JSON.parse((window.TT_RAW || {}).ppk_poll || 'null'); return (j && j.polls) || []; } catch (e) { return []; } };
  window.OISpolls = polls;
  dash.draw('ois-path', (el) => {
    d3.select(el).selectAll('*').remove();
    const p = P(), n = p.now; if (!n) { el.innerHTML = '<div class="tt-empty">No data.</div>'; return; }
    const C = { tl: '#e8e8e8', aw: '#9a9a9a', path: '#ffd23c', pol: '#2ee66b', smp: '#3cc8f0', poll: '#ff8c3c', raw: '#b05a5a', ago: '#8a8a8a' };
    const t0 = n.t0, DAYMS = 864e5, back = 122, ahead = 372;
    const showM = n.meets.filter((mt) => mt.days <= ahead), endT = t0 + Math.max(ahead, (showM.length ? showM[showM.length - 1].days : 0) + 40) * DAYMS;
    const pl = polls().filter((q) => q.meeting >= new Date(t0).toISOString().slice(0, 10) && q.meeting <= new Date(endT).toISOString().slice(0, 10));
    const lg = d3.select(el).append('div').attr('class', 'tt-legend');
    [['TLREF (actual)', C.tl], ['CBRT funding rate, AWFC (actual)', C.aw], ['Market-implied, 1-week repo terms', C.path], ...(PX.raw ? [['Raw bills', C.raw, 1]] : []), ...(PX.ago ? [['1 month ago', C.ago, 1]] : []), ['Policy rate', C.pol, 1], ['CBRT survey (SMP)', C.smp], ...(pl.length ? [['Economist polls', C.poll]] : [])].forEach(([t, c, d]) => lg.append('span').attr('class', d ? 'dash' : null).style('--sw', c).text(t));
    const W = Math.max(320, el.clientWidth), H = 340 + (window.TT.fillOf ? TT.fillOf(el) : 0), m = { t: 16, r: 74, b: 26, l: 44 };
    const step = (q) => { if (!q) return []; const v = [{ x: new Date(q.t0), y: q.aofm }]; q.meets.filter((mt) => mt.days <= ahead).forEach((x) => v.push({ x: D(x.date), y: x.policy })); v.push({ x: new Date(endT), y: v[v.length - 1].y }); return v; };
    const clip = (v) => { if (!v.length) return v; const before = v.filter((q) => +q.x <= t0).pop(); return [{ x: new Date(t0), y: before ? before.y : v[0].y }].concat(v.filter((q) => +q.x > t0)); };
    const sv = step(n), sa = PX.ago && p.ago ? clip(step(p.ago)) : [], sr = PX.raw && p.raw ? clip(step(p.raw)) : [];
    // history: TLREF and AWFC, last four months
    const hm = new Map(); rows('rates_hist').concat(rows('rates')).forEach((r) => { if (!r || !r.tarih) return; const d = String(r.tarih).slice(0, 10), tl = isN(r.tlref) ? r.tlref : r.BISTTLREF_ORAN, aw = isN(r.aofm) ? r.aofm : r.APIFON4; const o = hm.get(d) || {}; if (isN(tl)) o.tl = tl; if (isN(aw)) o.aw = aw; hm.set(d, o); });
    const H0 = Array.from(hm, ([d, o]) => ({ x: D(d), ...o })).filter((v) => +v.x >= t0 - back * DAYMS && +v.x <= t0 + DAYMS).sort((a, b) => a.x - b.x);
    const real = H0.filter((v) => isN(v.tl)).map((v) => ({ x: v.x, y: v.tl })), awh = H0.filter((v) => isN(v.aw)).map((v) => ({ x: v.x, y: v.aw }));
    // survey markers (SMP): next meeting, year-end, 12 months
    const s = p.survey, sd = s ? D(s.tarih) : null;
    let smp = s ? [{ x: D(n.meets[0].date), y: s.ppk_ilk, lab: 'next' }, { x: new Date(Date.UTC(sd.getUTCFullYear(), 11, 31)), y: s.ppk_ys, lab: 'year-end' }, { x: new Date(Date.UTC(sd.getUTCFullYear() + 1, sd.getUTCMonth(), 15)), y: s.ppk_12a, lab: '12M' }].filter((v) => +v.x >= t0 && +v.x <= endT) : [];
    smp = smp.filter((v, i) => !(i > 0 && Math.abs(v.x - smp[i - 1].x) < 30 * DAYMS && Math.abs(v.y - smp[i - 1].y) < 0.05));
    const ys = sv.concat(sa, sr, real, awh, smp).map((v) => v.y).concat(pl.map((q) => q.median)).concat(isN(p.policy) ? [p.policy] : []);
    const y = d3.scaleLinear().domain([d3.min(ys) - 0.6, d3.max(ys) + 0.6]).nice().range([H - m.b, m.t]);
    const x = d3.scaleUtc().domain([new Date(t0 - back * DAYMS), new Date(endT)]).range([m.l, W - m.r]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Market-implied CBRT policy path');
    // shading: future; and the part beyond the last bill (bond curve, approximate)
    const xt = x(new Date(t0)), lb = n.t0 + n.last_bill_days * DAYMS, xb = Math.min(W - m.r, x(new Date(lb)));
    svg.append('rect').attr('x', xt).attr('y', m.t).attr('width', Math.max(0, W - m.r - xt)).attr('height', H - m.b - m.t).style('fill', '#ffd23c').style('opacity', 0.025);
    if (xb < W - m.r) svg.append('rect').attr('x', xb).attr('y', m.t).attr('width', W - m.r - xb).attr('height', H - m.b - m.t).style('fill', '#ffffff').style('opacity', 0.02);
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(7).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(7).tickFormat((v) => v + '%'));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(d3.utcMonth.every(2)).tickFormat(d3.utcFormat('%b %y')).tickSizeOuter(0));
    // meetings: tick marks at the top with dates (official solid, assumed dotted)
    showM.forEach((mt) => { const xx = x(D(mt.date)); svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', m.t).attr('y2', H - m.b).style('stroke', '#2a2a2a').style('stroke-dasharray', mt.official ? null : '2 3');
      svg.append('text').attr('x', xx).attr('y', m.t - 4).attr('text-anchor', 'middle').style('fill', mt.official ? '#7a7a7a' : '#4a4a4a').style('font-size', '9px').text(fmtDs(D(mt.date)) + (mt.official ? '' : '*')); });
    svg.append('line').attr('x1', xt).attr('x2', xt).attr('y1', m.t).attr('y2', H - m.b).style('stroke', '#e8e8e8').style('opacity', 0.35);
    svg.append('text').attr('x', xt - 4).attr('y', H - m.b - 5).attr('text-anchor', 'end').style('fill', '#7a7a7a').style('font-size', '10px').text('actual ◂');
    svg.append('text').attr('x', xt + 4).attr('y', H - m.b - 5).style('fill', '#7a7a7a').style('font-size', '10px').text('▸ priced');
    if (xb < W - m.r - 60) svg.append('text').attr('x', xb + 4).attr('y', H - m.b - 5).style('fill', '#5a5a5a').style('font-size', '10px').text('after ' + fmtDs(new Date(lb)) + ': bond curve, approximate');
    // right-hand labels for horizontal references
    const rlab = (v, t, c) => svg.append('text').attr('x', W - m.r + 4).attr('y', y(v) + 3).style('fill', c).style('font-size', '10px').text(t);
    if (isN(p.policy)) { svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(p.policy)).attr('y2', y(p.policy)).style('stroke', C.pol).style('stroke-dasharray', '6 4').style('opacity', 0.55); rlab(p.policy, 'policy ' + N(p.policy, 0), C.pol); }
    const line = d3.line().x((d) => x(d.x)).y((d) => y(d.y)).curve(d3.curveStepAfter);
    if (awh.length > 1) svg.append('path').datum(awh).attr('d', line).style('fill', 'none').style('stroke', C.aw).style('stroke-width', 1.3).style('stroke-dasharray', '4 2');
    if (real.length > 1) svg.append('path').datum(real).attr('d', d3.line().x((d) => x(d.x)).y((d) => y(d.y))).style('fill', 'none').style('stroke', C.tl).style('stroke-width', 1.5);
    // what changed the funding rate recently: start of the current AWFC level, if it sits well away from the policy rate
    if (awh.length > 5 && isN(p.policy)) { const la = awh[awh.length - 1].y, side = Math.sign(la - p.policy); let i = awh.length - 1; while (i > 0 && (awh[i - 1].y - p.policy) * side >= 1) i--; const st = awh[i];
      if (i > 0 && Math.abs(la - p.policy) >= 1) { const xx = x(st.x); svg.append('circle').attr('cx', xx).attr('cy', y(la)).attr('r', 3).style('fill', C.aw);
        svg.append('text').attr('x', xx - 6).attr('y', y(la) + 14).attr('text-anchor', 'end').style('fill', '#bdbdbd').style('font-size', '10px').text((la > p.policy ? 'above policy since ' : 'below policy since ') + fmtDs(st.x)); } }
    if (sr.length) svg.append('path').datum(sr).attr('d', line).style('fill', 'none').style('stroke', C.raw).style('stroke-width', 1.2).style('stroke-dasharray', '2 3');
    if (sa.length) svg.append('path').datum(sa).attr('d', line).style('fill', 'none').style('stroke', C.ago).style('stroke-width', 1.4).style('stroke-dasharray', '5 3');
    // market path: area to the policy line + step line; beyond the last bill drawn lighter
    const svIn = sv.filter((v) => +v.x <= lb + 1), svOut = sv.filter((v) => +v.x >= lb);
    if (svIn.length && svOut.length && +svIn[svIn.length - 1].x < lb) svIn.push({ x: new Date(lb), y: svIn[svIn.length - 1].y });
    if (svOut.length && +svOut[0].x > lb) svOut.unshift({ x: new Date(lb), y: svIn.length ? svIn[svIn.length - 1].y : svOut[0].y });
    if (isN(p.policy)) svg.append('path').datum(sv).attr('d', d3.area().x((d) => x(d.x)).y0(y(p.policy)).y1((d) => y(d.y)).curve(d3.curveStepAfter)).style('fill', C.path).style('opacity', 0.07);
    const pth = svg.append('path').datum(svIn).attr('d', line).style('fill', 'none').style('stroke', C.path).style('stroke-width', 2.6);
    if (svOut.length > 1) svg.append('path').datum(svOut).attr('d', line).style('fill', 'none').style('stroke', C.path).style('stroke-width', 2).style('opacity', 0.55).style('stroke-dasharray', '6 3');
    if (TT.anim && TT.motion()) { const len = pth.node().getTotalLength(); pth.style('stroke-dasharray', len + ' ' + len).style('stroke-dashoffset', len).transition().duration(1200).ease(d3.easeCubicOut).style('stroke-dashoffset', 0); }
    rlab(sv[sv.length - 1].y, 'path ' + N(sv[sv.length - 1].y, 1), C.path);
    // level labels at official meetings (rate, and the step below it)
    showM.filter((mt) => mt.official).forEach((mt, i) => { const xx = x(D(mt.date)), yy = y(mt.policy), nx = showM[showM.indexOf(mt) + 1], wpx = (nx ? x(D(nx.date)) : W - m.r) - xx; if (wpx < 34) return;
      svg.append('text').attr('x', xx + 4).attr('y', yy - 6).style('fill', C.path).style('font-size', '10px').text(N(mt.policy, 1));
      if (Math.abs(mt.chg_bp) >= 10) svg.append('text').attr('x', xx + 4).attr('y', yy + 13).style('fill', mt.chg_bp < 0 ? '#2ee66b' : '#ff6b6b').style('font-size', '9px').text(BP(mt.chg_bp)); });
    // survey (SMP) and polls: markers only, no lines between different questions
    const sg = svg.append('g').selectAll('g').data(smp).join('g').attr('transform', (d) => `translate(${x(d.x)},${y(d.y)})`);
    sg.append('circle').attr('r', 4.5).style('fill', '#000').style('stroke', C.smp).style('stroke-width', 2);
    sg.append('text').attr('x', 7).attr('y', (d) => isN(p.policy) && Math.abs(d.y - p.policy) < 0.4 ? 26 : 4).style('fill', C.smp).style('font-size', '10px').text((d) => 'SMP ' + d.lab + ' ' + N(d.y));
    pl.forEach((q, i) => { const xx = x(D(q.meeting)) + (i ? 0 : 0), yy = y(q.median); if (i && pl[i - 1].meeting === q.meeting) return; const k = pl.filter((z) => z.meeting === q.meeting);
      svg.append('path').attr('d', d3.symbol(d3.symbolDiamond, 70)()).attr('transform', `translate(${xx},${yy})`).style('fill', C.poll);
      svg.append('text').attr('x', xx + 8).attr('y', yy + 4).style('fill', C.poll).style('font-size', '10px').text(k.map((z) => z.source).join(', ') + ' ' + N(q.median) + ' (' + fmtDs(D(q.date)) + ')'); });
    // tooltip on meetings
    const tip = d3.select(el).append('div').attr('class', 'tt-tip').style('display', 'none');
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', '#ffa028').style('stroke-opacity', 0.6).style('display', 'none');
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev); const t = x.invert(mx);
        if (+t < t0) { const hv = H0.filter((v) => v.x <= t).pop(); if (!hv) return; rule.style('display', null).attr('x1', x(hv.x)).attr('x2', x(hv.x)); tip.style('display', 'block').style('left', Math.min(mx + 14, W - 230) + 'px').style('top', '40px').html('');
          tip.append('div').attr('class', 'd').text(fmtD(hv.x)); tip.append('div').text('TLREF: ' + N(hv.tl) + '%'); tip.append('div').text('CBRT funding (AWFC): ' + N(hv.aw) + '%'); return; }
        const mt = showM.filter((q) => D(q.date) <= t).pop(); if (!mt) { tip.style('display', 'none'); rule.style('display', 'none'); return; }
        const ag = p.ago ? p.ago.meets.find((q) => q.date === mt.date) : null;
        rule.style('display', null).attr('x1', x(D(mt.date))).attr('x2', x(D(mt.date)));
        tip.style('display', 'block').style('left', Math.min(mx + 14, W - 230) + 'px').style('top', '40px').html('');
        tip.append('div').attr('class', 'd').text('MPC ' + fmtD(D(mt.date)) + (mt.official ? '' : ' (assumed date)'));
        tip.append('div').text('Implied rate after: ' + N(mt.policy) + '% (1-week repo terms)');
        tip.append('div').text('Step: ' + BP(mt.chg_bp) + ' bp · vs AWFC today: ' + BP(mt.cum_bp) + ' bp');
        if (isN(p.policy)) tip.append('div').text('vs policy rate: ' + BP(Math.round((mt.policy - p.policy) * 100)) + ' bp');
        if (ag) tip.append('div').text('1M ago: ' + N(ag.policy) + '%');
        polls().filter((q) => q.meeting === mt.date).forEach((q) => tip.append('div').text(q.source + ' poll (' + fmtDs(D(q.date)) + ', n=' + q.n + '): ' + N(q.median) + '%'));
        tip.append('div').text('Source: ' + mt.src);
      }).on('mouseleave', () => { tip.style('display', 'none'); rule.style('display', 'none'); });
  });

  // OIS 2: meeting table and cumulative pricing bars
  // PPK 1: one table for every reading of the next meetings. Step = change at the meeting, the first one measured against
  // today's policy rate (1-week repo), so it reads the same way as the VİOP column and the survey
  dash.draw('ois-meet', (tb) => {
    tb.replaceChildren(); const p = P(), n = p.now; if (!n) return; const s = p.survey, pol = p.policy, base = isN(n.aofm) ? n.aofm : pol; // reference: CBRT effective funding rate (AWFC)
    const vi = new Map(rows('fx_path').map((r) => [String(r.meeting).slice(0, 10), r.rate_after]));
    let prev = base;
    n.meets.filter((mt) => mt.days <= 372).forEach((mt, i) => { // 12 months ahead; the full path is in PPK 2
      const tr = tb.insertRow(); if (!mt.official) tr.style.opacity = 0.72;
      const step = isN(prev) ? Math.round((mt.policy - prev) * 100) : null, cum = isN(base) ? Math.round((mt.policy - base) * 100) : null, vp = isN(pol) ? Math.round((mt.policy - pol) * 100) : null; prev = mt.policy;
      cell(tr, fmtD(D(mt.date)) + (mt.official ? '' : '*'), mt.official ? 'yl' : 'mu'); cell(tr, N(mt.days, 0), 'r mu');
      cell(tr, N(mt.policy) + '%', 'r hi'); tone(cell(tr, BP(step), 'r'), step == null ? null : -step); tone(cell(tr, BP(cum), 'r'), cum == null ? null : -cum); cell(tr, BP(vp), 'r mu');
      const ag = p.ago ? p.ago.meets.find((q) => q.date === mt.date) : null; cell(tr, ag ? N(ag.policy) + '%' : '—', 'r mu');
      const dv = ag ? Math.round((mt.policy - ag.policy) * 100) : null; tone(cell(tr, BP(dv), 'r'), dv == null ? null : -dv);
      const v = vi.get(String(mt.date).slice(0, 10)); cell(tr, isN(v) ? N(v) + '%' : '—', 'r');
      cell(tr, isN(v) ? BP(Math.round((mt.policy - v) * 100)) : '—', 'r mu');
      const pq = polls().filter((z) => z.meeting === mt.date), t12 = s ? Date.UTC(+s.tarih.slice(0, 4) + 1, +s.tarih.slice(5, 7) - 1, 15) : null;
      const sc = cell(tr, pq.length ? N(pq[0].median) + '%' : i === 0 && s ? N(s.ppk_ilk) + '%' : s && Math.abs(+D(mt.date) - t12) < 25 * 864e5 ? N(s.ppk_12a) + '% ·12M' : '—', 'r cy');
      sc.title = (pq.length ? pq.map((z) => z.source + ' ' + z.date + ', n=' + z.n + ': ' + z.detail).join('\n') + '\n' : '') + (s ? 'CBRT survey ' + s.tarih.slice(0, 7) + ': next MPC ' + N(s.ppk_ilk) + '%, year-end ' + N(s.ppk_ys) + '%, 12 months ' + N(s.ppk_12a) + '%' : '');
      cell(tr, mt.src, 'mu').style.fontSize = '10px';
    });
  });
  dash.draw('ois-cum', (el) => { const p = P(), n = p.now; if (!n || !isN(n.aofm)) return; TT.bars(el, n.meets.map((m) => ({ x: D(m.date), y: Math.round((m.policy - n.aofm) * 100) }))
    , { label: 'Cumulative change priced vs today\'s CBRT funding rate (AWFC ' + N(n.aofm) + '%), bp', color: '#2ee66b', signColor: true, height: 170, yFmt: (v) => N(v, 0), tipFmt: (v) => BP(v) + ' bp' }); });

  // OIS 3: curve in overnight terms
  dash.draw('ois-curve', (el) => {
    const c = rows('ois_curve'), n = P().now; if (!c.length) return;
    const yr = (d) => d / 365;
    const ser = [
      { name: 'Fitted bond curve', color: '#8a8a8a', width: 1.4, dash: true, values: c.filter((r) => r.kind === 'Fitted').map((r) => ({ x: yr(r.days), y: r.on })) },
      { name: 'Step path (model)', color: '#ffd23c', width: 2, values: c.filter((r) => r.kind === 'Path').map((r) => ({ x: yr(r.days), y: r.on })) },
      { name: 'Bonds', color: '#ff6b6b', dots: true, width: 0, values: c.filter((r) => r.kind === 'Bond').map((r) => ({ x: yr(r.days), y: r.on })) },
      { name: 'Bills', color: '#3cc8f0', dots: true, width: 0, values: c.filter((r) => r.kind === 'Bill').map((r) => ({ x: yr(r.days), y: r.on })) }];
    if (n) ser.push({ name: 'AWFC (O/N equiv.)', color: '#5a5a5a', dash: true, width: 1, values: [{ x: 0, y: n.aofm_on }, { x: 3, y: n.aofm_on }] });
    TT.xy(el, ser, { height: 250, xFmt: (v) => v === 0 ? '0' : v < 1 ? Math.round(v * 12) + 'M' : N(v, Math.abs(v - Math.round(v)) < 0.01 ? 0 : 1) + 'Y', yFmt: (v) => N(v, 0) + '%', tipX: (v) => N(v * 12, 1) + ' months', tipY: (v) => N(v, 2) + '%' });
  });
  dash.draw('ois-curve-t', (tb) => {
    tb.replaceChildren();
    rows('ois_curve').filter((r) => r.kind === 'Bill' || r.kind === 'Bond').forEach((r) => {
      const tr = tb.insertRow(); cell(tr, r.code, r.kind === 'Bill' ? 'cy' : 'hi'); cell(tr, r.kind === 'Bill' ? 'discount' : N(r.coupon, 1) + '%', 'mu'); cell(tr, fmtD(D(r.maturity)), ''); cell(tr, N(r.days, 0), 'r mu'); cell(tr, N(r.price, 3), 'r');
      cell(tr, r.kind === 'Bill' ? N(r.simple) + '%' : N(r.ytm) + '%', 'r'); cell(tr, N(r.on) + '%', 'r yl');
    });
  });

  // OIS 4: track record of bill pricing
  dash.draw('ois-hist', (el) => {
    const h = rows('ois_hist'); if (!h.length) return;
    TT.chart(el, [
      { name: '3M bill-implied O/N (priced on the day)', color: '#ffd23c', width: 2, values: h.map((r) => ({ x: D(r.date), y: r.cm3 })) },
      { name: 'TLREF actually averaged over the next 3M', color: '#ffffff', width: 1.8, values: h.filter((r) => isN(r.real3)).map((r) => ({ x: D(r.date), y: r.real3 })) },
      { name: 'TLREF daily', color: '#ffa028', width: 1, values: h.filter((r) => isN(r.tlref)).map((r) => ({ x: D(r.date), y: r.tlref })) },
      { name: 'AWFC (O/N equiv.)', color: '#8a8a8a', width: 1.2, dash: true, step: true, values: h.filter((r) => isN(r.aofm_on)).map((r) => ({ x: D(r.date), y: r.aofm_on })) }],
    { height: 230, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v) + '%' });
  });
  dash.draw('ois-spread', (el) => {
    const h = rows('ois_hist'); if (!h.length) return;
    const v = h.map((r) => ({ x: D(r.date), y: isN(r.gap_bp) ? r.gap_bp : r.spread_bp, open: !isN(r.gap_bp) }));
    d3.select(el).selectAll('*').remove();
    const lg = d3.select(el).append('div').attr('class', 'tt-legend'); lg.append('span').style('--sw', '#ff4545').text('Pricing error: implied minus realised 3M TLREF (bp)'); lg.append('span').style('--sw', '#5a5a5a').text('Outcome not known yet: implied minus current AWFC');
    const d = v.filter((r) => isN(r.y)); const W = Math.max(300, el.clientWidth), H = 140, m = { t: 6, r: 14, b: 22, l: 44 };
    const x = d3.scaleUtc().domain(d3.extent(d, (r) => r.x)).range([m.l, W - m.r]); const y = d3.scaleLinear().domain([Math.min(0, d3.min(d, (r) => r.y)), Math.max(0, d3.max(d, (r) => r.y))]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Pricing error');
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((q) => N(q, 0)));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat(d3.utcFormat('%b %y')).tickSizeOuter(0));
    const bw = Math.max(1, (W - m.l - m.r) / d.length * 0.8);
    svg.append('g').selectAll('rect').data(d).join('rect').attr('x', (r) => x(r.x) - bw / 2).attr('width', bw).attr('y', (r) => y(Math.max(0, r.y))).attr('height', (r) => Math.abs(y(r.y) - y(0))).style('fill', (r) => r.open ? '#5a5a5a' : r.y < 0 ? '#ff4545' : '#2ee66b');
  });

  // OIS 5: survey history with the actual policy rate
  dash.draw('ois-survey', (el) => {
    const pk = rows('pka').filter((r) => isN(r.ppk_ilk)).sort((a, b) => a.tarih < b.tarih ? -1 : 1); if (!pk.length) return;
    const pol = rows('polrates1').filter((r) => isN(r.BISPOLFAIZ_TUR)).sort((a, b) => a.tarih < b.tarih ? -1 : 1);
    const yrs = Array.from(new Set(pk.map((r) => r.tarih.slice(0, 4))));
    const cols = ['#3cc8f0', '#2ee66b', '#c86bff'];
    const ser = [{ name: 'Actual policy rate (BIS)', color: '#ffffff', width: 2, step: true, values: pol.map((r) => ({ x: D(r.tarih), y: r.BISPOLFAIZ_TUR })).concat(isN(P().policy) && pol.length ? [{ x: D(pk[pk.length - 1].tarih), y: P().policy }] : []).sort((a, b) => a.x - b.x) },
      { name: 'Expected at next MPC', color: '#ffa028', width: 1.6, values: pk.map((r) => ({ x: D(r.tarih), y: r.ppk_ilk })) }];
    yrs.forEach((yy, i) => ser.push({ name: 'Expected end-' + yy, color: cols[i % 3], width: 1.6, values: pk.filter((r) => r.tarih.slice(0, 4) === yy).map((r) => ({ x: D(r.tarih), y: r.ppk_ys })) }));
    ser.push({ name: 'Expected in 12 months', color: '#c86bff', width: 1.4, dash: true, values: pk.map((r) => ({ x: D(r.tarih), y: r.ppk_12a })) });
    TT.chart(el, ser, { height: 340, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v) + '%' });
  });
})();

// OIS 6: TL swap-equivalent curve. No free dealer quotes for TRY OIS/IRS exist, so two independent market-implied curves are shown side by side:
// bills (T-bill simple yield, CBRT indicative prices) and VİOP USD/TRY futures (covered interest parity, data/fx_fwd.txt). Both are simple ACT/365 rates.
(function () {
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => typeof v === 'number' && isFinite(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const viop = () => { try { const t = (window.TT_RAW || {}).fx_fwd || ''; return ((window.TTparse.tsv({ answer: t }) || {}).rows || []).filter((r) => r.pair === 'USDTRY' && isN(r.implied_try_yield) && isN(r.days) && isN(r.volume_tl) && r.volume_tl >= 10e6).sort((a, b) => a.days - b.days); /* liquid contracts only (≥10 mn TRY traded) */ } catch (e) { return []; } };
  const vmeta = (k) => { const m = new RegExp('^' + k + ':\\s*(.*)$', 'm').exec((window.TT_RAW || {}).fx_fwd || ''); return m ? m[1].trim() : ''; };
  const bills = () => rows('egri').filter((b) => isN(b.gun) && isN(b.ois_esdegeri)).sort((a, b) => a.gun - b.gun);
  const interp = (pts, t) => { if (!pts.length || t < pts[0].x - 0.5 || t > pts[pts.length - 1].x + 0.5) return null; for (let i = 0; i < pts.length; i++) { if (Math.abs(pts[i].x - t) < 0.5) return pts[i].y; if (pts[i].x > t) { const a = pts[i - 1], b = pts[i]; return a ? a.y + (b.y - a.y) * (t - a.x) / (b.x - a.x) : null; } } return null; };
  const gov = () => rows('fi_curves').filter((c) => c.curve === 'Today' && isN(c.tenor) && isN(c.yield) && c.tenor >= 0.2 && c.tenor <= 1.3).sort((a, b) => a.tenor - b.tenor).map((c) => ({ x: Math.round(c.tenor * 365), y: ((Math.pow(1 + c.yield / 100, c.tenor) - 1) / c.tenor) * 100 }));
  const series = () => ({ b: bills().map((r) => ({ x: r.gun, y: r.ois_esdegeri })), v: viop().map((r) => ({ x: r.days, y: r.implied_try_yield })), g: gov() });
  const TEN = [['1M', 30], ['2M', 61], ['3M', 91], ['6M', 182], ['9M', 273], ['12M', 365]];
  dash.draw('ois-swap', (el) => {
    const s = series(); if (!s.b.length && !s.v.length) return;
    const tl = (rows('ozet')[0] || {}).tlref;
    const ser = [
      { name: 'USD/TRY futures implied TRY rate (VİOP)', color: '#ffd23c', width: 2, dots: true, values: s.v },
      { name: 'Government bond curve, fitted (simple-equivalent)', color: '#ff6b6b', width: 1.6, dash: true, values: s.g },
      { name: 'T-bills, simple yield (only ~3 months exist)', color: '#3cc8f0', width: 2, dots: true, values: s.b }];
    if (isN(tl)) ser.push({ name: 'TLREF (O/N)', color: '#8a8a8a', dash: true, width: 1, values: [{ x: 0, y: tl }, { x: 365, y: tl }] });
    TT.xy(el, ser, { height: 250, xFmt: (v) => v === 0 ? 'O/N' : Math.round(v / 30.4) + 'M', yFmt: (v) => N(v, 0) + '%', tipX: (v) => N(v, 0) + ' days', tipY: (v) => N(v, 2) + '%' });
  });
  dash.draw('ois-swap-t', (tb) => {
    tb.replaceChildren(); const s = series();
    const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; };
    TEN.forEach(([lab, d]) => {
      const b = interp(s.b, d), v = interp(s.v, d), gv = interp(s.g, d); if (b == null && v == null && gv == null) return;
      const tr = tb.insertRow(); cell(tr, lab, 'cy'); cell(tr, N(d, 0), 'r mu'); cell(tr, b == null ? '—' : N(b) + '%', 'r'); cell(tr, gv == null ? '—' : N(gv) + '%', 'r'); cell(tr, v == null ? '—' : N(v) + '%', 'r yl');
      const ref = b != null ? b : gv; const g = ref != null && v != null ? (v - ref) * 100 : null; cell(tr, g == null ? '—' : (g > 0 ? '+' : g < 0 ? '−' : '±') + N(Math.abs(g), 0) + ' bp', 'r');
    });
  });
  dash.draw('ois-swap-note', (el) => {
    const u = vmeta('updated'), d = vmeta('usd_rate');
    el.textContent = 'These are market-implied TL rates, not dealer swap quotes (TRY OIS/IRS are quoted over the counter and are not free). Yellow: TRY rate implied by VİOP USD/TRY futures through covered interest parity, ((F/S)(1 + r_USD·d/360) − 1)·365/d, with USD rate ' + (d ? N(parseFloat(d), 2) + '%' : '—') + ' (3M US bill); futures are ~15 minutes delayed, last update ' + (u || 'unknown') + '. Blue: simple yield on the CBRT-priced T-bills. Both are simple ACT/365 rates. The gap is the premium the FX market charges over the bill curve: bills trade rich to policy (bank liquidity demand) while the forward market embeds the cross-currency basis and TRY depreciation expectations, so a positive gap is normal. A real TRY swap would sit between the two lines. Bills stop at ~3 months, so the red line (fitted government bond curve, converted to simple rates) fills in 6–12 months; the table gap compares VİOP with the bill where one exists, otherwise with the bond curve.';
  });
})();
