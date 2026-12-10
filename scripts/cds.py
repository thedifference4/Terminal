#!/usr/bin/env python3
"""data/cds.txt: sovereign 5Y CDS (USD) for CREDIT > CRPR, FIXED INCOME > WB and the DCF country risk premium.

Source: Investing.com "World CDS" table (server-rendered HTML, one request). With --deep, countries the table does not
carry are tried one by one on their Investing.com instrument pages. A country that no source quotes keeps its last
value and its own date, so the page can show its age; nothing is ever estimated.

data/cds_hist.txt keeps one value per country and quote date. The 1M and 6M changes are taken against the history
point nearest to 30 / 182 days before the quote date, and only when that point is within 5 / 12 days of the target;
otherwise the cell is left empty. The implied default probability is the annual hazard rate at 40 % recovery:
spread / (1 - 0.40). The file is rewritten only when at least one country got a newer quote."""
import datetime as dt
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
F = ROOT / 'data' / 'cds.txt'
H = ROOT / 'data' / 'cds_hist.txt'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
COLS = ['country', 'sp', 'cds5y', 'var1m', 'var6m', 'pd', 'date']
ALIAS = {'u.s.': 'United States', 'us': 'United States', 'usa': 'United States', 'u.k.': 'United Kingdom', 'uk': 'United Kingdom',
         'great britain': 'United Kingdom', 'britain': 'United Kingdom', 's. korea': 'South Korea', 'korea': 'South Korea',
         'türkiye': 'Turkey', 's. africa': 'South Africa', 'holland': 'Netherlands'}
today = dt.datetime.now(dt.timezone.utc).date()
errs = []


def session():
    try:
        from curl_cffi import requests as cr  # browser TLS fingerprint; plain requests is often refused
        s = cr.Session(impersonate='chrome')
    except Exception:  # noqa: BLE001
        import requests
        s = requests.Session()
    s.headers.update({'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9',
                      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'})
    return s


S = session()


def num(x):
    try:
        return float(str(x).replace(',', '').strip())
    except ValueError:
        return None


def read():
    t = F.read_text(encoding='utf-8')
    body = t.split('```tsv\n', 1)[1].split('```', 1)[0].strip().split('\n')
    head = body[0].split('\t')
    return [dict(zip(head, l.split('\t'))) for l in body[1:] if l.strip()]


def qdate(s, ref):
    """Row date '26 Nov' -> date (year taken so the date is not after ref)."""
    try:
        d = dt.datetime.strptime(f'{s} {ref.year}', '%d %b %Y').date()
    except ValueError:
        return None
    return d.replace(year=d.year - 1) if d > ref + dt.timedelta(days=2) else d


def canon(name, known):
    n = re.sub(r'\s*\b(CDS|5Y|5 ?Years?|USD|EUR)\b.*$', '', name, flags=re.I).strip()
    n = ALIAS.get(n.lower(), n)
    return next((k for k in known if k.lower() == n.lower()), None)


def table_time(s):
    s = s.strip()
    if re.fullmatch(r'\d{1,2}:\d{2}(:\d{2})?', s):
        return today
    m = re.fullmatch(r'(\d{1,2})/(\d{1,2})', s)
    if m:
        d = dt.date(today.year, int(m.group(2)), int(m.group(1)))
        return d.replace(year=d.year - 1) if d > today + dt.timedelta(days=1) else d
    return None


def world(known):
    """{country: (value, date)} from the World CDS table."""
    import lxml.html
    r = S.get('https://www.investing.com/rates-bonds/world-cds', timeout=30)
    if r.status_code != 200:
        raise RuntimeError(f'world-cds HTTP {r.status_code}')
    doc = lxml.html.fromstring(r.text)
    out = {}
    for tb in doc.iter('table'):
        head = [re.sub(r'\s+', ' ', th.text_content()).strip().lower() for th in tb.iter('th')]
        if not any(h.startswith('name') for h in head):
            continue
        for tr in tb.iter('tr'):
            cells = [re.sub(r'\s+', ' ', td.text_content()).strip() for td in tr.findall('td')]
            if len(cells) < 4:
                continue
            i = next((j for j, c in enumerate(cells) if re.search(r'[A-Za-z]', c) and num(c) is None), None)
            if i is None:
                continue
            c = canon(cells[i], known)
            v = next((num(x) for x in cells[i + 1:] if num(x) is not None), None)
            d = table_time(cells[-1])
            if c and v is not None and v > 0 and d:
                out[c] = (v, d)
    if not out:
        raise RuntimeError('world-cds: no rows parsed')
    return out


def single(country):
    """(value, date) from an instrument page; both slug spellings Investing.com uses are tried."""
    import lxml.html
    base = country.lower().replace(' ', '-')
    for slug in (f'{base}-cds-5-years-usd', f'{base}-cds-5-year-usd'):
        try:
            r = S.get(f'https://www.investing.com/rates-bonds/{slug}', timeout=30)
        except Exception as e:  # noqa: BLE001
            errs.append(f'{slug}: {str(e)[:60]}')
            continue
        if r.status_code != 200:
            continue
        doc = lxml.html.fromstring(r.text)
        el = doc.xpath('//*[@data-test="instrument-price-last"]')
        tm = doc.xpath('//time/@datetime')
        v = num(el[0].text_content()) if el else None
        d = None
        if tm:
            try:
                d = dt.date.fromisoformat(tm[0][:10])
            except ValueError:
                d = None
        if v and d:
            return v, d
    return None


def hist_read():
    h = {}
    if H.exists():
        for l in H.read_text(encoding='utf-8').split('\n'):
            p = l.split('\t')
            if len(p) == 3 and re.fullmatch(r'\d{4}-\d{2}-\d{2}', p[0]) and num(p[2]) is not None:
                h.setdefault(p[1], {})[dt.date.fromisoformat(p[0])] = num(p[2])
    return h


def seed(rows, h):
    """First run: the last snapshot and the levels its 1M / 6M changes imply (exact, not interpolated)."""
    ref = today
    for r in rows:
        v, d = num(r['cds5y']), qdate(r['date'], ref)
        if v is None or d is None:
            continue
        s = h.setdefault(r['country'], {})
        s.setdefault(d, v)
        for col, months in (('var1m', 1), ('var6m', 6)):
            x = num(r.get(col))
            if x not in (None, 0.0):
                y, m = d.year, d.month - months
                while m < 1:
                    m += 12; y -= 1
                s.setdefault(dt.date(y, m, min(d.day, 28)), round(v / (1 + x / 100), 2))


def change(s, d, days, tol):
    tgt = d - dt.timedelta(days=days)
    best = min((k for k in s if k < d), key=lambda k: abs((k - tgt).days), default=None)
    if best is None or abs((best - tgt).days) > tol:
        return ''
    return f'{(s[d] / s[best] - 1) * 100:.2f}'


def main():
    deep = '--deep' in sys.argv
    rows = [r for r in read() if r['country'] != 'Russia']  # no tradable Russia CDS since 2022: the quoted level is meaningless
    known = [r['country'] for r in rows]
    h = hist_read()
    if not H.exists():
        seed(rows, h)
    got = {}
    try:
        got = world(known)
    except Exception as e:  # noqa: BLE001
        errs.append(str(e)[:120])
    if deep:
        for r in rows:
            if r['country'] not in got and qdate(r['date'], today) != today:
                x = single(r['country'])
                if x:
                    got[r['country']] = x
    fresh = 0
    for r in rows:
        c = r['country']
        old = qdate(r['date'], today)
        if c in got and (old is None or got[c][1] >= old):
            v, d = got[c]
            fresh += got[c][1] != old or num(r['cds5y']) != v
            h.setdefault(c, {})[d] = v
            r['cds5y'], r['pd'], r['date'] = f'{v:.2f}', f'{v / 60:.2f}', d.strftime('%d %b')
            r['var1m'] = change(h[c], d, 30, 5)
            r['var6m'] = change(h[c], d, 182, 12)
    if not fresh:
        print('cds: nothing newer;', '; '.join(errs) or 'no errors')
        return
    H.write_text('\n'.join(f'{d.isoformat()}\t{c}\t{v:.2f}' for c in sorted(h) for d, v in sorted(h[c].items())) + '\n', encoding='utf-8')
    rows.sort(key=lambda r: num(r['cds5y']) or 0)
    live = sum(1 for r in rows if r['country'] in got)
    stamp = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    F.write_text('## metadata\n'
                 f'source: Investing.com sovereign CDS (5Y, USD) · scripts/cds.py · {live} of {len(rows)} countries quoted this run; the rest keep their last quote and date\n'
                 f'updated: {stamp} Istanbul\n'
                 '## data\n```tsv\n' + '\t'.join(COLS) + '\n'
                 + '\n'.join('\t'.join(str(r.get(k, '')) for k in COLS) for r in rows) + '\n```\n', encoding='utf-8')
    print(f'cds: {fresh} newer, {live} quoted;', '; '.join(errs) or 'no errors')


if __name__ == '__main__':
    main()
