#!/usr/bin/env python3
"""data/options.txt: listed option chains (Yahoo Finance via yfinance) for DERIVATIVES > OMON / OVDV, and
data/risk_hist.txt: one year of daily closes for the MARS risk factors.

options.txt is JSON: {"asof": "...", "und": {SYM: {"spot": x, "exps": [{"exp": "YYYY-MM-DD", "c": [[K, bid, ask, last, vol, oi, yiv]], "p": [...]}]}}}
Strikes are kept between 75% and 125% of spot; up to 8 expiries per underlying (nearest weeklies, then monthlies to ~1 year).
Implied vols and Greeks are recomputed in the browser; Yahoo's own IV (yiv) is kept for comparison.
A file is rewritten only when its fetch succeeded, so a blocked source never wipes good data."""
import datetime as dt
import json
import math
import pathlib
import sys

import yfinance as yf

ROOT = pathlib.Path(__file__).resolve().parent.parent
OPT = ROOT / 'data' / 'options.txt'
RISK = ROOT / 'data' / 'risk_hist.txt'
UNDS = ['SPY', 'QQQ', 'IWM', 'GLD', 'TLT']
FACTORS = ['SPY', 'QQQ', 'IWM', 'EEM', 'TLT', 'IEF', 'HYG', 'LQD', 'EMB', 'GLD', 'GC=F', 'CL=F', 'EURUSD=X', 'USDTRY=X', 'EURTRY=X', 'XU100.IS', '^TNX', '^IRX']
NOW = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')


def f(x, d=4):
    try:
        v = float(x)
        return None if math.isnan(v) or math.isinf(v) else round(v, d)
    except (TypeError, ValueError):
        return None


def pick_expiries(exps):
    today = dt.date.today()
    ds = sorted(dt.date.fromisoformat(e) for e in exps)
    ds = [d for d in ds if 2 <= (d - today).days <= 400]
    near = ds[:3]
    monthly = [d for d in ds if 15 <= d.day <= 21 and d.weekday() == 4 and d not in near]  # third Fridays
    out, last = list(near), None
    for d in monthly:
        if last is None or (d - last).days >= 25:
            out.append(d)
            last = d
    return [d.isoformat() for d in sorted(set(out))][:8]


def chains():
    out = {}
    for s in UNDS:
        try:
            t = yf.Ticker(s)
            h = t.history(period='5d')
            spot = f(h['Close'].iloc[-1]) if len(h) else None
            if not spot:
                continue
            exps = []
            for e in pick_expiries(t.options):
                ch = t.option_chain(e)
                rows = {}
                for side, df in (('c', ch.calls), ('p', ch.puts)):
                    df = df[(df['strike'] >= 0.75 * spot) & (df['strike'] <= 1.25 * spot)]
                    rows[side] = [[f(r.strike), f(r.bid), f(r.ask), f(r.lastPrice), int(r.volume) if r.volume == r.volume and r.volume is not None else 0,
                                   int(r.openInterest) if r.openInterest == r.openInterest and r.openInterest is not None else 0, f(r.impliedVolatility)] for r in df.itertuples()]
                if rows['c'] or rows['p']:
                    exps.append({'exp': e, **rows})
            if exps:
                out[s] = {'spot': spot, 'exps': exps}
                print(s, spot, len(exps), 'expiries')
        except Exception as e:  # noqa: BLE001
            print(f'{s}: {str(e)[:120]}', file=sys.stderr)
    return out


def history():
    out = {}
    for s in FACTORS:
        try:
            h = yf.Ticker(s).history(period='1y', interval='1d')
            pts = [[d.strftime('%Y-%m-%d'), f(c, 6)] for d, c in zip(h.index, h['Close']) if f(c) is not None]
            if len(pts) > 100:
                out[s] = pts
        except Exception as e:  # noqa: BLE001
            print(f'hist {s}: {str(e)[:120]}', file=sys.stderr)
    return out


def main():
    c = chains()
    if len(c) >= 2:
        OPT.write_text(json.dumps({'asof': NOW, 'source': 'Yahoo Finance via yfinance (scripts/options.py)', 'und': c}, separators=(',', ':')), encoding='utf-8')
    else:
        print('too few option chains; options.txt kept', file=sys.stderr)
    h = history()
    if len(h) >= 8:
        RISK.write_text(json.dumps({'asof': NOW, 'source': 'Yahoo Finance daily closes via yfinance (scripts/options.py)', 'series': h}, separators=(',', ':')), encoding='utf-8')
    else:
        print('too few risk series; risk_hist.txt kept', file=sys.stderr)
    return 0


if __name__ == '__main__':
    sys.exit(main())
