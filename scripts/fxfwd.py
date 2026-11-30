#!/usr/bin/env python3
"""Market USD/TRY and EUR/TRY forwards from VİOP for the FX › FWDP panel.

Runs on GitHub Actions (.github/workflows/feeds.yml).
  * VİOP currency futures (F_USDTRYmmyy, F_EURTRYmmyy): İş Yatırım VİOP page (≈15 min delayed), the same source borsapy uses.
  * Spot USD/TRY, EUR/TRY and history for realised volatility: Yahoo Finance (yfinance).
  * USD short rate: 13-week T-bill (^IRX).
Writes data/fx_fwd.txt (curve + metadata) and appends/updates today's row in data/fx_fwd_hist.txt.
Implied TRY yield (covered interest parity, simple interest): y = ((F/S)·(1 + r_usd·d/360) − 1)·365/d.
The page derives the CBRT path, MPC probabilities and the lognormal USD/TRY distribution from these numbers.
"""
import calendar
import datetime as dt
import math
import pathlib
import re
import sys

import numpy as np
import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
URL = 'https://www.isyatirim.com.tr/tr-tr/analiz/Sayfalar/viop.aspx'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'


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


def viop():
    from bs4 import BeautifulSoup
    r = requests.get(URL, headers={'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9'}, timeout=40)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, 'html.parser')
    out = []
    for tr in soup.find_all('tr'):
        tds = tr.find_all('td')
        if len(tds) < 5:
            continue
        title = tds[0].get('title', '') or ''
        code = title.split('|')[0].strip() if title else tds[0].get_text(strip=True)
        m = re.match(r'^F_(USDTRY|EURTRY)(\d{2})(\d{2})$', code)
        if not m:
            m2 = re.search(r'F_(USDTRY|EURTRY)(\d{2})(\d{2})', title + ' ' + tds[0].get_text(' ', strip=True))
            if not m2:
                continue
            m, code = m2, m2.group(0)
        pair, mm, yy = m.group(1), int(m.group(2)), 2000 + int(m.group(3))
        if not 1 <= mm <= 12:
            continue
        out.append({'code': code, 'pair': pair, 'expiry': last_bday(yy, mm), 'price': num(tds[1].get_text(strip=True)),
                    'change': num(tds[2].get_text(strip=True)), 'volume_tl': num(tds[3].get_text(strip=True)), 'volume_qty': num(tds[4].get_text(strip=True))})
    seen, uniq = set(), []
    for x in out:
        if x['code'] not in seen and x['price']:
            seen.add(x['code'])
            uniq.append(x)
    return uniq


def yahoo():
    import yfinance as yf
    px = yf.download(['USDTRY=X', 'EURTRY=X', '^IRX'], period='2y', interval='1d', auto_adjust=False, progress=False, group_by='ticker')
    res = {}
    for t in ('USDTRY=X', 'EURTRY=X', '^IRX'):
        try:
            s = px[t]['Close'].dropna()
            res[t] = s
        except Exception:  # noqa: BLE001
            res[t] = None
    return res


def vols(s):
    lr = np.log(s / s.shift(1)).dropna()
    lr = lr[np.isfinite(lr)]
    v = lambda n: float(lr.tail(n).std() * math.sqrt(252) * 100) if len(lr) >= n else None
    lam, var = 0.94, float(lr.head(30).var()) if len(lr) > 30 else 0.0
    for x in lr.values:
        var = lam * var + (1 - lam) * x * x
    big = lr.tail(252)
    jump = float((big.abs() > 0.02).mean() * 100) if len(big) else None
    return {'vol30': v(21), 'vol90': v(63), 'vol1y': v(252), 'vol_ewma': math.sqrt(var * 252) * 100, 'jump_days_pct': jump}


def r4(x):
    return '' if x is None or (isinstance(x, float) and not math.isfinite(x)) else f'{x:.4f}'.rstrip('0').rstrip('.')


def main():
    now = dt.datetime.now(TZ)
    today = now.date()
    try:
        fut = viop()
    except Exception as e:  # noqa: BLE001
        print(f'VİOP fetch failed: {e}', file=sys.stderr)
        fut = []
    if not fut:
        print('no VİOP currency futures parsed; old files kept', file=sys.stderr)
        return
    y = yahoo()
    usd, eur, irx = y.get('USDTRY=X'), y.get('EURTRY=X'), y.get('^IRX')
    if usd is None or not len(usd):
        print('no spot; old files kept', file=sys.stderr)
        return
    spot = {'USDTRY': float(usd.iloc[-1]), 'EURTRY': float(eur.iloc[-1]) if eur is not None and len(eur) else None}
    r_usd = float(irx.iloc[-1]) / 100 if irx is not None and len(irx) else 0.04
    vu = vols(usd)
    ve = vols(eur) if eur is not None and len(eur) > 60 else {}
    rows = []
    for pair in ('USDTRY', 'EURTRY'):
        S = spot.get(pair)
        if not S:
            continue
        prev = None
        for x in sorted((f for f in fut if f['pair'] == pair), key=lambda f: f['expiry']):
            d = (x['expiry'] - today).days
            if d <= 0:
                continue
            F = x['price']
            if F / S > 50:  # quoted per 1,000 units on some screens
                F /= 1000
            if not 0.9 < F / S < 3:
                continue
            prem = (F / S - 1) * 100
            ann = ((F / S) ** (365 / d) - 1) * 100
            iy = None
            if pair == 'USDTRY':
                iy = ((F / S) * (1 + r_usd * d / 360) - 1) * 365 / d * 100
            ff = None
            if iy is not None:
                if prev is None:
                    ff = iy
                else:
                    pd_, py = prev
                    ff = ((1 + iy / 100 * d / 365) / (1 + py / 100 * pd_ / 365) - 1) * 365 / (d - pd_) * 100 if d > pd_ else None
                prev = (d, iy)
            rows.append({'code': x['code'], 'pair': pair, 'expiry': x['expiry'].isoformat(), 'days': str(d), 'price': r4(F), 'change': r4(x['change']),
                         'volume_tl': r4(x['volume_tl']), 'volume_qty': r4(x['volume_qty']), 'prem_pct': r4(prem), 'ann_dep_pct': r4(ann),
                         'implied_try_yield': r4(iy), 'fwd_fwd': r4(ff)})
    if not rows:
        print('no usable rows; old files kept', file=sys.stderr)
        return
    meta = {'source': 'VİOP döviz vadeli (İş Yatırım, ~15 dk gecikmeli) · spot ve oynaklık Yahoo Finance · USD faizi ^IRX', 'updated': now.strftime('%Y-%m-%d %H:%M') + ' Istanbul',
            'spot_usdtry': r4(spot['USDTRY']), 'spot_eurtry': r4(spot['EURTRY']), 'usd_rate': r4(r_usd * 100),
            'vol30': r4(vu['vol30']), 'vol90': r4(vu['vol90']), 'vol1y': r4(vu['vol1y']), 'vol_ewma': r4(vu['vol_ewma']), 'jump_days_pct': r4(vu['jump_days_pct']),
            'eur_vol90': r4(ve.get('vol90')), 'eur_vol_ewma': r4(ve.get('vol_ewma'))}
    cols = ['code', 'pair', 'expiry', 'days', 'price', 'change', 'volume_tl', 'volume_qty', 'prem_pct', 'ann_dep_pct', 'implied_try_yield', 'fwd_fwd']
    out = ['## metadata'] + [f'{k}: {v}' for k, v in meta.items()] + ['## data', '```tsv', '\t'.join(cols)] + ['\t'.join(r[c] for c in cols) for r in rows] + ['```']
    (DATA / 'fx_fwd.txt').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'fx_fwd: {len(rows)} contracts, spot {spot["USDTRY"]:.4f}')
    # history: one row per day (front three USD/TRY contracts)
    us = [r for r in rows if r['pair'] == 'USDTRY'][:3]
    hp = DATA / 'fx_fwd_hist.txt'
    hcols = ['date', 'spot', 'f1', 'f2', 'f3', 'd1', 'd2', 'd3', 'y1', 'y2', 'y3', 'a1', 'a2', 'a3']
    hist = {}
    if hp.exists() and '```tsv' in hp.read_text(encoding='utf-8'):
        body = hp.read_text(encoding='utf-8').split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')[1:]
        for line in body:
            p = line.split('\t')
            if p and p[0]:
                hist[p[0]] = p + [''] * (len(hcols) - len(p))
    g = lambda i, k: us[i][k] if i < len(us) else ''
    hist[today.isoformat()] = [today.isoformat(), r4(spot['USDTRY'])] + [g(i, 'price') for i in range(3)] + [g(i, 'days') for i in range(3)] + \
                              [g(i, 'implied_try_yield') for i in range(3)] + [g(i, 'ann_dep_pct') for i in range(3)]
    keep = sorted(hist)[-400:]
    hout = ['## metadata', 'source: scripts/fxfwd.py günlük kayıt (ön üç USD/TRY VİOP vadesi)', '## data', '```tsv', '\t'.join(hcols)] + ['\t'.join(hist[k][:len(hcols)]) for k in keep] + ['```']
    hp.write_text('\n'.join(hout) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
