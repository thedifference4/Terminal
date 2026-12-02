// BDDK section, part 2: the screens. Monthly bulletin (bm), weekly (bw), daily (bd), FinTürk (bf), non-banks (bn), cards (bk).
// Data: bddk/*.json through window.BDDK (part 1). Item names are matched on their folded (lower-case, ASCII) form.
(function () {
  const F = window.F45, B = window.BDDK; if (!F || !B) return;
  const { D, S, near, yago, yoy, from, lastN, N, SG, big, ML, QL, MY, QY, LN, STK, ln, C, PAL, tone, heatBg, isN, msg, store, hidden, col } = F;
  const s = (g, it, c, k, fr) => B.s(g, it, c, { k: k == null ? 1 : k, from: fr });
  const MT = (t, grp) => 'b:m/t' + String(t).padStart(2, '0') + '/' + (grp || 'sektor');
  const MU = 'b:m/t01_usd/sektor';
  const WT = (t, p) => 'b:w/p' + (p || '10001') + '/t' + t;
  const DT = 'b:d/daily_try', DU = 'b:d/daily_usd';
  const FT = (t, grp) => 'b:f/t' + t + '/' + (grp || 'sektor');
  const NT = (sec, t) => 'b:b/' + sec + '/t' + t;
  const Mo = { tipDate: ML, xFmt: MY }, Qo = { tipDate: QL, xFmt: QY, pad: 0.2 }, Wo = { tipDate: (d) => 'w/e ' + TT.dt(d) };
  const K = (key, label, color) => ({ key, label, color });
  const td = (tr, t, cls) => { const c = tr.insertCell(); c.textContent = t; if (cls) c.className = cls; if (String(t).length > 40) c.title = t; return c; };
  // optional groups: drawn without them, redrawn once they arrive (e.g. the USD tables while the history backfills)
  const optW = {};
  const opt = (name, g) => { if (store[g]) return; if (!optW[g]) { optW[g] = new Set(); F.ld(g).then(() => optW[g].forEach((n) => window.TTredraw && window.TTredraw(n))).catch(() => {}); } optW[g].add(name); };
  const DO = (name, gs, og, fn) => D(name, gs, (el) => { og.forEach((g) => opt(name, g)); return fn(el); });
  const kv = (id, gs, fn) => D(id, gs.filter((g) => g !== MU), (el) => { if (gs.includes(MU)) opt(id, MU); const r = fn(); el.textContent = r ? r.text : '—'; tone(el, r && r.tone, r && r.inv); });
  const pct = (a, b) => isN(a) && isN(b) && b > 0 && a > 0 ? (a / b - 1) * 100 : null;
  const yy = (sr, p) => { const q = p && near(sr, yago(p.x), 20); return q ? pct(p.y, q.y) : null; };
  const yyW = (sr, p) => { const q = p && near(sr, yago(p.x), 4); return q ? pct(p.y, q.y) : null; };
  const ann13 = (sr) => sr.map((p, i) => i < 13 || !(sr[i - 13].y > 0) || !(p.y > 0) ? null : { x: p.x, d: p.d, y: (Math.pow(p.y / sr[i - 13].y, 52 / 13) - 1) * 100 }).filter(Boolean);
  const avg2 = (sr, p) => { const q = near(sr, yago(p.x), 20); return q ? (p.y + q.y) / 2 : null; };
  const tl = (v, d) => N(v, d == null ? 1 : d); // number in the unit given by the caller
  const TN = (v) => N(v / 1e6, 2) + ' tn', BN = (v) => N(v / 1e3, 0) + ' bn'; // million TL -> label
  const P1 = (v) => N(v, 1) + '%';
  const shareOf = (a, b) => B.zip((x, y) => isN(x) && isN(y) && y ? x / y * 100 : null, a, b);
  const last = (g, it, c, k) => lastN(s(g, it, c, k));
  const RE = (x) => new RegExp(x);
  const story = (el, L) => el.replaceChildren(...L.filter(Boolean).map(([h2, t]) => { const p = document.createElement('p'); p.className = 'story'; const b = document.createElement('b'); b.textContent = h2; p.append(b, ' ' + t); return p; }));

  // ======================================================================= MONTHLY BULLETIN
  const IT = {
    ast: /^toplam aktifler$/, loan: /^krediler$/, npl: /^takipteki alacaklar$/, dep: /^mevduat \(katilim fonu\)$/, eq: /^toplam ozkaynaklar$/, liab: /^toplam pasifler$/,
    cash: /^nakit degerler$/, cbc: /^t\.c\. merkez bankasindan alacaklar$/, rr: /^zorunlu karsiliklar$/, mm: /^para piyasalarindan alacaklar$/, bnk: /^bankalardan alacaklar$/, rrepo: /^ters repo alacaklari$/, lend: /^menkul kiymet odunc piyasasindan alacaklar$/,
    sec: [/^gercege uygun deger farki k\/z yan\. menk\. deg\.( \(net\))?$/, /^gud farki diger kapsamli gelire yan\. menk\. deg\.$/, /^itfa edilmis maliyeti uzerinden degerlenen menkul degerler$/, /^satilmaya hazir menkul degerler \(net\)$/, /^vadeye kadar elde tutulacak menkul degerler \(net\)$/],
    cbd: /^t\.c\. merkez bankasina borclar$/, mmd: /^para piyasalarina borclar$/, bnkd: /^bankalara borclar$/, repo: /^repo islemlerinden saglanan fonlar$/, iss: /^ihrac edilen menkul kiymetler \(net\)$/, sub: /^sermaye hesaplamasina dahil edilecek borclanma araclari( \(net\))?$/, lendd: /^menkul kiymet odunc piyasasina borclar$/,
  };
  const secSum = (g, c, k) => { const m = new Map(); IT.sec.forEach((re) => s(g, re, c, k).forEach((p) => { const q = m.get(p.d); if (q) q.y += p.y; else m.set(p.d, { x: p.x, d: p.d, y: p.y }); })); return Array.from(m.values()).sort((a, b) => a.x - b.x); };
  const PL = { ni: /^donem net kar/, pre: /^vergi oncesi kar/, nii: /^net faiz \(kar payi\) geliri/, niip: /^prov\.sonrasi net faiz/, spec: /^takipteki alacaklar ozel provizyonu$/, nix: /^toplam faiz disi \(kar payi disindaki\) gelirler$/, nie: /^toplam faiz disi \(kar payi disindaki\) giderler$/, oth: /^toplam diger faiz disi/, ii: /^toplam faiz \(kar payi\) gelirleri$/, ie: /^toplam faiz \(kar payi\) giderleri$/, fee1: /^kredilerden alinan ucret ve komisyonlar$/, fee2: /^bankacilik hizmetleri gelirleri$/, fee3: /^verilen ucret ve komisyonlar$/, pers: /^personel giderleri$/ };
  const R = { npl: /^takipteki alacaklar \(brut\) \/ toplam nakdi krediler/, cov: /^takipteki alacaklar karsiligi \/ brut takipteki/, ld: /^toplam nakdi krediler \/ toplam mevduat \(%\)$/, car: /^yasal ozkaynak \/ risk agirlikli kalemler toplami/, roe: /^donem net kari \(zarari\) \/ ortalama ozkaynaklar/, roa: /^donem net kari \(zarari\) \/ ortalama toplam aktifler/, nim: /^net faiz geliri \(gideri\) \/ ortalama toplam aktifler/ };
  const CAR = /^sermaye yeterliligi standart rasyosu/, CET1 = /^cekirdek sermaye yeterliligi rasyosu/;
  const p12 = (g, re, k) => B.ytd12(s(g || MT(2), re, null, k));
  const roeS = (grp) => { const ni = p12(MT(2, grp), PL.ni), eq = s(MT(1, grp), IT.eq); return ni.map((p) => { const e = near(eq, +p.x, 5); const a = e && avg2(eq, e); return a ? { x: p.x, d: p.d, y: p.y / a * 100 } : null; }).filter(Boolean); };
  const perAvg = (flow, stock) => flow.map((p) => { const e = near(stock, +p.x, 5); const a = e && avg2(stock, e); return a ? { x: p.x, d: p.d, y: p.y / a * 100 } : null; }).filter(Boolean);
  // FX-adjusted y/y growth of an item: FX part valued at the exchange rate of a year earlier
  function fxAdj(re) {
    const tp = s(MT(1), re, 'TP'), tot = s(MT(1), re, 'Toplam'), yp = s(MT(1), re, 'YP'), ypu = s(MU, re, 'YP');
    return tp.map((p) => { const a = near(ypu, +p.x, 5), q = near(tot, yago(p.x), 20), qy = near(yp, yago(p.x), 20), qu = near(ypu, yago(p.x), 20); if (!a || !q || !qy || !qu || !qu.y) return null; const r0 = qy.y / qu.y; return { x: p.x, d: p.d, y: ((p.y + a.y * r0) / q.y - 1) * 100 }; }).filter(Boolean);
  }
  const GRP = { sektor: 'Sector', kamu: 'Public', 'yerli-ozel': 'Private domestic', yabanci: 'Foreign', mevduat: 'Deposit banks', katilim: 'Participation banks', 'kalkinma-ve-yatirim': 'Development & investment', 'mevduat-kamu': 'Deposit · public', 'mevduat-yerli-ozel': 'Deposit · private', 'mevduat-yabanci': 'Deposit · foreign', 'katilim-kamu': 'Participation · public', 'katilim-yerli-ozel': 'Participation · private', 'katilim-yabanci': 'Participation · foreign', 'kalkinma-ve-yatirim-kamu': 'Development · public', 'kalkinma-ve-yatirim-yerli-ozel': 'Development · private', 'kalkinma-ve-yatirim-yabanci': 'Development · foreign' };
  const OWN = [['kamu', C.rd], ['yerli-ozel', C.am], ['yabanci', C.cy]], TYP = [['mevduat', C.am], ['katilim', C.gr], ['kalkinma-ve-yatirim', C.pu]];
  const MAIN = ['sektor', 'kamu', 'yerli-ozel', 'yabanci', 'mevduat', 'katilim', 'kalkinma-ve-yatirim'];

  // ---- KPIs ----
  kv('b-k-ast', [MT(1)], () => { const p = last(MT(1), IT.ast); return p && { text: TN(p.y) + ' TL' }; });
  kv('b-k-ast-c', [MT(1), MU], () => { const sr = s(MT(1), IT.ast), p = lastN(sr), u = last(MU, IT.ast), g = yy(sr, p); return p && { text: 'total assets · ' + ML(p.x) + ' · y/y ' + SG(g, 1) + '%' + (u ? ' · $' + N(u.y / 1e3, 0) + ' bn' : ''), tone: g }; });
  kv('b-k-lon', [MT(1)], () => { const p = last(MT(1), IT.loan); return p && { text: TN(p.y) + ' TL' }; });
  kv('b-k-lon-c', [MT(1), MU], () => { const sr = s(MT(1), IT.loan), p = lastN(sr), f = lastN(fxAdj(IT.loan)); return p && { text: 'cash loans · y/y ' + SG(yy(sr, p), 1) + '%' + (f ? ' · FX-adjusted ' + SG(f.y, 1) + '%' : '') }; });
  kv('b-k-dep', [MT(1)], () => { const p = last(MT(1), IT.dep); return p && { text: TN(p.y) + ' TL' }; });
  kv('b-k-dep-c', [MT(1), MU], () => { const sr = s(MT(1), IT.dep), p = lastN(sr), f = lastN(fxAdj(IT.dep)); return p && { text: 'deposits · y/y ' + SG(yy(sr, p), 1) + '%' + (f ? ' · FX-adjusted ' + SG(f.y, 1) + '%' : '') }; });
  kv('b-k-eq', [MT(1)], () => { const p = last(MT(1), IT.eq); return p && { text: TN(p.y) + ' TL' }; });
  kv('b-k-eq-c', [MT(1)], () => { const e = last(MT(1), IT.eq), a = last(MT(1), IT.ast), sr = s(MT(1), IT.eq); return e && { text: 'equity · ' + N(e.y / a.y * 100, 1) + '% of assets · y/y ' + SG(yy(sr, e), 0) + '%' }; });
  kv('b-k-np', [MT(2)], () => { const p = lastN(p12(null, PL.ni)); return p && { text: N(p.y / 1e3, 0) + ' bn TL' }; });
  kv('b-k-np-c', [MT(2)], () => { const ytd = s(MT(2), PL.ni), p = lastN(ytd), q = p && near(ytd, yago(p.x), 20), r = p12(null, PL.ni), g = yy(r, lastN(r)); return p && { text: 'net profit, 12m · y/y ' + SG(g, 0) + '% · Jan–' + ML(p.x).slice(0, 3) + ' ' + N(p.y / 1e3, 0) + ' bn' + (q ? ' (' + SG(pct(p.y, q.y), 0) + '%)' : ''), tone: g }; });
  kv('b-k-npl', [MT(15)], () => { const p = last(MT(15), R.npl); return p && { text: N(p.y, 2) + '%' }; });
  kv('b-k-npl-c', [MT(15), MT(1)], () => { const sr = s(MT(15), R.npl), p = lastN(sr), q = near(sr, yago(p.x), 20), n = last(MT(1), IT.npl), cv = last(MT(15), R.cov); return p && { text: 'NPL ratio · 1y ' + SG(q ? p.y - q.y : null, 2) + 'pp · ' + N(n.y / 1e3, 0) + ' bn · coverage ' + N(cv && cv.y, 0) + '%', tone: q ? p.y - q.y : null, inv: true }; });
  kv('b-k-car', [MT(12)], () => { const p = last(MT(12), CAR); return p && { text: N(p.y, 2) + '%' }; });
  kv('b-k-car-c', [MT(12)], () => { const sr = s(MT(12), CAR), p = lastN(sr), q = near(sr, yago(p.x), 20), c1 = last(MT(12), CET1); return p && { text: 'capital adequacy · CET1 ' + N(c1 && c1.y, 1) + '% · 1y ' + SG(q ? p.y - q.y : null, 1) + 'pp', tone: q ? p.y - q.y : null }; });
  kv('b-k-roe', [MT(1), MT(2)], () => { const p = lastN(roeS()); return p && { text: N(p.y, 1) + '%' }; });
  kv('b-k-roe-c', [MT(1), MT(2)], () => { const r = roeS(), p = lastN(r), q = near(r, yago(p.x), 20), a = lastN(perAvg(p12(null, PL.ni), s(MT(1), IT.ast))); return p && { text: 'ROE, 12m · ROA ' + N(a && a.y, 2) + '% · 1y ' + SG(q ? p.y - q.y : null, 1) + 'pp', tone: q ? p.y - q.y : null }; });
  kv('b-k-ld', [MT(15)], () => { const p = last(MT(15), R.ld); return p && { text: N(p.y, 1) + '%' }; });
  kv('b-k-ld-c', [MT(1)], () => { const l = last(MT(1), IT.loan, 'TP'), d = last(MT(1), IT.dep, 'TP'), lf = last(MT(1), IT.loan, 'YP'), df = last(MT(1), IT.dep, 'YP'); return l && { text: 'loans / deposits · TL ' + N(l.y / d.y * 100, 0) + '% · FX ' + N(lf.y / df.y * 100, 0) + '%' }; });
  kv('b-k-dol', [MT(1)], () => { const f = last(MT(1), IT.dep, 'YP'), t = last(MT(1), IT.dep, 'Toplam'); return f && { text: N(f.y / t.y * 100, 1) + '%' }; });
  kv('b-k-dol-c', [MT(1), MU], () => { const u = last(MU, IT.dep, 'YP'), sr = shareOf(s(MT(1), IT.dep, 'YP'), s(MT(1), IT.dep, 'Toplam')), p = lastN(sr), q = near(sr, yago(p.x), 20); return p && { text: (u ? 'FX deposits $' + N(u.y / 1e3, 0) + ' bn · ' : 'FX share · ') + '1y ' + SG(q ? p.y - q.y : null, 1) + 'pp', tone: q ? p.y - q.y : null, inv: true }; });
  const nimS = () => perAvg(p12(null, PL.nii), s(MT(1), IT.ast));
  kv('b-k-nim', [MT(1), MT(2)], () => { const p = lastN(nimS()); return p && { text: N(p.y, 2) + '%' }; });
  kv('b-k-nim-c', [MT(1), MT(2)], () => { const r = nimS(), p = lastN(r), q = near(r, yago(p.x), 20); return p && { text: 'net interest income, 12m / avg assets · 1y ' + SG(q ? p.y - q.y : null, 2) + 'pp', tone: q ? p.y - q.y : null }; });
  kv('b-k-nb', [MT(16)], () => { const b = last(MT(16), /^banka sayisi/), br = last(MT(16), /^yurt ici sube sayisi/); return b && { text: N(b.y, 0) + ' · ' + N(br.y / 1e3, 1) + 'k' }; });
  kv('b-k-nb-c', [MT(16)], () => { const a = last(MT(16), /^atm sayisi/), p = last(MT(16), /^yurt ici personel/); return a && { text: 'banks · branches · ' + N(p.y / 1e3, 0) + 'k staff · ' + N(a.y / 1e3, 1) + 'k ATMs' }; });

  DO('b-m-story', [MT(1), MT(2), MT(12), MT(15)], [MU], (el) => {
    const L = [];
    const a = s(MT(1), IT.ast), pa = lastN(a), l = s(MT(1), IT.loan), pl = lastN(l), d = s(MT(1), IT.dep), pd = lastN(d), fl = lastN(fxAdj(IT.loan));
    if (pa) L.push(['SIZE', 'At the end of ' + ML(pa.x) + ' Turkish banks held ' + TN(pa.y) + ' TL of assets' + (last(MU, IT.ast) ? ' ($' + N(last(MU, IT.ast).y / 1e3, 0) + ' bn)' : '') + ', ' + SG(yy(a, pa), 0) + '% on a year earlier. Loans grew ' + SG(yy(l, pl), 0) + '%' + (fl ? ' (' + SG(fl.y, 0) + '% at constant exchange rates)' : '') + ' and deposits ' + SG(yy(d, pd), 0) + '%.']);
    const n = s(MT(15), R.npl), pn = lastN(n), qn = pn && near(n, yago(pn.x), 20), c = lastN(s(MT(12), CAR));
    if (pn) L.push(['QUALITY', 'Non-performing loans are ' + N(pn.y, 2) + '% of cash loans, ' + (qn ? (pn.y >= qn.y ? 'up ' : 'down ') + N(Math.abs(pn.y - qn.y), 2) + 'pp on a year earlier' : '') + '. Capital adequacy is ' + N(c && c.y, 1) + '% against a legal minimum of 8%.']);
    const r = roeS(), pr = lastN(r), np = lastN(p12(null, PL.ni)), nm = lastN(nimS());
    if (pr) L.push(['PROFIT', 'Banks earned ' + N(np.y / 1e3, 0) + ' bn TL over the last 12 months: a return on equity of ' + N(pr.y, 1) + '% and a net interest margin of ' + N(nm && nm.y, 2) + '% of assets.']);
    const df = lastN(shareOf(s(MT(1), IT.dep, 'YP'), s(MT(1), IT.dep, 'Toplam')));
    if (df) L.push(['FX', N(df.y, 1) + '% of deposits are in foreign currency or gold. Loans equal ' + N(lastN(s(MT(15), R.ld)).y, 0) + '% of deposits.']);
    story(el, L);
  });
  const asofEl = (id, fn) => dash.draw(id, (el) => { if (hidden(el)) return; B.idx().then((ix) => { el.textContent = fn(ix); }).catch(() => { el.textContent = ''; }); });
  const lastOf = (ix, pre) => { const f = ix.files.filter((x) => x.p.startsWith(pre)); return f.length ? f.reduce((a, b) => (b.last > a ? b.last : a), '') : ''; };
  const firstOf = (ix, pre) => { const f = ix.files.filter((x) => x.p.startsWith(pre)); return f.length ? f.reduce((a, b) => (b.first < a ? b.first : a), '9999') : ''; };
  asofEl('bm-asof', (ix) => 'Data: BDDK monthly bulletin, ' + firstOf(ix, 'm/') + ' to ' + lastOf(ix, 'm/') + ' · ' + ix.files.filter((x) => x.p.startsWith('m/')).length + ' tables × groups stored · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '. History before ' + firstOf(ix, 'm/t15/') + ' is still being downloaded.');

  // ---- BSUM ----
  DO('b-m-grw', [MT(1)], [MU], (el) => LN(el, [ln('Total assets', C.wh, yoy(s(MT(1), IT.ast))), ln('Loans', C.am, yoy(s(MT(1), IT.loan)), { width: 2.5 }), ln('Deposits', C.cy, yoy(s(MT(1), IT.dep))), ln('Loans, FX-adjusted', C.am, fxAdj(IT.loan), { dash: true }), ln('Deposits, FX-adjusted', C.cy, fxAdj(IT.dep), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => SG(v, 1) + '%', refs: [{ y: 0, label: '' }] }, Mo)));
  D('b-m-key', [MT(1), MT(2), MT(12), MT(15)], (el) => LN(el, [ln('NPL ratio', C.rd, s(MT(15), R.npl), { width: 2.5 }), ln('Capital adequacy', C.cy, s(MT(12), CAR)), ln('Return on equity (12m)', C.gr, roeS()), ln('NPL coverage ÷ 10', C.gy, s(MT(15), R.cov, null, 0.1), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, Mo)));
  const shareLines = (list) => { const tot = s(MT(1), IT.ast); return list.map(([g, c]) => ln(GRP[g], c, shareOf(s(MT(1, g), IT.ast), tot), { width: 2.5 })); };
  D('b-m-shr', [MT(1), ...OWN.map(([g]) => MT(1, g))], (el) => LN(el, shareLines(OWN), Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Mo)));
  D('b-m-typ', [MT(1), ...TYP.map(([g]) => MT(1, g))], (el) => LN(el, shareLines(TYP), Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Mo)));
  D('b-m-usd', [MU], (el) => LN(el, [ln('Total assets', C.wh, s(MU, IT.ast, null, 1e-3), { width: 2.5 }), ln('Loans', C.am, s(MU, IT.loan, null, 1e-3)), ln('Deposits', C.cy, s(MU, IT.dep, null, 1e-3)), ln('FX deposits', C.cy, s(MU, IT.dep, 'YP', 1e-3), { dash: true }), ln('FX loans', C.am, s(MU, IT.loan, 'YP', 1e-3), { dash: true })], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, Mo)));
  D('b-m-real', [MT(1)], (el) => LN(el, [ln('Total assets', C.wh, s(MT(1), IT.ast, null, 1e-6), { width: 2.5 }), ln('Loans', C.am, s(MT(1), IT.loan, null, 1e-6)), ln('Deposits', C.cy, s(MT(1), IT.dep, null, 1e-6)), ln('Equity', C.gr, s(MT(1), IT.eq, null, 1e-6))], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL' }, Mo)));

  // ---- BBAL ----
  const rowsBal = (side) => {
    const g = MT(1), tot = s(g, side === 'a' ? IT.ast : IT.liab); const m = (re) => new Map(s(g, re).map((p) => [p.d, p.y]));
    const sm = (res) => { const ms = res.map(m); return (d) => ms.reduce((a, x) => a + (x.get(d) || 0), 0); };
    if (side === 'a') {
      const cb = sm([IT.cash, IT.cbc, IT.rr]), ib = sm([IT.mm, IT.bnk, IT.rrepo, IT.lend]), sc = new Map(secSum(g).map((p) => [p.d, p.y])), ln_ = m(IT.loan);
      return tot.map((p) => { const a = cb(p.d), b = ib(p.d), c = sc.get(p.d) || 0, d = ln_.get(p.d) || 0; return { x: p.x, d: p.d, cb: a / p.y * 100, ib: b / p.y * 100, sc: c / p.y * 100, ln: d / p.y * 100, ot: (p.y - a - b - c - d) / p.y * 100 }; });
    }
    const dp = m(IT.dep), bk = sm([IT.bnkd]), cbd = sm([IT.cbd]), rp = sm([IT.repo, IT.mmd, IT.lendd]), is = sm([IT.iss, IT.sub]), eq = m(IT.eq);
    return tot.map((p) => { const a = dp.get(p.d) || 0, b = bk(p.d), c = cbd(p.d), d = rp(p.d), e = is(p.d), f = eq.get(p.d) || 0; return { x: p.x, d: p.d, dp: a / p.y * 100, bk: b / p.y * 100, cb: c / p.y * 100, rp: d / p.y * 100, is: e / p.y * 100, eq: f / p.y * 100, ot: (p.y - a - b - c - d - e - f) / p.y * 100 }; });
  };
  const shrO = Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%', height: 300, pad: 0.1 }, Mo);
  D('b-b-ast', [MT(1)], (el) => STK(el, rowsBal('a'), [K('ln', 'Loans', C.am), K('sc', 'Securities', C.pu), K('cb', 'Cash, CBRT and reserve requirements', C.cy), K('ib', 'Banks and money markets', C.bl), K('ot', 'Other', C.gy)], shrO));
  D('b-b-lia', [MT(1)], (el) => STK(el, rowsBal('l'), [K('dp', 'Deposits', C.cy), K('bk', 'Borrowing from banks', C.bl), K('cb', 'CBRT', C.rd), K('rp', 'Repo and money markets', C.or), K('is', 'Bonds issued and sub-debt', C.pu), K('eq', 'Equity', C.gr), K('ot', 'Other', C.gy)], shrO));
  D('b-b-fx', [MT(1)], (el) => { const f = (re) => shareOf(s(MT(1), re, 'YP'), s(MT(1), re, 'Toplam')); LN(el, [ln('Assets', C.am, f(IT.ast), { width: 2.5 }), ln('Liabilities and equity', C.cy, f(IT.liab), { width: 2.5 }), ln('Loans', C.am, f(IT.loan), { dash: true }), ln('Deposits', C.cy, f(IT.dep), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Mo)); });
  D('b-b-cb', [MT(1)], (el) => LN(el, [ln('Claims on the CBRT', C.cy, s(MT(1), IT.cbc, null, 1e-3)), ln('Reserve requirements', C.bl, s(MT(1), IT.rr, null, 1e-3)), ln('Borrowing from the CBRT', C.rd, s(MT(1), IT.cbd, null, 1e-3), { width: 2.5 }), ln('Repo funding', C.or, s(MT(1), IT.repo, null, 1e-3))], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Mo)));
  function itemTable(el, g, opt) {
    const j = store[g]; if (!j) return; el.replaceChildren();
    const k = j.cols.length - 1, tot = opt.tot ? s(g, opt.tot) : null, pT = tot && lastN(tot);
    const iTP = B.colOf(g, 'TP'), iYP = B.colOf(g, 'YP');
    j.items.forEach((it, i) => {
      const v = j.v[j.I[i + ':' + k]]; let li = v.length - 1; while (li >= 0 && v[li] == null) li--;
      if (li < 0 || li < j.d.length - 1) return;
      const tr = el.insertRow(); tr.dataset.bopen = opt.p + '|' + it.n; tr.style.cursor = 'pointer';
      const tn = td(tr, it.n.replace(/^.* › /, (it.f === 'i' ? '  ' : '')), it.f === 'b' ? 'am' : (it.f === 'i' ? 'mu' : null)); tn.title = it.n;
      const at = (kk, t) => { const x = j.v[j.I[i + ':' + kk]]; return x ? x[t] : null; };
      const cur = v[li];
      if (iTP >= 0 && iYP >= 0 && iTP !== k) { td(tr, BN(at(iTP, li)), 'r'); td(tr, BN(at(iYP, li)), 'r'); }
      td(tr, BN(cur), 'r yl');
      if (pT) td(tr, N(cur / pT.y * 100, 1) + '%', 'r');
      const c1 = li > 0 ? pct(cur, v[li - 1]) : null; tone(td(tr, isN(c1) ? SG(c1, 1) + '%' : '—', 'r'), c1);
      const q = near(F.S(g, i + ':' + k), yago(j.X[li]), 20); const c12 = q ? pct(cur, q.y) : null; tone(td(tr, isN(c12) ? SG(c12, 1) + '%' : '—', 'r'), c12);
      if (iYP >= 0 && iYP !== k) td(tr, cur ? N(at(iYP, li) / cur * 100, 0) + '%' : '—', 'r mu');
    });
  }
  D('b-b-tbl', [MT(1)], (el) => itemTable(el, MT(1), { tot: IT.ast, p: 'm/t01/sektor.json' }));

  // ---- BPNL ----
  D('b-p-np', [MT(2)], (el) => { const ytd = s(MT(2), PL.ni), r = p12(null, PL.ni, 1e-3), m = B.ytdMonthly(ytd).map((p) => ({ x: p.x, d: p.d, y: p.y / 1e3 })); LN(el, [ln('Net profit, 12-month sum', C.gr, r, { width: 2.5 }), ln('Single month', C.am, m, { dash: true }), ln('Year to date', C.gy, ytd.map((p) => ({ x: p.x, d: p.d, y: p.y / 1e3 })), { step: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL' }, Mo)); });
  D('b-p-cmp', [MT(2)], (el) => {
    const g = MT(2), A = new Map(p12(g, PL.niip).map((p) => [p.d, p])), X = new Map(p12(g, PL.nix).map((p) => [p.d, p.y])), E = new Map(p12(g, PL.nie).map((p) => [p.d, p.y])), O = new Map(p12(g, PL.oth).map((p) => [p.d, p.y])), NI = new Map(p12(g, PL.ni).map((p) => [p.d, p.y])), PR = new Map(p12(g, PL.pre).map((p) => [p.d, p.y]));
    const rows = Array.from(A.values()).map((p) => { const pre = PR.get(p.d), ni = NI.get(p.d); return { x: p.x, d: p.d, a: p.y / 1e3, b: (X.get(p.d) || 0) / 1e3, c: -(E.get(p.d) || 0) / 1e3, o: (O.get(p.d) || 0) / 1e3, t: isN(pre) && isN(ni) ? (ni - pre) / 1e3 : null, n: isN(ni) ? ni / 1e3 : null }; });
    STK(el, rows, [K('a', 'Net interest income after specific provisions', C.cy), K('b', 'Fees and other non-interest income', C.gr), K('o', 'Trading, FX and other', C.yl), K('c', 'Operating costs and other provisions', C.rd), K('t', 'Tax', C.gy)], Object.assign({ line: 'n', lineLabel: 'Net profit', yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL', height: 300 }, Mo));
  });
  D('b-p-mar', [MT(1), MT(2)], (el) => { const a = s(MT(1), IT.ast), lb = B.zip((x, y) => x - y, s(MT(1), IT.liab), s(MT(1), IT.eq)); LN(el, [ln('Interest income / avg assets', C.gr, perAvg(p12(null, PL.ii), a)), ln('Interest expense / avg liabilities', C.rd, perAvg(p12(null, PL.ie), lb)), ln('Net interest margin', C.am, nimS(), { width: 2.5 })], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, Mo)); });
  D('b-p-fee', [MT(1), MT(2)], (el) => { const a = s(MT(1), IT.ast); const fee = B.zip((x, y, z) => (x || 0) + (y || 0) - (z || 0), p12(null, PL.fee1), p12(null, PL.fee2), p12(null, PL.fee3)); LN(el, [ln('Net fees and commissions', C.gr, perAvg(fee, a), { width: 2.5 }), ln('Non-interest expenses', C.rd, perAvg(p12(null, PL.nie), a)), ln('Staff costs', C.pu, perAvg(p12(null, PL.pers), a), { dash: true }), ln('Specific provisions', C.yl, perAvg(p12(null, PL.spec), a), { dash: true })], Object.assign({ yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%' }, Mo)); });
  D('b-p-tbl', [MT(2)], (el) => {
    const g = MT(2), j = store[g]; el.replaceChildren(); const k = j.cols.length - 1;
    j.items.forEach((it, i) => {
      const ytd = F.S(g, i + ':' + k); const p = lastN(ytd); if (!p || p.d !== j.d[j.d.length - 1]) return;
      const r = B.ytd12(ytd), a = lastN(r), b = a && near(r, yago(a.x), 20), q = near(ytd, yago(p.x), 20);
      const tr = el.insertRow(); tr.dataset.bopen = 'm/t02/sektor.json|' + it.n; tr.style.cursor = 'pointer';
      td(tr, it.n, it.f === 'b' ? 'am' : null);
      td(tr, a ? N(a.y / 1e3, 1) : '—', 'r yl'); td(tr, b ? N(b.y / 1e3, 1) : '—', 'r'); const c = a && b ? pct(Math.abs(a.y), Math.abs(b.y)) : null; tone(td(tr, isN(c) ? SG(c, 0) + '%' : '—', 'r'), c);
      td(tr, N(p.y / 1e3, 1), 'r'); td(tr, q ? N(q.y / 1e3, 1) : '—', 'r mu');
    });
  });

  // ---- BLON ----
  DO('b-l-tf', [MT(1)], [MU], (el) => LN(el, [ln('TL loans', C.am, yoy(s(MT(1), IT.loan, 'TP')), { width: 2.5 }), ln('FX loans, in dollars', C.cy, yoy(s(MU, IT.loan, 'YP')), { width: 2.5 }), ln('TL deposits', C.am, yoy(s(MT(1), IT.dep, 'TP')), { dash: true }), ln('FX deposits, in dollars', C.cy, yoy(s(MU, IT.dep, 'YP')), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => SG(v, 1) + '%', refs: [{ y: 0, label: '' }] }, Mo)));
  D('b-l-typ', [MT(3)], (el) => {
    const g = MT(3), m = (re) => new Map(s(g, re, 'Toplam').map((p) => [p.d, p.y])); const tot = s(g, /^toplam krediler$/, 'Toplam');
    const con = m(/^tuketici kredileri$/), crd = m(/^kredi kartlari$/), fin = m(/^mali kesime/), abr = m(/^yurt disi yerlesiklere/), exp = m(/^ihracat kredileri$/), wc = m(/^isletme kredileri$/), inv = m(/^diger yatirim kredileri$/), ins = m(/^taksitli ticari krediler$/);
    STK(el, tot.map((p) => { const v = { con: con.get(p.d), crd: crd.get(p.d), wc: wc.get(p.d), ins: ins.get(p.d), inv: inv.get(p.d), exp: exp.get(p.d), fin: fin.get(p.d), abr: abr.get(p.d) }; const sm = Object.values(v).reduce((a, b) => a + (b || 0), 0); v.ot = p.y - sm; const o = { x: p.x, d: p.d }; Object.keys(v).forEach((k) => { o[k] = isN(v[k]) ? v[k] / 1e6 : null; }); return o; }),
      [K('wc', 'Working capital', C.am), K('inv', 'Investment', C.or), K('exp', 'Export', C.yl), K('ins', 'Instalment commercial', C.br), K('con', 'Consumer', C.cy), K('crd', 'Credit cards', C.bl), K('fin', 'Non-bank financial', C.pu), K('abr', 'Non-residents', C.te), K('ot', 'Other', C.gy)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 300 }, Mo));
  });
  D('b-l-con', [MT(4)], (el) => { const g = MT(4); LN(el, [ln('Mortgages', C.cy, s(g, /^tuketici kredileri - konut$/, null, 1e-3)), ln('Car loans', C.yl, s(g, /^tuketici kredileri - tasit$/, null, 1e-3)), ln('General-purpose loans', C.am, s(g, /^tuketici kredileri - ihtiyac$/, null, 1e-3), { width: 2.5 }), ln('Personal credit cards', C.pk, s(g, /^bireysel kredi kartlari$/, null, 1e-3), { width: 2.5 }), ln('of which instalments', C.pk, s(g, /^bireysel kredi kartlari - taksitli$/, null, 1e-3), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Mo)); });
  const nplR = (g, nre, lre, c1, c2) => B.zip((n, l) => isN(n) && isN(l) && n + l ? n / (n + l) * 100 : null, s(g, nre, c1), s(g, lre, c2));
  D('b-l-npl', [MT(4), MT(6), MT(15)], (el) => {
    const g = MT(4);
    LN(el, [ln('All cash loans', C.wh, s(MT(15), R.npl), { width: 2.5 }), ln('Consumer loans', C.cy, nplR(g, /^takipteki tuketici krd\.?$/, /^tuketici kredileri$/)), ln('Mortgages', C.bl, nplR(g, /^takipteki konut kredileri$/, /^tuketici kredileri - konut$/), { dash: true }), ln('General-purpose', C.am, nplR(g, /^takipteki ihtiyac kredileri$/, /^tuketici kredileri - ihtiyac$/), { dash: true }), ln('Personal cards', C.pk, nplR(g, /^takipteki bireysel kredi kartlari$/, /^bireysel kredi kartlari$/)), ln('SMEs', C.yl, nplR(MT(6), /^toplam kobi kredileri$/, /^toplam kobi kredileri$/, 'Toplam Takipteki Krediler', 'Toplam Nakdi Krediler'))], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, Mo));
  });
  D('b-l-sme', [MT(6)], (el) => { const g = MT(6), c = 'Toplam Nakdi Krediler'; LN(el, [ln('Micro', C.yl, s(g, /^mikro isletmelere/, c, 1e-3)), ln('Small', C.am, s(g, /^kucuk isletmelere/, c, 1e-3)), ln('Medium', C.or, s(g, /^orta buyuklukteki isletmelere/, c, 1e-3)), ln('All SMEs', C.wh, s(g, /^toplam kobi kredileri$/, c, 1e-3), { width: 2.5 })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Mo)); });
  D('b-l-mat', [MT(3)], (el) => { const g = MT(3), t = /^toplam krediler$/; LN(el, [ln('All loans', C.wh, shareOf(s(g, t, 'Kısa Toplam'), s(g, t, 'Toplam')), { width: 2.5 }), ln('TL loans', C.am, shareOf(s(g, t, 'Kısa TP'), s(g, t, 'Toplam TP'))), ln('FX loans', C.cy, shareOf(s(g, t, 'Kısa YP'), s(g, t, 'Toplam YP')))], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Mo)); });
  D('b-l-sec', [MT(5)], (el) => {
    const g = MT(5), j = store[g]; el.replaceChildren(); const L = j.d.length - 1;
    const ci = (n) => B.colOf(g, n); const kN = ci('Nakdi Krediler'), kT = ci('Takipteki Krediler'), kG = ci('Gayri Nakdi Krediler');
    const tot = j.items.findIndex((it) => /^toplam$/i.test(B.fold(it.n))); const T = tot >= 0 ? j.v[j.I[tot + ':' + kN]][L] : null;
    const yv = j.d.findIndex((d) => d === j.d[L].replace(/^(\d{4})/, (y) => String(+y - 1)));
    j.items.forEach((it, i) => {
      const v = (k, t) => { const x = j.v[j.I[i + ':' + k]]; return x ? x[t] : null; };
      const a = v(kN, L); if (!isN(a)) return; const n = v(kT, L), ya = yv >= 0 ? v(kN, yv) : null; const gq = pct(a, ya), r = isN(n) && a + n ? n / (a + n) * 100 : null;
      const tr = el.insertRow(); tr.dataset.bopen = 'm/t05/sektor.json|' + it.n; tr.style.cursor = 'pointer';
      td(tr, (it.f === 'b' ? '' : '  ') + it.n, it.f === 'b' ? 'am' : 'mu'); td(tr, N(a / 1e6, 1) + ' bn', 'r yl'); td(tr, T ? N(a / T * 100, 1) + '%' : '', 'r');
      const c = td(tr, isN(gq) ? SG(gq, 0) + '%' : '—', 'r'); tone(c, gq); const cn = td(tr, isN(r) ? N(r, 1) + '%' : '—', 'r'); cn.style.background = heatBg(isN(r) ? -(r - 2.5) : null, 5); td(tr, N(v(kG, L) / 1e6, 1) + ' bn', 'r mu');
    });
  });

  // ---- BDEP ----
  const T09 = MT(9), T10 = MT(10);
  D('b-d-cur', [MT(1)], (el) => LN(el, [ln('TL deposits', C.am, s(MT(1), IT.dep, 'TP', 1e-6), { width: 2.5 }), ln('FX and gold deposits (in TL)', C.cy, s(MT(1), IT.dep, 'YP', 1e-6), { width: 2.5 }), ln('FX share × 0.1 (right: 10 = 100%)', C.gy, shareOf(s(MT(1), IT.dep, 'YP'), s(MT(1), IT.dep, 'Toplam')).map((p) => ({ x: p.x, d: p.d, y: p.y / 10 })), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) }, Mo)));
  D('b-d-who', [T09], (el) => { const k = 'Toplam', a = (re) => s(T09, re, k, 1e-6); const sum = (...ss) => B.zip((...v) => v.reduce((x, y) => x + (y || 0), 0), ...ss);
    LN(el, [ln('Households', C.am, sum(a(/^tp mevduat .* yurt ici yerlesik › a\) gercek kisiler$/), a(/^doviz tevdiat .* yurt ici yerlesik › a\) gercek kisiler$/), a(/^kiymetli maden .* yurt ici yerlesik › a\) gercek kisiler$/)), { width: 2.5 }), ln('Companies and others', C.cy, sum(a(/^tp mevduat .* yurt ici yerlesik › c\) ticari/), a(/^doviz tevdiat .* yurt ici yerlesik › c\) ticari/), a(/^kiymetli maden .* yurt ici yerlesik › c\) ticari/)), { width: 2.5 }), ln('Public bodies', C.rd, sum(a(/^tp mevduat .* yurt ici yerlesik › b\) resmi/), a(/^doviz tevdiat .* yurt ici yerlesik › b\) resmi/), a(/^kiymetli maden .* yurt ici yerlesik › b\) resmi/))), ln('Households, FX and gold', C.am, sum(a(/^doviz tevdiat .* yurt ici yerlesik › a\) gercek kisiler$/), a(/^kiymetli maden .* yurt ici yerlesik › a\) gercek kisiler$/)), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL' }, Mo)); });
  const colShares = (g, re, cols, keys) => { const tot = s(g, re, cols[cols.length - 1]); const ms = cols.slice(0, -1).map((c) => new Map(s(g, re, c).map((p) => [p.d, p.y]))); return tot.map((p) => { const o = { x: p.x, d: p.d }; ms.forEach((m, i) => { o[keys[i]] = p.y ? (m.get(p.d) || 0) / p.y * 100 : null; }); return o; }); };
  D('b-d-size', [T09], (el) => { const j = store[T09]; const cols = j.cols; const keys = cols.slice(0, -1).map((c, i) => 'c' + i); STK(el, colShares(T09, /^toplam mevduat$/, cols, keys), keys.map((k, i) => K(k, cols[i], [C.cy, C.bl, C.pu, C.am, C.rd][i] || C.gy)), shrO); });
  D('b-d-mat', [T10], (el) => { const j = store[T10]; const cols = j.cols; const keys = cols.slice(0, -1).map((c, i) => 'c' + i); STK(el, colShares(T10, /^toplam mevduat$/, cols, keys), keys.map((k, i) => K(k, cols[i], [C.gy, C.cy, C.bl, C.pu, C.am, C.rd][i] || C.gy)), shrO); });
  D('b-d-acc', [T09], (el) => LN(el, [ln('Depositors (accounts), domestic residents', C.am, s(T09, /^mudi sayisi - yurt ici/, 'Toplam', 1e-6), { width: 2.5 }), ln('of which up to 10k TL', C.gy, s(T09, /^mudi sayisi - yurt ici/, 0, 1e-6), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' mn' }, Mo)));
  D('b-d-nr', [T09], (el) => LN(el, [ln('Non-resident deposits, total', C.am, s(T09, /^toplam mevduat - yurt disi/, 'Toplam', 1e-3), { width: 2.5 }), ln('in FX', C.cy, s(T09, /^doviz tevdiat .* yurt disi yerlesik$/, 'Toplam', 1e-3)), ln('in TL', C.yl, s(T09, /^tp mevduat .* yurt disi yerlesik$/, 'Toplam', 1e-3))], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Mo)));

  // ---- BCAP ----
  D('b-c-car', [MT(12)], (el) => LN(el, [ln('Capital adequacy', C.am, s(MT(12), CAR), { width: 2.5 }), ln('Core (CET1) capital ratio', C.cy, s(MT(12), CET1))], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%', refs: [{ y: 12, label: 'target 12%' }, { y: 8, label: 'minimum 8%' }] }, Mo)));
  D('b-c-rwa', [MT(12)], (el) => { const g = MT(12), m = (re) => new Map(s(g, re).map((p) => [p.d, p.y])); const cr = m(/^kredi riskine esas tutar$/), mr = m(/^piyasa riskine esas tutar$/), op = m(/^operasyonel riske esas tutar$/); STK(el, s(g, /^risk agirlikli kalemler toplami$/).map((p) => ({ x: p.x, d: p.d, cr: (cr.get(p.d) || 0) / 1e6, mr: (mr.get(p.d) || 0) / 1e6, op: (op.get(p.d) || 0) / 1e6, eq: null })), [K('cr', 'Credit risk', C.am), K('mr', 'Market risk', C.cy), K('op', 'Operational risk', C.pu)], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL', height: 280 }, Mo)); });
  D('b-c-liq', [MT(11)], (el) => { const g = MT(11), re = /^likidite yeterlilik orani$/; LN(el, [ln('Up to 7 days', C.am, s(g, re, 'Yedi Gün'), { width: 2.5 }), ln('Up to 1 month', C.cy, s(g, re, 'Bir Ay')), ln('Up to 3 months', C.pu, s(g, re, 'Üç Ay'), { dash: true }), ln('Up to 12 months', C.gy, s(g, re, 'On İki Ay'), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 0) + '%', refs: [{ y: 100, label: 'minimum 100%' }] }, Mo)); });
  D('b-c-fxp', [MT(13)], (el) => { const g = MT(13), d = (a, b) => B.zip((x, y) => isN(x) && isN(y) ? (x - y) / 1e3 : null, s(g, a), s(g, b)); LN(el, [ln('On balance sheet', C.rd, d(/^bilanco ici varliklar$/, /^bilanco ici yukumlulukler$/), { width: 2.5 }), ln('Off balance sheet', C.gr, d(/^bilanco disi varliklar$/, /^bilanco disi yukumlulukler$/), { width: 2.5 }), ln('Net general position', C.am, s(g, /^yabanci para net genel pozisyonu$/, null, 1e-3), { width: 2.5 })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 0) + ' bn TL', refs: [{ y: 0, label: '' }] }, Mo)); });
  D('b-c-obs', [MT(14)], (el) => { const g = MT(14); LN(el, [ln('Guarantees and other non-cash loans', C.am, s(g, /^gayrinakdi kredi ve yukumlulukler$/, null, 1e-6), { width: 2.5 }), ln('Derivatives', C.cy, s(g, /^turev finansal araclar$/, null, 1e-6)), ln('Other commitments', C.gy, s(g, /^diger taahhutler$/, null, 1e-6)), ln('Card limits', C.pk, s(g, /^kredi kartlari harcama limiti/, null, 1e-6), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL' }, Mo)); });
  D('b-c-emp', [MT(16)], (el) => { const g = MT(16); LN(el, [ln('Branches in Türkiye', C.am, s(g, /^yurt ici sube sayisi/), { width: 2.5 }), ln('ATMs', C.cy, s(g, /^atm sayisi/)), ln('Staff in Türkiye ÷ 10', C.pu, s(g, /^yurt ici personel/, null, 0.1))], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) }, Mo)); });

  // ---- BRAT ----
  let ratSel = null;
  D('b-r-tbl', [MT(15)], (el) => {
    const g = MT(15), j = store[g]; el.replaceChildren(); const L = j.d.length - 1;
    j.items.forEach((it, i) => {
      const sr = F.S(g, i + ':0'); const p = lastN(sr); if (!p) return;
      const q = near(sr, yago(p.x), 20), w = sr.filter((x) => +x.x > yago(p.x, 5)); const av = d3.mean(w, (x) => x.y), mn = d3.min(w, (x) => x.y), mx = d3.max(w, (x) => x.y);
      const tr = el.insertRow(); tr.style.cursor = 'pointer'; if (ratSel === i) tr.className = 'sel';
      tr.addEventListener('click', () => { ratSel = i; if (window.TTredraw) { window.TTredraw('b-r-ch'); window.TTredraw('b-r-tbl'); } });
      td(tr, it.n); td(tr, N(p.y, 2), 'r yl'); td(tr, q ? N(q.y, 2) : '—', 'r'); td(tr, N(av, 2), 'r'); td(tr, N(mn, 2), 'r mu'); td(tr, N(mx, 2), 'r mu');
      const c = tr.insertCell(); const f = mx > mn ? (p.y - mn) / (mx - mn) * 100 : 50; c.innerHTML = '<div class="hb"><i style="width:' + f.toFixed(0) + '%"></i></div>';
      if (p.d !== j.d[L]) tr.classList.add('mu');
    });
  });
  D('b-r-ch', [MT(15), ...MAIN.slice(1).map((g) => MT(15, g))], (el) => {
    const j = store[MT(15)]; const i = ratSel == null ? 0 : ratSel; const nm = j.items[i].n;
    LN(el, MAIN.map((g, k) => ln(GRP[g], k ? PAL[k] : C.wh, s(MT(15, g), RE('^' + B.fold(nm).replace(/[.*+?()[\]{}|\\/^$]/g, '\\$&') + '$')), { width: k ? 1.5 : 2.5 })), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2), empty: 'Pick a ratio in the table above.' }, Mo));
    const h = el.closest('.pn').querySelector('h2 .s'); if (h && !h.dataset.o) h.dataset.o = '1'; if (h) h.firstChild.textContent = nm + ' ';
  });

  // ---- BGRP ----
  const GL = ['sektor', 'mevduat', 'mevduat-kamu', 'mevduat-yerli-ozel', 'mevduat-yabanci', 'katilim', 'katilim-kamu', 'katilim-yerli-ozel', 'katilim-yabanci', 'kalkinma-ve-yatirim', 'kalkinma-ve-yatirim-kamu', 'kalkinma-ve-yatirim-yerli-ozel', 'kalkinma-ve-yatirim-yabanci', 'kamu', 'yerli-ozel', 'yabanci'];
  D('b-g-tbl', [...GL.map((g) => MT(1, g)), ...GL.map((g) => MT(15, g)), ...GL.map((g) => MT(2, g))], (el) => {
    el.replaceChildren(); const tot = last(MT(1), IT.ast);
    const rows = GL.map((g) => {
      const a = s(MT(1, g), IT.ast), pa = lastN(a); if (!pa) return null; const l = s(MT(1, g), IT.loan), d = s(MT(1, g), IT.dep);
      return { g, a: pa.y, sh: tot ? pa.y / tot.y * 100 : null, lg: yy(l, lastN(l)), dg: yy(d, lastN(d)), npl: (last(MT(15, g), R.npl) || {}).y, car: (last(MT(15, g), R.car) || {}).y, roe: (lastN(roeS(g)) || {}).y, nim: (lastN(perAvg(p12(MT(2, g), PL.nii), a)) || {}).y, ld: (last(MT(15, g), R.ld) || {}).y || null };
    }).filter(Boolean);
    const S0 = rows.find((r) => r.g === 'sektor') || {};
    rows.forEach((r) => {
      const tr = el.insertRow(); const top = ['sektor', 'mevduat', 'katilim', 'kalkinma-ve-yatirim', 'kamu', 'yerli-ozel', 'yabanci'].includes(r.g);
      td(tr, (top ? '' : '  ') + GRP[r.g], r.g === 'sektor' ? 'am' : top ? null : 'mu'); td(tr, TN(r.a), 'r yl'); td(tr, N(r.sh, 1) + '%', 'r');
      const cell = (v, ref, inv, d, suf) => { const c = td(tr, isN(v) ? N(v, d) + suf : '—', 'r'); if (isN(v) && isN(ref) && r.g !== 'sektor') c.style.background = heatBg(inv ? ref - v : v - ref, Math.max(1, Math.abs(ref) * 0.5)); };
      cell(r.lg, S0.lg, false, 0, '%'); cell(r.dg, S0.dg, false, 0, '%'); cell(r.npl, S0.npl, true, 2, '%'); cell(r.car, S0.car, false, 1, '%'); cell(r.roe, S0.roe, false, 1, '%'); cell(r.nim, S0.nim, false, 2, '%'); cell(r.ld, S0.ld, false, 0, '%');
    });
  });
  // group comparison: any monthly table, item and column, every main group
  dash.draw('b-g-cmp', {
    mount(el) {
      const ui = {}; const elm = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
      const bar = elm('div', 'br-c'); ui.t = elm('select'); ui.it = elm('select'); ui.c = elm('select'); ui.m = elm('select');
      [['lv', 'Level'], ['sh', 'Share of sector, %'], ['yy', '% change y/y']].forEach(([k, t]) => ui.m.appendChild(new Option(t, k)));
      bar.append(ui.t, ui.it, ui.c, ui.m); ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '320px'; el.append(bar, ui.ch); el.__ui = ui;
      el.__st = { t: '01', i: 0, c: null, m: 'lv' };
      ui.t.addEventListener('change', () => { el.__st.t = ui.t.value; el.__st.i = 0; el.__st.c = null; ui.cur = null; paintG(el); });
      ui.it.addEventListener('change', () => { el.__st.i = +ui.it.value; paintG(el); });
      ui.c.addEventListener('change', () => { el.__st.c = +ui.c.value; paintG(el); });
      ui.m.addEventListener('change', () => { el.__st.m = ui.m.value; paintG(el); });
      return ui;
    },
    update(el) { if (!el.__ui || hidden(el)) return; if (!el.__ui.t.options.length) { [['01', 'Bilanço'], ['02', 'Kâr-Zarar'], ['03', 'Krediler'], ['04', 'Tüketici Kredileri'], ['05', 'Sektörel Krediler'], ['06', 'KOBİ'], ['08', 'Menkul Kıymetler'], ['09', 'Mevduat (türler)'], ['10', 'Mevduat (vade)'], ['11', 'Likidite'], ['12', 'Sermaye Yeterliliği'], ['13', 'YP Pozisyonu'], ['14', 'Bilanço Dışı'], ['15', 'Rasyolar'], ['16', 'Diğer Bilgiler']].forEach(([k, v]) => el.__ui.t.appendChild(new Option('Table ' + (+k) + ' · ' + v, k))); el.__ui.t.value = el.__st.t; } paintG(el); }
  });
  function paintG(el) {
    const ui = el.__ui, st = el.__st, gs = MAIN.map((g) => 'b:m/t' + st.t + '/' + g);
    msg(ui.ch, 'Loading…');
    Promise.all(gs.map((g) => F.ld(g).catch(() => null))).then(() => {
      const j = store[gs[0]]; if (!j) return msg(ui.ch, 'This table is still being downloaded.');
      if (ui.cur !== st.t) { ui.cur = st.t; ui.it.replaceChildren(); j.items.forEach((it, i) => ui.it.appendChild(new Option(it.n, i))); ui.c.replaceChildren(); j.cols.forEach((c, i) => ui.c.appendChild(new Option(c, i))); }
      if (st.c == null) st.c = j.cols.length - 1; ui.it.value = st.i; ui.c.value = st.c; ui.c.hidden = j.cols.length < 2;
      const nm = j.items[st.i].n, re = RE('^' + B.fold(nm).replace(/[.*+?()[\]{}|\\/^$]/g, '\\$&') + '$'); const u = B.unitOf(j, st.c);
      const base = s(gs[0], re, st.c);
      const ser = MAIN.map((g, k) => { let v = s(gs[k], re, st.c); if (st.m === 'sh') v = shareOf(v, base); else if (st.m === 'yy') v = yoy(v); else if (u[1] !== '%' && u[1] !== 'n') v = v.map((p) => ({ x: p.x, d: p.d, y: p.y * u[0] / 1e9 })); return ln(GRP[g], k ? PAL[k] : C.wh, v, { width: k ? 1.5 : 2.5 }); });
      LN(ui.ch, ser, Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + (st.m === 'lv' ? (u[1] === '%' ? '%' : u[1] === 'n' ? '' : ' bn TL') : '%') }, Mo));
    });
  }

  // ======================================================================= WEEKLY BULLETIN
  const W1 = WT(289), W2 = WT(290), W3 = WT(291), W4 = WT(292), W5 = WT(293), W6 = WT(294), W8 = WT(296), W9 = WT(297);
  const WI = { tot: /^toplam krediler$/, cc: /^tuketici kredileri ve bireysel kredi kartlari$/, con: /^tuketici kredileri$/, crd: /^bireysel kredi kartlari$/, com: /^ticari ve diger krediler$/, sme: /^kobi kredileri/, dep: /^mevduat \(katilim fonu\)$/, hh: /^gercek kisiler$/, firm: /^ticari kuruluslar$/, pub: /^resmi ve diger kuruluslar$/, sec: /^toplam menkul degerler$/ };
  // USD/TRY for a Friday: the CBRT daily rate where we have it (2024 →), else the weekly rate implied by the reserve-requirement tables
  const dailyUsd = () => { const d = dash.data('cb_fx'); const out = []; if (d && d.status === 'ok' && Array.isArray(d.data)) d.data.forEach((r) => { if (isN(r.DK_USD_A_YTL)) out.push({ x: F.PD(r.tarih), y: r.DK_USD_A_YTL }); }); return out.sort((a, b) => a.x - b.x); };
  const wusd = (sr) => { const u = F.usd(), dd = dailyUsd(); return sr.map((p) => { const r = near(dd, +p.x, 3) || near(u, +p.x, 4); return r ? { x: p.x, d: p.d, y: p.y / r.y } : null; }).filter(Boolean); };
  const wlast = (g, re, c, k) => last(g, re, c, k);
  kv('w-k-lon', [W1], () => { const p = wlast(W1, WI.tot); return p && { text: TN(p.y) + ' TL' }; });
  kv('w-k-lon-c', [W1], () => { const sr = s(W1, WI.tot), p = lastN(sr), q = sr[sr.length - 2]; return p && { text: 'loans · ' + TT.dt(p.x) + ' · 1w ' + SG(pct(p.y, q.y), 1) + '% · y/y ' + SG(yyW(sr, p), 0) + '%' }; });
  kv('w-k-tl', [W1], () => { const p = lastN(ann13(s(W1, WI.tot, 'TP'))); return p && { text: SG(p.y, 1) + '%', tone: p.y }; });
  kv('w-k-tl-c', [W1], () => { const c = lastN(ann13(s(W1, WI.cc, 'TP'))), m = lastN(ann13(s(W1, WI.com, 'TP'))); return c && { text: 'TL loans, 13w annualised · retail ' + SG(c.y, 0) + '% · commercial ' + SG(m.y, 0) + '%' }; });
  kv('w-k-fx', [W1, 'zorundth'], () => { const p = lastN(wusd(s(W1, WI.tot, 'YP'))); return p && { text: '$' + N(p.y / 1e3, 1) + ' bn' }; });
  kv('w-k-fx-c', [W1, 'zorundth'], () => { const sr = wusd(s(W1, WI.tot, 'YP')), p = lastN(sr), q = sr[sr.length - 2], a = lastN(ann13(sr)); return p && { text: 'FX loans in $ · 1w ' + SG((p.y - q.y) / 1e3, 2) + ' bn · 13w ann. ' + SG(a && a.y, 0) + '%', tone: p.y - q.y }; });
  kv('w-k-dep', [W4], () => { const p = wlast(W4, WI.dep); return p && { text: TN(p.y) + ' TL' }; });
  kv('w-k-dep-c', [W4], () => { const sr = s(W4, WI.dep), p = lastN(sr), a = lastN(ann13(s(W4, WI.dep, 'TP'))); return p && { text: 'deposits · y/y ' + SG(yyW(sr, p), 0) + '% · TL 13w ann. ' + SG(a && a.y, 0) + '%' }; });
  kv('w-k-fxd', [W4, 'zorundth'], () => { const p = lastN(wusd(s(W4, WI.dep, 'YP'))); return p && { text: '$' + N(p.y / 1e3, 1) + ' bn' }; });
  kv('w-k-fxd-c', [W4, 'zorundth'], () => { const sr = wusd(s(W4, WI.dep, 'YP')), p = lastN(sr), q = sr[sr.length - 2], h = lastN(wusd(s(W4, WI.hh, 'YP'))); return p && { text: 'FX deposits in $ · 1w ' + SG((p.y - q.y) / 1e3, 2) + ' bn · households $' + N(h.y / 1e3, 0) + ' bn', tone: p.y - q.y }; });
  const wnpl = () => B.zip((n, l) => isN(n) && isN(l) ? n / (n + l) * 100 : null, s(W2, /^takipteki alacaklar$/), s(W1, WI.tot));
  kv('w-k-npl', [W1, W2], () => { const p = lastN(wnpl()); return p && { text: N(p.y, 2) + '%' }; });
  kv('w-k-npl-c', [W1, W2], () => { const sr = wnpl(), p = lastN(sr), q = sr[sr.length - 5], n = wlast(W2, /^takipteki alacaklar$/); return p && { text: 'NPL ratio, weekly · 4w ' + SG(q ? p.y - q.y : null, 2) + 'pp · ' + N(n.y / 1e3, 0) + ' bn', tone: q ? p.y - q.y : null, inv: true }; });
  const wk2 = (id, g, re, lbl) => { kv(id, [g], () => { const p = wlast(g, re); return p && { text: N(p.y / 1e3, 0) + ' bn' }; }); kv(id + '-c', [g], () => { const sr = s(g, re), p = lastN(sr), a = lastN(ann13(sr)); return p && { text: lbl + ' · 13w ann. ' + SG(a && a.y, 0) + '% · y/y ' + SG(yyW(sr, p), 0) + '%' }; }); };
  wk2('w-k-con', W1, WI.con, 'consumer loans'); wk2('w-k-crd', W1, WI.crd, 'personal credit cards'); wk2('w-k-com', W1, WI.com, 'commercial and other'); wk2('w-k-sec', W3, WI.sec, 'securities portfolio');
  const nrGd = (k) => s(W8, /^yurtdisi yerlesikler adina saklanan › .* › a\) kamu borclanma senetleri$/, null, k);
  const nrSum = (re, k) => { const g = W8, j = store[g]; if (!j) return []; const idx = j.items.map((it, i) => re.test(B.fold(it.n)) ? i : -1).filter((i) => i >= 0); const m = new Map(); idx.forEach((i) => F.S(g, i + ':' + (j.cols.length - 1), { k }).forEach((p) => { const q = m.get(p.d); if (q) q.y += p.y; else m.set(p.d, { x: p.x, d: p.d, y: p.y }); })); return Array.from(m.values()).sort((a, b) => a.x - b.x); };
  const NRG = /^yurtdisi yerlesikler adina saklanan › [^›]+ › a\) kamu borclanma senetleri$/, NRO = /^yurtdisi yerlesikler adina saklanan › [^›]+ › c\) diger$/, NRE = /^yurtdisi yerlesikler adina saklanan › [^›]+ › b\) eurobondlar$/;
  kv('w-k-nr', [W8, 'zorundth'], () => { const p = lastN(wusd(nrSum(NRG))); return p && { text: '$' + N(p.y / 1e3, 1) + ' bn' }; });
  kv('w-k-nr-c', [W8, 'zorundth'], () => { const sr = wusd(nrSum(NRG)), p = lastN(sr), q = sr[sr.length - 2], r = sr[sr.length - 5]; return p && { text: 'non-residents’ GDDS, market value · 1w ' + SG((p.y - q.y) / 1e3, 2) + ' · 4w ' + SG((p.y - r.y) / 1e3, 2) + ' $bn', tone: p.y - q.y }; });
  kv('w-k-fxp', [W9], () => { const p = wlast(W9, /^yabanci para net genel pozisyonu$/); return p && { text: SG(p.y / 1e3, 0) + ' bn' }; });
  kv('w-k-fxp-c', [W9], () => { const a = wlast(W9, /^bilanco ici yabanci para pozisyonu$/), b = wlast(W9, /^bilanco disi yabanci para pozisyonu$/); return a && { text: 'net FX position · on-BS ' + SG(a.y / 1e3, 0) + ' · off-BS ' + SG(b.y / 1e3, 0) + ' bn TL' }; });
  D('w-story', [W1, W2, W4, W8, 'zorundth'], (el) => {
    const L = []; const sr = s(W1, WI.tot), p = lastN(sr); if (!p) return story(el, []);
    const tl13 = lastN(ann13(s(W1, WI.tot, 'TP'))), cc = lastN(ann13(s(W1, WI.cc, 'TP'))), cm = lastN(ann13(s(W1, WI.com, 'TP'))), fx = wusd(s(W1, WI.tot, 'YP')), fp = lastN(fx), fq = fx[fx.length - 2];
    L.push(['LOANS', 'In the week to ' + TT.dt(p.x) + ' bank loans reached ' + TN(p.y) + ' TL. TL lending is running at ' + SG(tl13.y, 0) + '% annualised over 13 weeks (retail ' + SG(cc.y, 0) + '%, commercial ' + SG(cm.y, 0) + '%); FX loans ' + (fp.y >= fq.y ? 'rose ' : 'fell ') + 'by $' + N(Math.abs(fp.y - fq.y) / 1e3, 2) + ' bn to $' + N(fp.y / 1e3, 1) + ' bn.']);
    const dp = wusd(s(W4, WI.dep, 'YP')), dl = lastN(dp), dq = dp[dp.length - 2], td13 = lastN(ann13(s(W4, WI.dep, 'TP')));
    if (dl) L.push(['DEPOSITS', 'FX deposits ' + (dl.y >= dq.y ? 'rose ' : 'fell ') + '$' + N(Math.abs(dl.y - dq.y) / 1e3, 2) + ' bn to $' + N(dl.y / 1e3, 1) + ' bn; TL deposits are growing ' + SG(td13.y, 0) + '% annualised.']);
    const n = lastN(wnpl()); if (n) L.push(['NPL', 'The weekly NPL ratio is ' + N(n.y, 2) + '%.']);
    const nr = wusd(nrSum(NRG)), np = lastN(nr), nq = nr[nr.length - 2]; if (np) L.push(['FOREIGN', 'Non-residents hold $' + N(np.y / 1e3, 1) + ' bn of government bonds in Turkish custody (market value), ' + SG((np.y - nq.y) / 1e3, 2) + ' bn on the week.']);
    story(el, L);
  });
  asofEl('bw-asof', (ix) => 'Data: BDDK weekly bulletin, ' + firstOf(ix, 'w/p10001/') + ' to ' + lastOf(ix, 'w/') + ' · ' + ix.files.filter((x) => x.p.startsWith('w/')).length + ' of 63 tables × groups stored · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '.');
  const Wf = '2019-01-01';
  D('w-s-tl', [W1], (el) => LN(el, [ln('All TL loans', C.wh, from(ann13(s(W1, WI.tot, 'TP')), Wf), { width: 2.5 }), ln('Consumer and cards', C.cy, from(ann13(s(W1, WI.cc, 'TP')), Wf)), ln('Commercial and other', C.am, from(ann13(s(W1, WI.com, 'TP')), Wf))], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => SG(v, 1) + '%', refs: [{ y: 0, label: '' }] }, Wo)));
  D('w-s-fx', [W1, W4, 'zorundth'], (el) => LN(el, [ln('FX deposits', C.cy, wusd(s(W4, WI.dep, 'YP', 1e-3)), { width: 2.5 }), ln('FX loans', C.am, wusd(s(W1, WI.tot, 'YP', 1e-3)), { width: 2.5 }), ln('Household FX deposits', C.cy, wusd(s(W4, WI.hh, 'YP', 1e-3)), { dash: true })], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 1) + ' bn' }, Wo)));
  D('w-s-dep', [W4], (el) => LN(el, [ln('TL deposits', C.am, s(W4, WI.dep, 'TP', 1e-6), { width: 2.5 }), ln('FX deposits (TL value)', C.cy, s(W4, WI.dep, 'YP', 1e-6), { width: 2.5 })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL' }, Wo)));
  D('w-s-chg', [W1, W3, W4], (el) => {
    const rows = [['TL loans', W1, WI.tot, 'TP'], ['FX loans', W1, WI.tot, 'YP'], ['Consumer', W1, WI.con, null], ['Cards', W1, WI.crd, null], ['Commercial', W1, WI.com, null], ['TL deposits', W4, WI.dep, 'TP'], ['FX deposits', W4, WI.dep, 'YP'], ['Securities', W3, WI.sec, null]];
    const data = rows.map(([l, g, re, c]) => { const sr = s(g, re, c); const p = lastN(sr), q = sr[sr.length - 2]; return p && q ? { l, v: (p.y - q.y) / 1e3 } : null; }).filter(Boolean);
    el.replaceChildren(); const t = document.createElement('div'); t.className = 'rk';
    const mx = d3.max(data, (r) => Math.abs(r.v)) || 1;
    data.forEach((r) => { const row = document.createElement('div'); row.className = 'rk-r'; row.innerHTML = '<span class="rk-l"></span><span class="rk-t"><i></i><u></u></span><span class="rk-v"></span>'; row.children[0].textContent = r.l; const bar = row.querySelector('i'), w = Math.abs(r.v) / mx * 50; bar.style.left = (r.v >= 0 ? 50 : 50 - w) + '%'; bar.style.width = w + '%'; if (r.v < 0) bar.className = 'neg'; row.querySelector('u').style.left = '50%'; row.children[2].textContent = SG(r.v, 1) + ' bn'; t.appendChild(row); });
    el.appendChild(t);
  });
  D('w-l-con', [W1], (el) => LN(el, [ln('Mortgages', C.cy, s(W1, /^tuketici kredileri › a\) konut$/, null, 1e-3)), ln('Car loans', C.yl, s(W1, /^tuketici kredileri › b\) tasit$/, null, 1e-3)), ln('General-purpose', C.am, s(W1, /^tuketici kredileri › c\) ihtiyac$/, null, 1e-3), { width: 2.5 }), ln('Credit cards', C.pk, s(W1, WI.crd, null, 1e-3), { width: 2.5 }), ln('Overdrafts (KMH)', C.gy, s(W1, /^kredili mevduat hesaplari-tuketici/, null, 1e-3), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Wo)));
  D('w-l-com', [W1], (el) => LN(el, [ln('Commercial and other loans', C.am, s(W1, WI.com, null, 1e-3), { width: 2.5 }), ln('SME loans', C.yl, s(W1, WI.sme, null, 1e-3)), ln('Instalment commercial + corporate cards', C.cy, s(W1, /^taksitli tic\. krd\. ve kurumsal kredi kartlari/, null, 1e-3)), ln('FX-indexed', C.gy, s(W1, /^dov\. endeksli krediler/, null, 1e-3), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Wo)));
  D('w-l-grw', [W1], (el) => LN(el, [ln('Mortgages', C.cy, from(ann13(s(W1, /^tuketici kredileri › a\) konut$/, 'TP')), Wf)), ln('General-purpose', C.am, from(ann13(s(W1, /^tuketici kredileri › c\) ihtiyac$/, 'TP')), Wf)), ln('Cards', C.pk, from(ann13(s(W1, WI.crd, 'TP')), Wf)), ln('Commercial', C.yl, from(ann13(s(W1, WI.com, 'TP')), Wf)), ln('SMEs', C.gr, from(ann13(s(W1, WI.sme, 'TP')), Wf), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => SG(v, 1) + '%', refs: [{ y: 0, label: '' }] }, Wo)));
  function weekTable(el, g, p) {
    const j = store[g]; if (!j) return; el.replaceChildren(); const L = j.d.length - 1, k = j.cols.length - 1, iT = B.colOf(g, 'TP'), iY = B.colOf(g, 'YP');
    j.items.forEach((it, i) => {
      const v = j.v[j.I[i + ':' + k]]; if (v[L] == null) return; const sr = F.S(g, i + ':' + k);
      const tr = el.insertRow(); tr.dataset.bopen = p + '|' + it.n; tr.style.cursor = 'pointer';
      const nm = td(tr, (it.f === 'i' ? '  ' : '') + it.n.replace(/^.* › /, ''), it.f === 'b' ? 'am' : it.f === 'i' ? 'mu' : null); nm.title = it.n;
      if (iT >= 0 && iT !== k) { td(tr, BN(j.v[j.I[i + ':' + iT]][L]), 'r'); td(tr, BN(j.v[j.I[i + ':' + iY]][L]), 'r'); } else { td(tr, '', 'r'); td(tr, '', 'r'); }
      td(tr, BN(v[L]), 'r yl'); const c1 = L > 0 ? pct(v[L], v[L - 1]) : null, c4 = L > 3 ? pct(v[L], v[L - 4]) : null; tone(td(tr, isN(c1) ? SG(c1, 1) + '%' : '—', 'r'), c1); tone(td(tr, isN(c4) ? SG(c4, 1) + '%' : '—', 'r'), c4);
      const a = lastN(ann13(sr)); tone(td(tr, a ? SG(a.y, 0) + '%' : '—', 'r'), a && a.y); const y = yyW(sr, lastN(sr)); tone(td(tr, isN(y) ? SG(y, 0) + '%' : '—', 'r'), y);
    });
  }
  D('w-l-tbl', [W1], (el) => weekTable(el, W1, 'w/p10001/t289.json'));
  const wnr = (nre, lre) => B.zip((n, l) => isN(n) && isN(l) && n + l ? n / (n + l) * 100 : null, s(W2, nre), s(W1, lre));
  D('w-n-rat', [W1, W2], (el) => LN(el, [ln('All loans', C.wh, wnpl(), { width: 2.5 }), ln('Consumer loans', C.cy, wnr(/^tuketici kredileri$/, WI.con)), ln('General-purpose', C.am, wnr(/^tuketici kredileri › c\) ihtiyac$/, /^tuketici kredileri › c\) ihtiyac$/), { dash: true }), ln('Credit cards', C.pk, wnr(/^bireysel kredi kartlari$/, WI.crd)), ln('Commercial and other', C.yl, wnr(/^ticari ve diger krediler$/, WI.com)), ln('SMEs', C.gr, wnr(/^kobi kredileri/, WI.sme), { dash: true })], Object.assign({ yFmt: (v) => N(v, 1) + '%', tipFmt: (v) => N(v, 2) + '%' }, Wo)));
  D('w-n-lvl', [W2], (el) => LN(el, [ln('All NPLs', C.wh, s(W2, /^takipteki alacaklar$/, null, 1e-3), { width: 2.5 }), ln('Consumer and cards', C.cy, s(W2, WI.cc, null, 1e-3)), ln('Commercial', C.am, s(W2, WI.com, null, 1e-3)), ln('Specific provisions', C.gy, s(W2, /^takipteki alacaklar ozel karsiligi/, null, 1e-3), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Wo)));
  D('w-d-who', [W4], (el) => LN(el, [ln('Households', C.am, s(W4, WI.hh, null, 1e-6), { width: 2.5 }), ln('Companies', C.cy, s(W4, WI.firm, null, 1e-6), { width: 2.5 }), ln('Public and other', C.rd, s(W4, WI.pub, null, 1e-6))], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL' }, Wo)));
  D('w-d-fx', [W4], (el) => LN(el, [ln('All deposits', C.wh, shareOf(s(W4, WI.dep, 'YP'), s(W4, WI.dep, 'TOPLAM')), { width: 2.5 }), ln('Households', C.am, shareOf(s(W4, WI.hh, 'YP'), s(W4, WI.hh, 'TOPLAM'))), ln('Companies', C.cy, shareOf(s(W4, WI.firm, 'YP'), s(W4, WI.firm, 'TOPLAM')))], Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Wo)));
  D('w-d-dt', [W4], (el) => { const sum = (re) => B.zip((a, b, c) => ((a || 0) + (b || 0) + (c || 0)) / 1e6, s(W4, RE('^gercek kisiler › ' + re)), s(W4, RE('^ticari kuruluslar › ' + re)), s(W4, RE('^resmi ve diger kuruluslar › ' + re))); LN(el, [ln('Time deposits', C.am, sum('b\\) vadeli$'), { width: 2.5 }), ln('Demand deposits', C.cy, sum('a\\) vadesiz$'), { width: 2.5 })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL' }, Wo)); });
  D('w-d-ins', [W4], (el) => LN(el, [ln('Insured deposits, TL tn', C.gr, s(W4, /^sigortaya tabi mevduat/, null, 1e-6), { width: 2.5 }), ln('% of household deposits ÷ 10', C.gy, shareOf(s(W4, /^sigortaya tabi mevduat/), s(W4, WI.hh)).map((p) => ({ x: p.x, d: p.d, y: p.y / 10 })), { dash: true })], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) }, Wo)));
  D('w-c-sec', [W3], (el) => LN(el, [ln('Total', C.wh, s(W3, WI.sec, null, 1e-6), { width: 2.5 }), ln('Amortised cost', C.am, s(W3, /^itfa edilmis maliyeti/, null, 1e-6)), ln('Fair value through OCI', C.cy, s(W3, /^gud farki diger kapsamli/, null, 1e-6)), ln('Fair value through P&L', C.pu, s(W3, /^gercege uygun deger farki k\/z/, null, 1e-6)), ln('Eurobonds', C.gy, s(W3, /^eurobondlar/, null, 1e-6), { dash: true })], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL' }, Wo)));
  D('w-c-nr', [W8, 'zorundth'], (el) => LN(el, [ln('Government bonds (GDDS)', C.am, wusd(nrSum(NRG, 1e-3)), { width: 2.5 }), ln('Other (mainly equities)', C.cy, wusd(nrSum(NRO, 1e-3)), { width: 2.5 }), ln('Eurobonds', C.gy, wusd(nrSum(NRE, 1e-3)), { dash: true })], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn' }, Wo)));
  D('w-c-res', [W8], (el) => LN(el, [ln('Households', C.am, s(W8, /^yurtici yerlesikler adina saklanan › gercek kisiler$/, null, 1e-6), { width: 2.5 }), ln('Other legal persons', C.cy, s(W8, /^yurtici yerlesikler adina saklanan › diger tuzel kisiler$/, null, 1e-6)), ln('Insurers', C.pu, s(W8, /^yurtici yerlesikler adina saklanan › sigorta sirketleri$/, null, 1e-6)), ln('Banks', C.yl, s(W8, /^yurtici yerlesikler adina saklanan › bankalar$/, null, 1e-6)), ln('Other financial', C.gy, s(W8, /^yurtici yerlesikler adina saklanan › diger mali kuruluslar$/, null, 1e-6))], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' tn TL' }, Wo)));
  D('w-c-flow', [W8, 'zorundth'], (el) => { const g = wusd(nrSum(NRG, 1e-3)), o = wusd(nrSum(NRO, 1e-3)); const ch = (sr) => sr.map((p, i) => i ? { x: p.x, d: p.d, y: p.y - sr[i - 1].y } : null).filter(Boolean).slice(-52); const gm = new Map(ch(o).map((p) => [p.d, p.y])); STK(el, ch(g).map((p) => ({ x: p.x, d: p.d, g: p.y, o: gm.get(p.d) })), [K('g', 'Government bonds', C.am), K('o', 'Other (equities)', C.cy)], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => SG(v, 2) + ' $bn', height: 280, signColors: null }, Wo)); });
  D('w-f-pos', [W9], (el) => LN(el, [ln('On balance sheet', C.rd, s(W9, /^bilanco ici yabanci para pozisyonu$/, null, 1e-3), { width: 2.5 }), ln('Off balance sheet', C.gr, s(W9, /^bilanco disi yabanci para pozisyonu$/, null, 1e-3), { width: 2.5 }), ln('Net general position', C.am, s(W9, /^yabanci para net genel pozisyonu$/, null, 1e-3), { width: 2.5 })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => SG(v, 0) + ' bn TL', refs: [{ y: 0, label: '' }] }, Wo)));
  D('w-f-obs', [W6], (el) => LN(el, [ln('Non-cash loans', C.am, s(W6, /^gayrinakdi kredi/, null, 1e-6), { width: 2.5 }), ln('Derivatives', C.cy, s(W6, /^taahhutler › a\) turev|^a\) turev/, null, 1e-6)), ln('Other commitments', C.gy, s(W6, /^taahhutler › b\) diger|^b\) diger/, null, 1e-6))], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' tn TL' }, Wo)));
  const WP = { 10001: 'Sector', 10002: 'Deposit banks', 10003: 'Development & investment', 10004: 'Participation', 10005: 'Public', 10006: 'Foreign', 10007: 'Private domestic' };
  D('w-g-tbl', Object.keys(WP).flatMap((p) => [WT(289, p), WT(290, p), WT(292, p), WT(291, p)]), (el) => {
    el.replaceChildren(); const S0 = {};
    Object.keys(WP).forEach((p) => {
      const l = s(WT(289, p), WI.tot), lp = lastN(l); if (!lp) return; const t13 = lastN(ann13(s(WT(289, p), WI.tot, 'TP'))), d = lastN(s(WT(292, p), WI.dep)), dfx = lastN(s(WT(292, p), WI.dep, 'YP')), n = lastN(s(WT(290, p), /^takipteki alacaklar$/)), sc = lastN(s(WT(291, p), WI.sec));
      const r = { l: lp.y, t: t13 && t13.y, d: d && d.y, f: d && dfx ? dfx.y / d.y * 100 : null, n: n ? n.y / (n.y + lp.y) * 100 : null, sc: sc && sc.y }; if (p === '10001') Object.assign(S0, r);
      const tr = el.insertRow(); td(tr, WP[p], p === '10001' ? 'am' : null); td(tr, TN(r.l), 'r yl');
      const cell = (v, ref, inv, txt) => { const c = td(tr, txt, 'r'); if (isN(v) && isN(ref) && p !== '10001') c.style.background = heatBg(inv ? ref - v : v - ref, Math.max(1, Math.abs(ref) * 0.5)); };
      cell(r.t, S0.t, false, isN(r.t) ? SG(r.t, 0) + '%' : '—'); td(tr, r.d ? TN(r.d) : '—', 'r'); cell(r.f, S0.f, true, isN(r.f) ? N(r.f, 0) + '%' : '—'); cell(r.n, S0.n, true, isN(r.n) ? N(r.n, 2) + '%' : '—'); td(tr, r.sc ? TN(r.sc) : '—', 'r');
    });
  });
  dash.draw('w-g-cmp', {
    mount(el) {
      const ui = {}; const elm = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
      const bar = elm('div', 'br-c'); ui.t = elm('select'); ui.it = elm('select'); ui.c = elm('select'); ui.m = elm('select');
      Object.entries({ 289: 'Krediler', 290: 'Takipteki Alacaklar', 291: 'Menkul Değerler', 292: 'Mevduat', 293: 'Diğer Bilanço Kalemleri', 294: 'Bilanço Dışı', 295: 'Saklama (nominal)', 296: 'Saklama (piyasa değeri)', 297: 'YP Pozisyonu' }).forEach(([k, v]) => ui.t.appendChild(new Option(v, k)));
      [['lv', 'Level, TL bn'], ['sh', 'Share of sector, %'], ['a13', '13-week annualised %'], ['yy', '% change y/y']].forEach(([k, t]) => ui.m.appendChild(new Option(t, k)));
      bar.append(ui.t, ui.it, ui.c, ui.m); ui.ch = elm('div', 'tt-chart'); ui.ch.style.minHeight = '320px'; el.append(bar, ui.ch); el.__ui = ui; el.__st = { t: '289', i: 0, c: null, m: 'a13' }; ui.m.value = 'a13';
      ui.t.addEventListener('change', () => { el.__st.t = ui.t.value; el.__st.i = 0; el.__st.c = null; ui.cur = null; paintW(el); });
      ui.it.addEventListener('change', () => { el.__st.i = +ui.it.value; paintW(el); });
      ui.c.addEventListener('change', () => { el.__st.c = +ui.c.value; paintW(el); });
      ui.m.addEventListener('change', () => { el.__st.m = ui.m.value; paintW(el); });
      return ui;
    },
    update(el) { if (el.__ui && !hidden(el)) paintW(el); }
  });
  function paintW(el) {
    const ui = el.__ui, st = el.__st, ps = Object.keys(WP), gs = ps.map((p) => WT(st.t, p));
    msg(ui.ch, 'Loading…');
    Promise.all(gs.map((g) => F.ld(g).catch(() => null))).then(() => {
      const j = store[gs[0]]; if (!j) return msg(ui.ch, 'This table is still being downloaded.');
      if (ui.cur !== st.t) { ui.cur = st.t; ui.it.replaceChildren(); j.items.forEach((it, i) => ui.it.appendChild(new Option(it.n, i))); ui.c.replaceChildren(); j.cols.forEach((c, i) => ui.c.appendChild(new Option(c, i))); }
      if (st.c == null) st.c = j.cols.length - 1; ui.it.value = st.i; ui.c.value = st.c; ui.c.hidden = j.cols.length < 2;
      const re = RE('^' + B.fold(j.items[st.i].n).replace(/[.*+?()[\]{}|\\/^$]/g, '\\$&') + '$'), base = s(gs[0], re, st.c);
      LN(ui.ch, ps.map((p, k) => { let v = s(gs[k], re, st.c); v = st.m === 'sh' ? shareOf(v, base) : st.m === 'a13' ? from(ann13(v), Wf) : st.m === 'yy' ? yoy(v) : v.map((q) => ({ x: q.x, d: q.d, y: q.y / 1e3 })); return ln(WP[p], k ? PAL[k] : C.wh, v, { width: k ? 1.5 : 2.5 }); }), Object.assign({ height: 320, yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + (st.m === 'lv' ? ' bn TL' : '%') }, Wo));
    });
  }

  // ======================================================================= DAILY BULLETIN
  const DI = { dep: /^mevduat \(katilim fonu\)/, lon: /^krediler/, sec: /^menkul degerler$/, cb: /^t\.c\. merkez bankasina borclar$/, repo: /^repo isl\. saglanan fonlar$/, npl: /^takipteki alacaklar$/ };
  const dKv = (id, g, re, c, unit, lbl, k) => { kv(id, [g], () => { const p = last(g, re, c); return p && { text: unit === '$' ? '$' + N(p.y / 1e3, 1) + ' bn' : TN(p.y) + ' TL' }; }); kv(id + '-c', [g], () => { const sr = s(g, re, c), p = lastN(sr), q = sr[sr.length - 2]; return p && q && { text: lbl + ' · ' + TT.dt(p.x) + ' · 1d ' + SG((p.y - q.y) / 1e3, 1) + ' bn' + (sr.length > 5 ? ' · 5d ' + SG((p.y - sr[sr.length - 6].y) / 1e3, 1) + ' bn' : ''), tone: p.y - q.y }; }); };
  dKv('d-k-dep', DT, DI.dep, null, 'TL', 'deposits'); dKv('d-k-fxd', DU, DI.dep, 'YP', '$', 'FX deposits ($)'); dKv('d-k-lon', DT, DI.lon, null, 'TL', 'loans'); dKv('d-k-sec', DT, DI.sec, null, 'TL', 'securities'); dKv('d-k-cb', DT, DI.cb, null, 'TL', 'borrowing from CBRT'); dKv('d-k-repo', DT, DI.repo, null, 'TL', 'repo funding');
  D('d-story', [DT, DU], (el) => { const p = last(DT, DI.dep), u = s(DU, DI.dep, 'YP'), up = lastN(u), uq = u[0]; if (!p) return story(el, []); story(el, [['DAILY', 'On ' + TT.dt(p.x) + ' deposits stood at ' + TN(p.y) + ' TL; FX deposits were $' + N(up.y / 1e3, 1) + ' bn, ' + SG((up.y - uq.y) / 1e3, 2) + ' bn since ' + TT.dt(uq.x) + '. Loans: ' + TN(last(DT, DI.lon).y) + ' TL.']]); });
  asofEl('bd-asof', (ix) => 'Data: BDDK daily bulletin, collected since ' + firstOf(ix, 'd/') + ' · latest ' + lastOf(ix, 'd/') + ' · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '.');
  const Do = { tipDate: (d) => TT.dt(d), dots: true };
  D('d-c-dep', [DT], (el) => LN(el, [ln('TL', C.am, s(DT, DI.dep, 'TP', 1e-6), { width: 2.5, dots: true }), ln('FX (TL value)', C.cy, s(DT, DI.dep, 'YP', 1e-6), { width: 2.5, dots: true })], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 3) + ' tn TL' }, Do)));
  D('d-c-fx', [DU], (el) => LN(el, [ln('FX deposits', C.cy, s(DU, DI.dep, 'YP', 1e-3), { width: 2.5, dots: true }), ln('Households', C.am, s(DU, /^gercek kisi mevduati$/, 'YP', 1e-3), { dots: true }), ln('Firms and others', C.pu, s(DU, /^resmi, ticari/, 'YP', 1e-3), { dots: true })], Object.assign({ yFmt: (v) => '$' + N(v, 0), tipFmt: (v) => '$' + N(v, 2) + ' bn' }, Do)));
  D('d-c-lon', [DT], (el) => LN(el, [ln('TL', C.am, s(DT, DI.lon, 'TP', 1e-6), { width: 2.5, dots: true }), ln('FX (TL value)', C.cy, s(DT, DI.lon, 'YP', 1e-6), { width: 2.5, dots: true })], Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 3) + ' tn TL' }, Do)));
  D('d-c-fund', [DT], (el) => LN(el, [ln('Borrowing from the CBRT', C.rd, s(DT, DI.cb, null, 1e-3), { width: 2.5, dots: true }), ln('Repo funding', C.or, s(DT, DI.repo, null, 1e-3), { dots: true }), ln('Claims on the CBRT', C.cy, s(DT, /^t\.c\. merkez bankasindan alacaklar$/, null, 1e-3), { dots: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Do)));
  D('d-t-tbl', [DT], (el) => {
    const g = DT, j = store[g]; el.replaceChildren(); const L = j.d.length - 1, n = Math.min(10, j.d.length), k = j.cols.length - 1;
    const th = el.closest('table').tHead.rows[0]; while (th.cells.length > 1) th.deleteCell(1);
    for (let t = L - n + 1; t <= L; t++) { const c = document.createElement('th'); c.className = 'r'; c.textContent = TT.dShort(j.X[t]); th.appendChild(c); }
    const c = document.createElement('th'); c.className = 'r'; c.textContent = 'Δ 1d'; th.appendChild(c);
    j.items.forEach((it, i) => {
      const v = j.v[j.I[i + ':' + k]]; const tr = el.insertRow(); tr.dataset.bopen = 'd/daily_try.json|' + it.n; tr.style.cursor = 'pointer';
      const nm = td(tr, (it.f ? '  '.repeat(it.f.length) : '') + it.n.replace(/^.* › /, ''), it.f ? 'mu' : 'am'); nm.title = it.n;
      for (let t = L - n + 1; t <= L; t++) { const x = td(tr, isN(v[t]) ? N(v[t] / 1e3, 0) : '—', 'r'); if (t > 0 && isN(v[t]) && isN(v[t - 1])) x.style.background = heatBg(v[t] - v[t - 1], Math.max(1, Math.abs(v[t]) * 0.01)); }
      const d1 = isN(v[L]) && isN(v[L - 1]) ? (v[L] - v[L - 1]) / 1e3 : null; tone(td(tr, isN(d1) ? SG(d1, 1) : '—', 'r'), d1);
    });
  });

  // ======================================================================= FINTÜRK
  let city = null; try { city = localStorage.getItem('tt-city'); } catch (e) { /* */ }
  const FG = [FT(1), FT(2)];
  const fv = (g, c) => (fsnap(g, null, c) || { v: {} }).v;
  const fsnap = (g, re, c) => { const j = store[g]; if (!j) return null; const L = j.d.length - 1, k = B.colOf(g, c); const out = {}; j.items.forEach((it, i) => { const v = j.v[j.I[i + ':' + k]][L]; if (isN(v)) out[it.n] = v; }); return { d: j.d[L], x: j.X[L], v: out }; };
  const fprev = (g, c, back) => { const j = store[g]; if (!j) return null; const L = j.d.length - 1 - back, k = B.colOf(g, c); if (L < 0) return null; const out = {}; j.items.forEach((it, i) => { const v = j.v[j.I[i + ':' + k]][L]; if (isN(v)) out[it.n] = v; }); return out; };
  const tot = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
  const pop = () => { const br = fv(FT(6), 'Yurtiçi Şube Sayısı'), pp = fv(FT(6), 'Şubeye Düşen Nüfus'); const o = {}; Object.keys(br).forEach((c) => { o[c] = br[c] * (pp[c] || 0); }); return o; };
  const cityList = () => { const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); return a ? Object.keys(a.v).sort((x, y) => (x === ABR) - (y === ABR) || a.v[y] - a.v[x]) : []; };
  kv('f-k-n', [FT(1)], () => { const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); return a && { text: String(Object.keys(a.v).filter((k) => k !== ABR).length) }; });
  kv('f-k-n-c', [FT(1)], () => { const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); return a && { text: 'provinces · ' + QL(a.x) + ' · loans ' + TN(tot(a.v) / 1e3) + ' TL (incl. branches abroad ' + N((a.v[ABR] || 0) / tot(a.v) * 100, 1) + '%)' }; });
  const ABR = 'YURT DIŞI';
  const top1 = (o) => Object.entries(o).filter(([k]) => k !== ABR).sort((a, b) => b[1] - a[1])[0];
  kv('f-k-lon', [FT(1)], () => { const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); const t = a && top1(a.v); return t && { text: t[0] }; });
  kv('f-k-lon-c', [FT(1)], () => { const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); const t = a && top1(a.v); return t && { text: N(t[1] / tot(a.v) * 100, 1) + '% of loans · ' + BN(t[1] / 1e3) + ' TL' }; });
  kv('f-k-dep', [FT(2)], () => { const a = fsnap(FT(2), null, 'Toplam Mevduat'); const t = a && top1(a.v); return t && { text: t[0] }; });
  kv('f-k-dep-c', [FT(2)], () => { const a = fsnap(FT(2), null, 'Toplam Mevduat'); const t = a && top1(a.v); return t && { text: N(t[1] / tot(a.v) * 100, 1) + '% of deposits · ' + BN(t[1] / 1e3) + ' TL' }; });
  const ldMap = () => { const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'), b = fsnap(FT(2), null, 'Toplam Mevduat'); const o = {}; if (a && b) Object.keys(a.v).forEach((c) => { if (b.v[c]) o[c] = a.v[c] / b.v[c] * 100; }); return o; };
  kv('f-k-ld', [FT(1), FT(2)], () => { const t = top1(ldMap()); return t && { text: t[0] }; });
  kv('f-k-ld-c', [FT(1), FT(2)], () => { const t = top1(ldMap()); const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'), b = fsnap(FT(2), null, 'Toplam Mevduat'); return t && { text: 'loans/deposits ' + N(t[1], 0) + '% · Türkiye ' + N(tot(a.v) / tot(b.v) * 100, 0) + '%' }; });
  const nplMap = () => { const a = fsnap(FT(1), null, 'Takipteki Alacaklar'), b = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); const o = {}; if (a && b) Object.keys(a.v).forEach((c) => { if (b.v[c]) o[c] = a.v[c] / b.v[c] * 100; }); return o; };
  kv('f-k-npl', [FT(1)], () => { const t = top1(nplMap()); return t && { text: t[0] }; });
  kv('f-k-npl-c', [FT(1)], () => { const t = top1(nplMap()); const a = fsnap(FT(1), null, 'Takipteki Alacaklar'), b = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); return t && { text: 'NPL ratio ' + N(t[1], 1) + '% · Türkiye ' + N(tot(a.v) / tot(b.v) * 100, 1) + '%' }; });
  kv('f-k-ist', [FT(1)], () => { const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); return a && a.v['İSTANBUL'] && { text: N(a.v['İSTANBUL'] / tot(a.v) * 100, 1) + '%' }; });
  kv('f-k-ist-c', [FT(1), FT(2)], () => { const b = fsnap(FT(2), null, 'Toplam Mevduat'), a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'); return b && { text: 'İstanbul: loans · deposits ' + N(b.v['İSTANBUL'] / tot(b.v) * 100, 1) + '% · Ankara loans ' + N(a.v['ANKARA'] / tot(a.v) * 100, 1) + '%' }; });
  D('f-story', FG, (el) => {
    const a = fsnap(FT(1), null, 'Toplam Nakdi Krediler'), b = fsnap(FT(2), null, 'Toplam Mevduat'); if (!a || !b) return story(el, []);
    const T = tot(a.v), ld = ldMap(), np = nplMap(); const s3 = Object.entries(a.v).sort((x, y) => y[1] - x[1]).slice(0, 3).reduce((x, y) => x + y[1], 0);
    const lowLd = Object.entries(ld).filter(([k]) => k !== ABR).sort((x, y) => x[1] - y[1])[0], hiN = top1(np);
    story(el, [['PROVINCES', 'In ' + QL(a.x) + ' İstanbul, Ankara and İzmir held ' + N(s3 / T * 100, 0) + '% of all bank loans (booked by branch). Loans exceeded deposits most in ' + top1(ld)[0] + ' (' + N(top1(ld)[1], 0) + '%) and least in ' + lowLd[0] + ' (' + N(lowLd[1], 0) + '%), where local savings fund lending elsewhere. The NPL ratio is highest in ' + hiN[0] + ' (' + N(hiN[1], 1) + '%).']]);
  });
  asofEl('bf-asof', (ix) => 'Data: BDDK FinTürk, ' + firstOf(ix, 'f/') + ' to ' + lastOf(ix, 'f/') + ' (quarter ends) · ' + ix.files.filter((x) => x.p.startsWith('f/')).length + ' tables × groups · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '.');
  const MEAS = [['l', 'Loans (TL bn)', (c, X) => X.l[c] / 1e6], ['d', 'Deposits (TL bn)', (c, X) => X.d[c] / 1e6], ['ld', 'Loans / deposits (%)', (c, X) => X.d[c] ? X.l[c] / X.d[c] * 100 : null], ['n', 'NPL ratio (%)', (c, X) => X.l[c] ? X.n[c] / X.l[c] * 100 : null], ['lg', 'Loan growth y/y (%)', (c, X) => pct(X.l[c], X.l4[c])], ['dg', 'Deposit growth y/y (%)', (c, X) => pct(X.d[c], X.d4[c])], ['lp', 'Loans per head (TL thousand)', (c, X) => X.p[c] ? X.l[c] / X.p[c] : null], ['dp', 'Deposits per head (TL thousand)', (c, X) => X.p[c] ? X.d[c] / X.p[c] : null], ['br', 'Branches', (c, X) => X.b[c]], ['pb', 'People per branch', (c, X) => X.pb[c]]];
  const fX = () => ({ l: fsnap(FT(1), null, 'Toplam Nakdi Krediler').v, d: fsnap(FT(2), null, 'Toplam Mevduat').v, n: fsnap(FT(1), null, 'Takipteki Alacaklar').v, l4: fprev(FT(1), 'Toplam Nakdi Krediler', 4) || {}, d4: fprev(FT(2), 'Toplam Mevduat', 4) || {}, p: pop(), b: fv(FT(6), 'Yurtiçi Şube Sayısı'), pb: fv(FT(6), 'Şubeye Düşen Nüfus') });
  const goCity = (c) => { city = c; try { localStorage.setItem('tt-city', c); } catch (e) { /* */ } if (window.TTshow) window.TTshow('bf', 'FCITY'); };
  dash.draw('f-m-rank', {
    mount(el) { const sel = document.createElement('select'); MEAS.forEach(([k, t]) => sel.appendChild(new Option(t, k))); const bar = document.createElement('div'); bar.className = 'br-c'; bar.appendChild(sel); const box = document.createElement('div'); el.append(bar, box); el.__ui = { sel, box }; sel.addEventListener('change', () => paintRank(el)); return el.__ui; },
    update(el) { if (!el.__ui || hidden(el)) return; opt('f-m-rank', FT(6)); F.need('f-m-rank', el.__ui.box, FG.map((g) => g), () => paintRank(el)); }
  });
  function paintRank(el) {
    const ui = el.__ui, m = MEAS.find((x) => x[0] === ui.sel.value) || MEAS[0]; let X; try { X = fX(); } catch (e) { return msg(ui.box, 'Loading…'); }
    const rows = Object.keys(X.l).filter((c) => c !== ABR).map((c) => ({ c, v: m[2](c, X) })).filter((r) => isN(r.v)).sort((a, b) => b.v - a.v);
    const ref = m[0] === 'ld' ? tot(X.l) / tot(X.d) * 100 : m[0] === 'n' ? tot(X.n) / tot(X.l) * 100 : m[0] === 'lg' ? pct(tot(X.l), tot(X.l4)) : m[0] === 'dg' ? pct(tot(X.d), tot(X.d4)) : m[0] === 'lp' ? tot(X.l) / tot(X.p) : m[0] === 'dp' ? tot(X.d) / tot(X.p) : null;
    const mx = d3.max(rows, (r) => Math.abs(r.v)) || 1, mn = Math.min(0, d3.min(rows, (r) => r.v));
    const t = document.createElement('div'); t.className = 'rk';
    rows.forEach((r, i) => { const row = document.createElement('div'); row.className = 'rk-r'; row.innerHTML = '<span class="rk-l"></span><span class="rk-t"><i></i>' + (isN(ref) ? '<u></u>' : '') + '</span><span class="rk-v"></span>'; row.children[0].textContent = (i + 1) + '. ' + r.c; const z0 = mn < 0 ? -mn / (mx - mn) * 100 : 0; const w = Math.abs(r.v) / (mx - mn) * 100; const bar = row.querySelector('i'); bar.style.left = (r.v >= 0 ? z0 : z0 - w) + '%'; bar.style.width = w + '%'; if (r.v < 0) bar.className = 'neg'; if (isN(ref)) row.querySelector('u').style.left = ((ref - mn) / (mx - mn) * 100) + '%'; row.children[2].textContent = N(r.v, Math.abs(r.v) < 100 ? 1 : 0); row.addEventListener('click', () => goCity(r.c)); t.appendChild(row); });
    ui.box.replaceChildren(t);
    const note = el.parentElement.querySelector('.note'); if (note) note.textContent = 'Dashed line: Türkiye. Click a province to open its history.';
  }
  DO('f-m-tbl', FG, [FT(6)], (el) => {
    const X = fX(); el.replaceChildren(); const TL = tot(X.l), TD = tot(X.d), gL = pct(TL, tot(X.l4)), gD = pct(TD, tot(X.d4));
    Object.keys(X.l).sort((a, b) => X.l[b] - X.l[a]).forEach((c) => {
      const tr = el.insertRow(); tr.style.cursor = 'pointer'; tr.addEventListener('click', () => goCity(c));
      td(tr, c, c === city ? 'am' : null); td(tr, N(X.l[c] / 1e6, 1), 'r yl'); td(tr, N(X.l[c] / TL * 100, 2) + '%', 'r');
      const lg = pct(X.l[c], X.l4[c]); const a = td(tr, isN(lg) ? SG(lg, 0) + '%' : '—', 'r'); a.style.background = heatBg(isN(lg) ? lg - gL : null, 20);
      td(tr, N((X.d[c] || 0) / 1e6, 1), 'r'); td(tr, N((X.d[c] || 0) / TD * 100, 2) + '%', 'r');
      const dg = pct(X.d[c], X.d4[c]); const b = td(tr, isN(dg) ? SG(dg, 0) + '%' : '—', 'r'); b.style.background = heatBg(isN(dg) ? dg - gD : null, 20);
      td(tr, X.d[c] ? N(X.l[c] / X.d[c] * 100, 0) + '%' : '—', 'r'); const n = X.n[c] / X.l[c] * 100; const nc = td(tr, N(n, 1) + '%', 'r'); nc.style.background = heatBg(-(n - tot(X.n) / TL * 100), 3);
      td(tr, isN(X.b[c]) ? N(X.b[c], 0) : '—', 'r mu'); td(tr, X.p[c] ? N(X.l[c] / X.p[c], 0) + 'k' : '—', 'r mu');
    });
  });
  dash.draw('f-c-pick', {
    mount(el) { const sel = document.createElement('select'); const bar = document.createElement('div'); bar.className = 'br-c'; const b = document.createElement('b'); b.textContent = 'PROVINCE'; bar.append(b, sel); el.appendChild(bar); el.__sel = sel; sel.addEventListener('change', () => { city = sel.value; try { localStorage.setItem('tt-city', city); } catch (e) { /* */ } ['f-c-lvl', 'f-c-shr', 'f-c-rat', 'f-c-ret', 'f-c-sec', 'f-c-grp'].forEach((n) => window.TTredraw && window.TTredraw(n)); }); return sel; },
    update(el) { if (hidden(el)) return; F.need('f-c-pick', el.querySelector('.br-c') || el, [FT(1)], () => { const sel = el.__sel; const L = cityList(); if (sel.options.length !== L.length) { sel.replaceChildren(); L.forEach((c) => sel.appendChild(new Option(c, c))); } if (!city || !L.includes(city)) city = L[0]; sel.value = city; }); }
  });
  const cs = (g, c, k) => { const j = store[g]; if (!j || !city) return []; const i = j.items.findIndex((it) => it.n === city); return i < 0 ? [] : F.S(g, i + ':' + B.colOf(g, c), { k }); };
  const trs = (g, c, k) => { const j = store[g]; if (!j) return []; const kk = B.colOf(g, c); return j.d.map((d, t) => ({ x: j.X[t], d, y: j.items.reduce((a, it, i) => a + (j.v[j.I[i + ':' + kk]][t] || 0), 0) * (k || 1) })); };
  D('f-c-lvl', [FT(1), FT(2)], (el) => LN(el, [ln(city + ' · loans', C.am, cs(FT(1), 'Toplam Nakdi Krediler', 1e-6), { width: 2.5 }), ln(city + ' · deposits', C.cy, cs(FT(2), 'Toplam Mevduat', 1e-6), { width: 2.5 }), ln('NPLs', C.rd, cs(FT(1), 'Takipteki Alacaklar', 1e-6), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' bn TL' }, Qo)));
  D('f-c-shr', [FT(1), FT(2)], (el) => LN(el, [ln('Share of Türkiye’s loans', C.am, shareOf(cs(FT(1), 'Toplam Nakdi Krediler'), trs(FT(1), 'Toplam Nakdi Krediler')), { width: 2.5 }), ln('Share of deposits', C.cy, shareOf(cs(FT(2), 'Toplam Mevduat'), trs(FT(2), 'Toplam Mevduat')), { width: 2.5 })], Object.assign({ yFmt: (v) => N(v, v < 10 ? 1 : 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, Qo)));
  D('f-c-rat', [FT(1), FT(2)], (el) => LN(el, [ln(city + ' · loans / deposits', C.am, shareOf(cs(FT(1), 'Toplam Nakdi Krediler'), cs(FT(2), 'Toplam Mevduat')), { width: 2.5 }), ln('Türkiye · loans / deposits', C.am, shareOf(trs(FT(1), 'Toplam Nakdi Krediler'), trs(FT(2), 'Toplam Mevduat')), { dash: true }), ln(city + ' · NPL × 10', C.rd, shareOf(cs(FT(1), 'Takipteki Alacaklar'), cs(FT(1), 'Toplam Nakdi Krediler')).map((p) => ({ x: p.x, d: p.d, y: p.y * 10 })), { width: 2 }), ln('Türkiye · NPL × 10', C.rd, shareOf(trs(FT(1), 'Takipteki Alacaklar'), trs(FT(1), 'Toplam Nakdi Krediler')).map((p) => ({ x: p.x, d: p.d, y: p.y * 10 })), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) }, Qo)));
  D('f-c-ret', [FT(3)], (el) => { const j = store[FT(3)]; LN(el, j.cols.slice(0, 5).map((c, i) => ln(c, PAL[i], cs(FT(3), c, 1e-6), { width: i === 2 ? 1.5 : 2 })), Object.assign({ yFmt: (v) => N(v, 1), tipFmt: (v) => N(v, 2) + ' bn TL' }, Qo)); });
  D('f-c-sec', [FT(4)], (el) => { const j = store[FT(4)]; const cols = j.cols.filter((c) => !/^takipteki|^gayrinakdi/i.test(B.fold(c))); const data = cols.map((c) => { const p = lastN(cs(FT(4), c, 1e-6)); return p ? { l: c, v: p.y } : null; }).filter(Boolean).sort((a, b) => b.v - a.v); el.replaceChildren(); const t = document.createElement('div'); t.className = 'rk'; const mx = d3.max(data, (r) => r.v) || 1; data.forEach((r) => { const row = document.createElement('div'); row.className = 'rk-r'; row.innerHTML = '<span class="rk-l"></span><span class="rk-t"><i></i></span><span class="rk-v"></span>'; row.children[0].textContent = r.l; const b = row.querySelector('i'); b.style.left = '0'; b.style.width = (r.v / mx * 100) + '%'; row.children[2].textContent = N(r.v, 1); t.appendChild(row); }); el.appendChild(t); });
  const FPG = { 'b:f/t1/kamu': ['Public', C.rd], 'b:f/t1/yerli-ozel': ['Private domestic', C.am], 'b:f/t1/yabanci': ['Foreign', C.cy], 'b:f/t1/katilim': ['Participation', C.gr] };
  D('f-c-grp', [FT(1), ...Object.keys(FPG)], (el) => { const T = cs(FT(1), 'Toplam Nakdi Krediler'); LN(el, Object.entries(FPG).map(([g, [l, c]]) => ln(l, c, shareOf(cs(g, 'Toplam Nakdi Krediler'), T), { width: 2 })), Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 1) + '%' }, Qo)); });
  D('f-g-tr', [FT(7)], (el) => { const j = store[FT(7)]; LN(el, j.cols.map((c, i) => ln(c, PAL[i], trs(FT(7), c, 1e-6), { width: 2 })), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL' }, Qo)); });
  D('f-g-tbl', [FT(7)], (el) => { const j = store[FT(7)]; el.replaceChildren(); const cD = j.cols.findIndex((c) => /mevduat/i.test(B.fold(c))), cL = j.cols.findIndex((c) => /kredi/i.test(B.fold(c))); const a = fsnap(FT(7), null, j.cols[Math.max(0, cD)]), b = fsnap(FT(7), null, j.cols[Math.max(0, cL)]); const TA = tot(a.v), TB = tot(b.v); Object.keys(a.v).sort((x, y) => a.v[y] - a.v[x]).forEach((c) => { const tr = el.insertRow(); td(tr, c); td(tr, N(a.v[c] / 1e6, 2) + ' bn', 'r yl'); td(tr, N(a.v[c] / TA * 100, 1) + '%', 'r'); td(tr, N((b.v[c] || 0) / 1e6, 2) + ' bn', 'r'); td(tr, TB ? N((b.v[c] || 0) / TB * 100, 1) + '%' : '—', 'r'); }); });

  // ======================================================================= NON-BANK FINANCE (BDMK)
  const NS = { fk: ['Leasing', C.am], fa: ['Factoring', C.cy], fs: ['Financing', C.pu], vys: ['Asset management', C.gr] };
  const NA = { fk: NT('fk', 1), fa: NT('fa', 1), fs: NT('fs', 1), vys: NT('vys', 14) };
  const NAST = [/^varlik toplami$/, /aktif toplami$/, /^toplam aktif/, /^varliklar toplami/, /^toplam varliklar/];
  const nast = (g) => { for (const re of NAST) { const x = s(g, re); if (x.length) return x; } return []; };
  const nk = (id, sec) => { kv(id, [NA[sec]], () => { const p = lastN(nast(NA[sec])); return p && { text: N(p.y / 1e3, 0) + ' bn TL' }; }); kv(id + '-c', [NA[sec]], () => { const sr = nast(NA[sec]), p = lastN(sr); return p && { text: NS[sec][0].toLowerCase() + ' · ' + ML(p.x) + ' · y/y ' + SG(yy(sr, p), 0) + '%' }; }); };
  nk('n-k-fk', 'fk'); nk('n-k-fa', 'fa'); nk('n-k-fs', 'fs'); nk('n-k-vys', 'vys');
  const NR = { npl: /takipteki alacaklar \(brut\) \/ toplam alacaklar|takipteki alacaklar.*\/ toplam .*alacak/, roe: /donem net kari.*\/ (toplam )?ozkaynaklar ortalamasi/ };
  kv('n-k-npl', [NT('fk', 7), NT('fa', 7), NT('fs', 7)], () => { const v = ['fk', 'fa', 'fs'].map((x) => last(NT(x, 7), NR.npl)); return v[0] && { text: v.map((p) => p ? N(p.y, 1) : '—').join(' · ') + '%' }; });
  kv('n-k-npl-c', [NT('fk', 7)], () => ({ text: 'NPL / receivables: leasing · factoring · financing' }));
  kv('n-k-roe', [NT('fk', 7), NT('fa', 7), NT('fs', 7)], () => { const v = ['fk', 'fa', 'fs'].map((x) => last(NT(x, 7), NR.roe)); return v[0] && { text: v.map((p) => p ? N(p.y, 0) : '—').join(' · ') + '%' }; });
  kv('n-k-roe-c', [NT('fk', 7)], () => { const p = last(NT('fk', 7), NR.roe); return p && { text: 'return on equity (BDDK, year to date) · ' + ML(p.x) }; });
  D('n-story', Object.values(NA), (el) => { const L = []; Object.keys(NS).forEach((k) => { const sr = nast(NA[k]), p = lastN(sr); if (p) L.push([NS[k][0].toUpperCase(), NS[k][0] + ' companies held ' + N(p.y / 1e3, 0) + ' bn TL of assets in ' + ML(p.x) + ' (' + SG(yy(sr, p), 0) + '% y/y).']); }); story(el, L); });
  asofEl('bn-asof', (ix) => 'Data: BDDK BDMK bulletin, ' + firstOf(ix, 'b/') + ' to ' + lastOf(ix, 'b/') + ' · ' + ix.files.filter((x) => x.p.startsWith('b/')).length + ' tables · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '. Before 2013 the bulletin was quarterly.');
  D('n-s-ast', Object.values(NA), (el) => LN(el, Object.keys(NS).map((k) => ln(NS[k][0], NS[k][1], nast(NA[k]).map((p) => ({ x: p.x, d: p.d, y: p.y / 1e3 })), { width: 2.5 })), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 0) + ' bn TL' }, Mo)));
  const REC = { fk: [/^5\.4 kiralama islemleri \(net\)$/, /^kiralama islemleri \(net\)$/, /^finansal kiralama alacaklari/], fa: [/^5\.1 faktoring alacaklari$/, /^faktoring alacaklari$/], fs: [/^5\.3 finansman kredileri$/, /^finansman kredileri$/] };
  const rec = (k, c) => { for (const re of REC[k]) { const x = s(NA[k], re, c); if (x.length) return x; } return []; };
  D('n-s-grw', [NA.fk, NA.fa, NA.fs], (el) => LN(el, ['fk', 'fa', 'fs'].map((k) => ln(NS[k][0], NS[k][1], yoy(rec(k)), { width: 2.5 })), Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => SG(v, 1) + '%', refs: [{ y: 0, label: '' }] }, Mo)));
  D('n-s-tbl', [NT('fk', 7), NT('fa', 7), NT('fs', 7)], (el) => {
    el.replaceChildren(); const js = ['fk', 'fa', 'fs'].map((k) => store[NT(k, 7)]); const names = []; js.forEach((j) => j && j.items.forEach((it) => { if (!names.includes(it.n)) names.push(it.n); }));
    names.forEach((n) => { const tr = el.insertRow(); td(tr, n); ['fk', 'fa', 'fs'].forEach((k) => { const p = last(NT(k, 7), RE('^' + B.fold(n).replace(/[.*+?()[\]{}|\\/^$]/g, '\\$&') + '$')); td(tr, p ? N(p.y, 2) : '—', 'r'); }); });
  });
  const tfx = (g, re) => [ln('TL', C.am, s(g, re, 'TP', 1e-3), { width: 2.5 }), ln('FX', C.cy, s(g, re, 'YP', 1e-3), { width: 2.5 }), ln('Total', C.wh, s(g, re, 'Toplam', 1e-3), { dash: true })];
  D('n-l-rec', [NA.fk], (el) => LN(el, tfx(NA.fk, [/^5\.4 kiralama islemleri \(net\)$/, /^kiralama islemleri \(net\)$/]), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL' }, Mo)));
  D('n-f-rec', [NA.fa], (el) => LN(el, tfx(NA.fa, [/^5\.1 faktoring alacaklari$/, /^faktoring alacaklari$/]), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL' }, Mo)));
  const secPie = (el, g) => { const j = store[g]; const L = j.d.length - 1, k = j.cols.length - 1; const all = j.items.map((it, i) => ({ l: it.n, v: j.v[j.I[i + ':' + k]][L] })); const tr = all.find((r) => /genel toplam/.test(B.fold(r.l))); const data = all.filter((r) => isN(r.v) && r.v > 0 && !/toplam/.test(B.fold(r.l)) && !/^[a-z]\) /.test(B.fold(r.l))); const T = tr && tr.v ? tr.v : d3.sum(data, (r) => r.v); data.sort((a, b) => b.v - a.v); el.replaceChildren(); const t = document.createElement('div'); t.className = 'rk'; const mx = data[0] ? data[0].v : 1; data.slice(0, 20).forEach((r) => { const row = document.createElement('div'); row.className = 'rk-r'; row.innerHTML = '<span class="rk-l"></span><span class="rk-t"><i></i></span><span class="rk-v"></span>'; row.children[0].textContent = r.l; row.children[0].title = r.l; const b = row.querySelector('i'); b.style.left = '0'; b.style.width = (r.v / mx * 100) + '%'; row.children[2].textContent = N(r.v / T * 100, 1) + '%'; t.appendChild(row); }); el.appendChild(t); };
  D('n-l-sec', [NT('fk', 3)], (el) => secPie(el, NT('fk', 3)));
  D('n-f-sec', [NT('fa', 4)], (el) => secPie(el, NT('fa', 4)));
  D('n-n-rec', [NA.fs], (el) => LN(el, [ln('Financing loans', C.wh, s(NA.fs, [/^5\.3 finansman kredileri$/, /^finansman kredileri$/], null, 1e-3), { width: 2.5 }), ln('Consumer', C.am, s(NA.fs, [/^5\.3\.1 tuketici kredileri$/, /tuketici kredileri$/], null, 1e-3)), ln('Credit cards', C.pk, s(NA.fs, [/^5\.3\.2 kredi kartlari$/, /kredi kartlari$/], null, 1e-3)), ln('Instalment commercial', C.cy, s(NA.fs, [/^5\.3\.3 taksitli ticari krediler$/, /taksitli ticari krediler$/], null, 1e-3))], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL' }, Mo)));
  D('n-n-npl', [NT('fs', 7), NT('fk', 7), NT('fa', 7)], (el) => LN(el, ['fk', 'fa', 'fs'].map((k) => ln(NS[k][0], NS[k][1], s(NT(k, 7), NR.npl), { width: 2.5 })), Object.assign({ yFmt: (v) => N(v, 0) + '%', tipFmt: (v) => N(v, 2) + '%' }, Mo)));
  D('n-v-bs', [NA.vys], (el) => LN(el, [ln('Total assets', C.wh, s(NA.vys, /aktif toplami$/, null, 1e-3), { width: 2.5 }), ln('Loans bought (net)', C.am, s(NA.vys, /^vi\. krediler \(net\)$/, null, 1e-3), { width: 2.5 }), ln('Non-performing loans held', C.rd, s(NA.vys, /^6\.2 takipteki krediler$/, null, 1e-3)), ln('Equity', C.gr, s(NA.vys, /ozkaynaklar$/, null, 1e-3), { dash: true })], Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 1) + ' bn TL' }, Qo)));
  D('n-v-pl', [NT('vys', 15)], (el) => { const j = store[NT('vys', 15)]; const pick = j.items.filter((it) => /net donem kari|faaliyet gelirleri toplami|net faiz geliri|deger dusus karsiligi|diger faaliyet giderleri/.test(B.fold(it.n))).slice(0, 5); LN(el, pick.map((it, i) => ln(it.n.slice(0, 40), PAL[i], s(NT('vys', 15), RE('^' + B.fold(it.n).replace(/[.*+?()[\]{}|\\/^$]/g, '\\$&') + '$'), null, 1e-3), { width: 2, step: true })), Object.assign({ yFmt: (v) => N(v, 0), tipFmt: (v) => N(v, 2) + ' bn TL' }, Qo)); });

  // ======================================================================= CREDIT CARDS
  let CARDS = null, cardsP = null, cardSel = null;
  function loadCards() {
    if (CARDS) return Promise.resolve(CARDS);
    if (!cardsP) cardsP = B.idx().then((ix) => Promise.all((ix.cards || []).map((p) => fetch('bddk/' + p + '?v=' + B.BV).then((r) => r.ok ? r.json() : null).catch(() => null)))).then((all) => {
      const rows = [];
      all.filter(Boolean).forEach((b) => Object.entries(b.cards).forEach(([card, lines]) => {
        const txt = lines.map((l) => l.join(' | ')).join('\n');
        const num = (re) => { for (const [sec, l] of lines) { if (!re.test(sec)) continue; const m = l.match(/:\s*%?\s*(\d[\d.]*(?:,\d+)?)\s*(TL)?\s*$/); if (m) { const v = parseFloat(m[1].replace(/\./g, '').replace(',', '.')); if (isFinite(v)) return v; } } return null; };
        rows.push({ bank: b.bank, period: b.period, card, fee: num(/^yıllık ücret/i), shop: num(/^akdi faiz oranı \(alışveriş\)/i), cash: num(/^akdi faiz oranı \(nakit/i), late: num(/^gecikme faiz oranı/i), lines: lines.filter((l) => l[0] !== 'İşlem Türü') });
      }));
      CARDS = rows; return rows;
    });
    return cardsP;
  }
  const cardsDraw = (name, fn) => dash.draw(name, (el) => { if (hidden(el)) return; if (CARDS) { try { fn(el, CARDS); } catch (e) { console.error(name, e); } return; } msg(el, 'Loading…'); loadCards().then(() => { if (window.TTredraw) window.TTredraw(name); }).catch((e) => msg(el, 'Could not load card data (' + e.message + ').')); });
  const med = (a) => d3.median(a.filter(isN));
  const cardKv = (id, f) => cardsDraw(id, (el, R) => { const r = f(R); el.textContent = r || '—'; });
  cardKv('k-k-nb', (R) => String(new Set(R.map((r) => r.bank)).size)); cardKv('k-k-nb-c', (R) => R.length ? 'banks reporting · ' + R[0].period : 'still being downloaded');
  cardKv('k-k-nc', (R) => String(R.length)); cardKv('k-k-nc-c', () => 'cards with published terms');
  cardKv('k-k-fee', (R) => { const m = med(R.map((r) => r.fee).filter((v) => v > 0)); return isN(m) ? N(m, 0) + ' TL' : null; }); cardKv('k-k-fee-c', (R) => { const f = R.map((r) => r.fee).filter((v) => v > 0); return f.length ? 'annual fee, cards that charge one · max ' + N(d3.max(f), 0) + ' TL' : ''; });
  cardKv('k-k-free', (R) => String(R.filter((r) => !r.fee).length)); cardKv('k-k-free-c', (R) => 'cards with no annual fee listed · ' + N(R.filter((r) => !r.fee).length / Math.max(1, R.length) * 100, 0) + '%');
  cardKv('k-k-rate', (R) => { const m = med(R.map((r) => r.shop)); return isN(m) ? N(m, 2) + '%' : null; }); cardKv('k-k-rate-c', () => 'median monthly contractual rate (purchases)');
  cardKv('k-k-late', (R) => { const m = med(R.map((r) => r.late)); return isN(m) ? N(m, 2) + '%' : null; }); cardKv('k-k-late-c', () => 'median monthly late-payment rate');
  cardsDraw('k-story', (el, R) => { if (!R.length) return story(el, [['CARDS', 'Card terms are still being downloaded.']]); const f = R.map((r) => r.fee).filter((v) => v > 0); story(el, [['CARDS', R.length + ' cards from ' + new Set(R.map((r) => r.bank)).size + ' banks (' + R[0].period + '). Annual fees range up to ' + N(d3.max(f), 0) + ' TL with a median of ' + N(med(f), 0) + ' TL for cards that charge one; ' + R.filter((r) => r.fee === 0).length + ' cards are free. Interest rates sit at the CBRT caps (median ' + N(med(R.map((r) => r.shop)), 2) + '% a month).']]); });
  asofEl('bk-asof', (ix) => 'Data: BDDK credit card information service · ' + (ix.cards || []).length + ' banks stored · checked ' + ix.asof.replace('T', ' ').replace('Z', ' UTC') + '.');
  dash.draw('k-c-tbl', {
    mount(el) { const ui = {}; const bar = document.createElement('div'); bar.className = 'br-c'; ui.q = document.createElement('input'); ui.q.type = 'search'; ui.q.placeholder = 'filter: bank or card name'; ui.q.className = 'srch'; bar.appendChild(ui.q); const tw = document.createElement('div'); tw.className = 'tw br-t'; tw.style.maxHeight = '520px'; const t = document.createElement('table'); t.className = 'tb'; const h = t.createTHead().insertRow(); ui.sort = 'bank'; ui.dir = 1; [['bank', 'Bank'], ['card', 'Card'], ['fee', 'Annual fee'], ['shop', 'Purchase rate'], ['cash', 'Cash rate'], ['late', 'Late rate']].forEach(([k, l], i) => { const c = document.createElement('th'); c.textContent = l; if (i > 1) c.className = 'r'; c.style.cursor = 'pointer'; c.addEventListener('click', () => { ui.dir = ui.sort === k ? -ui.dir : 1; ui.sort = k; paintCards(el); }); h.appendChild(c); }); ui.tb = t.createTBody(); tw.appendChild(t); el.append(bar, tw); el.__ui = ui; ui.q.addEventListener('input', () => paintCards(el)); return ui; },
    update(el) { if (!el.__ui || hidden(el)) return; if (CARDS) return paintCards(el); msg(el.__ui.tb, 'Loading…'); loadCards().then(() => paintCards(el)); }
  });
  function paintCards(el) {
    const ui = el.__ui, q = B.fold(ui.q.value || ''); ui.tb.replaceChildren();
    const rows = CARDS.filter((r) => !q || B.fold(r.bank + ' ' + r.card).includes(q)).sort((a, b) => { const x = a[ui.sort], y = b[ui.sort]; return (typeof x === 'string' ? x.localeCompare(y, 'tr') : (isN(x) ? x : -1) - (isN(y) ? y : -1)) * ui.dir; });
    if (!rows.length) { const td0 = ui.tb.insertRow().insertCell(); td0.colSpan = 6; td0.className = 'mu'; td0.textContent = CARDS.length ? 'No card matches.' : 'Card terms are still being downloaded.'; return; }
    rows.forEach((r) => { const tr = ui.tb.insertRow(); tr.style.cursor = 'pointer'; if (r === cardSel) tr.className = 'sel'; tr.addEventListener('click', () => { cardSel = r; paintCards(el); if (window.TTredraw) window.TTredraw('k-c-one'); }); td(tr, r.bank.replace(/ (A\.Ş\.|T\.A\.O\.|A\.Ş)$/, ''), 'mu'); td(tr, r.card); td(tr, isN(r.fee) ? N(r.fee, 0) + ' TL' : '—', 'r yl'); td(tr, isN(r.shop) ? N(r.shop, 2) + '%' : '—', 'r'); td(tr, isN(r.cash) ? N(r.cash, 2) + '%' : '—', 'r'); td(tr, isN(r.late) ? N(r.late, 2) + '%' : '—', 'r'); });
  }
  cardsDraw('k-c-fee', (el, R) => {
    const by = d3.groups(R.filter((r) => isN(r.fee)), (r) => r.bank).map(([b, rs]) => ({ b: b.replace(/ (A\.Ş\.|T\.A\.O\.)$/, ''), m: d3.median(rs, (r) => r.fee), lo: d3.min(rs, (r) => r.fee), hi: d3.max(rs, (r) => r.fee), n: rs.length })).sort((a, b) => b.m - a.m);
    el.replaceChildren(); if (!by.length) return msg(el, 'Card terms are still being downloaded.'); const t = document.createElement('div'); t.className = 'rk'; const mx = d3.max(by, (r) => r.hi) || 1;
    by.forEach((r) => { const row = document.createElement('div'); row.className = 'rk-r'; row.innerHTML = '<span class="rk-l"></span><span class="rk-t"><i style="opacity:.35"></i><i></i></span><span class="rk-v"></span>'; row.children[0].textContent = r.b + ' (' + r.n + ')'; const [a, b] = row.querySelectorAll('i'); a.style.left = (r.lo / mx * 100) + '%'; a.style.width = Math.max(0.5, (r.hi - r.lo) / mx * 100) + '%'; b.style.left = (r.m / mx * 100) + '%'; b.style.width = '3px'; row.children[2].textContent = N(r.m, 0) + ' TL'; t.appendChild(row); });
    el.appendChild(t);
  });
  cardsDraw('k-c-one', (el) => { el.replaceChildren(); if (!cardSel) { const p = document.createElement('p'); p.className = 'mu'; p.textContent = 'Click a card in the table above.'; el.appendChild(p); return; } const h = document.createElement('div'); h.className = 'am'; h.textContent = cardSel.bank + ' · ' + cardSel.card + ' · ' + cardSel.period; el.appendChild(h); const t = document.createElement('table'); t.className = 'tb'; const tb = t.createTBody(); let prev = ''; cardSel.lines.forEach(([sec, l]) => { const tr = tb.insertRow(); td(tr, sec === prev ? '' : sec, 'am'); td(tr, l); prev = sec; }); const tw = document.createElement('div'); tw.className = 'tw'; tw.appendChild(t); el.appendChild(tw); });
})();
