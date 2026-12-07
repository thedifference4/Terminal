#!/usr/bin/env python3
"""Research data for A · ANALYSIS › REF: Aswath Damodaran's datasets (NYU Stern) and Kenneth French's Data Library (Dartmouth).

Runs on GitHub Actions (acad.yml, weekly). No model involved. Both index pages are read every run and every data link
on them is followed, so new or renamed files are picked up without code changes.

Damodaran  https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datacurrent.html
  every .xls / .xlsx linked from the current-data page (all regions: US, Europe, Japan, Australia/NZ/Canada, emerging
  markets, China, India, global, plus the country, macro and historical files). Each sheet is stored whole as a cell grid,
  with the header row detected, so nothing is dropped:
  data/acad/dam/<file>.json   {"file", "url", "title", "group", "region", "desc", "sheets": [{"name", "hdr", "grid"}]}
Ken French https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html
  every *_CSV.zip; each table inside a file becomes one series file in the explorer's {c, n, d, v} layout:
  data/acad/ff/<file>__<k>.json.gz   {"t", "file", "table", "f", "c", "n", "d", "v"}, gzip (the page inflates it with
  DecompressionStream) because the published site must stay under GitHub Pages' 1 GB limit.
  Daily files: factor files (3 and 5 factors, momentum, reversals, international factors) are kept daily; the daily
  portfolio and industry files are skipped (their monthly, weekly and annual versions carry the same portfolios).
Index:  data/acad/index.json   both catalogues, used by the REF screen and by scripts/catalog.py (DATA › XPLR).
"""
import datetime as dt
import gzip
import html
import io
import json
import math
import pathlib
import re
import sys
import time
import zipfile
from html.parser import HTMLParser

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'acad'
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'}
DAM = 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datacurrent.html'
FF = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html'
NOW = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def get(url, binary=False):
    for a in range(4):
        try:
            r = requests.get(url, headers=UA, timeout=90)
            if r.status_code == 200:
                return r.content if binary else r.text
            log(f'  HTTP {r.status_code} {url}')
            if r.status_code == 404:
                return None
        except Exception as e:  # noqa: BLE001
            log(f'  {url}: {e}')
        time.sleep(3 * (a + 1))
    return None


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    s = json.dumps(obj, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    if path.exists() and path.read_text(encoding='utf-8') == s:
        return False
    path.write_text(s, encoding='utf-8')
    return True


def write_gz(path, obj):
    """Deterministic gzip (mtime 0, no file name) so an unchanged table does not produce a commit."""
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(obj, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode('utf-8')
    buf = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=buf, mtime=0, compresslevel=9) as g:
        g.write(raw)
    b = buf.getvalue()
    if path.exists() and path.read_bytes() == b:
        return False
    path.write_bytes(b)
    return True


def clean(v):
    if v is None:
        return None
    if isinstance(v, float):
        if not math.isfinite(v):
            return None
        return round(v, 6) if abs(v) < 1e15 else v
    if isinstance(v, (int,)):
        return v
    if isinstance(v, (dt.datetime, dt.date)):
        return v.isoformat()[:10]
    s = str(v).strip()
    return s or None


# ------------------------------------------------------------------ link discovery
class Rows(HTMLParser):
    """Collects table rows: the text of each cell and every link (href, text) in the row; also headings."""
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell, self.links, self.href, self.atext, self.heads, self.inh = [], None, None, [], None, '', [], False
        self.last_head = ''

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'tr':
            self.row, self.links = [], []
        elif tag in ('td', 'th') and self.row is not None:
            self.cell = ''
        elif tag == 'a' and a.get('href'):
            self.href, self.atext = a['href'], ''
        elif tag in ('h1', 'h2', 'h3', 'h4', 'b', 'strong'):
            self.inh = True
            self._h = ''

    def handle_endtag(self, tag):
        if tag == 'a' and self.href:
            self.links.append((self.href, ' '.join(self.atext.split()), self.last_head))
            self.href = None
        elif tag in ('td', 'th') and self.row is not None and self.cell is not None:
            self.row.append(' '.join(self.cell.split()))
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            self.rows.append((self.row, self.links))
            self.row = None
            self.links = []
        elif tag in ('h1', 'h2', 'h3', 'h4', 'b', 'strong') and self.inh:
            t = ' '.join(self._h.split())
            if 3 < len(t) < 120:
                self.last_head = t
            self.inh = False

    def handle_data(self, d):
        if self.cell is not None:
            self.cell += d
        if self.href:
            self.atext += d
        if self.inh:
            self._h += d


def absurl(base, href):
    return requests.compat.urljoin(base, html.unescape(href))


REG = [('global', 'Global'), ('emerg', 'Emerging markets'), ('europe', 'Europe'), ('japan', 'Japan'), ('rest', 'Aus, NZ & Canada'),
       ('china', 'China'), ('india', 'India')]


def region_of(fname):
    f = fname.lower()
    for k, n in REG:
        if re.search(k + r'(\.|$)', f.rsplit('.', 1)[0] + '.'):
            return n
    return 'US'


# ------------------------------------------------------------------ Damodaran
def sheet_grid(rows):
    """Trim a list of row lists; return (grid, header_row_index)."""
    rows = [[clean(v) for v in r] for r in rows[:4000]]
    # drop fully empty trailing columns / rows
    width = max((max((i for i, v in enumerate(r) if v is not None), default=-1) for r in rows), default=-1) + 1
    rows = [r[:width] + [None] * (width - len(r[:width])) for r in rows]
    while rows and all(v is None for v in rows[-1]):
        rows.pop()
    hdr = None
    # a row that starts with a known key column is the header (industry, country, year tables)
    for i, r in enumerate(rows[:200]):
        if isinstance(r[0], str) and re.fullmatch(r'(industry\s*name|industry|country( name)?|year|company name|countries)', r[0].strip(), re.I) \
                and sum(1 for v in r if isinstance(v, str)) >= 2:
            return rows, i
    for i, r in enumerate(rows[:200]):
        txt = sum(1 for v in r if isinstance(v, str))
        if txt >= 3:
            nxt = rows[i + 1:i + 4]
            if nxt and sum(1 for rr in nxt if sum(1 for v in rr if isinstance(v, (int, float))) >= 2) >= min(2, len(nxt)):
                hdr = i
                break
    return rows, hdr


def read_xls(content, name):
    sheets = []
    if name.lower().endswith('.xlsx') or content[:2] == b'PK':
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True)
        for ws in wb.worksheets:
            grid, hdr = sheet_grid([list(r) for r in ws.iter_rows(values_only=True)])
            if grid:
                sheets.append({'name': ws.title, 'hdr': hdr, 'grid': grid})
    else:
        import xlrd
        wb = xlrd.open_workbook(file_contents=content)
        for sh in wb.sheets():
            rows = []
            for r in range(min(sh.nrows, 4000)):
                row = []
                for c in range(min(sh.ncols, 120)):
                    cell = sh.cell(r, c)
                    if cell.ctype == xlrd.XL_CELL_DATE:
                        try:
                            row.append(xlrd.xldate.xldate_as_datetime(cell.value, wb.datemode))
                        except Exception:  # noqa: BLE001
                            row.append(cell.value)
                    elif cell.ctype in (xlrd.XL_CELL_EMPTY, xlrd.XL_CELL_BLANK):
                        row.append(None)
                    elif cell.ctype == xlrd.XL_CELL_ERROR:
                        row.append(None)
                    else:
                        row.append(cell.value)
                rows.append(row)
            grid, hdr = sheet_grid(rows)
            if grid:
                sheets.append({'name': sh.name, 'hdr': hdr, 'grid': grid})
    return sheets


def damodaran():
    page = get(DAM)
    if not page:
        log('Damodaran: page not reachable')
        return []
    p = Rows()
    p.feed(page)
    seen, items = set(), []
    for row, links in p.rows:
        name = next((c for c in row if c and not c.lower().startswith(('download', 'us', 'global'))), row[0] if row else '')
        desc = next((absurl(DAM, h) for h, _, _ in links if h.lower().endswith(('.html', '.htm')) and 'datafile' in h.lower()), None)
        for h, t, head in links:
            if not re.search(r'\.xlsx?$', h, re.I):
                continue
            u = absurl(DAM, h)
            f = u.rsplit('/', 1)[1]
            if f in seen:
                continue
            seen.add(f)
            items.append({'file': f, 'url': u, 'title': name or t or f, 'link': t, 'updated': head, 'desc': desc})
    log(f'Damodaran: {len(items)} spreadsheet links')
    cat, n_ok = [], 0
    for it in items:
        content = get(it['url'], binary=True)
        time.sleep(0.4)
        if not content:
            continue
        try:
            sheets = read_xls(content, it['file'])
        except Exception as e:  # noqa: BLE001
            log(f'  {it["file"]}: {type(e).__name__}: {e}')
            continue
        stem = re.sub(r'[^A-Za-z0-9_-]', '_', it['file'].rsplit('.', 1)[0])
        obj = dict(it, region=region_of(it['file']), sheets=sheets, fetched=NOW.strftime('%Y-%m-%d'))
        write_json(OUT / 'dam' / f'{stem}.json', obj)
        n_ok += 1
        cat.append({'id': stem, 'file': it['file'], 'url': it['url'], 'title': it['title'], 'updated': it['updated'], 'region': obj['region'], 'desc': it['desc'],
                    'sheets': [{'name': s['name'], 'rows': len(s['grid']), 'cols': len(s['grid'][0]) if s['grid'] else 0, 'hdr': s['hdr']} for s in sheets]})
    log(f'Damodaran: {n_ok} files parsed')
    return cat


# ------------------------------------------------------------------ Ken French
DAILY_KEEP = re.compile(r'(factor|momentum|reversal)', re.I)


def ff_parse(text):
    """Tables inside one Ken French CSV: [(title, header, rows)]; rows = [(date_str, [values])]."""
    lines = text.replace('\r', '').split('\n')
    tables, notes, title, head, rows = [], [], [], None, []

    def flush():
        nonlocal head, rows, title
        if head is not None and rows:
            tables.append(('\n'.join(title), head, rows))
        head, rows = None, []

    for ln in lines:
        s = ln.strip()
        if not s:
            if rows:
                flush()
                title = []
            continue
        parts = [x.strip() for x in s.split(',')]
        first = parts[0]
        if re.fullmatch(r'\d{4}(\d{2}(\d{2})?)?', first) and len(parts) > 1:
            if head is None:
                head = [f'col{i}' for i in range(1, len(parts))]
            rows.append((first, parts[1:]))
        elif first == '' and len(parts) > 1 and any(parts[1:]):
            if rows:
                flush()
            head = parts[1:]
        else:
            if rows:
                flush()
                title = []
            title.append(s.strip(','))
            notes.append(s.strip(','))
    flush()
    return tables, notes


def iso(d):
    if len(d) == 4:
        return f'{d}-12-31'
    if len(d) == 6:
        return f'{d[:4]}-{d[4:]}-01'
    return f'{d[:4]}-{d[4:6]}-{d[6:]}'


def freq_of(dates, fname):
    if not dates:
        return '?'
    d = dates[0]
    if len(d) == 4:
        return 'A'
    if len(d) == 6:
        return 'M'
    return 'W' if 'weekly' in fname.lower() else 'D'


def num(x):
    try:
        v = float(x)
    except ValueError:
        return None
    if v <= -99.99 or not math.isfinite(v):   # -99.99 / -999 mark missing values in the library
        return None
    return v


FREQ = {'D': 'Daily', 'W': 'Weekly', 'M': 'Monthly', 'A': 'Annual'}


def table_name(tt, f, k, fname=''):
    """Readable table name: the line just above the table, unless it is a note (then from French's usual order)."""
    def note(t):
        return not t or len(t) > 110 or t[0].islower() or t.endswith('.') or \
            re.match(r'(this file|the |data |missing|copyright|\(c\)|where |and |for portfolios formed|starting|ending)', t, re.I)
    for t in reversed([' '.join(x.split()) for x in (tt or '').split('\n')]):
        if not note(t):
            return t
    if k == 0 and not re.search(r'(Factor|Momentum|Reversal|Breakpoints)', fname, re.I) or re.search('Portfolios', fname):
        if k == 0:
            return 'Average Value Weighted Returns -- ' + FREQ.get(f, 'Monthly')
    return FREQ.get(f, 'Table ' + str(k + 1)) + ' returns'


def ff_section(n):
    if re.search('Breakpoints', n, re.I):
        return 'Breakpoints'
    if re.search(r'(Developed|Europe|Japan|Asia_Pacific|North_America|Emerging|International|_ex_US|Country)', n, re.I):
        return 'International'
    if re.search(r'(Factor|Momentum|Reversal)', n, re.I) and not re.search('Portfolios', n, re.I):
        return 'Factors'
    if re.search('Industry', n, re.I):
        return 'Industry portfolios'
    if re.match(r'(Portfolios_Formed_on|Port)', n, re.I):
        return 'Univariate sorts'
    if re.match(r'(6|25|32|100)_', n):
        return 'Bivariate & three-way sorts'
    return 'Other'


def french():
    page = get(FF)
    if not page:
        log('French: page not reachable')
        return []
    p = Rows()
    p.feed(page)
    links, last_b = {}, ''
    # every CSV zip, with the nearest bold/heading text as its section and the text before the link as its title
    for m in re.finditer(r'<b>([^<]{3,200})</b>|href="(ftp/[^"]+_CSV\.zip)"', page, re.I):
        if m.group(1):
            last_b = ' '.join(html.unescape(m.group(1)).split())
            continue
        h = m.group(2)
        if h not in links:
            links[h] = last_b
    # section headings (h3 / big titles) for grouping
    sect = {}
    cur = ''
    for m in re.finditer(r'<h3[^>]*>(.*?)</h3>|href="(ftp/[^"]+_CSV\.zip)"', page, re.I | re.S):
        if m.group(1):
            cur = ' '.join(re.sub('<[^>]+>', ' ', html.unescape(m.group(1))).split())
        elif m.group(2) not in sect:
            sect[m.group(2)] = cur
    log(f'French: {len(links)} CSV zips')
    cat, n_ok = [], 0
    for h, title in links.items():
        fname = h.rsplit('/', 1)[1].replace('_CSV.zip', '')
        daily = 'daily' in fname.lower()
        if daily and not DAILY_KEEP.search(fname):
            continue
        content = get(absurl(FF, h), binary=True)
        time.sleep(0.3)
        if not content:
            continue
        try:
            z = zipfile.ZipFile(io.BytesIO(content))
            text = z.read(z.namelist()[0]).decode('latin-1')
        except Exception as e:  # noqa: BLE001
            log(f'  {fname}: {e}')
            continue
        tables, notes = ff_parse(text)
        stem = re.sub(r'[^A-Za-z0-9_-]', '_', fname)
        tlist = []
        for k, (tt, head, rows) in enumerate(tables):
            dates = [r[0] for r in rows]
            f = freq_of(dates, fname)
            cols = head[:]
            if re.search('Breakpoints', fname, re.I) and all(re.fullmatch(r'col\d+', c) for c in cols):
                pct = [f'{5 * i}%' for i in range(1, 21)]
                extra = len(cols) - 20
                cols = (['Firms'] if extra == 1 else ['<=0', '>0'] if extra == 2 else [f'x{i}' for i in range(1, extra + 1)]) + pct if extra >= 0 else cols
            vals = [[num(r[1][j]) if j < len(r[1]) else None for r in rows] for j in range(len(cols))]
            keep = [j for j in range(len(cols)) if any(v is not None for v in vals[j])]
            cols, vals = [cols[j] for j in keep], [vals[j] for j in keep]
            name = table_name(tt, f, k, fname)
            obj = {'t': f'{title or fname} — {name}', 'file': fname, 'table': name, 'f': f, 'c': cols, 'n': cols, 'd': [iso(d) for d in dates], 'v': vals}
            write_gz(OUT / 'ff' / f'{stem}__{k}.json.gz', obj)
            tlist.append({'k': k, 'name': name, 'f': f, 'n': len(cols), 'a': obj['d'][0], 'z': obj['d'][-1], 'rows': len(dates)})
        if tlist:
            n_ok += 1
            cat.append({'id': stem, 'file': fname, 'url': absurl(FF, h), 'title': title or fname, 'section': ff_section(fname), 'daily': daily,
                        'notes': ' '.join(notes[:6])[:1200], 'tables': tlist})
    log(f'French: {n_ok} files parsed')
    # remove tables that are no longer produced (old plain .json files, dropped daily files)
    keep = {f"{c['id']}__{t['k']}.json.gz" for c in cat for t in c['tables']}
    for p in (OUT / 'ff').glob('*'):
        if p.name not in keep:
            p.unlink()
    return cat


# ---------------------------------------------------------------- compact reference for the DCF screen
REF_PICK = [  # (file stem without region suffix, key, header regex)
    ('betas', 'n', r'number of firms'), ('betas', 'beta', r'beta'), ('betas', 'de', r'd/e ratio'), ('betas', 'tax', r'effective tax rate'),
    ('betas', 'bu', r'unlevered beta corrected for cash'), ('betas', 'sd', r'standard deviation of equity'),
    ('wacc', 'coe', r'cost of equity'), ('wacc', 'kd', r'cost of debt'), ('wacc', 'dw', r'd/\(d\+e\)'), ('wacc', 'wacc', r'cost of capital'),
    ('margin', 'gm', r'gross margin'), ('margin', 'om', r'pre-tax unadjusted operating margin'), ('margin', 'nm', r'net margin'), ('margin', 'ebitdam', r'ebitda/sales'),
    ('pedata', 'pe', r'current pe'), ('pedata', 'fpe', r'forward pe'), ('pedata', 'g5', r'expected growth.*'),
    ('pbvdata', 'pbv', r'pbv'), ('pbvdata', 'roe', r'roe'), ('pbvdata', 'roic', r'roic'),
    ('psdata', 'evs', r'ev/sales'), ('vebitda', 'evebitda', r'ev/ebitda'),
    ('capex', 'ncs', r'net cap ex/sales'), ('capex', 'sic', r'sales/ invested capital.*'), ('wcdata', 'nwc', r'non-cash wc/ sales'),
    ('EVA', 'spread', r'\(roc - wacc\)'),
]
REF_REG = {'US': '', 'EM': 'emerg', 'GLB': 'Global', 'EU': 'Europe'}
REF_STEM = {'betas': {'': 'betas'}, 'pedata': {'': 'pedata'}, 'pbvdata': {'': 'pbvdata'}, 'psdata': {'': 'psdata'}}


def _stem(base, sfx):
    if sfx in REF_STEM.get(base, {}):
        return REF_STEM[base][sfx]
    if sfx:
        base = {'betas': 'beta', 'pedata': 'pe', 'pbvdata': 'pbv', 'psdata': 'ps'}.get(base, base)
    return base + sfx


def _table(stem, sheet='Industry Averages'):
    f = OUT / 'dam' / f'{stem}.json'
    if not f.exists():
        return None, None
    d = json.loads(f.read_text(encoding='utf-8'))
    sh = next((x for x in d['sheets'] if x['name'] == sheet), None) or next((x for x in d['sheets'] if x.get('hdr') is not None), None)
    if not sh:
        return None, None
    g, h = sheet_grid(sh['grid'])
    if h is None:
        return None, None
    head = [str(x or '').strip().lower() for x in g[h]]
    rows = []
    for r in g[h + 1:]:
        if all(v is None for v in r):
            if rows:
                break
            continue
        rows.append(r)
    return head, rows


def build_ref():
    out = {'asof': NOW.strftime('%Y-%m-%d'), 'ind': {}, 'country': {}, 'ratings': {}}
    for reg, sfx in REF_REG.items():
        tab, keys = {}, []
        cache = {}
        for base, key, rx in REF_PICK:
            stem = _stem(base, sfx)
            if stem not in cache:
                cache[stem] = _table(stem)
            head, rows = cache[stem]
            if not head:
                continue
            j = next((i for i, n in enumerate(head) if re.fullmatch(rx, n)), None)
            if j is None:
                continue
            keys.append(key)
            for r in rows:
                name = r[0]
                if not isinstance(name, str):
                    continue
                v = r[j] if j < len(r) else None
                tab.setdefault(name.strip(), {})[key] = round(v, 5) if isinstance(v, float) else v
        if tab:
            out['ind'][reg] = {'cols': keys, 'rows': [[n] + [tab[n].get(k) for k in keys] for n in tab]}
    # country risk premiums (current edition)
    f = OUT / 'dam' / 'ctryprem.json'
    if f.exists():
        d = json.loads(f.read_text(encoding='utf-8'))
        sh = next((x for x in d['sheets'] if x['name'].lower().startswith('erps by country')), None)
        if sh:
            g, h = sheet_grid(sh['grid'])
            for r in g[:h]:
                t = ' '.join(str(x) for x in r if isinstance(x, str)).lower()
                nums = [x for x in r if isinstance(x, (int, float))]
                if nums and 'mature' in t:
                    out['mature_erp'] = nums[0]
                elif nums and 'multiplier' in t:
                    out['mult'] = nums[0]
            for r in g[h + 1:]:
                if not isinstance(r[0], str) or not r[0].strip():
                    break
                def n(i):
                    return r[i] if i < len(r) and isinstance(r[i], (int, float)) else None
                out['country'][r[0].strip()] = {'region': r[1], 'rating': r[2], 'spread': n(3), 'erp': n(4), 'crp': n(5), 'cds': n(6), 'erp_cds': n(7), 'crp_cds': n(8)}
        out['ctry_title'] = d.get('title')
    # synthetic ratings: interest coverage → rating → default spread
    head, _ = None, None
    f = OUT / 'dam' / 'ratings.json'
    if f.exists():
        d = json.loads(f.read_text(encoding='utf-8'))
        g = d['sheets'][0]['grid']
        def grab(i0, c0):
            rows = []
            for r in g[i0 + 1:]:
                if c0 + 3 >= len(r) or not isinstance(r[c0], (int, float)) or not isinstance(r[c0 + 3], (int, float)):
                    break
                rows.append([r[c0], r[c0 + 1], r[c0 + 2], r[c0 + 3]])
            return rows
        found = [(i, j) for i, r in enumerate(g) for j, v in enumerate(r) if isinstance(v, str) and v.strip().lower() == 'rating is']
        names = ['large', 'financial', 'small']
        for k, (i, j) in enumerate(found[:3]):
            out['ratings'][names[k]] = grab(i, j - 2)
    write_json(OUT / 'ref.json', out)
    log(f"ref.json: {', '.join(f'{k} {len(v['rows'])}' for k, v in out['ind'].items())} industries; {len(out['country'])} countries; mature ERP {out.get('mature_erp')}")


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    OUT.mkdir(parents=True, exist_ok=True)
    idx_p = OUT / 'index.json'
    old = json.loads(idx_p.read_text(encoding='utf-8')) if idx_p.exists() else {}
    dam = damodaran() if which in ('all', 'dam') else old.get('dam', [])
    ff = french() if which in ('all', 'ff') else old.get('ff', [])
    # keep the previous catalogue if a site was unreachable this time
    dam = dam or old.get('dam', [])
    ff = ff or old.get('ff', [])
    write_json(idx_p, {'asof': NOW.strftime('%Y-%m-%d %H:%M'), 'dam_src': DAM, 'ff_src': FF, 'dam': dam, 'ff': ff})
    log(f'index.json: {len(dam)} Damodaran files, {len(ff)} French files')
    build_ref()


if __name__ == '__main__':
    main()
