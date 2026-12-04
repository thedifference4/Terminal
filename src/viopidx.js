// DERIVATIVES › FMON: VİOP index futures vs cash index (data/viop_idx.txt from scripts/viopidx.py)
(function () {
  const P = window.TTparse;
  dash.loader('viop_idx', { description: '', fn: (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : P.tsv(a) });
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 2 : d) + '%' : '—';
  const PP = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 2) : '—';
  const rows = () => { const d = dash.data('viop_idx'); return d.status === 'ok' && Array.isArray(d.data) ? d.data.filter((r) => isN(r.price)) : []; };
  const meta = (k) => { const t = (window.TT_RAW && window.TT_RAW.viop_idx) || ''; const m = new RegExp('^' + k + ':\\s*(.*)$', 'm').exec(t); return m ? m[1] : ''; };
  const front = () => rows().filter((r) => r.index === 'XU030' && r.days >= 0).sort((a, b) => a.days - b.days)[0];
  const kv = (n, f) => dash.draw(n, (el) => { const r = front(); el.textContent = r ? f(r) : '—'; });
  const mo = (s) => { const m = /(\d{4})-(\d{2})/.exec(String(s)); return m ? ['', 'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'][+m[2]] + ' ' + m[1].slice(2) : s; };
  kv('vx-k-f', (r) => N(r.price, 2)); kv('vx-k-f-c', (r) => r.code + ' · ' + mo(r.expiry) + ' · ' + r.days + ' gün · gün ' + PC(r.change));
  kv('vx-k-b', (r) => (r.basis > 0 ? '+' : '') + N(r.basis, 2)); kv('vx-k-b-c', (r) => 'spot ' + N(r.spot, 2) + ' · ' + PC(r.basis_pct) + (r.basis < 0 ? ' · vadeli iskontolu' : ''));
  kv('vx-k-c', (r) => '%' + N(r.carry_pct, 1)); kv('vx-k-c-c', (r) => 'TLREF %' + N(+meta('tlref'), 2) + ' · fark ' + PP(r.carry_vs_tlref) + ' puan' + (r.carry_vs_tlref < -3 ? ' · ucuz' : r.carry_vs_tlref > 3 ? ' · pahalı' : ''));
  kv('vx-k-v', (r) => N(r.volume_tl / 1e9, 2) + ' mr TL'); kv('vx-k-v-c', () => 'ön vade XU030 günlük hacim · ' + (meta('updated') || '—'));
  dash.draw('vx-tbl', (tb) => {
    tb.replaceChildren(); const r = rows();
    if (!r.length) { const td = tb.insertRow().insertCell(); td.colSpan = 12; td.className = 'mu'; td.textContent = 'Veri bekleniyor (feeds.yml saatlik: scripts/viopidx.py).'; return; }
    r.forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const ud = (td, v) => { td.classList.toggle('up', isN(v) && v > 0); td.classList.toggle('dn', isN(v) && v < 0); return td; };
      const k = c(x.code, 'hi'); k.style.fontWeight = 700; c(x.name, 'mu'); c(mo(x.expiry), 'mu'); c(String(x.days), 'r mu'); c(N(x.price, 2), 'r'); ud(c(PC(x.change), 'r'), x.change);
      c(N(x.spot, 2), 'r mu'); ud(c(N(x.basis, 2), 'r'), x.basis); ud(c(PC(x.basis_pct), 'r'), x.basis_pct); c(isN(x.carry_pct) ? '%' + N(x.carry_pct, 1) : '—', 'r yl');
      ud(c(PP(x.carry_vs_tlref), 'r'), x.carry_vs_tlref); c(isN(x.volume_tl) ? N(x.volume_tl / 1e6, 0) : '—', 'r mu'); });
  });
  dash.draw('vx-chart', (el) => {
    const r = rows().filter((x) => isN(x.carry_pct) && x.days > 3); const tl = +meta('tlref');
    const COL = { XU030: '#ffa028', XU100: '#4fc3f7', XBANK: '#2ee66b', XLBNK: '#c792ea' };
    const series = [...new Set(r.map((x) => x.index))].map((ix) => ({ name: r.find((x) => x.index === ix).name, color: COL[ix] || '#ccc', width: 2, dots: true,
      values: r.filter((x) => x.index === ix).map((x) => ({ x: TT.parseD(x.expiry), y: x.carry_pct })) }));
    TT.chart(el, series, { height: 240, yFmt: (v) => '%' + N(v, 0), tipFmt: (v) => '%' + N(v, 2), refs: isN(tl) ? [{ y: tl, label: 'TLREF %' + N(tl, 2) }] : [], empty: 'Veri bekleniyor.' });
  });
})();
