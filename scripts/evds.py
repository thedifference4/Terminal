#!/usr/bin/env python3
"""EVDS tablolarını (UPDATE.md bölüm 3) TCMB EVDS API'sinden yeniler ve dosyaya birleştirir.

`| Tarih | ...` başlıklı her data/*.txt dosyasındaki sütunlar seri kodudur (`_` -> `.`). Yalnız son dönem
istenir; aynı tarihli satırın dolu hücreleri güncellenir, yeni tarihler sona eklenir, `Bugünün tarihi:` ve
`(N satır.)` satırları yenilenir. Hata veren dosyaya dokunulmaz. Anahtar: EVDS_API_KEY ortam değişkeni.
"""
import datetime as dt, glob, os, re, sys, time
import requests

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
KEY = os.environ.get('EVDS_API_KEY', '').strip()
BASES = ['https://evds3.tcmb.gov.tr/igmevdsms-dis/', 'https://evds2.tcmb.gov.tr/service/evds/']


def fmt(v):
    if v is None or str(v).strip() in ('', 'null', 'None'): return ''
    try: f = float(v)
    except ValueError: return str(v)
    s = repr(f)
    return ('%.6f' % f).rstrip('0').rstrip('.') if 'e' in s else s


def lookback(dates):
    d = next((x for x in reversed(dates) if x), '')
    if re.fullmatch(r'\d\d-\d\d-\d{4}', d): return 25
    if re.fullmatch(r'\d{4}-\d{1,2}', d): return 130
    if 'Q' in d: return 400
    return 1100


def fetch(codes, start, end, freq=None):
    q = f"series={'-'.join(codes)}&startDate={start}&endDate={end}&type=json"
    if freq:  # e.g. daily FX as monthly averages: a 'Frekans: 5' line in the table file
        q += f"&frequency={freq}&aggregationTypes={'-'.join(['avg'] * len(codes))}"
    err = None
    for b in BASES:
        try:
            r = requests.get(b + q, headers={'key': KEY}, timeout=60)
            if r.ok and r.text.lstrip().startswith('{'): return r.json().get('items') or []
            err = f'{r.status_code} {r.text[:120]!r}'
        except Exception as e:
            err = e
    raise RuntimeError(err)


def update(p):
    lines = open(p, encoding='utf-8').read().split('\n')
    hi = next(i for i, l in enumerate(lines) if l.startswith('| Tarih |'))
    cols = [c.strip() for c in lines[hi].strip('|').split('|')]
    ri, rows = hi + 2, {}
    order = []
    while ri < len(lines) and lines[ri].startswith('|'):
        cells = [c.strip() for c in lines[ri].strip('|').split('|')]
        cells += [''] * (len(cols) - len(cells)); rows[cells[0]] = cells; order.append(cells[0]); ri += 1
    codes = [c.replace('_', '.') for c in cols[1:] if c != 'YEARWEEK']
    today = dt.date.today()
    lb = lookback(order)
    DEEP = {'bonds.txt': (300, 330), 'mm_daily.txt': (395, 420), 'mm_weekly.txt': (395, 420), 'rates.txt': (395, 420)}
    if os.path.basename(p) in DEEP and order:  # one-off deep backfill: bond history ~1y; money-market tables back past the previous year-end and 12 months (YTD / 1Y columns)
        need, deep = DEEP[os.path.basename(p)]
        ds = [dt.datetime.strptime(x, '%d-%m-%Y').date() for x in order if re.fullmatch(r'\d\d-\d\d-\d{4}', x)]
        if ds and min(ds) > today - dt.timedelta(days=need): lb = deep
    if not order: lb = 8200  # a new, empty table: fill its whole history (monthly CPI tables go back to 2004)
    start = (today - dt.timedelta(days=lb)).strftime('%d-%m-%Y')
    fq = next((l.split(':', 1)[1].strip() for l in lines[:hi] if l.startswith('Frekans:')), None)
    items = fetch(codes, start, today.strftime('%d-%m-%Y'), fq)
    changed = 0
    for it in items:
        t = it.get('Tarih')
        if t in (None, ''): continue
        t = str(t)
        new = [t] + [fmt(it.get(c)) for c in cols[1:]]
        if t in rows:
            old = rows[t]; merged = [n if n else o for n, o in zip(new, old)]
            if merged != old: rows[t] = merged; changed += 1
        elif any(new[1:]):
            rows[t] = new; order.append(t); changed += 1
    if not changed: return 0
    if os.path.basename(p) in DEEP and all(re.fullmatch(r'\d\d-\d\d-\d{4}', x) for x in order):
        order.sort(key=lambda x: dt.datetime.strptime(x, '%d-%m-%Y'))
    body = ['| ' + ' | '.join(rows[t]) + ' |' for t in order]
    out = lines[:hi + 2] + body + lines[ri:]
    out = [f"Bugünün tarihi: {today.strftime('%d-%m-%Y')}" if l.startswith('Bugünün tarihi:') else l for l in out]
    out = [f'({len(body)} satır.)' if re.fullmatch(r'\(\d+ satır\.\)', l) else l for l in out]
    open(p, 'w', encoding='utf-8').write('\n'.join(out))
    return changed


def main():
    if not KEY: sys.exit('EVDS_API_KEY tanımlı değil; atlandı')
    only = set(sys.argv[1:]); lost = 0
    for p in sorted(glob.glob(os.path.join(D, '*.txt'))):
        f = os.path.basename(p)[:-4]
        if only and f not in only: continue
        if '| Tarih |' not in open(p, encoding='utf-8').read(): continue
        try: print(f, 'güncellenen satır:', update(p)); lost = 0
        except Exception as e:
            print(f, 'HATA', str(e)[:200], flush=True); lost += 1
            if lost >= 3: print('EVDS üst üste 3 tabloda yanıt vermedi; kalanlar sonraki çalışmaya bırakıldı'); break
        time.sleep(0.5)


if __name__ == '__main__':
    main()
