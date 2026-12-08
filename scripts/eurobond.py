#!/usr/bin/env python3
"""Türkiye sovereign eurobond prices for FIXED INCOME > EURO.

Source: the public daily eurobond price list of a Turkish bank (iktisatbank.com/eurobonds-prices: bank bid/ask,
dirty, per ISIN, updated each afternoon). Keeps the Republic of Türkiye lines and appends a daily snapshot to
data/eurobond_hist.txt (JSON) so yields and spreads can be charted over time. Yields are recomputed on the page from the
mid price; the bank's own yield column is kept for reference. Runs on GitHub Actions only.
"""
import datetime as dt, html, json, re, sys, time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT, HIST = ROOT / 'data' / 'eurobond.txt', ROOT / 'data' / 'eurobond_hist.txt'
URL = 'https://www.iktisatbank.com/eurobonds-prices'
H = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.9,tr;q=0.8'}


def num(s):
    s = (s or '').strip().replace('\xa0', '')
    if re.fullmatch(r'-?\d{1,3}(\.\d{3})*,\d+', s):
        s = s.replace('.', '').replace(',', '.')
    else:
        s = s.replace(',', '')
    try:
        return float(s)
    except ValueError:
        return None


def main():
    r = None
    for i in range(3):
        try:
            r = requests.get(URL, headers=H, timeout=60)
            if r.ok:
                break
        except Exception as e:  # noqa: BLE001
            print('ERR', str(e)[:120], file=sys.stderr)
        time.sleep(5)
    if r is None or not r.ok:
        print('no page', file=sys.stderr); return 0
    page = r.text
    asof = re.search(r'Last Updated:?\s*(\d{2}\.\d{2}\.\d{4})\s*[·\-]?\s*(\d{2}:\d{2})', html.unescape(re.sub(r'<[^>]+>', ' ', page)))
    bonds = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', page, re.S | re.I):
        cells = [html.unescape(re.sub(r'<[^>]+>', ' ', c)).strip() for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S | re.I)]
        cells = [re.sub(r'\s+', ' ', c) for c in cells]
        isin = next((c for c in cells if re.fullmatch(r'[A-Z]{2}[A-Z0-9]{9}\d', c)), None)
        if not isin or not cells or not re.search(r'Turkey Government|T[üu]rkiye|Republic of Turkey|Hazine', cells[0], re.I):
            continue
        i = cells.index(isin)
        rest = cells[i + 1:]
        if len(rest) < 7:
            continue
        mat, ccy = rest[0], rest[1]
        m = re.fullmatch(r'(\d{2})\.(\d{2})\.(\d{4})', mat)
        if not m:
            continue
        bonds.append({'isin': isin, 'type': cells[0], 'mat': f'{m[3]}-{m[2]}-{m[1]}', 'ccy': ccy, 'cpn': num(rest[3]), 'yld': num(rest[4]), 'bid': num(rest[5]), 'ask': num(rest[6])})
    print('bonds', len(bonds), file=sys.stderr)
    if len(bonds) < 10:
        print('too few rows; files kept', file=sys.stderr); return 0
    stamp = f'{asof[1]} {asof[2]}' if asof else None
    d = (dt.datetime.strptime(asof[1], '%d.%m.%Y').date() if asof else dt.date.today()).isoformat()
    OUT.write_text(json.dumps({'asof': stamp, 'date': d, 'source': 'iktisatbank.com eurobond price list (bank bid/ask, dirty)', 'bonds': bonds}, separators=(',', ':')), encoding='utf-8')
    try:
        h = json.loads(HIST.read_text(encoding='utf-8'))
    except Exception:  # noqa: BLE001
        h = {}
    h[d] = {b['isin']: [b['bid'], b['ask'], b['yld']] for b in bonds}
    keep = sorted(h)[-400:]
    HIST.write_text(json.dumps({k: h[k] for k in keep}, separators=(',', ':')), encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
