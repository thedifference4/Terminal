// Fixed Income › GOVT 1–2: what moved on the last day against how much it usually moves, and what is coming in the next weeks.
(function () {
  const DAY = 864e5, isN = (v) => typeof v === 'number' && isFinite(v), pT = (s) => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z');
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''], minus: '−' }), N = (v, d) => isN(v) ? L.format(',.' + (d || 0) + 'f')(v) : '—';
  const SN = (v) => { if (!isN(v)) return '—'; const t = N(Math.abs(v), 0); return (t === '0' ? '' : v > 0 ? '+' : '−') + t; };
  const cell = (tr, t, c) => { const td = tr.insertCell(); td.textContent = t; if (c) td.className = c; return td; };
  // series: [{d, v}] in %, k = 100, or in bp, k = 1. Last level, change over the previous reading and over 7 days, size of a usual day
  function mv(name, S, k, unit, go) {
    S = S.filter((x) => isN(x.v)).sort((a, b) => a.d < b.d ? -1 : 1); const n = S.length, l = S[n - 1]; if (!l) return null; const p = S[n - 2], w = S.filter((x) => pT(x.d) <= pT(l.d) - 7 * DAY).pop(), ok = (x, m) => x && pT(l.d) - pT(x.d) <= m * DAY;
    const ch = []; for (let i = Math.max(1, n - 121); i < n - 1; i++) if (pT(S[i].d) - pT(S[i - 1].d) <= 4 * DAY) ch.push((S[i].v - S[i - 1].v) * k); // without the last day, so a big day does not hide itself
    const usual = ch.length >= 20 ? Math.max(1, d3.median(ch, Math.abs) * 1.48) : null, d1 = ok(p, 5) ? (l.v - p.v) * k : null;
    return { name, lvl: unit === '%' ? N(l.v, 2) + '%' : N(l.v, 0) + ' bp', d1, d7: ok(w, 11) ? (l.v - w.v) * k : null, usual, z: usual && isN(d1) ? d1 / usual : null, d: l.d, go };
  }
  function moves() {
    const H = rows('fi_hist'), out = [], ten = (t) => H.filter((r) => r.tenor === t).map((r) => ({ d: r.date, v: r.yield }));
    out.push(mv('Lira 2Y yield', ten('2Y'), 100, '%'), mv('Lira 7Y yield', ten('7Y'), 100, '%'));
    const by = {}; rows('fi_bhist').forEach((r) => { (by[r.isin] = by[r.isin] || []).push({ d: r.date, v: r.y }); });
    const B = rows('fi_bonds').filter((b) => b.type === 'Bond' && b.years >= 0.5 && by[b.isin]).map((b) => mv(b.isin, by[b.isin], 100, '%', b.isin)).filter((x) => x && isN(x.z)).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)); if (B[0]) out.push(Object.assign(B[0], { name: 'Bond that moved most: ' + B[0].name }));
    const T = window.TTtreas, E = T ? T.euroSpread() : null; if (E) out.push({ name: 'Dollar eurobond spread, median', lvl: N(E.v, 0) + ' bp', d1: E.d1, d7: E.d7, usual: null, z: null, d: E.d });
    out.push(mv('Overnight rate, TLREF', rows('rates').map((r) => ({ d: r.tarih, v: r.tlref })), 100, '%'), mv('Türkiye CDS 5Y', rows('cds_hist').filter((r) => r.country === 'Turkey').map((r) => ({ d: r.date, v: r.bp })), 1, 'bp'));
    // the live quote and changes of the WB page; the usual day comes from the Treasury's daily curve, whose last point is yesterday's close
    const U = mv('US Treasury 10Y', rows('ust_par').filter((r) => /^\d{4}-/.test(String(r.date))).map((r) => ({ d: r.date, v: r['10Y'] })), 100, '%'), u = rows('ust').find((r) => r.tenor === '10Y'); if (u && isN(u.yield) && u.date && (!U || u.date >= U.d)) out.push({ name: 'US Treasury 10Y', lvl: N(u.yield, 2) + '%', d1: u.chg_1d, d7: u.chg_1w, usual: U ? U.usual : null, z: U && U.usual && isN(u.chg_1d) ? u.chg_1d / U.usual : null, d: u.date }); else out.push(U);
    // single figures that used to stand in a strip of their own
    const live = (window.TTtrLive ? window.TTtrLive() : []).find((r) => r.tenor === '10Y'); if (live) out.splice(2, 0, { name: 'Lira 10Y benchmark, CNBC', lvl: N(live.yield, 2) + '%', d1: live.chg, d7: live.chg7, usual: null, z: null, d: live.date });
    const X = rows('fi_matrix'), a = X.find((r) => r.tenor === '3M'), b = X.find((r) => r.tenor === '2Y'), df = (k) => a && b && isN(a[k]) && isN(b[k]) ? b[k] - a[k] : null, h2 = H.length ? H.map((r) => r.date).sort().pop() : null; if (a && b && h2) out.splice(live ? 3 : 2, 0, { name: 'Slope, 3M to 2Y', lvl: SN((b.yield - a.yield) * 100) + ' bp', d1: df('chg_1d'), d7: df('chg_1w'), usual: null, z: null, d: h2 });
    const q = rows('fi_liq'), l = q[q.length - 1]; if (l) out.push({ name: 'CBRT net funding, TRY bn', lvl: SN(l.net_bn), d1: null, d7: null, usual: null, z: null, d: l.date, say: l.net_bn > 0 ? 'banks short of cash' : 'cash surplus' });
    const nr = rows('nonres').filter((r) => isN(r.gdds_stock)).sort((x, y) => x.tarih < y.tarih ? -1 : 1).pop(); if (nr) out.push({ name: 'Foreigners’ lira bonds', lvl: '$' + N(nr.gdds_stock / 1000, 1) + ' bn', d1: null, d7: null, t7: isN(nr.gdds_flow) ? (nr.gdds_flow < 0 ? '−' : '+') + '$' + N(Math.abs(nr.gdds_flow)) + ' mn' : '—', c7: nr.gdds_flow, usual: null, z: null, d: nr.tarih });
    return out.filter(Boolean).map((r) => Object.assign(r, { big: isN(r.z) && Math.abs(r.z) >= 2 && Math.abs(r.d1) >= 3 }));
  }
  const today = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
  function ahead() {
    const t = today(), end = new Date(pT(t) + 35 * DAY).toISOString().slice(0, 10), T = window.TTtreas, out = [], add = (d, what, size, c) => { if (d >= t && d <= end) out.push({ d, what, size, c }); };
    if (T) { T.coming().forEach((x) => { if (/auction/i.test(x.c.method)) add(x.c.date, 'Auction: ' + x.c.desc + ', ' + x.tenor + (x.isin ? ' · ' + x.isin : ''), isN(x.now) ? N(x.now, 2) + (x.k === 'cpi' ? '% real' : '% now') : '', 'yl'); });
      const S = {}; T.coming().forEach((x) => { if (!/auction/i.test(x.c.method)) (S[x.c.date] = S[x.c.date] || []).push(x.c.desc); }); Object.keys(S).forEach((d) => add(d, 'Direct sale: ' + Array.from(new Set(S[d])).join(', '), ''));
      T.redemptions().forEach((r) => { if (r[3] >= 20000) add(r[0], 'Treasury repays domestic debt', 'TRY ' + N(r[3] / 1e3) + ' bn'); }); }
    rows('ppk_takvim').forEach((r) => add(String(r.tarih), 'Central Bank rate decision', '', 'hi'));
    if (window.TTbondTax) add(window.TTbondTax.until, 'Last day to buy lira bonds at ' + window.TTbondTax.bond + '% withholding tax, unless extended', '', 'hi');
    out.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0); const cut = out.slice(0, 11), mpc = out.find((x) => /rate decision/.test(x.what)); if (mpc && !cut.includes(mpc)) cut[10] = mpc; return cut;
  }
  dash.draw('td-mv', (tb) => { tb.replaceChildren(); moves().forEach((r) => { const tr = tb.insertRow(); if (r.go) { tr.className = 'mk-go'; tr.title = 'Open its card'; tr.onclick = () => { if (window.TTshow) window.TTshow('fixed', 'YAS'); if (window.TTbondPick) window.TTbondPick(r.go); }; }
    const big = r.big, bp = (v) => { const c = cell(tr, SN(v), 'r'); if (isN(v) && Math.abs(v) >= 0.5) c.classList.add(v > 0 ? 'dn' : 'up'); return c; };
    cell(tr, r.name, 'hi'); cell(tr, r.lvl, 'r yl'); const c = bp(r.d1); if (big) c.style.fontWeight = '700'; cell(tr, isN(r.usual) ? '±' + N(r.usual) : '—', 'r mu'); cell(tr, r.say ? r.say : !isN(r.z) ? '' : big ? 'large move' : 'normal', big ? 'yl' : 'mu'); if (r.t7) cell(tr, r.t7, 'r ' + (r.c7 >= 0 ? 'up' : 'dn')); else bp(r.d7); cell(tr, TT.dt(r.d), 'mu'); }); });
  dash.draw('td-sum', (el) => { const M = moves(), Z = M.filter((r) => isN(r.z)); if (!Z.length) { el.textContent = 'Not enough price history yet.'; return; } const big = Z.filter((r) => r.big).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)), b = document.createElement('b'); b.style.color = '#ffd23c'; el.replaceChildren();
    if (!big.length) { b.textContent = 'A normal day. '; el.append(b, 'Nothing here moved much more than it usually does.'); return; }
    b.textContent = big.length === 1 ? 'One large move. ' : big.length + ' large moves. '; el.append(b, big.map((r) => r.name.replace('Bond that moved most: ', '') + ' ' + SN(r.d1) + ' bp (usual day ±' + N(r.usual) + ')').join('; ') + '.' + (Z.length > big.length ? ' The rest was normal.' : '')); });
  dash.draw('td-up', (tb) => { tb.replaceChildren(); const A = ahead(), t = pT(today()); if (!A.length) { const c = cell(tb.insertRow(), 'Nothing scheduled in the next five weeks in the calendars this page knows.', 'mu'); c.colSpan = 4; return; }
    A.forEach((x) => { const n = Math.round((pT(x.d) - t) / DAY), tr = tb.insertRow(); cell(tr, TT.dt(x.d), 'mu'); cell(tr, n === 0 ? 'today' : n === 1 ? 'tomorrow' : n + ' days', 'mu'); const c = cell(tr, x.what, x.c || ''); c.style.whiteSpace = 'normal'; cell(tr, x.size, 'r'); }); });
})();
