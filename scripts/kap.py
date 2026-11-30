#!/usr/bin/env python3
"""KAP (Kamuyu Aydınlatma Platformu) company disclosures for the N · HABER › KAPS panel.

Runs on GitHub Actions (.github/workflows/feeds.yml). Uses the public JSON endpoints behind www.kap.org.tr
(the same ones the site's own search page calls; endpoint shapes follow the open-source kap-client and borsapy
libraries):
  POST /tr/api/disclosure/members/byCriteria          -> disclosures of BIST companies in a date window
  POST /tr/api/expected-disclosure-inquiry/company    -> expected disclosures (financial reports etc.)
  GET  /tr/api/company/items/IGS/A                    -> listed companies (ticker, title, KAP member id)
Writes data/kap_api.txt (disclosures, last DAYS days) and data/kap_cal.txt (expected, next 60 days).
A failed request keeps the old file; the script exits 0 so one failing feed does not stop the other.
"""
import datetime as dt
import json
import pathlib
import random
import re
import sys
import time

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
BASE = 'https://www.kap.org.tr'
DAYS = 7
HDR = {
    'Origin': BASE,
    'Referer': BASE + '/tr/bildirim-sorgu',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8',
    'Content-Type': 'application/json',
}
TZ = dt.timezone(dt.timedelta(hours=3))
S = requests.Session()
S.headers.update(HDR)


def call(method, url, body=None):
    for attempt in range(3):
        time.sleep(random.uniform(0.4, 1.0))
        try:
            r = S.request(method, url, json=body, timeout=40)
            if r.status_code == 429:
                time.sleep(2 ** (attempt + 2))
                continue
            r.raise_for_status()
            d = r.json()
            if isinstance(d, dict):
                for k in ('data', 'list', 'content', 'items'):
                    if isinstance(d.get(k), list):
                        return d[k]
                return [d]
            return d if isinstance(d, list) else []
        except Exception as e:  # noqa: BLE001
            print(f'  {url}: {e}', file=sys.stderr)
            time.sleep(2 ** (attempt + 1))
    return None


def clean(v):
    if v is None:
        return ''
    s = re.sub(r'<[^>]+>', ' ', str(v))
    return re.sub(r'\s+', ' ', s).strip()


def parse_dt(s):
    s = clean(s)
    for f in ('%d.%m.%Y %H:%M:%S', '%d.%m.%Y %H:%M', '%d.%m.%y %H:%M', '%Y-%m-%dT%H:%M:%S', '%Y-%m-%d %H:%M:%S', '%d.%m.%Y', '%Y-%m-%d'):
        try:
            return dt.datetime.strptime(s[:19], f)
        except ValueError:
            continue
    return None


def write(name, meta, cols, rows):
    out = ['## metadata'] + [f'{k}: {v}' for k, v in meta.items()] + ['## data', '```tsv', '\t'.join(cols)]
    for r in rows:
        out.append('\t'.join(clean(r.get(c, '')).replace('\t', ' ') for c in cols))
    out.append('```')
    (DATA / name).write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'{name}: {len(rows)} rows')


def companies():
    rows = call('GET', BASE + '/tr/api/company/items/IGS/A') or []
    out = {}
    for r in rows:
        codes = clean(r.get('stockCodes') or r.get('stockCode'))
        for c in codes.split(','):
            c = c.strip().upper()
            if c:
                out[c] = {'oid': r.get('memberOid') or r.get('mkkMemberOid') or '', 'title': clean(r.get('memberTitle') or r.get('kapMemberTitle'))}
    return out


CLASS = {'ODA': 'Özel durum', 'FR': 'Finansal rapor', 'DG': 'Diğer', 'DUY': 'Duyuru', 'DKB': 'Borsa/kurum'}
SKIP = ('Pay Bazında Devre Kesici Bildirimi',)  # hundreds a day, no company content


def disclosures(now):
    frm = (now - dt.timedelta(days=DAYS)).strftime('%Y-%m-%d')
    to = now.strftime('%Y-%m-%d')
    body = {'fromDate': frm, 'toDate': to, 'memberType': 'IGS', 'mkkMemberOidList': [], 'inactiveMkkMemberOidList': [], 'disclosureClass': '',
            'subjectList': [], 'isLate': '', 'mainSector': '', 'sector': '', 'subSector': '', 'marketOid': '', 'index': '', 'bdkReview': '',
            'bdkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []}
    rows = call('POST', BASE + '/tr/api/disclosure/members/byCriteria', body)
    if not rows:  # some deployments expect an empty member type
        body['memberType'] = ''
        rows = call('POST', BASE + '/tr/api/disclosure/members/byCriteria', body)
    out = []
    for r in rows or []:
        b = r.get('disclosureBasic') if isinstance(r.get('disclosureBasic'), dict) else r
        idx = b.get('disclosureIndex')
        t = parse_dt(b.get('publishDate'))
        if not idx or not t:
            continue
        cls = clean(b.get('disclosureClass'))
        if clean(b.get('subject')) in SKIP:
            continue
        out.append({
            'time': t.strftime('%Y-%m-%d %H:%M'),
            'code': clean(b.get('stockCodes') or b.get('stockCode')).replace(' ', ''),
            'company': clean(b.get('companyTitle') or b.get('memberTitle') or b.get('kapTitle')),
            'subject': clean(b.get('subject') or b.get('title')),
            'summary': clean(b.get('summary'))[:220],
            'class': CLASS.get(cls, cls),
            'category': clean(b.get('disclosureCategory') or b.get('disclosureType')),
            'period': ' '.join(x for x in (clean(b.get('year')), clean(b.get('ruleType'))) if x),
            'late': 'geç' if str(b.get('isLate')).lower() in ('true', '1') else '',
            'corrective': 'düzeltme' if str(b.get('isCorrective') or b.get('isChanged')).lower() in ('true', '1') else '',
            'attach': str(b.get('attachmentCount') or ('1' if str(b.get('hasAttachment')).lower() == 'true' else '')),
            'index': str(idx),
        })
    out.sort(key=lambda x: (x['time'], x['index']), reverse=True)
    return rows is not None, out


def calendar(now):
    body = {'startDate': now.strftime('%Y-%m-%d'), 'endDate': (now + dt.timedelta(days=60)).strftime('%Y-%m-%d'), 'memberTypes': ['IGS'],
            'mkkMemberOidList': [], 'disclosureClass': '', 'subjects': [], 'mainSector': '', 'sector': '', 'subSector': '', 'market': '',
            'index': '', 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False}
    hdr = {'Origin': 'https://kap.org.tr', 'Referer': 'https://kap.org.tr/tr/beklenen-bildirim-sorgu'}
    S.headers.update(hdr)
    rows = call('POST', 'https://kap.org.tr/tr/api/expected-disclosure-inquiry/company', body)
    S.headers.update({'Origin': BASE, 'Referer': BASE + '/tr/bildirim-sorgu'})
    out = []
    for r in rows or []:
        s, e = parse_dt(r.get('startDate')), parse_dt(r.get('endDate'))
        out.append({
            'start': s.strftime('%Y-%m-%d') if s else clean(r.get('startDate')),
            'end': e.strftime('%Y-%m-%d') if e else clean(r.get('endDate')),
            'code': clean(r.get('stockCode') or r.get('stockCodes')).replace(' ', ''),
            'company': clean(r.get('kapTitle') or r.get('memberTitle') or r.get('kapMemberTitle') or r.get('companyTitle')),
            'subject': clean(r.get('subject')),
            'period': ' '.join(x for x in (clean(r.get('year')), clean(r.get('ruleTypeTerm') or r.get('ruleType'))) if x),
        })
    out.sort(key=lambda x: (x['end'], x['code']))
    return rows is not None, out


def main():
    now = dt.datetime.now(TZ)
    stamp = now.strftime('%Y-%m-%d %H:%M') + ' Istanbul'
    cos = companies()
    print(f'companies: {len(cos)}')
    ok, rows = disclosures(now)
    if ok and rows:
        for r in rows:
            if not r['company'] and r['code']:
                r['company'] = cos.get(r['code'].split(',')[0], {}).get('title', '')
        write('kap_api.txt', {'source': 'KAP www.kap.org.tr (disclosure/members/byCriteria, BIST şirketleri)', 'window': f'son {DAYS} gün', 'updated': stamp},
              ['time', 'code', 'company', 'subject', 'summary', 'class', 'category', 'period', 'late', 'corrective', 'attach', 'index'], rows)
    else:
        print('kap_api: no data, old file kept', file=sys.stderr)
    ok, cal = calendar(now)
    if ok and cal:
        by_title = {}
        for c, v in cos.items():
            by_title.setdefault(v['title'].upper(), []).append(c)
        for r in cal:
            if not r['code'] and r['company']:
                r['code'] = ','.join(by_title.get(r['company'].upper(), []))
        write('kap_cal.txt', {'source': 'KAP beklenen bildirimler (expected-disclosure-inquiry)', 'window': 'önümüzdeki 60 gün', 'updated': stamp},
              ['start', 'end', 'code', 'company', 'subject', 'period'], cal)
    else:
        print('kap_cal: no data, old file kept', file=sys.stderr)


if __name__ == '__main__':
    main()
