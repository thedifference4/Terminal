#!/usr/bin/env python3
"""ETF universe for the portfolio tools (Markowitz, Monte Carlo, Black-Litterman) and Funds & ETFs › ETFA.

US-listed ETFs from TradingView's public scanner (america): every ETF with assets ≥ $300 mn (by AUM when the scanner
gives it, else the ~1,200 most traded), plus every ETF the Funds & ETFs pages already follow (data/etq*.txt and the
bond / credit / alternatives proxies), and Borsa İstanbul ETFs (scanner turkey). Fields are probed one by one; an
unknown field is dropped instead of failing the request.

Writes data/etfall.json (rows: s symbol, n name, x exchange, m 'etf' (US, USD) | 'bist' (BIST, TRY), aum, er expense
ratio %, cls asset class, foc focus, px, d1, w1, m1, m3, ytd, y1, dy, vol) and data/uni_etf.txt (symbol, name, market,
class). Weekly price history: scripts/pxweek.py (data/pxw/etf/, BIST ETFs in data/pxw/bist/).
"""
import datetime as dt
import json
import pathlib
import re
import sys
import time

import requests

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', 'Content-Type': 'application/json'}
MIN_AUM = 300e6
COLS = {
    'n': ['description'], 'x': ['exchange'], 'px': ['close'], 'd1': ['change'], 'w1': ['Perf.W'], 'm1': ['Perf.1M'], 'm3': ['Perf.3M'],
    'ytd': ['Perf.YTD'], 'y1': ['Perf.Y'], 'vol': ['volume'], 'aum': ['aum', 'assets_under_management', 'fund_total_assets'],
    'er': ['expense_ratio', 'nav_expense_ratio', 'fund_expense_ratio'], 'cls': ['asset_class', 'fund_asset_class'],
    'foc': ['focus', 'fund_focus', 'category', 'fund_category'], 'dy': ['dividends_yield_current', 'dividend_yield_recent', 'dividends_yield'],
    'iss': ['issuer', 'fund_issuer', 'brand'], 'ty': ['typespecs'],
}
# ETFs the Funds & ETFs pages (bond, credit, alternatives, shipping panels) use besides data/etq*.txt
EXTRA = ['TLT', 'IEF', 'SHY', 'SHV', 'BIL', 'SGOV', 'GOVT', 'AGG', 'BND', 'LQD', 'HYG', 'JNK', 'EMB', 'EMLC', 'TIP', 'MBB', 'CMBS',
         'JAAA', 'BKLN', 'SRLN', 'FLOT', 'VCIT', 'VCSH', 'IGSB', 'BNDX', 'BWX', 'MUB', 'VNQ', 'IFRA', 'IGF', 'IPO', 'BDRY', 'BWET',
         'PFF', 'BIZD', 'PSP', 'GDX', 'GDXJ', 'IAU', 'DBC', 'PDBC', 'UNG', 'CPER', 'VIG', 'DGRO', 'QUAL', 'USMV', 'SPLV', 'RSP', 'VO',
         'VB', 'IJH', 'IJR', 'IWD', 'IWF', 'IWB', 'IVV', 'VOO', 'DIA', 'MDY', 'EWH', 'EIS', 'ARGT', 'GREK', 'EIDO', 'EPHE', 'THD', 'EWS', 'EWM']


def post(market, body):
    for a in range(3):
        try:
            r = requests.post(f'https://scanner.tradingview.com/{market}/scan', headers=H, json=body, timeout=90)
            if r.status_code == 200:
                return r.json()
            print(f'{market} HTTP {r.status_code}: {r.text[:160]}', file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f'{market}: {e}', file=sys.stderr)
        time.sleep(3 * (a + 1))
    return None


def etf_filter():
    return [{'left': 'type', 'operation': 'equal', 'right': 'fund'}, {'left': 'typespecs', 'operation': 'has', 'right': ['etf']}]


def valid(market):
    ok = {}
    for k, cands in COLS.items():
        for c in cands:
            j = post(market, {'columns': [c], 'range': [0, 3], 'filter': etf_filter(), 'markets': [market]})
            if j and j.get('data') is not None and 'error' not in j:
                ok[k] = c
                break
            time.sleep(0.2)
    return ok


# TradingView gives the asset class as an id; ids learned from anchors (SPY, BND, GLD, IBIT, QAI, AOR). Focus is a bare
# number and is dropped; unknown ids are labelled from an anchor ETF of the same id, else 'Diğer'.
CLS = {'c05f85d35d1cd0be6ebb2af4be16e06a': 'Hisse', 'b6e443a6c4a8a2e7918c5dbf3d45c796': 'Sabit getiri', '8fe80395f389e29e3ea42210337f0350': 'Emtia',
       '1af0389838508d7016a9841eb6273962': 'Kripto & döviz', '4071518f1736a5a43dae51b47590322f': 'Alternatif', 'b090e99b8d95f5837ec178c2d3d3fc50': 'Çok varlıklı'}


def num(v):
    return round(v, 4) if isinstance(v, float) else v


def scan(market, ok, rng, sort):
    keys = list(ok)
    body = {'columns': [ok[k] for k in keys], 'filter': etf_filter(), 'markets': [market], 'range': list(rng),
            'sort': {'sortBy': sort, 'sortOrder': 'desc'}, 'options': {'lang': 'en'}}
    j = post(market, body)
    return keys, (j or {}).get('data') or []


def rows_of(keys, data, m):
    out = {}
    for it in data:
        ex, sym = (it.get('s') or ':').split(':', 1)
        v = dict(zip(keys, it.get('d') or []))
        v.pop('ty', None)
        if not v.get('px'):
            continue
        v = {k: num(x) for k, x in v.items() if x is not None and x != ''}
        v.pop('foc', None)
        if 'cls' in v:
            v['cls'] = CLS.get(v['cls'], v['cls'] if not re.fullmatch(r'[0-9a-f]{32}', str(v['cls'])) else 'Diğer')
        v['s'] = sym.replace('/', '.')
        v['m'] = m
        v.setdefault('x', ex)
        out.setdefault(v['s'], v)
    return out


def followed():
    s = set(EXTRA)
    for p in D.glob('etq*.txt'):
        for line in p.read_text(encoding='utf-8').splitlines():
            if line.startswith('symbols:'):
                s |= {x.strip() for x in line[8:].split(',') if x.strip()}
    return {x for x in s if re.fullmatch(r'[A-Z0-9.]{1,6}', x)}


def returns(keep, tr):
    """1W, 1M, 3M, YTD and 1Y from Yahoo's dividend-adjusted daily closes, from the close on or before the same calendar day:
    the definition of the ETF monitor. TradingView's Perf.* fields start from an opening price and leave dividends out.
    Counted back from today's Istanbul date, as scripts/market.py does."""
    import pandas as pd
    import yfinance as yf
    want = [(r, s.replace('.', '-')) for s, r in keep.items()] + [(r, s + '.IS') for s, r in tr.items()]
    done = 0
    for i in range(0, len(want), 150):
        part = want[i:i + 150]
        try:
            df = yf.download([t for _, t in part], period='13mo', interval='1d', auto_adjust=True, progress=False, group_by='ticker', threads=8)
        except Exception as e:  # noqa: BLE001
            print(f'yahoo batch {i}: {e}', file=sys.stderr)
            continue
        for r, t in part:
            try:
                s = df[t]['Close'].dropna()
            except Exception:  # noqa: BLE001
                continue
            if len(s) < 3 or abs(float(s.iloc[-1]) / r['px'] - 1) > 0.2:   # not the same instrument, or a split only one side knows
                continue
            s.index = pd.to_datetime(s.index).tz_localize(None).normalize()
            end = s.index[-1]
            if (dt.datetime.now() - end).days > 7:
                continue
            day = pd.Timestamp(dt.datetime.now(TZ).date())
            wk = s[s.index <= day - pd.Timedelta(days=7)]   # broken Yahoo history (GMSTR: a unit split shown as +792% in a week)
            if len(wk) and r.get('w1') is not None and abs((float(s.iloc[-1]) / float(wk.iloc[-1]) - 1) * 100 - r['w1']) > 30:
                continue
            at = {'w1': day - pd.Timedelta(days=7), 'm1': day - pd.DateOffset(months=1), 'm3': day - pd.DateOffset(months=3),
                  'ytd': pd.Timestamp(day.year - 1, 12, 31), 'y1': day - pd.DateOffset(years=1)}
            for k, d in at.items():
                p = s[s.index <= d]
                if len(p):
                    r[k] = round((float(s.iloc[-1]) / float(p.iloc[-1]) - 1) * 100, 4)
                else:
                    r.pop(k, None)   # listed later than that
            r['rs'] = 1
            done += 1
        time.sleep(1)
    print(f'returns from daily closes: {done}/{len(want)}')
    return done


def main():
    ok = valid('america')
    if 'px' not in ok:
        print('america: scanner fields unavailable', file=sys.stderr)
        sys.exit(1)
    print('america fields: ' + ', '.join(f'{k}={v}' for k, v in ok.items()))
    keys, data = scan('america', ok, (0, 4000), ok.get('aum', 'volume'))
    us = rows_of(keys, data, 'etf')
    if 'aum' in ok:
        keep = {s: r for s, r in us.items() if (r.get('aum') or 0) >= MIN_AUM}
    else:  # no AUM field: the most traded (dollar volume)
        keep = dict(sorted(us.items(), key=lambda kv: -(kv[1].get('vol') or 0) * (kv[1].get('px') or 0))[:1200])
    # over-the-counter lines of foreign funds (…F tickers): not US-listed, days without a trade, so their returns mean little
    keep = {s: r for s, r in keep.items() if r.get('x') != 'OTC'}
    miss = sorted(followed() - set(keep))
    for s in miss:
        if s in us:
            keep[s] = us[s]
    miss = sorted(followed() - set(keep))
    if miss:  # followed ETFs outside the scan range: by ticker
        tk = [f'{ex}:{m}' for m in miss for ex in ('AMEX', 'NASDAQ', 'NYSE', 'CBOE')]
        j = post('america', {'columns': [ok[k] for k in keys], 'symbols': {'tickers': tk, 'query': {'types': []}}})
        keep.update({s: r for s, r in rows_of(keys, (j or {}).get('data') or [], 'etf').items() if s not in keep})
    okt = valid('turkey')
    tr = {}
    if 'px' in okt:
        k2, d2 = scan('turkey', okt, (0, 300), 'volume')
        tr = rows_of(k2, d2, 'bist')
    try:
        returns(keep, tr)
    except Exception as e:  # noqa: BLE001  (TradingView's figures stay)
        print(f'returns: {e}', file=sys.stderr)
    rows = sorted(list(keep.values()) + list(tr.values()), key=lambda r: (r['m'] != 'etf', -(r.get('aum') or 0), -(r.get('vol') or 0)))
    now = dt.datetime.now(TZ)
    out = {'asof': now.strftime('%Y-%m-%d %H:%M'), 'source': 'TradingView scanner: US-listed ETFs (assets ≥ $300 mn + ETFs followed in Funds & ETFs), Borsa İstanbul ETFs',
           'fields': {**ok}, 'rows': rows}
    (D / 'etfall.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    lines = [f'updated: {now:%Y-%m-%d}', 'symbol\tname\tmarket\tclass']
    for r in rows:
        lines.append('\t'.join([r['s'], str(r.get('n', '')).replace('\t', ' '), r['m'], str(r.get('cls', ''))]))
    (D / 'uni_etf.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'etfall: {len(keep)} US ETFs, {len(tr)} BIST ETFs · followed but not found: {sorted(followed() - set(keep))[:20]}')


if __name__ == '__main__':
    main()
