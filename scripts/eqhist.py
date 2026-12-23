#!/usr/bin/env python3
"""History tables for the Equities page (.github/workflows/eqhist.yml, after the BIST close and after the night price run).

  data/eq_idx.txt    closes, 5 years: the 24 world indices of WEI, gold and the dollar rates of their currencies   Yahoo Finance
  data/cm_long.txt   month-end prices of 28 commodity futures, 15 years                                       Yahoo Finance
  data/eq_sec.txt    BIST 100 and sector indices: high, low and close per session                                      data/bsq*
  data/eq_br.txt     daily breadth of the BIST 100 members, one year                                                data/px
  data/eq_val.txt    one row a day: BIST 100 multiples from the KAP statements, against TLREF                       data/fa_bist
`python3 scripts/eqhist.py br val` runs only those parts. A part that fails leaves its file untouched.
"""
import datetime as dt
import pathlib
import re
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
NOW = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))
ONLY = set(sys.argv[1:])
IDX = ('^GSPC ^IXIC ^DJI ^RUT ^GSPTSE ^BVSP ^MXX XU100.IS ^STOXX50E ^GDAXI ^FTSE ^FCHI ^IBEX FTSEMIB.MI ^AEX ^SSMI '
       '^N225 ^HSI 000001.SS ^KS11 ^TWII ^BSESN ^AXJO ^JKSE GC=F').split()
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
    df = yf.download(IDX + FX, period='5y', interval='1d', auto_adjust=False, threads=True, progress=False)['Close']
    df.index = pd.to_datetime(df.index).tz_localize(None).normalize()
    # Yahoo can drop a BIST session: Borsa İstanbul closes win
    for l in (D / 'xu100_daily.txt').read_text(encoding='utf-8').splitlines():
        if re.match(r'\d{4}-\d\d-\d\d', l):
            df.loc[pd.Timestamp(l[:10]), 'XU100.IS'] = float(l.split('\t')[4])
    df = df.sort_index().ffill(limit=6)
    got = [c for c in IDX + FX if c in df and df[c].notna().sum() > 300]
    if len(got) < 0.8 * len(IDX + FX):
        raise RuntimeError(f'only {len(got)} series')
    g = df[got]
    keep = {}  # Fridays (or the last session of the week), month-ends, and every session of the last weeks
    for i in g.index:
        keep[('w', (i - pd.Timedelta(days=i.weekday())).date())] = i
        keep[('m', i.year, i.month)] = i
    near = [i for i in g.index for y in (1, 3) if -8 <= (i - (g.index[-1] - pd.DateOffset(years=y))).days <= 3]  # exact one- and three-year windows
    days = sorted(set(keep.values()) | set(g.index[-34:]) | set(near))
    rows = [[i.strftime('%Y-%m-%d')] + [sig(v) for v in g.loc[i].values] for i in days]
    return write('eq_idx.txt', ['date'] + got, 'Yahoo Finance (BIST 100: Borsa İstanbul); last session of each week and month, daily for the last seven weeks', rows)


CM = 'BZ=F CL=F NG=F TTF=F RB=F HO=F GC=F SI=F PL=F PA=F HG=F ALI=F ZW=F ZC=F ZS=F KC=F SB=F CC=F CT=F LE=F KE=F ZO=F ZR=F ZL=F ZM=F OJ=F GF=F HE=F'.split()


def cm():
    import pandas as pd
    import yfinance as yf
    df = yf.download(CM, start=f'{NOW.year - 15}-01-01', interval='1d', auto_adjust=False, threads=True, progress=False)['Close']  # monthly bars of Yahoo have gaps
    df.index = pd.to_datetime(df.index).tz_localize(None).normalize()
    df = df.sort_index().ffill(limit=5).groupby([df.index.year, df.index.month]).last()
    got = [c for c in CM if c in df and df[c].notna().sum() > 60]
    if len(got) < 20:
        raise RuntimeError(f'only {len(got)} commodities')
    return write('cm_long.txt', ['month'] + got, 'Yahoo Finance; front-month futures, month-end closes, last row = latest price', [[f'{y}-{m:02d}'] + [sig(v) for v in df.loc[(y, m), got].values] for y, m in df.index])


def sec():
    """Adds the last session to the sector closes. borsapy no longer returns history for the sector indices (since 8 Dec 2026),
    so the file grows by one row per index and session from data/bsq*.txt; the BIST 100 comes from data/xu100_daily.txt."""
    xu = [l.split('\t') for l in (D / 'xu100_daily.txt').read_text(encoding='utf-8').splitlines() if re.match(r'\d{4}-\d\d-\d\d', l)]
    day = xu[-1][0][:10]
    rows = {(r['symbol'], r['date']): [r['symbol'], r['date'], r['high'], r['low'], r['close']] for r in table('eq_sec.txt')}
    have = {k[1] for k in rows}
    for r in xu:
        if r[0][:10] > min(have):
            rows[('XU100', r[0][:10])] = ['XU100', r[0][:10], r[2], r[3], r[4]]
    n = 0
    for f in ('bsq1.txt', 'bsq2.txt'):
        ts = re.search(r'timestamp: (\S+)', (D / f).read_text(encoding='utf-8')).group(1)[:16]
        if ts < day + 'T15:14':  # UTC: the session is not over yet
            print('  ', f, ts, 'is older than the close of', day); continue
        if ts[:10] > day and ts[11:] > '06:55':  # a newer session is already trading
            print('  ', f, ts, 'belongs to a newer session than', day); continue
        for r in table(f):
            s, c = r['symbol'], float(r['current_price'] or 0)
            if s not in SEC or not c:
                continue
            hi, lo = float(r['week_52_high'] or 0), float(r['week_52_low'] or 0)  # for the sector indices the source gives the day's range here
            ok = c <= hi <= c * 1.12 and c * 0.88 <= lo <= c and s != 'XBANK'
            rows[(s, day)] = [s, day, hi if ok else c, lo if ok else c, c]; n += 1
    old = (NOW.date() - dt.timedelta(days=400)).isoformat()
    out = [v for k, v in sorted(rows.items()) if k[1] >= old]
    return write('eq_sec.txt', ['symbol', 'date', 'high', 'low', 'close'], 'sector-index closes; monthly bars to Jul 2026, weekly to Oct, daily since 2 Nov 2026 (TradingView), then data/bsq*.txt', out) + f', {n} new'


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
    for name, fn in (('idx', idx), ('cm', cm), ('sec', sec), ('br', br), ('val', val)):
        if ONLY and name not in ONLY:
            continue
        try:
            print(name, fn()); ok += 1
        except Exception as e:  # noqa: BLE001
            print(name, 'FAILED', str(e)[:200])
    sys.exit(0 if ok else 1)
