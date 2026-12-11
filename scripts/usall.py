#!/usr/bin/env python3
"""All US-listed common stocks (NASDAQ, NYSE, NYSE American; small caps included, market cap ≥ $50 mn) from
TradingView's scanner, for Equities › HMAP › US all, the Markowitz portfolio builder and A · ANALYSIS (DCF / VCR).

Outputs
  data/usall.json     price, returns (1D/1W/1M/3M/YTD/1Y), market cap, volume, RSI, technical rating, P/E, P/B, dividend
                      yield, beta, 52-week range, sector and industry per stock. Pushed by the workflow to the `usall`
                      branch (one commit, force-pushed) so the frequent refresh does not grow the main branch; the page
                      reads it from raw.githubusercontent.com.
  data/uni_usall.txt  symbol, name, exchange, sector, cap bucket: the universe list (main branch, daily) used by
                      dcfdata.py (statements → DCF / VCR) and pxweek.py (weekly prices → Markowitz).
Usage: usall.py [--uni]   (--uni also rewrites uni_usall.txt)
"""
import datetime as dt
import json
import pathlib
import sys
import time

import requests

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Content-Type': 'application/json'}
URL = 'https://scanner.tradingview.com/america/scan'
MIN_CAP = 50e6
# output key -> candidate scanner fields (the first one the scanner accepts is used)
COLS = {
    'n': ['description'], 'x': ['exchange'], 'sec': ['sector'], 'ind': ['industry'], 'px': ['close'], 'd1': ['change'],
    'w1': ['Perf.W'], 'm1': ['Perf.1M'], 'm3': ['Perf.3M'], 'ytd': ['Perf.YTD'], 'y1': ['Perf.Y'], 'mc': ['market_cap_basic'],
    'vol': ['volume'], 'rv': ['relative_volume_10d_calc'], 'rsi': ['RSI'], 'tr': ['Recommend.All'], 'ma': ['Recommend.MA'],
    'pe': ['price_earnings_ttm'], 'pb': ['price_book_fq', 'price_book_ratio'], 'dy': ['dividends_yield_current', 'dividend_yield_recent'],
    'bt': ['beta_1_year'], 'hi': ['price_52_week_high', 'High.All'], 'lo': ['price_52_week_low', 'Low.All'], 'ty': ['typespecs'],
}


def scan(cols, rng=(0, 8000), filt=True):
    body = {'columns': cols, 'range': list(rng), 'sort': {'sortBy': 'market_cap_basic', 'sortOrder': 'desc'}, 'markets': ['america'],
            'symbols': {'query': {'types': []}, 'tickers': []}, 'options': {'lang': 'en'}}
    if filt:
        body['filter'] = [{'left': 'type', 'operation': 'equal', 'right': 'stock'},
                          {'left': 'exchange', 'operation': 'in_range', 'right': ['NASDAQ', 'NYSE', 'AMEX']},
                          {'left': 'market_cap_basic', 'operation': 'egreater', 'right': MIN_CAP},
                          {'left': 'is_primary', 'operation': 'equal', 'right': True}]
    for a in range(3):
        try:
            r = requests.post(URL, headers=H, json=body, timeout=90)
            if r.status_code == 200:
                return r.json()
            print(f'scan HTTP {r.status_code}: {r.text[:200]}', file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f'scan: {e}', file=sys.stderr)
        time.sleep(3 * (a + 1))
    return None


def valid():
    ok = {}
    for k, cands in COLS.items():
        for c in cands:
            j = scan([c], (0, 3))
            if j and j.get('data'):
                ok[k] = c
                break
        time.sleep(0.2)
    return ok


def cap_bucket(mc):
    return 'mega' if mc >= 200e9 else 'large' if mc >= 10e9 else 'mid' if mc >= 2e9 else 'small' if mc >= 300e6 else 'micro'


def main():
    ok = valid()
    if 'px' not in ok or 'mc' not in ok:
        print('scanner fields unavailable', file=sys.stderr)
        sys.exit(1)
    keys = list(ok)
    j = scan([ok[k] for k in keys])
    if not j:
        sys.exit(1)
    rows = []
    for it in j.get('data', []):
        ex, sym = (it.get('s') or ':').split(':', 1)
        v = dict(zip(keys, it.get('d') or []))
        ty = v.pop('ty', None) or []
        if isinstance(ty, list) and ty and not any(t in ('common', 'dr') for t in ty):  # common shares and ADRs; skip preferreds, units, warrants, funds
            continue
        if not v.get('px') or not v.get('mc'):
            continue
        v['s'] = sym.replace('/', '.')
        v['cap'] = cap_bucket(v['mc'])
        rows.append({k: (round(x, 4) if isinstance(x, float) else x) for k, x in v.items() if x is not None and x != ''})
    now = dt.datetime.now(TZ)
    out = {'asof': now.strftime('%Y-%m-%d %H:%M'), 'source': 'TradingView scanner (america): NASDAQ, NYSE, NYSE American common stocks, market cap ≥ $50 mn',
           'fields': {k: ok[k] for k in keys}, 'rows': rows}
    (D / 'usall.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    if '--uni' in sys.argv:
        lines = [f'updated: {now:%Y-%m-%d}', 'symbol\tname\texchange\tsector\tcap']
        for r in rows:
            lines.append('\t'.join([r['s'], str(r.get('n', '')).replace('\t', ' '), str(r.get('x', '')), str(r.get('sec', '')), r['cap']]))
        (D / 'uni_usall.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    caps = {}
    for r in rows:
        caps[r['cap']] = caps.get(r['cap'], 0) + 1
    print(f'usall: {len(rows)} stocks ' + ' '.join(f'{k}={v}' for k, v in sorted(caps.items())) + f' · fields {len(ok)}/{len(COLS)}')


if __name__ == '__main__':
    main()
