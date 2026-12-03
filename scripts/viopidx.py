#!/usr/bin/env python3
"""VİOP index futures (BIST 30, BIST 100, banks) against the cash index: basis and the TL carry they price.

Futures: İş Yatırım VİOP page (≈15 min delayed, same page fxfwd.py and metals.py read). Cash index: Yahoo Finance.
Implied carry p.a. = (F / S − 1) × 365 / days; compared with TLREF it shows whether the futures trade rich (carry above
funding: bullish / long demand) or cheap (below funding, also reflecting expected dividends). Writes data/viop_idx.txt.
"""
import calendar
import datetime as dt
import math
import pathlib
import re
import sys

import requests

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
URL = 'https://www.isyatirim.com.tr/tr-tr/analiz/Sayfalar/viop.aspx'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
IDX = {'XU030': ('BIST 30', 'XU030.IS'), 'XU100': ('BIST 100', 'XU100.IS'), 'XBANK': ('BIST Banka', 'XBANK.IS'), 'XLBNK': ('BIST Likit Banka', 'XLBNK.IS')}


def num(t):
    t = (t or '').strip().replace('%', '')
    if not t or t in ('-', '—'):
        return None
    try:
        return float(t.replace('.', '').replace(',', '.'))
    except ValueError:
        return None


def last_bday(y, m):
    d = dt.date(y, m, calendar.monthrange(y, m)[1])
    while d.weekday() >= 5:
        d -= dt.timedelta(days=1)
    return d


def futures():
    from bs4 import BeautifulSoup
    r = requests.get(URL, headers={'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9'}, timeout=40)
    r.raise_for_status()
    out, seen = [], set()
    for tr in BeautifulSoup(r.text, 'html.parser').find_all('tr'):
        tds = tr.find_all('td')
        if len(tds) < 5:
            continue
        txt = (tds[0].get('title', '') or '') + ' ' + tds[0].get_text(' ', strip=True)
        m = re.search(r'F_(XU030|XU100|XBANK|XLBNK)(D?)(\d{2})(\d{2})\b', txt)
        if not m or m.group(0) in seen:
            continue
        mm, yy = int(m.group(3)), 2000 + int(m.group(4))
        if not 1 <= mm <= 12:
            continue
        px = num(tds[1].get_text(strip=True))
        if not px:
            continue
        seen.add(m.group(0))
        out.append({'code': m.group(0), 'index': m.group(1), 'expiry': last_bday(yy, mm), 'price': px, 'change': num(tds[2].get_text(strip=True)),
                    'volume_tl': num(tds[4].get_text(strip=True)) if len(tds) > 5 else num(tds[3].get_text(strip=True))})
    return out


def spots():
    import yfinance as yf
    res = {}
    df = yf.download([v[1] for v in IDX.values()], period='5d', interval='1d', group_by='ticker', auto_adjust=False, progress=False)
    for k, (_, t) in IDX.items():
        try:
            s = df[t]['Close'].dropna()
            res[k] = float(s.iloc[-1])
        except Exception:  # noqa: BLE001
            pass
    return res


def tlref():
    p = D / 'rates.txt'
    last = None
    if p.exists():
        for line in p.read_text(encoding='utf-8').split('\n'):
            c = [x.strip() for x in line.strip().strip('|').split('|')]
            if len(c) > 1 and re.match(r'\d{2}-\d{2}-\d{4}', c[0]) and c[1]:
                try:
                    last = float(c[1])
                except ValueError:
                    pass
    return last


def main():
    now = dt.datetime.now(TZ)
    fut = futures()
    if not fut:
        sys.exit('no index futures found; file kept')
    sp = spots()
    tl = tlref()
    rows = []
    for f in sorted(fut, key=lambda x: (x['index'], x['expiry'])):
        s = sp.get(f['index'])
        days = (f['expiry'] - now.date()).days
        px = f['price']
        if s and px and 0.0005 < px / s < 0.002:  # contract quoted per 1/1000 of the index
            px *= 1000
        basis = px - s if s else None
        carry = (px / s - 1) * 365 / days * 100 if s and days > 0 else None
        rows.append([f['code'], f['index'], IDX[f['index']][0], f['expiry'].isoformat(), days, px, f['change'], f['volume_tl'], s, basis,
                     (px / s - 1) * 100 if s else None, carry, (carry - tl) if carry is not None and tl is not None else None])
    cols = ['code', 'index', 'name', 'expiry', 'days', 'price', 'change', 'volume_tl', 'spot', 'basis', 'basis_pct', 'carry_pct', 'carry_vs_tlref']
    fmt = lambda v: '' if v is None or (isinstance(v, float) and not math.isfinite(v)) else (f'{v:.4f}'.rstrip('0').rstrip('.') if isinstance(v, float) else str(v))
    out = ['## metadata', 'source: VİOP endeks vadeli (İş Yatırım, ~15 dk gecikmeli) · spot endeks Yahoo Finance', f'updated: {now:%Y-%m-%d %H:%M} Istanbul', f'tlref: {fmt(tl)}',
           '## data', '```tsv', '\t'.join(cols)] + ['\t'.join(fmt(v) for v in r) for r in rows] + ['```']
    (D / 'viop_idx.txt').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'viop_idx: {len(rows)} contracts', [(r[0], r[5], r[8]) for r in rows[:6]])


if __name__ == '__main__':
    main()
