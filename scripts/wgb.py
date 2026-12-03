#!/usr/bin/env python3
"""data/wgb.txt: world government bond yields (FI › WB). Source: stooq.com daily yield series ("10usy.b" = US 10Y).
Rows (country, group, tenor) are kept from the existing file; a yield is replaced only when its stooq series answers, so a
failed symbol keeps its previous value (its quote time then shows the old date and the country gets the stale dot)."""
import csv, datetime as dt, io, pathlib, sys, time
import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
F = ROOT / 'data' / 'wgb.txt'
CC = {'United States': 'us', 'United Kingdom': 'uk', 'Germany': 'de', 'France': 'fr', 'Italy': 'it', 'Spain': 'es', 'Netherlands': 'nl',
      'Belgium': 'be', 'Austria': 'at', 'Portugal': 'pt', 'Greece': 'gr', 'Ireland': 'ie', 'Finland': 'fi', 'Switzerland': 'ch',
      'Sweden': 'se', 'Denmark': 'dk', 'Norway': 'no', 'Japan': 'jp', 'Australia': 'au', 'Canada': 'ca', 'New Zealand': 'nz',
      'Singapore': 'sg', 'Israel': 'il', 'China': 'cn', 'South Korea': 'kr', 'India': 'in', 'Indonesia': 'id', 'Malaysia': 'my',
      'Thailand': 'th', 'Philippines': 'ph', 'Vietnam': 'vn', 'Brazil': 'br', 'Mexico': 'mx', 'Colombia': 'co', 'Chile': 'cl',
      'Peru': 'pe', 'South Africa': 'za', 'Poland': 'pl', 'Czech Republic': 'cz', 'Hungary': 'hu', 'Romania': 'ro', 'Turkey': 'tr',
      'Egypt': 'eg', 'Nigeria': 'ng', 'Kenya': 'ke', 'Pakistan': 'pk'}
YR = {'1Y': '1', '2Y': '2', '5Y': '5', '10Y': '10', '30Y': '30'}
S = requests.Session()
S.headers['User-Agent'] = 'Mozilla/5.0 (compatible; terminal-bot)'
errs = []
T0 = time.time()
DEADLINE = 240  # s: never let a blocked source hold the runner


def series(sym):
    r = S.get('https://stooq.com/q/d/l/', params={'s': sym, 'i': 'd'}, timeout=(5, 8))
    if r.status_code != 200 or 'Date' not in r.text[:40]:
        errs.append(f'{sym}: HTTP {r.status_code} {r.text[:60]!r}')
        return None
    rows = [x for x in csv.DictReader(io.StringIO(r.text)) if x.get('Close') not in (None, '', 'null')]
    if not rows:
        return None
    last = rows[-1]
    prev = rows[-2] if len(rows) > 1 else last
    return float(last['Close']), float(prev['Close']), last['Date']


def main():
    txt = F.read_text(encoding='utf-8')
    head, body = txt.split('```tsv\n', 1)
    lines = body.split('```')[0].strip().splitlines()
    cols = lines[0].split('\t')
    rows = [dict(zip(cols, l.split('\t'))) for l in lines[1:] if l.strip()]
    today = dt.date.today().isoformat()
    streak = 0
    ok = 0
    for r in rows:
        cc, n = CC.get(r['country']), YR.get(r['tenor'])
        if not (cc and n):
            continue
        if time.time() - T0 > DEADLINE or (streak >= 8 and ok == 0):
            errs.append('durduruldu: kaynak yanıt vermiyor / süre doldu')
            break
        try:
            s = series(f'{n}{cc}y.b')
        except Exception as e:  # noqa: BLE001
            errs.append(f'{n}{cc}y.b: {str(e)[:80]}')
            s = None
        streak = 0 if s else streak + 1
        time.sleep(0.15)
        if not s:
            continue
        y, p, d = s
        if not 0 < y < 80:
            continue
        r['yield'], r['prev'] = f'{y:.3f}', f'{p:.3f}'
        r['time'] = '12:00:00' if d == today else dt.date.fromisoformat(d).strftime('%d/%m')
        ok += 1
    print(f'wgb: {ok}/{len(rows)} satır güncellendi; hata {len(errs)}', *errs[:5], sep='\n  ')
    if ok < 15:
        print('çok az satır güncellendi; dosya değiştirilmedi')
        return 0
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    meta = '## metadata\nsource: stooq.com government bond yields (daily close; scripts/wgb.py)\nfetched: ' + now + ' Istanbul\n## data\n'
    out = meta + '```tsv\n' + '\t'.join(cols) + '\n' + '\n'.join('\t'.join(r[c] for c in cols) for r in rows) + '\n```\n'
    F.write_text(out, encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
