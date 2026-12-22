#!/usr/bin/env python3
"""Lira bonds and bills of Turkish companies and banks for FIXED INCOME > CORP, from the issuers' own KAP filings.

Runs on GitHub Actions (.github/workflows/corpbond.yml). Every issue, coupon and redemption is announced on KAP with the form
"Pay Dışında Sermaye Piyasası Aracı İşlemlerine İlişkin Bildirim (Faiz İçeren)", which repeats the terms of the security:
ISIN, maturity, amount, fixed rate or reference + spread, coupon plan, issuer rating. The list of filings comes from the same
endpoint as scripts/kap.py, the form from the filing's page. Newest filing of an ISIN wins, so a few weeks of filings rebuild
nearly the whole market. These are issue terms, not market prices: KAP has none.
Missed payments and maturities changed by bondholders' meetings (BASK) are collected from the filings' summaries.
Writes data/corpbond.txt (JSON) and data/corpbond_seen.json (filings already read; not part of the page).
"""
import datetime as dt
import json
import re
import sys
import time

from bs4 import BeautifulSoup

import kap

OUT, SEEN = kap.DATA / 'corpbond.txt', kap.DATA / 'corpbond_seen.json'
FORM = 'Pay Dışında Sermaye Piyasası Aracı İşlemlerine İlişkin Bildirim (Faiz İçeren)'
BACK, LIMIT = 105, 330      # days of filings to cover, pages to read in one run
ISIN = re.compile(r'\bTR[A-Z][A-Z0-9]{8}\d\b')
MISS = re.compile(r'gerçekleşmeyen|yapılamamış|ödenememiş|ödenemeyen|temerrüt|temerrüd', re.I)
BASK = re.compile(r'\bbask\b|borçlanma aracı sahipleri kurulu', re.I)
FIELDS = {'Bildirim Konusu': 'topic', 'Türü': 'type', 'Vade Tarihi': 'mat', 'Vade (Gün Sayısı)': 'days', 'Satış Şekli': 'sale', 'Satışı Gerçekleştirilen Nominal Tutar': 'amt',
          'Vade Başlangıç Tarihi': 'start', 'Satışın Tamamlanma Tarihi': 'sold', 'İhraç Fiyatı': 'px', 'Faiz Oranı Türü': 'kind', 'Değişken Faiz Referansı': 'ref', 'Ek Getiri (%)': 'spr',
          'Faiz Oranı - Yıllık Basit (%)': 'simple', 'Faiz Oranı - Yıllık Bileşik (%)': 'comp', 'ISIN Kodu': 'isin', 'Kupon Sayısı': 'n', 'Döviz Cinsi': 'ccy', 'Kupon Ödeme Sıklığı': 'freq',
          'İhraççının Derecelendirme Notu var mı?': 'rated', 'Derecelendirme Notunu Veren Kuruluş': 'agency', 'Derecelendirme Notu': 'rating', 'Notun Verilme Tarihi': 'rdate', 'Yatırım Yapılabilir Seviyede mi?': 'ig'}
NUMS, DATES = ('days', 'amt', 'px', 'spr', 'simple', 'comp', 'n'), ('mat', 'start', 'sold', 'rdate')


def squash(s):
    return re.sub(r'\s+', ' ', (s or '').replace('\xa0', ' ')).strip()


def low(s):
    return s.replace('İ', 'i').replace('I', 'ı').lower()


def num(s):
    s = squash(s).replace('%', '')
    if not re.fullmatch(r'-?[\d.,]+', s):
        return None
    if ',' in s:
        s = s.replace('.', '').replace(',', '.')
    elif re.fullmatch(r'\d{1,3}(\.\d{3})+', s):
        s = s.replace('.', '')
    try:
        return float(s)
    except ValueError:
        return None


def day(s):
    m = re.fullmatch(r'(\d{2})[./](\d{2})[./](\d{4})', squash(s))
    return f'{m[3]}-{m[2]}-{m[1]}' if m else None


def markup(html):
    """The form as HTML: in the page itself, or inside the script strings a Next.js page streams it in."""
    if 'ISIN Kodu' in re.sub(r'<script.*?</script>', '', html, flags=re.S):
        return html
    parts = []
    for s in re.findall(r'self\.__next_f\.push\(\[1,\s*("(?:[^"\\]|\\.)*")\]\)', html):
        try:
            parts.append(json.loads(s))
        except ValueError:
            pass
    t = ''.join(parts)
    if '\\u003c' in t or '\\"' in t:
        t = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m[1], 16)), t).replace('\\"', '"').replace('\\n', ' ')
    return t


def parse(html):
    soup = BeautifulSoup(markup(html), 'html.parser')
    for t in soup(['script', 'style']):
        t.decompose()
    for t in soup.select('.content-en'):
        t.decompose()
    tok = [x for x in (squash(s) for s in soup.stripped_strings) if x]
    norm = {squash(k).rstrip(' ?'): v for k, v in FIELDS.items()}
    lab = lambda x: norm.get(x.rstrip(' ?:*'))
    o, plan = {}, False
    for i, x in enumerate(tok):
        if x.startswith('Sermaye Piyasası Aracının İtfa Planı') or x == 'Kupon Sıra No':
            plan = True      # the coupon table repeats two rate labels as column heads
        k = lab(x)
        if not k or k in o or i + 1 >= len(tok) or (plan and k in ('simple', 'comp')):
            continue
        v = tok[i + 1]
        if not lab(v):
            o[k] = v
    for k in NUMS:
        if k in o:
            o[k] = num(o[k])
    for k in DATES:
        if k in o:
            o[k] = day(o[k])
    cp, head, rh = [], None, None
    for tr in soup.find_all('tr'):
        td = tr.find_all(['td', 'th'], recursive=False)
        if any(c.find('table') for c in td):
            continue
        c = [squash(x.get_text(' ')) for x in td]
        if c and c[0].startswith('Kupon Sıra No'):
            head = c
        elif head and c and re.fullmatch(r'\d{1,3}', c[0]) and len(c) >= 5:
            g = lambda name: next((c[i] for i, h in enumerate(head) if i < len(c) and h.startswith(name)), '')
            cp.append([int(c[0]), day(g('Ödeme Tarihi')), num(g('Faiz Oranı - Dönemsel')), num(g('Faiz Oranı - Yıllık Basit')), num(g('Faiz Oranı - Yıllık Bileşik')), 1 if g('Ödemesi Gerçekleştirildi').startswith('Evet') else 0])
        elif c and c[0].startswith('Derecelendirme Notunu Veren') and len(c) >= 3:
            rh = c                       # rating table laid out in columns: the values are in the next row
        elif rh and len(c) >= 3:
            for h, v in zip(rh, c):
                k = lab(h)
                if k:
                    o[k] = day(v) if k == 'rdate' else v
            rh = None
        elif head and c and c[0].startswith('Anapara'):
            o['paid'] = 1 if c[-1].startswith('Evet') else 0
            head = None
    o['cp'] = cp
    return o


def listing(now):
    out = {}
    for k in range(0, BACK, 7):
        to = now - dt.timedelta(days=k)
        frm = to - dt.timedelta(days=6)
        rows = None
        for mt in ('IGS', ''):
            body = {'fromDate': frm.strftime('%Y-%m-%d'), 'toDate': to.strftime('%Y-%m-%d'), 'memberType': mt, 'mkkMemberOidList': [], 'inactiveMkkMemberOidList': [], 'disclosureClass': '',
                    'subjectList': [], 'isLate': '', 'mainSector': '', 'sector': '', 'subSector': '', 'marketOid': '', 'index': '', 'bdkReview': '',
                    'bdkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []}
            rows = kap.call('POST', kap.BASE + '/tr/api/disclosure/members/byCriteria', body)
            if rows:
                break
        n = 0
        for r in rows or []:
            b = r.get('disclosureBasic') if isinstance(r.get('disclosureBasic'), dict) else r
            idx, t = b.get('disclosureIndex'), kap.parse_dt(b.get('publishDate'))
            if not idx or not t:
                continue
            subj, summ = kap.clean(b.get('subject') or b.get('title')), kap.clean(b.get('summary'))
            form, miss, bask = subj == FORM, bool(MISS.search(low(summ)) or MISS.search(low(subj))), bool(BASK.search(low(summ)))
            if form or miss or bask:
                n += 1
                out[int(idx)] = {'d': t.strftime('%Y-%m-%d'), 'code': kap.clean(b.get('stockCodes') or b.get('stockCode')).replace(' ', '').split(',')[0],
                                 'co': kap.clean(b.get('companyTitle') or b.get('memberTitle') or b.get('kapTitle')), 'sum': summ, 'form': form, 'miss': miss, 'bask': bask}
        print(f'list {frm:%d.%m}-{to:%d.%m}: {len(rows or [])} filings, {n} kept')
    return out


def main():
    now = dt.datetime.now(kap.TZ)
    today = now.strftime('%Y-%m-%d')
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    bonds, ev = {b['isin']: b for b in old.get('bonds', [])}, {e['idx']: e for e in old.get('events', [])}
    seen = set(json.loads(SEEN.read_text())) if SEEN.exists() else set()
    L = listing(now)
    if not L:
        print('no filings listed', file=sys.stderr)
        return
    done = bad = 0
    for idx in sorted(L, reverse=True):
        f = L[idx]
        if idx in seen:
            continue
        known = ISIN.findall(f['sum'])
        if f['form'] and not f['miss'] and not f['bask'] and known and all(i in bonds and bonds[i]['idx'] > idx for i in known):
            seen.add(idx)       # an older filing about a bond already read
            continue
        if done >= LIMIT:
            break
        done += 1
        time.sleep(0.5)
        try:
            r = kap.S.get(f'{kap.BASE}/tr/Bildirim/{idx}', headers={'Accept': 'text/html'}, timeout=40)
            r.raise_for_status()
            o = parse(r.text)
        except Exception as e:  # noqa: BLE001
            print(f'  {idx}: {e}', file=sys.stderr)
            bad += 1
            if bad > 25:
                break
            continue
        isin = o.get('isin') or ''
        if not ISIN.fullmatch(isin):
            isin = known[0] if len(known) == 1 else ''
        if f['miss'] or f['bask']:
            ev[idx] = {'idx': idx, 'd': f['d'], 'co': f['co'], 'code': f['code'], 'k': 'missed' if f['miss'] else 'meeting', 'sum': f['sum'], 'isin': isin or (known[0] if known else '')}
        if isin and o.get('mat'):
            b = bonds.get(isin)
            if not b or idx > b['idx']:
                keep = {k: v for k, v in o.items() if v not in (None, '', [])}
                if b:       # a later form can leave out what an earlier one had
                    keep = {**{k: v for k, v in b.items() if k in FIELDS.values()}, **keep}
                bonds[isin] = dict(keep, isin=isin, idx=idx, d=f['d'], co=f['co'], code=f['code'])
        elif f['form'] and bad < 4:
            bad += 1
            t = markup(r.text)
            i = t.find('ISIN')
            print(f'  {idx}: no terms read; page {len(r.text)} chars, form {len(t)}, near ISIN: {t[max(0, i - 200):i + 300]!r}', file=sys.stderr)
        seen.add(idx)
    lim = (now - dt.timedelta(days=30)).strftime('%Y-%m-%d')
    B = sorted((b for b in bonds.values() if (b.get('mat') or '') >= lim), key=lambda b: b['mat'])
    cut = (now - dt.timedelta(days=370)).strftime('%Y-%m-%d')
    E = sorted((e for e in ev.values() if e['d'] >= cut), key=lambda e: -e['idx'])
    if not B:
        print('nothing parsed, files left alone', file=sys.stderr)
        return
    OUT.write_text(json.dumps({'asof': now.strftime('%Y-%m-%d %H:%M'), 'source': 'KAP www.kap.org.tr, issuers’ filings', 'from': (now - dt.timedelta(days=BACK)).strftime('%Y-%m-%d'), 'left': sum(1 for i in L if i not in seen), 'bonds': B, 'events': E}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    SEEN.write_text(json.dumps(sorted(i for i in seen if i in L)), encoding='utf-8')
    live = [b for b in B if b['mat'] >= today]
    print(f'pages read {done}, failed {bad}; bonds {len(B)} (live {len(live)}), floating with spread {sum(1 for b in live if b.get("spr") is not None)}, fixed with rate {sum(1 for b in live if b.get("comp") or b.get("simple"))}, '
          f'rated {sum(1 for b in live if b.get("rating"))}, coupons {sum(1 for b in live if b.get("cp"))}; events {len(E)}; still to read {sum(1 for i in L if i not in seen)}')
    for b in live[:2] + live[-2:]:
        print(json.dumps(b, ensure_ascii=False)[:700])


if __name__ == '__main__':
    main()
