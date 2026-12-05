// Inside the main terminal (iframe) the main page already provides the header and the TCMB / BDDK / TBB switch.
try { if (window.self !== window.top) document.documentElement.classList.add('embed'); } catch (e) { document.documentElement.classList.add('embed'); }
// Navigation. Three layers: section (HOME · TCMB-EVDS · BDDK) → page tab → function bar.
// Deep links #page/FUNCTION; keys: 0/H home, E/B sections, 1–9 pages of the current section, [ ] functions, / command line.
(function () {
  const SECTIONS = { home: ['home'], evds: ['tcmb', 'macro', 'ext', 'fin', 'real', 'fxm', 'svy'], bddk: ['bm', 'bw', 'bd', 'bf', 'bn', 'bk'], tbb: ['ta', 'tl', 'tr', 'tx'], tuik: ['ue', 'ua', 'ul', 'ut', 'ui', 'uk', 'ub'] };
  const PAGES = [].concat(...Object.values(SECTIONS));
  const secOf = (p) => Object.keys(SECTIONS).find((s) => SECTIONS[s].includes(p)) || 'home';
  const ALIAS = { TCMB: ['tcmb', 'CBLQ'], CBRT: ['tcmb', 'CBLQ'], LIQ: ['tcmb', 'CBLQ'], LIKIT: ['tcmb', 'CBLQ'], ABS: ['tcmb', 'CBBS'], RES: ['tcmb', 'CBRS'], NIR: ['tcmb', 'CBRS'], SWAP: ['tcmb', 'CBRS'],
    MACRO: ['macro', 'GDP'], ECO: ['macro', 'GDP'], GDP: ['macro', 'GDP'], GROWTH: ['macro', 'GDP'], BUYUME: ['macro', 'GDP'], JOBS: ['macro', 'LAB'], ISTIHDAM: ['macro', 'LAB'], UNEMP: ['macro', 'LAB'], BUDGET: ['macro', 'FIS'], BUTCE: ['macro', 'FIS'], GRW: ['macro', 'GDP'], ICBORC: ['macro', 'DEBT'], OZEL: ['macro', 'PRV'], CLI2: ['macro', 'CLI'], ONCU: ['macro', 'CLI'], MALIYE: ['macro', 'FIS'],
    BOP: ['ext', 'BOP'], CA: ['ext', 'BOP'], CARI: ['ext', 'BOP'], ODEMELER: ['ext', 'BOP'], FINANCE: ['ext', 'BOP'], FINANSMAN: ['ext', 'BOP'], TRADE: ['ext', 'TRD'], TICARET: ['ext', 'TRD'], TURIZM: ['ext', 'TOU'], TOURISM: ['ext', 'TOU'], TOUR: ['ext', 'TOU'], YDY: ['ext', 'FDI'], DY: ['ext', 'FDI'], CAB: ['ext', 'BOP'], FIN: ['ext', 'BOP'], PRT: ['ext', 'IIP'], PORTFOLIO: ['ext', 'IIP'], PORTFOY: ['ext', 'IIP'], EUROBOND: ['ext', 'BOP'], RESERVES: ['ext', 'RES'], REZERV: ['ext', 'RES'], EXTDEBT: ['ext', 'EXD'], DISBORC: ['ext', 'EXD'], UYP: ['ext', 'IIP'],
    MONEY: ['fin', 'MNY'], PARA: ['fin', 'MNY'], M2: ['fin', 'MNY'], M3: ['fin', 'MNY'], KKM: ['fin', 'MNY'], DEPOSIT: ['fin', 'MNY'], WEEKLY: ['fin', 'WKLY'], HAFTALIK: ['fin', 'WKLY'], CREDIT: ['fin', 'WKLY'], LOANS: ['fin', 'WKLY'], DOLAR: ['fin', 'WKLY'], MENKUL: ['fin', 'SEC'], BONDS: ['fin', 'SEC'], DIBS: ['fin', 'SEC'], HOTMONEY: ['fin', 'SEC'], NBF: ['fin', 'NBFI'], SIGORTA: ['fin', 'NBFI'], RATES: ['fin', 'RATE'], FAIZ: ['fin', 'RATE'], INT: ['fin', 'RATE'], RR: ['fin', 'RRQ'], ZK: ['fin', 'RRQ'], FA: ['fin', 'FINA'], FINHES: ['fin', 'FINA'], CARDS: ['fin', 'CARD'], FIN4: ['fin', 'MNY'],
    REAL: ['real', 'ACT'], REEL: ['real', 'ACT'], IP: ['real', 'ACT'], SANAYI: ['real', 'ACT'], URETIM: ['real', 'ACT'], ELEKTRIK: ['real', 'ACT'], POWER: ['real', 'ACT'], OTO: ['real', 'ACT'], AUTO: ['real', 'ACT'], CAPU: ['real', 'KKO'], KAPASITE: ['real', 'KKO'], HOUSING: ['real', 'HOUS'], KONUT: ['real', 'HOUS'], INSAAT: ['real', 'HOUS'], RUHSAT: ['real', 'HOUS'], SEKTOR: ['real', 'BS25'], FIRMS: ['real', 'BS25'], FXPOS: ['real', 'FXP'], VERIMLILIK: ['real', 'PRDV'], PROD: ['real', 'PRDV'],
    ANALITIK: ['tcmb', 'ANB'], AB: ['tcmb', 'ANB'], MARKET: ['tcmb', 'MKT'], PIYASA: ['tcmb', 'MKT'], TLREF: ['tcmb', 'MKT'], BIST: ['tcmb', 'MKT'], REPO: ['tcmb', 'MKT'], VAZIYET: ['tcmb', 'WVZ'], ALTIN: ['tcmb', 'WVZ'], GOLD: ['tcmb', 'WVZ'], MBBS: ['tcmb', 'MBS'], BILANCOTCMB: ['tcmb', 'MBS'],
    FX: ['fxm', 'KUR'], KUR: ['fxm', 'KUR'], KURLAR: ['fxm', 'KUR'], DOVIZ: ['fxm', 'KUR'], USD: ['fxm', 'KUR'], USDTRY: ['fxm', 'KUR'], EUR: ['fxm', 'KUR'], CONVERT: ['fxm', 'KUR'], CEVIR: ['fxm', 'KUR'], REER: ['fxm', 'REER'], REK: ['fxm', 'REER'], GOLDS: ['fxm', 'GOLD'], ALTINLAR: ['fxm', 'GOLD'], MADEN: ['fxm', 'GOLD'], GUMUS: ['fxm', 'GOLD'], SILVER: ['fxm', 'GOLD'], BRENT: ['fxm', 'OIL'], PETROL: ['fxm', 'OIL'], OIL: ['fxm', 'OIL'],
    ANKET: ['svy', 'PKA'], SURVEY: ['svy', 'PKA'], BEKLENTI: ['svy', 'PKA'], EXPECT: ['svy', 'PKA'], PKA: ['svy', 'PKA'], ENFBEK: ['svy', 'ENF'], HANEHALKI: ['svy', 'ENF'], RKGE: ['svy', 'RKG'], IYA: ['svy', 'RKG'], GUVEN: ['svy', 'GUV'], CONF: ['svy', 'GUV'], CONFIDENCE: ['svy', 'GUV'], BKEA: ['svy', 'BKEA'], LENDING: ['svy', 'BKEA'],
    CARRY: ['tcmb', 'CBRS'], CARRYTRADE: ['tcmb', 'CBRS'], TASIMA: ['tcmb', 'CBRS'],
    HOME: ['home'], ANA: ['home'], ANASAYFA: ['home'], MAIN: ['home'], EVDS: ['tcmb', 'CBLQ'],
    BDDK: ['bm', 'BSUM'], BANKA: ['bm', 'BSUM'], BANK: ['bm', 'BSUM'], BANKS: ['bm', 'BSUM'], AYLIK: ['bm', 'BSUM'], BILANCO: ['bm', 'BBAL'], KARZARAR: ['bm', 'BPNL'], KAR: ['bm', 'BPNL'], PROFIT: ['bm', 'BPNL'], KREDI: ['bm', 'BLON'], NPL: ['bm', 'BLON'], MEVDUAT: ['bm', 'BDEP'], SERMAYE: ['bm', 'BCAP'], CAR: ['bm', 'BCAP'], RASYO: ['bm', 'BRAT'], GRUP: ['bm', 'BGRP'],
    HAFTA: ['bw', 'WSUM'], BWEEK: ['bw', 'WSUM'], GUNLUK: ['bd', 'DSUM'], DAILY: ['bd', 'DSUM'], FINTURK: ['bf', 'FMAP'], IL: ['bf', 'FMAP'], ILLER: ['bf', 'FMAP'], PROVINCE: ['bf', 'FMAP'], BDMK: ['bn', 'NSUM'], LEASING: ['bn', 'NLEA'], KIRALAMA: ['bn', 'NLEA'], FAKTORING: ['bn', 'NFAC'], FACTORING: ['bn', 'NFAC'], VYS: ['bn', 'NVYS'], KART: ['bk', 'KCRD'], KREDIKARTI: ['bk', 'KCRD'],
    TBB: ['ta', 'TRNK'], BANKALAR: ['ta', 'TRNK'], SIRALAMA: ['ta', 'TRNK'], RANK: ['ta', 'TRNK'], MALI: ['ta', 'TBNK'], BANKADETAY: ['ta', 'TBNK'], KARSILASTIR: ['ta', 'TCMP'], COMPARE: ['ta', 'TCMP'], BOLGE: ['tl', 'LMAP'], BOLGELER: ['tl', 'LMAP'], RISK: ['tr', 'RSUM'], RISKMERKEZI: ['tr', 'RSUM'], CEK: ['tr', 'RCHK'], SENET: ['tr', 'RCHK'], TUIK: ['ue', 'CPI'], TUFE: ['ue', 'CPI'], CPI: ['ue', 'CPI'], ENFLASYON: ['ue', 'CPI'], INFLATION: ['ue', 'CPI'], UFE: ['ue', 'PPI'], PPI: ['ue', 'PPI'], SANAYIURETIM: ['ua', 'IPI'], IPI: ['ua', 'IPI'], CIRO: ['ua', 'TRN'], TURNOVER: ['ua', 'TRN'], ISGUCU: ['ul', 'LFS'], LFS: ['ul', 'LFS'], ISSIZLIK: ['ul', 'LFS'], DISTICARET: ['ut', 'XTR'], HADLER: ['ut', 'TOT'], ILLERTUIK: ['ui', 'REG'], BOLGESEL: ['ui', 'REG'], NUFUS: ['ui', 'POP'], HMB: ['uk', 'BUD'], HAZINE: ['uk', 'BUD'], KAMU: ['uk', 'BUD'], VERGI: ['uk', 'TAX'], TAX: ['uk', 'TAX'], BORC: ['uk', 'DBT'], DISBORCHMB: ['uk', 'XDB'], TUIKVERI: ['ub', 'UDAT'], VERITARAYICI: ['ub', 'UDAT'], SDMX: ['ub', 'UDAT'], HESAPLA: ['tx', 'XCAL'], CALC: ['tx', 'XCAL'], FORMULA: ['tx', 'XCAL'] };
  let cur = 'home';
  const fnOf = {}; const lastOf = {};
  try { Object.assign(fnOf, JSON.parse(localStorage.getItem('tlft-fns2') || '{}')); Object.assign(lastOf, JSON.parse(localStorage.getItem('tlft-secs') || '{}')); } catch (e) { /* storage blocked */ }
  const fnsIn = (page) => Array.from(document.querySelectorAll('#' + page + ' > .fnbar button[data-fn]')).map((b) => b.dataset.fn);
  const save = () => { try { localStorage.setItem('tlft-fns2', JSON.stringify(fnOf)); localStorage.setItem('tlft-secs', JSON.stringify(lastOf)); localStorage.setItem('tlft-page', cur); } catch (e) { /* ignore */ } };
  function render(root) {
    if (root && TT.motion()) root.querySelectorAll('.pn').forEach((p, i) => { if (p.offsetParent === null) return; p.classList.remove('enter'); void p.offsetWidth; p.style.animationDelay = (i * 50) + 'ms'; p.classList.add('enter'); });
    TT.anim = true; if (window.TTrun) window.TTrun(); TT.anim = false;
  }
  function show(page, fn) {
    if (!PAGES.includes(page) || !document.getElementById(page)) page = 'home';
    cur = page; const sec = secOf(page); lastOf[sec] = page;
    const fns = fnsIn(page);
    if (fn && fns.includes(fn)) fnOf[page] = fn; if (fns.length && !fns.includes(fnOf[page])) fnOf[page] = fns[0];
    document.querySelectorAll('section.page').forEach((s) => { s.hidden = s.id !== page; });
    document.querySelectorAll('.secbar button[data-sec]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.sec === sec)));
    document.querySelectorAll('.tabs button[data-tab]').forEach((b) => { b.hidden = secOf(b.dataset.tab) !== sec; b.setAttribute('aria-selected', String(b.dataset.tab === page)); });
    const tabs = document.querySelector('.tabs'); if (tabs) tabs.hidden = sec === 'home';
    const el = document.getElementById(page);
    el.querySelectorAll(':scope > .fsub').forEach((s) => { s.hidden = s.dataset.fn !== fnOf[page]; });
    el.querySelectorAll(':scope > .fnbar button[data-fn]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.fn === fnOf[page])));
    document.documentElement.dataset.sec = sec;
    try { history.replaceState(null, '', '#' + page + (fns.length ? '/' + fnOf[page] : '')); } catch (e) { /* file:// */ }
    side(sec, page); save(); render(el); window.scrollTo(0, 0);
  }
  // side menu: one tree per section (page headers, each with its functions); replaces the page tabs and function bars
  const lbl = (b) => [...b.childNodes].filter((n) => !(n.classList && n.classList.contains('k'))).map((n) => n.textContent).join('').trim();
  function side(sec, page) {
    const bt = document.querySelector('.bt'); if (!bt) return;
    let sd = bt.querySelector(':scope > .mk-side');
    if (sec === 'home') { bt.classList.remove('side'); if (sd) sd.hidden = true; return; }
    if (!sd) { sd = document.createElement('nav'); sd.className = 'mk-side'; sd.setAttribute('aria-label', 'Pages and functions'); const first = bt.querySelector(':scope > section.page'); bt.insertBefore(sd, first);
      sd.addEventListener('click', (e) => { const li = e.target.closest('li[data-p]'); if (li) return show(li.dataset.p, li.dataset.f); const h = e.target.closest('h3[data-p]'); if (h) show(h.dataset.p); }); }
    sd.hidden = false; bt.classList.add('side'); sd.replaceChildren();
    SECTIONS[sec].forEach((p) => {
      const tb = document.querySelector('.tabs button[data-tab="' + p + '"]'); if (!tb || !document.getElementById(p)) return;
      const h = document.createElement('h3'); h.dataset.p = p; h.textContent = lbl(tb); h.setAttribute('aria-current', String(p === page)); sd.appendChild(h);
      if (p !== page) return;
      const ul = document.createElement('ul');
      document.querySelectorAll('#' + p + ' > .fnbar button[data-fn]').forEach((b) => { const li = document.createElement('li'); li.dataset.p = p; li.dataset.f = b.dataset.fn;
        const k = document.createElement('b'); k.textContent = b.dataset.fn; const t = document.createElement('span'); t.textContent = b.title || lbl(b).replace(b.dataset.fn, '').trim();
        li.append(k, t); li.setAttribute('aria-current', String(b.dataset.fn === fnOf[p])); ul.appendChild(li); });
      if (ul.childElementCount) sd.appendChild(ul);
    });
  }
  const showSec = (sec) => show(sec === 'home' ? 'home' : (lastOf[sec] && SECTIONS[sec].includes(lastOf[sec]) ? lastOf[sec] : SECTIONS[sec][0]));
  const setFn = (fn) => { show(cur, fn); return true; };
  function step(d) { const f = fnsIn(cur); if (f.length) show(cur, f[(f.indexOf(fnOf[cur]) + d + f.length) % f.length]); }
  function go(text) {
    const v = String(text || '').trim().toUpperCase().replace(/\s*<?GO>?$/, '');
    let t = ALIAS[v]; if (!t) for (const p of PAGES) if (fnsIn(p).includes(v)) { t = [p, v]; break; }
    if (!t) return false; show(t[0], t[1]); return true;
  }
  window.FIfn = setFn; window.TTshow = show; window.TTgo = go; window.TTsec = showSec;
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.secbar button[data-sec]').forEach((b) => b.addEventListener('click', () => showSec(b.dataset.sec)));
    document.querySelectorAll('.tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
    document.querySelectorAll('.fnbar button[data-fn]').forEach((b) => b.addEventListener('click', () => { const pg = b.closest('section.page').id; show(pg, b.dataset.fn); }));
    document.addEventListener('click', (e) => { const t = e.target.closest('[data-top]'); if (!t) return; e.preventDefault(); const [p, f] = t.dataset.top.split('/'); try { if (window.top !== window && window.top.TTshow) window.top.TTshow(p, f); else location.href = '../index.html#' + p + '/' + f; } catch (x) { location.href = '../index.html#' + p + '/' + f; } });
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-go]'); if (!a) return;
      e.preventDefault(); const [p, f] = a.dataset.go.split('/'); if (SECTIONS[p]) showSec(p); else show(p, f);
    });
    const cmd = document.getElementById('cmd');
    if (cmd) cmd.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { cmd.value = ''; cmd.blur(); return; }
      if (e.key !== 'Enter') return;
      if (go(cmd.value)) { cmd.value = ''; cmd.classList.remove('bad'); cmd.blur(); } else cmd.classList.add('bad');
    });
    document.addEventListener('keydown', (e) => {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === '0' || k === 'h' || k === 'H') return show('home');
      if (k === 'e' || k === 'E') return showSec('evds');
      if (k === 'b' || k === 'B') return showSec('bddk');
      if (k === 't' || k === 'T') return showSec('tbb');
      if (k === 'u' || k === 'U') return showSec('tuik');
      if (/^[1-9]$/.test(k)) { const list = SECTIONS[secOf(cur)]; const p = list[+k - 1]; if (p && secOf(cur) !== 'home') return show(p); if (secOf(cur) === 'home') return showSec(['home', 'evds', 'bddk', 'tbb', 'tuik'][+k] || 'home'); return; }
      if (k === ']' || k === '.') return step(1);
      if (k === '[' || k === ',') return step(-1);
      if (k === '/' && cmd) { e.preventDefault(); cmd.focus(); }
    });
    const h = (location.hash || '').slice(1).split('/');
    if (h[0] && PAGES.includes(h[0])) show(h[0], h[1] && h[1].toUpperCase());
    else if (h[0] && go(h[0])) { /* alias */ } else show('home');
  });
})();

// Function bars show only the function code; the selected function also shows its label (tooltip for the others).
(function () {
  const init = () => document.querySelectorAll('.fnbar button').forEach((b) => {
    if (b.querySelector('.lb')) return;
    const txt = [...b.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()); if (!txt.length) return;
    const s = document.createElement('span'); s.className = 'lb'; s.textContent = txt.map((n) => n.textContent).join('').trim();
    txt.forEach((n) => n.remove()); b.appendChild(s); if (!b.title) b.title = s.textContent;
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
