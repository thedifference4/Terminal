// N › KAPS: company-level KAP disclosures straight from KAP's own JSON API (data/kap_api.txt, data/kap_cal.txt; scripts/kap.py on GitHub Actions, hourly on weekdays).
// Pick a company (search box or the most-active list) to see its disclosures, its expected filings and its technical rating from the heatmap.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['kap_api', 'kap_cal'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 0 : d) + 'f')(v) : '—';
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return Array.isArray(x) ? x : []; };
  const S = (v) => v == null ? '' : String(v);
  const codes = (r) => S(r.code).split(',').map((c) => c.trim()).filter(Boolean);
  const up = (s) => S(s).toLocaleUpperCase('tr');
  const st = { code: '', cls: '', q: '' };
  const CLS_COL = { 'Özel durum': '#ffa028', 'Finansal rapor': '#3cc8f0', 'Diğer': '#8a8a8a', 'Borsa/kurum': '#c86bff', 'Duyuru': '#e8e8e8' };
  const meta = (id, k) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = new RegExp('^' + k + ':\\s*(.*)$', 'm').exec(t); return m ? m[1].trim() : null; };
  const filtered = () => rows('kap_api').filter((r) => (!st.code || codes(r).includes(st.code)) && (!st.cls || r.class === st.cls) &&
    (!st.q || up(r.subject + ' ' + r.summary + ' ' + r.company + ' ' + r.code).includes(st.q)));
  const redraw = () => ['kp-tbl', 'kp-card', 'kp-subj', 'kp-cal', 'kp-k-n', 'kp-k-n-c', 'kp-top'].forEach((n) => window.TTredraw(n));
  const pick = (c) => { st.code = c; const i = document.querySelector('[data-draw="kp-ctl"] input[list]'); if (i) i.value = c; redraw(); };
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r == null ? '—' : r; });
  const today = () => { const u = meta('kap_api', 'updated'); return u ? u.slice(0, 10) : ''; };

  kv('kp-k-n', () => { const r = filtered(); return rows('kap_api').length ? N(r.length) : null; });
  kv('kp-k-n-c', () => { const w = meta('kap_api', 'window') || ''; return (st.code ? st.code + ' · ' : '') + 'bildirim · ' + w + ' · update ' + (meta('kap_api', 'updated') || '—'); });
  kv('kp-k-today', () => { const t = today(); const r = rows('kap_api').filter((x) => S(x.time).startsWith(t)); return r.length ? N(r.length) : null; });
  kv('kp-k-today-c', () => { const t = today(); const r = rows('kap_api').filter((x) => S(x.time).startsWith(t) && x.class === 'Özel durum'); return 'today · ' + r.length + ' material-event disclosures'; });
  kv('kp-k-top', () => { const c = top(1)[0]; return c ? c[0] : null; });
  kv('kp-k-top-c', () => { const c = top(1)[0]; return c ? c[1] + ' disclosures · most active company (exchange notices excluded)' : null; });
  kv('kp-k-cal', () => { const r = rows('kap_cal').filter((x) => x.end >= today()); return r.length ? N(r.length) : null; });
  kv('kp-k-cal-c', () => { const r = rows('kap_cal').filter((x) => x.end >= today()).sort((a, b) => S(a.end) < S(b.end) ? -1 : 1); return r.length ? 'expected disclosures · first deadline ' + r[0].end : 'no expected disclosures'; });

  function top(n) {
    const m = new Map(); rows('kap_api').filter((r) => r.class !== 'Borsa/kurum').forEach((r) => codes(r).forEach((c) => m.set(c, (m.get(c) || 0) + 1)));
    return Array.from(m).sort((a, b) => b[1] - a[1]).slice(0, n);
  }
  dash.draw('kp-ctl', (el) => {
    if (el.childElementCount) return;
    const all = Array.from(new Set(rows('kap_api').flatMap(codes).concat(rows('kap_cal').flatMap(codes)))).sort();
    const dl = document.createElement('datalist'); dl.id = 'kp-codes'; all.forEach((c) => { const o = document.createElement('option'); o.value = c; dl.appendChild(o); }); el.appendChild(dl);
    const lbl = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
    lbl('Company:'); const i = document.createElement('input'); i.setAttribute('list', 'kp-codes'); i.placeholder = 'code, e.g. THYAO'; i.style.width = '110px';
    i.addEventListener('change', () => pick(up(i.value.trim()))); i.addEventListener('input', () => { if (!i.value.trim()) pick(''); }); el.appendChild(i);
    const clr = document.createElement('button'); clr.type = 'button'; clr.textContent = 'All companies'; clr.addEventListener('click', () => { i.value = ''; pick(''); }); el.appendChild(clr);
    lbl('Type:'); ['', 'Özel durum', 'Finansal rapor', 'Diğer', 'Borsa/kurum'].forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = c || 'All'; b.dataset.k = 'cls'; b.setAttribute('aria-pressed', String(st.cls === c)); if (c) b.style.setProperty('--c', CLS_COL[c]);
      b.addEventListener('click', () => { st.cls = c; el.querySelectorAll('button[data-k="cls"]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); redraw(); }); el.appendChild(b); });
    lbl('Search:'); const q = document.createElement('input'); q.type = 'search'; q.placeholder = 'subject / summary, e.g. buyback, dividend'; q.style.width = '200px';
    q.addEventListener('input', () => { st.q = up(q.value.trim()); redraw(); }); el.appendChild(q);
  });
  dash.draw('kp-top', (el) => {
    el.replaceChildren(); const t = top(30);
    if (!t.length) { el.textContent = 'No KAP data: waiting for data/kap_api.txt.'; el.className = 'mu'; return; }
    t.forEach(([c, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = c + ' · ' + n; b.setAttribute('aria-pressed', String(st.code === c)); b.addEventListener('click', () => pick(st.code === c ? '' : c)); el.appendChild(b); });
  });
  dash.draw('kp-card', (el) => {
    el.replaceChildren();
    const add = (k, v, cls) => { const d = document.createElement('div'); const a = document.createElement('span'); a.className = 'mu'; a.textContent = k + ': '; const b = document.createElement('span'); b.textContent = v; if (cls) b.className = cls; d.append(a, b); el.appendChild(d); };
    if (!st.code) { const p = document.createElement('p'); p.className = 'mu'; p.textContent = 'Pick a company (search box or the most active list). Its disclosures, expected disclosures and technical picture are summarised here.'; el.appendChild(p); return; }
    const r = rows('kap_api').filter((x) => codes(x).includes(st.code));
    const name = (r[0] && r[0].company) || (rows('kap_cal').find((x) => codes(x).includes(st.code)) || {}).company || '';
    const h = document.createElement('div'); h.style.fontWeight = 700; h.style.color = '#ffa028'; h.style.marginBottom = '4px'; h.textContent = st.code + (name ? ' · ' + name : ''); el.appendChild(h);
    add('Bildirim (pencere)', N(r.length) + ' · material event ' + r.filter((x) => x.class === 'Özel durum').length + ' · finansal rapor ' + r.filter((x) => x.class === 'Finansal rapor').length);
    if (r[0]) add('Last disclosure', r[0].time + ' · ' + r[0].subject);
    const late = r.filter((x) => x.late).length; if (late) add('Late disclosure', String(late), 'dn');
    const cal = rows('kap_cal').filter((x) => codes(x).includes(st.code) && x.end >= today());
    add('Beklenen', cal.length ? cal.map((x) => x.subject + ' (' + x.period + ', deadline ' + x.end + ')').join(' · ') : 'none in the next 60 days');
    const hb = rows('heat_bist').find((x) => x.symbol === st.code);
    if (hb) { const rt = hb.rating; const band = !isN(rt) ? '—' : rt > 0.5 ? 'Strong positive' : rt >= 0.1 ? 'Positive' : rt > -0.1 ? 'Neutral' : rt > -0.5 ? 'Negative' : 'Strong negative';
      add('Technical (heat map)', band + (isN(rt) ? ' (' + N(rt, 2) + ')' : '') + ' · RSI ' + N(hb.rsi, 0) + ' · fiyat ' + N(hb.price, 2) + ' · 1G ' + N(hb.chg1d, 1) + '% · 1A ' + N(hb.chg1m, 1) + '%', isN(rt) ? (rt >= 0.1 ? 'up' : rt <= -0.1 ? 'dn' : '') : ''); }
    const a = document.createElement('a'); a.href = 'https://www.kap.org.tr/tr/bildirim-sorgu'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'KAP bildirim sorgu →'; a.className = 'hi'; el.appendChild(a);
  });
  dash.draw('kp-subj', (el) => {
    const c = d3.rollups(filtered(), (v) => v.length, (x) => x.subject).sort((a, b) => b[1] - a[1]).slice(0, 12);
    if (!c.length) { el.replaceChildren(); return; }
    TT.hbars(el, c.map(([k, v]) => ({ label: k.length > 46 ? k.slice(0, 45) + '…' : k, v, color: '#ffa028' })), { lw: 300, rh: 20, fmt: (v) => N(v) });
  });
  dash.draw('kp-tbl', (tb) => {
    tb.replaceChildren(); const r = filtered().slice(0, 400);
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 6; td.className = 'mu'; td.textContent = rows('kap_api').length ? 'No disclosure fits the filter.' : 'No KAP data: waiting for data/kap_api.txt.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c(S(x.time).slice(5).replace('-', '.').replace(' ', ' · '), 'mu');
      const k = tr.insertCell(); codes(x).slice(0, 3).forEach((cd) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lnk'; b.textContent = cd; b.style.fontWeight = 700; b.addEventListener('click', () => pick(cd)); k.appendChild(b); }); if (!codes(x).length) k.textContent = '—';
      const s = c(x.subject); s.title = x.company; s.style.maxWidth = '320px'; s.style.whiteSpace = 'normal';
      const sm = c(S(x.summary) + (x.period && x.period !== '-' ? ' [' + x.period + ']' : ''), 'mu'); sm.style.fontSize = '10.5px'; sm.style.maxWidth = '460px'; sm.style.whiteSpace = 'normal';
      const cl = c(x.class + (x.late ? ' · late' : '') + (x.corrective ? ' · correction' : '')); cl.style.color = CLS_COL[x.class] || '';
      const l = tr.insertCell(); const a = document.createElement('a'); a.href = 'https://www.kap.org.tr/tr/Bildirim/' + x.index; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'open'; a.className = 'hi'; l.appendChild(a); });
  });
  dash.draw('kp-cal', (tb) => {
    tb.replaceChildren(); const t = today();
    const r = rows('kap_cal').filter((x) => x.end >= t && (!st.code || codes(x).includes(st.code))).sort((a, b) => S(a.end) < S(b.end) ? -1 : S(a.end) > S(b.end) ? 1 : S(a.code) < S(b.code) ? -1 : 1).slice(0, 200);
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 5; td.className = 'mu'; td.textContent = 'No expected disclosures.'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); const c = (v, cls) => { const td = tr.insertCell(); td.textContent = v; if (cls) td.className = cls; return td; };
      const days = Math.round((new Date(x.end) - new Date(t)) / 864e5); c(x.end + ' (' + (days <= 0 ? 'today' : days + ' days') + ')', days <= 3 ? 'yl' : 'mu');
      const k = c(codes(x).join(', ') || '—', 'hi'); k.style.fontWeight = 700; c(x.company, 'mu'); c(x.subject); c(x.period, 'mu'); });
  });
})();
