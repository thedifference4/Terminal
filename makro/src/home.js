// Home page: builds the section directories (pages and their screens) from the page markup, so it never goes stale.
(function () {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DESC = {
    tcmb: 'CBRT balance sheet, TRY liquidity, reserves and swaps, market data',
    macro: 'GDP, leading indicators, labour market, budget and public debt',
    ext: 'Balance of payments, trade, FDI, tourism, external debt, IIP',
    fin: 'Money and credit, securities, NBFIs, interest rates, reserve requirements',
    real: 'Production, capacity use, housing, firms’ balance sheets and FX position',
    fxm: 'Every CBRT exchange rate, real effective rate, gold, silver and Brent, with a converter',
    svy: 'Market participants, firms, households and banks: expectations and confidence',
    bm: 'Monthly bulletin since 2002: 17 tables × 16 bank groups',
    bw: 'Weekly bulletin since 2014: loans, NPLs, deposits, securities, FX position',
    bd: 'Daily bulletin: the main balance-sheet items, day by day',
    bf: 'FinTürk: loans, deposits and branches in all 81 provinces, quarterly since 2007',
    bn: 'Leasing, factoring, financing and asset-management companies',
    bk: 'Fees and rates of every credit card, by bank',
    ta: 'Every bank’s balance sheet, income statement and off-balance sheet, quarterly since 1988; rankings and comparisons',
    tl: 'Deposits, specialised loans, branches, staff, ATMs and POS by province and region, yearly since 1988',
    tr: 'Risk Merkezi: unpaid loans, bounced cheques, protested bills, loans by sector and province, monthly since 2009',
    ue: 'Consumer prices by item and group, contributions, core measures; producer prices',
    ua: 'Industrial production by sector, turnover, construction output',
    ul: 'Labour force survey: unemployment, participation, hours, labour cost',
    ut: 'Foreign trade volume and unit values with and without gold and energy, terms of trade, sectoral confidence',
    ui: 'Provinces and regions: GDP per head, population, births and deaths',
    uk: 'Treasury and Finance: budget revenue and spending, taxes, domestic and external debt, bond holders',
    ub: 'Every TÜİK dataflow (539 tables): browse by theme, search, chart, CSV',
    tx: 'Series calculator: divide, subtract, difference, annualise any TBB, BDDK, TCMB-EVDS or TÜİK series',
  };
  function build() {
    document.querySelectorAll('[data-home]').forEach((box) => {
      const sec = box.dataset.home; let html = '';
      document.querySelectorAll('.tabs button[data-tab]').forEach((b) => {
        const id = b.dataset.tab, page = document.getElementById(id);
        const isSec = ({ evds: ['tcmb', 'macro', 'ext', 'fin', 'real', 'fxm', 'svy'], bddk: ['bm', 'bw', 'bd', 'bf', 'bn', 'bk'], tbb: ['ta', 'tl', 'tr', 'tx'], tuik: ['ue', 'ua', 'ul', 'ut', 'ui', 'uk', 'ub'] }[sec] || []).includes(id);
        if (!isSec || !page) return;
        const k = b.querySelector('.k') ? b.querySelector('.k').textContent : '';
        const name = b.textContent.replace(k, '').trim();
        const fns = Array.from(page.querySelectorAll(':scope > .fnbar button[data-fn]')).map((f) => `<span data-go="${id}/${f.dataset.fn}" title="${esc(f.textContent.replace(f.dataset.fn, '').trim())}">${f.dataset.fn}</span>`).join('');
        const upd = page.dataset.asof ? `<em>${esc(page.dataset.asof)}</em>` : '<em></em>';
        html += `<div class="pg" data-go="${id}"><span class="k">${esc(k)}</span><b>${esc(name)}</b>${upd}<i>${esc(DESC[id] || '')}</i><div class="fns">${fns}</div></div>`;
      });
      box.innerHTML = html;
    });
  }
  window.TThome = build;
  document.addEventListener('DOMContentLoaded', build);
})();
