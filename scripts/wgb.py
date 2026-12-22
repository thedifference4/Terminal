#!/usr/bin/env python3
"""data/wgb.txt: world government bond yields (FIXED INCOME > WB, UST).

Sources, in order of preference for each country/tenor:
  1. CNBC quote service (US2Y, DE10Y-DE ...): ~150 benchmark yields with the previous close and quote time.
  2. Official central-bank series where CNBC has no quote: Bundesbank (DE), Bank of Canada, RBA, Bank of England.
  3. Otherwise the row keeps its last value and date, so the page can show its age.
Columns: country, group, tenor, yield, prev (previous close), date (date of the last quote, YYYY-MM-DD), src.
The file is rewritten only when at least 40 rows were refreshed, so a blocked source never wipes good data."""
import csv
import datetime as dt
import io
import json
import pathlib
import re
import sys

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
F = ROOT / 'data' / 'wgb.txt'
S = requests.Session()
S.headers['User-Agent'] = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'
TENORS = ['3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y']
# country, group, ISO-2 used by CNBC
COUNTRIES = [
    ('United States', 'US', 'US'), ('United Kingdom', 'DM', 'GB'), ('Germany', 'EZ', 'DE'), ('France', 'EZ', 'FR'), ('Italy', 'EZ', 'IT'),
    ('Spain', 'EZ', 'ES'), ('Netherlands', 'EZ', 'NL'), ('Belgium', 'EZ', 'BE'), ('Austria', 'EZ', 'AT'), ('Portugal', 'EZ', 'PT'),
    ('Greece', 'EZ', 'GR'), ('Ireland', 'EZ', 'IE'), ('Finland', 'EZ', 'FI'), ('Switzerland', 'DM', 'CH'), ('Sweden', 'DM', 'SE'),
    ('Denmark', 'DM', 'DK'), ('Norway', 'DM', 'NO'), ('Japan', 'DM', 'JP'), ('Australia', 'DM', 'AU'), ('Canada', 'DM', 'CA'),
    ('New Zealand', 'DM', 'NZ'), ('Singapore', 'DM', 'SG'), ('Israel', 'EM', 'IL'), ('China', 'EM', 'CN'), ('South Korea', 'EM', 'KR'),
    ('India', 'EM', 'IN'), ('Indonesia', 'EM', 'ID'), ('Malaysia', 'EM', 'MY'), ('Thailand', 'EM', 'TH'), ('Philippines', 'EM', 'PH'),
    ('Vietnam', 'EM', 'VN'), ('Brazil', 'EM', 'BR'), ('Mexico', 'EM', 'MX'), ('Colombia', 'EM', 'CO'), ('Chile', 'EM', 'CL'),
    ('Peru', 'EM', 'PE'), ('South Africa', 'EM', 'ZA'), ('Poland', 'EM', 'PL'), ('Czech Republic', 'EM', 'CZ'), ('Hungary', 'EM', 'HU'),
    ('Romania', 'EM', 'RO'), ('Turkey', 'EM', 'TR'), ('Egypt', 'EM', 'EG'), ('Nigeria', 'EM', 'NG'), ('Kenya', 'EM', 'KE'), ('Pakistan', 'EM', 'PK'),
]
COLS = ['country', 'group', 'tenor', 'yield', 'prev', 'date', 'src']
errs = []


NEAR = {'5Y': ('3Y', '7Y', '10Y'), '7Y': ('5Y', '10Y', '20Y'), '10Y': ('5Y', '7Y', '20Y', '30Y'), '20Y': ('10Y', '30Y'), '30Y': ('10Y', '20Y')}


def num(s):
    try:
        return float(str(s).replace('%', '').replace(',', '').strip())
    except (TypeError, ValueError):
        return None


def cnbc():
    """{(country, tenor): (yield, prev, date)} from CNBC; ~460 symbols in batches of 40."""
    sym = {}
    for name, _, cc in COUNTRIES:
        for t in TENORS:
            sym[(cc + t) if cc == 'US' else f'{cc}{t}-{cc}'] = (name, t)
    keys, out = list(sym), {}
    for i in range(0, len(keys), 40):
        try:
            r = S.get('https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol',
                      params={'symbols': '|'.join(keys[i:i + 40]), 'output': 'json'}, timeout=(5, 20))
            qs = r.json()['FormattedQuoteResult']['FormattedQuote']
        except Exception as e:  # noqa: BLE001
            errs.append(f'cnbc batch {i}: {str(e)[:80]}')
            continue
        for q in qs if isinstance(qs, list) else [qs]:
            k = sym.get(q.get('symbol'))
            y, p = num(q.get('last')), num(q.get('previous_day_closing'))
            d = str(q.get('last_time') or '')[:10]
            if k and str(q.get('code')) == '0' and y is not None and re.match(r'\d{4}-\d{2}-\d{2}$', d):
                out[k] = (y, p if p is not None else y, d)
    return out


def get(url, **kw):
    r = S.get(url, timeout=(5, 20), **kw)
    r.raise_for_status()
    return r.text


def last2(v):
    v = sorted(v)
    return (v[-1][1], v[-2][1], v[-1][0]) if len(v) >= 2 else None


def bundesbank():
    out = {}
    for t, k in (('2Y', 'R02XX'), ('5Y', 'R05XX'), ('10Y', 'R10XX'), ('30Y', 'R30XX')):
        txt = get(f'https://api.statistiken.bundesbank.de/rest/data/BBSIS/D.I.ZST.ZI.EUR.S1311.B.A604.{k}.R.A.A._Z._Z.A',
                  params={'lastNObservations': 3, 'format': 'csv'})
        q = last2([(l.split(';')[0], float(l.split(';')[1].replace(',', '.'))) for l in txt.splitlines()
                   if re.match(r'\d{4}-\d{2}-\d{2};[-\d,.]+;?$', l)])
        if q:
            out[('Germany', t)] = q
    return out


def boc():
    ids = {'2Y': 'BD.CDN.2YR.DQ.YLD', '5Y': 'BD.CDN.5YR.DQ.YLD', '10Y': 'BD.CDN.10YR.DQ.YLD'}
    j = json.loads(get('https://www.bankofcanada.ca/valet/observations/' + ','.join(ids.values()) + '/json', params={'recent': 4}))
    out = {}
    for t, sid in ids.items():
        q = last2([(o['d'], float(o[sid]['v'])) for o in j['observations'] if o.get(sid, {}).get('v') not in (None, '')])
        if q:
            out[('Canada', t)] = q
    return out


def rba():
    rows = list(csv.reader(io.StringIO(get('https://www.rba.gov.au/statistics/tables/csv/f2-data.csv'))))
    data = [r for r in rows if r and re.match(r'\d{2}-[A-Za-z]{3}-\d{4}$', r[0])]
    out = {}
    for t, c in (('2Y', 1), ('5Y', 3), ('10Y', 4)):
        q = last2([(dt.datetime.strptime(r[0], '%d-%b-%Y').date().isoformat(), float(r[c])) for r in data if len(r) > c and r[c].strip()])
        if q:
            out[('Australia', t)] = q
    return out


def boe():
    start = (dt.date.today() - dt.timedelta(days=14)).strftime('%d/%b/%Y')
    txt = get('https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp',
              params={'csv.x': 'yes', 'Datefrom': start, 'Dateto': 'now', 'SeriesCodes': 'IUDSNPY,IUDMNPY',
                      'CSVF': 'TN', 'UsingCodes': 'Y', 'VPD': 'Y', 'VFD': 'N'})
    rows = [r for r in csv.reader(io.StringIO(txt)) if r and re.match(r'\d{2} \w{3} \d{4}$', r[0])]
    out = {}
    for t, c in (('5Y', 1), ('10Y', 2)):
        q = last2([(dt.datetime.strptime(r[0], '%d %b %Y').date().isoformat(), float(r[c])) for r in rows if len(r) > c and r[c]])
        if q:
            out[('United Kingdom', t)] = q
    return out


UST_F = ROOT / 'data' / 'ust_par.txt'
UST_COLS = {'1 Mo': '1M', '3 Mo': '3M', '6 Mo': '6M', '1 Yr': '1Y', '2 Yr': '2Y', '3 Yr': '3Y', '5 Yr': '5Y', '7 Yr': '7Y', '10 Yr': '10Y', '20 Yr': '20Y', '30 Yr': '30Y'}


def ust_par():
    """data/ust_par.txt: US Treasury daily par yield curve (home.treasury.gov CSV), this year and last, so every UST tenor
    on FIXED INCOME > WB 4 has 1W/1M/3M/6M changes (Yahoo only covers 3M, 5Y, 10Y, 30Y). Kept as is if the fetch fails."""
    out = {}
    y = dt.date.today().year
    for yr in (y - 1, y):
        txt = get(f'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{yr}/all',
                  params={'type': 'daily_treasury_yield_curve', 'field_tdr_date_value': yr, 'page': '', '_format': 'csv'})
        rd = csv.DictReader(io.StringIO(txt))
        for r in rd:
            try:
                d = dt.datetime.strptime(r['Date'], '%m/%d/%Y').date().isoformat()
            except (KeyError, ValueError):
                continue
            out[d] = {t: num(r.get(c)) for c, t in UST_COLS.items()}
    if len(out) < 100:
        raise RuntimeError(f'only {len(out)} days')
    keep = sorted(out)[-300:]
    cols = list(UST_COLS.values())
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    lines = ['## metadata', 'source: US Treasury daily par yield curve (home.treasury.gov), scripts/wgb.py', f'fetched: {now} Istanbul', '## data', '```tsv', '\t'.join(['date'] + cols)]
    for d in keep:
        lines.append('\t'.join([d] + ['' if out[d][c] is None else f'{out[d][c]:.2f}' for c in cols]))
    UST_F.write_text('\n'.join(lines + ['```']) + '\n', encoding='utf-8')
    return len(keep)


HIST_F = ROOT / 'data' / 'wgb_hist.txt'
HIST_T = ('2Y', '10Y')


def history(fresh):
    """data/wgb_hist.txt: one row per day, 2Y and 10Y of every country, for the 1W / 1M changes and the chart of the country
    card on FIXED INCOME > WB. Each run overwrites today's value, so a past row is the last reading of that day (about 20:40
    Istanbul, after the European close). CNBC's "previous close" is not used: for European lines it rolls to the same day's
    close in the evening. Built up from our own runs since 3 Dec 2026."""
    H = {}
    if HIST_F.exists():
        body = HIST_F.read_text(encoding='utf-8').split('```tsv\n', 1)[1].split('```')[0].strip().splitlines()
        cols = body[0].split('\t')[1:]
        for l in body[1:]:
            p = l.split('\t')
            H[p[0]] = {c: float(v) for c, v in zip(cols, p[1:]) if v}
    for (n, t), (y, _, d, *_r) in fresh.items():
        if t not in HIST_T or dt.date.fromisoformat(d).weekday() > 4:
            continue
        k = f'{n}|{t}'
        H.setdefault(d, {})[k] = y
    days = sorted(H)[-400:]
    cols = [f'{n}|{t}' for n, _, _ in COUNTRIES for t in HIST_T if any(f'{n}|{t}' in H[d] for d in days)]
    out = ['## metadata', 'source: last reading of each day, collected by scripts/wgb.py from the quotes in wgb.txt', '## data', '```tsv', '\t'.join(['date'] + cols)]
    out += ['\t'.join([d] + [f'{H[d][c]:.3f}' if c in H[d] else '' for c in cols]) for d in days]
    HIST_F.write_text('\n'.join(out + ['```']) + '\n', encoding='utf-8')
    return len(days)


def read_old():
    old = {}
    try:
        body = F.read_text(encoding='utf-8').split('```tsv\n', 1)[1].split('```')[0].strip().splitlines()
        cols = body[0].split('\t')
        for l in body[1:]:
            r = dict(zip(cols, l.split('\t')))
            d = r.get('date', '')
            if not re.match(r'\d{4}-\d{2}-\d{2}$', d):  # legacy files carried a time of day only
                d = ''
            old[(r['country'], r['tenor'])] = (num(r['yield']), num(r['prev']), d, r.get('src', 'snapshot') or 'snapshot', r['group'])
    except Exception as e:  # noqa: BLE001
        errs.append(f'old file: {e}')
    return old


def main():
    fast = '--fast' in sys.argv  # live-quote refresh (scripts/livequotes.py, every ~5 min): CNBC only, no Treasury CSV or central banks
    if not fast:
        try:
            print('ust_par:', ust_par(), 'days')
        except Exception as e:  # noqa: BLE001
            print(f'ust_par failed: {str(e)[:120]}')
    old = read_old()
    snap_date = ''
    m = re.search(r'(?:snapshot|fetched): (\d{4}-\d{2}-\d{2})', F.read_text(encoding='utf-8')) if F.exists() else None
    if m:
        snap_date = m.group(1)
    fresh = {k: v + ('CNBC',) for k, v in cnbc().items()}
    for fn, tag in (() if fast else ((bundesbank, 'Bundesbank'), (boc, 'Bank of Canada'), (rba, 'RBA'), (boe, 'Bank of England'))):
        try:
            for k, v in fn().items():
                fresh.setdefault(k, v + (tag,))
        except Exception as e:  # noqa: BLE001
            errs.append(f'{tag}: {str(e)[:90]}')
    # a quote that has not moved and sits far from every neighbour on the same curve is a dead line, not a price
    # (Singapore 10Y read 0.69% in Dec 2026 with the 5Y at 2.09%, the 20Y at 2.26% and the market at 2.15%)
    dead = set()
    for (n, t), v in fresh.items():
        near = [fresh.get((n, x), old.get((n, x)))[0] for x in NEAR.get(t, ()) if fresh.get((n, x)) or old.get((n, x))]
        near = [x for x in near if x is not None]
        if len(near) < 2 or v[0] >= 15:
            continue
        # neighbours that agree with each other while this point sits a full point away: broken even if it ticks
        # (the same Singapore line moved by 1 bp on 22 Dec 2026 and slipped through)
        alone = min(abs(x - v[0]) for x in near)
        if (v[0] == v[1] and alone > 1.2) or (alone > 1.0 and max(near) - min(near) < 0.6):
            dead.add((n, t))
    if dead:
        print('durmuş kotasyon, atlandı:', sorted(dead))
    if not fast and len(fresh) >= 40:  # the 5-minute job commits a fixed list of files, so history belongs to the hourly run
        try:
            print('geçmiş:', history({k: v for k, v in fresh.items() if k not in dead}), 'gün')
        except Exception as e:  # noqa: BLE001
            errs.append(f'history: {str(e)[:90]}')
    group = {n: g for n, g, _ in COUNTRIES}
    rows, n_new = [], 0
    for name, g, _ in COUNTRIES:
        for t in TENORS:
            k = (name, t)
            if k in dead:
                continue
            if k in fresh:
                y, p, d, src = fresh[k]
                if not -5 < y < 90:
                    continue
                rows.append([name, g, t, f'{y:.3f}', f'{p:.3f}', d, src])
                n_new += 1
            elif k in old and old[k][0] is not None:
                y, p, d, src, _ = old[k]
                rows.append([name, group.get(name, g), t, f'{y:.3f}', f'{(p if p is not None else y):.3f}', d or snap_date, src if src != 'CNBC' else 'CNBC (old)'])
    print(f'wgb: {n_new} güncel satır, toplam {len(rows)}; hata {len(errs)}', *errs[:8], sep='\n  ')
    if n_new < 40:
        print('çok az güncel satır; dosya değiştirilmedi')
        return 0
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    meta = ('## metadata\nsource: CNBC benchmark quotes; Bundesbank, Bank of Canada, RBA, Bank of England where CNBC has none (scripts/wgb.py)\n'
            f'fetched: {now} Istanbul\nfresh_rows: {n_new}\n## data\n')
    F.write_text(meta + '```tsv\n' + '\t'.join(COLS) + '\n' + '\n'.join('\t'.join(r) for r in rows) + '\n```\n', encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
