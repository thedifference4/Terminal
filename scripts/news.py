#!/usr/bin/env python3
"""N · HABER: agenda headlines (data/gundem.txt) and the Süper Lig table (data/lig.txt). Runs on GitHub Actions (feeds.yml).

gundem: the publishers' own RSS feeds, by category (Politika, Ekonomi, Dünya, Spor). Each row is the publisher's headline
        and a link to the article, the usual way a news reader shows a feed; the last 48 hours, newest first, at most PER
        per category, duplicates across sources dropped.
lig:    Süper Lig standings, first 10. TFF's own table first; ESPN's public standings JSON as a fallback.
A file is left untouched when its data could not be built.
"""
import datetime as dt
import email.utils
import html
import os
import re
import sys
import xml.etree.ElementTree as ET

import requests

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(TZ)
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept-Language': 'tr-TR,tr;q=0.9'}
PER = 6
FEEDS = {
    'Politika': [('AA', 'https://www.aa.com.tr/tr/rss/default?cat=politika'), ('NTV', 'https://www.ntv.com.tr/turkiye.rss'),
                 ('TRT Haber', 'https://www.trthaber.com/xml_mobile.php?tur=xml_genel&kategori=gundem&adet=30&selectEx=yorumSay,okunmaadedi,anasayfamanset,kategorimanset')],
    'Ekonomi': [('AA', 'https://www.aa.com.tr/tr/rss/default?cat=ekonomi'), ('NTV', 'https://www.ntv.com.tr/ekonomi.rss'),
                ('TRT Haber', 'https://www.trthaber.com/xml_mobile.php?tur=xml_genel&kategori=ekonomi&adet=30&selectEx=yorumSay,okunmaadedi,anasayfamanset,kategorimanset')],
    'Dünya': [('AA', 'https://www.aa.com.tr/tr/rss/default?cat=dunya'), ('BBC Türkçe', 'https://feeds.bbci.co.uk/turkce/rss.xml'), ('NTV', 'https://www.ntv.com.tr/dunya.rss')],
    'Spor': [('AA', 'https://www.aa.com.tr/tr/rss/default?cat=spor'), ('NTV Spor', 'https://www.ntvspor.net/rss'), ('NTV', 'https://www.ntv.com.tr/spor.rss')],
}


def clean(t):
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t or ''))
    return re.sub(r'\s+', ' ', t).strip()


def when(s):
    s = (s or '').strip()
    if not s:
        return None
    try:
        d = email.utils.parsedate_to_datetime(s)
    except (TypeError, ValueError):
        d = None
    if d is None:
        for f in ('%Y-%m-%dT%H:%M:%S%z', '%Y-%m-%dT%H:%M:%SZ', '%d.%m.%Y %H:%M:%S', '%Y-%m-%d %H:%M:%S'):
            try:
                d = dt.datetime.strptime(s[:25], f)
                break
            except ValueError:
                continue
    if d is None:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=TZ)
    return d.astimezone(TZ)


def feed(url):
    r = requests.get(url, headers=UA, timeout=25)
    r.raise_for_status()
    root = ET.fromstring(r.content)
    out = []
    for it in root.iter():
        tag = it.tag.split('}')[-1]
        if tag not in ('item', 'entry'):
            continue
        g = lambda name: next((c for c in it if c.tag.split('}')[-1] == name), None)
        first = lambda *ns: next((g(n) for n in ns if g(n) is not None), None)
        title = clean((g('title').text if g('title') is not None else '') or '')
        link_el = g('link')
        link = (link_el.text or link_el.get('href') or '').strip() if link_el is not None else ''
        date_el = first('pubDate', 'published', 'updated', 'date')
        d = when(date_el.text if date_el is not None else '')
        if title and link.startswith('http'):
            out.append((d, title, link))
    return out


def norm(t):
    return re.sub(r'[^a-zçğıöşü0-9 ]', '', t.casefold())[:60]


def gundem():
    rows, seen, stats = [], set(), []
    cutoff = NOW - dt.timedelta(hours=48)
    for cat, srcs in FEEDS.items():
        got = []
        for name, url in srcs:
            try:
                items = feed(url)
                stats.append(f'{cat}/{name} {len(items)}')
            except Exception as e:  # noqa: BLE001
                stats.append(f'{cat}/{name} HATA {str(e)[:60]}')
                continue
            for d, t, l in items:
                if d is not None and d < cutoff:
                    continue
                k = norm(t)
                if k in seen:
                    continue
                seen.add(k)
                got.append((d or NOW, t, name, l))
            if len(got) >= PER * 2:
                break
        got.sort(key=lambda x: x[0], reverse=True)
        rows += [(d.strftime('%Y-%m-%d'), cat, t.replace('\t', ' '), n, l) for d, t, n, l in got[:PER]]
    print('  ', '; '.join(stats))
    cats = {r[1] for r in rows}
    if len(rows) < 8 or len(cats) < 3:
        raise RuntimeError(f'yetersiz: {len(rows)} başlık, {len(cats)} kategori')
    out = ['## metadata', 'source: yayıncıların RSS akışları (AA, NTV, TRT Haber, BBC Türkçe); başlık ve bağlantı yayıncınındır',
           f'updated: {NOW:%Y-%m-%d %H:%M} Istanbul', '## data', '```tsv', 'date\tcategory\theadline\tsource\turl']
    out += ['\t'.join(r) for r in rows] + ['```']
    open(os.path.join(D, 'gundem.txt'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    return f'{len(rows)} başlık · ' + ' '.join(f'{c} {sum(1 for r in rows if r[1] == c)}' for c in FEEDS)


TEAM = {'Fenerbahce': 'Fenerbahçe', 'Besiktas': 'Beşiktaş', 'Basaksehir': 'Başakşehir FK', 'Istanbul Basaksehir': 'Başakşehir FK',
        'Kasimpasa': 'Kasımpaşa', 'Goztepe': 'Göztepe', 'Caykur Rizespor': 'Rizespor', 'Rizespor': 'Rizespor', 'Eyupspor': 'Eyüpspor',
        'Genclerbirligi': 'Gençlerbirliği', 'Karagumruk': 'Karagümrük', 'Fatih Karagumruk': 'Karagümrük', 'Antalyaspor': 'Antalyaspor',
        'Kayserispor': 'Kayserispor', 'Samsunspor': 'Samsunspor', 'Konyaspor': 'Konyaspor', 'Alanyaspor': 'Alanyaspor',
        'Gaziantep FK': 'Gaziantep FK', 'Kocaelispor': 'Kocaelispor', 'Trabzonspor': 'Trabzonspor', 'Galatasaray': 'Galatasaray',
        'Amed Sportif': 'Amedspor', 'Amedspor': 'Amedspor', 'Erzurumspor': 'Erzurumspor', 'Bodrum FK': 'Bodrum FK', 'Sivasspor': 'Sivasspor'}


def tff():
    r = requests.get('https://www.tff.org/default.aspx?pageID=198', headers=UA, timeout=30)
    r.raise_for_status()
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(r.text, 'html.parser')
    rows = []
    for tr in soup.find_all('tr'):
        tds = [td.get_text(' ', strip=True) for td in tr.find_all('td')]
        if len(tds) < 9:
            continue
        m = re.match(r'^(\d{1,2})\.?\s*(.+)$', tds[0])
        if not m:
            continue
        team = re.sub(r'\s*A\.?Ş\.?$', '', m.group(2)).strip()
        try:
            played, pts = int(tds[1]), int(tds[-1])
        except ValueError:
            continue
        rows.append((int(m.group(1)), team.title() if team.isupper() else team, played, pts))
    return rows


def espn():
    r = requests.get('https://site.api.espn.com/apis/v2/sports/soccer/tur.1/standings', headers=UA, timeout=30)
    r.raise_for_status()
    j = r.json()
    entries = []
    for ch in [j] + j.get('children', []):
        entries += (ch.get('standings') or {}).get('entries', [])
    rows = []
    for e in entries:
        st = {s.get('name') or s.get('type'): s.get('value') for s in e.get('stats', [])}
        name = (e.get('team') or {}).get('shortDisplayName') or (e.get('team') or {}).get('displayName', '')
        rank = st.get('rank')
        rows.append((int(rank) if rank else 0, TEAM.get(name, name), int(st.get('gamesPlayed') or 0), int(st.get('points') or 0)))
    rows.sort(key=lambda x: (x[0] or 99, -x[3]))
    return rows


def lig():
    rows, src = [], ''
    for name, fn in (('TFF', tff), ('ESPN', espn)):
        try:
            rows = fn()
            if len(rows) >= 10:
                src = name
                break
            print('  ', name, f'yalnız {len(rows)} satır')
        except Exception as e:  # noqa: BLE001
            print('  ', name, 'HATA', str(e)[:100])
    if len(rows) < 10:
        raise RuntimeError('puan durumu alınamadı')
    rows = sorted(rows, key=lambda x: x[0])[:10]
    wk = max(r[2] for r in rows)
    out = ['## metadata', f'source: Süper Lig puan durumu ({src}), {wk}. hafta, ilk 10', f'updated: {NOW:%Y-%m-%d %H:%M} Istanbul', '## data', '```tsv', 'rank\tteam\tplayed\tpoints']
    out += [f'{r[0]}\t{r[1]}\t{r[2]}\t{r[3]}' for r in rows] + ['```']
    open(os.path.join(D, 'lig.txt'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    return f'{src}: ' + ', '.join(f'{r[1]} {r[3]}' for r in rows[:3])


def main():
    only = set(sys.argv[1:])
    for name, fn in (('gundem', gundem), ('lig', lig)):
        if only and name not in only:
            continue
        try:
            print(name, fn())
        except Exception as e:  # noqa: BLE001
            print(name, 'HATA', str(e)[:200])


if __name__ == '__main__':
    main()
