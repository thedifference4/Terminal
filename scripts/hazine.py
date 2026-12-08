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
Writes data/hazine.txt (JSON, what the page reads) and data/hazine_raw.json (sheet dumps and PDF text, used to keep the
parsers honest; not built into the page). Runs on GitHub Actions only.
"""
import datetime as dt, html, io, json, math, re, sys, time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT, RAW = ROOT / 'data' / 'hazine.txt', ROOT / 'data' / 'hazine_raw.json'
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
# The PDF's tables are letter-spaced and come out column by column, so every line is read with its spaces removed:
# the financing table gives a label + first-month value per line and then the other months' columns as bare numbers;
# the issuance calendar gives the auction dates, value dates and maturities as separate columns per month.
FINLAB = {'Ödemeler': 'payments', 'İçBorçServisi': 'dom_service', 'DışBorçServisi': 'ext_service', 'Anapara': 'principal', 'Faiz': 'interest', 'Finansman': 'financing',
          'BorçlanmaDışıKaynaklar': 'non_debt', 'Borçlanma': 'borrowing', 'DışBorçlanma': 'ext_borrowing', 'İçBorçlanma': 'dom_borrowing',
          'PiyasadanİhaleYoluylaİçBorçlanma': 'auctions', 'DoğrudanSatışlar': 'direct_sales', 'KamuyaSatışlar': 'public_sales'}
INSTR = [(r'LREFK', 'TLREFK-indexed lease certificate'), (r"LREF'e|LREFe", 'TLREF-indexed bond'), (r'ÜFE', 'CPI-linked bond'), (r'ltınaDayalı', 'Gold-backed lease certificate'),
         (r'ltınTahv', 'Gold bond'), (r'ABDDolar.*Kira', 'USD lease certificate'), (r'ABDDolar', 'USD bond'), (r'(Avro|Euro).*Kira', 'EUR lease certificate'), (r'Avro|Euro', 'EUR bond'),
         (r'Bonos', 'Treasury bill'), (r'Kuponsuz', 'Zero-coupon bond'), (r'Değişken', 'Floating-rate bond'), (r'abitKuponlu', 'Fixed-coupon bond'), (r'Kira', 'TL lease certificate')]


def parse_strategy(t, title):
    mon = [(TRM[a.lower()], int(y)) for a, y in re.findall(r'(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)\s+(20\d\d)', title, re.I)]
    months = []
    if mon:
        m0, y0 = mon[0]
        months = [f'{y0 + (m0 - 1 + i) // 12}-{(m0 - 1 + i) % 12 + 1:02d}' for i in range(3)]
    lines = [l.strip() for l in t.split('\n') if l.strip()]
    col = lambda l: re.sub(r'\s+', '', l)
    num = r'(-?[\d.]+(?:,\d+)?|-)'
    red = []
    for l in lines:
        m = re.fullmatch(r'(\d{1,2}\.\d{1,2}\.\d{4})\s+' + num + r'\s+' + num + r'\s+' + num, l)
        if m:
            red.append([iso(m[1]), trnum(m[2]), trnum(m[3]), trnum(m[4])])
    # headline: service vs borrowing per month, from the sentences
    head = [[TRM.get(a.lower()), trnum(x), trnum(y)] for a, x, y in re.findall(r'(\w+) ayında toplam ([\d.,]+) milyar TL.{0,3}lik iç borç servisine karşılık toplam ([\d.,]+) milyar TL.{0,3}lik iç\s*borçlanma', t)]
    # financing table
    i0, i1 = t.find('B. FİNANSMAN'), t.find('C. İÇ BORÇ')
    fin = {}
    if i0 >= 0:
        labs, first, rest = [], [], []
        for l in t[i0:i1 if i1 > 0 else None].split('\n'):
            c = col(l)
            m = re.fullmatch(r"([A-Za-zÇĞİÖŞÜçğıöşü'/]+?)(-?[\d.]+,\d)", c)
            if m and m[1] in FINLAB:
                labs.append(m[1]); first.append(trnum(m[2])); continue
            if re.fullmatch(r'-?[\d.]*\d,\d', c):
                rest.append(trnum(c))
        n = len(labs)
        if n and len(rest) >= 2 * n:
            grp = ''
            for i, lab in enumerate(labs):
                k = FINLAB[lab]
                if k in ('dom_service', 'ext_service'):
                    grp = 'dom_' if k == 'dom_service' else 'ext_'
                elif k in ('principal', 'interest'):
                    k = grp + k
                fin[k] = [first[i], rest[i], rest[n + i]]
    # issuance calendar
    cal = []
    i2 = t.find('C. İÇ BORÇ İHRAÇ')
    if i2 >= 0:
        g, cur, inst, meth = {'a': [], 'v': [], 'm': []}, None, [], []
        for l in t[i2:].split('\n'):
            c = col(l)
            if 'alörTarih' in c:
                cur = 'v'; g['v'].append([]); continue
            if 'aleTarih' in c:
                cur = 'a'; g['a'].append([]); continue
            if 'tfaTarih' in c:
                cur = 'm'; g['m'].append([]); continue
            if re.fullmatch(r'\d{1,2}\.\d{1,2}\.\d{4}', c):
                if cur:
                    g[cur][-1].append(iso(c))
                continue
            cur = None if re.search(r'[A-Za-zÇĞİÖŞÜçğıöşü]{4}', c) and not re.search(r'Tarih', c) else cur
            if re.search(r'Tahv|Bonos|Sertifik', c) and 'ödemeli' not in c and 'Senet' not in c:
                inst.append(next((n for p, n in INSTR if re.search(p, c)), c))
            elif re.search(r'Doğrudan', c):
                meth.append(('Direct sale', ''))
            elif re.search(r'ale/(İlk|Yeniden)|^/(İlk|Yeniden)', c):
                meth.append(('Auction', 'New' if 'İlk' in c else 'Re-opening'))
        A, V, M = sum(g['a'], []), sum(g['v'], []), sum(g['m'], [])
        for i, a in enumerate(A):
            v = V[i] if i < len(V) else None
            mt = M[i] if i < len(M) else None
            days = (dt.date.fromisoformat(mt) - dt.date.fromisoformat(v)).days if v and mt else None
            cal.append({'date': a, 'value': v, 'mat': mt, 'days': days, 'desc': inst[i] if len(inst) == len(A) else '', 'method': meth[i][0] if len(meth) == len(A) else '', 'kind': meth[i][1] if len(meth) == len(A) else ''})
        log('calendar cols', len(A), len(V), len(M), len(inst), len(meth))
    return {'months': months, 'head': head, 'redemptions': red, 'fin': fin, 'calendar': cal}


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

# ---------- structured blocks from the statistics files ----------
MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']


def mname(x):
    m = re.match(r'\s*(' + '|'.join(MONTHS) + r')\b', str(x or ''))
    return MONTHS.index(m[1]) + 1 if m else None


def isnum(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def yr(x):
    if isinstance(x, str):  # '2024 (2)' style year cells with a footnote marker
        m = re.match(r'\s*((?:19|20)\d\d)\b', x)
        return int(m[1]) if m else None
    return int(x) if isnum(x) and 1990 < x < 2100 else None


def years(sh, lo=2000):
    return sorted((n for n in sh if re.fullmatch(r'20\d\d', n) and int(n) >= lo), key=int)


def p_rollover(sh):
    rows = next(iter(sh.values()), [])
    ann, mon, y, note = [], [], None, None
    for r in rows:
        r = (list(r) + [None] * 8)[:8]
        if yr(r[1]) and isnum(r[2]):
            ann.append([yr(r[1])] + r[2:7]); continue
        if yr(r[0]):
            y = yr(r[0])
        m = mname(r[1])
        if y and m and isnum(r[2]) and '-' not in str(r[1]):
            mon.append([f'{y}-{m:02d}'] + r[2:7] + ['*' in str(r[1])])
        if isinstance(r[1], str) and 'TL cinsi iç borç çevirme' in r[1]:
            note = r[1]
    return {'annual': ann, 'monthly': mon, 'tl_note': note, 'units': 'TRY bn'}


def p_nakit(sh):
    out = {}
    for name in years(sh, 2015):
        rows, sec = sh[name], None
        hdr = next((r for r in rows if sum(1 for c in r if mname(c)) >= 3), None)
        if not hdr:
            continue
        cols = {i: mname(c) for i, c in enumerate(hdr) if mname(c)}
        for r in rows:
            lab, key = str(r[1] if len(r) > 1 else '' or '').strip(), None
            if re.match(r'1\.\s*GELİRLER', lab): key = 'rev'
            elif re.match(r'2\.\s*GİDERLER', lab): key = 'exp'
            elif lab.startswith('FAİZ ÖDEMELERİ'): key = 'int'
            elif re.match(r'3\.\s*FAİZ DIŞI DENGE', lab): key = 'prim'
            elif re.match(r'5\.\s*NAKİT DENGESİ', lab): key = 'cash'
            elif lab.startswith('DIŞ BORÇLANMA'): sec, key = 'x', 'xnet'
            elif lab.startswith('İÇ BORÇLANMA'): sec, key = 'd', 'dnet'
            elif lab == 'Kullanım' and sec: key = sec + 'use'
            elif lab == 'Ödeme' and sec: key = sec + 'pay'
            elif re.match(r'\d+\.', lab): sec = None
            if not key:
                continue
            for i, m in cols.items():
                v = r[i] if i < len(r) else None
                if isnum(v):
                    out.setdefault(f'{name}-{m:02d}', {})[key] = round(v, 1)
    return [[k, out[k]] for k in sorted(out)]


def p_proj(sh):
    ys = years(sh)
    if not ys:
        return None
    rows = sh[ys[-1]]
    h = next((i for i, r in enumerate(rows) if sum(1 for c in r if mname(c)) >= 12), None)
    if h is None:
        return None
    yrow, cur, cols = rows[h - 1], None, {}
    for i, c in enumerate(rows[h]):
        if yr(yrow[i] if i < len(yrow) else None):
            cur = yr(yrow[i])
        if mname(c) and cur and i >= 4:
            cols[i] = f'{cur}-{mname(c):02d}'
    blk, last, made = None, {}, {}
    for r in rows[h + 1:]:
        if isinstance(r[1], str) and r[1].strip() in ('ANAPARA', 'FAİZ'):
            blk = 'principal' if r[1].strip() == 'ANAPARA' else 'interest'
        if blk and mname(r[3] if len(r) > 3 else None) and any(isnum(r[i]) for i in cols if i < len(r)):
            last[blk] = r; made[blk] = mname(r[3])
    if not last:
        return None
    keys = [cols[i] for i in sorted(cols)]
    get = lambda r: [round(r[i], 1) if i < len(r) and isnum(r[i]) else None for i in sorted(cols)]
    return {'made': f'{ys[-1]}-{made.get("principal", 1):02d}', 'months': keys, 'principal': get(last.get('principal', [])), 'interest': get(last.get('interest', []))}


def p_ebonds(sh):
    rows = next(iter(sh.values()), [])
    agg = {}
    for r in rows:
        r = (list(r) + [None] * 10)[:10]
        isin = str(r[9] or '').strip()
        if not re.fullmatch(r'[A-Z]{2}[A-Z0-9]{9}\d', isin) or not isnum(r[5]):
            continue
        a = agg.setdefault(isin, {'isin': isin, 'first': r[1], 'mat': r[2], 'ccy': r[4], 'amt': 0, 'usd': 0, 'cpn': r[7], 'taps': 0})
        a['amt'] += r[5]; a['usd'] += r[6] if isnum(r[6]) else 0; a['taps'] += 1
        a['first'] = min(a['first'] or r[1], r[1] or a['first'])
    return sorted(agg.values(), key=lambda a: a['mat'] or '')


def p_issues(sh, kind):
    out = []
    for name in years(sh, 2022):
        for r in sh[name]:
            r = (list(r) + [None] * 10)[:10]
            if not re.fullmatch(r'TR[A-Z0-9]{10}', str(r[0] or '').strip()):
                continue
            out.append({'isin': r[0], 'kind': kind, 'type': r[1], 'date': r[2], 'value': r[3], 'mat': r[4], 'days': r[5], 'rate': r[7], 'amt': r[8]})
    return sorted(out, key=lambda x: str(x['date']))


def p_ccy(sh):
    out = []
    for name in years(sh, 2018):
        rows = sh[name]
        g = next((i for i, r in enumerate(rows) if any(str(c or '').strip() == 'TL STOK' for c in r)), None)
        if g is None:
            continue
        grp, sub, idx, cur = rows[g], rows[g + 1], {}, None
        for i, c in enumerate(sub):
            if i < len(grp) and grp[i]:
                cur = str(grp[i]).strip()
            if str(c or '').strip() == 'TOPLAM' and cur:
                idx.setdefault(cur, i)
        for r in rows[g + 2:]:
            if str(r[1] or '').startswith('('):
                break
            m = mname(r[1])
            if m and any(isnum(r[i]) for i in idx.values() if i < len(r)):
                out.append([f'{name}-{m:02d}'] + [round(r[idx[k]] / 1e3, 1) if k in idx and isnum(r[idx[k]]) else None for k in ('İÇ BORÇ STOKU', 'DIŞ BORÇ STOKU', 'TL STOK', 'DÖVİZ STOK', 'TOPLAM STOK')])
    return {'cols': ['domestic', 'external', 'TL', 'FX', 'total'], 'units': 'TRY bn', 'rows': out}


def p_costmat(sh):
    rows = next(iter(sh.values()), [])
    out, y = [], None
    for r in rows:
        r = (list(r) + [None] * 9)[:9]
        if yr(r[1]):
            y = yr(r[1])
        m = mname(r[2])
        if y and m:
            out.append([f'{y}-{m:02d}'] + [x if isnum(x) else None for x in r[3:9]])
    return out


def structure(xl):
    S = {k: v.get('sheets', {}) for k, v in xl.items()}
    out = {}
    for k, src, f in (('rollover', 'rollover', p_rollover), ('cash', 'nakit', p_nakit), ('ccy', 'ccy', p_ccy), ('ebonds', 'ebond_list', p_ebonds)):
        try:
            if S.get(src):
                out[k] = f(S[src])
        except Exception as e:  # noqa: BLE001
            log('structure', k, e)
    for k, src in (('dproj', 'dproj_m'), ('xproj', 'xproj_m')):
        try:
            if S.get(src):
                out[k] = p_proj(S[src])
        except Exception as e:  # noqa: BLE001
            log('structure', k, e)
    iss = []
    for src, kind in (('fx_dibs', 'FX bond'), ('fx_kira', 'FX lease certificate'), ('gold', 'Gold bond'), ('gold_kira', 'Gold lease certificate')):
        try:
            if S.get(src):
                iss += p_issues(S[src], kind)
        except Exception as e:  # noqa: BLE001
            log('structure', src, e)
    out['fx_issues'] = sorted(iss, key=lambda x: str(x['date']))
    for k in ('cost', 'avgmat'):
        try:
            if S.get(k):
                out[k] = p_costmat(S[k])[-60:]
        except Exception as e:  # noqa: BLE001
            log('structure', k, e)
    return out



def main():
    old = {}
    try:
        old = json.loads(OUT.read_text(encoding='utf-8'))
    except Exception:  # noqa: BLE001
        pass
    raw = {'asof': NOW}
    out = {'asof': NOW, 'source': 'Ministry of Treasury and Finance (hmb.gov.tr): auction press releases, borrowing strategy, statistics', 'auctions': old.get('auctions', []), 'notices': [], 'strategy': old.get('strategy'), 'stats': old.get('stats', {})}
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
    st = structure(raw['xls'])
    if st:
        out['stats'] = {**out.get('stats', {}), **{k: v for k, v in st.items() if v}}
        out['stats_links'] = {k: v['url'] for k, v in raw['xls'].items()}
    # keep only sheet heads in the raw file: enough to notice a layout change without committing ~1 MB a run
    raw['xls'] = {k: {'title': v['title'], 'url': v['url'], 'heads': {n: rows[:8] for n, rows in list(v['sheets'].items())[-2:]}} for k, v in raw['xls'].items()}
    if out['auctions'] or out['strategy']:
        OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    RAW.write_text(json.dumps(raw, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    log('auctions', len(out['auctions']), 'notices', len(out['notices']), 'stats', {k: (len(v) if hasattr(v, '__len__') else 1) for k, v in out['stats'].items()})
    return 0


if __name__ == '__main__':
    sys.exit(main())
