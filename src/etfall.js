// Funds & ETFs › ETFA: every ETF of the portfolio tools' universe (data/etfall.json, scripts/etfall.py): US-listed ETFs with
// assets ≥ $300 mn plus every ETF followed elsewhere on the Funds & ETFs pages, and Borsa İstanbul ETFs. Refreshed each
// trading day. "+P" adds to the Markowitz / Monte Carlo basket, "+BL" to the Black-Litterman basket.
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const BN = (v) => !isN(v) ? '—' : v >= 1e12 ? '$' + N(v / 1e12, 2) + 'tn' : v >= 1e9 ? '$' + N(v / 1e9, 1) + 'bn' : '$' + N(v / 1e6, 0) + 'mn';
  const st = { d: null, err: '', mk: '', cls: '', q: '', sort: 'aum', dir: -1, page: 0, fol: null };
  const PER = 200; document.addEventListener('tt-data', () => { st.fol = null; });
  const COLS = [['s', 'Code'], ['n', 'Name'], ['m', 'Market'], ['cls', 'Asset class'], ['iss', 'Issuer'], ['aum', 'AUM'], ['er', 'Fee %'], ['px', 'Price'], ['d1', '1D'], ['w1', '1W'], ['m1', '1M'], ['m3', '3M'], ['ytd', 'YTD'], ['y1', '1Y'], ['dy', 'Div. yield %'], ['add', '']];
  const CN = { Hisse: 'Equity', 'Sabit getiri': 'Fixed income', Emtia: 'Commodity', 'Kripto & döviz': 'Crypto & FX', Alternatif: 'Alternative', 'Çok varlıklı': 'Multi-asset', 'Diğer': 'Other' }; // data keeps the Turkish keys
  const visible = () => { const h = document.querySelector('#funds .fsub[data-fn="ETFA"]'); return h && !h.hidden && !document.getElementById('funds').hidden; };
  const redraw = () => ['ea-k', 'ea-ctl', 'ea-head', 'ea-tbl', 'ea-pg'].forEach((n) => window.TTredraw && window.TTredraw(n));
  function load() {
    if (st.d || st.loading) return; st.loading = 1;
    fetch('data/etfall.json?v=' + new Date().toISOString().slice(0, 13), { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then((j) => { st.d = j; st.loading = 0; redraw(); }).catch((e) => { st.err = String(e.message || e); st.loading = 0; redraw(); });
  }
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#funds [data-fn="ETFA"]')) setTimeout(() => { load(); redraw(); }, 50); });
  const followed = () => {
    if (st.fol) return st.fol; const s = new Set(); const raw = window.TT_RAW || {};
    Object.keys(raw).filter((k) => /^etq\d$/.test(k)).forEach((k) => { const m = /symbols:\s*(.+)/.exec(raw[k] || ''); if (m) m[1].split(',').forEach((x) => s.add(x.trim())); });
    return (st.fol = s);
  };
  const rows = () => {
    if (!st.d) return []; const q = st.q.trim().toUpperCase();
    let r = st.d.rows.filter((x) => (!st.mk || x.m === st.mk) && (!st.cls || (x.cls || 'Diğer') === st.cls) && (!q || x.s.includes(q) || String(x.n || '').toUpperCase().includes(q) || String(x.iss || '').toUpperCase().includes(q)));
    const k = st.sort, d = st.dir; r = r.slice().sort((a, b) => { const x = a[k], y = b[k]; if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * d; });
    return r;
  };
  dash.draw('ea-k', (el) => {
    if (!st.d) { load(); el.innerHTML = '<div><div class="l">ETF</div><div class="v">' + (st.err ? 'no data' : 'loading…') + '</div><div class="c">' + (st.err || 'data/etfall.json') + '</div></div>'; return; }
    const R = st.d.rows, us = R.filter((x) => x.m === 'etf'), tr = R.filter((x) => x.m === 'bist'), f = followed(), nw = us.filter((x) => !f.has(x.s)).length;
    const aum = d3.sum(us, (x) => x.aum || 0), best = R.filter((x) => isN(x.ytd)).sort((a, b) => b.ytd - a.ytd)[0];
    el.innerHTML = [['ETFS', N(R.length, 0), us.length + ' US · ' + tr.length + ' BIST'], ['NOT IN MONITOR', N(nw, 0), 'US ETFs outside the ETF monitor'], ['TOTAL AUM (US)', BN(aum), 'ETFs on this list'], ['BEST YTD', best ? best.s : '—', best ? PC(best.ytd) + ' · ' + String(best.n || '').slice(0, 30) : ''], ['UPDATED', String(st.d.asof || '').slice(5).replace(/^(\d\d)-(\d\d)/, '$2.$1'), 'TradingView · İstanbul saati']]
      .map(([l, v, c]) => `<div><div class="l">${l}</div><div class="v">${v}</div><div class="c">${c}</div></div>`).join('');
  });
  dash.draw('ea-ctl', (el) => {
    el.replaceChildren(); if (!st.d) return;
    const b = (t, on, fn) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.setAttribute('aria-pressed', String(on)); x.onclick = fn; el.appendChild(x); };
    const lab = (t) => { const s = document.createElement('span'); s.className = 'mu'; s.style.margin = '0 4px 0 8px'; s.textContent = t; el.appendChild(s); };
    lab('Market:'); [['', 'All'], ['etf', 'US'], ['bist', 'BIST']].forEach(([v, t]) => b(t, st.mk === v, () => { st.mk = v; st.page = 0; redraw(); }));
    lab('Class:'); const sel = document.createElement('select'); const cls = Array.from(new Set(st.d.rows.map((x) => x.cls || 'Diğer'))).sort();
    sel.innerHTML = '<option value="">All</option>' + cls.map((c) => `<option value="${c}"${c === st.cls ? ' selected' : ''}>${CN[c] || c}</option>`).join(''); sel.onchange = () => { st.cls = sel.value; st.page = 0; redraw(); }; el.appendChild(sel);
    lab('Search:'); const q = Object.assign(document.createElement('input'), { type: 'text', value: st.q, placeholder: 'code / name / issuer' }); q.style.width = '130px';
    q.oninput = () => { st.q = q.value; st.page = 0; clearTimeout(q.__t); q.__t = setTimeout(() => ['ea-tbl', 'ea-pg'].forEach((n) => window.TTredraw(n)), 250); }; el.appendChild(q);
  });
  dash.draw('ea-head', (el) => {
    el.innerHTML = '<tr>' + COLS.map(([k, t]) => `<th data-k="${k}" class="${['s', 'n', 'm', 'cls', 'iss', 'add'].includes(k) ? '' : 'r'}" style="cursor:${k === 'add' ? 'default' : 'pointer'}">${t}${st.sort === k ? (st.dir < 0 ? ' ▼' : ' ▲') : ''}</th>`).join('') + '</tr>';
    el.onclick = (e) => { const th = e.target.closest('th'); if (!th || th.dataset.k === 'add') return; const k = th.dataset.k; if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = ['s', 'n', 'm', 'cls', 'iss', 'er'].includes(k) ? 1 : -1; } st.page = 0; ['ea-head', 'ea-tbl', 'ea-pg'].forEach((n) => window.TTredraw(n)); };
  });
  dash.draw('ea-tbl', (tb) => {
    tb.replaceChildren(); if (!st.d) return; const r = rows().slice(st.page * PER, st.page * PER + PER), f = followed();
    r.forEach((x) => {
      const tr = tb.insertRow();
      COLS.forEach(([c]) => {
        const td = tr.insertCell(), v = x[c];
        if (c === 'add') {
          const on = window.MPT && window.MPT.has(x.s, x.m), onb = window.BL && window.BL.has(x.s);
          td.innerHTML = `<button type="button" data-a="p" title="Add to the Markowitz / Monte Carlo basket" style="font:inherit;background:none;border:1px solid #333;color:${on ? '#2ee66b' : '#ffa028'};cursor:pointer;padding:0 4px">${on ? '✓P' : '+P'}</button> <button type="button" data-a="b" title="Add to the Black-Litterman basket" style="font:inherit;background:none;border:1px solid #333;color:${onb ? '#2ee66b' : '#3cc8f0'};cursor:pointer;padding:0 4px">${onb ? '✓BL' : '+BL'}</button>`;
          td.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'p' && window.MPT) { window.MPT.add(x.s, x.m); b.textContent = '✓P'; } if (b.dataset.a === 'b' && window.BL) { window.BL.add(x.s, x.m); b.textContent = '✓BL'; } b.style.color = '#2ee66b'; };
          return;
        }
        if (c === 's') { td.textContent = x.s; td.className = 'hi'; td.style.cursor = 'pointer'; td.title = 'Open in TradingView'; td.onclick = () => window.open(x.m === 'bist' ? 'https://www.tradingview.com/symbols/BIST-' + x.s + '/' : 'https://www.tradingview.com/symbols/' + (x.x || 'AMEX') + '-' + x.s.replace('.', '_') + '/', '_blank', 'noopener'); if (!f.has(x.s) && x.m === 'etf') { const i = document.createElement('i'); i.textContent = ' new'; i.style.cssText = 'color:#2ee66b;font-size:9px;font-style:normal'; td.appendChild(i); } return; }
        if (c === 'n' || c === 'iss' || c === 'cls') { td.textContent = (c === 'cls' && CN[v]) || v || '—'; td.className = 'mu'; td.style.cssText = 'max-width:' + (c === 'n' ? 260 : 140) + 'px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; td.title = v || ''; return; }
        if (c === 'm') { td.textContent = x.m === 'bist' ? 'BIST' : 'US'; td.className = 'mu'; return; }
        td.className = 'r';
        if (c === 'aum') td.textContent = x.m === 'bist' ? BN(v).replace('$', '₺') : BN(v); else if (c === 'px') td.textContent = N(v, 2); else if (c === 'er' || c === 'dy') td.textContent = isN(v) ? N(v, 2) : '—';
        else { td.textContent = PC(v); if (isN(v)) td.classList.add(v > 0 ? 'up' : v < 0 ? 'dn' : 'mu'); }
      });
    });
  });
  dash.draw('ea-pg', (el) => {
    el.replaceChildren(); if (!st.d) return; const n = rows().length, tot = Math.max(1, Math.ceil(n / PER));
    const s = document.createElement('span'); s.className = 'mu'; s.textContent = `${N(n, 0)} ETFs · page ${st.page + 1}/${tot} `; el.appendChild(s);
    [['‹ previous', -1], ['next ›', 1]].forEach(([t, d]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'font:inherit;font-size:11px;background:#141414;color:var(--mu);border:1px solid #2a2a2a;padding:2px 8px;margin-left:4px;cursor:pointer'; b.onclick = () => { const p = st.page + d; if (p >= 0 && p < tot) { st.page = p; ['ea-tbl', 'ea-pg'].forEach((k) => window.TTredraw(k)); } }; el.appendChild(b); });
  });
  setInterval(() => { if (visible() && st.d) { st.d = null; load(); } }, 30 * 60e3);
})();
