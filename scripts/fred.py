#!/usr/bin/env python3
"""US economy & investment markets (P · PORTFOLIO › MACRO): FRED series via the public fredgraph CSV (no key).
Daily series are kept as the last value of each week (Friday), monthly and quarterly as published, from 1985.
Writes data/fred.json: {asof, s: {ID: {t: title, f: 'w'|'m'|'q', d: [YYYY-MM-DD], v: [float]}}}."""
import csv
import datetime as dt
import io
import json
import pathlib
import os
import time

import requests

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'fred.json'
START = '1985-01-01'
SER = {  # id: (title, kind)  kind d = daily → weekly, m monthly, q quarterly
    'DGS3MO': ('3-month Treasury yield', 'd'), 'DGS2': ('2-year Treasury yield', 'd'), 'DGS5': ('5-year Treasury yield', 'd'),
    'DGS10': ('10-year Treasury yield', 'd'), 'DGS30': ('30-year Treasury yield', 'd'), 'DFF': ('Effective federal funds rate', 'd'),
    'DFII5': ('5-year TIPS real yield', 'd'), 'DFII10': ('10-year TIPS real yield', 'd'), 'T10YIE': ('10-year breakeven inflation', 'd'),
    'T5YIFR': ('5y5y forward inflation expectation', 'd'), 'THREEFYTP10': ('10-year term premium (Kim-Wright)', 'd'),
    'BAMLC0A0CM': ('US investment-grade corporate OAS', 'd'), 'BAMLH0A0HYM2': ('US high-yield OAS', 'd'), 'BAA10Y': ('Moody\'s Baa − 10y Treasury', 'd'),
    'VIXCLS': ('VIX', 'd'), 'SP500': ('S&P 500', 'd'), 'DTWEXBGS': ('Broad US dollar index', 'd'), 'DCOILWTICO': ('WTI crude oil', 'd'),
    'CPIAUCSL': ('CPI, all items', 'm'), 'CPILFESL': ('CPI, core', 'm'), 'PCEPILFE': ('Core PCE price index', 'm'), 'UNRATE': ('Unemployment rate', 'm'),
    'INDPRO': ('Industrial production', 'm'), 'USREC': ('NBER recession indicator', 'm'), 'RECPROUSM156N': ('Smoothed recession probability', 'm'),
    'UMCSENT': ('Michigan consumer sentiment', 'm'), 'GDPC1': ('Real GDP', 'q'), 'GDPPOT': ('Real potential GDP', 'q'), 'NROU': ('Natural rate of unemployment', 'q'),
}


KEY = os.environ.get('FRED_API_KEY', '').strip()
T0 = time.time()
BUDGET = 14 * 60  # stay well inside the job timeout


def api(i):
    r = requests.get('https://api.stlouisfed.org/fred/series/observations', timeout=(10, 40),
                     params={'series_id': i, 'observation_start': START, 'api_key': KEY, 'file_type': 'json'})
    r.raise_for_status()
    return [(o['date'], float(o['value'])) for o in r.json()['observations'] if o['value'] not in ('.', '')]


def graph(i):
    r = requests.get('https://fred.stlouisfed.org/graph/fredgraph.csv', params={'id': i, 'cosd': START}, timeout=(10, 40),
                     headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36', 'Accept': 'text/csv,*/*'})
    r.raise_for_status()
    if not r.text.startswith(('observation_date', 'DATE')):
        raise ValueError('not csv: ' + r.text[:60])
    return [(a, float(b)) for a, b in list(csv.reader(io.StringIO(r.text)))[1:] if b not in ('.', '')]


def get(i):
    for k in range(2):
        for f in ((api, graph) if KEY else (graph,)):
            if time.time() - T0 > BUDGET:
                return None
            try:
                return f(i)
            except Exception as e:  # noqa: BLE001
                print(i, f.__name__, 'try', k, type(e).__name__, str(e)[:120], flush=True)
        time.sleep(2)
    return None


def weekly(rows):
    out = {}
    for d, v in rows:
        x = dt.date.fromisoformat(d)
        fri = x + dt.timedelta(days=(4 - x.weekday()) % 7)
        out[fri.isoformat()] = v
    return sorted(out.items())


def main():
    old = json.loads(OUT.read_text()) if OUT.exists() else {'s': {}}
    s = {}
    fails = 0
    for n, (i, (t, k)) in enumerate(SER.items()):
        rows = get(i) if not (n >= 3 and fails == n) else None  # first three all failed: source unreachable, keep old data
        fails += 0 if rows else 1
        if not rows:
            print(i, 'failed; kept previous') if i in old['s'] else print(i, 'failed')
            if i in old['s']:
                s[i] = old['s'][i]
            continue
        if k == 'd':
            rows = weekly(rows)
        s[i] = {'t': t, 'f': 'w' if k == 'd' else k, 'd': [a for a, _ in rows], 'v': [round(b, 4) for _, b in rows]}
        print(i, len(rows), rows[-1], flush=True)
        time.sleep(0.6)
    if not s:
        print('no FRED data fetched', flush=True)
        return
    OUT.write_text(json.dumps({'asof': dt.datetime.utcnow().strftime('%Y-%m-%d %H:%M'), 's': s}, separators=(',', ':')))


if __name__ == '__main__':
    main()
