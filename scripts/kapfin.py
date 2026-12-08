#!/usr/bin/env python3
"""BIST financial statements (as filed on KAP) for the TEMEL tab: data/fin_bist.txt.

Source: İş Yatırım's MaliTablo service, which carries the KAP financial reports in a standard item layout
(industrial companies: financialGroup XI_29; banks, insurers and other financials: UFRS). Values are cumulative
(year to date) as filed, in TRY. For every stock in the BIST pool (uni_bist + uni_bistx) one request fetches four
periods: the latest quarter Q, the same quarter a year earlier, the previous year-end and the previous quarter.
  trailing 12 months (flows) = cum(Q) + FY(previous year) − cum(Q one year earlier)   (Q = Dec: cum(Q))
  growth                     = cum(Q) ÷ cum(Q one year earlier) − 1                    (year-to-date, nominal)
Balance-sheet items are the latest quarter's. scripts/fundamentals.py turns these into the ratios and scores.

Modes:
  full    every stock (≈10 minutes, daily)
  update  only stocks that filed a financial report on KAP (data/kap_api.txt, category FR) after their last fetch,
          plus stocks still missing the expected latest quarter (hourly; usually a handful of requests)
"""
import concurrent.futures as cf
import datetime as dt
import pathlib
import re
import sys
import time

import requests

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
OUT = D / 'fin_bist.txt'
TZ = dt.timezone(dt.timedelta(hours=3))
URL = 'https://www.isyatirim.com.tr/_Layouts/15/IsYatirim.Website/Common/Data.aspx/MaliTablo'
H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
     'Referer': 'https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/sirket-karti.aspx', 'X-Requested-With': 'XMLHttpRequest'}

# item codes (İş Yatırım layout). Industrial (XI_29):
IND = {'sales': '3C', 'gross': '3D', 'sell': '3DA', 'admin': '3DB', 'rnd': '3DC', 'ebit_all': '3DF', 'pbt': '3I', 'net': '3Z', 'net_all': '3L',
       'dep': '4B', 'fin_exp': '4BB', 'dom': '4BC', 'exp': '4BD', 'fxpos': '4BE', 'cfo': '4C', 'capex': '4CAI', 'fcf': '4CB', 'div_paid': '4CBB',
       'cash': '1AA', 'st_inv': '1AB', 'cur_a': '1A', 'assets': '1BL', 'cur_l': '2A', 'st_debt': '2AA', 'lt_debt': '2BA', 'equity': '2O', 'capital': '2OA'}
# Banks and insurers (UFRS) share these codes
FIN = {'net': '3Z', 'equity': '2O', 'assets': '1Z', 'nii': '3C', 'fees': '3CA', 'op_inc': '3CE', 'prov': '3CF'}
FIN_CAP = ['2OA', '2MEA']  # paid-in capital: banks 2OA, insurers 2MEA
FLOWS = {'sales', 'gross', 'sell', 'admin', 'rnd', 'ebit_all', 'pbt', 'net', 'net_all', 'dep', 'fin_exp', 'dom', 'exp', 'cfo', 'capex', 'fcf', 'div_paid',
         'nii', 'fees', 'op_inc', 'prov'}
COLS = ['symbol', 'grp', 'period', 'fetched', 'sales', 'gross', 'ebit', 'ebitda', 'net', 'net_all', 'dep', 'fin_exp', 'cfo', 'capex', 'fcf', 'div_paid',
        'sales_g', 'net_g', 'ebitda_g', 'net_prev', 'cash', 'fin_debt', 'cur_a', 'cur_l', 'assets', 'equity', 'equity_prev', 'capital', 'fxpos', 'exp_share',
        'nii', 'fees', 'op_inc', 'prov', 'q_sales', 'q_net', 'q_sales_prev', 'q_net_prev']


def qback(y, m, n):
    """Quarter-end n quarters before (y, m)."""
    k = y * 4 + m // 3 - 1 - n
    return k // 4, (k % 4 + 1) * 3


def expected_latest(today=None):
    """Most recent quarter that companies should have filed: ~70 days after quarter end (banks are faster)."""
    t = today or dt.date.today()
    y, m = t.year, (t.month - 1) // 3 * 3
    if m == 0:
        y, m = y - 1, 12
    q = (y, m)
    end = dt.date(q[0], q[1], 28)
    return qback(*q, 1) if (t - end).days < 40 else q


def periods_for(q):
    y, m = q
    if m == 12:
        return [q, (y - 1, 12), qback(y, m, 1), qback(y, m, 2)]
    return [q, (y - 1, m), (y - 1, 12), qback(y, m, 1)]


def fetch(sym, grp, per):
    p = {'companyCode': sym, 'exchange': 'TRY', 'financialGroup': grp}
    for i, (y, m) in enumerate(per, 1):
        p['year%d' % i], p['period%d' % i] = y, m
    for a in range(3):
        try:
            r = requests.get(URL, params=p, headers=dict(H, Referer=H['Referer'] + '?hisse=' + sym), timeout=30)
            if r.status_code == 200:
                v = (r.json() or {}).get('value') or []
                return {it.get('itemCode'): [num(it.get('value%d' % i)) for i in range(1, 5)] for it in v}
        except Exception as e:  # noqa: BLE001
            print(f'  {sym} {grp}: {e}', file=sys.stderr)
        time.sleep(2 * (a + 1))
    return None


def num(v):
    try:
        x = float(v)
        return x
    except (TypeError, ValueError):
        return None


def has(tab, code, i=0):
    v = (tab.get(code) or [None] * 4)[i]
    return v is not None and v != 0


def compute(sym, grp, q, tab):
    per = periods_for(q)
    codes = IND if grp == 'XI_29' else FIN
    g = lambda code, i: (tab.get(code) or [None] * 4)[i]  # noqa: E731
    r = {'symbol': sym, 'grp': grp, 'period': f'{q[0]}/{q[1]:02d}', 'fetched': dt.datetime.now(TZ).strftime('%Y-%m-%d %H:%M')}
    iprev = 1  # same quarter a year earlier
    ify = 2 if q[1] != 12 else None
    for k, code in codes.items():
        cur = g(code, 0)
        if k in FLOWS:
            if q[1] == 12:
                ttm = cur
            else:
                a, b = g(code, ify), g(code, iprev)
                ttm = cur + a - b if None not in (cur, a, b) else None
            r[k] = ttm
            r[k + '_cum'], r[k + '_cumprev'] = cur, g(code, iprev)
            # single quarter: cum(Q) − cum(previous quarter) within the same year (Q1: cum itself)
            if k in ('sales', 'net'):
                if q[1] == 3:
                    r['q_' + k] = cur
                else:
                    pq = per.index(qback(*q, 1)) if qback(*q, 1) in per else None
                    pv = g(code, pq) if pq is not None else None
                    r['q_' + k] = cur - pv if None not in (cur, pv) else None
        else:
            r[k] = cur
    if grp == 'XI_29':
        if r.get('gross') is not None:
            core = r['gross'] + sum(r.get(k) or 0 for k in ('sell', 'admin', 'rnd'))
            r['ebit'] = core
            r['ebitda'] = core + (r.get('dep') or 0)
            cum = lambda i: (g('3D', i) or 0) + sum(g(c, i) or 0 for c in ('3DA', '3DB', '3DC')) + (g('4B', i) or 0)  # noqa: E731
            e0, e1 = cum(0), cum(iprev)
            r['ebitda_g'] = (e0 / e1 - 1) * 100 if e1 and e1 > 0 and g('3D', iprev) is not None else None
        r['cash'] = (r.pop('cash', None) or 0) + (r.pop('st_inv', None) or 0)
        r['fin_debt'] = (r.pop('st_debt', None) or 0) + (r.pop('lt_debt', None) or 0)
        d, e = r.get('dom_cum'), r.get('exp_cum')
        r['exp_share'] = e / (d + e) * 100 if d is not None and e is not None and d + e > 0 else None
    else:
        r['capital'] = next((g(c, 0) for c in FIN_CAP if g(c, 0)), None)
        r['sales'] = r.get('op_inc')
    s0, s1 = r.get('sales_cum') if grp == 'XI_29' else r.get('op_inc_cum'), r.get('sales_cumprev') if grp == 'XI_29' else r.get('op_inc_cumprev')
    r['sales_g'] = (s0 / s1 - 1) * 100 if s0 is not None and s1 and s1 > 0 else None
    n0, n1 = r.get('net_cum'), r.get('net_cumprev')
    r['net_g'] = (n0 / n1 - 1) * 100 if n0 is not None and n1 and n1 > 0 else None
    r['net_prev'] = None
    if q[1] != 12 and None not in (g('3Z', ify), n1):
        r['net_prev'] = g('3Z', ify)  # last full year, for reference
    # equity a year earlier (for average equity); banks sometimes leave last year's quarter at 0 → use year-end
    ep = g('2O', iprev) or (g('2O', ify) if ify is not None else None)
    r['equity_prev'] = ep
    return r


def latest_for(sym, grp, want):
    """Try the expected latest quarter, then one and two quarters earlier."""
    for back in range(3):
        q = qback(*want, back) if back else want
        tab = fetch(sym, grp, periods_for(q))
        if tab is None:
            return None, None
        if has(tab, '3Z') or has(tab, '3C') or has(tab, '2O'):
            return q, tab
        if not tab:
            return None, {}
    return None, {}


def prev_quarter(sym, grp, q, r, old):
    """Same quarter one year earlier as a single quarter (for the earnings surprise): q_sales_prev, q_net_prev.
    Q1: the cumulative Q1 of last year. Otherwise cum(Q − 4 quarters) − cum(Q − 5 quarters), one extra request per
    company and period (kept from the previous run while the period is unchanged)."""
    if q[1] == 3:
        r['q_sales_prev'], r['q_net_prev'] = (r.get('sales_cumprev') if grp == 'XI_29' else None), r.get('net_cumprev')
        return
    per = f'{q[0]}/{q[1]:02d}'
    if old and old.get('period') == per and (old.get('q_net_prev') or '') != '':
        r['q_sales_prev'] = float(old['q_sales_prev']) if old.get('q_sales_prev') else None
        r['q_net_prev'] = float(old['q_net_prev'])
        return
    q5 = qback(*q, 5)
    tab = fetch(sym, grp, [q5, qback(*q5, 1), qback(*q5, 2), qback(*q5, 3)])
    if not tab:
        return
    g = lambda c: (tab.get(c) or [None])[0]  # noqa: E731
    s5, n5 = g('3C'), g('3Z')
    s4, n4 = r.get('sales_cumprev') if grp == 'XI_29' else None, r.get('net_cumprev')
    r['q_sales_prev'] = s4 - s5 if None not in (s4, s5) else None
    r['q_net_prev'] = n4 - n5 if None not in (n4, n5) else None


def one(sym, grp_hint, want, old=None):
    for grp in ([grp_hint] if grp_hint else []) + [x for x in ('XI_29', 'UFRS') if x != grp_hint]:
        q, tab = latest_for(sym, grp, want)
        if q:
            r = compute(sym, grp, q, tab)
            try:
                prev_quarter(sym, grp, q, r, old)
            except Exception as e:  # noqa: BLE001
                print(f'  {sym} previous-year quarter: {e}', file=sys.stderr)
            return r
        if tab is None:
            return None  # network trouble: keep the old row
    return {'symbol': sym, 'grp': '', 'period': '', 'fetched': dt.datetime.now(TZ).strftime('%Y-%m-%d %H:%M')}


def read_uni(name):
    p = D / name
    out = {}
    if not p.exists():
        return out
    for line in p.read_text(encoding='utf-8').splitlines():
        c = line.split('\t')
        if c and re.fullmatch(r'[A-Z0-9]{3,6}', c[0] or ''):
            out[c[0]] = c[1] if len(c) > 1 else ''
    return out


def read_old():
    if not OUT.exists():
        return {}
    lines = OUT.read_text(encoding='utf-8').splitlines()
    try:
        i = lines.index('```tsv')
    except ValueError:
        return {}
    head = lines[i + 1].split('\t')
    rows = {}
    for l in lines[i + 2:]:
        if l.startswith('```'):
            break
        c = l.split('\t')
        rows[c[0]] = dict(zip(head, c))
    return rows


def kap_filers():
    """symbol -> latest time a financial report (category FR) was published, from the hourly KAP list."""
    p = D / 'kap_api.txt'
    out = {}
    if not p.exists():
        return out
    lines = p.read_text(encoding='utf-8').splitlines()
    try:
        i = lines.index('```tsv')
    except ValueError:
        return out
    head = lines[i + 1].split('\t')
    for l in lines[i + 2:]:
        if l.startswith('```'):
            break
        r = dict(zip(head, l.split('\t')))
        if r.get('category') != 'FR':
            continue
        for code in re.split(r'[,\s]+', r.get('code') or ''):
            if code:
                out[code] = max(out.get(code, ''), r.get('time', ''))
    return out


def fmt(v):
    if v is None or v == '':
        return ''
    if isinstance(v, float):
        if abs(v) >= 1e4:
            return str(int(round(v)))
        return f'{v:.4f}'.rstrip('0').rstrip('.')
    return str(v)


def write(rows, mode):
    now = dt.datetime.now(TZ)
    lines = ['## metadata', 'source: KAP finansal raporları, İş Yatırım mali tablo servisi üzerinden (scripts/kapfin.py)',
             'units: TRY; akımlar son 12 ay (kümülatif dönem + önceki yıl sonu − önceki yılın aynı dönemi); büyüme = yılbaşından bu yana, önceki yılın aynı dönemine göre (nominal, raporlandığı gibi)',
             f'mode: {mode}', f'updated: {now:%Y-%m-%d %H:%M} Istanbul', '## data', '```tsv', '\t'.join(COLS)]
    for s in sorted(rows):
        lines.append('\t'.join(fmt(rows[s].get(c)) for c in COLS))
    lines.append('```')
    OUT.write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'full'
    pool = dict(read_uni('uni_bistx.txt'))
    pool.update(read_uni('uni_bist.txt'))
    old = read_old()
    want = expected_latest()
    want_s = f'{want[0]}/{want[1]:02d}'
    if mode == 'full':
        todo = sorted(pool)
    else:
        filers = kap_filers()
        todo = []
        for s in sorted(pool):
            o = old.get(s)
            if not o:
                todo.append(s)
            elif s in filers and filers[s] > (o.get('fetched') or ''):
                todo.append(s)
            elif o.get('grp') and (o.get('period') or '') < want_s and mode == 'update' and (o.get('fetched') or '')[:10] < dt.date.today().isoformat():
                todo.append(s)  # still on an older quarter: look again once a day
        if len(sys.argv) > 2:
            todo = [x for x in sys.argv[2].split(',') if x]
    print(f'kapfin {mode}: {len(todo)} of {len(pool)} stocks, expected latest quarter {want_s}')
    rows = {s: o for s, o in old.items() if s in pool}
    t0, done, fail = time.time(), 0, 0
    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(one, s, (old.get(s) or {}).get('grp') or None, want, old.get(s)): s for s in todo}
        for f in cf.as_completed(futs):
            s = futs[f]
            try:
                r = f.result()
            except Exception as e:  # noqa: BLE001
                print(f'  {s}: {e}', file=sys.stderr)
                r = None
            if r is None:
                fail += 1
                continue
            rows[s] = {k: (fmt(v) if not isinstance(v, str) else v) for k, v in r.items()}
            done += 1
    if mode == 'full' and done < len(todo) * 0.5:
        print(f'only {done}/{len(todo)} fetched, file kept', file=sys.stderr)
        sys.exit(1)
    if todo:
        write(rows, mode)
    per = {}
    for r in rows.values():
        per[r.get('period') or '-'] = per.get(r.get('period') or '-', 0) + 1
    print(f'kapfin: {done} fetched, {fail} failed, {time.time() - t0:.0f}s; periods: ' + ', '.join(f'{k}={v}' for k, v in sorted(per.items(), reverse=True)[:6]))


if __name__ == '__main__':
    main()
