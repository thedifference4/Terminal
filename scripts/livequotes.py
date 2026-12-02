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
    need = sorted(need)
    df = yf.download(need, period='1d', interval='1m', progress=False, group_by='ticker', threads=True, auto_adjust=False)
    last = {}
    for t in need:
        try:
            s = (df[t]['Close'] if isinstance(df.columns, pd.MultiIndex) else df['Close']).dropna()
            if len(s):
                last[t] = float(s.iloc[-1])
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
    stamp = now.strftime('%d.%m.%Y %H:%M')
    json.dump({'updated': stamp, 'updated_iso': now.isoformat(timespec='seconds'), 'files': out}, open(os.path.join(D, 'live.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    print(f'live.json: {len(out)} dosya, {changed} fiyat, {len(last)}/{len(need)} sembol · {stamp}')


if __name__ == '__main__':
    main()
