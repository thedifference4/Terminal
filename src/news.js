// N · HABER tab: KAP disclosures (data/kap.txt) and general agenda: politics, economy, world, sport (data/gundem.txt, data/lig.txt).
// Headlines are short summaries in our own words with a link to the source; the scheduled update refreshes the files.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['kap', 'gundem'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const byDateDesc = (a) => a.slice().sort((x, y) => (String(y.date) > String(x.date) ? 1 : String(y.date) < String(x.date) ? -1 : 0));
  const MON = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const dt = (s) => { const d = new Date(String(s).slice(0, 10) + 'T00:00:00Z'); return isNaN(d) ? String(s) : d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + DAYS[d.getUTCDay()]; };
  const link = (text, url) => { const a = document.createElement('a'); a.textContent = text; if (/^https?:\/\//.test(String(url || ''))) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
  const N = (v, d) => v == null || !isFinite(v) ? '—' : d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] }).format(',.' + (d == null ? 2 : d) + 'f')(v);
  const kv = (name, fn) => dash.draw(name, (el) => { const r = fn(); el.textContent = r == null ? '—' : r; });

  // prices for tickers the page already has (BIST 30, main BIST quotes, real estate, clubs, gainers/losers)
  const priceMap = () => {
    const m = {};
    rows('heat_bist').forEach((r) => { if (r.symbol && typeof r.price === 'number') m[r.symbol] = { px: r.price, ch: typeof r.chg1d === 'number' ? r.chg1d : undefined }; }); // BIST 100 heatmap: price + 1-day change
    ['b30q1', 'b30q2', 'b30q3', 'bist_quotes', 'pmqt', 'kq'].forEach((id) => rows(id).forEach((r) => { if (r.symbol && typeof r.current_price === 'number') m[r.symbol] = Object.assign(m[r.symbol] || {}, { px: r.current_price }); }));
    ['gainers', 'losers'].forEach((id) => rows(id).forEach((r) => { if (r.symbol && typeof r.close === 'number') m[r.symbol] = Object.assign(m[r.symbol] || {}, { px: r.close, ch: r.change }); }));
    return m;
  };
  const TYPE_COL = { 'Yeni iş': '#2ee66b', Sermaye: '#ffa028', Temettü: '#3cc8f0', 'Geri alım': '#c86bff', Satış: '#ff6b9a', Yönetim: '#ff4545', Birleşme: '#ff6b9a', Finansman: '#3cc8f0', Yatırım: '#2ee66b', 'Halka arz': '#ffd23c', Finansal: '#e8e8e8', Derecelendirme: '#ffd23c', 'Özel durum': '#e8e8e8', 'Genel kurul': '#8a8aff' };
  const CAT_COL = { Politika: '#ff6b6b', Ekonomi: '#ffa028', Dünya: '#3cc8f0', Spor: '#2ee66b' };
  let kapFilter = '', kapType = '', catFilter = '';

  // KPIs
  kv('nw-k-kap', () => { const r = rows('kap'); return r.length ? String(r.length) : null; });
  kv('nw-k-kap-c', () => { const r = byDateDesc(rows('kap')); return r.length ? 'bildirim · ' + dt(r[r.length - 1].date) + ' – ' + dt(r[0].date) : null; });
  // most frequent specific type (generic "Özel durum" / "Diğer" say nothing)
  const topType = () => { const r = rows('kap').filter((x) => x.type && !['Diğer', 'Özel durum'].includes(x.type)); return r.length ? d3.rollups(r, (v) => v.length, (x) => x.type).sort((a, b) => b[1] - a[1])[0] : null; };
  kv('nw-k-type', () => { const t = topType(); return t ? t[0] : null; });
  kv('nw-k-type-c', () => { const t = topType(); return t ? t[1] + ' bildirim · özel durum ve diğer hariç' : null; });
  kv('nw-k-gnd', () => { const r = rows('gundem'); return r.length ? String(r.length) : null; });
  kv('nw-k-gnd-c', () => { const r = rows('gundem'); if (!r.length) return null; return d3.rollups(r, (v) => v.length, (x) => x.category).map(([k, n]) => k + ' ' + n).join(' · '); });
  kv('nw-k-lig', () => { const r = rows('lig'); return r.length ? r[0].team : null; });
  kv('nw-k-lig-c', () => { const r = rows('lig'); return r.length > 1 ? r[0].points + ' puan · ' + r[1].team + ' ' + r[1].points + ' (fark ' + (r[0].points - r[1].points) + ')' : null; });
  kv('nw-upd', () => { const d = dash.data('kap'); const t = (window.TT_RAW && window.TT_RAW.kap) || ''; const m = /updated:\s*(.*)/.exec(t); return m ? 'güncelleme: ' + m[1] : (d.status === 'ok' ? '' : 'veri yok'); });

  // KAP table
  dash.draw('nw-kap-types', (el) => {
    if (el.childElementCount) return;
    const types = Array.from(new Set(rows('kap').map((r) => r.type))).sort();
    [''].concat(types).forEach((t) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t || 'Tümü'; b.setAttribute('aria-pressed', String(t === kapType)); if (t) b.style.setProperty('--c', TYPE_COL[t] || '#aaa');
      b.addEventListener('click', () => { kapType = t; el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); window.TTredraw('nw-kap'); }); el.appendChild(b); });
    const inp = document.createElement('input'); inp.type = 'search'; inp.placeholder = 'Kod ya da kelime ara (ör. THYAO, sipariş)'; inp.className = 'nw-search'; inp.setAttribute('aria-label', 'KAP bildirimlerinde ara');
    inp.addEventListener('input', () => { kapFilter = inp.value.trim().toLocaleUpperCase('tr'); window.TTredraw('nw-kap'); }); el.appendChild(inp);
  });
  // MARKETS › MKT: the latest KAP disclosures (full list in EQUITIES › KAP)
  dash.draw('ov-kap', (tb) => {
    tb.replaceChildren(); const r = byDateDesc(rows('kap')).slice(0, 6);
    if (!r.length) { const td = tb.insertRow().insertCell(); td.className = 'mu'; td.textContent = 'No KAP data yet.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); const d = tr.insertCell(); d.className = 'mu'; d.textContent = dt(x.date).split(' ').slice(0, 2).join(' ');
      const c = tr.insertCell(); c.className = 'nw-code'; c.textContent = x.code; const s = tr.insertCell(); s.appendChild(link(x.summary || x.title || '', x.url)); });
  });
  dash.draw('nw-kap', (tb) => {
    tb.replaceChildren(); const pm = priceMap();
    const r = byDateDesc(rows('kap')).filter((x) => (!kapType || x.type === kapType) && (!kapFilter || (x.code + ' ' + x.summary).toLocaleUpperCase('tr').includes(kapFilter)));
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 6; td.className = 'mu'; td.textContent = rows('kap').length ? 'Filtreye uyan bildirim yok.' : 'KAP verisi yok: data/kap.txt bekleniyor.'; return; }
    let last = null;
    r.forEach((x) => {
      if (x.date !== last) { last = x.date; const h = tb.insertRow(); h.className = 'nw-day'; const td = h.insertCell(); td.colSpan = 6; td.textContent = dt(x.date); }
      const tr = tb.insertRow(); const c = (cls) => { const td = tr.insertCell(); if (cls) td.className = cls; return td; };
      const code = c('nw-code'); code.textContent = x.code;
      const ty = c(); const s = document.createElement('span'); s.className = 'nw-tag'; s.textContent = x.type; s.style.setProperty('--c', TYPE_COL[x.type] || '#aaa'); ty.appendChild(s);
      c('hi').textContent = x.summary;
      const p = pm[x.code]; const pc = c('r yl'); pc.textContent = p ? N(p.px) : '—';
      const ch = c('r'); if (p && typeof p.ch === 'number') { ch.textContent = (p.ch > 0 ? '+' : '') + N(p.ch, 1) + '%'; ch.classList.add(p.ch >= 0 ? 'up' : 'dn'); } else ch.textContent = '';
      c('mu').appendChild(link(x.source + ' ↗', x.url));
    });
  });

  // Agenda list
  dash.draw('nw-cats', (el) => {
    if (el.childElementCount) return;
    const cnt = (t) => rows('gundem').filter((x) => !t || x.category === t).length;
    ['', 'Politika', 'Ekonomi', 'Dünya', 'Spor'].forEach((t) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = (t || 'Tümü') + ' ' + cnt(t); b.setAttribute('aria-pressed', String(t === catFilter)); if (t) b.style.setProperty('--c', CAT_COL[t]);
      b.addEventListener('click', () => { catFilter = t; el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); window.TTredraw('nw-gnd'); }); el.appendChild(b); });
  });
  dash.draw('nw-gnd', (el) => {
    el.replaceChildren();
    const r = byDateDesc(rows('gundem')).filter((x) => !catFilter || x.category === catFilter);
    if (!r.length) { const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = rows('gundem').length ? 'Bu başlıkta haber yok.' : 'Gündem verisi yok: data/gundem.txt bekleniyor.'; el.appendChild(p); return; }
    r.forEach((x) => {
      const d = document.createElement('div'); d.className = 'nw-item';
      const t = document.createElement('span'); t.className = 'nw-dt'; t.textContent = dt(x.date);
      const tag = document.createElement('span'); tag.className = 'nw-tag'; tag.textContent = x.category; tag.style.setProperty('--c', CAT_COL[x.category] || '#aaa');
      const h = document.createElement('span'); h.className = 'nw-h'; h.appendChild(link(x.headline, x.url));
      const s = document.createElement('span'); s.className = 'nw-src'; s.textContent = x.source;
      d.append(t, tag, h, s); el.appendChild(d);
    });
  });
  dash.draw('nw-lig', (tb) => {
    tb.replaceChildren(); const r = rows('lig');
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 4; td.className = 'mu'; td.textContent = 'Puan durumu yok.'; return; }
    const top = r[0].points;
    r.forEach((x) => { const tr = tb.insertRow(); if (x.team === 'Galatasaray') tr.className = 'kn-gs'; const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c(x.rank + '.', 'mu'); const tm = c(x.team, 'hi'); if (x.team === 'Galatasaray') { tm.style.color = '#fdb912'; tm.style.fontWeight = 700; } c(String(x.played), 'r mu'); c(String(x.points), 'r yl'); c(x.points === top ? 'lider' : '−' + (top - x.points), 'r mu'); });
  });
})();
