// MONEY MKTS desk panels: overnight market (intraday BIST repo + CBRT interbank and deposit auction), TLREF OIS curve
// (tenors, forwards, VİOP-implied, 1-month change), money-market funds vs OIS, Treasury account and autonomous liquidity
// factors, reserve requirements (ratios, remuneration, maintenance), liquidity calendar, US funding monitor.
// Data: mm_on / rates / mm_daily / funding (EVDS), mmdesk (scripts/mmdesk.py), hazine (scripts/hazine.py), ois_path,
// fx_path, fmm (TEFAS).
(function () {
  const P = window.TTparse;
  dash.loader('mm_on', { description: '', fn: P.md(null) });
  dash.loader('zk_w', { description: '', fn: P.md(null) });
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
  // only what BTMM 1 does not show: today's BIST repo print, low/high and volumes, the interbank market and the auction's bids
  const liveON = () => { const lv = MD().live; return lv && (lv.rows || []).find((r) => r.market === 'outright' && r.days === 1); };
  dash.draw('on-mkt', (tb) => {
    tb.replaceChildren(); const lv = MD().live, on = liveON();
    const put = (name, rate, lo, hi, vol, d1, asof, note) => { const tr = tb.insertRow(); const c = cell(tr, name, 'hi'); if (note) c.title = note; cell(tr, isN(rate) ? N(rate, 2) + '%' : '—', 'r yl'); cell(tr, N(lo, 2), 'r mu'); cell(tr, N(hi, 2), 'r mu');
      cell(tr, isN(vol) ? N(vol, 0) : '—', 'r'); tone(cell(tr, isN(d1) ? SN(d1, 0) : '—', 'r'), d1, true); cell(tr, asof || '—', 'mu'); };
    const prevD = (s) => s.length > 1 ? Math.round((last(s).v - s[s.length - 2].v) * 100) : null;
    const rp = series('rates', 'bist_repo'), rv = series('funding', 'IHBAP');
    if (on && (lv.asof || '').slice(0, 10) === today) { const cl = lv.closes || {}, ds = Object.keys(cl).sort(), pv = ds.length > 1 ? cl[ds[ds.length - 2]] : null, isT = ds[ds.length - 1] === today && (lv.asof || '').slice(0, 10) === today;
      put('BIST O/N repo · intraday', on.avg, on.min, on.max, on.vol / 1e9, isT && pv && isN(pv.avg) ? Math.round((on.avg - pv.avg) * 100) : null, (isT ? on.time.slice(0, 5) : dL((lv.asof || '').slice(0, 10))), 'Borsa İstanbul repo-reverse repo market, outright, 1-day, value ' + on.value + '; via finans.cnnturk.com (Foreks), delayed; read hourly 09:20–17:20'); }
    put('BIST O/N repo · close', last(rp) && last(rp).v, null, null, last(rv) ? last(rv).v / 1e9 : null, prevD(rp), last(rp) && dL(last(rp).d), 'Weighted average and volume of the previous session (EVDS)');
    const ib = series('mm_daily', 'PY_P06_ON'), ibv = series('mm_daily', 'PY_P03_ON'), lo = series('mm_on', 'PY_P04_ON'), hi = series('mm_on', 'PY_P05_ON');
    put('CBRT interbank O/N', last(ib) && last(ib).v, last(lo) && last(lo).v, last(hi) && last(hi).v, last(ibv) ? last(ibv).v / 1e6 : null, prevD(ib), last(ib) && dL(last(ib).d), 'Interbank TL deposit market at the CBRT, both-way volume');
    const da = series('mm_daily', 'PY_P06_ONI'), dlo = series('mm_on', 'PY_P04_ONI'), dhi = series('mm_on', 'PY_P05_ONI'), dacc = series('mm_on', 'PY_P07_ONI'), dbid = series('mm_on', 'PY_P10_ONI'), doff = series('mm_on', 'PY_P09_ONI');
    put('CBRT O/N deposit auction', last(da) && last(da).v, last(dlo) && last(dlo).v, last(dhi) && last(dhi).v, last(dacc) ? last(dacc).v / 1e6 : null, prevD(da), last(da) && dL(last(da).d),
      last(dbid) && last(doff) ? 'accepted volume; bids ' + N(last(dbid).v / 1e6, 0) + ' bn for a ' + N(last(doff).v / 1e6, 0) + ' bn auction' : '');
    const nb = tb.insertRow(), td = nb.insertCell(); td.colSpan = 7; td.className = 'mu'; td.style.whiteSpace = 'normal';
    const bid = last(dbid), off = last(doff), acc = last(dacc);
    td.textContent = bid && off ? 'Deposit auction ' + dL(last(dbid).d) + ': ' + N(bid.v / 1e6, 0) + ' bn bid against ' + N(off.v / 1e6, 0) + ' bn announced (' + N(bid.v / off.v, 2) + '×), ' + N((acc || {}).v / 1e6, 0) + ' bn accepted' + (acc && acc.v >= bid.v - 1 ? ' (all bids)' : '') + ': the surplus banks park at the CBRT overnight.' + (on && (lv.asof || '').slice(0, 10) !== today ? ' No intraday repo print yet today.' : '') : '';
  });
  dash.draw('mm-k-on', (e) => { const on = liveON(); e.textContent = on ? N(on.avg, 2) + '%' : '—'; });
  dash.draw('mm-k-on-c', (e) => { const on = liveON(), lv = MD().live || {}, af = last(series('rates', 'aofm')); e.textContent = on ? ((lv.asof || '').slice(0, 10) === today ? on.time.slice(0, 5) : dL((lv.asof || '').slice(0, 10))) + ' · ' + N(on.vol / 1e9, 0) + ' bn' + (af ? ' · ' + SN(Math.round((on.avg - af.v) * 100), 0) + ' bp vs AWFC' : '') : 'no print yet'; });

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
      const cmp = isN(r) ? (T <= 1 ? (Math.pow(1 + r / 100 * T, 1 / T) - 1) * 100 : (Math.pow(df(T), -1 / T) - 1) * 100) : null; // from the discount factor: a stub period makes the par rate differ from it
      cell(tr, N(cmp, 2) + '%', 'r mu');
      const a = ago && T <= 1.5 ? onEq(ago, T) : null, ch = isN(a) ? Math.round((onEq(df, T) - a) * 100) : null; tone(cell(tr, isN(ch) ? SN(ch, 0) : '—', 'r'), ch, true);
      const v = vi && T <= vi.lastT + 0.05 ? onEq(vi.f, T) : null; cell(tr, N(v, 2), 'r'); const bs = isN(v) ? Math.round((v - onEq(df, T)) * 100) : null; tone(cell(tr, isN(bs) ? SN(bs, 0) : '—', 'r mu'), bs);
      cell(tr, T <= 0.3 ? 'bills' : T <= 1.25 ? 'bills + bonds' : 'govt + spread', 'mu'); });
  });
  dash.draw('ois-xy', (host) => {
    const df = curveNow(), o = rows('ois_path')[0]; if (!df) { host.replaceChildren(); return; }
    const T = d3.range(1, 61).map((m) => m / 12), ago = o && o.ago ? pathDf(o.ago) : null, vi = viopDf();
    const S = [{ name: 'O/N equivalent, today', color: '#ffa028', width: 2, values: T.map((t) => ({ x: t, y: onEq(df, t) })) },
    ];
    if (ago) S.push({ name: 'O/N equiv., a month ago', color: '#8a8a8a', width: 1, dash: true, values: T.filter((t) => t <= 1.5).map((t) => ({ x: t, y: onEq(ago, t) })) });
    if (vi) S.push({ name: 'VİOP-implied O/N', color: '#2ee66b', width: 1.4, values: T.filter((t) => t <= vi.lastT + 0.05).map((t) => ({ x: t, y: onEq(vi.f, t) })) });
    TT.xy(host, S, { height: 170, xFmt: (v) => v < 1 ? Math.round(v * 12) + 'M' : Math.abs(v - Math.round(v)) < 0.01 ? Math.round(v) + 'Y' : N(v, 1) + 'Y', yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' });
  });
  dash.draw('ois-fwd', (tb) => {
    tb.replaceChildren(); const df = curveNow(); if (!df) return;
    const F = [['1M × 2M', 1 / 12, 2 / 12], ['2M × 3M', 2 / 12, 0.25], ['3M × 6M', 0.25, 0.5], ['6M × 9M', 0.5, 0.75], ['9M × 12M', 0.75, 1], ['1Y × 2Y', 1, 2], ['2Y × 3Y', 2, 3], ['3Y × 5Y', 3, 5]];
    const spot = onEq(df, 1 / 365 * 7);
    F.forEach(([k, a, b]) => { const f = (b - a <= 1 ? (df(a) / df(b) - 1) / (b - a) : Math.pow(df(a) / df(b), 1 / (b - a)) - 1) * 100, fo = 365 * (Math.pow(df(a) / df(b), 1 / (365 * (b - a))) - 1) * 100; const tr = tb.insertRow(); cell(tr, k, 'hi'); cell(tr, N(f, 2) + '%', 'r yl'); cell(tr, N(fo, 2) + '%', 'r');
      tone(cell(tr, SN(Math.round((fo - spot) * 100), 0), 'r'), fo - spot, true); });
  });
  dash.draw('ois-k-1y', (e) => { const df = curveNow(); e.textContent = df ? N(oisRate(df, 1), 2) + '%' : '—'; });
  dash.draw('ois-k-1y-c', (e) => { const df = curveNow(); if (!df) { e.textContent = ''; return; } const sl = onEq(df, 1) - onEq(df, 1 / 12); e.textContent = 'O/N equiv. ' + N(onEq(df, 1), 2) + '% · 1M–1Y ' + SN(Math.round(sl * 100), 0) + ' bp'; });

  // ======================= BTMM 5: money-market funds =======================
  // every TEFAS money-market fund from the fund universe (data/fund_all.txt, refreshed twice a day): mutual funds (YAT)
  // and pension funds (EMK). TLREF is compounded over each fund's own 1-month window, so ~0 bp = overnight repo less nothing.
  const tlWin = (from, to) => { const s = series('rates', 'tlref'); if (!s.length) return null; const a = Date.parse(from + 'T00:00:00Z'), z = Date.parse(to + 'T00:00:00Z'); let g = 1, k = s.length - 1;
    for (let t = z - 864e5; t >= a; t -= 864e5) { while (k > 0 && Date.parse(s[k].d) > t) k--; g *= 1 + s[k].v / 100 / 365; } return (g - 1) * 365 / ((z - a) / 864e5) * 100; };
  const mAgo = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() - n); return x.toISOString().slice(0, 10); };
  const MMF = () => rows('fund_all').filter((r) => /^Para Piyasası/.test(String(r.category || '')) && isN(r.size) && r.size > 0 && isN(r.r1m)).map((r) => {
    const d = iso(r.det_date) || today, f1 = mAgo(d, 1), f3 = mAgo(d, 3), n1 = (Date.parse(d) - Date.parse(f1)) / 864e5, n3 = (Date.parse(d) - Date.parse(f3)) / 864e5;
    const a1 = r.r1m * 365 / n1, tl = tlWin(f1, d);
    return { ...r, d, a1, a3: isN(r.r3m) ? r.r3m * 365 / n3 : null, tl, ex: isN(tl) ? a1 - tl : null };
  });
  // short name of a fund, and what src/mmx.js needs from this file
  const fName = (r) => String(r.name || '').replace(/ PORTFÖY| YÖNETİMİ| A\.Ş\.| PARA PİYASASI| \(TL\)| FONU| SERBEST/g, '').trim().slice(0, 22);
  window.TTmmf = { list: MMF, mix: (f) => mixOf(f), tl: tlWin, ago: mAgo, name: fName, avg: () => { const g = MMF().filter((r) => r.kind === 'YAT' && okY(r)), w = d3.sum(g, (r) => r.size); return w ? d3.sum(g, (r) => r.size * r.a1) / w : null; } };
  dash.draw('mmf-tbl', (tb) => {
    tb.replaceChildren(); const f = MMF().filter((r) => r.kind === 'YAT'); if (!f.length) { const td = tb.insertRow().insertCell(); td.colSpan = 8; td.className = 'mu'; td.textContent = 'No TEFAS data.'; return; }
    const aum = d3.sum(f, (r) => r.size);
    f.sort((a, b) => b.size - a.size).slice(0, 10 + Math.floor((+tb.dataset.fillh || 0) / 22)).forEach((r) => { const tr = tb.insertRow(); cell(tr, r.code, 'yl'); const c = cell(tr, fName(r), 'hi'); c.title = r.name + ' · data ' + dL(r.d);
      cell(tr, N(r.size / 1e9, 0), 'r'); cell(tr, N(r.size / aum * 100, 1) + '%', 'r mu'); cell(tr, N(r.a1, 1) + '%', 'r'); cell(tr, N(r.a3, 1) + '%', 'r mu');
      tone(cell(tr, isN(r.ex) ? SN(Math.round(r.ex * 100), 0) : '—', 'r'), r.ex); cell(tr, isN(r.investors) ? N(r.investors / 1e3, 0) + 'k' : '—', 'r mu'); });
  });
  const MIX = [['Reverse repo & money market', ['tr', 'r', 'tpp', 'bpp', 'btaa', 'btas']], ['Deposits & participation accounts', ['vm', 'vmtl', 'vmd', 'kh', 'khtl', 'khd']],
    ['Government bills & bonds, lease certificates', ['dt', 'db', 'hb', 'dot', 'eut', 'kba', 'kibd', 'kks', 'kkstl', 'kksd']], ['Corporate & bank paper', ['ost', 'fb', 'bb', 'osks', 'vdm']], ['Other', []]];
  const mixOf = (f) => { const tot = d3.sum(f, (r) => r.size), acc = MIX.map(() => 0);
    f.forEach((r) => String(r.alloc || '').split(';').forEach((kv) => { const [k, v] = kv.split(':'); const w = parseFloat(v); if (!k || !isFinite(w)) return; let i = MIX.findIndex((m) => m[1].includes(k)); if (i < 0) i = MIX.length - 1; acc[i] += r.size * w / 100; }));
    const cov = d3.sum(acc); return MIX.map((m, i) => ({ name: m[0], v: acc[i], sh: cov ? acc[i] / cov * 100 : null })).concat([{ tot, cov }]); };
  const okY = (r) => isN(r.a1) && r.a1 > 0 && r.a1 < 80;
// gap to TLREF over three months, points a year: one month is distorted when the overnight rate jumps (fund prices fall first)
  window.TTmmfEx = () => { const g = MMF().filter((r) => r.kind === 'YAT' && okY(r) && isN(r.a3) && r.a3 > 0 && r.a3 < 80).map((r) => ({ size: r.size, x: r.a3 - tlWin(mAgo(r.d, 3), r.d) })).filter((r) => isN(r.x)), w = d3.sum(g, (r) => r.size); return w ? Math.round(d3.sum(g, (r) => r.size * r.x) / w * 100) / 100 : null; };
  dash.draw('mmf-k', (box) => {
    const all = MMF(), f = all.filter((r) => r.kind === 'YAT'), pe = all.filter((r) => r.kind === 'EMK'); if (!f.length) { box.replaceChildren(); return; }
    const aum = d3.sum(f, (r) => r.size), g = f.filter(okY), ga = d3.sum(g, (r) => r.size), w = d3.sum(g, (r) => r.size * r.a1) / ga, gx = g.filter((r) => isN(r.ex)), ex = d3.sum(gx, (r) => r.size * r.ex) / d3.sum(gx, (r) => r.size);
    const top5 = d3.sum(f.slice().sort((a, b) => b.size - a.size).slice(0, 5), (r) => r.size) / aum, d1 = rows('mm_tbl').find((r) => /deposits ≤1M/.test(r.name || '')), pw = pe.filter(okY);
    kvGrid(box, [['Mutual MMF assets', 'TRY ' + N(aum / 1e12, 2) + ' tn', f.length + ' funds · top 5 hold ' + N(top5 * 100, 0) + '% · ' + N(d3.sum(f, (r) => r.investors || 0) / 1e6, 1) + ' mn investors'],
      ['AUM-weighted yield, 1M', N(w, 1) + '%', SN(Math.round(ex * 100), 0) + ' bp vs TLREF' + (d1 ? ' · ' + SN(Math.round((w - d1.value) * 100), 0) + ' bp vs ≤1M deposit rate' : ''), ex],
      ['Pension MMF assets', 'TRY ' + N(d3.sum(pe, (r) => r.size) / 1e9, 0) + ' bn', pe.length + ' pension funds · yield ' + (pw.length ? N(d3.sum(pw, (r) => r.size * r.a1) / d3.sum(pw, (r) => r.size), 1) + '%' : '—')],
      ['Left out of yield', N(f.length - g.length, 0), N((aum - ga) / 1e9, 1) + ' bn: negative or implausible 1-month return']]);
  });
  dash.draw('mmf-mix', (tb) => {
    tb.replaceChildren(); const f = MMF().filter((r) => r.kind === 'YAT'); if (!f.length) return; const m = mixOf(f), info = m.pop();
    m.forEach((x) => { if (!x.v) return; const tr = tb.insertRow(); cell(tr, x.name, 'hi'); cell(tr, N(x.sh, 1) + '%', 'r yl'); cell(tr, N(x.v / 1e9, 0), 'r'); });
    const tr = tb.insertRow(), td = tr.insertCell(); td.colSpan = 3; td.className = 'mu'; td.style.whiteSpace = 'normal'; td.textContent = 'Latest TEFAS portfolio breakdown of each fund, weighted by assets; covers ' + N(info.cov / info.tot * 100, 0) + '% of assets.';
  });

  // ======================= LIQ: Treasury account & autonomous factors =======================
  const AB = [['AB_A25', 'Public-sector deposits at the CBRT (Treasury account)', 'drain'], ['AB_A17', 'Currency in circulation', 'drain'], ['AB_A19', 'Required reserves, blocked', 'drain']];
  const chg = (s, n) => s.length > n ? last(s).v - s[s.length - 1 - n].v : null;
  dash.draw('liq-auto', (tb) => {
    tb.replaceChildren(); AB.forEach(([k, name, kind]) => { const s = series('mm_on', k); if (!s.length) return; const tr = tb.insertRow(); cell(tr, name, 'hi'); cell(tr, N(last(s).v / 1e6, 0), 'r yl');
      [1, 5, 21].forEach((n) => { const c = chg(s, n); const v = isN(c) ? Math.round(c / 1e6) : null; tone(cell(tr, isN(v) ? SN(v, 0) : '—', 'r'), v, kind === 'drain'); }); cell(tr, dL(last(s).d), 'mu'); });
  });
  dash.draw('liq-tga', (host) => {
    const s = series('mm_on', 'AB_A25').slice(-260); if (!s.length) { host.innerHTML = '<div class="tt-empty">No data yet.</div>'; return; }
    TT.chart(host, [{ name: 'Public-sector TL deposits at the CBRT, bn TRY', color: '#ffa028', width: 1.8, values: s.map((x) => ({ x: D(x.d), y: x.v / 1e6 })) }, { name: 'Currency in circulation, bn TRY', color: '#3cc8f0', width: 1.2, values: series('mm_on', 'AB_A17').slice(-260).map((x) => ({ x: D(x.d), y: x.v / 1e6 })) }],
      { height: 200, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn' });
  });

  // ======================= LIQ 7: reserve requirements =======================
  // CBRT reserve data set (TRZK verileri.xlsx: liabilities by maturity, required and held, weighted ratios; about a month
  // behind) + ratio table (zko.pdf) + remuneration rule; the periods since the last published one are rolled forward on
  // the two-week cycle and the TL requirement estimated from the weekly deposits subject to reserves (EVDS, zk_w).
  const addD = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const BK = ['Demand & current', 'Deposits ≤1M', 'Deposits ≤3M', 'Deposits ≤6M', 'Deposits ≤1Y', 'Deposits >1Y', 'Other ≤1Y', 'Other ≤3Y', 'Other >3Y'];
  const TLI = [2, 3, 4, 5, 6, 7, 11, 12, 13]; // bucket → column of the TL ratio row (KKM and the funds-from-abroad columns have no bucket of their own)
  const EVB = ['TLDTHVADE_KB1', 'TLDTHVADE_KB2', 'TLDTHVADE_KB3', 'TLDTHVADE_KB4', 'TLDTHVADE_KB5', 'TLDTHVADE_KB5'];
  function RR() {
    const rr = MD().rr || {}, tm = rr.tl_maint || [], fm = rr.fx_maint || [], wa = rr.wavg || [], L = rr.tl_liab || {}, F = rr.fx_liab || {};
    const pub = tm[tm.length - 1]; if (!pub) return null;
    const tr = (rr.tl_ratios || {}).values || [], ratio = (i) => tr.length === 14 ? tr[TLI[i]] : null;
    const lr = (L.rows || []).find((r) => r[0] === pub[0]) || (L.rows || []).slice(-1)[0], base = lr ? lr.slice(4, 13) : [];
    const fr = (F.rows || []).find((r) => r[0] === pub[0]) || (F.rows || []).slice(-1)[0], fbase = fr ? fr.slice(4, 13) : [];
    const fv = (rr.fx_ratios || {}).values || [], fo = fv.length === 9 ? 1 : 0, fxr = (i) => fv.length >= 8 ? (i <= 1 ? fv[fo] : i <= 5 ? fv[fo + 1] : null) : null;
    // weekly deposits subject to reserves, by maturity (EVDS, thousand TRY), keyed by Friday
    const W = {}; rows('zk_w').forEach((r) => { const d = iso(r.tarih); if (d) W[d] = r; });
    const est = (calc) => { const a = W[pub[0]], z = W[calc]; if (!a || !z || base.length < 6) return null; let dlt = 0;
      for (let i = 0; i < 6; i++) { const k = EVB[i], r = ratio(i); if (!isN(a[k]) || !isN(z[k]) || !isN(r) || !isN(base[i]) || a[k] <= 0) return null; dlt += r / 100 * base[i] * (z[k] / a[k] - 1); }
      return pub[3] + dlt; };
    const per = []; for (let k = 0; k < 8; k++) { const calc = addD(pub[0], 14 * k), st = addD(calc, 14), en = addD(st, 13); if (st > addD(today, 14)) break; per.push({ calc, st, en, k, req: k === 0 ? pub[3] : est(calc), held: k === 0 ? pub[4] : null }); }
    const cur = per.find((p) => p.st <= today && p.en >= today) || per[per.length - 1];
    const wk = Object.keys(W).sort(), lw = W[wk[wk.length - 1]];
    return { rr, tm, fm, wa, pub, per, cur, base, fbase, ratio, fxr, lw, lwd: wk[wk.length - 1], W };
  }
  const remNow = () => { const rr = MD().rr || {}, rules = Array.isArray(rr.tl_rem) ? rr.tl_rem : [], notes = rr.tl_rem_notes || {};
    const on = (d) => rules.find((x) => x.from <= d && (!x.to || x.to >= d)); const dep = (x) => x && (x.rules.find((q) => !q.note || /mevduat/.test(notes[q.note] || 'mevduat')) || x.rules[0]);
    return { rules, notes, cur: on(today), nxt: rules.filter((x) => x.from > today).pop(), dep }; };
  const ruleTxt = (x, notes) => x ? x.rules.map((q) => (q.base === 'AWFC' ? 'AWFC' : 'policy') + ' × ' + N(q.factor, 2) + (q.note && notes[q.note] ? (/1 yıldan uzun vadeli diğer/.test(notes[q.note]) ? ' on non-deposit >1Y' : /mevduat/.test(notes[q.note]) ? ' on deposits' : '') : '')).join(' · ') : '—';
  dash.draw('rr-k', (box) => {
    const R = RR(); if (!R) { box.replaceChildren(); return; }
    const af = last(series('rates', 'aofm')), M = remNow(), dq = M.dep(M.cur), rem = dq && af ? af.v * dq.factor : null, c = R.cur, f = R.fm[R.fm.length - 1], w = R.wa[R.wa.length - 1];
    const day = Math.round((Date.parse(today) - Date.parse(c.st)) / 864e5) + 1, req = isN(c.req) ? c.req : R.pub[3];
    const r3 = R.ratio(2);
    kvGrid(box, [['Maintenance period', dL(c.st) + ' – ' + dL(c.en), 'day ' + Math.min(14, Math.max(1, day)) + '/14 · liabilities of ' + dL(c.calc)],
      ['TL required, now', 'TRY ' + N(req / 1e6, 2) + ' tn', (c.k === 0 ? 'published' : isN(c.req) ? 'estimate' : 'last published') + ' · published ' + N(R.pub[3] / 1e6, 2) + ' tn on ' + dL(R.pub[0])],
      ['FX required', f ? 'TRY ' + N(f[3] / 1e6, 2) + ' tn eq.' : '—', f ? 'published ' + dL(f[0]) + ' · held $' + N(f[4] / 1e3, 0) + ' bn FX + $' + N(f[5] / 1e3, 0) + ' bn gold' : ''],
      ['Avg ratio TL / FX', w ? N(w[3], 1) + '% / ' + N(w[4], 1) + '%' : '—', w ? 'liabilities of ' + dL(w[0]) : ''],
      ['TL remuneration now', isN(rem) ? N(rem, 2) + '%' : '—', dq ? 'AWFC ' + (af ? N(af.v, 2) + '% ' : '') + '× ' + N(dq.factor, 2) + ' on deposits' : ''],
      ['Next change', M.nxt ? dL(M.nxt.from) : 'none announced', M.nxt ? ruleTxt(M.nxt, M.notes).replace(/AWFC × 0\.90 on deposits · /, 'deposits unchanged · ') : ''],
      ['Interest per period', isN(rem) ? 'TRY ' + N(req * rem / 100 * 14 / 365 / 1e3, 0) + ' bn' : '—', 'liquidity injected every 2 weeks'],
      ['Reserve cost, ≤3M dep.', isN(rem) && isN(r3) && af ? N(r3 / 100 * (af.v - rem) * 100, 0) + ' bp' : '—', isN(r3) ? N(r3, 0) + '% × (AWFC − remuneration)' : '']]);
  });
  window.TTrr = () => { const R = RR(); if (!R) return null; const M = remNow(), dq = M.dep(M.cur), af = last(series('rates', 'aofm')); return { ratio: R.ratio, rem: dq && af ? af.v * dq.factor : null, req: isN(R.cur.req) ? R.cur.req : R.pub[3], est: R.cur.k > 0, en: R.cur.en }; };
  dash.draw('rr-per', (tb) => {
    tb.replaceChildren(); const R = RR(); if (!R) { const td = tb.insertRow().insertCell(); td.colSpan = 8; td.className = 'mu'; td.textContent = 'Waiting for the reserve-requirement feed.'; return; }
    const pubs = R.tm.slice(-4).reverse().map((t) => { const f = R.fm.find((x) => x[0] === t[0]), w = R.wa.find((x) => x[0] === t[0]); return { calc: t[0], st: t[1], en: t[2], req: t[3], held: t[4], f, w, pub: true }; });
    const rowsP = R.per.filter((p) => p.k > 0).reverse().concat(pubs);
    rowsP.forEach((p) => { const tr = tb.insertRow(), isC = p.st <= today && p.en >= today; if (isC) tr.style.background = 'rgba(255,160,40,0.12)';
      cell(tr, dL(p.st) + ' – ' + dL(p.en), isC ? 'yl' : 'hi'); cell(tr, dL(p.calc), 'mu'); cell(tr, p.pub ? 'published' : p.st > today ? 'next · est.' : isC ? 'current · est.' : 'estimate', p.pub ? 'mu' : 'yl');
      cell(tr, isN(p.req) ? N(p.req / 1e6, 3) : '—', 'r'); cell(tr, isN(p.held) ? N(p.held / 1e6, 3) : '—', 'r mu');
      const sp = isN(p.held) && isN(p.req) ? (p.held - p.req) / 1e3 : null; tone(cell(tr, isN(sp) ? SN(sp, 0) : '—', 'r'), sp);
      cell(tr, p.w ? N(p.w[3], 2) + '%' : '—', 'r mu'); cell(tr, p.f ? N((p.f[4] + p.f[5]) / 1e3, 1) : '—', 'r mu'); });
  });
  dash.draw('rr-tl', (tb) => {
    tb.replaceChildren(); const R = RR(); if (!R || R.base.length < 9) { const td = tb.insertRow().insertCell(); td.colSpan = 7; td.className = 'mu'; td.textContent = 'Waiting for the reserve data set (liabilities by maturity).'; return; }
    const tot = d3.sum(R.base.filter(isN)), ftot = d3.sum(R.fbase.filter(isN)); let sreq = 0;
    const a = R.W[R.pub[0]], z = R.W[R.cur.calc] || R.lw;
    BK.forEach((name, i) => { const b = R.base[i], r = R.ratio(i), q = isN(b) && isN(r) ? b * r / 100 : null; if (isN(q)) sreq += q; const tr = tb.insertRow(); cell(tr, name, 'hi');
      cell(tr, N(b / 1e3, 0), 'r'); cell(tr, isN(r) ? N(r, 1) + '%' : '—', 'r yl'); cell(tr, isN(q) ? N(q / 1e3, 0) : '—', 'r');
      const g = i < 6 && a && z && isN(a[EVB[i]]) && a[EVB[i]] > 0 ? (z[EVB[i]] / a[EVB[i]] - 1) * 100 : null; tone(cell(tr, isN(g) && i !== 5 ? SN(g, 1) + '%' : i === 5 ? 'in ≤1Y' : '—', 'r mu'), i === 5 ? null : g);
      const fb = R.fbase[i], fr = R.fxr(i); cell(tr, isN(fb) ? N(fb / 1e3, 0) : '—', 'r'); cell(tr, isN(fr) ? N(fr, 0) + '%' : '—', 'r mu'); });
    const tr = tb.insertRow(); cell(tr, 'Abroad, KKM, other', 'mu').title = 'Funds from abroad (14–20%), FX-protected accounts (22–40%) and exemptions: the requirement beyond the bucket ratios'; cell(tr, '', ''); cell(tr, '', ''); tone(cell(tr, SN((R.pub[3] - sreq) / 1e3, 0), 'r mu'), 0); cell(tr, '', ''); cell(tr, '', ''); cell(tr, '', '');
    const t2 = tb.insertRow(); t2.style.fontWeight = '600'; cell(t2, 'Total, ' + dL(R.pub[0]), 'hi'); cell(t2, N(tot / 1e3, 0), 'r'); cell(t2, R.wa.length ? N(R.wa[R.wa.length - 1][3], 1) + '%' : '', 'r yl'); cell(t2, N(R.pub[3] / 1e3, 0), 'r'); cell(t2, '', ''); cell(t2, N(ftot / 1e3, 0), 'r'); cell(t2, R.wa.length ? N(R.wa[R.wa.length - 1][4], 1) + '%' : '', 'r mu');
  });
  dash.draw('rr-tl-note', (p) => { const rr = MD().rr || {}, r = rr.tl_ratios, f = rr.fx_ratios, R = RR();
    p.textContent = (r ? 'TL ratios: communiqué ' + r.communique + ' (from ' + dL(r.from) + '); ' : '') + (f ? 'FX: ' + f.communique + ' (from ' + dL(f.from) + '), FX other-liability ratios by maturity on the CBRT table. ' : '')
      + 'Funds from abroad carry 14–20% and FX-protected accounts 22–40%, so the residual row is the requirement beyond the bucket ratios. Deposit change: EVDS deposits subject to reserves, ' + (R ? dL(R.pub[0]) + ' → ' + dL(R.W[R.cur.calc] ? R.cur.calc : R.lwd) : '') + '.'; });
  dash.draw('rr-ch', (host) => {
    const R = RR(); if (!R) { host.innerHTML = '<div class="tt-empty">No data yet.</div>'; return; }
    const S = [{ name: 'TL required, tn', color: '#ffa028', width: 1.8, step: true, values: R.tm.map((t) => ({ x: D(t[1]), y: t[3] / 1e6 })) },
      { name: 'TL held (average), tn', color: '#3cc8f0', width: 1.2, step: true, values: R.tm.map((t) => ({ x: D(t[1]), y: t[4] / 1e6 })) },
      { name: 'Estimate since', color: '#ffa028', width: 1.4, dash: true, step: true, values: [R.per[0]].concat(R.per.slice(1).filter((p) => isN(p.req))).map((p) => ({ x: D(p.st), y: p.req / 1e6 })) },
      { name: 'FX required, TRY tn eq.', color: '#a78bfa', width: 1.2, step: true, values: R.fm.map((t) => ({ x: D(t[1]), y: t[3] / 1e6 })) }];
    TT.chart(host, S, { height: 190, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 3) + ' tn' });
  });
  dash.draw('rr-blk', (host) => {
    const s = rows('zk_w').filter((r) => isN(r.BL071)).map((r) => ({ d: iso(r.tarih), tl: r.BL071 / 1e9, fx: isN(r.BL087) ? r.BL087 / 1e9 : null })).sort((a, b) => a.d < b.d ? -1 : 1).slice(-110);
    if (!s.length) { host.innerHTML = '<div class="tt-empty">Weekly CBRT balance sheet: waiting for the evening EVDS run.</div>'; return; }
    TT.chart(host, [{ name: 'Blocked reserve accounts at the CBRT, TL, tn', color: '#ffa028', width: 1.6, values: s.map((x) => ({ x: D(x.d), y: x.tl })) }, { name: 'FX and gold, TRY tn eq.', color: '#a78bfa', width: 1.2, values: s.filter((x) => isN(x.fx)).map((x) => ({ x: D(x.d), y: x.fx })) }],
      { height: 150, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn' });
  });

  // ======================= LIQ: liquidity calendar =======================
  const wd = (d) => { const x = new Date(d + 'T00:00:00Z'); while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  function calendar() {
    const ev = [], end = new Date(Date.parse(today) + 100 * 864e5).toISOString().slice(0, 10), inR = (d) => d && d >= today && d <= end;
    const o = rows('ois_path')[0]; ((o && o.now && o.now.meets) || []).filter((m) => m.official).forEach((m) => inR(m.date) && ev.push([m.date, 'MPC', 'CBRT rate decision (14:00)', null, 'hi']));
    const hz = json('hazine') || {}, st = hz.strategy || {};
    (st.calendar || []).forEach((c) => { if (inR(c.date)) ev.push([c.date, 'Auction', (c.desc || 'DİBS') + ' ' + (c.method === 'Direct sale' ? 'direct sale' : 'auction') + ', settles ' + dL(c.value), null, 'yl']); });
    (st.redemptions || []).forEach(([d, mkt, pub, tot]) => { if (inR(d) && tot / 1e3 >= 2) ev.push([d, 'Redemption', 'Treasury domestic debt payment (market ' + N(mkt / 1e3, 1) + ' bn, public ' + N(pub / 1e3, 1) + ' bn)', tot / 1e3, 'up', mkt / 1e3]); });
    const tm = ((MD().rr || {}).tl_maint || []).slice(-1)[0];
    if (tm) for (let i = 1; i < 12; i++) { const c = addD(tm[0], 14 * i), st = addD(c, 14); if (inR(st)) ev.push([st, 'Reserves', 'Reserve maintenance period ' + dL(st) + '–' + dL(addD(st, 13)) + ' starts (liabilities of ' + dL(c) + ')', null, 'mu']); }
    for (let i = 0; i < 5; i++) { const b = new Date(Date.parse(today.slice(0, 8) + '01T00:00:00Z')); b.setUTCMonth(b.getUTCMonth() + i); const y = b.getUTCFullYear(), m = b.getUTCMonth() + 1, mm = String(m).padStart(2, '0');
      const cpi = wd(`${y}-${mm}-03`); if (inR(cpi)) ev.push([cpi, 'Data', 'CPI (TÜİK, 10:00)', null, 'hi']);
      const kdv = wd(`${y}-${mm}-26`); if (inR(kdv)) ev.push([kdv, 'Tax', 'VAT, withholding and SCT payments (26th): liquidity drain into the Treasury account', null, 'dn']);
      if ([2, 5, 8, 11].includes(m)) { const g = wd(`${y}-${mm}-17`); if (inR(g)) ev.push([g, 'Tax', 'Provisional corporate/income tax (17th)', null, 'dn']); }
      const me = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); let mw = me; while ([0, 6].includes(new Date(mw + 'T00:00:00Z').getUTCDay())) mw = new Date(Date.parse(mw + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
      if (inR(mw)) ev.push([mw, 'Month-end', 'Month-end: social security premiums, window dressing' + (m % 3 === 0 ? ', quarter-end' : ''), null, 'mu']); }
    return ev.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  }
  window.TTliqCal = calendar;
  dash.draw('liq-cal', (tb) => {
    tb.replaceChildren(); const ev = calendar(); if (!ev.length) return; let lastD = null;
    const n = 25 + Math.floor((+tb.dataset.fillh || 0) / 24), cut = ev.slice(0, n), mp = ev.find((x) => x[1] === 'MPC'); if (mp && !cut.includes(mp)) cut[cut.length - 1] = mp; // the next rate decision always shows
    cut.forEach(([d, k, t, amt, cls]) => { const tr = tb.insertRow(); if (d === today) tr.style.background = 'rgba(255,160,40,0.12)'; const wk = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T00:00:00Z').getUTCDay()];
      cell(tr, d === lastD ? '' : wk + ' ' + dL(d), 'mu'); cell(tr, k, cls); cell(tr, t, '').style.whiteSpace = 'normal'; cell(tr, isN(amt) ? N(amt, 1) : '', 'r'); lastD = d; });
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
  window.TTus = () => { const R = US().rates || {}, s = (R.SOFR || []).slice(-1)[0], e = (R.EFFR || []).slice(-1)[0], g = US().tga || [], l = g[g.length - 1], p = l && g.filter((x) => x[0] <= addD(l[0], -28)).pop(); return s && e ? { sofr: s.r, r: e.r, lo: e.lo, hi: e.hi, tga4: l && p ? l[1] - p[1] : null } : null; };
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
      tone(cell(tr, isN(r.d1) ? SN(r.d1, 1) : '—', 'r'), r.d1, true); tone(cell(tr, isN(r.w1) ? SN(r.w1, 1) : '—', 'r'), r.w1, true); cell(tr, String(r.note || ''), 'mu').style.whiteSpace = 'normal'; });
  });
})();
