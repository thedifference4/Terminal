#!/usr/bin/env python3
"""Precious-metal futures curves for COMMODITIES › KMCV (contango / backwardation). Runs on GitHub Actions (feeds.yml, hourly).

  COMEX gold (GC) and silver (SI), NYMEX platinum (PL) and palladium (PA): every listed month for ~15 months, Yahoo Finance
  tickers like GCZ26.CMX / PLF27.NYM (delayed ~10-15 min).
  VİOP precious-metal futures (gram gold, ounce gold, silver in TRY and USD): İş Yatırım VİOP page, same source as fxfwd.py.
  Spot: borsapy FX (ons-altin, XAG-USD, XPT-USD, XPD-USD, gram-altin, gumus).
For each contract: premium over spot, annualised carry (F/S)^(365/d) − 1, the step from the previous contract, and for USD
metals the implied lease rate = US short rate − annualised carry. Writes data/metal_curve.txt; on failure the old file stays.
"""
import calendar
import datetime as dt
import math
import os
import re
import sys

import requests

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
TZ = dt.timezone(dt.timedelta(hours=3))
TODAY = dt.datetime.now(TZ).date()
MON = 'FGHJKMNQUVXZ'
ACTIVE = {'gold': 'GJMQVZ', 'silver': 'HKNUZ', 'platinum': 'FJNV', 'palladium': 'HMUZ'}  # liquid delivery months
CME = {'gold': ('GC', '.CMX', 'XAU', 'Altın (COMEX)', '$/oz'), 'silver': ('SI', '.CMX', 'XAG-USD', 'Gümüş (COMEX)', '$/oz'),
       'platinum': ('PL', '.NYM', 'XPT-USD', 'Platin (NYMEX)', '$/oz'), 'palladium': ('PA', '.NYM', 'XPD-USD', 'Paladyum (NYMEX)', '$/oz')}
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'


def last_bday(y, m):
    d = dt.date(y, m, calendar.monthrange(y, m)[1])
    while d.weekday() >= 5:
        d -= dt.timedelta(days=1)
    return d


def months_ahead(n):
    y, m = TODAY.year, TODAY.month
    for _ in range(n):
        yield y, m
        m += 1
        if m > 12:
            m, y = 1, y + 1


def spot(name):
    try:
        import borsapy as bp
        h = bp.FX(name).history(period='5d')
        col = 'Close' if 'Close' in h.columns else h.columns[-1]
        v = float(h[col].dropna().iloc[-1])
        return v if v > 0 else None
    except Exception as e:  # noqa: BLE001
        print('  spot', name, str(e)[:80])
        return None


def live_gram():
    # intraday gram gold from data/fx.txt (refreshed with the quotes); the borsapy history below is a daily close and is a
    # day stale during the session, which inflated the VİOP gram premium
    try:
        for ln in open(os.path.join(D, 'fx.txt'), encoding='utf-8'):
            c = ln.rstrip('\n').split('\t')
            if len(c) >= 4 and c[0] == 'gram-altin' and c[3] == TODAY.isoformat():
                v = float(c[2])
                return v if v > 0 else None
    except (OSError, ValueError):
        pass
    return None


def meta(fname, key):
    try:
        m = re.search(r'^' + key + r':\s*([-\d.]+)\s*$', open(os.path.join(D, fname), encoding='utf-8').read(), re.M)
        return float(m.group(1)) if m else None
    except OSError:
        return None


def cme_curves():
    import yfinance as yf
    tick = {}
    for metal, (root, suf, *_r) in CME.items():
        for i, (y, m) in enumerate(months_ahead(16)):
            if i < 2 or MON[m - 1] in ACTIVE[metal]:  # the next two months plus the liquid delivery months
                tick[f'{root}{MON[m - 1]}{str(y)[2:]}{suf}'] = (metal, y, m)
    df = yf.download(list(tick), period='5d', interval='1d', auto_adjust=False, progress=False, group_by='ticker', threads=True)
    out = []
    for t, (metal, y, m) in tick.items():
        try:
            x = df[t].dropna(subset=['Close'])
            c = x['Close']
            if len(c) and float(c.iloc[-1]) > 0 and float(x['Volume'].fillna(0).sum()) > 0:  # skip months with no trades (stale quotes)
                out.append({'metal': metal, 'venue': 'CME', 'code': t.split('.')[0], 'expiry': last_bday(y, m), 'price': float(c.iloc[-1]), 'asof': c.index[-1]})
        except Exception:  # noqa: BLE001
            continue
    # a thin month whose last trade is days old would sit at an old price next to live months (a gold +3% day turned the
    # far end of the curve into a fake 8% backwardation): keep only months that traded on the metal's latest session
    last = {}
    for r in out:
        last[r['metal']] = max(last.get(r['metal'], r['asof']), r['asof'])
    kept = [r for r in out if r['asof'] == last[r['metal']]]
    for r in kept:
        r.pop('asof', None)
    print('CME:', len(kept), 'of', len(out), 'contracts traded on the latest session')
    return kept


def viop_metals():
    from bs4 import BeautifulSoup
    r = requests.get('https://www.isyatirim.com.tr/tr-tr/analiz/Sayfalar/viop.aspx', headers={'User-Agent': UA, 'Accept-Language': 'tr-TR'}, timeout=40)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, 'html.parser')
    out = []
    for tr in soup.find_all('tr'):
        tds = tr.find_all('td')
        if len(tds) < 2:
            continue
        title = tds[0].get('title', '') or tds[0].get_text(' ', strip=True)
        m = re.search(r'F_(XAU|XAG|XPT|XPD)(TRY|USD)M?(\d{2})(\d{2})', title)
        if not m:
            continue
        txt = tds[1].get_text(strip=True).replace('.', '').replace(',', '.')
        try:
            px = float(txt)
        except ValueError:
            continue
        mm, yy = int(m.group(3)), 2000 + int(m.group(4))
        if not 1 <= mm <= 12 or px <= 0:
            continue
        metal = {'XAU': 'gold', 'XAG': 'silver', 'XPT': 'platinum', 'XPD': 'palladium'}[m.group(1)]
        out.append({'metal': metal + ('_try' if m.group(2) == 'TRY' else '_viop'), 'venue': 'VİOP', 'code': m.group(0), 'expiry': last_bday(yy, mm), 'price': px})
    seen, uniq = set(), []
    for x in out:
        if x['code'] not in seen:
            seen.add(x['code']); uniq.append(x)
    return uniq


def main():
    rows = []
    try:
        rows += cme_curves()
    except Exception as e:  # noqa: BLE001
        print('CME failed:', str(e)[:120])
    try:
        rows += viop_metals()
    except Exception as e:  # noqa: BLE001
        print('VİOP failed:', str(e)[:120])
    spots = {k: spot(v[2]) for k, v in CME.items()}
    gram = live_gram() or spot('gram-altin')
    spots['gold_try'] = gram
    gs = spot('gram-gumus')
    spots['silver_try'] = gs
    usd_r = meta('fx_fwd.txt', 'usd_rate')
    if not spots.get('gold'):  # this borsapy build has no USD ounce feed: ounce = gram gold (TRY) × 31.1035 / USD/TRY
        usdtry = meta('fx_fwd.txt', 'spot_usdtry')
        if gram and usdtry:
            spots['gold'] = gram * 31.1034768 / usdtry
    names = {k: v[3] for k, v in CME.items()}
    names.update({'gold_try': 'Altın (VİOP, TL/gram)', 'silver_try': 'Gümüş (VİOP, TL/gram)', 'gold_viop': 'Altın (VİOP, $/oz)',
                  'silver_viop': 'Gümüş (VİOP, $/oz)', 'platinum_viop': 'Platin (VİOP, $/oz)', 'palladium_viop': 'Paladyum (VİOP, $/oz)'})
    for k in ('gold', 'silver', 'platinum', 'palladium'):
        spots[k + '_viop'] = spots.get(k)
    out = []
    for metal in sorted({r['metal'] for r in rows}):
        cur = sorted([r for r in rows if r['metal'] == metal and (r['expiry'] - TODAY).days > 0], key=lambda r: r['expiry'])
        venue_spot = spots.get(metal)
        # the spot feed is a daily close and is often a day stale next to live futures: a front-contract premium that
        # annualises beyond a plausible carry (USD ≤ 12%, TRY gram ≤ 80%) means the gap is timing, not carry → no spot
        if venue_spot and cur:
            d0 = max(1, (cur[0]['expiry'] - TODAY).days)
            if 0.5 < cur[0]['price'] / venue_spot < 2:
                lim = 80 if metal.endswith('_try') else 12
                if abs((cur[0]['price'] / venue_spot - 1) * 100 * 365 / d0) > lim:
                    venue_spot = None
        # VİOP USD-quoted metals share the CME spot; VİOP TRY gram contracts use gram spot when quoted per gram
        prev = None
        for r in cur:
            d = (r['expiry'] - TODAY).days
            S = venue_spot
            if S and not 0.5 < r['price'] / S < 2:  # different unit (e.g. per kg, per 1000) — compare to the first contract instead
                S = None
            prem = (r['price'] / S - 1) * 100 if S else None
            f0, d0 = cur[0]['price'], (cur[0]['expiry'] - TODAY).days
            ann = ((r['price'] / f0) ** (365 / (d - d0)) - 1) * 100 if r is not cur[0] and d - d0 >= 20 else None
            step = None
            if prev:
                dd = d - prev[0]
                if dd > 0:
                    step = ((r['price'] / prev[1]) ** (365 / dd) - 1) * 100
                    lo, hi = (-5, 90) if metal.endswith('_try') else (-10, 15)
                    if dd >= 20 and not lo < step < hi:  # carry no market would hold: an untraded VİOP/CME month at an old price
                        print('  skip', r['code'], f'step {step:.1f}%')
                        continue
            lease = (usd_r - ann) if (ann is not None and usd_r is not None and not metal.endswith('_try')) else None
            front_prem = (r['price'] / f0 - 1) * 100
            out.append([metal, names.get(metal, metal), r['venue'], r['code'], r['expiry'].isoformat(), str(d), f"{r['price']:.4f}",
                        f'{S:.4f}' if S else '', f'{prem:.4f}' if prem is not None else '', f'{ann:.4f}' if ann is not None else '',
                        f'{step:.4f}' if step is not None else '', f'{lease:.4f}' if lease is not None else '', f'{front_prem:.4f}'])
            prev = (d, r['price'])
    if len(out) < 6:
        print('metal_curve: yalnız', len(out), 'satır; eski dosya korunuyor')
        return
    cols = ['metal', 'name', 'venue', 'code', 'expiry', 'days', 'price', 'spot', 'prem_pct', 'ann_pct', 'step_ann_pct', 'lease_pct', 'front_pct']
    lines = ['## metadata', 'source: COMEX/NYMEX vadeli (Yahoo Finance, ~10-15 dk gecikmeli), VİOP kıymetli maden vadeli (İş Yatırım), spot borsapy',
             f'updated: {dt.datetime.now(TZ):%Y-%m-%d %H:%M} Istanbul', f'usd_rate: {usd_r if usd_r is not None else ""}', '## data', '```tsv', '\t'.join(cols)]
    lines += ['\t'.join(r) for r in out] + ['```']
    open(os.path.join(D, 'metal_curve.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    by = {}
    for r in out:
        by[r[0]] = by.get(r[0], 0) + 1
    print('metal_curve:', len(out), 'kontrat ·', ', '.join(f'{k} {v}' for k, v in by.items()), '· spot', {k: (round(v, 2) if v else None) for k, v in spots.items()})


if __name__ == '__main__':
    main()
