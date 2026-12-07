#!/usr/bin/env python3
"""data/options.txt: listed option chains (Yahoo Finance via yfinance) for DERIVATIVES > OMON / OVDV, 
data/risk_hist.txt: one year of daily closes for the MARS risk factors, and
data/futbasis.txt: a same-minute snapshot of CME index/FX futures (front and next quarterly contract) and their cash
markets for DERIVATIVES > FMON, taken during the US session so basis and calendar-spread carry are not distorted by
comparing a live future with a stale cash close.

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
FUTB = ROOT / 'data' / 'futbasis.txt'
UNDS = ['SPY', 'QQQ', 'IWM', 'GLD', 'TLT']
FACTORS = ['SPY', 'QQQ', 'IWM', 'EEM', 'TLT', 'IEF', 'HYG', 'LQD', 'EMB', 'GLD', 'GC=F', 'CL=F', 'EURUSD=X', 'USDTRY=X', 'EURTRY=X', 'XU100.IS', '^TNX', '^IRX', '^VIX', '^VXN']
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


# ---------- futures snapshot ----------
MCODE = {3: 'H', 6: 'M', 9: 'U', 12: 'Z'}
EQF = [('ES', 'CME', '^GSPC'), ('NQ', 'CME', '^NDX'), ('YM', 'CBT', '^DJI'), ('RTY', 'CME', '^RUT'), ('NKD', 'CME', '^N225')]
FXF = [('6E', 'EURUSD=X', False), ('6B', 'GBPUSD=X', False), ('6S', 'USDCHF=X', True), ('6A', 'AUDUSD=X', False), ('6C', 'USDCAD=X', True)]


def third(y, m, wd):
    d = dt.date(y, m, 1)
    return d + dt.timedelta(days=(wd - d.weekday()) % 7 + 14)


def quarterlies(kind, n=2):
    today, out = dt.date.today(), []
    y, m = today.year, today.month
    while len(out) < n:
        if m in MCODE:
            e = third(y, m, 4) if kind == 'eq' else third(y, m, 2) - dt.timedelta(days=2)  # FX: two business days before the 3rd Wednesday
            if e > today:
                out.append((MCODE[m] + str(y)[2:], e))
        m += 1
        if m > 12:
            y, m = y + 1, 1
    return out


def last_prices(syms):
    out = {}
    try:
        df = yf.download(syms, period='1d', interval='1m', group_by='ticker', progress=False, threads=True, prepost=True)
    except Exception as e:  # noqa: BLE001
        print(f'download: {str(e)[:120]}', file=sys.stderr)
        return out
    for s in syms:
        try:
            c = df[s]['Close'].dropna()
            if len(c):
                out[s] = [f(c.iloc[-1], 6), c.index[-1].tz_convert('UTC').strftime('%Y-%m-%dT%H:%MZ')]
        except Exception:  # noqa: BLE001
            pass
    return out


def futures():
    eq, fx = quarterlies('eq'), quarterlies('fx')
    con, syms = {}, []
    for root, ex, cash in EQF:
        con[root] = {'cash': cash, 'legs': [[root + c + '.' + ex, e.isoformat()] for c, e in eq]}
        syms += [x[0] for x in con[root]['legs']] + [cash]
    for root, spot, inv in FXF:
        con[root] = {'cash': spot, 'inv': inv, 'legs': [[root + c + '.CME', e.isoformat()] for c, e in fx]}
        syms += [x[0] for x in con[root]['legs']] + [spot]
    px = last_prices(sorted(set(syms)))
    print('futures snapshot', len(px), 'of', len(set(syms)))
    return con, px


def main():
    c = chains()
    # outside the US session Yahoo returns chains with zero bid/ask and open interest: keep the last quoted chain instead
    try:
        old = json.loads(OPT.read_text(encoding='utf-8')).get('und', {})
    except Exception:  # noqa: BLE001
        old = {}
    def quoted(u):
        rows = [r for e in u.get('exps', []) for side in ('c', 'p') for r in e.get(side, [])]
        return bool(rows) and sum(1 for r in rows if (r[1] or 0) > 0 and (r[2] or 0) > 0) >= 0.3 * len(rows)
    for s, u in list(c.items()):
        u['asof'] = NOW
        if not quoted(u):
            if s in old and quoted(old[s]):
                c[s] = dict(old[s], asof=old[s].get('asof', '2026-12-07 00:17'))
                print(f'{s}: no live quotes, kept the previous chain')
            else:
                del c[s]
    for s, u in old.items():
        u.setdefault('asof', '2026-12-07 00:17')
        if s not in c and quoted(u):
            c[s] = u
    if len(c) >= 2 and c != old:
        OPT.write_text(json.dumps({'asof': max(u.get('asof', '') for u in c.values()), 'source': 'Yahoo Finance via yfinance (scripts/options.py)', 'und': c}, separators=(',', ':')), encoding='utf-8')
    else:
        print('too few option chains; options.txt kept', file=sys.stderr)
    h = history()
    if len(h) >= 8:
        RISK.write_text(json.dumps({'asof': NOW, 'source': 'Yahoo Finance daily closes via yfinance (scripts/options.py)', 'series': h}, separators=(',', ':')), encoding='utf-8')
    else:
        print('too few risk series; risk_hist.txt kept', file=sys.stderr)
    con, px = futures()
    if len(px) >= 10:
        FUTB.write_text(json.dumps({'asof': NOW, 'source': 'Yahoo Finance 1-minute bars via yfinance (scripts/options.py)', 'contracts': con, 'px': px}, separators=(',', ':')), encoding='utf-8')
    else:
        print('too few futures quotes; futbasis.txt kept', file=sys.stderr)
    return 0


if __name__ == '__main__':
    sys.exit(main())
