// FX › FLOW (CBRT reserves: gross, net, net ex-swap, composition, where the weekly change came from),
// MONEY MARKETS › LIQ (TL liquidity: CBRT net funding = deficit/surplus, bank liquidity, BDDK/FSR ratios) and SHIPPING › KARA (road transport).
// Data: EVDS analytic balance sheet (cb_bs, TL thousand, weekly Friday), USD/TRY buying rate (usd_w), reserve liquidity table (res_liq, $ m, monthly),
// CBRT funding (liq_w, TL m), money market (mm_daily), road freight PPI + vehicle production (karayolu), FSR/BDDK ratios (bddk_liq).
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['cb_bs', 'usd_w', 'res_liq', 'liq_w', 'karayolu'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.md()) }));
  dash.loader('bddk_liq', { description: '', fn: opt(P.tsv) });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const sg = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const SG = (v, d, u) => isN(v) ? sg(v) + N(Math.abs(v), d) + (u || '') : '—';
  const PC = (v) => isN(v) ? sg(v) + N(Math.abs(v), 1) + '%' : '—';
  const D = (s) => TT.parseD(s);
  const rows = (id) => { const d = dash.data(id); if (d.status !== 'ok') return []; const x = d.data; return Array.isArray(x) ? x : (x && Array.isArray(x.rows) ? x.rows : []); };
  const A = (x) => Array.isArray(x) ? x : (x && Array.isArray(x.rows) ? x.rows : []);
  const byT = (a) => A(a).slice().sort((x, y) => (x.tarih < y.tarih ? -1 : 1));
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.004); el.classList.toggle('dn', isN(v) && v < -0.004); };
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const empty = (el, m) => { el.replaceChildren(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = m; el.appendChild(p); };
  const trow = (tb) => { const t = tb.insertRow(); return (x, cls) => { const td = t.insertCell(); td.textContent = x; if (cls) td.className = cls; return td; }; };

  // stacked bars (positive and negative parts stack away from zero)
  function stack(el, data, keys, o) {
    el.replaceChildren(); if (!data.length) return;
    const W = el.clientWidth || 600, H = o.height || 230, m = { t: 10, r: 10, b: 24, l: 44 };
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H + 22).style('display', 'block');
    const lg = svg.append('g').attr('transform', 'translate(' + m.l + ',' + (H + 6) + ')'); let lx = 0;
    keys.forEach(([k, n, c]) => { const g = lg.append('g').attr('transform', 'translate(' + lx + ',0)'); g.append('rect').attr('width', 10).attr('height', 10).attr('fill', c); const t = g.append('text').attr('x', 14).attr('y', 9).attr('fill', '#9a9a9a').style('font-size', '10.5px').text(n); lx += 24 + t.node().getComputedTextLength(); });
    const pos = data.map((d) => d3.sum(keys, ([k]) => Math.max(0, d.v[k] || 0))), neg = data.map((d) => d3.sum(keys, ([k]) => Math.min(0, d.v[k] || 0)));
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(neg)), Math.max(0, d3.max(pos))]).nice().range([H - m.b, m.t]);
    const x = d3.scaleBand().domain(data.map((d) => d.x)).range([m.l, W - m.r]).padding(0.18);
    svg.append('g').attr('transform', 'translate(' + m.l + ',0)').call(d3.axisLeft(y).ticks(5).tickFormat((v) => (o.yFmt || N)(v))).call((g) => g.selectAll('text').attr('fill', '#9a9a9a')).call((g) => g.selectAll('line,path').attr('stroke', '#333'));
    const every = Math.ceil(data.length / 10);
    svg.append('g').attr('transform', 'translate(0,' + (H - m.b) + ')').call(d3.axisBottom(x).tickValues(data.filter((d, i) => i % every === 0).map((d) => d.x)).tickFormat(o.xFmt || ((v) => v))).call((g) => g.selectAll('text').attr('fill', '#9a9a9a').style('font-size', '10px')).call((g) => g.selectAll('line,path').attr('stroke', '#333'));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', '#666');
    const tip = (d) => (o.xFmt ? o.xFmt(d.x) : d.x) + '\n' + keys.map(([k, n]) => n + ': ' + (o.tipFmt || N)(d.v[k])).join('\n') + (o.total ? '\nToplam: ' + (o.tipFmt || N)(d3.sum(keys, ([k]) => d.v[k] || 0)) : '');
    data.forEach((d) => { let up = 0, dn = 0; keys.forEach(([k, n, c]) => { const v = d.v[k] || 0; if (!v) return; const a = v > 0 ? up : dn, b = a + v; if (v > 0) up = b; else dn = b;
      svg.append('rect').attr('x', x(d.x)).attr('width', x.bandwidth()).attr('y', y(Math.max(a, b))).attr('height', Math.max(1, Math.abs(y(a) - y(b)))).attr('fill', c).append('title').text(tip(d)); });
      if (o.total) { const t = d3.sum(keys, ([k]) => d.v[k] || 0); svg.append('circle').attr('cx', x(d.x) + x.bandwidth() / 2).attr('cy', y(t)).attr('r', 2.6).attr('fill', '#fff').append('title').text(tip(d)); } });
  }
  const mlab = (iso) => { const M = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']; return M[+iso.slice(5, 7) - 1] + ' ' + iso.slice(2, 4); };
  const dlab = (iso) => iso.slice(8, 10) + '.' + iso.slice(5, 7);

  // ---------- REZV ----------
  dash.calc('rz_w', { inputs: ['cb_bs', 'usd_w', 'res_liq', 'fx_ops'], title: 'rz_w', fn: (bs, uw, rl, ops) => {
    const U = new Map(A(uw).map((r) => [r.tarih, r.DK_USD_A_YTL]));
    const K = byT(A(rl).filter((r) => isN(r.DOVVARNC_K14)));
    const O = A(ops).slice();
    let prev = null;
    return byT(A(bs).filter((r) => isN(r.AB_A02) && isN(r.AB_A10))).map((r) => {
      const u = U.get(r.tarih); if (!isN(u)) return null;
      const f = (v) => isN(v) ? v / u / 1e6 : null; // TL thousand → $ bn
      const o = { date: r.tarih, assets: f(r.AB_A02), fxl: f(r.AB_A10), ext: f(r.AB_A11), kamu: f(r.AB_A13), banks: f(r.AB_A14), usd: u };
      o.other = o.fxl - (o.ext || 0) - (o.kamu || 0) - (o.banks || 0);
      o.net = o.assets - o.fxl;
      const k = K.filter((x) => x.tarih <= r.tarih).pop(); o.swapfwd = k ? k.DOVVARNC_K14 / 1000 : null; o.swapMonth = k ? k.tarih : null;
      o.exswap = isN(o.swapfwd) ? o.net + o.swapfwd : null;
      const sw = O.filter((x) => x.date <= r.tarih).pop(); o.cbswap = sw ? sw.swap_buy : null;
      if (prev) { o.d_net = o.net - prev.net; o.c_assets = o.assets - prev.assets; o.c_ext = -(o.ext - prev.ext); o.c_banks = -(o.banks - prev.banks); o.c_kamu = -(o.kamu - prev.kamu); o.c_other = -(o.other - prev.other); }
      prev = o; return o;
    }).filter(Boolean);
  } });
  const RZ = () => rows('rz_w'), RZL = () => { const r = RZ(); return r[r.length - 1]; };
  const COMP = [['c_assets', 'Dış varlıklar (brüt)', '#3cc8f0'], ['c_banks', 'Bankaların döviz mevduatı (ZK)', '#ffa028'], ['c_kamu', 'Hazine/kamu döviz mevduatı', '#c86bff'], ['c_ext', 'Dış yükümlülükler', '#ff6b9a'], ['c_other', 'Diğer döviz yükümlülükleri', '#8a8a8a']];
  const sumN = (k, n) => d3.sum(RZ().slice(-n), (x) => x[k] || 0);
  kv('rz-k-gross', () => { const x = RZL(); return x && { text: '$' + N(x.assets, 1) + 'mr' }; });
  kv('rz-k-gross-c', () => { const x = RZL(); return x && { text: 'brüt (TCMB dış varlıkları) · haftalık ' + SG(x.c_assets, 1), tone: x.c_assets }; });
  kv('rz-k-net', () => { const x = RZL(); return x && { text: '$' + N(x.net, 1) + 'mr' }; });
  kv('rz-k-net-c', () => { const x = RZL(); return x && { text: 'net rezerv · haftalık ' + SG(x.d_net, 1) + ' · 4H ' + SG(sumN('d_net', 4), 1), tone: x.d_net }; });
  kv('rz-k-ex', () => { const x = RZL(); return x && isN(x.exswap) && { text: SG(x.exswap, 1) + ' mr $', tone: x.exswap }; });
  kv('rz-k-ex-c', () => { const x = RZL(); return x && { text: 'swap hariç net · swap/forward kısa poz. $' + N(Math.abs(x.swapfwd || 0), 1) + 'mr (' + (x.swapMonth ? mlab(x.swapMonth) : '—') + ')' }; });
  kv('rz-k-peak', () => { const r = RZ().filter((x) => x.date >= RZL().date.slice(0, 4) + '-01-01'); if (!r.length) return null; const pk = d3.max(r, (x) => x.net); return { text: SG(RZL().net - pk, 1) + ' mr $', tone: RZL().net - pk }; });
  kv('rz-k-peak-c', () => { const r = RZ().filter((x) => x.date >= RZL().date.slice(0, 4) + '-01-01'); if (!r.length) return null; const p = r.reduce((a, b) => (b.net > a.net ? b : a)); return { text: 'net rezervde yıl içi zirveden (' + dlab(p.date) + ', $' + N(p.net, 1) + 'mr)' }; });
  kv('rz-k-src', () => { const x = RZL(); if (!x || !isN(x.d_net)) return null; const c = COMP.map(([k, n]) => [n, x[k]]).sort((a, b) => a[1] - b[1])[0]; return { text: c[1] < 0 ? c[0].split(' (')[0] : 'artış', tone: c[1] }; });
  kv('rz-k-src-c', () => { const x = RZL(); if (!x) return null; const c = COMP.map(([k, n]) => [n, x[k]]).sort((a, b) => a[1] - b[1])[0]; return { text: 'son haftada net rezervi en çok düşüren kalem · ' + SG(c[1], 1) + ' mr $' }; });

  dash.draw('rz-lines', (el) => { const r = RZ(); if (!r.length) return empty(el, 'Analitik bilanço verisi yok (data/cb_bs.txt).');
    const s = (k, n, c, w, ds) => ({ name: n, color: c, width: w, dash: ds, values: r.filter((x) => isN(x[k])).map((x) => ({ x: D(x.date), y: x[k] })) });
    TT.chart(el, [s('assets', 'Brüt (dış varlıklar)', '#3cc8f0', 2), s('net', 'Net rezerv', '#ffd23c', 2.6), s('exswap', 'Swap hariç net', '#ff4545', 2.2, true)], { height: 250, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + 'mr', refs: [{ y: 0, label: '0' }] }); });
  dash.draw('rz-src', (el) => { const r = RZ().filter((x) => isN(x.d_net)).slice(-26); if (!r.length) return empty(el, 'Veri yok.');
    stack(el, r.map((x) => ({ x: x.date, v: Object.fromEntries(COMP.map(([k]) => [k, x[k]])) })), COMP, { height: 240, xFmt: dlab, yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 2, ' mr $'), total: true }); });
  dash.draw('rz-src-last', (el) => { const x = RZL(); if (!x || !isN(x.d_net)) return empty(el, 'Veri yok.');
    const rowsH = COMP.map(([k, n, c]) => ({ label: n, v: x[k], color: c })).concat([{ label: 'NET DEĞİŞİM', v: x.d_net, hl: true }]);
    TT.hbars(el, rowsH, { lw: 200, rh: 22, fmt: (v) => SG(v, 2, ' mr $') }); });
  dash.draw('rz-src-4w', (el) => { const r = RZ().slice(-4); if (r.length < 4) return empty(el, 'Veri yok.');
    TT.hbars(el, COMP.map(([k, n, c]) => ({ label: n, v: d3.sum(r, (x) => x[k] || 0), color: c })).concat([{ label: 'NET DEĞİŞİM (4H)', v: d3.sum(r, (x) => x.d_net || 0), hl: true }]), { lw: 200, rh: 22, fmt: (v) => SG(v, 2, ' mr $') }); });
  dash.draw('rz-liab', (el) => { const r = RZ(); if (!r.length) return empty(el, 'Veri yok.');
    const s = (k, n, c, w) => ({ name: n, color: c, width: w, values: r.filter((x) => isN(x[k])).map((x) => ({ x: D(x.date), y: x[k] })) });
    TT.chart(el, [s('fxl', 'Toplam döviz yükümlülükleri', '#e8e8e8', 2.2), s('banks', 'Bankaların döviz mevduatı (ZK)', '#ffa028', 1.8), s('ext', 'Dış yükümlülükler', '#ff6b9a', 1.6), s('kamu', 'Hazine/kamu döviz mevduatı', '#c86bff', 1.6)], { height: 230, yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + 'mr' }); });
  dash.calc('rz_mix', { inputs: ['res_liq'], title: 'rz_mix', fn: (rl) => byT(A(rl).filter((r) => isN(r.REZVARPD_K1))).map((r) => {
    const g = (r.REZVARPD_K10 || 0) / 1000, se = (r.REZVARPD_K3 || 0) / 1000, ca = (r.REZVARPD_K4 || 0) / 1000, imf = (r.REZVARPD_K8 || 0) / 1000, tot = r.REZVARPD_K1 / 1000;
    return { date: r.tarih, total: tot, gold: g, sec: se, cash: ca, imf, other: Math.max(0, tot - g - se - ca - imf), swapfwd: isN(r.DOVVARNC_K14) ? r.DOVVARNC_K14 / 1000 : null, goldShare: tot ? g / tot * 100 : null };
  }) });
  const MIX = [['gold', 'Altın', '#ffd23c'], ['sec', 'Menkul kıymetler', '#3cc8f0'], ['cash', 'Nakit ve mevduat', '#2ee66b'], ['imf', 'IMF/SDR', '#c86bff'], ['other', 'Diğer', '#8a8a8a']];
  dash.draw('rz-mix', (el) => { const r = rows('rz_mix').slice(-24); if (!r.length) return empty(el, 'Rezerv likiditesi tablosu yok (data/res_liq.txt).');
    stack(el, r.map((x) => ({ x: x.date, v: Object.fromEntries(MIX.map(([k]) => [k, x[k]])) })), MIX, { height: 240, xFmt: mlab, yFmt: (v) => N(v, 0), tipFmt: (v) => '$' + N(v, 1) + 'mr', total: true }); });
  kv('rz-k-gold', () => { const r = rows('rz_mix'); const x = r[r.length - 1]; return x && { text: '%' + N(x.goldShare, 0) }; });
  kv('rz-k-gold-c', () => { const r = rows('rz_mix'); const x = r[r.length - 1]; return x && { text: 'altının resmi rezervlerdeki payı · $' + N(x.gold, 1) + 'mr / $' + N(x.total, 1) + 'mr (' + mlab(x.date) + ')' }; });
  dash.draw('rz-swap', (el) => { const r = rows('rz_mix').filter((x) => isN(x.swapfwd)).slice(-36); if (!r.length) return empty(el, 'Veri yok.');
    TT.bars(el, r.map((x) => ({ x: D(x.date), y: x.swapfwd })), { label: 'Swap + forward net kısa pozisyon, mr $ (negatif = TCMB vadede döviz verecek)', signColor: true, height: 170, yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 1, ' mr $') }); });
  dash.draw('rz-tbl', (tb) => { tb.replaceChildren();
    RZ().slice().reverse().slice(0, 12).forEach((x) => { const c = trow(tb); c(dlab(x.date) + '.' + x.date.slice(0, 4), 'hi'); c(N(x.assets, 1), 'r'); c(N(x.fxl, 1), 'r'); c(N(x.net, 1), 'r yl'); c(isN(x.exswap) ? SG(x.exswap, 1) : '—', 'r');
      tone(c(SG(x.d_net, 2), 'r'), x.d_net); COMP.forEach(([k]) => tone(c(SG(x[k], 2), 'r mu'), x[k])); }); });

  // ---------- LIKT ----------
  // the file holds weekly rows (dated by the week's Friday, with YEARWEEK) and, for recent weeks, daily rows: use the daily
  // rows where they exist so a week is not counted twice and the latest point is the latest business day
  dash.calc('lq_w', { inputs: ['liq_w'], title: 'lq_w', fn: (r) => {
    const all = byT(A(r).filter((x) => isN(x.APIFON3))); const daily = all.filter((x) => !x.YEARWEEK);
    const d0 = daily.length ? Date.parse(daily[0].tarih) - 6 * 864e5 : Infinity;
    return all.filter((x) => !x.YEARWEEK || Date.parse(x.tarih) < d0).map((x) => ({ date: x.tarih, fund: x.APIFON1_TOP / 1000, absorb: x.APIFON2_TOP / 1000, net: x.APIFON3 / 1000 }));
  } });
  const LQ = () => rows('lq_w'), LQL = () => { const r = LQ(); return r[r.length - 1]; };
  kv('lq-k-net', () => { const x = LQL(); return x && { text: (x.net > 0 ? 'Açık ' : 'Fazla ') + N(Math.abs(x.net), 0) + ' mr TL', tone: -x.net }; });
  kv('lq-k-net-c', () => { const x = LQL(); return x && { text: (x.net > 0 ? 'LİKİDİTE AÇIĞI · TCMB net fonluyor' : 'LİKİDİTE FAZLASI · TCMB net likidite çekiyor') + ' · ' + dlab(x.date) }; });
  // by calendar, not by row count: recent weeks are daily rows, older ones weekly
  const since = (days) => { const r = LQ(); if (!r.length) return []; const t = Date.parse(r[r.length - 1].date) - days * 864e5; return r.filter((x) => Date.parse(x.date) > t); };
  const at = (days) => { const r = LQ(); if (!r.length) return null; const t = Date.parse(r[r.length - 1].date) - days * 864e5; return r.slice().reverse().find((x) => Date.parse(x.date) <= t) || null; };
  kv('lq-k-4w', () => { const r = since(28); if (!r.length) return null; const m = d3.mean(r, (x) => x.net); return { text: (m > 0 ? 'Açık ' : 'Fazla ') + N(Math.abs(m), 0) + ' mr TL', tone: -m }; });
  kv('lq-k-4w-c', () => { const x = at(91); return x && { text: '4 haftalık ortalama · 3 ay önce ' + (x.net > 0 ? 'açık ' : 'fazla ') + N(Math.abs(x.net), 0) + ' mr TL' }; });
  kv('lq-k-fund', () => { const x = LQL(); return x && { text: N(x.fund, 0) + ' / ' + N(x.absorb, 0) }; });
  kv('lq-k-fund-c', () => ({ text: 'TCMB fonlaması / çekilen likidite, mr TL' }));
  const MM = () => byT(rows('mm_daily').filter((x) => isN(x.PPIBSM) || isN(x.PPIGBTL)));
  kv('lq-k-free', () => { const r = MM().filter((x) => isN(x.PPIBSM)); const x = r[r.length - 1]; return x && { text: N(x.PPIBSM / 1e6, 2) + ' trn TL' }; });
  kv('lq-k-free-c', () => { const r = MM().filter((x) => isN(x.PPIGBTL)); const x = r[r.length - 1]; return x && { text: 'bankaların serbest mevduatı · gün başı toplam likidite ' + N(x.PPIGBTL / 1e6, 2) + ' trn (' + dlab(x.tarih) + ')' }; });
  dash.draw('lq-net', (el) => { const r = LQ(); if (!r.length) return empty(el, 'Likidite verisi yok (data/liq_w.txt).');
    // the series turns from weekly to daily: average per week so every bar has the same width
    // weeks Monday–Sunday in UTC (the chart formats dates in UTC); each bar is dated by the week's latest observation
    const wk = new Map(); r.forEach((x) => { const d = D(x.date); if (!d) return; const k = Math.floor((+d / 864e5 + 3) / 7); const o = wk.get(k) || { s: 0, n: 0, last: d }; o.s += x.net; o.n += 1; if (+d > +o.last) o.last = d; wk.set(k, o); });
    TT.bars(el, [...wk.entries()].sort((p, q) => p[0] - q[0]).map(([, o]) => ({ x: o.last, y: o.s / o.n })), { label: 'Net market liquidity, bn TRY, weekly average · up = deficit (CBRT funds), down = surplus', signColor: true, signInvert: true, height: 150, yFmt: (v) => N(v, 0), tipFmt: (v) => (v >= 0 ? 'deficit ' : 'surplus ') + N(Math.abs(v), 0) + ' bn TRY' }); });
  dash.draw('lq-ops', (el) => { const r = LQ(); if (!r.length) return empty(el, 'Veri yok.');
    TT.chart(el, [{ name: 'CBRT funding (repo + O/N window), bn TRY', color: '#ff6b6b', width: 2, values: r.map((x) => ({ x: D(x.date), y: x.fund })) }, { name: 'Absorbed (deposits + liquidity bills), bn TRY', color: '#2ee66b', width: 2, values: r.map((x) => ({ x: D(x.date), y: x.absorb })) }], { height: 190, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TRY' }); });
  dash.draw('lq-mm', (el) => { const r = MM(); if (!r.length) return empty(el, 'Veri yok.');
    const s = (k, n, c) => ({ name: n, color: c, width: 2, values: r.filter((x) => isN(x[k])).map((x) => ({ x: D(x.tarih), y: x[k] / 1e6 })) });
    TT.chart(el, [s('PPIBSM', 'Bankaların serbest mevduatı', '#3cc8f0'), s('PPIGBTL', 'Gün başı toplam likidite', '#ffd23c')], { height: 200, yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' trn TL' }); });
  dash.draw('lq-bddk', (tb) => { tb.replaceChildren(); const r = rows('bddk_liq');
    if (!r.length) { const c = trow(tb); c('BDDK/FİR verisi yok (data/bddk_liq.txt).', 'mu').colSpan = 5; return; }
    r.forEach((x) => { const c = trow(tb); c(x.metric, 'hi'); const v = c(isN(x.value) ? '%' + N(x.value, 1) : String(x.value), 'r yl'); c(isN(x.limit) ? '%' + N(x.limit, 0) : '—', 'r mu');
      if (isN(x.value) && isN(x.limit)) v.classList.add(x.value >= x.limit ? 'up' : 'dn'); c(x.period, 'mu'); const s = c('', 'mu'); const a = document.createElement('a'); a.textContent = x.source + ' ↗'; if (/^https?:/.test(x.url || '')) { a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; } s.appendChild(a); }); });

  // ---------- SHIPPING › KARA ----------
  dash.calc('ky', { inputs: ['karayolu'], title: 'ky', fn: (r) => { r = byT(A(r).filter((x) => x.tarih));
    const o = r.map((x) => ({ date: x.tarih, road: x.HUFE_GK18200, sea: x.HUFE_GK18202, store: x.HUFE_GK18204, car: x.UR_S08, truck: x.UR_S10, van: x.UR_S11, bus: x.UR_S14 }));
    o.forEach((x, i) => { const y = o.find((z) => z.date === (+x.date.slice(0, 4) - 1) + x.date.slice(4)); ['road', 'sea', 'store'].forEach((k) => { x[k + '_y'] = y && isN(x[k]) && isN(y[k]) ? (x[k] / y[k] - 1) * 100 : null; });
      x.comm = (x.truck || 0) + (x.van || 0) + (x.bus || 0); x.all = x.comm + (x.car || 0);
      if (i >= 11) { const w = o.slice(i - 11, i + 1); x.comm12 = d3.sum(w, (z) => z.comm); x.all12 = d3.sum(w, (z) => z.all); }
      if (i >= 23 && isN(x.comm12)) { const p = o[i - 12]; x.comm12_y = p && p.comm12 ? (x.comm12 / p.comm12 - 1) * 100 : null; } });
    return o; } });
  const KY = () => rows('ky');
  const lastWith = (k) => KY().filter((x) => isN(x[k])).pop();
  kv('ky-k-road', () => { const x = lastWith('road_y'); return x && { text: PC(x.road_y) }; });
  kv('ky-k-road-c', () => { const x = lastWith('road_y'); return x && { text: 'karayolu yük taşıma fiyatları, yıllık (HÜFE H494) · ' + mlab(x.date) }; });
  kv('ky-k-gap', () => { const x = lastWith('road_y'); return x && isN(x.sea_y) && { text: SG(x.road_y - x.sea_y, 1, ' puan'), tone: x.road_y - x.sea_y }; });
  kv('ky-k-gap-c', () => { const x = lastWith('road_y'); return x && { text: 'karayolu − deniz yolu fiyat artışı · deniz ' + PC(x.sea_y) }; });
  kv('ky-k-comm', () => { const x = lastWith('comm'); return x && { text: N(x.comm, 0) + ' adet' }; });
  kv('ky-k-comm-c', () => { const x = lastWith('comm'); return x && { text: 'ticari araç üretimi (kamyon+kamyonet+otobüs) · ' + mlab(x.date) }; });
  kv('ky-k-12', () => { const x = lastWith('comm12_y'); return x && { text: PC(x.comm12_y), tone: x.comm12_y }; });
  kv('ky-k-12-c', () => { const x = lastWith('comm12'); return x && { text: 'ticari araç üretimi 12A toplam yıllık · ' + N(x.comm12, 0) + ' adet' }; });
  dash.draw('ky-ppi', (el) => { const r = KY().filter((x) => isN(x.road_y)); if (!r.length) return empty(el, 'Karayolu verisi yok (data/karayolu.txt).');
    const s = (k, n, c, w) => ({ name: n, color: c, width: w, values: r.filter((x) => isN(x[k])).map((x) => ({ x: D(x.date), y: x[k] })) });
    TT.chart(el, [s('road_y', 'Karayolu yük taşımacılığı', '#ffa028', 2.6), s('sea_y', 'Deniz ve kıyı taşımacılığı', '#3cc8f0', 1.8), s('store_y', 'Depolama ve destek hizmetleri', '#c86bff', 1.6)], { height: 230, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => PC(v), refs: [{ y: 0, label: '0' }] }); });
  const VK = [['truck', 'Kamyon', '#ff6b6b'], ['van', 'Kamyonet', '#ffa028'], ['bus', 'Otobüs', '#c86bff'], ['car', 'Binek', '#3cc8f0']];
  dash.draw('ky-prod', (el) => { const r = KY().filter((x) => isN(x.car)).slice(-24); if (!r.length) return empty(el, 'Veri yok.');
    stack(el, r.map((x) => ({ x: x.date, v: Object.fromEntries(VK.map(([k]) => [k, (x[k] || 0) / 1000])) })), VK, { height: 230, xFmt: mlab, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bin', total: true }); });
  dash.draw('ky-comm12', (el) => { const r = KY().filter((x) => isN(x.comm12)); if (!r.length) return empty(el, 'Veri yok.');
    TT.chart(el, [{ name: 'Ticari araç üretimi, 12A toplam (bin)', color: '#ffa028', width: 2.4, values: r.map((x) => ({ x: D(x.date), y: x.comm12 / 1000 })) }, { name: 'Tüm araçlar, 12A toplam (bin)', color: '#e8e8e8', width: 1.4, dash: true, values: r.map((x) => ({ x: D(x.date), y: x.all12 / 1000 })) }], { height: 200, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bin adet' }); });
})();
