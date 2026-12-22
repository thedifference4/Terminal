#!/usr/bin/env python3
"""Every TEFAS fund in one file (data/fund_all.txt) for the fund screener and the fund card.

Runs on GitHub Actions (daily.yml) after tefas.py, using the same /api/funds session and retry logic.
  fonGetiriBazliBilgiGetir   all funds of a type: name, category, risk class, 1M…5Y returns   (1 call per type)
  dagilimSiraliGetirT        all funds of a type: asset-type breakdown, % of fund            (paged, a few calls)
  fonBilgiGetir              one fund: price, size, investors, daily return                  (1 call per fund)
Size and investors cost one call per fund, so each run refreshes the DETAIL_PER_RUN funds whose figures are oldest;
the rest keep the values from earlier runs (their date is in det_date). The whole universe turns over in about a week.
A run that cannot fetch the returns keeps the old file.
"""
import datetime as dt
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tefas import Down, api, f  # noqa: E402

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
OUT = os.path.join(D, 'fund_all.txt')
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(TZ)
DETAIL_PER_RUN = int(os.environ.get('FUND_DETAILS', '450'))
BUDGET = int(os.environ.get('FUND_BUDGET', '900'))  # seconds for the per-fund detail calls
# a unit split or re-denomination leaves TEFAS returns like +4,667 % over 3 months; returns past these bounds are dropped
CAP = {'r1m': 60, 'r3m': 120, 'r6m': 200, 'ytd': 400, 'r1y': 400, 'r3y': 2500, 'r5y': 10000}
KINDS = ('YAT', 'EMK', 'BYF')
COLS = ['code', 'kind', 'category', 'name', 'risk', 'r1m', 'r3m', 'r6m', 'ytd', 'r1y', 'r3y', 'r5y', 'size', 'investors', 'price', 'd1',
        'det_date', 'alloc_date', 'alloc']
SKIP = {'fonKodu', 'fonUnvan', 'tarih', 'bilFiyat'}


def clean_name(n):
    n = re.sub(r'\s+', ' ', (n or '').strip())
    # TEFAS sometimes stores a dotless ı inside upper-case titles ("ÇALIŞANLARıNA")
    if sum(c.islower() for c in n) <= 3:
        n = n.replace('ı', 'I').replace('i', 'İ')
    return n


def returns(kind):
    rows = api('fonGetiriBazliBilgiGetir', {'fonTipi': kind, 'dil': 'TR', 'calismaTipi': 2, 'donemGetiri1a': '1', 'donemGetiri3a': '1', 'donemGetiri6a': '1',
                                           'donemGetiriyb': '1', 'donemGetiri1y': '1', 'donemGetiri3y': '1', 'donemGetiri5y': '1'})
    out = {}
    for r in rows:
        c = (r.get('fonKodu') or '').strip()
        if c:
            out[c] = {'code': c, 'kind': kind, 'category': (r.get('fonTurAciklama') or '').strip(), 'name': clean_name(r.get('fonUnvan')),
                      'risk': f(r.get('riskDegeri')), 'r1m': f(r.get('getiri1a')), 'r3m': f(r.get('getiri3a')), 'r6m': f(r.get('getiri6a')),
                      'ytd': f(r.get('getiriyb')), 'r1y': f(r.get('getiri1y')), 'r3y': f(r.get('getiri3y')), 'r5y': f(r.get('getiri5y'))}
            for k, cap in CAP.items():
                v = out[c][k]
                if v is not None and not -90 < v < cap:
                    out[c][k] = None
    return out


def allocations(kind):
    """Latest asset-type breakdown of every fund of a type; pages of 2000 rows over the last 5 days."""
    best, a, step = {}, 1, 2000
    while a < 40000:
        rows = api('dagilimSiraliGetirT', {'fonTipi': kind, 'fonKodu': None, 'aramaMetni': None, 'fonTurKod': None, 'fonGrubu': None, 'sfonTurKod': None,
                                           'basTarih': (NOW - dt.timedelta(days=5)).strftime('%Y%m%d'), 'bitTarih': NOW.strftime('%Y%m%d'), 'basSira': a,
                                           'bitSira': a + step - 1, 'fonTurAciklama': None, 'dil': 'TR', 'kurucuKod': None, 'sFonTurKod': '', 'fonKod': '',
                                           'fonGrup': '', 'fonUnvanTip': ''})
        for r in rows:
            c, d = (r.get('fonKodu') or '').strip(), str(r.get('tarih') or '')[:10]
            if c and d >= best.get(c, ('',))[0]:
                w = sorted(((k, f(v)) for k, v in r.items() if k not in SKIP and f(v)), key=lambda x: -abs(x[1]))
                best[c] = (d, ';'.join(f'{k}:{v:.2f}' for k, v in w))
        if len(rows) < step:
            break
        a += step
        time.sleep(0.5)
    return best


def read_old():
    old = {}
    try:
        body = open(OUT, encoding='utf-8').read().split('```tsv\n', 1)[1].split('```', 1)[0].strip().split('\n')
        cols = body[0].split('\t')
        for ln in body[1:]:
            r = dict(zip(cols, ln.split('\t')))
            old[r['code']] = r
    except (OSError, IndexError, KeyError):
        pass
    return old


def num(v, d=4):
    if v is None or v == '':
        return ''
    if isinstance(v, str):
        return v
    s = '%.*f' % (d, v)
    return s.rstrip('0').rstrip('.') if '.' in s else s


def main():
    funds = {}
    for kind in KINDS:
        try:
            r = returns(kind)
            print(f'{kind}: {len(r)} funds with returns')
            for c, x in r.items():
                funds.setdefault(c, x)
        except Exception as e:  # noqa: BLE001
            print(f'{kind} returns failed: {e}', file=sys.stderr)
    if len(funds) < 1000:
        sys.exit(f'only {len(funds)} funds; {OUT} kept')
    for kind in KINDS:
        try:
            al = allocations(kind)
            for c, (d, s) in al.items():
                if c in funds:
                    funds[c]['alloc_date'], funds[c]['alloc'] = d, s
            print(f'{kind}: allocation for {len(al)} funds')
        except Exception as e:  # noqa: BLE001
            print(f'{kind} allocation failed: {e}', file=sys.stderr)
    old = read_old()
    for c, x in funds.items():  # carry size / investors / price from earlier runs
        o = old.get(c, {})
        for k in ('size', 'investors', 'price', 'd1', 'det_date'):
            x.setdefault(k, o.get(k, ''))
        if not x.get('alloc') and o.get('alloc'):
            x['alloc'], x['alloc_date'] = o['alloc'], o.get('alloc_date', '')
    order = sorted(funds, key=lambda c: (funds[c].get('det_date') or '0000', c))[:DETAIL_PER_RUN]
    t0, ok = time.time(), 0
    for c in order:
        try:
            i = (api('fonBilgiGetir', {'fonKodu': c}, tries=2) or [{}])[0]
            if i:
                funds[c].update({'size': f(i.get('portBuyukluk')), 'investors': f(i.get('yatirimciSayi')), 'price': f(i.get('sonFiyat')),
                                 'd1': f(i.get('gunlukGetiri')), 'det_date': NOW.strftime('%Y-%m-%d')})
                ok += 1
        except Down as e:
            print(e, file=sys.stderr)
            break
        except Exception as e:  # noqa: BLE001
            print(f'{c} detail: {e}', file=sys.stderr)
        time.sleep(0.2)
        if time.time() - t0 > BUDGET:
            print('detail budget used up', file=sys.stderr)
            break
    print(f'details refreshed: {ok}/{len(order)} in {time.time() - t0:.0f}s')
    rows = sorted(funds.values(), key=lambda x: (x['kind'], x['category'], x['code']))
    dec = {'size': 0, 'investors': 0, 'price': 6, 'risk': 0}
    lines = ['## metadata', 'source: TEFAS (tefas.gov.tr) /api/funds', f'timestamp: {NOW:%Y-%m-%dT%H:%M:%S}', f'funds: {len(rows)}',
             f'with_allocation: {sum(1 for x in rows if x.get("alloc"))}', f'with_size: {sum(1 for x in rows if x.get("size") not in (None, ""))}',
             'returns: percent; size: TRY; alloc: asset-type code:weight % of fund, latest TEFAS breakdown', '## funds', '```tsv', '\t'.join(COLS)]
    for x in rows:
        lines.append('\t'.join(num(x.get(k), dec.get(k, 4)).replace('\t', ' ') if not isinstance(x.get(k), str) else x.get(k).replace('\t', ' ') for k in COLS))
    lines.append('```')
    open(OUT, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print(f'fund_all: {len(rows)} funds written')


if __name__ == '__main__':
    main()
