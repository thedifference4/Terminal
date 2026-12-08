#!/usr/bin/env python3
"""Treasury (HMB) borrowing data for FIXED INCOME > AUCR and EURO.

Sources, all public on hmb.gov.tr (WordPress REST under /portal/v2/, files on ms.hmb.gov.tr):
  * auction announcements and results (press-release PDFs): calendar of the next auctions, results with yields,
    bid/cover, ROT and non-competitive sales;
  * the quarterly domestic borrowing strategy (PDF): 3-month debt service vs planned borrowing, redemption dates,
    issuance calendar;
  * results of FX-denominated and gold DİBS / lease-certificate sales (post text);
  * central government debt stock press release (TL vs FX-denominated);
  * the statistics page's Excel files: official domestic rollover ratios, monthly domestic and external repayment
    projections, the eurobond list, FX-denominated DİBS, gold bonds, currency composition, cost and maturity of
    borrowing.
Writes data/hazine.json (what the page reads) and data/hazine_raw.json (sheet dumps and PDF text, used to keep the
parsers honest; not built into the page). Runs on GitHub Actions only.
"""
import datetime as dt, html, io, json, math, re, sys, time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT, RAW = ROOT / 'data' / 'hazine.json', ROOT / 'data' / 'hazine_raw.json'
API = 'https://www.hmb.gov.tr/portal/v2/'
H = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36', 'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8'}
NOW = (dt.datetime.utcnow() + dt.timedelta(hours=3)).strftime('%Y-%m-%d %H:%M')
S = requests.Session(); S.headers.update(H)
TRM = {'ocak': 1, 'şubat': 2, 'mart': 3, 'nisan': 4, 'mayıs': 5, 'haziran': 6, 'temmuz': 7, 'ağustos': 8, 'eylül': 9, 'ekim': 10, 'kasım': 11, 'aralık': 12}


def log(*a):
    print(*a, file=sys.stderr)


def get(url, **kw):
    for i in range(3):
        try:
            r = S.get(url, timeout=60, **kw)
            if r.status_code == 200:
                return r
            log('HTTP', r.status_code, url)
        except Exception as e:  # noqa: BLE001
            log('ERR', url, str(e)[:120])
        time.sleep(3 * (i + 1))
    return None


def text(h):
    h = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', h or '', flags=re.S | re.I)
    h = re.sub(r'<br\s*/?>|</p>|</li>|</tr>|</h\d>', '\n', h, flags=re.I)
    h = re.sub(r'</t[dh]>', ' | ', h, flags=re.I)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    return '\n'.join(re.sub(r'[ \t\xa0]+', ' ', l).strip() for l in t.split('\n') if l.strip())


def trnum(s):
    s = (s or '').strip().replace(' ', '')
    if s in ('', '-', '–'):
        return None
    neg = s.startswith('-') or s.startswith('(')
    s = s.strip('-()')
    if re.fullmatch(r'\d{1,3}(\.\d{3})+(,\d+)?', s) or re.fullmatch(r'\d+,\d+', s):
        s = s.replace('.', '').replace(',', '.')
    elif re.fullmatch(r'\d{1,3}(,\d{3})+(\.\d+)?', s):
        s = s.replace(',', '')
    try:
        v = float(s)
    except ValueError:
        return None
    return -v if neg else v


def iso(d):
    m = re.fullmatch(r'(\d{1,2})\.(\d{1,2})\.(\d{4})', d or '')
    return f'{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}' if m else None


def posts(search, pages=3, after=None):
    out = []
    for p in range(1, pages + 1):
        q = {'search': search, 'per_page': 100, 'page': p, 'orderby': 'date', 'order': 'desc'}
        if after:
            q['after'] = after
        r = get(API + 'posts', params=q)
        if r is None:
            break
        try:
            js = r.json()
        except ValueError:
            break
        if not isinstance(js, list) or not js:
            break
        out += js
        if len(js) < 100:
            break
    seen, uniq = set(), []
    for x in out:
        if x.get('id') not in seen:
            seen.add(x.get('id')); uniq.append(x)
    return uniq


def pdfs(post):
    return re.findall(r'https?://ms\.hmb\.gov\.tr/uploads/[^"\'\s<>]+?\.pdf', (post.get('content') or {}).get('rendered', ''))


def pdf_text(url):
    r = get(url)
    if r is None:
        return ''
    try:
        import pdfplumber
        with pdfplumber.open(io.BytesIO(r.content)) as pdf:
            return '\n'.join((pg.extract_text() or '') for pg in pdf.pages)
    except Exception as e:  # noqa: BLE001
        log('pdf', url, str(e)[:120])
        return ''


# ---------- auction results / announcements ----------
def g1(pat, s, fl=0):
    m = re.search(pat, s, fl)
    return m.group(1).strip() if m else None


def parse_result(t, url):
    out = []
    for b in re.split(r'(?=İhale No\s*:)', t)[1:]:
        r = {'src': url, 'no': g1(r'İhale No\s*:\s*(\d+)', b), 'isin': g1(r'ISIN Kodu\s*:\s*(TR[A-Z0-9]{10})', b),
             'desc': g1(r'Senet Tanımı\s*:\s*(.+?)(?=\s+Ortalama|\s{2,}|\n|$)', b), 'kind': g1(r'İhraç Tipi\s*:\s*(.+?)(?=\s+En |\s{2,}|\n|$)', b),
             'date': iso(g1(r'İhale Tarihi\s*:\s*(\d{1,2}\.\d{1,2}\.\d{4})', b)), 'value': iso(g1(r'Valör\)?\s*Tarihi\s*:\s*(\d{1,2}\.\d{1,2}\.\d{4})', b)),
             'mat': iso(g1(r'Vade Tarihi\s*:\s*(\d{1,2}\.\d{1,2}\.\d{4})', b))}
        for k, lab in (('y', 'Ortalama Yıllık Bileşik'), ('ys', 'Ortalama Yıllık Basit'), ('yp', 'Ortalama Dönem'), ('ymax', 'En Yüksek Yıllık Bileşik'), ('ymin', 'En Düşük Yıllık Bileşik'), ('px', 'Ortalama Fiyat')):
            m = re.search(lab + r'\s*:\s*([\d.,]+)\s+([\d.,]+)', b)
            if m:
                r[k + '_bid'], r[k] = trnum(m[1]), trnum(m[2])
        tots = [(trnum(a), trnum(c), trnum(d)) for a, c, d in re.findall(r'Toplam\s*:\s*([\d.]+)\s+([\d.]+)\s+([\d,]+)', b)]
        ok = [x for x in tots if x[0] and x[1] is not None and abs(x[1] / x[0] * 100 - x[2]) < 1.5]
        if ok:
            r['bids'], r['sold'] = ok[-1][0], ok[-1][1]
            r['cover'] = round(ok[-1][0] / ok[-1][1], 2) if ok[-1][1] else None
        m = re.search(r'ROT\s*:\s*([\d.]+)\s+([\d.]+)', b)
        if m:
            r['rot_bids'], r['rot'] = trnum(m[1]), trnum(m[2])
        m = re.search(r'\n\s*İhale\s*:\s*([\d.]+)\s+([\d.]+)', b)
        if m:
            r['comp_bids'], r['comp'] = trnum(m[1]), trnum(m[2])
        r['stock'] = trnum(g1(r'İhraç Sonrası Stok\s*:\s*([\d.]+)', b))
        if r['isin'] or r['no']:
            out.append(r)
    return out


def parse_notice(t, url):
    out = []
    for b in re.split(r'(?=\d\.\s*İhale Numarası)', t)[1:]:
        out.append({'src': url, 'no': g1(r'İhale Numarası\s*:\s*(\d+)', b), 'date': iso(g1(r'İhale Tarihi\s*:\s*(\d{1,2}\.\d{1,2}\.\d{4})', b)),
                    'value': iso(g1(r'Valör Tarihi\s*:\s*(\d{1,2}\.\d{1,2}\.\d{4})', b)), 'mat': iso(g1(r'İtfa Tarihi\s*:\s*(\d{1,2}\.\d{1,2}\.\d{4})', b)),
                    'tenor': g1(r'Vade\s*:\s*(.+?)(?=\n|$)', b), 'desc': g1(r'Senet Tanımı\s*:\s*(.+?)(?=\n|$)', b), 'coupon': g1(r'Kupon\s*:\s*(.+?)(?=\n|$)', b),
                    'kind': g1(r'İhraç Tipi\s*:\s*(.+?)(?=\n|$)', b), 'isin': g1(r'ISIN Kodu\s*:\s*(TR[A-Z0-9]{10})', b)})
    return [x for x in out if x['date']]


# ---------- quarterly borrowing strategy ----------
def parse_strategy(t, title):
    mon = [(TRM[a.lower()], int(y)) for a, y in re.findall(r'(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)\s+(20\d\d)', title, re.I)]
    months = []
    if mon:
        m0, y0 = mon[0]
        months = [f'{y0 + (m0 - 1 + i) // 12}-{(m0 - 1 + i) % 12 + 1:02d}' for i in range(3)]
    lines = [l.strip() for l in t.split('\n') if l.strip()]
    red, fin, cal = [], [], []
    num = r'(-?[\d.]+(?:,\d+)?|-)'
    for l in lines:
        m = re.fullmatch(r'(\d{1,2}\.\d{1,2}\.\d{4})\s+' + num + r'\s+' + num + r'\s+' + num, l)
        if m and not re.search(r'\d\.\d\d\.\d{4}', ' '.join(m.groups()[1:])):
            red.append([iso(m[1]), trnum(m[2]), trnum(m[3]), trnum(m[4])])
            continue
        m = re.fullmatch(r'(\d{1,2}\.\d{1,2}\.\d{4})(?:\s*[-–]\s*\d{1,2}\.\d{1,2}\.\d{4})?\s+(\d{1,2}\.\d{1,2}\.\d{4})\s+(\d{1,2}\.\d{1,2}\.\d{4})\s+(.+)', l)
        if m:
            rest = m[4]
            tn = re.search(r'(\d+)\s*(Yıl|Ay|Gün)\s*(?:/\s*(\d+)\s*Gün)?', rest)
            meth = 'Direct sale' if re.search(r'Doğrudan', rest, re.I) else 'Auction' if re.search(r'İhale', rest) else ''
            kind = 'New' if re.search(r'İlk', rest) else 'Re-opening' if re.search(r'Yeniden', rest, re.I) else ''
            cal.append({'date': iso(m[1]), 'value': iso(m[2]), 'mat': iso(m[3]), 'desc': rest[:tn.start()].strip() if tn else rest, 'tenor': tn.group(0) if tn else '', 'method': meth, 'kind': kind, 'raw': rest})
            continue
        m = re.fullmatch(r'([^\d|]{3,80}?)\s+' + num + r'\s+' + num + r'\s+' + num + r'(?:\s+' + num + r')?', l)
        if m and re.search(r'[A-Za-zÇĞİÖŞÜçğıöşü]{3}', m[1]):
            fin.append([m[1].strip(' .:'), [trnum(x) for x in m.groups()[1:] if x is not None]])
    return {'months': months, 'redemptions': red, 'fin': fin, 'calendar': cal}


# ---------- FX / gold sales (post text) ----------
def parse_fx_sale(t):
    isins = sorted(set(re.findall(r'TR[A-Z0-9]{10}', t)))
    dates = [iso(d) for d in re.findall(r'\d{1,2}\.\d{1,2}\.\d{4}', t)]
    amts = [(trnum(a), c) for a, c in re.findall(r'([\d.]{5,}(?:,\d+)?)\s*(ABD Doları|ABD doları|Avro|Euro|EUR|USD|kg|kilogram|gram|TL)', t)]
    ccy = 'USD' if re.search(r'ABD Dolar|USD', t) else 'EUR' if re.search(r'Avro|Euro|EUR', t) else 'XAU' if re.search(r'[Aa]ltın', t) else None
    rates = [trnum(x) for x in re.findall(r'%\s*([\d,]+)', t)]
    return {'isins': isins, 'dates': [d for d in dates if d], 'amounts': amts, 'ccy': ccy, 'rates': rates}


# ---------- statistics Excel files ----------
WANT = {'rollover': r'Borç Çevirme', 'dproj_m': r'İç Borç Ödeme Projeksiyonları \(Aylık\)', 'dproj_y': r'İç Borç Ödeme Projeksiyonları \(Yıllık\)',
        'xproj_m': r'Dış Borç Ödeme Projeksiyonları \(Aylık\)', 'dpay': r'Merkezi Yönetim İç Borç Ödemeleri', 'ebond_list': r'Dış Borç Stoku Tahvil Listesi',
        'ebond_iss': r'Yurt Dışı Tahvil İhraçları', 'fx_dibs': r'Döviz Cinsi Sabit Faizli Kuponlu', 'fx_kira': r'Döviz Cinsi Kira', 'gold': r'^Altın Tahvil',
        'gold_kira': r'Altına Dayalı Kira', 'ccy': r'Döviz-Faiz Yapısı', 'cost': r'Ortalama Maliyeti', 'avgmat': r'İç Borçlanmanın Ortalama Vadesi',
        'holders': r'Elinde Bulunduranlara', 'nakit': r'Nakit Gerçekleşme', 'xstock': r'^Merkezi Yönetim Dış Borç Stoku$', 'instr': r'Enstrüman Dağılımı'}


def stat_links():
    r = get(API + 'pages', params={'slug': 'kamu-finansmani-istatistikleri'})
    if r is None:
        return {}
    try:
        c = r.json()[0]['content']['rendered']
    except Exception:  # noqa: BLE001
        return {}
    links = {}
    for m in re.finditer(r'<a[^>]+href="([^"]+\.xlsx?)"[^>]*>(.*?)</a>', c, re.S | re.I):
        t = re.sub(r'\s+', ' ', text(m.group(2))).strip()
        if t:
            links.setdefault(t, m.group(1))
    return links


def cellv(v):
    if v is None:
        return None
    if isinstance(v, float):
        if math.isnan(v):
            return None
        return round(v, 6)
    if isinstance(v, (int,)):
        return v
    if hasattr(v, 'isoformat'):
        return v.isoformat()[:10]
    s = str(v).strip()
    return s or None


def sheets(url):
    r = get(url)
    if r is None:
        return {}
    import pandas as pd
    b = io.BytesIO(r.content)
    for eng in (('openpyxl',) if url.lower().endswith('xlsx') else ('xlrd', 'openpyxl')):
        try:
            b.seek(0)
            xs = pd.read_excel(b, sheet_name=None, header=None, engine=eng)
            break
        except Exception as e:  # noqa: BLE001
            log('excel', eng, url, str(e)[:100]); xs = None
    if xs is None:
        try:
            xs = {f't{i}': t for i, t in enumerate(pd.read_html(io.StringIO(r.content.decode('utf-8', 'ignore'))))}
        except Exception:  # noqa: BLE001
            return {}
    out = {}
    for name, df in xs.items():
        rows = [[cellv(v) for v in row] for row in df.itertuples(index=False)]
        rows = [r for r in rows if any(x is not None for x in r)]
        w = max((max((i for i, x in enumerate(r) if x is not None), default=0) for r in rows), default=0) + 1
        rows = [r[:min(w, 60)] for r in rows]
        out[str(name)] = rows[:15] + rows[15:][-700:] if len(rows) > 715 else rows
    return out


def main():
    old = {}
    try:
        old = json.loads(OUT.read_text(encoding='utf-8'))
    except Exception:  # noqa: BLE001
        pass
    raw = {'asof': NOW}
    out = {'asof': NOW, 'source': 'Ministry of Treasury and Finance (hmb.gov.tr): auction press releases, borrowing strategy, statistics', 'auctions': old.get('auctions', []), 'notices': [], 'strategy': old.get('strategy'), 'fxsales': old.get('fxsales', []), 'stock': old.get('stock', [])}
    done = {a.get('src') for a in out['auctions']}
    since = (dt.date.today() - dt.timedelta(days=550)).isoformat() + 'T00:00:00'
    ps = posts('ihale', pages=4, after=since)
    log('ihale posts', len(ps))
    raw['results_text'] = []
    upcoming = []
    for p in ps:
        title = text((p.get('title') or {}).get('rendered', ''))
        for u in pdfs(p):
            if 'ihale_sonucu' in u and u not in done:
                t = pdf_text(u)
                rs = parse_result(t, u)
                if len(raw['results_text']) < 4:
                    raw['results_text'].append({'url': u, 'text': t[:6000]})
                for r in rs:
                    r['post'] = p.get('date', '')[:10]
                out['auctions'] += rs
                done.add(u)
                log('result', u.rsplit('/', 1)[-1], len(rs))
            elif 'ihale_duyuru' in u and p.get('date', '')[:10] >= (dt.date.today() - dt.timedelta(days=10)).isoformat():
                t = pdf_text(u)
                if len(raw.setdefault('notice_text', [])) < 2:
                    raw['notice_text'].append({'url': u, 'text': t[:4000]})
                upcoming += parse_notice(t, u)
    out['auctions'] = sorted({(a.get('no'), a.get('isin'), a.get('date')): a for a in out['auctions'] if a.get('date')}.values(), key=lambda a: (a['date'], a.get('no') or ''))
    today = dt.date.today().isoformat()
    out['notices'] = sorted([n for n in upcoming if n['date'] >= today], key=lambda n: (n['date'], n.get('no') or ''))
    # strategy
    st = posts('Borçlanma Stratejisi', pages=1)
    st = [p for p in st if re.search(r'İç Borçlanma Stratejisi', text((p.get('title') or {}).get('rendered', '')), re.I) and pdfs(p)]
    if st:
        p = st[0]; title = text(p['title']['rendered']); u = pdfs(p)[0]
        if not out['strategy'] or out['strategy'].get('src') != u or not out['strategy'].get('calendar'):
            t = pdf_text(u)
            raw['strategy_text'] = t[:20000]
            s = parse_strategy(t, title)
            s.update({'title': title, 'date': p.get('date', '')[:10], 'src': u})
            out['strategy'] = s
            log('strategy', title, len(s['redemptions']), len(s['fin']), len(s['calendar']))
    # FX / gold sales results
    fx = []
    for q in ('Döviz Cinsi', 'ABD Doları Cinsi', 'Avro Cinsi', 'Altın Tahvili', 'Altına Dayalı'):
        fx += posts(q, pages=1, after=since)
    seen = set()
    sales = []
    for p in sorted(fx, key=lambda x: x.get('date', ''), reverse=True):
        if p['id'] in seen:
            continue
        seen.add(p['id'])
        title = text(p['title']['rendered'])
        if not re.search(r'Sonu[cç]', title):
            continue
        t = text(p['content']['rendered'])
        d = parse_fx_sale(t)
        d.update({'date': p.get('date', '')[:10], 'title': title, 'text': t[:1500]})
        sales.append(d)
    if sales:
        out['fxsales'] = sales[:40]
    # debt stock press release
    stock = []
    for p in posts('Merkezi Yönetim Borç Stoku', pages=1):
        title = text(p['title']['rendered'])
        m = re.match(r'(\d{1,2})\s+(\w+)\s+(20\d\d)\s+Tarihi İtibarıyla Merkezi Yönetim Borç Stoku', title)
        if not m or m[2].lower() not in TRM:
            continue
        t = text(p['content']['rendered'])
        nums = [trnum(x) for x in re.findall(r'([\d.]+,\d+)\s*milyar', t)]
        stock.append({'date': f'{m[3]}-{TRM[m[2].lower()]:02d}-{int(m[1]):02d}', 'nums': nums, 'text': t[:1200]})
    if stock:
        out['stock'] = sorted(stock, key=lambda x: x['date'])
    # statistics Excel files
    links = stat_links()
    log('stat links', len(links))
    raw['links'] = links
    raw['xls'] = {}
    for k, pat in WANT.items():
        hit = next(((t, u) for t, u in links.items() if re.search(pat, t, re.I)), None)
        if not hit:
            log('no link for', k); continue
        raw['xls'][k] = {'title': hit[0], 'url': hit[1], 'sheets': sheets(hit[1])}
        log('xls', k, hit[0], {n: len(v) for n, v in raw['xls'][k]['sheets'].items()})
    if out['auctions'] or out['strategy']:
        OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    RAW.write_text(json.dumps(raw, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    log('auctions', len(out['auctions']), 'notices', len(out['notices']), 'fx sales', len(out['fxsales']), 'stock', len(out['stock']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
