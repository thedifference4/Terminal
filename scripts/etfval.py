#!/usr/bin/env python3
"""ETF fundamentals for A · ANALYSIS › VCR › ETF: holdings-weighted valuation (P/E, P/B, P/S, P/CF, 3-year earnings growth),
top-10 holdings, sector weights, asset mix, bond duration / credit quality, expense ratio, yield, beta and returns.

Universe: every ETF of data/etfall.json (scripts/etfall.py): US-listed from Yahoo Finance's fund modules (quoteSummary:
topHoldings, fundProfile, summaryDetail, defaultKeyStatistics, through yfinance's cookie/crumb session); Borsa İstanbul
ETFs carry the scanner fields only (Yahoo has no fund data for them). The page computes the look-through value creation
(holdings' ROIC vs WACC) from data/dcf/vc.json.

Incremental with a time budget (ETFV_BUDGET_MIN, default 30): ETFs without data first, then those older than 6 days.
Writes data/dcf/etfv.json.
"""
import datetime as dt
import json
import os
import pathlib
import sys
import time

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
OUT = D / 'dcf' / 'etfv.json'
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(TZ)
URL = 'https://query2.finance.yahoo.com/v10/finance/quoteSummary/'
MODS = 'topHoldings,fundProfile,summaryDetail,defaultKeyStatistics,quoteType'


def raw(v):
    if isinstance(v, dict):
        v = v.get('raw')
    return round(v, 6) if isinstance(v, float) else v


def parse(j):
    r = ((j or {}).get('quoteSummary') or {}).get('result') or []
    if not r:
        return None
    r = r[0]
    th, fp, sd, ks, qt = (r.get(k) or {} for k in ('topHoldings', 'fundProfile', 'summaryDetail', 'defaultKeyStatistics', 'quoteType'))
    eq, bd = th.get('equityHoldings') or {}, th.get('bondHoldings') or {}
    fe = fp.get('feesExpensesInvestment') or {}
    o = {
        'n': qt.get('longName') or qt.get('shortName'), 'cat': fp.get('categoryName'), 'fam': fp.get('family'),
        'er': raw(fe.get('annualReportExpenseRatio')), 'to': raw(fe.get('annualHoldingsTurnover')),
        'aum': raw(sd.get('totalAssets')) or raw(ks.get('totalAssets')), 'yld': raw(sd.get('yield')), 'beta': raw(ks.get('beta3Year')),
        'ytd': raw(ks.get('ytdReturn')), 'r3': raw(ks.get('threeYearAverageReturn')), 'r5': raw(ks.get('fiveYearAverageReturn')),
        'inc': (dt.datetime.fromtimestamp(raw(ks.get('fundInceptionDate')), dt.timezone.utc).strftime('%Y-%m-%d') if isinstance(raw(ks.get('fundInceptionDate')), (int, float)) else None),
        'pos': {k: raw(th.get(k + 'Position')) for k in ('stock', 'bond', 'cash', 'other', 'preferred', 'convertible') if raw(th.get(k + 'Position')) is not None},
        'eq': {k2: raw(eq.get(k)) for k, k2 in (('priceToEarnings', 'pe'), ('priceToBook', 'pb'), ('priceToSales', 'ps'), ('priceToCashflow', 'pcf'), ('medianMarketCap', 'mcap'), ('threeYearEarningsGrowth', 'g3')) if raw(eq.get(k)) is not None},
        'bd': {k2: raw(bd.get(k)) for k, k2 in (('duration', 'dur'), ('maturity', 'mat'), ('creditQuality', 'cq')) if raw(bd.get(k)) is not None},
        'sec': {k: raw(v) for x in (th.get('sectorWeightings') or []) for k, v in x.items() if raw(v)},
        'rat': {k: raw(v) for x in (th.get('bondRatings') or []) for k, v in x.items() if raw(v)},
        'top': [[h.get('symbol') or '', (h.get('holdingName') or '')[:60], raw(h.get('holdingPercent'))] for h in (th.get('holdings') or [])],
    }
    # Yahoo's fund "priceToEarnings" etc. are reciprocals (earnings, book, sales, cash-flow yields): turn them into multiples
    for k in ('pe', 'pb', 'ps', 'pcf'):
        x = o['eq'].get(k)
        if isinstance(x, (int, float)):
            if x > 0:
                o['eq'][k] = round(1 / x, 3)
            else:
                o['eq'].pop(k)
    return {k: v for k, v in o.items() if v not in (None, {}, [], '')}


def main():
    from yfinance.data import YfData
    yd = YfData()
    try:
        old = json.loads(OUT.read_text())
    except Exception:  # noqa: BLE001
        old = {'rows': {}}
    rows = old.get('rows') or {}
    try:
        etf = json.loads((D / 'etfall.json').read_text())['rows']
    except Exception as e:  # noqa: BLE001
        print(f'etfall.json: {e}', file=sys.stderr)
        sys.exit(1)
    by = {r['s']: r for r in etf}
    for s in list(rows):          # ETFs that left the universe
        if s not in by:
            rows.pop(s)
    for r in etf:                 # scanner fields for every ETF (BIST ones keep only these)
        x = rows.setdefault(r['s'], {})
        x.update({'m': r['m'], 'cls': r.get('cls'), 'iss': r.get('iss'), 'px': r.get('px'), 'aum_tv': r.get('aum'), 'er_tv': r.get('er'), 'y1': r.get('y1'), 'ytd_tv': r.get('ytd')})
        x.setdefault('n', r.get('n'))
    cut = (NOW - dt.timedelta(days=6)).strftime('%Y-%m-%d')
    todo = [r['s'] for r in etf if r['m'] == 'etf']
    todo.sort(key=lambda s: (rows[s].get('t') or '0000', -(by[s].get('aum') or 0)))
    todo = [s for s in todo if (rows[s].get('t') or '0000') < cut]
    budget = float(os.environ.get('ETFV_BUDGET_MIN', '30')) * 60
    t0, n, ok, fail = time.time(), 0, 0, 0
    for s in todo:
        if time.time() - t0 > budget:
            print('etfval: time budget reached')
            break
        n += 1
        o = None
        for a in range(2):
            try:
                resp = yd.get(URL + s.replace('.', '-'), params={'modules': MODS, 'corsDomain': 'finance.yahoo.com', 'formatted': 'false', 'symbol': s}, timeout=30)
                if resp.status_code == 200:
                    o = parse(resp.json())
                    break
                if resp.status_code == 404:
                    break
                time.sleep(3 * (a + 1))
            except Exception as e:  # noqa: BLE001
                if fail < 5:
                    print(f'  {s}: {e}', file=sys.stderr)
                time.sleep(2)
        rows[s]['t'] = NOW.strftime('%Y-%m-%d')
        if o:
            rows[s].update(o)
            ok += 1
        else:
            fail += 1
        time.sleep(0.25)
    out = {'asof': NOW.strftime('%Y-%m-%d %H:%M'), 'source': 'Yahoo Finance fund modules (US-listed ETFs) · TradingView scanner (all, incl. BIST)', 'rows': dict(sorted(rows.items()))}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    have = sum(1 for x in rows.values() if x.get('top') or x.get('eq'))
    print(f'etfval: {n} requested, {ok} with fund data, {fail} without · {have}/{len(rows)} ETFs with holdings or valuation · {OUT.stat().st_size // 1024} kB')


if __name__ == '__main__':
    main()
