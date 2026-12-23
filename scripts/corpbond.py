#!/usr/bin/env python3
"""Lira bonds, bills and lease certificates of Turkish companies and banks for FIXED INCOME > CORP, from the issuers' own KAP filings.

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
FORMS = {f'Pay Dışında Sermaye Piyasası Aracı İşlemlerine İlişkin Bildirim ({x})' for x in ('Faiz İçeren', 'Faizsiz')}     # the second one is lease certificates (sukuk)
BACK, LIMIT, PAUSE = 105, 360, 3.0   # days of filings to cover; pages to read in one run; seconds between pages (KAP answers 429 to anything faster)
ISIN = re.compile(r'\bTR[A-Z][A-Z0-9]{8}\d\b')
MISS = re.compile(r'gerçekleşmeyen (?:itfa|kupon|getiri|anapara|ödeme)|(?:ödeme|itfa).{0,120}yapılamamış|ödenememiş|ödenemeyen')
DEFR = re.compile(r'(?:derecelendirme|not).{0,120}temerrüt|temerrüt.{0,60}(?:derecelendirme|not)')
BASK = re.compile(r'\bbask\b|borçlanma aracı sahipleri kurulu')
NOISE = re.compile(r'TAKAS VE SAKLAMA|MERKEZİ KAYIT|BORSA İSTANBUL')   # their notices are about share lending or repeat the issuers' own filings
FIELDS = {'Bildirim Konusu': 'topic', 'Türü': 'type', 'Vade Tarihi': 'mat', 'Vade (Gün Sayısı)': 'days', 'Satış Şekli': 'sale', 'Satışı Gerçekleştirilen Nominal Tutar': 'amt',
          'Vade Başlangıç Tarihi': 'start', 'Satışın Tamamlanma Tarihi': 'sold', 'İhraç Fiyatı': 'px', 'Faiz Oranı Türü': 'kind', 'Değişken Faiz Referansı': 'ref', 'Ek Getiri (%)': 'spr',
          'Faiz Oranı - Yıllık Basit (%)': 'simple', 'Faiz Oranı - Yıllık Bileşik (%)': 'comp', 'ISIN Kodu': 'isin', 'Kupon Sayısı': 'n', 'Döviz Cinsi': 'ccy', 'Kupon Ödeme Sıklığı': 'freq',
          'İhraççının Derecelendirme Notu var mı?': 'rated', 'Derecelendirme Notunu Veren Kuruluş': 'agency', 'Derecelendirme Notu': 'rating', 'Notun Verilme Tarihi': 'rdate', 'Yatırım Yapılabilir Seviyede mi?': 'ig'}
# the lease certificate form says return (getiri, kâr payı) where the bond form says interest
ALIKE = [(re.compile(p), k) for p, k in ((r'(Getiri|Kar Payı|Kâr Payı|Kira).{0,20} (Oranı )?Türü$', 'kind'), (r'Değişken .{0,30}Referansı$', 'ref'), (r'Ek Getiri.{0,12}$', 'spr'),
         (r'(Getiri|Kar Payı|Kâr Payı|Kira).{0,20}Yıllık Basit.{0,8}$', 'simple'), (r'(Getiri|Kar Payı|Kâr Payı|Kira).{0,20}Yıllık Bileşik.{0,8}$', 'comp'), (r'(Fon Kullanıcısı|Kaynak Kuruluş)( ?/.{0,30}| Unvanı| Ünvanı)?$', 'who'))]
NUMS, DATES = ('days', 'amt', 'px', 'spr', 'simple', 'comp', 'n'), ('mat', 'start', 'sold', 'rdate')


def event(co, summ):
    """missed: a payment not made; rating: an agency's default grade; meeting: holders called to change the schedule; off: that meeting dropped."""
    t = low(summ)
    if NOISE.search(co):
        return None
    if MISS.search(t):
        return 'missed'
    if DEFR.search(t):
        return 'rating'
    if BASK.search(t):
        return 'off' if 'yapılmaması' in t else 'meeting'
    return None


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
    lab = lambda x: norm.get(x.rstrip(' ?:*')) or (next((k for p, k in ALIKE if p.match(x.rstrip(' ?:*'))), None) if len(x) < 70 else None)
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
            g = lambda name: next((c[i] for i, h in enumerate(head) if i < len(c) and (name in h if name[0] == ' ' else h.startswith(name))), '')
            cp.append([int(c[0]), day(g('Ödeme Tarihi')), num(g(' Dönemsel')), num(g(' Yıllık Basit')), num(g(' Yıllık Bileşik')), 1 if g('Ödemesi Gerçekleştirildi').startswith('Evet') else 0])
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
    o['v'] = 2                            # version of this reader: older entries of lease certificates are read again
    o['tok'] = tok
    return o


def window(frm, to):
    """Filings of a date window. The endpoint returns at most 2,000 rows, so a full answer is split in two."""
    rows = None
    for mt in ('IGS', ''):
        body = {'fromDate': frm.strftime('%Y-%m-%d'), 'toDate': to.strftime('%Y-%m-%d'), 'memberType': mt, 'mkkMemberOidList': [], 'inactiveMkkMemberOidList': [], 'disclosureClass': '',
                'subjectList': [], 'isLate': '', 'mainSector': '', 'sector': '', 'subSector': '', 'marketOid': '', 'index': '', 'bdkReview': '',
                'bdkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False, 'srcCategory': '', 'disclosureIndexList': []}
        rows = kap.call('POST', kap.BASE + '/tr/api/disclosure/members/byCriteria', body)
        if rows:
            break
    if rows and len(rows) >= 2000 and to > frm:
        mid = frm + (to - frm) / 2
        mid = mid.replace(hour=0, minute=0, second=0, microsecond=0)
        return window(frm, mid) + window(mid + dt.timedelta(days=1), to)
    return rows or []


def listing(now):
    out, now = {}, now.replace(hour=0, minute=0, second=0, microsecond=0)
    for k in range(0, BACK, 5):
        to = now - dt.timedelta(days=k)
        frm = to - dt.timedelta(days=4)
        rows, n = window(frm, to), 0
        for r in rows:
            b = r.get('disclosureBasic') if isinstance(r.get('disclosureBasic'), dict) else r
            idx, t = b.get('disclosureIndex'), kap.parse_dt(b.get('publishDate'))
            if not idx or not t:
                continue
            subj, summ = kap.clean(b.get('subject') or b.get('title')), kap.clean(b.get('summary'))
            co = kap.clean(b.get('companyTitle') or b.get('memberTitle') or b.get('kapTitle'))
            form, k = subj in FORMS, event(co, summ)
            if form or k:
                n += 1
                out[int(idx)] = {'d': t.strftime('%Y-%m-%d'), 'code': kap.clean(b.get('stockCodes') or b.get('stockCode')).replace(' ', '').split(',')[0],
                                 'co': co, 'sum': summ, 'form': form, 'ev': k}
        print(f'list {frm:%d.%m}-{to:%d.%m}: {len(rows)} filings, {n} kept')
    return out


def page(idx):
    """A filing's page; None when KAP keeps answering 429, and the run then stops until the next schedule."""
    for wait in (90, 0):
        r = kap.S.get(f'{kap.BASE}/tr/Bildirim/{idx}', headers={'Accept': 'text/html'}, timeout=40)
        if r.status_code != 429:
            r.raise_for_status()
            return r.text
        time.sleep(wait)
    return None


def main():
    now = dt.datetime.now(kap.TZ)
    today = now.strftime('%Y-%m-%d')
    old = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    bonds, ev = {b['isin']: b for b in old.get('bonds', [])}, {e['idx']: dict(e, k=event(e['co'], e['sum'])) for e in old.get('events', []) if event(e['co'], e['sum'])}
    seen = set(json.loads(SEEN.read_text())) if SEEN.exists() else set()
    L = listing(now)
    if not L:
        print('no filings listed', file=sys.stderr)
        return
    done = bad = foreign = shown = 0
    redo = {b['idx'] for b in bonds.values() if b['isin'].startswith('TRD') and b.get('v') != 2}
    seen -= redo
    first = lambda i: (not L[i]['ev'], not any(k not in bonds for k in ISIN.findall(L[i]['sum'])), -i)   # events, then bonds not read yet, then the rest; newest first
    for idx in sorted(L, key=first):
        f = L[idx]
        if idx in seen:
            continue
        known = ISIN.findall(f['sum'])
        if f['form'] and not f['ev'] and known and all(i in bonds and bonds[i]['idx'] > idx for i in known):
            seen.add(idx)       # an older filing about a bond already read
            continue
        if done >= LIMIT:
            break
        done += 1
        time.sleep(PAUSE)
        try:
            html = page(idx)
            if html is None:
                print(f'  KAP rate limit after {done} pages, the rest waits for the next run', file=sys.stderr)
                break
            o = parse(html)
            tok = o.pop('tok')
            if 'Kira Sertifikası' in (o.get('type') or '') and shown < 2:
                shown += 1      # field names of the form, to check the reader against
                print(f'  form {idx}: ' + ' ¦ '.join(tok)[:5200])
        except Exception as e:  # noqa: BLE001
            print(f'  {idx}: {e}', file=sys.stderr)
            bad += 1
            if bad > 25:
                break
            continue
        isin = o.get('isin') or ''
        if isin and not isin.startswith('TR'):
            foreign += 1        # bonds sold abroad: not lira bonds of this table
            seen.add(idx)
            continue
        if not ISIN.fullmatch(isin):
            isin = known[0] if len(known) == 1 else ''
        if f['ev']:
            ev[idx] = {'idx': idx, 'd': f['d'], 'co': f['co'], 'code': f['code'], 'k': f['ev'], 'sum': f['sum'], 'isin': isin or (known[0] if known else '')}
        if isin and o.get('mat'):
            b = bonds.get(isin)
            if not b or idx > b['idx'] or idx in redo:
                keep = {k: v for k, v in o.items() if v not in (None, '', [])}
                if b:       # a later form can leave out what an earlier one had
                    keep = {**{k: v for k, v in b.items() if k in FIELDS.values() or k == 'who'}, **keep}
                bonds[isin] = dict(keep, isin=isin, idx=idx, d=f['d'], co=f['co'], code=f['code'])
        elif f['form'] and not f['ev'] and bad < 4:
            bad += 1
            t = markup(html)
            i = t.find('ISIN')
            print(f'  {idx}: no terms read; page {len(html)} chars, form {len(t)}, near ISIN: {t[max(0, i - 200):i + 300]!r}', file=sys.stderr)
        seen.add(idx)
    lim = (now - dt.timedelta(days=30)).strftime('%Y-%m-%d')
    B = sorted((b for b in bonds.values() if (b.get('mat') or '') >= lim), key=lambda b: b['mat'])
    old_cp = (now - dt.timedelta(days=200)).strftime('%Y-%m-%d')
    for b in B:             # the page needs the last coupons and the coming ones
        b['cp'] = [c for c in b.get('cp', []) if (c[1] or '') >= old_cp][:8]
    cut = (now - dt.timedelta(days=370)).strftime('%Y-%m-%d')
    E = sorted((e for e in ev.values() if e['d'] >= cut), key=lambda e: -e['idx'])
    if not B:
        print('nothing parsed, files left alone', file=sys.stderr)
        return
    OUT.write_text(json.dumps({'asof': now.strftime('%Y-%m-%d %H:%M'), 'source': 'KAP www.kap.org.tr, issuers’ filings', 'from': (now - dt.timedelta(days=BACK)).strftime('%Y-%m-%d'), 'left': sum(1 for i in L if i not in seen), 'bonds': B, 'events': E}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    SEEN.write_text(json.dumps(sorted(i for i in seen if i in L)), encoding='utf-8')
    live = [b for b in B if b['mat'] >= today]
    print(f'pages read {done}, failed {bad}, sold abroad {foreign}; bonds {len(B)} (live {len(live)}), floating with spread {sum(1 for b in live if b.get("spr") is not None)}, fixed with rate {sum(1 for b in live if b.get("comp") or b.get("simple"))}, '
          f'lease certificates {sum(1 for b in live if b['isin'].startswith('TRD'))} (with originator {sum(1 for b in live if b.get('who'))}), rated {sum(1 for b in live if b.get("rating"))}, coupons {sum(1 for b in live if b.get("cp"))}; events {len(E)}; still to read {sum(1 for i in L if i not in seen)}')
    for b in live[:2] + live[-2:]:
        print(json.dumps(b, ensure_ascii=False)[:700])


if __name__ == '__main__':
    main()
