// COMMODITIES › KMCV: precious-metal futures curves — contango or backwardation, carry and implied lease rate.
// Data: data/metal_curve.txt (scripts/metals.py on GitHub Actions: COMEX/NYMEX via Yahoo, VİOP via İş Yatırım, spot via borsapy).
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  dash.loader('metal_curve', { description: '', fn: opt(P.tsv) });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 2 : d) + '%' : '—';
  const rows = () => { const d = dash.data('metal_curve'); return d.status === 'ok' && Array.isArray(d.data) ? d.data.filter((r) => r.metal) : []; };
  const COL = { gold: '#ffd23c', silver: '#c8c8c8', platinum: '#3cc8f0', palladium: '#c86bff', gold_try: '#ffa028', silver_try: '#8a8a8a', gold_viop: '#ffe680', silver_viop: '#9a9a9a', platinum_viop: '#7ad8f5', palladium_viop: '#d9a3ff' };
  const ORDER = ['gold', 'silver', 'platinum', 'palladium', 'gold_try', 'silver_try', 'gold_viop', 'silver_viop', 'platinum_viop', 'palladium_viop'];
  const metals = () => ORDER.filter((m) => rows().some((r) => r.metal === m));
  const of = (m) => rows().filter((r) => r.metal === m).sort((a, b) => a.days - b.days);
  // structure from the first ~12 months: compare the contract nearest 1 year with spot (or the front contract)
  const shape = (m) => {  // carry from the front contract to the contract nearest one year out
    const c = of(m); if (c.length < 2) return null;
    const far = c.slice(1).reduce((b, r) => Math.abs(r.days - c[0].days - 365) < Math.abs(b.days - c[0].days - 365) ? r : b, c[c.length - 1]);
    const ann = far.ann_pct; if (!isN(ann)) return null;
    const steps = c.slice(1).map((r) => r.step_ann_pct).filter(isN); const inv = steps.filter((v) => v < 0).length;
    const label = ann > 0.25 ? (inv ? 'Contango (partly inverted)' : 'Contango') : ann < -0.25 ? (inv === steps.length ? 'Backwardation' : 'Backwardation (partly)') : 'Flat';
    return { ann, far, label, lease: far.lease_pct, n: c.length, months: Math.round((far.days - c[0].days) / 30) };
  };
  const kv = (name, fn) => dash.draw(name, (el) => { let r = null; try { r = fn(); } catch (e) { r = null; } el.textContent = r == null ? '—' : r; });
  ['gold', 'silver', 'platinum', 'palladium'].forEach((m, i) => {
    kv('km-k-' + m, () => { const s = shape(m); return s ? s.label : null; });
    kv('km-k-' + m + '-c', () => { const s = shape(m); if (!s) return null; return 'front → ~' + s.months + 'M: carry ' + PC(s.ann) + ' a year' + (isN(s.lease) ? ' · implied lease ' + PC(s.lease) : '') + ' · ' + s.n + ' contracts'; });
  });
  kv('km-k-gtry', () => { const s = shape('gold_try'); return s ? s.label : null; });
  kv('km-k-gtry-c', () => { const s = shape('gold_try'); return s ? 'VİOP gram gold · ' + PC(s.ann) + ' a year (≈ TRY rate − gold lease rate)' : 'no VİOP precious-metal data'; });
  const EN = (n) => String(n || '').replace(/Altın/g, 'Gold').replace(/Gümüş/g, 'Silver').replace(/Paladyum/g, 'Palladium').replace(/Platin\b/g, 'Platinum');
  dash.draw('km-curve', (el) => {
    const ms = metals(); const today = new Date(String((window.TT_RAW && /updated:\s*(\d{4}-\d{2}-\d{2})/.exec(window.TT_RAW.metal_curve || '') || [])[1] || new Date().toISOString().slice(0, 10)) + 'T00:00:00Z');
    TT.chart(el, ms.filter((m) => !m.endsWith('_try') && !m.endsWith('_viop')).map((m) => ({ name: EN((of(m)[0] || {}).name) || m, color: COL[m], width: 2, dots: true,
      values: of(m).filter((r) => isN(r.front_pct)).map((r) => ({ x: new Date(r.expiry + 'T00:00:00Z'), y: r.front_pct })) })),
    { height: 260, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => PC(v), refs: [{ y: 0, label: 'front' }], empty: 'No futures data yet: waiting for data/metal_curve.txt.' });
  });
  dash.draw('km-curve-try', (el) => {
    const ms = metals().filter((m) => m.endsWith('_try') || m.endsWith('_viop'));
    TT.chart(el, ms.map((m) => ({ name: EN((of(m)[0] || {}).name) || m, color: COL[m], width: 2, dots: true, values: of(m).filter((r) => isN(r.front_pct)).map((r) => ({ x: new Date(r.expiry + 'T00:00:00Z'), y: r.front_pct })) })),
      { height: 220, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => PC(v), refs: [{ y: 0, label: 'front' }], empty: 'No VİOP precious-metal futures found.' });
  });
  dash.draw('km-tbl', (tb) => {
    tb.replaceChildren(); const r = ORDER.flatMap((m) => of(m));
    if (!r.length) { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 10; td.className = 'mu'; td.textContent = 'Veri yok.'; return; }
    let last = '';
    r.forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const nm = c(x.metal !== last ? EN(x.name) : '', 'hi'); nm.style.color = COL[x.metal]; last = x.metal;
      c(x.code, 'mu'); c(x.venue, 'mu'); c(x.expiry, 'mu'); c(String(x.days), 'r mu'); c(N(x.price, x.price > 1000 ? 2 : 3), 'r'); c(isN(x.spot) ? N(x.spot, x.spot > 1000 ? 2 : 3) : '—', 'r mu');
      const p = c(PC(x.prem_pct), 'r'); p.classList.toggle('up', x.prem_pct > 0); p.classList.toggle('dn', x.prem_pct < 0);
      const a = c(PC(x.ann_pct), 'r yl'); const s = c(PC(x.step_ann_pct), 'r'); s.classList.toggle('dn', x.step_ann_pct < 0); s.title = 'Annualised change from the previous contract; negative means the curve is inverted (backwardation) over that stretch';
      c(PC(x.lease_pct), 'r mu'); });
  });
})();
