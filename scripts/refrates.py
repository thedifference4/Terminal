#!/usr/bin/env python3
"""Reference money-market rates for Markets › Overview (WATCH section "Money market · reference rates"): data/refrates.txt.

  New York Fed (markets.newyorkfed.org API, no key): SOFR, EFFR, OBFR, SOFR 30/90/180-day averages, SOFR Index
  ECB data portal (data-api.ecb.europa.eu): €STR, EURIBOR 1M / 3M / 6M / 12M
  Bank of England (IADB): SONIA
USD LIBOR and GBP LIBOR were discontinued (last synthetic USD settings 30.09.2024); SOFR / Term-SOFR replaced them.
EURIBOR is the IBOR still published. One row per rate: last value (%), 1-day and 1-week change (bp), 3-month spark.
"""
import csv
import datetime as dt
import io
import json
import pathlib
import sys

import requests

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
H = {'User-Agent': 'Mozilla/5.0 (terminal data bot)', 'Accept': '*/*'}


def nyfed(path, key='percentRate'):
    r = requests.get(f'https://markets.newyorkfed.org/api/rates/{path}/last/90.json', headers=H, timeout=40)
    r.raise_for_status()
    rows = r.json().get('refRates') or []
    out = [(x['effectiveDate'], float(x[key])) for x in rows if x.get(key) not in (None, '')]
    return sorted(out)


def nyfed_avg(field):
    r = requests.get('https://markets.newyorkfed.org/api/rates/secured/sofrai/last/90.json', headers=H, timeout=40)
    r.raise_for_status()
    rows = r.json().get('refRates') or []
    return sorted((x['effectiveDate'], float(x[field])) for x in rows if x.get(field) not in (None, ''))


def ecb(key):
    r = requests.get(f'https://data-api.ecb.europa.eu/service/data/{key}', params={'lastNObservations': 90, 'format': 'csvdata'}, headers=H, timeout=40)
    r.raise_for_status()
    out = []
    for x in csv.DictReader(io.StringIO(r.text)):
        try:
            out.append((x['TIME_PERIOD'], float(x['OBS_VALUE'])))
        except (KeyError, ValueError):
            pass
    return sorted(out)


def boe(code):
    frm = (dt.date.today() - dt.timedelta(days=130)).strftime('%d/%b/%Y')
    r = requests.get('https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp',
                     params={'csv.x': 'yes', 'Datefrom': frm, 'Dateto': 'now', 'SeriesCodes': code, 'CSVF': 'TN', 'UsingCodes': 'Y', 'VPD': 'Y', 'VFD': 'N'},
                     headers=dict(H, Referer='https://www.bankofengland.co.uk/boeapps/database/'), timeout=40)
    r.raise_for_status()
    out = []
    for x in csv.reader(io.StringIO(r.text)):
        if len(x) >= 2:
            try:
                out.append((dt.datetime.strptime(x[0].strip(), '%d %b %Y').strftime('%Y-%m-%d'), float(x[1])))
            except ValueError:
                pass
    return sorted(out)


SRC = [
    ('SOFR', 'New York Fed · secured overnight', lambda: nyfed('secured/sofr')),
    ('SOFR 30-day avg', 'New York Fed', lambda: nyfed_avg('average30day')),
    ('SOFR 90-day avg', 'New York Fed · 3M compounded in arrears (USD LIBOR 3M successor base)', lambda: nyfed_avg('average90day')),
    ('SOFR 180-day avg', 'New York Fed', lambda: nyfed_avg('average180day')),
    ('EFFR', 'New York Fed · effective fed funds', lambda: nyfed('unsecured/effr')),
    ('OBFR', 'New York Fed · overnight bank funding', lambda: nyfed('unsecured/obfr')),
    ('€STR', 'ECB · euro short-term rate', lambda: ecb('EST/B.EU000A2X2A25.WT')),
    ('EURIBOR 1M', 'EMMI via ECB · monthly average', lambda: ecb('FM/M.U2.EUR.RT.MM.EURIBOR1MD_.HSTA')),
    ('EURIBOR 3M', 'EMMI via ECB · monthly average', lambda: ecb('FM/M.U2.EUR.RT.MM.EURIBOR3MD_.HSTA')),
    ('EURIBOR 6M', 'EMMI via ECB · monthly average', lambda: ecb('FM/M.U2.EUR.RT.MM.EURIBOR6MD_.HSTA')),
    ('EURIBOR 12M', 'EMMI via ECB · monthly average', lambda: ecb('FM/M.U2.EUR.RT.MM.EURIBOR1YD_.HSTA')),
    ('SONIA', 'Bank of England · sterling overnight', lambda: boe('IUDSOIA')),
]


def main():
    old = {}
    p = D / 'refrates.txt'
    if p.exists():
        for l in p.read_text(encoding='utf-8').splitlines():
            c = l.split('\t')
            if len(c) > 6 and c[0] not in ('label',):
                old[c[0]] = l
    lines, ok = [], 0
    for label, note, f in SRC:
        try:
            s = f()
            if len(s) < 2:
                raise ValueError('no data')
            v = [x[1] for x in s]
            last = v[-1]
            bp = lambda n: round((last - v[-1 - n]) * 100, 1) if len(v) > n else ''  # noqa: E731
            if 'monthly' in note:  # monthly series: no daily / weekly change; month-on-month in the note
                lines.append('\t'.join([label, f'{last:.4f}', '', '', ','.join(f'{x:.4f}' for x in v[-24:]), s[-1][0], f'{note}, m/m {bp(1):+} bp']))
            else:
                lines.append('\t'.join([label, f'{last:.4f}', str(bp(1)), str(bp(5)), ','.join(f'{x:.4f}' for x in v[-66:]), s[-1][0], note]))
            ok += 1
        except Exception as e:  # noqa: BLE001
            print(f'{label}: {e}', file=sys.stderr)
            if label in old:
                lines.append(old[label])
    now = dt.datetime.now(TZ)
    head = ['## metadata', 'source: New York Fed, ECB, Bank of England (scripts/refrates.py)', 'units: % ; d1, w1 in bp ; spark = last 66 observations',
            'note: USD and GBP LIBOR are discontinued; SOFR and SONIA are their successors, EURIBOR is still published',
            f'updated: {now:%Y-%m-%d %H:%M} Istanbul', '## data', '```tsv', 'label\tlast\td1\tw1\tspark\tdate\tnote']
    p.write_text('\n'.join(head + lines + ['```']) + '\n', encoding='utf-8')
    print(f'refrates: {ok}/{len(SRC)} rates')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
