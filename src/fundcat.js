// FUNDS (retired FCAT): TEFAS categories side by side (Borsa MCP screen_funds, top funds by 1-year return per category).
// Files: fc_hisse, fc_degisken, fc_katilim, fc_sepet, fc_serbest, fc_bes (+ existing fmm, fdebt). Small funds can be hidden.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  const CATS = [['fmm', 'Para piyasası', '#3cc8f0'], ['fdebt', 'Borçlanma araçları', '#8a8aff'], ['fc_katilim', 'Katılım', '#2ee66b'], ['fc_sepet', 'Fon sepeti', '#ffd23c'],
    ['fc_degisken', 'Değişken', '#ffa028'], ['fc_hisse', 'Hisse senedi', '#ff6b6b'], ['fc_serbest', 'Serbest', '#c86bff'], ['fc_bes', 'BES (emeklilik)', '#e8e8e8']];
  ['fc_hisse', 'fc_degisken', 'fc_katilim', 'fc_sepet', 'fc_serbest', 'fc_bes'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const PC = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 1) + '%' : '—';
  const st = { cat: 'fc_hisse', per: 'return_1y', small: false };
  const PER = [['weekly_return', '1H'], ['return_1m', '1A'], ['return_3m', '3A'], ['return_6m', '6A'], ['return_1y', '1Y'], ['return_3y', '3Y']];
  const big = (r) => (r.fund_size || 0) >= 25e6 && (r.investor_count || 0) >= 10;
  const rows = (id) => { const d = dash.data(id); const x = d.status === 'ok' ? d.data : []; return (Array.isArray(x) ? x : []).filter((r) => r.code && (st.small || big(r))); };
  const med = (id, k) => d3.median(rows(id).filter((r) => isN(r[k])), (r) => r[k]);
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r == null ? '—' : r; });
  const best = (k) => CATS.map(([id, n]) => [n, med(id, k)]).filter((x) => isN(x[1])).sort((a, b) => b[1] - a[1]);
  kv('fc-k-1y', () => { const b = best('return_1y'); return b.length ? b[0][0] : null; });
  kv('fc-k-1y-c', () => { const b = best('return_1y'); return b.length ? 'en yüksek medyan 1Y getiri · ' + PC(b[0][1]) + ' · en düşük: ' + b[b.length - 1][0] + ' ' + PC(b[b.length - 1][1]) : null; });
  kv('fc-k-1m', () => { const b = best('return_1m'); return b.length ? b[0][0] : null; });
  kv('fc-k-1m-c', () => { const b = best('return_1m'); return b.length ? 'son 1 ayın lideri (medyan) · ' + PC(b[0][1]) : null; });
  kv('fc-k-mm', () => { const v = med('fmm', 'return_1m'); return isN(v) ? PC(v) : null; });
  kv('fc-k-mm-c', () => { const v = med('fmm', 'return_1m'); return isN(v) ? 'para piyasası fonları, 1A medyan · yıllıklandırılmış ~%' + N((Math.pow(1 + v / 100, 12) - 1) * 100, 0) : null; });
  kv('fc-k-n', () => String(CATS.reduce((s, [id]) => s + rows(id).length, 0)));
  kv('fc-k-n-c', () => 'fon, ' + CATS.length + ' kategori · ' + (st.small ? 'küçük fonlar dahil' : 'büyüklük ≥ 25 mn TL ve yatırımcı ≥ 10'));
  dash.draw('fc-ctl', (el) => {
    if (el.childElementCount) return;
    const mk = (label, key, val, color) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.k = key; b.dataset.v = String(val); b.setAttribute('aria-pressed', String(st[key] === val)); if (color) b.style.setProperty('--c', color);
      b.addEventListener('click', () => { st[key] = key === 'small' ? !st.small : val; el.querySelectorAll('button[data-k="' + key + '"]').forEach((x) => x.setAttribute('aria-pressed', String(key === 'small' ? st.small : x.dataset.v === String(st[key])))); ['fc-bars', 'fc-tbl', 'fc-k-1y', 'fc-k-1y-c', 'fc-k-1m', 'fc-k-1m-c', 'fc-k-n', 'fc-k-n-c', 'fc-k-mm', 'fc-k-mm-c'].forEach((n) => window.TTredraw(n)); }); el.appendChild(b); };
    const lab = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
    lab('Kategori:'); CATS.forEach(([id, n, c]) => mk(n, 'cat', id, c));
    lab('Dönem:'); PER.forEach(([k, n]) => mk(n, 'per', k)); lab(''); mk('Küçük fonları da göster', 'small', true);
  });
  dash.draw('fc-bars', (el) => {
    const data = CATS.map(([id, n, c]) => ({ label: n, v: med(id, st.per), color: c, hl: id === st.cat })).filter((x) => isN(x.v)).sort((a, b) => b.v - a.v);
    if (!data.length) return el.replaceChildren(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'Fon verisi yok.' }));
    TT.hbars(el, data, { lw: 150, rh: 24, fmt: PC });
  });
  dash.draw('fc-tbl', (tb) => {
    tb.replaceChildren();
    const r = rows(st.cat).sort((a, b) => (b[st.per] ?? -1e9) - (a[st.per] ?? -1e9));
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 10; td.className = 'mu'; td.textContent = 'Bu kategoride gösterilecek fon yok.'; return; }
    r.forEach((x, i) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c((i + 1) + '.', 'mu'); const k = c(x.code, 'hi'); k.style.fontWeight = 700; const nm = c(x.name, 'mu'); nm.style.fontSize = '10.5px';
      PER.forEach(([p]) => { const td = c(PC(x[p]), 'r' + (p === st.per ? ' yl' : '')); td.classList.toggle('up', x[p] > 0 && p !== st.per); td.classList.toggle('dn', x[p] < 0); });
      c(N((x.fund_size || 0) / 1e9, 2) + ' mr', 'r mu'); c(N(x.investor_count, 0), 'r mu'); });
  });
})();
