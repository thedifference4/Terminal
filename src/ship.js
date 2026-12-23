// SHIPPING tab: merchant-ship traffic as a high-frequency read on Türkiye's foreign trade.
// Live, in the browser: IMF PortWatch (AIS-based daily port calls, estimated import/export tonnes, chokepoint transits)
// via its public ArcGIS REST API; VesselFinder's free embed for the live AIS map; EVDS balance of payments already in the page.
(function () {
  const BASE = 'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/';
  const CHOKE = [['chokepoint3', 'Bosphorus', '#ff4545'], ['chokepoint1', 'Suez Canal', '#ffa028'], ['chokepoint4', 'Bab el-Mandeb', '#c86bff'], ['chokepoint6', 'Strait of Hormuz', '#3cc8f0'],
    ['chokepoint8', 'Gibraltar', '#2ee66b'], ['chokepoint7', 'Cape of Good Hope', '#e8e8e8'], ['chokepoint2', 'Panama Canal', '#ff6b9a'], ['chokepoint28', 'Kerch Strait', '#ffd23c'], ['chokepoint5', 'Strait of Malacca', '#8a8aff']];
  const L = d3.formatLocale({ decimal: '.', thousands: ',', grouping: [3], currency: ['', ''] });
  const N = (v, d) => v == null || !isFinite(v) ? '—' : L.format(',.' + (d == null ? 1 : d) + 'f')(v);
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const sgn = (v) => v > 0 ? '+' : v < 0 ? '−' : '';
  const PC = (v) => isN(v) ? sgn(v) + N(Math.abs(v), 1) + '%' : '—';
  const DAY = 864e5;
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const dkey = (v) => typeof v === 'number' ? iso(v) : String(v).slice(0, 10);
  const pch = (a, b) => isN(a) && isN(b) && b ? (a / b - 1) * 100 : null;
  const S = { st: 'idle', err: '' };

  // Türkiye port ids in PortWatch. Filtering on the indexed portid column instead of ISO3 keeps queries fast;
  // ISO3 is not indexed and long-range ISO3 queries time out on the server (the browser then only sees "Failed to fetch").
  const TR_PORTS = ['port33', 'port54', 'port109', 'port162', 'port163', 'port286', 'port287', 'port327', 'port385', 'port401', 'port429', 'port457', 'port477', 'port503', 'port504', 'port510', 'port527', 'port542', 'port735', 'port805', 'port1139', 'port1280', 'port1313', 'port1316', 'port1406', 'port1407', 'port1430', 'port2034', 'port2037', 'port2043', 'port2049', 'port2233', 'port2295', 'port2307', 'port2328', 'port2341', 'port2464', 'port2484'];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // Plain GET (every query below has a short URL); up to 3 attempts, since the service intermittently returns 5xx without CORS headers.
  async function q(layer, params) {
    const u = BASE + layer + '/FeatureServer/0/query?' + new URLSearchParams(Object.assign({ f: 'json' }, params)); // no returnGeometry: these are tables and the gateway can reject it with 400
    let last;
    for (let a = 0; a < 4; a++) {
      try {
        const r = await fetch(u);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json(); if (j.error) throw new Error('ArcGIS ' + (j.error.code || '') + ' ' + (j.error.message || 'error'));
        return { rows: (j.features || []).map((f) => f.attributes), more: !!j.exceededTransferLimit };
      } catch (e) { last = e; if (a < 3) await wait(1500 * 2 ** a); }
    }
    throw last;
  }
  // run async jobs with at most n in flight
  async function pool(items, n, fn) { const out = new Array(items.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }
  // split [from, to] into windows of n days → array of [a, b] ISO dates
  const windows = (from, to, n) => { const o = []; for (let t = from; t <= to; t += n * DAY) o.push([iso(t), iso(Math.min(t + (n - 1) * DAY, to))]); return o; };
  const sum = (fields) => JSON.stringify(fields.map((f) => ({ statisticType: 'sum', onStatisticField: f, outStatisticFieldName: f })));
  // trailing n-day mean over a dense daily series
  const roll = (arr, k, n) => arr.map((d, i) => { if (i < n - 1) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += arr[j][k] || 0; return s / n; });

  async function load() {
    S.st = 'loading'; redraw();
    try {
      const d0 = iso(Date.now() - 800 * DAY), c0 = iso(Date.now() - 440 * DAY); // ~25 months for monthly y/y; 14 months for chokepoints
      const PF = ['portcalls', 'portcalls_tanker', 'portcalls_container', 'portcalls_dry_bulk', 'portcalls_general_cargo', 'portcalls_roro', 'import', 'export', 'import_tanker', 'export_tanker', 'export_container', 'import_container'];
      // Prefer the daily snapshot written by GitHub Actions (data/portwatch.txt, scripts/portwatch.py); live queries only without it.
      let snap = null; try { const t = window.TTneed ? await window.TTneed('portwatch') : (window.TT_RAW || {}).portwatch; S.raw = t; if (t && t.trim()) snap = JSON.parse(t); } catch (e) { console.warn('ship snapshot', e); }
      S.src = snap ? 'snapshot ' + snap.updated : 'live';
      let tr, chkP, allPort = [];
      if (snap) { tr = snap.tr || []; chkP = Promise.resolve([{ rows: snap.chk || [] }]); S.portsMissing = (snap.missing || []).length; } else {
      // Chokepoints: per-chokepoint query without date filter (date/other filters intermittently get 400 "Invalid URL"),
      // paged by 1000; if that shape is rejected, fall back to all rows newest-first. Rows outside the window are dropped here.
      const CF = 'date,portid,n_total,n_tanker,n_cargo,n_container,n_dry_bulk,capacity';
      chkP = (async () => {
        try {
          const per = await pool(CHOKE.map((c) => c[0]), 2, async (id) => { const rows = []; for (let off = 0; off < 6000; off += 1000) { const r = await q('Daily_Chokepoints_Data', { where: `portid='${id}'`, outFields: CF, resultOffset: off }); rows.push(...r.rows); if (!r.more || !r.rows.length) break; } return rows; });
          return [{ rows: per.flat().filter((x) => dkey(x.date) >= c0) }];
        } catch (e) {
          console.warn('ship chokepoints (filter), falling back', e);
          const want = new Set(CHOKE.map((c) => c[0])), rows = [];
          for (let off = 0; off < 40000; off += 1000) {
            const r = await q('Daily_Chokepoints_Data', { where: '1=1', outFields: CF, orderByFields: 'date DESC', resultOffset: off, resultRecordCount: 1000 });
            rows.push(...r.rows.filter((x) => want.has(x.portid)));
            if (!r.more || !r.rows.length || dkey(r.rows[r.rows.length - 1].date) < c0) break;
          }
          return [{ rows: rows.filter((x) => dkey(x.date) >= c0) }];
        }
      })().catch((e) => { console.warn('ship chokepoints', e); return []; });
      // Ports: one query per Türkiye port (indexed portid equality; IN-lists and ISO3 filters time out), summed client-side.
      const PO = 'date,portname,' + PF.join(',');
      const portRows = (await pool(TR_PORTS, 3, async (id) => {
        try { const rows = []; for (let off = 0; off < 3000; off += 1000) { const r = await q('Daily_Ports_Data', { where: `portid = '${id}' AND date >= DATE '${d0}'`, outFields: PO, orderByFields: 'date', resultOffset: off, resultRecordCount: 1000 }); rows.push(...r.rows); if (!r.more) break; } return rows; } catch (e) { console.warn('ship port', id, e); return null; }
      }));
      const okPorts = portRows.filter(Boolean); if (okPorts.length < TR_PORTS.length / 2) throw new Error('most port queries failed (' + okPorts.length + '/' + TR_PORTS.length + ')');
      S.portsMissing = TR_PORTS.length - okPorts.length;
      allPort = okPorts.flat();
      const trBy = new Map(); allPort.forEach((r) => { const k = dkey(r.date); const o = trBy.get(k) || (trBy.set(k, { date: k }), trBy.get(k)); PF.forEach((f) => { o[f] = (o[f] || 0) + (r[f] || 0); }); });
      tr = Array.from(trBy.values());
      }

      // dense daily Türkiye series
      const by = new Map(tr.map((r) => [dkey(r.date), r]));
      const keys = Array.from(by.keys()).sort(); if (!keys.length) throw new Error('PortWatch returned nothing');
      const days = []; for (let t = Date.parse(keys[0]); t <= Date.parse(keys[keys.length - 1]); t += DAY) { const r = by.get(iso(t)) || {}; const o = { date: iso(t), t }; PF.forEach((f) => { o[f] = r[f] || 0; }); days.push(o); }
      PF.forEach((f) => { const m = roll(days, f, 7); days.forEach((d, i) => { d[f + '_7'] = m[i]; }); });
      S.tr = days; S.last = days[days.length - 1].date;
      // ports: last 4 weeks vs the same 4 weeks a year earlier
      const lt = Date.parse(S.last);
      const PP = ['portcalls', 'import', 'export', 'portcalls_tanker', 'portcalls_container'];
      const agg = (from, to) => { const m = new Map(); allPort.forEach((r) => { const k = dkey(r.date); if (k < iso(from) || k > iso(to)) return; const o = m.get(r.portname) || (m.set(r.portname, { portname: r.portname }), m.get(r.portname)); PP.forEach((f) => { o[f] = (o[f] || 0) + (r[f] || 0); }); }); return { rows: Array.from(m.values()) }; };
      const p1 = snap ? { rows: snap.p1 || [] } : agg(lt - 27 * DAY, lt), p0 = snap ? { rows: snap.p0 || [] } : agg(lt - 391 * DAY, lt - 364 * DAY);
      const prev = new Map(p0.rows.map((r) => [r.portname, r]));
      S.ports = p1.rows.map((r) => { const b = prev.get(r.portname) || {}; return { name: r.portname, calls: r.portcalls, calls_y: pch(r.portcalls, b.portcalls), imp: r.import, exp: r.export, ton_y: pch((r.import || 0) + (r.export || 0), (b.import || 0) + (b.export || 0)), tank: r.portcalls ? r.portcalls_tanker / r.portcalls * 100 : null, cont: r.portcalls ? r.portcalls_container / r.portcalls * 100 : null }; })
        .filter((r) => r.calls > 0).sort((a, b) => b.calls - a.calls);
      // chokepoints
      const ch = (await chkP).flatMap((p) => p.rows);
      S.chk = CHOKE.map(([id, name, color]) => {
        const m = new Map(ch.filter((r) => r.portid === id).map((r) => [dkey(r.date), r]));
        const ks = Array.from(m.keys()).sort(); if (!ks.length) return null;
        const d = []; for (let t = Date.parse(ks[0]); t <= Date.parse(ks[ks.length - 1]); t += DAY) { const r = m.get(iso(t)) || {}; d.push({ date: iso(t), t, n: r.n_total || 0, tank: r.n_tanker || 0, cargo: r.n_cargo || 0, cap: r.capacity || 0 }); }
        ['n', 'tank', 'cargo', 'cap'].forEach((k) => { const r7 = roll(d, k, 7); d.forEach((x, i) => { x[k + '_7'] = r7[i]; }); });
        const L1 = d[d.length - 1], ago = d.find((x) => x.t === L1.t - 364 * DAY);
        const m30 = d3.mean(d.slice(-30), (x) => x.n);
        return { id, name, color, d, last: L1.date, n7: L1.n_7, n30: m30, n7y: ago && ago.n_7, yoy: ago ? pch(L1.n_7, ago.n_7) : null, tank: L1.n_7 ? L1.tank_7 / L1.n_7 * 100 : null, cap7: L1.cap_7 };
      }).filter(Boolean);
      // monthly Türkiye tonnage (full months only)
      const mon = d3.rollups(days, (v) => ({ n: v.length, exp: d3.sum(v, (x) => x.export), imp: d3.sum(v, (x) => x.import), calls: d3.sum(v, (x) => x.portcalls) }), (x) => x.date.slice(0, 7))
        .map(([m, v]) => Object.assign({ m }, v)).filter((x) => x.n >= new Date(Date.UTC(+x.m.slice(0, 4), +x.m.slice(5, 7), 0)).getUTCDate()).sort((a, b) => a.m < b.m ? -1 : 1);
      mon.forEach((x) => { const y = mon.find((z) => z.m === (+x.m.slice(0, 4) - 1) + x.m.slice(4)); x.exp_y = y ? pch(x.exp, y.exp) : null; x.imp_y = y ? pch(x.imp, y.imp) : null; x.calls_y = y ? pch(x.calls, y.calls) : null; });
      S.mon = mon;
      S.st = 'ok'; window.TTship = S; setTimeout(() => document.dispatchEvent(new Event('tt-ship')), 0);
    } catch (e) { console.error('ship', e); S.st = 'err'; S.err = String(e.message || e); }
    redraw();
  }
  document.addEventListener('DOMContentLoaded', () => setTimeout(() => { if (S.st === 'idle') load(); }, 1500));
  document.addEventListener('tt-data', (e) => { if (S.st === 'ok' && e.detail.includes('portwatch') && S.raw !== (window.TT_RAW || {}).portwatch) load(); });
  const ensure = () => { if (S.st === 'idle') load(); return S.st === 'ok'; };
  const NAMES = [];
  const draw = (name, fn) => { NAMES.push(name); dash.draw(name, (el) => { if (!ensure()) { if (!el.closest('.kv')) { el.replaceChildren(); const p = document.createElement('div'); p.className = 'tt-empty'; p.textContent = S.st === 'err' ? 'PortWatch data unavailable: ' + S.err : 'Loading PortWatch data…'; el.appendChild(p); } else el.textContent = S.st === 'err' ? '—' : '…'; return; } fn(el); }); };
  function redraw() { NAMES.forEach((n) => window.TTredraw && window.TTredraw(n)); }
  const tone = (el, v) => { el.classList.toggle('up', isN(v) && v > 0.05); el.classList.toggle('dn', isN(v) && v < -0.05); };
  const kv = (name, fn) => draw(name, (el) => { const r = fn(); el.textContent = r && r.text != null ? r.text : '—'; if (r && 'tone' in r) tone(el, r.tone); });
  const TRL = () => S.tr[S.tr.length - 1], TRY = () => S.tr.find((x) => x.t === TRL().t - 364 * DAY);
  const CK = (id) => (S.chk || []).find((c) => c.id === id);
  const D = (s) => TT.parseD(s);

  // KPIs
  kv('sh-k-calls', () => ({ text: N(TRL().portcalls_7, 0) + '/day' }));
  kv('sh-k-calls-c', () => { const y = TRY(); const v = y && pch(TRL().portcalls_7, y.portcalls_7); return { text: 'TR port calls, 7D avg · y/y ' + PC(v), tone: v }; });
  kv('sh-k-exp', () => ({ text: N(TRL().export_7 / 1000, 0) + 'k t' }));
  kv('sh-k-exp-c', () => { const y = TRY(); const v = y && pch(TRL().export_7, y.export_7); return { text: 'seaborne exports/day · y/y ' + PC(v), tone: v }; });
  kv('sh-k-imp', () => ({ text: N(TRL().import_7 / 1000, 0) + 'k t' }));
  kv('sh-k-imp-c', () => { const y = TRY(); const v = y && pch(TRL().import_7, y.import_7); return { text: 'seaborne imports/day · y/y ' + PC(v) }; });
  kv('sh-k-ratio', () => ({ text: N(TRL().export_7 / TRL().import_7, 2) + '×' }));
  kv('sh-k-ratio-c', () => { const y = TRY(); return { text: 'export/import tonnage · 1Y ago ' + (y ? N(y.export_7 / y.import_7, 2) + '×' : '—') }; });
  kv('sh-k-bos', () => { const c = CK('chokepoint3'); return c && { text: N(c.n7, 0) + '/day' }; });
  kv('sh-k-bos-c', () => { const c = CK('chokepoint3'); return c && { text: 'Bosphorus transits · y/y ' + PC(c.yoy), tone: c.yoy }; });
  kv('sh-k-suez', () => { const c = CK('chokepoint1'); return c && { text: N(c.n7, 0) + '/day' }; });
  kv('sh-k-suez-c', () => { const c = CK('chokepoint1'); return c && { text: 'Suez transits · y/y ' + PC(c.yoy) + ' · data ' + TT.dt(c.last), tone: c.yoy }; });

  // TRPT: Türkiye ports
  const last365 = (a) => a.filter((x) => x.t >= Date.parse(S.last) - 365 * DAY);
  draw('sh-tr-ton', (el) => { const d = last365(S.tr); TT.chart(el, [
    { name: 'Exports (k t/day, 7D)', color: '#2ee66b', width: 2.2, values: d.map((x) => ({ x: D(x.date), y: x.export_7 / 1000 })) },
    { name: 'Imports (k t/day, 7D)', color: '#ff6b6b', width: 2.2, values: d.map((x) => ({ x: D(x.date), y: x.import_7 / 1000 })) },
    { name: 'Exports, 1Y ago', color: '#2ee66b', dash: true, width: 1, values: d.map((x) => { const y = S.tr.find((z) => z.t === x.t - 364 * DAY); return { x: D(x.date), y: y && y.export_7 != null ? y.export_7 / 1000 : null }; }) }],
  { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + 'k t' }); });
  draw('sh-tr-type', (el) => { const d = last365(S.tr); const f = (k, n, c, w) => ({ name: n, color: c, width: w || 1.6, values: d.map((x) => ({ x: D(x.date), y: x[k + '_7'] })) }); TT.chart(el, [f('portcalls', 'Total', '#ffa028', 2.4), f('portcalls_general_cargo', 'General cargo', '#e8e8e8'), f('portcalls_tanker', 'Tanker', '#ff4545'), f('portcalls_dry_bulk', 'Dry bulk', '#c86bff'), f('portcalls_container', 'Container', '#3cc8f0'), f('portcalls_roro', 'Ro-Ro', '#2ee66b')], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' calls' }); });
  draw('sh-ports', (tb) => {
    tb.replaceChildren();
    S.ports.slice(0, 25).forEach((r, i) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c((i + 1) + '.', 'mu'); c(r.name, 'hi'); c(N(r.calls, 0), 'r yl'); tone(c(PC(r.calls_y), 'r'), r.calls_y); c(N(r.exp / 1000, 0), 'r'); c(N(r.imp / 1000, 0), 'r'); c(r.imp ? N(r.exp / r.imp, 2) + '×' : '—', 'r'); tone(c(PC(r.ton_y), 'r'), r.ton_y); c(N(r.tank, 0) + '%', 'r mu'); c(N(r.cont, 0) + '%', 'r mu'); });
  });
  draw('sh-ports-s', (el) => { el.textContent = 'last 4 weeks to ' + TT.dt(S.last) + ' · tonnage k t · y/y = same 4 weeks last year'; });

  // CHKP: chokepoints
  draw('sh-chk', (tb) => {
    tb.replaceChildren();
    S.chk.forEach((r) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      const nm = c(r.name, 'hi'); nm.style.color = r.color; c(N(r.n7, 0), 'r yl'); c(N(r.n30, 0), 'r'); c(N(r.n7y, 0), 'r mu'); tone(c(PC(r.yoy), 'r'), r.yoy); c(N(r.tank, 0) + '%', 'r'); c(N(r.cap7 / 1e6, 2) + 'm', 'r'); c(TT.dt(r.last), 'mu'); });
  });
  draw('sh-chk-yoy', (el) => { TT.hbars(el, S.chk.filter((r) => isN(r.yoy)).sort((a, b) => b.yoy - a.yoy).map((r) => ({ label: r.name, v: r.yoy, hl: r.id === 'chokepoint3' })), { lw: 130, rh: 20, fmt: (v) => PC(v) }); });
  draw('sh-bos', (el) => { const c = CK('chokepoint3'); if (!c) return; const d = c.d.filter((x) => x.t >= Date.parse(c.last) - 365 * DAY);
    TT.chart(el, [{ name: 'Total, 7-day average', color: '#ff4545', width: 2.4, values: d.map((x) => ({ x: D(x.date), y: x.n_7 })) }, { name: 'Tanker', color: '#ffa028', width: 1.6, values: d.map((x) => ({ x: D(x.date), y: x.tank_7 })) }, { name: 'Cargo', color: '#3cc8f0', width: 1.6, values: d.map((x) => ({ x: D(x.date), y: x.cargo_7 })) },
      { name: 'Total, 1Y ago', color: '#ff4545', dash: true, width: 1, values: d.map((x) => { const y = c.d.find((z) => z.t === x.t - 364 * DAY); return { x: D(x.date), y: y ? y.n_7 : null }; }) }], { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' gemi' }); });
  draw('sh-red', (el) => { const ids = ['chokepoint1', 'chokepoint4', 'chokepoint6', 'chokepoint7']; TT.chart(el, ids.map(CK).filter(Boolean).map((c) => ({ name: c.name, color: c.color, width: 1.8, values: c.d.filter((x) => x.n_7 != null).map((x) => ({ x: D(x.date), y: x.n_7 })) })), { height: 240, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' ships/day' }); });

  // DTIC: monthly seaborne trade + EVDS external balance
  draw('sh-mon-exp', (el) => TT.bars(el, S.mon.filter((x) => isN(x.exp_y)).map((x) => ({ x: D(x.m + '-01'), y: x.exp_y })), { label: 'Seaborne export tonnage, y/y %', signColor: true, height: 150, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => PC(v) }));
  draw('sh-mon-imp', (el) => TT.bars(el, S.mon.filter((x) => isN(x.imp_y)).map((x) => ({ x: D(x.m + '-01'), y: x.imp_y })), { label: 'Seaborne import tonnage, y/y %', signColor: true, height: 150, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => PC(v) }));
  draw('sh-mon-tbl', (tb) => {
    tb.replaceChildren();
    S.mon.slice().reverse().slice(0, 13).forEach((x) => { const tr = tb.insertRow(); const c = (t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
      c(x.m, 'hi'); c(N(x.exp / 1e6, 2), 'r yl'); tone(c(PC(x.exp_y), 'r'), x.exp_y); c(N(x.imp / 1e6, 2), 'r'); tone(c(PC(x.imp_y), 'r'), x.imp_y); c(N(x.exp / x.imp, 2) + '×', 'r'); c(N(x.calls, 0), 'r mu'); tone(c(PC(x.calls_y), 'r'), x.calls_y); });
  });
  // EVDS balance of payments, already embedded (not dependent on PortWatch)
  dash.draw('sh-ca', (el) => { const d = dash.data('e_ext'); const s = d.status === 'ok' ? d.data.filter((r) => isN(r.ca)) : []; if (!s.length) return;
    const f = (k, n, c, w, ds) => ({ name: n, color: c, width: w, dash: ds, values: s.filter((r) => isN(r[k])).map((r) => ({ x: D(r.date), y: r[k] / 1000 })) });
    TT.chart(el, [f('ca_12m', 'Current account, 12M', '#ffd23c', 2.4), f('energy_12m', 'Energy balance, 12M', '#ff6b6b', 1.6), f('core_12m', 'Ex gold & energy, 12M', '#2ee66b', 1.6), f('gold_12m', 'Gold balance, 12M', '#ffa028', 1.2, true)], { height: 230, yFmt: (v) => '$' + N(v, 0) + 'mr', tipFmt: (v) => '$' + N(v, 1) + 'mr', refs: [{ y: 0, label: '0' }] }); });

  // AIS: VesselFinder live map in a sandboxed srcdoc iframe
  const AREAS = { BOS: ['Bosphorus', 41.12, 29.06, 11], CNK: ['Dardanelles', 40.2, 26.45, 10], MRM: ['Marmara · Ambarlı', 40.85, 28.7, 9], IZT: ['Gulf of İzmit', 40.74, 29.65, 11], ALI: ['İzmir · Aliağa', 38.7, 26.85, 10], MER: ['Mersin', 36.75, 34.65, 11], ISK: ['İskenderun · Ceyhan', 36.75, 35.95, 10], KRD: ['Black Sea', 43.0, 34.0, 6], SUE: ['Suez', 30.3, 32.45, 8], BAB: ['Bab el-Mandeb', 12.8, 43.3, 8], HOR: ['Hormuz', 26.4, 56.4, 8] };
  let area = 'BOS'; try { area = localStorage.getItem('tl-ais') || 'BOS'; } catch (e) { /* ignore */ }
  dash.draw('sh-ais-btn', (el) => {
    if (el.childElementCount) return;
    Object.entries(AREAS).forEach(([k, a]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.area = k; b.textContent = a[0]; b.setAttribute('aria-pressed', String(k === area)); b.addEventListener('click', () => { area = k; try { localStorage.setItem('tl-ais', k); } catch (e) { /* ignore */ } el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.area === k))); window.TTredraw('sh-ais'); }); el.appendChild(b); });
  });
  dash.draw('sh-ais', (el) => {
    if (el.offsetParent === null || el.dataset.area === area) return;
    el.dataset.area = area; const a = AREAS[area];
    const f = document.createElement('iframe'); f.title = 'Live AIS vessel map · ' + a[0]; f.loading = 'lazy'; f.style.cssText = 'width:100%;height:560px;border:0;display:block;background:#0a0a0a';
    f.srcdoc = `<!DOCTYPE html><html><body style="margin:0;background:#0a0a0a"><script>var width="100%";var height="560";var latitude="${a[1]}";var longitude="${a[2]}";var zoom="${a[3]}";var names=${a[3] >= 10};<\/script><script src="https://www.vesselfinder.com/aismap.js"><\/script></body></html>`;
    el.replaceChildren(f);
  });
})();
