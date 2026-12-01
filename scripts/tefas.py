#!/usr/bin/env python3
"""TEFAS fund files straight from tefas.gov.tr (the JSON services behind its comparison and history pages).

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


def post(path, data):
    last = None
    for i in range(4):
        try:
            if i == 0:
                S.get(BASE + '/FonKarsilastirma.aspx', timeout=30)  # session cookie
            r = S.post(BASE + path, data=data, timeout=60)
            r.raise_for_status()
            j = r.json()
            return j.get('data', j) if isinstance(j, dict) else j
        except Exception as e:  # noqa: BLE001
            last = e
            print(f'  {path}: {e}', file=sys.stderr)
            time.sleep(3 * (i + 1))
    raise RuntimeError(last)


def f(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def returns(kind):
    rows = post('/api/DB/BindComparisonFundReturns', {'calismatipi': '2', 'fontip': kind, 'sfontur': '', 'kurucukod': '', 'fongrup': '', 'bastarih': 'Başlangıç',
                                                      'bittarih': 'Bitiş', 'fonturkod': '', 'fonunvantip': '', 'strperiod': '1,1,1,1,1,1,1', 'islemdurum': '1'})
    if rows:
        print(f'{kind} returns keys:', sorted(rows[0].keys()), file=sys.stderr)
    out = {}
    for r in rows or []:
        c = (r.get('FONKODU') or '').strip()
        if not c:
            continue
        out[c] = {'code': c, 'name': (r.get('FONUNVAN') or '').strip(), 'category': (r.get('FONTURACIKLAMA') or r.get('FONTUR') or '').strip(),
                  'return_1m': f(r.get('GETIRI1A')), 'return_3m': f(r.get('GETIRI3A')), 'return_6m': f(r.get('GETIRI6A')), 'return_ytd': f(r.get('GETIRIYB')),
                  'return_1y': f(r.get('GETIRI1Y')), 'return_3y': f(r.get('GETIRI3Y')), 'return_5y': f(r.get('GETIRI5Y'))}
    return out


def history(kind, today):
    frm = (today - dt.timedelta(days=12)).strftime('%d.%m.%Y')
    rows = post('/api/DB/BindHistoryInfo', {'fontip': kind, 'sfontur': '', 'fonkod': '', 'fongrup': '', 'bastarih': frm, 'bittarih': today.strftime('%d.%m.%Y'),
                                            'fonturkod': '', 'fonunvantip': '', 'kurucukod': ''})
    if rows:
        print(f'{kind} history keys:', sorted(rows[0].keys()), file=sys.stderr)
    h = {}
    for r in rows or []:
        c = (r.get('FONKODU') or '').strip()
        t = r.get('TARIH')
        try:
            t = int(t)
        except (TypeError, ValueError):
            continue
        h.setdefault(c, []).append((t, f(r.get('FIYAT')), f(r.get('PORTFOYBUYUKLUK')), f(r.get('KISISAYISI'))))
    out = {}
    for c, v in h.items():
        v = sorted(x for x in v if x[1])
        if not v:
            continue
        last = v[-1]
        prev = v[-2] if len(v) > 1 else None
        wk = [x for x in v if x[0] <= last[0] - 6.5 * 864e5]
        out[c] = {'price': last[1], 'fund_size': last[2], 'investor_count': last[3], 'asof': dt.datetime.fromtimestamp(last[0] / 1000, TZ).date().isoformat(),
                  'daily_return': (last[1] / prev[1] - 1) * 100 if prev else None, 'weekly_return': (last[1] / wk[-1][1] - 1) * 100 if wk else None}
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


def main():
    now = dt.datetime.now(TZ)
    stamp = now.strftime('%Y-%m-%dT%H:%M:%S')
    funds = {}
    for kind in ('YAT', 'EMK'):
        try:
            r = returns(kind)
            h = history(kind, now.date())
        except Exception as e:  # noqa: BLE001
            print(f'{kind} failed: {e}', file=sys.stderr)
            continue
        for c, x in r.items():
            x.update(h.get(c, {}))
            x['kind'] = kind
            funds[c] = x
        print(f'{kind}: {len(r)} funds with returns, {len(h)} with history')
    if len(funds) < 300:
        sys.exit('too few funds; files kept')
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
    big = lambda x: (x.get('fund_size') or 0) > 0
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
