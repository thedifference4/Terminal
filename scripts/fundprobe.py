"""Temporary probe: KAP fund disclosures and portfolio reports."""
import collections, datetime as dt, json, re, sys
sys.path.insert(0, 'scripts')
import kap
S = kap.S
now = dt.datetime.now(kap.TZ)
frm, to = (now - dt.timedelta(days=6)).strftime('%Y-%m-%d'), now.strftime('%Y-%m-%d')
bodies = [
    {'fromDate': frm, 'toDate': to, 'fundTypeList': [], 'fundOidList': [], 'disclosureClass': '', 'subjectList': [], 'isLate': '', 'mkkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []},
    {'fromDate': frm, 'toDate': to},
    {'fromDate': frm, 'toDate': to, 'memberType': 'FON', 'mkkMemberOidList': [], 'inactiveMkkMemberOidList': [], 'disclosureClass': '', 'subjectList': [], 'isLate': '', 'mainSector': '', 'sector': '', 'subSector': '', 'marketOid': '', 'index': '', 'bdkReview': '', 'bdkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []},
]
rows = None
for b in bodies:
    try:
        r = S.post(kap.BASE + '/tr/api/disclosure/funds/byCriteria', json=b, timeout=60)
        print('BODY', list(b)[:4], r.status_code, r.text[:300].replace('\n', ' '))
        if r.status_code == 200:
            d = r.json(); rows = d if isinstance(d, list) else (d.get('data') or d.get('list') or [])
            if rows: break
    except Exception as e:
        print('ERR', e)
rows = rows or []
c = collections.Counter(); ex = {}
for r in rows:
    b = r.get('disclosureBasic') if isinstance(r.get('disclosureBasic'), dict) else r
    c[b.get('subject') or b.get('title')] += 1; ex.setdefault(b.get('subject') or b.get('title'), b)
print('N', len(rows))
for k, v in c.most_common(30): print(f'  {v:5d} {k}')
cand = [b for k, b in ex.items() if k and 'Portföy' in k]
for b in cand[:1]:
    print('EXAMPLE', json.dumps(b, ensure_ascii=False)[:2000])
    idx = b.get('disclosureIndex')
    for u in [f'/tr/api/notification/attachment-detail/{idx}', f'/tr/Bildirim/{idx}', f'/tr/api/BildirimPdf/{idx}']:
        r = S.get(kap.BASE + u, timeout=60)
        ct = r.headers.get('content-type'); print('URL', u, r.status_code, ct, len(r.content))
        if 'json' in (ct or ''):
            print('  JSON', r.text[:2500])
        elif 'html' in (ct or ''):
            t = r.text
            for m in re.findall(r'(api/file/download/[A-Za-z0-9\-]+|ISIN.{0,600})', t)[:6]: print('  M', m[:600])
            txt = re.sub(r'<[^>]+>', ' ', re.sub(r'<script.*?</script>', '', t, flags=re.S)); txt = re.sub(r'\s+', ' ', txt)
            i = txt.find('Portföy'); print('  TXT', txt[i:i + 2500])
