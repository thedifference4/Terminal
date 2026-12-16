#!/usr/bin/env python3
"""Every Borsa İstanbul stock (all markets: Yıldız, Ana, Alt, plus every symbol of the BIST lists the site follows) from
TradingView's scanner (turkey), for the mobile app's Stocks tab: price, returns (1D/1W/1M/3M/YTD/1Y), market cap,
volume, RSI, technical rating, P/E, P/B, dividend yield, 52-week range, sector.

Writes data/bistall.json. The heatmap workflow pushes it, with data/usall.json, to the `usall` branch during the BIST
session; the app reads it from raw.githubusercontent.com.
"""
import datetime as dt
import json
import pathlib
import sys
import time

import requests

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
URL = 'https://scanner.tradingview.com/turkey/scan'
H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Content-Type': 'application/json'}
COLS = {
    'n': ['description'], 'sec': ['sector'], 'ind': ['industry'], 'px': ['close'], 'd1': ['change'], 'w1': ['Perf.W'], 'm1': ['Perf.1M'],
    'm3': ['Perf.3M'], 'ytd': ['Perf.YTD'], 'y1': ['Perf.Y'], 'mc': ['market_cap_basic'], 'vol': ['volume'], 'rv': ['relative_volume_10d_calc'],
    'rsi': ['RSI'], 'tr': ['Recommend.All'], 'ma': ['Recommend.MA'], 'pe': ['price_earnings_ttm'], 'pb': ['price_book_fq', 'price_book_ratio'],
    'dy': ['dividends_yield_current', 'dividend_yield_recent'], 'hi': ['price_52_week_high'], 'lo': ['price_52_week_low'], 'ty': ['typespecs'],
}


def post(body):
    for a in range(3):
        try:
            r = requests.post(URL, headers=H, json=body, timeout=90)
            if r.status_code == 200:
                return r.json()
            print(f'HTTP {r.status_code}: {r.text[:160]}', file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(e, file=sys.stderr)
        time.sleep(3 * (a + 1))
    return None


def filt():
    return [{'left': 'type', 'operation': 'equal', 'right': 'stock'}, {'left': 'exchange', 'operation': 'equal', 'right': 'BIST'}]


def valid():
    ok = {}
    for k, cands in COLS.items():
        for c in cands:
            j = post({'columns': [c], 'range': [0, 2], 'filter': filt(), 'markets': ['turkey']})
            if j and j.get('data') is not None and 'error' not in j:
                ok[k] = c
                break
    return ok


def followed():
    out = set()
    for f in ('uni_bist.txt', 'uni_bistx.txt'):
        p = D / f
        if p.exists():
            out |= {ln.split('\t')[0].strip() for ln in p.read_text(encoding='utf-8').splitlines()[2:] if ln.strip()}
    return out


def main():
    ok = valid()
    if 'px' not in ok:
        print('scanner fields unavailable', file=sys.stderr)
        sys.exit(1)
    keys = list(ok)
    j = post({'columns': [ok[k] for k in keys], 'filter': filt(), 'markets': ['turkey'], 'range': [0, 1500],
              'sort': {'sortBy': ok.get('mc', 'volume'), 'sortOrder': 'desc'}, 'options': {'lang': 'tr'}}) or {}
    rows, seen = [], set()
    for it in j.get('data') or []:
        sym = (it.get('s') or ':').split(':', 1)[1]
        v = dict(zip(keys, it.get('d') or []))
        ty = v.pop('ty', None)
        if isinstance(ty, list) and ty and not any(t in ('common', 'preferred') for t in ty) and sym not in followed():
            continue  # rights, warrants, funds
        if not v.get('px') or sym in seen:
            continue
        seen.add(sym)
        v = {k: (round(x, 4) if isinstance(x, float) else x) for k, x in v.items() if x is not None and x != ''}
        v['s'] = sym
        rows.append(v)
    miss = sorted(followed() - seen)
    if miss:
        k2 = post({'columns': [ok[k] for k in keys], 'symbols': {'tickers': ['BIST:' + m for m in miss], 'query': {'types': []}}}) or {}
        for it in k2.get('data') or []:
            sym = (it.get('s') or ':').split(':', 1)[1]
            v = dict(zip(keys, it.get('d') or [])); v.pop('ty', None)
            if v.get('px') and sym not in seen:
                v = {k: (round(x, 4) if isinstance(x, float) else x) for k, x in v.items() if x is not None and x != ''}
                v['s'] = sym; rows.append(v); seen.add(sym)
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))
    (D / 'bistall.json').write_text(json.dumps({'asof': now.strftime('%Y-%m-%d %H:%M'), 'source': 'TradingView scanner (turkey): every Borsa İstanbul stock', 'rows': rows},
                                               ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'bistall: {len(rows)} stocks · followed but missing: {sorted(followed() - seen)[:15]}')


if __name__ == '__main__':
    main()
