#!/usr/bin/env python3
"""Credit-quality detail from the BDDK monthly bulletin (makro/bddk/m, sector totals) for CREDIT › LOAN:

  data/cr_npl_type.txt    NPL ratio by product (mortgage, auto, general-purpose, cards, SME, installment commercial…),
                          monthly, last 25 months
  data/cr_npl_sector.txt  loans and NPL ratio by economic sector, latest month, with 12-month change and loan growth

NPL ratio = non-performing / (performing + non-performing). Runs after the BDDK refresh (makro-bddk.yml) and hourly in
feeds.yml (cheap: local files only).
"""
import datetime as dt
import gzip
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
B = ROOT / 'makro' / 'bddk' / 'm'
D = ROOT / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))


def load(t):
    p = B / t / 'sektor.json.gz'
    return json.loads(gzip.decompress(p.read_bytes())) if p.exists() else None


def val(row, i, c):
    try:
        v = row[i][c]
        return float(v) if v is not None else None
    except (IndexError, TypeError):
        return None


def ratio(npl, perf):
    return npl / (npl + perf) * 100 if npl is not None and perf is not None and npl + perf > 0 else None


def fmt(v):
    if v is None:
        return ''
    if isinstance(v, float):
        return f'{v:.4f}'.rstrip('0').rstrip('.')
    return str(v)


def main():
    now = dt.datetime.now(TZ)
    t04, t06, t05 = load('t04'), load('t06'), load('t05')
    if not t04 or not t05:
        raise SystemExit('BDDK monthly tables missing')
    # ---- by product (t04: consumer & installment commercial; t06: SME), column 2 = total (TL + FX)
    PROD = [('Tüketici kredileri (toplam)', 0, 12), ('Konut', 1, 13), ('Taşıt', 2, 14), ('İhtiyaç', 3, 15), ('Bireysel kredi kartı', 8, 16),
            ('Taksitli ticari', 18, 30), ('Kurumsal kredi kartı', 26, 34)]
    months = sorted(t04['rows'])[-25:]
    cols = ['month'] + [p[0] for p in PROD] + ['KOBİ', 'Sektör toplamı']
    lines = []
    for m in months:
        r = t04['rows'][m]
        out = [m] + [ratio(val(r, n, 2), val(r, p, 2)) for _, p, n in PROD]
        s = t06['rows'].get(m) if t06 else None
        out.append(ratio(val(s, 0, 5), val(s, 0, 2)) if s else None)  # SME: NPL total / cash loans total
        s5 = t05['rows'].get(m)
        out.append(val(s5, 69, 3) / val(s5, 69, 4) * 100 if s5 and val(s5, 69, 3) and val(s5, 69, 4) else None)
        lines.append('\t'.join(fmt(v) for v in out))
    (D / 'cr_npl_type.txt').write_text('\n'.join(['## metadata', 'source: BDDK aylık bülten (makro/bddk, sektör toplamı) · scripts/credit_bddk.py',
                                                  f'updated: {now:%Y-%m-%d %H:%M} Istanbul', f'last_month: {months[-1]}', '## data', '```tsv', '\t'.join(cols)] + lines + ['```']) + '\n',
                                       encoding='utf-8')
    # ---- by economic sector (t05): columns 3 = NPL, 4 = total cash loans (performing + NPL)
    SECT = [(0, 'Tarım'), (5, 'Madencilik'), (8, 'İmalat sanayi'), (9, '· Gıda, içecek, tütün'), (10, '· Tekstil'), (14, '· Rafineri, kok'), (15, '· Kimya'),
            (17, '· Metal dışı mineraller'), (18, '· Ana metal'), (19, '· Makine ve teçhizat'), (20, '· Elektrikli ve optik'), (21, '· Ulaşım araçları'),
            (25, 'Enerji (elektrik, gaz, su)'), (26, 'İnşaat'), (27, 'Toptan ve perakende ticaret'), (31, 'Turizm'), (35, 'Taşımacılık ve haberleşme'),
            (43, 'Finansal aracılık'), (49, 'Emlak, kiralama'), (54, 'Kamu yönetimi'), (55, 'Eğitim'), (56, 'Sağlık'), (64, 'Bireysel: konut'), (65, 'Bireysel: otomobil'),
            (66, 'Bireysel: diğer'), (67, 'Kredi kartları'), (69, 'TOPLAM')]
    ks = sorted(t05['rows'])
    a, y = t05['rows'][ks[-1]], t05['rows'][ks[-13]] if len(ks) > 13 else None
    tot = val(a, 69, 4)
    rows = []
    for i, name in SECT:
        loans, npl = val(a, i, 4), val(a, i, 3)
        if not loans:
            continue
        r = npl / loans * 100 if npl is not None else None
        r_y = val(y, i, 3) / val(y, i, 4) * 100 if y and val(y, i, 4) and val(y, i, 3) is not None else None
        g = (loans / val(y, i, 4) - 1) * 100 if y and val(y, i, 4) else None
        rows.append([name, loans / 1e6, npl / 1e6 if npl is not None else None, r, (r - r_y) if r is not None and r_y is not None else None, g, loans / tot * 100 if tot else None,
                     val(a, i, 5) / 1e6 if val(a, i, 5) is not None else None])
    scol = ['sector', 'loans_bn', 'npl_bn', 'npl_ratio', 'npl_chg_12m', 'growth_12m', 'share', 'noncash_bn']
    (D / 'cr_npl_sector.txt').write_text('\n'.join(['## metadata', 'source: BDDK aylık bülten, sektörel kredi dağılımı (makro/bddk) · scripts/credit_bddk.py',
                                                    f'updated: {now:%Y-%m-%d %H:%M} Istanbul', f'month: {ks[-1]}', 'unit: milyar TL (binlik değerler / 1e6)', '## data', '```tsv',
                                                    '\t'.join(scol)] + ['\t'.join(fmt(v) for v in r) for r in rows] + ['```']) + '\n', encoding='utf-8')
    print('cr_npl_type', months[-1], lines[-1])
    print('cr_npl_sector', ks[-1], len(rows), rows[-1])


if __name__ == '__main__':
    main()
