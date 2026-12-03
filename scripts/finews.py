#!/usr/bin/env python3
"""data/news.txt: fixed-income headlines for FIXED INCOME > NEWS, from Google News RSS searches (titles and links only).
One search per topic; headlines from the last 10 days, deduplicated, at most 8 per topic. If every search fails the old
file is kept."""
import datetime as dt
import email.utils
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

import requests

F = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'news.txt'
SITES = '(site:reuters.com OR site:bloomberg.com OR site:cnbc.com OR site:ft.com OR site:wsj.com OR site:marketwatch.com OR site:investing.com OR site:fxstreet.com)'
TR = r'\b(turk|türk)'
# topic, query, regex the title must match
TOPICS = [
    ('Türkiye', '(Turkey OR Türkiye) (bond OR bonds OR yields OR eurobond OR "central bank" OR lira OR inflation) when:7d', TR),
    ('Ratings', '(Turkey OR Türkiye) sovereign (rating OR outlook) (Moody\'s OR Fitch OR "S&P") when:45d', TR + r'.*(rating|outlook|moody|fitch|s&p)|(rating|outlook|moody|fitch|s&p).*' + TR),
    ('Central banks', '("Federal Reserve" OR Fed OR ECB OR "Bank of England" OR "Bank of Japan") rates ' + SITES + ' when:7d', r'\b(fed|ecb|bank of england|boe|bank of japan|boj|central bank|rate)'),
    ('Treasuries', '"Treasury yields" ' + SITES + ' when:4d', r'treasur|yield'),
    ('Europe', '(Bund OR gilt OR "euro zone" OR "euro area") (yields OR bonds) ' + SITES + ' when:5d', r'yield|bond|gilt|bund'),
    ('Credit', '("credit spreads" OR "junk bonds" OR "high-yield bonds" OR "investment-grade bonds" OR "corporate bonds") ' + SITES + ' when:7d', r'bond|credit|spread|debt'),
    ('Issuance', '(sovereign OR government) ("bond sale" OR "debt sale" OR eurobond OR "bond issue") ' + SITES + ' when:10d', r'bond|debt|eurobond|sukuk|issu'),
]
NOISE = re.compile(r'seasonal returns|\(0P\d|\([A-Z]{4,5}\)$|price chart|stock price', re.I)
H = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'}


def search(q):
    r = requests.get('https://news.google.com/rss/search', params={'q': q, 'hl': 'en-US', 'gl': 'US', 'ceid': 'US:en'}, headers=H, timeout=(5, 20))
    r.raise_for_status()
    out = []
    for it in ET.fromstring(r.content).iter('item'):
        title = (it.findtext('title') or '').strip()
        src = (it.findtext('source') or '').strip()
        if src and title.endswith(' - ' + src):
            title = title[: -len(src) - 3].strip()
        try:
            d = email.utils.parsedate_to_datetime(it.findtext('pubDate')).date()
        except Exception:  # noqa: BLE001
            continue
        out.append((d, title, src, (it.findtext('link') or '').strip()))
    return out


def main():
    cutoff = dt.date.today() - dt.timedelta(days=10)
    rows, seen, ok = [], set(), 0
    for tag, q, must in TOPICS:
        try:
            items = search(q)
            ok += 1
        except Exception as e:  # noqa: BLE001
            print(f'{tag}: {str(e)[:100]}')
            continue
        n = 0
        for d, title, src, url in sorted(items, key=lambda x: x[0], reverse=True):
            key = re.sub(r'\W+', ' ', title.lower())[:70]
            if d < cutoff or not title or key in seen or '\t' in title or NOISE.search(title) or not re.search(must, title, re.I):
                continue
            seen.add(key)
            rows.append((d.isoformat(), title, src, url, tag))
            n += 1
            if n >= 8:
                break
    print(f'finews: {len(rows)} başlık, {ok}/{len(TOPICS)} arama')
    if not ok or len(rows) < 5:
        print('yetersiz sonuç; dosya korunuyor')
        return 0
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    rows.sort(key=lambda r: r[0], reverse=True)
    F.write_text('## metadata\nsource: Google News RSS searches (scripts/finews.py), titles and links only\n'
                 f'fetched: {now} Istanbul\n## data\n```tsv\ndate\ttitle\tsource\turl\ttag\n'
                 + '\n'.join('\t'.join(r) for r in rows) + '\n```\n', encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
