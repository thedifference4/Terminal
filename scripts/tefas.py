#!/usr/bin/env python3
"""TEFAS fund files straight from tefas.gov.tr (the 2026 /api/funds JSON services; the old /api/DB ones return 404 since 2 Dec 2026).

Runs on GitHub Actions (daily.yml). Two calls per fund type (YAT = investment funds, EMK = pension funds):
  POST /api/DB/BindComparisonFundReturns  -> every fund's category and 1M/3M/6M/YTD/1Y/3Y/5Y returns
  POST /api/DB/BindHistoryInfo            -> last ~10 days of price, fund size and investor count for every fund
Daily and weekly returns come from the price history. Files written (layout kept identical to the old borsapy files):
  fq1, fq2, fq3              the funds listed in each file's `symbols:` line
  fmm, fdebt                 money-market / debt funds, top N by 1-month return
  fc_hisse … fc_serbest      category leaders by 1-year return; fc_bes = pension funds
A file is left untouched when its data could not be built.
"""
import datetime as dt
import math
import os
import re
import sys
import time

import requests

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
BASE = 'https://www.tefas.gov.tr'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
S = requests.Session()
S.headers.update({'User-Agent': UA, 'Origin': BASE, 'Referer': BASE + '/FonKarsilastirma.aspx', 'X-Requested-With': 'XMLHttpRequest',
                  'Accept': 'application/json, text/javascript, */*; q=0.01', 'Accept-Language': 'tr-TR,tr;q=0.9'})
TZ = dt.timezone(dt.timedelta(hours=3))


API = BASE + '/api/funds/'
J = requests.Session()
J.headers.update({'User-Agent': UA, 'Content-Type': 'application/json', 'Accept': 'application/json', 'Origin': BASE, 'Referer': BASE + '/'})
CALLS = [0]
LOST = [0]  # calls in a row that got no connection at all, retries included


class Down(RuntimeError):
    """TEFAS has stopped answering this runner: every further call would only wait for its time-out"""


def api(ep, body, tries=4):
    """POST to the 2026 TEFAS JSON API (/api/funds/*); returns resultList."""
    if LOST[0] >= 2:
        raise Down('TEFAS does not answer, skipped')
    last, net = None, False
    for i in range(tries):
        try:
            CALLS[0] += 1
            r = J.post(API + ep, json=body, timeout=(10, 20 if body.get('fonKodu') else 60))  # one fund answers within a second
            if r.status_code == 429:  # burst block, clears in ~45 s
                last = '429'
                print(f'  {ep}: 429, waiting', file=sys.stderr)
                time.sleep(50)
                continue
            r.raise_for_status()
            LOST[0], net = 0, False
            j = r.json()
            if isinstance(j, dict):
                if j.get('errorMessage'):
                    raise RuntimeError(j['errorMessage'])
                return j.get('resultList') or []
            return j or []
        except Exception as e:  # noqa: BLE001
            last = e
            print(f'  {ep} {body.get("fonKodu", body.get("fonTipi", ""))}: {e}', file=sys.stderr)
            net = isinstance(e, (requests.ConnectionError, requests.Timeout))
            if i < tries - 1:
                time.sleep((3, 15, 45)[min(i, 2)] if net else 2 * (i + 1))  # a dropped connection is usually a burst block
    if net:
        LOST[0] += 1
    raise RuntimeError(last)


def f(v):
    if isinstance(v, str):
        v = v.replace('.', '').replace(',', '.') if ',' in v else v
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def returns(kind):
    rows = api('fonGetiriBazliBilgiGetir', {'fonTipi': kind, 'dil': 'TR', 'calismaTipi': 2, 'donemGetiri1a': '1', 'donemGetiri3a': '1', 'donemGetiri6a': '1',
                                           'donemGetiriyb': '1', 'donemGetiri1y': '1', 'donemGetiri3y': '1', 'donemGetiri5y': '1'})
    if rows:
        print(f'{kind} returns keys:', sorted(rows[0].keys()), file=sys.stderr)
    out = {}
    for r in rows:
        c = (r.get('fonKodu') or '').strip()
        if not c:
            continue
        out[c] = {'code': c, 'name': (r.get('fonUnvan') or '').strip(), 'category': (r.get('fonTurAciklama') or '').strip(),
                  'return_1m': f(r.get('getiri1a')), 'return_3m': f(r.get('getiri3a')), 'return_6m': f(r.get('getiri6a')), 'return_ytd': f(r.get('getiriyb')),
                  'return_1y': f(r.get('getiri1y')), 'return_3y': f(r.get('getiri3y')), 'return_5y': f(r.get('getiri5y'))}
    return out


SHOWN = [False]


def detail(code):
    """Price, daily return, size and investors (fonBilgiGetir) + weekly return from the 1-month price history (fonFiyatBilgiGetir)."""
    out = {}
    try:
        info = api('fonBilgiGetir', {'fonKodu': code})
        if info:
            i = info[0]
            if not SHOWN[0]:
                print('fonBilgiGetir keys:', sorted(i.keys()), file=sys.stderr)
                SHOWN[0] = True
            out.update({'price': f(i.get('sonFiyat')), 'fund_size': f(i.get('portBuyukluk')), 'investor_count': f(i.get('yatirimciSayi')),
                        'daily_return': f(i.get('gunlukGetiri'))})
            if i.get('haftalikGetiri') is not None:
                out['weekly_return'] = f(i.get('haftalikGetiri'))
    except Exception as e:  # noqa: BLE001
        print(f'{code} info: {e}', file=sys.stderr)
    time.sleep(0.25)
    if 'weekly_return' not in out:
        try:
            rows = api('fonFiyatBilgiGetir', {'fonKodu': code, 'dil': 'TR', 'periyod': 1})
            v = sorted((str(r.get('tarih'))[:10], f(r.get('fiyat'))) for r in rows if r.get('tarih') and f(r.get('fiyat')))
            if v:
                last = v[-1]
                d0 = dt.date.fromisoformat(last[0])
                wk = [x for x in v if dt.date.fromisoformat(x[0]) <= d0 - dt.timedelta(days=7)]
                out['asof'] = last[0]
                out.setdefault('price', last[1])
                if out.get('price') is None:
                    out['price'] = last[1]
                if out.get('daily_return') is None and len(v) > 1:
                    out['daily_return'] = (last[1] / v[-2][1] - 1) * 100
                out['weekly_return'] = (last[1] / wk[-1][1] - 1) * 100 if wk else None
        except Exception as e:  # noqa: BLE001
            print(f'{code} history: {e}', file=sys.stderr)
        time.sleep(0.25)
    return out


def fmt(v):
    if v is None:
        return 'nan'
    if isinstance(v, float):
        if not math.isfinite(v):
            return 'nan'
        return ('%.4f' % v).rstrip('0').rstrip('.')
    return str(v)


ALIAS = {'monthly_return': 'return_1m', 'three_month_return': 'return_3m', 'six_month_return': 'return_6m', 'ytd_return': 'return_ytd',
         'one_year_return': 'return_1y', 'three_year_return': 'return_3y', 'five_year_return': 'return_5y', 'total_assets': 'fund_size'}


def read(name):
    t = open(os.path.join(D, name + '.txt'), encoding='utf-8').read()
    meta = dict(re.findall(r'^(\w+):\s*(.*)$', t.split('```tsv')[0], flags=re.M))
    body = t.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')
    return meta, body[0].split('\t'), len(body) - 1


def write(name, meta, cols, recs, section='funds'):
    bare = sum(1 for r in recs if r.get('price') is None and r.get('fund_size') is None)
    if bare > len(recs) // 4:  # TEFAS stopped answering half way: a complete older file is better than one full of gaps
        print(f'{name}: {bare}/{len(recs)} funds without details, kept', file=sys.stderr)
        return
    out = ['## metadata'] + [f'{k}: {v}' for k, v in meta.items()] + [f'## {section}', '```tsv', '\t'.join(cols)]
    for r in recs:
        out.append('\t'.join('' if (c == 'company' and not r.get(c)) else fmt(r.get(ALIAS.get(c, c))) for c in cols))
    out.append('```')
    tail = []
    if name.startswith(('fmm', 'fdebt', 'fc_')):
        tail = [f'total_count: {len(recs)}']
    open(os.path.join(D, name + '.txt'), 'w', encoding='utf-8').write('\n'.join(out + tail) + '\n')
    print(f'{name}: {len(recs)} rows')


CATS = {'fc_hisse': 'Hisse Senedi', 'fc_degisken': 'Değişken', 'fc_katilim': 'Katılım', 'fc_sepet': 'Fon Sepeti', 'fc_serbest': 'Serbest',
        'fmm': 'Para Piyasası', 'fdebt': 'Borçlanma Araçları'}


MIN_SIZE = 10e6  # TL; tiny funds make noisy leaders


def sane(x):
    """Drop funds whose TEFAS returns are broken by a unit split / re-denomination (e.g. -99.9 % over 3 months)."""
    return all(x.get(k) is None or x[k] > -90 for k in ('return_1m', 'return_3m', 'return_6m', 'return_ytd', 'return_1y', 'return_3y'))


def main():
    now = dt.datetime.now(TZ)
    stamp = now.strftime('%Y-%m-%dT%H:%M:%S')
    funds = {}
    for kind in ('YAT', 'EMK'):
        try:
            r = returns(kind)
        except Exception as e:  # noqa: BLE001
            print(f'{kind} failed: {e}', file=sys.stderr)
            continue
        for c, x in r.items():
            x['kind'] = kind
            funds[c] = x
        print(f'{kind}: {len(r)} funds with returns')
    if len(funds) < 300:
        sys.exit('too few funds; files kept')
    # per-fund details only for the funds that can appear in a file
    want = set()
    for name in ('fq1', 'fq2', 'fq3'):
        try:
            want |= {s.strip() for s in read(name)[0].get('symbols', '').split(',') if s.strip()}
        except Exception:  # noqa: BLE001
            pass
    for name, cat in list(CATS.items()) + [('fc_bes', None)]:
        try:
            n = read(name)[2]
        except Exception:  # noqa: BLE001
            n = 12
        key = 'return_1m' if name in ('fmm', 'fdebt') else 'return_1y'
        kind = 'EMK' if cat is None else 'YAT'
        pool = [x for x in funds.values() if x['kind'] == kind and (cat is None or cat.lower() in x['category'].lower()) and x.get(key) is not None and sane(x)]
        pool.sort(key=lambda x: x[key], reverse=True)
        want |= {x['code'] for x in pool[:max(n, 12) + 15]}
    want &= set(funds)
    t0 = time.time()
    for c in sorted(want):
        funds[c].update(detail(c))
    print(f'details: {len(want)} funds, {CALLS[0]} calls, {time.time() - t0:.0f}s')
    # fq*: fixed symbol lists
    for name in ('fq1', 'fq2', 'fq3'):
        try:
            meta, cols, _ = read(name)
            syms = [s.strip() for s in meta.get('symbols', '').split(',') if s.strip()]
            recs = [funds[s] for s in syms if s in funds]
            if len(recs) < max(1, len(syms) // 2):
                print(f'{name}: only {len(recs)}/{len(syms)} found, kept', file=sys.stderr)
                continue
            write(name, {'market': 'fund', 'symbols': ', '.join(syms), 'timestamp': stamp, 'source': 'TEFAS (tefas.gov.tr)', 'successful_count': len(recs),
                         'failed_count': len(syms) - len(recs)}, cols, recs)
        except Exception as e:  # noqa: BLE001
            print(f'{name}: {e}', file=sys.stderr)
    # category screens
    big = lambda x: (x.get('fund_size') or 0) >= MIN_SIZE and sane(x)
    for name, cat in CATS.items():
        try:
            meta, cols, n = read(name)
            key = 'return_1m' if name in ('fmm', 'fdebt') else 'return_1y'
            pool = [x for x in funds.values() if x['kind'] == 'YAT' and cat.lower() in x['category'].lower() and big(x) and x.get(key) is not None]
            pool.sort(key=lambda x: x[key], reverse=True)
            recs = pool[:max(n, 12)]
            if len(recs) < 3:
                print(f'{name}: category "{cat}" matched {len(pool)}, kept', file=sys.stderr)
                continue
            write(name, {'source': 'TEFAS (tefas.gov.tr)', 'timestamp': stamp, 'fund_type': 'YAT', 'category_filter': cat, 'sort_by': key}, cols, recs)
        except Exception as e:  # noqa: BLE001
            print(f'{name}: {e}', file=sys.stderr)
    try:
        meta, cols, n = read('fc_bes')
        pool = sorted((x for x in funds.values() if x['kind'] == 'EMK' and big(x) and x.get('return_1y') is not None), key=lambda x: x['return_1y'], reverse=True)
        if len(pool) >= 3:
            write('fc_bes', {'source': 'TEFAS (tefas.gov.tr)', 'timestamp': stamp, 'fund_type': 'EMK', 'sort_by': 'return_1y'}, cols, pool[:max(n, 12)])
    except Exception as e:  # noqa: BLE001
        print(f'fc_bes: {e}', file=sys.stderr)
    cats = sorted({x['category'] for x in funds.values() if x['kind'] == 'YAT'})
    print('YAT categories:', cats)


if __name__ == '__main__':
    main()
