"""TÜİK SDMX web service (nsiws.tuik.gov.tr), fetched on GitHub's runners and stored under tuik/.

Auth: the API key in TUIK_API_KEY is exchanged for a short-lived bearer token at TÜİK's sign-in service
(OpenID password grant, client nsi-ws-consumer), as the tuiksdmx R package does. Neither is ever printed.

Output, one file per dataflow (and per frequency when a flow mixes them), in the same shape as data45/:
  tuik/d/<ID>.json.gz  gzipped {"g": id, "t": title, "f": "AYLIK"|"ÜÇ AYLIK"|"YILLIK"|..., "c": [series key], "n": [series name],
                     "d": [dates YYYY-MM-DD], "v": [[values per date] per series], "dims": [...], "fixed": {...}}
  Quarters are dated by their last month, years by December (as the bank statements and the calculator expect).
  tuik/meta/dataflows.json  the catalogue (id, version, names, theme path, files, sizes, last fetch)
Core flows are refreshed once a day (the largest every three days); the rest of the catalogue is fetched oldest-first within the time budget.
"""
import gzip
import csv, io, json, os, re, sys, threading, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'tuik'
TOKEN_URL = 'https://giris.tuik.gov.tr/realms/web/protocol/openid-connect/token'
BASE = 'https://nsiws.tuik.gov.tr/rest/'
UA = 'Mozilla/5.0 (compatible; tl-terminal; +https://github.com/efeust96-star/tl-terminal)'
T0 = time.time(); BUDGET = float(os.environ.get('TUIK_BUDGET', '2700'))
left = lambda: BUDGET - (time.time() - T0)
MAX_OBS = 1_500_000          # skip a flow bigger than this (would be tens of MB on the site)
_tok = {'t': None, 'exp': 0}
_lock = threading.Lock()
WORKERS = int(os.environ.get('TUIK_WORKERS', '6'))
# the pages' flows first, so they are fresh even when a run runs out of time
FIRST = re.compile(r'^DF_(TUFE_SDMX_TT0[1-9]|SANAYI_URETIM|ISGUCU_AYLIK_TEMEL|EKONOMIK_GUVEN|DIS_TICARET|INSAAT|HUFE|TARIM|ALTINSIZ|ENERJISIZ|GUVEN|UH_BH)')
# refreshed every run (the site's pages use them); everything else is refreshed weekly
CORE = re.compile(r'^DF_(TUFE|HUFE|TARIM_URUNLERI_UFE_DEGISIM|SANAYI_URETIM_ENDEKS_(ANA|ALT)_C|CIRO_ENDEKS_DEGISIM_C|INSAAT|ISGUCU_(AYLIK|CEYREK|MALIYET|GIRDI)|.*_(DTH|BDE|IME|ME)$|DIS_TICARET|EKONOMIK_GUVEN|GUVEN_|UH_BH)')
SKIP = re.compile(r'_O$|REVIZYON', re.I)   # revision histories: large, not used yet


def token():
    with _lock:
        if _tok['t'] and time.time() < _tok['exp']:
            return _tok['t']
        key = os.environ.get('TUIK_API_KEY', '').strip()
        if not key:
            sys.exit('TUIK_API_KEY is not set')
        body = urllib.parse.urlencode({'grant_type': 'password', 'client_id': 'nsi-ws-consumer', 'api_key': key}).encode()
        try:
            r = urllib.request.urlopen(urllib.request.Request(TOKEN_URL, data=body, headers={'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded'}), timeout=40)
            j = json.loads(r.read())
        except urllib.error.HTTPError as e:   # never echo the response body: it may carry credentials
            raise SystemExit(f'token request refused: HTTP {e.code}')
        t = j.get('access_token')
        if not t:
            sys.exit('no access_token in the token response')
        _tok['t'] = t; _tok['exp'] = time.time() + max(30, float(j.get('expires_in') or 300) * 0.8)
        return t


def get(path, accept=None, tries=3, timeout=180):
    for i in range(tries):
        # never run past the time budget: the job must still save and commit what it has
        t = min(timeout, left() - 90)
        if t < 10: print('  out of time', path[:80]); return None
        h = {'User-Agent': UA, 'Authorization': 'Bearer ' + token()}
        if accept: h['Accept'] = accept
        try:
            r = urllib.request.urlopen(urllib.request.Request(BASE + path, headers=h), timeout=t)
            return r.read()
        except urllib.error.HTTPError as e:
            print('  HTTP', e.code, path[:120])
            if e.code == 401: _tok['t'] = None
            if e.code == 404: return b''   # the service has no data for this request
            if e.code in (400, 413): return None
        except Exception as e:
            print('  error', repr(e)[:200], path[:120])
        time.sleep(3 * (i + 1))
    return None


def txt(x):
    return re.sub(r'\s+', ' ', x).strip().replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&apos;', "'")


def names(inner):
    nm = {l[:2]: txt(t) for l, t in re.findall(r'<(?:\w+:)?Name xml:lang="([\w-]+)">(.*?)</(?:\w+:)?Name>', inner, re.S)}
    return nm.get('tr') or nm.get('en') or ''


def catalogue():
    x = get('dataflow/all/all/latest?detail=allstubs')
    if not x:
        sys.exit('dataflow catalogue not available')
    s = x.decode('utf-8', 'replace'); flows = []
    for m in re.finditer(r'<(?:\w+:)?Dataflow\b([^>]*?)(?:/>|>(.*?)</(?:\w+:)?Dataflow>)', s, re.S):
        a, inner = m.group(1), m.group(2) or ''
        g = lambda k: (re.search(k + r'="([^"]*)"', a) or [None, ''])[1]
        nm = {l[:2]: txt(t) for l, t in re.findall(r'<(?:\w+:)?Name xml:lang="([\w-]+)">(.*?)</(?:\w+:)?Name>', inner, re.S)}
        flows.append({'id': g('id'), 'agency': g('agencyID'), 'version': g('version'), 'tr': nm.get('tr', ''), 'en': nm.get('en', '')})
    if not flows:
        print('  catalogue response starts:', re.sub(r'\s+', ' ', s[:600]))
    return flows


def themes():
    """Theme path of each dataflow from the public data portal (no key needed); best effort."""
    out = {}
    try:
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor())
        hb = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0', 'Accept': 'application/json, text/plain, */*', 'Referer': 'https://veriportali.tuik.gov.tr/tr/statistical-themes', 'Origin': 'https://veriportali.tuik.gov.tr', 'X-Requested-With': 'XMLHttpRequest'}
        op.open(urllib.request.Request('https://veriportali.tuik.gov.tr/tr/statistical-themes', headers=hb), timeout=60).read()
        t = json.loads(op.open(urllib.request.Request('https://veriportali.tuik.gov.tr/api/tr/data/statistical-themes', headers=hb), timeout=120).read())
        def walk(n, path):
            for c in n.get('children') or []:
                m = re.search(r'dataflow-(DF_[A-Z0-9_]+)', c.get('id', ''))
                if m: out.setdefault(m.group(1), [p for p in path if p not in ('Tablolar ve Grafikler',)])
                walk(c, path + [c.get('name', '')])
        for top in t.get('data', []): walk(top, [top.get('name', '')])
    except Exception as e:
        print('themes not available:', repr(e)[:150])
    return out


def structure(f):
    """Dimension names and code labels of a dataflow."""
    x = get(f"dataflow/{f['agency']}/{f['id']}/{f['version']}?references=all&detail=referencepartial", timeout=240)
    if not x:
        return {}, {}
    s = x.decode('utf-8', 'replace')
    cls = {}
    for m in re.finditer(r'<(?:\w+:)?Codelist\b([^>]*)>(.*?)</(?:\w+:)?Codelist>', s, re.S):
        cid = (re.search(r'\bid="([^"]*)"', m.group(1)) or [None, ''])[1]
        cls[cid] = {c.group(1): names(c.group(2)) for c in re.finditer(r'<(?:\w+:)?Code\b[^>]*\bid="([^"]*)"[^>]*>(.*?)</(?:\w+:)?Code>', m.group(2), re.S)}
    con = {}
    for m in re.finditer(r'<(?:\w+:)?Concept\b([^>]*)>(.*?)</(?:\w+:)?Concept>', s, re.S):
        cid = (re.search(r'\bid="([^"]*)"', m.group(1)) or [None, ''])[1]; con[cid] = names(m.group(2))
    dims = {}
    for m in re.finditer(r'<(?:\w+:)?(?:Dimension|TimeDimension)\b([^>]*)>(.*?)</(?:\w+:)?(?:Dimension|TimeDimension)>', s, re.S):
        did = (re.search(r'\bid="([^"]*)"', m.group(1)) or [None, ''])[1]
        cref = re.search(r'<(?:\w+:)?ConceptIdentity>.*?<Ref\b[^>]*\bid="([^"]*)"', m.group(2), re.S)
        lref = re.search(r'<(?:\w+:)?Enumeration>.*?<Ref\b[^>]*\bid="([^"]*)"', m.group(2), re.S)
        dims[did] = {'name': con.get(cref.group(1), did) if cref else did, 'cl': lref.group(1) if lref else None}
    return dims, cls


def pdate(p):
    p = p.strip()
    if re.fullmatch(r'\d{4}', p): return p + '-12-01', 'YILLIK'
    m = re.fullmatch(r'(\d{4})-?Q(\d)', p)
    if m: return f'{m.group(1)}-{int(m.group(2)) * 3:02d}-01', 'ÜÇ AYLIK'
    m = re.fullmatch(r'(\d{4})-?S(\d)', p)
    if m: return f'{m.group(1)}-{int(m.group(2)) * 6:02d}-01', 'ALTI AYLIK'
    m = re.fullmatch(r'(\d{4})-(\d{2})', p)
    if m: return p + '-01', 'AYLIK'
    m = re.fullmatch(r'(\d{4})-M(\d{2})', p)
    if m: return f'{m.group(1)}-{m.group(2)}-01', 'AYLIK'
    m = re.fullmatch(r'(\d{4})-W(\d{2})', p)
    if m: return time.strftime('%Y-%m-%d', time.strptime(f'{m.group(1)} {m.group(2)} 1', '%Y %W %w')), 'HAFTALIK'
    m = re.fullmatch(r'\d{4}-\d{2}-\d{2}', p)
    if m: return p, 'GÜNLÜK'
    return None, None


def fetch(f, theme, timeout=90):
    ref = f"{f['agency']},{f['id']},{f['version']}"
    # labels=both returns 'CODE: Label' in every cell and header, so no structure query is needed
    x = get(f'data/{ref}/all?dimensionAtObservation=AllDimensions', accept='application/vnd.sdmx.data+csv;version=2.0.0;labels=both', timeout=timeout, tries=2 if timeout > 600 else 4)
    if x == b'':
        return {'files': [], 'obs': 0, 'skipped': 'TÜİK returns no data for this table'}
    if not x:
        return None
    rd = csv.reader(io.StringIO(x.decode('utf-8-sig', 'replace')))
    hdr = next(rd, None)
    hl = {}
    if hdr:
        hn = []
        for h in hdr:
            c, _, l = h.partition(': '); hn.append(c); hl[c] = l or c
        hdr = hn
    if not hdr or 'TIME_PERIOD' not in hdr or 'OBS_VALUE' not in hdr:
        return None
    it, iv = hdr.index('TIME_PERIOD'), hdr.index('OBS_VALUE')
    dcols = [i for i in range(len(hdr)) if i < it and hdr[i] not in ('STRUCTURE', 'STRUCTURE_ID', 'ACTION')]
    data = {}; nobs = 0
    labels = {}
    for row in rd:
        if len(row) <= iv: continue
        try: v = float(row[iv].partition(': ')[0])
        except ValueError: continue
        d, fq = pdate(row[it].partition(': ')[0])
        if not d: continue
        key = []
        for j, i in enumerate(dcols):
            c, _, l = row[i].partition(': '); key.append(c)
            if l: labels[(j, c)] = l
        key = tuple(key)
        data.setdefault(fq, {}).setdefault(key, {})[d] = v; nobs += 1
        if nobs > MAX_OBS:
            print('  too large, skipped', f['id']); return {'skipped': 'size'}
    if not data:
        return {'empty': True}
    dn = [hdr[i] for i in dcols]
    dims = {d: {'name': hl.get(d, d)} for d in dn}
    lab = lambda di, code: labels.get((di, code)) or code
    for old in (OUT / 'd').glob(f['id'] + '*.json*'):   # the flow's previous files (a frequency may have gone)
        stem = old.name.split('.json')[0]
        if stem == f['id'] or stem.startswith(f['id'] + '__'): old.unlink()
    FQ = {'AYLIK': 'M', 'ÜÇ AYLIK': 'Q', 'YILLIK': 'A', 'ALTI AYLIK': 'S', 'HAFTALIK': 'W', 'GÜNLÜK': 'D'}
    files = []
    for fq, ser in data.items():
        keys = sorted(ser)
        vary = [i for i in range(len(dn)) if len({k[i] for k in keys}) > 1]
        fixed = {(dims.get(dn[i]) or {}).get('name', dn[i]): lab(i, keys[0][i]) for i in range(len(dn)) if i not in vary and keys[0][i] not in ('_Z', '_T', '')}
        ds = sorted({d for s in ser.values() for d in s})
        out = {'g': f['id'] if len(data) == 1 else f['id'] + '__' + FQ.get(fq, 'X'), 't': f['tr'] or f['en'], 'f': fq, 'theme': theme,
               'c': ['.'.join(k) for k in keys], 'n': [' · '.join(lab(i, k[i]) for i in vary) or (f['tr'] or f['id']) for k in keys],
               'd': ds, 'v': [[ser[k].get(d) for d in ds] for k in keys],
               'dims': [{'id': dn[i], 'name': (dims.get(dn[i]) or {}).get('name', dn[i]), 'codes': {k[i]: lab(i, k[i]) for k in keys}} for i in vary], 'fixed': fixed}
        p = OUT / 'd' / (out['g'] + '.json')
        raw = json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
        # stored gzipped (about a ninth of the size: GitHub Pages sites are limited to 1 GB); mtime=0 keeps unchanged data unchanged in git
        (OUT / 'd' / (p.name + '.gz')).write_bytes(gzip.compress(raw, 9, mtime=0))
        files.append({'p': 'd/' + p.name, 'f': fq, 'series': len(keys), 'first': ds[0], 'last': ds[-1], 'kb': len(raw) // 1024})
    return {'files': files, 'obs': nobs}


if __name__ == '__main__':
    (OUT / 'd').mkdir(parents=True, exist_ok=True); (OUT / 'meta').mkdir(exist_ok=True)
    SP = OUT / 'state.json'; state = json.loads(SP.read_text()) if SP.exists() else {}
    done = state.setdefault('done', {})
    flows = catalogue(); th = themes(); print('dataflows', len(flows), '· themes for', len(th))
    now = time.time()
    todo = [f for f in flows if not SKIP.search(f['id']) and (not os.environ.get('TUIK_ONLY') or re.search(os.environ['TUIK_ONLY'], f['id']))]
    slow = set(state.get('slow', []))  # tables that timed out with the short limit: next time they get the long one
    def age(f): return now - done.get(f['id'], {}).get('t', 0)
    def big(f): return done.get(f['id'], {}).get('obs', 0) > 80000
    # the pages' tables: once a day is enough (TÜİK publishes at 10:00), the very large ones every three days
    core = [f for f in todo if CORE.search(f['id']) and age(f) > (3 * 86400 if big(f) else 20 * 3600)]
    rest = sorted([f for f in todo if not CORE.search(f['id']) and now - done.get(f['id'], {}).get('t', 0) > 6.5 * 86400], key=lambda f: done.get(f['id'], {}).get('t', 0))
    print('core due', len(core), '· others due', len(rest))
    core.sort(key=lambda f: (0 if FIRST.search(f['id']) else 1, f['id']))
    n = 0; queue = core + rest

    def job(f):
        # small tables answer in seconds: a stalled request is cut early and retried; large ones get time
        t1 = time.time(); r = fetch(f, th.get(f['id'], []), timeout=1500 if big(f) or f['id'] in slow else 40)
        return f, r, time.time() - t1
    with ThreadPoolExecutor(WORKERS) as ex:
        it = iter(queue); running = set()
        def feed():
            while len(running) < WORKERS and left() > 200:
                f = next(it, None)
                if f is None: return
                running.add(ex.submit(job, f))
        feed()
        while running:
            fut = next(as_completed(running)); running.discard(fut)
            try: f, r, dt = fut.result()
            except Exception as e: print('  crashed', repr(e)[:200]); feed(); continue
            if r is None: print('  failed', f['id']); slow.add(f['id']); state['slow'] = sorted(slow)
            else:
                r['t'] = now; r['v'] = f['version']; done[f['id']] = r; n += 1
                print(f"{f['id']}: {r.get('obs', 0)} obs, {len(r.get('files', []))} file(s), {dt:.1f}s")
                if n % 20 == 0: SP.write_text(json.dumps(state, ensure_ascii=False), encoding='utf-8')
            feed()
    if left() <= 200: print('budget used up')
    for f in flows:
        r = done.get(f['id'], {}); f['theme'] = th.get(f['id'], []); f['files'] = r.get('files', []); f['fetched'] = time.strftime('%Y-%m-%d', time.gmtime(r['t'])) if r.get('t') else None
        if r.get('skipped'): f['skipped'] = r['skipped']
        elif SKIP.search(f['id']): f['skipped'] = 'revision history, not downloaded'
    (OUT / 'meta' / 'dataflows.json').write_text(json.dumps(flows, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    state['checked'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    SP.write_text(json.dumps(state, ensure_ascii=False), encoding='utf-8')
    print('fetched', n, 'in', int(time.time() - T0), 's')
