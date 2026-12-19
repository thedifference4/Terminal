#!/usr/bin/env python3
"""POL · geopolitics & policy: data/pol.json for the POL page (terminal) and the Politika tab (mobile app).

Every source is free and keyless; each block is fetched on its own and a failing source keeps its previous values
(read back from the last pol.json), so the page never goes blank.

  gpr      Geopolitical Risk Index (Caldara & Iacoviello, Federal Reserve): monthly global GPR, threats / acts, and the
           country indices for Türkiye and 43 other countries; daily global GPR (recent).  matteoiacoviello.com
  epu      Economic Policy Uncertainty (Baker, Bloom & Davis): global monthly EPU, US daily news-based EPU.  policyuncertainty.com
  themes   GDELT 2.0 DOC API: news volume (share of all monitored coverage) and average tone, 3 months, daily, for 16
           geopolitical themes, Türkiye-centred ones included; the latest headlines per theme.  api.gdeltproject.org
  trnews   Turkish-language headlines on foreign policy, defence and security: Google News RSS (tr) and GDELT (Turkish sources).
  tanks    Analysis: latest pieces from think tanks and policy outlets (RSS): Crisis Group, Carnegie, CFR, Atlantic Council,
           ECFR, War on the Rocks, Foreign Policy, SETA, EDAM, Al-Monitor and others that answer.
  wgi      World Bank Worldwide Governance Indicators (political stability, rule of law, control of corruption, government
           effectiveness, regulatory quality, voice & accountability) for Türkiye, neighbours and peers.  api.worldbank.org
  mil      Military expenditure (% of GDP and USD, SIPRI via World Bank), arms exports and imports (SIPRI TIV).
  polls    Türkiye general-election opinion polls (Wikipedia table "Opinion polling for the next Turkish general election").
  mkt      Market gauges of geopolitical stress: defence stocks (BIST, US, Europe), defence ETFs, oil, gas, gold, VIX,
           USD/TRY: 1D/1W/1M/YTD/1Y and a 1-year weekly line (Yahoo Finance).
  risk     Türkiye geopolitical risk gauge: percentile of today's level over 3 years for Türkiye CDS (data/cds_hist.txt),
           Türkiye GPR, GDELT tone on Türkiye (inverted) and USD/TRY 1-month realised volatility; average = gauge.
  brief    A short Turkish summary generated from the numbers above (rules, no language model).
"""
import datetime as dt
import io
import json
import math
import pathlib
import re
import sys
import time
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'pol.json'
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(TZ)
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9,tr;q=0.8'}
LOG = []


def log(m):
    print(m, flush=True)
    LOG.append(m)


def get(url, **kw):
    kw.setdefault('timeout', 40)
    h = dict(UA)
    h.update(kw.pop('headers', {}))
    for a in range(3):
        try:
            r = requests.get(url, headers=h, **kw)
            if r.status_code == 200:
                return r
            if r.status_code in (403, 404):
                log(f'  {url[:90]} → HTTP {r.status_code}')
                return None
            time.sleep(4 * (a + 1))
        except Exception as e:  # noqa: BLE001
            if a == 2:
                log(f'  {url[:90]} → {e}')
            time.sleep(3 * (a + 1))
    return None


def rnd(v, d=3):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), d)


# ------------------------------------------------------------------ GPR
GPR_C = {'TUR': 'Türkiye', 'RUS': 'Rusya', 'UKR': 'Ukrayna', 'ISR': 'İsrail', 'SAU': 'Suudi Arabistan', 'EGY': 'Mısır', 'CHN': 'Çin', 'USA': 'ABD',
         'GBR': 'Birleşik Krallık', 'DEU': 'Almanya', 'FRA': 'Fransa', 'ITA': 'İtalya', 'ESP': 'İspanya', 'POL': 'Polonya', 'HUN': 'Macaristan',
         'IND': 'Hindistan', 'KOR': 'Güney Kore', 'JPN': 'Japonya', 'TWN': 'Tayvan', 'BRA': 'Brezilya', 'MEX': 'Meksika', 'ZAF': 'Güney Afrika',
         'IDN': 'Endonezya', 'MYS': 'Malezya', 'PHL': 'Filipinler', 'THA': 'Tayland', 'VNM': 'Vietnam', 'ARG': 'Arjantin', 'CHL': 'Şili',
         'COL': 'Kolombiya', 'PER': 'Peru', 'VEN': 'Venezuela', 'CAN': 'Kanada', 'AUS': 'Avustralya', 'BEL': 'Belçika', 'NLD': 'Hollanda',
         'NOR': 'Norveç', 'SWE': 'İsveç', 'FIN': 'Finlandiya', 'DNK': 'Danimarka', 'PRT': 'Portekiz', 'CHE': 'İsviçre', 'TUN': 'Tunus', 'HKG': 'Hong Kong'}


def gpr():
    import pandas as pd
    out = {}
    r = get('https://www.matteoiacoviello.com/gpr_files/data_gpr_export.xls')
    if r:
        df = pd.read_excel(io.BytesIO(r.content))
        df['month'] = pd.to_datetime(df['month'])
        df = df[df['month'] >= '2000-01-01'].sort_values('month')
        cols = {'GPR': 'gpr', 'GPRT': 'threat', 'GPRA': 'act'}
        out['m'] = {'d': [d.strftime('%Y-%m') for d in df['month']]}
        for c, k in cols.items():
            if c in df:
                out['m'][k] = [rnd(v, 1) for v in df[c]]
        ctry = {}
        for iso, nm in GPR_C.items():
            c = 'GPRC_' + iso
            if c in df:
                s = df[['month', c]].dropna()
                if len(s):
                    ctry[iso] = {'n': nm, 'd': [d.strftime('%Y-%m') for d in s['month']][-120:], 'v': [rnd(v, 3) for v in s[c]][-120:]}
        out['c'] = ctry
        log(f'gpr: monthly {len(df)} rows, {len(ctry)} countries, last {out["m"]["d"][-1]}')
    r = get('https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls')
    if r:
        df = pd.read_excel(io.BytesIO(r.content))
        dcol = 'date' if 'date' in df else df.columns[0]
        df[dcol] = pd.to_datetime(df[dcol], errors='coerce')
        df = df.dropna(subset=[dcol]).sort_values(dcol)
        df = df[df[dcol] >= (pd.Timestamp.now() - pd.Timedelta(days=800))]
        k = 'GPRD' if 'GPRD' in df else [c for c in df.columns if str(c).upper().startswith('GPRD')][0]
        out['d'] = {'d': [d.strftime('%Y-%m-%d') for d in df[dcol]], 'v': [rnd(v, 1) for v in df[k]]}
        if 'GPRD_MA7' in df:
            out['d']['ma7'] = [rnd(v, 1) for v in df['GPRD_MA7']]
        for c, kk in (('GPRD_ACT', 'act'), ('GPRD_THREAT', 'threat')):
            if c in df:
                out['d'][kk] = [rnd(v, 1) for v in df[c]]
        log(f'gpr: daily {len(df)} rows, last {out["d"]["d"][-1]}')
    return out or None


# ------------------------------------------------------------------ EPU
def epu():
    import pandas as pd
    out = {}
    r = get('https://www.policyuncertainty.com/media/Global_Policy_Uncertainty_Data.xlsx')
    if r:
        df = pd.read_excel(io.BytesIO(r.content))
        df = df[pd.to_numeric(df['Year'], errors='coerce').notna()]
        df['d'] = df['Year'].astype(int).astype(str) + '-' + df['Month'].astype(int).astype(str).str.zfill(2)
        df = df[df['d'] >= '2005-01']
        g = [c for c in df.columns if 'GEPU' in str(c) and 'current' in str(c).lower()] or [c for c in df.columns if 'GEPU' in str(c)]
        out['g'] = {'d': list(df['d']), 'v': [rnd(v, 1) for v in df[g[0]]]}
        log(f'epu: global {len(df)} rows ({g[0]}), last {out["g"]["d"][-1]}')
    r = get('https://www.policyuncertainty.com/media/All_Daily_Policy_Data.csv')
    if r:
        df = pd.read_csv(io.StringIO(r.text))
        df['d'] = pd.to_datetime(dict(year=df['year'], month=df['month'], day=df['day']))
        df = df[df['d'] >= pd.Timestamp.now() - pd.Timedelta(days=800)].sort_values('d')
        v = df['daily_policy_index'].rolling(7, min_periods=3).mean()
        out['us'] = {'d': [d.strftime('%Y-%m-%d') for d in df['d']], 'v': [rnd(x, 1) for x in v]}
        log(f'epu: US daily {len(df)} rows, last {out["us"]["d"][-1]}')
    return out or None


# ------------------------------------------------------------------ GDELT themes
THEMES = [
    ('trgr', 'Türkiye · Yunanistan, Kıbrıs, Ege', '(Turkey OR Türkiye OR Turkish) (Greece OR Greek OR Cyprus OR Aegean)', 'tr'),
    ('trus', 'Türkiye · ABD ilişkileri', '(Turkey OR Türkiye OR Erdogan) ("United States" OR Washington OR Trump)', 'tr'),
    ('treu', 'Türkiye · AB ilişkileri', '(Turkey OR Türkiye OR Erdogan) ("European Union" OR Brussels)', 'tr'),
    ('trru', 'Türkiye · Rusya ilişkileri', '(Turkey OR Türkiye OR Erdogan) (Russia OR Putin OR Kremlin)', 'tr'),
    ('trsy', 'Türkiye · Suriye, Irak, PKK/YPG', '(Turkey OR Türkiye OR Turkish) (Syria OR Iraq OR PKK OR YPG OR SDF)', 'tr'),
    ('trdom', 'Türkiye iç siyaset', '(Erdogan OR Erdoğan OR "Turkish opposition" OR Imamoglu OR "Turkish parliament")', 'tr'),
    ('trdef', 'Türk savunma sanayii', '(Turkey OR Türkiye OR Turkish) (Baykar OR Aselsan OR drone OR "defense industry" OR "defence industry")', 'tr'),
    ('ukr', 'Rusya · Ukrayna savaşı', '(Ukraine OR Ukrainian) (Russia OR Russian) (war OR ceasefire OR offensive OR peace)', 'w'),
    ('me', 'İsrail · Gazze, Lübnan', 'Israel (Gaza OR Hamas OR Hezbollah OR Lebanon)', 'w'),
    ('iran', 'İran · nükleer, yaptırımlar', 'Iran (nuclear OR sanctions OR IRGC OR strike)', 'w'),
    ('tw', 'Çin · Tayvan, Güney Çin Denizi', '(Taiwan OR "South China Sea") (China OR PLA OR Beijing)', 'w'),
    ('trade', 'Ticaret savaşları · gümrük vergileri', '(tariff OR tariffs OR "trade war" OR "export controls")', 'w'),
    ('nato', 'NATO · Avrupa güvenliği', '(NATO OR "European defence" OR "European defense" OR rearmament)', 'w'),
    ('energy', 'Enerji güvenliği · petrol, gaz', '("energy security" OR OPEC OR LNG OR pipeline OR "Strait of Hormuz")', 'w'),
    ('bsea', 'Karadeniz · Boğazlar', '("Black Sea" OR Bosphorus OR Dardanelles OR Montreux)', 'w'),
    ('cauc', 'Kafkasya · Azerbaycan, Ermenistan', '(Azerbaijan OR Armenia OR Karabakh OR "Zangezur" OR Georgia Tbilisi)', 'w'),
]
GD = 'https://api.gdeltproject.org/api/v2/doc/doc'
_last = [0.0]


def gdelt(params):
    for a in range(3):
        wait = 5.5 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        try:
            r = requests.get(GD, params=dict(params, format='json'), headers=UA, timeout=60)
            if r.status_code == 200 and r.text.strip().startswith('{'):
                return r.json()
            if r.status_code == 429 or 'limit' in r.text[:200].lower():
                time.sleep(15)
                continue
            if a == 2:
                log(f'  gdelt {params.get("mode")}: HTTP {r.status_code} {r.text[:120]!r}')
        except Exception as e:  # noqa: BLE001
            if a == 2:
                log(f'  gdelt {params.get("mode")}: {e}')
        time.sleep(6)
    return None


def tl(j):
    try:
        s = j['timeline'][0]['data']
        return [x['date'][:4] + '-' + x['date'][4:6] + '-' + x['date'][6:8] for x in s], [rnd(x['value'], 4) for x in s]
    except Exception:  # noqa: BLE001
        return [], []


def arts(j, n=12):
    out = []
    for a in (j or {}).get('articles', [])[:n * 2]:
        t = (a.get('title') or '').strip()
        if not t or any(t == x['t'] for x in out):
            continue
        sd = a.get('seendate') or ''
        out.append({'t': t[:220], 'u': a.get('url'), 's': a.get('domain'), 'd': f'{sd[:4]}-{sd[4:6]}-{sd[6:8]} {sd[9:11]}:{sd[11:13]}' if len(sd) >= 13 else '', 'l': a.get('language')})
        if len(out) >= n:
            break
    return out


def themes(old):
    res = {}
    for key, name, q, grp in THEMES:
        o = (old or {}).get(key, {}) if old else {}
        jv = gdelt({'query': q, 'mode': 'timelinevol', 'timespan': '3months'})
        jt = gdelt({'query': q, 'mode': 'timelinetone', 'timespan': '3months'})
        ja = gdelt({'query': q + ' sourcelang:english', 'mode': 'artlist', 'maxrecords': '40', 'sort': 'datedesc', 'timespan': '3d'})
        d, v = tl(jv)
        d2, t = tl(jt)
        e = {'n': name, 'g': grp, 'q': q}
        e.update({'d': d, 'v': v} if d else {k: o.get(k) for k in ('d', 'v')})
        e.update({'td': d2, 't': t} if d2 else {k: o.get(k) for k in ('td', 't')})
        e['a'] = arts(ja) or o.get('a') or []
        res[key] = e
        log(f'theme {key}: vol {len(d)} tone {len(d2)} articles {len(e["a"])}')
    return res


# ------------------------------------------------------------------ news (Turkish) and think tanks
def rss(url, n=15, src=None):
    r = get(url, timeout=25)
    if not r:
        return []
    try:
        root = ET.fromstring(r.content)
    except ET.ParseError:
        return []
    out = []
    items = root.findall('.//item') or root.findall('.//{http://www.w3.org/2005/Atom}entry')
    for it in items[:n]:
        g = lambda k: (it.findtext(k) or it.findtext('{http://www.w3.org/2005/Atom}' + k) or '').strip()  # noqa: E731
        link = g('link')
        if not link:
            le = it.find('{http://www.w3.org/2005/Atom}link')
            link = le.get('href') if le is not None else ''
        d = g('pubDate') or g('published') or g('updated') or g('{http://purl.org/dc/elements/1.1/}date')
        try:
            ds = parsedate_to_datetime(d).astimezone(TZ).strftime('%Y-%m-%d %H:%M')
        except Exception:  # noqa: BLE001
            ds = d[:16].replace('T', ' ')
        t = re.sub(r'\s+', ' ', re.sub('<[^>]+>', '', g('title'))).strip()
        desc = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', g('description') or g('summary'))).strip()
        s = src
        if not s:
            s = (it.findtext('source') or '').strip()
            if ' - ' in t and not s:
                t, s = t.rsplit(' - ', 1)
            elif s and t.endswith(' - ' + s):
                t = t[: -len(s) - 3]
        if t:
            out.append({'t': t[:220], 'u': link, 's': s or '', 'd': ds, 'x': desc[:260] if src else ''})
    return out


TRQ = [('dış politika', 'Dış politika'), ('jeopolitik', 'Jeopolitik'), ('savunma sanayii', 'Savunma'), ('NATO Türkiye', 'NATO'),
       ('Suriye Türkiye', 'Suriye'), ('Kıbrıs Yunanistan Ege', 'Ege & Kıbrıs'), ('Rusya Ukrayna Türkiye', 'Rusya-Ukrayna'),
       ('İsrail Gazze', 'Orta Doğu'), ('İran', 'İran'), ('terörle mücadele', 'Güvenlik'), ('yaptırım', 'Yaptırımlar'), ('enerji koridoru', 'Enerji')]


def trnews():
    out, seen = [], set()
    for q, tag in TRQ:
        for a in rss('https://news.google.com/rss/search?' + requests.compat.urlencode({'q': q + ' when:3d', 'hl': 'tr', 'gl': 'TR', 'ceid': 'TR:tr'}), n=12):
            k = a['t'].lower()[:80]
            if k in seen:
                continue
            seen.add(k)
            a['g'] = tag
            out.append(a)
        time.sleep(1)
    out.sort(key=lambda a: a['d'], reverse=True)
    log(f'trnews: {len(out)} headlines')
    return out[:250]


TANKS = [
    ('Crisis Group', 'https://www.crisisgroup.org/rss'), ('Carnegie', 'https://carnegieendowment.org/rss/feeds/research'),
    ('Atlantic Council', 'https://www.atlanticcouncil.org/feed/'), ('ECFR', 'https://ecfr.eu/feed/'), ('War on the Rocks', 'https://warontherocks.com/feed/'),
    ('Foreign Policy', 'https://foreignpolicy.com/feed/'), ('CFR', 'https://www.cfr.org/rss.xml'), ('Brookings', 'https://www.brookings.edu/feed/'),
    ('CSIS', 'https://www.csis.org/analysis/feed'), ('RAND', 'https://www.rand.org/pubs.xml'), ('Chatham House', 'https://www.chathamhouse.org/rss/research'),
    ('SETA', 'https://www.setav.org/feed/'), ('EDAM', 'https://edam.org.tr/feed/'), ('Al-Monitor', 'https://www.al-monitor.com/rss'),
    ('Middle East Eye', 'https://www.middleeasteye.net/rss'), ('The Diplomat', 'https://thediplomat.com/feed/'), ('Defense News', 'https://www.defensenews.com/arc/outboundfeeds/rss/?outputType=xml'),
    ('Breaking Defense', 'https://breakingdefense.com/feed/'), ('Daily Sabah · Politika', 'https://www.dailysabah.com/rss/politics'),
    ('Hürriyet Daily News', 'https://www.hurriyetdailynews.com/rss'), ('Anadolu Ajansı · Dünya', 'https://www.aa.com.tr/tr/rss/default?cat=dunya'),
    ('BBC Türkçe', 'https://feeds.bbci.co.uk/turkce/rss.xml'), ('DW Türkçe', 'https://rss.dw.com/xml/rss-tur-all'), ('Euronews Türkçe', 'https://tr.euronews.com/rss'),
]
TAG = [('Türkiye', r'turk|türk|erdo|ankara|istanbul'), ('Rusya-Ukrayna', r'ukrain|russia|kremlin|putin|kyiv|ukrayna|rusya'), ('Orta Doğu', r'israel|gaza|hamas|hezbollah|lebanon|israil|gazze|lübnan|syria|suriye|iraq|irak'),
       ('İran', r'iran'), ('Çin-Asya', r'china|chinese|taiwan|beijing|xi jinping|çin|tayvan|korea|japan|india'), ('ABD', r'trump|washington|congress|white house|abd|pentagon'),
       ('Avrupa-NATO', r'nato|europe|brussels|eu |avrupa|germany|france|uk '), ('Enerji', r'oil|gas|lng|opec|energy|petrol|enerji|doğalgaz'), ('Savunma', r'defen[cs]e|military|missile|drone|army|navy|savunma|füze|ordu|iha')]


def tag(t):
    t = t.lower()
    return [n for n, rx in TAG if re.search(rx, t)][:3]


def tanks(old):
    out, ok = [], []
    for src, url in TANKS:
        a = rss(url, n=12, src=src)
        if a:
            ok.append(src)
        for x in a:
            x['g'] = tag(x['t'] + ' ' + x.get('x', ''))
        out += a
        time.sleep(0.5)
    if not out and old:
        return old
    out.sort(key=lambda a: a['d'], reverse=True)
    log(f'tanks: {len(out)} pieces from {len(ok)}/{len(TANKS)} sources · missing: {[s for s, _ in TANKS if s not in ok]}')
    return out[:300]


# ------------------------------------------------------------------ World Bank: governance, military
PEERS = {'TUR': 'Türkiye', 'GRC': 'Yunanistan', 'CYP': 'Kıbrıs', 'BGR': 'Bulgaristan', 'GEO': 'Gürcistan', 'ARM': 'Ermenistan', 'AZE': 'Azerbaycan',
         'IRN': 'İran', 'IRQ': 'Irak', 'SYR': 'Suriye', 'ISR': 'İsrail', 'EGY': 'Mısır', 'SAU': 'Suudi Arabistan', 'ARE': 'BAE', 'QAT': 'Katar',
         'RUS': 'Rusya', 'UKR': 'Ukrayna', 'POL': 'Polonya', 'HUN': 'Macaristan', 'ROU': 'Romanya', 'DEU': 'Almanya', 'FRA': 'Fransa', 'GBR': 'Birleşik Krallık',
         'ITA': 'İtalya', 'ESP': 'İspanya', 'USA': 'ABD', 'CHN': 'Çin', 'IND': 'Hindistan', 'BRA': 'Brezilya', 'MEX': 'Meksika', 'ZAF': 'Güney Afrika',
         'IDN': 'Endonezya', 'PAK': 'Pakistan', 'KAZ': 'Kazakistan', 'JPN': 'Japonya', 'KOR': 'Güney Kore'}
NATO = ['USA', 'GBR', 'FRA', 'DEU', 'ITA', 'ESP', 'TUR', 'GRC', 'POL', 'HUN', 'ROU', 'BGR', 'NLD', 'BEL', 'NOR', 'DNK', 'PRT', 'CAN', 'CZE', 'SVK',
        'EST', 'LVA', 'LTU', 'FIN', 'SWE', 'HRV', 'SVN', 'ALB', 'MNE', 'MKD', 'LUX', 'ISL']
WGI = {'PV.EST': 'Siyasi istikrar ve şiddet yokluğu', 'RL.EST': 'Hukukun üstünlüğü', 'CC.EST': 'Yolsuzluğun kontrolü', 'GE.EST': 'Hükümet etkinliği',
       'RQ.EST': 'Düzenleyici kalite', 'VA.EST': 'İfade özgürlüğü ve hesap verebilirlik'}
MIL = {'MS.MIL.XPND.GD.ZS': 'Askeri harcama (% GSYH)', 'MS.MIL.XPND.CD': 'Askeri harcama (USD)', 'MS.MIL.XPRT.KD': 'Silah ihracatı (SIPRI TIV)',
       'MS.MIL.MPRT.KD': 'Silah ithalatı (SIPRI TIV)', 'MS.MIL.TOTL.P1': 'Silahlı kuvvetler personeli'}


def wb(ind, isos, since=2000):
    r = get(f'https://api.worldbank.org/v2/country/{";".join(isos)}/indicator/{ind}', params={'format': 'json', 'per_page': 20000, 'date': f'{since}:{NOW.year}'}, timeout=60)
    if not r:
        return {}
    try:
        rows = r.json()[1] or []
    except Exception:  # noqa: BLE001
        return {}
    out = {}
    for x in rows:
        if x.get('value') is None:
            continue
        out.setdefault(x['countryiso3code'], {})[x['date']] = rnd(x['value'], 3)
    return {k: dict(sorted(v.items())) for k, v in out.items()}


def worldbank():
    w = {}
    for ind, nm in WGI.items():
        d = wb(ind, list(PEERS), 2000)
        if d:
            w[ind] = {'n': nm, 'v': d}
        time.sleep(0.5)
    m = {}
    for ind, nm in MIL.items():
        d = wb(ind, sorted(set(list(PEERS) + NATO)), 1990)
        if d:
            m[ind] = {'n': nm, 'v': d}
        time.sleep(0.5)
    log(f'worldbank: governance {len(w)}/6 indicators, military {len(m)}/5')
    return ({'names': PEERS, 'ind': w} if w else None), ({'names': PEERS, 'nato': NATO, 'ind': m} if m else None)


# ------------------------------------------------------------------ Türkiye polls (Wikipedia)
def polls():
    import pandas as pd
    r = get('https://en.wikipedia.org/w/api.php', params={'action': 'parse', 'page': 'Opinion polling for the next Turkish general election', 'prop': 'text', 'format': 'json', 'formatversion': 2})
    if not r:
        return None
    html = r.json().get('parse', {}).get('text', '')
    tabs = pd.read_html(io.StringIO(html))
    best = None
    for t in tabs:
        cols = [' '.join(map(str, c)) if isinstance(c, tuple) else str(c) for c in t.columns]
        if any('AKP' in c for c in cols) and any('CHP' in c for c in cols) and len(t) > 10:
            t.columns = cols
            best = t
            break
    if best is None:
        log('polls: no table with AKP and CHP columns')
        return None
    PARTIES = ['AKP', 'CHP', 'MHP', 'DEM', 'İYİ', 'YRP', 'ZP', 'TİP', 'BBP', 'DEVA', 'GP', 'SP', 'MP', 'AP', 'ZAFER', 'HÜDA PAR']
    pc = {}
    for p in PARTIES:
        c = [c for c in best.columns if re.search(r'(^|\s)' + re.escape(p) + r'(\s|$)', c)]
        if c:
            pc[p] = c[0]
    dcol = [c for c in best.columns if re.search('date|fieldwork', c, re.I)]
    fcol = [c for c in best.columns if re.search('poll|firm|pollster', c, re.I)]
    scol = [c for c in best.columns if re.search('sample', c, re.I)]
    rows = []
    for _, x in best.iterrows():
        ds = str(x[dcol[0]]) if dcol else ''
        m = re.findall(r'(\d{1,2})?\s*([A-Z][a-z]{2,8})\s+(\d{4})', ds)
        if not m:
            continue
        dd, mon, yr = m[-1]
        try:
            d = dt.datetime.strptime(f'{dd or 15} {mon[:3]} {yr}', '%d %b %Y').date()
        except ValueError:
            continue
        o = {'d': d.isoformat(), 'f': re.sub(r'\[.*?\]', '', str(x[fcol[0]]))[:40] if fcol else ''}
        if scol:
            o['n'] = re.sub(r'[^\d]', '', str(x[scol[0]]))[:7] or None
        okv = 0
        for p, c in pc.items():
            v = re.sub(r'[^\d.]', '', str(x[c]).split('[')[0].replace(',', '.'))
            try:
                fv = float(v)
                if 0 < fv < 70:
                    o[p] = fv
                    okv += 1
            except ValueError:
                pass
        if okv >= 2:
            rows.append(o)
    rows.sort(key=lambda o: o['d'])
    log(f'polls: {len(rows)} polls, parties {list(pc)}; last {rows[-1]["d"] if rows else "-"}')
    return {'parties': list(pc), 'rows': rows[-400:], 'src': 'Wikipedia · Opinion polling for the next Turkish general election'} if rows else None


# ------------------------------------------------------------------ market gauges
MKT = [
    ('ASELS.IS', 'Aselsan', 'bist'), ('SDTTR.IS', 'SDT Uzay ve Savunma', 'bist'), ('OTKAR.IS', 'Otokar', 'bist'), ('KATMR.IS', 'Katmerciler', 'bist'),
    ('ALTNY.IS', 'Altınay Savunma', 'bist'), ('PAPIL.IS', 'Papilon Savunma', 'bist'), ('ONRYT.IS', 'Onur Yüksek Teknoloji', 'bist'), ('XU100.IS', 'BIST 100', 'bist'),
    ('LMT', 'Lockheed Martin', 'us'), ('RTX', 'RTX', 'us'), ('NOC', 'Northrop Grumman', 'us'), ('GD', 'General Dynamics', 'us'), ('LHX', 'L3Harris', 'us'),
    ('PLTR', 'Palantir', 'us'), ('RHM.DE', 'Rheinmetall', 'eu'), ('BA.L', 'BAE Systems', 'eu'), ('LDO.MI', 'Leonardo', 'eu'), ('HO.PA', 'Thales', 'eu'),
    ('SAAB-B.ST', 'Saab', 'eu'), ('HAG.DE', 'Hensoldt', 'eu'), ('ITA', 'iShares US Aerospace & Defense', 'etf'), ('XAR', 'SPDR S&P Aerospace & Defense', 'etf'),
    ('SHLD', 'Global X Defense Tech', 'etf'), ('EUAD', 'Select STOXX Europe Aerospace & Defense', 'etf'),
    ('BZ=F', 'Brent petrol', 'hedge'), ('NG=F', 'Doğalgaz (Henry Hub)', 'hedge'), ('TTF=F', 'Doğalgaz (TTF, Avrupa)', 'hedge'), ('GC=F', 'Altın', 'hedge'),
    ('^VIX', 'VIX oynaklık', 'hedge'), ('USDTRY=X', 'USD/TRY', 'hedge'), ('CHF=X', 'USD/CHF', 'hedge'), ('^OVX', 'Petrol oynaklığı (OVX)', 'hedge'),
]


def market():
    import yfinance as yf
    tick = [t for t, _, _ in MKT]
    df = yf.download(tick, period='2y', interval='1d', auto_adjust=True, progress=False, group_by='column', threads=True)
    close = df['Close'] if 'Close' in df else df
    out = []
    for t, nm, g in MKT:
        if t not in close:
            continue
        s = close[t].dropna()
        if len(s) < 30:
            continue
        last = float(s.iloc[-1])
        def ch(days):  # noqa: E306
            ref = s[s.index <= s.index[-1] - dt.timedelta(days=days)]
            return rnd((last / float(ref.iloc[-1]) - 1) * 100, 2) if len(ref) else None
        y0 = s[s.index.year < s.index[-1].year]
        w = s.resample('W-FRI').last().dropna().iloc[-53:]
        lr = (s.pct_change().dropna().iloc[-21:])
        out.append({'s': t, 'n': nm, 'g': g, 'px': rnd(last, 4), 'd1': rnd((last / float(s.iloc[-2]) - 1) * 100, 2), 'w1': ch(7), 'm1': ch(30),
                    'ytd': rnd((last / float(y0.iloc[-1]) - 1) * 100, 2) if len(y0) else None, 'y1': ch(365),
                    'vol1m': rnd(float(lr.std()) * math.sqrt(252) * 100, 2) if len(lr) > 10 else None,
                    'wk': {'d': [d.strftime('%Y-%m-%d') for d in w.index], 'v': [rnd(v, 4) for v in w]}, 'date': s.index[-1].strftime('%Y-%m-%d')})
    usd = close['USDTRY=X'].dropna() if 'USDTRY=X' in close else None
    log(f'market: {len(out)}/{len(MKT)} instruments')
    return out, usd


# ------------------------------------------------------------------ Türkiye risk gauge and brief
def pct_rank(series, val):
    s = [x for x in series if x is not None]
    if len(s) < 10 or val is None:
        return None
    return round(sum(1 for x in s if x <= val) / len(s) * 100, 1)


def risk(G, T, usd):
    comp = []
    # CDS: data/cds_hist.txt (date, country, value); its history is short, so the level is placed on Türkiye's
    # 2018-2025 range instead of a percentile: 200 bp → 0, 700 bp → 100
    try:
        pts = []
        for ln in (ROOT / 'data' / 'cds_hist.txt').read_text(encoding='utf-8').splitlines():
            c = ln.split('\t')
            if len(c) >= 3 and c[1] == 'Turkey':
                try:
                    pts.append((c[0], float(c[2])))
                except ValueError:
                    pass
        pts.sort()
        if pts:
            v = pts[-1][1]
            comp.append({'k': 'cds', 'n': 'Türkiye 5Y CDS', 'v': v, 'u': 'bp', 'p': round(max(0, min(100, (v - 200) / 5)), 1), 'd': pts[-1][0],
                         'note': '200 bp = 0, 700 bp = 100 (2018-2025 aralığı)', 's': {'d': [p[0] for p in pts], 'v': [p[1] for p in pts]}})
    except Exception as e:  # noqa: BLE001
        log(f'risk: cds {e}')
    if G and G.get('c', {}).get('TUR'):
        c = G['c']['TUR']
        v = c['v'][-36:]
        comp.append({'k': 'gpr', 'n': 'Türkiye jeopolitik risk (GPR)', 'v': v[-1], 'u': '', 'p': pct_rank(v, v[-1]), 'd': c['d'][-1]})
    trk = [T[k] for k in ('trgr', 'trus', 'treu', 'trru', 'trsy', 'trdom') if T and T.get(k) and T[k].get('t')]
    if trk:
        n = min(len(x['t']) for x in trk)
        avg = [sum(x['t'][-n + i] or 0 for x in trk) / len(trk) for i in range(n)]
        last = sum(avg[-7:]) / max(1, len(avg[-7:]))
        comp.append({'k': 'tone', 'n': 'Türkiye haber tonu (GDELT, ters)', 'v': round(last, 2), 'u': '', 'p': round(100 - (pct_rank(avg, last) or 50), 1), 'd': trk[0]['td'][-1]})
    if usd is not None and len(usd) > 300:
        rv = usd.pct_change().rolling(21).std().dropna() * math.sqrt(252) * 100
        rv = rv.iloc[-756:]
        comp.append({'k': 'fxvol', 'n': 'USD/TRY 1 ay gerçekleşen oynaklık', 'v': rnd(float(rv.iloc[-1]), 2), 'u': '%', 'p': pct_rank(list(rv), float(rv.iloc[-1])), 'd': rv.index[-1].strftime('%Y-%m-%d')})
    ps = [c['p'] for c in comp if c.get('p') is not None]
    g = round(sum(ps) / len(ps), 1) if ps else None
    log(f'risk: gauge {g} from {len(ps)} components')
    return {'gauge': g, 'comp': comp}


def chg(v, back):
    v = [x for x in (v or []) if x is not None]
    if len(v) < back * 2:
        return None
    a, b = sum(v[-back:]) / back, sum(v[-2 * back:-back]) / back
    return (a / b - 1) * 100 if b else None


def brief(P):
    L = []
    R = P.get('risk') or {}
    if R.get('gauge') is not None:
        g = R['gauge']
        lvl = 'çok yüksek' if g >= 80 else 'yüksek' if g >= 60 else 'orta' if g >= 40 else 'düşük' if g >= 20 else 'çok düşük'
        L.append(f'Türkiye jeopolitik risk göstergesi {g:.0f}/100 ({lvl}); bileşenler son 3 yılın dağılımına göre: ' +
                 ', '.join(f'{c["n"]} %{c["p"]:.0f}' for c in R['comp'] if c.get('p') is not None) + '.')
    T = P.get('themes') or {}
    rows = []
    for k, e in T.items():
        c = chg(e.get('v'), 7)
        tone = sum([x for x in (e.get('t') or [])[-7:] if x is not None]) / 7 if e.get('t') else None
        if c is not None:
            rows.append((k, e['n'], c, tone))
    if rows:
        up = sorted(rows, key=lambda r: -r[2])[:3]
        L.append('Haber hacminde son 7 günün önceki 7 güne göre en çok yükselen gündemleri: ' + '; '.join(f'{r[1]} (%{r[2]:+.0f})' for r in up) + '.')
        neg = sorted([r for r in rows if r[3] is not None], key=lambda r: r[3])[:2]
        if neg:
            L.append('En olumsuz haber tonu: ' + '; '.join(f'{r[1]} ({r[3]:.1f})' for r in neg) + ' (GDELT ton ölçeği; 0 altı olumsuz).')
    G = P.get('gpr') or {}
    if G.get('d', {}).get('v'):
        v = [x for x in G['d']['v'] if x is not None]
        if len(v) > 60:
            a = sum(v[-7:]) / 7
            L.append(f'Küresel günlük GPR 7 günlük ortalaması {a:.0f}; son bir yılın %{pct_rank(v[-365:], a):.0f} yüzdeliğinde.')
    M = {m['s']: m for m in P.get('mkt') or []}
    bits = []
    for s, n in (('ASELS.IS', 'Aselsan'), ('ITA', 'ABD savunma ETF’i'), ('EUAD', 'Avrupa savunma ETF’i'), ('BZ=F', 'Brent'), ('GC=F', 'altın')):
        if s in M and M[s].get('m1') is not None:
            bits.append(f'{n} %{M[s]["m1"]:+.1f}')
    if bits:
        L.append('Son bir ayda piyasa tepkisi: ' + ', '.join(bits) + '.')
    pl = P.get('polls') or {}
    if pl.get('rows'):
        last = pl['rows'][-10:]
        av = {p: sum(r.get(p, 0) for r in last if r.get(p)) / max(1, sum(1 for r in last if r.get(p))) for p in pl['parties'][:5]}
        av = {k: v for k, v in av.items() if v}
        if av:
            L.append('Son 10 anketin ortalaması: ' + ', '.join(f'{k} %{v:.1f}' for k, v in sorted(av.items(), key=lambda kv: -kv[1])) + '.')
    return L


def main():
    try:
        old = json.loads(OUT.read_text(encoding='utf-8'))
    except Exception:  # noqa: BLE001
        old = {}
    P = {'asof': NOW.strftime('%Y-%m-%d %H:%M')}
    only = set(sys.argv[1:])

    def run(key, fn, *a):
        if only and key not in only:
            P[key] = old.get(key)
            return
        try:
            v = fn(*a)
        except Exception as e:  # noqa: BLE001
            log(f'{key}: FAILED {type(e).__name__}: {e}')
            v = None
        P[key] = v if v else old.get(key)

    run('gpr', gpr)
    run('epu', epu)
    run('themes', themes, old.get('themes'))
    run('trnews', trnews)
    run('tanks', tanks, old.get('tanks'))
    if not only or 'wb' in only:
        try:
            g, m = worldbank()
        except Exception as e:  # noqa: BLE001
            log(f'worldbank: FAILED {e}')
            g = m = None
        P['wgi'] = g or old.get('wgi')
        P['mil'] = m or old.get('mil')
    else:
        P['wgi'], P['mil'] = old.get('wgi'), old.get('mil')
    run('polls', polls)
    usd = None
    if not only or 'mkt' in only:
        try:
            P['mkt'], usd = market()
        except Exception as e:  # noqa: BLE001
            log(f'market: FAILED {e}')
            P['mkt'] = old.get('mkt')
    else:
        P['mkt'] = old.get('mkt')
    try:
        P['risk'] = risk(P.get('gpr'), P.get('themes'), usd) if usd is not None or not old.get('risk') else dict(old['risk'])
    except Exception as e:  # noqa: BLE001
        log(f'risk: FAILED {e}')
        P['risk'] = old.get('risk')
    P['brief'] = brief(P)
    P['log'] = LOG[-60:]
    OUT.write_text(json.dumps(P, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    log(f'pol.json: {OUT.stat().st_size // 1024} kB')


if __name__ == '__main__':
    main()
