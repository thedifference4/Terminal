#!/usr/bin/env python3
"""Revenue drivers for A · ANALYSIS › FCST → data/dcf/drv.json.
Türkiye from EVDS tables in data/ (drv_cpi CPI main groups, drv_ipi industrial production and drv_ppi producer prices
by NACE division, drv_card card spending by merchant sector, drv_km card-payment index) and makro/data/cb_m.txt
(USD/TRY); US from data/fred_drv.json (scripts/fred.py). Each series: annual level (average; weekly card spending
summed), annual growth %, trailing-12-month growth, kind v volume (real) / n nominal value / p price.
'map' ties TradingView industries (keywords) and sectors to the series an analyst would look at first."""
import datetime as dt
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'data'

CPI = {'GENEL': 'TÜFE genel', '01': 'TÜFE gıda ve alkolsüz içecekler', '02': 'TÜFE alkollü içecekler ve tütün', '03': 'TÜFE giyim ve ayakkabı',
       '04': 'TÜFE konut, su, elektrik, gaz', '05': 'TÜFE mobilya ve ev eşyası', '06': 'TÜFE sağlık', '07': 'TÜFE ulaştırma',
       '08': 'TÜFE bilgi ve iletişim', '09': 'TÜFE eğlence ve kültür', '10': 'TÜFE eğitim', '11': 'TÜFE lokanta ve konaklama',
       '12': 'TÜFE sigorta ve finansal hizmetler', '13': 'TÜFE kişisel bakım ve diğer'}
NACE = {'BCD': 'toplam sanayi', 'B': 'madencilik', 'C': 'imalat', 'D': 'elektrik, gaz', 'E': 'su, atık', 'BE36': 'toplam', 'B06': 'ham petrol ve doğal gaz',
        'B07': 'metal cevherleri', 'C10': 'gıda', 'C11': 'içecek', 'C13': 'tekstil', 'C14': 'giyim', 'C15': 'deri, ayakkabı', 'C17': 'kâğıt',
        'C19': 'rafine petrol', 'C20': 'kimya', 'C21': 'ilaç', 'C22': 'kauçuk, plastik', 'C23': 'metalik olmayan mineraller (çimento, cam, seramik)',
        'C24': 'ana metal (demir-çelik, alüminyum)', 'C25': 'metal ürünler', 'C26': 'bilgisayar, elektronik', 'C27': 'elektrikli teçhizat',
        'C28': 'makine', 'C29': 'motorlu kara taşıtları', 'C30': 'diğer ulaşım araçları (savunma, havacılık, raylı)', 'C31': 'mobilya'}
CARD = {1: 'toplam', 2: 'araba kiralama', 3: 'araç satış, servis, yedek parça', 4: 'akaryakıt', 5: 'çeşitli gıda', 6: 'doğrudan pazarlama',
        7: 'eğitim, kırtasiye', 8: 'elektronik eşya, bilgisayar', 9: 'giyim ve aksesuar', 10: 'havayolları', 11: 'hizmet sektörleri', 12: 'konaklama',
        13: 'kulüp, dernek', 14: 'içkili yerler', 15: 'kuyumcular', 16: 'market ve AVM', 17: 'mobilya ve dekorasyon', 18: 'müteahhit işleri',
        19: 'sağlık ve kozmetik', 20: 'seyahat acentesi, taşımacılık', 21: 'sigorta', 22: 'telekomünikasyon', 23: 'yapı malzemeleri, hırdavat',
        24: 'yemek', 25: 'kamu, vergi ödemeleri', 26: 'bireysel emeklilik', 50: 'internetten alışveriş'}
KM = {'D1': ('Kartlı ödeme endeksi (nominal)', 'n'), 'D2': ('Kartlı ödeme endeksi (reel)', 'v'), 'D3': ('Hanehalkı kartlı ödeme (nominal)', 'n'), 'D4': ('Hanehalkı kartlı ödeme (reel)', 'v')}

# (industry keywords, TR series, US series): first match wins; then the sector table
MAP = [
    (['food retail', 'supermarket', 'food distributors', 'discount stores', 'wholesale distributors'], ['card.16', 'card.5', 'cpi.01', 'ipi.C10'], ['RSDBS', 'CUSR0000SAF11', 'PCE']),
    (['apparel', 'footwear', 'department stores', 'textiles'], ['card.9', 'cpi.03', 'ipi.C14', 'ipi.C13'], ['RSCCAS', 'CPIAPPSL', 'PCE']),
    (['electronics/appliance stores', 'electronics distributors', 'home furnishings', 'home improvement', 'electronics/appliances', 'household/personal care'],
     ['card.8', 'card.17', 'cpi.05', 'ipi.C27'], ['RSEAS', 'RSFHFS', 'RSBMGESD', 'PCE']),
    (['internet retail', 'catalog/specialty distribution'], ['card.50', 'card.1', 'km.D2'], ['RSNSR', 'RSXFS', 'PCE']),
    (['drugstore', 'pharmacies'], ['card.19', 'cpi.06'], ['RSHPCS', 'CPIMEDSL']),
    (['airlines'], ['card.10', 'card.20', 'cpi.07', 'usd'], ['AIRRPMTSI', 'CUSR0000SETG01', 'PCE']),
    (['hotels', 'restaurants', 'casinos', 'cruise', 'recreational', 'movies', 'other consumer services'], ['card.12', 'card.24', 'cpi.11', 'cpi.09'], ['RSFSDP', 'CUSR0000SEFV', 'PCE']),
    (['beverages', 'tobacco'], ['ipi.C11', 'cpi.02', 'ppi.C11', 'cpi.01'], ['IPG311A2S', 'CUSR0000SAF11', 'PCE']),
    (['food:', 'agricultural commodities', 'food specialty'], ['ipi.C10', 'ppi.C10', 'cpi.01', 'card.16'], ['IPG311A2S', 'CUSR0000SAF11', 'RSDBS']),
    (['motor vehicles', 'auto parts', 'trucks/construction/farm', 'automotive aftermarket'], ['ipi.C29', 'ppi.C29', 'card.3', 'usd'], ['TOTALSA', 'IPG3361T3S', 'CUSR0000SETA01', 'RSMVPD']),
    (['steel', 'aluminum', 'other metals', 'metal fabrication', 'precious metals'], ['ipi.C24', 'ppi.C24', 'ipi.C25', 'usd'], ['IPG331S', 'WPU101', 'PCOPPUSDM']),
    (['chemicals', 'industrial specialties', 'agricultural chemicals'], ['ipi.C20', 'ppi.C20', 'ipi.C22', 'usd'], ['IPG325S', 'PCU325325', 'IPMAN']),
    (['construction materials'], ['ipi.C23', 'ppi.C23', 'card.23', 'card.18'], ['TTLCONS', 'HOUST', 'PPIACO']),
    (['engineering & construction', 'homebuilding', 'building products'], ['card.23', 'card.18', 'ipi.C23', 'cpi.04'], ['TTLCONS', 'HOUST', 'RSBMGESD']),
    (['oil refining', 'integrated oil', 'oil & gas production', 'oil & gas pipelines', 'contract drilling', 'oilfield services', 'coal'],
     ['ipi.C19', 'ppi.C19', 'card.4', 'usd'], ['MCOILWTICO', 'IPG211S', 'CUSR0000SETB01', 'RSGASS']),
    (['gas distributors'], ['ppi.D', 'cpi.04', 'ipi.D'], ['MHHNGSP', 'IPUTIL', 'CUSR0000SEHF01']),
    (['electric utilities', 'alternative power', 'water utilities'], ['ipi.D', 'ppi.D', 'cpi.04'], ['IPUTIL', 'CUSR0000SEHF01', 'MHHNGSP']),
    (['telecommunications', 'wireless', 'cable/satellite'], ['card.22', 'cpi.08', 'km.D1'], ['PCE', 'CUSR0000SAS', 'Y001RC1Q027SBEA']),
    (['packaged software', 'information technology services', 'internet software', 'computer communications', 'computer processing'],
     ['cpi.08', 'usd', 'km.D1'], ['Y001RC1Q027SBEA', 'PNFI', 'PCE']),
    (['data processing', 'finance/rental/leasing', 'investment banks/brokers', 'savings banks', 'major banks', 'regional banks', 'financial conglomerates', 'investment managers'],
     ['km.D1', 'card.1', 'card.50', 'cpi.12'], ['PCE', 'RSAFS', 'REVOLSL', 'RSNSR']),
    (['semiconductors', 'electronic components', 'computer peripherals', 'electronic equipment', 'electronic production equipment', 'telecommunications equipment'],
     ['ipi.C26', 'ppi.C26', 'card.8', 'usd'], ['IPG3344S', 'Y033RC1Q027SBEA', 'NEWORDER']),
    (['aerospace & defense'], ['ipi.C30', 'usd', 'ipi.C'], ['IPG3364S', 'NEWORDER', 'DGORDER']),
    (['industrial machinery', 'electrical products', 'tools & hardware', 'industrial conglomerates', 'miscellaneous manufacturing'],
     ['ipi.C28', 'ipi.C27', 'ppi.C28', 'usd'], ['IPG333S', 'NEWORDER', 'DGORDER']),
    (['pharmaceuticals', 'biotechnology', 'medical', 'hospital', 'health'], ['card.19', 'cpi.06', 'ipi.C21', 'ppi.C21'], ['DHLCRC1Q027SBEA', 'CPIMEDSL', 'RSHPCS']),
    (['insurance', 'insurance brokers', 'life/health', 'property/casualty', 'multi-line'], ['card.21', 'cpi.12', 'cpi.GENEL'], ['PCE', 'CPIMEDSL', 'CUSR0000SAH1']),
    (['real estate', 'reit'], ['cpi.04', 'card.18', 'card.23'], ['CUSR0000SAH1', 'HOUST', 'TTLCONS']),
    (['marine shipping', 'trucking', 'railroads', 'air freight', 'other transportation'], ['card.20', 'ipi.C', 'usd'], ['TSIFRGHT', 'INDPRO', 'MCOILWTICO']),
    (['pulp & paper', 'containers/packaging', 'paper'], ['ipi.C17', 'ppi.C17', 'ipi.C22'], ['IPG322S', 'IPMAN', 'PPIACO']),
    (['advertising', 'publishing', 'broadcasting', 'media'], ['cpi.09', 'km.D1', 'cpi.08'], ['PCE', 'GDP', 'CUSR0000SAS']),
    (['jewel'], ['card.15', 'cpi.13'], ['PCE', 'RSXFS']),
    (['furniture'], ['ipi.C31', 'card.17', 'cpi.05'], ['RSFHFS', 'HOUST', 'PCE']),
]
SECTOR = {
    'Retail Trade': (['card.1', 'card.16', 'cpi.GENEL'], ['RSXFS', 'PCE', 'CPIAUCSL']),
    'Consumer Non-Durables': (['ipi.C10', 'cpi.01', 'card.16'], ['PCE', 'CUSR0000SAF11', 'IPG311A2S']),
    'Consumer Durables': (['ipi.C27', 'ipi.C29', 'cpi.05'], ['DGORDER', 'TOTALSA', 'PCE']),
    'Consumer Services': (['card.12', 'card.24', 'cpi.11'], ['RSFSDP', 'PCE', 'CUSR0000SEFV']),
    'Producer Manufacturing': (['ipi.C28', 'ipi.C', 'ppi.C', 'usd'], ['IPMAN', 'NEWORDER', 'DGORDER']),
    'Process Industries': (['ipi.C20', 'ipi.C', 'ppi.C', 'usd'], ['IPMAN', 'IPG325S', 'PPIACO']),
    'Non-Energy Minerals': (['ipi.C23', 'ipi.C24', 'ppi.C24'], ['IPG331S', 'TTLCONS', 'PCOPPUSDM']),
    'Energy Minerals': (['ipi.C19', 'ppi.C19', 'usd'], ['MCOILWTICO', 'IPG211S', 'CUSR0000SETB01']),
    'Utilities': (['ipi.D', 'ppi.D', 'cpi.04'], ['IPUTIL', 'CUSR0000SEHF01', 'MHHNGSP']),
    'Electronic Technology': (['ipi.C26', 'ipi.C27', 'usd'], ['IPG3344S', 'Y033RC1Q027SBEA', 'NEWORDER']),
    'Technology Services': (['cpi.08', 'km.D1', 'usd'], ['Y001RC1Q027SBEA', 'PNFI', 'PCE']),
    'Health Technology': (['cpi.06', 'ipi.C21', 'card.19'], ['DHLCRC1Q027SBEA', 'CPIMEDSL', 'RSHPCS']),
    'Health Services': (['cpi.06', 'card.19'], ['DHLCRC1Q027SBEA', 'CPIMEDSL']),
    'Transportation': (['card.20', 'cpi.07', 'usd'], ['TSIFRGHT', 'AIRRPMTSI', 'MCOILWTICO']),
    'Communications': (['card.22', 'cpi.08'], ['PCE', 'CUSR0000SAS']),
    'Finance': (['km.D1', 'card.1', 'cpi.GENEL'], ['PCE', 'BUSLOANS', 'REVOLSL']),
    'Industrial Services': (['card.18', 'ipi.BCD', 'usd'], ['TTLCONS', 'PNFI', 'IPG211S']),
    'Commercial Services': (['card.11', 'km.D1', 'cpi.GENEL'], ['PCE', 'PNFI', 'GDP']),
    'Distribution Services': (['card.1', 'ipi.C', 'cpi.GENEL'], ['RSAFS', 'IPMAN', 'PPIACO']),
    'Miscellaneous': (['ipi.BCD', 'km.D1', 'cpi.GENEL'], ['GDP', 'PCE', 'INDPRO']),
}


def table(name):
    """EVDS table → {column code: [(date, value)]}."""
    p = D / f'{name}.txt'
    if not p.exists():
        p = ROOT / 'makro' / 'data' / f'{name}.txt'
    if not p.exists():
        return {}
    lines = p.read_text(encoding='utf-8').split('\n')
    hi = next((i for i, l in enumerate(lines) if l.startswith('| Tarih |')), None)
    if hi is None:
        return {}
    cols = [c.strip() for c in lines[hi].strip('|').split('|')]
    out = {c: [] for c in cols[1:]}
    for l in lines[hi + 2:]:
        if not l.startswith('|'):
            break
        cells = [c.strip() for c in l.strip('|').split('|')]
        t = cells[0]
        if re.fullmatch(r'\d{4}-\d{1,2}', t):
            d = dt.date(int(t[:4]), int(t[5:]), 1)
        elif re.fullmatch(r'\d\d-\d\d-\d{4}', t):
            d = dt.date(int(t[6:]), int(t[3:5]), int(t[:2]))
        else:
            continue
        for c, v in zip(cols[1:], cells[1:]):
            try:
                out[c].append((d, float(v)))
            except ValueError:
                pass
    return {c: sorted(v) for c, v in out.items() if v}


def series(rows, f, flow=False):
    """rows [(date, value)], f 'm'|'q'|'w' → {y: {yr: growth %}, lv: {yr: level}, ttm, last}"""
    per = {'m': 12, 'q': 4, 'w': 52}[f]
    by = {}
    for d, v in rows:
        by.setdefault(d.year, []).append(v)
    # a monthly year with one month missing still counts (US data for October 2025 were never published)
    cy = dt.date.today().year
    full = {y: vs for y, vs in by.items() if len(vs) >= (50 if f == 'w' else per - 1 if f == 'm' and y < cy else per)}
    lv = {y: (sum(vs) if flow else sum(vs) / len(vs)) for y, vs in full.items()}
    g = {y: round((lv[y] / lv[y - 1] - 1) * 100, 2) for y in lv if y - 1 in lv and lv[y - 1] > 0}
    vals = [v for _, v in rows]
    ttm = None
    if len(vals) >= 2 * per:
        a, b = sum(vals[-per:]), sum(vals[-2 * per:-per])
        ttm = round((a / b - 1) * 100, 2) if b > 0 else None
    return {'y': g, 'lv': {y: round(v, 4) for y, v in lv.items()}, 'ttm': ttm, 'last': rows[-1][0].isoformat() if rows else None}


def main():
    tr, us = {}, {}
    for code, rows in table('drv_cpi').items():
        k = code.split('_')[-1]
        tr['cpi.' + k] = {'n': CPI.get(k, k), 'k': 'p', 'src': 'TÜİK via EVDS', **series(rows, 'm')}
    for code, rows in table('drv_ipi').items():
        k = code.split('_')[-1]
        tr['ipi.' + k] = {'n': 'Sanayi üretimi: ' + NACE.get(k, k), 'k': 'v', 'src': 'TÜİK via EVDS', **series(rows, 'm')}
    for code, rows in table('drv_ppi').items():
        k = code.split('_')[-1]
        tr['ppi.' + k] = {'n': 'ÜFE: ' + NACE.get(k, k), 'k': 'p', 'src': 'TÜİK via EVDS', **series(rows, 'm')}
    for code, rows in table('drv_card').items():
        k = int(code.split('KT')[-1])
        tr[f'card.{k}'] = {'n': 'Kartlı harcama: ' + CARD.get(k, str(k)), 'k': 'n', 'src': 'BKM via EVDS (haftalık)', **series(rows, 'w', flow=True)}
    for code, rows in table('drv_km').items():
        k = code.split('_')[-1]
        n, kind = KM.get(k, (k, 'n'))
        tr['km.' + k] = {'n': n, 'k': kind, 'src': 'TCMB Kartmetre via EVDS', **series(rows, 'm')}
    fxt = table('drv_fx')
    for code, k, n in (('TP_DK_USD_A_YTL', 'usd', 'USD/TRY (ortalama)'), ('TP_DK_EUR_A_YTL', 'eur', 'EUR/TRY (ortalama)')):
        fx = fxt.get(code) or (table('cb_m').get(code) if k == 'usd' else None)
        if fx:
            tr[k] = {'n': n, 'k': 'p', 'src': 'TCMB via EVDS', **series(fx, 'm')}
    p = D / 'fred_drv.json'
    if p.exists():
        for i, s in json.loads(p.read_text())['s'].items():
            rows = [(dt.date.fromisoformat(d), v) for d, v in zip(s['d'], s['v'])]
            us[i] = {'n': s['t'], 'k': s.get('k', 'n'), 'src': 'FRED', **series(rows, s['f'])}
    if 'INDPRO' not in us and (D / 'fred.json').exists():
        s = json.loads((D / 'fred.json').read_text())['s'].get('INDPRO')
        if s:
            us['INDPRO'] = {'n': s['t'], 'k': 'v', 'src': 'FRED', **series([(dt.date.fromisoformat(d), v) for d, v in zip(s['d'], s['v']) if d >= '2000'], 'm')}
    mk = json.loads((D / 'dcf' / 'market.json').read_text()) if (D / 'dcf' / 'market.json').exists() else {}
    sv = mk.get('survey') or {}
    out = {'asof': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M'), 'tr': tr, 'us': us,
           'infl': {'tr': 'cpi.GENEL', 'us': 'CPIAUCSL'},
           'exp': {'tr': {'cpi_12m': sv.get('cpi_12m'), 'cpi_24m': sv.get('cpi_24m'), 'cpi_5y': sv.get('cpi_5y'), 'gdp_ny': sv.get('gdp_ny'), 'date': sv.get('date')},
                   'us': {'cpi_lr': mk.get('us_infl_lr', 2.3)}},
           'map': [{'k': k, 'tr': a, 'us': b} for k, a, b in MAP], 'sec': {k: {'tr': a, 'us': b} for k, (a, b) in SECTOR.items()}}
    (D / 'dcf' / 'drv.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'drivers: TR {len(tr)}, US {len(us)}')


if __name__ == '__main__':
    main()
