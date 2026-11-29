// H · ISI HARİTASI: technical heatmap for BIST 100 (data/heat_bist.txt) and Nasdaq-100 (data/heat_ndx.txt).
// File format (written by the scheduled update from Borsa MCP get_technical_analysis, 1d):
//   ```tsv  symbol name price rsi macd macd_signal macd_hist ma20 ma50 trend
// Score is computed here: price vs MA20, price vs MA50, MACD histogram sign, RSI zone → −4…+4. It is a momentum read, not advice.
(function () {
  const P = window.TTparse;
  const opt = (f) => (a) => (typeof a.answer === 'string' && !a.answer.trim()) ? [] : f(a);
  ['heat_bist', 'heat_ndx'].forEach((id) => dash.loader(id, { description: '', fn: opt(P.tsv) }));
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 2 : d) + 'f')(v) : '—';
  const PC = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 1) + '%' : '—';
  const TREND = { bullish: 'yükseliş', bearish: 'düşüş', neutral: 'yatay', yukselis: 'yükseliş', 'yükseliş': 'yükseliş', 'düşüş': 'düşüş', dusus: 'düşüş', yatay: 'yatay' };
  function score(r) {
    let s = 0; const px = r.price;
    if (isN(px) && isN(r.ma20)) s += px > r.ma20 ? 1 : -1;
    if (isN(px) && isN(r.ma50)) s += px > r.ma50 ? 1 : -1;
    if (isN(r.macd_hist)) s += r.macd_hist > 0 ? 1 : r.macd_hist < 0 ? -1 : 0;
    if (isN(r.rsi)) s += r.rsi >= 55 ? 1 : r.rsi <= 45 ? -1 : 0;
    return s;
  }
  const LABEL = (s) => s >= 3 ? 'Güçlü pozitif' : s >= 1 ? 'Pozitif' : s <= -3 ? 'Güçlü negatif' : s <= -1 ? 'Negatif' : 'Nötr';
  const COLOR = (s) => ({ 4: '#0f7a35', 3: '#159a45', 2: '#1f6b3c', 1: '#244d34', 0: '#3a3a3a', '-1': '#5a2a2a', '-2': '#7a2a2a', '-3': '#a12a2a', '-4': '#c42020' })[String(Math.max(-4, Math.min(4, s)))];
  const prep = (id) => {
    const d = dash.data(id); if (d.status !== 'ok' || !Array.isArray(d.data)) return [];
    return d.data.filter((r) => r.symbol && isN(r.price)).map((r) => {
      const o = Object.assign({}, r); o.score = score(r); o.vs20 = isN(r.ma20) && r.ma20 ? (r.price / r.ma20 - 1) * 100 : null; o.vs50 = isN(r.ma50) && r.ma50 ? (r.price / r.ma50 - 1) * 100 : null;
      o.trendTr = TREND[String(r.trend || '').toLowerCase()] || (r.trend || '—'); o.zone = isN(r.rsi) ? (r.rsi >= 70 ? 'aşırı alım' : r.rsi <= 30 ? 'aşırı satım' : '') : ''; return o;
    });
  };
  const meta = (id) => { const t = (window.TT_RAW && window.TT_RAW[id]) || ''; const m = /updated:\s*(.*)/.exec(t); return m ? m[1] : ''; };
  const state = { heat_bist: { sort: 'score', filter: '' }, heat_ndx: { sort: 'score', filter: '' } };

  ['heat_bist', 'heat_ndx'].forEach((id) => {
    const k = id === 'heat_bist' ? 'hb' : 'hn';
    const kv = (name, fn) => dash.draw(name, (el) => { const r = prep(id); el.textContent = r.length ? fn(r) : '—'; });
    kv(k + '-k-n', (r) => String(r.length));
    kv(k + '-k-n-c', () => { const u = meta(id); return 'hisse · ' + (u ? 'güncelleme ' + u : 'günlük grafik'); });
    kv(k + '-k-pos', (r) => r.filter((x) => x.score >= 1).length + ' / ' + r.filter((x) => x.score <= -1).length);
    kv(k + '-k-pos-c', (r) => 'pozitif / negatif · nötr ' + r.filter((x) => x.score === 0).length);
    kv(k + '-k-rsi', (r) => N(d3.mean(r.filter((x) => isN(x.rsi)), (x) => x.rsi), 1));
    kv(k + '-k-rsi-c', (r) => 'ortalama RSI(14) · medyan ' + N(d3.median(r.filter((x) => isN(x.rsi)), (x) => x.rsi), 1));
    kv(k + '-k-os', (r) => String(r.filter((x) => isN(x.rsi) && x.rsi <= 30).length));
    kv(k + '-k-os-c', (r) => 'aşırı satım (RSI ≤ 30) · ' + (r.filter((x) => isN(x.rsi) && x.rsi <= 30).map((x) => x.symbol).slice(0, 5).join(', ') || 'yok'));
    kv(k + '-k-ob', (r) => String(r.filter((x) => isN(x.rsi) && x.rsi >= 70).length));
    kv(k + '-k-ob-c', (r) => 'aşırı alım (RSI ≥ 70) · ' + (r.filter((x) => isN(x.rsi) && x.rsi >= 70).map((x) => x.symbol).slice(0, 5).join(', ') || 'yok'));
    kv(k + '-k-a20', (r) => '%' + N(r.filter((x) => isN(x.vs20) && x.vs20 > 0).length / r.length * 100, 0));
    kv(k + '-k-a20-c', (r) => '20 günlük ortalamanın üstünde · 50G: %' + N(r.filter((x) => isN(x.vs50) && x.vs50 > 0).length / r.length * 100, 0));

    dash.draw(k + '-ctl', (el) => {
      if (el.childElementCount) return; const st = state[id];
      const mk = (label, key, val) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.k = key; b.dataset.v = val; b.setAttribute('aria-pressed', String(st[key] === val));
        b.addEventListener('click', () => { st[key] = val; el.querySelectorAll('button[data-k="' + key + '"]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === val))); window.TTredraw(k + '-grid'); window.TTredraw(k + '-tbl'); }); el.appendChild(b); };
      const lab = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.textContent = t; s.style.margin = '0 4px 0 8px'; el.appendChild(s); };
      lab('Sırala:'); mk('Skor', 'sort', 'score'); mk('RSI', 'sort', 'rsi'); mk('20G farkı', 'sort', 'vs20'); mk('A–Z', 'sort', 'az');
      lab('Göster:'); mk('Tümü', 'filter', ''); mk('Pozitif', 'filter', 'pos'); mk('Negatif', 'filter', 'neg'); mk('Aşırı satım', 'filter', 'os'); mk('Aşırı alım', 'filter', 'ob');
    });
    const view = () => {
      const st = state[id]; let r = prep(id);
      if (st.filter === 'pos') r = r.filter((x) => x.score >= 1); else if (st.filter === 'neg') r = r.filter((x) => x.score <= -1);
      else if (st.filter === 'os') r = r.filter((x) => isN(x.rsi) && x.rsi <= 30); else if (st.filter === 'ob') r = r.filter((x) => isN(x.rsi) && x.rsi >= 70);
      const by = { score: (a, b) => b.score - a.score || (b.rsi || 0) - (a.rsi || 0), rsi: (a, b) => (b.rsi || 0) - (a.rsi || 0), vs20: (a, b) => (b.vs20 || -999) - (a.vs20 || -999), az: (a, b) => a.symbol.localeCompare(b.symbol) }[st.sort];
      return r.sort(by);
    };
    dash.draw(k + '-grid', (el) => {
      el.replaceChildren(); const r = view();
      if (!prep(id).length) { const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = 'Isı haritası verisi henüz yok: ilk güncelleme Pazartesi 10:00 görevinde gelecek (data/' + id + '.txt).'; el.appendChild(p); return; }
      if (!r.length) { const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = 'Bu filtreye uyan hisse yok.'; el.appendChild(p); return; }
      r.forEach((x) => {
        const t = document.createElement('div'); t.className = 'ht-tile'; t.style.background = COLOR(x.score);
        t.title = x.symbol + (x.name ? ' · ' + x.name : '') + '\nFiyat ' + N(x.price) + ' · RSI ' + N(x.rsi, 1) + (x.zone ? ' (' + x.zone + ')' : '') + '\n20G ort. farkı ' + PC(x.vs20) + ' · 50G ' + PC(x.vs50) + '\nMACD histogram ' + N(x.macd_hist, 3) + ' · trend ' + x.trendTr + '\nSkor ' + (x.score > 0 ? '+' : '') + x.score + ' · ' + LABEL(x.score);
        const s = document.createElement('b'); s.textContent = x.symbol;
        const v = document.createElement('span'); v.textContent = 'RSI ' + N(x.rsi, 0);
        const z = document.createElement('i'); z.textContent = PC(x.vs20);
        t.append(s, v, z); if (x.zone) t.classList.add(x.rsi >= 70 ? 'ob' : 'os'); el.appendChild(t);
      });
    });
    dash.draw(k + '-tbl', (tb) => {
      tb.replaceChildren();
      view().forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
        const s = c(x.symbol, 'hi'); s.style.fontWeight = 700; c(x.name || '', 'mu').style.fontSize = '10.5px'; c(N(x.price), 'r yl');
        const rs = c(N(x.rsi, 1), 'r'); if (isN(x.rsi)) rs.classList.add(x.rsi >= 70 ? 'dn' : x.rsi <= 30 ? 'up' : 'x');
        const a = c(PC(x.vs20), 'r'); a.classList.toggle('up', x.vs20 > 0); a.classList.toggle('dn', x.vs20 < 0);
        const b = c(PC(x.vs50), 'r'); b.classList.toggle('up', x.vs50 > 0); b.classList.toggle('dn', x.vs50 < 0);
        const m = c(N(x.macd_hist, 3), 'r'); m.classList.toggle('up', x.macd_hist > 0); m.classList.toggle('dn', x.macd_hist < 0);
        c(x.trendTr, 'mu'); const sc = c((x.score > 0 ? '+' : '') + x.score + ' ' + LABEL(x.score), 'r'); sc.style.color = x.score > 0 ? 'var(--up)' : x.score < 0 ? 'var(--dn)' : 'var(--mu)'; });
    });
  });
})();
