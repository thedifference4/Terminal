#!/usr/bin/env python3
"""data/trlive.txt: live Turkish government benchmark yields (3M, 6M, 9M, 2Y, 3Y, 5Y, 10Y) for FIXED INCOME > GOVT 1.

Source: Investing.com "Turkey government bonds" table (server-rendered HTML; yield, previous close, quote time). Runs inside
scripts/livequotes.py (every ~5 minutes in the session) with the same browser-fingerprint client as scripts/cds.py.
Kept as is when the fetch fails or fewer than three tenors parse, so a blocked source never wipes good data.
Columns: tenor, years, yield, prev, time (HH:MM:SS today or dd/mm), date (ISO)."""
import datetime as dt
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
F = ROOT / 'data' / 'trlive.txt'
TZ = dt.timezone(dt.timedelta(hours=3))
YEARS = {'3M': 0.25, '6M': 0.5, '9M': 0.75, '1Y': 1.0, '2Y': 2.0, '3Y': 3.0, '5Y': 5.0, '7Y': 7.0, '10Y': 10.0}


def session():
    try:
        from curl_cffi import requests as cr
        s = cr.Session(impersonate='chrome')
    except Exception:  # noqa: BLE001
        import requests
        s = requests.Session()
    s.headers.update({'Accept-Language': 'en-US,en;q=0.9', 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'})
    return s


def num(x):
    try:
        return float(str(x).replace(',', '').replace('%', '').strip())
    except ValueError:
        return None


def main():
    import lxml.html
    now = dt.datetime.now(TZ)
    r = session().get('https://www.investing.com/rates-bonds/turkey-government-bonds', timeout=30)
    if r.status_code != 200:
        print('trlive: HTTP', r.status_code); return 0
    out = []
    for tr in lxml.html.fromstring(r.text).iter('tr'):
        c = [re.sub(r'\s+', ' ', td.text_content()).strip() for td in tr.findall('td')]
        i = next((j for j, x in enumerate(c) if re.fullmatch(r'(?:Turkey|T[uü]rkiye)\s+(\d+[MY])', x)), None)
        if i is None:
            continue
        ten = re.search(r'(\d+[MY])$', c[i]).group(1)
        nums = [num(x) for x in c[i + 1:i + 3]]
        tm = c[-1]
        if ten not in YEARS or nums[0] is None or not 5 < nums[0] < 90:
            continue
        if re.fullmatch(r'\d{1,2}:\d{2}(:\d{2})?', tm):
            d = now.date()
        else:
            m = re.fullmatch(r'(\d{1,2})/(\d{1,2})', tm)
            if not m:
                continue
            d = dt.date(now.year, int(m.group(2)), int(m.group(1)))
            if d > now.date() + dt.timedelta(days=1):
                d = d.replace(year=d.year - 1)
        out.append([ten, f'{YEARS[ten]:g}', f'{nums[0]:.3f}', '' if nums[1] is None else f'{nums[1]:.3f}', tm, d.isoformat()])
    if len(out) < 3:
        doc = lxml.html.fromstring(r.text)
        print('trlive: only', len(out), 'tenors parsed; file unchanged;', len(r.text), 'bytes,', len(list(doc.iter('tr'))), 'rows,', 'title:', (doc.findtext('.//title') or '')[:80])
        print('sample rows:', [re.sub(r'\s+', ' ', t.text_content()).strip()[:70] for t in list(doc.iter('tr'))[:6]])
        return 0
    out.sort(key=lambda x: float(x[1]))
    F.write_text('## metadata\nsource: Investing.com Turkey government bond yields · scripts/trlive.py\n'
                 f'updated: {now.strftime("%Y-%m-%d %H:%M:%S")} Istanbul\n## data\n```tsv\ntenor\tyears\tyield\tprev\ttime\tdate\n'
                 + '\n'.join('\t'.join(x) for x in out) + '\n```\n', encoding='utf-8')
    print('trlive:', ', '.join(f'{x[0]} {x[2]}' for x in out))
    return 0


if __name__ == '__main__':
    sys.exit(main())
