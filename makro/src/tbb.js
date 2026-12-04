// TBB section: banks' financial statements (ta), provinces and regions (tl), Risk Merkezi (tr), calculator examples (tx).
// Rankings use tbb/m/key.json (key items of every bank and group); full statements load per bank as groups 't:m/<fam>/b<code>'.
(function () {
  const F = window.F45, B = window.BDDK; if (!F || !B) return;
  const { store, ld, N, SG, ML, QL, MY, QY, LN, STK, ln, C, PAL, tone, heatBg, isN, msg, hidden, PD, near, yago, lastN } = F;
  const BV = B.BV;
  const fold = B.fold;
  const Qo = { tipDate: QL, xFmt: QY }, Yo = { tipDate: (d) => String(PD(d).getUTCFullYear()), xFmt: (d) => String(d.getUTCFullYear()) }, Mo = { tipDate: ML, xFmt: MY };
  const td = (tr, t, cls) => { const c = tr.insertCell(); c.textContent = t; if (cls) c.className = cls; return c; };
  const elm = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const story = (el, L) => el.replaceChildren(...L.filter(Boolean).map(([h2, t]) => { const p = elm('p', 'story'); p.append(elm('b', null, h2), ' ' + t); return p; }));
  const getJ = (p) => fetch('tbb/' + p + '?v=' + BV).then((r) => { if (r.status === 404) throw new Error('not downloaded yet: the TBB history is still being fetched'); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  const cache = {}; const get = (p) => cache[p] || (cache[p] = getJ(p).catch((e) => { delete cache[p]; throw e; }));
  // draw helper for TBB panels: loads the listed JSON files, then fn(el, ...data)
  const W = (name, files, fn) => dash.draw(name, (el) => {
    if (hidden(el)) return;
    if (location.protocol === 'file:') return msg(el, 'Open the published page: this data is loaded on demand.');
    const fs = typeof files === 'function' ? files() : files;
    Promise.all(fs.map((p) => p.startsWith('t:') ? ld(p).then(() => store[p]) : get(p))).then((d) => { try { fn(el, ...d); } catch (e) { console.error(name, e); msg(el, 'Could not draw (' + e.message + ').'); } }).catch((e) => msg(el, e.message.startsWith('not downloaded') ? 'Not downloaded yet: the TBB history is still being fetched.' : 'Could not load data (' + e.message + ').'));
  });
  const kvW = (id, files, fn) => W(id, files, (el, ...d) => { const r = fn(...d); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });

  // ====================================================================== key items
  // K.fam[fam].ids[id][period] = values in K.cols order; ids 'b<code>' banks, 'g<no>' groups (g5 = whole system)
  const KEYF = 'm/key.json', META = 'meta/membership.json', GRPS = 'meta/groups.json';
  const ci = (K, k) => K.cols.indexOf(k);
  const CHAIN = ['q88', 'e01', 's02', 's18'], CHAINK = ['q88', 'e01', 'k02', 'k18'];
  let FAM = 's18'; try { FAM = localStorage.getItem('tt-tfam') || 's18'; } catch (e) { /* */ }
  const chainOf = (fam) => fam[0] === 'k' ? CHAINK : CHAIN;
  // series of one key for one id, chained over the statement families of the same kind (solo or consolidated)
  function ks(K, id, k, fam) {
    const c = ci(K, k), out = new Map();
    chainOf(fam || FAM).forEach((f) => { const F_ = K.fam[f]; if (!F_ || !F_.ids[id]) return; Object.entries(F_.ids[id]).forEach(([p, v]) => { if (isN(v[c])) out.set(p, v[c]); }); });
    return Array.from(out.entries()).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([p, y]) => ({ x: PD(p + '-01'), d: p, y }));
  }
  const SUMC = new Map();
  const at = (K, id, k, p, fam) => {
    const F_ = K.fam[fam || FAM]; if (!F_) return null; const r = F_.ids[id] && F_.ids[id][p]; const c = ci(K, k); if (r && isN(r[c])) return r[c];
    if (id !== 'g5') return null;   // the system: the sum of the banks when the group line is missing
    const key = (fam || FAM) + p + k; if (SUMC.has(key)) return SUMC.get(key);
    let t = 0, n = 0; Object.keys(F_.ids).forEach((b) => { if (b[0] !== 'b') return; const q = F_.ids[b][p]; if (q && isN(q[c])) { t += q[c]; n++; } });
    const v = n > 3 ? t : null; SUMC.set(key, v); return v;
  };
  const atAny = (K, id, k, p) => { for (const f of chainOf(FAM)) { const v = at(K, id, k, p, f); if (isN(v)) return v; } return null; };
  const ago = (p, n) => { const y = +p.slice(0, 4), m = +p.slice(5, 7); return (y - (n || 1)) + '-' + String(m).padStart(2, '0'); };
  // last four quarters of a year-to-date income line
  const q4 = (K, id, k, p) => { const m = +p.slice(5, 7); const v = atAny(K, id, k, p); if (!isN(v)) return null; if (m === 12) return v; const dec = atAny(K, id, k, (+p.slice(0, 4) - 1) + '-12'), ly = atAny(K, id, k, ago(p)); return isN(dec) && isN(ly) ? v + dec - ly : null; };
  const avg = (K, id, k, p) => { const a = atAny(K, id, k, p), b = atAny(K, id, k, ago(p)); return isN(a) && isN(b) ? (a + b) / 2 : a; };
  const ratio4 = (K, id, num, den, p) => { const n = q4(K, id, num, p), d = avg(K, id, den, p); return isN(n) && d ? n / d * 100 : null; };
  const ci4 = (K, id, p) => { const o = Math.abs(q4(K, id, 'pers', p) || 0) + Math.abs(q4(K, id, 'opx', p) || 0), g = q4(K, id, 'gop', p); return g > 0 && o ? o / g * 100 : null; };
  const periodsOf = (K, fam) => (K.fam[fam || FAM] || { periods: [] }).periods;
  const lastP = (K) => { const ps = periodsOf(K); for (let i = ps.length - 1; i >= 0; i--) if (isN(at(K, 'g5', 'ast', ps[i])) || bankIds(K, ps[i]).length > 5) return ps[i]; return ps[ps.length - 1]; };
  const bankIds = (K, p, fam) => { const F_ = K.fam[fam || FAM]; return F_ ? Object.keys(F_.ids).filter((id) => id[0] === 'b' && F_.ids[id][p] && isN(F_.ids[id][p][ci(K, 'ast')])) : []; };
  const nameOf = (K, id) => { for (const f of [FAM, 's18', 'k18', 's02', 'k02', 'q88']) { const n = K.fam[f] && K.fam[f].names[id]; if (n) return n; } return id; };
  const short = (n) => String(n || '').replace(/ (T\.?A\.?Ş\.?|A\.?Ş\.?|T\.A\.O\.|A\.O\.)$/i, '').replace(/^Türkiye Cumhuriyeti /, 'T.C. ').replace(/ Bankası$/, ' Bankası');
  const sector = (K, k, p) => at(K, 'g5', k, p);
  const TN = (v) => N(v / 1e6, 2) + ' tn TL', BN = (v) => N(v / 1e3, 0) + ' bn TL';
  const GRP = { 2: 'State deposit banks', 3: 'Private deposit banks', 4: 'Foreign banks', 9: 'Development & investment', 13: 'Under the Deposit Insurance Fund', 1: 'Deposit banks', 5: 'Banking system' };
  function groupOf(M, code, p) { for (const g of [2, 3, 4, 13, 9]) { const m = M[String(g)]; if (m && m[p] && m[p].some((x) => +x === +code)) return g; } return null; }
  let BANK = null; try { BANK = localStorage.getItem('tt-tbank'); } catch (e) { /* */ }
  const goBank = (id) => { BANK = id; try { localStorage.setItem('tt-tbank', id); } catch (e) { /* */ } if (window.TTshow) window.TTshow('ta', 'TBNK'); };

  // ---- KPIs ----
  const K1 = [KEYF];
  kvW('t-k-ast', K1, (K) => { const p = lastP(K); return { text: TN(sector(K, 'ast', p)) }; });
  kvW('t-k-ast-c', K1, (K) => { const p = lastP(K), a = sector(K, 'ast', p), b = sector(K, 'ast', ago(p)); const g = isN(b) && b ? (a / b - 1) * 100 : null; return { text: 'TBB members, ' + (FAM[0] === 's' ? 'solo' : 'consolidated') + ' · ' + QL(p + '-01') + ' · y/y ' + SG(g, 0) + '%', tone: g }; });
  kvW('t-k-lon', K1, (K) => ({ text: TN(sector(K, 'loan', lastP(K))) }));
  kvW('t-k-lon-c', K1, (K) => { const p = lastP(K), a = sector(K, 'loan', p), b = sector(K, 'loan', ago(p)); return { text: 'loans · y/y ' + SG(b ? (a / b - 1) * 100 : null, 0) + '% · ' + N(a / sector(K, 'ast', p) * 100, 0) + '% of assets' }; });
  kvW('t-k-dep', K1, (K) => ({ text: TN(sector(K, 'dep', lastP(K))) }));
  kvW('t-k-dep-c', K1, (K) => { const p = lastP(K), a = sector(K, 'dep', p), b = sector(K, 'dep', ago(p)); return { text: 'deposits · y/y ' + SG(b ? (a / b - 1) * 100 : null, 0) + '% · loans/deposits ' + N(sector(K, 'loan', p) / a * 100, 0) + '%' }; });
  kvW('t-k-np', K1, (K) => { const v = q4(K, 'g5', 'np', lastP(K)); return { text: isN(v) ? BN(v) : '—' }; });
  kvW('t-k-np-c', K1, (K) => { const p = lastP(K), a = q4(K, 'g5', 'np', p), b = q4(K, 'g5', 'np', ago(p)); const g = isN(a) && isN(b) && b > 0 ? (a / b - 1) * 100 : null; return { text: 'net profit, last 4 quarters · y/y ' + SG(g, 0) + '%', tone: g }; });
  kvW('t-k-roe', K1, (K) => { const v = ratio4(K, 'g5', 'np', 'eq', lastP(K)); return { text: isN(v) ? N(v, 1) + '%' : '—' }; });
  kvW('t-k-roe-c', K1, (K) => { const p = lastP(K), a = ratio4(K, 'g5', 'np', 'eq', p), b = ratio4(K, 'g5', 'np', 'eq', ago(p)), r = ratio4(K, 'g5', 'np', 'ast', p); return { text: 'ROE · ROA ' + N(r, 2) + '% · 1y ' + SG(isN(a) && isN(b) ? a - b : null, 1) + 'pp', tone: isN(a) && isN(b) ? a - b : null }; });
  kvW('t-k-nim', K1, (K) => { const v = ratio4(K, 'g5', 'nii', 'ast', lastP(K)); return { text: isN(v) ? N(v, 2) + '%' : '—' }; });
  kvW('t-k-nim-c', K1, (K) => { const p = lastP(K), a = ratio4(K, 'g5', 'nii', 'ast', p), b = ratio4(K, 'g5', 'nii', 'ast', ago(p)); return { text: 'net interest income / avg assets · 1y ' + SG(isN(a) && isN(b) ? a - b : null, 2) + 'pp', tone: isN(a) && isN(b) ? a - b : null }; });
  kvW('t-k-nb', K1, (K) => ({ text: String(bankIds(K, lastP(K)).length) }));
  kvW('t-k-nb-c', K1, (K) => ({ text: 'banks with statements · ' + QL(lastP(K) + '-01') }));
  const shares = (K, p) => { const T = sector(K, 'ast', p); return bankIds(K, p).map((id) => ({ id, s: at(K, id, 'ast', p) / T * 100 })).sort((a, b) => b.s - a.s); };
  kvW('t-k-top', K1, (K) => { const s = shares(K, lastP(K))[0]; return s && { text: short(nameOf(K, s.id)) }; });
  kvW('t-k-top-c', K1, (K) => { const s = shares(K, lastP(K))[0]; return s && { text: N(s.s, 1) + '% of sector assets' }; });
  kvW('t-k-c5', K1, (K) => { const s = shares(K, lastP(K)); return { text: N(d3.sum(s.slice(0, 5), (x) => x.s), 1) + '%' }; });
  kvW('t-k-c5-c', K1, (K) => { const p = lastP(K), s = shares(K, p), o = shares(K, ago(p, 5)); return { text: 'five largest banks · top 10 ' + N(d3.sum(s.slice(0, 10), (x) => x.s), 0) + '% · 5y ago ' + N(d3.sum(o.slice(0, 5), (x) => x.s), 1) + '%' }; });
  kvW('t-k-hhi', K1, (K) => { const s = shares(K, lastP(K)); return { text: N(d3.sum(s, (x) => x.s * x.s), 0) }; });
  kvW('t-k-hhi-c', K1, (K) => ({ text: 'Herfindahl index of assets (0–10,000)' }));
  kvW('t-k-ci', K1, (K) => { const v = ci4(K, 'g5', lastP(K)); return { text: isN(v) ? N(v, 1) + '%' : '—' }; });
  kvW('t-k-ci-c', K1, (K) => ({ text: 'staff and other operating costs / gross operating profit' }));
  kvW('t-k-fx', K1, (K) => { const p = lastP(K); const v = sector(K, 'depYP', p) / sector(K, 'dep', p) * 100; return { text: N(v, 1) + '%' }; });
  kvW('t-k-fx-c', K1, (K) => { const p = lastP(K); return { text: 'FX deposits · FX loans ' + N(sector(K, 'loanYP', p) / sector(K, 'loan', p) * 100, 0) + '% · FX assets ' + N(sector(K, 'astYP', p) / sector(K, 'ast', p) * 100, 0) + '%' }; });
  W('t-story', K1, (el, K) => {
    const p = lastP(K), s = shares(K, p), T = sector(K, 'ast', p), np = q4(K, 'g5', 'np', p), roe = ratio4(K, 'g5', 'np', 'eq', p);
    const rows = bankIds(K, p).map((id) => ({ id, roe: ratio4(K, id, 'np', 'eq', p), a: at(K, id, 'ast', p), g: (at(K, id, 'ast', p) / (atAny(K, id, 'ast', ago(p)) || NaN) - 1) * 100 })).filter((r) => isN(r.roe) && r.a > T * 0.01);
    const best = rows.slice().sort((a, b) => b.roe - a.roe)[0], fast = rows.filter((r) => isN(r.g)).sort((a, b) => b.g - a.g)[0];
    story(el, [
      ['SIZE', 'In ' + QL(p + '-01') + ' TBB’s ' + bankIds(K, p).length + ' member banks held ' + TN(T) + ' of assets. The largest, ' + short(nameOf(K, s[0].id)) + ', had ' + N(s[0].s, 1) + '%; the five largest ' + N(d3.sum(s.slice(0, 5), (x) => x.s), 0) + '%.'],
      isN(np) && ['PROFIT', 'They earned ' + BN(np) + ' over the last four quarters, a return on equity of ' + N(roe, 1) + '%.' + (best ? ' Among banks with at least 1% of assets the highest ROE was ' + short(nameOf(K, best.id)) + ' (' + N(best.roe, 0) + '%)' + (fast ? ' and the fastest growth ' + short(nameOf(K, fast.id)) + ' (' + SG(fast.g, 0) + '% y/y in assets).' : '.') : '')],
    ]);
  });
  dash.draw('ta-asof', (el) => { if (hidden(el)) return; get(KEYF).then((K) => B.idx('tbb').then((ix) => { el.textContent = 'Data: TBB data query system · families stored: ' + Object.entries(K.fam).map(([f, v]) => f + ' ' + (v.periods[0] || '') + '–' + (v.periods[v.periods.length - 1] || '')).join(', ') + ' · ' + ix.files.length + ' files · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '.'; })).catch(() => { el.textContent = 'TBB data is still being downloaded.'; }); });

  // ---- ranking table ----
  const RK = [
    ['bank', 'Bank', null], ['grp', 'Group', null], ['ast', 'Assets, TL bn', (K, id, p) => at(K, id, 'ast', p) / 1e3], ['sh', 'Share %', (K, id, p) => at(K, id, 'ast', p) / sector(K, 'ast', p) * 100],
    ['dsh', 'Δ share 1y, pp', (K, id, p) => { const a = at(K, id, 'ast', p) / sector(K, 'ast', p) * 100, b = atAny(K, id, 'ast', ago(p)) / sector(K, 'ast', ago(p)) * 100; return isN(a) && isN(b) ? a - b : null; }],
    ['lg', 'Assets y/y %', (K, id, p) => { const b = atAny(K, id, 'ast', ago(p)); return b ? (at(K, id, 'ast', p) / b - 1) * 100 : null; }],
    ['loan', 'Loans, TL bn', (K, id, p) => at(K, id, 'loan', p) / 1e3], ['dep', 'Deposits, TL bn', (K, id, p) => at(K, id, 'dep', p) / 1e3],
    ['ld', 'Loans / dep. %', (K, id, p) => { const d = at(K, id, 'dep', p); return d ? at(K, id, 'loan', p) / d * 100 : null; }],
    ['ea', 'Equity / assets %', (K, id, p) => at(K, id, 'eq', p) / at(K, id, 'ast', p) * 100],
    ['np', 'Net profit 4Q, TL bn', (K, id, p) => { const v = q4(K, id, 'np', p); return isN(v) ? v / 1e3 : null; }],
    ['roe', 'ROE %', (K, id, p) => ratio4(K, id, 'np', 'eq', p)], ['roa', 'ROA %', (K, id, p) => ratio4(K, id, 'np', 'ast', p)],
    ['nim', 'NIM %', (K, id, p) => ratio4(K, id, 'nii', 'ast', p)], ['ci', 'Cost / income %', (K, id, p) => ci4(K, id, p)],
    ['fx', 'FX dep. %', (K, id, p) => { const d = at(K, id, 'dep', p); return d ? at(K, id, 'depYP', p) / d * 100 : null; }],
  ];
  const HEAT = { lg: 15, dsh: 0.5, roe: 10, roa: 1, nim: 1.5, ci: -15, ea: 3, ld: null, fx: null };
  dash.draw('t-rank', {
    mount(el) {
      const ui = { sort: 'ast', dir: -1 }; el.__ui = ui;
      const bar = elm('div', 'br-c'); ui.fam = elm('select'); [['s18', 'Solo statements'], ['k18', 'Consolidated statements'], ['s02', 'Solo, 2002–2017 format'], ['k02', 'Consolidated, 2002–2017 format'], ['q88', 'Quarterly summary 1988–2001']].forEach(([k, t]) => ui.fam.appendChild(new Option(t, k))); ui.fam.value = FAM;
      ui.per = elm('select'); ui.q = elm('input', 'srch'); ui.q.type = 'search'; ui.q.placeholder = 'filter banks';
      bar.append(elm('b', null, 'STATEMENTS'), ui.fam, ui.per, ui.q); const tw = elm('div', 'tw br-t'); tw.style.maxHeight = '640px'; ui.t = elm('table', 'tb hm'); tw.appendChild(ui.t); el.append(bar, tw);
      ui.fam.addEventListener('change', () => { FAM = ui.fam.value; try { localStorage.setItem('tt-tfam', FAM); } catch (e) { /* */ } ui.per.replaceChildren(); paintRank(el); ['t-k-ast', 't-k-ast-c', 't-shr', 't-conc'].forEach((n) => window.TTredraw && window.TTredraw(n)); });
      ui.per.addEventListener('change', () => paintRank(el)); ui.q.addEventListener('input', () => paintRank(el));
      return ui;
    },
    update(el) { if (!el.__ui || hidden(el)) return; Promise.all([get(KEYF), get(META)]).then(([K, M]) => { el.__K = K; el.__M = M; paintRank(el); }).catch((e) => msg(el.__ui.t, 'Not downloaded yet: the TBB history is still being fetched.')); }
  });
  function paintRank(el) {
    const ui = el.__ui, K = el.__K, M = el.__M; if (!K) return;
    const ps = periodsOf(K, FAM).filter((p) => bankIds(K, p).length > 3);
    if (!ps.length) { ui.t.replaceChildren(); return msg(ui.t, 'This statement family is still being downloaded.'); }
    if (!ui.per.options.length) { ps.slice().reverse().forEach((p) => ui.per.appendChild(new Option(QL(p + '-01'), p))); }
    const p = ui.per.value || ps[ps.length - 1]; const q = fold(ui.q.value || '');
    const rows = bankIds(K, p).map((id) => { const r = { id, bank: short(nameOf(K, id)), grp: GRP[groupOf(M, id.slice(1), p)] || '' }; RK.forEach(([k, , f]) => { if (f) { const v = f(K, id, p); r[k] = isN(v) ? v : null; } }); return r; }).filter((r) => !q || fold(r.bank + ' ' + r.grp).includes(q));
    const S = {}; RK.forEach(([k, , f]) => { if (f && k !== 'bank') { const vs = rows.map((r) => r[k]).filter(isN).sort((a, b) => a - b); S[k] = vs[Math.floor(vs.length / 2)]; } });
    rows.sort((a, b) => { const x = a[ui.sort], y = b[ui.sort]; if (typeof x === 'string' || typeof y === 'string') return String(x).localeCompare(String(y), 'tr') * ui.dir; return ((isN(x) ? x : -Infinity) - (isN(y) ? y : -Infinity)) * ui.dir; });
    ui.t.replaceChildren(); const h = ui.t.createTHead().insertRow();
    RK.forEach(([k, l]) => { const c = elm('th', k === 'bank' || k === 'grp' ? null : 'r', l + (ui.sort === k ? (ui.dir < 0 ? ' ▼' : ' ▲') : '')); c.style.cursor = 'pointer'; c.addEventListener('click', () => { ui.dir = ui.sort === k ? -ui.dir : (k === 'bank' || k === 'grp' ? 1 : -1); ui.sort = k; paintRank(el); }); h.appendChild(c); });
    const tb = ui.t.createTBody(); h.insertCell(0).outerHTML = '<th>#</th>';
    rows.forEach((r, i) => {
      const tr = tb.insertRow(); tr.style.cursor = 'pointer'; tr.addEventListener('click', () => goBank(r.id)); td(tr, String(i + 1), 'mu');
      RK.forEach(([k]) => {
        if (k === 'bank') return td(tr, r.bank, 'am'); if (k === 'grp') return td(tr, r.grp, 'mu');
        const v = r[k], d = ['dsh', 'roa', 'nim'].includes(k) ? 2 : ['ast', 'loan', 'dep', 'np'].includes(k) ? 0 : 1;
        const c = td(tr, isN(v) ? (k === 'dsh' ? SG(v, 2) : N(v, d)) : '—', 'r' + (k === 'ast' ? ' yl' : ''));
        const hs = HEAT[k]; if (hs != null && isN(v) && isN(S[k])) c.style.background = heatBg(hs < 0 ? S[k] - v : v - S[k], Math.abs(hs));
      });
    });
  }
  W('t-shr', [KEYF], (el, K) => {
    const ps = periodsOf(K).filter((p) => bankIds(K, p).length > 3), p = ps[ps.length - 1]; const top = shares(K, p).slice(0, 10);
    const all = []; chainOf(FAM).forEach((f) => periodsOf(K, f).forEach((q) => { if (!all.includes(q)) all.push(q); })); all.sort();
    LN(el, top.map((t, i) => ln(short(nameOf(K, t.id)), PAL[i % PAL.length], all.map((q) => { const v = atAny(K, t.id, 'ast', q), T = (() => { const g = isN(at(K, 'g5', 'ast', q, FAM)) ? at(K, 'g5', 'ast', q, FAM) : null; if (g) return g; for (const f of chainOf(FAM)) { const x = at(K, 'g5', 'ast', q, f); if (isN(x)) return x; } return null; })(); return isN(v) && T ? { x: PD(q + '-01'), y: v / T * 100 } : null; }).filter(Boolean), { width: i < 3 ? 2.2 : 1.4 })), Object.assign({ height: 320, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, Qo));
  });
  W('t-conc', [KEYF], (el, K) => {
    const all = []; chainOf(FAM).forEach((f) => periodsOf(K, f).forEach((q) => { if (!all.includes(q)) all.push(q); })); all.sort();
    const pts = all.map((q) => { let ids = []; for (const f of chainOf(FAM)) { const b = bankIds(K, q, f); if (b.length > ids.length) ids = b.map((id) => [id, f]); } const T = ids.reduce((a, [id, f]) => a + (at(K, id, 'ast', q, f) || 0), 0); if (!T || ids.length < 4) return null; const s = ids.map(([id, f]) => at(K, id, 'ast', q, f) / T * 100).sort((a, b) => b - a); return { x: PD(q + '-01'), c5: d3.sum(s.slice(0, 5)), c10: d3.sum(s.slice(0, 10)), h: d3.sum(s, (v) => v * v) / 100 }; }).filter(Boolean);
    LN(el, [ln('Five largest', C.am, pts.map((p) => ({ x: p.x, y: p.c5 })), { width: 2.4 }), ln('Ten largest', C.cy, pts.map((p) => ({ x: p.x, y: p.c10 })), { width: 2 }), ln('HHI ÷ 100', C.gy, pts.map((p) => ({ x: p.x, y: p.h })), { dash: true })], Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }, Qo));
  });

  // ---- one bank ----
  dash.draw('t-bpick', {
    mount(el) { const bar = elm('div', 'br-c'); const sel = elm('select'); bar.append(elm('b', null, 'BANK'), sel); el.append(bar); el.__sel = sel; sel.addEventListener('change', () => { BANK = sel.value; try { localStorage.setItem('tt-tbank', BANK); } catch (e) { /* */ } ['t-b-size', 't-b-shr', 't-b-pl', 't-b-rat', 't-b-mix', 't-b-fx', 't-b-tbl'].forEach((n) => window.TTredraw && window.TTredraw(n)); }); return sel; },
    update(el) {
      if (hidden(el)) return; get(KEYF).then((K) => {
        const p = lastP(K), ids = shares(K, p).map((s) => s.id); const sel = el.__sel;
        const old = Object.values(K.fam).flatMap((f) => Object.keys(f.ids)).filter((id) => id[0] === 'b' && !ids.includes(id)).filter((v, i, a) => a.indexOf(v) === i);
        if (sel.options.length < 2) { sel.replaceChildren(); const g1 = elm('optgroup'); g1.label = 'Banks now (by assets)'; ids.forEach((id) => g1.appendChild(new Option(short(nameOf(K, id)), id))); const g2 = elm('optgroup'); g2.label = 'Bank groups'; [5, 1, 2, 3, 4, 9, 13].forEach((g) => g2.appendChild(new Option(GRP[g], 'g' + g))); const g3 = elm('optgroup'); g3.label = 'Banks no longer reporting'; old.sort((a, b) => nameOf(K, a).localeCompare(nameOf(K, b), 'tr')).forEach((id) => g3.appendChild(new Option(short(nameOf(K, id)), id))); sel.append(g1, g2, g3); }
        if (!BANK || !Array.from(sel.options).some((o) => o.value === BANK)) { BANK = ids[0]; ['t-b-size', 't-b-shr', 't-b-pl', 't-b-rat', 't-b-mix', 't-b-fx', 't-b-tbl'].forEach((n) => window.TTredraw && window.TTredraw(n)); } sel.value = BANK;
      }).catch(() => msg(el, 'Not downloaded yet.'));
    }
  });
  const bk = () => BANK || 'g5';
  W('t-b-size', [KEYF], (el, K) => LN(el, [['ast', 'Total assets', C.wh], ['loan', 'Loans', C.am], ['dep', 'Deposits', C.cy], ['eq', 'Equity', C.gr], ['sec', 'Securities', C.pu]].map(([k, l, c], i) => ln(l, c, ks(K, bk(), k).map((p) => ({ x: p.x, y: p.y / 1e3 })), { width: i ? 1.8 : 2.6 })), Object.assign({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL', title: nameOf(K, bk()) }, Qo)));
  W('t-b-shr', [KEYF], (el, K) => LN(el, [['ast', 'Assets', C.wh], ['loan', 'Loans', C.am], ['dep', 'Deposits', C.cy], ['np', 'Net profit (year to date)', C.gr]].map(([k, l, c]) => ln(l, c, ks(K, bk(), k).map((p) => { let T = null; for (const f of chainOf(FAM)) { const x = at(K, 'g5', k, p.d, f); if (isN(x)) { T = x; break; } } return T ? { x: p.x, y: p.y / T * 100 } : null; }).filter(Boolean), { width: k === 'ast' ? 2.6 : 1.8, dash: k === 'np' })), Object.assign({ height: 280, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%' }, Qo)));
  const qflow = (K, id, k) => { const s = ks(K, id, k); return s.map((p, i) => { const m = +p.d.slice(5, 7); if (m === 3) return { x: p.x, d: p.d, y: p.y }; const pr = s[i - 1]; return pr && pr.d.slice(0, 4) === p.d.slice(0, 4) && +pr.d.slice(5, 7) === m - 3 ? { x: p.x, d: p.d, y: p.y - pr.y } : null; }).filter(Boolean); };
  W('t-b-pl', [KEYF], (el, K) => {
    const id = bk(), m = (k, sg) => new Map(qflow(K, id, k).map((p) => [p.d, (sg ? -Math.abs(p.y) : p.y) / 1e3])); const nii = m('nii'), fee = m('fee'), ecl = m('ecl', -1), pers = m('pers', -1), opx = m('opx', -1), np = m('np');
    const rows = qflow(K, id, 'nii').slice(-24).map((p) => ({ x: p.x, d: p.d, nii: nii.get(p.d), fee: fee.get(p.d), ecl: ecl.get(p.d), pers: pers.get(p.d), opx: opx.get(p.d), np: np.get(p.d) }));
    STK(el, rows, [{ key: 'nii', label: 'Net interest income', color: C.cy }, { key: 'fee', label: 'Net fees', color: C.gr }, { key: 'ecl', label: 'Provisions', color: C.rd }, { key: 'pers', label: 'Staff costs', color: C.pu }, { key: 'opx', label: 'Other operating costs', color: C.or }], Object.assign({ line: 'np', lineLabel: 'Net profit', height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL' }, Qo));
  });
  W('t-b-rat', [KEYF], (el, K) => {
    const ps = ks(K, bk(), 'ast').map((p) => p.d); const ser = (id, f) => ps.map((p) => { const v = f(K, id, p); return isN(v) ? { x: PD(p + '-01'), y: v } : null; }).filter(Boolean);
    LN(el, [ln('ROE', C.gr, ser(bk(), (K_, id, p) => ratio4(K_, id, 'np', 'eq', p)), { width: 2.4 }), ln('ROE, sector', C.gr, ser('g5', (K_, id, p) => ratio4(K_, id, 'np', 'eq', p)), { dash: true }), ln('NIM', C.cy, ser(bk(), (K_, id, p) => ratio4(K_, id, 'nii', 'ast', p)), { width: 2.4 }), ln('NIM, sector', C.cy, ser('g5', (K_, id, p) => ratio4(K_, id, 'nii', 'ast', p)), { dash: true }), ln('Cost / income ÷ 10', C.or, ser(bk(), (K_, id, p) => { const v = ci4(K_, id, p); return isN(v) ? v / 10 : null; }), { width: 1.6 })], Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) }, Qo));
  });
  W('t-b-mix', [KEYF], (el, K) => { const a = new Map(ks(K, bk(), 'ast').map((p) => [p.d, p.y])); const sh = (k, l, c, o) => ln(l, c, ks(K, bk(), k).map((p) => a.get(p.d) ? { x: p.x, y: p.y / a.get(p.d) * 100 } : null).filter(Boolean), o || {}); LN(el, [sh('loan', 'Loans', C.am, { width: 2.4 }), sh('sec', 'Securities', C.pu), sh('dep', 'Deposits', C.cy, { width: 2.4 }), sh('borr', 'Borrowing from banks', C.bl), sh('iss', 'Bonds issued', C.or), sh('eq', 'Equity', C.gr)], Object.assign({ height: 280, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Qo)); });
  W('t-b-fx', [KEYF], (el, K) => { const fx = (k, l, c) => { const t = new Map(ks(K, bk(), k).map((p) => [p.d, p.y])); return ln(l, c, ks(K, bk(), k + 'YP').map((p) => t.get(p.d) ? { x: p.x, y: p.y / t.get(p.d) * 100 } : null).filter(Boolean), { width: 2.2 }); }; LN(el, [fx('ast', 'Assets', C.wh), fx('loan', 'Loans', C.am), fx('dep', 'Deposits', C.cy)], Object.assign({ height: 280, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Qo)); });
  const tfam = () => (FAM[0] === 'k' ? 'k18' : 's18');
  W('t-b-tbl', () => ['t:m/' + tfam() + '/' + bk(), 'meta/items_' + tfam() + '.json'], (el, j, MI) => {
    el.replaceChildren(); if (!j) return; const tw = el.closest('.tw'); if (tw) tw.style.maxHeight = '640px';
    const main = new Set(MI.filter((o) => o.main).map((o) => o.uk)); const L = j.d.length - 1, Y = j.d.findIndex((d) => d === (+j.d[L].slice(0, 4) - 1) + j.d[L].slice(4)); const iA = j.items.findIndex((it) => /^xi\. varliklar toplami$/.test(fold(it.n))); const A = iA >= 0 ? j.v[j.I[iA + ':2']][L] : null;
    const cap = el.closest('.pn').querySelector('[data-cap]'); if (cap) cap.textContent = j.meta.group + ' · ' + QL(j.d[L]) + ' · ' + j.meta.title + '. Click a line to chart it in the data browser (TTAB).';
    j.items.forEach((it, i) => {
      if (it.uk && !main.has(it.uk)) return;   // footnotes stay in the data browser
      const v = (k, t) => { const x = j.v[j.I[i + ':' + k]]; return x ? x[t] : null; }; const tot = v(2, L); if (!isN(tot)) return;
      const tr = el.insertRow(); tr.dataset.bopen = 'tbb:m/' + tfam() + '/' + bk() + '.json|' + it.n; tr.style.cursor = 'pointer';
      const top = /^\d\. [A-ZÇĞİÖŞÜ]/.test(it.n) || /^[IVX]+\./.test(it.n); td(tr, it.n.replace(/^.* › /, ''), top ? 'am' : 'mu');
      td(tr, N(v(0, L) / 1e3, 1), 'r'); td(tr, N(v(1, L) / 1e3, 1), 'r'); td(tr, N(tot / 1e3, 1), 'r yl'); const y = Y >= 0 ? v(2, Y) : null; td(tr, isN(y) ? N(y / 1e3, 1) : '—', 'r mu');
      const g = isN(y) && y > 0 && tot > 0 ? (tot / y - 1) * 100 : null; tone(td(tr, isN(g) ? SG(g, 0) + '%' : '—', 'r'), g); td(tr, A ? N(tot / A * 100, 1) + '%' : '', 'r mu');
    });
  });

  // ---- compare ----
  const CK = [['ast', 'Total assets'], ['loan', 'Loans'], ['dep', 'Deposits'], ['eq', 'Equity'], ['sec', 'Securities'], ['borr', 'Borrowing from banks'], ['iss', 'Bonds issued'], ['gar', 'Guarantees'], ['der', 'Derivatives'], ['np', 'Net profit'], ['nii', 'Net interest income'], ['fee', 'Net fees'], ['ecl', 'Provisions'], ['pers', 'Staff costs'], ['roe', 'ROE (ratio)'], ['roa', 'ROA (ratio)'], ['nim', 'NIM (ratio)'], ['ci', 'Cost / income (ratio)'], ['ld', 'Loans / deposits (ratio)'], ['fxd', 'FX share of deposits (ratio)']];
  const FLOW = ['np', 'nii', 'fee', 'ecl', 'pers', 'opx', 'ii', 'ie', 'gop', 'pre'];
  dash.draw('t-cmp', {
    mount(el) {
      const ui = {}; el.__ui = ui; const bar = elm('div', 'br-c'); ui.k = elm('select'); CK.forEach(([k, l]) => ui.k.appendChild(new Option(l, k)));
      ui.m = elm('select'); [['lv', 'level, TL bn (income: last 4 quarters)'], ['sh', 'share of sector, %'], ['yy', '% change y/y'], ['pa', '% of the bank’s assets']].forEach(([k, l]) => ui.m.appendChild(new Option(l, k)));
      ui.rg = elm('select'); [['5', '5 years'], ['10', '10 years'], ['0', 'all']].forEach(([k, l]) => ui.rg.appendChild(new Option(l, k)));
      bar.append(elm('b', null, 'ITEM'), ui.k, ui.m, ui.rg); ui.box = elm('div', 'cmp-banks'); ui.box.style.cssText = 'display:flex;flex-wrap:wrap;gap:2px 10px;font-size:11px;margin:4px 0;max-height:120px;overflow:auto';
      ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '360px'; el.append(bar, ui.box, ui.ch);
      [ui.k, ui.m, ui.rg].forEach((x) => x.addEventListener('change', () => paintCmp(el)));
      try { ui.sel = JSON.parse(localStorage.getItem('tt-tcmp') || 'null'); } catch (e) { /* */ }
      return ui;
    },
    update(el) { if (!el.__ui || hidden(el)) return; get(KEYF).then((K) => { el.__K = K; paintCmp(el); }).catch(() => msg(el.__ui.ch, 'Not downloaded yet.')); }
  });
  function paintCmp(el) {
    const ui = el.__ui, K = el.__K; const p = lastP(K), ids = shares(K, p).map((s) => s.id);
    if (!ui.sel) ui.sel = ids.slice(0, 6);
    if (!ui.box.childElementCount) { ['g5', 'g2', 'g3', 'g4', 'g9'].concat(ids).forEach((id) => { const lb = elm('label'); const cb = elm('input'); cb.type = 'checkbox'; cb.value = id; cb.checked = ui.sel.includes(id); cb.addEventListener('change', () => { ui.sel = Array.from(ui.box.querySelectorAll('input:checked')).map((x) => x.value); try { localStorage.setItem('tt-tcmp', JSON.stringify(ui.sel)); } catch (e) { /* */ } paintCmp(el); }); lb.append(cb, ' ' + (id[0] === 'g' ? '◆ ' + GRP[id.slice(1)] : short(nameOf(K, id)))); ui.box.appendChild(lb); }); }
    const k = ui.k.value, m = ui.m.value;
    const val = (id, q) => { if (k === 'roe') return ratio4(K, id, 'np', 'eq', q); if (k === 'roa') return ratio4(K, id, 'np', 'ast', q); if (k === 'nim') return ratio4(K, id, 'nii', 'ast', q); if (k === 'ci') return ci4(K, id, q); if (k === 'ld') { const d = atAny(K, id, 'dep', q); return d ? atAny(K, id, 'loan', q) / d * 100 : null; } if (k === 'fxd') { const d = atAny(K, id, 'dep', q); return d ? atAny(K, id, 'depYP', q) / d * 100 : null; } return FLOW.includes(k) ? q4(K, id, k, q) : atAny(K, id, k, q); };
    const ratio = ['roe', 'roa', 'nim', 'ci', 'ld', 'fxd'].includes(k);
    const all = []; chainOf(FAM).forEach((f) => periodsOf(K, f).forEach((q) => { if (!all.includes(q)) all.push(q); })); all.sort();
    const t0 = ui.rg.value === '0' ? '' : ago(all[all.length - 1], +ui.rg.value);
    const ser = ui.sel.map((id, i) => ln(id[0] === 'g' ? '◆ ' + GRP[id.slice(1)] : short(nameOf(K, id)), id === 'g5' ? C.wh : PAL[i % PAL.length], all.filter((q) => q >= t0).map((q) => {
      let v = val(id, q); if (!isN(v)) return null;
      if (!ratio) { if (m === 'sh') { const T = val('g5', q); v = T ? v / T * 100 : null; } else if (m === 'yy') { const b = val(id, ago(q)); v = isN(b) && b > 0 && v > 0 ? (v / b - 1) * 100 : null; } else if (m === 'pa') { const a = atAny(K, id, 'ast', q); v = a ? v / a * 100 : null; } else v = v / 1e3; }
      return isN(v) ? { x: PD(q + '-01'), y: v } : null; }).filter(Boolean), { width: id === 'g5' ? 2.6 : 1.8, dash: id[0] === 'g' && id !== 'g5' }));
    LN(ui.ch, ser, Object.assign({ height: 360, yFmt: (v) => N(v, Math.abs(v) < 10 ? 1 : 0), tipFmt: (v) => N(v, 2) + (ratio || m !== 'lv' ? '%' : ' bn TL') }, Qo));
  }

  // ---- groups ----
  const GG = [[2, C.rd], [3, C.am], [4, C.cy], [9, C.pu], [13, C.gy]];
  const gser = (K, f, no13) => { const all = []; chainOf(FAM).forEach((x) => periodsOf(K, x).forEach((q) => { if (!all.includes(q)) all.push(q); })); all.sort(); return GG.filter(([g]) => !(no13 && g === 13)).map(([g, c]) => ln(GRP[g], c, all.map((q) => { const v = f('g' + g, q); return isN(v) ? { x: PD(q + '-01'), y: v } : null; }).filter(Boolean), { width: 2 })); };
  W('t-g-shr', [KEYF], (el, K) => LN(el, gser(K, (id, q) => { const a = atAny(K, id, 'ast', q), T = atAny(K, 'g5', 'ast', q); return isN(a) && T ? a / T * 100 : null; }), Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Qo)));
  W('t-g-roe', [KEYF], (el, K) => LN(el, gser(K, (id, q) => ratio4(K, id, 'np', 'eq', q), true), Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', refs: [{ y: 0, label: '' }] }, Qo)));
  W('t-g-nim', [KEYF], (el, K) => LN(el, gser(K, (id, q) => ratio4(K, id, 'nii', 'ast', q), true), Object.assign({ height: 280, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%' }, Qo)));
  W('t-g-ld', [KEYF], (el, K) => LN(el, gser(K, (id, q) => { const d = atAny(K, id, 'dep', q); return d ? atAny(K, id, 'loan', q) / d * 100 : null; }, true), Object.assign({ height: 280, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Qo)));

  // ====================================================================== provinces and regions
  // b/p<uk>.json: items = provinces then regions ('b'), one row per year ('YYYY-12'); column TOPLAM
  let IX = null; const ixP = () => (IX ? Promise.resolve(IX) : B.idx('tbb').then((ix) => (IX = ix)));
  const PAR = { sav: /^tasarruf mevduati$/, com: /^ticari kuruluslar mevduati$/, pub: /^resmi kuruluslar mevduati$/, bnk: /^bankalar mevduati$/, oth: /^diger mevduat$/, fx: /^doviz tevdiat hesaplari$/, gold: /^altin depo hesabi$/, cd: /^mevduat sertifikasi$/, br: /^sube sayisi$|^yurt ?ici sube/, st: /^calisan sayisi$/, atm: /^atm sayisi$/, pos: /^pos sayisi$/, mer: /^uye isyeri sayisi$/ };
  const DEPK = ['sav', 'com', 'pub', 'bnk', 'oth', 'fx', 'gold'];
  const parFile = (ix, k) => { const f = ix.files.find((x) => x.p.startsWith('b/') && PAR[k].test(fold(x.title || ''))); return f ? 't:' + f.p.replace(/\.json$/, '') : null; };
  let PROV = null; try { PROV = localStorage.getItem('tt-tprov'); } catch (e) { /* */ }
  let RDP = null;
  function regData() {
    return RDP || (RDP = ixP().then((ix) => {
      const keys = Object.keys(PAR).filter((k) => parFile(ix, k));
      const lf = ix.files.filter((x) => x.p.startsWith('b/') && /^iht\.? ?(disi )?kred/.test(fold(x.title || ''))).map((x) => 't:' + x.p.replace(/\.json$/, ''));
      return Promise.all(keys.map((k) => ld(parFile(ix, k)).then(() => [k, store[parFile(ix, k)]])).concat(lf.map((g) => ld(g).then(() => ['~' + g, store[g]])))).then((a) => {
        const R = {}, L = []; a.forEach(([k, j]) => { if (k[0] === '~') L.push(j); else R[k] = j; });
        if (L.length) R.loan = sumJ(L);
        return Promise.all([popData().catch(() => null), cpiData().catch(() => null)]).then(() => R);
      });
    }).catch((e) => { RDP = null; throw e; }));
  }
  // ---- per person: TÜİK province populations (ADNKS year-end; 2000–2006 estimates), regions = sum of their provinces ----
  const POPG = 'u:DF_ADNKS_T30';
  let PC = false; try { PC = localStorage.getItem('tt-tpc') === '1'; } catch (e) { /* */ }
  const NUTS = { TR1: 'İstanbul', TR2: 'Batı Marmara', TR3: 'Ege', TR4: 'Doğu Marmara', TR5: 'Batı Anadolu', TR6: 'Akdeniz', TR7: 'Orta Anadolu', TR8: 'Batı Karadeniz', TR9: 'Doğu Karadeniz', TRA: 'Kuzeydoğu Anadolu', TRB: 'Ortadoğu Anadolu', TRC: 'Güneydoğu Anadolu' };
  const PALIAS = { 'İçel': 'Mersin', 'Nevsehir': 'Nevşehir', 'Afyon': 'Afyonkarahisar', 'K.Maraş': 'Kahramanmaraş', 'Kahramanmaras': 'Kahramanmaraş' };
  let POPM = null, POPP = null;
  function popData() {
    return POPP || (POPP = ld(POPG).then(() => {
      const U = window.TU, j = store[POPG]; const dm = j.dims.find((x) => x.id === 'IKAMET_YERI').codes; const M = {}, REG = {};
      Object.entries(dm).forEach(([c, l]) => { if (c === '_T') return; const m = new Map(); U.one(POPG, { IKAMET_YERI: c, ADNKS_GOSTERGE: 'NUFUS_TAHMINI' }).forEach((q) => m.set(+q.d.slice(0, 4), q.y)); U.one(POPG, { IKAMET_YERI: c, ADNKS_GOSTERGE: 'NUFUS' }).forEach((q) => m.set(+q.d.slice(0, 4), q.y));
        M[c === 'TR' ? 'Tüm Bölgeler' : l] = m; const r = NUTS[c.slice(0, 3)]; if (c.length === 5 && r) { const rm = REG[r] || (REG[r] = new Map()); m.forEach((v, y) => rm.set(y, (rm.get(y) || 0) + v)); } });
      Object.entries(REG).forEach(([r, m]) => { if (!M[r]) M[r] = m; });
      const TOT = new Map(); Object.values(REG).forEach((m) => m.forEach((v, y) => TOT.set(y, (TOT.get(y) || 0) + v))); const tr = M['Tüm Bölgeler'] || new Map(); TOT.forEach((v, y) => { if (!tr.has(y)) tr.set(y, v); }); M['Tüm Bölgeler'] = tr;
      return (POPM = M);
    }).catch((e) => { POPP = null; throw e; }));
  }
  // population of a province or region in year y (the latest year stands in for the year after it)
  function popOf(n, y) { if (!POPM) return null; const m = POPM[PALIAS[n] || n]; if (!m) return null; if (m.has(y)) return m.get(y); const mx = Math.max(...m.keys()); return y === mx + 1 ? m.get(mx) : null; }
  const PCK = { dep: [1e9, 'TL per person'], sav: [1e9, 'TL per person'], fx: [1e9, 'TL per person'], com: [1e9, 'TL per person'], gold: [1e9, 'TL per person'], loan: [1e9, 'TL per person'], st: [1e4, 'per 10,000 people'], atm: [1e4, 'per 10,000 people'], pos: [1e3, 'per 1,000 people'], mer: [1e3, 'per 1,000 people'] };
  // real terms: deflated by December CPI (EVDS, 2003 = 100) to the prices of the latest year in the data
  let REAL = false; try { REAL = localStorage.getItem('tt-treal') === '1'; } catch (e) { /* */ }
  let CPIY = null;
  function cpiData() { return ld('tukfiy2003').then(() => { const j = store.tukfiy2003; const i = j.I['TUFE'] != null ? j.I['TUFE'] : 0; const m = new Map(); j.d.forEach((d, t) => { if (d.slice(5, 7) === '12' && j.v[i][t] != null) m.set(+d.slice(0, 4), j.v[i][t]); }); CPIY = m; return m; }); }
  const MONEY = ['dep', 'sav', 'fx', 'com', 'gold', 'loan'];
  // factor that turns TL of year y into TL of year y0 (null when CPI is missing)
  const rf = (y, y0) => { if (!CPIY) return null; const a = CPIY.get(y), b = CPIY.get(y0) || CPIY.get(Math.max(...CPIY.keys())); return a && b ? b / a : null; };
  const PCDRAW = ['l-rank', 'l-tbl', 'l-c-dep', 'l-c-net', 'l-c-pos', 'l-r-dep', 'l-r-br', 'l-pc', 'l-k-dep-c', 'l-k-br-c', 'l-trd', 'l-hm'];
  function setReal(v) { REAL = !!v; try { localStorage.setItem('tt-treal', REAL ? '1' : '0'); } catch (e) { /* */ } PCDRAW.forEach((n) => window.TTredraw && window.TTredraw(n)); }
  function setPC(v) { PC = !!v; try { localStorage.setItem('tt-tpc', PC ? '1' : '0'); } catch (e) { /* */ } PCDRAW.forEach((n) => window.TTredraw && window.TTredraw(n)); }
  // one table-like object that adds several regional files item by item and year by year (all loan types)
  function sumJ(L) {
    const ds = Array.from(new Set(L.flatMap((j) => j.d))).sort().filter((d) => L.filter((j) => j.d.includes(d)).length * 2 >= L.length), names = Array.from(new Set(L.flatMap((j) => j.items.map((it) => it.n))));
    const items = names.map((n) => L.map((j) => j.items.find((it) => it.n === n)).find(Boolean));
    const o = { items, cols: ['TOPLAM'], d: ds, v: [], I: {} };
    names.forEach((n, i) => { o.I[i + ':0'] = i; o.v.push(ds.map((d) => { let t = null; L.forEach((j) => { const ii = j.items.findIndex((it) => it.n === n), tt = j.d.indexOf(d); if (ii < 0 || tt < 0) return; const x = j.v[j.I[ii + ':' + (j.cols.length - 1)]][tt]; if (isN(x)) t = (t || 0) + x; }); return t; })); });
    return o;
  }
  const RW = (name, fn) => dash.draw(name, (el) => { if (hidden(el)) return; if (location.protocol === 'file:') return msg(el, 'Open the published page.'); regData().then((R) => { if (!Object.keys(R).length) return msg(el, 'Not downloaded yet: the TBB history is still being fetched.'); try { fn(el, R); } catch (e) { console.error(name, e); msg(el, 'Could not draw (' + e.message + ').'); } }).catch((e) => msg(el, 'Not downloaded yet (' + e.message + ').')); });
  const rv = (j, name, t) => { if (!j) return null; const i = j.items.findIndex((it) => it.n === name); if (i < 0) return null; const v = j.v[j.I[i + ':' + (j.cols.length - 1)]]; return v[t == null ? v.length - 1 : t]; };
  const provs = (j) => j.items.filter((it) => it.f !== 'b').map((it) => it.n);
  const regs = (j) => j.items.filter((it) => it.f === 'b').map((it) => it.n);
  // t indexes R.sav's dates; every other file is looked up by the same date (their histories start in different years)
  const depOf = (R, name, t) => { const d = R.sav.d[t]; if (d == null) return 0; return DEPK.reduce((a, k) => { const j = R[k]; if (!j) return a; const v = rv(j, name, j === R.sav ? t : j.d.indexOf(d)); return a + (isN(v) ? v : 0); }, 0); };
  const tIdx = (j, y) => j.d.findIndex((d) => d.startsWith(String(y)));
  const lastY = (R) => { const j = R.sav || Object.values(R)[0]; return +j.d[j.d.length - 1].slice(0, 4); };
  const kvR = (id, fn) => RW(id, (el, R) => { const r = fn(R); el.textContent = r ? r.text : '—'; tone(el, r && r.tone); });
  const TT_ = (R, y) => { const j = R.sav; const t = tIdx(j, y); return provs(j).reduce((a, n) => a + depOf(R, n, t), 0); };
  kvR('l-k-n', (R) => ({ text: String(provs(R.sav || Object.values(R)[0]).length) }));
  kvR('l-k-n-c', (R) => ({ text: 'provinces · latest year ' + lastY(R) + ' · ' + regs(R.sav).length + ' regions' }));
  kvR('l-k-dep', (R) => ({ text: TN(TT_(R, lastY(R))) }));
  kvR('l-k-dep-c', (R) => { const y = lastY(R), a = TT_(R, y), b = TT_(R, y - 1); const p = popOf('Tüm Bölgeler', y); return { text: 'deposits, all types · ' + y + ' · y/y ' + SG(b ? (a / b - 1) * 100 : null, 0) + '%' + (p ? ' · ' + N(a * 1e6 / p / 1e3, 0) + 'k TL per person' : '') }; });
  const istS = (R, y) => { const t = tIdx(R.sav, y); return depOf(R, 'İstanbul', t) / TT_(R, y) * 100; };
  kvR('l-k-ist', (R) => ({ text: N(istS(R, lastY(R)), 1) + '%' }));
  kvR('l-k-ist-c', (R) => { const y = lastY(R); return { text: 'İstanbul’s share of deposits · 10y ago ' + N(istS(R, y - 10), 1) + '%' }; });
  const sumP = (R, k, y) => { const j = R[k]; if (!j) return null; const t = tIdx(j, y); return provs(j).reduce((a, n) => a + (rv(j, n, t) || 0), 0); };
  kvR('l-k-br', (R) => ({ text: TN(sumP(R, 'loan', lastY(R))) }));
  kvR('l-k-br-c', (R) => { const y = lastY(R), a = sumP(R, 'loan', y), b = sumP(R, 'loan', y - 1); return { text: 'loans, all types · y/y ' + SG(b ? (a / b - 1) * 100 : null, 0) + '% · loans/deposits ' + N(a / TT_(R, y) * 100, 0) + '%' }; });
  kvR('l-k-st', (R) => ({ text: N(sumP(R, 'st', lastY(R)) / 1e3, 1) + 'k' }));
  kvR('l-k-st-c', (R) => { const y = lastY(R), a = sumP(R, 'st', y), b = sumP(R, 'st', y - 1); return { text: 'bank staff · y/y ' + SG(a - b, 0) }; });
  kvR('l-k-pos', (R) => ({ text: N(sumP(R, 'pos', lastY(R)) / 1e6, 2) + ' mn' }));
  kvR('l-k-pos-c', (R) => ({ text: 'POS terminals · ATMs ' + N(sumP(R, 'atm', lastY(R)) / 1e3, 1) + 'k · merchants ' + N(sumP(R, 'mer', lastY(R)) / 1e6, 2) + ' mn' }));
  RW('l-story', (el, R) => { const y = lastY(R), t = tIdx(R.sav, y); const ps = provs(R.sav).map((n) => ({ n, d: depOf(R, n, t), g: (depOf(R, n, t) / (depOf(R, n, tIdx(R.sav, y - 1)) || NaN) - 1) * 100 })).sort((a, b) => b.d - a.d); const T = TT_(R, y); const fast = ps.filter((p) => isN(p.g)).sort((a, b) => b.g - a.g); story(el, [['PROVINCES', 'At the end of ' + y + ' İstanbul held ' + N(ps[0].d / T * 100, 1) + '% of bank deposits, ' + ps[1].n + ' ' + N(ps[1].d / T * 100, 1) + '% and ' + ps[2].n + ' ' + N(ps[2].d / T * 100, 1) + '%. Deposits grew fastest in ' + fast[0].n + ' (' + SG(fast[0].g, 0) + '%) and slowest in ' + fast[fast.length - 1].n + ' (' + SG(fast[fast.length - 1].g, 0) + '%).']]); });
  dash.draw('tl-asof', (el) => { if (hidden(el)) return; ixP().then((ix) => { const f = ix.files.filter((x) => x.p.startsWith('b/')); el.textContent = 'Data: TBB regional statistics · ' + f.length + ' series · ' + (f[0] ? f[0].first.slice(0, 4) + '–' + f[0].last.slice(0, 4) : '') + ' · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '.'; }).catch(() => { el.textContent = ''; }); });
  const LMEAS = [['dep', 'Deposits, all types (TL bn)'], ['sav', 'Savings deposits (TL bn)'], ['fx', 'FX deposits (TL bn)'], ['com', 'Commercial deposits (TL bn)'], ['gold', 'Gold deposits (TL bn)'], ['shr', 'Share of Türkiye’s deposits (%)'], ['gr', 'Deposit growth y/y (%)'], ['fxs', 'FX share of deposits (%)'], ['loan', 'Loans, all types (TL bn)'], ['lshr', 'Share of Türkiye’s loans (%)'], ['ld', 'Loans / deposits (%)'], ['st', 'Bank staff'], ['dps', 'Deposits per staff member (TL mn)'], ['atm', 'ATMs'], ['pos', 'POS terminals'], ['mer', 'Merchants']];
  const goProv = (n) => { PROV = n; try { localStorage.setItem('tt-tprov', n); } catch (e) { /* */ } if (window.TTshow) window.TTshow('tl', 'LIL'); };
  dash.draw('l-rank', {
    mount(el) { const ui = {}; el.__ui = ui; const bar = elm('div', 'br-c'); ui.m = elm('select'); LMEAS.forEach(([k, l]) => ui.m.appendChild(new Option(l, k))); ui.y = elm('select'); bar.append(ui.m, ui.y); ui.box = elm('div'); el.append(bar, ui.box); [ui.m, ui.y].forEach((x) => x.addEventListener('change', () => paintLR(el))); return ui; },
    update(el) { if (!el.__ui || hidden(el)) return; regData().then((R) => { el.__R = R; if (!el.__ui.y.options.length) R.sav.d.slice().reverse().forEach((d) => el.__ui.y.appendChild(new Option(d.slice(0, 4), d.slice(0, 4)))); paintLR(el); }).catch(() => msg(el.__ui.box, 'Not downloaded yet.')); }
  });
  function lval(R, m, n, y) {
    const t = tIdx(R.sav, y);
    if (m === 'dep') return depOf(R, n, t) / 1e3; if (m === 'shr') return depOf(R, n, t) / TT_(R, y) * 100;
    if (m === 'gr') { const b = depOf(R, n, tIdx(R.sav, y - 1)); return b ? (depOf(R, n, t) / b - 1) * 100 : null; }
    if (m === 'fxs') { const d = depOf(R, n, t); return d ? ((rv(R.fx, n, tIdx(R.fx, y)) || 0) + (R.gold ? rv(R.gold, n, tIdx(R.gold, y)) || 0 : 0)) / d * 100 : null; }
    if (m === 'dps') { const b = rv(R.st, n, tIdx(R.st, y)); return b ? depOf(R, n, t) / b : null; }
    if (m === 'loan') { const v = R.loan && rv(R.loan, n, tIdx(R.loan, y)); return isN(v) ? v / 1e3 : null; }
    if (m === 'lshr') { const v = R.loan && rv(R.loan, n, tIdx(R.loan, y)), T = sumP(R, 'loan', y); return isN(v) && T ? v / T * 100 : null; }
    if (m === 'ld') { const v = R.loan && rv(R.loan, n, tIdx(R.loan, y)), d = depOf(R, n, t); return isN(v) && d ? v / d * 100 : null; }
    const j = R[m]; if (!j) return null; const v = rv(j, n, tIdx(j, y)); return ['sav', 'fx', 'com', 'gold'].includes(m) ? (isN(v) ? v / 1e3 : null) : v;
  }
  function lv(R, m, n, y) { let v = lval(R, m, n, y); if (!isN(v)) return v; if (REAL && MONEY.includes(m)) { const f = rf(y, lastY(R)); if (!f) return null; v *= f; } if (!PC || !PCK[m]) return v; const p = popOf(n, y); if (!p) return null; return (MONEY.includes(m) ? v * 1e9 : v * PCK[m][0]) / p; }
  function paintLR(el) {
    const ui = el.__ui, R = el.__R, m = ui.m.value, y = +(ui.y.value || lastY(R));
    Array.from(ui.m.options).forEach((o) => { const l = LMEAS.find((x) => x[0] === o.value)[1]; o.textContent = (PC && PCK[o.value] ? l.replace(/\s*\(TL bn\)$/, '') + ' — ' + PCK[o.value][1] : l) + (REAL && MONEY.includes(o.value) ? ' · real, ' + lastY(R) + ' prices' : ''); });
    const rows = provs(R.sav).map((n) => ({ n, v: lv(R, m, n, y) })).filter((r) => isN(r.v)).sort((a, b) => b.v - a.v);
    if (!rows.length && PC) { ui.box.replaceChildren(); msg(ui.box, 'No population for ' + y + ': TÜİK’s province populations start in 2000.'); return; }
    const mx = d3.max(rows, (r) => Math.abs(r.v)) || 1, mn = Math.min(0, d3.min(rows, (r) => r.v)); const t = elm('div', 'rk');
    rows.forEach((r, i) => { const row = elm('div', 'rk-r'); row.innerHTML = '<span class="rk-l"></span><span class="rk-t"><i></i></span><span class="rk-v"></span>'; row.children[0].textContent = (i + 1) + '. ' + r.n; const z0 = mn < 0 ? -mn / (mx - mn) * 100 : 0, w = Math.abs(r.v) / (mx - mn) * 100, b = row.querySelector('i'); b.style.left = (r.v >= 0 ? z0 : z0 - w) + '%'; b.style.width = w + '%'; if (r.v < 0) b.className = 'neg'; row.children[2].textContent = N(r.v, Math.abs(r.v) < 100 ? 1 : 0); row.addEventListener('click', () => goProv(r.n)); t.appendChild(row); });
    ui.box.replaceChildren(t);
  }
  RW('l-tbl', (el, R) => {
    const y = lastY(R), t = tIdx(R.sav, y), T = TT_(R, y); el.replaceChildren();
    const f = (m, n, d) => { const v = lv(R, m, n, y); return isN(v) ? N(v, d) : '—'; }, pd = PC ? 0 : 1;
    provs(R.sav).map((n) => ({ n, d: depOf(R, n, t), k: lv(R, 'dep', n, y) })).sort((a, b) => PC ? (b.k || 0) - (a.k || 0) : b.d - a.d).forEach((r) => {
      const tr = el.insertRow(); tr.style.cursor = 'pointer'; tr.addEventListener('click', () => goProv(r.n)); td(tr, r.n, r.n === PROV ? 'am' : null);
      const p = popOf(r.n, y); td(tr, p ? N(p / 1e3, 0) + 'k' : '—', 'r mu');
      td(tr, f('dep', r.n, pd), 'r yl'); td(tr, N(r.d / T * 100, 2) + '%', 'r'); const g = lval(R, 'gr', r.n, y); const c = td(tr, isN(g) ? SG(g, 0) + '%' : '—', 'r'); c.style.background = heatBg(isN(g) ? g - (T / TT_(R, y - 1) - 1) * 100 : null, 20);
      td(tr, f('sav', r.n, pd), 'r'); td(tr, N(lval(R, 'fxs', r.n, y), 0) + '%', 'r'); td(tr, f('loan', r.n, pd), 'r'); td(tr, f('st', r.n, PC ? 1 : 0), 'r mu'); td(tr, N(lval(R, 'ld', r.n, y), 0) + '%', 'r'); td(tr, f('atm', r.n, PC ? 1 : 0), 'r mu'); td(tr, f('pos', r.n, 0), 'r mu');
    });
    const cap = el.closest('.pn').querySelector('[data-cap]'); if (cap) cap.textContent = y + ' · ' + (PC ? 'per person: deposits, savings and loans in TL per person; staff and ATMs per 10,000 people; POS per 1,000 people · population ' + y + ' (TÜİK)' : 'deposits, savings and loans in TL bn; population in thousands (TÜİK)') + ' · click a province to open it.';
  });
  dash.draw('l-pick', {
    mount(el) { const bar = elm('div', 'br-c'); const sel = elm('select'); bar.append(elm('b', null, 'PROVINCE'), sel); el.appendChild(bar); el.__sel = sel; sel.addEventListener('change', () => { PROV = sel.value; try { localStorage.setItem('tt-tprov', PROV); } catch (e) { /* */ } ['l-c-dep', 'l-c-shr', 'l-c-net', 'l-c-pos'].forEach((n) => window.TTredraw && window.TTredraw(n)); }); return sel; },
    update(el) { if (hidden(el)) return; regData().then((R) => { const sel = el.__sel; if (!sel.options.length) { const a = elm('optgroup'); a.label = 'Provinces'; provs(R.sav).slice().sort((x, y) => x.localeCompare(y, 'tr')).forEach((n) => a.appendChild(new Option(n, n))); const b = elm('optgroup'); b.label = 'Regions'; regs(R.sav).forEach((n) => b.appendChild(new Option(n, n))); sel.append(a, b); } if (!PROV) PROV = 'İstanbul'; sel.value = PROV; }).catch(() => msg(el, 'Not downloaded yet.')); }
  });
  const pser = (j, n, k, per) => { if (!j) return []; const i = j.items.findIndex((it) => it.n === n); if (i < 0) return []; const v = j.v[j.I[i + ':' + (j.cols.length - 1)]]; return j.d.map((d, t) => { if (!isN(v[t])) return null; if (PC && per) { const p = popOf(n, +d.slice(0, 4)); return p ? { x: PD(d), y: v[t] * per / p } : null; } return { x: PD(d), y: v[t] * (k || 1) }; }).filter(Boolean); };
  const DL = { sav: 'Savings', com: 'Commercial', pub: 'Public', bnk: 'Banks', oth: 'Other', fx: 'FX', gold: 'Gold' };
  RW('l-c-dep', (el, R) => { const rows = R.sav.d.map((d, t) => { const o = { x: PD(d), d }; const p = PC ? popOf(PROV, +d.slice(0, 4)) : null; DEPK.forEach((k) => { const v = R[k] ? rv(R[k], PROV, R[k].d.indexOf(d)) : null; const f = REAL ? rf(+d.slice(0, 4), lastY(R)) : 1; o[k] = !isN(v) || !f ? null : PC ? (p ? v * f * 1e3 / p : null) : v * f / 1e3; }); return o; }).filter((r) => DEPK.some((k) => r[k])); if (!rows.length) return msg(el, 'No population for these years.'); STK(el, rows.slice(-25), DEPK.map((k, i) => ({ key: k, label: DL[k], color: [C.am, C.cy, C.rd, C.bl, C.gy, C.pu, C.yl][i] })), Object.assign({ height: 300, yFmt: (v) => N(v, 0), tipFmt: (v) => PC ? N(v, 1) + ' thousand TL per person' : N(v, 1) + ' bn TL' }, Yo)); });
  RW('l-c-shr', (el, R) => { const sh = (k) => R[k] && R[k].d ? R[k].d.map((d, t) => { const tot = provs(R[k]).reduce((a, n) => a + (rv(R[k], n, t) || 0), 0); const v = rv(R[k], PROV, t); return isN(v) && tot ? { x: PD(d), y: v / tot * 100 } : null; }).filter(Boolean) : []; const dep = R.sav.d.map((d, t) => { const tot = provs(R.sav).reduce((a, n) => a + depOf(R, n, t), 0); return tot ? { x: PD(d), y: depOf(R, PROV, t) / tot * 100 } : null; }).filter(Boolean); LN(el, [ln('Deposits', C.am, dep, { width: 2.4 }), ln('Loans', C.cy, sh('loan'), { width: 2 }), ln('Staff', C.pu, sh('st')), ln('POS', C.gr, sh('pos'), { dash: true })], Object.assign({ height: 300, yFmt: (v) => N(v, v < 10 ? 1 : 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, Yo)); });
  RW('l-c-net', (el, R) => LN(el, [ln(PC ? 'Bank staff per 10,000 people' : 'Bank staff', C.cy, pser(R.st, PROV, 1, 1e4), { width: 2.4 }), ln(PC ? 'ATMs per 10,000 people' : 'ATMs', C.pu, pser(R.atm, PROV, 1, 1e4), { width: 2 })], Object.assign({ height: 280, yFmt: (v) => N(v, PC ? 1 : 0), tipFmt: (v) => N(v, PC ? 2 : 0) }, Yo)));
  RW('l-c-pos', (el, R) => LN(el, [ln(PC ? 'POS terminals per 1,000 people' : 'POS terminals (thousand)', C.gr, pser(R.pos, PROV, 1e-3, 1e3), { width: 2.4 }), ln(PC ? 'Merchants per 1,000 people' : 'Merchants (thousand)', C.yl, pser(R.mer, PROV, 1e-3, 1e3))], Object.assign({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }, Yo)));
  const regPC = (n, d, v) => { const y = +d.slice(0, 4), p = popOf(n, y), f = REAL ? rf(y, Math.max(...(CPIY ? CPIY.keys() : [y]))) : 1; return p && f && isN(v) ? { x: PD(d), y: v * f * 1e3 / p } : null; };
  const PCO = { yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' thousand TL per person' };
  RW('l-r-dep', (el, R) => { const rs = regs(R.sav).filter((n) => !PC || popOf(n, lastY(R))); LN(el, rs.map((n, i) => ln(n, PAL[i % PAL.length], R.sav.d.map((d, t) => { const v = depOf(R, n, t); if (PC) return regPC(n, d, v); const tot = provs(R.sav).reduce((a, p) => a + depOf(R, p, t), 0); return v && tot ? { x: PD(d), y: v / tot * 100 } : null; }).filter(Boolean), { width: n === 'Tüm Bölgeler' ? 2.6 : 1.8 })), Object.assign({ height: 320 }, PC ? PCO : { yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Yo)); });
  RW('l-r-br', (el, R) => { const j = R.loan; if (!j) return msg(el, 'Not downloaded yet.'); LN(el, regs(R.sav).filter((n) => !PC || popOf(n, lastY(R))).map((n, i) => ln(n, PAL[i % PAL.length], j.d.map((d, t) => { const v = rv(j, n, t); if (PC) return regPC(n, d, v); const T = provs(R.sav).reduce((a, p) => a + (rv(j, p, t) || 0), 0); return isN(v) && T ? { x: PD(d), y: v / T * 100 } : null; }).filter(Boolean), { width: n === 'Tüm Bölgeler' ? 2.6 : 1.8 })), Object.assign({ height: 320 }, PC ? PCO : { yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Yo)); });
  RW('l-pc', (el, R) => {
    if (!el.__seg) { const mk = (opts, on) => { const g = elm('span', 'seg'); opts.forEach(([k, l]) => { const b2 = elm('button', null, l); b2.type = 'button'; b2.dataset.k = k; b2.addEventListener('click', () => on(k === '1')); g.appendChild(b2); }); return g; };
      el.__seg = mk([['0', 'TOTALS'], ['1', 'PER PERSON']], setPC); el.__rs = mk([['0', 'NOMINAL'], ['1', 'REAL']], setReal); el.__note = elm('p', 'note'); el.__note.style.margin = '4px 0 0'; const bar = elm('div', 'br-c'); bar.append(el.__seg, el.__rs); el.append(bar, el.__note); }
    el.__seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.k === '1') === PC)));
    el.__rs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.k === '1') === REAL)));
    const y = lastY(R), tp = popOf('Tüm Bölgeler', y);
    const a1 = !POPM ? 'TÜİK populations could not be loaded, so per-person figures are not available right now.' : PC ? 'Per person: money in TL per person (thousand TL on the charts); staff and ATMs per 10,000 people; POS and merchants per 1,000. Population ' + y + ': ' + (tp ? N(tp / 1e6, 2) + ' million' : '—') + '. Years before 2000 have no population.' : 'Totals as TBB publishes them.';
    const a2 = !CPIY ? ' CPI could not be loaded, so real figures are not available right now.' : REAL ? ' Real: TL amounts are restated in ' + y + ' prices with December CPI (2003 = 100), so years can be compared; years before 2003 are left out.' : ' Nominal: TL of each year.';
    el.__note.textContent = a1 + a2 + ' Shares and growth rates do not change.';
  });
  // ---- over the years: chosen provinces and regions, and a province × year heat table ----
  let TSEL = null; try { TSEL = JSON.parse(localStorage.getItem('tt-tsel') || 'null'); } catch (e) { /* */ }
  if (!Array.isArray(TSEL) || !TSEL.length) TSEL = ['Tüm Bölgeler', 'İstanbul', 'Ankara', 'İzmir'];
  const yearsOf = (R) => R.sav.d.map((d) => +d.slice(0, 4)).filter((y) => y <= lastY(R));
  const unitTxt = (m, R) => { const l = LMEAS.find((x) => x[0] === m)[1]; return (PC && PCK[m] ? l.replace(/\s*\(TL bn\)$/, '') + ' — ' + PCK[m][1] : l) + (REAL && MONEY.includes(m) ? ' · real, ' + lastY(R) + ' prices' : ''); };
  const vName = (n) => n === 'Tüm Bölgeler' ? 'Türkiye' : n;
  // national value: provinces summed (shares and ratios computed from the sums)
  function lvAll(R, m, y) {
    if (m === 'shr' || m === 'lshr') return 100;
    if (['gr', 'fxs', 'ld', 'dps'].includes(m)) { const n = 'Tüm Bölgeler'; const v = lval(R, m, n, y); return v; }
    return lv(R, m, 'Tüm Bölgeler', y);
  }
  dash.draw('l-trd', {
    mount(el) { const ui = {}; el.__ui = ui; const bar = elm('div', 'br-c'); ui.m = elm('select'); LMEAS.forEach(([k, l]) => ui.m.appendChild(new Option(l, k))); try { ui.m.value = localStorage.getItem('tt-tm') || 'dep'; } catch (e) { ui.m.value = 'dep'; }
      ui.add = elm('select'); ui.chips = elm('span', 'seg'); bar.append(elm('b', null, 'MEASURE'), ui.m, elm('b', null, 'ADD'), ui.add, ui.chips); ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '340px'; ui.note = elm('p', 'note'); el.append(bar, ui.ch, ui.note);
      ui.m.addEventListener('change', () => { try { localStorage.setItem('tt-tm', ui.m.value); } catch (e) { /* */ } window.TTredraw('l-trd'); window.TTredraw('l-hm'); });
      ui.add.addEventListener('change', () => { const v = ui.add.value; ui.add.value = ''; if (v && !TSEL.includes(v) && TSEL.length < 10) { TSEL.push(v); try { localStorage.setItem('tt-tsel', JSON.stringify(TSEL)); } catch (e) { /* */ } window.TTredraw('l-trd'); } });
      return ui; },
    update(el) { const ui = el.__ui; if (!ui || hidden(el)) return; regData().then((R) => {
      if (ui.add.options.length < 2) { ui.add.appendChild(new Option('— add a province or region (up to 10) —', '')); const a = elm('optgroup'); a.label = 'Provinces'; provs(R.sav).slice().sort((x, y) => x.localeCompare(y, 'tr')).forEach((n) => a.appendChild(new Option(n, n))); const b2 = elm('optgroup'); b2.label = 'Regions'; regs(R.sav).forEach((n) => b2.appendChild(new Option(vName(n), n))); ui.add.append(a, b2); }
      ui.chips.replaceChildren(...TSEL.map((n, i) => { const b2 = elm('button', null, vName(n) + ' ×'); b2.type = 'button'; b2.style.borderLeft = '3px solid ' + PAL[i % PAL.length]; b2.title = 'Remove'; b2.addEventListener('click', () => { TSEL = TSEL.filter((x) => x !== n); try { localStorage.setItem('tt-tsel', JSON.stringify(TSEL)); } catch (e) { /* */ } window.TTredraw('l-trd'); }); return b2; }));
      const m = ui.m.value, ys = yearsOf(R);
      Array.from(ui.m.options).forEach((o) => { o.textContent = unitTxt(o.value, R); });
      const ser = TSEL.map((n, i) => ln(vName(n), PAL[i % PAL.length], ys.map((y) => { const v = n === 'Tüm Bölgeler' ? lvAll(R, m, y) : lv(R, m, n, y); return isN(v) ? { x: PD(y + '-12-01'), y: v } : null; }).filter(Boolean), { width: n === 'Tüm Bölgeler' ? 2.6 : 1.8, dash: n === 'Tüm Bölgeler' }));
      const mx = d3.max(ser.flatMap((q) => q.values), (q) => Math.abs(q.y)) || 0; const dec = mx < 10 ? 2 : mx < 100 ? 1 : 0;
      if (!ser.some((q) => q.values.length)) return msg(ui.ch, 'No data for this choice.');
      LN(ui.ch, ser, Object.assign({ height: 340, yFmt: (v) => N(v, dec), tipFmt: (v) => N(v, dec) }, Yo));
      ui.note.textContent = unitTxt(m, R) + ' · year-end · ' + (PC ? 'per-person years start in 2000' : 'from 1988') + (REAL ? '; real years start in 2003' : '') + '. Türkiye = all provinces together (dashed).';
    }).catch(() => msg(ui.ch, 'Not downloaded yet.')); }
  });
  RW('l-hm', (el, R) => {
    let m = 'dep'; try { m = localStorage.getItem('tt-tm') || 'dep'; } catch (e) { /* */ }
    const ys = yearsOf(R).slice(-15); const rows = provs(R.sav).map((n) => ({ n, v: ys.map((y) => lv(R, m, n, y)) })); const last = ys.length - 1;
    rows.sort((a, b) => (b.v[last] || -1e18) - (a.v[last] || -1e18));
    const all = rows.flatMap((r) => r.v).filter(isN); const nat = ys.map((y) => lvAll(R, m, y));
    const t = elm('table', 'tb hm'); const h = t.createTHead().insertRow(); h.appendChild(elm('th', null, '#')); h.appendChild(elm('th', null, 'Province')); ys.forEach((y) => h.appendChild(elm('th', 'r', String(y)))); h.appendChild(elm('th', 'r', 'Rank ' + ys[0] + '→' + ys[last]));
    const r0 = rows.slice().sort((a, b) => (b.v[0] || -1e18) - (a.v[0] || -1e18)).map((r) => r.n); const b2 = t.createTBody(); const mx = d3.max(all, Math.abs) || 1; const dec = mx < 10 ? 2 : mx < 1000 ? 1 : 0;
    rows.forEach((r, k) => { const tr = b2.insertRow(); tr.style.cursor = 'pointer'; tr.addEventListener('click', () => { if (!TSEL.includes(r.n)) { TSEL.push(r.n); if (TSEL.length > 10) TSEL.splice(1, 1); try { localStorage.setItem('tt-tsel', JSON.stringify(TSEL)); } catch (e) { /* */ } } window.TTredraw('l-trd'); document.querySelector('[data-draw="l-trd"]').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      td(tr, String(k + 1), 'mu'); td(tr, r.n, TSEL.includes(r.n) ? 'am' : null);
      r.v.forEach((v, i) => { const c = td(tr, isN(v) ? N(v, dec) : '', 'r'); const ref = ['shr', 'lshr'].includes(m) ? 100 / 81 : nat[i]; c.style.background = heatBg(isN(v) && isN(ref) && ref ? (v / ref - 1) * 100 : null, 60); c.title = r.n + ' · ' + ys[i] + ' · ' + (isN(v) ? N(v, 2) : '—') + (isN(ref) && ref && isN(v) ? ' · ' + SG((v / ref - 1) * 100, 0) + '% vs Türkiye' : ''); });
      const a = r0.indexOf(r.n) + 1, d = isN(r.v[0]) ? a - (k + 1) : null; const c = td(tr, isN(d) ? (d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '=') : '', 'r'); tone(c, d); });
    const tw = elm('div', 'tw br-t'); tw.style.maxHeight = '560px'; tw.appendChild(t); el.replaceChildren(elm('p', 'note', unitTxt(m, R) + ' · last 15 years, ranked by ' + ys[last] + ' · green above the Türkiye figure of that year, red below · click a province to add it to the chart above.'), tw);
  });

  // ====================================================================== Risk Merkezi
  const RMR = { np: /^bireysel kredi ve kredi karti borcunu odememis gercek kisi sayisi$/, chk: /^bankalara ibraz edilen ve karsiliksiz islemi yapilan cek bilgileri$/, pb: /^protesto edilen senetler$/, pbp: /^protesto edildikten sonra odenen senetler$/, ban: /^cek yasagi karari ve bu yasaklarin kaldirilmasina iliskin karar sayilari/, bsec: /^bankalarca kullandirilan kredilerin sektorel dagilimi$/, lsec: /^finansal kiralama sirketleri tarafindan kullandirilan kredilerin sektorel/, fsec: /^faktoring sirketleri tarafindan kullandirilan kredilerin sektorel/, nsec: /^finansman sirketlerince kullandirilan kredilerin/, bcp: /^karsiliksiz islemi yapilan ceklerin illere gore/, pcp: /^bankalara ibraz edilen ceklerin illere gore/, ppp: /^protesto edilen senetlerin il bazinda/, lp: /^nakdi kredilerin illere ve bolgelere gore/ };
  const rmFile = (ix, k) => { const f = ix.files.find((x) => x.p.startsWith('r/') && RMR[k].test(fold(x.title || ''))); return f ? 't:' + f.p.replace(/\.json$/, '') : null; };
  function rmData(keys) { return ixP().then((ix) => Promise.all(keys.map((k) => { const g = rmFile(ix, k); return g ? ld(g).then(() => [k, store[g]]) : [k, null]; })).then((a) => Object.fromEntries(a))); }
  const MW = (name, keys, fn) => dash.draw(name, (el) => { if (hidden(el)) return; if (location.protocol === 'file:') return msg(el, 'Open the published page.'); rmData(keys).then((R) => { if (!Object.values(R).some(Boolean)) return msg(el, 'Not downloaded yet: the Risk Merkezi history is still being fetched.'); try { fn(el, R); } catch (e) { console.error(name, e); msg(el, 'Could not draw (' + e.message + ').'); } }).catch((e) => msg(el, 'Not downloaded yet (' + e.message + ').')); });
  const colI = (j, re) => j.cols.findIndex((c) => re.test(fold(c)));
  const rs = (j, item, re, k) => { if (!j) return []; const i = typeof item === 'number' ? item : j.items.findIndex((it) => item.test(fold(it.n))); if (i < 0) return []; const c = colI(j, re); const v = j.v[j.I[i + ':' + c]]; return j.d.map((d, t) => isN(v[t]) ? { x: PD(d), d, y: v[t] * (k || 1) } : null).filter(Boolean); };
  const KISI = /^kisi/, ADET = /^adet/, TUT = /^tutar/;
  const lastV = (s) => s.length ? s[s.length - 1] : null;
  const yoyV = (s) => { const p = lastV(s); if (!p) return null; const q = near(s, yago(p.x), 20); return q && q.y ? (p.y / q.y - 1) * 100 : null; };
  const sum12 = (s) => s.slice(-12).reduce((a, p) => a + p.y, 0);
  const kvM = (id, keys, fn) => MW(id, keys, (el, R) => { const r = fn(R); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  const npS = (R, re) => rs(R.np, re || /^bireysel kredi veya bireysel kredi karti$/, KISI);
  kvM('r-k-np', ['np'], (R) => { const p = lastV(npS(R)); return p && { text: N(p.y / 1e3, 1) + 'k' }; });
  kvM('r-k-np-c', ['np'], (R) => { const s = npS(R), p = lastV(s), g = yoyV(s); return p && { text: 'people newly unable to pay · ' + ML(p.x) + ' · y/y ' + SG(g, 0) + '% · 12m ' + N(sum12(s) / 1e6, 2) + ' mn', tone: g, inv: true }; });
  const chk = (R, re, col) => rs(R.chk, re, col);
  const PRE = /^bankalara ibraz edilen cekler$/, BNC = /^karsiliksiz islemi yapilan cekler$/;
  kvM('r-k-bc', ['chk'], (R) => { const p = lastV(chk(R, BNC, ADET)); return p && { text: N(p.y / 1e3, 1) + 'k' }; });
  kvM('r-k-bc-c', ['chk'], (R) => { const a = chk(R, BNC, ADET), t = chk(R, BNC, TUT), p = lastV(a); return p && { text: 'bounced cheques · ' + ML(p.x) + ' · ' + N(lastV(t).y / 1e3, 1) + ' bn TL · y/y ' + SG(yoyV(a), 0) + '%', tone: yoyV(a), inv: true }; });
  const bounce = (R, col) => B.zip((b, p) => isN(b) && p ? b / p * 100 : null, chk(R, BNC, col), chk(R, PRE, col));
  kvM('r-k-br', ['chk'], (R) => { const p = lastV(bounce(R, TUT)); return p && { text: N(p.y, 2) + '%' }; });
  kvM('r-k-br-c', ['chk'], (R) => { const s = bounce(R, TUT), p = lastV(s), q = p && near(s, yago(p.x), 20); return p && { text: 'bounced / presented, by amount · by number ' + N(lastV(bounce(R, ADET)).y, 2) + '% · 1y ' + SG(q ? p.y - q.y : null, 2) + 'pp', tone: q ? p.y - q.y : null, inv: true }; });
  kvM('r-k-pb', ['pb'], (R) => { const p = lastV(rs(R.pb, 0, ADET)); return p && { text: N(p.y / 1e3, 1) + 'k' }; });
  kvM('r-k-pb-c', ['pb'], (R) => { const a = rs(R.pb, 0, ADET), t = rs(R.pb, 0, TUT), p = lastV(a); return p && { text: 'protested bills · ' + N(lastV(t).y / 1e3, 2) + ' bn TL · y/y ' + SG(yoyV(a), 0) + '%', tone: yoyV(a), inv: true }; });
  const banS = (R, re) => { const j = R.ban; if (!j) return []; for (const c of [/^adet/, /^kisi/]) { const s = rs(j, re, c); if (s.some((p) => p.y)) return s; } return []; };
  kvM('r-k-ban', ['ban'], (R) => { const p = lastV(banS(R, /^cek yasagi kararlari$/)); return p && { text: N(p.y, 0) }; });
  kvM('r-k-ban-c', ['ban'], (R) => { const s = banS(R, /^cek yasagi kararlari$/), l = lastV(banS(R, /^cek yasagi karari kaldirilmasi kararlari$/)); return s.length && { text: 'cheque-ban decisions · lifted ' + N(l && l.y, 0) + ' · y/y ' + SG(yoyV(s), 0) + '%', tone: yoyV(s), inv: true }; });
  kvM('r-k-pr', ['chk'], (R) => { const p = lastV(chk(R, PRE, TUT)); return p && { text: N(p.y / 1e3, 0) + ' bn' }; });
  kvM('r-k-pr-c', ['chk'], (R) => { const a = chk(R, PRE, TUT), n = chk(R, PRE, ADET); return a.length && { text: 'cheques presented, TL · ' + N(lastV(n).y / 1e6, 2) + ' mn cheques · y/y ' + SG(yoyV(a), 0) + '%' }; });
  MW('r-story', ['np', 'chk', 'pb'], (el, R) => { const s = npS(R), p = lastV(s), b = bounce(R, TUT), bp = lastV(b), bq = bp && near(b, yago(bp.x), 20); story(el, [p && ['BORROWERS', 'In ' + ML(p.x) + ' ' + N(p.y, 0) + ' people became unable to pay a consumer loan or credit card, ' + SG(yoyV(s), 0) + '% on a year earlier; ' + N(sum12(s) / 1e6, 2) + ' million over the last twelve months.'], bp && ['CHEQUES', N(bp.y, 2) + '% of the value of cheques presented bounced' + (bq ? ', against ' + N(bq.y, 2) + '% a year earlier' : '') + '.']]); });
  dash.draw('tr-asof', (el) => { if (hidden(el)) return; ixP().then((ix) => { const f = ix.files.filter((x) => x.p.startsWith('r/')); el.textContent = 'Data: TBB Risk Merkezi · ' + f.length + ' reports · ' + (f.length ? d3.min(f, (x) => x.first) + ' to ' + d3.max(f, (x) => x.last) : '') + ' · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '.'; }).catch(() => { el.textContent = ''; }); });
  MW('r-c-np', ['np'], (el, R) => LN(el, [ln('Loan or card', C.wh, npS(R), { width: 2.4 }), ln('Credit card', C.pk, npS(R, /^bireysel kredi karti$/)), ln('Consumer loan', C.am, npS(R, /^bireysel kredi$/))], Object.assign({ height: 300, yFmt: (v) => N(v / 1e3, 0) + 'k', tipFmt: (v) => N(v, 0) }, Mo)));
  MW('r-c-ch', ['chk'], (el, R) => LN(el, [ln('By amount', C.am, bounce(R, TUT), { width: 2.4 }), ln('By number', C.cy, bounce(R, ADET), { width: 2.4 })], Object.assign({ height: 300, yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%' }, Mo)));
  MW('r-c-pb', ['pb', 'pbp'], (el, R) => LN(el, [ln('Protested bills (thousand)', C.am, rs(R.pb, 0, ADET, 1e-3), { width: 2.4 }), ln('Amount, TL bn', C.cy, rs(R.pb, 0, TUT, 1e-3), { width: 2 }), ln('Paid after protest (thousand)', C.gr, rs(R.pbp, 0, ADET, 1e-3), { dash: true })], Object.assign({ height: 280, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) }, Mo)));
  MW('r-c-ban', ['ban'], (el, R) => LN(el, [ln('Cheque-ban decisions', C.rd, banS(R, /^cek yasagi kararlari$/), { width: 2.4 }), ln('Bans lifted', C.gr, banS(R, /^cek yasagi karari kaldirilmasi kararlari$/), { width: 2 }), ln('Persons banned (individuals)', C.am, banS(R, /^cek yasagi karari tekil gercek kisi sayilari$/), { dash: true }), ln('Persons banned (companies)', C.cy, banS(R, /^cek yasagi karari tekil tuzel kisi sayilari$/), { dash: true })], Object.assign({ height: 280, yFmt: (v) => N(v / 1e3, 1) + 'k', tipFmt: (v) => N(v, 0) }, Mo)));
  const SECI = [['bsec', 'Banks', /^nakdi krediler › /, /^tasfiye olunacak alacaklar › /], ['lsec', 'Leasing companies', /^nakdi krediler › /, /^tasfiye olunacak krediler › /], ['fsec', 'Factoring companies', /^nakdi krediler › /, /^tasfiye olunacak krediler › /], ['nsec', 'Financing companies', /^(tuzel|gercek) kisi nakdi krediler › /, /tasfiye olunacak krediler › /]];
  function secRows(j, cash, liq) {
    const L = j.d.length - 1, c = colI(j, TUT) >= 0 ? colI(j, TUT) : j.cols.length - 1; const top = new Map(), bad = new Map();
    j.items.forEach((it, i) => { const n = fold(it.n), v = j.v[j.I[i + ':' + c]][L]; if (!isN(v)) return; const parts = it.n.split(' › '); if (parts.length < 2) return; /* parents hold only the part not split further: add every level */ const key = parts[1]; if (cash.test(n)) top.set(key, (top.get(key) || 0) + v); else if (liq.test(n)) bad.set(key, (bad.get(key) || 0) + v); });
    const T = Array.from(top.values()).reduce((a, b) => a + b, 0);
    return { d: j.d[L], T, rows: Array.from(top.entries()).map(([k, v]) => ({ k, v, s: v / T * 100, npl: bad.has(k) ? bad.get(k) / (v + bad.get(k)) * 100 : null })).sort((a, b) => b.v - a.v) };
  }
  dash.draw('r-sec', {
    mount(el) { const ui = {}; el.__ui = ui; const bar = elm('div', 'br-c'); ui.s = elm('select'); SECI.forEach(([k, l]) => ui.s.appendChild(new Option(l, k))); bar.append(elm('b', null, 'LENDER'), ui.s); const tw = elm('div', 'tw'); ui.t = elm('table', 'tb hm'); tw.appendChild(ui.t); el.append(bar, tw); ui.s.addEventListener('change', () => this.update(el)); return ui; },
    update(el) {
      if (!el.__ui || hidden(el)) return; const k = el.__ui.s.value; const cfg = SECI.find((x) => x[0] === k);
      rmData([k]).then((R) => { const j = R[k]; const t = el.__ui.t; t.replaceChildren(); if (!j) return msg(t, 'Not downloaded yet.'); const r = secRows(j, cfg[2], cfg[3]); const h = t.createTHead().insertRow(); ['Sector', 'Cash loans, TL bn', 'Share', 'In liquidation, NPL ratio'].forEach((x, i) => h.appendChild(elm('th', i ? 'r' : null, x))); const b = t.createTBody(); const med = d3.median(r.rows, (x) => x.npl);
        r.rows.forEach((x) => { const tr = b.insertRow(); td(tr, x.k); td(tr, N(x.v / 1e3, 1), 'r yl'); td(tr, N(x.s, 1) + '%', 'r'); const c = td(tr, isN(x.npl) ? N(x.npl, 1) + '%' : '—', 'r'); if (isN(x.npl)) c.style.background = heatBg(med - x.npl, 4); });
        const cap = el.closest('.pn').querySelector('h2 .s'); if (cap) cap.textContent = cfg[1] + ' · ' + ML(r.d) + ' · ' + N(r.T / 1e3, 0) + ' bn TL';
      }).catch(() => msg(el.__ui.t, 'Not downloaded yet.'));
    }
  });
  MW('r-c-sec', ['bsec'], (el, R) => { const j = R.bsec; const r = secRows(j, /^nakdi krediler › /, /^tasfiye/); const top = r.rows.slice(0, 7).map((x) => x.k); const c = colI(j, TUT) >= 0 ? colI(j, TUT) : j.cols.length - 1;
    const cash = j.items.map((it) => { const p = it.n.split(' › '); return p.length >= 2 && fold(p[0]) === 'nakdi krediler' ? p[1] : null; });
    const sumOf = (t, k) => cash.reduce((a, s2, i) => s2 && (k == null || s2 === k) ? a + (j.v[j.I[i + ':' + c]][t] || 0) : a, 0);
    const tot = j.d.map((d, t) => sumOf(t));
    LN(el, top.map((k, ii) => ln(k.length > 34 ? k.slice(0, 32) + '…' : k, PAL[ii], j.d.map((d, t) => { const v = sumOf(t, k); return v && tot[t] ? { x: PD(d), y: v / tot[t] * 100 } : null; }).filter(Boolean), { width: 1.8 })), Object.assign({ height: 300, yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Mo)); });
  MW('r-il', ['bcp', 'pcp', 'ppp', 'lp'], (el, R) => {
    el.replaceChildren(); const last12 = (j, n, re) => { if (!j) return null; const i = j.items.findIndex((it) => it.n === n); if (i < 0) return null; const c = colI(j, re); const v = j.v[j.I[i + ':' + c]]; return v.slice(-12).reduce((a, x) => a + (x || 0), 0); };
    const names = R.bcp ? R.bcp.items.map((it) => it.n).filter((n) => n !== 'Toplam') : [];
    const loan = (n) => { const j = R.lp; if (!j) return null; const L = j.d.length - 1, c = colI(j, TUT) >= 0 ? colI(j, TUT) : j.cols.length - 1; return j.items.reduce((a, it, i) => it.n.endsWith(' › ' + n) && /^nakdi krediler › /.test(fold(it.n)) ? a + (j.v[j.I[i + ':' + c]][L] || 0) : a, 0); };
    const rows = names.map((n) => { const bt = last12(R.bcp, n, TUT), pt = last12(R.pcp, n, TUT), bn = last12(R.bcp, n, ADET), pb = last12(R.ppp, n, ADET), pbt = last12(R.ppp, n, TUT); return { n, bt, pt, br: pt ? bt / pt * 100 : null, bn, pb, pbt, l: loan(n) }; }).sort((a, b) => (b.pt || 0) - (a.pt || 0));
    const t = elm('table', 'tb hm'); const h = t.createTHead().insertRow(); ['Province', 'Cheques presented, 12m TL bn', 'Bounced, 12m TL bn', 'Bounce rate', 'Bounced, number', 'Protested bills, number', 'Protested, TL bn', 'Bank loans, TL bn'].forEach((x, i) => h.appendChild(elm('th', i ? 'r' : null, x))); const b = t.createTBody(); const med = d3.median(rows, (r) => r.br);
    rows.forEach((r) => { const tr = b.insertRow(); td(tr, r.n); td(tr, N((r.pt || 0) / 1e3, 1), 'r'); td(tr, N((r.bt || 0) / 1e3, 2), 'r'); const c = td(tr, isN(r.br) ? N(r.br, 2) + '%' : '—', 'r yl'); if (isN(r.br)) c.style.background = heatBg(med - r.br, 1.5); td(tr, N(r.bn, 0), 'r mu'); td(tr, N(r.pb, 0), 'r mu'); td(tr, N((r.pbt || 0) / 1e3, 2), 'r mu'); td(tr, r.l ? N(r.l / 1e3, 1) : '—', 'r'); });
    const tw = elm('div', 'tw'); tw.style.maxHeight = '640px'; tw.appendChild(t); el.appendChild(tw);
  });

  // ====================================================================== calculator examples
  const EX = [
    ['Loans / deposits, sector', { s: { A: { p: 'm/s18/g5.json', item: '^2\\.1\\. krediler$' }, B: { p: 'm/s18/g5.json', item: '^i\\. mevduat$' } }, f: ['A/B*100'] }],
    ['Sector ROE from the statements', { s: { A: { p: 'm/s18/g5.json', item: '^xxv\\. donem net kari' }, B: { p: 'm/s18/g5.json', item: '^xvi\\. ozkaynaklar$' } }, f: ['ann(A)/avg(B)*100'] }],
    ['Quarterly net interest income, sector', { s: { A: { p: 'm/s18/g5.json', item: '^iii\\. net faiz geliri' } }, f: ['q(A)'] }],
    ['FX share of deposits, sector', { s: { A: { p: 'm/s18/g5.json', item: '^i\\. mevduat$', col: 'YP' }, B: { p: 'm/s18/g5.json', item: '^i\\. mevduat$', col: 'TOPLAM' } }, f: ['A/B*100'] }],
    ['State vs private banks: loan growth', { s: { A: { p: 'm/s18/g2.json', item: '^2\\.1\\. krediler$' }, B: { p: 'm/s18/g3.json', item: '^2\\.1\\. krediler$' } }, f: ['yoy(A)', 'yoy(B)'] }],
    ['Cost of risk: provisions / loans', { s: { A: { p: 'm/s18/g5.json', item: '^ix\\. beklenen zarar' }, B: { p: 'm/s18/g5.json', item: '^2\\.1\\. krediler$' } }, f: ['ann(A)/avg(B)*100'] }],
    ['Bounced-cheque rate', { s: { A: { p: 'r/', item: '^karsiliksiz islemi yapilan cekler$', col: 'Tutar (milyon TL)', rm: 'chk' }, B: { p: 'r/', item: '^bankalara ibraz edilen cekler$', col: 'Tutar (milyon TL)', rm: 'chk' } }, f: ['A/B*100', 'ma(A/B*100,12)'] }],
    ['TBB sector loans vs BDDK monthly bulletin', { s: { A: { p: 'm/s18/g5.json', item: '^2\\.1\\. krediler$' }, B: { src: 'bddk', p: 'm/t01/sektor.json', item: '^krediler$' } }, f: ['A/1000', 'B/1000'] }],
    ['BDDK: TL loans, 13-week change', { s: { A: { src: 'bddk', p: 'w/p10001/t289.json', item: '^toplam krediler$', col: 'TP' } }, f: ['(A/lag(A,13))^4*100-100'] }],
    ['Bank loans / GDP (TBB + TÜİK)', { s: { A: { p: 'm/s18/g5.json', item: '^2\\.1\\. krediler$' }, B: { src: 'tcmb', p: '150201/bie_gsyhhrccar.json', item: '^gayrisafi yurt ici hasila' } }, f: ['A/sum(B,4)*100000'] }],
    ['Sector deposits in dollars', { s: { A: { p: 'm/s18/g5.json', item: '^i\\. mevduat$' }, B: { src: 'tcmb', p: '2501/bie_dkdovytl.json', item: 'usd.*doviz\\s+alis' } }, f: ['A/B/1000'], fq: 'quarterly:end' }],
    ['Loan growth vs real GDP growth', { s: { A: { p: 'm/s18/g5.json', item: '^2\\.1\\. krediler$' }, B: { src: 'tcmb', p: '150201/bie_gsyhhrczinc.json', item: '^gayrisafi' } }, f: ['yoy(A)', 'yoy(sum(B,4))'] }],
    ['USD/TRY in real terms (÷ CPI)', { s: { A: { src: 'tcmb', p: '2501/bie_dkdovytl.json', item: 'usd.*doviz\\s+alis' }, B: { src: 'tcmb', p: '2005/bie_tukfiy2003.json', item: '^genel' } }, f: ['idx(A)/idx(B)*100'], fq: 'monthly:avg' }],
    ['Gold vs inflation, y/y', { s: { A: { src: 'tcmb', p: '2502/bie_altinbistbul.json', item: 'kapanis fiyati.*tl/kg' }, B: { src: 'tcmb', p: '2005/bie_tukfiy2003.json', item: '^genel' } }, f: ['yoy(A)', 'yoy(B)'], fq: 'monthly:avg' }],
  ];
  dash.draw('x-ex', (el) => {
    if (hidden(el) || el.childElementCount) return;
    const bar = elm('div', 'br-c calc-pre'); EX.forEach(([l, pr]) => { const b = elm('button', null, l); b.type = 'button'; b.title = pr.f.join(' · '); b.addEventListener('click', () => {
      const go = (p2) => window.TTcalc && window.TTcalc.load('main', p2);
      const need = Object.values(pr.s).filter((q) => q.rm);
      if (!need.length) return go(pr);
      ixP().then((ix) => { const p2 = JSON.parse(JSON.stringify(pr)); Object.values(p2.s).forEach((q) => { if (q.rm) { const g = rmFile(ix, q.rm); if (g) q.p = g.slice(2) + '.json'; } }); go(p2); });
    }); bar.appendChild(b); });
    el.appendChild(bar);
  });
  dash.draw('x-story', (el) => { if (hidden(el) || el.childElementCount) return; story(el, [['A–D', 'Each row picks a source (TBB, BDDK or TCMB-EVDS), a table, bank family or EVDS category, a file (bank, group, province, report, datagroup), an item and a column. Click a letter to switch a series on or off.'], ['f(x)', 'Formulas use the letters, numbers, + − × / ^ and brackets, and functions such as d(), pct(), yoy(), dy(), lag(A,k), ma(A,k), sum(A,k), q(), ann(), avg(), idx(), cum(), log().'], ['ALIGN', 'Series of different frequencies are converted to the lowest one (average) automatically; the frequency menu sets months, quarters or years and average, end-of-period or sum. Quarters are dated by their last month.'], ['EVDS', 'TCMB-EVDS gives every series on the CBRT pages: GDP, prices, exchange rates, gold, surveys, money, rates and more.']]); });
  dash.draw('tx-asof', (el) => { el.textContent = ''; });
})();
