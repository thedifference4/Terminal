"""Economics › INFL and GDP extras, computed on GitHub's runners from data already in the repo (no API calls, no model).

Inputs
  makro/tuik/d/DF_TUFE_SDMX_TT02.json   CPI, 199 COICOP 2018 subclasses, monthly % change (TÜİK)
  makro/tuik/d/DF_TUFE_SDMX_TT04.json   CPI weights by subclass (TÜİK)
  makro/tuik/d/DF_TUFE_SDMX_TT05.json   seasonally adjusted CPI, B, C and special aggregates (TÜİK)
  makro/tuik/d/DF_TUFE_SDMX_TT06.json   special CPI aggregates, unadjusted (TÜİK)
  makro/tuik/d/DF_YIUFE_EDO_V1.json     domestic PPI incl. main industrial groups (TÜİK)
  makro/data/mc_sec.txt, gdp_prod.txt, gdp_prsa.txt          GDP by production: chained volume, current prices, s.a. index (EVDS)
  makro/data/mc_gdp.txt, gdp_sa.txt, data45/bie_gsyhhrccar   GDP by expenditure: chained volume, s.a. index, current prices (EVDS)

Output
  data/eco_core.txt   JSON read by src/ecocore.js

Seasonal adjustment of the subclasses (for the median, trimmed mean and diffusion index) is our own:
monthly change minus a seasonal factor = mean deviation from a centred 2x12 moving average for the same
calendar month over the last 6 complete years. TÜİK's own s.a. series are used wherever TÜİK publishes one.
"""
import json
import gzip
import pathlib
import statistics
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TUIK = ROOT / 'makro' / 'tuik' / 'd'
MDATA = ROOT / 'makro' / 'data'
TRIM = 0.15          # trimmed mean: 15% of the weight cut from each tail
SA_YEARS = 6


def tuik(g):
    return json.loads(gzip.decompress((TUIK / f'{g}.json.gz').read_bytes()))


def code(c):
    return c.split('._Z.')[-1].split('.')[0]


def r(v, d=2):
    return None if v is None else round(v, d)


# ---------------- seasonal adjustment of a monthly % change series ----------------
def seasonal_adjust(x):
    """Robust additive adjustment of a monthly % change series: deviation from a centred 13-month rolling median,
    seasonal factor = median of the SA_YEARS same-calendar-month deviations nearest in time, factors re-centred
    so that a year's factors sum to zero. Medians keep one-off jumps (free natural gas in 2023 etc.) out of the factors."""
    n = len(x)
    trend = [None] * n
    for t in range(6, n - 6):
        w = [v for v in x[t - 6:t + 7] if v is not None]
        if len(w) >= 10:
            trend[t] = statistics.median(w)
    dev = [None if x[t] is None or trend[t] is None else x[t] - trend[t] for t in range(n)]

    def factor(t):
        near = sorted(((abs(s - t), dev[s]) for s in range(t % 12, n, 12) if dev[s] is not None), key=lambda p: p[0])[:SA_YEARS]
        return statistics.median(p[1] for p in near) if len(near) >= 3 else None

    out = [None] * n
    for t in range(n):
        if x[t] is None:
            continue
        base = t - (t % 12)
        fs = [factor(m) for m in range(max(0, min(base, n - 12)), max(0, min(base, n - 12)) + 12)]
        f = factor(t)
        if f is None or any(v is None for v in fs):
            continue
        out[t] = x[t] - (f - sum(fs) / 12)
    return out


def weights_at(subs, wt, dates, t):
    """TÜİK's CPI is a chain-linked Laspeyres index: within a year each item's weight moves with its price since December."""
    m = int(dates[t][5:7])
    out = {}
    for k, v in subs.items():
        rel = 1
        for s in range(max(0, t - m + 1), t):
            if v[s] is not None:
                rel *= 1 + v[s] / 100
        out[k] = wt[k] * rel
    return out


def wquant(pairs, q):
    pairs = sorted(pairs)
    tot = sum(w for _, w in pairs)
    acc = 0
    for v, w in pairs:
        acc += w
        if acc >= q * tot:
            return v
    return pairs[-1][0]


def trimmed(pairs, a):
    pairs = sorted(pairs)
    tot = sum(w for _, w in pairs)
    lo, hi = a * tot, (1 - a) * tot
    acc = s = ws = 0
    for v, w in pairs:
        a0, a1 = acc, acc + w
        keep = max(0, min(a1, hi) - max(a0, lo))
        s += keep * v
        ws += keep
        acc = a1
    return s / ws if ws else None


def ann3(series, t):
    w = series[t - 2:t + 1]
    if len(w) < 3 or any(v is None for v in w):
        return None
    p = 1
    for v in w:
        p *= 1 + v / 100
    return (p ** 4 - 1) * 100


# ---------------- CPI ----------------
def cpi():
    t2, t4, t5, t6 = tuik('DF_TUFE_SDMX_TT02'), tuik('DF_TUFE_SDMX_TT04'), tuik('DF_TUFE_SDMX_TT05'), tuik('DF_TUFE_SDMX_TT06')
    dates = t2['d']
    wt = {}
    for c, n, v in zip(t4['c'], t4['n'], t4['v']):
        if n.startswith('Subclasses'):
            last = [x for x in v if x is not None]
            if last:
                wt[code(c)] = last[-1]
    subs = {}
    for c, n, v in zip(t2['c'], t2['n'], t2['v']):
        if 'Monthly rate' in n and code(c) in wt:
            subs[code(c)] = v
    sa = {k: seasonal_adjust(v) for k, v in subs.items()}
    # calibrate: shift each subclass so that its leaf group's weighted s.a. change equals TÜİK's published s.a. change
    t5sa = {n.split(' · ', 1)[1]: dict(zip(t5['d'], v)) for n, v in zip(t5['n'], t5['v']) if n.startswith('Monthly')}
    groups = {}
    for k in subs:
        groups.setdefault(leaf(k), []).append(k)
    for t, d in enumerate(dates):
        w_t = weights_at(subs, wt, dates, t)
        for g, ks in groups.items():
            target = t5sa.get(g, {}).get(d)
            have = [k for k in ks if sa[k][t] is not None]
            W = sum(w_t[k] for k in have)
            if target is None or not W:
                continue
            shift = target - sum(sa[k][t] * w_t[k] for k in have) / W
            for k in have:
                sa[k][t] += shift
    svc = {k for k in subs if is_service(k)}

    def s5(name, kind='Monthly rate of change (%)'):
        for n, v in zip(t5['n'], t5['v']):
            if n == f'{kind} · {name}':
                return dict(zip(t5['d'], v))
        return {}

    def s6(name, kind):
        for n, v in zip(t6['n'], t6['v']):
            if n == f'{kind} · {name}':
                return dict(zip(t6['d'], v))
        return {}

    B = 'B-CPI excluding unprocessed food, energy, alcoholic beverages, tobacco and gold'
    C = 'C-CPI excluding energy, food and non-alcoholic beverages, alcoholic beverages, tobacco and gold'
    cpi_sa, b_sa, c_sa, sv_sa, cg_sa = s5('CPI'), s5(B), s5(C), s5('Service'), s5('Core goods')
    rows = []
    med_s, trim_s = [], []
    for t, d in enumerate(dates):
        w_t = weights_at(subs, wt, dates, t)
        pairs = [(sa[k][t], w_t[k]) for k in sa if sa[k][t] is not None]
        if len(pairs) < 100:
            med_s.append(None); trim_s.append(None)
            continue
        tot = sum(w for _, w in pairs)
        up = sum(w for v, w in pairs if v > 0.05) / tot * 100
        dn = sum(w for v, w in pairs if v < -0.05) / tot * 100
        sp = [(sa[k][t], w_t[k]) for k in svc if sa[k][t] is not None]
        stot = sum(w for _, w in sp) or 1
        med, tri = wquant(pairs, 0.5), trimmed(pairs, TRIM)
        med_s.append(med); trim_s.append(tri)
        rows.append({'date': d, 'median': r(med), 'trim': r(tri), 'diff': r(up - dn, 1), 'up': r(up, 1),
                     'diff_svc': r((sum(w for v, w in sp if v > 0.05) - sum(w for v, w in sp if v < -0.05)) / stot * 100, 1),
                     'cpi_sa': r(cpi_sa.get(d)), 'b_sa': r(b_sa.get(d)), 'c_sa': r(c_sa.get(d)),
                     'svc_sa': r(sv_sa.get(d)), 'goods_sa': r(cg_sa.get(d))})
    # 3-month annualised trends
    idx = {d: i for i, d in enumerate(dates)}
    for k_src, k_out in (('cpi_sa', 'cpi_3m'), ('b_sa', 'b_3m'), ('c_sa', 'c_3m'), ('median', 'med_3m'), ('trim', 'trim_3m'), ('svc_sa', 'svc_3m'), ('goods_sa', 'goods_3m')):
        ser = [None] * len(dates)
        for row in rows:
            ser[idx[row['date']]] = row[k_src]
        for row in rows:
            row[k_out] = r(ann3(ser, idx[row['date']]), 1)
    rows = [x for x in rows if x['date'] >= '2015-01-01']

    # special aggregates table (unadjusted monthly and annual, TÜİK s.a. monthly)
    groups = [('CPI', 'CPI', 'CPI'), ('Goods', 'Goods', 'Goods'), ('Energy', 'Energy', 'Energy'),
              ('Food & non-alcoholic beverages', 'Food and non-alcoholic beverages', 'Food and non-alcoholic beverages'),
              ('· Unprocessed food', 'Unprocessed food', 'Unprocessed food'), ('·· Fresh fruit & vegetables', 'Fresh fruits and vegetables', 'Fresh fruits and vegetables'),
              ('·· Other unprocessed food', 'Other unprocessed food', 'Other unprocessed food'), ('· Processed food', 'Processed food', 'Processed food'),
              ('·· Bread & cereals', 'Bread and cereals', 'Bread and cereals'), ('·· Other processed food', 'Other processed food', 'Other processed food'),
              ('Core goods', 'Core goods', 'Core goods'), ('· Clothing & footwear', 'Clothing and footwear', 'Clothing and footwear'),
              ('· Durable goods (ex. gold)', 'Durable goods (excluding gold)', 'Durable goods (excluding gold)'), ('· Other core goods', 'Other core goods', 'Other core goods'),
              ('Services', 'Service', 'Service'), ('· Rent', 'Rent', 'Rent'), ('· Restaurants & hotels', 'Hotels, Cafes, Restaurants', 'Hotels, Cafes, Restaurants'),
              ('· Transport services', 'Transportation Services', 'Transportation Services'), ('· Communication services', 'Telecommunication services', 'Telecommunication services'),
              ('· Other services', 'Other services', 'Other services'),
              ('Core B', 'B-CPI excluding unprocessed food, energy, alcoholic beverages, tobacco and gold', B), ('Core C', C, C),
              ('A · ex. seasonal products', 'A-CPI excluding seasonal products', None), ('D · ex. unprocessed food, alcohol, tobacco', 'D-CPI excluding unprocessed food, alcoholic beverages and tobacco', None),
              ('E · ex. alcohol & tobacco', 'E-CPI excluding alcoholic beverages and tobacco', None), ('F · ex. administered prices', 'F-CPI excluding administered and directed prices', None)]
    t10 = tuik('DF_TUFE_SDMX_TT10')
    head = {n: dict(zip(t10['d'], v)) for n, v in zip(t10['n'], t10['v'])}
    m6 = lambda n: head['Monthly rate of change (%)'] if n == 'CPI' else s6(n, 'Monthly rate of change (%)')
    y6 = lambda n: head['Annual rate of change (%)'] if n == 'CPI' else s6(n, 'Annual rate of change (%)')
    cpi_m = m6('CPI')
    last = max(d for d, v in cpi_m.items() if v is not None)
    li = t6['d'].index(last)
    prev, yago = t6['d'][li - 1], t6['d'][li - 12]
    table = []
    for lbl, n6, n5 in groups:
        m, y = m6(n6), y6(n6)
        sa5 = s5(n5) if n5 else {}
        table.append({'name': lbl, 'mom': r(m.get(last)), 'mom_prev': r(m.get(prev)), 'sa': r(sa5.get(last)), 'sa_prev': r(sa5.get(prev)),
                      'yoy': r(y.get(last)), 'yoy_prev': r(y.get(prev)), 'yoy_yago': r(y.get(yago))})
    return {'rows': rows, 'table': table, 'last': last, 'prev': prev, 'yago': yago, 'scen': scenario_base(cpi_m, cpi_sa, head['Annual rate of change (%)']),
            'n_sub': len(subs), 'weights_year': 2026}


def scenario_base(m, sa, yy):
    """Inputs of the INFL 13 scenario panel: published m/m and y/y, the seasonal pattern implied by TÜİK's own adjustment
    (unadjusted minus adjusted m/m, median of the last five readings of each calendar month, re-centred on zero) and how far
    a simple "current trend continues" projection would have missed from each of the last 36 starting months."""
    ds = [d for d in sorted(m) if m.get(d) is not None and sa.get(d) is not None and yy.get(d) is not None]

    def seas(hist):
        f = {}
        for k in range(1, 13):
            v = [m[d] - sa[d] for d in hist if int(d[5:7]) == k][-5:]
            f[k] = statistics.median(v) if v else 0.0
        c = sum(f.values()) / 12
        return {k: v - c for k, v in f.items()}

    miss = {1: [], 3: [], 6: [], 12: []}
    for i in range(max(60, len(ds) - 36), len(ds)):   # each origin uses only months known then
        f, tr = seas(ds[:i + 1]), sum(sa[d] for d in ds[i - 2:i + 1]) / 3
        y = 1 + yy[ds[i]] / 100
        for h in range(1, 13):
            if i + h >= len(ds):
                break
            d = ds[i + h]
            y *= (1 + (tr + f[int(d[5:7])]) / 100) / (1 + m[ds[i + h - 12]] / 100)
            if h in miss:
                miss[h].append(abs((y - 1) * 100 - yy[d]))
    f = seas(ds)
    return {'last': ds[-1], 'yoy': yy[ds[-1]], 'mom': [[d, m[d]] for d in ds[-13:]], 'seas': [r(f[k], 3) for k in range(1, 13)],
            'trend': r(sum(sa[d] for d in ds[-3:]) / 3, 3), 'miss': {str(h): [r(statistics.mean(v), 1), len(v)] for h, v in miss.items() if v}}


# subclass -> TÜİK special-aggregate leaf group (TT05/TT06 names); the 14 leaves cover the whole basket
def leaf(k):
    if k[:5] in ('01161', '01162', '01163', '01164', '01165', '01171', '01172', '01173', '01174', '01175'):
        return 'Fresh fruits and vegetables'
    if k[:5] in ('01167', '01179', '01122', '01131', '01148', '01176', '01168', '01141'):
        return 'Other unprocessed food'
    if k[:4] == '0111':
        return 'Bread and cereals'
    if k[:2] == '01':
        return 'Other processed food'
    if k[:2] == '02':
        return 'Alcoholic beverages, tobacco'
    if k == '13211':
        return 'Gold'
    if k[:4] in ('0451', '0452', '0454', '0722'):
        return 'Energy'
    if k[:3] in ('031', '032') and k[:4] not in ('0314', '0322'):
        return 'Clothing and footwear'
    if k == '04110':
        return 'Rent'
    if k[:2] == '11':
        return 'Hotels, Cafes, Restaurants'
    if k[:3] == '073':
        return 'Transportation Services'
    if k[:3] == '083' or k[:4] == '0741':
        return 'Telecommunication services'
    if k[:4] in ('0511', '0531', '0532', '0921', '0922', '0951') or k[:3] in ('071', '081'):
        return 'Durable goods (excluding gold)'
    if is_service(k):
        return 'Other services'
    return 'Other core goods'


# services = subclasses that are services in COICOP 2018 (TÜİK's goods/services split is not published per subclass)
SVC_PREFIX = ('0314', '0322', '0411', '0432', '0441', '0442', '0533', '0562', '062', '063', '064', '0723', '0724', '073', '074',
              '083', '0835', '094', '096', '098', '10', '11', '12', '1313', '133', '139')


def is_service(k):
    return k.startswith(SVC_PREFIX)


# ---------------- PPI ----------------
def ppi():
    p = tuik('DF_YIUFE_EDO_V1')
    d = p['d']

    def ser(kind, name):
        for n, v in zip(p['n'], p['v']):
            if n.startswith(kind) and n.split(' · ', 1)[1] == name:
                return v
        return [None] * len(d)

    tot_names = [n.split(' · ', 1)[1] for n in p['n'] if n.startswith('Index')]
    total = next((x for x in tot_names if 'MIG' not in x and ('Total' in x or 'PPI' in x or 'Domestic' in x)), None)
    rows = [('Domestic PPI', total)] + [(lbl, f'MIG - {k} · MIGs') for lbl, k in
            (('Intermediate goods', 'intermediate goods'), ('Durable consumer goods', 'durable consumer goods'),
             ('Non-durable consumer goods', 'non-durable consumer goods'), ('Energy', 'energy'), ('Capital goods', 'capital goods'))]
    mom = {lbl: ser('Change compared to the previous month', n) for lbl, n in rows if n}
    yoy = {lbl: ser('Annual rate of change', n) for lbl, n in rows if n}
    mma = ser('Rate of change in twelve months moving averages', total) if total else [None] * len(d)
    li = max(i for i, v in enumerate(yoy.get('Domestic PPI', [])) if v is not None)
    table = [{'name': lbl, 'mom': r(mom[lbl][li]), 'mom_prev': r(mom[lbl][li - 1]), 'yoy': r(yoy[lbl][li]), 'yoy_prev': r(yoy[lbl][li - 1]),
              'yoy_yago': r(yoy[lbl][li - 12])} for lbl, _ in rows if lbl in mom]
    hist = [{'date': d[i], 'yoy': r(yoy['Domestic PPI'][i]), 'mma': r(mma[i]), **{k: r(yoy[k][i]) for k in yoy if k != 'Domestic PPI'}}
            for i in range(len(d)) if d[i] >= '2015-01-01' and yoy['Domestic PPI'][i] is not None]
    return {'table': table, 'rows': hist, 'last': d[li], 'total_name': total}


# ---------------- GDP ----------------
def md(path):
    rows = [l for l in path.read_text(encoding='utf-8').splitlines() if l.startswith('|')]
    h = [x.strip() for x in rows[0].strip('|').split('|')]
    out = {}
    for l in rows[2:]:
        c = [x.strip() for x in l.strip('|').split('|')]
        rec = {}
        for k, v in zip(h[1:], c[1:]):
            try:
                rec[k.replace('_', '.')] = float(v)
            except ValueError:
                rec[k.replace('_', '.')] = None
        out[c[0]] = rec
    return out


def j45(name):
    d = json.loads((ROOT / 'makro' / 'data45' / f'{name}.json').read_text(encoding='utf-8'))
    return d


def gdp():
    vol_p, cur_p, sa_p = md(MDATA / 'mc_sec.txt'), md(MDATA / 'gdp_prod.txt'), md(MDATA / 'gdp_prsa.txt')
    vol_e, sa_e = md(MDATA / 'mc_gdp.txt'), md(MDATA / 'gdp_sa.txt')
    cur_e = load45('bie_gsyhhrccar')
    qs = sorted(vol_p)

    def yearavg(tbl, key, y):
        v = [tbl[q].get(key) for q in tbl if q.startswith(str(y))]
        v = [x for x in v if x is not None]
        return sum(v) / len(v) if len(v) == 4 else None

    def agg(qtr, parts, vol, cur, pref_v, pref_c, signs=None, base_q=None):
        """Volume of a sum of components at the previous year's average prices (annual overlap), for quarter qtr.
        base year = year before base_q (defaults to qtr's year)."""
        y = int((base_q or qtr)[:4]) - 1
        tot = 0
        for i, p in enumerate(parts):
            cv = vol.get(qtr, {}).get(pref_v + p)
            ca = yearavg(vol, pref_v + p, y)
            na = yearavg(cur, pref_c + p, y)
            if None in (cv, ca, na) or not ca:
                return None
            tot += (signs[i] if signs else 1) * na * cv / ca
        return tot

    def yy(parts, vol, cur, pv, pc, signs=None):
        """y/y volume growth of a sum of components, each weighted by its current-price value in the same quarter
        a year earlier (the convention TÜİK's contribution tables follow)."""
        out = {}
        for q in qs:
            q0 = f'{int(q[:4]) - 1}-{q[5:]}'
            num = den = 0
            for i, p in enumerate(parts):
                c1, c0 = vol.get(q, {}).get(pv + p), vol.get(q0, {}).get(pv + p)
                n0 = cur.get(q0, {}).get(pc + p)
                if None in (c1, c0, n0) or not c0:
                    num = None
                    break
                sg = signs[i] if signs else 1
                num += sg * n0 * c1 / c0
                den += sg * n0
            out[q] = (num / den - 1) * 100 if num and den else None
        return out

    def qq_sa(parts, sa, cur, ps, pc, signs=None):
        """q/q change of a sum of s.a. volume indices, weighted by the previous year's nominal shares."""
        out = {}
        for i, q in enumerate(qs[1:], 1):
            q0 = qs[i - 1]
            y = int(q[:4]) - 1
            a = b = 0
            for j, p in enumerate(parts):
                v1, v0 = sa.get(q, {}).get(ps + p), sa.get(q0, {}).get(ps + p)
                av = yearavg(sa, ps + p, y)
                na = yearavg(cur, pc + p, y)
                if None in (v1, v0, av, na) or not av:
                    a = None
                    break
                s = signs[j] if signs else 1
                a += s * na * v1 / av
                b += s * na * v0 / av
            out[q] = (a / b - 1) * 100 if a and b else None
        return out

    P_V, P_C, P_S = 'TP.GSYIH40.IFC.', 'TP.GSYIH040.IFK.', 'TP.GSYIH40.IFTA.'
    E_V, E_C, E_S = 'TP.GSYIH20.CY.', 'TP.GSYIH20.BY.', 'TP.GSYIH30.HY.'
    # non-agricultural GDP = GDP − agriculture (at previous-year prices)
    na_yy = yy(['B1GQ', 'A'], vol_p, cur_p, P_V, P_C, [1, -1])
    na_qq = qq_sa(['B1GQ', 'A'], sa_p, cur_p, P_S, P_C, [1, -1])
    # Expenditure side: sums of chained-volume levels (the convention Turkish bank research and TÜİK contribution
    # tables use), so components add up to the published contributions.
    FDD = ['P311', 'P312', 'P32', 'P51G']

    def vsum(q, parts, signs=None):
        vals = [vol_e.get(q, {}).get(E_V + p) for p in parts]
        if any(x is None for x in vals):
            return None
        return sum((signs[i] if signs else 1) * x for i, x in enumerate(vals))

    def q0(q):
        return f'{int(q[:4]) - 1}-{q[5:]}'

    def g_sum(q, parts, signs=None):
        a, b = vsum(q, parts, signs), vsum(q0(q), parts, signs)
        return (a / b - 1) * 100 if a and b else None

    def c_sum(q, parts, signs=None):
        a, b, gdp0 = vsum(q, parts, signs), vsum(q0(q), parts, signs), vsum(q0(q), ['B1GQ'])
        return (a - b) / gdp0 * 100 if None not in (a, b, gdp0) and gdp0 else None

    def fdd_qq_at(q):
        i = qs.index(q)
        if i == 0:
            return None
        y = int(q[:4]) - 1
        sc = {}
        for p, extra in (('P311', ['P311', 'P312']), ('P32', ['P32']), ('P51G', ['P51G'])):
            nv = [yearavg(vol_e, E_V + e, y) for e in extra]
            ni = yearavg(sa_e, E_S + p, y)
            if None in nv or not ni:
                return None
            sc[p] = sum(nv) / ni
        lv = lambda qq: sum((sa_e.get(qq, {}).get(E_S + p) or float('nan')) * k for p, k in sc.items())
        a, b = lv(q), lv(qs[i - 1])
        return (a / b - 1) * 100 if a == a and b == b and b else None

    def g(tbl, key, q, lag=4):
        i = qs.index(q)
        if i < lag:
            return None
        a, b = tbl.get(q, {}).get(key), tbl.get(qs[i - lag], {}).get(key)
        return (a / b - 1) * 100 if a and b else None

    def share0(q, cur, part_c, tot_c):
        q0 = f'{int(q[:4]) - 1}-{q[5:]}'
        a, b = cur.get(q0, {}).get(part_c), cur.get(q0, {}).get(tot_c)
        return a / b if a is not None and b else None

    def contrib(q, part_c, tot_c, growth):
        sh = share0(q, cur_p, part_c, tot_c)
        return growth * sh if None not in (growth, sh) else None

    out = []
    for q in qs:
        gy = g(vol_p, P_V + 'B1GQ', q)
        ay = g(vol_p, P_V + 'A', q)
        cs_y = g(vol_p, P_V + 'GTI', q)
        cs_q = g(sa_p, P_S + 'GTI', q, 1)
        row = {'q': q.replace('-Q', ' Q'), 'gdp_yy': r(gy, 1), 'agri_yy': r(ay, 1),
               'agri_c': r(contrib(q, P_C + 'A', P_C + 'B1GQ', ay), 1),
               'nonagri_yy': r(na_yy.get(q), 1), 'nonagri_qq': r(na_qq.get(q), 1),
               'gdp_qq': r(g(sa_p, P_S + 'B1GQ', q, 1), 1), 'agri_qq': r(g(sa_p, P_S + 'A', q, 1), 1),
               'core_svc_yy': r(cs_y, 1), 'core_svc_qq': r(cs_q, 1),
               'fdd_yy': r(g_sum(q, FDD), 1), 'fdd_qq': r(fdd_qq_at(q), 1),
               'dd_yy': r(g_sum(q, ['B1GQ', 'P6', 'P7'], [1, -1, 1]), 1),
               'cons_c': r(c_sum(q, ['P311', 'P312']), 1), 'gov_c': r(c_sum(q, ['P32']), 1), 'inv_c': r(c_sum(q, ['P51G']), 1),
               'fdd_c': r(c_sum(q, FDD), 1), 'dd_c': r(c_sum(q, ['B1GQ', 'P6', 'P7'], [1, -1, 1]), 1),
               'nx_c': r(c_sum(q, ['P6', 'P7'], [1, -1]), 1)}
        # annual growth by expenditure as TÜİK publishes it (unadjusted chained volumes)
        row.update({k: r(g_sum(q, [c]), 1) for k, c in (('cons_yy', 'P311'), ('gov_yy', 'P32'), ('inv_yy', 'P51G'), ('exp_yy', 'P6'), ('imp_yy', 'P7'))})
        if row['dd_c'] is not None and row['fdd_c'] is not None:
            row['stock_c'] = r(row['dd_c'] - row['fdd_c'], 1)
        out.append(row)
    return {'rows': [x for x in out if x['q'] >= '2012']}


def load45(name):
    """data45 file {c: codes, d: dates, v: [series][date]} -> {quarter: {code: value}}"""
    d = j45(name)
    out = {}
    for i, dt in enumerate(d['d']):
        out[qkey(dt)] = {c: v[i] for c, v in zip(d['c'], d['v']) if v[i] is not None}
    return out


def qkey(s):
    s = str(s)
    if '-Q' in s:
        return s
    if len(s) >= 7 and s[4] == '-':
        return f'{s[:4]}-Q{(int(s[5:7]) - 1) // 3 + 1}'
    return s


def labour():
    """Seasonally adjusted unemployment, participation and employment rates (15+), from TÜİK: EVDS carries them weeks later"""
    d = tuik('DF_ISGUCU_AYLIK_TEMEL_ISGUCU_C')
    ix = {k: next(i for i, c in enumerate(d['c']) if f'.ISGI_TIG.{n}.Y_GE15.S._T.' in c) for k, n in (('unemp', 8), ('lfpr', 6), ('emp', 7))}
    rows = [{'date': dt, **{k: d['v'][i][j] for k, i in ix.items()}} for j, dt in enumerate(d['d'])]
    return {'rows': [x for x in rows if x['unemp'] is not None][-60:]}


def budget():
    """Central government budget (merkezi yönetim), thousand TRY a month: revenue, spending, interest"""
    a, b = j45('bie_kbmgel'), j45('bie_kbmgid')
    rev = dict(zip(a['d'], a['v'][a['c'].index('TP.KB.GEL001')]))
    exp = dict(zip(b['d'], b['v'][b['c'].index('TP.KB.GID001')]))
    prim = dict(zip(b['d'], b['v'][b['c'].index('TP.KB.GID002')]))   # spending excluding interest
    rows = [{'date': m, 'rev': rev[m], 'exp': exp[m], 'int': exp[m] - prim[m]} for m in sorted(rev) if None not in (rev.get(m), exp.get(m), prim.get(m))]
    return {'rows': rows[-60:]}


def main():
    out = {}
    for name, fn in (('cpi', cpi), ('ppi', ppi), ('gdp', gdp), ('labour', labour), ('budget', budget)):
        try:
            out[name] = fn()
        except Exception as e:  # one broken source must not blank the others
            print(f'{name}: {type(e).__name__}: {e}', file=sys.stderr)
            out[name] = None
    (ROOT / 'data' / 'eco_core.txt').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('eco_core.txt', {k: (len(v.get('rows', [])) if v else 'FAILED') for k, v in out.items()})


if __name__ == '__main__':
    main()
