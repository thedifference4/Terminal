// Navigation: 13 top-level tabs, Bloomberg-style function bars inside each tab, a global command line,
// deep links (#page/FUNCTION), keyboard shortcuts .
(function () {
  const PAGES = ['piyasa', 'equity', 'fixed', 'fx', 'cmdty', 'deriv', 'mm', 'eco', 'data', 'funds', 'credit', 'ship', 'analiz', 'port', 'pol'];
  const KEYS = { '0': 'piyasa', '1': 'equity', '2': 'fixed', '3': 'fx', '4': 'cmdty', '5': 'deriv', '6': 'mm', '7': 'eco', '8': 'funds', '9': 'credit', 'p': ['funds', 'ETF'], 'P': ['funds', 'ETF'], 't': 'ship', 'T': 'ship', 'a': 'analiz', 'A': 'analiz', 'o': 'port', 'O': 'port', 'g': 'pol', 'G': 'pol', 'n': ['piyasa', 'NEWS'], 'N': ['piyasa', 'NEWS'], 'h': ['equity', 'HMAP'], 'H': ['equity', 'HMAP'], 'd': 'data', 'D': 'data', 'e': ['data', 'TCMB'], 'E': ['data', 'TCMB'], 'b': ['data', 'BDDK'], 'B': ['data', 'BDDK'], 'k': ['data', 'TBB'], 'K': ['data', 'TBB'], 'u': ['data', 'TUIK'], 'U': ['data', 'TUIK'], 'v': ['data', 'UDAT'], 'V': ['data', 'UDAT'] };
  let cur = 'piyasa';
  // functions that were merged into others: old links, saved state and alerts follow them to their new home
  const MOVED = {
    'analiz/PORT': ['port', 'PORT'], 'analiz/MC': ['port', 'MC'], 'analiz/BL': ['port', 'BL'],
    'equity/EQS': ['equity', 'BIST'], 'equity/IMAP': ['equity', 'BIST'], 'equity/BSEC': ['equity', 'BIST'], 'equity/TECH': ['equity', 'BIST'], 'equity/KAPS': ['equity', 'KAP'], 'fixed/UST': ['fixed', 'WB'], 'funds/ETFR': ['funds', 'ETF'], 'funds/ETFR': ['funds', 'ETF'], 'equity/BT': ['equity', 'SCRN'], 'equity/TMAP': ['equity', 'BIST'], 'eco/ACT': ['eco', 'GDP'], 'eco/CAL': ['eco', 'ECST'], 'eco/CB': ['eco', 'CBNK'], 'fx/FXV': ['fx', 'FXC'], 'fixed/BVAL': ['fixed', 'YAS'], 'fixed/OAS1': ['fixed', 'YAS'], 'fixed/YT': ['fixed', 'YAS'], 'fixed/SWAP': ['fixed', 'GOVT'], 'fixed/NEWS': ['piyasa', 'NEWS'], 'news/KAP': ['equity', 'KAP'], 'news/KAPS': ['equity', 'KAP'], 'news/TOP': ['piyasa', 'NEWS'], 'news/GNDM': ['piyasa', 'NEWS'],
    'fx/REZV': ['fx', 'RES'], 'fx/CBFX': ['fx', 'RES'], 'fx/FWDP': ['fx', 'FRD'], 'deriv/OIS': ['mm', 'OIS'], 'deriv/VPPK': ['mm', 'OIS'], 'deriv/VIDX': ['deriv', 'FMON'], 
    'deriv/STRC': ['credit', 'CRPR'], 'deriv/FUT': ['mm', 'USMM'], 'deriv/LIKT': ['mm', 'LIQ'], 'eco/ECO': ['eco', 'INFL'], 'eco/TCMB': ['data', 'TCMB'], 'eco/BDDK': ['data', 'BDDK'], 'eco/TBB': ['data', 'TBB'], 'eco/TUIK': ['data', 'TUIK'], 'eco/UDAT': ['data', 'UDAT'],
    'funds/FSRT': ['funds', 'FSCR'], 'funds/FCAT': ['funds', 'FSCR'], 'funds/FDES': ['funds', 'FUND'], 'funds/BETF': ['fixed', 'WB'],
    'credit/NPL': ['credit', 'TRCR'], 'private/KIRA': ['eco', 'HOUS'], 'private/TRPM': ['eco', 'HOUS'], 'private/ALTS': ['funds', 'ETF'], 'private/RLAS': ['funds', 'ETF'], 'private/PCRD': ['credit', 'CRPR'],
    'mm/TLC': ['mm', 'BTMM'], 'mm/REAL': ['mm', 'BTMM'], 'mm/CP': ['mm', 'RRR'],
    'ship/NAVL': ['ship', 'FRGT'], 'ship/TRPT': ['ship', 'FRGT'], 'ship/CHKP': ['ship', 'CHOK'], 'ship/HVLM': ['ship', 'AIR'], 'ship/KARA': ['ship', 'FRGT'], 'ship/AIS': ['ship', 'LIVE', 'SEA'], 'ship/HAVA': ['ship', 'LIVE', 'AIR'], 'ship/DTIC': ['eco', 'BOP'], 'deriv/BSM': ['deriv', 'OVME'], 'fixed/NIM': ['fixed', 'DEBT'], 'deriv/ICVS': ['deriv', 'SWPM'], 'deriv/OVCV': ['deriv', 'CDSW'], 'deriv/OVDV': ['deriv', 'OMON'], 'heat/HMAP': ['equity', 'HMAP'], 'heat/TEMEL': ['equity', 'FA', 'TT'], 'heat/BIST': ['equity', 'HMAP', 'BIST'], 'heat/BISTX': ['equity', 'HMAP', 'BISTX'], 'heat/NDX': ['equity', 'HMAP', 'NDX'], 'heat/USX': ['equity', 'HMAP', 'USX']
  };
  // Logistics › LIVE: vessels or flights
  function setLive(u) {
    const sec = document.getElementById('ship'); if (!sec) return;
    sec.querySelectorAll('[data-live]').forEach((d) => { d.hidden = d.dataset.live !== u; });
    sec.querySelectorAll('[data-live-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.liveBtn === u)));
    ['sh-ais', 'sh-ais-btn', 'fl-map', 'fl-map-btn'].forEach((n) => { try { dash.draw(n); } catch (e) { /* not registered */ } });
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-live-btn]'); if (b) setLive(b.dataset.liveBtn); });
  // heat map universe (one technical tab, four universes)
  let uniOf = {}; try { uniOf = JSON.parse(localStorage.getItem('tlft-unis') || '{}') || {}; } catch (e) { uniOf = {}; }
  function setUni(u) {
    if (u && document.querySelector('#ship [data-live="' + u + '"]') && !document.querySelector('#equity [data-uni="' + u + '"]')) return setLive(u);
    const box = u && document.querySelector('#equity [data-uni="' + u + '"]'), sec = box && box.closest('.fsub'); if (!sec) return; // every tab of Equities has its own choice
    sec.querySelectorAll('[data-uni]').forEach((d) => { d.hidden = d.dataset.uni !== u; });
    sec.querySelectorAll('[data-uni-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.uniBtn === u)));
    uniOf[sec.dataset.fn] = u; try { localStorage.setItem('tlft-unis', JSON.stringify(uniOf)); } catch (e) { /* ignore */ }
  }
  const fnOf = {}; // page -> current function
  try { Object.assign(fnOf, JSON.parse(localStorage.getItem('tlft-fns') || '{}')); } catch (e) { /* storage blocked */ }

  const fnsIn = (page) => Array.from(document.querySelectorAll('#' + page + ' > .fnbar button[data-fn]')).map((b) => b.dataset.fn);
  const hashFor = (page) => '#' + page + (fnOf[page] && fnsIn(page).length ? '/' + fnOf[page] : '');
  const save = () => { try { localStorage.setItem('tlft-fns', JSON.stringify(fnOf)); } catch (e) { /* ignore */ } };

  function animate(root) {
    if (!root || !TT.motion()) return;
    // the entry animation starts by itself when a hidden panel is shown again: no forced layout of the old content here
    // the delay counts the panels in sight only: counting hidden ones left the last tabs blank for seconds
    const L = Array.from(root.querySelectorAll('.pn')).filter((p) => !p.closest('[hidden]')); L.forEach((p, i) => { p.style.animationDelay = Math.min(i, 5) * 30 + 'ms'; p.classList.add('enter'); });
  }
  function applyFn(page) {
    const fns = fnsIn(page); if (!fns.length) return;
    if (!fns.includes(fnOf[page])) { const mv = MOVED[page + '/' + fnOf[page]]; fnOf[page] = mv && mv[0] === page ? mv[1] : fns[0]; }
    const sec = document.getElementById(page);
    sec.querySelectorAll(':scope > .fsub').forEach((s) => { s.hidden = s.dataset.fn !== fnOf[page]; });
    sec.querySelectorAll(':scope > .fnbar button[data-fn]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.fn === fnOf[page])));
    group(sec, page);
  }
  // a tab that holds several functions ([data-grp]): its functions ([data-g]) show in the same bar while it is open; it reopens on the one used last
  const grpOf = {}; try { Object.assign(grpOf, JSON.parse(localStorage.getItem('tlft-grp') || '{}')); } catch (e) { /* storage blocked */ }
  function group(sec, page) {
    const on = sec.querySelector(':scope > .fnbar [data-g][data-fn="' + fnOf[page] + '"]'), g = on && on.dataset.g; if (g) { grpOf[g] = on.dataset.fn; try { localStorage.setItem('tlft-grp', JSON.stringify(grpOf)); } catch (e) { /* ignore */ } }
    sec.querySelectorAll(':scope > .fnbar [data-grp]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.grp === g)));
    let first = true; sec.querySelectorAll(':scope > .fnbar [data-g]').forEach((b) => { b.hidden = b.dataset.g !== g; b.classList.toggle('f1', !b.hidden && first); if (!b.hidden) first = false; });
  }
  const lastIn = (g) => { const L = Array.from(document.querySelectorAll('.fnbar [data-g="' + g + '"]')), b = L.find((x) => x.dataset.fn === grpOf[g]) || L[0]; return b ? b.dataset.fn : null; };
  function render(root) {
    animate(root);
    TT.anim = true; if (window.TTrun) window.TTrun(true); TT.anim = false;
  }
  function show(page, fn) {
    const want = String(fn || '').toUpperCase();
    const OLD = { evds: 'TCMB', bddk: 'BDDK', tbb: 'TBB', tuik: 'TUIK' }; if (OLD[page]) { fn = OLD[page]; page = 'data'; } if (page === 'heat') { const m = MOVED['heat/' + fn]; if (m) { page = m[0]; fn = m[1]; if (m[2]) setUni(m[2]); } else { page = 'equity'; fn = 'HMAP'; } }
    if (page === 'private') { const m = MOVED['private/' + fn] || ['funds', 'ETF']; page = m[0]; fn = m[1]; }
    if (page === 'news') { const m = MOVED['news/' + fn]; page = m ? m[0] : 'piyasa'; fn = m ? m[1] : 'NEWS'; }
    if (!PAGES.includes(page)) page = 'piyasa';
    // retired functions (old links, saved state, alerts): follow them to the panel's new home
    let uni = null; const mv = fn && MOVED[page + '/' + fn];
    if (mv) { page = mv[0]; fn = mv[1]; uni = mv[2] || null; } else if (fn && !fnsIn(page).includes(fn) && ALIAS[fn] && ALIAS[fn][1]) { const t = ALIAS[fn]; page = t[0]; fn = t[1]; uni = t[2] || null; }
    if (uni) setUni(uni);
    cur = page;
    if (fn) fnOf[page] = fn;
    document.querySelectorAll('section.page').forEach((s) => { s.hidden = s.id !== page; });
    document.querySelectorAll('.tabs button[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === page)));
    applyFn(page); save();
    try { history.replaceState(null, '', hashFor(page)); } catch (e) { /* file:// */ }
    render(document.getElementById(page));
    if (['CPIM', 'TUFE', 'CORECPI', 'OKTG'].includes(want) && window.TTinflSub) window.TTinflSub('tab');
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
    MKT: ['piyasa', 'MKT'], BRIEF: ['piyasa', 'MKT'], TODAY: ['piyasa', 'MKT'], WATCH: ['piyasa', 'MKT'], MW: ['piyasa', 'MKT'], MARKETS: ['piyasa', 'MKT'], OV: ['piyasa', 'MKT'], RISK: ['piyasa', 'MKT'], TRMK: ['piyasa', 'MKT'], TR: ['piyasa', 'MKT'], EQ: ['equity'], EQUITY: ['equity'], WEI: ['equity', 'WEI'], WI: ['equity', 'WEI'], IMAP: ['equity', 'BIST'], BI30: ['equity', 'BIST'], BSEC: ['equity', 'BIST'], SECT: ['equity', 'BIST'], EQUITIES: ['equity'], FI: ['fixed'], FIXED: ['fixed'], GOVT: ['fixed', 'GOVT'], YCRV: ['fixed', 'GOVT'], GC: ['fixed', 'GOVT'], SRCH: ['fixed', 'YAS'], DES: ['fixed', 'YAS'], YA: ['fixed', 'YAS'], FIHZ: ['fixed', 'YAS'], IYC: ['fixed', 'WB'], WBX: ['fixed', 'WB'],
    FX: ['fx'], FXC: ['fx', 'FXC'], WCRS: ['fx', 'WCRS'], PATH: ['fx', 'PATH'], DOLAR: ['fx', 'PATH'], KUR: ['fx', 'FXC'], HEDG: ['fx', 'FRD'], HEDGE: ['fx', 'FRD'], KORUNMA: ['fx', 'FRD'], FLOW: ['fx', 'FLOW'], YABANCI: ['fx', 'FLOW'], REZERV: ['fx', 'RES'], FRD: ['fx', 'FRD'], FXFA: ['fx', 'FRD'], FXFC: ['fx', 'PATH'], CARRY: ['fx', 'FRD'], FXV: ['fx', 'FXC'], REER: ['fx', 'PATH'], RES: ['fx', 'RES'], FXIP: ['fx', 'FXC'], CMDTY: ['cmdty'], GLCO: ['cmdty', 'GLCO'], CMBQ: ['cmdty', 'GLCO'], BCOM: ['cmdty', 'GLCO'], ENGY: ['cmdty', 'ENGY'], CL1: ['cmdty', 'ENGY'], CO1: ['cmdty', 'ENGY'], CRCK: ['cmdty', 'ENGY'], NG1: ['cmdty', 'ENGY'], METL: ['cmdty', 'METL'], GC1: ['cmdty', 'METL'], XAU: ['cmdty', 'METL'], AGRI: ['cmdty', 'ENGY'], AGR: ['cmdty', 'ENGY'], DERIV: ['deriv'], VOL: ['deriv', 'VOL'], VIX: ['deriv', 'VOL'], MOVE: ['deriv', 'VOL'], FMON: ['deriv', 'FMON'], BASIS: ['deriv', 'FMON'], SWPM: ['deriv', 'SWPM'], IRSB: ['deriv', 'SWPM'], FUT: ['mm', 'OIS'], CTM: ['mm', 'BTMM'], VOL: ['deriv', 'VOL'],
    MM: ['mm'], CBNK: ['eco', 'CBNK'], INFX: ['eco', 'INFX'], BASKET: ['eco', 'INFX'], NOWCAST: ['eco', 'GDP'], OMON: ['deriv', 'OMON'], CDSW: ['deriv', 'CDSW'], MARS: ['deriv', 'MARS'], HEDGEX: ['deriv', 'FMON'], RRR: ['mm', 'RRR'], FOMC: ['mm', 'USMM'], DEPOSIT: ['mm', 'MMF'], MONEY: ['mm'], BTMM: ['mm', 'BTMM'], MMR: ['mm', 'BTMM'], LIQ: ['mm', 'LIQ'], CP: ['mm', 'RRR'], USMM: ['mm', 'USMM'], WIRP: ['mm', 'USMM'], FEDS: ['mm', 'USMM'],
    ECO: ['eco', 'ECST'], ECST: ['eco', 'ECST'], ECFC: ['eco', 'ECST'], INFL: ['eco', 'INFL'], CPI: ['eco', 'INFL'], GDP: ['eco', 'GDP'], ACT: ['eco', 'GDP'], IP: ['eco', 'GDP'], BOP: ['eco', 'BOP'], CA: ['eco', 'BOP'], BUDG: ['eco', 'BOP'], ECON: ['eco'], ECFC: ['eco', 'ECST'], CAL: ['eco', 'ECST'], ECOC: ['eco', 'ECST'], CB: ['eco', 'CBNK'], WIR: ['eco', 'CBNK'], CENB: ['eco', 'CBNK'],
    FUNDS: ['funds'], FUND: ['funds', 'FUND'], TEFAS: ['funds', 'FUND'], FSRC: ['funds', 'FUND'], FSRT: ['funds', 'FUND'], FDES: ['funds', 'FUND'], FHLD: ['funds', 'FHLD'], HOLD: ['funds', 'FHLD'], PDR: ['funds', 'FHLD'], FCAT: ['funds', 'FUND'], KATEGORI: ['funds', 'FUND'], ETF: ['funds', 'ETF'], BETF: ['fixed', 'WB'], ETFS: ['funds', 'ETF'], ETFR: ['funds', 'ETF'], RRG: ['funds', 'ETF'], CREDIT: ['credit'], TRCR: ['credit', 'TRCR'], LOANR: ['credit', 'TRCR'], LOAN: ['credit', 'TRCR'], NPLW: ['credit', 'TRCR'], CRPR: ['credit', 'CRPR'], WCDS: ['credit', 'CRPR'], SOVR: ['credit', 'CRPR'], RATC: ['credit', 'CRPR'], CORP: ['credit', 'CRPR'], IGHY: ['credit', 'CRPR'],
    PRIVATE: ['funds', 'ETF'], SWDF: ['deriv', 'SWPM'], ICVS: ['deriv', 'SWPM'], OVCV: ['deriv', 'CDSW'], BSM: ['deriv', 'OVME'], OVML: ['deriv', 'OVME'], OVSM: ['deriv', 'OVME'], OPTION: ['deriv', 'OVME'], OAS: ['fixed', 'YAS'], NIM: ['fixed', 'DEBT'], OIS: ['mm', 'OIS'], TLREFOIS: ['mm', 'OIS'], REPO: ['mm', 'BTMM'], ZK: ['mm', 'RRR'], RESERVE: ['mm', 'RRR'], SOFR: ['mm', 'USMM'], MMF: ['mm', 'MMF'], AUCR: ['fixed', 'AUCR'], IHALE: ['fixed', 'AUCR'], AUCTION: ['fixed', 'AUCR'], ROLLOVER: ['fixed', 'DEBT'], HAZINE: ['fixed', 'DEBT'], EURO: ['fixed', 'EURO'], EUROBOND: ['fixed', 'EURO'], PRIV: ['fixed', 'PRIV'], OSBA: ['fixed', 'PRIV'], EUCO: ['fixed', 'EUCO'], EUCORP: ['fixed', 'EUCO'], HORZ: ['fixed', 'HORZ'], KIYAS: ['fixed', 'HORZ'], BOOK: ['fixed', 'BOOK'], TRAD: ['fixed', 'TRAD'], ISLEM: ['fixed', 'TRAD'], PORTFOY: ['fixed', 'BOOK'], MEVDUAT: ['fixed', 'HORZ'], EBOND: ['fixed', 'AUCR'], FXDIBS: ['fixed', 'EURO'], DIBS: ['fixed', 'YAS'], CHAIN: ['deriv', 'OMON'], VOLSURF: ['deriv', 'OMON'], OVDV: ['deriv', 'OMON'], RISK: ['deriv', 'MARS'], VAR: ['deriv', 'MARS'], TRANCHE: ['deriv', 'CDSW'], CONV: ['deriv', 'CDSW'], CONVERTIBLE: ['deriv', 'CDSW'], VAC: ['fixed', 'YAS'], MBS: ['fixed', 'YAS'], ABS: ['fixed', 'YAS'], CALLABLE: ['fixed', 'YAS'], CURVE: ['deriv', 'SWPM'], SWAP: ['deriv', 'SWPM'], SWAPTION: ['deriv', 'SWPM'], MAKRO: ['data', 'TCMB'], TCMBEVDS: ['data', 'TCMB'], EVDS: ['data', 'TCMB'], TCMB: ['data', 'TCMB'], BDDK: ['data', 'BDDK'], BANKA: ['data', 'BDDK'], TBB: ['data', 'TBB'], TUIK: ['data', 'TUIK'], UDAT: ['data', 'UDAT'], XPLR: ['data', 'UDAT'], EXPLORER: ['data', 'UDAT'], VERIGEZGINI: ['data', 'UDAT'], BROWSER: ['data', 'UDAT'], TUIKDATA: ['data', 'UDAT'], VERI: ['data', 'UDAT'], SDMX: ['data', 'UDAT'], TUIKHMB: ['data', 'TUIK'], HMB: ['data', 'TUIK'], BANKALAR: ['data', 'TBB'], SHIP: ['ship'], AIR: ['ship', 'AIR'], LIVE: ['ship', 'LIVE'], SEA: ['ship', 'SEA'], FLIGHT: ['ship', 'LIVE', 'AIR'], FLIGHTS: ['ship', 'LIVE', 'AIR'], UCUS: ['ship', 'LIVE', 'AIR'], RADAR: ['ship', 'LIVE', 'AIR'], RADR: ['ship', 'LIVE', 'AIR'], HAVA: ['ship', 'LIVE', 'AIR'], HVLM: ['ship', 'AIR'], DHMI: ['ship', 'AIR'], HAVALIMANI: ['ship', 'AIR'], HABER: ['piyasa', 'NEWS'], HEAT: ['equity', 'HMAP'], ISI: ['equity', 'HMAP'], HMAP: ['equity', 'HMAP'], NDX: ['equity', 'HMAP', 'NDX'], BISTX: ['equity', 'HMAP', 'BISTX'], TEMEL: ['equity', 'HMAP', 'TT'], FA: ['equity', 'HMAP', 'TT'], SKOR: ['equity', 'HMAP', 'TT'], TT: ['equity', 'HMAP', 'TT'], CF: ['equity', 'HMAP', 'CF'], ERN: ['equity', 'HMAP', 'ERN'], USA: ['equity', 'HMAP', 'USA'], USALL: ['equity', 'HMAP', 'USA'], SMALLCAP: ['equity', 'HMAP', 'USA'], MPT: ['equity', 'HMAP', 'MPT'], MARKOWITZ: ['analiz', 'PORT'], MC: ['analiz', 'MC'], POL: ['pol'], GEO: ['pol'], JEO: ['pol'], GPR: ['pol', 'OZET'], GDELT: ['pol', 'GND'], ANKET: ['pol', 'TRP'], POLLS: ['pol', 'TRP'], GPRC: ['pol', 'GPRC'], SAVUNMA: ['pol', 'SAV'], DEFENSE: ['pol', 'SAV'], MONTECARLO: ['analiz', 'MC'], BL: ['analiz', 'BL'], BLACKLITTERMAN: ['analiz', 'BL'], ETFA: ['funds', 'ETFA'], ALLETF: ['funds', 'ETFA'], ETFH: ['equity', 'HMAP', 'ETFH'], HOLDINGS: ['equity', 'HMAP', 'ETFH'], PORTFOY: ['analiz', 'PORT'], SURP: ['equity', 'HMAP', 'ERN'], YLD: ['equity', 'HMAP', 'YLD'], VERIM: ['equity', 'HMAP', 'YLD'], FH: ['equity', 'HMAP', 'FH'], HEALTH: ['equity', 'HMAP', 'FH'], ALTMAN: ['equity', 'HMAP', 'FH'], PIOTROSKI: ['equity', 'HMAP', 'FH'], CASH: ['equity', 'HMAP', 'CF'], FCF: ['equity', 'HMAP', 'CF'], NAKIT: ['equity', 'HMAP', 'CF'], SCRN: ['equity', 'HMAP'], SCREEN: ['equity', 'HMAP'], IDEAS: ['equity', 'HMAP'], TARAMA: ['equity', 'HMAP'], TMAP: ['equity', 'BIST'], TREEMAP: ['equity', 'BIST'], BT: ['equity', 'HMAP'], BACKTEST: ['equity', 'HMAP'], STRAT: ['equity', 'HMAP'], USX: ['equity', 'HMAP', 'USX'], HACIM: ['equity', 'HMAP', 'BISTX'], NASDAQ: ['equity', 'HMAP', 'NDX'], BISTHEAT: ['equity', 'HMAP', 'BIST'], NEWSN: ['piyasa', 'NEWS'], KAP: ['equity', 'KAP'], KAPS: ['equity', 'KAP'], GNDM: ['piyasa', 'NEWS'], GUNDEM: ['piyasa', 'NEWS'], SPOR: ['piyasa', 'NEWS'], LIG: ['piyasa', 'NEWS'], NAVL: ['ship', 'NAVL'], FRGT: ['ship', 'NAVL'], BDI: ['ship', 'NAVL'], BDRY: ['ship', 'NAVL'], FLOW: ['fx', 'FLOW'], REZV: ['fx', 'RES'], FWDP: ['fx', 'FRD'], VIOP: ['fx', 'FRD'], PPK: ['mm', 'OIS'], VPPK: ['mm', 'OIS'], BSM2: ['fx', 'FRD'], FXPROB: ['fx', 'FRD'], TLC: ['mm', 'OIS'], KIRA: ['eco', 'HOUS'], RENT: ['eco', 'HOUS'], NPL: ['credit', 'TRCR'], TAKIP: ['credit', 'TRCR'], REAL: ['mm', 'BTMM'], CARRY: ['mm', 'BTMM'], MMPPK: ['mm', 'OIS'], MPC: ['mm', 'OIS'], VIDX: ['deriv', 'FMON'], BAZ: ['deriv', 'FMON'], FMON: ['deriv', 'FMON'], KMCV: ['cmdty', 'METL'], CONTANGO: ['cmdty', 'METL'], VADE: ['cmdty', 'METL'], BS: ['deriv', 'OVME'], BLACK: ['deriv', 'OVME'], GREEKS: ['deriv', 'OVME'], NETREZ: ['fx', 'RES'], LIKT: ['mm', 'LIQ'], LIKIDITE: ['mm', 'LIQ'], KARA: ['ship', 'AIR'], KARAYOLU: ['ship', 'AIR'], FUND_FLOW: ['fx', 'FLOW'], REZERV: ['fx', 'RES'], AKIS: ['fx', 'RES'], ALERT: ['piyasa'], SHIPPING: ['ship'], GEMI: ['ship'], TRADE: ['eco', 'BOP'], PORT: ['ship', 'SEA'], PORTS: ['ship', 'SEA'], LIMAN: ['ship', 'SEA'], BOGAZ: ['ship', 'SEA'], SUEZ: ['ship', 'SEA'], HORMUZ: ['ship', 'SEA'], MAP: ['ship', 'LIVE', 'SEA'], VSL: ['ship', 'LIVE', 'SEA'], PE: ['funds', 'ETF'], PREQ: ['funds', 'ETF'], ALTS: ['funds', 'ETF'], PCRD: ['credit', 'CRPR'], BDC: ['credit', 'CRPR'], RLAS: ['funds', 'ETF'], REIT: ['funds', 'ETF'], TRPM: ['eco', 'HOUS'], GYO: ['eco', 'HOUS'], HOUS: ['eco', 'HOUS'], TECH: ['equity', 'BIST'], EQS: ['equity', 'HMAP'], NIM: ['fixed', 'DEBT'], NEWS: ['piyasa', 'NEWS'], TOP: ['piyasa', 'NEWS'], UST: ['fixed', 'WB'], WB: ['fixed', 'WB'], YAS: ['fixed', 'YAS'], STRC: ['credit', 'CRPR'], MTGE: ['fixed', 'YAS']
  };
  // codes of merged functions keep working from the command line
  Object.keys(ALIAS).forEach((k) => { const t = ALIAS[k]; const mv = t[1] && MOVED[t[0] + '/' + t[1]]; if (mv) ALIAS[k] = mv; });
  Object.keys(MOVED).forEach((k) => { const c = k.split('/')[1]; if (!ALIAS[c] || MOVED[ALIAS[c][0] + '/' + ALIAS[c][1]]) ALIAS[c] = MOVED[k]; });
  ['DCF', 'ANALIZ', 'ANALYSIS', 'VALUATION', 'DEGERLEME', 'DEĞERLEME', 'EQRV', 'WACC'].forEach((k) => { ALIAS[k] = ['analiz', 'DCF']; });
  [['PORT', 'PORT'], ['MARKOWITZ', 'PORT'], ['MPT', 'PORT'], ['MC', 'MC'], ['MONTECARLO', 'MC'], ['BL', 'BL'], ['BLACKLITTERMAN', 'BL'], ['RISK', 'RISK'], ['VAR', 'RISK'], ['CVAR', 'RISK'], ['STRESS', 'RISK'], ['FACT', 'FACT'], ['FACTOR', 'FACT'], ['APT', 'FACT'], ['ACTV', 'ACTV'], ['IR', 'ACTV'], ['ACTIVE', 'ACTV'], ['BTST', 'BTST'], ['PBT', 'BTST'], ['MACRO', 'MACRO'], ['FRED', 'MACRO'], ['CYCLE', 'MACRO'], ['ALT', 'ALT'], ['SAA', 'ALT'], ['ETFX', 'ETF'], ['PORTFOLIO', 'PORT']].forEach(([k, f]) => { ALIAS[k] = ['port', f]; });
  ['CPIM', 'TUFE', 'CORECPI', 'OKTG'].forEach((k) => { if (!ALIAS[k]) ALIAS[k] = ['eco', 'INFL']; });
  ['VCR', 'ROIC', 'RONIC', 'EVA', 'VALUE'].forEach((k) => { if (!ALIAS[k]) ALIAS[k] = ['analiz', 'VCR']; });
  ['FCST', 'FORECAST', 'DRIVERS', 'TAHMIN', 'MARGIN'].forEach((k) => { if (!ALIAS[k]) ALIAS[k] = ['analiz', 'FCST']; });
  ['REF', 'DAMODARAN', 'DAMO', 'FRENCH', 'FAMA', 'FF', 'ERP', 'CRP', 'BETAS', 'RESEARCH'].forEach((k) => { if (!ALIAS[k]) ALIAS[k] = ['analiz', 'REF']; });
  Object.assign(ALIAS, { BIST: ['equity', 'BIST'], VALU: ['equity', 'VALU'], CHEAP: ['equity', 'VALU'], FLOWS: ['equity', 'VALU'], FA: ['equity', 'FA'], TEMEL: ['equity', 'FA', 'TT'], ERN: ['equity', 'FA', 'ERN'], CF: ['equity', 'FA', 'CF'], YLD: ['equity', 'FA', 'YLD'], FH: ['equity', 'FA', 'FH'], SCRN: ['equity', 'SCRN'], EQS: ['equity', 'SCRN'], BT: ['equity', 'SCRN'], OPT: ['equity', 'OPT'], MPT: ['equity', 'OPT', 'MPT'], ETFH: ['equity', 'OPT', 'ETFH'], USA: ['equity', 'HMAP', 'USA'], KAP: ['equity', 'KAP'] });
  ALIAS.BETF = MOVED['funds/BETF']; ALIAS.CARRY = ['fx', 'FRD']; Object.assign(ALIAS, { AGRI: ['cmdty', 'AGRI'], AGR: ['cmdty', 'AGRI'], KMCV: ['cmdty', 'KMCV'], CONTANGO: ['cmdty', 'KMCV'], VADE: ['cmdty', 'KMCV'], NAVL: ['ship', 'FRGT'], FRGT: ['ship', 'FRGT'], BDI: ['ship', 'FRGT'], BDRY: ['ship', 'FRGT'], KARA: ['ship', 'FRGT'], KARAYOLU: ['ship', 'FRGT'], BOGAZ: ['ship', 'CHOK'], SUEZ: ['ship', 'CHOK'], HORMUZ: ['ship', 'CHOK'], CHOK: ['ship', 'CHOK'] }); Object.assign(ALIAS, { LOAN: ['credit', 'LOAN'], LOANS: ['credit', 'LOAN'], NPL: ['credit', 'LOAN'], CORP: ['credit', 'CORP'], BDC: ['credit', 'CORP'], CDSR: ['credit', 'CRPR'], FSRC: ['funds', 'FSCR'], FSCR: ['funds', 'FSCR'], FSRT: ['funds', 'FSCR'], FCAT: ['funds', 'FSCR'], KATEGORI: ['funds', 'FSCR'], ETFR: ['funds', 'ETF'], RRG: ['funds', 'ETF'], ROTN: ['funds', 'ETF'], PRIVATE: ['funds', 'ALTS'], PE: ['funds', 'ALTS'], PREQ: ['funds', 'ALTS'], ALTS: ['funds', 'ALTS'], RLAS: ['funds', 'ALTS'], REIT: ['funds', 'ALTS'] }); ALIAS.HMAP = ['equity', 'HMAP']; ALIAS.TOP = ['piyasa', 'NEWS'];
  function go(text) {
    const v = String(text || '').trim().toUpperCase().replace(/\s*<?GO>?$/, '');
    if (!v) return false;
    const gb = /^[A-Z]+$/.test(v) && document.querySelector('.fnbar [data-grp="' + v + '"]'); if (gb) { show(gb.closest('section.page').id, lastIn(v)); return true; }
    let t = ALIAS[v];
    if (!t) { for (const p of PAGES) if (fnsIn(p).includes(v)) { t = [p, v]; break; } }
    if (!t) return false;
    if (t[2]) setUni(t[2]);
    show(t[0], t[1]);
    return true;
  }
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-gofn]'); if (!a) return; e.preventDefault(); const [p, f] = a.dataset.gofn.split('/'); show(p, f); });
  window.TTshow = show; window.TTgo = go; window.FIfn = setFn;

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => { show(b.dataset.tab); }));
    document.querySelectorAll('.fnbar button[data-fn]').forEach((b) => b.addEventListener('click', () => setFn(b.dataset.fn)));
    document.querySelectorAll('.fnbar button[data-grp]').forEach((b) => b.addEventListener('click', () => setFn(lastIn(b.dataset.grp))));
    document.querySelectorAll('[data-uni-btn]').forEach((b) => b.addEventListener('click', () => { setUni(b.dataset.uniBtn); render(document.getElementById('equity')); }));
    Object.values(uniOf).forEach((u) => setUni(u));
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
    const legacy = { faiz: ['deriv', 'SWPM'], makro: ['eco', 'ECST'], hisse: ['equity', 'HMAP'], takvim: ['eco', 'ECST'], teknik: ['equity', 'BIST'] };
    if (legacy[h[0]]) show(legacy[h[0]][0], legacy[h[0]][1]); else show(h[0], h[1] && h[1].split('&')[0].toUpperCase());
    try { localStorage.removeItem('tlft-monitor'); } catch (e) { /* ignore */ }
  });
})();

// Function bars show only the function code; the selected function also shows its label, the others carry it as a tooltip.
(function () {
  const init = () => {
    document.querySelectorAll('.fnbar button').forEach((b) => {
      if (b.querySelector('.lb')) return;
      const txt = [...b.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
      if (!txt.length) return;
      const s = document.createElement('span'); s.className = 'lb'; s.textContent = txt.map((n) => n.textContent).join('').trim();
      txt.forEach((n) => n.remove()); b.appendChild(s); if (!b.title) b.title = s.textContent;
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
