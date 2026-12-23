// Funds & ETFs › FHLD: holdings of every TEFAS fund from its latest KAP "Portföy Dağılım Raporu" (scripts/fundhold.py).
// The full holdings file (data/fund_hold.json, several MB) is fetched only when this tab is opened; the "most held
// BIST stocks" table comes from the small embedded data/fund_hold_top.txt.
(function () {
  const P = window.TTparse;
  dash.loader('fund_hold_top', { description: '', fn: P.tsv });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const N = (v, d) => isN(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) : '—';
  const BN = (v) => !isN(v) ? '—' : Math.abs(v) >= 1e9 ? N(v / 1e9, 2) + 'bn' : Math.abs(v) >= 1e6 ? N(v / 1e6, 1) + 'm' : N(v / 1e3, 0) + 'k';
  const rows = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const CLS_EN = { 'Hisse': 'Equities', 'Yabancı menkul': 'Foreign securities', 'Fon': 'Funds', 'BYF': 'ETFs', 'Devlet borçlanma': 'Government debt', 'Özel sektör borçlanma': 'Corporate debt', 'Kira sertifikası': 'Lease certificates', 'Eurobond': 'Eurobonds', 'Para piyasası': 'Money market', 'Döviz': 'FX', 'Değerli maden': 'Precious metals', 'Türev': 'Derivatives', 'Ödünç verilen': 'Securities lent', 'Diğer': 'Other' };
  const EN = (k) => ({ Mevduat: 'Deposits', Repo: 'Repo' })[k] || CLS_EN[k] || k;
  const per = (p) => String(p || '—').replace(/^(\d{4}) (\d+)\. Ay$/, (_, y, m) => window.TTmY(y + '-' + String(m).padStart(2, '0'))).replace(/^(\d{4}) (\d+)\. Hafta$/, 'week $2, $1');
  const COL = { 'Hisse': '#ffa028', 'Yabancı menkul': '#ff6b9a', 'Fon': '#c86bff', 'BYF': '#a78bfa', 'Devlet borçlanma': '#3cc8f0', 'Özel sektör borçlanma': '#2ea8d8', 'Kira sertifikası': '#5fd3c4', 'Eurobond': '#6aa8ff',
    'Repo': '#8a8a8a', 'Mevduat': '#2ee66b', 'Para piyasası': '#9bd85f', 'Değerli maden': '#ffd23c', 'Türev': '#e8e8e8', 'Döviz': '#7fe0ff', 'Ödünç verilen': '#666', 'Diğer': '#555' };
  const st = { data: null, loading: false, err: '', fund: '', stock: '', cls: '' };

  function load() {
    if (st.data || st.loading || location.protocol === 'file:') return;
    st.loading = true;
    const v = ((window.TT_RAW && window.TT_RAW.fund_hold_top) || '').match(/updated:\s*(.*)/);
    fetch('data/fund_hold.json?v=' + encodeURIComponent(v ? v[1] : Date.now()), { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((j) => { st.data = j; st.loading = false; redraw(); })
      .catch((e) => { st.err = String(e.message || e); st.loading = false; redraw(); });
  }
  const names = () => { const m = new Map(); rows('fund_all').forEach((r) => m.set(String(r.code), r)); return m; };
  const funds = () => (st.data && st.data.funds) || {};
  const okFunds = () => Object.entries(funds()).filter(([, f]) => f.status === 'ok' && f.rows && f.rows.length);
  function redraw() { ['fh-k', 'fh-pick', 'fh-head', 'fh-mix', 'fh-tbl', 'fh-stock', 'fh-stock-tbl', 'fh-top'].forEach((n) => window.TTredraw && window.TTredraw(n)); }
  function defFund() {
    if (st.fund && funds()[st.fund]) return st.fund;
    const nm = names(); const ok = okFunds().sort((a, b) => (+(nm.get(b[0]) || {}).size || 0) - (+(nm.get(a[0]) || {}).size || 0));
    st.fund = ok.length ? ok[0][0] : ''; return st.fund;
  }
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-fn="FHLD"]')) setTimeout(() => { load(); redraw(); }, 30); });
  document.addEventListener('DOMContentLoaded', () => { if (/FHLD/i.test(location.hash)) setTimeout(load, 500); });
  const cell = (tr, t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
  const msg = (el, t) => { el.replaceChildren(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: t })); };

  dash.draw('fh-k', (el) => {
    if (!el.closest('.fsub') || el.closest('.fsub').hidden) return;
    load();
    const all = Object.values(funds()), ok = okFunds();
    const t = rows('fund_hold_top')[0];
    const set = (k, v) => { const x = el.querySelector('[data-k="' + k + '"]'); if (x) x.textContent = v; };
    set('n', st.data ? N(ok.length) : st.loading ? '…' : '—');
    set('nc', st.data ? 'reports read · ' + N(all.length) + ' funds checked' : st.err ? 'could not be loaded: ' + st.err : 'loading');
    set('top', t ? t.symbol : '—'); set('topc', t ? N(t.funds) + ' funds · ' + BN(t.value) + ' TL' : '—');
    set('scan', st.data ? N(all.filter((f) => f.status !== 'ok').length) : '—');
    set('upd', st.data ? String(st.data.updated || '').replace(/^\d{4}-(\d{2})-(\d{2})/, '$2.$1') : '—');
  });

  dash.draw('fh-pick', (el) => {
    if (el.__m) { const i = el.querySelector('input'); if (i && document.activeElement !== i) i.value = defFund(); return; }
    el.__m = true;
    const inp = Object.assign(document.createElement('input'), { type: 'text', placeholder: 'Fund code (e.g. TTE, AFT)…', spellcheck: false });
    inp.setAttribute('list', 'fh-list'); inp.style.width = '230px'; inp.style.textTransform = 'uppercase';
    const dl = Object.assign(document.createElement('datalist'), { id: 'fh-list' });
    const go = () => { const c = inp.value.trim().toUpperCase().split(/[\s·]/)[0]; if (funds()[c]) { st.fund = c; st.cls = ''; redraw(); } else inp.classList.add('bad'); };
    inp.addEventListener('change', go); inp.addEventListener('keydown', (e) => { inp.classList.remove('bad'); if (e.key === 'Enter') go(); });
    el.append(Object.assign(document.createElement('span'), { className: 'mu', textContent: 'Fund: ' }), inp, dl);
    const fill = () => { if (!st.data || dl.childElementCount) return; const nm = names(); okFunds().sort((a, b) => a[0] < b[0] ? -1 : 1).forEach(([c]) => { const o = document.createElement('option'); o.value = c; o.label = ((nm.get(c) || {}).name || '').slice(0, 60); dl.appendChild(o); }); };
    inp.addEventListener('focus', fill);
    inp.value = defFund();
  });

  dash.draw('fh-head', (el) => {
    el.replaceChildren(); const c = defFund(); const f = funds()[c];
    if (!st.data) { el.textContent = st.loading ? 'Loading fund portfolios…' : st.err ? 'Data could not be loaded (' + st.err + ')' : 'No data (fundhold.yml has not run yet).'; return; }
    if (!f) { el.textContent = 'Pick a fund.'; return; }
    const meta = names().get(c) || {};
    const b = document.createElement('div'); b.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px;align-items:baseline';
    const add = (l, v, cls) => { const s = document.createElement('span'); s.innerHTML = '<span class="mu">' + l + '</span> '; const x = document.createElement('b'); x.textContent = v; if (cls) x.className = cls; s.appendChild(x); b.appendChild(s); };
    add('', c + ' · ' + (meta.name || f.title || ''), 'yl');
    add('Category', window.TTfcat(meta.category) || '—'); add('Report', per(f.period) + ' · ' + String(f.date || '').slice(0, 10));
    add('Fund total value', BN(f.nav || +meta.size) + ' TL'); add('Lines', N((f.rows || []).length));
    if (isN(f.sum)) add('Total weight', N(f.sum, 1) + '%', Math.abs(f.sum - 100) > 8 ? 'dn' : 'mu');
    el.appendChild(b);
    if (f.status !== 'ok') { const p = document.createElement('p'); p.className = 'note'; p.textContent = 'This fund’s latest report could not be read (' + f.status + (f.file ? ', ' + f.file : '') + '). It may have been uploaded to KAP as an image or use a different template.'; el.appendChild(p); }
  });

  // asset-class mix of the selected fund (clickable filter)
  dash.draw('fh-mix', (el) => {
    el.replaceChildren(); const f = funds()[defFund()]; if (!f || !f.rows || !f.rows.length) return;
    const by = {}; f.rows.forEach((r) => { by[r[0]] = (by[r[0]] || 0) + (r[4] || 0); });
    const arr = Object.entries(by).filter(([, w]) => Math.abs(w) >= 0.05).sort((a, b) => b[1] - a[1]);
    const bar = document.createElement('div'); bar.style.cssText = 'display:flex;height:16px;width:100%;background:#111;margin:4px 0 4px';
    const tot = arr.reduce((s, [, w]) => s + Math.max(0, w), 0) || 1;
    arr.forEach(([k, w]) => { if (w <= 0) return; const s = document.createElement('div'); s.style.cssText = 'height:100%;width:' + (w / tot * 100) + '%;background:' + (COL[k] || '#555'); s.title = EN(k) + ' ' + N(w, 2) + '%'; bar.appendChild(s); });
    const leg = document.createElement('div'); leg.className = 'nw-bar';
    const btn = (k, t, c) => { const x = document.createElement('button'); x.textContent = t; x.style.setProperty('--c', c); x.setAttribute('aria-pressed', String(st.cls === k)); x.onclick = () => { st.cls = st.cls === k ? '' : k; redraw(); }; leg.appendChild(x); };
    btn('', 'All', '#ffa028'); arr.forEach(([k, w]) => btn(k, EN(k) + ' ' + N(w, 1) + '%', COL[k] || '#555'));
    el.append(bar, leg);
  });

  dash.draw('fh-tbl', (tb) => {
    tb.replaceChildren(); const f = funds()[defFund()]; if (!f || !f.rows) return;
    const fa = new Map(rows('fa_bist').map((r) => [String(r.symbol), r]));
    f.rows.filter((r) => !st.cls || r[0] === st.cls).slice().sort((a, b) => (b[4] || 0) - (a[4] || 0)).forEach((r) => {
      const tr = tb.insertRow(); const [cls, code, isin, name, w, val] = r;
      const t = cell(tr, EN(cls), 'mu'); t.style.borderLeft = '3px solid ' + (COL[cls] || '#555');
      const c = cell(tr, code || '—', code ? 'hi' : 'mu'); if (code && fa.has(code)) { c.style.cursor = 'pointer'; c.title = 'Funds holding this stock'; c.onclick = () => { st.stock = code; redraw(); const x = document.querySelector('[data-draw="fh-stock-tbl"]'); if (x) x.closest('.pn').scrollIntoView({ behavior: 'smooth', block: 'start' }); }; }
      cell(tr, isin || '—', 'mu'); cell(tr, name || (fa.get(code) || {}).name || '', '');
      const wd = cell(tr, isN(w) ? N(w, 2) + '%' : '—', 'r'); wd.style.background = isN(w) && w > 0 ? 'linear-gradient(90deg, rgba(255,160,40,.28) ' + Math.min(100, w * 4) + '%, transparent 0)' : '';
      cell(tr, BN(val), 'r mu');
    });
  });

  // reverse lookup: which funds hold a stock
  dash.draw('fh-stock', (el) => {
    if (el.__m) { const i = el.querySelector('input'); if (i && document.activeElement !== i) i.value = st.stock || (rows('fund_hold_top')[0] || {}).symbol || ''; return; }
    el.__m = true;
    const inp = Object.assign(document.createElement('input'), { type: 'text', placeholder: 'Stock code (e.g. THYAO)', spellcheck: false }); inp.style.width = '160px'; inp.style.textTransform = 'uppercase';
    const go = () => { st.stock = inp.value.trim().toUpperCase(); redraw(); };
    inp.addEventListener('change', go); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    el.append(Object.assign(document.createElement('span'), { className: 'mu', textContent: 'Stock: ' }), inp);
    inp.value = st.stock || (rows('fund_hold_top')[0] || {}).symbol || '';
  });
  dash.draw('fh-stock-tbl', (tb) => {
    tb.replaceChildren(); if (!st.data) return;
    const s = st.stock || (rows('fund_hold_top')[0] || {}).symbol; if (!s) return; const nm = names(); const out = [];
    okFunds().forEach(([c, f]) => { let w = 0, v = 0; f.rows.forEach((r) => { if (r[1] === s && r[0] === 'Hisse') { w += r[4] || 0; v += r[5] || 0; } }); if (w > 0) out.push({ c, w, v, f }); });
    out.sort((a, b) => b.v - a.v);
    if (!out.length) { const td = tb.insertRow().insertCell(); td.colSpan = 6; td.className = 'mu'; td.textContent = s + ' is in none of the fund reports read.'; return; }
    out.slice(0, 150).forEach((x) => {
      const tr = tb.insertRow(); const m = nm.get(x.c) || {};
      const c = cell(tr, x.c, 'hi'); c.style.cursor = 'pointer'; c.onclick = () => { st.fund = x.c; st.cls = ''; redraw(); const p = document.querySelector('[data-draw="fh-tbl"]'); if (p) p.closest('.pn').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      cell(tr, (m.name || x.f.title || '').slice(0, 64), ''); cell(tr, window.TTfcat(m.category) || '—', 'mu').style.whiteSpace = 'normal';
      cell(tr, N(x.w, 2) + '%', 'r'); cell(tr, BN(x.v), 'r'); cell(tr, String(x.f.date || '').slice(0, 10), 'mu');
    });
  });

  dash.draw('fh-top', (tb) => {
    tb.replaceChildren(); const fa = new Map(rows('fa_bist').map((r) => [String(r.symbol), r]));
    rows('fund_hold_top').slice(0, 60).forEach((r, i) => {
      const tr = tb.insertRow(); cell(tr, String(i + 1), 'mu');
      const c = cell(tr, r.symbol, 'hi'); c.style.cursor = 'pointer'; c.onclick = () => { st.stock = r.symbol; redraw(); };
      const f = fa.get(String(r.symbol)) || {}; cell(tr, (f.name || '').slice(0, 30), 'mu');
      cell(tr, BN(r.value), 'r'); cell(tr, isN(f.mcap) && f.mcap > 0 ? N(r.value / f.mcap * 100, 2) + '%' : '—', 'r mu'); cell(tr, N(r.funds), 'r');
      cell(tr, String(r.holders || '').split(',').map((h) => h.replace(':', ' ') + '%').join(' · '), 'mu');
    });
  });
})();
