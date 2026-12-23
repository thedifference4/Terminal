#!/usr/bin/env python3
"""Fast price snapshot for the page's live updater (src/live.js). Runs every ~5 minutes on GitHub Actions (heatmap.yml).

Reads every quote file that scripts/quotes.py maintains, fetches the latest 1-minute bar for all their symbols in one
batched Yahoo Finance call (BIST and US stocks are ~15 minutes delayed at the source, FX and futures close to real time),
replaces only the price column, and writes everything into data/live.json:
  {"updated": "...", "files": {"fx": "<file text>", "bist_quotes": "<file text>", ...}}
The workflow pushes live.json to the separate `live` branch (no page rebuild needed); the page polls it through the GitHub
API and redraws in place. The main quote files on `main` keep their hourly/15-minute full refresh (quotes.py).
"""
import datetime as dt
import json
import os
import re
import subprocess
import sys

import pandas as pd
import requests
import yfinance as yf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from quotes import FILES, num  # noqa: E402

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
TZ = dt.timezone(dt.timedelta(hours=3))
FXMAP = {'USD': 'USDTRY=X', 'EUR': 'EURTRY=X', 'GBP': 'GBPTRY=X', 'CHF': 'CHFTRY=X', 'JPY': 'JPYTRY=X', 'BRENT': 'BZ=F'}


def parse(txt):
    head, rest = txt.split('```tsv\n', 1)
    body, tail = rest.split('```', 1)
    lines = [l for l in body.split('\n') if l.strip()]
    return head, lines[0].split('\t'), [l.split('\t') for l in lines[1:]], tail


def ticker(market, sym):
    if market == 'bist':
        return sym + '.IS'
    return sym


BAND = [  # label, Yahoo ticker, decimals — the scrolling band at the top of the page; items without data are left out
    ('USD/TRY', 'USDTRY=X', 4), ('EUR/TRY', 'EURTRY=X', 4), ('GBP/TRY', 'GBPTRY=X', 4), ('EUR/USD', 'EURUSD=X', 4), ('DXY', 'DX-Y.NYB', 2),
    ('Gram altın', 'GRAM', 2), ('Ons altın', 'GC=F', 1), ('Gümüş', 'SI=F', 2), ('Platin', 'PL=F', 1), ('Brent', 'BZ=F', 2),
    ('BIST 100', 'XU100.IS', 2), ('BIST 30', 'XU030.IS', 2), ('S&P 500', '^GSPC', 2), ('Nasdaq 100', '^NDX', 2), ('DAX', '^GDAXI', 2),
    ('ABD 10Y', '^TNX', 3), ('Bitcoin', 'BTC-USD', 0),
    ('THYAO', 'THYAO.IS', 2), ('GARAN', 'GARAN.IS', 2), ('AKBNK', 'AKBNK.IS', 2), ('ASELS', 'ASELS.IS', 2), ('KCHOL', 'KCHOL.IS', 2),
    ('TUPRS', 'TUPRS.IS', 2), ('BIMAS', 'BIMAS.IS', 2), ('EREGL', 'EREGL.IS', 2), ('YKBNK', 'YKBNK.IS', 2), ('SISE', 'SISE.IS', 2)]


# Market watch board (Markets tab): group, label, Yahoo ticker, decimals, kind (p = price, % changes; y = yield in %, bp changes)
WATCH = [
    ('tr', 'BIST 100', 'XU100.IS', 0, 'p'), ('tr', 'BIST 30', 'XU030.IS', 0, 'p'), ('tr', 'BIST Banks', 'XBANK.IS', 0, 'p'),
    ('tr', 'USD/TRY', 'USDTRY=X', 4, 'p'), ('tr', 'EUR/TRY', 'EURTRY=X', 4, 'p'), ('tr', 'Gram gold, TRY', 'GRAM', 0, 'p'),
    ('us', 'S&P 500', '^GSPC', 0, 'p'), ('us', 'Nasdaq 100', '^NDX', 0, 'p'), ('us', 'Dow Jones', '^DJI', 0, 'p'), ('us', 'Russell 2000', '^RUT', 0, 'p'),
    ('us', 'S&P 500 fut.', 'ES=F', 0, 'p'), ('us', 'Nasdaq 100 fut.', 'NQ=F', 0, 'p'),
    ('eu', 'Euro Stoxx 50', '^STOXX50E', 0, 'p'), ('eu', 'DAX', '^GDAXI', 0, 'p'), ('eu', 'FTSE 100', '^FTSE', 0, 'p'), ('eu', 'CAC 40', '^FCHI', 0, 'p'),
    ('as', 'Nikkei 225', '^N225', 0, 'p'), ('as', 'Hang Seng', '^HSI', 0, 'p'), ('as', 'Shanghai Comp.', '000001.SS', 0, 'p'), ('as', 'KOSPI', '^KS11', 0, 'p'),
    ('as', 'Sensex', '^BSESN', 0, 'p'), ('as', 'Bovespa', '^BVSP', 0, 'p'), ('as', 'MSCI EM (EEM)', 'EEM', 2, 'p'),
    ('rt', 'UST 3M', '^IRX', 3, 'y'), ('rt', 'UST 5Y', '^FVX', 3, 'y'), ('rt', 'UST 10Y', '^TNX', 3, 'y'), ('rt', 'UST 30Y', '^TYX', 3, 'y'),
    ('fx', 'Dollar index', 'DX-Y.NYB', 2, 'p'), ('fx', 'EUR/USD', 'EURUSD=X', 4, 'p'), ('fx', 'USD/JPY', 'USDJPY=X', 2, 'p'), ('fx', 'GBP/USD', 'GBPUSD=X', 4, 'p'),
    ('fx', 'USD/CHF', 'USDCHF=X', 4, 'p'), ('fx', 'AUD/USD', 'AUDUSD=X', 4, 'p'), ('fx', 'USD/CNY', 'CNY=X', 4, 'p'), ('fx', 'USD/MXN', 'MXN=X', 3, 'p'),
    ('cm', 'Brent', 'BZ=F', 2, 'p'), ('cm', 'WTI', 'CL=F', 2, 'p'), ('cm', 'Henry Hub gas', 'NG=F', 3, 'p'), ('cm', 'TTF gas', 'TTF=F', 2, 'p'),
    ('cm', 'Gold', 'GC=F', 1, 'p'), ('cm', 'Silver', 'SI=F', 2, 'p'), ('cm', 'Copper', 'HG=F', 3, 'p'), ('cm', 'Platinum', 'PL=F', 1, 'p'),
    ('cm', 'Wheat', 'ZW=F', 2, 'p'), ('cm', 'Corn', 'ZC=F', 2, 'p'),
    ('vo', 'VIX', '^VIX', 2, 'p'), ('vo', 'MOVE', '^MOVE', 2, 'p'), ('cr', 'Bitcoin', 'BTC-USD', 0, 'p'), ('cr', 'Ether', 'ETH-USD', 0, 'p'),
]


def bist_days(t, s):
    """Yahoo sometimes drops a session of the BIST indices (22 Dec 2026 was missing), so the day's change spans two days.
    Days that Yahoo lacks are filled from Borsa İstanbul data: data/xu100_daily.txt, or borsapy for the other indices."""
    if t not in ('XU100.IS', 'XU030.IS', 'XBANK.IS'):
        return s
    try:
        have, add = {ix if isinstance(ix, dt.date) and not isinstance(ix, dt.datetime) else ix.date() for ix in s.index}, {}
        ref = {}
        for ln in open(os.path.join(D, 'xu100_daily.txt'), encoding='utf-8'):
            c = ln.rstrip('\n').split('\t')
            if len(c) >= 5 and re.match(r'\d{4}-\d{2}-\d{2}', c[0]):
                ref[dt.date.fromisoformat(c[0][:10])] = float(c[4])
        miss = [d for d in ref if d not in have and min(have) < d]  # also after the last bar: today's price is added only later
        if not miss:
            return s
        if t == 'XU100.IS':
            add = {d: ref[d] for d in miss}
        else:
            import borsapy as bp
            h = bp.Index(t.split('.')[0]).history(start=(min(miss) - dt.timedelta(days=10)).isoformat())
            col = 'Close' if 'Close' in h.columns else 'close'
            add = {ix.date(): float(v) for ix, v in h[col].items() if ix.date() in miss}
        if add:
            dates = isinstance(s.index[0], dt.date) and not isinstance(s.index[0], dt.datetime)
            idx = list(add) if dates else [pd.Timestamp(d) for d in add]
            s = pd.concat([s, pd.Series(list(add.values()), index=idx)]).sort_index()
    except Exception as e:  # noqa: BLE001
        print('bist_days', t, str(e)[:120])
    return s


def watch(last, last_day):
    """Market watch board: last price, change on the previous close (today's live 1-minute price when the market traded today),
    1-week, 1-month and year-to-date change, and a ~3-month daily close series for the sparkline. One batched daily download."""
    tick = sorted({w[2] for w in WATCH if w[2] != 'GRAM'} | {'GC=F', 'USDTRY=X'})
    today = dt.datetime.now(TZ).date()
    d = yf.download(tick, start=f'{today.year - 1}-12-01', interval='1d', progress=False, group_by='ticker', threads=True, auto_adjust=False)
    ser = {}
    for t in tick:
        try:
            s = (d[t]['Close'] if isinstance(d.columns, pd.MultiIndex) else d['Close']).dropna()
            s.index = [ix.date() for ix in s.index]
            s = s[~pd.Index(s.index).duplicated(keep='last')]
            s = bist_days(t, s)
            day = last_day.get(t)
            if t in last and day is not None:  # today's live price as today's close
                s.loc[day] = last[t]
                s = s.sort_index()
            if len(s) >= 3:
                ser[t] = s
        except Exception:  # noqa: BLE001
            continue
    if 'GC=F' in ser and 'USDTRY=X' in ser:
        j = pd.concat([ser['GC=F'], ser['USDTRY=X']], axis=1, join='inner').dropna()
        ser['GRAM'] = j.iloc[:, 0] * j.iloc[:, 1] / 31.1035
    if 'EURUSD=X' in ser and 'USDTRY=X' in ser:
        j = pd.concat([ser['EURUSD=X'], ser['USDTRY=X']], axis=1, join='inner').dropna()
        ser['EURTRY=X'] = j.iloc[:, 0] * j.iloc[:, 1]
    rows = []
    for g, lab, t, nd, k in WATCH:
        s = ser.get(t)
        if s is None or len(s) < 3:
            continue
        cur = float(s.iloc[-1])
        ch = (lambda b: (cur - b) * 100) if k == 'y' else (lambda b: (cur / b - 1) * 100 if b else None)
        at = lambda n: float(s.iloc[-1 - n]) if len(s) > n else None
        def on(d):  # last close on or before a date
            p = s[[ix <= d for ix in s.index]]
            return float(p.iloc[-1]) if len(p) else None
        wk = on(today - dt.timedelta(days=7)); py, pm = (today.year, today.month - 1) if today.month > 1 else (today.year - 1, 12)
        mo = on(dt.date(py, pm, min(today.day, 28)))
        ye = s[[ix.year < today.year for ix in s.index]]
        vals = [ch(at(1)), ch(wk) if wk else None, ch(mo) if mo else None, ch(float(ye.iloc[-1])) if len(ye) and s.index[-1].year == today.year else None]
        spark = {'d': [ix.isoformat() for ix in s.index[-66:]], 'v': [round(float(v), 6) for v in s.iloc[-66:]]}
        rows.append('\t'.join([g, lab, t, str(nd), k, f'{cur:.{nd + 2}f}', f'{at(1):.{nd + 2}f}'] + ['' if v is None else f'{v:.2f}' for v in vals]
                              + [s.index[-1].isoformat(), json.dumps(spark, separators=(',', ':'))]))
    stamp = dt.datetime.now(TZ).strftime('%Y-%m-%d %H:%M')
    return ('## metadata\nsource: Yahoo Finance (scripts/livequotes.py); BIST and US stocks ~15 min delayed, FX and futures near real time\n'
            f'updated: {stamp} Istanbul\nchanges: d1 vs previous close; w1/m1 vs the close 7 days and one calendar month earlier; ytd vs last close of previous year; yields in bp\n'
            '## data\n```tsv\ngrp\tlabel\tsym\tdec\tkind\tlast\tprev\td1\tw1\tm1\tytd\tasof\tspark\n' + '\n'.join(rows) + '\n```\n')


def band(last, last_day):
    """Price and change against the previous session's close, from one batched daily download."""
    tick = sorted({t for _, t, _ in BAND if t != 'GRAM'} | {'GC=F', 'USDTRY=X'})
    d = yf.download(tick, period='7d', interval='1d', progress=False, group_by='ticker', threads=True, auto_adjust=False)
    cur, prev = {}, {}
    for t in tick:
        try:
            s = (d[t]['Close'] if isinstance(d.columns, pd.MultiIndex) else d['Close']).dropna()
            s = bist_days(t, s)
            if len(s) < 2:
                continue
            day = last_day.get(t)
            if t in last and day is not None:  # traded today: today's last 1-minute price against the last close before today
                before = s[[ix.date() < day for ix in s.index]]
                if len(before):
                    cur[t], prev[t] = last[t], float(before.iloc[-1])
                    continue
            cur[t], prev[t] = float(s.iloc[-1]), float(s.iloc[-2])  # closed today: the last session's move
        except Exception:  # noqa: BLE001
            continue
    if all(k in cur for k in ('GC=F', 'USDTRY=X')):
        cur['GRAM'] = cur['GC=F'] * cur['USDTRY=X'] / 31.1035
        prev['GRAM'] = prev['GC=F'] * prev['USDTRY=X'] / 31.1035
    if all(k in cur for k in ('EURUSD=X', 'USDTRY=X')):
        cur['EURTRY=X'], prev['EURTRY=X'] = cur['EURUSD=X'] * cur['USDTRY=X'], prev['EURUSD=X'] * prev['USDTRY=X']
    rows = []
    for lab, t, nd in BAND:
        if t in cur and t in prev and cur[t] and prev[t]:
            rows.append(f"{lab}\t{cur[t]:.{nd}f}\t{(cur[t] / prev[t] - 1) * 100:.2f}")
    return '## metadata\nsource: Yahoo Finance (scripts/livequotes.py)\n## data\n```tsv\nlabel\tprice\tchg_pct\n' + '\n'.join(rows) + '\n```\n'


def main():
    files, plan, need = {}, {}, set(['USDTRY=X', 'GC=F'])
    for f in FILES:
        p = os.path.join(D, f + '.txt')
        if not os.path.exists(p):
            continue
        txt = open(p, encoding='utf-8').read()
        if '```tsv' not in txt:
            continue
        m = re.search(r'^market: *(\S+)', txt, re.M)
        market = m.group(1) if m else ''
        head, cols, rows, tail = parse(txt)
        files[f] = (head, cols, rows, tail, market)
        if f == 'fx':
            for r in rows:
                if r and r[0] in FXMAP:
                    need.add(FXMAP[r[0]])
        elif f != 'crypto' and 'current_price' in cols:
            for r in rows:
                if r and r[0]:
                    need.add(ticker(market, r[0]))
    need = sorted(need | {t for _, t, _ in BAND if t != 'GRAM'} | {w[2] for w in WATCH if w[2] != 'GRAM'})
    df = yf.download(need, period='1d', interval='1m', progress=False, group_by='ticker', threads=True, auto_adjust=False)
    last, last_day = {}, {}
    for t in need:
        try:
            s = (df[t]['Close'] if isinstance(df.columns, pd.MultiIndex) else df['Close']).dropna()
            if len(s):
                last[t] = float(s.iloc[-1]); last_day[t] = s.index[-1].date()
        except Exception:  # noqa: BLE001
            pass
    # tickers with no 1-minute bars today (closed markets, some indices): fall back to the daily close
    miss = [t for t in need if t not in last]
    if miss:
        d2 = yf.download(miss, period='5d', interval='1d', progress=False, group_by='ticker', threads=True, auto_adjust=False)
        for t in miss:
            try:
                s = (d2[t]['Close'] if isinstance(d2.columns, pd.MultiIndex) else d2['Close']).dropna()
                if len(s):
                    last[t] = float(s.iloc[-1])
            except Exception:  # noqa: BLE001
                pass
    # Yahoo's EURTRY=X is thinly quoted and lags the two legs (0.2% off on 23 Dec 2026), so EUR/TRY is USD/TRY x EUR/USD everywhere
    if 'USDTRY=X' in last and 'EURUSD=X' in last:
        last['EURTRY=X'] = last['USDTRY=X'] * last['EURUSD=X']
        last_day['EURTRY=X'] = last_day.get('USDTRY=X') or last_day.get('EURTRY=X')
    now = dt.datetime.now(TZ)
    out, changed = {}, 0
    for f, (head, cols, rows, tail, market) in files.items():
        if f == 'crypto':
            ci = cols.index('price') if 'price' in cols else None
            for r in rows:
                try:
                    j = requests.get(f'https://api.exchange.coinbase.com/products/{r[0]}/ticker', timeout=8).json()
                    if ci is not None and j.get('price'):
                        r[ci] = num(j['price'], 2); changed += 1
                except Exception:  # noqa: BLE001
                    pass
        elif f == 'fx':
            li = cols.index('last')
            for r in rows:
                v = None
                if r[0] == 'gram-altin' and 'GC=F' in last and 'USDTRY=X' in last:
                    v = last['GC=F'] * last['USDTRY=X'] / 31.1035
                elif r[0] in FXMAP and FXMAP[r[0]] in last:
                    v = last[FXMAP[r[0]]]
                if v:
                    r[li] = num(v); changed += 1
        elif 'current_price' in cols:
            pi = cols.index('current_price')
            for r in rows:
                t = ticker(market, r[0]) if r and r[0] else None
                if t in last and len(r) > pi:
                    r[pi] = num(last[t]); changed += 1
        head = re.sub(r'^timestamp: .*$', 'timestamp: ' + dt.datetime.utcnow().isoformat(), head, flags=re.M)
        out[f] = head + '```tsv\n' + '\t'.join(cols) + '\n' + ''.join('\t'.join(r) + '\n' for r in rows) + '```' + tail
    try:
        out['watch'] = watch(last, last_day)
        open(os.path.join(D, 'watch.txt'), 'w', encoding='utf-8').write(out['watch'])
    except Exception as e:  # noqa: BLE001
        print('watch failed:', str(e)[:160])
    try:
        out['band'] = band(last, last_day)
        open(os.path.join(D, 'band.txt'), 'w', encoding='utf-8').write(out['band'])
    except Exception as e:  # noqa: BLE001
        print('band failed:', str(e)[:120])
    # MONEY MKTS live: BIST repo (mmdesk live, session hours) and CNBC benchmark yields (wgb --fast) go out in the same file
    t = now.hour * 100 + now.minute
    here = os.path.dirname(os.path.abspath(__file__))
    jobs = [('wgb', ['wgb.py', '--fast'], 'wgb.txt')]
    if now.weekday() < 5 and 920 <= t <= 1745:
        jobs.append(('mmdesk', ['mmdesk.py', 'live'], 'mmdesk.txt'))
    for key, cmd, fn in jobs:
        try:
            pr = subprocess.run([sys.executable, os.path.join(here, cmd[0])] + cmd[1:], timeout=90, check=False, capture_output=True, text=True)
            print(key, 'rc', pr.returncode, (pr.stdout or '')[-300:].strip().replace('\n', ' | '), (pr.stderr or '')[-300:].strip().replace('\n', ' | '))
            txt = open(os.path.join(D, fn), encoding='utf-8').read()
            if txt.strip():
                out[key] = txt
        except Exception as e:  # noqa: BLE001
            print(key, 'failed:', str(e)[:120])
    stamp = now.strftime('%d.%m.%Y %H:%M')
    json.dump({'updated': stamp, 'updated_iso': now.isoformat(timespec='seconds'), 'files': out}, open(os.path.join(D, 'live.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    print(f'live.json: {len(out)} dosya, {changed} fiyat, {len(last)}/{len(need)} sembol · {stamp}')


if __name__ == '__main__':
    main()
