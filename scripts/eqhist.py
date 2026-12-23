#!/usr/bin/env python3
"""History tables for the Equities page (.github/workflows/eqhist.yml, after the BIST close and after the night price run).

  data/eq_idx.txt    weekly closes, 3 years: the 24 world indices of WEI and the dollar rates of their currencies   Yahoo Finance
  data/eq_sec.txt    BIST 100 and sector indices: 52-week high / low with dates, last sessions, weekly closes       borsapy
  data/eq_br.txt     daily breadth of the BIST 100 members, one year                                                data/px
  data/eq_val.txt    one row a day: BIST 100 multiples from the KAP statements, against TLREF                       data/fa_bist
`python3 scripts/eqhist.py br val` runs only those parts. A part that fails leaves its file untouched.
"""
import datetime as dt
import json
import pathlib
import re
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
NOW = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))
ONLY = set(sys.argv[1:])
IDX = ('^GSPC ^IXIC ^DJI ^RUT ^GSPTSE ^BVSP ^MXX XU100.IS ^STOXX50E ^GDAXI ^FTSE ^FCHI ^IBEX FTSEMIB.MI ^AEX ^SSMI '
       '^N225 ^HSI 000001.SS ^KS11 ^TWII ^BSESN ^AXJO ^JKSE').split()
FX = 'EURUSD=X GBPUSD=X AUDUSD=X CAD=X BRL=X MXN=X TRY=X CHF=X JPY=X HKD=X CNY=X KRW=X TWD=X INR=X IDR=X'.split()
SEC = 'XU100 XBANK XUSIN XHOLD XELKT XGMYO XULAS XKMYA XMANA XUTEK XGIDA XINSA XTRZM XSGRT XILTM XTEKS XMESY XTAST XUMAL XKAGT'.split()


def write(f, head, note, rows):
    (D / f).write_text(f'## metadata\nsource: {note}\nupdated: {NOW:%Y-%m-%d %H:%M} Istanbul\n## data\n```tsv\n' + '\t'.join(head) + '\n' +
                       '\n'.join('\t'.join(map(str, r)) for r in rows) + '\n```\n', encoding='utf-8')
    return f'{len(rows)} rows'


def table(f):
    t = (D / f).read_text(encoding='utf-8')
    ls = t.split('```tsv\n', 1)[1].split('```', 1)[0].strip().split('\n')
    h = ls[0].split('\t')
    return [dict(zip(h, l.split('\t'))) for l in ls[1:]]


def sig(v):
    return f'{v:.6g}' if v == v else ''


def idx():
    import pandas as pd
    import yfinance as yf
    df = yf.download(IDX + FX, period='3y', interval='1d', auto_adjust=False, threads=True, progress=False)['Close']
    df.index = pd.to_datetime(df.index).tz_localize(None).normalize()
    df = df.ffill(limit=6)
    got = [c for c in IDX + FX if c in df and df[c].notna().sum() > 300]
    if len(got) < 0.8 * len(IDX + FX):
        raise RuntimeError(f'only {len(got)} series')
    w = df[got].groupby(pd.Grouper(freq='W-FRI')).last()
    last = df.index[-1]
    rows = [[(min(i, last)).strftime('%Y-%m-%d')] + [sig(v) for v in r] for i, r in zip(w.index, w.values)]
    return write('eq_idx.txt', ['date'] + got, 'Yahoo Finance; weekly closes, last row = latest session', rows)


def sec():
    import borsapy as bp
    rows, bad = [], []
    for s in SEC:
        try:
            h = bp.Index(s).history(start=(NOW.date() - dt.timedelta(days=375)).isoformat())
            h.columns = [str(c).title() for c in h.columns]
            h = h.dropna(subset=['Close'])
            h.index = [i.date() for i in h.index]
            y = h[[i >= NOW.date() - dt.timedelta(days=365) for i in h.index]]
            hi, lo = y['High'].idxmax(), y['Low'].idxmin()
            last = [[i.isoformat(), round(float(v), 2)] for i, v in h['Close'].tail(8).items()]
            wk = {}
            for i, v in h['Close'].items():
                wk[i - dt.timedelta(days=i.weekday())] = [i.isoformat(), round(float(v), 2)]
            rows.append([s, round(float(y['High'].max()), 2), hi, round(float(y['Low'].min()), 2), lo, json.dumps(last), json.dumps(list(wk.values()))])
        except Exception as e:  # noqa: BLE001
            bad.append(s); print('  ', s, str(e)[:100])
    if len(rows) < 15:
        raise RuntimeError(f'only {len(rows)} sectors')
    return write('eq_sec.txt', ['symbol', 'hi52', 'hi52_date', 'lo52', 'lo52_date', 'daily', 'weekly'], 'Borsa Istanbul indices through borsapy', rows)


def br():
    mem = [l.split('\t')[0] for l in (D / 'uni_bist.txt').read_text(encoding='utf-8').splitlines() if '\t' in l][1:]
    S = {}
    for s in mem:
        p = D / 'px' / (s + '.tsv')
        if p.exists():
            S[s] = [(l[0], float(l[2]), float(l[3]), float(l[4])) for l in (x.split('\t') for x in p.read_text(encoding='utf-8').splitlines()[1:]) if l[4]]
    n = {}
    for v in S.values():
        for r in v:
            n[r[0]] = n.get(r[0], 0) + 1
    days = sorted(d for d, c in n.items() if c >= 0.8 * len(S))[-252:]
    out = {d: dict(n=0, up=0, dn=0, a50=0, n50=0, a200=0, n200=0, hi=0, lo=0, nh=0, r=[]) for d in days}
    for v in S.values():
        c = [r[3] for r in v]
        for i, r in enumerate(v):
            o = out.get(r[0])
            if o is None or i == 0:
                continue
            ch = c[i] / c[i - 1] - 1
            o['n'] += 1; o['up'] += ch > 0; o['dn'] += ch < 0; o['r'].append(ch)
            if i >= 49:
                o['n50'] += 1; o['a50'] += c[i] > sum(c[i - 49:i + 1]) / 50
            if i >= 199:
                o['n200'] += 1; o['a200'] += c[i] > sum(c[i - 199:i + 1]) / 200
            if i >= 250:
                o['nh'] += 1; o['hi'] += c[i] >= max(c[i - 250:i + 1]); o['lo'] += c[i] <= min(c[i - 250:i + 1])
    rows, ew = [], 100.0
    for d in days:
        o = out[d]
        ew *= 1 + sum(o['r']) / max(1, len(o['r']))
        rows.append([d, o['n'], o['up'], o['dn'], round(o['a50'] / o['n50'] * 100, 1) if o['n50'] else '', round(o['a200'] / o['n200'] * 100, 1) if o['n200'] else '', o['hi'], o['lo'], round(ew, 2)])
    if len(rows) < 100:
        raise RuntimeError(f'only {len(rows)} days')
    return write('eq_br.txt', ['date', 'n', 'up', 'dn', 'a50', 'a200', 'hi', 'lo', 'ew'], "computed from data/px (Yahoo Finance, adjusted) for today's BIST 100 members", rows)


def val():
    def f(r, k):
        try:
            return float(r[k])
        except (KeyError, ValueError, TypeError):
            return None
    b = [r for r in table('fa_bist.txt') if r.get('in100') == '1' and f(r, 'mcap')]
    e = [r for r in b if f(r, 'net_ttm') is not None]
    q = [r for r in b if f(r, 'equity')]
    if len(e) < 70:
        raise RuntimeError(f'only {len(e)} statements')
    pe = sum(f(r, 'mcap') for r in e) / sum(f(r, 'net_ttm') for r in e)
    pb = sum(f(r, 'mcap') for r in q) / sum(f(r, 'equity') for r in q)
    pes = sorted(f(r, 'pe') for r in b if (f(r, 'pe') or 0) > 0)
    dy = sum(f(r, 'mcap') * (f(r, 'dy') or 0) for r in b) / sum(f(r, 'mcap') for r in b)
    up = re.search(r'updated: (\S+)', (D / 'fa_bist.txt').read_text(encoding='utf-8')).group(1)
    old = table('eq_val.txt') if (D / 'eq_val.txt').exists() else []
    rows = {r['date']: list(r.values()) for r in old}
    rows[up] = [up, len(e), round(pe, 3), round(pb, 3), round(pes[len(pes) // 2], 3), round(dy, 3), sum(1 for r in e if f(r, 'net_ttm') < 0)]
    return write('eq_val.txt', ['date', 'n', 'pe', 'pb', 'pe_med', 'dy', 'loss'], 'market value of the BIST 100 members / trailing 12-month net profit and equity from KAP statements (data/fa_bist.txt)', [rows[k] for k in sorted(rows)])


if __name__ == '__main__':
    ok = 0
    for name, fn in (('idx', idx), ('sec', sec), ('br', br), ('val', val)):
        if ONLY and name not in ONLY:
            continue
        try:
            print(name, fn()); ok += 1
        except Exception as e:  # noqa: BLE001
            print(name, 'FAILED', str(e)[:200])
    sys.exit(0 if ok else 1)
