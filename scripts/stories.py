#!/usr/bin/env python3
"""Headline-style one-liners for the ALERT band, written from the charts and tables of every tab.

Reads the page's own data files (data/*.txt: EVDS, markets, funds, fundamentals, shipping, KAP calendar...) and the
BDDK bulletins of the makro/ section (makro/bddk/w = weekly, m = monthly), and writes data/stories.txt:
  id  tag  headline  src  page  fn  weight  asof
The page shows a rotating subset (it swaps part of the set every 30 minutes), so the band changes through the day.
A story whose data is missing is simply skipped. Runs hourly in feeds.yml and after EVDS / BDDK refreshes.
"""
import datetime as dt
import json
import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'data'
BD = ROOT / 'makro' / 'bddk'
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(TZ)
AY = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
OUT = []


def isn(v):
    return isinstance(v, (int, float)) and math.isfinite(v)


def tr(v, d=1):
    """Turkish number format: 1.234,5"""
    if not isn(v):
        return '—'
    s = f'{abs(v):,.{d}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    return ('−' if v < 0 else '') + s


def sg(v, d=1):
    return ('+' if isn(v) and v > 0 else '') + tr(v, d)


def num(x):
    try:
        v = float(str(x).replace(',', '.')) if str(x).strip() not in ('', 'None', 'nan', 'null') else None
        return v if v is not None and math.isfinite(v) else None
    except ValueError:
        return None


def md(name):
    """EVDS markdown table -> list of dicts (date string in 'tarih'), oldest first, empty cells dropped."""
    p = D / f'{name}.txt'
    if not p.exists():
        return []
    rows, cols = [], None
    for ln in p.read_text(encoding='utf-8').splitlines():
        if not ln.startswith('|'):
            continue
        cells = [c.strip() for c in ln.strip('|').split('|')]
        if cells[0] == 'Tarih':
            cols = [c.replace('TP_', '') for c in cells]
            continue
        if cols is None or set(cells[0]) <= {'-', ' '}:
            continue
        r = {'tarih': cells[0]}
        for c, v in zip(cols[1:], cells[1:]):
            r[c] = num(v)
        rows.append(r)

    def key(r):
        t = r['tarih']
        m = re.match(r'(\d\d)-(\d\d)-(\d{4})$', t)
        if m:
            return f'{m[3]}-{m[2]}-{m[1]}'
        m = re.match(r'(\d{4})-(\d{1,2})$', t)
        if m:
            return f'{m[1]}-{int(m[2]):02d}'
        m = re.match(r'(\d{4})-Q(\d)$', t)
        return f'{m[1]}-Q{m[2]}' if m else t
    for r in rows:
        r['key'] = key(r)
    return sorted(rows, key=lambda r: r['key'])


def tsv(name):
    p = D / f'{name}.txt'
    if not p.exists():
        return []
    t = p.read_text(encoding='utf-8')
    if '```tsv' not in t:
        return []
    body = t.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')
    cols = body[0].split('\t')
    out = []
    for ln in body[1:]:
        c = ln.split('\t')
        out.append({k: (num(v) if num(v) is not None else v) for k, v in zip(cols, c)})
    return out


def last(rows, k, n=1):
    xs = [r for r in rows if isn(r.get(k))]
    return xs[-n] if len(xs) >= n else None


def mlabel(key):
    m = re.match(r'(\d{4})-(\d{2})', key)
    return f'{AY[int(m[2])]} {m[1]}' if m else key


def dlabel(key):
    m = re.match(r'(\d{4})-(\d{2})-(\d{2})', key)
    return f'{int(m[3])} {AY[int(m[2])]}' if m else key


def add(sid, tag, text, src, page, fn='', weight=2, asof=''):
    OUT.append([sid, tag, text, src, page, fn, str(weight), asof])



# ---- Turkish case suffixes for numbers and month names (news style: "%29,77'ye", "Ekim'de", "142 milyar dolardan")
_W = {1: 'bir', 2: 'iki', 3: 'üç', 4: 'dört', 5: 'beş', 6: 'altı', 7: 'yedi', 8: 'sekiz', 9: 'dokuz', 10: 'on', 20: 'yirmi', 30: 'otuz', 40: 'kırk', 50: 'elli',
      60: 'altmış', 70: 'yetmiş', 80: 'seksen', 90: 'doksan', 100: 'yüz', 1000: 'bin', 10**6: 'milyon', 10**9: 'milyar', 0: 'sıfır'}
_CASE = {  # word -> (dative, locative, ablative)
    'bir': ("'e", "'de", "'den"), 'iki': ("'ye", "'de", "'den"), 'üç': ("'e", "'te", "'ten"), 'dört': ("'e", "'te", "'ten"), 'beş': ("'e", "'te", "'ten"),
    'altı': ("'ya", "'da", "'dan"), 'yedi': ("'ye", "'de", "'den"), 'sekiz': ("'e", "'de", "'den"), 'dokuz': ("'a", "'da", "'dan"), 'on': ("'a", "'da", "'dan"),
    'yirmi': ("'ye", "'de", "'den"), 'otuz': ("'a", "'da", "'dan"), 'kırk': ("'a", "'ta", "'tan"), 'elli': ("'ye", "'de", "'den"), 'altmış': ("'a", "'ta", "'tan"),
    'yetmiş': ("'e", "'te", "'ten"), 'seksen': ("'e", "'de", "'den"), 'doksan': ("'a", "'da", "'dan"), 'yüz': ("'e", "'de", "'den"), 'bin': ("'e", "'de", "'den"),
    'milyon': ("'a", "'da", "'dan"), 'milyar': ("'a", "'da", "'dan"), 'sıfır': ("'a", "'da", "'dan")}


def _lastword(txt):
    t = txt.replace('.', '').replace('−', '').replace('+', '').replace('%', '').strip()
    part = t.split(',')[1].rstrip('0') if ',' in t and t.split(',')[1].strip('0') else t.split(',')[0]
    n = int(part) if part.isdigit() else 0
    if n == 0:
        return 'sıfır'
    if n % 10:
        return _W[n % 10]
    if n % 100:
        return _W[n % 100]
    if n % 1000:
        return 'yüz'
    if n % 10**6:
        return 'bin'
    return 'milyon' if n % 10**9 else 'milyar'


def ek(txt, case):
    """Attach the case suffix to a formatted number: case 'e' (dative), 'de' (locative), 'den' (ablative)."""
    return txt + _CASE[_lastword(txt)][{'e': 0, 'de': 1, 'den': 2}[case]]


_AYEK = {'Ocak': ("'a", "'ta", "'tan"), 'Şubat': ("'a", "'ta", "'tan"), 'Mart': ("'a", "'ta", "'tan"), 'Nisan': ("'a", "'da", "'dan"), 'Mayıs': ("'a", "'ta", "'tan"),
         'Haziran': ("'a", "'da", "'dan"), 'Temmuz': ("'a", "'da", "'dan"), 'Ağustos': ("'a", "'ta", "'tan"), 'Eylül': ("'e", "'de", "'den"), 'Ekim': ("'e", "'de", "'den"),
         'Kasım': ("'a", "'da", "'dan"), 'Aralık': ("'a", "'ta", "'tan")}


def ayek(key, case='de'):
    """'2026-10' -> "Ekim'de" (month only, year dropped when it is the current year)."""
    m = re.match(r'(\d{4})-(\d{2})', key)
    if not m:
        return key
    name = AY[int(m[2])]
    s = name + _AYEK[name][{'e': 0, 'de': 1, 'den': 2}[case]]
    return s if int(m[1]) == NOW.year else f'{m[1]} {s}'


def pct(v, d=1):
    return '%' + tr(v, d)


def yon(v, up='arttı', dn='azaldı', flat='değişmedi'):
    return up if v > 0 else dn if v < 0 else flat



def story(fn):
    def wrap():
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            print(f'{fn.__name__}: {e}', file=sys.stderr)
    STORIES.append(wrap)
    return fn


STORIES = []


# ------------------------------------------------------------------ Türkiye macro (EVDS)
@story
def inflation():
    idx = [x for x in md('eco_cpi') if isn(x.get('TUKFIY2025_GENEL'))]
    if len(idx) >= 14:
        a, p, y = idx[-1], idx[-2], idx[-13]
        yoy = (a['TUKFIY2025_GENEL'] / y['TUKFIY2025_GENEL'] - 1) * 100
        yoy_p = (p['TUKFIY2025_GENEL'] / idx[-14]['TUKFIY2025_GENEL'] - 1) * 100
        mom = (a['TUKFIY2025_GENEL'] / p['TUKFIY2025_GENEL'] - 1) * 100
        v = 'yükseldi' if yoy > yoy_p else 'geriledi' if yoy < yoy_p else 'yatay seyretti'
        add('cpi', 'ENFLASYON', f"Yıllık enflasyon {ayek(a['key'])} {ek(pct(yoy_p, 2), 'den')} {ek(pct(yoy, 2), 'e')} {v}. Aylık bazda fiyatlar {pct(mom, 2)} arttı.",
            'evds', 'eco', 'INFL', 3, a['key'])


@story
def expectations():
    r = [x for x in md('pka') if isn(x.get('PKAUO_S01_D_U'))]
    if len(r) < 2:
        return
    x, p = r[-1], r[-2]
    d = x['PKAUO_S01_D_U'] - p['PKAUO_S01_D_U']
    t = f"TCMB Piyasa Katılımcıları Anketi'nde yıl sonu enflasyon beklentisi {ek(pct(p['PKAUO_S01_D_U'], 2), 'den')} {ek(pct(x['PKAUO_S01_D_U'], 2), 'e')} {'yükseldi' if d > 0 else 'geriledi' if d < 0 else 'sabit kaldı'}."
    if isn(x.get('PKAUO_S05_C_U')):
        t += f" Katılımcılar 12 ay sonra doların {tr(x['PKAUO_S05_C_U'], 2)} lira olmasını bekliyor."
    add('pka', 'BEKLENTİ', t, 'evds', 'eco', 'ECO', 2, x['key'])


@story
def activity():
    r = md('eco_act')
    u = [y for y in r if isn(y.get('TIG08'))]
    if len(u) >= 2:
        a, p = u[-1], u[-2]
        add('unemp', 'İSTİHDAM', f"İşsizlik oranı {ayek(a['key'])} {ek(pct(a['TIG08']), 'e')} {'yükseldi' if a['TIG08'] > p['TIG08'] else 'geriledi' if a['TIG08'] < p['TIG08'] else 'sabit kaldı'}; bir önceki ay {pct(p['TIG08'])} seviyesindeydi.",
            'evds', 'eco', 'ACT', 2, a['key'])
    ip = [y for y in r if isn(y.get('TSANAYMT2021_BCD'))]
    if len(ip) >= 13:
        a = ip[-1]
        yoy = (a['TSANAYMT2021_BCD'] / ip[-13]['TSANAYMT2021_BCD'] - 1) * 100
        mom = (a['TSANAYMT2021_BCD'] / ip[-2]['TSANAYMT2021_BCD'] - 1) * 100
        add('ip', 'SANAYİ', f"Sanayi üretimi {ayek(a['key'])} aylık {pct(abs(mom))} {yon(mom)}; yıllık bazda değişim {pct(yoy)} oldu.", 'evds', 'eco', 'ACT', 2, a['key'])
    k = [y for y in r if isn(y.get('KKO_MA'))]
    if len(k) >= 2:
        a, p = k[-1], k[-2]
        add('kko', 'KAPASİTE', f"İmalat sanayinde kapasite kullanım oranı {ayek(a['key'])} {pct(a['KKO_MA'])} oldu; önceki ay {pct(p['KKO_MA'])} seviyesindeydi.", 'evds', 'eco', 'ACT', 1, a['key'])
    c = [y for y in r if isn(y.get('TG2_Y01'))]
    if len(c) >= 2:
        a, p = c[-1], c[-2]
        add('conf', 'GÜVEN', f"Tüketici güven endeksi {ayek(a['key'])} {ek(tr(p['TG2_Y01']), 'den')} {ek(tr(a['TG2_Y01']), 'e')} {'yükseldi' if a['TG2_Y01'] > p['TG2_Y01'] else 'geriledi'}. Endeksin 100'ün altında kalması tüketicilerin kötümser olduğuna işaret ediyor.",
            'evds', 'eco', 'ACT', 1, a['key'])


@story
def gdp():
    r = [x for x in md('eco_gdp') if isn(x.get('GSYIH60_HY_B1GQ'))]
    if len(r) >= 5:
        a = r[-1]
        yoy = (a['GSYIH60_HY_B1GQ'] / r[-5]['GSYIH60_HY_B1GQ'] - 1) * 100
        q = a['tarih'].replace('-Q', '. çeyrekte ').replace('-', ' ')
        m = re.match(r'(\d{4})-Q(\d)', a['key'])
        q = f"{m[1]} yılının {m[2]}. çeyreğinde" if m else a['tarih']
        add('gdp', 'BÜYÜME', f"Türkiye ekonomisi {q} yıllık {pct(abs(yoy))} {'büyüdü' if yoy >= 0 else 'daraldı'}.", 'evds', 'eco', 'GDP', 2, a['key'])


@story
def external():
    ca = [x for x in md('eco_ext') if isn(x.get('HARICCARIACIK_K1'))]
    if len(ca) >= 12:
        a = ca[-1]
        s12 = sum(x['HARICCARIACIK_K1'] for x in ca[-12:]) / 1000
        v = a['HARICCARIACIK_K1'] / 1000
        add('ca', 'CARİ DENGE', f"Cari işlemler hesabı {ayek(a['key'])} {tr(abs(v), 2)} milyar dolar {'fazla' if v > 0 else 'açık'} verdi. Yıllıklandırılmış cari {'açık' if s12 < 0 else 'fazla'} {tr(abs(s12), 1)} milyar dolar oldu.",
            'evds', 'eco', 'BOP', 2, a['key'])


@story
def reserves():
    r = [x for x in md('reserves') if isn(x.get('AB_TOPLAM'))]
    if len(r) >= 5:
        a, p, m = r[-1], r[-2], r[-5]
        d1, d4 = (a['AB_TOPLAM'] - p['AB_TOPLAM']) / 1000, (a['AB_TOPLAM'] - m['AB_TOPLAM']) / 1000
        add('res', 'TCMB REZERV', f"TCMB brüt rezervleri {dlabel(a['key'])} ile biten haftada {tr(abs(d1), 1)} milyar dolar {'artarak' if d1 > 0 else 'azalarak'} {tr(a['AB_TOPLAM'] / 1000, 1)} milyar dolara {'çıktı' if d1 > 0 else 'indi'}. Son dört haftadaki değişim {sg(d4)} milyar dolar.",
            'evds', 'fx', 'REZV', 2, a['key'])


@story
def foreigners():
    f = [x for x in md('nonres') if isn(x.get('MKNETHAR_M8'))]
    if len(f) >= 4:
        a = f[-1]
        s4 = sum(x['MKNETHAR_M8'] for x in f[-4:])
        v = a['MKNETHAR_M8']
        add('nonres', 'YABANCI', f"Yurt dışı yerleşikler {dlabel(a['key'])} ile biten haftada devlet tahvillerinde {tr(abs(v), 0)} milyon dolarlık net {'alım' if v > 0 else 'satış'} yaptı. Son dört haftada net {'giriş' if s4 > 0 else 'çıkış'} {tr(abs(s4), 0)} milyon dolar.",
            'evds', 'fx', 'FLOW', 2, a['key'])


@story
def rates():
    r = [x for x in md('rates') if isn(x.get('BISTTLREF_ORAN'))]
    pol = last(md('polrates1'), 'BISPOLFAIZ_TUR')
    if len(r) >= 6:
        a, w = r[-1], r[-6]
        d = (a['BISTTLREF_ORAN'] - w['BISTTLREF_ORAN']) * 100
        t = f"Gecelik referans faiz TLREF bir haftada {tr(abs(d), 0)} baz puan {'yükselerek' if d > 0 else 'düşerek'} {ek(pct(a['BISTTLREF_ORAN'], 2), 'e')} {'çıktı' if d > 0 else 'geriledi'}."
        if pol:
            g = (a['BISTTLREF_ORAN'] - pol['BISPOLFAIZ_TUR']) * 100
            t += f" Piyasa faizi {pct(pol['BISPOLFAIZ_TUR'], 2)} olan politika faizinin {tr(abs(g), 0)} baz puan {'üzerinde' if g > 0 else 'altında'} oluşuyor."
        add('tlref', 'PARA PİYASASI', t, 'evds', 'mm', '', 2, a['key'])
    if pol:
        cpi = [x for x in md('eco_cpi') if isn(x.get('TUKFIY2025_GENEL'))]
        if len(cpi) >= 13:
            yoy = (cpi[-1]['TUKFIY2025_GENEL'] / cpi[-13]['TUKFIY2025_GENEL'] - 1) * 100
            real = ((1 + pol['BISPOLFAIZ_TUR'] / 100) / (1 + yoy / 100) - 1) * 100
            add('real', 'REEL FAİZ', f"Politika faizi {pct(pol['BISPOLFAIZ_TUR'], 2)}, yıllık enflasyon {pct(yoy, 2)} ile reel faiz {pct(real, 1)} seviyesinde {'pozitif' if real > 0 else 'negatif'} bölgede.",
                'evds', 'fixed', '', 2, pol['key'])
    p = md('polrates1')
    if p:
        a = p[-1]
        cmp_ = [('Fed', 'BISPOLFAIZ_USA'), ('ECB', 'BISPOLFAIZ_XM'), ('İngiltere Merkez Bankası', 'BISPOLFAIZ_GBR'), ('Brezilya', 'BISPOLFAIZ_BRA'), ('Meksika', 'BISPOLFAIZ_MEX')]
        parts = [f"{n} {pct(a[k], 2)}" for n, k in cmp_ if isn(a.get(k))]
        if parts:
            add('cb', 'MERKEZ BANKALARI', 'Küresel politika faizlerinde son tablo: ' + ', '.join(parts) + '.', 'evds', 'eco', 'CB', 1, a['key'])


@story
def loans_rates():
    rows = [x for x in md('cr_rates') if isn(x.get('KTF101'))]
    if len(rows) >= 5:
        a, m = rows[-1], rows[-5]
        d = a['KTF101'] - m['KTF101']
        t = f"Bankaların ihtiyaç kredisi faizi son dört haftada {tr(abs(d), 2)} puan {'yükselerek' if d > 0 else 'düşerek'} {ek(pct(a['KTF101'], 2), 'e')} {'çıktı' if d > 0 else 'geriledi'}."
        if isn(a.get('KTF17')) and isn(a.get('TRY_MT06')):
            t += f" Ticari kredide faiz {pct(a['KTF17'], 2)}, TL mevduatta {pct(a['TRY_MT06'], 2)}."
        add('lrates', 'KREDİ FAİZİ', t, 'evds', 'credit', '', 2, a['key'])


@story
def loans_growth():
    r = [x for x in md('cr_loans') if isn(x.get('HPBITABLO6_1'))]
    if len(r) >= 53:
        a = r[-1]
        tot = (a['HPBITABLO6_1'] / r[-53]['HPBITABLO6_1'] - 1) * 100
        t = f"Toplam kredi hacmi bir yılda {pct(tot)} büyüdü."
        if isn(a.get('HPBITABLO6_33')) and isn(r[-53].get('HPBITABLO6_33')):
            t += f" Bireysel kredi kartı borçlarındaki artış {ek(pct((a['HPBITABLO6_33'] / r[-53]['HPBITABLO6_33'] - 1) * 100), 'e')} ulaştı."
        add('lgrow', 'KREDİ HACMİ', t, 'evds', 'credit', '', 2, a['key'])


@story
def housing():
    r = md('pm_house')
    s = [x for x in r if isn(x.get('AKONUTSAT1_KTRTOPLAM'))]
    if len(s) >= 13:
        a = s[-1]
        yoy = (a['AKONUTSAT1_KTRTOPLAM'] / s[-13]['AKONUTSAT1_KTRTOPLAM'] - 1) * 100
        t = f"Konut satışları {ayek(a['key'])} geçen yılın aynı ayına göre {pct(abs(yoy))} {'artarak' if yoy > 0 else 'azalarak'} {tr(a['AKONUTSAT1_KTRTOPLAM'], 0)} adet oldu."
        if isn(a.get('AKONUTSAT2_KTRTOPLAM')):
            t += f" İpotekli satışların payı {pct(a['AKONUTSAT2_KTRTOPLAM'] / a['AKONUTSAT1_KTRTOPLAM'] * 100)}."
        add('house', 'KONUT', t, 'evds', 'private', 'TRPM', 1, a['key'])
    k = [x for x in r if isn(x.get('KFE_TR'))]
    if len(k) >= 13:
        a = k[-1]
        add('kfe', 'KONUT FİYATI', f"Konut fiyatları {ayek(a['key'])} yıllık {pct((a['KFE_TR'] / k[-13]['KFE_TR'] - 1) * 100)} arttı.", 'evds', 'eco', 'INFL', 1, a['key'])


@story
def reer():
    r = [x for x in md('reer') if isn(x.get('RK_T1_Y'))]
    if len(r) >= 13:
        a = r[-1]
        d = a['RK_T1_Y'] - r[-13]['RK_T1_Y']
        add('reer', 'REEL KUR', f"TÜFE bazlı reel efektif döviz kuru {ayek(a['key'])} {ek(tr(a['RK_T1_Y'], 1), 'e')} {'yükseldi' if d > 0 else 'geriledi'}; TL bir yılda reel olarak {tr(abs(d), 1)} puan {'değer kazandı' if d > 0 else 'değer kaybetti'}.",
            'evds', 'fx', '', 1, a['key'])


# ------------------------------------------------------------------ BDDK (makro/bddk)
def bddk(path):
    p = BD / path
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else None


@story
def bddk_weekly():
    L = bddk('w/p10001/t289.json')
    if L:
        ks = sorted(L['rows'])
        a, w = L['rows'][ks[-1]], L['rows'][ks[-2]]
        y = L['rows'][ks[-53]] if len(ks) > 53 else None
        tot = a[0][2]
        wk = (tot / w[0][2] - 1) * 100
        t = f"BDDK haftalık bültenine göre bankacılık sektörünün kredi hacmi {dlabel(ks[-1])} haftasında {pct(abs(wk), 2)} {'artarak' if wk > 0 else 'azalarak'} {tr(tot / 1e6, 2)} trilyon liraya {'yükseldi' if wk > 0 else 'geriledi'}."
        if y:
            t += f" Yıllık büyüme {pct((tot / y[0][2] - 1) * 100)}."
        add('bddk_loans', 'BDDK', t, 'bddk', 'data', 'BDDK', 2, ks[-1])
    M = bddk('w/p10001/t292.json')
    if M:
        ks = sorted(M['rows'])
        a, w = M['rows'][ks[-1]], M['rows'][ks[-5]]
        fx, fx4 = a[0][1] / a[0][2] * 100, w[0][1] / w[0][2] * 100
        add('bddk_dep', 'BDDK', f"Toplam mevduat {tr(a[0][2] / 1e6, 2)} trilyon lira oldu. Döviz mevduatının payı dört haftada {ek(pct(fx4), 'den')} {ek(pct(fx), 'e')} {'çıktı' if fx > fx4 else 'indi'}.",
            'bddk', 'data', 'BDDK', 2, ks[-1])
    N = bddk('w/p10001/t290.json')
    if N and L:
        ks = sorted(N['rows'])
        k = ks[-1]
        if k in L['rows']:
            npl = N['rows'][k][0][2] / (L['rows'][k][0][2] + N['rows'][k][0][2]) * 100
            card = N['rows'][k][6][2] if len(N['rows'][k]) > 6 and N['rows'][k][6] else None
            t = f"Bankacılıkta takipteki alacakların toplam kredilere oranı haftalık verilerle {ek(pct(npl, 2), 'e')} ulaştı."
            if isn(card):
                t += f" Takibe düşen bireysel kredi kartı borcu {tr(card / 1e3, 1)} milyar lira."
            add('bddk_npl', 'BDDK', t, 'bddk', 'data', 'BDDK', 2, k)


@story
def bddk_ratios():
    R = bddk('m/t15/sektor.json')
    if not R:
        return
    ks = sorted(R['rows'])
    a = R['rows'][ks[-1]]
    y = R['rows'][ks[-13]] if len(ks) > 13 else None
    names = [i['n'] for i in R['items']]
    g = lambda row, part: next((row[i][0] for i, n in enumerate(names) if n.startswith(part) and row[i]), None)
    roe, car = g(a, 'Dönem Net Kârı (Zararı) / Ortalama Özkaynaklar'), g(a, 'Yasal Özkaynak / Risk')
    if isn(roe):
        t = f"Bankacılık sektörünün özkaynak kârlılığı {ayek(ks[-1])} {pct(roe)} oldu"
        if y and isn(g(y, 'Dönem Net Kârı (Zararı) / Ortalama Özkaynaklar')):
            t += f"; bir yıl önce {pct(g(y, 'Dönem Net Kârı (Zararı) / Ortalama Özkaynaklar'))} seviyesindeydi"
        t += '.'
        if isn(car):
            t += f" Sermaye yeterlilik oranı {pct(car)}."
        add('bddk_ratios', 'BANKACILIK', t, 'bddk', 'data', 'BDDK', 2, ks[-1])
    npl, ltd = g(a, 'Takipteki Alacaklar (Brüt)'), g(a, 'Toplam Nakdi Krediler / Toplam Mevduat (%)')
    if isn(npl) and isn(ltd):
        add('bddk_ltd', 'BANKACILIK', f"BDDK verilerine göre takipteki kredi oranı {ayek(ks[-1])} {pct(npl, 2)}, kredilerin mevduata oranı {pct(ltd)} oldu.", 'bddk', 'data', 'BDDK', 1, ks[-1])


# ------------------------------------------------------------------ markets
@story
def fx_forward():
    r = [y for y in tsv('fx_fwd') if str(y.get('pair')) == 'USDTRY' and isn(y.get('price'))]
    if len(r) >= 3:
        r.sort(key=lambda z: z.get('days') or 0)
        f, y1 = r[0], min(r, key=lambda z: abs((z.get('days') or 0) - 365))
        add('fxfwd', 'VADELİ KUR', f"VİOP'ta dolar/TL kontratları {mlabel(str(f['expiry']))} vadesinde {ek(tr(f['price'], 3), 'den')}, {mlabel(str(y1['expiry']))} vadesinde {ek(tr(y1['price'], 3), 'den')} işlem görüyor.",
            'piyasa', 'deriv', 'VPPK', 2)


@story
def metals():
    r = tsv('metal_curve')
    for m, nm in (('gold', 'Altın'), ('silver', 'Gümüş')):
        x = [y for y in r if y.get('metal') == m and isn(y.get('front_pct'))]
        if not x:
            continue
        y12 = min(x, key=lambda y: abs((y.get('days') or 0) - 365))
        v = y12.get('front_pct') or 0
        add(f'metal_{m}', 'EMTİA', f"{nm} vadeli piyasasında {'kontango' if v >= 0 else 'backwardation'} sürüyor: bir yıl vadeli kontrat spot fiyatın {pct(abs(v), 2)} {'üzerinde' if v >= 0 else 'altında'} işlem görüyor.",
            'piyasa', 'cmdty', 'KMCV', 1)


@story
def vol():
    q = {x.get('symbol'): x for x in tsv('volq1')}
    v, v3 = q.get('^VIX'), q.get('^VIX3M')
    if v and v3 and isn(v.get('current_price')) and isn(v3.get('current_price')):
        inv = v['current_price'] > v3['current_price']
        add('vix', 'OYNAKLIK', f"Wall Street'in korku endeksi VIX {ek(tr(v['current_price']), 'de')} bulunuyor. " +
            ('Kısa vadeli oynaklığın üç aylığın üzerine çıkması piyasada stresin arttığına işaret ediyor.' if inv else 'Vade yapısı normal seyrediyor, piyasada belirgin bir stres yok.'),
            'piyasa', 'deriv', '', 2 if inv else 1)


@story
def world():
    best = []
    for f in ('wir1_1m', 'wir2_1m', 'wir3_1m'):
        for x in tsv(f):
            v = x.get('return_pct', x.get('change_percent', x.get('return')))
            if isn(v):
                best.append((v, x.get('name') or x.get('symbol')))
    if len(best) >= 5:
        best.sort()
        add('world', 'DÜNYA BORSALARI', f"Küresel borsalarda son bir ayın kazananı {pct(best[-1][0])} ile {best[-1][1]} oldu; en sert düşüş {pct(best[0][0])} ile {best[0][1]} endeksinde.", 'piyasa', 'equity', 'WEI', 1)


@story
def cds():
    t = next((x for x in tsv('cds') if str(x.get('country')).lower().startswith('turk')), None)
    if t and isn(t.get('cds5y')):
        add('cds', 'RİSK PRİMİ', f"Türkiye'nin 5 yıllık kredi risk primi (CDS) {tr(t['cds5y'], 0)} baz puan seviyesinde; son bir aydaki değişim {pct(t.get('var1m'))}.", 'piyasa', 'credit', '', 2)


# ------------------------------------------------------------------ equities, funds, fundamentals
@story
def breadth():
    h = tsv('heat_bist')
    if len(h) >= 50:
        above = sum(1 for x in h if isn(x.get('ma200')) and isn(x.get('price')) and x['price'] > x['ma200']) / len(h) * 100
        rsi = sum(x['rsi'] for x in h if isn(x.get('rsi'))) / max(1, sum(1 for x in h if isn(x.get('rsi'))))
        pos = sum(1 for x in h if isn(x.get('rating')) and x['rating'] >= 0.1)
        add('breadth', 'BIST GENİŞLİK', f"Borsa İstanbul'da BIST 100 hisselerinin yalnızca {pct(above, 0)} kadarı 200 günlük ortalamasının üzerinde. Ortalama RSI {tr(rsi, 0)}, teknik görünümü olumlu hisse sayısı {pos}." if above < 40 else
            f"BIST 100 hisselerinin {pct(above, 0)} kadarı 200 günlük ortalamasının üzerinde; ortalama RSI {tr(rsi, 0)}, teknik görünümü olumlu hisse sayısı {pos}.", 'ısı', 'heat', 'BIST', 2)
    n = tsv('heat_ndx')
    if len(n) >= 50:
        above = sum(1 for x in n if isn(x.get('ma200')) and isn(x.get('price')) and x['price'] > x['ma200']) / len(n) * 100
        add('breadth_ndx', 'NASDAQ GENİŞLİK', f"Nasdaq-100'de hisselerin {pct(above, 0)} kadarı 200 günlük ortalamasının üzerinde işlem görüyor.", 'ısı', 'heat', 'NDX', 1)


@story
def fundamentals():
    fa = {str(x['symbol']): x for x in tsv('fa_bist') if isn(x.get('fscore'))}
    heat = [x for x in tsv('heat_bist') if str(x.get('symbol')) in fa and isn(x.get('rating'))]
    if heat:
        comb = sorted(((0.5 * x['rating'] + 0.5 * (fa[str(x['symbol'])]['fscore'] - 50) / 50, str(x['symbol'])) for x in heat), reverse=True)
        add('fa_top', 'TEMEL+TEKNİK', f"Temel ve teknik analizi birleştiren skorda BIST 100'ün zirvesinde {comb[0][1]}, {comb[1][1]} ve {comb[2][1]} yer alıyor.", 'skor', 'heat', 'TEMEL', 2)
        div = sorted(((fa[str(x['symbol'])]['fscore'], str(x['symbol'])) for x in heat if x['rating'] <= -0.3 and fa[str(x['symbol'])]['fscore'] >= 65), reverse=True)
        if div:
            add('fa_div', 'TEMEL+TEKNİK', f"Bilançosu güçlü ama fiyatı zayıf seyreden hisseler: {', '.join(s for _, s in div[:4])}. Bu hisselerde temel skor 100 üzerinden {tr(div[0][0], 0)} puana kadar çıkıyor.", 'skor', 'heat', 'TEMEL', 1)
    sec = {}
    for x in fa.values():
        if x.get('sector') and isn(x.get('pe')) and x['pe'] > 0 and x.get('in100') == 1:
            sec.setdefault(x['sector'], []).append(x['pe'])
    med = sorted(((sorted(v)[len(v) // 2], k) for k, v in sec.items() if len(v) >= 4))
    if med:
        add('fa_pe', 'DEĞERLEME', f"BIST 100'de en ucuz sektör {tr(med[0][0])} medyan F/K ile {med[0][1]}, en pahalısı {tr(med[-1][0])} F/K ile {med[-1][1]} oldu.", 'skor', 'heat', 'TEMEL', 1)


@story
def funds():
    best = []
    for f, lab in (('fc_hisse', 'hisse senedi'), ('fc_degisken', 'değişken'), ('fc_katilim', 'katılım'), ('fc_serbest', 'serbest')):
        r = [x for x in tsv(f) if isn(x.get('return_1y'))]
        if r:
            x = max(r, key=lambda y: y['return_1y'])
            best.append(f"{lab} fonlarında {x['code']} ({pct(x['return_1y'], 0)})")
    if best:
        add('funds', 'FONLAR', 'Son bir yılın en çok kazandıran fonları: ' + ', '.join(best) + '.', 'tefas', 'funds', '', 1)
    m = [x for x in tsv('fmm') if isn(x.get('return_1m'))]
    if m:
        x = max(m, key=lambda y: y['return_1m'])
        add('fmm', 'PARA PİYASASI FONU', f"Para piyasası fonlarında son bir ayın lideri {pct(x['return_1m'], 2)} getiriyle {x['code']} oldu; bu tempo yıllık yaklaşık {ek(pct(((1 + x['return_1m'] / 100) ** 12 - 1) * 100, 0), 'e')} denk geliyor.",
            'tefas', 'funds', '', 1)


@story
def kap_calendar():
    up = [x for x in tsv('kap_cal') if str(x.get('date', ''))[:10] >= NOW.strftime('%Y-%m-%d')]
    if up:
        first = sorted(up, key=lambda x: str(x.get('date')))[:4]
        add('kapcal', 'KAP TAKVİM', f"KAP'ta önümüzdeki günlerde {len(up)} şirketin bildirim yapması bekleniyor; ilk sırada {', '.join(str(x.get('code')) for x in first)} var.", 'kap', 'news', 'KAPS', 1)


@story
def league():
    top = sorted((x for x in tsv('lig') if isn(x.get('rank'))), key=lambda x: x['rank'])[:2]
    if len(top) == 2 and isn(top[0].get('points')):
        d = top[0]['points'] - top[1]['points']
        add('lig', 'SÜPER LİG', f"Süper Lig'de {top[0].get('team')} {tr(top[0]['points'], 0)} puanla zirvede; en yakın takipçisi {top[1].get('team')} {tr(d, 0)} puan geride.", 'haber', 'news', 'GNDM', 1)


def main():
    for s in STORIES:
        s()
    lines = ['## metadata', 'source: scripts/stories.py — data/*.txt ve makro/bddk bültenlerinden üretilmiş başlıklar', f'updated: {NOW:%Y-%m-%d %H:%M} Istanbul', '## data', '```tsv',
             'id\ttag\theadline\tsrc\tpage\tfn\tweight\tasof']
    for r in OUT:
        lines.append('\t'.join(re.sub(r'[\t\n]', ' ', str(c)) for c in r))
    lines.append('```')
    (D / 'stories.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'stories: {len(OUT)}')
    for r in OUT:
        print(f'  [{r[1]}] {r[2]}')


if __name__ == '__main__':
    main()
