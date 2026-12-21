// A · ANALYSIS › DCF: equity analysis and valuation for BIST and US stocks.
// Data (GitHub Actions, scripts/dcfdata.py → data/dcf/): list.json (universe, price, market cap, beta), market.json (yields, CDS,
// CBRT survey), bist/<SYM>.json (KAP statements via İş Yatırım), us/<SYM>.json (SEC XBRL frames). Everything else runs here:
// standardised statements, suggested assumptions with reasons, FCFF DCF (industrial) or residual income (banks, insurers),
// scenarios, sensitivity grids, reverse DCF, comparables, football field, an auto-filled template and an Excel export with live formulas.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LOC = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const pc = (v, d) => isN(v) ? nf(v, d == null ? 1 : d) + '%' : '—';
  const sg = (v, d, suf) => isN(v) ? (v > 0 ? '+' : '') + nf(v, d) + (suf || '') : '—';
  const mn = (v) => isN(v) ? nf(v / 1e6, Math.abs(v) >= 1e10 ? 0 : 1) : '—';
  const big = (v) => { if (!isN(v)) return '—'; const a = Math.abs(v); return a >= 1e12 ? nf(v / 1e12, 2) + ' trn' : a >= 1e9 ? nf(v / 1e9, 1) + ' bn' : a >= 1e6 ? nf(v / 1e6, 1) + ' mn' : nf(v, 0); };
  const med = (a) => { const b = a.filter(isN).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  // a deep link #analiz/DCF&dcf=SYM: read it now, before the page router rewrites the hash
  try { const h = (location.hash.match(/[#&]dcf=([A-Za-z0-9.-]+)/) || [])[1]; if (h) window.__dcfWant = h.toUpperCase(); } catch (e) { /* ignore */ }
  const DATA = 'data/dcf/';
  const V = () => new Date().toISOString().slice(0, 13);
  const getJ = (p) => fetch(DATA + p + '?v=' + V(), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(p + ' · HTTP ' + r.status); return r.json(); });

  // ===================================================================== state
  const S = { list: null, mkt: null, err: null, f: { m: 'BIST', u: '', sec: '', q: '', sort: 'mc' }, sym: null, row: null, raw: null, st: null, sug: null, inp: null, res: null, loading: false, view: {} };

  // ===================================================================== standardised statements
  const IND = { rev: '3C', cogs: '3CA', gross: '3D', sell: '3DA', admin: '3DB', rnd: '3DC', opprof: '3DF', finin: '3HB', finexp: '3HC', pbt: '3I', tax: '3IA', netall: '3L', minp: '3LB', net: '3Z',
    da: '4B', cfo: '4C', capex: '4CAI', fcfr: '4CB', div: '4CBB', dwc: '4CAF', dom: '4BC', exp: '4BD',
    cash: '1AA', sti: '1AB', ar: '1AC', inv: '1AF', ca: '1A', ppe: '1BG', intang: '1BH', fininv: '1BC', eqinv: '1BD', invprop: '1BF', assets: '1BL', cl: '2A', ap: '2AAGAA', ca_c: '1AEA', ca_cl: '1BBA', ap_l: '2BBA', cl_c: '2AAGAC', cl_cl: '2BBBA', dinc: '2AAGCA', dinc_l: '2BDA', std: '2AA', ltd: '2BA', eqT: '2N', eqP: '2O', mi: '2ODA', cap: '2OA', fxpos: '4BE' };
  const BANK = { nii: '3C', fees: '3CA', totinc: '3CE', prov: '3CF', opex: '3CG', pbt: '3CL', tax: '3CM', net: '3Z', minp: '3ZB', div: '4CBB', assets: '1Z', loans: '1AF', deposits: '2A', eqP: '2O', cap: '2OA' };
  const BAL = new Set(['ca_c', 'ca_cl', 'ap_l', 'cl_c', 'cl_cl', 'dinc', 'dinc_l', 'cash', 'sti', 'ar', 'inv', 'ca', 'ppe', 'intang', 'fininv', 'eqinv', 'invprop', 'assets', 'cl', 'ap', 'std', 'ltd', 'eqT', 'eqP', 'mi', 'cap', 'fxpos', 'loans', 'deposits', 'equity', 'lease', 'shares']);

  // long history: data/dcf/deep/SYM.json (scripts/mtdeep.py) holds year-ends older than the regular file's; prepend them
  function mergeDeep(raw, deep) {
    const old = (deep.periods || []).map((p, i) => [p, i]).filter(([p]) => p.endsWith('/12') && !raw.periods.includes(p) && p < raw.periods.filter((x) => x.endsWith('/12')).sort()[0]);
    if (!old.length) return null;
    const items = {}; const codes = new Set([...Object.keys(raw.items), ...Object.keys(deep.items || {})]);
    codes.forEach((c) => { const d = (deep.items || {})[c] || [], r = raw.items[c] || raw.periods.map(() => null); items[c] = old.map(([, i]) => d[i] ?? null).concat(r); });
    return Object.assign({}, raw, { periods: old.map(([p]) => p).concat(raw.periods), items });
  }
  // US: data/dcf/deepus/SYM.json (scripts/secdeep.py, SEC 10-K XBRL) holds fiscal years older than Yahoo's four or five
  function mergeDeepUS(raw, deep) {
    const fy = raw.periods.filter((p) => !/^LTM/.test(p)).sort()[0];
    const old = (deep.periods || []).map((p, i) => [p, i]).filter(([p]) => fy && p < fy), di = new Map((deep.periods || []).map((p, i) => [p, i]));
    if (!old.length) return null;
    const items = {}; new Set([...Object.keys(raw.items), ...Object.keys(deep.items || {})]).forEach((k) => { const d = (deep.items || {})[k] || [], r = (raw.items[k] || raw.periods.map(() => null)).map((x, j) => x ?? (di.has(raw.periods[j]) ? d[di.get(raw.periods[j])] ?? null : null)); items[k] = old.map(([, i]) => d[i] ?? null).concat(r); });
    return Object.assign({}, raw, { periods: old.map(([p]) => p).concat(raw.periods), items });
  }
  const finSt = () => (S.finLong !== false && S.stL) || S.st;
  function stdTR(raw, m) {
    const finGrp = raw.grp !== 'XI_29';
    // holdings / shells without sales are valued like financials (residual income on book equity)
    const hasSales = !finGrp && (raw.items['3C'] || []).some((x) => isN(x) && x !== 0);
    const bank = finGrp || !hasSales;
    const MAP = finGrp ? BANK : IND;
    const P = raw.periods; const it = raw.items;
    const at = (code, p) => { const i = P.indexOf(p); const a = it[code]; return i >= 0 && a ? a[i] : null; };
    const q = raw.q; const [qy, qm] = q.split('/').map(Number);
    const fys = P.filter((p) => p.endsWith('/12')).sort();
    const cols = fys.map((p) => ({ key: p, label: 'FY' + p.slice(2, 4), year: +p.slice(0, 4), ltm: false, months: 12 }));
    const hasLTM = qm !== 12;
    if (hasLTM) cols.push({ key: 'LTM', label: 'LTM ' + qm + '/' + String(qy).slice(2), year: qy + qm / 12, ltm: true, months: qm });
    const v = {};
    Object.entries(MAP).forEach(([k, code]) => {
      v[k] = cols.map((c) => {
        if (!c.ltm) { const x = at(code, c.key); return isN(x) ? x : null; }
        if (BAL.has(k)) { const x = at(code, q); return isN(x) && x !== 0 ? x : null; }
        const a = at(code, q), b = at(code, (qy - 1) + '/12'), c0 = at(code, (qy - 1) + '/' + String(qm).padStart(2, '0'));
        if ([a, b, c0].every(isN)) return a + b - c0;
        return isN(a) && !P.includes((qy - 1) + '/12') ? a * 12 / qm : null; // last year-end missing: annualise year to date
      });
    });
    // year-to-date growth for the LTM column (cum Q vs the same quarter a year earlier)
    const ytdG = (code) => { const a = at(code, q), b = at(code, (qy - 1) + '/' + String(qm).padStart(2, '0')); return isN(a) && isN(b) && b > 0 ? (a / b - 1) * 100 : null; };
    if (bank) ['nii', 'fees', 'totinc', 'prov', 'opex', 'loans', 'deposits', 'assets', 'div'].forEach((k) => { if (!v[k]) v[k] = cols.map(() => null); });
    const out = { cols, v, bank, kind: bank ? 'bank' : 'ind', cur: 'TRY', q, ytd: { rev: ytdG(bank ? '3CE' : '3C'), net: ytdG('3Z') } };
    derive(out, m, 'TR');
    return out;
  }
  function stdUS(raw, m, row) {
    const it = raw.items; const P = raw.periods;
    const cols = P.map((p) => { const ltm = /^LTM/.test(p); const ym = p.replace('LTM ', ''); const y = +ym.slice(0, 4), mo = +ym.slice(5, 7) || 12;
      return { key: p, label: ltm ? 'LTM ' + mo + '/' + String(y).slice(2) : 'FY' + String(y).slice(2), year: y + (mo === 12 ? 0 : mo / 12 - (ltm ? 0 : 1)), ltm, months: 12 }; });
    const g = (k) => (it[k] || P.map(() => null)).map((x) => isN(x) ? x : null);
    const neg = (a) => a.map((x) => isN(x) ? -Math.abs(x) : null);
    const v = { rev: g('rev'), cogs: neg(g('cogs')), gross: g('gross'), ebitR: g('ebit'), da: g('da').map((x) => isN(x) ? Math.abs(x) : null), tax: g('tax').map((x) => isN(x) ? -x : null), pbt: g('pbt'), net: g('net'),
      finexp: neg(g('int')), cfo: g('cfo'), capex: neg(g('capex')), div: neg(g('div')), rnd: neg(g('rnd')),
      cash: g('cash'), sti: g('sti'), std: g('std'), ltd: g('ltd'), lease: g('lease'), eqP: g('equity'), mi: g('mi'), ar: g('ar'), inv: g('inv'), ap: g('ap'), ca: g('ca'), cl: g('cl'), assets: g('assets'), shares: g('shares'), ppe: g('ppe'), intang: g('intang') };
    v.gross = v.gross.map((x, i) => isN(x) ? x : isN(v.rev[i]) && isN(v.cogs[i]) ? v.rev[i] + v.cogs[i] : null);
    // banks, insurers and other balance-sheet businesses: residual income instead of FCFF
    const fin = row && /financ|bank|insur/i.test(row.sec || '') && /bank|insur|savings|thrift|financial conglomerate|investment manager|life|property|casualty|reinsur|brokers/i.test(row.ind || '');
    if (fin) { v.totinc = v.rev; v.nii = P.map(() => null); v.fees = P.map(() => null); v.prov = P.map(() => null); v.opex = P.map(() => null); v.loans = P.map(() => null); v.deposits = P.map(() => null); }
    const out = { cols, v, bank: !!fin, kind: fin ? 'bank' : 'ind', cur: 'USD', q: P[P.length - 1], ytd: {} };
    const L = cols.length - 1;
    if (cols[L].ltm && L > 0) { const prevFY = cols.slice(0, L).filter((c) => !c.ltm).length - 1; out.ytd.rev = null; out.ytd.net = null; out.ltmBase = prevFY; }
    derive(out, m, 'US');
    return out;
  }
  function derive(st, m, mk) {
    const v = st.v; const n = st.cols.length; const z = (a, i) => (a && isN(a[i]) ? a[i] : 0);
    const arr = (f) => st.cols.map((c, i) => { try { const x = f(i, c); return isN(x) ? x : null; } catch (e) { return null; } });
    const cpi = (m && m.cpi_dec) || {};
    if (st.bank) {
      v.roe = arr((i) => v.net[i] / avg2(v.eqP, i) * 100);
      v.roa = arr((i) => v.net[i] / avg2(v.assets, i) * 100);
      v.cost_inc = arr((i) => Math.abs(v.opex[i]) / v.totinc[i] * 100);
      v.prov_inc = arr((i) => Math.abs(v.prov[i]) / v.totinc[i] * 100);
      v.ld = arr((i) => v.loans[i] / v.deposits[i] * 100);
      v.taxr = arr((i) => -v.tax[i] / v.pbt[i] * 100);
      v.payout = arr((i) => -z(v.div, i) / v.net[i] * 100);
      v.rev = v.totinc;
    } else {
      if (mk === 'TR') {
        v.ebit = arr((i) => [v.gross[i]].every(isN) ? v.gross[i] + z(v.sell, i) + z(v.admin, i) + z(v.rnd, i) : null);
        v.da = v.da.map((x) => isN(x) ? Math.abs(x) : null);
      } else {
        v.ebit = v.ebitR.slice();
      }
      v.ebitda = arr((i) => isN(v.ebit[i]) && isN(v.da[i]) ? v.ebit[i] + v.da[i] : null);
      v.capexA = (v.capex || []).map((x) => isN(x) ? Math.abs(x) : null);
      v.debt = arr((i) => z(v.std, i) + z(v.ltd, i) + z(v.lease, i));
      v.netdebt = arr((i) => v.debt[i] - z(v.cash, i) - z(v.sti, i));
      v.nwc = arr((i) => [v.ar[i], v.inv[i], v.ap[i]].some(isN) ? z(v.ar, i) + z(v.inv, i) + z(v.ca_c, i) + z(v.ca_cl, i) - z(v.ap, i) - z(v.ap_l, i) - z(v.cl_c, i) - z(v.cl_cl, i) - z(v.dinc, i) - z(v.dinc_l, i) : null);
      v.capint = arr((i) => (z(v.ppe, i) + z(v.intang, i)) / v.rev[i] * 100);
      v.gm = arr((i) => v.gross[i] / v.rev[i] * 100);
      v.em = arr((i) => v.ebitda[i] / v.rev[i] * 100);
      v.om = arr((i) => v.ebit[i] / v.rev[i] * 100);
      v.nm = arr((i) => v.net[i] / v.rev[i] * 100);
      v.dap = arr((i) => v.da[i] / v.rev[i] * 100);
      v.cxp = arr((i) => v.capexA[i] / v.rev[i] * 100);
      v.nwcp = arr((i) => v.nwc[i] / v.rev[i] * 100);
      v.taxr = arr((i) => v.pbt[i] > 0 ? -v.tax[i] / v.pbt[i] * 100 : null);
      v.fcff = arr((i) => isN(v.cfo[i]) && isN(v.capexA[i]) ? v.cfo[i] - v.capexA[i] : null);
      v.fcfm = arr((i) => v.fcff[i] / v.rev[i] * 100);
      v.cconv = arr((i) => v.cfo[i] / v.ebitda[i] * 100);
      v.nd_e = arr((i) => v.netdebt[i] / v.ebitda[i]);
      const eqT = v.eqT || v.eqP;
      v.ic = arr((i) => z(eqT, i) + v.debt[i] - z(v.cash, i) - z(v.sti, i));
      v.roic = arr((i) => v.ebit[i] * (1 - 0.25) / avg2(v.ic, i) * 100);
      v.roe = arr((i) => v.net[i] / avg2(v.eqP, i) * 100);
      v.expsh = arr((i) => isN(v.exp && v.exp[i]) && isN(v.dom && v.dom[i]) && v.exp[i] + v.dom[i] > 0 ? v.exp[i] / (v.exp[i] + v.dom[i]) * 100 : null);
      v.payout = arr((i) => -z(v.div, i) / v.net[i] * 100);
    }
    // growth: nominal and (TRY) real, deflated by December CPI of the year
    v.g = arr((i, c) => { if (c.ltm) return st.ytd.rev; return i > 0 && v.rev[i - 1] > 0 && !st.cols[i - 1].ltm ? (v.rev[i] / v.rev[i - 1] - 1) * 100 : null; });
    v.greal = arr((i, c) => { const g = v.g[i]; if (!isN(g)) return null; if (mk !== 'TR') return ((1 + g / 100) / (1 + ((m && m.us_infl_lr) || 2.3) / 100) - 1) * 100; const p = c.ltm ? (m.cpi_last && m.cpi_last.yoy) : cpi[String(c.year)]; return isN(p) ? ((1 + g / 100) / (1 + p / 100) - 1) * 100 : null; });
    v.gnet = arr((i, c) => { if (c.ltm) return st.ytd.net; return i > 0 && v.net[i - 1] > 0 ? (v.net[i] / v.net[i - 1] - 1) * 100 : null; });
    function avg2(a, i) { if (!a) return null; const x = a[i]; const p = i > 0 && !st.cols[i].ltm ? a[i - 1] : (st.cols[i].ltm ? a[i - 2] : null); return isN(x) && isN(p) && p > 0 ? (x + p) / 2 : x; }
    st.last = n - 1;
  }

  // ===================================================================== suggested assumptions
  function suggest(st, row, m) {
    const v = st.v; const L = st.last; const TR = row.m === 'BIST';
    const recent = (a, k) => a.slice(Math.max(0, a.length - (k || 3))).filter(isN);
    const sv = m.survey || {};
    const why = {};
    // real revenue growth: 3-year median, 5-year compound rate, industry expectation (Damodaran) and macro
    const gHist = med(recent(v.greal, 3));
    const fyG = st.cols.map((c, i) => (c.ltm ? null : v.greal[i])).filter(isN).slice(-5);
    const gCagr = fyG.length >= 4 ? med(fyG) : null; // 5-year median: robust to one-off rebounds (e.g. post-pandemic) and commodity swings
    const diG = S.ref ? damInd(row) : null; const gInd = diG && diG.r && isN(diG.r.g5) ? clamp(((1 + diG.r.g5) / (1 + ((m && m.us_infl_lr) || 2.3) / 100) - 1) * 100, -5, 25) : null;
    const gMacro = TR ? (sv.gdp_ny || 3.5) : 2.0;
    const parts = [[gHist, 0.30], [gCagr, 0.25], [gInd, 0.20], [gMacro, 0.25]].filter(([x]) => isN(x)); const wsum = parts.reduce((a, [, w]) => a + w, 0);
    const g1 = clamp(parts.reduce((a, [x, w]) => a + x * w, 0) / wsum, -5, 25);
    const N = !st.bank && g1 > 12 ? 10 : 5; // high-growth firms need a longer horizon before the stable phase (Damodaran)
    const s = { N, cur: TR ? 'TRY' : 'USD', method: 'fx', midyear: true, tv: 'gordon', nonop: true };
    // inflation path (TRY: CBRT survey; USD: long-run US)
    const piUS = m.us_infl_lr || 2.3;
    if (TR) {
      const p1 = sv.cpi_12m || 25, p2 = sv.cpi_24m || 18, p5 = sv.cpi_5y || 12;
      s.infl = Array.from({ length: N }, (_, i) => (i === 0 ? p1 : i === 1 ? p2 : i >= 4 ? p5 : lerp(p2, p5, (i - 1) / 3)));
      s.term_infl = p5;
      why.infl = `TCMB Piyasa Katılımcıları Anketi (${(sv.date || '').slice(0, 7)}): 12 ay sonrası %${nf(p1)}, 24 ay sonrası %${nf(p2)}, 5 yıl sonrası %${nf(p5)}; aradaki yıllar doğrusal geçiş. Uç değer 5 yıllık beklenti.`;
    } else {
      s.infl = Array(N).fill(piUS); s.term_infl = piUS;
      why.infl = `Uzun dönem ABD enflasyonu ~%${nf(piUS)} (10 yıllık başabaş enflasyon civarı).`;
    }
    s.infl_us = piUS;
    s.term_real = TR ? 2.5 : 1.5;
    s.real_g = Array.from({ length: N }, (_, i) => lerp(g1, s.term_real, i / (N - 1)));
    why.real_g = `1. yıl reel büyüme %${nf(g1)} = ağırlıklı ortalama: son 3 yıl medyanı ${isN(gHist) ? '%' + nf(gHist) : 'yok'} (%30), son ${fyG.length} yılın medyanı ${isN(gCagr) ? '%' + nf(gCagr) : 'yok'} (%25), ${diG && diG.name ? 'Damodaran ' + esc(diG.name) + ' sektörü beklenen büyüme (reel) %' + nf(gInd) : 'sektör beklentisi yok'} (%20), ${TR ? 'gelecek yıl GSYH beklentisi' : 'ABD potansiyel büyümesi'} %${nf(gMacro)} (%25); eksik olanların ağırlığı diğerlerine dağıtılır, −5…+25 aralığında sınırlı. ${N}. yılda uzun dönem reel büyümeye (%${nf(s.term_real)}) doğrusal iner.${N === 10 ? ' Büyüme %12\'nin üzerinde olduğu için tahmin ufku 10 yıl: yüksek büyüme dönemi uzun, istikrarlı döneme geçiş kademeli.' : ''}`;
    if (st.bank) return suggestBank(st, row, m, s, why);
    // margins and intensities
    const emL = v.em[L], emMed = med(recent(v.em, 8));
    s.margin1 = isN(emL) ? emL : (emMed || 15);
    s.margin_t = isN(emMed) ? (s.margin1 + emMed) / 2 : s.margin1;
    s.margin = Array.from({ length: N }, (_, i) => lerp(s.margin1, s.margin_t, Math.min(1, i / (N - 1))));
    why.margin = `FAVÖK marjı: son dönem %${nf(emL)}, mevcut tüm yılların medyanı %${nf(emMed)}${TR ? ' (UMS 29 öncesi yıllar dahil; UMS 29 stok ve amortismanı yeniden değerlediği için 2023 sonrası raporlanan marjlar genelde düşüktür)' : ''}. Hedef (${N}. yıl) = son dönem ile uzun dönem medyanının ortalaması %${nf(s.margin_t)}: kısmi ortalamaya dönüş.`;
    s.da = clamp(med(recent(v.dap, 3)) || 4, 0, 30);
    const cx0 = clamp(med(recent(v.cxp, 3)) || s.da * 1.2, 0, 60);
    const gTr = s.term_real / 100;
    const ci = clamp(med(recent(v.capint, 3)) || 50, 5, 400);
    const cxT = clamp(s.da + gTr / (1 + gTr) * ci, s.da, Math.max(cx0, s.da));
    s.capex = Array.from({ length: N }, (_, i) => lerp(cx0, cxT, N > 1 ? i / (N - 1) : 0));
    s.nwc = clamp(med(recent(v.nwcp, 3)) ?? 10, -40, 60);
    why.da = `Amortisman/satış son 3 dönem medyanı.`;
    why.capex = `Yatırım harcaması/satış: bugün %${nf(cx0)} (son 3 dönem medyanı), ${N}. yılda sürdürülebilir düzeye %${nf(cxT)} iner = amortisman %${nf(s.da)} + büyüme yatırımı (uç reel büyüme × maddi+maddi olmayan duran varlık/satış %${nf(ci, 0)}; duran varlıklar UMS 29 ile cari fiyatta olduğundan yalnız reel büyüme yatırım ister). Uç dönemden sonra yeniden yatırım oranı = reel büyüme / reel RONIC.`;
    why.nwc = `İşletme sermayesi = ticari alacak + stok + sözleşme varlıkları − ticari borç − müşteri avansları/ertelenmiş gelir; satışa oranı son 3 dönem medyanı. Negatifse (perakende gibi) büyüme nakit getirir; enflasyonla nominal ihtiyaç da büyür.`;
    s.tax = TR ? m.tax_tr || 25 : m.tax_us || 23;
    why.tax = TR ? 'Türkiye kurumlar vergisi oranı %25 (2023 sonrası). Teşvikli/ihracatçı şirketlerde efektif oran düşük olabilir — tabloya bakın.' : 'ABD federal %21 + ortalama eyalet vergisi.';
    capital(s, row, st, m, why);
    { const pp = recent(v.payout || [], 3).filter((x) => x >= 0 && x <= 150); s.payout0 = clamp(isN(med(pp)) ? med(pp) : 0, 0, 100);
      why.payout0 = `Son 3 dönemin nakit temettü / net kâr medyanı %${nf(s.payout0, 0)}. Çok aşamalı DDM'de bu oran olgunluktaki sürdürülebilir orana (1 − g / ROE) doğrusal geçer.`; }
    s.roe_m = null; s.ri_w = 'g';
    s.ronic = null; // null → equal to terminal real WACC (no excess return in perpetuity)
    const Rr = rates(s, row); const wr = ((1 + Rr.waccT / 100) / (1 + s.term_infl / 100) - 1) * 100;
    const roicMed = med(recent(v.roic, 5));
    const roicReal = isN(roicMed) ? (TR ? ((1 + roicMed / 100) / (1 + ((m.cpi_last && m.cpi_last.yoy) || 30) / 100) - 1) * 100 : ((1 + roicMed / 100) / (1 + (m.us_infl_lr || 2.3) / 100) - 1) * 100) : null;
    if (isN(roicReal) && roicReal > wr + 1) s.ronic = Math.min(40, wr + 0.5 * (roicReal - wr));
    why.ronic = (isN(s.ronic) ? `Tarihsel reel ROIC (~%${nf(roicReal)}) reel sermaye maliyetinin (%${nf(wr)}) üzerinde: farkın yarısının kalıcı olduğu varsayıldı → %${nf(s.ronic)}. ` : `Tarihsel reel ROIC (${isN(roicReal) ? '~%' + nf(roicReal) : 'yok'}) sermaye maliyetinin üzerinde değil. `) + 'Reel olarak girilir. Boş = uç dönem reel WACC: yeni yatırımlar sermaye maliyeti kadar kazanır (kalıcı aşırı getiri yok; Damodaran). Yeniden yatırım oranı = reel büyüme / reel RONIC; enflasyon kaynaklı nominal büyüme ek yatırım gerektirmez.';
    s.exit = isN(row.secev) ? row.secev : 8;
    why.exit = 'Çıkış çarpanı yöntemi seçilirse: sektör medyanı FD/FAVÖK.';
    s.why = why;
    return s;
  }
  const DAMIND = {"Advertising/Marketing Services": "Advertising", "Aerospace & Defense": "Aerospace/Defense", "Agricultural Commodities/Milling": "Farming/Agriculture", "Air Freight/Couriers": "Transportation", "Airlines": "Air Transport", "Alternative Power Generation": "Green & Renewable Energy", "Aluminum": "Metals & Mining", "Apparel/Footwear": "Apparel", "Apparel/Footwear Retail": "Retail (Special Lines)", "Auto Parts: OEM": "Auto Parts", "Automotive Aftermarket": "Auto Parts", "Beverages: Alcoholic": "Beverage (Alcoholic)", "Beverages: Non-Alcoholic": "Beverage (Soft)", "Biotechnology": "Drugs (Biotechnology)", "Broadcasting": "Broadcasting", "Building Products": "Building Materials", "Cable/Satellite TV": "Cable TV", "Casinos/Gaming": "Hotel/Gaming", "Chemicals: Agricultural": "Chemical (Basic)", "Chemicals: Major Diversified": "Chemical (Diversified)", "Chemicals: Specialty": "Chemical (Specialty)", "Commercial Printing/Forms": "Office Equipment & Services", "Computer Communications": "Telecom. Equipment", "Computer Peripherals": "Computers/Peripherals", "Computer Processing Hardware": "Computers/Peripherals", "Construction Materials": "Construction Supplies", "Consumer Sundries": "Household Products", "Containers/Packaging": "Packaging & Container", "Contract Drilling": "Oilfield Svcs/Equip.", "Data Processing Services": "Information Services", "Department Stores": "Retail (General)", "Discount Stores": "Retail (General)", "Drugstore Chains": "Retail (Special Lines)", "Electric Utilities": "Utility (General)", "Electrical Products": "Electrical Equipment", "Electronic Components": "Electronics (General)", "Electronic Equipment/Instruments": "Electronics (General)", "Electronic Production Equipment": "Semiconductor Equip", "Electronics Distributors": "Retail (Distributors)", "Electronics/Appliance Stores": "Retail (Special Lines)", "Electronics/Appliances": "Electronics (Consumer & Office)", "Engineering & Construction": "Engineering/Construction", "Environmental Services": "Environmental & Waste Services", "Finance/Rental/Leasing": "Financial Svcs. (Non-bank & Insurance)", "Financial Conglomerates": "Financial Svcs. (Non-bank & Insurance)", "Financial Publishing/Services": "Information Services", "Food Distributors": "Food Wholesalers", "Food Retail": "Retail (Grocery and Food)", "Food: Major Diversified": "Food Processing", "Food: Meat/Fish/Dairy": "Food Processing", "Food: Specialty/Candy": "Food Processing", "Forest Products": "Paper/Forest Products", "Gas Distributors": "Oil/Gas Distribution", "Home Furnishings": "Furn/Home Furnishings", "Home Improvement Chains": "Retail (Building Supply)", "Homebuilding": "Homebuilding", "Hospital/Nursing Management": "Hospitals/Healthcare Facilities", "Hotels/Resorts/Cruise lines": "Hotel/Gaming", "Household/Personal Care": "Household Products", "Industrial Conglomerates": "Diversified", "Industrial Machinery": "Machinery", "Industrial Specialties": "Chemical (Specialty)", "Information Technology Services": "Computer Services", "Insurance Brokers/Services": "Insurance (General)", "Integrated Oil": "Oil/Gas (Integrated)", "Internet Retail": "Retail (Special Lines)", "Internet Software/Services": "Software (Internet)", "Investment Banks/Brokers": "Brokerage & Investment Banking", "Investment Managers": "Investments & Asset Management", "Investment Trusts/Mutual Funds": "Investments & Asset Management", "Life/Health Insurance": "Insurance (Life)", "Major Banks": "Bank (Money Center)", "Major Telecommunications": "Telecom. Services", "Managed Health Care": "Healthcare Support Services", "Marine Shipping": "Shipbuilding & Marine", "Media Conglomerates": "Entertainment", "Medical Distributors": "Healthcare Support Services", "Medical Specialties": "Healthcare Products", "Medical/Nursing Services": "Healthcare Support Services", "Metal Fabrication": "Machinery", "Miscellaneous": "Diversified", "Miscellaneous Commercial Services": "Business & Consumer Services", "Miscellaneous Manufacturing": "Diversified", "Motor Vehicles": "Auto & Truck", "Movies/Entertainment": "Entertainment", "Multi-Line Insurance": "Insurance (General)", "Office Equipment/Supplies": "Office Equipment & Services", "Oil & Gas Pipelines": "Oil/Gas Distribution", "Oil & Gas Production": "Oil/Gas (Production and Exploration)", "Oil Refining/Marketing": "Oil/Gas (Integrated)", "Oilfield Services/Equipment": "Oilfield Svcs/Equip.", "Other Consumer Services": "Business & Consumer Services", "Other Consumer Specialties": "Recreation", "Other Metals/Minerals": "Metals & Mining", "Other Transportation": "Transportation", "Packaged Software": "Software (System & Application)", "Pharmaceuticals: Major": "Drugs (Pharmaceutical)", "Pharmaceuticals: Other": "Drugs (Pharmaceutical)", "Precious Metals": "Precious Metals", "Property/Casualty Insurance": "Insurance (Prop/Cas.)", "Publishing: Books/Magazines": "Publishing & Newspapers", "Publishing: Newspapers": "Publishing & Newspapers", "Pulp & Paper": "Paper/Forest Products", "Railroads": "Transportation (Railroads)", "Real Estate Development": "Real Estate (Development)", "Real Estate Investment Trusts": "R.E.I.T.", "Recreational Products": "Recreation", "Regional Banks": "Banks (Regional)", "Restaurants": "Restaurant/Dining", "Semiconductors": "Semiconductor", "Services to the Health Industry": "Healthcare Support Services", "Specialty Stores": "Retail (Special Lines)", "Specialty Telecommunications": "Telecom. Services", "Steel": "Steel", "Telecommunications Equipment": "Telecom. Equipment", "Textiles": "Apparel", "Tobacco": "Tobacco", "Tools & Hardware": "Machinery", "Trucking": "Trucking", "Trucks/Construction/Farm Machinery": "Machinery", "Water Utilities": "Utility (Water)", "Wholesale Distributors": "Retail (Distributors)", "Wireless Telecommunications": "Telecom (Wireless)"};
  // Damodaran industry averages (data/acad/ref.json, scripts/academic.py): EM table for BIST, US table for US listings
  function damInd(row, name) {
    const R = S.ref && S.ref.ind; if (!R) return null;
    const reg = row.m === 'BIST' ? 'EM' : 'US'; const T = R[reg] || R.GLB; if (!T) return null;
    name = name || (S.damPick && S.damPick[row.s]) || DAMIND[row.ind] || null;
    const rr = name && T.rows.find((x) => x[0] === name);
    const o = {}; if (rr) T.cols.forEach((k, i) => { o[k] = rr[i + 1]; });
    return { reg, name: rr ? name : null, r: rr ? o : null, T, regName: reg === 'EM' ? 'Gelişen piyasalar' : 'ABD' };
  }
  const useA = (k, v) => ` <a href="#" class="hi" data-set="${k}" data-val="${(+v).toFixed(4)}">kullan</a>`;
  function capital(s, row, st, m, why) {
    const TR = row.m === 'BIST';
    const v = st.v; const L = st.last;
    s.rf = m.us10 || 4.5;
    s.erp = m.erp_mature || 4.23;
    const cds = TR ? (m.cds_tr || 250) / 100 : 0;
    s.cds = cds;
    s.crp = TR ? cds * (m.crp_mult || 1.5) : 0;
    why.rf = `ABD 10 yıllık getiri %${nf(s.rf, 2)} (${m.us10_date || ''}). Model önce USD bazında sermaye maliyeti kurar, sonra her yıl enflasyon farkıyla TL'ye çevirir (Fisher).`;
    why.erp = `${m.erp_src || 'Damodaran implied ERP'}: %${nf(s.erp, 2)}.`;
    why.crp = TR ? `Ülke risk primi = Türkiye 5Y CDS ${nf(m.cds_tr, 0)} bp × hisse/tahvil oynaklık oranı ${nf(m.crp_mult || 1.5, 1)} = %${nf(s.crp, 2)} (Damodaran yöntemi).` : 'ABD için ek ülke primi yok.';
    const braw = isN(row.bt) ? row.bt : isN(row.btv) ? row.btv : 1;
    s.beta_raw = braw;
    s.beta = clamp(0.67 * braw + 0.33, isN(row.bt) ? 0.4 : 0.5, 2.5);
    why.beta = `${isN(row.bt) ? `2 yıllık haftalık getirilerle ${TR ? 'XU100' : 'S&P 500'}'e karşı regresyon β = ${nf(braw, 2)}${isN(row.r2) ? ' (R² ' + nf(row.r2, 2) + ')' : ''}` : isN(row.btv) ? `TradingView 1 yıllık β = ${nf(braw, 2)}` : 'β verisi yok, 1,0 varsayıldı'}; Blume düzeltmesi 0,67·β + 0,33 = ${nf(s.beta, 2)}${isN(row.bt) ? '' : ' (regresyon yok: alt sınır 0,5)'}.`;
    s.spread = TR ? 2.0 : 1.5;
    why.spread = `Borç maliyeti = ABD 10Y + ${TR ? 'ülke temerrüt primi (CDS) + ' : ''}şirket kredi primi (varsayılan %${nf(s.spread)}). Tablolardan çıkan efektif faiz: ${pc(impliedKd(st))}.`;
    const D = isN(v.debt && v.debt[L]) ? v.debt[L] : 0; const E = row.mc || null;
    const dwRaw = E ? D / (D + E) * 100 : null;
    s.dw = isN(dwRaw) ? clamp(dwRaw, 0, 50) : 20;
    why.dw = `Piyasa değeri ${big(E)} ve finansal borç (kiralama dahil) ${big(D)} ile D/(D+E) = %${nf(dwRaw)}${dwRaw > 50 ? ' → hedef sermaye yapısı olarak %50 ile sınırlandı (yüksek borç ağırlığı WACC\'ı yapay biçimde düşürür)' : ''}.`;
    const di = damInd(row);
    if (di && di.r && isN(di.r.bu)) {
      const t = (TR ? m.tax_tr : m.tax_us) || 25; const de = E ? Math.min(D / E, 1.5) : di.r.de || 0;
      const bl = st.bank ? di.r.beta : di.r.bu * (1 + (1 - t / 100) * de); s.beta_bu = bl;
      why.beta += st.bank ? ` Damodaran sektör ortalaması (${di.regName}, ${esc(di.name)}, ${nf(di.r.n, 0)} şirket): kaldıraçlı β <b>${nf(bl, 2)}</b> (bankada kaldıraç faaliyetin parçası, yeniden kaldıraçlama yapılmaz).${useA('beta', bl)}`
        : ` Damodaran aşağıdan-yukarı β (${di.regName}, ${esc(di.name)}, ${nf(di.r.n, 0)} şirket): kaldıraçsız β ${nf(di.r.bu, 2)} × [1 + (1 − %${nf(t, 0)}) × D/E ${nf(de, 2)}] = <b>${nf(bl, 2)}</b>.${useA('beta', bl)}`;
      if (!isN(row.bt) && isN(bl) && bl > 0) { s.beta = clamp(bl, 0.3, 2.5); why.beta += ' Regresyon olmadığı için öneri aşağıdan-yukarı β.'; }
      else if (!st.bank && isN(bl) && bl > 0) { const b0 = s.beta; s.beta = clamp((b0 + bl) / 2, 0.4, 2.5); why.beta += ` <b>Öneri: iki betanın ortalaması ${nf(s.beta, 2)}</b> (regresyon betası tek hisse için gürültülü ve şirketin güncel kaldıracını yansıtmayabilir; sektör betası şirketin kendi borç/özkaynak oranıyla yeniden kaldıraçlandı).`; }
    }
    const dtr = m.dam_tr || (S.ref && S.ref.country && S.ref.country.Turkey);
    if (TR && dtr && isN(dtr.crp)) why.crp += ` Damodaran (${esc(dtr.rating || '')}): derece bazlı ÜRP %${nf(dtr.crp * 100, 2)}${useA('crp', dtr.crp * 100)}${isN(dtr.crp_cds) ? `, CDS bazlı %${nf(dtr.crp_cds * 100, 2)}${useA('crp', dtr.crp_cds * 100)}` : ''}; toplam ÖSP %${nf(dtr.erp * 100, 2)}.`;
    const fe = v.finexp && v.finexp[L]; const cov = isN(v.ebit && v.ebit[L]) && isN(fe) && Math.abs(fe) > 0 ? v.ebit[L] / Math.abs(fe) : null;
    const mcUSD = TR ? (row.mc && m.usdtry ? row.mc / m.usdtry : null) : row.mc;
    const tb = S.ref && S.ref.ratings && S.ref.ratings[isN(mcUSD) && mcUSD > 5e9 ? 'large' : 'small'];
    if (isN(cov) && tb && tb.length) {
      const hit = tb.filter((x) => cov >= x[0]).pop() || tb[0]; const sp = hit[3] * 100;
      s.synth = { cov, rating: hit[2], spread: sp };
      if (!TR) { s.spread = sp; why.spread = `Sentetik kredi notu (Damodaran): faiz karşılama FVÖK/faiz gideri = ${nf(cov, 1)}x → ${hit[2]}, temerrüt primi %${nf(sp, 2)} (${isN(mcUSD) && mcUSD > 5e9 ? 'büyük' : 'küçük/riskli'} şirket tablosu). Tablolardan çıkan efektif faiz: ${pc(impliedKd(st))}.`; }
      else why.spread += ` Damodaran sentetik not: FVÖK/finansman gideri ${nf(cov, 1)}x → ${hit[2]}, prim %${nf(sp, 2)}${useA('spread', sp)} (TL finansman giderine kur farkı ve yüksek nominal faiz dahil olduğundan karşılama oranı düşük görünebilir; ülke primi zaten ayrıca ekli).`;
    }
    { const t = (TR ? m.tax_tr : m.tax_us) || 25; const de = E ? Math.min(D / E, 1.5) : 0; const bh = s.beta / (1 + (1 - t / 100) * de); const dam = di && di.r && isN(di.r.bu) && !st.bank;
      s.beta_u = Math.round((dam ? di.r.bu : bh) * 1000) / 1000;
      why.beta_u = (dam ? `Damodaran ${esc(di.name)} sektörü kaldıraçsız β (nakit düzeltmeli) ${nf(di.r.bu, 2)}; ` : '') + `şirketin β'sı Hamada ile kaldıraçtan arındırılınca ${nf(bh, 2)} (D/E ${nf(de, 2)}). APV'de Ku = rf + βu × (ÖSP + ÜRP).`; }
  }
  function impliedKd(st) { const v = st.v; const L = st.last; const d = v.debt && (v.debt[L] + (v.debt[L - 1] || v.debt[L])) / 2; return isN(v.finexp && v.finexp[L]) && d > 0 ? Math.abs(v.finexp[L]) / d * 100 : null; }
  function suggestBank(st, row, m, s, why) {
    const v = st.v; const L = st.last;
    capital(s, row, st, m, why);
    s.dw = 0; why.dw = 'Bankada borç hammaddedir: özsermaye maliyetiyle (Ke) iskonto edilir.';
    const roeL = v.roe[L];
    s.roe1 = isN(roeL) ? roeL : 15;
    s.payout = clamp(isN(med(v.payout.slice(-4))) ? med(v.payout.slice(-4)) : 20, 0, 80);
    s.term_roe = null; // null → equal to terminal Ke
    s.term_real = 2.0;
    const keT = rates(s, row).keT;
    s.roe = Array.from({ length: s.N }, (_, i) => lerp(s.roe1, keT, s.N > 1 ? i / (s.N - 1) : 0));
    s.why = Object.assign(why, {
      roe: `Son 12 ay özkaynak kârlılığı %${nf(roeL)}; ${s.N}. yılda uç dönem özsermaye maliyetine (%${nf(keT)}) doğrusal yakınsama — dezenflasyonla nominal ROE ve Ke birlikte iner, uzun vadede aşırı getiri sıfırlanır. Bankanın hedef ROE'si farklıysa yılları elle değiştirin.`,
      payout: `Temettü dağıtım oranı son dönemlerin medyanı (%${nf(s.payout)}).`,
    });
    return s;
  }

  // ===================================================================== valuation engines
  function rates(inp, row) {
    const TR = inp.cur === 'TRY';
    const bu = isN(inp.beta_u) ? inp.beta_u : inp.beta;
    const ke = inp.rf + inp.beta * (inp.erp + inp.crp);
    const ku = inp.rf + bu * (inp.erp + inp.crp);
    const kd = inp.rf + inp.cds + inp.spread;
    const dw = inp.dw / 100;
    const wUSD = (1 - dw) * ke + dw * kd * (1 - inp.tax / 100);
    const conv = (r, pi) => ((1 + r / 100) * (1 + pi / 100) / (1 + inp.infl_us / 100) - 1) * 100;
    const fill = (x) => Array(inp.N).fill(x);
    let wacc, keT, waccT, kePath, kdPath, kdT, kuPath, kuT;
    if (inp.method === 'local' && TR) {
      const rfL = (m0().tr10 || 30) - inp.cds;
      const keL = rfL + inp.beta * (inp.erp + inp.crp);
      const kdL = (m0().tr10 || 30) + inp.spread;
      const kuL = rfL + bu * (inp.erp + inp.crp);
      const w = (1 - dw) * keL + dw * kdL * (1 - inp.tax / 100);
      wacc = fill(w); waccT = w; kePath = fill(keL); keT = keL; kdPath = fill(kdL); kdT = kdL; kuPath = fill(kuL); kuT = kuL;
    } else if (TR) {
      wacc = inp.infl.map((p) => conv(wUSD, p)); waccT = conv(wUSD, inp.term_infl);
      kePath = inp.infl.map((p) => conv(ke, p)); keT = conv(ke, inp.term_infl);
      kdPath = inp.infl.map((p) => conv(kd, p)); kdT = conv(kd, inp.term_infl);
      kuPath = inp.infl.map((p) => conv(ku, p)); kuT = conv(ku, inp.term_infl);
    } else {
      wacc = fill(wUSD); waccT = wUSD; kePath = fill(ke); keT = ke; kdPath = fill(kd); kdT = kd; kuPath = fill(ku); kuT = ku;
    }
    return { ke, kd, ku, wUSD, wacc, waccT, kePath, keT, kdPath, kdT, kuPath, kuT };
  }
  function m0() { return S.mkt || {}; }

  function dcf(st, row, inp, over) {
    const o = Object.assign({ dg: 0, dm: 0, dw: 0, dt: 0 }, over || {});
    const R = rates(inp, row);
    const v = st.v; const L = st.last;
    const N = inp.N; const t = inp.tax / 100;
    const wacc = R.wacc.map((w) => w + o.dw); const waccT = R.waccT + o.dw;
    const rows = { year: [], g: [], rev: [], ebitda: [], margin: [], da: [], ebit: [], tax: [], nopat: [], capex: [], dnwc: [], fcff: [], wacc, df: [], pv: [] };
    let rev = v.rev[L]; let df = 1;
    const y0 = Math.floor(st.cols[L].year);
    for (let i = 0; i < N; i++) {
      const real = inp.real_g[i] + o.dg; const pi = inp.infl[i];
      const g = ((1 + real / 100) * (1 + pi / 100) - 1) * 100;
      const prev = rev; rev = prev * (1 + g / 100);
      const mg = inp.margin[i] + o.dm;
      const ebitda = rev * mg / 100; const da = rev * inp.da / 100; const ebit = ebitda - da;
      const tax = Math.max(0, ebit) * t; const nopat = ebit - tax;
      const capex = rev * inp.capex[i] / 100; const dnwc = inp.nwc / 100 * (rev - prev);
      const fcff = nopat + da - capex - dnwc;
      const dfEnd = df / (1 + wacc[i] / 100);
      const dfUse = inp.midyear ? df / Math.sqrt(1 + wacc[i] / 100) : dfEnd;
      df = dfEnd;
      Object.entries({ year: y0 + i + 1, g, rev, ebitda, margin: mg, da, ebit, tax, nopat, capex, dnwc, fcff, df: dfUse, pv: fcff * dfUse }).forEach(([k, x]) => rows[k].push(x));
    }
    const gT = ((1 + (inp.term_real + o.dt) / 100) * (1 + inp.term_infl / 100) - 1) * 100;
    // reinvestment is driven by REAL growth: inflation lifts nominal NOPAT without new investment (Damodaran, valuation under inflation)
    const waccTr = ((1 + waccT / 100) / (1 + inp.term_infl / 100) - 1) * 100;
    const ronic = isN(inp.ronic) ? inp.ronic : waccTr;
    let tv, fcffT = null, err = null;
    const ebitdaN = rows.ebitda[N - 1];
    if (inp.tv === 'exit') { tv = ebitdaN * inp.exit; }
    else {
      if (waccT <= gT + 0.25) { err = 'Uç dönem WACC (%' + nf(waccT) + ') büyümeden (%' + nf(gT) + ') büyük olmalı.'; tv = NaN; }
      else {
        const revT = rows.rev[N - 1] * (1 + gT / 100);
        const ebitT = revT * (inp.margin[N - 1] + o.dm - inp.da) / 100;
        const nopatT = ebitT * (1 - t);
        const reinv = ronic > 0 ? clamp((inp.term_real + o.dt) / ronic, 0, 1) : 0;
        fcffT = nopatT * (1 - reinv);
        tv = fcffT / ((waccT - gT) / 100);
      }
    }
    const pvTV = tv * df;
    const sumPV = rows.pv.reduce((a, b) => a + b, 0);
    const ev = sumPV + pvTV;
    const nd = isN(v.netdebt[L]) ? v.netdebt[L] : 0;
    const mi = isN(v.mi && v.mi[L]) ? v.mi[L] : 0;
    const nonop = inp.nonop ? ((v.fininv && v.fininv[L]) || 0) + ((v.eqinv && v.eqinv[L]) || 0) : 0;
    const eq = ev - nd - mi + nonop;
    const sh = shares(st, row);
    const ps = sh ? eq / sh : null;
    const px = row.px;
    return { R, rows, gT, waccT, waccTr, ronic, reinv: ronic > 0 ? clamp((inp.term_real + o.dt) / ronic, 0, 1) * 100 : null, tv, pvTV, sumPV, ev, nd, mi, nonop, eq, sh, ps, up: isN(ps) && px ? (ps / px - 1) * 100 : null, tvShare: ev ? pvTV / ev * 100 : null,
      implMult: ebitdaN ? tv / ebitdaN : null, implG: inp.tv === 'exit' && isN(tv) ? (((tv * waccT / 100) - rows.fcff[N - 1]) / (tv + rows.fcff[N - 1])) * 100 : null, fcffT, err };
  }
  function ri(st, row, inp, over) {
    const o = Object.assign({ dr: 0, dk: 0, dt: 0 }, over || {});
    const R = rates(inp, row);
    const v = st.v; const L = st.last; const N = inp.N;
    let bv = v.eqP[L]; const bv0 = bv; let df = 1; const rows = { year: [], roe: [], ke: [], ni: [], div: [], bv: [], ri: [], df: [], pv: [] };
    const y0 = Math.floor(st.cols[L].year);
    for (let i = 0; i < N; i++) {
      const roe = inp.roe[i] + o.dr; const ke = R.kePath[i] + o.dk;
      const ni = bv * roe / 100; const div = ni * inp.payout / 100; const r = ni - bv * ke / 100;
      df = df / (1 + ke / 100);
      Object.entries({ year: y0 + i + 1, roe, ke, ni, div, bv: bv + ni - div, ri: r, df, pv: r * df }).forEach(([k, x]) => rows[k].push(x));
      bv = bv + ni - div;
    }
    const keT = R.keT + o.dk;
    const gT = ((1 + (inp.term_real + o.dt) / 100) * (1 + inp.term_infl / 100) - 1) * 100;
    const roeT = isN(inp.term_roe) ? inp.term_roe + o.dr : keT;
    let tv = NaN, err = null;
    if (keT <= gT + 0.25) err = 'Uç dönem Ke büyümeden büyük olmalı.'; else tv = (roeT - keT) / 100 * bv / ((keT - gT) / 100);
    const pvTV = tv * df; const sumPV = rows.pv.reduce((a, b) => a + b, 0);
    const eq = bv0 + sumPV + pvTV; const sh = shares(st, row); const ps = sh ? eq / sh : null;
    return { R, rows, gT, keT, roeT, tv, pvTV, sumPV, eq, ev: eq, bv0, sh, ps, up: isN(ps) && row.px ? (ps / row.px - 1) * 100 : null, tvShare: eq ? pvTV / eq * 100 : null, pb: bv0 ? eq / bv0 : null, err };
  }
  function shares(st, row) {
    if (isN(row.sh) && row.sh > 0) return row.sh;
    if (isN(row.mc) && isN(row.px) && row.px > 0) return row.mc / row.px;
    const c = st.v.cap && st.v.cap[st.last]; return isN(c) && c > 0 ? c : null; // BIST nominal 1 TL per share
  }
  const value = (o) => (S.st.bank ? ri : dcf)(S.st, S.row, S.inp, o);

  // ===================================================================== every other method on the same forecast
  // FCFE (target debt ratio), APV (unlevered value + PV of tax shields), spreadsheet DDM, residual income;
  // closed-form DDMs (Gordon, two-stage, H-model); justified multiples from fundamentals; comparables; blend.
  const zz = (a, i) => (a && isN(a[i]) ? a[i] : 0);
  const sum = (a) => a.reduce((x, y) => x + (isN(y) ? y : 0), 0);
  function eqModels(st, row, inp, F, shift) {
    const v = st.v, L = st.last, N = inp.N, t = inp.tax / 100, R = F.R, d = shift || 0;
    const IX = inp.cur === 'TRY'; // IAS 29: book equity restated by CPI, monetary gain/loss in net income
    const ke = R.kePath.map((x) => x + d), keT = R.keT + d, kd = R.kdPath, kdT = R.kdT, ku = R.kuPath.map((x) => x + d), kuT = R.kuT + d, gT = F.gT, piT = inp.term_infl;
    const parent = isN(v.net[L]) && isN(v.netall && v.netall[L]) && v.netall[L] > 0 && v.net[L] > 0 ? clamp(v.net[L] / v.netall[L], 0.3, 1) : 1;
    const cash0 = zz(v.cash, L) + zz(v.sti, L); let debt = Math.max(0, zz(v.debt, L));
    let bv = v.eqP[L]; const bv0 = bv;
    const roeM = isN(inp.roe_m) ? inp.roe_m : keT; const roeMr = ((1 + roeM / 100) / (1 + piT / 100) - 1) * 100;
    const pT = clamp(IX ? 1 - inp.term_real / roeMr : 1 - gT / roeM, 0, 1) * 100; const p0 = clamp(isN(inp.payout0) ? inp.payout0 : 0, 0, 100);
    const Y = { year: F.rows.year, int: [], ni: [], mg: [], niP: [], netinv: [], borrow: [], debt: [], fcfe: [], ke, dfE: [], dfEnd: [], pvE: [], payout: [], div: [], pvD: [], bvo: [], roe: [], chg: [], ri: [], pvR: [], ts: [], pvTS: [], ku, pvU: [], fcff: F.rows.fcff };
    let dfE = 1, dfU = 1;
    for (let i = 0; i < N; i++) {
      const ebit = F.rows.ebit[i]; const int = kd[i] / 100 * debt; const ebt = ebit - int; const ni = ebt - Math.max(0, ebt) * t;
      const netinv = F.rows.capex[i] - F.rows.da[i] + F.rows.dnwc[i]; const borrow = debt * F.rows.g[i] / 100; const fcfe = ni - netinv + borrow;
      const dE = dfE / (1 + ke[i] / 100), dEu = inp.midyear ? dfE / Math.sqrt(1 + ke[i] / 100) : dE; dfE = dE;
      const dU = dfU / (1 + ku[i] / 100), dUu = inp.midyear ? dfU / Math.sqrt(1 + ku[i] / 100) : dU; dfU = dU;
      const pi = inp.infl[i]; const mg = IX ? pi / 100 * (debt - cash0) : 0; const niP = (ni + mg) * parent;
      const payout = N > 1 ? lerp(p0, pT, i / (N - 1)) : pT; const div = Math.max(0, niP) * payout / 100;
      const chg = (IX ? ke[i] - pi : ke[i]) / 100 * bv; const ri = niP - chg; const ts = Math.max(0, Math.min(int, Math.max(0, ebit))) * t;
      Object.entries({ int, ni, mg, niP, netinv, borrow, debt: debt + borrow, fcfe, dfE: dEu, dfEnd: dE, pvE: fcfe * dEu, payout, div, pvD: div * dE, bvo: bv, roe: bv > 0 ? niP / bv * 100 : null, chg, ri, pvR: ri * dE, ts, pvTS: ts * dU, pvU: F.rows.fcff[i] * dUu }).forEach(([k, x]) => Y[k].push(x));
      debt += borrow; bv = bv * (1 + (IX ? pi / 100 : 0)) + niP - fcfe * parent; // clean surplus: distributions = FCFE (negative = equity injected)
    }
    const revT = F.rows.rev[N - 1] * (1 + gT / 100); const ebitT = revT * (inp.margin[N - 1] - inp.da) / 100; const nopatT = ebitT * (1 - t);
    const ronic = isN(inp.ronic) ? inp.ronic : F.waccTr; const reinv = ronic > 0 ? clamp(inp.term_real / ronic, 0, 1) : 0;
    const fcffT = nopatT * (1 - reinv); const intT = kdT / 100 * debt; const ebtT = ebitT - intT; const niT = ebtT - Math.max(0, ebtT) * t;
    const fcfeT = niT - nopatT * reinv + debt * gT / 100;
    const ok = (r) => r > gT + 0.25; const cap = (cf, r) => (ok(r) ? cf / ((r - gT) / 100) : NaN);
    const sh = F.sh, px = row.px, mi = F.mi, nonop = F.nonop;
    const pack = (eq, tv, pvtv, extra) => Object.assign({ eq, ps: sh ? eq / sh : null, up: sh && px ? (eq / sh / px - 1) * 100 : null, tv, pvTV: pvtv, tvShare: eq ? pvtv / eq * 100 : null }, extra || {});
    const tvE = cap(fcfeT, keT); const fcfe = pack(sum(Y.pvE) + tvE * dfE + cash0 + nonop - mi, tvE, tvE * dfE, { fcfeT, cash0, sumPV: sum(Y.pvE) });
    const niPT = (niT + (IX ? piT / 100 * (debt - cash0) : 0)) * parent; const dT = Math.max(0, niPT) * pT / 100; const tvD = cap(dT, keT);
    const ddm = pack(sum(Y.pvD) + tvD * dfE, tvD, tvD * dfE, { dT, pT, p0, sumPV: sum(Y.pvD) });
    const riT = niPT - (IX ? keT - piT : keT) / 100 * bv; const w = inp.ri_w == null || inp.ri_w === 'g' ? null : +inp.ri_w;
    const tvR = w == null ? cap(riT, keT) : riT / (1 + keT / 100 - w);
    const riEq = bv0 + sum(Y.pvR) + tvR * dfE;
    const ri = pack(riEq, tvR, tvR * dfE, { riT, bv0, bvN: bv, roeT: bv > 0 ? niPT / bv * 100 : null, w, sumPV: sum(Y.pvR), pb: bv0 ? riEq / bv0 : null });
    const tvU = cap(fcffT, kuT); const tsT = Math.max(0, Math.min(intT, ebitT)) * t; const tvTS = cap(tsT, kuT);
    const vU = sum(Y.pvU) + tvU * dfU; const pvTS = sum(Y.pvTS) + tvTS * dfU;
    const apv = pack(vU + pvTS - F.nd - mi + nonop, tvU, tvU * dfU, { vU, pvTS, tvTS, kuT, sumPV: sum(Y.pvU) });
    return { Y, IX, piT, gT, keT, kuT, kdT, parent, fcfe, ddm, ri, apv, niT: niPT, niTn: niT, nopatT, reinv: reinv * 100, debtN: debt, bvN: bv, roeM, pT };
  }
  function eqBank(st, row, inp, B) {
    const R = B.rows, N = inp.N, gT = B.gT, keT = B.keT; const roeT = B.roeT;
    const pT = clamp(1 - gT / roeT, 0, 1) * 100; const bvN = R.bv[N - 1];
    const niT = roeT / 100 * bvN; const dT = niT * pT / 100; const dfN = R.df[N - 1];
    const tvD = keT > gT + 0.25 ? dT / ((keT - gT) / 100) : NaN; const eq = sum(R.div.map((x, i) => x * R.df[i])) + tvD * dfN;
    const sh = B.sh, px = row.px;
    return { parent: 1, gT, keT, pT, roeM: roeT, niT, bvN, Y: { year: R.year, ni: R.ni, niP: R.ni, div: R.div, payout: R.div.map(() => inp.payout), roe: R.roe, ke: R.ke }, ddm: { eq, ps: sh ? eq / sh : null, up: sh && px ? (eq / sh / px - 1) * 100 : null, tv: tvD, pvTV: tvD * dfN, tvShare: eq ? tvD * dfN / eq * 100 : null, dT, pT, p0: inp.payout, sumPV: sum(R.div.map((x, i) => x * R.df[i])) }, ri: B };
  }
  // closed-form dividend models (per share) — Gordon, two-stage, H-model, implied growth
  function ddmClosed(st, row, inp, E, R) {
    const v = st.v, L = st.last, sh = S.res.sh, px = row.px, N = inp.N;
    const dStat = sh && isN(v.div && v.div[L]) && v.div[L] < 0 ? -v.div[L] / sh : null;
    const D0 = isN(row.dy) && row.dy > 0 && px ? row.dy / 100 * px : dStat;
    const r = E.keT, gL = E.gT; const pay = st.bank ? inp.payout : inp.payout0; const IX = inp.cur === 'TRY' && !st.bank;
    const roe = med((v.roe || []).slice(-3)); const b = 1 - clamp(isN(pay) ? pay : 0, 0, 100) / 100;
    const gS = isN(roe) ? (IX ? ((1 + clamp(b * roe, -5, 8) / 100) * (1 + inp.infl[0] / 100) - 1) * 100 : clamp(b * roe, -5, 12)) : gL;
    if (!isN(D0) || D0 <= 0 || r <= gL + 0.25) return { D0, r, gL, gS, b: b * 100, roe, na: true };
    const gordon = D0 * (1 + gL / 100) / ((r - gL) / 100);
    let pv = 0, df = 1, D = D0; const kp = R.kePath;
    for (let i = 0; i < N; i++) { D *= 1 + gS / 100; df /= 1 + kp[i] / 100; pv += D * df; }
    const two = pv + D * (1 + gL / 100) / ((r - gL) / 100) * df;
    const H = N / 2; const hm = D0 * ((1 + gL / 100) + H * (gS - gL) / 100) / ((r - gL) / 100);
    const gImp = px ? (r / 100 * px - D0) / (px + D0) * 100 : null;
    const rImp = px ? (D0 * (1 + gL / 100) / px) * 100 + gL : null;
    return { D0, r, gL, gS, b: b * 100, roe, gordon, two, hm, H, gImp, rImp, src: isN(row.dy) && row.dy > 0 ? 'TradingView temettü verimi × fiyat' : 'son yıl nakit temettü / hisse' };
  }
  // justified multiples from forecasted fundamentals: P/E = p/(r−g), P/B = (ROE−g)/(r−g), P/S = PM·p·(1+g)/(r−g)
  function justified(st, row, inp, E) {
    const v = st.v, L = st.last, sh = S.res.sh, px = row.px; const r = E.keT, g = E.gT, p = E.pT;
    const eps0 = sh ? v.net[L] / sh : null, epsM = sh ? E.Y.niP[0] / sh : null; const eps1 = epsM > 0 ? epsM : eps0 > 0 ? eps0 * (1 + g / 100) : epsM; const e1src = epsM > 0 ? 'EPS (Y1 forecast)' : 'EPS₀ × (1 + g)'; const bvps = sh ? v.eqP[L] / sh : null, sps = sh && !st.bank && isN(v.rev[L]) ? v.rev[L] / sh : null;
    // normalized fundamentals (average ROE × current book): median of the last five reported periods
    const roeH = med((v.roe || []).slice(-5)); const roeF = isN(roeH) ? roeH + (E.IX ? E.piT : 0) : null; const pmF = st.bank ? null : med((v.nm || []).slice(-5));
    const den = (r - g) / 100; if (den <= 0.0025) return { na: true, r, g };
    const L1 = p / 100 / den, T1 = p / 100 * (1 + g / 100) / den, PB = isN(roeF) ? (roeF - g) / 100 / den : null, PS = isN(pmF) ? pmF / 100 * p / 100 * (1 + g / 100) / den : null;
    const rows = [
      { k: 'pe1', n: 'Leading P/E', f: 'p / (r − g)', j: L1, a: px && eps1 > 0 ? px / eps1 : null, base: eps1, bl: e1src },
      { k: 'pe0', n: 'Trailing P/E', f: 'p (1 + g) / (r − g)', j: T1, a: row.pe, base: eps0, bl: 'EPS (LTM)' },
      { k: 'pb', n: 'P/B', f: '(ROE − g) / (r − g)', j: PB, a: row.pb, base: bvps, bl: 'book value / share' },
    ];
    if (!st.bank) rows.push({ k: 'ps', n: 'P/S', f: 'PM × p × (1 + g) / (r − g)', j: PS, a: sps && px ? px / sps : null, base: sps, bl: 'sales / share' });
    rows.forEach((x) => { x.px = isN(x.j) && x.j > 0 && isN(x.base) && x.base > 0 ? x.j * x.base : null; });
    const e1r = isN(eps1) ? eps1 / (r / 100) : null; const pvgo = isN(e1r) && px ? px - e1r : null;
    const vals = rows.map((x) => x.px).filter((x) => isN(x) && x > 0);
    return { r, g, p, roeF, pmF, rows, eps0, eps1, bvps, sps, e1r, pvgo, pvgoSh: isN(pvgo) && px ? pvgo / px * 100 : null, peNoG: 1 / (r / 100), peG: isN(pvgo) && eps1 > 0 ? pvgo / eps1 : null, ps: vals.length ? med(vals) : null, lo: vals.length ? Math.min(...vals) : null, hi: vals.length ? Math.max(...vals) : null,
      gPB: (() => { if (!(isN(roeF) && isN(row.pb) && Math.abs(1 - row.pb) > 0.02)) return null; const x = (roeF - row.pb * r) / (1 - row.pb); return x < r - 0.25 && x > -30 ? x : null; })(),
      pbNote: isN(roeF) && isN(row.pb) ? (row.pb < 1 && roeF > r ? 'P/B < 1 while normalized ROE > r: the price implies ROE falling below the cost of equity' : row.pb > 1 && roeF < r ? 'P/B > 1 while ROE < r: the price implies ROE rising above the cost of equity' : null) : null };
  }
  // method of comparables: peers from the same industry (else sector) of the same exchange
  function comps(st, row) {
    const v = st.v, L = st.last, sh = S.res.sh;
    let P = S.list.filter((r) => r.m === row.m && r.s !== row.s && r.ind && r.ind === row.ind), basis = 'industry · ' + (row.ind || '');
    if (P.length < 4) { P = S.list.filter((r) => r.m === row.m && r.s !== row.s && r.sec && r.sec === row.sec); basis = 'sector · ' + (row.sec || ''); }
    P = P.slice().sort((a, b) => (b.mc || 0) - (a.mc || 0)).slice(0, 30);
    const st1 = (k, cap) => { const xs = P.map((r) => [r[k], r.mc]).filter(([x]) => isN(x) && x > 0 && x < cap); if (!xs.length) return null;
      const a = xs.map((x) => x[0]); return { n: a.length, med: med(a), mean: d3.mean(a), hm: a.length / sum(a.map((x) => 1 / x)), whm: sum(xs.map((x) => x[1] || 0)) / sum(xs.map(([x, w]) => (w || 0) / x)), q1: d3.quantile(a.slice().sort((x, y) => x - y), 0.25), q3: d3.quantile(a.slice().sort((x, y) => x - y), 0.75) }; };
    const eps0 = sh ? v.net[L] / sh : null, bvps = sh ? v.eqP[L] / sh : null, ebitda = st.bank ? null : v.ebitda[L];
    const nd = S.res.nd || 0, mi = S.res.mi || 0, nonop = S.res.nonop || 0;
    const D0 = isN(row.dy) && row.dy > 0 && row.px ? row.dy / 100 * row.px : null;
    const ms = [
      { k: 'pe', n: 'P/E', s: st1('pe', 200), co: row.pe, imp: (m) => (eps0 > 0 ? m * eps0 : null) },
      { k: 'pb', n: 'P/B', s: st1('pb', 50), co: row.pb, imp: (m) => (bvps > 0 ? m * bvps : null) },
    ];
    if (!st.bank) ms.push({ k: 'eve', n: 'EV/EBITDA', s: st1('eve', 100), co: row.eve, imp: (m) => (ebitda > 0 && sh ? (ebitda * m - nd - mi + nonop) / sh : null) });
    ms.push({ k: 'dy', n: 'Dividend yield %', s: st1('dy', 50), co: row.dy, imp: (m) => (D0 > 0 ? D0 / (m / 100) : null), inv: true });
    ms.forEach((m) => { if (m.s) { m.pMed = m.imp(m.s.med); m.pHm = m.imp(m.s.hm); m.pLo = m.imp(m.inv ? m.s.q3 : m.s.q1); m.pHi = m.imp(m.inv ? m.s.q1 : m.s.q3); } });
    const core = ms.filter((m) => m.k !== 'dy').map((m) => m.pMed).filter((x) => isN(x) && x > 0);
    const rng = ms.filter((m) => m.k !== 'dy').flatMap((m) => [m.pLo, m.pHi]).filter((x) => isN(x) && x > 0);
    return { P, basis, ms, ps: core.length ? med(core) : null, lo: rng.length ? Math.min(...rng) : null, hi: rng.length ? Math.max(...rng) : null };
  }
  // which model fits this company (criteria: dividend policy, sign of free cash flow, leverage stability, control perspective)
  function fitAll(st, row) {
    const v = st.v, cols = st.cols, TR = row.m === 'BIST';
    const fy = cols.map((c, i) => i).filter((i) => !cols[i].ltm).slice(-4);
    const pays = fy.map((i) => v.payout && v.payout[i]).filter(isN); const payer = pays.filter((p) => p > 0).length; const sdp = pays.length > 1 ? d3.deviation(pays) : null;
    if (st.bank) return {
      fcff: [0, 'Bankada borç faaliyetin hammaddesidir; firma değeri ve FCFF anlamlı değildir.'], fcfe: [0, 'Banka için FCFE, mevduat/kredi akışlarından ayrıştırılamaz; temettü kapasitesi RI ile ölçülür.'], apv: [0, 'Banka için uygulanmaz.'],
      ri: [3, 'Finansal kuruluşlarda standart yöntem: defter değeri + Ke üzerindeki kâr (artık gelir).'], ddm: payer >= 3 ? [3, 'Düzenli temettü dağıtıyor: DDM uygun.'] : [2, 'Temettü düzensiz: DDM, dağıtım oranı varsayımına duyarlı.'],
      just: [3, 'Gerekçeli PD/DD = (ROE − g)/(r − g): bankalar için en çok kullanılan çarpan.'], comps: [2, 'Aynı sektördeki bankalarla F/K ve PD/DD karşılaştırması.'] };
    const fcfH = fy.map((i) => v.fcff && v.fcff[i]).filter(isN); const posF = fcfH.filter((x) => x > 0).length;
    const fcfeH = fy.map((i) => (isN(v.cfo[i]) && isN(v.capexA[i]) ? v.cfo[i] - v.capexA[i] + (i > 0 && isN(v.debt[i]) && isN(v.debt[i - 1]) ? v.debt[i] - v.debt[i - 1] : 0) : null)).filter(isN); const posE = fcfeH.filter((x) => x > 0).length;
    const lev = fy.map((i) => (isN(v.debt[i]) && isN(v.eqP[i]) && v.eqP[i] > 0 ? v.debt[i] / (v.debt[i] + v.eqP[i]) : null)).filter(isN); const dl = lev.length > 1 ? (Math.max(...lev) - Math.min(...lev)) * 100 : 0;
    const L = st.last; const eps = v.net[L] > 0, ebitda = v.ebitda[L] > 0;
    return {
      fcff: posF >= 2 ? [3, `Firmaya serbest nakit akışı son ${fcfH.length} yılın ${posF}'inde pozitif. FCFF tüm sermaye sağlayıcılarına ait nakdi ölçer, kaldıraç değişse de tutarlıdır; kontrol perspektifine uygundur.`] : [2, `Serbest nakit akışı son yıllarda çoğunlukla negatif (${posF}/${fcfH.length} pozitif): değerin büyük kısmı uç değerden gelir; RI ile karşılaştırın.`],
      fcfe: posE >= 3 && dl < 15 ? [3, `Özsermayeye serbest nakit akışı ${posE}/${fcfeH.length} yıl pozitif ve borç oranı istikrarlı (±${nf(dl / 2, 0)} puan): FCFE doğrudan ve uygun.`] : posE >= 2 ? [2, `FCFE ${posE}/${fcfeH.length} yıl pozitif; borç oranı ${nf(dl, 0)} puan oynamış — hedef borç oranı varsayımına (DR) duyarlı.`] : [1, 'FCFE negatif veya oynak, ya da kaldıraç değişken: FCFF daha güvenilir (kaldıracı değişen, FCFE\'si negatif şirket).'],
      apv: dl >= 15 ? [3, `Borç oranı son yıllarda ${nf(dl, 0)} puan değişmiş: APV (kaldıraçsız değer + borcun vergi kalkanı) uygun.`] : [2, 'APV, FCFF\'in sağlamasıdır: kaldıraçsız işletme değeri ile borcun vergi kalkanını ayrı gösterir (finansal sıkıntı maliyeti dahil değil).'],
      ri: posF < 2 ? [3, 'Serbest nakit akışı negatif: artık gelir değeri bugüne yaklaştırır, RI uygun.'] : [2, `RI defter değeri ve tahakkuk kârına dayanır${TR ? '; UMS 29: defter değeri TÜFE ile endekslenir, bu yüzden sermaye maliyeti (Ke − enflasyon) ile uygulanır ve net kâra parasal kazanç eklenir' : ''}. FCFE ile aynı tahmine dayanır; fark uç değer (kalıcılık) varsayımından gelir.`],
      ddm: payer >= 3 && (sdp == null || sdp < 25) ? [3, `Son ${pays.length} yılın ${payer}'inde temettü ödemiş, dağıtım oranı istikrarlı (std ${nf(sdp, 0)} puan): DDM uygun (azınlık hissedar bakışı).`] : payer >= 1 ? [2, `Temettü var ama düzensiz (${payer}/${pays.length} yıl, std ${nf(sdp, 0)} puan): DDM sınırlı, FCFE/FCFF tercih edilir.`] : [1, 'Temettü ödemiyor: DDM yalnızca dağıtım oranının olgunluğa kadar kademeli arttığı varsayımıyla hesaplanır.'],
      just: eps ? [2, 'Gerekçeli çarpanlar tek aşamalı (Gordon) varsayıma dayanır; olgun şirketler için anlamlı, yüksek büyüme dönemindekiler için kaba.'] : [1, 'Kâr negatif: F/K anlamsız; PD/DD ve F/S öne çıkar.'],
      comps: ebitda || eps ? [2, 'Benzer şirketlerin çarpanları (medyan, harmonik ortalama): göreli değer — sektörün kendisi pahalı/ucuz olabilir.'] : [1, 'Kâr ve FAVÖK negatif: çarpanlar sınırlı.'] };
  }
  const MW = { fcff: 30, fcfe: 15, apv: 5, ri: 15, ddm: 10, just: 10, comps: 15 }, MWB = { ri: 40, ddm: 20, just: 15, comps: 25 };
  const FITF = [0, 0.25, 0.6, 1];
  function methods() {
    const st = S.st, r = S.res, E = S.E, J = S.J, C = S.C, fit = S.fit, px = S.row.px; const bank = st.bank;
    const up = (ps) => (isN(ps) && px ? (ps / px - 1) * 100 : null);
    const M = [];
    const add = (k, n, grp, ps, lo, hi, tab, sub) => M.push({ k, n, grp, ps, lo, hi, up: up(ps), fit: fit[k] || [2, ''], tab, sub });
    const rg = S.rng || {};
    if (bank) {
      add('ri', 'Residual income', 'Intrinsic · equity', r.ps, rg.ri && rg.ri[0], rg.ri && rg.ri[1], 'iv', 'ri');
      add('ddm', 'Dividend discount (multi-stage)', 'Intrinsic · equity', E.ddm.ps, rg.ddm && rg.ddm[0], rg.ddm && rg.ddm[1], 'iv', 'ddm');
    } else {
      add('fcff', 'DCF · FCFF', 'Intrinsic · firm', r.ps, rg.fcff && rg.fcff[0], rg.fcff && rg.fcff[1], 'iv', 'fcff');
      add('fcfe', 'DCF · FCFE', 'Intrinsic · equity', E.fcfe.ps, rg.fcfe && rg.fcfe[0], rg.fcfe && rg.fcfe[1], 'iv', 'fcfe');
      add('apv', 'APV', 'Intrinsic · firm', E.apv.ps, rg.apv && rg.apv[0], rg.apv && rg.apv[1], 'iv', 'apv');
      add('ri', 'Residual income', 'Intrinsic · equity', E.ri.ps, rg.ri && rg.ri[0], rg.ri && rg.ri[1], 'iv', 'ri');
      add('ddm', 'Dividend discount (multi-stage)', 'Intrinsic · equity', E.ddm.ps, rg.ddm && rg.ddm[0], rg.ddm && rg.ddm[1], 'iv', 'ddm');
    }
    add('just', 'Justified multiples', 'Market · fundamentals', J.ps, J.lo, J.hi, 'mk', null);
    add('comps', 'Comparables (' + C.P.length + ' peers)', 'Market · relative', C.ps, C.lo, C.hi, 'mk', null);
    const base = bank ? MWB : MW; const wv = S.view.w || {};
    M.forEach((m) => { const ok = isN(m.ps) && m.ps > 0; m.ok = ok; m.wd = ok ? Math.round((base[m.k] || 0) * FITF[m.fit[0]]) : 0; m.w = ok ? (isN(wv[m.k]) ? wv[m.k] : m.wd) : 0; });
    const tw = sum(M.map((m) => m.w)); const blend = tw ? sum(M.map((m) => m.w * m.ps)) / tw : null;
    return { M, blend, up: up(blend), tw };
  }

  // ===================================================================== analysis helpers
  function scenarios() {
    const bank = S.st.bank; const sc = S.view.sc || (S.view.sc = bank
      ? [{ n: 'Bear', p: 25, dr: -4, dk: 2, dt: -0.5 }, { n: 'Base', p: 50, dr: 0, dk: 0, dt: 0 }, { n: 'Bull', p: 25, dr: 3, dk: -1.5, dt: 0.5 }]
      : [{ n: 'Bear', p: 25, dg: -3, dm: -2, dw: 1.5, dt: -0.5 }, { n: 'Base', p: 50, dg: 0, dm: 0, dw: 0, dt: 0 }, { n: 'Bull', p: 25, dg: 3, dm: 2, dw: -1, dt: 0.5 }]);
    const out = sc.map((x) => Object.assign({}, x, { r: value(x) }));
    const tw = out.reduce((a, x) => a + x.p, 0);
    const wv = tw ? out.reduce((a, x) => a + (isN(x.r.ps) ? x.r.ps * x.p : 0), 0) / tw : null;
    return { out, wv };
  }
  function grid(kx, xs, ky, ys) { return ys.map((y) => xs.map((x) => { const o = {}; o[kx] = x; o[ky] = y; return value(o).ps; })); }
  function solve(key, target, lo, hi) {
    const f = (x) => { const o = {}; o[key] = x; const r = value(o).ps; return isN(r) ? r - target : NaN; };
    const n = 80; let pa = null, pf = null;
    for (let k = 0; k <= n; k++) {
      const x = lo + (hi - lo) * k / n; const fx = f(x);
      if (!isN(fx)) { pa = null; continue; }
      if (pa !== null && pf * fx <= 0) {
        let a = pa, b = x, fa = pf;
        for (let i = 0; i < 50; i++) { const c = (a + b) / 2; const fc = f(c); if (!isN(fc)) return null; if (fa * fc <= 0) b = c; else { a = c; fa = fc; } if (Math.abs(b - a) < 1e-4) break; }
        return (a + b) / 2;
      }
      pa = x; pf = fx;
    }
    return null;
  }


  // ===================================================================== company summary (rule-based, from the numbers)
  function summary() {
    const st = S.st, row = S.row, v = st.v, L = st.last, m = S.mkt, r = S.res; const TR = row.m === 'BIST';
    const b = [];
    const sec = [row.sec, row.ind].filter(Boolean).join(' · ');
    b.push(`<b>${esc(row.n)}</b> (${esc(row.s)}, ${TR ? 'Borsa İstanbul' : 'ABD'}) — ${esc(sec || 'sektör bilgisi yok')}${isN(row.emp) ? `, ${nf(row.emp, 0)} çalışan` : ''}. Piyasa değeri ${big(row.mc)} ${row.cur || ''}${TR && m.usdtry ? ` (≈ $${big(row.mc / m.usdtry)})` : ''}; son veri dönemi ${esc(st.cols[L].label)}.`);
    if (st.bank) {
      b.push(`Son 12 ay net kâr ${big(v.net[L])} TL, özkaynak ${big(v.eqP[L])} TL → <b>ROE %${nf(v.roe[L])}</b> (yıl başından beri net kâr ${sg(st.ytd.net, 0, '%')} nominal). Aktif büyüklüğü ${big(v.assets[L])} TL, kredi/mevduat %${nf(v.ld[L], 0)}.`);
      b.push(`Gelir yapısı: net faiz geliri ${big(v.nii[L])}, net ücret-komisyon ${big(v.fees[L])}; maliyet/gelir %${nf(v.cost_inc[L], 0)}, karşılık/gelir %${nf(v.prov_inc[L], 0)}.`);
      if (r) b.push(`Özsermaye maliyeti (Ke) ilk yıl %${nf(r.R.kePath[0])}, uç dönem %${nf(r.keT)}. ROE ${v.roe[L] > r.R.kePath[0] ? '<span class="up">Ke\'nin üzerinde → değer yaratıyor</span>' : '<span class="dn">Ke\'nin altında → defter değerinin altında fiyatlanması beklenir</span>'}. Gerekçeli PD/DD ${nf(r.pb, 2)}x, piyasa PD/DD ${nf(row.pb, 2)}x.`);
    } else {
      const gr = v.greal[L]; const g3 = med(v.greal.slice(-4, -1));
      b.push(`Son 12 ay satış ${big(v.rev[L])} ${st.cur}; ${TR ? `nominal büyüme ${sg(v.g[L], 0, '%')}, <b>reel ${sg(gr, 1, '%')}</b>` : `büyüme ${sg(v.g[L], 1, '%')}`} (önceki yılların reel medyanı ${sg(g3, 1, '%')}).`);
      const em = v.em[L], em5 = med(v.em.slice(-6, -1));
      b.push(`Kârlılık: brüt marj %${nf(v.gm[L])}, <b>FAVÖK marjı %${nf(em)}</b> (5 yıl medyanı %${nf(em5)} → ${isN(em) && isN(em5) ? (em > em5 + 1 ? '<span class="up">ortalamanın üzerinde</span>' : em < em5 - 1 ? '<span class="dn">ortalamanın altında</span>' : 'ortalamaya yakın') : '—'}), net marj %${nf(v.nm[L])}, ROE %${nf(v.roe[L])}, ROIC ~%${nf(v.roic[L])}.`);
      const nd = v.netdebt[L], nde = v.nd_e[L];
      b.push(`Bilanço: ${isN(nd) ? (nd < 0 ? `<span class="up">net nakit ${big(-nd)}</span>` : `net borç ${big(nd)} (net borç/FAVÖK ${nf(nde, 1)}x${nde > 3 ? ' — <span class="dn">yüksek kaldıraç</span>' : ''})`) : '—'}.${isN(v.fxpos && v.fxpos[L]) ? ` Net döviz pozisyonu ${big(v.fxpos[L])} TL${v.fxpos[L] < 0 ? ' (<span class="dn">kısa: kur artışı bilançoya zarar</span>)' : ' (uzun: kur artışı lehine)'}.` : ''}${isN(v.expsh[L]) ? ` İhracat satışların %${nf(v.expsh[L], 0)}'i.` : ''}`);
      b.push(`Nakit: faaliyet nakit akışı FAVÖK'ün %${nf(v.cconv[L], 0)}'i, yatırım harcaması satışların %${nf(v.cxp[L])}'i, serbest nakit akışı marjı %${nf(v.fcfm[L])}.`);
    }
    const mult = [isN(row.pe) ? `F/K ${nf(row.pe, 1)}x${isN(row.secpe) ? ' (sektör ' + nf(row.secpe, 1) + 'x)' : ''}` : null, isN(row.pb) ? `PD/DD ${nf(row.pb, 2)}x${isN(row.secpb) ? ' (sektör ' + nf(row.secpb, 2) + 'x)' : ''}` : null, isN(row.eve) && !st.bank ? `FD/FAVÖK ${nf(row.eve, 1)}x${isN(row.secev) ? ' (sektör ' + nf(row.secev, 1) + 'x)' : ''}` : null].filter(Boolean);
    if (mult.length) b.push('Çarpanlar: ' + mult.join(', ') + '.');
    if (isN(row.hi) && isN(row.lo) && row.hi > row.lo) b.push(`Fiyat 52 haftalık bandın %${nf((row.px - row.lo) / (row.hi - row.lo) * 100, 0)} konumunda (${nf(row.lo, 2)} – ${nf(row.hi, 2)}); 1 yıllık getiri ${sg(row.py, 0, '%')}; β ${nf(S.sug.beta_raw, 2)}.`);
    if (S.MM && isN(S.MM.blend)) { const ok = S.MM.M.filter((m) => m.ok); b.push(`<b>Tüm yöntemlerin ağırlıklı adil değeri ${nf(S.MM.blend, 2)} ${st.cur}</b> → fiyata göre <span class="${S.MM.up >= 0 ? 'up' : 'dn'}">${sg(S.MM.up, 0, '%')}</span> (${ok.length} yöntem; aralık ${nf(Math.min(...ok.map((m) => m.ps)), 2)} – ${nf(Math.max(...ok.map((m) => m.ps)), 2)}; ${ok.filter((m) => m.ps > row.px).length} yöntem fiyatın üzerinde).`); }
    if (r && isN(r.ps)) b.push(`<b>Model: hisse başına ${nf(r.ps, 2)} ${st.cur}</b> → fiyata göre <span class="${r.up >= 0 ? 'up' : 'dn'}">${sg(r.up, 0, '%')}</span>. Değerin %${nf(r.tvShare, 0)}'i uç değerden geliyor${r.tvShare > 80 ? ' (<span class="dn">sonuç uç dönem varsayımlarına çok duyarlı</span>)' : ''}.`);
    const warn = [];
    if (TR) warn.push('UMS 29 (enflasyon muhasebesi): her dönem kendi raporunun satın alma gücüyle; nominal büyümeler reel kısma ayrıldı.');
    if (!st.bank && isN(v.ebitda[L]) && v.ebitda[L] <= 0) warn.push('FAVÖK negatif: FCFF modeli için marj varsayımlarını dikkatle girin.');
    if (row.grp && row.grp !== 'XI_29' && TR) warn.push('Finansal kuruluş: FCFF yerine artık gelir (residual income) modeli kullanılıyor.');
    if (/holding|yatırım ortaklığı|gyo/i.test(row.n + ' ' + (row.ind || ''))) warn.push('Holding/GYO: net aktif değer (NAV) yaklaşımı daha uygun olabilir; DCF konsolide nakit akışına dayanır.');
    return '<ul class="an-sum">' + b.map((x) => '<li>' + x + '</li>').join('') + '</ul>' + (warn.length ? '<p class="note">⚠ ' + warn.join(' ') + '</p>' : '');
  }

  // ===================================================================== UI
  const CSS = `
  .an-grid{display:grid;grid-template-columns:300px 1fr;gap:6px;align-items:start}
  @media(max-width:1000px){.an-grid{grid-template-columns:1fr}}
  .an-pick{position:sticky;top:4px}
  .an-seg{display:inline-flex;flex-wrap:wrap}.an-seg button{background:#0b0b0b;border:1px solid var(--ln);color:var(--tx);padding:3px 8px;cursor:pointer;font:inherit;font-size:11px;margin:0 -1px -1px 0}
  .an-seg button[aria-pressed=true]{background:var(--am);color:#000;border-color:var(--am)}
  .an-in{background:#0b0b0b;border:1px solid var(--ln);color:var(--tx);padding:4px 6px;width:100%;font:inherit;font-size:11px;box-sizing:border-box}
  .an-in:focus{outline:none;border-color:var(--am)}
  .an-lbl{color:var(--am);font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;margin:10px 0 4px;padding-bottom:3px;border-bottom:1px solid #2a1a00;display:flex;justify-content:space-between}
  .an-list{max-height:calc(100vh - 330px);min-height:240px;overflow:auto;border:1px solid var(--ln);background:#030303}
  .an-it{display:grid;grid-template-columns:62px 1fr auto;gap:6px;padding:4px 6px;border-bottom:1px solid #141414;cursor:pointer;font-size:11px;align-items:center}
  .an-it:hover{background:#141414}.an-it[aria-selected=true]{background:#2a1a00;box-shadow:inset 2px 0 0 var(--am)}
  .an-it b{color:var(--am)}.an-it .n{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--tx)}.an-it .r{color:var(--mu);font-size:10px;text-align:right;white-space:nowrap}
  .an-head{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:baseline;padding:8px 10px;background:var(--hd);border:1px solid var(--ln)}
  .an-head .t{font-size:18px;color:var(--am);font-weight:700}.an-head .nm{font-size:13px}.an-head .k{color:var(--mu);font-size:10px;text-transform:uppercase}.an-head .v{font-size:14px}
  .an-badge{padding:2px 8px;font-weight:700;color:#000}
  .an-nav{display:flex;flex-wrap:wrap;gap:2px;margin:4px 0}.an-nav a{color:var(--mu);font-size:10.5px;text-decoration:none;padding:2px 7px;border:1px solid var(--ln)}.an-nav a:hover{color:var(--am);border-color:var(--am)}
  .an-sum{margin:0;padding-left:16px;line-height:1.65}.an-sum li{margin-bottom:3px}
  .an-tb td,.an-tb th{padding:2px 6px;white-space:nowrap;text-align:right}.an-tb td:first-child,.an-tb th:first-child{text-align:left}
  .an-tb tr.sub td{color:var(--mu);font-size:10.5px}.an-tb tr.tot td{border-top:1px solid #333;font-weight:700}.an-tb tr.sep td{padding-top:7px;color:var(--am);font-size:10px;text-transform:uppercase;letter-spacing:.05em}
  .an-tb th.ltm,.an-tb td.ltm{background:#0d0a00}.an-tb td.fc,.an-tb th.fc{background:#06101a}
  .an-as{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px 14px}
  .an-f{display:grid;grid-template-columns:1fr 92px;gap:6px;align-items:start;padding:5px 0;border-bottom:1px solid #1a1a1a}
  .an-f label{font-size:11.5px;color:var(--am);font-weight:600}.an-f label small{display:block;color:#b8b8b8;font-weight:400;font-size:10px;line-height:1.35;margin-top:1px}
  .an-f input,.an-f select,.an-yr input{background:#0b0b0b;border:1px solid var(--ln);color:#fff;padding:3px 5px;font:inherit;font-size:11.5px;width:100%;box-sizing:border-box;text-align:right}
  .an-f input.chg,.an-yr input.chg{border-color:var(--am);color:var(--am)}
  .an-why{color:var(--mu);font-size:10.5px;line-height:1.45;margin:2px 0 6px}
  .an-yr{display:grid;gap:3px;align-items:center;font-size:11px}
  .an-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px}
  .an-kpi{background:#080808;border:1px solid #1a1a1a;padding:6px 8px}.an-kpi .k{color:var(--mu);font-size:9.5px;text-transform:uppercase;letter-spacing:.05em}.an-kpi .v{font-size:16px;margin-top:2px}.an-kpi .c{font-size:10.5px;color:var(--mu)}
  .an-heat td{text-align:center!important;font-size:11px}.an-heat td.ax{color:var(--mu);background:#0b0b0b}.an-heat td.base{outline:1px solid var(--yl)}
  .an-btn{background:#0b0b0b;border:1px solid var(--ln);color:var(--tx);padding:3px 10px;cursor:pointer;font:inherit;font-size:11px}.an-btn:hover{border-color:var(--am)}.an-btn.go{color:var(--up);border-color:#1d4d2d}
  .an-empty{color:var(--mu);padding:40px 20px;text-align:center;line-height:1.9}
  .an-tabs{display:flex;flex-wrap:wrap;gap:2px;margin:6px 0 0;border-bottom:2px solid var(--am);position:sticky;top:0;z-index:5;background:#000;padding-top:2px}
  .an-tabs button{background:#0b0b0b;border:1px solid var(--ln);border-bottom:0;color:var(--tx);padding:6px 12px;cursor:pointer;font:inherit;font-size:11.5px}
  .an-tabs button b{color:var(--am);margin-right:6px}.an-tabs button:hover{border-color:var(--am)}
  .an-tabs button[aria-selected=true]{background:var(--am);color:#000;border-color:var(--am)}.an-tabs button[aria-selected=true] b{color:#000}
  .an-sub{display:flex;flex-wrap:wrap;gap:2px;margin:6px 0 0}.an-sub button{background:#0b0b0b;border:1px solid var(--ln);color:var(--mu);padding:4px 14px;cursor:pointer;font:inherit;font-size:11px}
  .an-sub button[aria-pressed=true]{color:var(--am);border-color:var(--am);background:#1a1000}
  .an-hero{display:grid;grid-template-columns:minmax(240px,300px) 1fr;gap:10px;align-items:stretch}@media(max-width:900px){.an-hero{grid-template-columns:1fr}}
  .an-fv{background:#080808;border:1px solid #222;padding:10px 12px}.an-fv .k{color:var(--mu);font-size:10px;text-transform:uppercase;letter-spacing:.05em}
  .an-big{font-size:34px;color:var(--yl);font-weight:700;margin:4px 0}.an-big small{font-size:13px;color:var(--mu);font-weight:400}
  .an-verdict{display:inline-block;padding:3px 10px;font-weight:700;color:#000;font-size:11px;letter-spacing:.05em}
  .an-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:5px;align-content:start}
  .an-card{background:#080808;border:1px solid #1c1c1c;border-left:3px solid #444;padding:7px 9px;cursor:pointer}.an-card:hover{background:#121212}
  .an-card .k{font-size:10px;color:var(--mu);text-transform:uppercase;letter-spacing:.04em;min-height:26px}.an-card .v{font-size:18px;margin:2px 0}.an-card .u{font-size:11px}
  .an-dots{display:inline-flex;gap:2px;vertical-align:middle;margin-left:4px}.an-dots i{width:7px;height:7px;border-radius:50%;display:inline-block}
  .an-vs tr[data-go]{cursor:pointer}.an-vs tr[data-go]:hover td{background:#111}
  .an-fit{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:6px}.an-fit>div{background:#080808;border:1px solid #1a1a1a;padding:6px 9px;font-size:11px}.an-fit p{margin:4px 0 0;color:var(--mu);line-height:1.45;font-size:10.5px}
  .an-gap{margin:0;padding-left:16px;font-size:11.5px;line-height:1.6}.an-gap li{margin-bottom:3px}.an-gap b{color:var(--yl)}
  .an-tpl{font-size:11px}.an-tpl td{border:1px solid #1a1a1a;padding:2px 6px}.an-tpl td.th{background:#0d1a26;color:var(--cy);font-weight:700}.an-tpl td.ti{color:#5fb3ff}.an-tpl td.tc{color:var(--tx)}.an-tpl td.to{color:var(--yl);font-weight:700}.an-tpl td.tl{color:var(--mu)}
  `;

  let ROOT = null;
  dash.draw('an-root', (el) => {
    if (ROOT === el && el.firstChild) { if (S.res) drawCharts(); return; }
    ROOT = el;
    if (!document.getElementById('an-css')) { const st = document.createElement('style'); st.id = 'an-css'; st.textContent = CSS; document.head.appendChild(st); }
    el.innerHTML = '<div class="an-grid"><div class="pn an-pick" id="an-pick"></div><div id="an-main"></div></div>';
    pickerShell(); mainEmpty();
    Promise.all([getJ('list.json'), getJ('market.json'), fetch('data/acad/ref.json?v=' + new Date().toISOString().slice(0, 10)).then((r) => (r.ok ? r.json() : null)).catch(() => null)]).then(([l, m, ref]) => {
      S.mkt = m; S.ref = ref; S.list = l.rows.filter((r) => r.f); window.TTdcfList = S.list;
      const fa = {}; ['fa_bist', 'fa_ndx'].forEach((id) => { try { const d = dash.data(id); (d.data || []).forEach((r) => { fa[r.symbol] = r; }); } catch (e) { /* not loaded */ } });
      S.list.forEach((r) => { const f = fa[r.s]; if (f) { r.secpe = num(f.sec_pe); r.secpb = num(f.sec_pb); r.secev = num(f.sec_ev); } });
      S.listAsof = l.asof; renderList();
      const want = window.__dcfWant;
      if (want) open(want);
    }).catch((e) => { S.err = e.message; $('#an-list').innerHTML = `<div class="an-empty">Veri henüz yok (${esc(e.message)}).<br>GitHub Actions › <b>DCF data</b> iş akışı data/dcf/ klasörünü üretir.</div>`; });
  });
  const num = (x) => { const v = parseFloat(x); return isFinite(v) ? v : null; };
  window.TTdcfState = () => S;
  // the valuation engine for other screens (ANALYSIS › VCR): this stock's FCFF and equity models with the DCF page's assumptions
  // (the user's edited ones when the stock is open there), loading the universe and market inputs if the DCF page never ran
  window.TTdcfCompute = (sym) => {
    const base = S.mkt && S.list ? Promise.resolve() : Promise.all([getJ('list.json'), getJ('market.json')]).then(([l, m]) => { if (!S.mkt) S.mkt = m; if (!S.list) S.list = l.rows.filter((r) => r.f); window.TTdcfList = S.list; });
    return base.then(() => {
      const row = S.list.find((r) => r.s === sym); if (!row) throw new Error(sym + ' not in the DCF universe');
      const use = (st) => { if (st.bank) return { bank: true, st, row };
        const own = S.sym === sym && S.inp && S.st; const inp = own ? S.inp : (() => { const g = suggest(st, row, S.mkt); const x = JSON.parse(JSON.stringify(g)); delete x.why; return x; })();
        const F = dcf(st, row, inp); return { st, row, inp, F, E: eqModels(st, row, inp, F), edited: !!own }; };
      if (S.sym === sym && S.st) return use(S.st);
      return getJ((row.m === 'BIST' ? 'bist/' : 'us/') + sym + '.json').then((raw) => use(row.m === 'BIST' ? stdTR(raw, S.mkt) : stdUS(raw, S.mkt, row)));
    });
  };
  // "DCF / analysis →" in the Equities stock card
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-dcf]'); if (!a) return; e.preventDefault(); const box = a.closest('.fu-in'); if (box && box.parentElement) box.parentElement.hidden = true; window.TTdcf(a.dataset.dcf); });
  window.TTdcf = (sym) => { window.__dcfWant = sym; if (window.TTshow) window.TTshow('analiz', 'DCF'); if (S.list) open(sym); };

  function pickerShell() {
    $('#an-pick').innerHTML = `<h2><span class="n">A</span>Select a stock<span class="s" id="an-asof"></span></h2><div class="bd">
      <div class="an-lbl">1 · Exchange</div><div class="an-seg" id="an-m"><button data-m="BIST">BIST</button><button data-m="US">US</button></div>
      <div class="an-lbl">2 · Universe</div><div class="an-seg" id="an-u"></div>
      <div class="an-lbl">3 · Sector</div><select class="an-in" id="an-sec"></select>
      <div class="an-lbl"><span>4 · Search</span><span id="an-cnt"></span></div><input class="an-in" id="an-q" placeholder="ticker or name, e.g. THYAO, ASELSAN, AAPL" autocomplete="off">
      <div class="an-lbl"><span>Sort</span><select id="an-sort" class="an-in" style="width:auto;padding:1px 4px"><option value="mc">market cap</option><option value="s">ticker</option><option value="pe">P/E</option><option value="pb">P/B</option><option value="py">1Y return</option></select></div>
      <div class="an-list" id="an-list" role="listbox"><div class="an-empty">loading…</div></div>
      <p class="note" style="margin-top:6px">↑ ↓ to move, Enter to open. Data: KAP filings via İş Yatırım (BIST), SEC XBRL (US), TradingView (price, sector), refreshed by GitHub Actions.</p></div>`;
    $('#an-m').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.f.m = b.dataset.m; S.f.u = ''; S.f.sec = ''; renderList(); };
    $('#an-u').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.f.u = b.dataset.u; renderList(); };
    $('#an-sec').onchange = (e) => { S.f.sec = e.target.value; renderList(); };
    $('#an-q').oninput = (e) => { S.f.q = e.target.value; renderList(); };
    $('#an-q').onkeydown = (e) => { const its = [...document.querySelectorAll('#an-list .an-it')]; let i = its.findIndex((x) => x.classList.contains('kb')); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); i = clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, its.length - 1); its.forEach((x, k) => x.classList.toggle('kb', k === i)); its[i] && its[i].scrollIntoView({ block: 'nearest' }); its.forEach((x) => { x.style.outline = x.classList.contains('kb') ? '1px solid var(--am)' : ''; }); } else if (e.key === 'Enter') { const t = its[Math.max(0, i)]; if (t) open(t.dataset.s); } };
    $('#an-sort').onchange = (e) => { S.f.sort = e.target.value; renderList(); };
    $('#an-list').onclick = (e) => { const it = e.target.closest('.an-it'); if (it) open(it.dataset.s); };
  }
  const fold = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  function renderList() {
    if (!S.list) return;
    $('#an-asof').textContent = (S.listAsof || '').slice(0, 16);
    [...$('#an-m').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === S.f.m));
    const U = S.f.m === 'BIST' ? [['', 'All'], ['BIST100', 'BIST 100'], ['BISTX', 'BIST Tüm-100']] : [['', 'All'], ['NDX', 'Nasdaq-100'], ['USX', 'US large caps'], ['USALL', 'Other US · mid, small & micro caps']];
    $('#an-u').innerHTML = U.map(([u, l]) => `<button data-u="${u}" aria-pressed="${S.f.u === u}">${l}</button>`).join('');
    const base = S.list.filter((r) => r.m === S.f.m && (!S.f.u || r.u === S.f.u));
    const secs = [...new Set(base.map((r) => r.sec).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
    $('#an-sec').innerHTML = '<option value="">all sectors</option>' + secs.map((s) => `<option${s === S.f.sec ? ' selected' : ''}>${esc(s)}</option>`).join('');
    const w = fold(S.f.q).split(/\s+/).filter(Boolean);
    let arr = base.filter((r) => (!S.f.sec || r.sec === S.f.sec) && (!w.length || w.every((x) => fold(r.s + ' ' + r.n + ' ' + (r.ind || '')).includes(x))));
    const k = S.f.sort; arr.sort((a, b) => k === 's' ? a.s.localeCompare(b.s) : (isN(b[k]) ? b[k] : -1e18) - (isN(a[k]) ? a[k] : -1e18) || 0);
    if (k === 'pe' || k === 'pb') arr.sort((a, b) => (isN(a[k]) && a[k] > 0 ? a[k] : 1e9) - (isN(b[k]) && b[k] > 0 ? b[k] : 1e9));
    $('#an-cnt').textContent = arr.length + ' stocks';
    $('#an-list').innerHTML = arr.slice(0, 600).map((r) => `<div class="an-it" role="option" data-s="${esc(r.s)}" aria-selected="${r.s === S.sym}"><b>${esc(r.s)}</b><span class="n" title="${esc(r.n)} · ${esc(r.sec || '')}">${esc(r.n)}</span><span class="r">${nf(r.px, 2)}<br>${big(r.mc)}${isN(r.pe) && r.pe > 0 ? ' · ' + nf(r.pe, 1) + 'x' : ''}</span></div>`).join('') || '<div class="an-empty">No stocks match.</div>';
  }
  function mainEmpty() {
    $('#an-main').innerHTML = `<div class="pn"><h2><span class="n">DCF</span>Equity analysis &amp; valuation<span class="s">BIST · US</span></h2><div class="bd"><div class="an-empty">Pick an exchange, filter by universe or sector, then choose a stock.<br>
      Every method on one forecast: <b>FCFF · FCFE · APV · dividend discount (Gordon, two-stage, H-model, multi-stage) · residual income</b><br>and <b>market multiples</b> (justified P/E, P/B, P/S, comparables with median and harmonic means), blended into one fair value.<br>Assumptions are suggested with reasons (all editable); scenarios, sensitivity, reverse DCF, market-implied growth, PVGO and an Excel template.</div></div></div>`;
  }

  // keep the open stock's tab, sub-tab, edited assumptions, weights and scroll across the auto-refresh reload (autorefresh.js)
  const SK = 'an-dcf-state';
  const saveState = () => { if (!S.sym || !S.inp) return; try { const sg = JSON.parse(JSON.stringify(S.sug || {})); delete sg.why;
    sessionStorage.setItem(SK, JSON.stringify({ sym: S.sym, tab: S.tab, sub: S.sub, view: S.view, inp: S.inp, edited: JSON.stringify(S.inp) !== JSON.stringify(sg), y: window.scrollY, at: Date.now() })); } catch (e) { /* storage unavailable */ } };
  let restored = false;
  const takeSaved = (sym) => { if (restored) return null; restored = true; try { const o = JSON.parse(sessionStorage.getItem(SK) || 'null'); return o && o.sym === sym && Date.now() - o.at < 6 * 3600e3 ? o : null; } catch (e) { return null; } };
  window.addEventListener('pagehide', saveState); window.addEventListener('beforeunload', saveState);

  function open(sym) {
    const row = S.list && S.list.find((r) => r.s === sym);
    if (!row) return;
    S.sym = sym; S.row = row; S.view = {}; if (S.f.m !== row.m) { S.f.m = row.m; S.f.u = ''; S.f.sec = ''; } renderList();
    try { history.replaceState(null, '', '#analiz/DCF&dcf=' + sym); } catch (e) { /* file:// */ }
    $('#an-main').innerHTML = `<div class="pn"><div class="bd"><div class="an-empty">loading ${esc(sym)} statements…</div></div></div>`;
    getJ((row.m === 'BIST' ? 'bist/' : 'us/') + sym + '.json').then((raw) => {
      if (S.sym !== sym) return;
      S.raw = raw; S.st = row.m === 'BIST' ? stdTR(raw, S.mkt) : stdUS(raw, S.mkt, row); S.stL = null;
      if (row.m === 'US') getJ('deepus/' + sym + '.json').then((d) => { if (S.sym !== sym) return; const mr = mergeDeepUS(raw, d); if (!mr) return; S.stL = stdUS(mr, S.mkt, row); if ($('#an-fint')) { renderFin(); if (vis('an-finc')) drawFinChart(); } }).catch(() => { /* no SEC history for this stock */ });
      if (row.m === 'BIST') getJ('deep/' + sym + '.json').then((d) => { if (S.sym !== sym) return; const mr = mergeDeep(raw, d); if (!mr) return; S.stL = stdTR(mr, S.mkt); if ($('#an-fint')) { renderFin(); if (vis('an-finc')) drawFinChart(); } }).catch(() => { /* no long history for this stock */ });
      const v = S.st.v, L = S.st.last;
      if (S.st.bank ? !(isN(v.net[L]) && isN(v.eqP[L])) : !isN(v.rev[L])) throw new Error(S.st.bank ? 'no net income or equity in the latest period' : 'no revenue in the latest period');
      S.sug = suggest(S.st, row, S.mkt);
      S.inp = JSON.parse(JSON.stringify(S.sug)); delete S.inp.why;
      const rs = takeSaved(sym);
      if (rs) { if (rs.tab) S.tab = rs.tab; if (rs.sub) S.sub = rs.sub; if (rs.view) S.view = rs.view; if (rs.inp && rs.edited) S.inp = rs.inp; }
      renderMain(); recalc();
      if (rs && rs.y) setTimeout(() => window.scrollTo(0, rs.y), 60);
    }).catch((e) => { $('#an-main').innerHTML = `<div class="pn"><div class="bd"><div class="an-empty">${esc(sym)}: ${esc(e.message)}</div></div></div>`; });
  }

  // ===================================================================== tabbed workspace
  const TABS = [['ov', 'Valuation summary'], ['fin', 'Financials'], ['as', 'Assumptions'], ['iv', 'Intrinsic models'], ['mk', 'Market multiples'], ['rk', 'Risk & expectations'], ['tp', 'Template & Excel']];
  function subs() { return S.st.bank ? [['ri', 'Residual income'], ['ddm', 'Dividend discount']] : [['fcff', 'FCFF'], ['fcfe', 'FCFE'], ['apv', 'APV'], ['ddm', 'Dividend discount'], ['ri', 'Residual income']]; }
  function renderMain() {
    const row = S.row, st = S.st;
    if (!S.tab) S.tab = 'ov'; if (!S.sub || !subs().some(([k]) => k === S.sub)) S.sub = subs()[0][0];
    const P = (n, id, title, sub, body) => `<div class="pn" id="an-${id}" style="margin-top:6px"><h2><span class="n">${n}</span>${title}<span class="s">${sub || ''}</span></h2><div class="bd">${body}</div></div>`;
    const T = (k, html) => `<section class="an-tp" data-tab="${k}"${S.tab === k ? '' : ' hidden'}>${html}</section>`;
    const SB = (k, html) => `<div class="an-sp" data-sub="${k}"${S.sub === k ? '' : ' hidden'}>${html}</div>`;
    const bank = st.bank;
    $('#an-main').innerHTML = `<div class="an-head" id="an-hd"></div><div class="an-tabs" id="an-tabs" role="tablist">${TABS.map(([k, l], i) => `<button role="tab" data-t="${k}" aria-selected="${S.tab === k}"><b>${i + 1}</b>${l}</button>`).join('')}</div>` +
      T('ov', `<div class="pn" style="margin-top:6px"><div class="bd" id="an-hero"></div></div>` +
        P('GAP', 'gap', 'Why does the model differ from the price?', 'reverse-engineered from today\'s price', '<div id="an-gapb"></div>') +
        P('VAL', 'vs', 'All methods', 'value per share · weights are editable · click a row for its model', '<div id="an-vsb"></div><div id="an-ffc" class="tt-chart" style="min-height:220px;margin-top:8px"></div>') +
        P('FIT', 'fit', 'Which model fits this company?', 'model-selection criteria', '<div id="an-fitb"></div>') +
        P('CO', 'sum', 'Company summary', 'generated from the filings and market data', '<div id="an-sumb"></div>')) +
      T('fin', P('FIN', 'fin', 'Financial history', st.cur + ' mn · as filed' + (row.m === 'BIST' ? ' (IAS 29: each year in its own purchasing power)' : ''), '<div id="an-finc" class="tt-chart" style="min-height:200px"></div><div class="tw" id="an-fint"></div>')) +
      T('as', P('INP', 'as', 'Assumptions', 'white = editable · every value suggested with a reason · orange = changed · all models update together', '<div id="an-asb"></div>')) +
      T('iv', `<div class="an-sub" id="an-sub">${subs().map(([k, l]) => `<button data-s="${k}" aria-pressed="${S.sub === k}">${l}</button>`).join('')}</div>` +
        (bank ? SB('ri', P('RI', 'dcf', 'Residual income valuation', st.cur + ' mn', '<div id="an-out"></div>')) + SB('ddm', P('DDM', 'ddm', 'Dividend discount models', st.cur + ' mn · per share', '<div id="an-ddmb"></div>'))
          : SB('fcff', P('FCFF', 'dcf', 'Free cash flow to the firm', st.cur + ' mn · discounted at WACC', '<div id="an-out"></div>')) + SB('fcfe', P('FCFE', 'fcfe', 'Free cash flow to equity', st.cur + ' mn · discounted at Ke', '<div id="an-fcfeb"></div>')) +
            SB('apv', P('APV', 'apv', 'Adjusted present value', st.cur + ' mn · unlevered value + tax shields', '<div id="an-apvb"></div>')) + SB('ddm', P('DDM', 'ddm', 'Dividend discount models', st.cur + ' mn · per share', '<div id="an-ddmb"></div>')) +
            SB('ri', P('RI', 'rim', 'Residual income', st.cur + ' mn · book value + excess earnings', '<div id="an-rib"></div>')))) +
      T('mk', P('JUST', 'just', 'Justified multiples (method based on forecasted fundamentals)', 'what the fundamentals say each multiple should be', '<div id="an-justb"></div>') +
        P('COMP', 'comps', 'Method of comparables', 'peer multiples · median, harmonic mean, weighted harmonic mean', '<div id="an-compb"></div>') +
        P('SECT', 'ff', 'Sector medians', 'TradingView fundamentals screen', '<div id="an-ffb"></div>') +
        P('DAM', 'bm', 'Industry benchmarks · Damodaran', 'company vs industry averages (NYU Stern, ' + (S.ref ? esc(((S.ref.ctry_title || '').match(/(\w{3}\w* \d{4})/) || [0, S.ref.asof])[1]) + ' data' : 'not loaded') + ')', '<div id="an-bmb"></div>')) +
      T('rk', P('IMPL', 'impl', 'Market-implied expectations', 'what the current price assumes', '<div id="an-implb"></div>') +
        P('REV', 'rev', 'Reverse DCF', 'single input that makes the model equal the price', '<div id="an-revb"></div>') +
        P('SCN', 'sc', 'Scenarios', 'edit the deltas and probabilities', '<div id="an-scb"></div>') +
        P('SENS', 'sens', 'Sensitivity', 'value per share · colour vs current price', '<div id="an-sensb"></div>')) +
      T('tp', P('TPL', 'tpl', 'DCF template (auto-filled)', 'CFI-style layout · Excel with live formulas + all-methods sheet', '<div id="an-tplb"></div>'));
    $('#an-tabs').onclick = (e) => { const b = e.target.closest('button[data-t]'); if (b) go(b.dataset.t); };
    const sb = $('#an-sub'); if (sb) sb.onclick = (e) => { const b = e.target.closest('button[data-s]'); if (b) go('iv', b.dataset.s); };
    renderFin(); renderAssump();
  }
  function go(tab, sub) {
    S.tab = tab; if (sub) S.sub = sub;
    document.querySelectorAll('#an-main .an-tp').forEach((s) => { s.hidden = s.dataset.tab !== tab; });
    document.querySelectorAll('#an-main .an-sp').forEach((s) => { s.hidden = s.dataset.sub !== S.sub; });
    document.querySelectorAll('#an-tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.t === tab));
    document.querySelectorAll('#an-sub button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === S.sub));
    drawCharts();
    const hd = $('#an-tabs'); if (hd && hd.getBoundingClientRect().top < 0) hd.scrollIntoView({ block: 'start' });
  }

  const FITC = ['#3a3a3a', '#a33', '#ffd23c', '#2ee66b'], FITL = ['n/a', 'weak', 'fair', 'strong'];
  const dots = (f) => `<span class="an-dots" title="model fit: ${FITL[f]}">${[1, 2, 3].map((i) => `<i style="background:${i <= f ? FITC[f] : '#222'}"></i>`).join('')}</span>`;
  const verdict = (u) => (!isN(u) ? ['n/a', '#555'] : u > 15 ? ['UNDERVALUED', 'var(--up)'] : u < -15 ? ['OVERVALUED', 'var(--dn)'] : ['FAIRLY VALUED', 'var(--yl)']);
  function renderOverview() {
    const MM = S.MM, px = S.row.px, cur = S.st.cur; const [vt, vc] = verdict(MM.up);
    const ok = MM.M.filter((m) => m.ok); const vals = ok.map((m) => m.ps);
    $('#an-hero').innerHTML = `<div class="an-hero"><div class="an-fv"><div class="k">Fair value · weighted blend of ${MM.M.filter((m) => m.w > 0).length} methods</div><div class="an-big">${nf(MM.blend, 2)} <small>${cur}</small></div>
      <div><span class="an-verdict" style="background:${vc}">${vt}</span> <span class="${MM.up >= 0 ? 'up' : 'dn'}" style="font-size:14px">${sg(MM.up, 1, '%')}</span> <span class="mu">vs price ${nf(px, 2)}</span></div>
      <div class="mu" style="font-size:10.5px;margin-top:6px">Range of methods ${vals.length ? nf(Math.min(...vals), 2) + ' – ' + nf(Math.max(...vals), 2) : '—'} · ${ok.filter((m) => m.ps > px).length} of ${ok.length} above the price · band ±15% = fair value</div></div>
      <div class="an-cards">${MM.M.map((m) => `<div class="an-card" data-go="${m.tab}" data-sub="${m.sub || ''}" style="border-left-color:${FITC[m.fit[0]]}"><div class="k">${m.n}</div><div class="v">${m.ok ? nf(m.ps, 2) : '<span class="mu">n/a</span>'}</div><div class="u"><span class="${m.up >= 0 ? 'up' : 'dn'}">${m.ok ? sg(m.up, 0, '%') : ''}</span> ${dots(m.fit[0])}<span class="mu" style="float:right">w ${m.w}</span></div></div>`).join('')}</div></div>`;
    let h = `<table class="tb an-tb an-vs"><thead><tr><th>Method</th><th>Approach</th><th>Value / share</th><th>vs price</th><th>Range (low – high)</th><th>Fit</th><th>Weight</th><th>Contribution</th></tr></thead><tbody>`;
    MM.M.forEach((m) => { h += `<tr data-go="${m.tab}" data-sub="${m.sub || ''}"><td><a href="#" class="hi">${m.n}</a></td><td class="mu">${m.grp}</td><td class="yl">${m.ok ? nf(m.ps, 2) : 'n/a'}</td><td class="${m.up >= 0 ? 'up' : 'dn'}">${m.ok ? sg(m.up, 0, '%') : ''}</td><td>${isN(m.lo) && isN(m.hi) ? nf(Math.min(m.lo, m.hi), 2) + ' – ' + nf(Math.max(m.lo, m.hi), 2) : '—'}</td><td>${dots(m.fit[0])}</td>
      <td><input class="an-in" style="width:56px;text-align:right" data-w="${m.k}" type="number" min="0" step="5" value="${m.w}" ${m.ok ? '' : 'disabled'}></td><td>${MM.tw && m.w ? pc(m.w / MM.tw * 100, 0) : ''}</td></tr>`; });
    h += `<tr class="tot"><td>Weighted fair value</td><td></td><td class="yl">${nf(MM.blend, 2)}</td><td class="${MM.up >= 0 ? 'up' : 'dn'}">${sg(MM.up, 0, '%')}</td><td></td><td></td><td>${MM.tw}</td><td></td></tr></tbody></table>
      <p class="note">Default weights = base weight of each method × its fit for this company (strong 100%, fair 60%, weak 25%); methods without a meaningful value get zero. Ranges: intrinsic models at discount rate ±1 pp, multiples between peer quartiles / justified multiples. <a href="#" class="hi" id="an-wreset">reset weights</a></p>`;
    $('#an-vsb').innerHTML = h;
    const ov = document.querySelector('#an-main .an-tp[data-tab="ov"]');
    ov.onclick = (e) => { const g = e.target.closest('[data-go]'); if (e.target.id === 'an-wreset') { e.preventDefault(); S.view.w = {}; S.MM = methods(); renderOverview(); recalcHead(); drawCharts(); return; } if (g && !e.target.closest('input')) { e.preventDefault(); go(g.dataset.go, g.dataset.sub || null); } };
    ov.oninput = (e) => { const k = e.target.dataset && e.target.dataset.w; if (!k) return; S.view.w = S.view.w || {}; S.view.w[k] = Math.max(0, num(e.target.value) || 0); clearTimeout(S.wT); S.wT = setTimeout(() => { S.MM = methods(); renderOverview(); recalcHead(); drawCharts(); }, 350); };
    const F = S.fit; const names = { fcff: 'FCFF', fcfe: 'FCFE', apv: 'APV', ri: 'Residual income', ddm: 'Dividend discount', just: 'Justified multiples', comps: 'Comparables' };
    $('#an-fitb').innerHTML = `<div class="an-fit">${Object.keys(names).filter((k) => F[k]).map((k) => `<div><b>${names[k]}</b> ${dots(F[k][0])} <span class="mu">${FITL[F[k][0]]}</span><p>${F[k][1]}</p></div>`).join('')}</div>
      <p class="note">Model seçimi: temettü politikası kârla tutarlıysa ve azınlık bakışı alınıyorsa DDM; temettü kapasiteden farklıysa, kontrol bakışında veya temettü yoksa FCFE/FCFF; kaldıraç değişiyorsa FCFF/APV; serbest nakit akışı negatifse artık gelir. Birden fazla modeli birlikte kullanmak tahmin hatasını görünür kılar.</p>`;
  }
  function renderGap() {
    const box = $('#an-gapb'); if (!box) return;
    const r = S.res, row = S.row, st = S.st, inp = S.inp, px = row.px; if (!isN(px) || !isN(r.ps)) { box.innerHTML = '<div class="an-empty">—</div>'; return; }
    const L = [];
    if (st.bank) {
      const d = solve('dr', px, -40, 60), k = solve('dk', px, -15, 30);
      L.push(`Fiyatı açıklamak için ROE her yıl <b>${sg(d, 1, ' puan')}</b> farklı olmalı (1. yıl ${pc(inp.roe[0])} yerine ${isN(d) ? pc(inp.roe[0] + d) : '—'}) ya da özsermaye maliyeti <b>${isN(k) ? pc(r.R.kePath[0] + k) : '—'}</b> olmalı (model ${pc(r.R.kePath[0])}).`);
    } else {
      const mktEV = row.mc + r.nd + r.mi - r.nonop; const evGap = mktEV > 0 ? (r.ev / mktEV - 1) * 100 : null; const eqGap = (r.ps / px - 1) * 100;
      if (isN(evGap)) L.push(`Model firma değeri ${big(r.ev)}, piyasanın ima ettiği ${big(mktEV)}: fark <b>${sg(evGap, 0, '%')}</b>. Hisse değerinde fark <b>${sg(eqGap, 0, '%')}</b>${Math.abs(eqGap) > Math.abs(evGap) * 1.5 && r.nd > 0 ? ` — net borç (${big(r.nd)}) farkı ${nf(Math.abs(eqGap / (evGap || 1)), 1)} kat büyütüyor (kaldıraç etkisi): firma değerindeki küçük bir varsayım farkı hisse değerinde büyük sapmaya dönüşür` : ''}.`);
      const g = solve('dg', px, -40, 80), m = solve('dm', px, -40, 60), w = solve('dw', px, -15, 40);
      L.push(`Fiyat, reel satış büyümesinin <b>${isN(g) ? pc(inp.real_g[0] + g) + ' → ' + pc(inp.real_g[inp.N - 1] + g) : 'modelin aralığı dışında'}</b> olmasını varsayıyor; model ${pc(inp.real_g[0])} → ${pc(inp.real_g[inp.N - 1])} öneriyor.`);
      L.push(`Ya da ${inp.N}. yıl FAVÖK marjının <b>${isN(m) ? pc(inp.margin[inp.N - 1] + m) : 'aralık dışında'}</b> (model ${pc(inp.margin[inp.N - 1])}), ya da WACC'ın <b>${isN(w) ? pc(r.R.wacc[0] + w) : 'aralık dışında'}</b> (model ${pc(r.R.wacc[0])}) olması gerekir.`);
      if (isN(r.tvShare)) L.push(`Değerin <b>%${nf(r.tvShare, 0)}</b>'i uç değerden geliyor${r.tvShare > 80 ? ': sonuç büyük ölçüde uzun dönem varsayımlarına (büyüme, getiri, iskonto) bağlı' : ''}.`);
    }
    const big2 = Math.abs((r.ps / px - 1) * 100) > 50;
    box.innerHTML = `<ul class="an-gap">${L.map((x) => `<li>${x}</li>`).join('')}</ul><p class="note">${big2 ? 'Fark büyük: bu genellikle bir hesap hatası değil, piyasanın modelden çok farklı bir gelecek fiyatladığını gösterir (yüksek büyüme beklentisi, risk primi ya da kaldıraç). Hangi varsayımın makul olduğuna karar verip Assumptions sekmesinden girin; tüm yöntemler birlikte güncellenir.' : 'Model ile fiyat arasındaki fark makul aralıkta.'}</p>`;
  }
  function recalcHead() {
    const r = S.res, row = S.row, st = S.st, MM = S.MM; const [vt, vc] = verdict(MM.up);
    $('#an-hd').innerHTML = `<span class="t">${esc(row.s)}</span><span class="nm">${esc(row.n)}</span><span class="mu">${esc([row.sec, row.ind].filter(Boolean).join(' · '))}</span>
      <span><span class="k">Price</span> <span class="v">${nf(row.px, 2)} ${row.cur || ''}</span></span><span><span class="k">Mkt cap</span> <span class="v">${big(row.mc)}</span></span>
      <span><span class="k">Fair value (blend)</span> <span class="v yl">${nf(MM.blend, 2)}</span></span><span class="an-badge" style="background:${vc}">${vt} ${sg(MM.up, 0, '%')}</span>
      <span><span class="k">${st.bank ? 'RI' : 'FCFF'}</span> <span class="v">${isN(r.ps) && r.ps <= 0 ? '≤ 0' : nf(r.ps, 2)}</span></span>
      <span><span class="k">${st.bank ? 'Ke Y1' : 'WACC Y1'}</span> <span class="v">${pc((st.bank ? r.R.kePath : r.R.wacc)[0])}</span></span><span class="mu" style="font-size:10px">data ${esc(st.cols[st.last].label)}</span>`;
  }
  // year table helper
  function ytab(years, rows) {
    return `<table class="tb an-tb"><thead><tr><th></th>${years.map((y) => `<th class="fc">${y}E</th>`).join('')}<th class="fc">Terminal</th></tr></thead><tbody>${rows.map(([l, a, f, cls, tv]) => `<tr class="${cls || ''}"><td>${l}</td>${a.map((x) => `<td class="fc">${f(x)}</td>`).join('')}<td class="fc">${tv == null ? '' : f(tv)}</td></tr>`).join('')}</tbody></table>`;
  }
  const KP = (k, v, c) => `<div class="an-kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="c">${c || ''}</div></div>`;
  const psK = (o) => KP('Value per share', `<span class="yl">${nf(o.ps, 2)}</span>`, `price ${nf(S.row.px, 2)} · <span class="${o.up >= 0 ? 'up' : 'dn'}">${sg(o.up, 0, '%')}</span>`);
  function renderFCFE() {
    const E = S.E, Y = E.Y, o = E.fcfe, inp = S.inp; const df = (x) => nf(x, 3);
    $('#an-fcfeb').innerHTML = `<div class="an-kpis">${psK(o)}${KP('Equity value', big(o.eq), 'PV FCFE ' + big(o.sumPV) + ' + PV TV ' + big(o.pvTV) + ' + cash ' + big(o.cash0))}${KP('Debt policy', 'constant leverage', 'debt grows with revenue · end ' + big(E.debtN))}${KP('Terminal', 'Ke ' + pc(E.keT) + ' · g ' + pc(E.gT), 'TV ' + pc(o.tvShare, 0) + ' of value')}</div>
      <div class="tw" style="margin-top:6px">${ytab(Y.year, [['EBIT', S.res.rows.ebit, mn], ['− Interest (Kd × opening debt)', Y.int, mn], ['Net income', Y.ni, mn, 'tot', E.niTn],
        ['− Net investment (capex − D&A + ΔNWC)', Y.netinv, mn, '', E.nopatT * E.reinv / 100], ['+ Net borrowing (debt × revenue growth)', Y.borrow, mn, '', E.debtN * E.gT / 100], ['Free cash flow to equity', Y.fcfe, mn, 'tot', o.fcfeT],
        ['Debt (end)', Y.debt, mn, 'sub'], ['Cost of equity Ke', Y.ke, pc, 'sub', E.keT], ['Discount factor', Y.dfE, df, 'sub'], ['PV of FCFE', Y.pvE, mn]])}</div>
      <p class="note">FCFE = net kâr − (yatırım harcaması − amortisman + Δ işletme sermayesi) + net borçlanma. Net kâr aynı FCFF tahmininden: (FVÖK − faiz) × (1 − vergi); faiz = Kd × dönem başı borç${inp.cur === 'TRY' ? ' (Kd TRY, enflasyon farkıyla: dövizli borcun kur farkı dahil)' : ''}. Kaldıraç sabit tutulur: borç satışlarla aynı nominal hızda büyür (WACC'taki sabit borç ağırlığıyla tutarlı; enflasyonda faizin enflasyon kısmını yeni borçlanma karşılar). Hedef borç oranı (DR × net yatırım) yaklaşımı, enflasyon sıfırken buna denktir. Uç dönemde yatırım = NOPAT × reel g / reel RONIC, borç g ile büyür. Değer = Σ PV(FCFE) + TV / (Ke − g) + nakit + finansal yatırımlar − azınlık payı. FCFE, kaldıraç istikrarlıysa doğrudan; borç oranı değişiyorsa FCFF daha güvenilir.</p>`;
  }
  function renderAPV() {
    const E = S.E, Y = E.Y, o = E.apv, r = S.res;
    $('#an-apvb').innerHTML = `<div class="an-kpis">${psK(o)}${KP('Unlevered firm value', big(o.vU), 'FCFF at Ku · TV ' + big(o.pvTV))}${KP('PV of interest tax shields', big(o.pvTS), 'terminal ' + big(o.tvTS))}${KP('Unlevered cost of equity', 'Ku ' + pc(E.kuT), 'βu ' + nf(S.inp.beta_u, 2) + ' · Y1 ' + pc(Y.ku[0]))}</div>
      <div class="tw" style="margin-top:6px">${ytab(Y.year, [['Free cash flow to firm', Y.fcff, mn, 'tot'], ['Unlevered cost of capital Ku', Y.ku, pc, 'sub', E.kuT], ['PV of FCFF at Ku', Y.pvU, mn], ['Interest', Y.int, mn, 'sub'], ['Tax shield (t × interest)', Y.ts, mn], ['PV of tax shield', Y.pvTS, mn]])}</div>
      <table class="tb an-tb" style="max-width:520px;margin-top:6px"><tbody><tr><td>Unlevered firm value</td><td>${mn(o.vU)}</td></tr><tr><td>+ PV of tax shields</td><td>${mn(o.pvTS)}</td></tr><tr class="tot"><td>Levered firm value (APV)</td><td>${mn(o.vU + o.pvTS)}</td></tr><tr><td>vs FCFF enterprise value</td><td>${mn(r.ev)}</td></tr><tr><td>− Net debt − minorities + investments</td><td>${mn(-r.nd - r.mi + r.nonop)}</td></tr><tr class="tot"><td>Equity value</td><td>${mn(o.eq)}</td></tr><tr class="tot"><td>Value per share</td><td class="yl">${nf(o.ps, 2)}</td></tr></tbody></table>
      <p class="note">APV = kaldıraçsız firma değeri (FCFF, kaldıraçsız özsermaye maliyeti Ku = rf + βu × (ÖSP + ÜRP) ile) + borcun vergi kalkanının bugünkü değeri (Ku ile, Miles-Ezzell yaklaşımı). Finansal sıkıntı maliyeti dahil değildir; yüksek kaldıraçta APV bu yüzden FCFF'ten yüksek çıkabilir. Sermaye yapısı değişen şirketlerde (satın alma, kaldıraçlı alım) WACC'tan daha tutarlıdır.</p>`;
  }
  function renderDDM() {
    const E = S.E, Y = E.Y, o = E.ddm, D = S.D, st = S.st; const df = (x) => nf(x, 3);
    const cl = D.na ? `<p class="note">${isN(D.D0) && D.D0 > 0 ? 'Uç dönem Ke büyümeden büyük olmalı.' : 'Şirket son dönemde temettü ödememiş: kapalı formüllü modeller (Gordon, iki aşamalı, H-model) uygulanamaz. Yukarıdaki çok aşamalı model, dağıtım oranının olgunlukta sürdürülebilir düzeye çıktığını varsayar.'}</p>`
      : `<div class="an-kpis">${KP('Gordon (single-stage)', nf(D.gordon, 2), 'D₀(1+g)/(r−g) · ' + sg(D.gordon / S.row.px * 100 - 100, 0, '%'))}${KP('Two-stage', nf(D.two, 2), `g ${pc(D.gS)} for ${S.inp.N} y, then ${pc(D.gL)} · ` + sg(D.two / S.row.px * 100 - 100, 0, '%'))}${KP('H-model', nf(D.hm, 2), `g ${pc(D.gS)} → ${pc(D.gL)} linearly over ${S.inp.N} y (H = ${nf(D.H, 1)}) · ` + sg(D.hm / S.row.px * 100 - 100, 0, '%'))}${KP('Implied dividend growth', pc(D.gImp), 'Gordon, at r = ' + pc(D.r) + ' and today\'s price')}</div>
        <p class="note">D₀ = ${nf(D.D0, 3)} (${D.src}); r = uç dönem Ke ${pc(D.r)}; uzun dönem g = ${pc(D.gL)} (reel × enflasyon); ilk aşama g = sürdürülebilir büyüme b × ROE = ${pc(D.b, 0)} × ${pc(D.roe)}${S.inp.cur === 'TRY' && !S.st.bank ? ' (reel, UMS 29; en fazla %8) ile ilk yıl enflasyonu birleşik' : ' (en fazla %12)'} = ${pc(D.gS)}. Beklenen getiri (Gordon) = D₁/P + g = ${pc(D.rImp)}.</p>`;
    $('#an-ddmb').innerHTML = `<div class="an-lbl">Multi-stage DDM on the model forecast (spreadsheet model)</div><div class="an-kpis">${psK(o)}${KP('Equity value', big(o.eq), 'PV dividends ' + big(o.sumPV) + ' + PV TV ' + big(o.pvTV))}${KP('Payout', pc(o.p0, 0) + ' → ' + pc(o.pT, 0), 'today → sustainable 1 − g / ROE')}${KP('Terminal', 'Ke ' + pc(E.keT) + ' · g ' + pc(E.gT), 'mature ROE ' + pc(E.roeM) + ' · TV ' + pc(o.tvShare, 0))}</div>
      <div class="tw" style="margin-top:6px">${ytab(Y.year, [['Net income (parent)' + (E.IX ? ', IAS 29' : ''), Y.niP, mn, '', E.niT], ['Payout ratio', Y.payout, pc, 'sub', o.pT], ['Dividends', Y.div, mn, 'tot', o.dT], ['Cost of equity Ke', Y.ke, pc, 'sub', E.keT]].concat(st.bank ? [] : [['Discount factor (end-year)', Y.dfEnd, df, 'sub'], ['PV of dividends', Y.pvD, mn]]))}</div>
      <div class="an-lbl" style="margin-top:10px">Closed-form dividend models (per share)</div>${cl}
      <p class="note">DDM, temettülerin kârla anlaşılır ve tutarlı ilişkisi olan, olgun ve temettü dağıtan şirketlerde (azınlık hissedar bakışı) en uygundur. Çok aşamalı modelde dağıtım oranı bugünkü düzeyden olgunluktaki sürdürülebilir orana (1 − g / ROE) doğrusal geçer; uç değer D<sub>N+1</sub> / (Ke − g).</p>`;
  }
  function renderRIall() {
    const E = S.E, Y = E.Y, o = E.ri, IX = E.IX;
    $('#an-rib').innerHTML = `<div class="an-kpis">${psK(o)}${KP('Equity value', big(o.eq), 'book ' + big(o.bv0) + ' + PV RI ' + big(o.sumPV) + ' + PV TV ' + big(o.pvTV))}${KP('Justified P/B', nf(o.pb, 2) + 'x', 'market ' + nf(S.row.pb, 2) + 'x')}${KP('Continuing RI', o.w == null ? 'grows at g' : 'ω = ' + nf(o.w, 1), 'ROE N+1 ' + pc(o.roeT) + ' vs ' + (IX ? 'real Ke ' + pc(E.keT - E.piT) : 'Ke ' + pc(E.keT)))}</div>
      <div class="tw" style="margin-top:6px">${ytab(Y.year, [['Opening book value', Y.bvo, mn, '', o.bvN], ['Net income (parent)' + (IX ? ' incl. IAS 29 monetary gain' : ''), Y.niP, mn, '', E.niT]].concat(IX ? [['of which monetary gain on net debt', Y.mg, mn, 'sub']] : []).concat([['ROE (on opening book)', Y.roe, pc, 'sub', o.roeT], [IX ? 'Equity charge (Ke − inflation) × book' : 'Equity charge (Ke × book)', Y.chg, mn], ['Residual income', Y.ri, mn, 'tot', o.riT], ['PV of residual income', Y.pvR, mn], ['Distributions (FCFE, clean surplus)', Y.fcfe.map((x) => x * E.parent), mn, 'sub']]))}</div>
      <p class="note">RI = net kâr − özsermaye maliyeti × dönem başı defter değeri; değer = defter değeri + Σ PV(RI) + uç değer. Temiz artık: BV<sub>t</sub> = BV<sub>t−1</sub>${IX ? ' × (1 + enflasyon)' : ''} + NI − dağıtım; dağıtım = FCFE (negatifse özsermaye girişi), yani defter değeri öz kaynakla finanse edilen net yatırım kadar büyür.${IX ? ' UMS 29: defter değeri TÜFE ile yeniden ifade edildiği için sermaye maliyeti (Ke − enflasyon) ile uygulanır, net kâra net parasal borç üzerindeki parasal kazanç eklenir.' : ''} Uç değer: ${o.w == null ? 'RI<sub>N+1</sub> / (Ke − g), aşırı getiri büyüyerek sürer' : 'RI<sub>N+1</sub> / (1 + Ke − ω), kalıcılık katsayısı ω ile aşırı getiri rekabetle söner'}. Serbest nakit akışı negatif şirketlerde değeri bugüne yaklaştırır; muhasebe kalitesine duyarlıdır.</p>`;
  }
  function renderJust() {
    const J = S.J, px = S.row.px;
    if (J.na) { $('#an-justb').innerHTML = '<div class="an-empty">Uç dönem Ke büyümeden büyük olmalı.</div>'; return; }
    let h = `<table class="tb an-tb"><thead><tr><th>Multiple</th><th>Formula</th><th>Justified</th><th>Actual</th><th>Base (per share)</th><th>Implied price</th><th>vs price</th><th>Reading</th></tr></thead><tbody>`;
    J.rows.forEach((x) => { const u = isN(x.px) && px ? (x.px / px - 1) * 100 : null; h += `<tr><td>${x.n}</td><td class="mu">${x.f}</td><td class="yl">${isN(x.j) ? nf(x.j, 2) + 'x' : '—'}</td><td>${isN(x.a) && x.a > 0 ? nf(x.a, 2) + 'x' : '—'}</td><td>${nf(x.base, 2)} <span class="mu">${x.bl}</span></td><td class="yl">${nf(x.px, 2)}</td><td class="${u >= 0 ? 'up' : 'dn'}">${sg(u, 0, '%')}</td><td class="mu">${isN(x.j) && x.j > 0 && isN(x.a) && x.a > 0 ? (x.a < x.j * 0.85 ? 'actual below justified → cheap' : x.a > x.j * 1.15 ? 'actual above justified → rich' : 'in line') : ''}</td></tr>`; });
    h += `</tbody></table><div class="an-kpis" style="margin-top:6px">${KP('Inputs', 'r ' + pc(J.r) + ' · g ' + pc(J.g), 'payout p ' + pc(J.p, 0) + ' · normalized ROE ' + pc(J.roeF) + (isN(J.pmF) ? ' · net margin ' + pc(J.pmF) : ''))}${KP('No-growth value (E₁ / r)', nf(J.e1r, 2), 'no-growth P/E ' + nf(J.peNoG, 1) + 'x')}${KP('PVGO', nf(J.pvgo, 2), isN(J.pvgoSh) ? pc(J.pvgoSh, 0) + ' of the price is growth' : '')}${KP('Growth implied by P/B', pc(J.gPB), J.pbNote || 'g = (ROE − P/B × r) / (1 − P/B)')}</div>
      <p class="note">Gerekçeli çarpanlar Gordon modelinden: öncü F/K = p / (r − g), cari F/K = p (1 + g) / (r − g), PD/DD = (ROE − g) / (r − g), F/S = net marj × p × (1 + g) / (r − g). r = uç dönem Ke, g = uzun dönem nominal büyüme, p = olgunluktaki sürdürülebilir dağıtım oranı (1 − g / ROE), ROE ve net marj = son beş dönemin medyanı (normalleştirilmiş; ${S.st.cur === 'TRY' && !S.st.bank ? 'UMS 29 ROE reel olduğu için uzun dönem enflasyon eklenir; ' : ''}ortalama ROE × cari defter değeri). Öncü F/K'da E₁ model tahmini, negatifse E₀ × (1 + g). PVGO = fiyat − E₁ / r: fiyatın büyüme fırsatlarına atfedilen kısmı. Tek aşamalı varsayım olgun şirketler için anlamlıdır.</p>`;
    $('#an-justb').innerHTML = h;
  }
  function renderComps() {
    const C = S.C, row = S.row, px = row.px;
    const f2 = (x, d) => (isN(x) ? nf(x, d == null ? 1 : d) : '—');
    let h = `<div class="mu" style="font-size:11px;margin-bottom:4px">Peer group: <b class="am">${esc(C.basis)}</b> · ${C.P.length} companies on ${esc(row.m)} (largest 30 by market cap). Negative and extreme multiples are excluded from the statistics.</div>
      <table class="tb an-tb"><thead><tr><th>Multiple</th><th>${esc(row.s)}</th><th>Median</th><th>Mean</th><th>Harmonic mean</th><th>Wtd harmonic</th><th>Q1 – Q3</th><th>n</th><th>Implied @ median</th><th>@ harmonic</th><th>vs price</th></tr></thead><tbody>`;
    C.ms.forEach((m) => { const s = m.s || {}; const u = isN(m.pMed) && px ? (m.pMed / px - 1) * 100 : null; h += `<tr><td>${m.n}</td><td class="yl">${f2(m.co, 2)}</td><td>${f2(s.med, 2)}</td><td>${f2(s.mean, 2)}</td><td>${f2(s.hm, 2)}</td><td>${f2(s.whm, 2)}</td><td>${f2(s.q1, 2)} – ${f2(s.q3, 2)}</td><td>${s.n || 0}</td><td class="yl">${f2(m.pMed, 2)}</td><td>${f2(m.pHm, 2)}</td><td class="${u >= 0 ? 'up' : 'dn'}">${sg(u, 0, '%')}</td></tr>`; });
    h += `<tr class="tot"><td>Comparables value (median of implied prices)</td><td colspan="7"></td><td class="yl">${f2(C.ps, 2)}</td><td></td><td class="${C.ps >= px ? 'up' : 'dn'}">${sg(isN(C.ps) && px ? (C.ps / px - 1) * 100 : null, 0, '%')}</td></tr></tbody></table>`;
    h += `<details style="margin-top:6px"><summary class="mu" style="cursor:pointer;font-size:11px">Peer table (${C.P.length})</summary><div class="tw" style="max-height:340px"><table class="tb an-tb"><thead><tr><th>Ticker</th><th>Name</th><th>Mkt cap</th><th>Price</th><th>P/E</th><th>P/B</th><th>EV/EBITDA</th><th>Div. yield</th><th>1Y</th></tr></thead><tbody>${C.P.map((p) => `<tr><td><a href="#" class="hi" data-dcfo="${esc(p.s)}">${esc(p.s)}</a></td><td style="max-width:220px;overflow:hidden;text-overflow:ellipsis">${esc(p.n)}</td><td>${big(p.mc)}</td><td>${f2(p.px, 2)}</td><td>${f2(p.pe)}</td><td>${f2(p.pb, 2)}</td><td>${f2(p.eve)}</td><td>${isN(p.dy) ? pc(p.dy) : '—'}</td><td class="${p.py >= 0 ? 'up' : 'dn'}">${sg(p.py, 0, '%')}</td></tr>`).join('')}</tbody></table></div></details>
      <p class="note">Benzerler yöntemi (tek fiyat yasası): benzer varlıklar benzer fiyattan işlem görmeli. Uç değerlere karşı medyan ve harmonik ortalama tercih edilir (harmonik ortalama, F/K gibi oranlarda büyük değerlerin etkisini azaltır; ağırlıklı harmonik = endeks gibi piyasa değeriyle ağırlıklandırılmış). FD/FAVÖK'ten hisse fiyatına: (FAVÖK × çarpan − net borç − azınlık + yatırımlar) / hisse. Sonuç görecelidir: grup pahalıysa hisse "ucuz" görünürken yine de pahalı olabilir.</p>`;
    $('#an-compb').innerHTML = h;
    $('#an-compb').onclick = (e) => { const a = e.target.closest('[data-dcfo]'); if (a) { e.preventDefault(); open(a.dataset.dcfo); } };
  }
  function renderImpl() {
    const D = S.D, J = S.J, st = S.st, v = st.v, L = st.last, row = S.row, inp = S.inp;
    const pay = st.bank ? inp.payout : inp.payout0;
    const pm = st.bank ? null : v.nm[L], at = isN(v.assets && v.assets[L]) && v.assets[L] > 0 && !st.bank ? v.rev[L] / v.assets[L] : null, lev = isN(v.assets && v.assets[L]) && v.eqP[L] > 0 ? v.assets[L] / v.eqP[L] : null;
    const b = 1 - clamp(isN(pay) ? pay : 0, 0, 100) / 100;
    const prat = st.bank ? (isN(v.roe[L]) ? b * v.roe[L] : null) : isN(pm) && isN(at) && isN(lev) ? b * pm * at * lev : null;
    const epsG = (() => { const a = S.E.Y.niP, n = a.length; return v.net[L] > 0 && a[n - 1] > 0 ? (Math.pow(a[n - 1] / (v.net[L] * S.E.parent), 1 / n) - 1) * 100 : null; })();
    const peg = isN(row.pe) && row.pe > 0 && epsG > 0 ? row.pe / epsG : null;
    $('#an-implb').innerHTML = `<div class="an-kpis">
      ${KP('Implied dividend growth (Gordon)', pc(D.gImp), isN(D.D0) && D.D0 > 0 ? 'D₀ ' + nf(D.D0, 3) + ', r ' + pc(D.r) + ' · model g ' + pc(D.gL) : 'no dividend')}
      ${KP('Expected return (Gordon IRR)', pc(D.rImp), 'D₁/P + g · required ' + pc(S.E.keT))}
      ${KP('Growth implied by P/B', pc(J.gPB), J.pbNote || 'P/B ' + nf(row.pb, 2) + 'x, ROE ' + pc(J.roeF) + ', r ' + pc(J.r))}
      ${KP('PVGO share of price', pc(J.pvgoSh, 0), 'P = E₁/r + PVGO · P/E ' + nf(J.peNoG, 1) + 'x no-growth + ' + nf(J.peG, 1) + 'x growth')}
      ${KP('Sustainable growth (PRAT)', pc(prat), st.bank ? 'b × ROE' : `b ${pc(b * 100, 0)} × margin ${pc(pm)} × turnover ${nf(at, 2)} × leverage ${nf(lev, 2)}`)}
      ${KP('PEG', isN(peg) ? nf(peg, 2) : '—', 'P/E ' + nf(row.pe, 1) + 'x ÷ forecast EPS growth ' + pc(epsG) + (inp.cur === 'TRY' ? ' (nominal)' : ''))}</div>
      <p class="note">Piyasa fiyatından beklentinin çıkarılması: diğer girdiler sabitken fiyatı açıklayan büyüme veya getiri. Çıkan değer şirketin tarihsel büyümesi, sektör ve ekonominin nominal büyümesiyle karşılaştırılmalıdır. Sürdürülebilir büyüme = kârın elde tutulan payı × ROE; DuPont ile marj × aktif devir hızı × kaldıraç.</p>`;
  }

  // ---------------- financial history
  function renderFin() {
    const st = finSt(), v = st.v, cols = st.cols;
    const fy = cols.filter((c) => !c.ltm);
    const tog = S.stL ? `<div style="display:flex;gap:6px;align-items:center;margin:4px 0;font-size:10.5px"><span class="mu">History:</span><button class="an-btn${S.finLong !== false ? ' go' : ''}" data-finl="1">full (${fy.length ? fy[0].label + '–' : ''})</button><button class="an-btn${S.finLong === false ? ' go' : ''}" data-finl="0">last 7 years</button><span class="mu">older years: ${S.row && S.row.m === 'US' ? 'SEC EDGAR 10-K filings (XBRL), as filed' : 'İş Yatırım / KAP, as filed; before FY2022 historical cost, not inflation-adjusted'}</span></div>` : '';
    const R = (lbl, a, f, cls) => `<tr class="${cls || ''}"><td>${lbl}</td>${cols.map((c, i) => `<td class="${c.ltm ? 'ltm' : ''}">${a ? f(a[i]) : '—'}</td>`).join('')}</tr>`;
    const M = (a) => mn(a), Pc = (a) => pc(a), X = (a) => isN(a) ? nf(a, 1) + 'x' : '—';
    let h = `<table class="tb an-tb"><thead><tr><th></th>${cols.map((c) => `<th class="${c.ltm ? 'ltm' : ''}">${c.label}</th>`).join('')}</tr></thead><tbody>`;
    if (st.bank) {
      h += R('Total operating income', v.totinc, M, 'tot') + R('Net interest income', v.nii, M) + R('Net fees & commissions', v.fees, M) + R('Loan-loss provisions', v.prov, M) + R('Operating expenses', v.opex, M) + R('Profit before tax', v.pbt, M) + R('Net income (parent)', v.net, M, 'tot') +
        R('growth, nominal', v.gnet, Pc, 'sub') + '<tr class="sep"><td colspan="99">Balance sheet & returns</td></tr>' + R('Total assets', v.assets, M) + R('Loans', v.loans, M) + R('Deposits', v.deposits, M) + R('Equity (parent)', v.eqP, M, 'tot') +
        R('ROE', v.roe, Pc) + R('ROA', v.roa, Pc) + R('Cost / income', v.cost_inc, Pc) + R('Provisions / income', v.prov_inc, Pc) + R('Loans / deposits', v.ld, Pc) + R('Payout', v.payout, Pc);
    } else {
      h += R('Revenue', v.rev, M, 'tot') + R('growth, nominal', v.g, Pc, 'sub') + (st.cur === 'TRY' ? R('growth, real (CPI-deflated)', v.greal, Pc, 'sub') : '') + R('Gross profit', v.gross, M) + R('gross margin', v.gm, Pc, 'sub') +
        R('EBITDA', v.ebitda, M, 'tot') + R('EBITDA margin', v.em, Pc, 'sub') + R('D&A', v.da, M) + R('EBIT (core)', v.ebit, M) + R('EBIT margin', v.om, Pc, 'sub') + R('Net income (parent)', v.net, M, 'tot') + R('net margin', v.nm, Pc, 'sub') + R('effective tax rate', v.taxr, Pc, 'sub') +
        '<tr class="sep"><td colspan="99">Cash flow</td></tr>' + R('Cash from operations', v.cfo, M) + R('Capex', v.capexA, M) + R('capex / revenue', v.cxp, Pc, 'sub') + R('FCF (CFO − capex)', v.fcff, M, 'tot') + R('FCF margin', v.fcfm, Pc, 'sub') + R('cash conversion (CFO / EBITDA)', v.cconv, Pc, 'sub') +
        '<tr class="sep"><td colspan="99">Balance sheet</td></tr>' + R('Cash + ST investments', v.cash && v.cash.map((x, i) => isN(x) ? x + ((v.sti && v.sti[i]) || 0) : null), M) + R('Financial debt', v.debt, M) + R('Net debt', v.netdebt, M, 'tot') + R('net debt / EBITDA', v.nd_e, X, 'sub') +
        R('Trade working capital', v.nwc, M) + R('NWC / revenue', v.nwcp, Pc, 'sub') + R('Equity (parent)', v.eqP, M) + R('ROE', v.roe, Pc) + R('ROIC (EBIT × 75% / avg. invested capital)', v.roic, Pc) + (v.fxpos ? R('Net FX position', v.fxpos, M) : '') + (v.expsh && v.expsh.some(isN) ? R('Export share of sales', v.expsh, Pc) : '');
    }
    $('#an-fint').innerHTML = tog + h + '</tbody></table>';
    $('#an-fint').querySelectorAll('[data-finl]').forEach((b) => { b.onclick = () => { S.finLong = b.dataset.finl === '1'; renderFin(); drawFinChart(); }; });
  }

  // ---------------- assumptions
  function renderAssump() {
    const s = S.sug, inp = S.inp, st = S.st, w = s.why;
    const F = (k, lbl, sub, step) => `<div class="an-f"><label>${lbl}<small>${sub || ''}</small></label><input data-k="${k}" type="number" step="${step || 0.1}" value="${r2(inp[k])}" class="${chg(k) ? 'chg' : ''}" title="suggested: ${r2(s[k])}"></div>`;
    const SEL = (k, lbl, opts) => `<div class="an-f"><label>${lbl}</label><select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(inp[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select></div>`;
    const YR = (k, lbl, note) => `<div class="an-lbl" style="margin-top:10px"><span>${lbl}</span><span><button class="an-btn" data-fade="${k}" title="straight line from year 1 to year N">fade Y1→Y${inp.N}</button></span></div><div class="an-yr" style="grid-template-columns:120px repeat(${inp.N},1fr)"><span class="mu">%</span>${inp[k].map((x, i) => `<input data-yr="${k}" data-i="${i}" type="number" step="0.1" value="${r2(x)}" class="${isN(s[k][i]) && Math.abs(s[k][i] - x) > 1e-6 ? 'chg' : ''}">`).join('')}</div><div class="an-why">${note || ''}</div>`;
    const yrs = Array.from({ length: inp.N }, (_, i) => `<span class="mu" style="text-align:right">Y${i + 1}</span>`).join('');
    let h = `<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px"><button class="an-btn go" id="an-reset">↺ reset to suggested</button><span class="mu" style="font-size:10.5px">Model currency <b class="am">${inp.cur}</b>${inp.cur === 'TRY' ? ' · discount rates built in USD and converted with the inflation differential each year (Fisher), so growth and discount rates stay consistent' : ''}.</span></div>`;
    h += `<div class="an-yr" style="grid-template-columns:120px repeat(${inp.N},1fr)"><span></span>${yrs}</div>`;
    if (st.bank) {
      h += YR('roe', 'ROE path', w.roe) + YR('infl', inp.cur === 'TRY' ? 'TRY inflation path' : 'Inflation path', w.infl);
      h += `<div class="an-as">${F('payout', 'Payout ratio, %', w.payout)}${F('term_roe', 'Terminal ROE, % (blank = Ke)', 'kalıcı aşırı getiri varsayımı', 0.1)}${F('term_real', 'Terminal real growth, %', '')}${F('term_infl', 'Terminal inflation, %', '')}</div>`;
    } else {
      h += YR('real_g', 'Real revenue growth', w.real_g) + YR('infl', inp.cur === 'TRY' ? 'TRY inflation path' : 'Inflation path', w.infl) + YR('margin', 'EBITDA margin', w.margin) + YR('capex', 'Capex, % of revenue', w.capex);
      h += `<div class="an-as">${F('da', 'D&A, % of revenue', w.da)}${F('nwc', 'Working capital, % of revenue', w.nwc)}${F('tax', 'Tax rate, %', w.tax)}</div>`;
      h += `<div class="an-lbl" style="margin-top:10px"><span>Terminal value</span></div><div class="an-as">${SEL('tv', 'Method', [['gordon', 'Gordon growth (perpetuity)'], ['exit', 'Exit EV/EBITDA multiple']])}${F('term_real', 'Terminal real growth, %', 'uzun dönem reel büyüme')}${F('term_infl', 'Terminal inflation, %', '')}${F('ronic', 'RONIC, real % (blank = real WACC)', w.ronic)}${F('exit', 'Exit EV/EBITDA, x', w.exit)}</div>`;
      h += `<div class="an-lbl" style="margin-top:10px"><span>Equity models · FCFE, DDM, residual income, APV</span></div><div class="an-as">${F('payout0', 'Dividend payout today, %', w.payout0, 1)}${F('roe_m', 'Mature ROE, % (blank = Ke)', 'olgunlukta dağıtım oranı = 1 − g / ROE', 0.1)}${SEL('ri_w', 'Residual income persistence', [['g', 'perpetual, grows at g'], ['0.9', 'ω = 0.9'], ['0.8', 'ω = 0.8'], ['0.6', 'ω = 0.6'], ['0', 'ω = 0 (fades)']])}${F('beta_u', 'Unlevered beta βu (APV)', w.beta_u, 0.01)}</div>`;
    }
    h += `<div class="an-lbl" style="margin-top:10px"><span>Cost of capital</span></div><div class="an-as">${F('rf', 'Risk-free rate (USD), %', w.rf, 0.01)}${F('erp', 'Equity risk premium, %', w.erp, 0.01)}${F('crp', 'Country risk premium, %', w.crp, 0.01)}${F('beta', 'Beta (levered)', w.beta, 0.01)}${F('cds', 'Country default spread, %', 'CDS / 100', 0.01)}${F('spread', 'Company credit spread, %', w.spread, 0.1)}${st.bank ? '' : F('dw', 'Debt weight D/(D+E), %', w.dw)}
      ${inp.cur === 'TRY' ? SEL('method', 'Discount-rate method', [['fx', 'USD build-up + inflation differential'], ['local', 'TRY 10Y bond yield (local)']]) : ''}${F('infl_us', 'US inflation (for conversion), %', '')}${F('N', 'Forecast years (3–10)', '', 1)}${SEL('midyear', 'Mid-year discounting', [['true', 'on'], ['false', 'off']])}${st.bank ? '' : SEL('nonop', 'Add financial investments & associates', [['true', 'yes, at book'], ['false', 'no']])}</div>`;
    h += `<div id="an-rates" class="an-why" style="margin-top:8px"></div>`;
    $('#an-asb').innerHTML = h;
    const box = $('#an-asb');
    box.oninput = (e) => { const t = e.target; if (t.dataset.yr) { S.inp[t.dataset.yr][+t.dataset.i] = num(t.value); t.classList.add('chg'); recalcSoon(); } else if (t.dataset.k && t.tagName === 'INPUT') { set(t.dataset.k, t.value); t.classList.toggle('chg', chg(t.dataset.k)); recalcSoon(); } };
    box.onchange = (e) => { const t = e.target; if (t.tagName === 'SELECT' && t.dataset.k) { set(t.dataset.k, t.value); recalc(); } if (t.dataset.k === 'N') { resizeN(); renderAssump(); recalc(); } };
    box.onclick = (e) => { const u = e.target.closest('[data-set]'); if (u) { e.preventDefault(); set(u.dataset.set, u.dataset.val); renderAssump(); recalc(); return; } const b = e.target.closest('[data-fade]'); if (b) { const k = b.dataset.fade; const a = S.inp[k]; const n = a.length; S.inp[k] = a.map((_, i) => lerp(a[0], a[n - 1], n > 1 ? i / (n - 1) : 0)); renderAssump(); recalc(); } if (e.target.id === 'an-reset') { S.inp = JSON.parse(JSON.stringify(S.sug)); delete S.inp.why; S.view = {}; renderAssump(); recalc(); } };
  }
  const r2 = (x) => isN(x) ? Math.round(x * 100) / 100 : '';
  function chg(k) { const a = S.sug[k], b = S.inp[k]; return !(a === b || (isN(a) && isN(b) && Math.abs(a - b) < 1e-9) || (a == null && (b == null || b === ''))); }
  function set(k, val) {
    if (k === 'tv' || k === 'method' || k === 'ri_w') S.inp[k] = val;
    else if (k === 'midyear' || k === 'nonop') S.inp[k] = val === 'true';
    else if (k === 'ronic' || k === 'term_roe' || k === 'roe_m') S.inp[k] = val === '' ? null : num(val);
    else if (k === 'N') S.inp.N = clamp(Math.round(num(val) || 5), 3, 10);
    else { const x = num(val); if (isN(x)) S.inp[k] = x; }
  }
  function resizeN() {
    const N = S.inp.N; ['real_g', 'infl', 'margin', 'roe', 'capex'].forEach((k) => {
      [S.inp, S.sug].forEach((o) => { const a = o[k]; if (!a) return; const last = a[a.length - 1]; o[k] = Array.from({ length: N }, (_, i) => i < a.length ? a[i] : last); if (k === 'real_g') { const g0 = o[k][0]; o[k] = o[k].map((_, i) => lerp(g0, o.term_real, N > 1 ? i / (N - 1) : 0)); } });
    });
    S.sug.N = N;
  }
  let rT; function recalcSoon() { clearTimeout(rT); rT = setTimeout(recalc, 250); }

  // ---------------- recompute everything
  function recalc() {
    if (!S.st) return;
    S.res = value();
    const r = S.res, row = S.row, st = S.st, inp = S.inp;
    if (st.bank) {
      S.E = eqBank(st, row, inp, r); const p = ri(st, row, inp, { dk: 1 }), mm = ri(st, row, inp, { dk: -1 });
      S.rng = { ri: [p.ps, mm.ps], ddm: [eqBank(st, row, inp, p).ddm.ps, eqBank(st, row, inp, mm).ddm.ps] };
    } else {
      S.E = eqModels(st, row, inp, r, 0); const Fp = dcf(st, row, inp, { dw: 1 }), Fm = dcf(st, row, inp, { dw: -1 }); const Ep = eqModels(st, row, inp, Fp, 1), Em = eqModels(st, row, inp, Fm, -1);
      S.rng = { fcff: [Fp.ps, Fm.ps], fcfe: [Ep.fcfe.ps, Em.fcfe.ps], apv: [Ep.apv.ps, Em.apv.ps], ri: [Ep.ri.ps, Em.ri.ps], ddm: [Ep.ddm.ps, Em.ddm.ps] };
    }
    S.D = ddmClosed(st, row, inp, S.E, r.R); S.J = justified(st, row, inp, S.E); S.C = comps(st, row); S.fit = fitAll(st, row); S.MM = methods();
    recalcHead();
    $('#an-sumb').innerHTML = summary();
    const R = r.R; $('#an-rates').innerHTML = inp.cur === 'TRY' && inp.method !== 'local'
      ? `Ke (USD) = ${nf(inp.rf, 2)} + ${nf(inp.beta, 2)} × (${nf(inp.erp, 2)} + ${nf(inp.crp, 2)}) = <b>%${nf(R.ke, 2)}</b>; Kd (USD) = ${nf(inp.rf, 2)} + ${nf(inp.cds, 2)} + ${nf(inp.spread, 2)} = %${nf(R.kd, 2)}; WACC (USD) = <b>%${nf(R.wUSD, 2)}</b>; Ku (USD, APV) = %${nf(R.ku, 2)}. TRY WACC by year: ${R.wacc.map((x) => '%' + nf(x, 1)).join(' · ')}; terminal %${nf(R.waccT, 1)} (Ke TRY terminal %${nf(R.keT, 1)}).`
      : `Ke = %${nf(R.kePath[0], 2)}${st.bank ? '' : `, WACC = %${nf(R.wacc[0], 2)}, Kd = %${nf(R.kdPath[0], 2)}, Ku = %${nf(R.kuPath[0], 2)}`}${inp.method === 'local' ? ` (TRY 10Y %${nf(m0().tr10, 2)} − CDS %${nf(inp.cds, 2)} as the local risk-free rate)` : ''}.`;
    renderOverview(); renderGap(); renderOut(); if (!st.bank) { renderFCFE(); renderAPV(); renderRIall(); } renderDDM(); renderJust(); renderComps(); renderImpl();
    renderScen(); renderSens(); renderRev(); renderFF(); renderBM(); renderTpl(); drawCharts();
  }

  function renderOut() {
    const r = S.res, st = S.st, inp = S.inp;
    if (r.err) { $('#an-out').innerHTML = `<div class="an-empty dn">${esc(r.err)}</div>`; return; }
    const K = (k, v, c) => `<div class="an-kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="c">${c || ''}</div></div>`;
    if (st.bank) {
      const R = r.rows; const yrs = R.year;
      let t = `<table class="tb an-tb"><thead><tr><th></th>${yrs.map((y) => `<th class="fc">${y}E</th>`).join('')}</tr></thead><tbody>`;
      const RW = (l, a, f, cls) => `<tr class="${cls || ''}"><td>${l}</td>${a.map((x) => `<td class="fc">${f(x)}</td>`).join('')}</tr>`;
      t += RW('ROE', R.roe, pc) + RW('Cost of equity (Ke)', R.ke, pc) + RW('Net income', R.ni, mn) + RW('Dividends', R.div, mn) + RW('Book value (end)', R.bv, mn) + RW('Residual income (NI − Ke × BV₀)', R.ri, mn, 'tot') + RW('Discount factor', R.df, (x) => nf(x, 3), 'sub') + RW('PV of residual income', R.pv, mn) + '</tbody></table>';
      $('#an-out').innerHTML = `<div class="an-kpis">${K('Value per share', nf(r.ps, 2), 'price ' + nf(S.row.px, 2) + ' · ' + sg(r.up, 0, '%'))}${K('Equity value', big(r.eq), 'book ' + big(r.bv0) + ' + PV(RI) ' + big(r.sumPV) + ' + PV(TV) ' + big(r.pvTV))}${K('Justified P/B', nf(r.pb, 2) + 'x', 'market ' + nf(S.row.pb, 2) + 'x')}${K('Terminal', 'ROE ' + pc(r.roeT) + ' · Ke ' + pc(r.keT), 'g ' + pc(r.gT) + ' · TV share ' + pc(r.tvShare, 0))}</div><div class="tw" style="margin-top:6px">${t}</div>
        <p class="note">Value = book equity + present value of residual income (net income − Ke × opening book value) + terminal value RI<sub>N+1</sub> / (Ke − g). Shares: ${big(r.sh)}.</p>`;
      return;
    }
    const R = r.rows; const yrs = R.year;
    const RW = (l, a, f, cls) => `<tr class="${cls || ''}"><td>${l}</td>${a.map((x) => `<td class="fc">${f(x)}</td>`).join('')}</tr>`;
    let t = `<table class="tb an-tb"><thead><tr><th></th>${yrs.map((y) => `<th class="fc">${y}E</th>`).join('')}</tr></thead><tbody>`;
    t += RW('Revenue', R.rev, mn, 'tot') + RW('growth (nominal)', R.g, pc, 'sub') + RW('EBITDA', R.ebitda, mn) + RW('margin', R.margin, pc, 'sub') + RW('− D&A', R.da, mn) + RW('EBIT', R.ebit, mn) + RW('− Taxes on EBIT', R.tax, mn) + RW('NOPAT', R.nopat, mn, 'tot') +
      RW('+ D&A', R.da, mn) + RW('− Capex', R.capex, mn) + RW('− Δ working capital', R.dnwc, mn) + RW('Free cash flow to firm', R.fcff, mn, 'tot') + RW('WACC', R.wacc, pc, 'sub') + RW('Discount factor' + (inp.midyear ? ' (mid-year)' : ''), R.df, (x) => nf(x, 3), 'sub') + RW('PV of FCFF', R.pv, mn) + '</tbody></table>';
    const br = `<table class="tb an-tb" style="max-width:520px"><tbody>
      <tr><td>Σ PV of FCFF</td><td>${mn(r.sumPV)}</td></tr><tr><td>PV of terminal value <span class="mu">(${inp.tv === 'exit' ? 'exit ' + nf(inp.exit, 1) + 'x EBITDA' : 'g ' + pc(r.gT) + ', WACC ' + pc(r.waccT) + ', real RONIC ' + pc(r.ronic) + ', reinvestment ' + pc(r.reinv, 0) + ' of NOPAT'})</span></td><td>${mn(r.pvTV)}</td></tr>
      <tr class="tot"><td>Enterprise value</td><td>${mn(r.ev)}</td></tr><tr><td>− Net debt</td><td>${mn(r.nd)}</td></tr><tr><td>− Minority interests (book)</td><td>${mn(r.mi)}</td></tr><tr><td>+ Financial investments & associates (book)</td><td>${mn(r.nonop)}</td></tr>
      <tr class="tot"><td>Equity value</td><td>${mn(r.eq)}</td></tr><tr><td>÷ Shares</td><td>${big(r.sh)}</td></tr><tr class="tot"><td>Value per share</td><td class="yl">${nf(r.ps, 2)}</td></tr></tbody></table>`;
    const negNote = r.eq <= 0 ? `<p class="note dn">Equity value is negative: the present value of forecast cash flows (${big(r.sumPV)}) plus terminal value (${big(r.pvTV)}) does not cover net debt (${big(r.nd)}). Usually working capital or capex needs outrun profits in the forecast — review the margin, capex and working-capital rows above, or the company may be priced on assets rather than cash flows.</p>` : '';
    $('#an-out').innerHTML = negNote + `<div class="an-kpis">${K('Value per share', '<span class="yl">' + nf(r.ps, 2) + '</span>', 'price ' + nf(S.row.px, 2) + ' · <span class="' + (r.up >= 0 ? 'up' : 'dn') + '">' + sg(r.up, 0, '%') + '</span>')}${K('Enterprise value', big(r.ev), 'TV ' + pc(r.tvShare, 0) + ' of EV')}${K('Implied EV/EBITDA', nf(r.ev / S.st.v.ebitda[S.st.last], 1) + 'x', 'LTM · terminal ' + nf(r.implMult, 1) + 'x')}${K('Terminal', 'g ' + pc(r.gT) + ' · WACC ' + pc(r.waccT), inp.tv === 'exit' ? 'implied g ' + pc(r.implG) : 'reinvestment ' + pc(r.reinv, 0) + ' (real g / real RONIC)')}</div>
      <div class="tw" style="margin-top:6px">${t}</div><div style="margin-top:6px;max-width:760px">${br}</div><div class="an-lbl" style="margin-top:12px">Enterprise value → equity value bridge</div><div id="an-bridge" class="tt-chart" style="min-height:260px;width:100%"></div>
      <p class="note">FCFF = EBIT × (1 − t) + D&A − capex − Δ working capital. Terminal FCFF = NOPAT<sub>N+1</sub> × (1 − real g / real RONIC); TV = FCFF<sub>N+1</sub> / (WACC − g), discounted from the end of year ${inp.N}. ${inp.cur === 'TRY' ? 'All figures in nominal TRY.' : ''}</p>`;
  }

  function renderScen() {
    const { out, wv } = scenarios(); const bank = S.st.bank; const px = S.row.px;
    const ks = bank ? [['dr', 'ROE Δ pp'], ['dk', 'Ke Δ pp'], ['dt', 'terminal real g Δ pp']] : [['dg', 'real growth Δ pp'], ['dm', 'EBITDA margin Δ pp'], ['dw', 'WACC Δ pp'], ['dt', 'terminal real g Δ pp']];
    let h = `<table class="tb an-tb"><thead><tr><th>Scenario</th>${ks.map(([, l]) => `<th>${l}</th>`).join('')}<th>Probability %</th><th>Value / share</th><th>vs price</th><th>${bank ? 'Equity' : 'EV'}</th></tr></thead><tbody>`;
    out.forEach((x, i) => { h += `<tr><td class="${x.n === 'Base' ? 'yl' : ''}">${x.n}</td>${ks.map(([k]) => `<td><input class="an-in" style="width:70px;text-align:right" data-sc="${i}" data-k="${k}" type="number" step="0.5" value="${x[k]}"></td>`).join('')}<td><input class="an-in" style="width:60px;text-align:right" data-sc="${i}" data-k="p" type="number" step="5" value="${x.p}"></td><td class="yl">${nf(x.r.ps, 2)}</td><td class="${x.r.up >= 0 ? 'up' : 'dn'}">${sg(x.r.up, 0, '%')}</td><td>${big(x.r.ev)}</td></tr>`; });
    h += `<tr class="tot"><td>Probability-weighted</td>${ks.map(() => '<td></td>').join('')}<td></td><td class="yl">${nf(wv, 2)}</td><td class="${wv >= px ? 'up' : 'dn'}">${sg(px ? (wv / px - 1) * 100 : null, 0, '%')}</td><td></td></tr></tbody></table>`;
    h += `<p class="note">Deltas are added to every forecast year of the base case (assumptions above). Bear/bull defaults: ${bank ? 'ROE −4/+3 pp, Ke +2/−1.5 pp' : 'real growth ∓3 pp, margin ∓2 pp, WACC +1.5/−1 pp'}, terminal growth ∓0.5 pp.</p>`;
    $('#an-scb').innerHTML = h;
    $('#an-scb').onchange = (e) => { const t = e.target; if (!t.dataset.sc) return; S.view.sc[+t.dataset.sc][t.dataset.k] = num(t.value) || 0; renderScen(); renderFF(); };
  }

  function heat(rows, xs, ys, fx, fy, xl, yl, baseX, baseY) {
    const px = S.row.px;
    const color = (v) => { if (!isN(v) || !px) return '#111'; const u = v / px - 1; const a = clamp(Math.abs(u) / 0.6, 0.08, 0.85); return u >= 0 ? `rgba(46,230,107,${a})` : `rgba(255,69,69,${a})`; };
    return `<table class="tb an-heat"><tbody><tr><td class="ax">${yl} ↓ · ${xl} →</td>${xs.map((x) => `<td class="ax">${fx(x)}</td>`).join('')}</tr>${rows.map((r, j) => `<tr><td class="ax">${fy(ys[j])}</td>${r.map((v, i) => `<td class="${xs[i] === baseX && ys[j] === baseY ? 'base' : ''}" style="background:${color(v)}">${nf(v, 2)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function renderSens() {
    const bank = S.st.bank, r = S.res;
    const ws = [-2, -1, 0, 1, 2], gs = [-1, -0.5, 0, 0.5, 1];
    let h = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:12px">';
    if (bank) {
      const rs = [-4, -2, 0, 2, 4];
      h += `<div><div class="an-lbl">Ke shift × ROE shift (pp)</div>${heat(grid('dk', ws, 'dr', rs), ws, rs, (x) => 'Ke ' + pc(r.R.kePath[0] + x, 1), (y) => 'ROE ' + sg(y, 0, 'pp'), 'Ke', 'ROE', 0, 0)}</div>`;
      h += `<div><div class="an-lbl">Ke shift × terminal growth shift</div>${heat(grid('dk', ws, 'dt', gs), ws, gs, (x) => sg(x, 0, 'pp'), (y) => 'g ' + pc(r.gT + y, 1), 'Ke', 'g', 0, 0)}</div>`;
    } else {
      const dg = [-4, -2, 0, 2, 4], dm = [-3, -1.5, 0, 1.5, 3];
      h += `<div><div class="an-lbl">WACC × terminal growth</div>${heat(grid('dw', ws, 'dt', gs), ws, gs, (x) => pc(r.R.wacc[0] + x, 1), (y) => 'g ' + pc(r.gT + y, 1), 'WACC Y1', 'g', 0, 0)}</div>`;
      h += `<div><div class="an-lbl">Revenue growth × EBITDA margin (pp shifts)</div>${heat(grid('dg', dg, 'dm', dm), dg, dm, (x) => 'g ' + sg(x, 0, 'pp'), (y) => 'm ' + sg(y, 1, 'pp'), 'growth', 'margin', 0, 0)}</div>`;
    }
    $('#an-sensb').innerHTML = h + '</div><p class="note">Green cells are above the current price, red below; the outlined cell is the base case. Shifts apply to every forecast year.</p>';
  }

  function renderRev() {
    const px = S.row.px, bank = S.st.bank, inp = S.inp;
    if (!isN(px)) { $('#an-revb').innerHTML = '<div class="an-empty">No price.</div>'; return; }
    let h = '<div class="an-kpis">';
    if (bank) {
      const d = solve('dr', px, -40, 60);
      h += `<div class="an-kpi"><div class="k">ROE the price implies</div><div class="v">${isN(d) ? pc(inp.roe[0] + d) : 'out of range'}</div><div class="c">base Y1 ${pc(inp.roe[0])} · shift ${sg(d, 1, ' pp')} every year</div></div>`;
      const k = solve('dk', px, -15, 30);
      h += `<div class="an-kpi"><div class="k">Cost of equity the price implies</div><div class="v">${isN(k) ? pc(S.res.R.kePath[0] + k) : 'out of range'}</div><div class="c">Y1 · shift ${sg(k, 1, ' pp')}</div></div>`;
    } else {
      const g = solve('dg', px, -40, 80);
      h += `<div class="an-kpi"><div class="k">Real growth the price implies</div><div class="v">${isN(g) ? pc(inp.real_g[0] + g) + ' → ' + pc(inp.real_g[inp.N - 1] + g) : 'out of range'}</div><div class="c">base ${pc(inp.real_g[0])} → ${pc(inp.real_g[inp.N - 1])} · shift ${sg(g, 1, ' pp')}</div></div>`;
      const m = solve('dm', px, -40, 60);
      h += `<div class="an-kpi"><div class="k">EBITDA margin the price implies</div><div class="v">${isN(m) ? pc(inp.margin[inp.N - 1] + m) : 'out of range'}</div><div class="c">year ${inp.N} · base ${pc(inp.margin[inp.N - 1])} · shift ${sg(m, 1, ' pp')}</div></div>`;
      const w = solve('dw', px, -15, 40);
      h += `<div class="an-kpi"><div class="k">WACC the price implies</div><div class="v">${isN(w) ? pc(S.res.R.wacc[0] + w) : 'out of range'}</div><div class="c">Y1 · shift ${sg(w, 1, ' pp')} (implied cost of capital)</div></div>`;
    }
    $('#an-revb').innerHTML = h + '</div><p class="note">Each figure is solved with all other assumptions held at the base case: it is the single change that makes the model value equal the current price.</p>';
  }

  function ffRows() {
    const row = S.row, st = S.st, v = st.v, L = st.last, sh = S.res.sh, out = [];
    const { out: sc } = scenarios(); const vals = sc.map((x) => x.r.ps).filter(isN);
    if (vals.length) out.push({ n: (st.bank ? 'Residual income' : 'DCF') + ' · bear–bull', lo: Math.min(...vals), hi: Math.max(...vals), mid: S.res.ps });
    const g = st.bank ? grid('dk', [-1, 0, 1], 'dt', [-0.5, 0, 0.5]) : grid('dw', [-1, 0, 1], 'dt', [-0.5, 0, 0.5]); const gv = g.flat().filter(isN);
    if (gv.length) out.push({ n: 'Sensitivity · ' + (st.bank ? 'Ke' : 'WACC') + ' ±1, g ±0.5', lo: Math.min(...gv), hi: Math.max(...gv), mid: S.res.ps });
    const eps = sh ? v.net[L] / sh : null, bvps = sh ? v.eqP[L] / sh : null;
    const band = (n, mult, base) => { if (isN(mult) && mult > 0 && isN(base) && base > 0) out.push({ n, lo: base * mult * 0.8, hi: base * mult * 1.2, mid: base * mult }); };
    band(`Sector P/E ${nf(row.secpe, 1)}x ±20%`, row.secpe, eps);
    band(`Sector P/B ${nf(row.secpb, 2)}x ±20%`, row.secpb, bvps);
    if (!st.bank && isN(row.secev) && row.secev > 0 && sh && isN(v.ebitda[L])) { const ev = (m) => (v.ebitda[L] * m - (v.netdebt[L] || 0)) / sh; out.push({ n: `Sector EV/EBITDA ${nf(row.secev, 1)}x ±20%`, lo: ev(row.secev * 0.8), hi: ev(row.secev * 1.2), mid: ev(row.secev) }); }
    if (isN(row.lo) && isN(row.hi)) out.push({ n: '52-week range', lo: row.lo, hi: row.hi, mid: null });
    return out;
  }
  function renderFF() {
    const row = S.row, st = S.st, v = st.v, L = st.last, sh = S.res.sh;
    const eps = sh ? v.net[L] / sh : null, bvps = sh ? v.eqP[L] / sh : null;
    const comps = `<table class="tb an-tb" style="max-width:640px"><thead><tr><th>Multiple</th><th>Company</th><th>Sector median</th><th>Base (per share)</th><th>Implied price</th></tr></thead><tbody>
      <tr><td>P/E</td><td>${nf(row.pe, 1)}x</td><td>${nf(row.secpe, 1)}x</td><td>EPS ${nf(eps, 2)}</td><td class="yl">${isN(row.secpe) && eps > 0 ? nf(row.secpe * eps, 2) : '—'}</td></tr>
      <tr><td>P/B</td><td>${nf(row.pb, 2)}x</td><td>${nf(row.secpb, 2)}x</td><td>BVPS ${nf(bvps, 2)}</td><td class="yl">${isN(row.secpb) && bvps > 0 ? nf(row.secpb * bvps, 2) : '—'}</td></tr>
      ${st.bank ? '' : `<tr><td>EV/EBITDA</td><td>${nf(row.eve, 1)}x</td><td>${nf(row.secev, 1)}x</td><td>EBITDA/sh ${nf(sh ? v.ebitda[L] / sh : null, 2)}</td><td class="yl">${isN(row.secev) && sh ? nf((v.ebitda[L] * row.secev - (v.netdebt[L] || 0)) / sh, 2) : '—'}</td></tr>`}</tbody></table>
      <p class="note">Sector medians from the terminal's fundamentals screen (Equities › HMAP › Fundamental: same sector, BIST 100 + BIST Tüm or Nasdaq-100).${isN(row.secpe) ? '' : ' No sector medians for this stock.'}</p>`;
    $('#an-ffb').innerHTML = comps;
  }

  // ---------------- Damodaran industry benchmarks
  function renderBM() {
    const box = $('#an-bmb'); if (!box) return;
    const row = S.row, st = S.st, v = st.v, L = st.last, sh = S.res && S.res.sh;
    const di = damInd(row);
    if (!di) { box.innerHTML = '<div class="an-empty">Damodaran reference data not loaded (data/acad/ref.json — GitHub Actions › Research data).</div>'; return; }
    const i = di.r || {}; const pct = (x) => isN(x) ? nf(x * 100, 1) + '%' : '—'; const pp = (x) => isN(x) ? nf(x, 1) + '%' : '—'; const xx = (x, d) => isN(x) ? nf(x, d == null ? 1 : d) + 'x' : '—';
    const D = isN(v.debt && v.debt[L]) ? v.debt[L] : null; const E = row.mc || null;
    const ic = v.ic && v.ic[L];
    const comp = st.bank ? [
      ['ROE', pp(v.roe[L]), pct(i.roe), 'nominal ' + st.cur + ' vs USD industry'],
      ['Net margin', '—', pct(i.nm)],
      ['Beta (levered)', nf(S.inp.beta, 2), nf(i.beta, 2)],
      ['Cost of equity (USD)', S.res && S.res.R ? pp(S.res.R.ke) : '—', pct(i.coe)],
      ['P/E', xx(row.pe), xx(i.pe), '', isN(i.pe) && sh && v.net[L] > 0 ? i.pe * v.net[L] / sh : null],
      ['P/BV', xx(row.pb, 2), xx(i.pbv, 2), '', isN(i.pbv) && sh && v.eqP[L] > 0 ? i.pbv * v.eqP[L] / sh : null],
    ] : [
      ['Gross margin', pp(v.gm[L]), pct(i.gm)],
      ['EBITDA margin', pp(v.em[L]), pct(i.ebitdam)],
      ['Operating margin (pre-tax)', pp(v.om[L]), pct(i.om)],
      ['Net margin', pp(v.nm[L]), pct(i.nm)],
      ['ROE', pp(v.roe[L]), pct(i.roe), st.cur === 'TRY' ? 'nominal TRY vs USD industry' : ''],
      ['ROIC (after tax)', pp(v.roic[L]), pct(i.roic), st.cur === 'TRY' ? 'nominal TRY vs USD industry' : ''],
      ['Net capex / sales', isN(v.capexA[L]) && isN(v.da[L]) && v.rev[L] ? pp((v.capexA[L] - v.da[L]) / v.rev[L] * 100) : '—', pct(i.ncs)],
      ['Non-cash working capital / sales', pp(v.nwcp[L]), pct(i.nwc)],
      ['Sales / invested capital', isN(ic) && ic > 0 ? xx(v.rev[L] / ic, 2) : '—', xx(i.sic, 2)],
      ['Debt / equity (market)', isN(D) && E ? pp(D / E * 100) : '—', pct(i.de)],
      ['Effective tax rate', pp(v.taxr[L]), pct(i.tax)],
      ['Beta (levered) · used / industry', nf(S.inp.beta, 2), nf(i.beta, 2), 'unlevered (cash-corrected) ' + nf(i.bu, 2)],
      ['Cost of capital (USD)', S.res && S.res.R ? pp(S.res.R.wUSD) : '—', pct(i.wacc), 'industry cost of equity ' + pct(i.coe)],
      ['Excess return ROIC − WACC', '—', pct(i.spread)],
      ['EV/EBITDA', xx(row.eve), xx(i.evebitda), '', isN(i.evebitda) && sh && v.ebitda[L] > 0 ? (v.ebitda[L] * i.evebitda - (v.netdebt[L] || 0)) / sh : null],
      ['EV/Sales', isN(row.mc) && v.rev[L] ? xx((row.mc + (v.netdebt[L] || 0)) / v.rev[L], 2) : '—', xx(i.evs, 2), '', isN(i.evs) && sh ? (v.rev[L] * i.evs - (v.netdebt[L] || 0)) / sh : null],
      ['P/E (current)', xx(row.pe), xx(i.pe), '', isN(i.pe) && sh && v.net[L] > 0 ? i.pe * v.net[L] / sh : null],
      ['P/BV', xx(row.pb, 2), xx(i.pbv, 2), '', isN(i.pbv) && sh && v.eqP[L] > 0 ? i.pbv * v.eqP[L] / sh : null],
      ['Expected EPS growth, next 5y (analysts)', '—', pct(i.g5)],
    ];
    const opts = di.T.rows.map((r) => r[0]).filter((n) => !/^total market/i.test(n));
    let h = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><label class="mu" style="font-size:11px">Damodaran industry (${di.regName})</label><select id="an-bmsel" style="background:#0b0b0b;color:var(--tx);border:1px solid var(--ln);font:inherit;font-size:11px;padding:3px">${opts.map((n) => `<option${n === di.name ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <span class="mu" style="font-size:10.5px">${di.name ? (DAMIND[row.ind] === di.name ? 'matched from TradingView industry “' + esc(row.ind || '') + '”' : 'chosen manually') : 'no automatic match — pick an industry'} · ${nf(i.n, 0)} firms</span>
      <a href="#" class="hi" style="margin-left:auto;font-size:11px" data-ref="${row.m === 'BIST' ? 'emerg' : 'US'}">all Damodaran data → REF</a></div>`;
    h += `<table class="tb an-tb" style="max-width:900px"><thead><tr><th>Metric</th><th>${esc(row.s)} (LTM)</th><th>Industry</th><th>Implied price</th><th>Note</th></tr></thead><tbody>${comp.map(([n, a, b, note, ip]) => `<tr><td>${n}</td><td>${a}</td><td class="yl">${b}</td><td>${isN(ip) ? nf(ip, 2) : ''}</td><td class="mu" style="font-size:10.5px">${note || ''}</td></tr>`).join('')}</tbody></table>`;
    h += `<p class="note">Industry averages are aggregate ratios for ${di.reg === 'EM' ? 'emerging-market' : 'US'} listed companies in US$ terms (Damodaran, January data); multiples applied to this company's LTM figures give the implied prices. For TRY companies compare margins, turnover and leverage; nominal returns (ROE, ROIC) are not comparable under high inflation. Bottom-up beta, Damodaran's Türkiye risk premium and the synthetic-rating spread are offered in the assumptions (“kullan”).</p>`;
    box.innerHTML = h;
    box.onchange = (e) => { if (e.target.id === 'an-bmsel') { S.damPick = S.damPick || {}; S.damPick[row.s] = e.target.value; renderBM(); } };
    box.onclick = (e) => { const a = e.target.closest('[data-ref]'); if (!a) return; e.preventDefault(); if (window.TTref) window.TTref('beta', a.dataset.ref === 'emerg' ? 'Emerging markets' : 'US'); };
  }

  // ---------------- charts
  const vis = (id) => { const e = document.getElementById(id); return !!(e && e.offsetParent); };
  function drawCharts() { try { if (vis('an-finc')) drawFinChart(); if (vis('an-bridge')) drawBridge(); if (vis('an-ffc')) drawFF(); } catch (e) { console.error(e); } }
  function drawFinChart() {
    const el = $('#an-finc'); if (!el || !S.st) return; el.innerHTML = '';
    const st = finSt(), v = st.v, r = S.res; const bank = st.bank;
    const hist = st.cols.map((c, i) => ({ l: c.label, rev: bank ? v.net[i] : v.rev[i], m: bank ? v.roe[i] : v.em[i], f: false }));
    const fc = r && !r.err ? r.rows.year.map((y, i) => ({ l: y + 'E', rev: bank ? r.rows.ni[i] : r.rows.rev[i], m: bank ? r.rows.roe[i] : r.rows.margin[i], f: true })) : [];
    const D = hist.concat(fc).filter((d) => isN(d.rev));
    const W = Math.max(320, el.clientWidth), H = 200, mg = { t: 16, r: 46, b: 22, l: 56 };
    const x = d3.scaleBand().domain(D.map((d) => d.l)).range([mg.l, W - mg.r]).padding(0.25);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(D, (d) => d.rev)), d3.max(D, (d) => d.rev)]).nice().range([H - mg.b, mg.t]);
    const y2 = d3.scaleLinear().domain(d3.extent(D.filter((d) => isN(d.m)), (d) => d.m)).nice().range([H - mg.b, mg.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).tickSizeOuter(0));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((t) => big(t)));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${W - mg.r},0)`).call(d3.axisRight(y2).ticks(4).tickFormat((t) => nf(t, 0) + '%'));
    svg.selectAll('rect.b').data(D).join('rect').attr('x', (d) => x(d.l)).attr('width', x.bandwidth()).attr('y', (d) => y(Math.max(0, d.rev))).attr('height', (d) => Math.abs(y(d.rev) - y(0))).style('fill', (d) => d.f ? '#1f5d85' : '#3cc8f0').style('opacity', (d) => d.f ? 0.8 : 1);
    const ln = D.filter((d) => isN(d.m));
    svg.append('path').datum(ln).attr('d', d3.line().x((d) => x(d.l) + x.bandwidth() / 2).y((d) => y2(d.m))).style('fill', 'none').style('stroke', '#ffd23c').style('stroke-width', 2);
    svg.selectAll('circle').data(ln).join('circle').attr('cx', (d) => x(d.l) + x.bandwidth() / 2).attr('cy', (d) => y2(d.m)).attr('r', 3).style('fill', (d) => d.f ? '#000' : '#ffd23c').style('stroke', '#ffd23c');
    svg.append('text').attr('x', mg.l).attr('y', 11).text(bank ? 'Net income (bars) · ROE % (line) · forecasts shaded' : 'Revenue (bars) · EBITDA margin % (line) · forecasts shaded').style('fill', '#8a8a8a').style('font-size', '10px');
  }
  function drawBridge() {
    const el = $('#an-bridge'); const r = S.res; if (!el || !r || S.st.bank || r.err) return; el.innerHTML = '';
    const steps = [['PV FCFF', r.sumPV], ['PV TV', r.pvTV], ['EV', null], ['− Net debt', -r.nd], ['− Minorities', -r.mi], ['+ Investments', r.nonop], ['Equity', null]];
    let acc = 0; const D = steps.map(([n, v]) => { if (v === null) return { n, a: 0, b: acc, tot: true }; const a = acc; acc += v; return { n, a, b: acc, tot: false }; });
    const W = Math.max(300, el.clientWidth), H = 220, mg = { t: 10, r: 10, b: 22, l: 56 };
    const x = d3.scaleBand().domain(D.map((d) => d.n)).range([mg.l, W - mg.r]).padding(0.25);
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(D, (d) => Math.min(d.a, d.b))), d3.max(D, (d) => Math.max(d.a, d.b))]).nice().range([H - mg.b, mg.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).tickSizeOuter(0));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((t) => big(t)));
    svg.selectAll('rect').data(D).join('rect').attr('x', (d) => x(d.n)).attr('width', x.bandwidth()).attr('y', (d) => y(Math.max(d.a, d.b))).attr('height', (d) => Math.max(1, Math.abs(y(d.a) - y(d.b))))
      .style('fill', (d) => d.tot ? '#ffd23c' : d.b >= d.a ? '#2ee66b' : '#ff4545');
  }
  function drawFF() {
    const el = $('#an-ffc'); if (!el || !S.MM) return; el.innerHTML = '';
    const px = S.row.px; const R = S.MM.M.filter((m) => m.ok).map((m) => { const a = [m.lo, m.hi, m.ps].filter(isN); return { n: m.n, lo: Math.min(...a), hi: Math.max(...a), mid: m.ps, f: m.fit[0], w: m.w }; });
    if (isN(S.row.lo) && isN(S.row.hi)) R.push({ n: '52-week range', lo: S.row.lo, hi: S.row.hi, mid: null, f: 0 });
    if (!R.length) return;
    const W = Math.max(320, el.clientWidth), H = 40 + R.length * 28, mg = { t: 16, r: 24, b: 22, l: 250 };
    const all = R.flatMap((d) => [d.lo, d.hi]).concat([px, S.MM.blend].filter(isN));
    const x = d3.scaleLinear().domain([d3.min(all) * 0.95, d3.max(all) * 1.05]).nice().range([mg.l, W - mg.r]);
    const y = d3.scaleBand().domain(R.map((d) => d.n)).range([mg.t, H - mg.b]).padding(0.32);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H);
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).ticks(7));
    svg.selectAll('text.l').data(R).join('text').attr('x', mg.l - 8).attr('y', (d) => y(d.n) + y.bandwidth() / 2 + 4).attr('text-anchor', 'end').text((d) => d.n + (d.w ? '  ·  w ' + d.w : '')).style('fill', (d) => (d.w ? '#e8e8e8' : '#777')).style('font-size', '10.5px');
    svg.selectAll('rect').data(R).join('rect').attr('x', (d) => x(d.lo)).attr('width', (d) => Math.max(3, x(d.hi) - x(d.lo))).attr('y', (d) => y(d.n)).attr('height', y.bandwidth()).style('fill', (d) => (d.mid == null ? '#444' : ['#555', '#7a3030', '#8a7420', '#1f7a45'][d.f])).style('opacity', (d) => (d.w || d.mid == null ? 0.95 : 0.45));
    svg.selectAll('circle').data(R.filter((d) => isN(d.mid))).join('circle').attr('cx', (d) => x(d.mid)).attr('cy', (d) => y(d.n) + y.bandwidth() / 2).attr('r', 4).style('fill', '#fff');
    svg.selectAll('text.v').data(R).join('text').attr('x', (d) => x(d.hi) + 5).attr('y', (d) => y(d.n) + y.bandwidth() / 2 + 4).text((d) => (isN(d.mid) ? nf(d.mid, 1) : nf(d.lo, 1) + ' – ' + nf(d.hi, 1))).style('fill', '#9a9a9a').style('font-size', '10px');
    const vline = (v, c, lbl, dy) => { if (!isN(v)) return; svg.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', mg.t - 6).attr('y2', H - mg.b).style('stroke', c).style('stroke-width', 1.5).style('stroke-dasharray', c === '#ffd23c' ? '4 3' : null); svg.append('text').attr('x', x(v) + 4).attr('y', mg.t - 6 + dy).text(lbl).style('fill', c).style('font-size', '10px'); };
    vline(px, '#ffd23c', 'price ' + nf(px, 2), 0); vline(S.MM.blend, '#3cc8f0', 'fair value ' + nf(S.MM.blend, 2), 10);
  }

  // ---------------- template (auto-filled) + Excel export with formulas
  function renderTpl() {
    const r = S.res, st = S.st, row = S.row, inp = S.inp; if (r.err) { $('#an-tplb').innerHTML = ''; return; }
    const N = inp.N;
    const CL = { in: 'ti', out: 'to', lb: 'tl', calc: 'tc' };
    const C = (v, cls) => `<td class="${CL[cls || 'calc']}">${v}</td>`;
    const head = `<tr><td class="th" colspan="${N + 2}">${esc(row.n)} (${esc(row.s)}) — ${st.bank ? 'Residual income' : 'DCF'} model · ${inp.cur} mn · ${new Date().toISOString().slice(0, 10)}</td></tr>`;
    let body = '';
    if (st.bank) {
      const R = r.rows;
      body += `<tr><td class="tl">Year</td><td class="tl">Base ${esc(st.cols[st.last].label)}</td>${R.year.map((y) => C(y + 'E', 'lb')).join('')}</tr>`;
      body += `<tr><td>ROE %</td>${C(nf(st.v.roe[st.last]))}${inp.roe.map((x) => C(nf(x), 'in')).join('')}</tr><tr><td>Ke %</td>${C('')}${R.ke.map((x) => C(nf(x))).join('')}</tr><tr><td>Book value</td>${C(mn(r.bv0))}${R.bv.map((x) => C(mn(x))).join('')}</tr><tr><td>Net income</td>${C(mn(st.v.net[st.last]))}${R.ni.map((x) => C(mn(x))).join('')}</tr><tr><td>Residual income</td>${C('')}${R.ri.map((x) => C(mn(x))).join('')}</tr><tr><td>PV</td>${C('')}${R.pv.map((x) => C(mn(x))).join('')}</tr>`;
      body += `<tr><td class="th" colspan="${N + 2}">Valuation</td></tr><tr><td>Book value</td>${C(mn(r.bv0), 'out')}</tr><tr><td>Σ PV(RI)</td>${C(mn(r.sumPV))}</tr><tr><td>PV(TV)</td>${C(mn(r.pvTV))}</tr><tr><td>Equity value</td>${C(mn(r.eq), 'out')}</tr><tr><td>Value / share</td>${C(nf(r.ps, 2), 'out')}</tr>`;
    } else {
      const R = r.rows; const v = st.v; const L = st.last;
      body += `<tr><td class="tl">Year</td><td class="tl">Base ${esc(st.cols[L].label)}</td>${R.year.map((y) => C(y + 'E', 'lb')).join('')}</tr>`;
      body += `<tr><td>Real growth %</td>${C('')}${inp.real_g.map((x) => C(nf(x), 'in')).join('')}</tr><tr><td>Inflation %</td>${C('')}${inp.infl.map((x) => C(nf(x), 'in')).join('')}</tr><tr><td>Revenue</td>${C(mn(v.rev[L]))}${R.rev.map((x) => C(mn(x))).join('')}</tr>`;
      body += `<tr><td>EBITDA margin %</td>${C(nf(v.em[L]))}${inp.margin.map((x) => C(nf(x), 'in')).join('')}</tr><tr><td>EBITDA</td>${C(mn(v.ebitda[L]))}${R.ebitda.map((x) => C(mn(x))).join('')}</tr><tr><td>D&A</td>${C(mn(v.da[L]))}${R.da.map((x) => C(mn(x))).join('')}</tr>`;
      body += `<tr><td>EBIT</td>${C(mn(v.ebit[L]))}${R.ebit.map((x) => C(mn(x))).join('')}</tr><tr><td>Taxes</td>${C('')}${R.tax.map((x) => C(mn(x))).join('')}</tr><tr><td>NOPAT</td>${C('')}${R.nopat.map((x) => C(mn(x))).join('')}</tr><tr><td>Capex % revenue</td>${C(nf(v.cxp[L]))}${inp.capex.map((x) => C(nf(x), 'in')).join('')}</tr><tr><td>Capex</td>${C(mn(v.capexA[L]))}${R.capex.map((x) => C(mn(x))).join('')}</tr><tr><td>Δ NWC</td>${C('')}${R.dnwc.map((x) => C(mn(x))).join('')}</tr>`;
      body += `<tr><td><b>FCFF</b></td>${C('')}${R.fcff.map((x) => C(mn(x), 'out')).join('')}</tr><tr><td>WACC %</td>${C('')}${R.wacc.map((x) => C(nf(x, 2))).join('')}</tr><tr><td>Discount factor</td>${C('')}${R.df.map((x) => C(nf(x, 4))).join('')}</tr><tr><td>PV FCFF</td>${C('')}${R.pv.map((x) => C(mn(x))).join('')}</tr>`;
      body += `<tr><td class="th" colspan="${N + 2}">WACC</td></tr><tr><td>Risk-free (USD)</td>${C(nf(inp.rf, 2), 'in')}<td class="tl">Beta</td>${C(nf(inp.beta, 2), 'in')}<td class="tl">ERP</td>${C(nf(inp.erp, 2), 'in')}<td class="tl">CRP</td>${C(nf(inp.crp, 2), 'in')}</tr>
        <tr><td>Cost of equity (USD)</td>${C(nf(r.R.ke, 2))}<td class="tl">Kd (USD)</td>${C(nf(r.R.kd, 2))}<td class="tl">D/(D+E)</td>${C(nf(inp.dw, 1), 'in')}<td class="tl">WACC USD</td>${C(nf(r.R.wUSD, 2), 'out')}</tr>`;
      body += `<tr><td class="th" colspan="${N + 2}">Valuation</td></tr><tr><td>Σ PV FCFF</td>${C(mn(r.sumPV))}<td class="tl">Terminal g %</td>${C(nf(r.gT, 2))}<td class="tl">Terminal WACC %</td>${C(nf(r.waccT, 2))}</tr><tr><td>PV terminal value</td>${C(mn(r.pvTV))}<td class="tl">TV share</td>${C(pc(r.tvShare, 0))}</tr>
        <tr><td>Enterprise value</td>${C(mn(r.ev), 'out')}</tr><tr><td>− Net debt</td>${C(mn(r.nd))}</tr><tr><td>− Minorities</td>${C(mn(r.mi))}</tr><tr><td>+ Investments</td>${C(mn(r.nonop))}</tr><tr><td>Equity value</td>${C(mn(r.eq), 'out')}</tr><tr><td>Shares (mn)</td>${C(mn(r.sh))}</tr><tr><td><b>Value per share</b></td>${C(nf(r.ps, 2), 'out')}<td class="tl">Price</td>${C(nf(row.px, 2))}<td class="tl">Upside</td>${C(sg(r.up, 1, '%'), 'out')}</tr>`;
    }
    $('#an-tplb').innerHTML = `<div class="row" style="display:flex;gap:8px;margin-bottom:6px"><button class="an-btn go" id="an-xlsx">⬇ Excel (live formulas)</button><button class="an-btn" id="an-csv">⬇ CSV (forecast)</button><span class="mu" style="font-size:10.5px">Blue = inputs, white = calculations, yellow = outputs (CFI colour convention). In the Excel file every calculation is a formula: change an input there and the model recalculates.</span></div>
      <div class="tw"><table class="an-tpl">${head}${body}</table></div>`;
    $('#an-xlsx').onclick = excel; $('#an-csv').onclick = csv;
  }
  function csv() {
    const r = S.res; const R = r.rows; const keys = Object.keys(R).filter((k) => Array.isArray(R[k]));
    const lines = ['item,' + R.year.join(',')].concat(keys.filter((k) => k !== 'year').map((k) => k + ',' + R[k].map((x) => isN(x) ? x : '').join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = S.row.s + '_dcf.csv'; a.click();
  }
  function loadXLSX() { return window.XLSX ? Promise.resolve(window.XLSX) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.mini.min.js'; s.onload = () => ok(window.XLSX); s.onerror = () => no(new Error('could not load the Excel library')); document.head.appendChild(s); }); }
  function excel() {
    loadXLSX().then((XLSX) => {
      const wb = XLSX.utils.book_new(); const row = S.row, st = S.st, inp = S.inp, r = S.res;
      const ws = {}; const N = inp.N; const col = (i) => XLSX.utils.encode_col(i);
      const put = (ref, v, f, z) => { const c = f ? { t: 'n', f } : typeof v === 'number' ? { t: 'n', v } : { t: 's', v: String(v == null ? '' : v) }; if (z) c.z = z; ws[ref] = c; };
      put('A1', `${row.n} (${row.s}) — ${st.bank ? 'Residual income' : 'DCF'} model, ${inp.cur} mn, ${new Date().toISOString().slice(0, 10)}`);
      put('A2', 'Inputs in blue cells; everything else is a formula. Source: Ağababa Terminal › A · ANALYSIS › DCF');
      // assumptions block (column B values)
      const A = st.bank
        ? [['Risk-free rate USD %', inp.rf], ['Beta', inp.beta], ['ERP %', inp.erp], ['CRP %', inp.crp], ['US inflation %', inp.infl_us], ['Payout %', inp.payout], ['Terminal real growth %', inp.term_real], ['Terminal inflation %', inp.term_infl], ['Terminal ROE % (blank=Ke)', isN(inp.term_roe) ? inp.term_roe : ''], ['Book value (base)', st.v.eqP[st.last] / 1e6], ['Shares (mn)', r.sh / 1e6], ['Price', row.px]]
        : [['Risk-free rate USD %', inp.rf], ['Beta', inp.beta], ['ERP %', inp.erp], ['CRP %', inp.crp], ['Country default spread %', inp.cds], ['Credit spread %', inp.spread], ['D/(D+E) %', inp.dw], ['Tax rate %', inp.tax], ['US inflation %', inp.infl_us], ['D&A % revenue', inp.da], ['NWC % revenue', inp.nwc], ['Terminal real growth %', inp.term_real], ['Terminal inflation %', inp.term_infl], ['Real RONIC % (blank=real WACC)', isN(inp.ronic) ? inp.ronic : ''], ['Base revenue', st.v.rev[st.last] / 1e6], ['Net debt', r.nd / 1e6], ['Minorities', r.mi / 1e6], ['Investments', r.nonop / 1e6], ['Shares (mn)', r.sh / 1e6], ['Price', row.px], ['Mid-year (1/0)', inp.midyear ? 1 : 0]];
      const ref = {}; A.forEach(([l, v], i) => { put('A' + (4 + i), l); put('B' + (4 + i), v === '' ? '' : v); ref[l] = 'B' + (4 + i); });
      const R0 = 4 + A.length + 2; // header row of the forecast block
      const yc = (i) => col(2 + i); // C.. columns for years
      put('A' + R0, 'Year'); for (let i = 0; i < N; i++) put(yc(i) + R0, (st.bank ? r.rows.year[i] : r.rows.year[i]) + 'E');
      const rowOf = {}; let rr = R0 + 1;
      const line = (key, label, vals, fx) => { rowOf[key] = rr; put('A' + rr, label); for (let i = 0; i < N; i++) { const c = yc(i) + rr; if (fx) put(c, null, fx(i)); else put(c, vals[i]); } rr++; };
      const p = (key, i) => yc(i) + rowOf[key];
      const prevCol = (key, i) => i === 0 ? null : yc(i - 1) + rowOf[key];
      if (st.bank) {
        line('infl', 'Inflation %', inp.infl); line('roe', 'ROE %', inp.roe);
        line('ke', 'Ke %', null, (i) => `((1+(${ref['Risk-free rate USD %']}+${ref['Beta']}*(${ref['ERP %']}+${ref['CRP %']}))/100)*(1+${p('infl', i)}/100)/(1+${ref['US inflation %']}/100)-1)*100`);
        line('bv0', 'Book value, opening', null, (i) => i === 0 ? ref['Book value (base)'] : '0');
        line('ni', 'Net income', null, (i) => `${p('bv0', i)}*${p('roe', i)}/100`);
        line('div', 'Dividends', null, (i) => `${p('ni', i)}*${ref['Payout %']}/100`);
        line('ri', 'Residual income', null, (i) => `${p('ni', i)}-${p('ke', i)}/100*${p('bv0', i)}`);
        line('df', 'Discount factor', null, (i) => i === 0 ? `1/(1+${p('ke', i)}/100)` : `${prevCol('df', i)}/(1+${p('ke', i)}/100)`);
        line('pv', 'PV residual income', null, (i) => `${p('ri', i)}*${p('df', i)}`);
        for (let i = 1; i < N; i++) put(p('bv0', i), null, `${prevCol('bv0', i)}+${prevCol('ni', i)}-${prevCol('div', i)}`); // needs the rows below, so written last
        const last = yc(N - 1);
        let k = rr + 1; const out = (l, f) => { put('A' + k, l); put('B' + k, null, f); const c = 'B' + k; k++; return c; };
        const keT = out('Terminal Ke %', `((1+(${ref['Risk-free rate USD %']}+${ref['Beta']}*(${ref['ERP %']}+${ref['CRP %']}))/100)*(1+${ref['Terminal inflation %']}/100)/(1+${ref['US inflation %']}/100)-1)*100`);
        const gT = out('Terminal growth %', `((1+${ref['Terminal real growth %']}/100)*(1+${ref['Terminal inflation %']}/100)-1)*100`);
        const roeT = out('Terminal ROE %', `IF(${ref['Terminal ROE % (blank=Ke)']}="",${keT},${ref['Terminal ROE % (blank=Ke)']})`);
        const bvN = out('Book value, end of forecast', `${last}${rowOf.bv0}+${last}${rowOf.ni}-${last}${rowOf.div}`);
        const tv = out('Terminal value', `(${roeT}-${keT})/100*${bvN}/((${keT}-${gT})/100)`);
        const pvtv = out('PV terminal value', `${tv}*${last}${rowOf.df}`);
        const eq = out('Equity value', `${ref['Book value (base)']}+SUM(${yc(0)}${rowOf.pv}:${last}${rowOf.pv})+${pvtv}`);
        const ps = out('Value per share', `${eq}/${ref['Shares (mn)']}`);
        out('Upside vs price %', `(${ps}/${ref['Price']}-1)*100`);
        ws['!ref'] = 'A1:' + col(2 + N) + k;
      } else {
        line('real', 'Real growth %', inp.real_g); line('infl', 'Inflation %', inp.infl); line('margin', 'EBITDA margin %', inp.margin); line('cxp', 'Capex % revenue', inp.capex);
        line('g', 'Nominal growth %', null, (i) => `((1+${p('real', i)}/100)*(1+${p('infl', i)}/100)-1)*100`);
        line('rev', 'Revenue', null, (i) => `${i === 0 ? ref['Base revenue'] : prevCol('rev', i)}*(1+${p('g', i)}/100)`);
        line('ebitda', 'EBITDA', null, (i) => `${p('rev', i)}*${p('margin', i)}/100`);
        line('da', 'D&A', null, (i) => `${p('rev', i)}*${ref['D&A % revenue']}/100`);
        line('ebit', 'EBIT', null, (i) => `${p('ebitda', i)}-${p('da', i)}`);
        line('tax', 'Taxes on EBIT', null, (i) => `MAX(0,${p('ebit', i)})*${ref['Tax rate %']}/100`);
        line('nopat', 'NOPAT', null, (i) => `${p('ebit', i)}-${p('tax', i)}`);
        line('capex', 'Capex', null, (i) => `${p('rev', i)}*${p('cxp', i)}/100`);
        line('dnwc', 'Δ NWC', null, (i) => `${ref['NWC % revenue']}/100*(${p('rev', i)}-${i === 0 ? ref['Base revenue'] : prevCol('rev', i)})`);
        line('fcff', 'FCFF', null, (i) => `${p('nopat', i)}+${p('da', i)}-${p('capex', i)}-${p('dnwc', i)}`);
        const keU = `(${ref['Risk-free rate USD %']}+${ref['Beta']}*(${ref['ERP %']}+${ref['CRP %']}))`;
        const kdU = `(${ref['Risk-free rate USD %']}+${ref['Country default spread %']}+${ref['Credit spread %']})`;
        const wU = `((1-${ref['D/(D+E) %']}/100)*${keU}+${ref['D/(D+E) %']}/100*${kdU}*(1-${ref['Tax rate %']}/100))`;
        const conv = (pi) => inp.cur === 'TRY' ? `((1+${wU}/100)*(1+${pi}/100)/(1+${ref['US inflation %']}/100)-1)*100` : wU;
        line('wacc', 'WACC %', null, (i) => conv(p('infl', i)));
        line('dfe', 'Discount factor (end)', null, (i) => i === 0 ? `1/(1+${p('wacc', i)}/100)` : `${prevCol('dfe', i)}/(1+${p('wacc', i)}/100)`);
        line('df', 'Discount factor used', null, (i) => `IF(${ref['Mid-year (1/0)']}=1,${i === 0 ? '1' : prevCol('dfe', i)}/SQRT(1+${p('wacc', i)}/100),${p('dfe', i)})`);
        line('pv', 'PV FCFF', null, (i) => `${p('fcff', i)}*${p('df', i)}`);
        const last = yc(N - 1);
        let k = rr + 1; const out = (l, f) => { put('A' + k, l); put('B' + k, null, f); const c = 'B' + k; k++; return c; };
        const wT = out('Terminal WACC %', conv(ref['Terminal inflation %']));
        const gT = out('Terminal growth %', `((1+${ref['Terminal real growth %']}/100)*(1+${ref['Terminal inflation %']}/100)-1)*100`);
        const ron = out('Real RONIC %', `IF(${ref['Real RONIC % (blank=real WACC)']}="",((1+${wT}/100)/(1+${ref['Terminal inflation %']}/100)-1)*100,${ref['Real RONIC % (blank=real WACC)']})`);
        const nopT = out('NOPAT year N+1', `${last}${rowOf.rev}*(1+${gT}/100)*(${last}${rowOf.margin}-${ref['D&A % revenue']})/100*(1-${ref['Tax rate %']}/100)`);
        const fT = out('FCFF year N+1', `${nopT}*(1-${ref['Terminal real growth %']}/${ron})`);
        const tv = out('Terminal value', `${fT}/((${wT}-${gT})/100)`);
        const pvtv = out('PV terminal value', `${tv}*${last}${rowOf.dfe}`);
        const ev = out('Enterprise value', `SUM(${yc(0)}${rowOf.pv}:${last}${rowOf.pv})+${pvtv}`);
        const eq = out('Equity value', `${ev}-${ref['Net debt']}-${ref['Minorities']}+${ref['Investments']}`);
        const ps = out('Value per share', `${eq}/${ref['Shares (mn)']}`);
        out('Upside vs price %', `(${ps}/${ref['Price']}-1)*100`);
        out('TV share of EV %', `${pvtv}/${ev}*100`);
        ws['!ref'] = 'A1:' + col(2 + N) + k;
      }
      ws['!cols'] = [{ wch: 30 }, { wch: 14 }].concat(Array(N).fill({ wch: 13 }));
      XLSX.utils.book_append_sheet(wb, ws, st.bank ? 'RI model' : 'DCF');
      // history sheet (values)
      const H = [['Item'].concat(st.cols.map((c) => c.label))];
      const keys = st.bank ? ['totinc', 'nii', 'fees', 'prov', 'opex', 'pbt', 'net', 'assets', 'loans', 'deposits', 'eqP', 'roe'] : ['rev', 'gross', 'ebitda', 'da', 'ebit', 'net', 'cfo', 'capexA', 'fcff', 'debt', 'netdebt', 'nwc', 'eqP', 'em', 'g', 'greal', 'roic'];
      keys.forEach((k) => { const a = st.v[k]; if (a) H.push([k].concat(a.map((x) => isN(x) ? (Math.abs(x) > 1e5 ? x / 1e6 : x) : null))); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(H), 'History');
      const sc = scenarios(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Scenario', 'Probability %', 'Value per share', 'Upside %']].concat(sc.out.map((x) => [x.n, x.p, x.r.ps, x.r.up])).concat([['Weighted', '', sc.wv, '']])), 'Scenarios');
      const why = S.sug.why || {}; XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Assumption', 'Suggested', 'Used', 'Reason']].concat(Object.keys(why).map((k) => [k, JSON.stringify(S.sug[k]), JSON.stringify(inp[k]), String(why[k]).replace(/<[^>]+>/g, '')]))), 'Notes');
      const MM = S.MM; XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Method', 'Approach', 'Value per share', 'Upside %', 'Low', 'High', 'Fit (0-3)', 'Weight']].concat(MM.M.map((m) => [m.n, m.grp, m.ok ? m.ps : null, m.up, m.lo, m.hi, m.fit[0], m.w])).concat([['Weighted fair value', '', MM.blend, MM.up]])), 'All methods');
      { const Y = S.E.Y; const X = st.bank ? [['Net income', Y.ni], ['Dividends', Y.div]] : [['Interest', Y.int], ['Net income', Y.ni], ['Net investment', Y.netinv], ['Net borrowing', Y.borrow], ['FCFE', Y.fcfe], ['PV FCFE', Y.pvE], ['Dividends', Y.div], ['PV dividends', Y.pvD], ['Opening book value', Y.bvo], ['Residual income', Y.ri], ['PV residual income', Y.pvR], ['Interest tax shield', Y.ts], ['PV tax shield', Y.pvTS], ['PV FCFF at Ku', Y.pvU]];
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Item (' + inp.cur + ' mn)'].concat(Y.year.map((y) => y + 'E'))].concat(X.map(([l, a]) => [l].concat(a.map((x) => (isN(x) ? x / 1e6 : null)))))), 'Equity models'); }
      XLSX.writeFile(wb, `${row.s}_${st.bank ? 'RI' : 'DCF'}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    }).catch((e) => { const b = $('#an-xlsx'); if (b) b.textContent = '⚠ ' + e.message; });
  }
})();
