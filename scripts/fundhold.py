#!/usr/bin/env python3
"""Fund portfolios (holdings) from the KAP "Portföy Dağılım Raporu" disclosures, for Funds & ETFs › FHLD.

Every TEFAS fund files a portfolio-distribution report on KAP (monthly; many hedge funds weekly). The report is a PDF
attachment; most follow the SPK template ("III- FON PORTFÖY DEĞERİ TABLOSU"): one row per security with ISIN /
stock code, nominal, price, total value and the weight in the fund (last column, % of fund total value).

  1. list the reports of the last DAYS days (KAP api/disclosure/funds/byCriteria, in weekly windows)
  2. keep the latest report per fund that is in the TEFAS universe (data/fund_all.txt)
  3. download only reports newer than the stored ones (data/fund_hold.json keeps the disclosure index per fund)
  4. parse the PDF text (pdfplumber): section headings give the asset class, each row gives code / ISIN, name, value, weight

Outputs
  data/fund_hold.json      {"updated":..., "funds": {CODE: {"idx", "date", "period", "nav", "title", "rows": [[class, code, isin, name, weight, value], ...]}}}
                           loaded by the page on demand (not embedded in index.html: several MB)
  data/fund_hold_top.txt   BIST stocks held by funds: total value, number of funds, top holders (embedded, small)
Image-only (scanned) PDFs and unusual layouts give no rows; they are counted in the log and listed as "okunamadı".
"""
import datetime as dt
import io
import json
import pathlib
import re
import sys
import time

import requests

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import kap  # noqa: E402  (session with KAP headers)

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
OUT = D / 'fund_hold.json'
TOP = D / 'fund_hold_top.txt'
TZ = dt.timezone(dt.timedelta(hours=3))
DAYS = 40
MAX_NEW = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 4000
BUDGET = 100 * 60  # seconds for downloads in one run

STRONG = re.compile(r'^([A-Z]\)|[IVX]+\)|HİSSE |HISSE |Y\.FON|BORSA Y\.|DÖVİZ|DÖVIZ|T\.REPO|TERS REPO|MEVDUAT|TPP|BPP|FUTURES|VIOP|VİOP|ÖZEL SEKTÖR|DEVLET TAHV|HAZİNE BONO|KİRA SERT|EUROBOND|ÖDÜNÇ|OPSİYON|VARANT|BORÇLANMA|PAY SENET|HİSSE SENET)', re.I)
ISIN = re.compile(r'\b([A-Z]{2}[A-Z0-9]{9}[0-9])\b')
NUM = re.compile(r'^-?[\d.,]+%?$')
CCY = {'TL', 'TRY', 'USD', 'EUR', 'GBP', 'CHF', 'JPY', 'XAU', 'CNY', 'AUD', 'CAD', 'SAR', 'AED', 'RUB', 'DKK', 'SEK', 'NOK', 'KWD', 'QAR'}
SKIPROW = ('GRUP TOPLAMI', 'ARA GRUP', 'TOPLAM', 'FON PORTFÖY DEĞERİ', 'FON TOPLAM DEĞERİ', 'BORÇLAR', 'ALACAKLAR', 'NET VARLIK', 'DİĞER VARLIK')

CLASSES = [  # (pattern on a heading line, class) — order matters
    (r'BORSA YATIRIM FON|\bBYF\b|BORSA Y\.FON', 'BYF'),
    (r'YATIRIM FON|FON SEPET|KATILMA PAY|\bFONLAR\b|Y\.FON', 'Fon'),
    (r'^DÖVİZ$|^DÖVIZ$|^DOVIZ$', 'Döviz'),
    (r'ÖDÜNÇ|ODUNC', 'Ödünç verilen'),
    (r'YABANCI.*(HİSSE|PAY)|(HİSSE|HISSE).*YABANCI|FOREIGN EQUITY|YABANCI MENKUL', 'Yabancı menkul'),
    (r'HİSSE|^\s*[A-Z]\)?\.?\s*PAY\b|^PAYLAR|PAY SENED', 'Hisse'),
    (r'KİRA SERTİFİKA|KIRA SERTIFIKA|SUKUK', 'Kira sertifikası'),
    (r'DEVLET TAHVİL|DEVLET TAHVIL|HAZİNE BONO|HAZINE BONO|DİBS|KAMU BORÇ|KAMU BORC', 'Devlet borçlanma'),
    (r'EUROBOND|DIŞ BORÇLANMA|DIS BORCLANMA|YABANCI BORÇLANMA', 'Eurobond'),
    (r'ÖZEL SEKTÖR|OZEL SEKTOR|FİNANSMAN BONO|FINANSMAN BONO|VDMK|VARLIĞA DAYALI|VARLIGA DAYALI|\bGES\b|\bGOS\b|TAHV[İI]L|\bBONO\b|BORÇLANMA ARAÇ|BORCLANMA ARAC', 'Özel sektör borçlanma'),
    (r'TERS REPO|T\.REPO|^\s*REPO|REPO[- ]', 'Repo'),
    (r'MEVDUAT|KATILIM HESAB', 'Mevduat'),
    (r'ALTIN|DEĞERLİ MADEN|DEGERLI MADEN|KIYMETLİ MADEN|GÜMÜŞ', 'Değerli maden'),
    (r'\bTPP\b|\bBPP\b|PARA PİYASASI|TAKASBANK', 'Para piyasası'),
    (r'VARANT|OPSİYON|OPSIYON|VİOP|VIOP|VADELİ İŞLEM|TÜREV|TUREV|FUTURES|FORWARD|SWAP', 'Türev'),
]


def classify_heading(line):
    u = line.upper()
    for pat, c in CLASSES:
        if re.search(pat, u):
            return c
    return None


def class_from_isin(isin, cur):
    if not isin:
        return cur
    if isin.startswith(('TRT', 'TRB')):
        return 'Devlet borçlanma'
    if isin.startswith('TRD'):
        return 'Kira sertifikası' if cur == 'Kira sertifikası' else cur or 'Devlet borçlanma'
    if isin.startswith('XS'):
        return 'Eurobond'
    if not isin.startswith('TR') and cur in (None, 'Hisse'):
        return 'Yabancı menkul'
    return cur


def number_style(text):
    """'tr' when the document writes 1.234,56; 'en' for 1,234.56."""
    tr = len(re.findall(r'\d\.\d{3},\d{2}\b', text)) + len(re.findall(r'\b\d+,\d{2}\b(?![.,]\d)', text))
    en = len(re.findall(r'\d,\d{3}\.\d{2}\b', text)) + len(re.findall(r'\b\d+\.\d{2}\b(?![.,]\d)', text))
    return 'tr' if tr >= en else 'en'


def tonum(tok, style):
    t = tok.strip().rstrip('%').replace('%', '')
    if not re.fullmatch(r'-?[\d.,]+', t) or not re.search(r'\d', t):
        return None
    if style == 'tr':
        t = t.replace('.', '').replace(',', '.')
    else:
        t = t.replace(',', '')
    try:
        return float(t)
    except ValueError:
        return None


def header_value(text, pat, style):
    m = re.search(pat + r'\s*:?\s*(-?[\d.,]+)', text, re.I)
    return tonum(m.group(1), style) if m else None


def parse_pdf(blob, known):
    """-> dict(nav, rows=[[class, code, isin, name, weight, value]]) or None when the text cannot be read."""
    import pdfplumber
    i = blob.find(b'%PDF')
    if i < 0:
        return None
    with pdfplumber.open(io.BytesIO(blob[i:])) as pdf:
        pages = [(p.extract_text() or '') for p in pdf.pages[:40]]
    text = '\n'.join(pages)
    if len(text.strip()) < 200:
        return {'scan': True, 'rows': []}
    style = number_style(text)
    nav = header_value(text, r'(?:Toplam Değer\s*/\s*Net Varlık Değeri|FON TOPLAM DEĞERİ|Net Varlık Değeri|NET VARLIK DEĞERİ)', style)
    # start at the portfolio table
    U = text.upper()
    m = re.search(r'PORTF[ÖO]Y DE[ĞG]ER[İI][^\n]{0,20}\n?\s*TABLOSU|DE[ĞG]ER[İI] TABLOSU', U)
    k = m.start() if m else -1
    if k < 0:
        return {'nav': nav, 'rows': [], 'sum': 0, 'style': style}
    e = [x for x in (U.find('TOPLAM DEĞERİ TABLOSU', k + 10), U.find('TOPLAM DEGERI TABLOSU', k + 10), U.find('PORTFÖYDEN SATIŞLAR', k), U.find('PORTFÖYE ALIŞLAR', k)) if x > 0]
    body = text[k:min(e)] if e else text[k:]
    title = (text.split('\n', 1)[0] or '').strip()
    lines = [l.strip() for l in body.split('\n') if l.strip() and l.strip() != title and not re.fullmatch(r'[A-Za-zÇĞİÖŞÜçğıöşü]+-\d{4}|\d{2}/\d{2}/\d{4} - \d{2}/\d{2}/\d{4}|\d{2}/\d{2}/\d{4} \d{2}:\d{2}', l.strip())]
    rows, cur, last, fresh = [], None, None, True
    for n, line in enumerate(lines):
        toks = [t for t in line.split() if t != '%']
        nums = []
        for t in reversed(toks):  # trailing run of numbers
            v = tonum(t, style)
            if v is None:
                break
            nums.append(v)
        nums.reverse()
        up = line.upper()
        if len(nums) < 3:
            if any(s in up for s in ('GRUP TOPLAMI', 'TOPLAMI', 'VADEYE', 'GÖRE)', 'CİNSİ')):
                fresh, last = True, None
                continue
            if not re.search(r'\d{2}[./]\d{2}[./]\d{2,4}', line) and len(line) < 60 and not ISIN.search(line) and (fresh or STRONG.match(line)):
                c = classify_heading(line)
                if c:
                    cur, last = c, None
                    continue
            if last is not None and not ISIN.search(line) and not re.search(r'\d', line) and len(last[3]) < 60:
                last[3] = (last[3] + ' ' + line).strip()  # wrapped issuer name
            elif last is not None and not last[2]:
                m = ISIN.search(line)
                if m:
                    last[2] = m.group(1)
            continue
        if any(s in up for s in SKIPROW) or up.startswith(('VADEYE', 'MENKUL', 'GÜN ', 'CİNSİ')):
            last, fresh = None, True
            continue
        if not any(re.search(r'[A-Za-zÇĞİÖŞÜçğıöşü]{2}', t) for t in toks):
            continue  # a wrapped line of numbers only
        fresh = False
        # weights: trailing numbers ≤ 100 (group %, FPD %, FTD %); value: the number before them
        pct = []
        for v in reversed(nums):
            if abs(v) <= 100.5 and len(pct) < 3:
                pct.append(v)
            else:
                break
        if not pct:
            continue
        w = pct[0]
        rest = nums[:len(nums) - len(pct)]
        val = rest[-1] if rest else None
        m = ISIN.search(line)
        isin = m.group(1) if m else ''
        code = ''
        for t in toks:
            tt = re.sub(r'\.E$', '', t.strip('()').upper())
            if tt in known and tt not in CCY:
                code = tt
                break
        if not code and len(toks) > 1 and toks[1] in CCY and re.fullmatch(r'[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ0-9.]{1,9}', toks[0]) and toks[0] not in CCY and not ISIN.fullmatch(toks[0]):
            code = toks[0]
        # name: words between the code/currency and the first number
        words = []
        for t in toks:
            if tonum(t, style) is not None or re.fullmatch(r'\d{1,2}[./]\d{1,2}[./]\d{2,4}.*', t):
                if words:
                    break
                continue
            if t in CCY or re.sub(r'\.E$', '', t) == code or ISIN.fullmatch(t) or t in ('0',):
                continue
            words.append(t)
        name = ' '.join(words)[:70]
        if not code and not isin and (val is None or abs(val) < 100):
            continue  # wrapped fragments (issuer words + stray digits), not a holding
        cls = class_from_isin(isin, cur)
        if cls is None and code in known:
            cls = 'Hisse' if known[code] == 'stock' else 'Fon'
        r = [cls or 'Diğer', code, isin, name, round(w, 4), round(val, 2) if val is not None else None]
        rows.append(r)
        last = r
    for r in rows:  # ISINs found on wrapped lines after the row
        r[0] = class_from_isin(r[2], r[0]) or r[0]
    tot = sum(r[4] for r in rows if r[4] is not None)
    return {'nav': nav, 'rows': rows, 'sum': round(tot, 2), 'style': style}


def list_reports(now):
    out = {}
    for k in range(0, DAYS, 7):
        to = now - dt.timedelta(days=k)
        frm = to - dt.timedelta(days=6)
        body = {'fromDate': frm.strftime('%Y-%m-%d'), 'toDate': to.strftime('%Y-%m-%d'), 'fundTypeList': [], 'fundOidList': [], 'disclosureClass': '',
                'subjectList': [], 'isLate': '', 'mkkMemberOidList': [], 'year': '', 'term': '', 'ruleType': '', 'period': '', 'fromSrc': False,
                'srcCategory': '', 'disclosureIndexList': []}
        rows = kap.call('POST', kap.BASE + '/tr/api/disclosure/funds/byCriteria', body)
        if rows is None:
            print(f'list {frm:%d.%m}-{to:%d.%m}: failed', file=sys.stderr)
            continue
        n = 0
        for r in rows:
            if (r.get('subject') or '').strip() != 'Portföy Dağılım Raporu':
                continue
            code = (r.get('fundCode') or '').strip().upper()
            idx = r.get('disclosureIndex')
            if not code or not idx:
                continue
            n += 1
            if code not in out or idx > out[code]['idx']:
                out[code] = {'idx': idx, 'date': r.get('publishDate') or '', 'period': ' '.join(str(x) for x in (r.get('year'), r.get('ruleType')) if x), 'title': r.get('kapTitle') or ''}
        print(f'list {frm:%d.%m}-{to:%d.%m}: {len(rows)} disclosures, {n} portfolio reports')
    return out


def attachment(idx):
    d = kap.call('GET', f'{kap.BASE}/tr/api/notification/attachment-detail/{idx}')
    s = json.dumps(d or [], ensure_ascii=False)
    files = re.findall(r'"objId": "([0-9a-f]+)", "fileName": "([^"]+)"', s)
    files.sort(key=lambda f: (not f[1].lower().endswith('.pdf'),))
    for oid, name in files[:2]:
        for a in range(3):
            try:
                r = kap.S.get(f'{kap.BASE}/tr/api/file/download/{oid}', timeout=90)
                if r.status_code == 200 and len(r.content) > 500:
                    return name, r.content
                time.sleep(3 * (a + 1))
            except Exception as e:  # noqa: BLE001
                print(f'  {idx} {name}: {e}', file=sys.stderr)
                time.sleep(3 * (a + 1))
    return None, None


def read_tsv(name):
    p = D / name
    if not p.exists():
        return [], []
    lines = p.read_text(encoding='utf-8').splitlines()
    try:
        i = lines.index('```tsv')
    except ValueError:
        return [], []
    head = lines[i + 1].split('\t')
    rows = []
    for l in lines[i + 2:]:
        if l.startswith('```'):
            break
        rows.append(dict(zip(head, l.split('\t'))))
    return head, rows


def universe():
    _, funds = read_tsv('fund_all.txt')
    tefas = {r.get('code') or r.get('symbol'): r for r in funds if r.get('code') or r.get('symbol')}
    known = {c: 'fund' for c in tefas}
    for u in ('uni_bist.txt', 'uni_bistx.txt'):
        p = D / u
        if p.exists():
            for line in p.read_text(encoding='utf-8').splitlines():
                c = line.split('\t')[0].strip()
                if re.fullmatch(r'[A-Z0-9]{3,6}', c):
                    known[c] = 'stock'
    return tefas, known


def top_holdings(store, tefas, known):
    """Direct equity positions only (class Hisse), netted per fund (long − short / lent)."""
    agg = {}
    for code, f in store.items():
        per = {}
        for cls, c, isin, name, w, val in f.get('rows') or []:
            if cls != 'Hisse' or known.get(c) != 'stock' or w is None:
                continue
            a = per.setdefault(c, [0.0, 0.0])
            a[0] += w
            a[1] += val or 0
        for c, (w, v) in per.items():
            if w <= 0:
                continue
            a = agg.setdefault(c, {'value': 0.0, 'funds': 0, 'holders': []})
            a['value'] += v
            a['funds'] += 1
            a['holders'].append((round(w, 2), code))
    lines = ['## metadata', 'source: KAP Portföy Dağılım Raporları (scripts/fundhold.py)', 'value: TRY, son raporlara göre; holders: en yüksek ağırlıkla tutan 5 fon (kod:ağırlık %)',
             f'updated: {dt.datetime.now(TZ):%Y-%m-%d %H:%M} Istanbul', '## data', '```tsv', 'symbol\tvalue\tfunds\tholders']
    for c, a in sorted(agg.items(), key=lambda kv: -kv[1]['value']):
        h = ','.join(f'{k}:{w:g}' for w, k in sorted(a['holders'], reverse=True)[:5])
        lines.append(f'{c}\t{a["value"]:.0f}\t{a["funds"]}\t{h}')
    lines.append('```')
    TOP.write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main():
    now = dt.datetime.now(TZ)
    tefas, known = universe()
    store = {}
    if OUT.exists():
        try:
            store = json.loads(OUT.read_text(encoding='utf-8')).get('funds') or {}
        except ValueError:
            store = {}
    rep = list_reports(now)
    todo = [c for c, r in rep.items() if (not tefas or c in tefas) and (c not in store or store[c].get('idx', 0) < r['idx'])]
    todo.sort(key=lambda c: -float((tefas.get(c) or {}).get('size') or 0))  # biggest funds first
    print(f'{len(rep)} funds with a report in {DAYS} days, {sum(1 for c in rep if c in tefas)} in TEFAS; {len(todo)} new to read')
    t0, ok, scan, bad = time.time(), 0, 0, []
    for c in todo[:MAX_NEW]:
        if time.time() - t0 > BUDGET:
            print('time budget reached; the rest next run')
            break
        r = rep[c]
        name, blob = attachment(r['idx'])
        if not blob:
            bad.append(c)
            continue
        try:
            p = parse_pdf(blob, known) if name.lower().endswith('.pdf') or b'%PDF' in blob[:2000] else None
        except Exception as e:  # noqa: BLE001
            print(f'  {c}: parse error {e}', file=sys.stderr)
            p = None
        ent = dict(r, file=name, nav=None, rows=[], status='okunamadı')
        if p and p.get('scan'):
            ent['status'] = 'taranmış PDF'
            scan += 1
        elif p and p['rows'] and 50 <= p['sum'] <= 130:
            ent.update(nav=p['nav'], rows=p['rows'], status='ok', sum=p['sum'])
            ok += 1
        else:
            if p:
                ent['sum'] = p.get('sum')
            bad.append(c)
        store[c] = ent
        time.sleep(0.3)
    # drop funds that left the TEFAS universe
    if tefas:
        store = {c: v for c, v in store.items() if c in tefas}
    OUT.write_text(json.dumps({'updated': f'{now:%Y-%m-%d %H:%M}', 'source': 'KAP Portföy Dağılım Raporu', 'funds': store}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    top_holdings(store, tefas, known)
    have = sum(1 for v in store.values() if v.get('status') == 'ok')
    print(f'read {ok} ok, {scan} scanned, {len(bad)} unreadable ({",".join(bad[:15])}); {have} funds with holdings, {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
