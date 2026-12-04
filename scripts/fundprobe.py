"""Temporary probe: context of KAP fund API calls in the JS bundles."""
import re, sys
sys.path.insert(0, 'scripts')
import kap
S = kap.S
seen = set()
KEYS = ['funds/byCriteria', 'attachment-detail', 'file/download', 'notification/export/excel', 'BildirimPdf', 'fund/criteria', 'FILTERYFBF', 'disclosure/subjects']
for page in ['/tr/bildirim-sorgu', '/tr/YatirimFonlari/ALL']:
    r = S.get(kap.BASE + page, headers={'Accept': 'text/html'}, timeout=40)
    for s in re.findall(r'src="([^"]+\.js[^"]*)"', r.text):
        if s in seen: continue
        seen.add(s)
        js = S.get(s if s.startswith('http') else kap.BASE + s, timeout=40).text
        for k in KEYS:
            for m in re.finditer(re.escape(k), js):
                print('CTX', k, '::', js[max(0, m.start() - 700):m.start() + 500].replace('\n', ' '))
                print()
