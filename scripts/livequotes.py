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


def band(last, last_day):
    """Price and change against the previous session's close, from one batched daily download."""
    tick = sorted({t for _, t, _ in BAND if t != 'GRAM'} | {'GC=F', 'USDTRY=X'})
    d = yf.download(tick, period='7d', interval='1d', progress=False, group_by='ticker', threads=True, auto_adjust=False)
    cur, prev = {}, {}
    for t in tick:
        try:
            s = (d[t]['Close'] if isinstance(d.columns, pd.MultiIndex) else d['Close']).dropna()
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
    need = sorted(need | {t for _, t, _ in BAND if t != 'GRAM'})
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
        out['band'] = band(last, last_day)
        open(os.path.join(D, 'band.txt'), 'w', encoding='utf-8').write(out['band'])
    except Exception as e:  # noqa: BLE001
        print('band failed:', str(e)[:120])
    stamp = now.strftime('%d.%m.%Y %H:%M')
    json.dump({'updated': stamp, 'updated_iso': now.isoformat(timespec='seconds'), 'files': out}, open(os.path.join(D, 'live.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    print(f'live.json: {len(out)} dosya, {changed} fiyat, {len(last)}/{len(need)} sembol · {stamp}')


if __name__ == '__main__':
    main()
