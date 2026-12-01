#!/usr/bin/env python3
"""N · HABER › KAP list (data/kap.txt) built from KAP's own disclosures (data/kap_api.txt, scripts/kap.py).

Keeps company news (deals, buybacks, capital, dividends, financing, management, IPOs, results) and drops routine forms
(information forms, market-maker and warrant notices, circuit breakers). One row per company, type and day; the summary
is KAP's own short summary of the disclosure (or its subject) and the link opens the disclosure on kap.org.tr.
Runs right after kap.py, so it refreshes whenever kap_api.txt does.
"""
import collections
import datetime as dt
import os
import re

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
TZ = dt.timezone(dt.timedelta(hours=3))
DAYS, MAX = 5, 160
CAP = {'Geri alım': 15, 'Finansman': 15, 'Finansal': 20, 'Yönetim': 20, 'Ortak işlemi': 10}  # routine types must not crowd out the news

SKIP = ('şirket genel bilgi formu', 'kurumsal yönetim bilgi formu', 'piyasa yapıcılığı', 'varant', 'ihraç tavanı', 'haftalık rapor',
        'likidite sağlayıcılık', 'sorumluluk beyanı', 'hak kullanım süreç iptal', 'devre kesici', 'kurumsal yönetim ilkelerine uyum',
        'yönetim kurulu komiteleri', 'fon kurucusu tarafından', 'değerleme raporu', 'sürdürülebilirlik')
BY_SUBJECT = [
    ('geri alın', 'Geri alım'), ('geri alim', 'Geri alım'),
    ('yeni iş ilişkisi', 'Yeni iş'), ('ihale', 'Yeni iş'),
    ('sermaye artırımı', 'Sermaye'), ('kayıtlı sermaye', 'Sermaye'), ('fonun kullanımı', 'Sermaye'),
    ('kar payı', 'Temettü'), ('kâr payı', 'Temettü'),
    ('duran varlık satışı', 'Satış'), ('duran varlık edinimi', 'Yatırım'),
    ('birleşme', 'Birleşme'), ('bölünme', 'Birleşme'),
    ('halka arz', 'Halka arz'), ('izahname', 'Halka arz'),
    ('pay dışında sermaye piyasası aracı', 'Finansman'), ('ihraç belgesi', 'Finansman'), ('tertip ihraç', 'Finansman'),
    ('kredi derecelendirmesi', 'Finansal'), ('finansal rapor', 'Finansal'), ('faaliyet raporu', 'Finansal'),
    ('pay alım satım bildirimi', 'Ortak işlemi'),
    ('genel kurul', 'Yönetim'), ('esas sözleşme', 'Yönetim'), ('bağımsız denetim', 'Yönetim'), ('şirket merkezi', 'Yönetim'),
    ('yönetim kurulu', 'Yönetim'), ('dava', 'Yönetim'), ('yöneticilerin', 'Yönetim'),
]
BY_TEXT = [
    (r'iş ilişkisi|sözleşme imzala|sipariş|ihale(yi|si)? kazan|iş aldı', 'Yeni iş'),
    (r'temettü|kar payı|kâr payı', 'Temettü'), (r'geri al', 'Geri alım'), (r'sermaye art|bedelsiz|bedelli', 'Sermaye'),
    (r'birleşme|devral|satın al', 'Birleşme'), (r'satış|devr[ei]', 'Satış'), (r'kredi|tahvil|bono|borçlanma|eurobond', 'Finansman'),
    (r'yatırım|tesis|kapasite|fabrika|santral', 'Yatırım'), (r'atama|istifa|genel müdür|yönetim kurulu', 'Yönetim'),
]


def low(s):
    return s.replace('I', 'ı').replace('İ', 'i').lower()


def classify(subject, summary):
    s = low(subject)
    if any(k in s for k in SKIP):
        return None
    for k, t in BY_SUBJECT:
        if k in s:
            return t
    txt = low(summary + ' ' + subject)
    for rx, t in BY_TEXT:
        if re.search(rx, txt):
            return t
    return 'Özel durum'


def main():
    src = open(os.path.join(D, 'kap_api.txt'), encoding='utf-8').read()
    body = src.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')
    hdr = body[0].split('\t')
    rows = [dict(zip(hdr, l.split('\t'))) for l in body[1:] if l.strip()]
    cutoff = (dt.datetime.now(TZ) - dt.timedelta(days=DAYS)).strftime('%Y-%m-%d')
    groups = collections.OrderedDict()
    for r in rows:  # newest first
        if r.get('class') == 'Borsa/kurum' or r.get('time', '')[:10] < cutoff:
            continue
        code = (r.get('code') or '').split(',')[0].strip()
        if not code:
            continue
        t = classify(r.get('subject', ''), r.get('summary', ''))
        if not t:
            continue
        key = (r['time'][:10], code, t)
        groups.setdefault(key, []).append(r)
    out, used = [], collections.Counter()
    for (day, code, t), g in groups.items():
        if used[t] >= CAP.get(t, MAX):
            continue
        used[t] += 1
        first = g[0]
        summ = (first.get('summary') or '').strip() or first.get('subject', '')
        summ = re.sub(r'\s+', ' ', summ)[:200]
        if len(g) > 1:
            summ += f' (+{len(g) - 1} bildirim)'
        out.append([day, code, t, summ.replace('\t', ' '), 'KAP', f"https://www.kap.org.tr/tr/Bildirim/{first.get('index', '')}"])
        if len(out) >= MAX:
            break
    if len(out) < 10:
        print('kapnews: yalnız', len(out), 'satır; eski dosya korunuyor')
        return
    now = dt.datetime.now(TZ).strftime('%Y-%m-%d %H:%M')
    lines = ['## metadata', 'source: KAP bildirimleri (kap.org.tr), scripts/kapnews.py; özet KAP\'taki bildirim özetidir',
             f'updated: {now} Istanbul', '## data', '```tsv', 'date\tcode\ttype\tsummary\tsource\turl'] + ['\t'.join(r) for r in out] + ['```']
    open(os.path.join(D, 'kap.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print('kapnews:', len(out), 'satır ·', ', '.join(f'{k} {v}' for k, v in collections.Counter(r[2] for r in out).most_common()))


if __name__ == '__main__':
    main()
