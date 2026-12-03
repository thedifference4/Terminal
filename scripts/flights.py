#!/usr/bin/env python3
"""LOGISTICS › HVLM: DHMİ aylık havalimanı istatistikleri → data/flights.txt (JSON).

DHMİ her ay "TÜMÜ.xlsx" yayımlar (5 sayfa: TÜM UÇAK, TİCARİ UÇAK, YOLCU, KARGO, YÜK; yılbaşından bu yana kümülatif, 2025 ile 2026).
- sheets: en son ayın tüm satırları (havalimanı tablosu, KPI'lar).
- series: ay → seçili havalimanlarının kümülatif değerleri; ardışık aylar çıkarılarak aylık seri çıkar (hem 2025 hem 2026).
Dosya numaraları ay sırasına göre artmaz; bilinenler aşağıda, yenisi için son numaradan yukarı denenir.
Hata verirse eski dosya korunur.
"""
import datetime as dt, io, json, os, re, sys, urllib.parse
import requests

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'flights.txt')
BR = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36'}
URL = 'https://www.dhmi.gov.tr/Lists/Istatislikler/Attachments/{}/' + urllib.parse.quote('TÜMÜ.xlsx')
KNOWN = {1: 431, 2: 432, 3: 434, 4: 435, 5: 436, 6: 437, 7: 440, 8: 442, 9: 443, 10: 444}  # 2026
YEAR = 2026
MONTHS = ['OCAK', 'SUBAT', 'MART', 'NISAN', 'MAYIS', 'HAZIRAN', 'TEMMUZ', 'AGUSTOS', 'EYLUL', 'EKIM', 'KASIM', 'ARALIK']
SERIES_SHEETS = ['YOLCU', 'KARGO', 'TİCARİ UÇAK']
SERIES_ROWS = {'TR': 'TÜRKİYE GENELİ', 'IST': 'İSTANBUL (*)', 'SAW': 'İSTANBUL SABİHA', 'AYT': 'ANTALYA', 'ESB': 'ANKARA', 'ADB': 'İZMİR'}


def norm(s):
    return str(s).replace('İ', 'I').replace('ı', 'I').upper().replace('Ü', 'U').replace('Ş', 'S').replace('Ğ', 'G').replace('Ö', 'O').replace('Ç', 'C')


def parse(content):
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True)
    sheets = {}
    for ws in wb.worksheets:
        rows = []
        for r in ws.iter_rows(values_only=True):
            v = [(round(c, 2) if isinstance(c, float) else c if isinstance(c, (int, str)) else (str(c) if c is not None else None)) for c in r]
            while v and v[-1] in (None, ''): v.pop()
            if any(c not in (None, '') for c in v): rows.append(v)
            if len(rows) >= 120: break
        sheets[ws.title.strip()] = rows
    return sheets


def month_of(sheets):
    """Başlıktaki '2026 YILI EKİM SONU' ifadesinden (yıl, ay)."""
    for r in (sheets.get('YOLCU') or [])[:4]:
        for c in r:
            m = re.search(r'(20\d\d) YILI (\w+) SONU', norm(c or ''))
            if m and m.group(2) in MONTHS: return int(m.group(1)), MONTHS.index(m.group(2)) + 1
    return None


def pick(sheets):
    out = {}
    for sh in SERIES_SHEETS:
        rows = {}
        for r in sheets.get(sh, []):
            if not r or not isinstance(r[0], str) or len([c for c in r[1:7] if isinstance(c, (int, float))]) < 6: continue
            n = norm(r[0]).strip()
            for k, pre in SERIES_ROWS.items():
                p = norm(pre)
                if k not in rows and (n == p or (k in ('SAW', 'ESB', 'ADB') and n.startswith(p))): rows[k] = r[1:7]
        out[sh] = rows
    return out


def fetch(i):
    x = requests.get(URL.format(i), headers=BR, timeout=90)
    ok = x.status_code == 200 and x.content[:2] == b'PK'
    if not ok: print('dosya', i, 'HTTP', x.status_code, x.headers.get('content-type'), len(x.content))
    return x.content if ok else None


def main():
    try: old = json.load(open(D, encoding='utf-8')).get('dhmi') or {}
    except Exception: old = {}  # noqa: BLE001
    today = dt.date.today().isoformat()
    if old.get('checked') == today and all(str(m) in old.get('series', {}) for m in KNOWN): return print('bugün zaten kontrol edildi')
    series = old.get('series', {}); ids = {int(k): v for k, v in old.get('ids', {}).items()}
    for m, i in KNOWN.items(): ids.setdefault(m, i)
    latest, latest_sheets = old.get('month'), old.get('sheets')
    for m in sorted(ids):  # eksik aylar
        if str(m) in series: continue
        try: c = fetch(ids[m])
        except Exception as e: print('dhmi', m, str(e)[:80]); continue  # noqa: BLE001
        if not c: continue
        sh = parse(c); mo = month_of(sh)
        txt = norm(' '.join(str(c) for r in (sh.get('YOLCU') or [])[:4] for c in r if c))
        found = [i + 1 for i, n in enumerate(MONTHS) if n in txt]
        if (mo and mo[1] == m) or (not mo and (not found or found == [m])):  # başlık okunamazsa bilinen numaraya güven
            series[str(m)] = pick(sh); print('ay', m, 'tamam', '' if mo else '(başlık okunamadı)')
            if m >= (latest or 0): latest, latest_sheets = m, sh
        else: print('ay', m, 'dosya', ids[m], 'başlıktan okunan ay:', mo, list(sh)[:6])
    base = max(ids.values()) + 1
    for i in range(base, base + 14):  # yeni yayımlanan ay
        try: c = fetch(i)
        except Exception as e: print('dhmi', i, str(e)[:80]); continue  # noqa: BLE001
        if not c: continue
        sh = parse(c); mo = month_of(sh)
        if mo and mo[0] == YEAR and mo[1] not in ids:
            ids[mo[1]] = i; series[str(mo[1])] = pick(sh); print('yeni ay', mo[1], 'dosya', i)
            if mo[1] > (latest or 0): latest, latest_sheets = mo[1], sh
    if not latest_sheets and latest:
        c = fetch(ids[latest]); latest_sheets = parse(c) if c else None
    if not series or not latest_sheets: sys.exit('DHMİ verisi alınamadı; dosya değişmedi')
    out = {'month': latest, 'year': YEAR, 'id': ids[latest], 'ids': {str(k): v for k, v in ids.items()}, 'checked': today, 'series': series, 'sheets': latest_sheets}
    json.dump({'dhmi': out}, open(D, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('dhmi ay', latest, 'seri ayları', sorted(int(k) for k in series))


if __name__ == '__main__':
    main()
