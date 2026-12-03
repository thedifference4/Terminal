// Navigation: 11 top-level tabs, Bloomberg-style function bars inside each tab, a global command line,
// deep links (#page/FUNCTION), keyboard shortcuts .
(function () {
  const PAGES = ['piyasa', 'equity', 'fixed', 'fx', 'cmdty', 'deriv', 'mm', 'eco', 'funds', 'credit', 'private', 'ship', 'heat', 'news'];
  const KEYS = { '0': 'piyasa', '1': 'equity', '2': 'fixed', '3': 'fx', '4': 'cmdty', '5': 'deriv', '6': 'mm', '7': 'eco', '8': 'funds', '9': 'credit', 'p': 'private', 'P': 'private', 't': 'ship', 'T': 'ship', 'n': 'news', 'N': 'news', 'h': 'heat', 'H': 'heat', 'e': ['eco', 'TCMB'], 'E': ['eco', 'TCMB'], 'b': ['eco', 'BDDK'], 'B': ['eco', 'BDDK'], 'k': ['eco', 'TBB'], 'K': ['eco', 'TBB'] };
  let cur = 'piyasa';
  const fnOf = {}; // page -> current function
  try { Object.assign(fnOf, JSON.parse(localStorage.getItem('tlft-fns') || '{}')); } catch (e) { /* storage blocked */ }

  const fnsIn = (page) => Array.from(document.querySelectorAll('#' + page + ' > .fnbar button[data-fn]')).map((b) => b.dataset.fn);
  const hashFor = (page) => '#' + page + (fnOf[page] && fnsIn(page).length ? '/' + fnOf[page] : '');
  const save = () => { try { localStorage.setItem('tlft-fns', JSON.stringify(fnOf)); } catch (e) { /* ignore */ } };

  function animate(root) {
    if (!root || !TT.motion()) return;
    root.querySelectorAll('.pn').forEach((p, i) => { if (p.offsetParent === null) return; p.classList.remove('enter'); void p.offsetWidth; p.style.animationDelay = (i * 50) + 'ms'; p.classList.add('enter'); });
  }
  function applyFn(page) {
    const fns = fnsIn(page); if (!fns.length) return;
    if (!fns.includes(fnOf[page])) fnOf[page] = fns[0];
    const sec = document.getElementById(page);
    sec.querySelectorAll(':scope > .fsub').forEach((s) => { s.hidden = s.dataset.fn !== fnOf[page]; });
    sec.querySelectorAll(':scope > .fnbar button[data-fn]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.fn === fnOf[page])));
  }
  function render(root) {
    animate(root);
    TT.anim = true; if (window.TTrun) window.TTrun(); TT.anim = false;
    if (root && TT.motion()) root.querySelectorAll('.kv .v, .heat div').forEach((v) => { if (v.offsetParent === null) return; v.classList.remove('flash'); void v.offsetWidth; v.classList.add('flash'); });
  }
  function show(page, fn) {
    const OLD = { evds: 'TCMB', bddk: 'BDDK', tbb: 'TBB' }; if (OLD[page]) { fn = OLD[page]; page = 'eco'; }
    if (!PAGES.includes(page)) page = 'piyasa';
    cur = page;
    if (fn) fnOf[page] = fn;
    document.querySelectorAll('section.page').forEach((s) => { s.hidden = s.id !== page; });
    document.querySelectorAll('.tabs button[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === page)));
    applyFn(page); save();
    try { history.replaceState(null, '', hashFor(page)); } catch (e) { /* file:// */ }
    render(document.getElementById(page));
  }
  window.TTshow = (p, f) => show(p, f);
  function setFn(fn) {
    const fns = fnsIn(cur); if (!fns.includes(fn)) return false;
    fnOf[cur] = fn; applyFn(cur); save();
    try { history.replaceState(null, '', hashFor(cur)); } catch (e) { /* file:// */ }
    const sub = document.querySelector('#' + cur + ' > .fsub[data-fn="' + fn + '"]');
    render(sub);
    return true;
  }
  function step(dir) { const fns = fnsIn(cur); if (!fns.length) return; const i = fns.indexOf(fnOf[cur]); setFn(fns[(i + dir + fns.length) % fns.length]); }


  // Global command line: page names, function codes and common Bloomberg aliases
  const ALIAS = {
    MKT: ['piyasa', 'MKT'], MARKETS: ['piyasa', 'MKT'], OV: ['piyasa', 'MKT'], RISK: ['piyasa', 'MKT'], TRMK: ['piyasa', 'TRMK'], TR: ['piyasa', 'TRMK'], EQ: ['equity'], EQUITY: ['equity'], WEI: ['equity', 'WEI'], WI: ['equity', 'WEI'], IMAP: ['equity', 'IMAP'], BI30: ['equity', 'IMAP'], BSEC: ['equity', 'BSEC'], SECT: ['equity', 'BSEC'], EQUITIES: ['equity'], FI: ['fixed'], FIXED: ['fixed'], GOVT: ['fixed', 'GOVT'], YCRV: ['fixed', 'GOVT'], GC: ['fixed', 'GOVT'], SRCH: ['fixed', 'YAS'], DES: ['fixed', 'YAS'], YA: ['fixed', 'YAS'], FIHZ: ['fixed', 'YAS'], IYC: ['fixed', 'WB'], WBX: ['fixed', 'WB'],
    FX: ['fx'], FXC: ['fx', 'FXC'], WCRS: ['fx', 'WCRS'], FRD: ['fx', 'FRD'], FXFA: ['fx', 'FRD'], FXFC: ['fx', 'FRD'], CARRY: ['fx', 'FRD'], FXV: ['fx', 'FXV'], CBFX: ['fx', 'CBFX'], REER: ['fx', 'CBFX'], FXIP: ['fx', 'FXC'], CMDTY: ['cmdty'], GLCO: ['cmdty', 'GLCO'], CMBQ: ['cmdty', 'GLCO'], BCOM: ['cmdty', 'GLCO'], ENGY: ['cmdty', 'ENGY'], CL1: ['cmdty', 'ENGY'], CO1: ['cmdty', 'ENGY'], CRCK: ['cmdty', 'ENGY'], NG1: ['cmdty', 'ENGY'], METL: ['cmdty', 'METL'], GC1: ['cmdty', 'METL'], XAU: ['cmdty', 'METL'], AGRI: ['cmdty', 'AGRI'], AGR: ['cmdty', 'AGRI'], DERIV: ['deriv'], VOL: ['deriv', 'VOL'], VIX: ['deriv', 'VOL'], MOVE: ['deriv', 'VOL'], FMON: ['deriv', 'FMON'], BASIS: ['deriv', 'FMON'], OIS: ['deriv', 'OIS'], SWPM: ['deriv', 'OIS'], IRSB: ['deriv', 'OIS'], FUT: ['deriv', 'FUT'], CTM: ['deriv', 'FUT'], VOL: ['deriv', 'VOL'],
    MM: ['mm'], MONEY: ['mm'], BTMM: ['mm', 'BTMM'], MMR: ['mm', 'BTMM'], LIQ: ['mm', 'LIQ'], CP: ['mm', 'CP'], USMM: ['mm', 'USMM'], WIRP: ['mm', 'USMM'], FEDS: ['mm', 'USMM'],
    ECO: ['eco', 'ECO'], ECST: ['eco', 'ECST'], ECFC: ['eco', 'ECST'], INFL: ['eco', 'INFL'], CPI: ['eco', 'INFL'], GDP: ['eco', 'GDP'], ACT: ['eco', 'ACT'], IP: ['eco', 'ACT'], BOP: ['eco', 'BOP'], CA: ['eco', 'BOP'], BUDG: ['eco', 'BOP'], ECON: ['eco'], ECFC: ['eco', 'ECO'], CAL: ['eco', 'CAL'], ECOC: ['eco', 'CAL'], CB: ['eco', 'CB'], WIR: ['eco', 'CB'], CENB: ['eco', 'CB'],
    FUNDS: ['funds'], FUND: ['funds', 'FUND'], TEFAS: ['funds', 'FUND'], FSRC: ['funds', 'FSRT'], FSRT: ['funds', 'FSRT'], FDES: ['funds', 'FDES'], FCAT: ['funds', 'FCAT'], KATEGORI: ['funds', 'FCAT'], ETF: ['funds', 'ETF'], ETFS: ['funds', 'ETF'], ETFR: ['funds', 'ETFR'], RRG: ['funds', 'ETFR'], BETF: ['funds', 'BETF'], CREDIT: ['credit'], TRCR: ['credit', 'TRCR'], LOANR: ['credit', 'TRCR'], LOAN: ['credit', 'LOAN'], NPLW: ['credit', 'LOAN'], CRPR: ['credit', 'CRPR'], WCDS: ['credit', 'CRPR'], SOVR: ['credit', 'CRPR'], RATC: ['credit', 'CRPR'], CDSW: ['credit', 'CRPR'], CORP: ['credit', 'CORP'], IGHY: ['credit', 'CORP'],
    PRIVATE: ['private'], MAKRO: ['eco', 'TCMB'], TCMBEVDS: ['eco', 'TCMB'], EVDS: ['eco', 'TCMB'], TCMB: ['eco', 'TCMB'], BDDK: ['eco', 'BDDK'], BANKA: ['eco', 'BDDK'], TBB: ['eco', 'TBB'], BANKALAR: ['eco', 'TBB'], SHIP: ['ship'], AIR: ['ship', 'HAVA'], FLIGHT: ['ship', 'HAVA'], FLIGHTS: ['ship', 'HAVA'], UCUS: ['ship', 'HAVA'], RADAR: ['ship', 'HAVA'], RADR: ['ship', 'HAVA'], HAVA: ['ship', 'HAVA'], HVLM: ['ship', 'HVLM'], DHMI: ['ship', 'HVLM'], HAVALIMANI: ['ship', 'HVLM'], HABER: ['news'], HEAT: ['heat'], ISI: ['heat'], HMAP: ['heat'], NDX: ['heat', 'NDX'], BISTX: ['heat', 'BISTX'], TEMEL: ['heat', 'TEMEL'], FA: ['heat', 'TEMEL'], SKOR: ['heat', 'TEMEL'], USX: ['heat', 'USX'], HACIM: ['heat', 'BISTX'], NASDAQ: ['heat', 'NDX'], BISTHEAT: ['heat', 'BIST'], NEWSN: ['news'], KAP: ['news', 'KAP'], KAPS: ['news', 'KAPS'], GNDM: ['news', 'GNDM'], GUNDEM: ['news', 'GNDM'], SPOR: ['news', 'GNDM'], LIG: ['news', 'GNDM'], NAVL: ['ship', 'NAVL'], FRGT: ['ship', 'NAVL'], BDI: ['ship', 'NAVL'], BDRY: ['ship', 'NAVL'], FLOW: ['fx', 'FLOW'], REZV: ['fx', 'REZV'], FWDP: ['fx', 'FWDP'], VIOP: ['fx', 'FWDP'], PPK: ['deriv', 'VPPK'], VPPK: ['deriv', 'VPPK'], BSM: ['deriv', 'BSM'], TLC: ['mm', 'TLC'], KIRA: ['private', 'KIRA'], RENT: ['private', 'KIRA'], NPL: ['credit', 'NPL'], TAKIP: ['credit', 'NPL'], REAL: ['mm', 'REAL'], CARRY: ['mm', 'REAL'], MMPPK: ['mm', 'PPK'], MPC: ['mm', 'PPK'], VIDX: ['deriv', 'VIDX'], BAZ: ['deriv', 'VIDX'], VIDX: ['deriv', 'VIDX'], BAZ: ['deriv', 'VIDX'], KMCV: ['cmdty', 'KMCV'], CONTANGO: ['cmdty', 'KMCV'], VADE: ['cmdty', 'KMCV'], BS: ['deriv', 'BSM'], BLACK: ['deriv', 'BSM'], GREEKS: ['deriv', 'BSM'], NETREZ: ['fx', 'REZV'], SWAP: ['fx', 'REZV'], LIKT: ['deriv', 'LIKT'], LIKIDITE: ['fx', 'LIKT'], KARA: ['ship', 'KARA'], KARAYOLU: ['ship', 'KARA'], FUND_FLOW: ['fx', 'FLOW'], RES: ['fx', 'FLOW'], REZERV: ['fx', 'FLOW'], AKIS: ['fx', 'FLOW'], ALERT: ['piyasa'], SHIPPING: ['ship'], GEMI: ['ship'], TRADE: ['ship', 'DTIC'], PORT: ['ship', 'TRPT'], PORTS: ['ship', 'TRPT'], LIMAN: ['ship', 'TRPT'], BOGAZ: ['ship', 'CHKP'], SUEZ: ['ship', 'CHKP'], HORMUZ: ['ship', 'CHKP'], MAP: ['ship', 'AIS'], VSL: ['ship', 'AIS'], PE: ['private', 'ALTS'], PREQ: ['private', 'ALTS'], ALTS: ['private', 'ALTS'], PCRD: ['private', 'PCRD'], BDC: ['private', 'PCRD'], RLAS: ['private', 'RLAS'], REIT: ['private', 'RLAS'], TRPM: ['private', 'TRPM'], GYO: ['private', 'TRPM'], HOUS: ['private', 'TRPM'], TECH: ['equity', 'TECH'], EQS: ['equity', 'EQS'], NIM: ['fixed', 'NIM'], NEWS: ['fixed', 'NEWS'], TOP: ['fixed', 'NEWS'], UST: ['fixed', 'UST'], WB: ['fixed', 'WB'], YAS: ['fixed', 'YAS'], STRC: ['deriv', 'STRC'], MTGE: ['deriv', 'STRC']
  };
  function go(text) {
    const v = String(text || '').trim().toUpperCase().replace(/\s*<?GO>?$/, '');
    if (!v) return false;
    let t = ALIAS[v];
    if (!t) { for (const p of PAGES) if (fnsIn(p).includes(v)) { t = [p, v]; break; } }
    if (!t) return false;
    show(t[0], t[1]);
    return true;
  }
  window.TTshow = show; window.TTgo = go; window.FIfn = setFn;

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => { show(b.dataset.tab); }));
    document.querySelectorAll('.fnbar button[data-fn]').forEach((b) => b.addEventListener('click', () => setFn(b.dataset.fn)));
    const cmd = document.getElementById('cmd');
    if (cmd) cmd.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { cmd.value = ''; cmd.blur(); return; }
      if (e.key !== 'Enter') return;
      if (go(cmd.value)) { cmd.value = ''; cmd.classList.remove('bad'); cmd.blur(); } else cmd.classList.add('bad');
    });
    document.addEventListener('keydown', (e) => {
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (KEYS[e.key]) { const k = KEYS[e.key]; if (Array.isArray(k)) show(k[0], k[1]); else show(k); return; }
      if (e.key === ']' || e.key === '.') { step(1); return; }
      if (e.key === '[' || e.key === ',') { step(-1); return; }
      if (e.key === '/' && cmd) { e.preventDefault(); cmd.focus(); }
    });
    const h = (location.hash || '#piyasa').slice(1).split('/');
    const legacy = { faiz: ['deriv', 'OIS'], makro: ['eco', 'ECO'], hisse: ['equity', 'EQS'], takvim: ['eco', 'CAL'], teknik: ['equity', 'TECH'] };
    if (legacy[h[0]]) show(legacy[h[0]][0], legacy[h[0]][1]); else show(h[0], h[1] && h[1].toUpperCase());
    try { localStorage.removeItem('tlft-monitor'); } catch (e) { /* ignore */ }
  });
})();

// Function bars: keep each on one line. Labels sit in .lb; when a bar would wrap, only the selected function keeps its label
// (the others show their code, with the label as a tooltip). Re-checked whenever a bar is shown or resized.
(function () {
  const fit = (f) => {
    if (!f.offsetParent) return;
    f.classList.remove('compact');
    const b = f.querySelector('button'); if (!b) return;
    if (f.scrollHeight > b.offsetHeight * 1.7 + 8) f.classList.add('compact');
  };
  const init = () => {
    document.querySelectorAll('.fnbar button').forEach((b) => {
      if (b.querySelector('.lb')) return;
      const txt = [...b.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
      if (!txt.length) return;
      const s = document.createElement('span'); s.className = 'lb'; s.textContent = txt.map((n) => n.textContent).join('').trim();
      txt.forEach((n) => n.remove()); b.appendChild(s); if (!b.title) b.title = s.textContent;
    });
    const ro = new ResizeObserver((es) => es.forEach((e) => { if (e.contentRect.width) fit(e.target); }));
    document.querySelectorAll('.fnbar').forEach((f) => { ro.observe(f); f.addEventListener('click', () => setTimeout(() => fit(f), 0)); });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
