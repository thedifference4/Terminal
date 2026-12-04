"""Temporary probe: portfolio report attachments (names, types, text)."""
import collections, datetime as dt, io, json, re, sys
sys.path.insert(0, 'scripts')
import kap, pdfplumber
S = kap.S
now = dt.datetime.now(kap.TZ)
b = {'fromDate': (now - dt.timedelta(days=6)).strftime('%Y-%m-%d'), 'toDate': now.strftime('%Y-%m-%d'), 'fundTypeList': [], 'fundOidList': [], 'disclosureClass': '', 'subjectList': [], 'isLate': '', 'mkkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []}
rows = S.post(kap.BASE + '/tr/api/disclosure/funds/byCriteria', json=b, timeout=60).json()
pr = [r for r in rows if r.get('subject') == 'Portföy Dağılım Raporu']
print('reports', len(pr), 'types', collections.Counter((r.get('fundCode') or '')[:1] for r in pr).most_common(5))
seen = set(); ext = collections.Counter(); shown = 0
for r in pr[:400]:
    t = (r.get('kapTitle') or '').split(' PORTFÖY')[0]
    if t in seen: continue
    seen.add(t)
    d = S.get(f"{kap.BASE}/tr/api/notification/attachment-detail/{r['disclosureIndex']}", timeout=60).json()
    att = []
    def walk(o):
        if isinstance(o, dict):
            if any(k in o for k in ('fileName', 'attachmentName', 'objId', 'fileId')): att.append(o)
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk(d)
    names = [(a.get('fileName') or a.get('attachmentName') or a.get('name'), a.get('objId') or a.get('fileId') or a.get('id')) for a in att]
    print('FUND', r.get('fundCode'), t[:40], names[:3], json.dumps(att[:1], ensure_ascii=False)[:300])
    for n, oid in names:
        e = (n or '').rsplit('.', 1)[-1].lower(); ext[e] += 1
        if shown < 6 and oid and e in ('pdf', 'xls', 'xlsx'):
            f = S.get(f'{kap.BASE}/tr/api/file/download/{oid}', timeout=60)
            print('  DL', n, f.status_code, f.headers.get('content-type'), len(f.content))
            if e == 'pdf' and f.content[:4] == b'%PDF':
                with pdfplumber.open(io.BytesIO(f.content)) as p:
                    print('  PAGES', len(p.pages))
                    txt = '\n'.join((pg.extract_text() or '') for pg in p.pages[:2])
                    print('  TEXT>>>', txt[:3500].replace('\n', ' ⏎ '))
                shown += 1
            elif e in ('xls', 'xlsx'):
                print('  XLS head', f.content[:8]); shown += 1
print('EXT', ext)
