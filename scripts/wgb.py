#!/usr/bin/env python3
"""data/wgb.txt: world government bond yields (FI › WB), refreshed from official central-bank sources that answer from
GitHub runners: Bundesbank (Germany, Svensson 2/5/10/30Y), Bank of Canada (2/5/10Y), RBA (Australia 2/5/10Y).
investing.com is Cloudflare-blocked and stooq needs a captcha, so the other countries keep their last snapshot: their
quote time is left untouched and the page shows the data age. Rows are replaced only when a source answers."""
import csv, datetime as dt, io, json, pathlib, re, sys
import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
F = ROOT / 'data' / 'wgb.txt'
S = requests.Session()
S.headers['User-Agent'] = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'
errs = []


def get(url, **kw):
    r = S.get(url, timeout=(5, 20), **kw)
    r.raise_for_status()
    return r.text


def bundesbank():
    out = {}
    for t, k in (('2Y', 'R02XX'), ('5Y', 'R05XX'), ('10Y', 'R10XX'), ('30Y', 'R30XX')):
        txt = get(f'https://api.statistiken.bundesbank.de/rest/data/BBSIS/D.I.ZST.ZI.EUR.S1311.B.A604.{k}.R.A.A._Z._Z.A',
                  params={'lastNObservations': 3, 'format': 'csv'})
        v = [(l.split(';')[0], float(l.split(';')[1].replace(',', '.'))) for l in txt.splitlines()
             if re.match(r'\d{4}-\d{2}-\d{2};[-\d,.]+;?$', l)]
        if len(v) >= 2:
            out[t] = (v[-1][1], v[-2][1], v[-1][0])
    return {'Germany': out}


def boc():
    ids = {'2Y': 'BD.CDN.2YR.DQ.YLD', '5Y': 'BD.CDN.5YR.DQ.YLD', '10Y': 'BD.CDN.10YR.DQ.YLD'}
    j = json.loads(get('https://www.bankofcanada.ca/valet/observations/' + ','.join(ids.values()) + '/json', params={'recent': 4}))
    out = {}
    for t, sid in ids.items():
        v = [(o['d'], float(o[sid]['v'])) for o in j['observations'] if sid in o and o[sid].get('v') not in (None, '')]
        if len(v) >= 2:
            out[t] = (v[-1][1], v[-2][1], v[-1][0])
    return {'Canada': out}


def rba():
    rows = list(csv.reader(io.StringIO(get('https://www.rba.gov.au/statistics/tables/csv/f2-data.csv'))))
    col = {'2Y': 1, '5Y': 3, '10Y': 4}
    data = [r for r in rows if r and re.match(r'\d{2}-[A-Za-z]{3}-\d{4}$', r[0])]
    out = {}
    for t, c in col.items():
        v = [(dt.datetime.strptime(r[0], '%d-%b-%Y').date().isoformat(), float(r[c])) for r in data if len(r) > c and r[c].strip()]
        if len(v) >= 2:
            out[t] = (v[-1][1], v[-2][1], v[-1][0])
    return {'Australia': out}


def main():
    txt = F.read_text(encoding='utf-8')
    head, body = txt.split('```tsv\n', 1)
    lines = body.split('```')[0].strip().splitlines()
    cols = lines[0].split('\t')
    rows = [dict(zip(cols, l.split('\t'))) for l in lines[1:] if l.strip()]
    today = dt.date.today().isoformat()
    new = {}
    for fn in (bundesbank, boc, rba):
        try:
            new.update(fn())
        except Exception as e:  # noqa: BLE001
            errs.append(f'{fn.__name__}: {str(e)[:100]}')
    ok = 0
    for r in rows:
        q = new.get(r['country'], {}).get(r['tenor'])
        if not q:
            continue
        y, p, d = q
        if not 0 < y < 80:
            continue
        r['yield'], r['prev'] = f'{y:.3f}', f'{p:.3f}'
        r['time'] = '12:00:00' if d >= (dt.date.today() - dt.timedelta(days=1)).isoformat() else dt.date.fromisoformat(d).strftime('%d/%m')
        ok += 1
    print(f'wgb: {ok} satır güncellendi; hata {len(errs)}', *errs[:6], sep='\n  ')
    if not ok:
        print('güncelleme yok; dosya değiştirilmedi')
        return 0
    # stamp: the file mixes fresh official rows with older snapshot rows, so keep the original snapshot date visible
    old_fetched = re.search(r'fetched: (.*)', head).group(1) if 'fetched:' in head else ''
    snap = re.search(r'snapshot: (.*)', head)
    snap = snap.group(1) if snap else old_fetched
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    meta = ('## metadata\nsource: Bundesbank, Bank of Canada, RBA (scripts/wgb.py); other countries: investing.com snapshot\n'
            f'snapshot: {snap}\nfetched: {now} Istanbul\n## data\n')
    out = meta + '```tsv\n' + '\t'.join(cols) + '\n' + '\n'.join('\t'.join(r[c] for c in cols) for r in rows) + '\n```\n'
    F.write_text(out, encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
