// MARKETS › MKT: the daily brief above the quote board. What moved in Türkiye, which markets moved more than they usually do,
// what was published and what is due, and the company news that matters. Everything is worked out in the page from files that
// other panels already use (watch, heat_bist, fi_hist, cds, calendars, kap_api); nothing is written by hand.
(function () {
  const P = window.TTparse;
  dash.loader('cds_hist', { description: '', fn: (a) => (typeof a.answer === 'string' ? a.answer : '').trim().split('\n').filter(Boolean).map((l) => l.split('\t')).map((c) => ({ date: c[0], country: c[1], bp: +c[2] })) });
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const sg = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const PC = (v) => sg(v) + N(Math.abs(v), Math.abs(v) >= 100 ? 0 : 2) + '%', BP = (v) => sg(v) + N(Math.abs(v), 0) + ' bp';
  const now = () => { const p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute; };
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const at = (d) => new Date(d + 'T12:00:00Z'), shift = (d, n) => new Date(at(d).getTime() + n * 864e5).toISOString().slice(0, 10);
  const dm = (d) => +d.slice(8, 10) + ' ' + MO[+d.slice(5, 7) - 1];
  // "today", "Mon" within a week, else "18 Dec"
  const day = (d) => { const t = now().slice(0, 10); d = String(d).slice(0, 10); return d === t ? 'today' : d === shift(t, 1) ? 'tomorrow' : Math.abs(at(t) - at(d)) < 6.5 * 864e5 ? WD[at(d).getUTCDay()] : dm(d); };
  const LONG = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
  const tag = (d) => { const x = day(d); return x === 'today' ? '' : x; };
  const W = (lab) => rows('watch').find((r) => r.label === lab && isN(r.last));
  const go = (el, to) => { if (to) { el.classList.add('mk-go'); el.setAttribute('data-gofn', to); } return el; };
  const span = (t, c) => { const s = document.createElement('span'); s.textContent = t; if (c) s.className = c; return s; };
  const col = (v, inv) => !isN(v) || Math.abs(v) < 0.005 ? '' : (inv ? -v : v) > 0 ? 'up' : 'dn';
  const line = (el, head, parts, to, tag) => { const d = document.createElement('div'); d.className = 'br-l'; const h = document.createElement('b'); h.textContent = head; const p = document.createElement('span'); p.append(...parts); d.append(h, p); if (tag) d.append(span(tag, 'br-t')); go(d, to); el.appendChild(d); return d; };
  const none = (el, t) => { const d = document.createElement('div'); d.className = 'mu br-n'; d.textContent = t; el.appendChild(d); };

  const curve = () => { const h = rows('fi_hist'), out = {}; ['2Y', '7Y'].forEach((t) => { const s = h.filter((r) => r.tenor === t && isN(r.yield)).sort((a, b) => a.date < b.date ? -1 : 1); const l = s[s.length - 1], q = s[s.length - 2]; if (l) out[t] = { v: l.yield, d: q ? (l.yield - q.yield) * 100 : null, sd: d3.deviation(s.slice(-62, -1).map((r, i, a) => i ? (r.yield - a[i - 1].yield) * 100 : null).filter(isN)), date: String(l.date).slice(0, 10) }; }); return out; };
  const breadth = () => { const r = rows('heat_bist').filter((x) => isN(x.chg1d)); return { r, up: r.filter((x) => x.chg1d > 0).length, dn: r.filter((x) => x.chg1d < 0).length }; };

  // one sentence. The Turkish yields come from a curve fitted to bond prices, which wobbles from day to day: a change is
  // called a move only when it is larger than 1.5 times the usual one
  dash.draw('br-head', (el) => {
    el.replaceChildren(); const S = [], xu = W('BIST 100'), fx = W('USD/TRY'), c = curve()['2Y'], sp = W('S&P 500'), b = breadth();
    const mv = (v, up, dn, flat, f) => Math.abs(v) < 0.1 ? flat : (v > 0 ? up : dn) + ' ' + f(Math.abs(v));
    const p1 = (v) => N(v, 1) + '%', on = (d) => { const x = day(d); return x === 'today' ? '' : ' on ' + (LONG[x] || x); };
    if (xu && isN(xu.d1)) S.push('Turkish stocks ' + (day(xu.asof) === 'today' ? mv(xu.d1, 'are up', 'are down', 'are flat', p1) : mv(xu.d1, 'rose', 'fell', 'were flat', p1)) + (b.r.length ? ' with ' + (xu.d1 < 0 ? b.dn + ' of ' + b.r.length + ' lower' : b.up + ' of ' + b.r.length + ' higher') : '') + on(xu.asof));
    if (fx && isN(fx.d1)) S.push('the lira ' + (day(fx.asof) === 'today' ? 'is ' : 'ended ' + (LONG[day(fx.asof)] || day(fx.asof)) + ' ') + (Math.abs(fx.d1) < 0.1 ? 'steady' : N(Math.abs(fx.d1), 1) + '% ' + (fx.d1 > 0 ? 'weaker' : 'stronger')) + ' at ' + N(fx.last, 2) + ' per dollar');
    if (c) S.push('the 2-year yield ' + (day(c.date) === 'today' ? 'is ' : 'was ') + (isN(c.d) && c.sd > 0 && Math.abs(c.d) > 1.5 * c.sd ? (c.d > 0 ? 'up ' : 'down ') + N(Math.abs(c.d), 0) + ' bp at ' : '') + N(c.v, 2) + '%' + on(c.date));
    let t = S.join(', '); if (t) t += '. ';
    if (sp && isN(sp.d1)) { const f = W('S&P 500 fut.'); t += 'The S&P 500 ' + mv(sp.d1, 'gained', 'lost', 'was flat', p1) + on(sp.asof) + (f && isN(f.d1) && day(sp.asof) !== 'today' ? '; its futures ' + mv(f.d1, 'are up', 'are down', 'are flat', p1) : '') + '.'; }
    el.textContent = t ? t[0].toUpperCase() + t.slice(1) : 'Market data not loaded yet.';
  });

  dash.draw('br-tr', (el) => {
    el.replaceChildren(); const b = breadth(), xu = W('BIST 100'), c = curve();
    if (xu && b.r.length) { const s = b.r.slice().sort((x, y) => y.chg1d - x.chg1d), z = s[s.length - 1], sy = (x) => String(x.symbol).replace('.IS', '');
      line(el, 'Stocks', [span(PC(xu.d1), col(xu.d1)), ' to ' + N(xu.last, 0) + ' · best ' + sy(s[0]) + ' ', span(PC(s[0].chg1d), col(s[0].chg1d)), ', worst ' + sy(z) + ' ', span(PC(z.chg1d), col(z.chg1d))], 'equity/BIST', tag(xu.asof)); }
    const u = W('USD/TRY'), e = W('EUR/TRY');
    if (u) line(el, 'Lira', ['USD/TRY ' + N(u.last, 2) + ' ', span(PC(u.d1), col(u.d1, 1)), ', week ', span(PC(u.w1), col(u.w1, 1))].concat(e ? [' · EUR/TRY ' + N(e.last, 2) + ' ', span(PC(e.d1), col(e.d1, 1))] : []), 'fx/FXC', tag(u.asof));
    if (c['2Y']) line(el, 'Bonds', ['2Y ' + N(c['2Y'].v, 2) + '% '].concat(isN(c['2Y'].d) ? [span(BP(c['2Y'].d), Math.abs(c['2Y'].d) > 1.5 * c['2Y'].sd ? col(c['2Y'].d, 1) : 'mu')] : [], c['7Y'] ? [' · 7Y ' + N(c['7Y'].v, 2) + '% ', span(isN(c['7Y'].d) ? BP(c['7Y'].d) : '', Math.abs(c['7Y'].d) > 1.5 * c['7Y'].sd ? col(c['7Y'].d, 1) : 'mu')] : []), 'fixed/GOVT', day(c['2Y'].date) === 'today' ? '' : day(c['2Y'].date)).title = 'Yields of a curve fitted to TRY bond prices. Usual daily change: 2Y ±' + N(c['2Y'].sd, 0) + ' bp' + (c['7Y'] ? ', 7Y ±' + N(c['7Y'].sd, 0) + ' bp' : '') + '; smaller moves are mostly noise of the fit';
    const tl = rows('rates').filter((r) => isN(r.tlref)).sort((x, y) => x.tarih < y.tarih ? -1 : 1), pol = (rows('mm_policy')[0] || {}).policy;
    if (tl.length) { const l = tl[tl.length - 1], q = tl[tl.length - 2], d = q ? (l.tlref - q.tlref) * 100 : null; line(el, 'Money', ['TLREF ' + N(l.tlref, 2) + '%' + (isN(d) ? Math.abs(d) < 1 ? ', unchanged' : ', ' + BP(d) : '') + (isN(pol) ? ' · policy rate ' + N(pol, 2) + '%' : '')], 'mm/BTMM', day(l.tarih) === 'today' ? '' : day(l.tarih)); }
    const h = rows('cds_hist').filter((r) => r.country === 'Turkey' && isN(r.bp)).sort((x, y) => x.date < y.date ? -1 : 1), k = h[h.length - 1];
    if (k) { const p = h[h.length - 2], near = p && at(k.date) - at(p.date) < 5 * 864e5; line(el, '5Y CDS', [N(k.bp, 0) + ' bp'].concat(near ? [' ', span(BP(k.bp - p.bp), col(k.bp - p.bp, 1)), ' from ' + day(p.date)] : []), 'credit/CRPR', day(k.date) === 'today' ? '' : day(k.date)); }
    const g = W('Gram gold, TRY'), o = W('Gold');
    if (g) line(el, 'Gold', ['gram ' + N(g.last, 0) + ' TRY ', span(PC(g.d1), col(g.d1))].concat(o ? [' · ounce $' + N(o.last, 0) + ' ', span(PC(o.d1), col(o.d1))] : []), 'cmdty/METL', tag(g.asof));
    if (!el.childElementCount) none(el, 'No data yet.');
  });

  // today's move ÷ the standard deviation of the daily moves of the last three months
  const GO = { tr: 'equity/BIST', us: 'equity/WEI', eu: 'equity/WEI', as: 'equity/WEI', rt: 'fixed/WB', fx: 'fx/WCRS', cm: 'cmdty/GLCO', vo: 'deriv/VOL', cr: 'cmdty/GLCO' };
  const SKIP = /fut\.|BIST 30|Gram gold|EUR\/TRY|Dow Jones|UST 5Y/; // near-copies of another row
  const odd = () => rows('watch').filter((r) => isN(r.d1) && !SKIP.test(r.label)).map((r) => {
    const sp = r.spark && Array.isArray(r.spark.v) ? r.spark : null; if (!sp || sp.v.length < 30) return null;
    let v = sp.v.filter(isN); if (sp.d && String(sp.d[sp.d.length - 1]) === String(r.asof)) v = v.slice(0, -1); // the day being judged is not part of its own yardstick
    const ch = []; for (let i = 1; i < v.length; i++) ch.push(r.kind === 'y' ? (v[i] - v[i - 1]) * 100 : (v[i] / v[i - 1] - 1) * 100);
    const sd = d3.deviation(ch); return sd > 0 ? { r, z: r.d1 / sd, sd } : null;
  }).filter((x) => x && at(now().slice(0, 10)) - at(String(x.r.asof).slice(0, 10)) < 4.5 * 864e5).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  dash.draw('br-odd', (el) => {
    el.replaceChildren(); const o = odd(), big = o.filter((x) => Math.abs(x.z) >= 1.2).slice(0, 5), show = big.length ? big : o.slice(0, 2);
    if (!big.length && o.length) none(el, 'Nothing is moving much more than usual. The largest:');
    show.forEach(({ r, z, sd }) => { const y = r.kind === 'y', inv = y || r.grp === 'vo' || r.label === 'USD/TRY'; const d = line(el, r.label, [span(y ? BP(r.d1) : PC(r.d1), col(r.d1, inv)), ' to ' + N(r.last, isN(r.dec) ? Math.min(+r.dec, 2) : 2) + (y ? '%' : '') + ' · ' + N(Math.abs(z), 1) + '× usual'], GO[r.grp], day(r.asof) === 'today' ? '' : day(r.asof)); d.title = 'Usual daily move, last three months: ' + (y ? N(sd, 1) + ' bp' : N(sd, 2) + '%'); });
    const st = breadth().r.filter((x) => isN(x.atrp) && x.atrp > 0).map((x) => ({ x, z: x.chg1d / x.atrp })).filter((q) => Math.abs(q.z) >= 1).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, 3);
    st.forEach(({ x, z }) => { const d = line(el, String(x.symbol).replace('.IS', ''), [span(PC(x.chg1d), col(x.chg1d)), ' · ' + N(Math.abs(z), 1) + '× its average range' + (isN(x.relvol) ? ', volume ' + N(x.relvol, 1) + '×' : '')], 'equity/BIST'); d.title = String(x.name) + ' · average daily range (ATR) ' + N(x.atrp, 1) + '% · volume against its 20-day average'; });
    if (!el.childElementCount) none(el, 'No data yet.');
  });

  // calendar names come in Turkish
  const EV = [['Çekirdek PCE Deflatör', 'Core PCE deflator'], ['PCE Deflatör', 'PCE deflator'], ['Dayanıklı Mal Siparişleri', 'Durable goods orders'], ['GSYH Büyüme Oranı', 'GDP growth'], ['Kişisel Gelir', 'Personal income'], ['Kişisel Harcamalar', 'Personal spending'], ['Döviz Rezervleri', 'FX reserves'], ['Turist Gelişleri', 'Tourist arrivals'],
    ['Ekonomik Güven Endeksi', 'Economic confidence'], ['Tüketici Güveni', 'Consumer confidence'], ['İş Dünyası Güveni', 'Business confidence'], ['Kapasite Kullanım Oranı', 'Capacity utilisation'], ['İşgücüne Katılım Oranı', 'Participation rate'], ['İşsizlik Oranı', 'Unemployment rate'], ['Dış Ticaret Dengesi', 'Trade balance'], ['İhracat', 'Exports'], ['İthalat', 'Imports'],
    ['Merkezi Yönetim Borcu', 'Central government debt'], ['Çekirdek Enflasyon Oranı', 'Core inflation'], ['Enflasyon Oranı', 'Inflation'], ['Faiz Kararı', 'Rate decision'], ['Tarım Dışı İstihdam', 'Non-farm payrolls'], ['ÜFE', 'Producer prices'], ['TÜFE', 'Consumer prices'], ['Perakende Satışlar', 'Retail sales'], ['Sanayi Üretimi', 'Industrial production'], ['Cari İşlemler Dengesi', 'Current account'], ['Cari Denge', 'Current account'], ['Bütçe Dengesi', 'Budget balance'], ['İmalat PMI', 'Manufacturing PMI'], ['Hizmet PMI', 'Services PMI'], ['Konut Satışları', 'Home sales']];
  const EVQ = [['(Aylık)', 'm/m'], ['(Yıllık)', 'y/y'], ['(Çeyreklik)', 'q/q'], ['(Final)', 'final'], ['(Öncü)', 'flash']];
  const ev = (s) => { s = String(s); const h = EV.find(([t]) => s.startsWith(t)); if (!h) return s; const rest = EVQ.filter(([t]) => s.includes(t)).map((x) => x[1]); return h[1] + (rest.length ? ' ' + rest.join(', ') : ''); };
  window.TTev = ev; // also used by the full calendar
  const val = (v) => { v = String(v == null ? '' : v).trim(); if (!v || v === 'nan') return ''; const p = v.includes('%'); return v.replace('%', '').replace(/\./g, '').replace(',', '.').replace('-', '−') + (p ? '%' : ''); };
  dash.draw('br-cal', (el) => {
    el.replaceChildren(); const t = now(), seen = new Set();
    const all = ['cal_this', 'cal_next', 'cal_global', 'cal_global_next'].flatMap(rows).filter((r) => { const k = r.time + r.country + r.event; if (!r.event || seen.has(k)) return false; seen.add(k); return true; }).map((r) => Object.assign({}, r, { t: String(r.time).slice(0, 16) })).sort((a, b) => a.t < b.t ? -1 : 1);
    const from = shift(t.slice(0, 10), at(t.slice(0, 10)).getUTCDay() === 1 ? -3 : -1);
    const out = all.filter((r) => r.t <= t && r.t.slice(0, 10) >= from && val(r.actual)).sort((a, b) => (b.importance === 'high') - (a.importance === 'high')).slice(0, 3);
    out.forEach((r) => line(el, r.country, [ev(r.event) + ' ', span(val(r.actual), 'hi'), val(r.previous) ? ' after ' + val(r.previous) : ''], 'eco/CAL', day(r.t)));
    const nx = all.filter((r) => r.t > t); const fd = nx.length ? nx[0].t.slice(0, 10) : '';
    if (nx.length && fd > shift(t.slice(0, 10), 1)) none(el, 'Nothing important is due today or tomorrow. Next:');
    nx.slice(0, 7 - out.length).forEach((r) => line(el, r.country, [ev(r.event), val(r.forecast) ? ' · forecast ' + val(r.forecast) : '', val(r.previous) ? ' · last ' + val(r.previous) : ''], 'eco/CAL', day(r.t) + ' ' + r.t.slice(11)));
    if (!el.childElementCount) none(el, 'No scheduled releases in the calendar.');
  });

  // company news: KAP subjects that change a company's value; [Turkish subject, tag, weight]
  const SUB = [['Faaliyetlerin Kısmen', 'Operations halted', 7], ['Birleşme', 'Merger', 6], ['Pay Alım Teklifi', 'Tender offer', 6], ['Finansal Rapor', 'Results', 6], ['Kar Payı', 'Dividend', 6], ['Sermaye Artırımı - Azaltımı', 'Capital change', 6], ['Geleceğe Dönük', 'Guidance', 6], ['Endeks Şirketlerinde', 'Index change', 6], ['Finansal Duran Varlık Edinimi', 'Stake purchase', 5], ['Finansal Duran Varlık Satışı', 'Stake sale', 5],
    ['Yeni İş İlişkisi', 'New contract', 5], ['İhale', 'Tender', 5], ['Pay İşlem Sırası', 'Trading halt', 5], ['Maddi Duran Varlık', 'Asset deal', 4], ['Haber ve Söylenti', 'Rumour reply', 4], ['Kredi Derecelendirmesi', 'Credit rating', 3], ['Özel Durum Açıklaması', 'Disclosure', 2]];
  dash.draw('br-kap', (el) => {
    el.replaceChildren(); const t = now(), big = new Set(rows('heat_bist').map((x) => String(x.symbol).replace('.IS', ''))), all = new Set([...big, ...rows('heat_bistx').map((x) => String(x.symbol).replace('.IS', ''))]);
    const wd = at(t.slice(0, 10)).getUTCDay(), from = shift(t.slice(0, 10), wd === 1 ? -3 : wd === 0 ? -2 : -1) + ' 18:00'; // since the last session's close
    const r = rows('kap_api').filter((x) => String(x.time) >= from); if (window.TTlazy && window.TTlazy.kap_api) { none(el, 'Loading…'); return; }
    const L1 = r.map((x) => { const code = String(x.code || '').split(',').map((s) => s.trim()).find((c) => all.has(c)); const s = SUB.find(([k]) => String(x.subject).startsWith(k)); return code && s ? { x, code, tag: s[1], w: s[2] + (big.has(code) ? 3 : 0) } : null; }).filter(Boolean).sort((a, b) => b.w - a.w || (a.x.time < b.x.time ? 1 : -1));
    const seen = new Set(), top = L1.filter((q) => { if (seen.has(q.code)) return false; seen.add(q.code); return true; }).slice(0, 6);
    top.forEach((q) => { const d = document.createElement('a'); d.className = 'br-l mk-go'; d.href = 'https://www.kap.org.tr/tr/Bildirim/' + q.x.index; d.target = '_blank'; d.rel = 'noopener'; const b = document.createElement('b'); b.textContent = q.code; const txt = String(q.x.summary || q.x.subject).replace(/([^\s])\?(?=[a-zçğıöşü])/g, '$1’'); const s = span(''); s.append(...(q.tag === 'Disclosure' ? [] : [span(q.tag + ' ', 'am')]), (txt.length > 90 ? txt.slice(0, 88) + '…' : txt)); d.append(b, s); d.title = q.x.company + ' · ' + q.x.time + ' · ' + txt; el.appendChild(d); });
    const bb = new Set(r.filter((x) => String(x.subject).startsWith('Payların Geri Alınması')).map((x) => String(x.code).split(',')[0])).size;
    if (!top.length) none(el, 'No major company news since the last close.');
    if (bb) line(el, 'Buybacks', [bb + (bb === 1 ? ' company' : ' companies') + ' reported share buybacks'], 'equity/KAP');
  });
})();
