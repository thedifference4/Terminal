// TÜİK · HMB section, public finance page (uk): the Treasury and Finance Ministry's budget, debt and
// external debt statistics as published through CBRT EVDS (categories 1503, 1505, 4503, 4004).
// Uses the on-demand data layer of page 4 (window.F45); data live in data45/bie_<group>.json.
(function () {
  const F = window.F45; if (!F) return;
  const { D, S, near, yago, yoy, roll, lastN, N, SG, ML, MY, QL, QY, LN, STK, ln, C, PAL, tone, heatBg, isN, msg, PD, store, hidden } = F;
  const M = { tipDate: ML, xFmt: MY }, Q = { tipDate: QL, xFmt: QY };
  const GEL = 'kbmgel', GID = 'kbmgid', GEN = 'kbgen', ICB = 'kbicborc', GDP = 'gsyhhrccar', CPI = 'tukfiy2003', DH = 'dibspiydeg', DV = 'dibsvade', EB = 'ebondpiydeg', BB = 'brutdbborclu', ND = 'netdisborc', DC = 'brutdbdovkomp';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const elm = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const g = (code) => S(code.startsWith('GEL') ? GEL : GID, 'KB.' + code);
  // monthly budget items, thousand TL → bn TL
  const bn = (s) => s.map((p) => ({ x: p.x, d: p.d, y: p.y / 1e6 }));
  const sub = (a, b) => { const m = new Map(b.map((p) => [p.d, p.y])); return a.map((p) => isN(m.get(p.d)) ? { x: p.x, d: p.d, y: p.y - m.get(p.d) } : null).filter(Boolean); };
  const div = (a, b, k) => { const m = new Map(b.map((p) => [p.d, p.y])); return a.map((p) => m.get(p.d) ? { x: p.x, d: p.d, y: p.y / m.get(p.d) * (k || 100) } : null).filter(Boolean); };
  const since = (s, d) => s.filter((p) => p.d >= d);
  const bal = () => sub(g('GEL001'), g('GID001')), pbal = () => sub(g('GEL001'), g('GID002'));
  // nominal GDP, 4-quarter sum (thousand TL), keyed by the last month of each quarter; later months use the latest
  function gdp4() {
    const q = S(GDP, 'GSYIH20.BY.B1GQ'); const r = roll(q, 4); const m = new Map();
    r.forEach((p) => { const d = PD(p.d); d.setUTCMonth(d.getUTCMonth() + 2); m.set(d.toISOString().slice(0, 7), p.y); });
    const ks = Array.from(m.keys()).sort();
    return (d) => { const k = d.slice(0, 7); let best = null; for (const x of ks) { if (x <= k) best = m.get(x); else break; } return best; };
  }
  const pGDP = (s12) => { const f = gdp4(); return s12.map((p) => { const v = f(p.d); return v ? { x: p.x, d: p.d, y: p.y / v * 100 } : null; }).filter(Boolean); };
  const cpi = () => S(CPI, 'GENENDEKS.T1');
  // real y/y growth of a flow: nominal growth deflated by CPI growth over the same months
  const real = (nom, c) => { const m = new Map(c.map((p) => [p.d, p.y])); return nom.map((p) => { const a = m.get(p.d), b = near(c, yago(p.x), 20); return a && b ? { x: p.x, d: p.d, y: ((1 + p.y / 100) / (a / b.y) - 1) * 100 } : null; }).filter(Boolean); };
  const ytd = (s) => { const out = []; let y = null, acc = 0; s.forEach((p) => { const yr = p.d.slice(0, 4); if (yr !== y) { y = yr; acc = 0; } acc += p.y; out.push({ x: p.x, d: p.d, y: acc }); }); return out; };
  const mEnd = (r) => r.filter((p, i) => i === r.length - 1 || r[i + 1].d.slice(0, 7) !== p.d.slice(0, 7));
  const TB = (v) => isN(v) ? N(v, Math.abs(v) < 100 ? 1 : 0) : '—';

  // ---------- KPIs ----------
  const kv = (id, gs, fn) => D(id, gs, (el) => { const r = fn(); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  kv('uk-k-bal', [GEL, GID, GDP], () => { const p = lastN(pGDP(roll(bal(), 12))); return p && { text: SG(p.y, 1) + '%', tone: p.y }; });
  kv('uk-k-bal-c', [GEL, GID, GDP], () => { const s = pGDP(roll(bal(), 12)), p = lastN(s), q = p && near(s, yago(p.x), 20); return p && { text: '12-month balance, % of GDP · ' + ML(p.x) + ' · 1y ago ' + (q ? SG(q.y, 1) + '%' : '—') + ' · ' + SG(lastN(roll(bal(), 12)).y / 1e9, 2) + ' tn TL', tone: q ? p.y - q.y : null }; });
  kv('uk-k-pb', [GEL, GID, GDP], () => { const p = lastN(pGDP(roll(pbal(), 12))); return p && { text: SG(p.y, 1) + '%', tone: p.y }; });
  kv('uk-k-pb-c', [GEL, GID, GDP], () => { const i = lastN(pGDP(roll(g('GID152'), 12))); return i && { text: 'primary balance, 12m, % of GDP · interest ' + N(i.y, 1) + '% of GDP' }; });
  kv('uk-k-m', [GEL, GID], () => { const p = lastN(bal()); return p && { text: SG(p.y / 1e6, 0) + ' bn', tone: p.y }; });
  kv('uk-k-m-c', [GEL, GID], () => { const s = bal(), p = lastN(s), q = near(s, yago(p.x), 20), y = lastN(ytd(s)); return p && { text: 'budget balance, ' + ML(p.x) + ', TL · a year earlier ' + (q ? SG(q.y / 1e6, 0) : '—') + ' bn · year to date ' + SG(y.y / 1e6, 0) + ' bn' }; });
  kv('uk-k-tax', [GEL, CPI], () => { const r = ytdRow('GEL003'); return r && { text: SG(r.ryy, 1) + '%', tone: r.ryy }; });
  kv('uk-k-tax-c', [GEL, CPI], () => { const r = ytdRow('GEL003'); return r && { text: 'tax revenue, real growth year to date · nominal ' + SG(r.yy, 1) + '% · ' + N(r.ytd / 1e3, 2) + ' tn TL' }; });
  kv('uk-k-dbt', [ICB, GDP], () => { const p = lastN(S(ICB, 'KB.A09')); return p && { text: N(p.y / 1e9, 2) + ' tn' }; });
  kv('uk-k-dbt-c', [ICB, GDP], () => { const s = S(ICB, 'KB.A09'), p = lastN(s), q = near(s, yago(p.x), 20), f = gdp4()(p.d); return p && { text: 'domestic debt stock, TL · ' + ML(p.x) + ' · ' + (f ? N(p.y / f * 100, 1) + '% of GDP' : '') + ' · y/y ' + SG(q ? (p.y / q.y - 1) * 100 : null, 1) + '%' }; });
  kv('uk-k-nr', [DH], () => { const p = lastN(div(S(DH, 'DIBSPIYDEG.S2'), S(DH, 'DIBSPIYDEG.ST'))); return p && { text: N(p.y, 1) + '%' }; });
  kv('uk-k-nr-c', [DH], () => { const s = div(S(DH, 'DIBSPIYDEG.S2'), S(DH, 'DIBSPIYDEG.ST')), p = lastN(s), q = near(s, yago(p.x), 10), a = lastN(S(DH, 'DIBSPIYDEG.S2')); return p && { text: 'non-residents’ share of TL government bonds · ' + TT.dt(p.d) + ' · ' + N(a.y / 1e3, 0) + ' bn TL · 1y ago ' + (q ? N(q.y, 1) + '%' : '—'), tone: q ? p.y - q.y : null }; });
  kv('uk-k-xd', [BB], () => { const p = lastN(S(BB, 'BRUTDBORCLU.G2')); return p && { text: '$' + N(p.y / 1e3, 1) + ' bn' }; });
  kv('uk-k-xd-c', [BB], () => { const s = S(BB, 'BRUTDBORCLU.G2'), p = lastN(s), t = lastN(S(BB, 'BRUTDBORCLU.G1')), q = near(s, yago(p.x), 20); return p && { text: 'public sector gross external debt · ' + QL(p.x) + ' · total $' + N(t.y / 1e3, 0) + ' bn · y/y ' + SG(q ? (p.y / q.y - 1) * 100 : null, 1) + '%' }; });

  // year-to-date row for one budget item: latest month, y/y, YTD, YTD y/y nominal and real, 12m % GDP
  function ytdRow(code) {
    const s = g(code); const p = lastN(s); if (!p) return null;
    const yr = p.d.slice(0, 4), mo = p.d.slice(5, 7), py = String(+yr - 1);
    const sumY = (y) => d3.sum(s.filter((q) => q.d.slice(0, 4) === y && q.d.slice(5, 7) <= mo), (q) => q.y);
    const a = sumY(yr), b = sumY(py); const c = cpi(); const ca = d3.mean(c.filter((q) => q.d.slice(0, 4) === yr && q.d.slice(5, 7) <= mo), (q) => q.y), cb = d3.mean(c.filter((q) => q.d.slice(0, 4) === py && q.d.slice(5, 7) <= mo), (q) => q.y);
    const q = near(s, yago(p.x), 20); const r12 = lastN(roll(s, 12)); const f = gdp4()(p.d);
    return { m: p.y / 1e6, myy: q && q.y > 0 ? (p.y / q.y - 1) * 100 : null, ytd: a / 1e6, yy: b > 0 ? (a / b - 1) * 100 : null, ryy: b > 0 && ca && cb ? ((a / b) / (ca / cb) - 1) * 100 : null, gdp: r12 && f ? r12.y / f * 100 : null, d: p.d };
  }
  const REV = [['GEL001', 'Central government revenue', 0], ['GEL003', 'Tax revenue', 1], ['GEL005', 'Personal income tax', 2], ['GEL010', 'Corporate tax', 2], ['GEL018', 'VAT, domestic', 2], ['GEL033', 'VAT on imports', 2], ['GEL021', 'Special consumption tax (ÖTV)', 2], ['GEL028', 'Banking and insurance tax (BSMV)', 2], ['GEL035', 'Stamp duty', 2], ['GEL036', 'Fees (harçlar)', 2], ['GEL032', 'Customs duties', 2], ['GEL016', 'Motor vehicle tax', 2], ['GEL030', 'Special communication tax', 2], ['GEL038', 'Enterprise and property income', 1], ['GEL049', 'Profit transfers (incl. CBRT)', 2], ['GEL061', 'Interest, shares and fines', 1], ['GEL087', 'Capital revenue', 1], ['GEL093', 'Collection of receivables', 1]];
  const EXP = [['GID001', 'Central government spending', 0], ['GID002', 'Non-interest spending', 1], ['GID003', 'Personnel', 2], ['GID008', 'Social security premiums (state share)', 2], ['GID014', 'Goods and services', 2], ['GID026', 'Current transfers', 2], ['GID110', 'Capital spending', 2], ['GID116', 'Capital transfers', 2], ['GID131', 'Lending', 2], ['GID142', 'Reserve appropriations', 2], ['GID152', 'Interest', 1], ['GID153', 'Domestic debt interest', 2], ['GID160', 'External debt interest', 2], ['GID161', 'Discount and short-term cash interest', 2]];
  function itemTable(el, rows, inv) {
    el.replaceChildren(); let d = null;
    rows.forEach(([code, l, lv]) => { const r = ytdRow(code); if (!r) return; d = d || r.d; const tr = el.insertRow(); const td = (x, cl) => { const z = tr.insertCell(); z.textContent = x; if (cl) z.className = cl; return z; };
      const n = td(l, lv === 0 ? 'am' : lv === 1 ? 'yl' : null); n.style.paddingLeft = (4 + lv * 12) + 'px';
      td(TB(r.m), 'r'); tone(td(SG(r.myy, 1) + '%', 'r'), r.myy, inv); td(TB(r.ytd), 'r yl'); tone(td(SG(r.yy, 1) + '%', 'r'), r.yy, inv); const z = td(SG(r.ryy, 1) + '%', 'r'); z.style.background = heatBg(inv ? -r.ryy : r.ryy, 25); td(isN(r.gdp) ? N(r.gdp, 2) + '%' : '—', 'r mu'); });
    const cap = el.closest('.pn').querySelector('[data-cap]'); if (cap && d) cap.textContent = 'Latest month ' + ML(d) + ' · bn TL · YTD = January–' + MON[+d.slice(5, 7) - 1] + ' · real growth deflates by CPI · % of GDP uses the last 12 months.';
  }

  // ---------- BUD ----------
  D('uk-story', [GEL, GID, GDP, CPI, ICB, DH], (el) => {
    const b = lastN(pGDP(roll(bal(), 12))), pb = lastN(pGDP(roll(pbal(), 12))), m = lastN(bal()), t = ytdRow('GEL003'), i = ytdRow('GID152'), nx = ytdRow('GID002'), nr = lastN(div(S(DH, 'DIBSPIYDEG.S2'), S(DH, 'DIBSPIYDEG.ST')));
    const P = (h, x) => { const p = elm('p', 'story'); p.append(elm('b', null, h), ' ' + x); return p; };
    el.replaceChildren(...[
      m && P('BUDGET', 'The central government ran a ' + (m.y < 0 ? 'deficit' : 'surplus') + ' of ' + N(Math.abs(m.y) / 1e6, 0) + ' bn TL in ' + ML(m.x) + '. Over the last twelve months the balance is ' + SG(b.y, 1) + '% of GDP; excluding interest ' + SG(pb.y, 1) + '%.'),
      t && P('REVENUE', 'Tax revenue so far this year is ' + N(t.ytd / 1e3, 2) + ' tn TL, ' + SG(t.yy, 1) + '% on a year earlier (' + SG(t.ryy, 1) + '% in real terms).'),
      nx && P('SPENDING', 'Non-interest spending is up ' + SG(nx.yy, 1) + '% (' + SG(nx.ryy, 1) + '% real); interest ' + SG(i.yy, 1) + '% (' + SG(i.ryy, 1) + '% real).'),
      nr && P('DEBT', 'Non-residents hold ' + N(nr.y, 1) + '% of TL government bonds (' + TT.dt(nr.d) + ').'),
    ].filter(Boolean));
  });
  D('uk-b-flow', [GEL, GID], (el) => LN(el, [ln('Revenue', C.gr, since(bn(roll(g('GEL001'), 12)), '2010-01-01'), { width: 2.4 }), ln('Non-interest spending', C.am, since(bn(roll(g('GID002'), 12)), '2010-01-01'), { width: 2.2 }), ln('Interest', C.rd, since(bn(roll(g('GID152'), 12)), '2010-01-01'), { width: 2 }), ln('Total spending', C.wh, since(bn(roll(g('GID001'), 12)), '2010-01-01'), { dash: true })], Object.assign({ height: 300, yFmt: (v) => N(v / 1e3, 1), tipFmt: (v) => N(v, 0) + ' bn TL' }, M)));
  D('uk-b-gdp', [GEL, GID, GDP], (el) => LN(el, [ln('Budget balance', C.am, since(pGDP(roll(bal(), 12)), '2007-01-01'), { width: 2.4 }), ln('Primary balance', C.cy, since(pGDP(roll(pbal(), 12)), '2007-01-01'), { width: 2.2 }), ln('Interest', C.rd, since(pGDP(roll(g('GID152'), 12)), '2007-01-01'), { dash: true })], Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', refs: [{ y: 0, label: '' }] }, M)));
  D('uk-b-ytd', [GEL, GID], (el) => {
    const s = ytd(bal()); const yr = +lastN(s).d.slice(0, 4);
    const ser = [0, 1, 2, 3].map((k) => { const y = String(yr - k); return ln(y, k ? PAL[k + 1] : C.am, s.filter((p) => p.d.startsWith(y)).map((p) => ({ x: new Date(Date.UTC(2000, +p.d.slice(5, 7) - 1, 1)), d: p.d, y: p.y / 1e6 })), { width: k ? 1.6 : 2.6, dash: k > 1 }); });
    LN(el, ser, { height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 0) + ' bn TL', tipDate: (d) => MON[d.getUTCMonth()], xFmt: (d) => MON[d.getUTCMonth()], refs: [{ y: 0, label: '' }] });
  });
  D('uk-b-int', [GEL, GID], (el) => LN(el, [ln('Interest ÷ tax revenue', C.rd, since(div(roll(g('GID152'), 12), roll(g('GEL003'), 12)), '2006-12-01'), { width: 2.4 }), ln('Personnel ÷ tax revenue', C.cy, since(div(roll(g('GID003'), 12), roll(g('GEL003'), 12)), '2006-12-01'), { width: 1.6 }), ln('Capital spending ÷ total spending', C.gr, since(div(roll(g('GID110'), 12), roll(g('GID001'), 12)), '2006-12-01'), { dash: true })], Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, M)));
  D('uk-b-rev', [GEL, CPI, GDP], (el) => itemTable(el, REV, false));
  D('uk-b-exp', [GID, CPI, GDP], (el) => itemTable(el, EXP, true));

  // ---------- TAX ----------
  const TAX = [['GEL018', 'VAT, domestic', C.am], ['GEL033', 'VAT on imports', C.or], ['GEL021', 'ÖTV', C.pu], ['GEL005', 'Personal income tax', C.cy], ['GEL010', 'Corporate tax', C.bl], ['GEL028', 'BSMV', C.te], ['GEL035', 'Stamp duty', C.yl], ['GEL036', 'Fees', C.pk], ['GEL032', 'Customs', C.br]];
  D('uk-t-mix', [GEL, GDP], (el) => {
    const f = gdp4(); const tot = roll(g('GEL003'), 12); const parts = TAX.map(([c]) => new Map(roll(g(c), 12).map((p) => [p.d, p.y])));
    const rows = tot.filter((p) => p.d >= '2008-01-01' && /-(03|06|09|12)-/.test(p.d) && f(p.d)).map((p) => { const o = { x: p.x, d: p.d }; let s = 0; TAX.forEach(([c], i) => { const v = parts[i].get(p.d); o[c] = isN(v) ? v / f(p.d) * 100 : 0; s += o[c]; }); o.oth = p.y / f(p.d) * 100 - s; o.t = p.y / f(p.d) * 100; return o; });
    STK(el, rows, TAX.map(([c, l, col]) => ({ key: c, label: l, color: col })).concat([{ key: 'oth', label: 'Other taxes', color: C.gy }]), Object.assign({ height: 320, line: 't', lineLabel: 'Tax revenue, % of GDP', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + '%' }, Q));
  });
  D('uk-t-real', [GEL, CPI], (el) => { const c = cpi(); const r = (code) => since(real(yoy(roll(g(code), 12)), roll(c, 12)), '2012-01-01');
    LN(el, [ln('Total tax', C.wh, r('GEL003'), { width: 2.6 }), ln('VAT (domestic)', C.am, r('GEL018'), { width: 1.6 }), ln('VAT on imports', C.or, r('GEL033'), { width: 1.4 }), ln('Personal income tax', C.cy, r('GEL005'), { width: 1.6 }), ln('Corporate tax', C.bl, r('GEL010'), { width: 1.6 }), ln('ÖTV', C.pu, r('GEL021'), { width: 1.6 })], Object.assign({ height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => SG(v, 1) + '%', refs: [{ y: 0, label: '' }] }, M)); });
  D('uk-t-heat', [GEL, GID, CPI], (el) => {
    const c = cpi(); const items = REV.filter((r) => r[2] > 0).concat(EXP.filter((r) => r[2] > 0));
    const last = lastN(g('GEL001')); if (!last) return msg(el, 'No data.'); const ms = []; for (let k = 11; k >= 0; k--) { const d = PD(last.d); d.setUTCMonth(d.getUTCMonth() - k); ms.push(d.toISOString().slice(0, 10)); }
    const t = elm('table', 'tb hm'); const h = t.createTHead().insertRow(); h.appendChild(elm('th', null, 'Item (real y/y %, monthly)')); ms.forEach((m) => h.appendChild(elm('th', 'r', MY(PD(m))))); const b = t.createTBody();
    items.forEach(([code, l, lv], k) => { const rr = new Map(real(yoy(g(code)), c).map((p) => [p.d, p.y])); const tr = b.insertRow(); const c0 = tr.insertCell(); c0.textContent = l; if (lv === 1) c0.className = 'yl'; if (k === REV.filter((r) => r[2] > 0).length) tr.style.borderTop = '2px solid #444';
      ms.forEach((m) => { const v = rr.get(m); const z = tr.insertCell(); z.className = 'r'; z.textContent = isN(v) && Math.abs(v) < 1000 ? N(v, 0) : isN(v) ? '…' : ''; z.style.background = heatBg(isN(v) ? (code.startsWith('GID') ? -v : v) : null, 40); z.title = l + ' · ' + ML(m) + ' · ' + (isN(v) ? SG(v, 1) + '%' : '—'); }); });
    const tw = elm('div', 'tw'); tw.appendChild(t); el.replaceChildren(tw);
  });
  D('uk-t-gen', [GEN, GDP], (el) => LN(el, [ln('Direct taxes', C.cy, since(pGDP(roll(S(GEN, 'KB.GEN03'), 12)), '2007-01-01'), { width: 2.2 }), ln('Indirect taxes', C.am, since(pGDP(roll(S(GEN, 'KB.GEN04'), 12)), '2007-01-01'), { width: 2.2 }), ln('Non-tax revenue', C.gr, since(pGDP(roll(S(GEN, 'KB.GEN05'), 12)), '2007-01-01'), { width: 1.8 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, M)));

  // ---------- DEBT ----------
  D('uk-d-stk', [ICB, GDP], (el) => { const f = gdp4(); const r = S(ICB, 'KB.A09').filter((p) => p.d >= '2012-01-01');
    const m = (c) => new Map(S(ICB, c).map((p) => [p.d, p.y]));
    const A1 = m('KB.A01'), A5 = m('KB.A05'), A4 = m('KB.A04'), A8 = m('KB.A08');
    STK(el, r.map((p) => ({ x: p.x, d: p.d, b: (A1.get(p.d) || 0) / 1e9, s: (A5.get(p.d) || 0) / 1e9, o: ((A4.get(p.d) || 0) + (A8.get(p.d) || 0)) / 1e9, })), [{ key: 'b', label: 'Bonds', color: C.am }, { key: 's', label: 'Bills', color: C.cy }, { key: 'o', label: 'Other', color: C.gy }], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) }, M)); });
  const HOLD = [['S122', 'Banks', C.am], ['S121', 'CBRT', C.rd], ['S2', 'Non-residents', C.cy], ['S129', 'Pension funds', C.gr], ['S128', 'Insurance', C.te], ['S1234', 'Investment funds', C.pu], ['S11', 'Non-financial firms', C.yl], ['S14', 'Households', C.pk], ['S13', 'General government', C.bl]];
  D('uk-d-hold', [DH], (el) => { const t = S(DH, 'DIBSPIYDEG.ST'); LN(el, HOLD.map(([c, l, col], i) => ln(l, col, div(S(DH, 'DIBSPIYDEG.' + c), t), { width: i < 3 ? 2.2 : 1.4 })), { height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', tipDate: TT.dt }); });
  D('uk-d-nr', [DH, EB], (el) => LN(el, [ln('TL government bonds held by non-residents, bn TL', C.cy, S(DH, 'DIBSPIYDEG.S2').map((p) => ({ x: p.x, d: p.d, y: p.y / 1e3 })), { width: 2.4 }), ln('Eurobonds held by non-residents, $ bn ×10', C.am, S(EB, 'EBONDPIYDEG.S2').map((p) => ({ x: p.x, d: p.d, y: p.y / 1e2 })), { width: 2 })], { height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1), tipDate: TT.dt }));
  D('uk-d-mat', [DV], (el) => LN(el, [ln('Short by remaining maturity, % of stock', C.rd, div(S(DV, 'DIBSVADE.C3.ST'), S(DV, 'DIBSVADE.C5.ST')), { width: 2.4 }), ln('Short by original maturity, % of stock', C.am, div(S(DV, 'DIBSVADE.C1.ST'), S(DV, 'DIBSVADE.C5.ST')), { width: 1.8 })], { height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', tipDate: TT.dt }));
  D('uk-d-eb', [EB], (el) => { const e = (c) => new Map(S(EB, 'EBONDPIYDEG.' + c).map((p) => [p.d, p.y]));
    const T = S(EB, 'EBONDPIYDEG.ST'), B = e('S122'), R = e('S1'), N2 = e('S2');
    STK(el, mEnd(T).map((p) => ({ x: p.x, d: p.d, b: (B.get(p.d) || 0) / 1e3, r: ((R.get(p.d) || 0) - (B.get(p.d) || 0)) / 1e3, n: (N2.get(p.d) || 0) / 1e3 })), [{ key: 'n', label: 'Non-residents', color: C.cy }, { key: 'b', label: 'Resident banks', color: C.am }, { key: 'r', label: 'Other residents', color: C.pu }], { height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', tipDate: TT.dt }); });

  // ---------- EXT ----------
  D('uk-x-brw', [BB], (el) => { const m = (c) => new Map(S(BB, 'BRUTDBORCLU.' + c).map((p) => [p.d, p.y]));
    const G = m('G3'), Fi = m('G7'), K = m('G10'), CB = m('G13'), P = m('G14'), T = S(BB, 'BRUTDBORCLU.G1').filter((p) => p.d >= '2002-01-01');
    STK(el, T.map((p) => ({ x: p.x, d: p.d, g: (G.get(p.d) || 0) / 1e3, f: (Fi.get(p.d) || 0) / 1e3, k: (K.get(p.d) || 0) / 1e3, c: (CB.get(p.d) || 0) / 1e3, p: (P.get(p.d) || 0) / 1e3 })), [{ key: 'g', label: 'General government', color: C.am }, { key: 'f', label: 'Public banks and finance', color: C.or }, { key: 'k', label: 'SOEs (KİT) and other public', color: C.yl }, { key: 'c', label: 'CBRT', color: C.rd }, { key: 'p', label: 'Private sector', color: C.cy }], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, Q)); });
  D('uk-x-net', [ND], (el) => LN(el, [['G1', 'Total', C.wh, 2.6], ['G2', 'General government', C.am, 2], ['G16', 'CBRT', C.rd, 1.6], ['G30', 'Banks', C.cy, 1.6], ['G43', 'Other sectors', C.pu, 1.6]].map(([c, l, col, w]) => ln(l, col, S(ND, 'NETDISBORC.' + c).map((p) => ({ x: p.x, d: p.d, y: p.y / 1e3 })), { width: w })), Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn', refs: [{ y: 0, label: '' }] }, Q)));
  D('uk-x-cur', [DC], (el) => { const t = S(DC, 'BRUTDBDOVKOMP.G1'); LN(el, [['G2', 'USD', C.am], ['G3', 'EUR', C.cy], ['G6', 'TL', C.rd], ['G4', 'JPY', C.pu], ['G5', 'SDR', C.gr], ['G7', 'Other', C.gy]].map(([c, l, col]) => ln(l, col, div(S(DC, 'BRUTDBDOVKOMP.' + c), t), { width: 2 })), Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Q)); });
  D('uk-x-st', [BB], (el) => LN(el, [ln('Short-term, public', C.am, S(BB, 'BRUTDBORCLU.G20').filter((p) => p.d >= '2002-01-01').map((p) => ({ x: p.x, d: p.d, y: p.y / 1e3 })), { width: 2.2 }), ln('Short-term, total', C.wh, S(BB, 'BRUTDBORCLU.G19').filter((p) => p.d >= '2002-01-01').map((p) => ({ x: p.x, d: p.d, y: p.y / 1e3 })), { width: 2.2 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, Q)));
  dash.draw('uk-asof', (el) => { if (hidden(el)) return; el.textContent = 'Data: Ministry of Treasury and Finance (HMB) statistics as distributed by CBRT EVDS · budget monthly, debt stocks monthly, bond holders weekly, external debt quarterly. HMB’s own site cannot be reached by automated download, so EVDS is the source.'; });
})();
