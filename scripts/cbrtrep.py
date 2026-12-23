#!/usr/bin/env python3
"""data/cbrt_targets.txt: year-end forecast and interim inflation targets from the CBRT's latest Inflation Report (JSON).
Opens the report page of the current or the previous quarters (…/Inflation+Report/<year>/Inflation+Report+<year>+-+<I..IV>), takes its
PDF and reads the sentences on the forecast and the interim targets. The file is rewritten only when the numbers make sense."""
import datetime as dt
import io
import json
import pathlib
import re
import sys
import time

import requests

from chain import bundle

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'cbrt_targets.txt'
BASE = 'https://www.tcmb.gov.tr/wps/wcm/connect/EN/TCMB+EN/Main+Menu/Publications/Reports/Inflation+Report/{y}/Inflation+Report+{y}+-+{q}'
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36'}
Q = ['I', 'II', 'III', 'IV']
S = requests.Session()
S.headers.update(UA)


def get(url, n=2):
    """The site drops some connections: a few quiet retries, then the caller gives up."""
    for i in range(n):
        try:
            return S.get(url, timeout=90, verify=bundle('www.tcmb.gov.tr'))
        except requests.RequestException as e:
            print('  try', i + 1, type(e).__name__, str(getattr(e, '__context__', '') or e)[-170:])
            if i == n - 1:
                raise
            time.sleep(8 * (i + 1))
MON = 'January|February|March|April|May|June|July|August|September|October|November|December'


def parse(t):
    """{'date', 'fc': {year: %}, 'target': {year: %}} from the text of a report"""
    t = re.sub(r'\s+', ' ', t.replace('\u00a0', ' '))
    n = r'(\d{1,2}(?:\.\d+)?)\s*(?:%|percent)'
    fc, tg = {}, {}
    m = re.search(r'[Ii]nflation is (?:forecast|projected|expected) to be ' + n + r' at end-(20\d\d)', t)
    if m:
        fc[m.group(2)] = float(m.group(1))
    m = re.search(r'interim (?:inflation )?targets? for (20\d\d) (?:has|have|was|were)[^.%]{0,60}?(?:at|to) ' + n, t)
    if m:
        tg[m.group(1)] = float(m.group(2))
    m = re.search(r'targets? for (20\d\d) and (20\d\d) (?:has|have|was|were)[^.%]{0,60}?(?:at|to) ' + n + r'(?:,)? and ' + n, t)
    if m:
        tg[m.group(1)], tg[m.group(2)] = float(m.group(3)), float(m.group(4))
    d = re.search(r'(%s) (\d{1,2}), (20\d\d)' % MON, t)
    return {'date': dt.datetime.strptime(' '.join(d.groups()), '%B %d %Y').date().isoformat() if d else None, 'fc': fc, 'target': tg}


def ok(x):
    v = list(x['fc'].values()) + list(x['target'].values())
    return bool(x['date'] and x['fc'] and len(x['target']) >= 2 and all(3 <= k <= 80 for k in v))


def main():
    import pdfplumber
    today = dt.date.today()
    y, q = today.year, (today.month - 1) // 3
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    for _ in range(3):
        url = BASE.format(y=y, q=Q[q])
        try:
            r = get(url)
            pdf = [u for u in re.findall(r'href="([^"]+\.pdf[^"]*)"', r.text) if 'MOD=AJPERES' in u or u.lower().endswith('.pdf')] if r.ok else []
            print(url.rsplit('/', 1)[1], r.status_code, len(pdf), 'pdf')
            for u in pdf[:6]:
                u = u.replace('&amp;', '&')
                b = get(u if u.startswith('http') else 'https://www.tcmb.gov.tr' + u)
                if b.content[:4] != b'%PDF':
                    continue
                with pdfplumber.open(io.BytesIO(b.content)) as p:
                    x = parse('\n'.join((g.extract_text() or '') for g in p.pages[:14]))
                print(' ', u[-60:], x)
                if ok(x):
                    if x['date'] >= old.get('date', ''):
                        OUT.write_text(json.dumps(dict(x, name=f'{y}-{Q[q]}', source=url), ensure_ascii=False) + '\n', encoding='utf-8')
                    return 0
        except Exception as e:  # noqa: BLE001
            print(type(e).__name__, str(e)[:160])
        y, q = (y, q - 1) if q else (y - 1, 3)
    print('no report read; the last file is kept')
    return 0


if __name__ == '__main__':
    sys.exit(main())
