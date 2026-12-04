"""Temporary probe: KAP fund portfolio-distribution reports."""
import collections, datetime as dt, json, re, sys, time
sys.path.insert(0, 'scripts')
import kap
now = dt.datetime.now(kap.TZ)
for mt in ['FON', 'YK', 'FK', 'BYF', 'PYS']:
    body = {'fromDate': (now - dt.timedelta(days=10)).strftime('%Y-%m-%d'), 'toDate': now.strftime('%Y-%m-%d'), 'memberType': mt, 'mkkMemberOidList': [], 'inactiveMkkMemberOidList': [], 'disclosureClass': '',
            'subjectList': [], 'isLate': '', 'mainSector': '', 'sector': '', 'subSector': '', 'marketOid': '', 'index': '', 'bdkReview': '',
            'bdkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []}
    rows = kap.call('POST', kap.BASE + '/tr/api/disclosure/members/byCriteria', body) or []
    c = collections.Counter()
    ex = {}
    for r in rows:
        b = r.get('disclosureBasic') if isinstance(r.get('disclosureBasic'), dict) else r
        sub = b.get('subject') or b.get('title')
        c[sub] += 1
        ex.setdefault(sub, b)
    print('=== memberType', mt, len(rows))
    for k, v in c.most_common(25):
        print(f'  {v:5d} {k}')
    for k, b in ex.items():
        if k and 'Portföy' in k:
            print('EXAMPLE', json.dumps(b, ensure_ascii=False)[:1500])
            idx = b.get('disclosureIndex')
            for u in [f'{kap.BASE}/tr/Bildirim/{idx}', f'{kap.BASE}/tr/api/notification/attachment-detail/{idx}', f'{kap.BASE}/tr/api/disclosure/detail/{idx}', f'{kap.BASE}/tr/api/BildirimPdf/{idx}']:
                try:
                    r = kap.S.get(u, timeout=40)
                    t = r.text
                    print('URL', u, r.status_code, r.headers.get('content-type'), len(t))
                    if 'html' in (r.headers.get('content-type') or ''):
                        txt = re.sub(r'<script.*?</script>', '', t, flags=re.S)
                        txt = re.sub(r'<[^>]+>', ' ', txt); txt = re.sub(r'\s+', ' ', txt)
                        i = txt.find('ISIN'); print('  TEXT', txt[max(0, i - 800):i + 2500] if i >= 0 else txt[:2000])
                        for m in re.findall(r'(?:href|src)="([^"]*(?:ttachment|ownload|pdf|xls)[^"]*)"', t)[:10]:
                            print('  LINK', m)
                    else:
                        print('  BODY', t[:1500])
                except Exception as e:
                    print('ERR', u, e)
            break
