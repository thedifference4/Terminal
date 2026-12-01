// ---- Parsers: raw connector answers -> rows ----
(function () {
  const toText = (a) => typeof a === 'string' ? a : (a && Array.isArray(a.content)) ? a.content.map((c) => c.text || '').join('\n') : (a && a.text) || JSON.stringify(a);
  const num = (v) => (v === '' || v == null) ? null : (isNaN(Number(v)) ? v : Number(v));
  // EVDS markdown table. names: header -> column name
  const md = (names) => ({ answer }) => {
    const text = toText(answer);
    const lines = text.split('\n').filter((l) => l.trim().startsWith('|'));
    if (lines.length < 2) throw new Error(text.slice(0, 300));
    const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((s) => s.trim());
    const head = cells(lines[0]).map((h) => h === 'Tarih' ? 'tarih' : (names && names[h]) || h.replace(/^TP_/, ''));
    const rows = lines.slice(2).map((l) => {
      const c = cells(l), o = {};
      head.forEach((h, i) => {
        const v = c[i] == null ? '' : c[i];
        if (h === 'tarih') {
          const p = v.split('-');
          const q = /^Q(\d)$/.exec(p[1] || ''); o.tarih = p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : p.length === 1 ? p[0] + '-01-01' : q ? p[0] + '-' + String(Number(q[1]) * 3 - 2).padStart(2, '0') + '-01' : p[0] + '-' + String(p[1]).padStart(2, '0') + '-01';
        } else if (h === 'YEARWEEK') o[h] = v;
        else o[h] = num(v);
      });
      return o;
    });
    return { columns: head, rows };
  };
  // Borsa ```tsv block. Cells that look like JSON arrays are parsed.
  const tsv = ({ answer }) => {
    const text = toText(answer);
    const m = text.match(/```tsv\s*\n([\s\S]*?)```/);
    if (!m) {
      if (/error|hata|unavailable/i.test(text)) throw new Error(text.slice(0, 300));
      const recs = []; let cur = null;
      text.split('\n').forEach((l) => { const mm = /^([a-z_]+):\s*(.*)$/.exec(l.trim()); if (!mm) return; if (mm[1] === 'symbol') { cur = {}; recs.push(cur); } if (cur && mm[1] !== 'total_count') cur[mm[1]] = mm[1] === 'symbol' || mm[1] === 'name' ? mm[2] : num(mm[2]); });
      return { columns: recs.length ? Object.keys(recs[0]) : [], rows: recs };
    }
    const ls = m[1].trim().split('\n').filter((l) => l.trim());
    const head = ls[0].split('\t').map((h) => h.trim());
    const rows = ls.slice(1).map((l) => {
      const c = l.split('\t'), o = {};
      head.forEach((h, i) => {
        const v = (c[i] || '').trim();
        if (v.startsWith('[') || v.startsWith('{')) { try { o[h] = JSON.parse(v); return; } catch (e) { /* keep text */ } }
        o[h] = (h === 'date' || h === 'time' || h === 'as_of' || h === 'previous' || h === 'symbol' || h === 'name') ? v : num(v);
      });
      return o;
    });
    return { columns: head, rows };
  };
  const kv = ({ answer }) => {
    const text = toText(answer);
    const i = text.indexOf('## index');
    if (i < 0) throw new Error(text.slice(0, 300));
    const o = {};
    text.slice(i + 8).split('\n').forEach((l) => { const k = l.indexOf(':'); if (k > 0) { const v = l.slice(k + 1).trim(); o[l.slice(0, k).trim()] = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v; } });
    return [o];
  };
  window.TTparse = { md, tsv, kv };
})();
