#!/usr/bin/env python3
"""FLIGHT RADAR sekmesi: data/flights.txt (JSON).

live: adsb.lol + adsb.fi + adsb.one açık ADS-B API'leri (anahtar gerekmez; hex ile birleştirilir). Türkiye'yi kapsayan 3 daire (250 NM) → hex ile tekilleştirilir.
      Havalimanı başına 25 km içinde yerdeki ve 10.000 ft altındaki (iniş/kalkış) uçaklar; kargo operatörleri; operatör sıralaması.
hist: her çalıştırmada bir özet satırı, son 14 gün (doluluk = şimdiki sayı / son 7 günde aynı saatin medyanı).
dhmi: DHMİ aylık havalimanı istatistikleri (TÜMÜ.xlsx), günde bir kez; sayfaların ham satırları.
Bir parça hata verirse o parçanın eski hali korunur.
"""
import datetime as dt, json, math, os, re, sys, time, urllib.parse
import requests

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'flights.txt')
UA = {'User-Agent': 'tl-terminal flight panel (github.com/thedifference4/terminal)'}
TZ = dt.timezone(dt.timedelta(hours=3))
CIRCLES = [(39.0, 29.5), (39.0, 35.5), (39.0, 41.5)]
BOX = (35.8, 42.2, 25.6, 44.9)  # lat min/max, lon min/max (Türkiye hava sahası, yaklaşık)
AIRPORTS = {  # ICAO: (IATA, ad, lat, lon)
    'LTFM': ('IST', 'İstanbul', 41.262, 28.742), 'LTFJ': ('SAW', 'Sabiha Gökçen', 40.899, 29.309),
    'LTAI': ('AYT', 'Antalya', 36.899, 30.800), 'LTAC': ('ESB', 'Ankara Esenboğa', 40.128, 32.995),
    'LTBJ': ('ADB', 'İzmir Adnan Menderes', 38.292, 27.157), 'LTBS': ('DLM', 'Dalaman', 36.713, 28.793),
    'LTFE': ('BJV', 'Milas-Bodrum', 37.250, 27.664), 'LTCG': ('TZX', 'Trabzon', 40.995, 39.790),
    'LTAJ': ('GZT', 'Gaziantep', 36.947, 37.479), 'LTAF': ('ADA', 'Adana', 36.982, 35.280)}
# Kargo operatörleri (ICAO çağrı kodu öneki)
CARGO = {'MNB': 'MNG Airlines', 'RUN': 'ACT/MyCargo', 'KZU': 'ULS Cargo', 'FDX': 'FedEx', 'UPS': 'UPS', 'DHK': 'DHL (EAT)',
         'BCS': 'DHL (EAT Leipzig)', 'DHX': 'DHL Aviation', 'CLX': 'Cargolux', 'GEC': 'Lufthansa Cargo', 'ABW': 'AirBridgeCargo',
         'CKS': 'Kalitta', 'GTI': 'Atlas Air', 'BOX': 'AeroLogic', 'QAC': 'Qatar Cargo', 'SQC': 'Singapore Cargo',
         'CAO': 'Air China Cargo', 'CKK': 'China Cargo', 'MPH': 'Martinair', 'SWN': 'West Atlantic', 'TAY': 'ASL Belgium',
         'ICV': 'Cargolux Italia', 'NCA': 'Nippon Cargo', 'AHK': 'Air Hong Kong', 'SVY': 'Silk Way West', 'AZG': 'Silk Way',
         'MSX': 'EgyptAir Cargo'}


def km(a, b, c, d):
    r = math.radians; x = math.sin(r(c - a) / 2) ** 2 + math.cos(r(a)) * math.cos(r(c)) * math.sin(r(d - b) / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))


SOURCES = {  # ad: URL kalıbı ({lat},{lon},{r} NM). Hepsi anahtarsız, aynı JSON biçimi (ac listesi).
    'adsb.lol': 'https://api.adsb.lol/v2/lat/{lat}/lon/{lon}/dist/{r}',
    'adsb.fi': 'https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{r}',
    'adsb.one': 'https://api.adsb.one/v2/point/{lat}/{lon}/{r}'}


def live():
    ac, per = {}, {}
    for name, url in SOURCES.items():
        seen = set()
        for lat, lon in CIRCLES:
            for a in range(2):
                try:
                    r = requests.get(url.format(lat=lat, lon=lon, r=250), headers=UA, timeout=30); r.raise_for_status()
                    for x in (lambda j: j.get('ac') or j.get('aircraft') or [])(r.json()):
                        if x.get('hex') and isinstance(x.get('lat'), (int, float)):
                            seen.add(x['hex'])
                            if x['hex'] not in ac: ac[x['hex']] = x
                    break
                except Exception as e:  # noqa: BLE001
                    print(name, lat, lon, e); time.sleep(3)
            time.sleep(1.2)
        per[name] = len(seen)
    print('kaynak başına uçak:', per, '→ birleşik', len(ac))
    if len(ac) < 20: raise RuntimeError(f'çok az uçak ({len(ac)})')
    inbox = [x for x in ac.values() if BOX[0] <= x['lat'] <= BOX[1] and BOX[2] <= x['lon'] <= BOX[3]]
    gnd = lambda x: x.get('alt_baro') == 'ground'
    alt = lambda x: x.get('alt_baro') if isinstance(x.get('alt_baro'), (int, float)) else None
    cs = lambda x: (x.get('flight') or '').strip()
    air = [x for x in inbox if not gnd(x)]
    aps = {}
    for icao, (iata, name, la, lo) in AIRPORTS.items():
        near = [x for x in inbox if km(la, lo, x['lat'], x['lon']) <= 25]
        g = [x for x in near if gnd(x)]; low = [x for x in near if not gnd(x) and alt(x) is not None and alt(x) < 10000]
        aps[iata] = {'icao': icao, 'name': name, 'ground': len(g), 'low': len(low), 'total': len(near)}
    cargo = []
    for x in air:
        c = cs(x)
        if c[:3] in CARGO: cargo.append({'cs': c, 'op': CARGO[c[:3]], 'type': x.get('t') or '', 'alt': alt(x), 'lat': round(x['lat'], 2), 'lon': round(x['lon'], 2)})
    ops = {}
    for x in air:
        c = cs(x)[:3]
        if re.fullmatch(r'[A-Z]{3}', c): ops[c] = ops.get(c, 0) + 1
    hi = [x for x in air if (alt(x) or 0) >= 25000]
    return {'updated': dt.datetime.now(TZ).strftime('%Y-%m-%d %H:%M'), 'total': len(inbox), 'airborne': len(air), 'cruise': len(hi),
            'ground': len(inbox) - len(air), 'cargo_n': len(cargo), 'cargo': sorted(cargo, key=lambda z: z['cs'])[:60],
            'ops': sorted(ops.items(), key=lambda z: -z[1])[:15], 'airports': aps, 'sources': per}


def dhmi(old):
    today = dt.date.today().isoformat()
    if old and old.get('checked') == today: return old
    r = requests.get('https://www.dhmi.gov.tr/Sayfalar/Istatistikler.aspx', headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36'}, timeout=60)
    page = r.text.replace('\\u002f', '/').replace('\\/', '/')
    links = re.findall(r'([^"\'<>\s]*Attachments/(\d+)/[^"\'<>]*?\.xlsx)', page, re.I)
    links = [(l, int(i)) for l, i in links if any(k in urllib.parse.unquote(l).upper() for k in ('TÜMÜ', 'TUMU'))]
    BR = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36'}
    pre = 'https://www.dhmi.gov.tr/Lists/Istatislikler/Attachments/{}/' + urllib.parse.quote('TÜMÜ.xlsx')
    if links:
        href, aid = max(links, key=lambda z: z[1]); url = urllib.parse.urljoin('https://www.dhmi.gov.tr/', href.replace('&amp;', '&')); b = None
    else:  # sayfa bağlantıları vermiyorsa (bot filtresi): bilinen son numaradan (444) yukarı numaraları dene
        print('dhmi sayfa bağlantısız:', r.status_code, len(page), '→ numara taraması')
        base = max(444, (old or {}).get('id') or 0); aid = url = b = None
        for i in range(base, base + 14):
            try:
                x = requests.get(pre.format(i), headers=BR, timeout=60)
                if x.status_code == 200 and x.content[:2] == b'PK': aid, url, b = i, pre.format(i), x
                elif i > base and aid and x.status_code == 404: continue
            except Exception as e: print('dhmi', i, str(e)[:80])  # noqa: BLE001
        if not aid: raise RuntimeError('TÜMÜ.xlsx indirilemedi (sayfa ve numara taraması)')
    if old and old.get('id') == aid: old['checked'] = today; return old
    if b is None:
        b = requests.get(url, headers=BR, timeout=120); b.raise_for_status()
    import io, openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(b.content), data_only=True, read_only=True)
    sheets = {}
    for ws in wb.worksheets:
        rows = []
        for r in ws.iter_rows(values_only=True):
            v = [(round(c, 2) if isinstance(c, float) else c if isinstance(c, (int, str)) else (str(c) if c is not None else None)) for c in r]
            while v and v[-1] in (None, ''): v.pop()
            if any(c not in (None, '') for c in v): rows.append(v)
            if len(rows) >= 120: break
        sheets[ws.title] = rows
    return {'id': aid, 'url': url, 'checked': today, 'sheets': sheets}


def main():
    try: old = json.load(open(D, encoding='utf-8'))
    except Exception: old = {}  # noqa: BLE001
    out = dict(old)
    try:
        lv = live(); out['live'] = lv
        h = [z for z in old.get('hist', []) if z.get('t', '') >= (dt.datetime.now(TZ) - dt.timedelta(days=14)).strftime('%Y-%m-%d %H:%M')]
        h.append({'t': lv['updated'], 'air': lv['airborne'], 'cr': lv['cruise'], 'cg': lv['cargo_n'],
                  'ap': {k: [v['ground'], v['low']] for k, v in lv['airports'].items()}})
        out['hist'] = h
        print('live', lv['total'], 'uçak,', lv['cargo_n'], 'kargo')
    except Exception as e:  # noqa: BLE001
        print('live HATA', e)
    if 'live' not in sys.argv[1:]:
        try: out['dhmi'] = dhmi(old.get('dhmi')); print('dhmi', out['dhmi'].get('id'), list(out['dhmi'].get('sheets', {}))[:8])
        except Exception as e: print('dhmi HATA', e)  # noqa: BLE001
    if out != old:
        open(D, 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
