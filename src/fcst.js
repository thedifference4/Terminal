// A · ANALYSIS › FCST: forecast building blocks. What has driven a company's (or a sector's) revenue — market volume,
// prices, inflation, its share of the sector — and where the drivers point next; margins against the company's own
// history and its peers; a five-year revenue and EBITDA path built from those blocks.
// Data: data/dcf/vc.json (revenue, growth, margins: scripts/valcr.py) and data/dcf/drv.json (scripts/drivers.py: TÜİK,
// BKM card spending and TCMB series via EVDS for Türkiye, FRED for the US; industry → driver map).
(function () {
  'use strict';
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LOC = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''], minus: '−' });
  const nf = (v, d) => isN(v) ? LOC.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const pc = (v, d) => isN(v) ? '%' + nf(v, d == null ? 1 : d) : '—';
  const sg = (v, d) => isN(v) ? (v > 0 ? '+' : '') + nf(v, d == null ? 1 : d) : '—';
  const mn = (v) => isN(v) ? nf(v, Math.abs(v) >= 1e4 ? 0 : 1) : '—';
  const tone = (v) => !isN(v) ? '' : v > 0 ? 'up' : v < 0 ? 'dn' : '';
  const mean = (a) => { const v = a.filter(isN); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
  const med = (a) => { const v = a.filter(isN).sort((p, q) => p - q); return v.length ? v[v.length >> 1] : null; };
  const C = ['#ffa028', '#3cc8f0', '#c86bff', '#5ad27a', '#ff6b9a', '#e8e8e8'];
  const S = { d: null, v: null, m: 'BIST', sec: '', q: '', subj: null, sel: [], lag: 0, proj: null, mt: 'own5' };
  try { const o = JSON.parse(sessionStorage.getItem('fc-state') || 'null'); if (o) { S.lag = o.lag || 0; S.mt = o.mt || 'own5'; S.want = o.k; } } catch (e) { /* ignore */ }
  try { const o = JSON.parse(sessionStorage.getItem('an-dcf-state') || 'null'); if (o && o.sym && !S.want) S.want = o.sym; } catch (e) { /* ignore */ }
  const save = () => { try { sessionStorage.setItem('fc-state', JSON.stringify({ k: S.subj && S.subj.k, lag: S.lag, mt: S.mt })); } catch (e) { /* ignore */ } };
  const Y = () => S.v.years, LT = () => S.v.years.length;  // vc arrays: one slot per FY, then LTM
  const xOf = (y) => new Date(Date.UTC(y, 11, 31));
  const CSS = `.fc-tb td.r,.fc-tb th.r{text-align:right}.fc-tb input{font:inherit;font-size:11px;width:56px;background:#000;color:var(--yl);border:1px solid #3a3a3a;padding:1px 3px;text-align:right}
.fc-tb tr.sel td{background:#1d1505}.fc-tb td.k{color:var(--mu);font-size:10px}.fc-ctl{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:11px;margin-bottom:4px}
.fc-ctl select{font:inherit;font-size:11px;background:#000;color:var(--yl);border:1px solid #3a3a3a;padding:2px 4px}`;

  // ---------------------------------------------------------------- data
  dash.draw('fc-root', (el) => {
    if (el.firstChild && S.v) { if (S.subj) draw(); return; }
    if (window.TTvcCSS && !document.getElementById('vc-css')) { const st = document.createElement('style'); st.id = 'vc-css'; st.textContent = window.TTvcCSS; document.head.appendChild(st); }
    if (!document.getElementById('fc-css')) { const st = document.createElement('style'); st.id = 'fc-css'; st.textContent = CSS; document.head.appendChild(st); }
    el.innerHTML = '<div class="vc-grid"><div class="pn vc-pick"><h2><span class="n">FCST</span>Company or sector</h2><div class="bd" id="fc-pick">loading…</div></div><div id="fc-main"></div></div>';
    const v = new Date().toISOString().slice(0, 13);
    Promise.all([fetch('data/dcf/vc.json?v=' + v).then((r) => r.json()), fetch('data/dcf/drv.json?v=' + v).then((r) => r.ok ? r.json() : null).catch(() => null)]).then(([vc, drv]) => {
      Object.values(vc.co).forEach((c) => { if (c.o) { [...vc.keys, ...vc.amt].forEach((k) => { if (c[k]) c[k] = Array(c.o).fill(null).concat(c[k]); }); delete c.o; } });
      S.v = vc; S.d = drv || { tr: {}, us: {}, map: [], sec: {}, exp: {} };
      const k = S.want; if (k && vc.co[k] && !vc.co[k].fin) openCo(k); else if (k && vc.agg[k]) openGrp(k); else { pick(); openGrp('BIST'); }
    }).catch((e) => { $('#fc-pick').innerHTML = `<p class="note">No data yet (${esc(e.message)}).</p>`; });
  });
  const members = (m, sec) => Object.entries(S.v.co).filter(([, c]) => c.m === m && !c.fin && (!sec || c.sec === sec));
  const lastI = (a) => { for (let i = (a || []).length - 1; i >= 0; i--) if (isN(a[i])) return i; return -1; };
  const lastV = (a) => { const i = lastI(a); return i < 0 ? null : a[i]; };
  const dset = () => S.d[S.subj.m === 'BIST' ? 'tr' : 'us'] || {};
  const yr = (i) => i === LT() ? 'LTM' : 'FY' + String(Y()[i]).slice(2);

  function pick() {
    const fold = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
    const q = fold(S.q), secs = [...new Set(members(S.m).map(([, c]) => c.sec).filter(Boolean))].sort();
    const list = members(S.m, S.sec).filter(([s, c]) => !q || fold(s).includes(q) || fold(c.n).includes(q)).sort((a, b) => (b[1].mc || 0) - (a[1].mc || 0));
    const on = S.subj && S.subj.t === 'co' ? S.subj.k : null;
    $('#fc-pick').innerHTML = `<div class="vc-seg">${['BIST', 'US'].map((m) => `<button data-m="${m}" aria-pressed="${S.m === m}">${m === 'BIST' ? 'Borsa İstanbul' : 'US'}</button>`).join('')}</div>
      <select id="fc-sec"><option value="">All sectors</option>${secs.map((s) => `<option${s === S.sec ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
      ${S.sec ? `<button class="vc-btn" data-g="${S.m}|${esc(S.sec)}">▸ Analyse the sector: ${esc(S.sec)}</button>` : `<button class="vc-btn" data-g="${S.m}">▸ Analyse the whole exchange</button>`}
      <input id="fc-q" placeholder="search company / ticker" value="${esc(S.q)}">
      <div class="vc-list">${list.slice(0, 400).map(([s, c]) => `<div data-s="${s}"${s === on ? ' class="on"' : ''} title="${esc(c.n)} · ${esc(c.ind || c.sec)}"><b>${s}</b><span>${esc(c.n)}</span><i class="${tone(lastV(c.g_r))}">${pc(lastV(c.g_r), 0)}</i></div>`).join('')}</div>
      <p class="note" style="margin-top:4px">Right column: latest real revenue growth.</p>`;
    const P = $('#fc-pick');
    P.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { S.m = b.dataset.m; S.sec = ''; pick(); openGrp(S.m); }; });
    $('#fc-sec').onchange = (e) => { S.sec = e.target.value; pick(); openGrp(S.sec ? S.m + '|' + S.sec : S.m); };
    P.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => openGrp(b.dataset.g); });
    const qi = $('#fc-q'); qi.oninput = () => { S.q = qi.value; const pos = qi.selectionStart; pick(); const n = $('#fc-q'); n.focus(); n.setSelectionRange(pos, pos); };
    P.querySelectorAll('.vc-list [data-s]').forEach((r) => { r.onclick = () => openCo(r.dataset.s); });
  }

  // ---------------------------------------------------------------- subject: the series every panel uses
  function suggested(m, ind, sec) {
    const side = m === 'BIST' ? 'tr' : 'us', il = String(ind || '').toLowerCase();
    const hit = (S.d.map || []).find((r) => r.k.some((k) => il.includes(k)));
    const ids = (hit ? hit[side] : (S.d.sec[sec] || {})[side]) || [];
    const inf = S.d.infl && S.d.infl[side];
    return ids.filter((id) => dset()[id] && id !== inf);  // general CPI is the deflator, not a driver
  }
  function openCo(sym) {
    const c = S.v.co[sym]; if (!c) return;
    if (S.m !== c.m) { S.m = c.m; S.sec = ''; }
    S.subj = { t: 'co', k: sym, m: c.m, n: c.n, sec: c.sec, ind: c.ind, cur: c.cur || (c.m === 'BIST' ? 'TRY' : 'USD'), rev: c.rev, g: c.g, gr: c.g_r, em: c.em, om: c.om, grp: S.v.agg[c.m + '|' + c.sec] };
    start();
  }
  function openGrp(k) {
    const a = S.v.agg[k]; if (!a) return;
    const [m, sec] = k.split('|'); S.m = m;
    // sector revenue growth: aggregate (sum of members), margins: median company
    S.subj = { t: 'grp', k, m, n: sec || (m === 'BIST' ? 'Borsa İstanbul' : 'US') + ' · all companies', sec: sec || '', ind: '', cur: m === 'BIST' ? 'TRY' : 'USD', rev: a.sum.rev, g: null, gr: a.sum.g, em: a.med.em, om: a.med.om, grp: sec ? S.v.agg[m] : null, a };
    start();
  }
  function start() {
    const s = S.subj;
    // real growth for the US from actual CPI (valcr uses a flat 2.3%), Türkiye as valcr computed it (IAS 29 aware)
    const D = dset(), cpi = D[S.d.infl ? S.d.infl[s.m === 'BIST' ? 'tr' : 'us'] : ''];
    s.cpi = cpi ? cpi.y : {};
    s.real = Y().map((y, i) => {
      if (s.m === 'US' && s.t === 'co' && isN(s.g && s.g[i]) && isN(s.cpi[y])) return ((1 + s.g[i] / 100) / (1 + s.cpi[y] / 100) - 1) * 100;
      return s.gr ? s.gr[i] : null;
    });
    s.sug = suggested(s.m, s.ind, s.sec);
    const inf = S.d.infl && S.d.infl[s.m === 'BIST' ? 'tr' : 'us'];
    s.stats = Object.keys(D).filter((id) => id !== inf).map((id) => stat(id)).filter((o) => o.n >= 5);
    const strong = s.stats.filter((o) => !s.sug.includes(o.id) && o.r > 0.5 && o.n >= 7).sort((a, b) => b.r2 - a.r2).slice(0, 4).map((o) => o.id);  // positive links only: with so few years a negative fit is mostly chance
    s.strong = strong;
    S.sel = (s.sug.length ? s.sug : strong).slice(0, 2);
    S.proj = null; save(); pick(); layout(); draw();
  }
  // driver growth in real terms: volume as is, nominal values and prices deflated by general CPI
  function dReal(id) {
    const D = dset(), o = D[id]; if (!o) return {};
    const out = {};
    Object.entries(o.y).forEach(([y, g]) => { const p = S.subj.cpi[y]; out[y] = o.k === 'v' ? g : isN(p) ? ((1 + g / 100) / (1 + p / 100) - 1) * 100 : null; });
    return out;
  }
  function dTTM(id) {
    const D = dset(), o = D[id], p = D[S.d.infl[S.subj.m === 'BIST' ? 'tr' : 'us']];
    if (!o || !isN(o.ttm)) return null;
    return o.k === 'v' || !p || !isN(p.ttm) ? o.ttm : ((1 + o.ttm / 100) / (1 + p.ttm / 100) - 1) * 100;
  }
  function stat(id) {
    const x = dReal(id), s = S.subj, pts = [];
    Y().forEach((y, i) => { const xv = x[y - S.lag]; if (isN(s.real[i]) && isN(xv) && Math.abs(s.real[i]) < 150) pts.push([xv, s.real[i]]); });
    const n = pts.length; if (n < 3) return { id, n };
    const mx = mean(pts.map((p) => p[0])), my = mean(pts.map((p) => p[1]));
    let sxx = 0, sxy = 0, syy = 0; pts.forEach(([a, b]) => { sxx += (a - mx) ** 2; sxy += (a - mx) * (b - my); syy += (b - my) ** 2; });
    const beta = sxx > 0 ? sxy / sxx : null, r = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
    return { id, n, r, r2: isN(r) ? r * r : 0, beta, alpha: isN(beta) ? my - beta * mx : null };
  }

  // ---------------------------------------------------------------- layout
  function layout() {
    const s = S.subj, D = dset();
    const iR = lastI(s.real), r3 = mean(s.real.slice(Math.max(0, iR - 2), iR + 1)), r10 = mean(s.real.slice(Math.max(0, iR - 9), iR + 1));
    const em = lastV(s.em), em5 = mean((s.em || []).slice(Math.max(0, lastI(s.em) - 4), lastI(s.em) + 1)), emS = s.grp ? lastV(s.grp.med.em) : null;
    const best = s.stats.filter((o) => o.r > 0 && o.n >= 7).sort((a, b) => b.r2 - a.r2)[0];
    $('#fc-main').innerHTML = `<div class="vc-hd"><span class="t">${esc(s.t === 'co' ? s.k : s.n)}</span><span>${esc(s.t === 'co' ? s.n : '')}</span><span class="s">${esc(s.sec)}${s.ind ? ' · ' + esc(s.ind) : ''} · ${s.m === 'BIST' ? 'Borsa İstanbul' : 'US'}</span>${s.t === 'co' ? `<span class="s" style="margin-left:auto"><a href="#analiz/VCR&vcr=${esc(s.k)}">VCR →</a> · <a href="#analiz/DCF&dcf=${esc(s.k)}">DCF →</a></span>` : ''}</div>
      <div class="kv">${[['REVENUE ' + (lastI(s.rev) === LT() ? 'LTM' : 'FY'), mn(lastV(s.rev)), s.cur + ' mn' + (s.t === 'grp' ? ', sum' : '')],
        ['REAL GROWTH, LAST', pc(s.real[iR]), iR >= 0 ? yr(iR) : '', tone(s.real[iR])], ['REAL GROWTH, 3Y AVG', pc(r3), '10y avg ' + pc(r10), tone(r3)],
        ['EBITDA MARGIN', pc(em), 'own 5y avg ' + pc(em5) + (isN(emS) ? ' · sector median ' + pc(emS) : '')],
        ['STRONGEST LINK', best ? esc(D[best.id].n) : '—', best ? 'r ' + nf(best.r, 2) + ' · R² ' + nf(best.r2, 2) + ' · ' + best.n + ' years' : 'needs 5+ years of driver data'],
        ['DATA', S.d.asof ? S.d.asof.slice(0, 10) : '—', (s.m === 'BIST' ? 'TÜİK · BKM · TCMB via EVDS' : 'FRED') + ' · statements to FY' + Y()[Math.max(0, lastI(s.rev.slice(0, LT())))]]]
        .map(([l, v, c, t]) => `<div><div class="l">${l}</div><div class="v ${t || ''}">${v}</div><div class="c">${c}</div></div>`).join('')}</div>
      ${Object.keys(D).length ? '' : '<p class="note" style="color:var(--am)">Driver series are still being downloaded (EVDS / FRED workflows): the panels below fill in when data/dcf/drv.json has them.</p>'}
      <div class="pn" style="margin-top:4px"><h2><span class="n">FC 1</span>What drove revenue<span class="s">real growth, % a year · company vs the drivers you tick below</span></h2><div class="bd">
        <div class="fc-ctl">Lag: <select id="fc-lag"><option value="0"${S.lag === 0 ? ' selected' : ''}>same year</option><option value="1"${S.lag === 1 ? ' selected' : ''}>driver one year earlier</option></select><span class="mu">Every series in real terms: volumes as published, values and prices deflated by general CPI (relative price).</span></div>
        <div class="tt-chart" id="fc-c1" style="min-height:260px"></div><div class="tw" id="fc-score"></div></div></div>
      <div class="vc-g2" style="margin-top:4px">
        <div class="pn"><h2><span class="n">FC 2</span>Price and volume<span class="s">nominal growth = inflation × real growth</span></h2><div class="bd"><div class="tt-chart" id="fc-c2" style="min-height:240px"></div><p class="note" id="fc-n2"></p></div></div>
        <div class="pn"><h2><span class="n">FC 3</span>${s.t === 'co' ? 'Share of its sector' : 'Share of the exchange'}<span class="s">revenue ÷ sector revenue (companies in this terminal)</span></h2><div class="bd"><div class="tt-chart" id="fc-c3" style="min-height:240px"></div><p class="note" id="fc-n3"></p></div></div>
      </div>
      <div class="vc-g2" style="margin-top:4px">
        <div class="pn"><h2><span class="n">FC 4</span>Margins<span class="s">EBITDA and EBIT margin vs sector median and quartiles</span></h2><div class="bd"><div class="tt-chart" id="fc-c4" style="min-height:240px"></div><div class="tw" id="fc-mt"></div></div></div>
        <div class="pn"><h2><span class="n">FC 5</span>Peers<span class="s">same industry (else sector), largest first</span></h2><div class="bd"><div class="tw" id="fc-peer"></div></div></div>
      </div>
      <div class="pn" style="margin-top:4px"><h2><span class="n">FC 6</span>Where it goes: five-year build<span class="s">real growth = α + β × driver · nominal = real × inflation · EBITDA = revenue × margin path</span></h2><div class="bd"><div id="fc-proj"></div><div class="tt-chart" id="fc-c6" style="min-height:240px"></div></div></div>`;
    $('#fc-lag').onchange = (e) => { S.lag = +e.target.value; save(); start(); };
  }

  // ---------------------------------------------------------------- panels
  const ln = (name, color, pts, o) => Object.assign({ name, color, width: 1.6, values: pts }, o || {});
  const ser = (arr) => Y().map((y, i) => ({ x: xOf(y), y: arr[i] })).filter((p) => isN(p.y));
  const serY = (obj) => Object.entries(obj || {}).map(([y, v]) => ({ x: xOf(+y), y: v })).filter((p) => isN(p.y) && +p.x >= +xOf(Y()[0]));
  const chart = (id, ss, o) => { const el = $(id); if (!el) return; const s2 = ss.filter((x) => x.values.length); if (!s2.length) { el.innerHTML = '<p class="note">Not enough history.</p>'; return; }
    const xs = [...new Set(s2.flatMap((x) => x.values.map((p) => +p.x)))].sort((a, b) => a - b).map((t) => new Date(t));
    TT.chart(el, s2, Object.assign({ xTicks: xs.length > 14 ? xs.filter((x, i) => (xs.length - 1 - i) % 2 === 0) : xs, xTickFmt: (x) => String(x.getUTCFullYear()), yFmt: (v) => nf(v, 0) + '%', tipFmt: (v) => pc(v), height: 250 }, o || {})); };

  function draw() {
    const s = S.subj, D = dset();
    // FC 1
    chart('#fc-c1', [ln((s.t === 'co' ? s.k : 'Sector') + ' real revenue growth', C[0], ser(s.real).map((p) => ({ x: p.x, y: Math.max(-60, Math.min(120, p.y)) })), { width: 2.6, dots: true }),
      ...S.sel.map((id, j) => ln(D[id].n + (S.lag ? ' (t−1)' : ''), C[j + 1], serY(Object.fromEntries(Object.entries(dReal(id)).map(([y, v]) => [+y + S.lag, v]))), { dots: true }))], { refs: [{ y: 0, label: '', color: '#666' }] });
    const rows = [...s.sug.map((id) => ({ id, tag: 'suggested' })), ...s.strong.map((id) => ({ id, tag: 'statistical' }))];
    const st = Object.fromEntries(s.stats.map((o) => [o.id, o]));
    const r5 = (id) => { const x = dReal(id); return mean(Object.entries(x).filter(([y]) => +y >= Y()[lastI(s.real)] - 4).map(([, v]) => v)); };
    $('#fc-score').innerHTML = rows.length ? `<table class="tb vc-tb fc-tb" style="margin-top:6px"><tr><th></th><th>Driver</th><th>Why</th><th class="r">Years</th><th class="r">Corr.</th><th class="r">β</th><th class="r">R²</th><th class="r">Last FY, real</th><th class="r">5y avg</th><th class="r">Last 12m</th></tr>
      ${rows.map(({ id, tag }) => { const o = st[id] || {}, d = D[id], x = dReal(id), ly = Math.max(...Object.keys(x).map(Number).filter((y) => isN(x[y])));
        return `<tr${S.sel.includes(id) ? ' class="sel"' : ''}><td><input type="checkbox" data-id="${id}"${S.sel.includes(id) ? ' checked' : ''} style="width:auto"></td><td>${esc(d.n)}</td><td class="k">${tag} · ${{ v: 'volume', n: 'value', p: 'price' }[d.k]}</td><td class="r">${o.n || 0}</td><td class="r ${tone(o.r)}">${nf(o.r, 2)}</td><td class="r">${nf(o.beta, 2)}</td><td class="r">${nf(o.r2, 2)}</td><td class="r">${isFinite(ly) ? pc(x[ly]) + ' <span class="mu">' + ly + '</span>' : '—'}</td><td class="r">${pc(r5(id))}</td><td class="r">${pc(dTTM(id))} <span class="mu">${(d.last || '').slice(0, 7)}</span></td></tr>`; }).join('')}
      <tr><td></td><td colspan="9"><select id="fc-add"><option value="">+ add any series…</option>${Object.entries(D).sort((a, b) => a[1].n.localeCompare(b[1].n)).map(([id, d]) => `<option value="${id}">${esc(d.n)}</option>`).join('')}</select></td></tr></table>
      <p class="note">β: real revenue growth per 1 point of real driver growth, from yearly data (OLS); corr. and R² say how closely they moved. "Suggested" series come from the industry map, "statistical" ones are the closest fits among all ${Object.keys(D).length} series. With 10–15 yearly points a high R² can be chance: trust a link that also makes economic sense. Last 12m: the newest monthly / weekly data against the 12 months before — the earliest read on the coming year.</p>`
      : '<p class="note">No driver series for this market yet.</p>';
    document.querySelectorAll('#fc-score [data-id]').forEach((b) => { b.onchange = () => { const id = b.dataset.id; S.sel = b.checked ? [...S.sel.filter((x) => x !== id), id].slice(-4) : S.sel.filter((x) => x !== id); S.proj = null; draw(); }; });
    const add = $('#fc-add'); if (add) add.onchange = () => { const id = add.value; if (!id) return; if (!s.sug.includes(id) && !s.strong.includes(id)) s.strong.push(id); S.sel = [...S.sel.filter((x) => x !== id), id].slice(-4); S.proj = null; draw(); };
    // FC 2: nominal = CPI × real; the first ticked price series shows the item's own price
    const pid = S.sel.find((id) => D[id] && D[id].k === 'p') || s.sug.find((id) => D[id] && D[id].k === 'p');
    const nom = s.t === 'co' ? s.g : Y().map((y, i) => isN(s.real[i]) && isN(s.cpi[y]) ? ((1 + s.real[i] / 100) * (1 + s.cpi[y] / 100) - 1) * 100 : null);
    const cap = (a) => a.map((p) => ({ x: p.x, y: Math.max(-60, Math.min(150, p.y)) }));
    chart('#fc-c2', [ln('Nominal revenue growth', C[0], cap(ser(nom)), { width: 2.4, dots: true }), ln('General CPI', C[5], serY(s.cpi), { dash: true }), ln('Real revenue growth', C[1], cap(ser(s.real)), { dots: true }),
      ...(pid ? [ln(D[pid].n, C[2], serY(D[pid].y), { dash: true })] : [])], { refs: [{ y: 0, label: '', color: '#666' }] });
    const iL = lastI(nom), yL = Y()[iL];
    $('#fc-n2').innerHTML = iL >= 0 ? `${yr(iL)}: nominal ${pc(nom[iL])} = inflation ${pc(s.cpi[yL])} and real ${pc(s.real[iL])}${pid && isN(D[pid].y[yL]) ? `. Against its own price index (${esc(D[pid].n)} ${pc(D[pid].y[yL])}) the volume change was about ${pc(((1 + nom[iL] / 100) / (1 + D[pid].y[yL] / 100) - 1) * 100)}` : ''}. ${s.m === 'BIST' ? 'TRY: from FY2023 statements are inflation-adjusted (IAS 29), so growth there is already close to real; FY2022–23 are left out.' : ''}`
      : '';
    // FC 3: share of the sector
    const G = s.t === 'co' ? s.grp : s.grp, gs = G ? G.sum.rev : null;
    const share = gs ? Y().map((y, i) => isN(s.rev[i]) && isN(gs[i]) && gs[i] > 0 ? s.rev[i] / gs[i] * 100 : null) : [];
    chart('#fc-c3', [ln('Share of ' + (s.t === 'co' ? 'sector' : 'exchange') + ' revenue', C[0], ser(share), { width: 2.4, dots: true }),
      ...(G ? [ln((s.t === 'co' ? 'Sector' : 'Exchange') + ' real growth (aggregate)', C[1], cap(ser(G.sum.g)), { dots: true }), ln('Own real growth', C[2], cap(ser(s.real)), { dash: true })] : [])],
    { yFmt: (v) => nf(v, 0) + '%' });
    const i3 = lastI(share);
    $('#fc-n3').innerHTML = i3 >= 0 ? `Share ${pc(share[i3])} in ${yr(i3)}${i3 >= 5 && isN(share[i3 - 5]) ? ` vs ${pc(share[i3 - 5])} five years earlier: ${share[i3] > share[i3 - 5] * 1.05 ? '<span class="up">gaining share</span>' : share[i3] < share[i3 - 5] * 0.95 ? '<span class="dn">losing share</span>' : 'holding its share'}` : ''}. Market = the companies of the same sector in this terminal, not the whole economy; acquisitions and listings move it too.` : 'Needs sector revenue data.';
    margins(); peers(); proj();
  }

  function margins() {
    const s = S.subj, G = s.grp && s.t === 'co' ? s.grp : s.t === 'grp' ? s.a : null;
    const q = (k, t) => G && G[t] && G[t][k] ? G[t][k] : [];
    chart('#fc-c4', [ln('EBITDA margin', C[0], ser(s.em || []), { width: 2.6, dots: true }), ln('EBIT margin', C[1], ser(s.om || []), { dots: true }),
      ...(G ? [ln(s.t === 'co' ? 'Sector median EBITDA' : 'Q1–Q3 EBITDA', C[5], ser(s.t === 'co' ? q('em', 'med') : q('em', 'q3')), { dash: true }), ln(s.t === 'co' ? 'Sector Q1' : 'Q1', '#555', ser(q('em', 'q1')), { dash: true, width: 1 }), ln(s.t === 'co' ? 'Sector Q3' : 'Q3', '#555', ser(q('em', 'q3')), { dash: true, width: 1 })] : [])],
    { yFmt: (v) => nf(v, 0) + '%' });
    const avg = (a, n) => { const i = lastI(a); return i < 0 ? null : mean(a.slice(Math.max(0, i - n + 1), i + 1)); };
    const rowsM = [['EBITDA margin', s.em || [], 'em'], ['EBIT margin', s.om || [], 'om']];
    $('#fc-mt').innerHTML = `<table class="tb vc-tb fc-tb" style="margin-top:6px"><tr><th></th><th class="r">Latest</th><th class="r">3y avg</th><th class="r">5y avg</th><th class="r">10y avg</th><th class="r">Min–max</th>${G ? '<th class="r">Sector median</th>' : ''}</tr>
      ${rowsM.map(([l, a, k]) => { const v = a.filter(isN); return `<tr><td>${l}</td><td class="r"><b>${pc(lastV(a))}</b></td><td class="r">${pc(avg(a, 3))}</td><td class="r">${pc(avg(a, 5))}</td><td class="r">${pc(avg(a, 10))}</td><td class="r">${v.length ? pc(Math.min(...v), 0) + ' – ' + pc(Math.max(...v), 0) : '—'}</td>${G ? `<td class="r">${pc(lastV(q(k, 'med')))}</td>` : ''}</tr>`; }).join('')}</table>
      <p class="note">EBITDA = operating profit + depreciation & amortisation (cash-flow statement). A margin far above its own history or its peers needs a reason to last: pricing power, scale, a one-off. FC 6 can fade it towards the 5-year average or the sector median.</p>`;
  }

  function peers() {
    const s = S.subj, el = $('#fc-peer'); if (!el) return;
    let ps = Object.entries(S.v.co).filter(([, c]) => c.m === s.m && !c.fin && (s.ind ? c.ind === s.ind : c.sec === s.sec || !s.sec));
    if (s.t === 'co' && ps.length < 4) ps = Object.entries(S.v.co).filter(([, c]) => c.m === s.m && !c.fin && c.sec === s.sec);
    ps = ps.sort((a, b) => (b[1].mc || 0) - (a[1].mc || 0)).slice(0, 14);
    const avg = (a, n) => { const i = lastI(a); return i < 0 ? null : mean(a.slice(Math.max(0, i - n + 1), i + 1)); };
    const rows = ps.map(([k, c]) => ({ k, n: c.n, rev: lastV(c.rev), g3: avg(c.g_r, 3), em: lastV(c.em), em5: avg(c.em || [], 5), om: lastV(c.om), roic: lastV(c.roic_r) }));
    const md = (f) => med(rows.map((r) => r[f]));
    el.innerHTML = rows.length ? `<table class="tb vc-tb fc-tb"><tr><th>Company</th><th class="r">Revenue, mn</th><th class="r">Real growth 3y</th><th class="r">EBITDA m.</th><th class="r">EBITDA 5y</th><th class="r">EBIT m.</th><th class="r">ROIC real</th></tr>
      ${rows.map((r) => `<tr data-s="${r.k}"${s.k === r.k ? ' class="sel"' : ''}><td><b>${r.k}</b> <span class="mu">${esc((r.n || '').slice(0, 14))}</span></td><td class="r">${mn(r.rev)}</td><td class="r ${tone(r.g3)}">${pc(r.g3)}</td><td class="r">${pc(r.em)}</td><td class="r">${pc(r.em5)}</td><td class="r">${pc(r.om)}</td><td class="r">${pc(r.roic)}</td></tr>`).join('')}
      <tr class="tot"><td>Median</td><td></td><td class="r">${pc(md('g3'))}</td><td class="r">${pc(md('em'))}</td><td class="r">${pc(md('em5'))}</td><td class="r">${pc(md('om'))}</td><td class="r">${pc(md('roic'))}</td></tr></table>
      <p class="note">${s.ind ? 'Industry: ' + esc(s.ind) + '. ' : ''}Click a row to open it. Revenue in each company's reporting currency, latest year or LTM.</p>` : '<p class="note">No peers in this terminal.</p>';
    el.querySelectorAll('tr[data-s]').forEach((r) => { r.onclick = () => openCo(r.dataset.s); });
  }

  // ---------------------------------------------------------------- FC 6: five-year build
  function proj() {
    const s = S.subj, D = dset(), el = $('#fc-proj'); if (!el) return;
    const id = S.sel[0], st = id ? s.stats.find((o) => o.id === id) : null;
    const iB = lastI(s.rev), base = s.rev[iB];
    if (!isN(base)) { el.innerHTML = '<p class="note">No revenue base.</p>'; return; }
    if (!S.proj || S.proj.id !== id) {
      // defaults: driver path = last 12 months, then its 5-year average; β, α from the fit only when it is meaningful
      const x = id ? dReal(id) : {}, xs = Object.entries(x).filter(([, v]) => isN(v)).sort((a, b) => a[0] - b[0]).slice(-5).map(([, v]) => v);
      const d5 = isN(mean(xs)) ? mean(xs) : 0, tt = id ? dTTM(id) : null;
      // long run: a driver cannot outgrow the economy for ever — fade from its latest reading to trend GDP growth by year 5
      const gL = s.m === 'BIST' ? (isN((S.d.exp.tr || {}).gdp_ny) ? Math.min(4, S.d.exp.tr.gdp_ny) : 3.5) : 2, x0 = isN(tt) ? tt : d5;
      const xpath = [0, 1, 2, 3, 4].map((k) => x0 + (gL - x0) * k / 4);
      const ok = st && st.n >= 5 && st.r2 >= 0.2 && isN(st.beta);
      const b = ok ? Math.max(0, Math.min(3, st.beta)) : 1;
      const own = mean(s.real.slice(Math.max(0, lastI(s.real) - 4), lastI(s.real) + 1));
      const a = Math.max(-5, Math.min(5, ok ? st.alpha * 0.5 : isN(own) ? (own - b * d5) * 0.5 : 0));  // half of the historical excess growth persists, at most ±5 pp
      const ex = S.d.exp || {}, tr = s.m === 'BIST', e = tr ? ex.tr || {} : ex.us || {};
      const inf = tr ? [e.cpi_12m, e.cpi_24m, null, null, e.cpi_5y] : [2.5, 2.4, 2.3, 2.3, 2.3];
      if (tr) { const a0 = isN(e.cpi_24m) ? e.cpi_24m : 20, a4 = isN(e.cpi_5y) ? e.cpi_5y : 10; inf[0] = isN(inf[0]) ? inf[0] : a0; inf[1] = a0; inf[2] = a0 + (a4 - a0) / 3; inf[3] = a0 + 2 * (a4 - a0) / 3; inf[4] = a4; }
      const avg5 = (arr) => { const i = lastI(arr || []); return i < 0 ? null : mean(arr.slice(Math.max(0, i - 4), i + 1)); };
      const emL = lastV(s.em || []), tgt = S.mt === 'sec' && s.grp ? lastV(s.grp.med.em) : S.mt === 'last' ? emL : avg5(s.em);
      S.proj = { id, b, a, x: xpath, inf, emL, tgt: isN(tgt) ? tgt : emL, ok };
    }
    const P = S.proj, y0 = iB === LT() ? new Date().getUTCFullYear() : Y()[iB];
    const yrs = [1, 2, 3, 4, 5].map((k) => y0 + k);
    let rev = base; const out = yrs.map((y, k) => {
      const real = P.a + P.b * P.x[k], nom = ((1 + real / 100) * (1 + P.inf[k] / 100) - 1) * 100; rev *= 1 + nom / 100;
      const m = isN(P.emL) && isN(P.tgt) ? P.emL + (P.tgt - P.emL) * (k + 1) / 5 : null;
      return { y, real, nom, rev, m, ebitda: isN(m) ? rev * m / 100 : null };
    });
    const cagrR = (Math.pow(out.reduce((p, o) => p * (1 + o.real / 100), 1), 1 / 5) - 1) * 100;
    const inp = (k, i, v) => `<input data-k="${k}" data-i="${i}" value="${nf(v, 1)}">`;
    el.innerHTML = `<div class="fc-ctl">Driver: <b>${id ? esc(D[id].n) : 'none ticked — real growth = α'}</b>${id ? ` · fit ${st ? 'R² ' + nf(st.r2, 2) + ', ' + st.n + ' years' : '—'}${P.ok ? '' : ' <span class="mu">(weak: β set to 1)</span>'}` : ''}
        · β <input data-k="b" value="${nf(P.b, 2)}" style="width:44px"> · α <input data-k="a" value="${nf(P.a, 1)}" style="width:44px"> pp
        · margin target <select id="fc-mt2"><option value="own5"${S.mt === 'own5' ? ' selected' : ''}>own 5y average</option><option value="sec"${S.mt === 'sec' ? ' selected' : ''}>sector median</option><option value="last"${S.mt === 'last' ? ' selected' : ''}>stay at latest</option></select> <input data-k="tgt" value="${nf(P.tgt, 1)}" style="width:44px">%</div>
      <table class="tb vc-tb fc-tb"><tr><th></th><th class="r">${iB === LT() ? 'LTM' : 'FY' + Y()[iB]}</th>${yrs.map((y) => `<th class="r">${y}</th>`).join('')}</tr>
        <tr><td>Driver real growth, %</td><td class="r mu">${id ? pc(dTTM(id)) : ''}</td>${out.map((o, k) => `<td class="r">${inp('x', k, P.x[k])}</td>`).join('')}</tr>
        <tr><td>Inflation (${s.m === 'BIST' ? 'TCMB survey, then glide' : 'US CPI'}), %</td><td></td>${out.map((o, k) => `<td class="r">${inp('inf', k, P.inf[k])}</td>`).join('')}</tr>
        <tr><td>Real revenue growth = α + β × driver</td><td class="r mu">${pc(lastV(s.real))}</td>${out.map((o) => `<td class="r ${tone(o.real)}">${pc(o.real)}</td>`).join('')}</tr>
        <tr><td>Nominal revenue growth</td><td class="r mu">${s.t === 'co' ? pc(lastV(s.g)) : ''}</td>${out.map((o) => `<td class="r">${pc(o.nom)}</td>`).join('')}</tr>
        <tr class="tot"><td>Revenue, ${s.cur} mn</td><td class="r">${mn(base)}</td>${out.map((o) => `<td class="r">${mn(o.rev)}</td>`).join('')}</tr>
        <tr><td>EBITDA margin</td><td class="r">${pc(P.emL)}</td>${out.map((o) => `<td class="r">${pc(o.m)}</td>`).join('')}</tr>
        <tr class="tot"><td>EBITDA, ${s.cur} mn</td><td class="r">${isN(P.emL) ? mn(base * P.emL / 100) : '—'}</td>${out.map((o) => `<td class="r">${mn(o.ebitda)}</td>`).join('')}</tr></table>
      <p class="note">Five-year real growth ${pc(cagrR)} a year against ${pc(mean(s.real.slice(Math.max(0, lastI(s.real) - 9), lastI(s.real) + 1)))} over the last ten years. Defaults: driver = its last 12 months, fading to trend GDP growth by year five (no market outgrows the economy for ever); α = half the company's past growth beyond what the driver explains (excess growth fades); inflation ${s.m === 'BIST' ? 'from the TCMB market participants survey (12 and 24 months ahead, then towards the 5-year expectation)' : 'near the Fed target'}. Every cell is editable. Use the result as the revenue line in DCF › Assumptions.</p>`;
    el.querySelectorAll('input[data-k]').forEach((b) => { b.onchange = () => { const v = parseFloat(b.value.replace(/\./g, '').replace(',', '.')); if (!isN(v)) return; const k = b.dataset.k;
      if (k === 'x' || k === 'inf') P[k][+b.dataset.i] = v; else P[k] = v; proj(); }; });
    $('#fc-mt2').onchange = (e) => { S.mt = e.target.value; save(); const keep = { x: P.x, inf: P.inf, b: P.b, a: P.a }; S.proj = null; proj(); Object.assign(S.proj, keep); proj(); };
    chart('#fc-c6', [ln('Revenue, history', C[0], Y().map((y, i) => ({ x: xOf(y), y: s.rev[i] })).filter((p) => isN(p.y) && p.x.getUTCFullYear() < y0 + 1), { width: 2.4, dots: true }),
      ln('Revenue, build', C[0], [{ x: xOf(y0), y: base }, ...out.map((o) => ({ x: xOf(o.y), y: o.rev }))], { dash: true, dots: true }),
      ln('EBITDA, history', C[1], Y().map((y, i) => ({ x: xOf(y), y: isN(s.rev[i]) && isN((s.em || [])[i]) ? s.rev[i] * s.em[i] / 100 : null })).filter((p) => isN(p.y)), { dots: true }),
      ln('EBITDA, build', C[1], out.map((o) => ({ x: xOf(o.y), y: o.ebitda })).filter((p) => isN(p.y)), { dash: true, dots: true })],
    { yFmt: (v) => mn(v), tipFmt: (v) => mn(v) + ' mn', logY: false });
  }
})();
