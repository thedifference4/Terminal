#!/usr/bin/env python3
"""Builds index.html (a single self-contained page) from src/, vendor/ and data/.

data/ holds the raw connector answers, written verbatim:
  rates.txt     EVDS get_series_data  TP.BISTTLREF.ORAN-TP.APIFON4-TP.AOFOBAP (markdown table)
  bills.txt     EVDS get_series_data  <data/bills_codes.txt>, frequency 2       (markdown table)
  fx.txt        Borsa get_quote       USD, EUR, gram-altin, BRENT (fx)          (```tsv block)
  usd.txt       Borsa get_historical_data USD fx 3mo                            (```tsv block)
  bist.txt      Borsa get_index_data  XU100 bist                                ("## index" key: value lines)
  cal_this.txt  Borsa get_economic_calendar TR this_week                        (```tsv block, may be empty)
  cal_next.txt  Borsa get_economic_calendar TR next_week                        (```tsv block, may be empty)
  nav_q.txt     Borsa get_quote       BDRY, BWET, ZIM, MATX, DAC, SBLK, FRO (us)      (```tsv block)
  nav_h.txt     Borsa get_historical_data same symbols, 1y                     (```tsv block, symbol + data JSON)
  trade.txt     EVDS get_series_data  monthly total exports & imports (USD)    (markdown table)
  portwatch.txt IMF PortWatch snapshot (JSON) from scripts/portwatch.py via GitHub Actions; SHIPPING uses it before live queries
  flights.txt   FLIGHT RADAR snapshot (JSON) from scripts/flights.py via GitHub Actions (adsb.lol + DHMİ)
  eco_core.txt  INFL/GDP extras (JSON) from scripts/ecocore.py via GitHub Actions (TÜİK + EVDS data already in makro/)
  asof.txt      update time shown in the header, e.g. 26.11.2026 14:30
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
IDS = ['rates', 'bills', 'pka', 'reserves', 'fx', 'crypto', 'usd', 'gold_hist', 'xu100_hist', 'bist', 'bist_quotes', 'bist_hist', 'us_quotes', 'inflation', 'cal_this', 'cal_next', 'watch', 'cal_global', 'cal_global_next', 'tech', 'xu100_daily', 'gainers', 'losers', 'bonds', 'linkers', 'coupons1', 'coupons2', 'polrates1', 'polrates2', 'nonres', 'funding', 'frn', 'frn_coupons', 'gcpi', 'gca', 'ggdp1', 'ggdp2', 'gq1', 'gq2', 'gq3', 'us_yh', 'etf_h', 'etf_h2', 'wgb', 'wgb_hist', 'cds', 'ratings', 'tr_ratings', 'news', 'futs1', 'futs2', 'struct', 'debt', 'ibs', 'mm_daily', 'mm_weekly', 'usmm', 'fxq1', 'fxq2', 'fxh1', 'fxh2', 'fxh3', 'reer', 'fx_long', 'mm_long', 'mm_sv', 'eco_long', 'eco_fin', 'drv_cpi', 'cbrt_targets', 'fxops', 'cmq1', 'cmq2', 'cmq3', 'cmh1', 'cmh2', 'cmh3', 'cmc_cl', 'cmc_bz', 'cmc_ng', 'fq1', 'fq2', 'fq3', 'fmm', 'fdebt', 'fd1', 'fd2', 'fd3', 'fd4', 'fd5', 'fd6', 'fund_all', 'etq1', 'etq2', 'etq3', 'etq4', 'etq5', 'etq6', 'etr5_1w', 'etr5_1m', 'etr5_3m', 'etr5_ytd', 'etr5_1y', 'etr6_1w', 'etr6_1m', 'etr6_3m', 'etr6_ytd', 'etr6_1y', 'etr1_1w', 'etr1_1m', 'etr1_3m', 'etr1_ytd', 'etr1_1y', 'etr2_1w', 'etr2_1m', 'etr2_3m', 'etr2_ytd', 'etr2_1y', 'etr3_1w', 'etr3_1m', 'etr3_3m', 'etr3_ytd', 'etr3_1y', 'etr4_1w', 'etr4_1m', 'etr4_3m', 'etr4_ytd', 'etr4_1y', 'wiq1', 'wiq2', 'wiq3', 'b30q1', 'b30q2', 'b30q3', 'bsq1', 'bsq2', 'wir1_1w', 'wir1_1m', 'wir1_ytd', 'wir1_1y', 'wir2_1w', 'wir2_1m', 'wir2_ytd', 'wir2_1y', 'wir3_1w', 'wir3_1m', 'wir3_ytd', 'wir3_1y', 'b30r1_1w', 'b30r1_1m', 'b30r1_ytd', 'b30r2_1w', 'b30r2_1m', 'b30r2_ytd', 'b30r3_1w', 'b30r3_1m', 'b30r3_ytd', 'eco_cpi', 'eco_act', 'eco_gdp', 'eco_ext', 'volq1', 'volq2', 'volh', 'spxd', 'futq', 'futs_spot', 'cr_rates', 'cr_loans', 'pmq1', 'pmq2', 'pmq3', 'pmqt', 'pmr1_1m', 'pmr1_ytd', 'pmr1_1y', 'pmr2_1m', 'pmr2_ytd', 'pmr2_1y', 'pmr3_1m', 'pmr3_ytd', 'pmr3_1y', 'pmrt_1m', 'pmrt_ytd', 'pm_house', 'bills_hist', 'rates_hist', 'kq', 'nav_q', 'nav_h', 'trade', 'kap', 'gundem', 'lig', 'heat_bist', 'heat_ndx', 'portwatch', 'cb_bs', 'usd_w', 'res_liq', 'liq_w', 'karayolu', 'bddk_liq', 'fc_hisse', 'fc_degisken', 'fc_katilim', 'fc_sepet', 'fc_serbest', 'fc_bes', 'fx_fwd', 'fx_path', 'fx_fwd_hist', 'kap_api', 'kap_cal', 'heat_bistx', 'heat_usx', 'metal_curve', 'band', 'fa_bist', 'fa_ndx', 'stories', 'flights', 'viop_idx', 'fa_sec_bist', 'fa_sec_ndx', 'cr_npl_type', 'cr_npl_sector', 'pm_rent', 'fund_hold_top', 'eco_core', 'ust_par', 'options', 'risk_hist', 'futbasis', 'hazine', 'mmdesk', 'mm_on', 'zk_w', 'ppk_poll', 'eurobond', 'eurobond_hist', 'corpbond', 'corpeuro', 'refrates', 'cpi_oktg', 'health', 'cds_hist', 'eq_idx', 'eq_sec', 'eq_br', 'eq_val', 'eq_long', 'eq_flow', 'fund_flow', 'fund_moves', 'cm_long']


# Large files that no first screen needs: left out of index.html and fetched when a panel first reads them (src/shim.js)
LAZY = ['portwatch', 'fund_all', 'fa_bist', 'options', 'kap_api', 'mm_on', 'hazine', 'risk_hist', 'mmdesk', 'cpi_oktg', 'eco_core', 'wgb_hist', 'corpbond', 'corpeuro', 'fx_long', 'mm_long', 'mm_sv', 'eco_long', 'eco_fin', 'drv_cpi', 'eq_idx', 'eq_sec', 'eq_br', 'eq_long', 'eq_flow', 'fund_flow', 'cm_long']


def read(p):
    return (ROOT / p).read_text(encoding='utf-8')


def twice():
    """Two scripts that register the same dash.draw name overwrite each other without a word: stop the build."""
    seen = {}
    for f in sorted((ROOT / 'src').glob('*.js')):
        for n in re.findall(r"dash\.draw\('([^']+)', *(?:\(|[a-zA-Z_]+ *=>)", f.read_text(encoding='utf-8')):
            if n in seen: raise SystemExit(f'dash.draw name used twice: {n} in {seen[n]} and {f.name}')
            seen[n] = f.name


twice()


def main():
    raw = {}
    for i in IDS:
        f = ROOT / 'data' / f'{i}.txt'
        raw[i] = f.read_text(encoding='utf-8') if f.exists() else ''
    # sanity checks so a bad fetch never replaces a good page
    if raw['rates'].count('\n|') < 20:
        sys.exit('rates.txt looks empty or malformed; not building')
    if raw['bills'].count('\n|') < 5:
        sys.exit('bills.txt looks empty or malformed; not building')
    asof = read('data/asof.txt').strip()

    part = read('src/template.html').replace('__ASOFD__', asof.split(' ')[0]).replace('__ASOFT__', asof.split(' ')[-1]).replace('__ASOF__', asof)
    style_start, style_end = part.index('<style>'), part.index('</style>') + len('</style>')
    style, body = part[style_start:style_end], (part[:style_start] + part[style_end:]).strip()
    data_js = 'window.TT_ASOF = ' + json.dumps(asof) + ';\nwindow.TT_RAW = ' + json.dumps({k: v for k, v in raw.items() if k not in LAZY}, ensure_ascii=False) + ';\nwindow.TT_LAZY = ' + json.dumps([k for k in LAZY if raw.get(k)]) + ';'
    safe = lambda s: s.replace('</script', '<\\/script')

    html = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ağababa Terminal</title>
{style}
<script>{read('vendor/d3.min.js')}</script>
<script>{safe(data_js)}</script>
<script>{read('src/shim.js')}</script>
</head>
<body>
{read('src/splash.html')}
<div id="dash-root">
{body}
</div>
<script>{read('src/charts.js')}</script>
<script>{read('src/logic.js')}</script>
<script>{read('src/draw.js')}</script>
<script>{read('src/fi.js')}</script>
<script>{read('src/fi2.js')}</script>
<script>{read('src/mm.js')}</script>
<script>{read('src/fx.js')}</script>
<script>{read('src/cmdty.js')}</script>
<script>{read('src/funds.js')}</script>
<script>{read('src/fundcat.js')}</script>
<script>{read('src/fundx.js')}</script>
<script>{read('src/fundhold.js')}</script>
<script>{read('src/eqeco.js')}</script>
<script>{read('src/ecocore.js')}</script>
<script>{read('src/dercr.js')}</script>
<script>{read('src/ois.js')}</script>
<script>{read('src/private.js')}</script>
<script>{read('src/overview.js')}</script>
<script>{read('src/mkt.js')}</script>
<script>{read('src/brief.js')}</script>
<script>{read('src/ship.js')}</script>
<script>{read('src/air.js')}</script>
<script>{read('src/ext.js')}</script>
<script>{read('src/news.js')}</script>
<script>{read('src/heat.js')}</script>
<script>{read('src/fa.js')}</script>
<script>{read('src/stockcard.js')}</script>
<script>{read('src/eqx.js')}</script>
<script>{read('src/cashflow.js')}</script>
<script>{read('src/faviews.js')}</script>
<script>{read('src/usall.js')}</script>
<script>{read('src/mpt.js')}</script>
<script>{read('src/mc.js')}</script>
<script>{read('src/bl.js')}</script>
<script>{read('src/etfall.js')}</script>
<script>{read('src/etfhold.js')}</script>
<script>{read('src/pol.js')}</script>
<script>{read('src/viopidx.js')}</script>
<script>{read('src/mm2.js')}</script>
<script>{read('src/crnpl.js')}</script>
<script>{read('src/pmrent.js')}</script>
<script>{read('src/tick.js')}</script>
<script>{read('src/reserve.js')}</script>
<script>{read('src/fxfwd.js')}</script>
<script>{read('src/metals.js')}</script>
<script>{read('src/autorefresh.js')}</script>
<script>{read('src/health.js')}</script>
<script>{read('src/band.js')}</script>
<script>{read('src/live.js')}</script>
<script>{read('src/fxstream.js')}</script>
<script>{read('src/kapapi.js')}</script>
<script>{read('src/makro.js')}</script>
<script>{read('src/pulse.js')}</script>
<script>{read('src/analiz.js')}</script>
<script>{read('src/acad.js')}</script>
<script>{read('src/vcr.js')}</script>
<script>{read('src/fcst.js')}</script>
<script>{read('src/cpim.js')}</script>
<script>{read('src/pfcore.js')}</script>
<script>{read('src/pfrisk.js')}</script>
<script>{read('src/pffact.js')}</script>
<script>{read('src/pfactv.js')}</script>
<script>{read('src/pfbt.js')}</script>
<script>{read('src/pfmacro.js')}</script>
<script>{read('src/pfalt.js')}</script>
<script>{read('src/pfetf.js')}</script>
<script>{read('src/qlib.js')}</script>
<script>{read('src/pricing.js')}</script>
<script>{read('src/pricing2.js')}</script>
<script>{read('src/pricing3.js')}</script>
<script>{read('src/carry.js')}</script>
<script>{read('src/frn.js')}</script>
<script>{read('src/rctest.js')}</script>
<script>{read('src/bonddesk.js')}</script>
<script>{read('src/today.js')}</script>
<script>{read('src/corpbond.js')}</script>
<script>{read('src/corpeuro.js')}</script>
<script>{read('src/pricing4.js')}</script>
<script>{read('src/treasury.js')}</script>
<script>{read('src/mmdesk.js')}</script>
<script>{read('src/horizon.js')}</script>
<script>{read('src/hztest.js')}</script>
<script>{read('src/book.js')}</script>
<script>{read('src/alerts.js')}</script>
<script>{read('src/fxpath.js')}</script>
<script>{read('src/mmx.js')}</script>
<script>{read('src/dvx.js')}</script>
<script>{read('src/ecx.js')}</script>
<script>{read('src/eqd.js')}</script>
<script>{read('src/fux.js')}</script>
<script>{read('src/crx.js')}</script>
<script>{read('src/cmx.js')}</script>
<script>{read('src/views.js')}</script>
<script>{read('src/trade.js')}</script>
<script>{read('src/fly.js')}</script>
<script>{read('src/fill.js')}</script>
<script>{read('src/nav.js')}</script>
</body>
</html>
'''
    # the embedded makro page (TCMB / BDDK / TBB) is cached by the browser independently of this page: version its URL by content
    import hashlib
    try:
        mv = hashlib.sha1((ROOT / 'makro' / 'index.html').read_bytes()).hexdigest()[:10]
        html = html.replace('data-src="makro/index.html#', f'data-src="makro/index.html?v={mv}#')
    except OSError:
        pass
    # data/manifest.txt: content hash of every embedded data file + one hash of everything else (code, styles, markup).
    # Open pages poll it (src/autorefresh.js), download only the files whose hash changed and swap them in without a reload.
    sha = lambda s: hashlib.sha1(s.encode('utf-8')).hexdigest()[:12]
    shell = json.dumps(LAZY) + html.replace(safe(data_js), '').replace(asof, '').replace(asof.split(' ')[0], '').replace('>' + asof.split(' ')[-1] + '<', '><')
    man = json.dumps({'asof': asof, 'code': sha(shell), 'files': {k: sha(v) for k, v in raw.items() if v}}, separators=(',', ':'))
    html = html.replace("window.TT_ASOF = ", 'window.TT_MAN = ' + man + ';\nwindow.TT_ASOF = ', 1)
    (ROOT / 'data' / 'manifest.txt').write_text(man, encoding='utf-8')
    (ROOT / 'index.html').write_text(html, encoding='utf-8')
    print('index.html built,', len(html), 'bytes, as of', asof)


if __name__ == '__main__':
    main()
