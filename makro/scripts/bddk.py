"""BDDK bulletins → bddk/ (runs on GitHub's runners; this repo's own shell cannot reach bddk.org.tr).

Datasets (each stored as one gzipped JSON file per table/group, one line per period; index.json names them without .gz):
  m/  Monthly bulletin (BultenAylik), 17 tables × 16 bank groups, 2002-12 → ; plus table 1 in USD (sector) for the FX rate
  w/  Weekly bulletin (BultenHaftalik), 9 tables × 7 bank groups, 2014 →
  d/  Daily bulletin (BultenGunluk), main balance-sheet items, TRY and USD; the site keeps every day it has seen
  f/  FinTürk, 7 tables × 7 bank groups × 81 provinces, quarterly 2007-12 →
  b/  Non-bank financial institutions (BDMK): leasing, factoring, financing companies, asset management companies
  k/  Credit-card terms (fees and rates per card), latest month
Backfill is resumable: anything already stored is skipped, so hourly runs with a time budget finish the history, then each
run only adds new periods (and re-reads the latest two, which BDDK occasionally revises)."""
import gzip, json, os, re, sys, time, threading, html as H, pathlib, http.cookiejar, urllib.request, urllib.parse, datetime as dt
import concurrent.futures as cf
from html.parser import HTMLParser

ROOT = pathlib.Path('bddk'); ROOT.mkdir(exist_ok=True)
B = 'https://www.bddk.org.tr'
BUDGET = float(os.environ.get('BDDK_BUDGET', '2400')); T0 = time.time()
WORKERS = int(os.environ.get('BDDK_WORKERS', '12'))
ONLY = set(filter(None, os.environ.get('BDDK_ONLY', '').split(',')))
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36', 'Accept-Language': 'tr-TR,tr;q=0.9'}
LOCK = threading.RLock(); LOG = []; STATS = {'req': 0, 'err': 0}
def left(): return BUDGET - (time.time() - T0)
def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True)
    with LOCK: LOG.append(s)
TRMON = {'Ocak': 1, 'Şubat': 2, 'Mart': 3, 'Nisan': 4, 'Mayıs': 5, 'Haziran': 6, 'Temmuz': 7, 'Ağustos': 8, 'Eylül': 9, 'Ekim': 10, 'Kasım': 11, 'Aralık': 12}
def slug(s):
    s = s.lower().translate(str.maketrans('çğıöşüâî', 'cgiosuai'))
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')
def norm(n):
    """Item names drift over time only in footnote stars and row-number formulas: 'TOPLAM AKTİFLER (1+...+23)-(12+13)', 'Krediler*'."""
    n = re.sub(r'\s+', ' ', n).strip()
    for _ in range(3):
        n = re.sub(r'\s*\*+\s*$', '', n)
        n = re.sub(r"\s*\((?=[^)]*\d)(?:[\d\s+\-.,…]|den|dan|'?[yı]?a|ye|'ya|'ye|ile)+\)\s*$", '', n).strip()
        n = re.sub(r'\s*-\s*$', '', n).strip()
    return n
RANK = {'b': 0, '': 1, 'i': 2, 'ii': 3}
def qualify(lst):
    """Names repeat inside some tables ('a) Gerçek Kişiler' under TL, FX and gold deposits): give every repeated
    name its parent's name ('Parent › a) Gerçek Kişiler'), going up one level at a time until the names are unique."""
    names = [n for n, _ in lst]; rk = [RANK.get(f, 1) for _, f in lst]
    par = []
    for i in range(len(lst)):
        j = i - 1
        while j >= 0 and rk[j] >= rk[i]: j -= 1
        par.append(j)
    keys = list(names); up = list(range(len(lst)))
    for _ in range(4):
        cnt = {}
        for k in keys: cnt[k] = cnt.get(k, 0) + 1
        dup = [i for i, k in enumerate(keys) if cnt[k] > 1]
        if not dup: break
        for i in dup:
            j = par[up[i]]
            if j >= 0: keys[i] = names[j] + ' › ' + keys[i]; up[i] = j
    seen = {}
    for i, k in enumerate(keys):
        if k in seen: seen[k] += 1; keys[i] = f'{k} #{seen[k]}'
        else: seen[k] = 1
    return keys
def clean(s): return re.sub(r'\s+', ' ', H.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('\xa0', ' ')).strip()
def trnum(s):
    s = H.unescape(re.sub(r'<[^>]+>', '', s)).replace('\xa0', '').replace('%', '').strip()
    if s in ('', '-', '--'): return None
    try: return float(s.replace('.', '').replace(',', '.'))
    except ValueError: return None
def rnd(v):
    if v is None: return None
    if isinstance(v, float):
        if v.is_integer() and abs(v) < 1e15: return int(v)
        a = abs(v); return round(v, 1 if a >= 1e5 else 2 if a >= 100 else 4)
    return v

class Sess:
    def __init__(self):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())); self.tok = ''
    def get(self, url, data=None, ajax=False, ref=None, tries=3, timeout=90):
        h = dict(UA)
        if ajax: h.update({'X-Requested-With': 'XMLHttpRequest', 'Accept': 'application/json, text/javascript, */*; q=0.01'})
        if data is not None: h['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'; h['Origin'] = B
        if ref: h['Referer'] = ref
        body = urllib.parse.urlencode(data, doseq=True).encode() if data is not None else None
        for k in range(tries):
            try:
                with self.op.open(urllib.request.Request(url, data=body, headers=h), timeout=timeout) as r:
                    t = r.read().decode('utf-8', 'replace'); STATS['req'] += 1
                    m = re.search(r'name="__RequestVerificationToken" type="hidden" value="([^"]+)"', t)
                    if m: self.tok = m.group(1)
                    return t
            except urllib.error.HTTPError as e:
                STATS['err'] += 1
                if e.code in (404, 500) and k >= 1: return None
            except Exception: STATS['err'] += 1
            time.sleep(2 + 4 * k)
        return None
    def js(self, url, data, ref):
        t = self.get(url, data, True, ref)
        try: return json.loads(t) if t else None
        except ValueError: return None

class Store:
    """One table: items (rows) × cols, keyed by period. File: header JSON then one line per period."""
    ALL = {}
    @classmethod
    def of(cls, path, **meta):
        with LOCK:
            if path not in cls.ALL: cls.ALL[path] = Store(path, **meta)
            s = cls.ALL[path]
            for k, v in meta.items():
                if v not in (None, '', []): s.meta[k] = v
            return s
    def __init__(self, path, **meta):
        self.path = ROOT / (path + '.gz'); self.meta = {}; self.rows = {}; self.items = {}; self.dirty = False
        if self.path.exists():
            j = json.loads(gzip.decompress(self.path.read_bytes()))
            raw = [it['n'] for it in j['items']]
            if any(re.search(r' \(\d{1,2}\)$', n) and re.sub(r' \(\d{1,2}\)$', '', n) in raw for n in raw):
                base = [re.sub(r' \(\d{1,2}\)$', '', n) if re.sub(r' \(\d{1,2}\)$', '', n) in raw else n for n in raw]
                names = qualify([(norm(n), it.get('f', '')) for n, it in zip(base, j['items'])]); self.dirty = True
            else: names = [n if ' › ' in n or ' #' in n else norm(n) for n in raw]
            for i, it in enumerate(j['items']): it['n'] = names[i]; it['_o'] = i; self.items[it['n']] = it
            for d, vals in j['rows'].items():
                self.rows[d] = {names[i]: v for i, v in enumerate(vals) if v is not None}
                for n in self.rows[d]: self.items[n]['_d'] = d
            self.meta = {k: j[k] for k in j if k not in ('items', 'rows')}
        self.meta.update({k: v for k, v in meta.items() if v not in (None, '', [])})
    def has(self, d): return d in self.rows
    def put(self, d, items):
        """items: list of (name, info dict, values list) in the bulletin's own order."""
        with LOCK:
            keys = qualify([(norm(n), (info or {}).get('f', '')) for n, info, _ in items])
            row = {}
            for i, ((n, info, vals), key) in enumerate(zip(items, keys)):
                row[key] = [rnd(v) for v in vals]
                it = dict(info); it['n'] = key; it['_o'] = i
                prev = self.items.get(key)
                if prev is None or d >= prev.get('_d', ''): it['_d'] = d; self.items[key] = it
            if self.rows.get(d) != row: self.rows[d] = row; self.dirty = True
    def save(self):
        with LOCK:
            if not self.dirty: return False
            dates = sorted(self.rows)
            last = {}
            for d in dates:
                for n in self.rows[d]: last[n] = d
            for it in self.items.values(): it.setdefault('_d', last.get(it['n'], '')); it.setdefault('_o', 0)
            order = sorted(self.items.values(), key=lambda it: (it['_d'], -it['_o']), reverse=True)
            names = [it['n'] for it in order if it['n'] in last]
            meta = dict(self.meta); meta.update({'first': dates[0], 'last': dates[-1], 'n': len(dates)})
            out = ['{' + ','.join(json.dumps(k, ensure_ascii=False) + ':' + json.dumps(v, ensure_ascii=False) for k, v in meta.items()) + ',',
                   '"items":' + json.dumps([{k: v for k, v in it.items() if not k.startswith('_')} for it in order if it['n'] in last], ensure_ascii=False, separators=(',', ':')) + ',', '"rows":{']
            for i, d in enumerate(dates):
                r = self.rows[d]
                out.append(json.dumps(d) + ':' + json.dumps([r.get(n) for n in names], separators=(',', ':')) + (',' if i < len(dates) - 1 else ''))
            out.append('}}')
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_bytes(gzip.compress(('\n'.join(out) + '\n').encode('utf-8'), 9, mtime=0)); self.dirty = False
            return True

STATE_P = ROOT / 'state.json'
STATE = json.loads(STATE_P.read_text()) if STATE_P.exists() else {}
def st(k, default):
    with LOCK: return STATE.setdefault(k, default)

def save_all():
    n = 0
    for s in list(Store.ALL.values()):
        try: n += s.save()
        except Exception as e: log('save failed', s.path, e)
    with LOCK: STATE_P.write_text(json.dumps(STATE, ensure_ascii=False, indent=0, sort_keys=True))
    return n

# ---------------------------------------------------------------- monthly bulletin
M_URL = B + '/BultenAylik/tr/Home/BasitRaporGetir'; M_REF = B + '/BultenAylik/tr/'
M_TABLES = {1: 'Bilanço', 2: 'Kâr-Zarar', 3: 'Krediler', 4: 'Tüketici Kredileri', 5: 'Sektörel Kredi Dağılımı', 6: 'KOBİ Kredileri', 7: 'Sendikasyon ve Seküritizasyon Kredileri',
            8: 'Menkul Kıymetler', 9: 'Mevduat (Türler)', 10: 'Mevduat (Vade)', 11: 'Likidite Durumu', 12: 'Sermaye Yeterliliği', 13: 'Yabancı Para Pozisyonu', 14: 'Bilanço Dışı İşlemler',
            15: 'Rasyolar', 16: 'Diğer Bilgiler', 17: 'Yurt Dışı Şube Rasyoları'}
GROUPS = [str(x) for x in range(10001, 10017)]
def months():
    t = dt.date.today(); out = []
    y, m = t.year, t.month
    while (y, m) >= (2002, 12):
        out.append(f'{y}-{m:02d}'); m -= 1
        if m == 0: y, m = y - 1, 12
    return out
def m_parse(j, tab, ym, cur='TL', only=None):
    if not j or not j.get('success'): return 0
    J = j['Json']; cols = [c for c in J['colNames'][4:]]
    unit = re.search(r'\(([^)]*TL|[^)]*USD)\)', J.get('caption', '') or ''); unit = unit.group(1) if unit else ''
    by = {}
    for r in J['data']['rows']:
        c = r['cell']; by.setdefault(c[0], []).append((clean(str(c[2])), {'s': c[1], 'f': (c[3] or '')[:1]}, [None if v is None else float(v) for v in c[4:]]))
    for g, items in by.items():
        key = slug(g) if only is None else only
        Store.of(f'm/t{tab:02d}{"_usd" if cur == "USD" else ""}/{key}.json', title=M_TABLES[tab], group=g, unit=unit, cols=cols, cur=cur).put(ym, items)
    with LOCK: STATE.setdefault('m_groups', {}).update({slug(g): g for g in by})
    return len(by)
def monthly_job(tab, cur='TL'):
    if left() < 120: return
    s = Sess(); na = st('m_na', [])
    ms = months(); key = 'sektor'
    store_p = f'm/t{tab:02d}{"_usd" if cur == "USD" else ""}/{key}.json'
    have = Store.of(store_p)
    latest = max(have.rows) if have.rows else ''
    got = 0
    for ym in ms:
        if left() < 90: break
        recent = latest and ym >= prev_month(latest)
        if have.has(ym) and not recent: continue
        if ym in na and not ym >= ms[3]: continue
        y, m = ym.split('-')
        data = {'tabloNo': str(tab), 'yil': int(y), 'ay': int(m), 'paraBirimi': cur, 'taraf': GROUPS if cur == 'TL' else ['10001']}
        j = s.js(M_URL, data, M_REF)
        if j and j.get('success'): got += m_parse(j, tab, ym, cur, None if cur == 'TL' else 'sektor') > 0
        elif j and not j.get('success'):
            if tab == 1 and cur == 'TL':
                with LOCK:
                    if ym not in na: na.append(ym)
        time.sleep(.2)
    log(f'monthly t{tab} {cur}: {got} months')
def prev_month(ym):
    y, m = int(ym[:4]), int(ym[5:]); m -= 1
    if m == 0: y, m = y - 1, 12
    return f'{y}-{m:02d}'

# ---------------------------------------------------------------- weekly bulletin
W_HOME = B + '/BultenHaftalik/tr/'
W_TABLES = {289: 'Krediler', 290: 'Takipteki Alacaklar', 291: 'Menkul Değerler', 292: 'Mevduat', 293: 'Diğer Bilanço Kalemleri', 294: 'Bilanço Dışı İşlemler',
            295: 'Bankalarda Saklanan Menkul Değerler - 1', 296: 'Bankalarda Saklanan Menkul Değerler - 2', 297: 'Yabancı Para Pozisyonu'}
W_PARTY = {'10001': 'Sektör', '10002': 'Mevduat', '10003': 'Kalkınma ve Yatırım', '10004': 'Katılım', '10005': 'Kamu', '10006': 'Yabancı', '10007': 'Yerli Özel'}
def w_periods(html):
    return [(int(a), b) for a, b in re.findall(r'<option value="(\d+)" class="Yil-(\d{4}) YilDonem"', html)]
def w_parse(h):
    i = h.find('id="TabloExcel2"')
    if i < 0: return None
    t = h[i:h.find('</table>', i)]
    ths = re.findall(r'<th[^>]*>(.*?)</th>', t, re.S)
    if len(ths) < 3: return None
    hd = clean(ths[1]); m = re.search(r'\(\s*(\d{1,2}) (\w+) (\d{4})', hd)
    if not m or '/' not in hd: return None
    if 'USD' in hd.upper(): return None   # the page answers in the session's currency; we always ask for TL
    party, table = [x.strip() for x in hd.split('(')[0].split('/', 1)]
    date = f'{int(m.group(3))}-{TRMON[m.group(2)]:02d}-{int(m.group(1)):02d}'
    cols = [clean(c) for c in ths[2:]]
    rows = []
    for tr in re.findall(r'<tr([^>]*)>(.*?)</tr>', t, re.S):
        td = re.findall(r'<td[^>]*>(.*?)</td>', tr[1], re.S)
        if len(td) < 3 or not clean(td[0]).isdigit(): continue
        f = 'b' if 'bold' in tr[0] else ('i' if '&nbsp;' in td[1] or 'italic' in td[1] else '')
        rows.append((clean(td[1]), {'s': int(clean(td[0])), 'f': f}, [trnum(x) for x in td[2:]]))
    return party, table, date, cols, rows
def weekly_job(party, tab):
    if left() < 120: return
    s = Sess(); per = st('w_per', {})
    h = s.get(W_HOME)
    if not h: log('weekly: home failed'); return
    periods = w_periods(h)
    store = Store.of(f'w/p{party}/t{tab}.json', title=W_TABLES[tab], group=W_PARTY[party], unit='Milyon TL', cur='TL')
    newest = [p for p, _ in periods[:2]]
    todo = [(p, y) for p, y in periods if p in newest or not store.has(per.get(str(p), '?'))]
    if not todo: return
    if party != '10001':
        h = s.get(B + '/BultenHaftalik/tr/Home/TarafSec', {'__RequestVerificationToken': s.tok, 'tarafKodu': party}, ref=W_HOME)
    h = s.get(B + '/BultenHaftalik/', {'__RequestVerificationToken': s.tok, 'tabloId': tab}, ref=W_HOME)
    got = 0
    for p, y in todo:
        if left() < 60: break
        h = s.get(B + '/BultenHaftalik/tr/Home/DonemDegistir', {'__RequestVerificationToken': s.tok, 'yil': y, 'donemId': p, 'para': 'TL'}, ref=W_HOME)
        r = w_parse(h or '')
        if not r: continue
        pty, table, date, cols, rows = r
        if not got: log(f'weekly p{party} t{tab} first page: {pty} / {table} {date} · {rows[0][0]} = {rows[0][2]}')
        if slug(pty) != slug(W_PARTY[party]) or slug(table) != slug(W_TABLES[tab]):
            log(f'weekly mismatch {party}/{tab}: got {pty}/{table}'); s = Sess(); return
        with LOCK: per[str(p)] = date
        store.meta['cols'] = cols; store.put(date, rows); got += 1
    log(f'weekly p{party} t{tab}: {got} weeks, {len(todo) - got} left')

# ---------------------------------------------------------------- daily bulletin
G_HOME = B + '/BultenGunluk/tr/'
def daily_job():
    if left() < 120: return
    s = Sess(); h = s.get(G_HOME)
    if not h: log('daily: home failed'); return
    i = h.find('id="excelExportTl"'); main = h[:i] if i > 0 else h
    items = []; seen = set()
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', main, re.S):
        m = re.findall(r"ShowModalGraph\('([^']+)','\w+','',(\d)\)", tr)
        if not m or m[0][0] in seen: continue
        seen.add(m[0][0]); tds = re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)
        name = clean(tds[0]) if tds else m[0][0]
        lvl = len(re.match(r'-*', name).group(0)); items.append((m[0][0], re.sub(r'^-+\s*', '', name), lvl, sorted({int(x[1]) for x in m})))
    out = {}
    for cur in ('TRY', 'USD'):
        for iid, name, lvl, cols in items:
            if iid in ('2.1.10', '2.1.9', '2.1.6'): continue
            for c in cols:
                j = s.js(B + '/BultenGunluk/tr/Home/KiyaslamaJsonGetir', {'__RequestVerificationToken': s.tok, 'id': iid, 'parabirimi': cur, 'form': '', 'sutun': c}, G_HOME)
                if not j or not j.get('XEkseni'): continue
                for x, y in zip(j['XEkseni'], j['YEkseni']):
                    d, mo, yy = x.split('.'); key = f'{yy}-{int(mo):02d}-{int(d):02d}'
                    out.setdefault(cur, {}).setdefault(key, {}).setdefault(iid, [None, None, None])[c - 1] = y
    for cur, byd in out.items():
        store = Store.of(f'd/daily_{cur.lower()}.json', title='Günlük Bülten', unit=f'Milyon {"TL" if cur == "TRY" else "USD"}', cols=['TP', 'YP', 'TOPLAM'], cur=cur, group='Sektör')
        for d, vals in byd.items():
            rows = [(name, {'id': iid, 'f': 'i' * min(lvl, 2)}, vals[iid]) for iid, name, lvl, _ in items if iid in vals]
            old = store.rows.get(d, {})
            store.put(d, rows) if len(rows) >= len(old) else None
    log(f'daily: {len(items)} items, dates {sorted(out.get("TRY", {}))[-7:]}')

# ---------------------------------------------------------------- FinTürk
F_HOME = B + '/BultenFinturk/tr/'
F_TABLES = {1: 'Krediler', 2: 'Mevduat', 3: 'Bireysel Bankacılık', 4: 'Seçilmiş Sektörel Krediler', 5: 'Oranlar', 6: 'Şubeler ve Nüfusa Göre Dağılım', 7: 'Altın Kredileri ve Mevduatı'}
F_PARTY = {'10001': 'Sektör', '10002': 'Mevduat', '10003': 'Kalkınma ve Yatırım', '10004': 'Katılım', '10005': 'Yabancı', '10006': 'Kamu', '10007': 'Yerli Özel'}
def finturk_job(tab):
    if left() < 120: return
    s = Sess(); h = s.get(F_HOME)
    if not h: return
    dons = re.findall(r'<option value="(\d{4}-\d{1,2})"', h); na = st('f_na', {})
    got = 0
    for k, don in enumerate(dons):
        if left() < 60: break
        key = f'{int(don[:4])}-{int(don[5:]):02d}'
        st0 = Store.of(f'f/t{tab}/sektor.json')
        if st0.has(key) and k >= 1: continue
        if na.get(f'{tab}:{key}', 0) >= 2: continue
        d = {'tabloNo': str(tab), 'donem': don, 'sehirList[0]': 'HEPSİ'}
        for i, p in enumerate(F_PARTY): d[f'tarafList[{i}]'] = p
        j = s.js(F_HOME + 'Home/VeriGetir', d, F_HOME)
        if not j or not j.get('success'):
            with LOCK: na[f'{tab}:{key}'] = na.get(f'{tab}:{key}', 0) + 1
            continue
        J = j['Json']; cols = J['colNames'][5:]; by = {}
        rows = J['data']['rows'] if isinstance(J['data'], dict) else json.loads(J['data'])['rows']
        for r in rows:
            c = r['cell']; by.setdefault(str(c[0]), []).append((clean(str(c[3])), {}, [None if v is None else float(v) for v in c[5:]]))
        for p, items in by.items():
            Store.of(f'f/t{tab}/{slug(F_PARTY.get(p, p))}.json', title=F_TABLES[tab], group=F_PARTY.get(p, p), cols=cols, unit='Bin TL' if tab not in (5, 6) else '').put(key, items)
        got += 1; time.sleep(.2)
    log(f'finturk t{tab}: {got} quarters')

# ---------------------------------------------------------------- BDMK (non-bank financial institutions)
BDMK = {'fk': ('', 'FinansalKiralama', 'Finansal Kiralama'), 'fa': ('Faktoring', 'Faktoring', 'Faktoring'), 'fs': ('FinansmanSirketleri', 'FinansmanSirketleri', 'Finansman Şirketleri'), 'vys': ('VYS', 'VYS', 'Varlık Yönetim Şirketleri')}
class TP(HTMLParser):
    def __init__(self): super().__init__(); self.rows = []; self.cur = None; self.cell = None; self.depth = 0; self.on = False
    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == 'table' and a.get('id') == 'TabloBasitGosterim': self.on = True
        if not self.on: return
        if tag == 'tr': self.cur = []
        elif tag in ('td', 'th') and self.cur is not None: self.cell = {'t': '', 'th': tag == 'th', 'b': 'bold' in (a.get('style') or ''), 'cs': int(a.get('colspan', 1) or 1)}
        elif tag in ('b', 'strong') and self.cell is not None: self.cell['b'] = True
    def handle_endtag(self, tag):
        if not self.on: return
        if tag in ('td', 'th') and self.cell is not None: self.cur.append(self.cell); self.cell = None
        elif tag == 'tr' and self.cur is not None: self.rows.append(self.cur); self.cur = None
        elif tag == 'table': self.on = False
    def handle_data(self, d):
        if self.cell is not None: self.cell['t'] += d
def b_parse(h):
    p = TP(); p.feed(h)
    per = re.search(r'Dönem:\s*(\d{4})/(\d{1,2})', H.unescape(h))
    if not per or not p.rows: return None
    cols = []; items = []; unit = ''
    for r in p.rows:
        txt = [re.sub(r'\s+', ' ', c['t'].replace('\xa0', ' ')).strip() for c in r]
        if all(c['th'] for c in r):
            if len(txt) >= 3: cols = txt[2:]
            u = re.search(r'Birim:\s*(.+)$', ' '.join(txt[:2]))
            if u: unit = u.group(1).strip()
            continue
        if len(txt) >= 3 and txt[0].isdigit():
            raw = r[1]['t'].strip(' \r\n\t')
            f = 'b' if r[1]['b'] else ('i' if raw.startswith('\xa0') else '')
            items.append((txt[1], {'s': int(txt[0]), 'f': f}, [trnum(x) for x in txt[2:]]))
    if not cols and items: cols = [f'c{i + 1}' for i in range(len(items[0][2]))]
    return f'{int(per.group(1))}-{int(per.group(2)):02d}', unit, cols, items
def bdmk_job(sec, tab, tname, y0):
    if left() < 120: return
    path, form, title = BDMK[sec]
    s = Sess(); page = B + '/BultenAylikBdmk/tr/' + ('Gosterim/' + path if path else '')
    if not s.get(page): return
    alias = st('b_alias', {}); store = Store.of(f'b/{sec}/t{tab}.json', title=tname, group=title, cur='TL')
    latest = max(store.rows) if store.rows else ''
    got = 0
    for ym in months():
        if ym < f'{y0}-01' or left() < 60: break
        k = f'{sec}:{tab}:{ym}'
        if store.has(ym) and not (latest and ym >= prev_month(latest)): continue
        if alias.get(k) and alias[k] != ym and ym < months()[4]: continue
        y, m = ym.split('-')
        h = s.get(B + f'/BultenAylikBdmk/tr/Gosterim/{form}BasitRaporGetir', {'__RequestVerificationToken': s.tok, 'tabloNo': str(tab), 'yil': y, 'ay': str(int(m)), 'paraBirimi': 'TL'}, ref=page)
        r = b_parse(h or '')
        if not r: continue
        per, unit, cols, items = r
        with LOCK: alias[k] = per if items else 'none'
        if per != ym or not items: continue
        store.meta.update({'unit': unit, 'cols': cols}); store.put(per, items); got += 1
        time.sleep(.2)
    log(f'bdmk {sec} t{tab}: {got} months')
def bdmk_tables(sec):
    path, form, title = BDMK[sec]
    s = Sess(); h = s.get(B + '/BultenAylikBdmk/tr/' + ('Gosterim/' + path if path else '')) or ''
    tabs = [(int(a), clean(b)) for a, b in re.findall(r"RaporOlusturButonunaBasildi\('(\d+)'\)[^>]*>\s*<span[^>]*>([^<]+)", h)]
    yrs = [int(x) for x in re.findall(r'<option value="(\d{4})"', h)]
    return tabs, (min(yrs) if yrs else 2008)

# ---------------------------------------------------------------- credit cards
K_HOME = B + '/BultenKrediKartiBilgileri/'
def k_parse(h):
    i = h.find('class="container content"'); t = h[i:] if i > 0 else h
    out = []; sec = ''
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S):
        tds = re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S)
        if not tds: continue
        if len(tds) >= 2 and clean(tds[0]): sec = clean(tds[0])
        body = tds[1] if len(tds) >= 2 else tds[0]
        for line in re.split(r'<br\s*/?>|</p>|</li>|</div>', body):
            line = clean(line)
            if line: out.append([sec, line])
    return out
def cards_job(bank, bname):
    if left() < 120: return
    s = Sess(); h = s.get(K_HOME)
    if not h: return
    pers = s.js(K_HOME + 'Home/BankaDegisti', {'banka': bank}, K_HOME) or []
    if not pers: return
    per = pers[0]; data = st('k_cards', {})
    have = data.get(bank)
    if have and have.get('p') == per['donemTarih'] and have.get('cards'): return
    cards = s.js(K_HOME + 'Home/DonemDegisti', {'banka': bank, 'donemKodu': per['donemKodu']}, K_HOME) or []
    res = {}
    for c in cards:
        if left() < 90: return
        nm = c['KrediKartiIsmi']
        t = s.get(K_HOME + 'Home/SonucGetir', {'__RequestVerificationToken': s.tok, 'Banka': bank, 'Donem': per['donemKodu'], 'Kart': nm}, ref=K_HOME, timeout=120)
        if t: res[nm] = k_parse(t)
    if not res: return
    p = ROOT / 'k' / f'{bank}.json'; p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps({'bank': bname, 'period': per['donemTarih'], 'cards': res}, ensure_ascii=False, separators=(',', ':')))
    with LOCK: data[bank] = {'p': per['donemTarih'], 'cards': len(res), 'name': bname}
    log(f'cards {bname}: {len(res)} cards ({per["donemTarih"]})')

# ---------------------------------------------------------------- run
def index():
    """bddk/index.json: what exists, for the site's data browser."""
    files = []
    for p in sorted(ROOT.glob('[mwdfb]/**/*.json.gz')):
        try:
            with gzip.open(p, 'rt', encoding='utf-8') as f: head = f.readline().rstrip(',\n') + '}'; items = f.readline()
            meta = json.loads(head); n_items = items.count('"n":')
            files.append({'p': str(p.relative_to(ROOT))[:-3], **{k: meta.get(k) for k in ('title', 'group', 'unit', 'cols', 'cur', 'first', 'last', 'n')}, 'items': n_items})
        except Exception as e: log('index skip', p, e)
    cards = sorted(str(p.relative_to(ROOT)) for p in ROOT.glob('k/*.json'))
    (ROOT / 'index.json').write_text(json.dumps({'asof': dt.datetime.utcnow().strftime('%Y-%m-%dT%H:%MZ'), 'files': files, 'cards': cards,
        'm_groups': STATE.get('m_groups', {}), 'w_party': W_PARTY, 'f_party': F_PARTY}, ensure_ascii=False, separators=(',', ':')))
def main():
    want = lambda k: not ONLY or k in ONLY
    jobs = []
    if want('d'): jobs.append((daily_job, ()))
    if want('m'):
        jobs += [(monthly_job, (t,)) for t in M_TABLES]; jobs.append((monthly_job, (1, 'USD')))
    if want('w'): jobs += [(weekly_job, ('10001', t)) for t in W_TABLES]
    if want('f'): jobs += [(finturk_job, (t,)) for t in F_TABLES]
    if want('b'):
        for sec in BDMK:
            tabs, y0 = bdmk_tables(sec)
            log(f'bdmk {sec}: tables {tabs} from {y0}')
            jobs += [(bdmk_job, (sec, t, n, y0)) for t, n in tabs]
    if want('k'):
        h = Sess().get(K_HOME) or ''
        sel = h[h.find('id="Banka"'):h.find('</select>', h.find('id="Banka"'))]
        jobs += [(cards_job, (b, clean(n))) for b, n in re.findall(r'<option value="(\d+)">([^<]+)', sel)]
    if want('w'): jobs += [(weekly_job, (p, t)) for p in W_PARTY if p != '10001' for t in W_TABLES]
    log(f'{len(jobs)} jobs, budget {BUDGET:.0f}s, {WORKERS} workers')
    stop = threading.Event()
    def saver():
        while not stop.wait(300): log(f'checkpoint: {save_all()} files, {STATS}')
    th = threading.Thread(target=saver, daemon=True); th.start()
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        futs = {ex.submit(f, *a): (f.__name__, a) for f, a in jobs}
        for fu in cf.as_completed(futs):
            try: fu.result()
            except Exception as e: log('job failed', futs[fu], repr(e)[:300])
    stop.set()
    n = save_all(); index()
    with LOCK: STATE['last_run'] = {'at': dt.datetime.utcnow().strftime('%Y-%m-%dT%H:%MZ'), 'secs': round(time.time() - T0), **STATS}
    STATE_P.write_text(json.dumps(STATE, ensure_ascii=False, indent=0, sort_keys=True))
    log(f'done: {n} files written, {STATS}, {time.time() - T0:.0f}s')
    (ROOT / 'log.txt').write_text('\n'.join(LOG[-3000:]) + '\n')
if __name__ == '__main__':
    main()
