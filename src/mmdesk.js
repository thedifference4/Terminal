// MONEY MKTS desk panels: overnight market (intraday BIST repo + CBRT interbank and deposit auction), TLREF OIS curve
// (tenors, forwards, VİOP-implied, 1-month change), money-market funds vs OIS, Treasury account and autonomous liquidity
// factors, reserve requirements (ratios, remuneration, maintenance), liquidity calendar, US funding monitor.
// Data: mm_on / rates / mm_daily / funding (EVDS), mmdesk (scripts/mmdesk.py), hazine (scripts/hazine.py), ois_path,
// fx_path, fmm (TEFAS).
(function () {
  const P = window.TTparse;
  dash.loader('mm_on', { description: '', fn: P.md(null) });
  dash.loader('fmm_all', { description: '', fn: P.tsv });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const LC = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? LC.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const SN = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const json = (id) => { try { return JSON.parse((window.TT_RAW || {})[id] || 'null'); } catch (e) { return null; } };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  const tone = (td, v, inv) => { if (!isN(v) || v === 0) return td; td.classList.add((inv ? -v : v) > 0 ? 'up' : 'dn'); return td; };
  const el = (tag, attrs, kids) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k === 'cls') e.className = v; else e.setAttribute(k, v); }); (kids || []).forEach((c) => e.appendChild(c)); return e; };
  const kvGrid = (box, items) => box.replaceChildren(...items.map(([a, b, sub, t]) => el('div', {}, [el('div', { cls: 'l', text: a }), el('div', { cls: 'v' + (t > 0 ? ' up' : t < 0 ? ' dn' : ''), text: b }), el('div', { cls: 'c', text: sub || '' })])));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const iso = (d) => { if (!d) return null; const s = String(d); let m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s); if (m) return `${m[3]}-${m[2]}-${m[1]}`; m = /^(\d{1,2})\.(\d{2})\.(\d{4})$/.exec(s); if (m) return `${m[3]}-${m[2]}-${m[1].padStart(2, '0')}`; return s.slice(0, 10); };
  const dL = (d) => { d = iso(d); return d ? +d.slice(8, 10) + ' ' + MON[+d.slice(5, 7) - 1] + (d.slice(0, 4) !== String(new Date().getFullYear()) ? ' ' + d.slice(2, 4) : '') : '—'; };
  const D = (d) => new Date(iso(d) + 'T00:00:00Z');
  const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  const MD = () => json('mmdesk') || {};
  const series = (id, k) => rows(id).filter((r) => isN(r[k])).map((r) => ({ d: iso(r.tarih), v: r[k] })).sort((a, b) => a.d < b.d ? -1 : 1);
  const last = (s) => s[s.length - 1];

  // ======================= BTMM 3: overnight market =======================
  dash.draw('on-mkt', (tb) => {
    tb.replaceChildren(); const lv = MD().live, on = lv && (lv.rows || []).find((r) => r.market === 'outright' && r.days === 1);
    const row = (grp) => { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 8; td.className = 'grp'; td.textContent = grp; };
    const put = (name, rate, lo, hi, vol, d1, asof, note) => { const tr = tb.insertRow(); const c = cell(tr, name, 'hi'); if (note) c.title = note; cell(tr, isN(rate) ? N(rate, 2) + '%' : '—', 'r yl'); cell(tr, N(lo, 2), 'r mu'); cell(tr, N(hi, 2), 'r mu');
      cell(tr, isN(vol) ? N(vol, 1) : '—', 'r'); tone(cell(tr, isN(d1) ? SN(d1, 0) : '—', 'r'), d1, true); cell(tr, asof || '—', 'mu'); };
    const prevD = (s) => s.length > 1 ? Math.round((last(s).v - s[s.length - 2].v) * 100) : null;
    row('TODAY · BIST repo-reverse repo market (delayed)');
    if (on) { const cl = lv.closes || {}, ds = Object.keys(cl).sort(), pv = ds.length > 1 ? cl[ds[ds.length - 2]] : null;
      put('BIST O/N repo, value ' + on.value, on.avg, on.min, on.max, on.vol / 1e9, pv && isN(pv.avg) && ds[ds.length - 1] === today ? Math.round((on.avg - pv.avg) * 100) : null, 'last trade ' + on.time + ' · ' + (lv.asof || '').slice(11), 'Borsa İstanbul repo-reverse repo market, outright market, 1-day; via finans.cnnturk.com (Foreks), ~15 min delayed');
      (lv.rows || []).filter((r) => r !== on).forEach((r) => put('BIST repo ' + r.days + 'D (' + r.market + ')', r.avg, r.min, r.max, isN(r.vol) ? r.vol / 1e9 : null, null, r.time)); }
    else { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 8; td.className = 'mu'; td.textContent = 'No intraday repo print yet today (hourly 09:20–17:20).'; }
    row('PREVIOUS SESSION · EVDS (CBRT / BIST), updated in the evening');
    const tl = series('rates', 'tlref'), rp = series('rates', 'bist_repo'), rv = series('funding', 'IHBAP');
    put('BIST TLREF (reference rate)', last(tl) && last(tl).v, null, null, null, prevD(tl), last(tl) && dL(last(tl).d));
    put('BIST O/N repo, weighted average', last(rp) && last(rp).v, null, null, last(rv) ? last(rv).v / 1e9 : null, prevD(rp), last(rp) && dL(last(rp).d));
    const ib = series('mm_daily', 'PY_P06_ON'), ibv = series('mm_daily', 'PY_P03_ON'), lo = series('mm_on', 'PY_P04_ON'), hi = series('mm_on', 'PY_P05_ON');
    put('CBRT interbank O/N (TL depo)', last(ib) && last(ib).v, last(lo) && last(lo).v, last(hi) && last(hi).v, last(ibv) ? last(ibv).v / 1e6 : null, prevD(ib), last(ib) && dL(last(ib).d), 'Interbank TL deposit market at the CBRT, both-way volume');
    const da = series('mm_daily', 'PY_P06_ONI'), dlo = series('mm_on', 'PY_P04_ONI'), dhi = series('mm_on', 'PY_P05_ONI'), dacc = series('mm_on', 'PY_P07_ONI'), dbid = series('mm_on', 'PY_P10_ONI'), doff = series('mm_on', 'PY_P09_ONI');
    put('CBRT O/N deposit auction (absorbs)', last(da) && last(da).v, last(dlo) && last(dlo).v, last(dhi) && last(dhi).v, last(dacc) ? last(dacc).v / 1e6 : null, prevD(da), last(da) && dL(last(da).d),
      last(dbid) && last(doff) ? 'bids ' + N(last(dbid).v / 1e6, 0) + ' bn for a ' + N(last(doff).v / 1e6, 0) + ' bn auction' : '');
    const af = series('rates', 'aofm'); put('CBRT average funding cost (AWFC)', last(af) && last(af).v, null, null, null, prevD(af), last(af) && dL(last(af).d));
  });
  dash.draw('on-mkt-k', (box) => {
    const lv = MD().live, on = lv && (lv.rows || []).find((r) => r.market === 'outright' && r.days === 1), tl = last(series('rates', 'tlref')), af = last(series('rates', 'aofm'));
    const da = last(series('mm_daily', 'PY_P06_ONI')), acc = last(series('mm_on', 'PY_P07_ONI')), bid = last(series('mm_on', 'PY_P10_ONI'));
    kvGrid(box, [['BIST O/N repo, today', on ? N(on.avg, 2) + '%' : '—', on ? N(on.vol / 1e9, 1) + ' bn TRY · last trade ' + on.time : 'no print yet'],
      ['TLREF, last fixing', tl ? N(tl.v, 2) + '%' : '—', tl ? dL(tl.d) + (af ? ' · ' + SN(Math.round((tl.v - af.v) * 100), 0) + ' bp vs AWFC' : '') : ''],
      ['O/N deposit auction', da ? N(da.v, 2) + '%' : '—', acc && bid ? N(acc.v / 1e6, 0) + ' bn accepted of ' + N(bid.v / 1e6, 0) + ' bn bid' : '']]);
  });

  // ======================= OIS: TLREF OIS curve =======================
  const yf = (a, b) => (a - b) / 864e5 / 365;
  const cc = (on) => 365 * Math.log(1 + on / 100 / 365);
  // discount factors from a policy path {t0, tlref, basis_bp, meets:[{date,on}]} (same construction as ICVS TRY-TLREF),
  // beyond the last meeting the governments curve + spread via PRC
  function pathDf(n) {
    if (!n || !n.meets) return null; const b = (n.basis_bp || 0) / 100, t0 = n.t0 || Date.now(); const segs = []; let t = 0, r = cc(n.tlref);
    n.meets.forEach((m) => { const tm = yf(Date.parse(m.date + 'T00:00:00Z'), t0); if (tm <= t) return; segs.push([t, tm, r]); t = tm; r = cc(m.on - b); });
    segs.push([t, 99, r]);
    return (T) => { let lg = 0; for (const [a, z, rr] of segs) { if (T <= a) break; lg -= rr * (Math.min(T, z) - a); } return Math.exp(lg); };
  }
  const TEN = [['1W', 7 / 365], ['1M', 1 / 12], ['2M', 2 / 12], ['3M', 0.25], ['6M', 0.5], ['9M', 0.75], ['1Y', 1], ['18M', 1.5], ['2Y', 2], ['3Y', 3], ['5Y', 5]];
  const oisRate = (df, T) => { const d = df(T); if (!isN(d) || d <= 0) return null; if (T <= 1) return (1 / d - 1) / T * 100; // ≤1Y: single payment, simple ACT/365
    let a = 0; for (let t = T; t > 1e-6; t -= 1) a += Math.min(1, t) * df(t); return (1 - d) / a * 100; }; // >1Y: annual fixed leg, short front stub
  const onEq = (df, T) => { const d = df(T); return isN(d) && d > 0 ? 365 * (Math.pow(d, -1 / (365 * T)) - 1) * 100 : null; };
  const curveNow = () => { const c = window.PRC && window.PRC.curve('TRY-TLREF'); return c ? (T) => c.df(T) : null; };
  // VİOP USD/TRY-implied path (fx_path): TLREF until the first meeting, then rate_after
  const viopDf = () => { const r = rows('fx_path'); if (!r.length) return null; const o = rows('ois_path')[0], n = o && o.now; if (!n) return null;
    const lastT = yf(Date.parse(String(r[r.length - 1].meeting).slice(0, 10) + 'T00:00:00Z'), n.t0);
    const f = pathDf({ t0: n.t0, tlref: n.tlref, basis_bp: 0, meets: r.map((m) => ({ date: String(m.meeting).slice(0, 10), on: m.rate_after })) }); return { f, lastT }; };
  dash.draw('ois-tbl', (tb) => {
    tb.replaceChildren(); const df = curveNow(), o = rows('ois_path')[0]; if (!df || !o) { const td = tb.insertRow().insertCell(); td.colSpan = 8; td.className = 'mu'; td.textContent = 'Curve not available.'; return; }
    const ago = o.ago ? pathDf(o.ago) : null, vi = viopDf();
    TEN.forEach(([k, T]) => { const tr = tb.insertRow(); cell(tr, k, 'hi'); const r = oisRate(df, T); cell(tr, N(r, 2) + '%', 'r yl'); cell(tr, N(onEq(df, T), 2) + '%', 'r');
      const cmp = isN(r) ? (T <= 1 ? (Math.pow(1 + r / 100 * T, 1 / T) - 1) * 100 : r) : null; cell(tr, N(cmp, 2) + '%', 'r mu');
      const a = ago && T <= 1.5 ? onEq(ago, T) : null, ch = isN(a) ? Math.round((onEq(df, T) - a) * 100) : null; tone(cell(tr, isN(ch) ? SN(ch, 0) : '—', 'r'), ch, true);
      const v = vi && T <= vi.lastT + 0.05 ? onEq(vi.f, T) : null; cell(tr, N(v, 2), 'r'); const bs = isN(v) ? Math.round((v - onEq(df, T)) * 100) : null; tone(cell(tr, isN(bs) ? SN(bs, 0) : '—', 'r mu'), bs);
      cell(tr, T <= 0.3 ? 'MPC path (bills)' : T <= 1.25 ? 'MPC path (bills + bonds)' : 'govt curve + spread', 'mu'); });
  });
  dash.draw('ois-fwd', (tb) => {
    tb.replaceChildren(); const df = curveNow(); if (!df) return;
    const F = [['1M × 2M', 1 / 12, 2 / 12], ['2M × 3M', 2 / 12, 0.25], ['3M × 6M', 0.25, 0.5], ['6M × 9M', 0.5, 0.75], ['9M × 12M', 0.75, 1], ['1Y × 2Y', 1, 2], ['2Y × 3Y', 2, 3], ['3Y × 5Y', 3, 5]];
    const spot = onEq(df, 1 / 365 * 7);
    F.forEach(([k, a, b]) => { const f = (b - a <= 1 ? (df(a) / df(b) - 1) / (b - a) : Math.pow(df(a) / df(b), 1 / (b - a)) - 1) * 100, fo = 365 * (Math.pow(df(a) / df(b), 1 / (365 * (b - a))) - 1) * 100; const tr = tb.insertRow(); cell(tr, k, 'hi'); cell(tr, N(f, 2) + '%', 'r yl'); cell(tr, N(fo, 2) + '%', 'r');
      tone(cell(tr, SN(Math.round((fo - spot) * 100), 0), 'r'), fo - spot, true); });
  });
  dash.draw('ois-k', (box) => {
    const df = curveNow(); if (!df) { box.replaceChildren(); return; } const r = (T) => oisRate(df, T), o = (T) => onEq(df, T);
    const s = o(1) - o(1 / 12);
    kvGrid(box, [['1M OIS', N(r(1 / 12), 2) + '%', 'O/N equiv. ' + N(o(1 / 12), 2) + '%'], ['3M OIS', N(r(0.25), 2) + '%', 'O/N equiv. ' + N(o(0.25), 2) + '%'], ['6M OIS', N(r(0.5), 2) + '%', 'O/N equiv. ' + N(o(0.5), 2) + '%'],
      ['1Y OIS', N(r(1), 2) + '%', 'O/N equiv. ' + N(o(1), 2) + '%'], ['2Y OIS', N(r(2), 2) + '%', 'annual fixed vs TLREF'], ['1M–1Y slope', SN(Math.round(s * 100), 0) + ' bp', s < 0 ? 'inverted: easing priced' : 'upward: tightening priced', -s]]);
  });

  // ======================= BTMM 5: money-market funds =======================
  // TLREF compounded daily over the last 30 calendar days (the same window as the funds' 1-month return), simple-annualised
  const tl30 = () => { const s = series('rates', 'tlref'); if (!s.length) return null; const end = Date.parse(last(s).d), st = end - 30 * 864e5; let g = 1, k = s.length - 1;
    for (let t = end; t > st; t -= 864e5) { while (k > 0 && Date.parse(s[k].d) > t) k--; g *= 1 + s[k].v / 100 / 365; } return (g - 1) * 365 / 30 * 100; };
  dash.draw('mmf-tbl', (tb) => {
    tb.replaceChildren(); const f = (rows('fmm_all').length > rows('fmm').length ? rows('fmm_all') : rows('fmm')).filter((r) => isN(r.fund_size) && isN(r.return_1m)); if (!f.length) { const td = tb.insertRow().insertCell(); td.colSpan = 8; td.className = 'mu'; td.textContent = 'No TEFAS data.'; return; }
    const ann = (r, d) => isN(r) ? r * 365 / d : null, tlc = tl30();
    const top = f.slice().sort((a, b) => b.fund_size - a.fund_size).slice(0, 15);
    top.forEach((r) => { const tr = tb.insertRow(); cell(tr, r.code, 'yl'); const c = cell(tr, String(r.name || '').replace(/ PORTFÖY| PARA PİYASASI| \(TL\)| FONU/g, '').trim(), 'hi'); c.title = r.name;
      cell(tr, N(r.fund_size / 1e9, 1), 'r'); cell(tr, N(ann(r.weekly_return, 7), 1) + '%', 'r mu'); const a1 = ann(r.return_1m, 30); cell(tr, N(a1, 1) + '%', 'r'); cell(tr, N(ann(r.return_3m, 91), 1) + '%', 'r mu');
      tone(cell(tr, isN(a1) && isN(tlc) ? SN(Math.round((a1 - tlc) * 100), 0) : '—', 'r'), isN(a1) && isN(tlc) ? a1 - tlc : null); cell(tr, N(r.investor_count, 0), 'r mu'); });
  });
  dash.draw('mmf-k', (box) => {
    const f = (rows('fmm_all').length > rows('fmm').length ? rows('fmm_all') : rows('fmm')).filter((r) => isN(r.fund_size) && isN(r.return_1m)); if (!f.length) { box.replaceChildren(); return; }
    const aum = d3.sum(f, (r) => r.fund_size), w = d3.sum(f, (r) => r.fund_size * r.return_1m) / aum * 365 / 30, med = d3.median(f, (r) => r.return_1m) * 365 / 30;
    const tl = tl30(), d1 = rows('mm_tbl').find((r) => /deposits ≤1M/.test(r.name || ''));
    kvGrid(box, [['Money-market funds, AUM', 'TRY ' + N(aum / 1e9, 0) + ' bn', f.length + ' funds in the feed · TEFAS'], ['AUM-weighted yield, 1M', N(w, 1) + '%', 'net of fees, simple annualised · median ' + N(med, 1) + '%'],
      ['vs TLREF, same 30 days', isN(tl) ? SN(Math.round((w - tl) * 100), 0) + ' bp' : '—', isN(tl) ? 'TLREF compounded ' + N(tl, 2) + '% (simple ann.)' : ''], ['vs ≤1M deposits', d1 ? SN(Math.round((w - d1.value) * 100), 0) + ' bp' : '—', d1 ? 'deposit rate ' + N(d1.value, 2) + '% (weekly, gross)' : '']]);
  });

  // ======================= LIQ: Treasury account & autonomous factors =======================
  const AB = [['AB_A25', 'Public-sector deposits at the CBRT (Treasury account)', 'drain'], ['AB_A17', 'Currency in circulation', 'drain'], ['AB_A19', 'Required reserves, blocked', 'drain']];
  const chg = (s, n) => s.length > n ? last(s).v - s[s.length - 1 - n].v : null;
  dash.draw('liq-auto', (tb) => {
    tb.replaceChildren(); AB.forEach(([k, name, kind]) => { const s = series('mm_on', k); if (!s.length) return; const tr = tb.insertRow(); cell(tr, name, 'hi'); cell(tr, N(last(s).v / 1e6, 0), 'r yl');
      [1, 5, 21].forEach((n) => { const c = chg(s, n); const v = isN(c) ? c / 1e6 : null; tone(cell(tr, isN(v) ? SN(v, 0) : '—', 'r'), v, kind === 'drain'); }); cell(tr, dL(last(s).d), 'mu'); });
  });
  dash.draw('liq-tga', (host) => {
    const s = series('mm_on', 'AB_A25').slice(-260); if (!s.length) { host.innerHTML = '<div class="tt-empty">No data yet.</div>'; return; }
    TT.chart(host, [{ name: 'Public-sector TL deposits at the CBRT, bn TRY', color: '#ffa028', width: 1.8, values: s.map((x) => ({ x: D(x.d), y: x.v / 1e6 })) }, { name: 'Currency in circulation, bn TRY', color: '#3cc8f0', width: 1.2, values: series('mm_on', 'AB_A17').slice(-260).map((x) => ({ x: D(x.d), y: x.v / 1e6 })) }],
      { height: 200, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn' });
  });

  // ======================= LIQ: reserve requirements =======================
  const TLR = ['FX-protected (KKM) ≤6M', 'FX-protected (KKM) ≥1Y', 'Demand, notice, private current', 'Deposits ≤1M', 'Deposits ≤3M', 'Deposits ≤6M', 'Deposits ≤1Y', 'Deposits ≥1Y', 'Repo & loans from abroad ≤1M', 'Repo & loans from abroad ≤3M', 'From abroad ≤1Y (incl. bank deposits)', 'Other liabilities ≤1Y', 'Other liabilities ≤3Y', 'Other liabilities >3Y'];
  dash.draw('rr-tl', (tb) => {
    tb.replaceChildren(); const r = (MD().rr || {}).tl_ratios; if (!r) { const td = tb.insertRow().insertCell(); td.colSpan = 2; td.className = 'mu'; td.textContent = 'Waiting for the reserve-requirement feed.'; return; }
    const lab = r.values.length === TLR.length ? TLR : r.values.map((v, i) => 'Column ' + (i + 1));
    r.values.forEach((v, i) => { const tr = tb.insertRow(); cell(tr, lab[i], 'hi'); cell(tr, N(v, 1) + '%', 'r yl'); });
  });
  dash.draw('rr-tl-note', (p) => { const r = (MD().rr || {}).tl_ratios; p.textContent = r ? 'Communiqué ' + r.communique + ', in force from ' + dL(r.from) + (r.to ? ' to ' + dL(r.to) : '') + '. Read from the CBRT ratio table (zko.pdf) on every evening run; columns follow the table’s current layout.' : ''; });
  dash.draw('rr-k', (box) => {
    const rr = MD().rr || {}, rules = Array.isArray(rr.tl_rem) ? rr.tl_rem : [], notes = rr.tl_rem_notes || {}, af = last(series('rates', 'aofm'));
    const cur = rules.find((x) => x.from <= today && (!x.to || x.to >= today)), nxt = rules.filter((x) => x.from > today).pop();
    const rule = (x) => x ? x.rules.map((q) => (q.base === 'AWFC' ? 'AWFC' : 'policy') + ' × ' + N(q.factor, 2) + (q.note && notes[q.note] ? (/1 yıldan uzun vadeli diğer/.test(notes[q.note]) ? ' (non-deposit >1Y)' : /mevduat/.test(notes[q.note]) ? ' (deposits)' : '') : '')).join(' · ') : '—';
    const dep = cur && cur.rules.find((q) => !q.note || /mevduat/.test(notes[q.note] || 'mevduat'));
    const wa = (rr.wavg || []).slice(-1)[0], tm = (rr.tl_maint || []).slice(-1)[0];
    kvGrid(box, [['TL reserve remuneration', dep && af ? N(af.v * dep.factor, 2) + '%' : '—', rule(cur) + (cur ? ' since ' + dL(cur.from) : '')],
      ['Next change', nxt ? dL(nxt.from) : 'none announced', nxt ? rule(nxt) : ''],
      ['Weighted avg ratio, TL / FX', wa ? N(wa[3], 1) + '% / ' + N(wa[4], 1) + '%' : '—', wa ? 'liabilities of ' + dL(wa[0]) : ''],
      ['TL required reserves', tm ? 'TRY ' + N(tm[3] / 1e6, 2) + ' tn' : '—', tm ? 'maintained ' + N(tm[4] / 1e6, 2) + ' tn · period ' + dL(tm[1]) + '–' + dL(tm[2]) : '']]);
  });

  // ======================= LIQ: liquidity calendar =======================
  const wd = (d) => { const x = new Date(d + 'T00:00:00Z'); while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  function calendar() {
    const ev = [], end = new Date(Date.parse(today) + 45 * 864e5).toISOString().slice(0, 10), inR = (d) => d && d >= today && d <= end;
    const o = rows('ois_path')[0]; ((o && o.now && o.now.meets) || []).filter((m) => m.official).forEach((m) => inR(m.date) && ev.push([m.date, 'MPC', 'CBRT rate decision (14:00)', null, 'hi']));
    const hz = json('hazine') || {}, st = hz.strategy || {};
    (st.calendar || []).forEach((c) => { if (inR(c.date)) ev.push([c.date, 'Auction', (c.desc || 'DİBS') + ' ' + (c.method === 'Direct sale' ? 'direct sale' : 'auction') + ', settles ' + dL(c.value), null, 'yl']); });
    (st.redemptions || []).forEach(([d, mkt, pub, tot]) => { if (inR(d)) ev.push([d, 'Redemption', 'Treasury domestic debt payment (market ' + N(mkt / 1e3, 1) + ' bn, public ' + N(pub / 1e3, 1) + ' bn)', tot / 1e3, 'up']); });
    const tm = ((MD().rr || {}).tl_maint || []).slice(-1)[0];
    if (tm) { let s = tm[1]; for (let i = 0; i < 6; i++) { s = new Date(Date.parse(s + 'T00:00:00Z') + 14 * 864e5).toISOString().slice(0, 10); const e = new Date(Date.parse(s + 'T00:00:00Z') + 13 * 864e5).toISOString().slice(0, 10); if (inR(s)) ev.push([s, 'Reserves', 'Reserve maintenance period starts (to ' + dL(e) + ')', null, 'mu']); } }
    for (let i = 0; i < 3; i++) { const b = new Date(Date.parse(today.slice(0, 8) + '01T00:00:00Z')); b.setUTCMonth(b.getUTCMonth() + i); const y = b.getUTCFullYear(), m = b.getUTCMonth() + 1, mm = String(m).padStart(2, '0');
      const cpi = wd(`${y}-${mm}-03`); if (inR(cpi)) ev.push([cpi, 'Data', 'CPI (TÜİK, 10:00)', null, 'hi']);
      const kdv = wd(`${y}-${mm}-26`); if (inR(kdv)) ev.push([kdv, 'Tax', 'VAT, withholding and SCT payments (26th): liquidity drain into the Treasury account', null, 'dn']);
      if ([2, 5, 8, 11].includes(m)) { const g = wd(`${y}-${mm}-17`); if (inR(g)) ev.push([g, 'Tax', 'Provisional corporate/income tax (17th)', null, 'dn']); }
      const me = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); let mw = me; while ([0, 6].includes(new Date(mw + 'T00:00:00Z').getUTCDay())) mw = new Date(Date.parse(mw + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
      if (inR(mw)) ev.push([mw, 'Month-end', 'Month-end: social security premiums, window dressing' + (m % 3 === 0 ? ', quarter-end' : ''), null, 'mu']); }
    return ev.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  }
  dash.draw('liq-cal', (tb) => {
    tb.replaceChildren(); const ev = calendar(); if (!ev.length) return; let lastD = null;
    ev.forEach(([d, k, t, amt, cls]) => { const tr = tb.insertRow(); if (d === today) tr.style.background = 'rgba(255,160,40,0.12)'; const wk = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T00:00:00Z').getUTCDay()];
      cell(tr, d === lastD ? '' : wk + ' ' + dL(d), 'mu'); cell(tr, k, cls); cell(tr, t, ''); cell(tr, isN(amt) ? N(amt, 1) : '', 'r'); lastD = d; });
  });

  // ======================= USMM: US funding monitor =======================
  const US = () => (MD().us || {});
  dash.draw('us-fund', (tb) => {
    tb.replaceChildren(); const R = US().rates || {}; const keys = [['SOFR', 'Secured O/N financing (all Treasury repo)'], ['TGCR', 'Tri-party general collateral'], ['BGCR', 'Broad general collateral'], ['EFFR', 'Effective fed funds'], ['OBFR', 'Overnight bank funding']];
    if (!Object.keys(R).length) { const td = tb.insertRow().insertCell(); td.colSpan = 10; td.className = 'mu'; td.textContent = 'Waiting for the US funding feed.'; return; }
    keys.forEach(([k, n]) => { const s = R[k]; if (!s || !s.length) return; const L = s[s.length - 1], p1 = s[s.length - 2], m1 = s.length > 21 ? s[s.length - 22] : null, tr = tb.insertRow();
      const c = cell(tr, k, 'yl'); c.title = n; cell(tr, N(L.r, 2) + '%', 'r hi'); cell(tr, N(L.p1, 2), 'r mu'); cell(tr, N(L.p25, 2), 'r mu'); cell(tr, N(L.p75, 2), 'r mu'); cell(tr, N(L.p99, 2), 'r mu'); cell(tr, N(L.vol, 0), 'r');
      tone(cell(tr, p1 ? SN(Math.round((L.r - p1.r) * 100), 0) : '—', 'r'), p1 ? L.r - p1.r : null, true); tone(cell(tr, m1 ? SN(Math.round((L.r - m1.r) * 100), 0) : '—', 'r'), m1 ? L.r - m1.r : null, true); cell(tr, dL(L.d), 'mu'); });
  });
  dash.draw('us-fund-k', (box) => {
    const R = US().rates || {}, ops = US().ops || {}, s = (R.SOFR || []).slice(-1)[0], e = (R.EFFR || []).slice(-1)[0], t = (R.TGCR || []).slice(-1)[0], rrp = (ops.rrp || []).slice(-1)[0];
    if (!s) { box.replaceChildren(); return; }
    kvGrid(box, [['SOFR', N(s.r, 2) + '%', 'vol ' + N(s.vol, 0) + ' bn · ' + dL(s.d)], ['SOFR − EFFR', e ? SN(Math.round((s.r - e.r) * 100), 0) + ' bp' : '—', 'repo above fed funds = collateral / reserve pressure', e ? -(s.r - e.r) : null],
      ['SOFR 99th pct − median', isN(s.p99) ? SN(Math.round((s.p99 - s.r) * 100), 0) + ' bp' : '—', 'tail of the repo distribution'], ['TGCR', t ? N(t.r, 2) + '%' : '—', 'tri-party GC'],
      ['Fed ON RRP take-up', rrp ? 'USD ' + N(rrp[1], 1) + ' bn' : '—', rrp ? dL(rrp[0]) : ''], ['Fed target range', e && isN(e.lo) ? N(e.lo, 2) + '–' + N(e.hi, 2) + '%' : '—', e ? 'EFFR ' + SN(Math.round((e.r - (e.lo + e.hi) / 2) * 100), 0) + ' bp vs midpoint' : ''],
      ...(() => { const g = US().tga || []; if (!g.length) return []; const l = g[g.length - 1], p = g.filter((x) => x[0] <= new Date(D(l[0]) - 28 * 864e5).toISOString().slice(0, 10)).pop(); return [['Treasury General Account', 'USD ' + N(l[1], 0) + ' bn', dL(l[0]) + (p ? ' · 4w ' + SN(Math.round(l[1] - p[1]), 0) + ' bn' : '') + ' · rise drains reserves']]; })()]);
  });
  dash.draw('us-fund-ch', (host) => {
    const R = US().rates || {}; if (!R.SOFR) { host.innerHTML = '<div class="tt-empty">No data yet.</div>'; return; }
    const S = [['SOFR', '#ffa028', 2], ['TGCR', '#3cc8f0', 1.2], ['EFFR', '#2ee66b', 1.6]].map(([k, c, w]) => ({ name: k, color: c, width: w, values: (R[k] || []).map((x) => ({ x: D(x.d), y: x.r })) }));
    const E = R.EFFR || []; S.push({ name: 'Fed range', color: '#8a8a8a', width: 1, dash: true, step: true, values: E.filter((x) => isN(x.hi)).map((x) => ({ x: D(x.d), y: x.hi })) }); S.push({ name: '', color: '#8a8a8a', width: 1, dash: true, step: true, values: E.filter((x) => isN(x.lo)).map((x) => ({ x: D(x.d), y: x.lo })) });
    TT.chart(host, S, { height: 210, yFmt: (v) => N(v, 2) + '%', tipFmt: (v) => N(v, 2) + '%' });
  });
  dash.draw('us-tga', (host) => {
    const g = US().tga || []; if (!g.length) { host.replaceChildren(); return; }
    TT.chart(host, [{ name: 'Treasury General Account, USD bn', color: '#ffa028', width: 1.6, values: g.map(([d, v]) => ({ x: D(d), y: v })) }], { height: 160, yFmt: (v) => N(v, 0), tipFmt: (v) => 'USD ' + N(v, 0) + ' bn' });
  });
  dash.draw('us-rrp', (host) => {
    const r = (US().ops || {}).rrp || []; if (!r.length) { host.replaceChildren(); return; }
    TT.bars(host, r.slice(-130).map(([d, v]) => ({ x: D(d), y: v })), { label: 'Fed overnight reverse repo take-up, USD bn', color: '#3cc8f0', height: 140, yFmt: (v) => N(v, 0), tipFmt: (v) => 'USD ' + N(v, 1) + ' bn' });
  });

  // euro and sterling benchmarks (scripts/refrates.py, moved here from MARKETS, which keeps a four-line summary)
  dash.draw('us-eur', (tb) => {
    tb.replaceChildren(); rows('refrates').filter((r) => !/^SOFR$|^EFFR$|^OBFR$/.test(String(r.label))).forEach((r) => { const tr = tb.insertRow(); cell(tr, String(r.label), 'yl'); cell(tr, N(r.last, 3) + '%', 'r hi');
      tone(cell(tr, isN(r.d1) ? SN(r.d1, 1) : '—', 'r'), r.d1, true); tone(cell(tr, isN(r.w1) ? SN(r.w1, 1) : '—', 'r'), r.w1, true); cell(tr, String(r.note || '').slice(0, 60), 'mu'); });
  });
})();
