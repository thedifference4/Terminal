#!/usr/bin/env python3
"""Eurobonds of Turkish banks, companies and municipalities for FIXED INCOME > EUCO.

Source: the "Anleihen / Global Bonds" price list DenizBank AG (Vienna) publishes as a PDF for its customers: indicative clean bid and ask,
mid yield, maturity, call type and rating per ISIN. The file name changes with every edition, so the link is read from the bank's public
priority banking page. The list also holds the Republic of Türkiye bonds of the same moment; they are kept, so that company spreads over the
sovereign are measured within one list. Every edition is added to the history. New editions come irregularly, about every two to four weeks.
Runs on GitHub Actions only, once a day, and follows the site's robots.txt.
"""
import datetime as dt, html, json, re, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.parse import urljoin
from urllib.robotparser import RobotFileParser

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'corpeuro.txt'
SITE = 'https://www.denizbank.at'
PAGES = [SITE + '/at/priority-banking', SITE + '/en/priority-banking']
H = {'User-Agent': 'TerminalBot/1.0 (+https://github.com/thedifference4/Terminal)'}
# earlier editions, linked from the same page at the time; read once to start the history
OLD = ['df52c610-af1a-4332-8983-431f459c9d8e', 'b56101a4-7099-4927-be80-89d8308b588c', 'e2961e81-26c0-4649-893b-4922aa6408eb', '485cf478-b828-41fb-862f-8450ed3d4a49',
       '7f3497a5-3906-4f6d-ad75-9fc39f90f3bb', 'ceaf3d15-a062-4787-aa1c-d855bfb4b4e4', '43f424a8-970d-4918-9b64-5c5849104bc3', '2aaa420a-4bc0-4a86-ab3d-4bdeb0e883d8', '97fb2e5f-b4e4-4154-8207-8820eccb5135']
N = r'(-?\d{1,3}(?:\.\d{3})*,\d+|-?\d+(?:\.\d+)?)'
ROW = re.compile(r'^\s*(.+?)\s+TR\s+(USD|EUR|GBP)\s+([A-Z]{2}[A-Z0-9]{9}\d)\s+' + r'\s+'.join([N] * 4) + r'\s+(\d{2}\.\d{2}\.\d{4}|PERP\w*)\s*(AT MATURITY|CALLABLE|PERP[/ ]?CALL\w*|CALL/SINK|SINKABLE|PUTABLE|CONVERTIBLE|[A-Z/ ]+?)?\s*(NR|[ABCD]{1,3}[+-]?|WD|WR)?\s*$')
num = lambda s: float(s.replace('.', '').replace(',', '.')) if ',' in s else float(s)


def get(url, rp):
    if not rp.can_fetch(H['User-Agent'], url):
        print('robots.txt does not allow', url, file=sys.stderr); return None
    for i in range(3):
        try:
            r = requests.get(url, headers=H, timeout=60)
            if r.ok:
                return r
            print(r.status_code, url, file=sys.stderr)
            if r.status_code in (401, 403, 404, 429):
                return None
        except Exception as e:  # noqa: BLE001
            print('ERR', str(e)[:120], file=sys.stderr)
        time.sleep(5)
    return None


def text(pdf):
    with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
        f.write(pdf); f.flush()
        return subprocess.run(['pdftotext', '-layout', f.name, '-'], capture_output=True, text=True, check=True).stdout


def parse(t):
    m = re.search(r'\b(\d{2})\.(\d{2})\.(20\d{2})\b', t[:3000]) if 'BONDS LIST' in t.upper()[:3000] else None
    dates = re.findall(r'^\s*(\d{2}\.\d{2}\.20\d{2})\s*$', t, re.M)             # the edition's date stands alone on the page
    d = dates[0] if dates else (m.group(0) if m else None)
    rows, miss = [], []
    for ln in t.splitlines():
        g = ROW.match(ln)
        if g:
            iss, ccy, isin, c, y, b, a, mat, kind, rat = g.groups()
            rows.append({'n': re.sub(r'\s+', ' ', iss), 'isin': isin, 'ccy': ccy, 'cpn': num(c), 'y': num(y), 'bid': num(b), 'ask': num(a), 'mat': None if mat.startswith('PERP') else '-'.join(reversed(mat.split('.'))), 'kind': (kind or '').strip(), 'rat': rat or ''})
        elif re.search(r'\sTR\s+(USD|EUR|GBP)\s', ln):
            miss.append(ln.strip()[:160])
    return ('-'.join(reversed(d.split('.'))) if d else None), rows, miss


def main():
    rp = RobotFileParser(); r = requests.get(SITE + '/robots.txt', headers=H, timeout=60)
    rp.parse(r.text.splitlines() if r.ok and 'html' not in r.headers.get('content-type', '') else [])
    try:
        D = json.loads(OUT.read_text(encoding='utf-8'))
    except Exception:  # noqa: BLE001
        D = {'files': {}, 'hist': {}}
    links = []
    for p in PAGES:
        r = get(p, rp)
        for u, lab in re.findall(r'<a[^>]+href="([^"]+\.pdf[^"]*)"[^>]*>(.*?)</a>', r.text if r else '', re.S | re.I):
            lab = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', lab))).strip()
            print('link', lab[:60], '|', u[-60:], file=sys.stderr)
            links.append(urljoin(p, html.unescape(u)))
    todo = [u for u in dict.fromkeys(links) if u not in D['files']] + [u for u in (f'{SITE}/files/{x}.pdf' for x in OLD) if u not in D['files']]
    new = 0
    for u in todo:
        r = get(u, rp); time.sleep(3)
        if r is None:
            continue
        try:
            t = text(r.content)
        except Exception as e:  # noqa: BLE001
            print('PDF', str(e)[:120], file=sys.stderr); continue
        if 'BONDS LIST' not in t.upper()[:4000]:
            D['files'][u] = ''; continue                      # another document: do not open it again
        d, rows, miss = parse(t)
        print(d, len(rows), 'rows,', len(miss), 'not read', u[-45:], file=sys.stderr)
        for m in miss[:12]:
            print('   ?', m, file=sys.stderr)
        if not d or len(rows) < 40:
            continue
        D['files'][u] = d; new += 1
        D['hist'][d] = {x['isin']: [x['bid'], x['ask'], x['y']] for x in rows}
        if d >= D.get('date', ''):
            D.update(date=d, bonds=rows)
    D['source'] = 'DenizBank AG (Vienna), global bonds list, indicative prices'
    D['checked'] = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d')
    if not D.get('bonds'):
        print('no list read; nothing written', file=sys.stderr); return 0
    D['hist'] = {k: D['hist'][k] for k in sorted(D['hist'])[-60:]}
    OUT.write_text(json.dumps(D, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('latest list', D['date'], len(D['bonds']), 'bonds; editions', len(D['hist']), '; new', new, file=sys.stderr)
    return 0


if __name__ == '__main__':
    sys.exit(main())
