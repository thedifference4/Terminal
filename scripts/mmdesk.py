#!/usr/bin/env python3
"""Money-markets desk feeds for MONEY MKTS (GitHub Actions only).

  live   : intraday BIST repo market (Repo-Reverse Repo, outright market) as shown, ~15 min delayed, on finans.cnnturk.com
           (Foreks feed): min / max / weighted average rate, volume, last trade time; one snapshot per run, kept per day.
  rr     : CBRT reserve requirements: the ratio table (zko.pdf), the TL remuneration rule (TL-uygulanan faiz oranları
           .pdf) and the reserve data set (TRZK verileri.xlsx), links read from the CBRT reserve-requirement page.
  us     : US funding: New York Fed reference rates with percentiles and volumes (SOFR, EFFR, OBFR, TGCR, BGCR), Fed
           reverse-repo and standing-repo operations, Treasury General Account (fiscaldata.treasury.gov), bank reserves
           and ON RRP (FRED), and daily central-bank policy rates (BIS WS_CBPOL).

`python3 scripts/mmdesk.py live` runs only the intraday part. Writes data/mmdesk.txt (JSON, built into the page) and
data/mmdesk_raw.json (PDF text and sheet heads, to check the parsers; not built into the page).
"""
import csv, datetime as dt, html, io, json, re, sys, time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT, RAW = ROOT / 'data' / 'mmdesk.txt', ROOT / 'data' / 'mmdesk_raw.json'
H = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36', 'Accept-Language': 'tr-TR,tr;q=0.9,en;q=0.8'}
IST = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(IST)
S = requests.Session(); S.headers.update(H)


def log(*a):
    print(*a, file=sys.stderr)


def get(url, **kw):
    for i in range(3):
        try:
            r = S.get(url, timeout=45, **kw)
            if r.status_code == 200:
                return r
            log('HTTP', r.status_code, url[:120])
        except Exception as e:  # noqa: BLE001
            log('ERR', url[:120], str(e)[:120])
        time.sleep(2 * (i + 1))
    return None


def trn(s):
    s = (s or '').strip().replace('\xa0', '')
    if not s:
        return None
    if re.fullmatch(r'-?\d{1,3}(\.\d{3})+(,\d+)?', s) or re.fullmatch(r'-?\d+,\d+', s):
        s = s.replace('.', '').replace(',', '.')
    try:
        return float(s)
    except ValueError:
        return None


def text(h):
    h = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', h or '', flags=re.S | re.I)
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', h))).strip()


# ---------- intraday BIST repo ----------
def live(old):
    r = get('https://finans.cnnturk.com/tahvil-bono-repo')
    if r is None:
        return old.get('live')
    page = r.text
    out = []
    for sec, name in ((r'KES[İI]N AL[İI]M SATIM PAZARI', 'outright'), (r'K[ÜU]Ç[ÜU]K EM[İI]RLER PAZARI', 'small orders')):
        m = re.search(r'Repo\s*-\s*Ters Repo Piyasas[ıi]\s*-\s*' + sec + r'(.*?)(?:Repo\s*-\s*Ters Repo Piyasas|Kesin Al[ıi]m Sat[ıi]m Pazar[ıi]\s*<|$)', page, re.S | re.I)
        if not m:
            continue
        for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', m.group(1), re.S | re.I):
            c = [text(x) for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S | re.I)]
            if len(c) < 8 or not re.fullmatch(r'\d{2}/\d{2}', c[0]):
                continue
            val = lambda s: (lambda v: v / 100 if v is not None and v > 100 else v)(trn(s))
            out.append({'market': name, 'value': c[0], 'days': trn(c[1]), 'risk': c[2], 'min': val(c[3]), 'max': val(c[4]), 'avg': val(c[5]), 'vol': trn(c[6]), 'time': c[7]})
    if not out:
        log('live: no repo rows'); return old.get('live')
    day = NOW.strftime('%Y-%m-%d')
    lv = old.get('live') or {}
    hist = [h for h in (lv.get('today') or []) if h.get('day') == day]
    on = next((x for x in out if x['market'] == 'outright' and x['days'] == 1), out[0])
    if not hist or hist[-1].get('time') != on.get('time'):
        hist.append({'day': day, 'stamp': NOW.strftime('%H:%M'), 'time': on.get('time'), 'avg': on.get('avg'), 'min': on.get('min'), 'max': on.get('max'), 'vol': on.get('vol')})
    close = dict(lv.get('closes') or {})
    close[day] = {k: on.get(k) for k in ('avg', 'min', 'max', 'vol', 'time', 'value')}
    close = {k: close[k] for k in sorted(close)[-30:]}
    log('live repo', on)
    return {'asof': NOW.strftime('%Y-%m-%d %H:%M'), 'source': 'Borsa İstanbul repo-reverse repo market via finans.cnnturk.com (Foreks), delayed', 'rows': out, 'today': hist[-40:], 'closes': close}


# ---------- reserve requirements ----------
ZK_PAGE = 'https://www.tcmb.gov.tr/wps/wcm/connect/TR/TCMB+TR/Main+Menu/Istatistikler/Bankacilik+Verileri/Zorunlu+Karsiliklar'


def pdf_text(url):
    r = get(url)
    if r is None:
        return ''
    try:
        import pdfplumber
        with pdfplumber.open(io.BytesIO(r.content)) as pdf:
            return '\n'.join((p.extract_text() or '') for p in pdf.pages)
    except Exception as e:  # noqa: BLE001
        log('pdf', str(e)[:100]); return ''


def tables(url):
    r = get(url)
    if r is None:
        return []
    try:
        import pdfplumber
        out = []
        with pdfplumber.open(io.BytesIO(r.content)) as pdf:
            for p in pdf.pages:
                for t in p.extract_tables() or []:
                    out.append([[(c or '').replace('\n', ' ').strip() for c in row] for row in t])
        return out
    except Exception as e:  # noqa: BLE001
        log('tables', str(e)[:100]); return []


def rr(raw):
    r = get(ZK_PAGE)
    if r is None:
        return None
    page = r.text
    links = {}
    for m in re.finditer(r'href="([^"]+)"', page):
        u = html.unescape(m.group(1))
        if u.startswith('/'):
            u = 'https://www.tcmb.gov.tr' + u
        low = u.lower()
        if 'zko.pdf' in low: links.setdefault('ratios', u)
        elif 'tl-uygulanan' in low and 'onceki' not in low and '2017' not in low and links.get('tl_rem') is None: links['tl_rem'] = u
        elif 'yp-uygulanan' in low and 'onceki' not in low: links.setdefault('fx_rem', u)
        elif 'trzk' in low and low.split('?')[0].endswith('.xlsx'): links.setdefault('data', u)
    raw['rr_links'] = links
    out = {'links': links, 'asof': NOW.strftime('%Y-%m-%d')}
    if links.get('tl_rem'):
        t = pdf_text(links['tl_rem']); raw['rr_tl_rem'] = t[:4000]
        m = re.search(r'(\d{1,2}\.\d{2}\.\d{4})\s*-\s*(TCMB ağırlıklı ortalama fonlama maliyeti|Politika faizi)\s*\*\s*([\d,]+)', t)
        if m:
            out['tl_rem'] = {'from': m[1], 'base': 'AWFC' if 'fonlama' in m[2] else 'policy', 'factor': trn(m[3])}
    if links.get('ratios'):
        t = pdf_text(links['ratios']); raw['rr_ratios_text'] = t[:15000]
        tb = tables(links['ratios']); raw['rr_ratios_tables'] = tb[:12]
        out['ratio_tables'] = tb[:12]
    if links.get('data'):
        d = get(links['data'])
        if d is not None:
            try:
                import pandas as pd
                xs = pd.read_excel(io.BytesIO(d.content), sheet_name=None, header=None)
                dump = {}
                for n, df in xs.items():
                    rows = [[None if (isinstance(v, float) and v != v) else (v.isoformat()[:10] if hasattr(v, 'isoformat') else v) for v in row] for row in df.itertuples(index=False)]
                    rows = [x for x in rows if any(v is not None for v in x)]
                    dump[str(n)] = rows[:12] + rows[-60:]
                raw['rr_data'] = dump
                out['data'] = dump
            except Exception as e:  # noqa: BLE001
                log('rr xlsx', str(e)[:100])
    return out


# ---------- US funding ----------
NYF = 'https://markets.newyorkfed.org/api/'


def nyfed_rates():
    out = {}
    for k, p in (('SOFR', 'secured/sofr'), ('TGCR', 'secured/tgcr'), ('BGCR', 'secured/bgcr'), ('EFFR', 'unsecured/effr'), ('OBFR', 'unsecured/obfr')):
        r = get(NYF + f'rates/{p}/last/130.json')
        if r is None:
            continue
        try:
            rows = r.json().get('refRates', [])
        except ValueError:
            continue
        out[k] = [{'d': x.get('effectiveDate'), 'r': x.get('percentRate'), 'p1': x.get('percentPercentile1'), 'p25': x.get('percentPercentile25'), 'p75': x.get('percentPercentile75'), 'p99': x.get('percentPercentile99'),
                   'vol': x.get('volumeInBillions'), 'lo': x.get('targetRateFrom'), 'hi': x.get('targetRateTo')} for x in rows]
        out[k].sort(key=lambda x: x['d'] or '')
    return out


def nyfed_ops():
    out = {}
    start = (NOW.date() - dt.timedelta(days=200)).isoformat()
    for k, p in (('rrp', 'rp/reverserepo/propositions/search.json'), ('srf', 'rp/repo/all/results/search.json')):
        r = get(NYF + p, params={'startDate': start, 'endDate': NOW.date().isoformat()})
        if r is None:
            continue
        try:
            ops = r.json().get('repo', {}).get('operations', [])
        except ValueError:
            continue
        agg = {}
        for o in ops:
            d = o.get('operationDate')
            if not d:
                continue
            a = o.get('totalAmtAccepted') or 0
            agg[d] = agg.get(d, 0) + (a or 0)
        out[k] = sorted([[d, round(v / 1e9, 3)] for d, v in agg.items()])
    return out


def tga():
    since = (NOW.date() - dt.timedelta(days=200)).isoformat()
    r = get('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance', params={'filter': f'record_date:gte:{since}', 'page[size]': 1000, 'sort': 'record_date'})
    if r is None:
        return None
    try:
        rows = r.json().get('data', [])
    except ValueError:
        return None
    out = {}
    for x in rows:
        t = (x.get('account_type') or '').lower()
        if 'closing balance' in t and ('general account' in t or 'tga' in t):
            v = x.get('close_today_bal') or x.get('open_today_bal')
            try:
                out[x['record_date']] = round(float(v) / 1e3, 1)  # millions → billions
            except (TypeError, ValueError):
                pass
    return sorted(out.items())


def fred(series):
    r = get('https://fred.stlouisfed.org/graph/fredgraph.csv', params={'id': series, 'cosd': (NOW.date() - dt.timedelta(days=400)).isoformat()})
    if r is None:
        return None
    rows = list(csv.reader(io.StringIO(r.text)))
    out = []
    for x in rows[1:]:
        if len(x) >= 2 and x[1] not in ('.', ''):
            try:
                out.append([x[0], float(x[1])])
            except ValueError:
                pass
    return out


BIS_AREAS = ['US', 'GB', 'XM', 'JP', 'CA', 'AU', 'CH', 'SE', 'NO', 'NZ', 'TR', 'BR', 'MX', 'ZA', 'IN', 'KR', 'PL', 'CZ', 'HU', 'CN', 'ID', 'CL', 'CO']


def bis_policy():
    start = (NOW.date() - dt.timedelta(days=400)).isoformat()
    url = 'https://stats.bis.org/api/v1/data/WS_CBPOL/D.' + '+'.join(BIS_AREAS) + '/all'
    r = get(url, params={'startPeriod': start, 'detail': 'dataonly', 'format': 'csv'})
    if r is None:
        return None
    out = {}
    try:
        for x in csv.DictReader(io.StringIO(r.text)):
            a, d, v = x.get('REF_AREA'), x.get('TIME_PERIOD'), x.get('OBS_VALUE')
            if a and d and v not in (None, '', 'NaN'):
                out.setdefault(a, []).append([d, float(v)])
    except Exception as e:  # noqa: BLE001
        log('bis', str(e)[:100]); return None
    res = {}
    for a, s in out.items():
        s.sort()
        last = s[-1]
        chg = next((x for x in reversed(s) if x[1] != last[1]), None)
        res[a] = {'rate': last[1], 'asof': last[0], 'prev': chg[1] if chg else None, 'since': next((x[0] for x in s if x[1] == last[1] and (not chg or x[0] > chg[0])), None)}
    return res


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'all'
    try:
        old = json.loads(OUT.read_text(encoding='utf-8'))
    except Exception:  # noqa: BLE001
        old = {}
    out = dict(old)
    raw = {}
    out['live'] = live(old)
    if mode != 'live':
        try:
            out['rr'] = rr(raw) or old.get('rr')
        except Exception as e:  # noqa: BLE001
            log('rr failed', e)
        us = dict(old.get('us') or {})
        for k, f in (('rates', nyfed_rates), ('ops', nyfed_ops), ('tga', tga), ('policy', bis_policy)):
            try:
                v = f()
                if v:
                    us[k] = v
            except Exception as e:  # noqa: BLE001
                log(k, 'failed', e)
        for k, sid in (('reserves', 'WRESBAL'), ('onrrp', 'RRPONTSYD'), ('iorb', 'IORB')):
            try:
                v = fred(sid)
                if v:
                    us[k] = v[-260:]
            except Exception as e:  # noqa: BLE001
                log(k, 'failed', e)
        us['asof'] = NOW.strftime('%Y-%m-%d %H:%M')
        out['us'] = us
        RAW.write_text(json.dumps(raw, ensure_ascii=False, default=str, separators=(',', ':')), encoding='utf-8')
    out['asof'] = NOW.strftime('%Y-%m-%d %H:%M')
    OUT.write_text(json.dumps(out, ensure_ascii=False, default=str, separators=(',', ':')), encoding='utf-8')
    log('written', {k: (len(v) if hasattr(v, '__len__') else v) for k, v in out.items()})
    return 0


if __name__ == '__main__':
    sys.exit(main())
