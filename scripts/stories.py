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
    r = tsv('inflation')
    r = [x for x in r if isn(x.get('yearly_inflation', x.get('yoy')))] or r
    rows = md('eco_cpi')
    idx = [x for x in rows if isn(x.get('TUKFIY2025_GENEL'))]
    if len(idx) >= 14:
        a, p, y = idx[-1], idx[-2], idx[-13]
        yoy = (a['TUKFIY2025_GENEL'] / y['TUKFIY2025_GENEL'] - 1) * 100
        yoy_p = (p['TUKFIY2025_GENEL'] / idx[-14]['TUKFIY2025_GENEL'] - 1) * 100
        mom = (a['TUKFIY2025_GENEL'] / p['TUKFIY2025_GENEL'] - 1) * 100
        verb = 'geriledi' if yoy < yoy_p else 'yükseldi' if yoy > yoy_p else 'yatay'
        add('cpi', 'ENFLASYON', f"Yıllık enflasyon {verb}: %{tr(yoy, 2)} (önceki ay %{tr(yoy_p, 2)}); aylık %{tr(mom, 2)} — {mlabel(a['key'])} verisi",
            'evds', 'eco', 'INFL', 3, a['key'])


@story
def expectations():
    r = md('pka')
    x = last(r, 'PKAUO_S01_D_U')
    if not x:
        return
    p = [y for y in r if isn(y.get('PKAUO_S01_D_U'))][-2]
    t = f"Piyasa katılımcıları anketi: yıl sonu enflasyon beklentisi %{tr(x['PKAUO_S01_D_U'], 2)} ({sg(x['PKAUO_S01_D_U'] - p['PKAUO_S01_D_U'], 2)} puan)"
    if isn(x.get('PKAUO_S01_E_U')):
        t += f", 12 ay sonrası %{tr(x['PKAUO_S01_E_U'], 2)}"
    if isn(x.get('PKAUO_S05_C_U')):
        t += f"; 12 ay sonrası dolar/TL beklentisi {tr(x['PKAUO_S05_C_U'], 2)}"
    add('pka', 'BEKLENTİ', t, 'evds', 'eco', 'ECO', 2, x['key'])


@story
def activity():
    r = md('eco_act')
    u = last(r, 'TIG08')
    if u:
        p = [y for y in r if isn(y.get('TIG08'))][-2]
        add('unemp', 'İSTİHDAM', f"İşsizlik oranı %{tr(u['TIG08'])} ({mlabel(u['key'])}; {'geriledi' if u['TIG08'] < p['TIG08'] else 'yükseldi' if u['TIG08'] > p['TIG08'] else 'yatay'}, önceki %{tr(p['TIG08'])})",
            'evds', 'eco', 'ACT', 2, u['key'])
    ip = [y for y in r if isn(y.get('TSANAYMT2021_BCD'))]
    if len(ip) >= 13:
        a = ip[-1]
        yoy = (a['TSANAYMT2021_BCD'] / ip[-13]['TSANAYMT2021_BCD'] - 1) * 100
        mom = (a['TSANAYMT2021_BCD'] / ip[-2]['TSANAYMT2021_BCD'] - 1) * 100
        add('ip', 'SANAYİ', f"Sanayi üretimi aylık %{tr(abs(mom))} {'arttı' if mom > 0 else 'azaldı'}, yıllık değişim %{tr(yoy)} ({mlabel(a['key'])})", 'evds', 'eco', 'ACT', 2, a['key'])
    k = last(r, 'KKO_MA')
    if k:
        add('kko', 'KAPASİTE', f"İmalatta kapasite kullanımı %{tr(k['KKO_MA'])} ({mlabel(k['key'])})", 'evds', 'eco', 'ACT', 1, k['key'])
    c = last(r, 'TG2_Y01')
    if c:
        add('conf', 'GÜVEN', f"Tüketici güven endeksi {tr(c['TG2_Y01'])} ({mlabel(c['key'])}); 100'ün altı kötümserlik demek", 'evds', 'eco', 'ACT', 1, c['key'])


@story
def gdp():
    r = [x for x in md('eco_gdp') if isn(x.get('GSYIH60_HY_B1GQ'))]
    if len(r) >= 5:
        a = r[-1]
        yoy = (a['GSYIH60_HY_B1GQ'] / r[-5]['GSYIH60_HY_B1GQ'] - 1) * 100
        add('gdp', 'BÜYÜME', f"Ekonomi yıllık %{tr(yoy)} {'büyüdü' if yoy >= 0 else 'küçüldü'} ({a['tarih'].replace('-', ' ')}, zincirlenmiş hacim)", 'evds', 'eco', 'GDP', 2, a['key'])


@story
def external():
    r = md('eco_ext')
    ca = [x for x in r if isn(x.get('HARICCARIACIK_K1'))]
    if len(ca) >= 12:
        a = ca[-1]
        s12 = sum(x['HARICCARIACIK_K1'] for x in ca[-12:]) / 1000
        add('ca', 'CARİ DENGE', f"Cari işlemler {mlabel(a['key'])} ayında {tr(abs(a['HARICCARIACIK_K1']) / 1000, 2)} mr $ {'fazla' if a['HARICCARIACIK_K1'] > 0 else 'açık'} verdi; 12 aylık {'açık' if s12 < 0 else 'fazla'} {tr(abs(s12), 1)} mr $",
            'evds', 'eco', 'BOP', 2, a['key'])


@story
def reserves():
    r = [x for x in md('reserves') if isn(x.get('AB_TOPLAM'))]
    if len(r) >= 5:
        a, p, m = r[-1], r[-2], r[-5]
        d1, d4 = (a['AB_TOPLAM'] - p['AB_TOPLAM']) / 1000, (a['AB_TOPLAM'] - m['AB_TOPLAM']) / 1000
        add('res', 'TCMB REZERV', f"Brüt rezervler {dlabel(a['key'])} haftasında {tr(a['AB_TOPLAM'] / 1000, 1)} mr $; haftalık {sg(d1)} mr $, 4 haftada {sg(d4)} mr $",
            'evds', 'fx', 'REZV', 2, a['key'])


@story
def foreigners():
    r = md('nonres')
    f = [x for x in r if isn(x.get('MKNETHAR_M8'))]
    if len(f) >= 4:
        a = f[-1]
        s4 = sum(x['MKNETHAR_M8'] for x in f[-4:])
        add('nonres', 'YABANCI', f"Yabancılar {dlabel(a['key'])} haftasında DİBS'te {sg(a['MKNETHAR_M8'], 0)} mn $ net işlem yaptı; son 4 hafta {sg(s4, 0)} mn $",
            'evds', 'fx', 'FLOW', 2, a['key'])


@story
def rates():
    r = [x for x in md('rates') if isn(x.get('BISTTLREF_ORAN'))]
    pol = last(md('polrates1'), 'BISPOLFAIZ_TUR')
    if len(r) >= 6:
        a, w = r[-1], r[-6]
        t = f"TLREF {dlabel(a['key'])} itibarıyla %{tr(a['BISTTLREF_ORAN'], 2)} (bir haftada {sg((a['BISTTLREF_ORAN'] - w['BISTTLREF_ORAN']) * 100, 0)} bp)"
        if pol:
            t += f"; politika faizi %{tr(pol['BISPOLFAIZ_TUR'], 2)}, fark {sg((a['BISTTLREF_ORAN'] - pol['BISPOLFAIZ_TUR']) * 100, 0)} bp"
        add('tlref', 'PARA PİYASASI', t, 'evds', 'mm', '', 2, a['key'])
    if pol:
        cpi = [x for x in md('eco_cpi') if isn(x.get('TUKFIY2025_GENEL'))]
        if len(cpi) >= 13:
            yoy = (cpi[-1]['TUKFIY2025_GENEL'] / cpi[-13]['TUKFIY2025_GENEL'] - 1) * 100
            real = ((1 + pol['BISPOLFAIZ_TUR'] / 100) / (1 + yoy / 100) - 1) * 100
            add('real', 'REEL FAİZ', f"Politika faizi %{tr(pol['BISPOLFAIZ_TUR'], 2)}, yıllık enflasyon %{tr(yoy, 2)}: ex-post reel faiz %{tr(real, 1)}", 'evds', 'fixed', '', 2, pol['key'])
    p = md('polrates1')
    if p:
        a = p[-1]
        cmp_ = [('ABD', 'BISPOLFAIZ_USA'), ('Euro Bölgesi', 'BISPOLFAIZ_XM'), ('İngiltere', 'BISPOLFAIZ_GBR'), ('Brezilya', 'BISPOLFAIZ_BRA'), ('Meksika', 'BISPOLFAIZ_MEX')]
        parts = [f"{n} %{tr(a[k], 2)}" for n, k in cmp_ if isn(a.get(k))]
        if parts:
            add('cb', 'MERKEZ BANKALARI', 'Politika faizleri: ' + ', '.join(parts), 'evds', 'eco', 'CB', 1, a['key'])


@story
def loans_rates():
    r = md('cr_rates')
    a = last(r, 'KTF101')
    if a:
        rows = [x for x in r if isn(x.get('KTF101'))]
        m = rows[-5] if len(rows) >= 5 else rows[0]
        t = f"Bankalarda ihtiyaç kredisi faizi %{tr(a['KTF101'], 2)} ({sg(a['KTF101'] - m['KTF101'], 2)} puan, 4 hafta)"
        if isn(a.get('KTF17')):
            t += f", ticari kredi %{tr(a['KTF17'], 2)}"
        if isn(a.get('TRY_MT06')):
            t += f", TL mevduat %{tr(a['TRY_MT06'], 2)}"
        add('lrates', 'KREDİ FAİZİ', t, 'evds', 'credit', '', 2, a['key'])


@story
def loans_growth():
    r = [x for x in md('cr_loans') if isn(x.get('HPBITABLO6_1'))]
    if len(r) >= 53:
        a = r[-1]
        tot = (a['HPBITABLO6_1'] / r[-53]['HPBITABLO6_1'] - 1) * 100
        t = f"Toplam krediler yıllık %{tr(tot)} büyüdü ({dlabel(a['key'])})"
        if isn(a.get('HPBITABLO6_33')) and isn(r[-53].get('HPBITABLO6_33')):
            t += f"; bireysel kredi kartı borcu yıllık %{tr((a['HPBITABLO6_33'] / r[-53]['HPBITABLO6_33'] - 1) * 100)}"
        add('lgrow', 'KREDİ HACMİ', t, 'evds', 'credit', '', 2, a['key'])


@story
def housing():
    r = md('pm_house')
    s = [x for x in r if isn(x.get('AKONUTSAT1_KTRTOPLAM'))]
    if len(s) >= 13:
        a = s[-1]
        yoy = (a['AKONUTSAT1_KTRTOPLAM'] / s[-13]['AKONUTSAT1_KTRTOPLAM'] - 1) * 100
        t = f"Konut satışları {tr(a['AKONUTSAT1_KTRTOPLAM'], 0)} adet ({mlabel(a['key'])}), geçen yıla göre %{tr(abs(yoy))} {'arttı' if yoy > 0 else 'düştü'}"
        if isn(a.get('AKONUTSAT2_KTRTOPLAM')):
            t += f"; ipotekli satış payı %{tr(a['AKONUTSAT2_KTRTOPLAM'] / a['AKONUTSAT1_KTRTOPLAM'] * 100)}"
        add('house', 'KONUT', t, 'evds', 'private', 'TRPM', 1, a['key'])
    k = [x for x in r if isn(x.get('KFE_TR'))]
    if len(k) >= 13:
        a = k[-1]
        add('kfe', 'KONUT FİYATI', f"Konut fiyat endeksi yıllık %{tr((a['KFE_TR'] / k[-13]['KFE_TR'] - 1) * 100)} arttı ({mlabel(a['key'])})", 'evds', 'eco', 'INFL', 1, a['key'])


@story
def reer():
    r = [x for x in md('reer') if isn(x.get('RK_T1_Y'))]
    if len(r) >= 13:
        a = r[-1]
        add('reer', 'REEL KUR', f"TÜFE bazlı reel efektif kur {tr(a['RK_T1_Y'], 1)} ({mlabel(a['key'])}); yıllık {sg(a['RK_T1_Y'] - r[-13]['RK_T1_Y'], 1)} puan — yükseliş TL'nin reel değerlenmesi",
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
        t = f"BDDK haftalık bülten: toplam krediler {tr(tot / 1e6, 2)} trilyon TL, haftalık %{tr((tot / w[0][2] - 1) * 100, 2)}"
        if y:
            t += f", yıllık %{tr((tot / y[0][2] - 1) * 100, 1)}"
        add('bddk_loans', 'BDDK', t + f" ({dlabel(ks[-1])})", 'bddk', 'eco', 'BDDK', 2, ks[-1])
    M = bddk('w/p10001/t292.json')
    if M:
        ks = sorted(M['rows'])
        a, w = M['rows'][ks[-1]], M['rows'][ks[-5]]
        fx = a[0][1] / a[0][2] * 100
        fx4 = w[0][1] / w[0][2] * 100
        add('bddk_dep', 'BDDK', f"Mevduatta döviz payı %{tr(fx)} (4 hafta önce %{tr(fx4)}); toplam mevduat {tr(a[0][2] / 1e6, 2)} trilyon TL ({dlabel(ks[-1])})",
            'bddk', 'eco', 'BDDK', 2, ks[-1])
        kkm = a[11][2] if len(a) > 11 and a[11] else None
        if isn(kkm) and kkm > 0:
            add('bddk_kkm', 'BDDK', f"Kur korumalı mevduat {tr(kkm / 1e3, 1)} milyar TL'ye indi ({dlabel(ks[-1])})", 'bddk', 'eco', 'BDDK', 1, ks[-1])
    N = bddk('w/p10001/t290.json')
    if N and L:
        ks = sorted(N['rows'])
        npl = N['rows'][ks[-1]][0][2] / (L['rows'][ks[-1]][0][2] + N['rows'][ks[-1]][0][2]) * 100 if ks[-1] in L['rows'] else None
        card = N['rows'][ks[-1]][6][2] if len(N['rows'][ks[-1]]) > 6 and N['rows'][ks[-1]][6] else None
        if isn(npl):
            add('bddk_npl', 'BDDK', f"Takipteki alacak oranı haftalık verilerle %{tr(npl, 2)}" + (f"; kredi kartı takibi {tr(card / 1e3, 1)} milyar TL" if isn(card) else '') + f" ({dlabel(ks[-1])})",
                'bddk', 'eco', 'BDDK', 2, ks[-1])


@story
def bddk_ratios():
    R = bddk('m/t15/sektor.json')
    if not R:
        return
    ks = sorted(R['rows'])
    a, y = R['rows'][ks[-1]], R['rows'][ks[-13]] if len(ks) > 13 else None
    names = [i['n'] for i in R['items']]
    g = lambda row, part: next((row[i][0] for i, n in enumerate(names) if n.startswith(part)), None)
    roe, car, ltd = g(a, 'Dönem Net Kârı (Zararı) / Ortalama Özkaynaklar'), g(a, 'Yasal Özkaynak / Risk'), g(a, 'Toplam Nakdi Krediler / Toplam Mevduat (%)')
    npl = g(a, 'Takipteki Alacaklar (Brüt)')
    parts = []
    if isn(roe):
        parts.append(f"özkaynak kârlılığı %{tr(roe)}" + (f" (bir yıl önce %{tr(g(y, 'Dönem Net Kârı (Zararı) / Ortalama Özkaynaklar'))})" if y else ''))
    if isn(car):
        parts.append(f"sermaye yeterliliği %{tr(car)}")
    if isn(npl):
        parts.append(f"takipteki kredi oranı %{tr(npl, 2)}")
    if isn(ltd):
        parts.append(f"kredi/mevduat %{tr(ltd)}")
    if parts:
        add('bddk_ratios', 'BANKACILIK', f"BDDK {mlabel(ks[-1])}: " + ', '.join(parts), 'bddk', 'eco', 'BDDK', 2, ks[-1])


# ------------------------------------------------------------------ markets
@story
def fx_forward():
    r = [y for y in tsv('fx_fwd') if str(y.get('pair')) == 'USDTRY' and isn(y.get('price'))]
    if len(r) >= 3:
        r.sort(key=lambda z: z.get('days') or 0)
        f, y1 = r[0], min(r, key=lambda z: abs((z.get('days') or 0) - 365))
        add('fxfwd', 'VADELİ KUR', f"VİOP dolar/TL'yi {mlabel(str(f['expiry']))} vadesinde {tr(f['price'], 3)}, {mlabel(str(y1['expiry']))} vadesinde {tr(y1['price'], 3)} fiyatlıyor",
            'piyasa', 'deriv', 'VPPK', 2)


@story
def metals():
    r = tsv('metal_curve')
    for m, nm in (('gold', 'Altın'), ('silver', 'Gümüş')):
        x = [y for y in r if y.get('metal') == m and isn(y.get('front_pct'))]
        if not x:
            continue
        y12 = min(x, key=lambda y: abs((y.get('days') or 0) - 365))
        shape = 'kontango' if (y12.get('ann_pct') or 0) > 0 else 'backwardation'
        add(f'metal_{m}', 'EMTİA', f"{nm} vadeli eğrisi {shape}da: yaklaşık 1 yıl vadeli kontrat spota göre %{tr(y12.get('front_pct'), 2)} {'primli' if (y12.get('front_pct') or 0) >= 0 else 'iskontolu'}",
            'piyasa', 'cmdty', 'KMCV', 1)


@story
def vol():
    q = {x.get('symbol'): x for x in tsv('volq1')}
    v, v3 = q.get('^VIX'), q.get('^VIX3M')
    if v and v3 and isn(v.get('current_price')) and isn(v3.get('current_price')):
        inv = v['current_price'] > v3['current_price']
        add('vix', 'OYNAKLIK', f"VIX {tr(v['current_price'])}, 3 aylık VIX {tr(v3['current_price'])}: vade yapısı {'ters döndü (kısa vadeli stres)' if inv else 'normal (sakin piyasa)'}",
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
        add('world', 'DÜNYA BORSALARI', f"Son 1 ayda en çok kazanan {best[-1][1]} (%{tr(best[-1][0])}), en çok kaybeden {best[0][1]} (%{tr(best[0][0])})", 'piyasa', 'equity', 'WEI', 1)


@story
def cds():
    r = tsv('cds')
    t = next((x for x in r if str(x.get('country')).lower().startswith('turk')), None)
    if t and isn(t.get('cds5y')):
        add('cds', 'RİSK PRİMİ', f"Türkiye 5 yıllık CDS {tr(t['cds5y'], 0)} baz puan; 1 ayda %{tr(t.get('var1m'))}, 6 ayda %{tr(t.get('var6m'))}", 'piyasa', 'credit', '', 2)


# ------------------------------------------------------------------ equities, funds, fundamentals
@story
def breadth():
    h = tsv('heat_bist')
    if len(h) >= 50:
        above = sum(1 for x in h if isn(x.get('ma200')) and isn(x.get('price')) and x['price'] > x['ma200']) / len(h) * 100
        rsi = sum(x['rsi'] for x in h if isn(x.get('rsi'))) / max(1, sum(1 for x in h if isn(x.get('rsi'))))
        pos = sum(1 for x in h if isn(x.get('rating')) and x['rating'] >= 0.1)
        add('breadth', 'BIST GENİŞLİK', f"BIST 100'de hisselerin %{tr(above, 0)}'i 200 günlük ortalamasının üstünde; ortalama RSI {tr(rsi, 0)}, teknik derecesi pozitif {pos} hisse",
            'ısı', 'heat', 'BIST', 2)
    n = tsv('heat_ndx')
    if len(n) >= 50:
        above = sum(1 for x in n if isn(x.get('ma200')) and isn(x.get('price')) and x['price'] > x['ma200']) / len(n) * 100
        add('breadth_ndx', 'NASDAQ GENİŞLİK', f"Nasdaq-100 hisselerinin %{tr(above, 0)}'i 200 günlük ortalamasının üstünde", 'ısı', 'heat', 'NDX', 1)


@story
def fundamentals():
    fa = {str(x['symbol']): x for x in tsv('fa_bist') if isn(x.get('fscore'))}
    heat = [x for x in tsv('heat_bist') if str(x.get('symbol')) in fa and isn(x.get('rating'))]
    if heat:
        comb = sorted(((0.5 * x['rating'] + 0.5 * (fa[str(x['symbol'])]['fscore'] - 50) / 50, str(x['symbol'])) for x in heat), reverse=True)
        add('fa_top', 'TEMEL+TEKNİK', f"BIST 100'de birleşik skoru en yüksek üç hisse: " + ', '.join(f"{s} ({sg(c, 2)})" for c, s in comb[:3]), 'skor', 'heat', 'TEMEL', 2)
        div = [(fa[str(x['symbol'])]['fscore'], str(x['symbol'])) for x in heat if x['rating'] <= -0.3 and fa[str(x['symbol'])]['fscore'] >= 65]
        if div:
            div.sort(reverse=True)
            add('fa_div', 'TEMEL+TEKNİK', 'Temeli güçlü ama fiyatı zayıf: ' + ', '.join(f"{s} (temel {tr(f, 0)}/100)" for f, s in div[:4]), 'skor', 'heat', 'TEMEL', 1)
    sec = {}
    for x in fa.values():
        if x.get('sector') and isn(x.get('pe')) and x['pe'] > 0 and x.get('in100') == 1:
            sec.setdefault(x['sector'], []).append(x['pe'])
    if sec:
        med = sorted(((sorted(v)[len(v) // 2], k) for k, v in sec.items() if len(v) >= 4))
        if med:
            add('fa_pe', 'DEĞERLEME', f"BIST 100'de en ucuz sektör {med[0][1]} (medyan F/K {tr(med[0][0])}), en pahalı {med[-1][1]} (F/K {tr(med[-1][0])})", 'skor', 'heat', 'TEMEL', 1)


@story
def funds():
    best = []
    for f, lab in (('fc_hisse', 'hisse'), ('fc_degisken', 'değişken'), ('fc_katilim', 'katılım'), ('fc_serbest', 'serbest'), ('fc_bes', 'BES')):
        r = [x for x in tsv(f) if isn(x.get('return_1y'))]
        if r:
            x = max(r, key=lambda y: y['return_1y'])
            best.append(f"{lab}: {x['code']} %{tr(x['return_1y'], 0)}")
    if best:
        add('funds', 'FONLAR', 'Kategorisinde son 1 yılın lideri — ' + ', '.join(best[:4]), 'tefas', 'funds', '', 1)
    m = [x for x in tsv('fmm') if isn(x.get('return_1m'))]
    if m:
        x = max(m, key=lambda y: y['return_1m'])
        add('fmm', 'PARA PİYASASI FONU', f"Para piyasası fonlarında son 1 ayın en yükseği {x['code']} %{tr(x['return_1m'], 2)} (yıllıklandırılmış ~%{tr(((1 + x['return_1m'] / 100) ** 12 - 1) * 100, 0)})",
            'tefas', 'funds', '', 1)


@story
def kap_calendar():
    r = tsv('kap_cal')
    up = [x for x in r if str(x.get('date', ''))[:10] >= NOW.strftime('%Y-%m-%d')]
    if up:
        n = len(up)
        first = sorted(up, key=lambda x: str(x.get('date')))[:5]
        add('kapcal', 'KAP TAKVİM', f"Önümüzdeki günlerde {n} beklenen bildirim; ilkleri: " + ', '.join(f"{x.get('code')} {str(x.get('date'))[5:10]}" for x in first), 'kap', 'news', 'KAPS', 1)




@story
def league():
    r = tsv('lig')
    if r:
        top = sorted((x for x in r if isn(x.get('rank'))), key=lambda x: x['rank'])[:2]
        if len(top) == 2 and isn(top[0].get('points')):
            add('lig', 'SÜPER LİG', f"Zirvede {top[0].get('team')} {tr(top[0]['points'], 0)} puan; {top[1].get('team')} {tr(top[0]['points'] - top[1]['points'], 0)} puan geride", 'haber', 'news', 'GNDM', 1)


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
