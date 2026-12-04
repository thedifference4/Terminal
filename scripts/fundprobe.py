"""Temporary probe: find KAP fund API endpoints from the site's JS bundles."""
import re, sys
sys.path.insert(0, 'scripts')
import kap
S = kap.S
seen = set(); apis = set()
for page in ['/tr/bildirim-sorgu', '/tr/fon-bildirim-sorgu', '/tr/YatirimFonlari/ALL', '/tr/fonlar']:
    try:
        r = S.get(kap.BASE + page, headers={'Accept': 'text/html'}, timeout=40)
        print('PAGE', page, r.status_code, len(r.text))
        for s in re.findall(r'src="([^"]+\.js[^"]*)"', r.text):
            if s in seen: continue
            seen.add(s)
            u = s if s.startswith('http') else kap.BASE + s
            try:
                js = S.get(u, timeout=40).text
            except Exception as e:
                continue
            for m in re.findall(r'["`\'](/?(?:tr/)?api/[A-Za-z0-9_\-/{}$.]+)', js):
                apis.add(m)
    except Exception as e:
        print('ERR', page, e)
for a in sorted(apis):
    print('API', a)
