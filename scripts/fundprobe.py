"""Temporary probe: save a sample of portfolio report attachments (one per fund manager) for offline analysis."""
import datetime as dt, json, os, re, sys
sys.path.insert(0, 'scripts')
import kap
S = kap.S
now = dt.datetime.now(kap.TZ)
b = {'fromDate': (now - dt.timedelta(days=6)).strftime('%Y-%m-%d'), 'toDate': now.strftime('%Y-%m-%d'), 'fundTypeList': [], 'fundOidList': [], 'disclosureClass': '', 'subjectList': [], 'isLate': '', 'mkkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []}
rows = S.post(kap.BASE + '/tr/api/disclosure/funds/byCriteria', json=b, timeout=60).json()
os.makedirs('probe', exist_ok=True)
json.dump(rows, open('probe/list.json', 'w'), ensure_ascii=False)
pr = [r for r in rows if r.get('subject') == 'Portföy Dağılım Raporu']
seen = set(); n = 0
for r in pr:
    t = (r.get('kapTitle') or '').split(' PORTFÖY')[0].split(' ')[0]
    if t in seen: continue
    seen.add(t)
    d = S.get(f"{kap.BASE}/tr/api/notification/attachment-detail/{r['disclosureIndex']}", timeout=60).json()
    s = json.dumps(d)
    for oid, name in re.findall(r'"objId": "([0-9a-f]+)", "fileName": "([^"]+)"', s)[:1]:
        f = S.get(f'{kap.BASE}/tr/api/file/download/{oid}', timeout=90)
        fn = f"probe/{r.get('fundCode')}__{re.sub(r'[^A-Za-z0-9._-]', '_', name)}"
        open(fn, 'wb').write(f.content); n += 1
        print('SAVED', fn, len(f.content), f.content[:8])
print('total', n, 'managers', len(seen))
