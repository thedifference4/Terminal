// CREDIT › LOAN (BDDK monthly: NPL ratio by product and by economic sector) and CREDIT › LOAN real growth panel
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['cr_npl_type', 'cr_npl_sector'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? N(v, d == null ? 2 : d) + '%' : '—';
  const SG = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 2 : d) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const AY = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // BDDK column and sector names stay Turkish in the data; shown in English
  const EN = (k) => ({ 'Sektör toplamı': 'Sector total', 'Tüketici kredileri (toplam)': 'Consumer loans (total)', 'İhtiyaç': 'General-purpose', 'Bireysel kredi kartı': 'Personal credit cards', 'KOBİ': 'SME', 'Taksitli ticari': 'Instalment commercial', 'Taşıt': 'Auto', 'Kurumsal kredi kartı': 'Corporate credit cards', 'Konut': 'Housing',
    'Tarım': 'Agriculture', 'Madencilik': 'Mining', 'İmalat sanayi': 'Manufacturing', '· Gıda, içecek, tütün': '· Food, beverages, tobacco', '· Tekstil': '· Textiles', '· Rafineri, kok': '· Refining, coke', '· Kimya': '· Chemicals', '· Metal dışı mineraller': '· Non-metallic minerals', '· Ana metal': '· Basic metals', '· Makine ve teçhizat': '· Machinery and equipment', '· Elektrikli ve optik': '· Electrical and optical', '· Ulaşım araçları': '· Transport equipment',
    'Enerji (elektrik, gaz, su)': 'Energy (electricity, gas, water)', 'İnşaat': 'Construction', 'Toptan ve perakende ticaret': 'Wholesale and retail trade', 'Turizm': 'Tourism', 'Taşımacılık ve haberleşme': 'Transport and communication', 'Finansal aracılık': 'Financial intermediation', 'Emlak, kiralama': 'Real estate, renting', 'Kamu yönetimi': 'Public administration', 'Eğitim': 'Education', 'Sağlık': 'Health', 'Bireysel: konut': 'Retail: housing', 'Bireysel: otomobil': 'Retail: auto', 'Bireysel: diğer': 'Retail: other', 'Kredi kartları': 'Credit cards', 'TOPLAM': 'TOTAL' })[k] || k;
  const mlab = (m) => { const x = /(\d{4})-(\d{1,2})/.exec(String(m)); return x ? AY[+x[2]] + ' ' + x[1] : String(m); };
  const mdate = (m) => { const x = /(\d{4})-(\d{1,2})/.exec(String(m)); return x ? Date.UTC(+x[1], +x[2] - 1, 28) : null; };
  const SER = [['Sektör toplamı', '#e8e8e8', 2.4], ['Tüketici kredileri (toplam)', '#ffa028', 2], ['İhtiyaç', '#ff6b6b', 1.6], ['Bireysel kredi kartı', '#c792ea', 1.6],
    ['KOBİ', '#4fc3f7', 1.6], ['Taksitli ticari', '#2ee66b', 1.4], ['Taşıt', '#ffd23c', 1.2], ['Kurumsal kredi kartı', '#9be15d', 1.2], ['Konut', '#7fd4ff', 1.2]];
  const last = () => rows('cr_npl_type').slice(-1)[0], yago = () => { const r = rows('cr_npl_type'); return r.length > 12 ? r[r.length - 13] : null; };
  const kv = (n, f) => dash.draw(n, (el) => { const v = f(); el.textContent = v == null ? '—' : v; });
  const kp = (k) => { kv('npl-k-' + k[1], () => { const a = last(); return a ? PC(a[k[0]]) : null; });
    kv('npl-k-' + k[1] + '-c', () => { const a = last(), y = yago(); return a ? mlab(a.month) + (y ? ' · ' + SG(a[k[0]] - y[k[0]]) + ' pp in 12 months' : '') : null; }); };
  [['Sektör toplamı', 'tot'], ['Tüketici kredileri (toplam)', 'cons'], ['Bireysel kredi kartı', 'card'], ['İhtiyaç', 'gpl'], ['KOBİ', 'sme'], ['Taksitli ticari', 'inst']].forEach(kp);
  dash.draw('npl-type-chart', (el) => {
    const r = rows('cr_npl_type');
    TT.chart(el, SER.filter(([k]) => r.some((x) => isN(x[k]))).map(([k, c, w]) => ({ name: EN(k), color: c, width: w, values: r.filter((x) => isN(x[k])).map((x) => ({ x: mdate(x.month), y: x[k] })) })),
      { height: 280, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', empty: 'Waiting for data (scripts/credit_bddk.py).' });
  });
  dash.draw('npl-sec', (tb) => {
    tb.replaceChildren(); const r = rows('cr_npl_sector');
    if (!r.length) { const td = tb.insertRow().insertCell(); td.colSpan = 8; td.className = 'mu'; td.textContent = 'Waiting for data.'; return; }
    const mx = d3.max(r, (x) => x.npl_ratio) || 1;
    r.forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const nm = c(EN(x.sector), x.sector === 'TOPLAM' ? 'hi' : String(x.sector).startsWith('·') ? 'mu' : 'hi'); if (x.sector === 'TOPLAM') nm.style.fontWeight = 700;
      c(N(x.loans_bn, 0), 'r'); c(PC(x.share, 1), 'r mu'); c(N(x.npl_bn, 1), 'r mu');
      const rr = c(PC(x.npl_ratio), 'r'); if (isN(x.npl_ratio)) rr.classList.add(x.npl_ratio >= 4 ? 'dn' : x.npl_ratio <= 1.5 ? 'up' : 'yl');
      const ch = c(SG(x.npl_chg_12m) + ' p', 'r'); ch.classList.toggle('dn', x.npl_chg_12m > 0.25); ch.classList.toggle('up', x.npl_chg_12m < 0);
      c(isN(x.growth_12m) ? SG(x.growth_12m, 1) + '%' : '—', 'r mu');
      const b = tr.insertCell(); const bar = document.createElement('div'); bar.style.cssText = 'height:8px;background:' + (x.npl_ratio >= 4 ? '#ff4545' : x.npl_ratio >= 2.5 ? '#ffa028' : '#2ee66b') + ';width:' + Math.max(2, (x.npl_ratio || 0) / mx * 120) + 'px'; b.appendChild(bar); });
  });
  kv('npl-note', () => { const t = (window.TT_RAW && window.TT_RAW.cr_npl_sector) || ''; const m = /month:\s*(\S+)/.exec(t); return m ? 'Period: ' + mlab(m[1]) + ' · BDDK monthly bulletin, sector total (deposit + participation + development and investment banks)' : null; });

  // LOAN 4: real loan growth = (1 + nominal y/y) / (1 + CPI y/y) − 1, weekly, CPI of the latest print available that week
  dash.draw('loan-real', (el) => {
    const l = rows('cr_l'), inf = rows('inflation').filter((r) => isN(r.rate)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const cpiAt = (d) => { let v = null; for (const r of inf) { if (r.date <= d) v = r.rate; else break; } return v; };
    const S = [['total', 'Total loans', '#ffd23c'], ['comm', 'Commercial', '#c792ea'], ['cons', 'Consumer', '#ffa028'], ['card', 'Personal credit cards', '#ff6b6b']];
    const real = (k) => l.filter((r) => isN(r[k + '_52'])).map((r) => { const c = cpiAt(r.date); return isN(c) ? { x: TT.parseD(r.date), y: ((1 + r[k + '_52'] / 100) / (1 + c / 100) - 1) * 100 } : null; }).filter(Boolean);
    TT.chart(el, S.map(([k, n, c]) => ({ name: n, color: c, width: k === 'total' ? 2.4 : 1.5, values: real(k) })).filter((s) => s.values.length),
      { height: 240, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '0' }], empty: 'No data.' });
  });
})();
