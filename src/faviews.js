// Equities › HMAP › Earnings surprise (ERN), Yield map (YLD), Financial health (FH): heat map + table + sector summary
// built from data/fa_bist (KAP statements) and data/fa_ndx (TradingView). Same layout as Cash flow (src/cashflow.js).
(function () {
  const isN = (v) => typeof v === 'number' && isFinite(v);
  const L = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['', ''] });
  const N = (v, d) => isN(v) ? L.format(',.' + (d == null ? 1 : d) + 'f')(v) : '—';
  const PC = (v, d) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), d == null ? 1 : d) + '%' : '—';
  const P0 = (v, d) => isN(v) ? N(v, d == null ? 1 : d) + '%' : '—';
  const PP = (v) => isN(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + N(Math.abs(v), 1) + ' puan' : '—';
  const X = (v, d) => isN(v) ? N(v, d == null ? 1 : d) + '×' : '—';
  const BN = (v, us) => !isN(v) ? '—' : (us ? '$' : '') + (Math.abs(v) >= 1e9 ? N(v / 1e9, 1) + ' mr' : N(v / 1e6, 0) + ' mn');
  const rows = (id) => { const d = dash.data(id); return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : []; };
  const med = (a) => { const v = a.filter(isN).sort((x, y) => x - y); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
  const COLOR = (s) => !isN(s) ? '#2a2a2a' : s > 0.6 ? '#0f8a3c' : s >= 0.3 ? '#16723a' : s >= 0.1 ? '#22543a' : s > -0.1 ? '#3a3a3a' : s > -0.3 ? '#5c2a2a' : s > -0.6 ? '#8a2626' : '#c42020';
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const cell = (tr, t, cls) => { const td = tr.insertCell(); td.textContent = t; if (cls) td.className = cls; return td; };
  const btn = (el, t, on, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(!!on)); b.onclick = fn; el.appendChild(b); };
  const lab = (el, t) => { const s = document.createElement('span'); s.className = 'mu'; s.style.margin = '0 4px 0 8px'; s.textContent = t; el.appendChild(s); };
  const ud = (v) => isN(v) ? (v > 0 ? 'up' : v < 0 ? 'dn' : '') : '';
  // reference rates: TLREF (BIST) and the US 10-year yield (Nasdaq)
  const tlref = () => { const r = rows('rates').filter((x) => isN(x.tlref)).sort((a, b) => a.tarih < b.tarih ? -1 : 1); return r.length ? r[r.length - 1].tlref : null; };
  const ust10 = () => { const r = rows('watch').find((x) => x.label === 'UST 10Y'); return r && isN(r.last) ? r.last : null; };
  const cpi = () => { const r = rows('inflation').filter((x) => isN(x.rate)).sort((a, b) => a.date < b.date ? -1 : 1); return r.length ? r[r.length - 1].rate : null; };

  function pool(uni, needKap) {
    if (uni === 'ndx') return rows('fa_ndx').map((r) => Object.assign({ mk: 'us' }, r));
    let r = rows('fa_bist'); if (needKap) r = r.filter((x) => x.fsrc === 'K');
    return (uni === 'b100' ? r.filter((x) => +x.in100 === 1) : r).map((x) => Object.assign({ mk: 'bist' }, x));
  }
  const ey = (x) => isN(x.pe) && x.pe > 0 ? 100 / x.pe : null;

  // ---- view definitions ----
  const VIEWS = {
    ern: {
      unis: [['b100', 'BIST 100'], ['ball', 'BIST tümü (KAP)']], kap: true,
      metrics: {
        q_net_yoy: ['Son çeyrek net kâr (yıllık)', (v) => PC(v, 0), (v) => clamp(v / 60)],
        q_sales_yoy: ['Son çeyrek satış (yıllık)', (v) => PC(v, 0), (v) => clamp((v - (cpi() || 30)) / 30)],
        q_margin_chg: ['Net marj değişimi', PP, (v) => clamp(v / 5)],
        eps_g: ['Yılbaşından beri net kâr', (v) => PC(v, 0), (v) => clamp(v / 60)],
      },
      kpi: (P) => {
        const up = P.filter((x) => x.q_net_yoy > 0 || x.q_turn === 'zarardan kâra').length, dn = P.filter((x) => x.q_net_yoy < 0 || x.q_turn === 'kârdan zarara').length, ms = med(P.map((x) => x.q_sales_yoy)), c = cpi();
        return [['NET KÂRI ARTAN', N(up, 0), up + dn ? N(up / (up + dn) * 100, 0) + '% · son çeyrek, yıllık' : '—', 'up'], ['NET KÂRI AZALAN', N(dn, 0), 'zarara geçenler dahil', 'dn'],
          ['MEDYAN SATIŞ BÜYÜMESİ', PC(ms, 0), isN(c) ? 'TÜFE ' + P0(c) + ' · reel ' + PC(((1 + ms / 100) / (1 + c / 100) - 1) * 100, 0) : 'son çeyrek, yıllık', ms > (c || 0) ? 'up' : 'dn'],
          ['ZARARDAN KÂRA / KÂRDAN ZARARA', P.filter((x) => x.q_turn === 'zarardan kâra').length + ' / ' + P.filter((x) => x.q_turn === 'kârdan zarara').length, 'son çeyrek, önceki yılın aynı çeyreğine göre']];
      },
      tip: (x) => 'Son çeyrek (' + (x.fper || '—') + ') net kâr ' + BN(x.q_net) + ' (geçen yıl ' + BN(x.q_net_prev) + ', ' + (x.q_turn || PC(x.q_net_yoy, 0)) + ') · satış ' + PC(x.q_sales_yoy, 0),
      cols: [['symbol', 'Kod'], ['sector', 'Sektör'], ['fper', 'Dönem'], ['q_sales', 'Çeyrek satış', 'r', (v) => BN(v)], ['q_sales_yoy', 'Satış yıllık', 'r', (v) => PC(v, 0), ud], ['q_net', 'Çeyrek net kâr', 'r', (v) => BN(v), ud], ['q_net_prev', 'Geçen yıl aynı çeyrek', 'r', (v) => BN(v), ud],
        ['q_net_yoy', 'Net kâr yıllık', 'r', (v, x) => x.q_turn || PC(v, 0), (v, x) => x.q_turn === 'zarardan kâra' ? 'up' : x.q_turn === 'kârdan zarara' ? 'dn' : ud(v)], ['q_margin_chg', 'Marj değişimi', 'r', PP, ud], ['rev_g', 'Satış (yılbaşından)', 'r', (v) => PC(v, 0), ud], ['eps_g', 'Net kâr (yılbaşından)', 'r', (v) => PC(v, 0), ud], ['s_growth', 'Büyüme skoru', 'r', (v) => N(v, 0), (v) => v >= 60 ? 'up' : v <= 40 ? 'dn' : '']],
      sec: [['q_sales_yoy', 'Satış yıllık', (v) => PC(v, 0)], ['q_net_yoy', 'Net kâr yıllık', (v) => PC(v, 0)], ['q_margin_chg', 'Marj değişimi', PP]],
    },
    yld: {
      unis: [['b100', 'BIST 100'], ['ball', 'BIST tümü'], ['ndx', 'Nasdaq-100']],
      metrics: {
        tot: ['Toplam verim (temettü + FCF)', (v) => P0(v), (v, u) => clamp((v - (u === 'ndx' ? 4 : 8)) / 10)],
        dy: ['Temettü verimi', (v) => P0(v, 2), (v, u) => clamp((v - (u === 'ndx' ? 0.8 : 2)) / 3)],
        ey: ['Kâr verimi (1 / F/K)', (v) => P0(v), (v, u) => clamp((v - (u === 'ndx' ? ust10() || 4.5 : (tlref() || 35) / 3)) / 10)],
        fcf_yield: ['FCF verimi', (v) => PC(v), (v) => clamp(v / 10)],
        gap: ['Kâr verimi − faiz', PP, (v) => clamp(v / 15)],
      },
      prep: (x, u) => { const r = u === 'ndx' ? ust10() : tlref(); x.ey = ey(x); x.tot = (isN(x.dy) ? x.dy : 0) + (isN(x.fcf_yield) ? x.fcf_yield : 0); if (!isN(x.dy) && !isN(x.fcf_yield)) x.tot = null; x.gap = isN(x.ey) && isN(r) ? x.ey - r : null; },
      kpi: (P, u) => { const r = u === 'ndx' ? ust10() : tlref();
        return [[u === 'ndx' ? 'ABD 10 YILLIK' : 'TLREF (O/N)', P0(r, 2), u === 'ndx' ? 'kâr verimiyle kıyas' : 'kâr verimiyle kıyas (TL mevduat/repo getirisi)'], ['MEDYAN TEMETTÜ VERİMİ', P0(med(P.map((x) => x.dy)), 2), P.filter((x) => x.dy > 0).length + ' şirket temettü veriyor'],
          ['MEDYAN KÂR VERİMİ', P0(med(P.map((x) => x.ey))), 'F/K > 0 olanlar'], ['FAİZİ AŞAN KÂR VERİMİ', N(P.filter((x) => x.gap > 0).length, 0), 'şirket (kâr verimi > ' + (u === 'ndx' ? '10Y' : 'TLREF') + ')', 'up']]; },
      tip: (x) => 'Temettü ' + P0(x.dy, 2) + ' · kâr verimi ' + P0(x.ey) + ' · FCF verimi ' + PC(x.fcf_yield) + ' · faize göre ' + PP(x.gap),
      cols: [['symbol', 'Kod'], ['sector', 'Sektör'], ['tot', 'Toplam verim', 'r', (v) => P0(v), ud], ['dy', 'Temettü', 'r', (v) => P0(v, 2)], ['ey', 'Kâr verimi', 'r', (v) => P0(v)], ['fcf_yield', 'FCF verimi', 'r', (v) => PC(v), ud], ['gap', 'Kâr verimi − faiz', 'r', PP, ud],
        ['pe', 'F/K', 'r', (v) => N(v, 1)], ['div_fcf', 'Temettü / FCF', 'r', (v) => isN(v) ? N(v, 0) + '%' : '—'], ['mcap', 'Piy. değ.', 'r', (v, x) => BN(v, x.mk === 'us')]],
      sec: [['dy', 'Temettü', (v) => P0(v, 2)], ['ey', 'Kâr verimi', (v) => P0(v)], ['fcf_yield', 'FCF verimi', (v) => PC(v)]],
    },
    fh: {
      unis: [['b100', 'BIST 100'], ['ball', 'BIST tümü'], ['ndx', 'Nasdaq-100']],
      metrics: {
        s_health: ['Sağlamlık skoru', (v) => N(v, 0), (v) => clamp((v - 50) / 35)],
        piotroski: ['Piotroski F (0–9)', (v) => N(v, 0) + '/9', (v) => clamp((v - 4.5) / 3)],
        altman: ['Altman Z', (v) => N(v, 2), (v) => clamp(v < 1.8 ? -1 : v < 3 ? (v - 2.4) / 1.2 : 0.4 + (v - 3) / 5)],
        nd_ebitda: ['Net borç / FAVÖK', (v) => v < 0 ? 'net nakit' : X(v), (v) => clamp(-(v - 1.5) / 2.5)],
        int_cov: ['Faiz karşılama', (v) => X(v), (v) => clamp((v - 3) / 4)],
        de: ['Borç / özkaynak', (v) => X(v, 2), (v) => clamp(-(v - 0.8) / 1)],
      },
      kpi: (P) => { const z = P.filter((x) => isN(x.altman)), f = P.filter((x) => isN(x.piotroski));
        return [['ALTMAN Z · RİSK BÖLGESİ', N(z.filter((x) => x.altman < 1.8).length, 0), 'Z < 1,8 · gri bölge (1,8–3) ' + z.filter((x) => x.altman >= 1.8 && x.altman < 3).length, 'dn'], ['ALTMAN Z · GÜVENLİ', N(z.filter((x) => x.altman >= 3).length, 0), 'Z ≥ 3 · ' + z.length + ' şirket', 'up'],
          ['PIOTROSKI F · GÜÇLÜ', N(f.filter((x) => x.piotroski >= 7).length, 0), 'F ≥ 7 · zayıf (≤ 2): ' + f.filter((x) => x.piotroski <= 2).length, 'up'], ['MEDYAN NET BORÇ / FAVÖK', (() => { const m = med(P.map((x) => x.nd_ebitda)); return isN(m) ? (m < 0 ? 'net nakit' : X(m)) : '—'; })(), 'faiz karşılama medyan ' + X(med(P.map((x) => x.int_cov)))]]; },
      tip: (x) => 'Piotroski ' + N(x.piotroski, 0) + '/9 · Altman Z ' + N(x.altman, 2) + ' · borç/özkaynak ' + X(x.de, 2) + ' · cari oran ' + N(x.cr, 2),
      cols: [['symbol', 'Kod'], ['sector', 'Sektör'], ['s_health', 'Sağlamlık', 'r', (v) => N(v, 0), (v) => v >= 60 ? 'up' : v <= 40 ? 'dn' : ''], ['piotroski', 'Piotroski F', 'r', (v) => isN(v) ? N(v, 0) + '/9' : '—', (v) => v >= 7 ? 'up' : v <= 2 ? 'dn' : ''],
        ['altman', 'Altman Z', 'r', (v) => isN(v) ? N(v, 2) + (v < 1.8 ? ' risk' : v < 3 ? ' gri' : ' güvenli') : '—', (v) => v < 1.8 ? 'dn' : v >= 3 ? 'up' : ''], ['de', 'Borç / özkaynak', 'r', (v) => X(v, 2)], ['cr', 'Cari oran', 'r', (v) => N(v, 2), (v) => v < 1 ? 'dn' : ''],
        ['nd_ebitda', 'Net borç / FAVÖK', 'r', (v) => isN(v) ? (v < 0 ? 'net nakit' : X(v)) : '—', (v) => v < 0 ? 'up' : v > 3 ? 'dn' : ''], ['int_cov', 'Faiz karşılama', 'r', (v) => X(v), (v) => v < 1.5 ? 'dn' : v > 5 ? 'up' : ''], ['cf_score', 'Nakit akış skoru', 'r', (v) => N(v, 0)], ['fxpos', 'Net YP poz. / öz.', 'r', (v) => PC(v, 0), (v) => v <= -50 ? 'dn' : '']],
      sec: [['piotroski', 'Piotroski F', (v) => N(v, 1)], ['altman', 'Altman Z', (v) => N(v, 2)], ['de', 'Borç / özkaynak', (v) => X(v, 2)]],
    },
  };
  const ST = { ern: { uni: 'b100', color: 'q_net_yoy', sort: 'q_net_yoy', dir: -1 }, yld: { uni: 'b100', color: 'tot', sort: 'tot', dir: -1 }, fh: { uni: 'b100', color: 's_health', sort: 's_health', dir: -1 } };

  Object.entries(VIEWS).forEach(([id, V]) => {
    const st = ST[id];
    const data = () => { const P = pool(st.uni, V.kap); if (V.prep) P.forEach((x) => V.prep(x, st.uni)); return P; };
    const redraw = () => ['-ctl', '-k', '-grid', '-head', '-tbl', '-sec'].forEach((n) => window.TTredraw && window.TTredraw(id + n));
    dash.draw(id + '-ctl', (el) => {
      el.replaceChildren(); lab(el, 'Evren:'); V.unis.forEach(([k, t]) => btn(el, t, st.uni === k, () => { st.uni = k; redraw(); }));
      lab(el, 'Renk:'); Object.entries(V.metrics).forEach(([k, m]) => btn(el, m[0], st.color === k, () => { st.color = k; st.sort = k; st.dir = k === 'nd_ebitda' || k === 'de' ? 1 : -1; redraw(); }));
    });
    dash.draw(id + '-k', (el) => {
      el.replaceChildren(); const P = data();
      V.kpi(P, st.uni).forEach(([l, v, c, cls]) => { const d = document.createElement('div'); d.innerHTML = '<div class="l"></div><div class="v"></div><div class="c"></div>'; d.children[0].textContent = l; d.children[1].textContent = v; if (cls) d.children[1].classList.add(cls); d.children[2].textContent = c; el.appendChild(d); });
    });
    dash.draw(id + '-grid', (el) => {
      el.replaceChildren(); const P = data(), m = V.metrics[st.color];
      if (!P.length) { el.appendChild(Object.assign(document.createElement('div'), { className: 'tt-empty', textContent: 'Veri yok (fundamentals.yml sabah 07:30’da yazar).' })); return; }
      P.slice().sort((a, b) => (isN(b[st.color]) ? b[st.color] : -1e9) - (isN(a[st.color]) ? a[st.color] : -1e9)).forEach((x) => {
        const t = document.createElement('div'); t.className = 'ht-tile'; t.style.cursor = 'pointer'; const v = x[st.color];
        t.style.background = isN(v) ? COLOR(m[2](v, st.uni)) : '#222';
        t.title = x.symbol + ' · ' + (x.name || '') + '\n' + (x.sector || '') + '\n' + V.tip(x) + '\nTıkla: hisse kartı';
        const b = document.createElement('b'); b.textContent = x.symbol; const s = document.createElement('span'); s.textContent = id === 'ern' && st.color === 'q_net_yoy' && x.q_turn ? (x.q_turn === 'zarardan kâra' ? 'zarar→kâr' : 'kâr→zarar') : isN(v) ? m[1](v) : '—';
        t.append(b, s); t.addEventListener('click', (e) => { e.stopPropagation(); if (window.STcard) window.STcard(x.symbol, x.mk); }); el.appendChild(t);
      });
    });
    dash.draw(id + '-head', (tr) => {
      tr.replaceChildren(); V.cols.forEach(([k, t, c]) => { const th = document.createElement('th'); th.textContent = t + (st.sort === k ? (st.dir < 0 ? ' ▼' : ' ▲') : ''); if (c) th.className = c; th.style.cursor = 'pointer';
        th.onclick = () => { if (st.sort === k) st.dir = -st.dir; else { st.sort = k; st.dir = ['symbol', 'sector', 'fper', 'nd_ebitda', 'de'].includes(k) ? 1 : -1; } redraw(); }; tr.appendChild(th); });
    });
    dash.draw(id + '-tbl', (tb) => {
      tb.replaceChildren(); const k = st.sort;
      const P = data().sort((a, b) => { const A = a[k], B = b[k]; if (typeof A === 'string' || typeof B === 'string') return String(A || '').localeCompare(String(B || ''), 'tr') * st.dir; if (!isN(A)) return 1; if (!isN(B)) return -1; return (A - B) * st.dir; });
      P.forEach((x) => {
        const tr = tb.insertRow();
        V.cols.forEach(([c, , cls, f, tone]) => {
          if (c === 'symbol') { const td = cell(tr, x.symbol, 'hi'); td.style.cursor = 'pointer'; td.title = (x.name || '') + ' · tıkla: hisse kartı'; td.addEventListener('click', (e) => { e.stopPropagation(); if (window.STcard) window.STcard(x.symbol, x.mk); }); return; }
          if (c === 'sector') { cell(tr, String(x.sector || '').slice(0, 24), 'mu'); return; }
          if (c === 'fper') { cell(tr, String(x.fper || '—'), 'mu'); return; }
          const v = x[c]; cell(tr, f ? f(v, x) : N(v), (cls || '') + (tone ? ' ' + (tone(v, x) || '') : ''));
        });
      });
    });
    dash.draw(id + '-sec', (tb) => {
      tb.replaceChildren(); const P = data();
      const th = tb.parentElement && tb.parentElement.tHead; if (th) th.innerHTML = '<tr><th>Sektör</th><th class="r">Şirket</th><th class="r">' + V.metrics[st.color][0] + ' (medyan)</th>' + V.sec.map(([, l]) => '<th class="r">' + l + '</th>').join('') + '</tr>';
      Array.from(d3.group(P, (x) => x.sector || 'Diğer'), ([s, v]) => ({ s, n: v.length, m: med(v.map((x) => x[st.color])), cols: V.sec.map(([k]) => med(v.map((x) => x[k]))) }))
        .filter((r) => r.n >= 2).sort((a, b) => { const sg = ['nd_ebitda', 'de'].includes(st.color) ? -1 : 1; if (!isN(a.m)) return 1; if (!isN(b.m)) return -1; return (b.m - a.m) * sg; }).forEach((r) => {
          const tr = tb.insertRow(); cell(tr, r.s, ''); cell(tr, String(r.n), 'r mu');
          const td = cell(tr, isN(r.m) ? V.metrics[st.color][1](r.m) : '—', 'r'); td.style.background = isN(r.m) ? COLOR(V.metrics[st.color][2](r.m, st.uni)) : '';
          V.sec.forEach(([, , f], i) => cell(tr, f(r.cols[i]), 'r'));
        });
    });
  });
  window.FAviews = VIEWS;
})();
