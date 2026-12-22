// PRIVATE › TRPM: Türkiye residential rental yield (CBRT valuation rents ÷ unit prices), commercial property index,
// and a housing-investment scorecard against mortgage and deposit rates. Data: data/pm_rent.txt (EVDS, quarterly),
// cr_r (weekly loan/deposit rates), pm_hs (monthly KFE), inflation.
(function () {
  const P = window.TTparse;
  dash.loader('pm_rent', { description: '', fn: P.md() });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? N(v, d == null ? 1 : d).replace('-', '−') + '%' : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const qd = (t) => { const m = /(\d{4})-Q(\d)/.exec(String(t)); return m ? Date.UTC(+m[1], (+m[2]) * 3 - 2, 15) : null; };
  const qlab = (t) => String(t).replace(/-01$/, '').replace('-Q', ' Q');
  const CITIES = [['Türkiye', 'BK_TR', 'BIRIMFIYAT_TR', '#ffd23c'], ['İstanbul', 'BK_ISTANBUL', 'BIRIMFIYAT_IST', '#ff6b6b'], ['Ankara', 'BK_ANKARA', 'BIRIMFIYAT_ANK', '#4fc3f7'], ['İzmir', 'BK_IZMIR', 'BIRIMFIYAT_IZM', '#2ee66b']];

  dash.calc('pm_kira', { inputs: ['pm_rent', 'inflation'], title: 'pm_kira', fn: (r, inf) => {
    const s = (r || []).filter((x) => /\d{4}-Q\d/.test(x.tarih)).sort((a, b) => (a.tarih < b.tarih ? -1 : 1));
    const cpi = (inf || []).filter((x) => isN(x.rate)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const cpiAt = (t) => { const d = new Date(qd(t) + 60 * 864e5).toISOString().slice(0, 10); let v = null; for (const c of cpi) { if (c.date <= d) v = c.rate; else break; } return v; };
    return s.map((x, i) => { const y = i >= 4 ? s[i - 4] : null; const o = { q: x.tarih, cpi: cpiAt(x.tarih) };
      CITIES.forEach(([n, rk, pk]) => { o['y_' + rk] = isN(x[rk]) && isN(x[pk]) && x[pk] ? x[rk] * 12 / x[pk] * 100 : null; });
      o.rent_yoy = y && isN(x.BK_TR) && isN(y.BK_TR) ? (x.BK_TR / y.BK_TR - 1) * 100 : null;
      o.price_yoy = y && isN(x.BIRIMFIYAT_TR) && isN(y.BIRIMFIYAT_TR) ? (x.BIRIMFIYAT_TR / y.BIRIMFIYAT_TR - 1) * 100 : null;
      o.cre_yoy = y && isN(x.TGFE_TR) && isN(y.TGFE_TR) ? (x.TGFE_TR / y.TGFE_TR - 1) * 100 : null;
      o.real_price = isN(o.price_yoy) && isN(o.cpi) ? ((1 + o.price_yoy / 100) / (1 + o.cpi / 100) - 1) * 100 : null;
      o.real_rent = isN(o.rent_yoy) && isN(o.cpi) ? ((1 + o.rent_yoy / 100) / (1 + o.cpi / 100) - 1) * 100 : null;
      o.real_cre = isN(o.cre_yoy) && isN(o.cpi) ? ((1 + o.cre_yoy / 100) / (1 + o.cpi / 100) - 1) * 100 : null;
      o.rent_m2 = x.BK_TR; o.price_m2 = x.BIRIMFIYAT_TR; return o; });
  } });
  const last = () => rows('pm_kira').filter((x) => isN(x.y_BK_TR)).pop();
  const rate = () => rows('cr_r').filter((x) => isN(x.house)).pop();
  // monthly payment on a 1,000,000 TL loan over n months at annual (compounded) rate a
  const pay = (a, n) => { const m = Math.pow(1 + a / 100, 1 / 12) - 1; return 1e6 * m / (1 - Math.pow(1 + m, -n)); };
  const kv = (n, f) => dash.draw(n, (el) => { const v = f(); el.textContent = v == null ? '—' : v; });
  kv('kr-k-y', () => { const x = last(); return x ? PC(x.y_BK_TR, 2) : null; });
  kv('kr-k-y-c', () => { const x = last(); return x ? 'gross rental yield · ' + qlab(x.q) + ' · rent ' + N(x.rent_m2, 0) + ' TRY/m², price ' + N(x.price_m2, 0) + ' TRY/m²' : null; });
  kv('kr-k-pr', () => { const x = last(); return x ? N(100 / x.y_BK_TR, 1) + ' years' : null; });
  kv('kr-k-pr-c', () => { const x = last(); return x ? 'price/rent: years of rent to pay for the home · İstanbul ' + N(100 / x.y_BK_ISTANBUL, 1) + ' years' : null; });
  kv('kr-k-m', () => { const r = rate(); return r ? PC(r.house, 2) : null; });
  kv('kr-k-m-c', () => { const r = rate(); return r ? 'mortgage rate · TRY 1 mn over 120 months: ' + N(pay(r.house, 120), 0) + ' TRY a month' : null; });
  kv('kr-k-g', () => { const x = rows('pm_kira').filter((z) => isN(z.real_price)).pop(); return x ? PC(x.real_price, 1) : null; });
  kv('kr-k-g-c', () => { const x = rows('pm_kira').filter((z) => isN(z.real_price)).pop(); return x ? 'real price per m² (y/y, CPI-deflated) · real rent ' + PC(x.real_rent, 1) : null; });

  dash.draw('kr-yield', (el) => {
    const r = rows('pm_kira');
    TT.chart(el, CITIES.map(([n, rk, , c]) => ({ name: n, color: c, width: n === 'Türkiye' ? 2.4 : 1.5, dots: n === 'Türkiye', values: r.filter((x) => isN(x['y_' + rk])).map((x) => ({ x: qd(x.q), y: x['y_' + rk] })) })).filter((s) => s.values.length),
      { height: 250, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%', empty: 'Veri bekleniyor (data/pm_rent.txt, EVDS).' });
  });
  dash.draw('kr-real', (el) => {
    const r = rows('pm_kira');
    const S = [['House price per m², real', 'real_price', '#ffd23c', 2.2], ['Rent, real', 'real_rent', '#ff6b6b', 1.8], ['Commercial property (TGFE), real', 'real_cre', '#4fc3f7', 1.6]];
    TT.chart(el, S.map(([n, k, c, w]) => ({ name: n, color: c, width: w, values: r.filter((x) => isN(x[k])).map((x) => ({ x: qd(x.q), y: x[k] })) })).filter((s) => s.values.length),
      { height: 250, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '0' }], empty: 'Veri bekleniyor.' });
  });
  dash.draw('kr-tbl', (tb) => {
    tb.replaceChildren(); const x = last(), r = rate(), z = rows('pm_kira').filter((q) => isN(q.price_yoy)).pop();
    if (!x) { const td = tb.insertRow().insertCell(); td.colSpan = 3; td.className = 'mu'; td.textContent = 'Veri bekleniyor.'; return; }
    const line = (a, b, note, tone) => { const tr = tb.insertRow(); const p = tr.insertCell(); p.textContent = a; p.className = 'hi'; const q = tr.insertCell(); q.textContent = b; q.className = 'r' + (tone > 0 ? ' up' : tone < 0 ? ' dn' : ''); const s = tr.insertCell(); s.textContent = note || ''; s.className = 'mu'; };
    line('Gross rental yield (Türkiye)', PC(x.y_BK_TR, 2), qlab(x.q) + ' · annual rent ÷ price per m²');
    CITIES.slice(1).forEach(([n, rk]) => { if (isN(x['y_' + rk])) line('· ' + n, PC(x['y_' + rk], 2), ''); });
    if (z) { line('Price per m², y/y', PC(z.price_yoy, 1), 'real ' + PC(z.real_price, 1), z.real_price); line('Rent, y/y', PC(z.rent_yoy, 1), 'real ' + PC(z.real_rent, 1), z.real_rent);
      line('Total return (rent + price gain)', PC(x.y_BK_TR + z.price_yoy, 1), 'gross, before tax and costs'); }
    if (r) { line('Mortgage rate', PC(r.house, 2), 'new loans, weekly');
      line('TRY deposit rate', PC(r.dep, 2), 'the alternative return');
      line('Rental yield − deposit rate', isN(r.dep) ? N(x.y_BK_TR - r.dep, 1) + ' pp' : '—', 'rent alone cannot compete with deposits; the return depends on price gains', x.y_BK_TR - r.dep);
      line('Instalment on a TRY 1 mn loan (120 months)', N(pay(r.house, 120), 0) + ' TRY', 'monthly rent on a home of the same value ≈ ' + N(1e6 * x.y_BK_TR / 100 / 12, 0) + ' TRY'); }
  });
})();
