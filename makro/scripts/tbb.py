"""TBB (Banks Association of Türkiye) data query system → tbb/ (runs on GitHub's runners).

  m/<fam>/b<code>.json   one bank's financial statements (main statements, every quarter of that format)
  m/<fam>/g<no>.json     one bank group's statements, including footnotes, equity changes and profit distribution
       fam: s18/k18 = TFRS 9 solo / consolidated (3/2018 →), s02/k02 = solo / consolidated (12/2002–12/2017),
            q88 = quarterly account summary (1988–9/2001), e01 = inflation-adjusted balance sheet (12/2001–9/2002)
  b/p<uk>.json           regional statistics: one parameter (deposits by type, branches, staff, ATMs …), every province
                         and region, yearly 1988 →
  r/<uk>.json            Risk Merkezi monthly reports (unpaid loans, cheques, protested bills, loans by sector …)
  meta/*.json            banks, bank groups and group membership by period; index.json lists every file
Amounts are converted to million TL. Resumable: periods already stored are skipped, the latest two are re-read."""
import gzip, json, os, re, ssl, sys, time, subprocess, threading, pathlib, urllib.request, datetime as dt
import concurrent.futures as cf
sys.path.insert(0, os.path.dirname(__file__))
import bddk as BD   # reuse the Store (one file per table, one line per period) and the name normaliser
ROOT = pathlib.Path('tbb'); ROOT.mkdir(exist_ok=True); BD.ROOT = ROOT
H = 'verisistemi.tbb.org.tr'; ORIG = f'https://{H}'; API = ORIG + '/api/router'
BUDGET = float(os.environ.get('TBB_BUDGET', '2400')); T0 = time.time(); WORKERS = int(os.environ.get('TBB_WORKERS', '4'))
LOCK = threading.RLock(); LOG = []; STATS = {'req': 0, 'err': 0}
def left(): return BUDGET - (time.time() - T0)
def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True)
    with LOCK: LOG.append(s)
def chain_ctx(host):
    """The server sends only its own certificate; add the intermediate named in the AIA extension."""
    ctx = ssl.create_default_context()
    pem0 = subprocess.run(f'echo | openssl s_client -connect {host}:443 -servername {host} 2>/dev/null | openssl x509', shell=True, capture_output=True, text=True).stdout
    txt = subprocess.run(['openssl', 'x509', '-noout', '-text'], input=pem0, capture_output=True, text=True).stdout
    for uri in re.findall(r'CA Issuers - URI:(\S+)', txt):
        der = urllib.request.urlopen(uri, timeout=30).read()
        ctx.load_verify_locations(cadata=subprocess.run(['openssl', 'x509', '-inform', 'DER', '-outform', 'PEM'], input=der, capture_output=True).stdout.decode())
    return ctx
CTX = None
HDR = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120', 'Content-Type': 'application/json', 'Accept': 'application/json', 'token': 'asd', 'role': '1', 'LANG': 'tr', 'X-Requested-With': 'XMLHttpRequest', 'Origin': ORIG, 'Referer': ORIG + '/'}
def api(body, tries=3):
    global CTX
    if CTX is None: CTX = chain_ctx(H)
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(API, data=json.dumps(body).encode(), headers=HDR, method='POST'), context=CTX, timeout=300) as r:
                STATS['req'] += 1; return json.loads(r.read())
        except Exception as e:
            STATS['err'] += 1; err = e; time.sleep(3 + 6 * k)
    log('api failed', body.get('route'), str(err)[:160]); return None
def wjson(p, obj):
    p = ROOT / p; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
mil = lambda v: None if v is None else v / 1e6

# ------------------------------------------------------------------ financial statements
FAM = {102080: 's18', 352080: 'k18', 2080: 's02', 42080: 'k02', 2004: 'q88', 30000: 'e01'}
SKIP_BANK = ('DİPNOT', 'ÖZKAYNAK DEĞİŞİM', 'KAR DAĞITIM')   # banks: main statements only
def fam_of(y, m, root):
    ym = (y, m)
    if root in (102080, 352080): return ym >= (2018, 3)
    if root in (2080, 42080): return (2002, 12) <= ym <= (2017, 12)
    if root == 30000: return (2001, 12) <= ym <= (2002, 9)
    if root == 2004: return ym <= (2001, 9)
def build_items(P, root):
    """Items of one statement family in display order, with unique readable names and depth; split main / extra."""
    kids = {}
    for p in P:
        if p.get('ROOT_KEY') == root: kids.setdefault(p['UST_UK'], []).append(p)
    out = []
    def rec(u, d, top):
        for c in sorted(kids.get(u, []), key=lambda x: (x['SORT_KEY'] or '', x['UNIQUE_KEY'])):
            t = top or c['TR_ADI']
            out.append({'uk': c['UNIQUE_KEY'], 'raw': c['TR_ADI'], 'd': d, 'sec': t, 'par': u, 'unit': c.get('BIRIM')})
            rec(c['UNIQUE_KEY'], d + 1, t)
    rec(root, 0, None)
    by = {o['uk']: o for o in out}
    names = {o['uk']: BD.norm(re.sub(r'\s*\(\d+\)\s*$', '', o['raw']).strip()) for o in out}
    keys = dict(names)
    for _ in range(4):
        cnt = {}
        for k in keys.values(): cnt[k] = cnt.get(k, 0) + 1
        dup = [u for u, k in keys.items() if cnt[k] > 1]
        if not dup: break
        for u in dup:
            p = by[u]['par']; pn = names.get(p)
            if pn and not keys[u].startswith(pn + ' › '): keys[u] = pn + ' › ' + keys[u]
            elif p in by: by[u]['par'] = by[p]['par']
    seen = {}
    for u in [o['uk'] for o in out]:
        k = keys[u]
        if k in seen: seen[k] += 1; keys[u] = f'{k} #{seen[k]}'
        else: seen[k] = 1
    for o in out: o['n'] = keys[o['uk']]
    main = [o for o in out if not any(s in (o['sec'] or '') for s in SKIP_BANK)]
    return out, main
def put_values(path, title, group, items, period, rows, key):
    """rows: degerler records for one bank / group and one period."""
    by = {r['UNIQUE_KEY']: r for r in rows}
    lst = [(o['n'], {'d': o['d'], 'uk': o['uk']}, [mil(by[o['uk']].get('TP_DEGER')), mil(by[o['uk']].get('YP_DEGER')), mil(by[o['uk']].get('TOPLAM'))]) for o in items if o['uk'] in by]
    if not lst: return 0
    st = BD.Store.of(path, title=title, group=group, unit='Milyon TL', cols=['TP', 'YP', 'TOPLAM'], cur='TL')
    with LOCK:   # qualify is not needed: names are unique already; keep the store's own normaliser away from them
        row = dict(st.rows.get(period) or {})   # several requests fill one period: merge
        row.update({n: [BD.rnd(v) for v in vals] for n, _, vals in lst})
        pos = {o['uk']: i for i, o in enumerate(items)}   # statement order, whichever request brought the line
        for n, info, _ in lst:
            it = dict(info); it['n'] = n; it['_o'] = pos[info['uk']]
            prev = st.items.get(n)
            if prev is None or period >= prev.get('_d', ''): it['_d'] = period; st.items[n] = it
        if st.rows.get(period) != row: st.rows[period] = row; st.dirty = True
    return len(lst)
STATE_P = ROOT / 'state.json'
STATE = json.loads(STATE_P.read_text()) if STATE_P.exists() else {}
if STATE.get('v', 1) < 2:   # v1 kept only the last request of each period in the group files: refetch them
    STATE['fin_done'] = {k: v for k, v in STATE.get('fin_done', {}).items() if not k.startswith(('s18:', 's02:'))}; STATE['v'] = 2
if STATE.get('v') < 3:   # v2 divided the regional counts (staff, ATMs, POS, accounts) by a million: refetch them
    STATE['blg_done'] = []; STATE['v'] = 3
def fin_job(per, root, items_main, items_all, banks, groups, gnames, bnames, recent):
    y, m = per['YIL'], per['AY']; label = f'{y}-{m:02d}'; fam = FAM[root]
    done = STATE.setdefault('fin_done', {})
    if done.get(f'{fam}:{label}') and not recent: return
    if left() < 120: return
    title = {'s18': 'Solo, TFRS 9 (3/2018 →)', 'k18': 'Konsolide, TFRS 9 (3/2018 →)', 's02': 'Solo (12/2002–12/2017)', 'k02': 'Konsolide (12/2002–12/2017)', 'q88': 'Üç aylık hesap özeti (1988–9/2001)', 'e01': 'Enflasyona göre bilanço (12/2001–9/2002)'}[fam]
    nb = ng = 0
    mk = [o['uk'] for o in items_main]
    for i in range(0, len(mk), 450):
        rows = api({'route': 'degerler', 'donemler': [per['KEY']], 'maliTablolar': mk[i:i + 450], 'bankalar': banks, 'bankaGruplari': []}) or []
        by = {}
        for r in rows:
            if not r.get('BANKA_GRUP'): by.setdefault(r['BANKA_KODU'], []).append(r)
        for b, rs in by.items(): nb += put_values(f'm/{fam}/b{b}.json', title, bnames.get(str(b), str(b)), items_main, label, rs, b) > 0
    ak = [o['uk'] for o in (items_all if fam in ('s18', 's02') else items_main)]
    for i in range(0, len(ak), 900):
        if left() < 60: return
        rows = api({'route': 'degerler', 'donemler': [per['KEY']], 'maliTablolar': ak[i:i + 900], 'bankalar': [], 'bankaGruplari': groups}) or []
        by = {}
        for r in rows:
            if r.get('BANKA_GRUP'): by.setdefault(r['BANKA_KODU'], []).append(r)
        for g, rs in by.items(): ng += put_values(f'm/{fam}/g{g}.json', title, gnames.get(g, str(g)), items_all, label, rs, g) > 0
    with LOCK: done[f'{fam}:{label}'] = [nb, ng]
    log(f'fin {fam} {label}: {nb} bank rows, {ng} group rows')

# ------------------------------------------------------------------ regional statistics
def regional_job(year, regions, params, pinfo):
    done = STATE.setdefault('blg_done', [])
    if year in done and year < dt.date.today().year - 1: return
    if left() < 90: return
    rows = api({'route': 'blgDegerler', 'paramYillar': [year], 'paramBolgeler': [r['KEY'] for r in regions], 'paramParametreler': params}) or []
    rname = {r['KEY']: r['TR_ADI'] for r in regions}
    by = {}
    for r in rows: by.setdefault(r['PARAMETRE_UK'], []).append(r)
    for puk, rs in by.items():
        pi = pinfo[puk]; money = pi['BIRIM'] == 'M' and not re.search(r'sayisi|adedi|adet', fold(pi['PARAMETRE']))   # counts come flagged as money too
        f = lambda v: (mil(v) if money else v)
        order = {r['KEY']: i for i, r in enumerate(regions)}
        rs.sort(key=lambda r: order.get(r['IL_BOLGE_KEY'], 999))
        items = [(rname.get(r['IL_BOLGE_KEY'], str(r['IL_BOLGE_KEY'])), {'f': 'b' if regions[order.get(r['IL_BOLGE_KEY'], 0)].get('ISBOLGE') else ''}, [f(r.get('TP_DEGER')), f(r.get('YP_DEGER')), f(r.get('TOPLAM'))]) for r in rs]
        BD.Store.of(f'b/p{puk}.json', title=pi['PARAMETRE'], group=pi.get('PARAMETRE_EN', ''), unit='Milyon TL' if money else 'Adet', cols=['TP', 'YP', 'TOPLAM'], cur='TL').put(f'{year}-12', items)
    with LOCK:
        if rows and year not in done: done.append(year)
    log(f'regional {year}: {len(rows)} values')

# ------------------------------------------------------------------ Risk Merkezi
def rm_job(rep, cats, terms):
    if left() < 90: return
    rows = api({'route': 'kkbDegerler', 'paramKategoriler': [c['UK_KATEGORI'] for c in cats], 'paramYillar': terms, 'paramRaporAdlari': [rep['UK_RAPOR']]}) or []
    if not rows: log('risk merkezi: nothing for', rep['RAPOR_ADI']); return
    nm = lambda c: ' › '.join(x.strip() for x in (c.get('KATEGORI'), c.get('ALT_KATEGORI_1'), c.get('ALT_KATEGORI_2')) if x and x.strip() not in ('-', '')) or 'Toplam'
    order = {c['UK_KATEGORI']: i for i, c in enumerate(cats)}
    by = {}
    for r in rows: by.setdefault(r['DONEM'], []).append(r)
    st = BD.Store.of(f'r/{rep["UK_RAPOR"]}.json', title=rep['RAPOR_ADI'], group=rep.get('RAPOR_ADI_EN', ''), unit='', cols=['Kişi', 'Adet', 'Tutar (milyon TL)'], cur='TL')
    for d, rs in by.items():
        rs.sort(key=lambda r: order.get(r['UK_KATEGORI'], 999))
        st.put(d, [(nm(r), {'en': ' › '.join(x for x in (r.get('KATEGORI_EN'), r.get('ALT_KATEGORI_1_EN'), r.get('ALT_KATEGORI_2_EN')) if x and x.strip() not in ('-', ''))}, [r.get('TEKIL_KISI_SAYISI'), r.get('ADET'), mil(r.get('TUTAR'))]) for r in rs])
    log(f'risk merkezi {rep["RAPOR_ADI"][:60]}: {len(rows)} values, {len(by)} months')

# ------------------------------------------------------------------ key items for rankings (all banks in one small file)
KEYS = [  # (key, label, regexps on folded item names; several = summed; family-specific alternatives in order)
    ('ast', 'Total assets', [r'^xi\. varliklar toplami$', r'^1\. aktif$', r'^1\. a k t i f$', r'^aktif toplami$', r'^toplam aktif']),
    ('loan', 'Loans', [r'^2\.1\. krediler$', r'^krediler ve alacaklar', r'^krediler$', r'+^(ihtisas disi krediler|ihtisas kredileri|takipteki alacaklar)$']),
    ('dep', 'Deposits', [r'^i\. mevduat$', r'^mevduat$', r'^mevduat \(', r'^[iv]+\. ?mevduat$']),
    ('eq', 'Equity', [r'^xvi\. ozkaynaklar$', r'^ozkaynaklar$', r'^[iv]+\. ?ozkaynaklar$', r'^ozkaynak toplami$']),
    ('np', 'Net profit, year to date', [r'^xxv\. donem net kari/zarari', r'^donem net kar', r'^net donem kari', r'^[iv]+\. ?donem net kar', r'^kar$']),
    ('nii', 'Net interest income, year to date', [r'^iii\. net faiz geliri/gideri', r'^net faiz geliri', r'^[iv]+\. ?net faiz geliri']),
    ('fee', 'Net fees and commissions, year to date', [r'^iv\. net ucret ve komisyon', r'^net ucret (ve )?komisyon', r'^alinan ucret ve komisyonlar$']),
    ('ii', 'Interest income, year to date', [r'^i\. faiz gelirleri$', r'^faiz gelirleri$']),
    ('ie', 'Interest expense, year to date', [r'^ii\. faiz giderleri', r'^faiz giderleri']),
    ('gop', 'Gross operating profit, year to date', [r'^viii\. faaliyet brut kari', r'^faaliyet brut kari', r'^faaliyet gelirleri/giderleri toplami', r'^faaliyet gelirleri toplami']),
    ('ecl', 'Provisions for losses, year to date', [r'^ix\. beklenen zarar karsiliklari giderleri', r'^ix\. kredi karsiliklari', r'^kredi ve diger alacaklar deger dusus karsiligi', r'+^(takipteki alacaklar provizyonu|diger provizyonlar)$']),
    ('pers', 'Staff costs, year to date', [r'^xi\. personel giderleri', r'^personel giderleri']),
    ('opx', 'Other operating expenses, year to date', [r'^xii\. diger faaliyet giderleri', r'^diger faaliyet giderleri']),
    ('pre', 'Profit before tax, year to date', [r'^xvii\. surdurulen faaliyetler vergi oncesi', r'^vergi oncesi k', r'^surdurulen faaliyetler vergi oncesi']),
    ('sec', 'Securities', [r'^1\.2 gercege uygun deger farki kar zarara yansitilan fv$', r'^1\.3 gercege uygun deger farki diger kapsamli gelire yansitilan fv$', r'^2\.4 itfa edilmis maliyeti ile olculen diger finansal varliklar$']),
    ('borr', 'Borrowing from banks', [r'^ii\. alinan krediler$', r'^alinan krediler', r'+^(merkez bankasi kredileri|alinan diger krediler)$']),
    ('iss', 'Securities issued', [r'^iv\. ihrac edilen menkul kiymetler', r'^ihrac edilen menkul', r'^cikarilan menkul kiymetler']),
    ('gar', 'Guarantees and sureties', [r'^i\. garanti ve kefaletler$', r'^garanti ve kefaletler$']),
    ('der', 'Derivatives (notional)', [r'^iii\. turev finansal araclar$', r'^turev finansal araclar$', r'^doviz ve faiz haddi ile ilgili islemler$']),
]
FOLD = str.maketrans('çğıöşüâîİIÇĞÖŞÜÂ', 'cgiosuaiiicgosua')
def fold(s): return s.translate(FOLD).lower()
def keys():
    """m/key.json: the KEYS for every bank and group and every period, per statement family, plus TL/FX split for assets, loans, deposits."""
    out = {'keys': [[k, l] for k, l, _ in KEYS], 'fam': {}}
    for fam in ('s18', 'k18', 's02', 'k02', 'q88', 'e01'):
        d = ROOT / 'm' / fam
        if not d.exists(): continue
        F = {'periods': set(), 'ids': {}, 'names': {}, 'src': {}}
        for p in sorted(d.glob('*.json.gz')):
            j = json.loads(gzip.decompress(p.read_bytes())); names = [fold(it['n']) for it in j['items']]
            idx = {}
            for k, _, res in KEYS:
                if k == 'sec':
                    hit = [i for i, n in enumerate(names) if any(re.search(r, n) for r in res)]
                else:
                    hit = []
                    for r in res:   # '+' sums every match
                        hit = [i for i, n in enumerate(names) if re.search(r.lstrip('+'), n)]
                        if not r.startswith('+'): hit = hit[:1]
                        if hit: break
                if hit: idx[k] = hit
            rows = {}
            for per, vals in j['rows'].items():
                F['periods'].add(per)
                def tot(ii, c=2):
                    v = [vals[i][c] if vals[i] and vals[i][c] is not None else None for i in ii]
                    v = [x for x in v if x is not None]
                    return round(sum(v), 2) if v else None
                r = [tot(idx[k]) if k in idx else None for k, _, _ in KEYS]
                r += [tot(idx[k], 1) if k in idx else None for k in ('ast', 'loan', 'dep')]
                rows[per] = r
            id_ = p.name.split('.')[0]; F['ids'][id_] = rows; F['names'][id_] = j.get('group')
            F['src'][id_] = {k: [j['items'][i]['n'] for i in ii] for k, ii in idx.items()} if id_ in ('g5', 'b3') else None
        F['periods'] = sorted(F['periods']); F['src'] = {k: v for k, v in F['src'].items() if v}
        out['fam'][fam] = F
    out['cols'] = [k for k, _, _ in KEYS] + ['astYP', 'loanYP', 'depYP']
    wjson('m/key.json', out)

def save_all():
    n = 0
    for s in list(BD.Store.ALL.values()):
        try: n += s.save()
        except Exception as e: log('save failed', s.path, e)
    with LOCK: STATE_P.write_text(json.dumps(STATE, ensure_ascii=False, sort_keys=True))
    return n
def index():
    files = []
    for p in sorted(ROOT.glob('[mbr]/**/*.json.gz')):
        if p.name == 'key.json': continue
        try:
            with gzip.open(p, 'rt', encoding='utf-8') as f: head = f.readline().rstrip(',\n') + '}'; items = f.readline()
            meta = json.loads(head)
            files.append({'p': str(p.relative_to(ROOT))[:-3], **{k: meta.get(k) for k in ('title', 'group', 'unit', 'cols', 'first', 'last', 'n')}, 'items': items.count('"n":')})
        except Exception as e: log('index skip', p, e)
    wjson('index.json', {'asof': dt.datetime.utcnow().strftime('%Y-%m-%dT%H:%MZ'), 'files': files})

def main():
    only = set(filter(None, os.environ.get('TBB_ONLY', '').split(',')))
    want = lambda k: not only or k in only
    jobs = []
    # --- meta
    don = api({'route': 'donemler'}) or []
    don = sorted([d for d in don if d.get('AY')], key=lambda d: (d['YIL'], d['AY']), reverse=True)
    P = api({'route': 'maliTablolarAll'}) or []
    groups_all = api({'route': 'bankaGruplari', 'donemler': [don[0]['KEY']], 'maliTablolar': [16018]}) or []
    gnames = {g['GRUP_NO']: g['TR_ADI'].strip() for g in groups_all}
    wjson('meta/groups.json', [{'no': g['GRUP_NO'], 'n': g['TR_ADI'].strip(), 'en': g.get('ENG_ADI'), 'up': g.get('UST_GRUP_NO'), 'active': g.get('AKTIF')} for g in groups_all])
    mem = api({'route': 'bankaGrupDonemlerAll'}) or {}
    pkey = {d['KEY']: f"{d['YIL']}-{d['AY']:02d}" for d in don}
    m2 = {}
    for v in mem.values():
        p = pkey.get(v['DONEM_KEY'])
        if p: m2.setdefault(str(v['GRUP_NO']), {}).setdefault(p, []).append(v['BANKA_KODU'])
    wjson('meta/membership.json', m2)
    bnames = STATE.setdefault('banks', {})
    roots = {}
    for root in FAM:
        allit, mainit = build_items(P, root)
        roots[root] = (allit, mainit)
        wjson(f'meta/items_{FAM[root]}.json', [{'uk': o['uk'], 'n': o['n'], 'd': o['d'], 'sec': (o['sec'] or '').strip(), 'main': o in mainit} for o in allit])
    log(f'{len(don)} periods, {len(P)} items, groups {sorted(gnames)}')
    if want('m'):
        for k, per in enumerate(don):
            for root in FAM:
                if not fam_of(per['YIL'], per['AY'], root): continue
                allit, mainit = roots[root]
                if not mainit: continue
                recent = k < 2
                done = STATE.get('fin_done', {}).get(f"{FAM[root]}:{per['YIL']}-{per['AY']:02d}")
                if done and not recent: continue
                bl = api({'route': 'bankalar', 'donemler': [per['KEY']], 'maliTablolar': [o['uk'] for o in mainit[:60]]}) or []
                for b in bl: bnames[str(b['BANKA_KODU'])] = b.get('TR_ADI', '').strip()
                jobs.append((fin_job, (per, root, mainit, allit, [b['BANKA_KODU'] for b in bl], sorted(gnames), gnames, bnames, recent)))
    if want('b'):
        yrs = sorted([y['yil'] for y in (api({'route': 'blgYillarAll'}) or [])], reverse=True)
        regions = api({'route': 'blgBolgelerAll'}) or []
        regions.sort(key=lambda r: (r.get('ISBOLGE', False), r.get('PLAKA') or [999]))
        PR = api({'route': 'blgParametrelerAll'}) or []
        pinfo = {}
        for p in PR: pinfo.setdefault(p['PARAMETRE_UK'], p)
        wjson('meta/regions.json', [{'key': r['KEY'], 'n': r['TR_ADI'], 'plaka': r.get('PLAKA'), 'il': r.get('IL_KODU'), 'region': r.get('ISBOLGE')} for r in regions])
        jobs += [(regional_job, (y, regions, sorted(pinfo), pinfo)) for y in yrs]
    if want('r'):
        terms = sorted({t['DONEM'] for t in (api({'route': 'kkbYillarAll'}) or [])})
        reps = api({'route': 'kkbRaporAdiAll'}) or []; KK = api({'route': 'kkbKategorilerAll'}) or []
        for r in reps: jobs.append((rm_job, (r, [c for c in KK if c['RAPOR_ADI'] == r['RAPOR_ADI']], terms)))
    wjson('meta/banks.json', bnames)
    log(f'{len(jobs)} jobs, budget {BUDGET:.0f}s')
    stop = threading.Event()
    def saver():
        while not stop.wait(300): log(f'checkpoint: {save_all()} files, {STATS}')
    threading.Thread(target=saver, daemon=True).start()
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        futs = {ex.submit(f, *a): f.__name__ for f, a in jobs}
        for fu in cf.as_completed(futs):
            try: fu.result()
            except Exception as e: log('job failed', futs[fu], repr(e)[:300])
    stop.set(); n = save_all(); keys(); index()
    log(f'done: {n} files written, {STATS}, {time.time() - T0:.0f}s')
    (ROOT / 'log.txt').write_text('\n'.join(LOG[-3000:]) + '\n')
if __name__ == '__main__':
    if sys.argv[1:] == ['keys']: keys(); index()
    else: main()
