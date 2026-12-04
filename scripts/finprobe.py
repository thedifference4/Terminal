"""Temporary probe: dump İş Yatırım MaliTablo responses (deleted after the financials script is written)."""
import json, requests
U = 'https://www.isyatirim.com.tr/_Layouts/15/IsYatirim.Website/Common/Data.aspx/MaliTablo'
H = {'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/sirket-karti.aspx?hisse=THYAO', 'X-Requested-With': 'XMLHttpRequest'}
P = [(2026, 9), (2026, 6), (2025, 12), (2025, 9), (2024, 12)]
for sym, grp in [('THYAO', 'XI_29'), ('AKBNK', 'UFRS'), ('ANSGR', 'UFRS'), ('ASELS', 'XI_29')]:
    p = {'companyCode': sym, 'exchange': 'TRY', 'financialGroup': grp}
    for i, (y, q) in enumerate(P, 1):
        p['year%d' % i] = y; p['period%d' % i] = q
    r = requests.get(U, params=p, headers=H, timeout=30)
    j = r.json(); v = j.get('value', [])
    print('=====', sym, grp, r.status_code, len(v))
    for it in v:
        print(it.get('itemCode'), '|', it.get('itemDescTr'), '|', it.get('itemDescEng'), '|', [it.get('value%d' % i) for i in range(1, 6)])
