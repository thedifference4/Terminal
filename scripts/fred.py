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


# A · ANALYSIS › FCST revenue drivers (monthly / quarterly, from 2000) → data/fred_drv.json, same shape. Kind v volume
# (real), n nominal value, p price. A series FRED does not have is skipped.
DRV = {
    'PCE': ('Personal consumption expenditures', 'm', 'n'), 'PCEC96': ('Real personal consumption', 'm', 'v'),
    'RSAFS': ('Retail & food services sales', 'm', 'n'), 'RSXFS': ('Retail sales ex food services', 'm', 'n'), 'RSNSR': ('Nonstore (online) retail sales', 'm', 'n'),
    'RSFSDP': ('Restaurant & bar sales', 'm', 'n'), 'RSGASS': ('Gasoline station sales', 'm', 'n'), 'RSHPCS': ('Health & personal care store sales', 'm', 'n'),
    'RSCCAS': ('Clothing store sales', 'm', 'n'), 'RSFHFS': ('Furniture store sales', 'm', 'n'), 'RSBMGESD': ('Building materials & garden sales', 'm', 'n'),
    'RSDBS': ('Food & beverage store sales', 'm', 'n'), 'RSEAS': ('Electronics & appliance store sales', 'm', 'n'), 'RSMVPD': ('Motor vehicle & parts dealer sales', 'm', 'n'),
    'TOTALSA': ('Light vehicle sales (units)', 'm', 'v'), 'HOUST': ('Housing starts', 'm', 'v'), 'TTLCONS': ('Construction spending', 'm', 'n'),
    'IPMAN': ('Industrial production: manufacturing', 'm', 'v'), 'IPG3344S': ('Industrial production: semiconductors', 'm', 'v'),
    'IPG325S': ('Industrial production: chemicals', 'm', 'v'), 'IPG211S': ('Industrial production: oil & gas extraction', 'm', 'v'), 'IPUTIL': ('Industrial production: utilities', 'm', 'v'),
    'IPG331S': ('Industrial production: primary metals', 'm', 'v'), 'IPG3361T3S': ('Industrial production: motor vehicles & parts', 'm', 'v'),
    'IPG311A2S': ('Industrial production: food, beverage & tobacco', 'm', 'v'), 'IPG322S': ('Industrial production: paper', 'm', 'v'),
    'IPG3364S': ('Industrial production: aerospace', 'm', 'v'), 'IPG333S': ('Industrial production: machinery', 'm', 'v'),
    'GDP': ('Nominal GDP', 'q', 'n'), 'PNFI': ('Business fixed investment', 'q', 'n'), 'Y033RC1Q027SBEA': ('Equipment investment', 'q', 'n'),
    'Y001RC1Q027SBEA': ('Intellectual property investment (software, R&D)', 'q', 'n'), 'DHLCRC1Q027SBEA': ('Health care spending (PCE)', 'q', 'n'),
    'REVOLSL': ('Revolving consumer credit (cards)', 'm', 'n'), 'TOTALSL': ('Consumer credit', 'm', 'n'), 'BUSLOANS': ('Business loans (C&I)', 'm', 'n'),
    'DGORDER': ('Durable goods orders', 'm', 'n'), 'NEWORDER': ('Core capital goods orders', 'm', 'n'), 'TSIFRGHT': ('Freight transportation index', 'm', 'v'),
    'AIRRPMTSI': ('Airline revenue passenger miles', 'm', 'v'),
    'CPIAUCSL': ('CPI, all items', 'm', 'p'), 'CUSR0000SAF11': ('CPI: food at home', 'm', 'p'), 'CUSR0000SEFV': ('CPI: food away from home', 'm', 'p'),
    'CUSR0000SETB01': ('CPI: gasoline', 'm', 'p'), 'CUSR0000SEHF01': ('CPI: electricity', 'm', 'p'), 'CUSR0000SAM': ('CPI: medical care', 'm', 'p'),
    'CUSR0000SAA': ('CPI: apparel', 'm', 'p'), 'CUSR0000SETA01': ('CPI: new vehicles', 'm', 'p'), 'CUSR0000SAH1': ('CPI: shelter', 'm', 'p'),
    'CUSR0000SETG01': ('CPI: airline fares', 'm', 'p'), 'CUSR0000SAS': ('CPI: services', 'm', 'p'), 'PPIACO': ('PPI: all commodities', 'm', 'p'),
    'WPU101': ('PPI: iron & steel', 'm', 'p'), 'PCU325325': ('PPI: chemicals', 'm', 'p'), 'PCOPPUSDM': ('Copper price', 'm', 'p'),
    'MCOILWTICO': ('WTI crude oil (monthly)', 'm', 'p'), 'MHHNGSP': ('Henry Hub natural gas (monthly)', 'm', 'p'),
}
KEY = os.environ.get('FRED_API_KEY', '').strip()
T0 = time.time()
BUDGET = 17 * 60  # stay well inside the job timeout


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
    drivers()


def drivers():
    out = OUT.parent / 'fred_drv.json'
    old = json.loads(out.read_text()) if out.exists() else {'s': {}}
    s = {}
    for i, (t, f, k) in DRV.items():
        rows = get(i)
        if not rows:
            if i in old['s']:
                s[i] = old['s'][i]
            print(i, 'failed', flush=True)
            continue
        rows = [r for r in rows if r[0] >= '2000-01-01']
        s[i] = {'t': t, 'f': f, 'k': k, 'd': [a for a, _ in rows], 'v': [round(b, 4) for _, b in rows]}
        time.sleep(0.4)
    print('drivers', len(s), 'of', len(DRV), flush=True)
    if s:
        out.write_text(json.dumps({'asof': dt.datetime.utcnow().strftime('%Y-%m-%d %H:%M'), 's': s}, separators=(',', ':')))


if __name__ == '__main__':
    main()
