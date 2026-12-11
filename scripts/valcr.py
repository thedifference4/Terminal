#!/usr/bin/env python3
"""Value-creation panel data (ANALYSIS › VCR): ROIC, RONIC, WACC, realised growth, reinvestment,
the enterprise-to-equity bridge and the debt tax shield, per company and per year, plus sector and
exchange medians / quartiles / aggregates.

Reads data/dcf/{list,market}.json, data/dcf/{bist,us}/*.json and data/acad/ref.json (all produced by
scripts/dcfdata.py and scripts/academic.py) and writes data/dcf/vc.json. Pure arithmetic, no network.
The standardisation follows src/analiz.js (stdTR / stdUS / derive) so the numbers match the DCF page:
NOPAT = EBIT x (1 - 25%), invested capital = total equity + financial debt - cash - short-term investments.
"""
import json
import math
import pathlib
import statistics as stt

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'data' / 'dcf'
T = 0.25  # NOPAT tax rate, as on the DCF page

TR_CODE = {'rev': '3C', 'gross': '3D', 'sell': '3DA', 'admin': '3DB', 'rnd': '3DC', 'finexp': '3HC', 'net': '3Z',
           'da': '4B', 'capex': '4CAI', 'cash': '1AA', 'sti': '1AB', 'ar': '1AC', 'inv': '1AF', 'fininv': '1BC', 'eqinv': '1BD',
           'ap': '2AAGAA', 'ca_c': '1AEA', 'ca_cl': '1BBA', 'ap_l': '2BBA', 'cl_c': '2AAGAC', 'cl_cl': '2BBBA', 'dinc': '2AAGCA',
           'dinc_l': '2BDA', 'std': '2AA', 'ltd': '2BA', 'eqT': '2N', 'eqP': '2O', 'mi': '2ODA'}
BAL = {'cash', 'sti', 'ar', 'inv', 'fininv', 'eqinv', 'ap', 'ca_c', 'ca_cl', 'ap_l', 'cl_c', 'cl_cl', 'dinc', 'dinc_l', 'std', 'ltd', 'eqT', 'eqP', 'mi', 'lease'}
FIN_SEC = ('financ', 'bank', 'insur')
FIN_IND = ('bank', 'insur', 'savings', 'thrift', 'financial conglomerate', 'investment manager', 'life', 'property', 'casualty', 'reinsur', 'brokers')


def isn(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def z(x):
    return x if isn(x) else 0.0


def std_tr(raw):
    """-> list of columns {y: year (float), ltm, v: {field: value}} or None for financials."""
    if raw.get('grp') != 'XI_29':
        return None
    it, P, q = raw['items'], raw['periods'], raw['q']
    if not any(isn(x) and x != 0 for x in it.get('3C', [])):
        return None
    at = lambda code, p: (it.get(code) or [None] * len(P))[P.index(p)] if p in P else None
    qy, qm = map(int, q.split('/'))
    cols = [{'key': p, 'y': int(p[:4]), 'ltm': False} for p in sorted(p for p in P if p.endswith('/12'))]
    if qm != 12:
        cols.append({'key': 'LTM', 'y': qy + qm / 12, 'ltm': True, 'q': q, 'qprev': f'{qy - 1}/{qm:02d}'})
    for c in cols:
        v = {}
        for k, code in TR_CODE.items():
            if not c['ltm']:
                x = at(code, c['key'])
            elif k in BAL:
                x = at(code, q)
                x = x if isn(x) and x != 0 else None
            else:
                a, b, c0 = at(code, q), at(code, f'{qy - 1}/12'), at(code, f'{qy - 1}/{qm:02d}')
                x = a + b - c0 if all(isn(t) for t in (a, b, c0)) else None
            v[k] = x if isn(x) else None
        if c['ltm']:  # balance a year earlier, for averages and changes
            c['prev'] = {k: at(code, c['qprev']) for k, code in TR_CODE.items() if k in BAL}
        v['ebit'] = v['gross'] + z(v['sell']) + z(v['admin']) + z(v['rnd']) if isn(v['gross']) else None
        v['da'] = abs(v['da']) if isn(v['da']) else None
        c['v'] = v
    return cols


def std_us(raw, row):
    if any(s in (row.get('sec') or '').lower() for s in FIN_SEC) and any(s in (row.get('ind') or '').lower() for s in FIN_IND):
        return None
    it, P = raw['items'], raw['periods']
    g = lambda k, i: (it.get(k) or [None] * len(P))[i]
    cols = []
    for i, p in enumerate(P):
        ltm = p.startswith('LTM')
        ym = p.replace('LTM ', '')
        y, mo = int(ym[:4]), int(ym[5:7] or 12)
        v = {k: g(src, i) for k, src in (('rev', 'rev'), ('ebit', 'ebit'), ('net', 'net'), ('cash', 'cash'), ('sti', 'sti'), ('std', 'std'), ('ltd', 'ltd'),
                                          ('lease', 'lease'), ('eqP', 'equity'), ('mi', 'mi'), ('ar', 'ar'), ('inv', 'inv'), ('ap', 'ap'))}
        v['da'] = abs(g('da', i)) if isn(g('da', i)) else None
        v['capex'] = -abs(g('capex', i)) if isn(g('capex', i)) else None
        v['finexp'] = -abs(g('int', i)) if isn(g('int', i)) else None
        v = {k: (x if isn(x) else None) for k, x in v.items()}
        cols.append({'key': p, 'y': y if (mo == 12 or not ltm) else y + mo / 12, 'ltm': ltm, 'v': v})
    return cols


def nwc(v):
    if not any(isn(v.get(k)) for k in ('ar', 'inv', 'ap')):
        return None
    return (z(v.get('ar')) + z(v.get('inv')) + z(v.get('ca_c')) + z(v.get('ca_cl')) - z(v.get('ap')) - z(v.get('ap_l'))
            - z(v.get('cl_c')) - z(v.get('cl_cl')) - z(v.get('dinc')) - z(v.get('dinc_l')))


def debt(v):
    return z(v.get('std')) + z(v.get('ltd')) + z(v.get('lease'))


def icap(v):
    eq = v.get('eqT') if isn(v.get('eqT')) else v.get('eqP')
    if not isn(eq):
        return None
    return eq + debt(v) - z(v.get('cash')) - z(v.get('sti'))


def rating_spread(cov, tab):
    for lo, hi, name, sp in tab:
        if lo <= cov <= hi:
            return name, sp * 100
    return tab[-1][2], tab[-1][3] * 100


def r1(x, d=1):
    return round(x, d) if isn(x) else None


def company(row, cols, mk, ref):
    """Per-year metrics of one non-financial company."""
    TR = row['m'] == 'BIST'
    infl = lambda c: (mk['cpi_last']['yoy'] if c['ltm'] else mk['cpi_dec'].get(str(c['y']))) if TR else mk.get('us_infl_lr', 2.3)
    out = []
    fy = [c for c in cols if not c['ltm']]
    for i, c in enumerate(cols):
        v = c['v']
        prev = None
        if c['ltm']:
            prev = dict(c.get('prev') or {})
        else:
            j = fy.index(c)
            prev = fy[j - 1]['v'] if j > 0 and fy[j - 1]['y'] == c['y'] - 1 else None
        pi = infl(c)
        # TRY reports from FY2023 on are IAS 29: each year in its own year-end prices, so last year's balance is restated
        # by this year's inflation before averaging / differencing, and ratios built on them are already real
        ias = TR and (c['ltm'] or c['y'] >= 2023)
        pias = not TR or (c['ltm'] or c['y'] >= 2024)  # the comparison balance / revenue is IAS 29 too
        if TR and not ias:  # historical-cost years under 60%+ inflation are not comparable: growth and returns are left out
            out.append({'y': c['y'], 'ltm': False, 'pi': pi, 'f': 1 + pi / 100 if isn(pi) else 1.0, 'skip': True, 'rev': v.get('rev'), 'nopat': None, 'ic': None, 'netinv': None,
                        'roic': None, 'roic_r': None, 'g': None, 'g_r': None, 'rr': None, 'ts': None, 'ts_n': None, 'cash': z(v.get('cash')) + z(v.get('sti')),
                        'nonop': z(v.get('fininv')) + z(v.get('eqinv')), 'debt': debt(v), 'lease': v.get('lease'), 'mi': z(v.get('mi')), 'eqP': v.get('eqP'), 'ebit': v.get('ebit'), 'fe': None})
            continue
        f = 1 + pi / 100 if TR and isn(pi) else 1.0
        nopat = v['ebit'] * (1 - T) if isn(v.get('ebit')) else None
        ic = icap(v)
        icp = icap(prev) if prev and pias else None
        icp_r = icp * f if isn(icp) and ias else icp
        avg = (ic + icp_r) / 2 if isn(ic) and isn(icp_r) and icp_r > 0 else ic
        roic = nopat / avg * 100 if isn(nopat) and isn(avg) and avg > 0 else None
        # reinvestment = growth in invested capital (captures leased and acquired assets, not only capex); TRY: real growth
        reinv = ic - (icp * f if TR else icp) if isn(ic) and isn(icp) else None
        rev_p = None
        if not c['ltm'] and prev:
            j = fy.index(c)
            rev_p = fy[j - 1]['v'].get('rev')
        g = (v['rev'] / rev_p - 1) * 100 if isn(v.get('rev')) and isn(rev_p) and rev_p > 0 and pias else None
        real = lambda x: ((1 + x / 100) / (1 + pi / 100) - 1) * 100 if isn(x) and isn(pi) else None
        roic_r = roic if ias else real(roic)
        fe = abs(v['finexp']) if isn(v.get('finexp')) else None
        ts = min(fe, max(0, v['ebit'])) * T if isn(fe) and isn(v.get('ebit')) else None
        out.append({'y': c['y'], 'ltm': c['ltm'], 'pi': pi, 'rev': v.get('rev'), 'nopat': nopat, 'ic': ic, 'netinv': reinv, 'ias': ias, 'f': f,
                    'roic': roic, 'roic_r': roic_r, 'g': g, 'g_r': real(g),
                    'rr': reinv / nopat * 100 if isn(reinv) and isn(nopat) and nopat > 0 else None,
                    'ts': ts, 'ts_n': ts / nopat * 100 if isn(ts) and isn(nopat) and nopat > 0 else None,
                    'cash': z(v.get('cash')) + z(v.get('sti')), 'nonop': z(v.get('fininv')) + z(v.get('eqinv')),
                    'debt': debt(v), 'lease': v.get('lease'), 'mi': z(v.get('mi')), 'eqP': v.get('eqP'), 'ebit': v.get('ebit'), 'fe': fe})
    # RONIC (incremental return): change in NOPAT / change in invested capital over n = 3 years (2 if history is short),
    # in year-t prices for TRY; skipped when capital barely moved (the ratio is noise then)
    yr = [o for o in out if not o['ltm']]
    for k, o in enumerate(yr):
        for n in (3, 2):
            if k < n or any(yr[k - m]['y'] != o['y'] - m or yr[k - m].get('skip') for m in range(0, n + 1)):
                continue
            F = math.prod(yr[k - j]['f'] for j in range(0, n))  # prices of t-n -> t
            a, b0, i1, i0 = o['nopat'], yr[k - n]['nopat'], o['ic'], yr[k - n]['ic']
            if not all(isn(x) for x in (a, b0, i1, i0)):
                continue
            di = i1 - i0 * F
            if di > 0.03 * i1:
                o['ronic_r'] = (a - b0 * F) / di * 100
                if not TR:  # US: nominal -> real
                    o['ronic_r'] = ((1 + o['ronic_r'] / 100) / (1 + o['pi'] / 100) - 1) * 100
            break
    # required reinvestment to fund the growth achieved, at the return earned on capital: g / ROIC (3-year averages;
    # TRY in real terms, US nominal, matching how 'rr' is measured)
    gk, rk = ('g_r', 'roic_r') if TR else ('g', 'roic')
    for k, o in enumerate(yr):
        gs = [x[gk] for x in yr[max(0, k - 2):k + 1] if isn(x[gk])]
        rs = [x[rk] for x in yr[max(0, k - 2):k + 1] if isn(x[rk])]
        if len(gs) >= 2 and len(rs) >= 2 and stt.mean(rs) > 0:
            o['rr_req'] = stt.mean(gs) / stt.mean(rs) * 100
    for o in out:
        if o['ltm']:
            o['rr_req'] = yr[-1].get('rr_req') if yr else None
    # WACC today (USD, then real): rf + beta x (ERP + CRP); Kd = rf + country spread + synthetic-rating spread
    L = out[-1]
    rf = mk['us10']
    crp = mk['cds_tr'] / 100 * mk['crp_mult'] if TR else 0.0
    cds = mk['cds_tr'] / 100 if TR else 0.0
    b = row.get('bt') if isn(row.get('bt')) else row.get('btv')
    beta = 0.67 * b + 0.33 if isn(b) else 1.0
    beta = max(0.3, min(2.5, beta))
    ke = rf + beta * (mk['erp_mature'] + crp)
    cov = L['ebit'] / L['fe'] if isn(L['ebit']) and isn(L['fe']) and L['fe'] > 0 else 12.0
    rating, spread = rating_spread(cov, ref['ratings']['large'])
    kd = rf + cds + spread
    tax = (mk['tax_tr'] if TR else mk['tax_us']) / 100
    mc = row.get('mc') or 0
    dw = L['debt'] / (L['debt'] + mc) if mc > 0 and L['debt'] >= 0 else 0.0
    wacc = (1 - dw) * ke + dw * kd * (1 - tax)
    wacc_r = ((1 + wacc / 100) / (1 + mk.get('us_infl_lr', 2.3) / 100) - 1) * 100
    ev = mc + L['debt'] - L['cash'] - L['nonop'] + L['mi'] if mc else None
    return out, {'wacc': r1(wacc, 2), 'wacc_r': r1(wacc_r, 2), 'ke': r1(ke, 2), 'kd': r1(kd, 2), 'beta': r1(beta, 2), 'dw': r1(dw * 100), 'rating': rating,
                 'cov': r1(cov), 'ev': ev, 'tax': tax * 100}


def main():
    lst = json.loads((D / 'list.json').read_text())
    mk = json.loads((D / 'market.json').read_text())
    ref = json.loads((ROOT / 'data' / 'acad' / 'ref.json').read_text())
    rows = [r for r in lst['rows'] if r.get('f')]
    co, years = {}, set()
    for r in rows:
        p = D / ('bist' if r['m'] == 'BIST' else 'us') / f"{r['s']}.json"
        if not p.exists():
            continue
        try:
            raw = json.loads(p.read_text())
            cols = std_tr(raw) if r['m'] == 'BIST' else std_us(raw, r)
            if not cols:
                co[r['s']] = {'n': r['n'], 'm': r['m'], 'u': r.get('u'), 'sec': r.get('sec'), 'ind': r.get('ind'), 'fin': 1}
                continue
            out, w = company(r, cols, mk, ref)
        except Exception as e:  # one bad file must not stop the rest
            print('skip', r['s'], e)
            continue
        co[r['s']] = {'n': r['n'], 'm': r['m'], 'u': r.get('u'), 'sec': r.get('sec'), 'ind': r.get('ind'), 'cur': r.get('cur'), 'px': r.get('px'), 'sh': r.get('sh'), 'mc': r.get('mc'), 'w': w, 'rows': out}
        years.update(int(o['y']) for o in out if not o['ltm'])
    Y = sorted(y for y in years if y >= 2017)
    KEYS = ['roic_r', 'ronic_r', 'g_r', 'rr', 'rr_req', 'ts_n', 'roic', 'g']
    AMT = ['rev', 'nopat', 'ic', 'netinv', 'ts', 'cash', 'nonop', 'debt', 'lease', 'mi', 'eqP']
    slot = lambda o: 'LTM' if o['ltm'] else int(o['y'])
    cols = Y + ['LTM']
    res = {'asof': lst.get('asof'), 'years': Y, 'keys': KEYS, 'amt': AMT, 'co': {}, 'agg': {}}
    for s, c in co.items():
        if c.get('fin'):
            res['co'][s] = {k: c.get(k) for k in ('n', 'm', 'u', 'sec', 'ind')} | {'fin': 1}
            continue
        by = {slot(o): o for o in c['rows']}
        e = {k: c.get(k) for k in ('n', 'm', 'u', 'sec', 'ind', 'cur', 'px', 'sh')} | {'mc': r1(c['mc'] / 1e6, 0) if c.get('mc') else None, 'w': c['w'] | {'ev': r1(c['w']['ev'] / 1e6, 0) if c['w']['ev'] else None}}
        e['ltm'] = next((o['y'] for o in c['rows'] if o['ltm']), None)
        for k in KEYS:
            e[k] = [r1(by[y].get(k)) if y in by else None for y in cols]
        for k in AMT:
            e[k] = [r1(by[y].get(k) / 1e6, 1) if y in by and isn(by[y].get(k)) else None for y in cols]
        res['co'][s] = e
    # groups: exchange, exchange|sector — medians and quartiles per year, and aggregate (sum-based) ratios
    groups = {}
    for s, e in res['co'].items():
        if e.get('fin'):
            continue
        for gk in (e['m'], e['m'] + '|' + (e['sec'] or '—')):
            groups.setdefault(gk, []).append(s)
    for gk, mem in groups.items():
        a = {'n': len(mem), 'q1': {}, 'med': {}, 'q3': {}, 'sum': {}, 'cnt': {}}
        for k in KEYS + ['wacc_r']:
            q1, md, q3, cn = [], [], [], []
            for i in range(len(cols)):
                xs = sorted(x for x in ((res['co'][s]['w']['wacc_r'] if i == len(cols) - 1 else None) if k == 'wacc_r' else res['co'][s][k][i] for s in mem) if isn(x))
                if len(xs) >= 3:
                    qs = stt.quantiles(xs, n=4, method='inclusive')
                    q1.append(r1(qs[0])); md.append(r1(qs[1])); q3.append(r1(qs[2]))
                else:
                    md.append(r1(stt.median(xs)) if xs else None); q1.append(None); q3.append(None)
                cn.append(len(xs))
            a['q1'][k], a['med'][k], a['q3'][k], a['cnt'][k] = q1, md, q3, cn
        # aggregates: same-company samples so composition changes do not create growth
        sm = {k: [] for k in ('roic', 'g', 'rr', 'ts_n', 'nopat', 'ic', 'netinv', 'cash', 'nonop', 'debt', 'mi', 'eqP', 'rev')}
        TRg = gk.split('|')[0] == 'BIST'
        for i in range(len(cols)):
            pi = (mk['cpi_dec'].get(str(cols[i])) if TRg else mk.get('us_infl_lr', 2.3)) if i < len(cols) - 1 else None
            fr = 1 + pi / 100 if TRg and isn(pi) else 1.0  # TRY: last year's balance in this year's prices
            have = [res['co'][s] for s in mem]
            S = lambda k, xs: sum(x[k][i] for x in xs if isn(x[k][i]))
            ok = [x for x in have if isn(x['nopat'][i]) and isn(x['ic'][i])]
            prv = [x for x in ok if i > 0 and i < len(cols) - 1 and isn(x['ic'][i - 1])]
            icavg = sum((x['ic'][i] + x['ic'][i - 1] * fr) / 2 for x in prv) if prv else None
            sm['roic'].append(r1(sum(x['nopat'][i] for x in prv) / icavg * 100) if icavg and icavg > 0 else None)
            gg = [x for x in have if i > 0 and i < len(cols) - 1 and isn(x['rev'][i]) and isn(x['rev'][i - 1]) and x['rev'][i - 1] > 0]
            gg = [x for x in gg if not TRg or cols[i] >= 2024]
            gn = (sum(x['rev'][i] for x in gg) / sum(x['rev'][i - 1] for x in gg) - 1) * 100 if len(gg) >= 3 else None
            sm['g'].append(r1(((1 + gn / 100) / (1 + pi / 100) - 1) * 100) if isn(gn) and isn(pi) else None)  # real
            ri = [x for x in ok if isn(x['netinv'][i])]
            nn = sum(x['nopat'][i] for x in ri)
            sm['rr'].append(r1(sum(x['netinv'][i] for x in ri) / nn * 100) if nn > 0 else None)
            tt = [x for x in ok if isn(x['ts'][i])]
            nt = sum(x['nopat'][i] for x in tt)
            sm['ts_n'].append(r1(sum(x['ts'][i] for x in tt) / nt * 100) if nt > 0 else None)
            for k in ('nopat', 'ic', 'netinv', 'cash', 'nonop', 'debt', 'mi', 'eqP', 'rev'):
                sm[k].append(r1(S(k, have), 0))
        a['sum'] = sm
        a['mc'] = r1(sum(res['co'][s]['mc'] or 0 for s in mem), 0)
        a['ev'] = r1(sum(res['co'][s]['w']['ev'] or 0 for s in mem), 0)
        res['agg'][gk] = a
    (D / 'vc.json').write_text(json.dumps(res, separators=(',', ':'), ensure_ascii=False))
    print('vc.json', len(res['co']), 'companies', len(groups), 'groups', round((D / 'vc.json').stat().st_size / 1e3), 'kB')


if __name__ == '__main__':
    main()
