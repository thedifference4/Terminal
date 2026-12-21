#!/usr/bin/env python3
"""Data for A · ANALYSIS › EQ (equity analysis and DCF): data/dcf/.

Runs on GitHub Actions (dcf.yml). No model involved.
  bist/<SYM>.json   BIST financial statements as filed on KAP, from İş Yatırım's MaliTablo service (the source
                    scripts/kapfin.py already uses): the latest quarter, the same quarter a year earlier and up to
                    seven year-ends, every item code. Two requests per stock (four periods each).
  us/<SYM>.json     US statements from Yahoo Finance's fundamentals timeseries (annual + trailing twelve months), or from
                    SEC XBRL "frames" when the SEC_USER_AGENT secret holds a "Name email" the SEC accepts.
  items.json        item code -> Turkish / English name for each İş Yatırım layout (XI_29 industrial, UFRS financial).
  list.json         the stock universe with name, sector, industry, price, market cap, shares, beta, 52-week range.
  market.json       market inputs: TR and US 10Y yields, Türkiye CDS, USD/TRY spot and the CBRT survey's inflation,
                    growth, policy-rate and FX expectations, all read from files the terminal already keeps.
Modes:
  full     every stock (weekly)
  update   BIST stocks whose latest filed quarter (data/fin_bist.txt, kept current hourly by kapfin.py) is newer than
           the stored one, plus missing files; US and the list/market files every time (daily)
  market   list.json and market.json only
  us       US statements only (Yahoo Finance fundamentals timeseries; SEC frames when the SEC_USER_AGENT secret is set)
"""
import datetime as dt
import gzip
import json
import math
import os
import pathlib
import re
import sys
import time

import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'data'
OUT = D / 'dcf'
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(TZ)
MT = 'https://www.isyatirim.com.tr/_Layouts/15/IsYatirim.Website/Common/Data.aspx/MaliTablo'
H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
     'Referer': 'https://www.isyatirim.com.tr/tr-tr/analiz/hisse/Sayfalar/sirket-karti.aspx', 'X-Requested-With': 'XMLHttpRequest'}
# The SEC asks automated clients to identify themselves as "Name email"; set the SEC_USER_AGENT secret to override.
SEC_UA = {'User-Agent': os.environ.get('SEC_USER_AGENT') or 'thedifference4-terminal terminal-dcf@users.noreply.github.com',
          'Accept-Encoding': 'gzip, deflate', 'Host': None}


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def tsv(name):
    """Rows of a data/*.txt file in the terminal's metadata + ```tsv layout."""
    p = D / name
    if not p.exists():
        return []
    lines = p.read_text(encoding='utf-8').splitlines()
    try:
        i = next(k for k, l in enumerate(lines) if l.startswith('```tsv'))
    except StopIteration:
        i = next((k for k, l in enumerate(lines) if '\t' in l), None)
        if i is None:
            return []
        i -= 1
    head = lines[i + 1].split('\t')
    out = []
    for l in lines[i + 2:]:
        if l.startswith('```') or not l.strip():
            break
        out.append(dict(zip(head, l.split('\t'))))
    return out


def fnum(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    s = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    if path.exists() and path.read_text(encoding='utf-8') == s:
        return False
    path.write_text(s, encoding='utf-8')
    return True


USALL_MAX = int(os.environ.get('USALL_MAX', '100000'))   # optional cap on 'other US' companies in the DCF/VCR universe (default: all)


def universe():
    """[(sym, name, market)] for BIST (uni_bist + uni_bistx) and US (uni_ndx + uni_usx + every other US common stock / ADR
    with a market cap of $50 mn or more in uni_usall, scripts/usall.py)."""
    out, seen = [], set()
    for f, mkt in (('uni_bist.txt', 'BIST'), ('uni_bistx.txt', 'BIST'), ('uni_ndx.txt', 'US'), ('uni_usx.txt', 'US'), ('uni_usall.txt', 'US')):
        extra = 0
        for r in tsv(f):
            s = (r.get('symbol') or '').strip()
            if s and (s, mkt) not in seen:
                if f == 'uni_usall.txt':           # other US: only the largest USALL_MAX (list is in market-cap order)
                    if extra >= USALL_MAX:
                        break
                    extra += 1
                seen.add((s, mkt))
                out.append((s, r.get('name') or s, mkt, f))
    return out


# ------------------------------------------------------------------ BIST statements (İş Yatırım MaliTablo)
def qback(y, m, n):
    k = y * 4 + m // 3 - 1 - n
    return k // 4, (k % 4 + 1) * 3


def mt_fetch(sym, grp, per):
    p = {'companyCode': sym, 'exchange': 'TRY', 'financialGroup': grp}
    for i, (y, m) in enumerate(per, 1):
        p[f'year{i}'], p[f'period{i}'] = y, m
    for a in range(3):
        try:
            r = requests.get(MT, params=p, headers=dict(H, Referer=H['Referer'] + '?hisse=' + sym), timeout=30)
            if r.status_code == 200:
                return (r.json() or {}).get('value') or []
            log(f'  {sym} {grp} HTTP {r.status_code}')
        except Exception as e:  # noqa: BLE001
            log(f'  {sym} {grp}: {e}')
        time.sleep(2 * (a + 1))
    return None


def bist_one(sym, grp, q, names):
    y, m = q
    if m == 12:
        p1 = [q, (y - 1, 12), (y - 2, 12), (y - 3, 12)]
        p2 = [(y - 4, 12), (y - 5, 12), (y - 6, 12), (y - 7, 12)]
    else:
        p1 = [q, (y - 1, m), (y - 1, 12), (y - 2, 12)]
        p2 = [(y - 3, 12), (y - 4, 12), (y - 5, 12), (y - 6, 12)]
    items, per = {}, []
    for block in (p1, p2):
        v = mt_fetch(sym, grp, block)
        if v is None:
            if block is p1:
                return None
            break
        time.sleep(0.25)
        k0 = len(per)
        per += [f'{a}/{b:02d}' for a, b in block]
        for it in v:
            c = it.get('itemCode')
            if not c:
                continue
            names.setdefault(grp, {}).setdefault(c, [it.get('itemDescTr') or '', it.get('itemDescEng') or ''])
            row = items.setdefault(c, [None] * k0)
            row += [fnum(it.get(f'value{i}')) for i in range(1, 5)]
    for c in items:
        items[c] += [None] * (len(per) - len(items[c]))
    # drop year-ends that are entirely empty (company not listed / not reporting yet)
    keep = [i for i in range(len(per)) if any(items[c][i] not in (None, 0) for c in items)]
    per = [per[i] for i in keep]
    items = {c: [v[i] for i in keep] for c, v in items.items() if any(v[i] not in (None, 0) for i in keep)}
    return {'sym': sym, 'grp': grp, 'q': f'{q[0]}/{q[1]:02d}', 'periods': per, 'items': items, 'fetched': NOW.strftime('%Y-%m-%d %H:%M')}


def bist(mode, only=None):
    fin = {r['symbol']: r for r in tsv('fin_bist.txt')}
    names_p = OUT / 'items.json'
    names = json.loads(names_p.read_text(encoding='utf-8')) if names_p.exists() else {}
    syms = [s for s, _, mkt, _ in universe() if mkt == 'BIST']
    if only:
        syms = [s for s in syms if s in only]
    n = changed = 0
    t0 = time.time()
    for s in syms:
        f = fin.get(s)
        if not f or not f.get('period') or not f.get('grp'):
            continue
        y, m = (int(x) for x in f['period'].split('/'))
        path = OUT / 'bist' / f'{s}.json'
        if mode == 'update' and path.exists():
            try:
                if json.loads(path.read_text(encoding='utf-8')).get('q') == f['period']:
                    continue
            except ValueError:
                pass
        r = bist_one(s, f['grp'], (y, m), names)
        n += 1
        if r and r['items']:
            changed += write_json(path, r)
        if time.time() - t0 > 35 * 60:
            log('  time budget reached; the rest waits for the next run')
            break
    write_json(names_p, names)
    log(f'BIST: fetched {n}, changed {changed}')


# ------------------------------------------------------------------ US statements (SEC XBRL frames)
US_FLOW = {
    'rev': ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax'],
    'cogs': ['CostOfRevenue', 'CostOfGoodsAndServicesSold'], 'gross': ['GrossProfit'], 'ebit': ['OperatingIncomeLoss'],
    'da': ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'Depreciation'],
    'tax': ['IncomeTaxExpenseBenefit'], 'pbt': ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest'],
    'net': ['NetIncomeLoss'], 'int': ['InterestExpense', 'InterestExpenseNonoperating'], 'cfo': ['NetCashProvidedByUsedInOperatingActivities'],
    'capex': ['PaymentsToAcquirePropertyPlantAndEquipment'], 'sbc': ['ShareBasedCompensation'], 'div': ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'],
    'rnd': ['ResearchAndDevelopmentExpense'],
}
US_INST = {
    'cash': ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
    'sti': ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
    'ltd': ['LongTermDebtNoncurrent', 'LongTermDebt'], 'std': ['LongTermDebtCurrent', 'DebtCurrent', 'ShortTermBorrowings'],
    'lease': ['OperatingLeaseLiabilityNoncurrent'], 'equity': ['StockholdersEquity'], 'mi': ['MinorityInterest'],
    'ar': ['AccountsReceivableNetCurrent'], 'inv': ['InventoryNet'], 'ap': ['AccountsPayableCurrent'],
    'ca': ['AssetsCurrent'], 'cl': ['LiabilitiesCurrent'], 'assets': ['Assets'],
    'shares': ['CommonStockSharesOutstanding'],
}


def sec_get(url):
    for a in range(3):
        try:
            hdr = {k: v for k, v in SEC_UA.items() if v}
            hdr['Host'] = url.split('/')[2]
            r = requests.get(url, headers=hdr, timeout=60)
            if r.status_code == 200:
                return r.json()
            if r.status_code == 404:
                return None
            log(f'  SEC {r.status_code} {url}')
        except Exception as e:  # noqa: BLE001
            log(f'  SEC {url}: {e}')
        time.sleep(2 * (a + 1))
    return None


def us(syms):
    tick = sec_get('https://www.sec.gov/files/company_tickers.json') or {}
    cik2sym = {}
    want = {s.upper().replace('.', '-') for s in syms}
    for v in tick.values():
        t = str(v.get('ticker', '')).upper()
        if t in want:
            cik2sym[int(v['cik_str'])] = t
    if not cik2sym:
        log('US: no CIK map (SEC unreachable?)')
        return
    y1 = NOW.year - 1 if NOW.month >= 4 else NOW.year - 2
    years = list(range(y1 - 5, y1 + 1))
    data = {}  # sym -> key -> {year: value}

    def take(kind, key, cands, unit):
        for y in years:
            have = set()
            for c in cands:
                per = f'CY{y}' if kind == 'flow' else f'CY{y}Q4I'
                j = sec_get(f'https://data.sec.gov/api/xbrl/frames/us-gaap/{c}/{unit}/{per}.json')
                time.sleep(0.12)
                for row in (j or {}).get('data', []):
                    s = cik2sym.get(int(row.get('cik', 0)))
                    if s and s not in have:
                        data.setdefault(s, {}).setdefault(key, {})[y] = row.get('val')
                        have.add(s)
    for k, c in US_FLOW.items():
        take('flow', k, c, 'USD')
    for k, c in US_INST.items():
        take('inst', k, c, 'shares' if k == 'shares' else 'USD')
    n = 0
    for s, d in data.items():
        if 'rev' not in d and 'net' not in d:
            continue
        obj = {'sym': s, 'grp': 'US', 'periods': [str(y) for y in years], 'items': {k: [d[k].get(y) for y in years] for k in d},
               'fetched': NOW.strftime('%Y-%m-%d %H:%M')}
        n += write_json(OUT / 'us' / f'{s}.json', obj)
    log(f'US: {len(data)} companies, {n} files changed, years {years[0]}–{years[-1]}')


# ------------------------------------------------------------------ US statements (Yahoo Finance fundamentals timeseries)
YF_FLOW = {'rev': 'TotalRevenue', 'cogs': 'CostOfRevenue', 'gross': 'GrossProfit', 'ebit': 'OperatingIncome', 'da': 'ReconciledDepreciation',
           'tax': 'TaxProvision', 'pbt': 'PretaxIncome', 'net': 'NetIncomeCommonStockholders', 'int': 'InterestExpense', 'cfo': 'OperatingCashFlow',
           'capex': 'CapitalExpenditure', 'div': 'CashDividendsPaid', 'rnd': 'ResearchAndDevelopment', 'sbc': 'StockBasedCompensation'}
YF_BAL = {'cash': 'CashAndCashEquivalents', 'sti': 'OtherShortTermInvestments', 'std': 'CurrentDebt', 'ltd': 'LongTermDebt', 'lease': 'LongTermCapitalLeaseObligation',
          'equity': 'StockholdersEquity', 'mi': 'MinorityInterest', 'ar': 'AccountsReceivable', 'inv': 'Inventory', 'ap': 'AccountsPayable', 'ca': 'CurrentAssets',
          'cl': 'CurrentLiabilities', 'assets': 'TotalAssets', 'shares': 'OrdinarySharesNumber', 'ppe': 'NetPPE', 'intang': 'GoodwillAndOtherIntangibleAssets'}


_YF = None
_YF_EMPTY = [0]


def _yf_get(url):
    """GET through yfinance's session (cookie + crumb, which Yahoo now needs) when yfinance is installed, else plain requests."""
    global _YF
    if _YF is None:
        try:
            from yfinance.data import YfData
            _YF = YfData()
        except Exception as e:  # noqa: BLE001
            log(f'  yfinance session unavailable ({e}); plain requests')
            _YF = False
    if _YF:
        return _YF.get(url, timeout=30)
    return requests.get(url, headers={'User-Agent': H['User-Agent']}, timeout=30)


def yf_one(sym):
    """Annual, trailing and quarterly statement lines for one US stock; types are sent in chunks (one long URL can come
    back empty), the results merged."""
    types = [f'annual{t}' for t in list(YF_FLOW.values()) + list(YF_BAL.values())] + [f'trailing{t}' for t in YF_FLOW.values()] + [f'quarterly{t}' for t in YF_BAL.values()] \
        + [f'quarterly{t}' for t in YF_FLOW.values()] + ['annualOperatingRevenue', 'trailingOperatingRevenue', 'quarterlyOperatingRevenue']
    base = (f'https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/{sym}?symbol={sym}'
            f'&period1={int(dt.datetime(NOW.year - 7, 1, 1).timestamp())}&period2={int(NOW.timestamp())}&type=')
    out, failed = [], 0
    for k in range(0, len(types), 20):
        url = base + ','.join(types[k:k + 20])
        for a in range(3):
            try:
                r = _yf_get(url)
                if r.status_code == 200:
                    res = r.json().get('timeseries', {}).get('result') or []
                    if not res and _YF_EMPTY[0] < 3:
                        _YF_EMPTY[0] += 1
                        log(f'  yahoo fundamentals {sym}: empty answer: {r.text[:200]}')
                    out += res
                    break
                log(f'  yahoo fundamentals {sym}: HTTP {r.status_code}')
            except Exception as e:  # noqa: BLE001
                log(f'  yahoo fundamentals {sym}: {e}')
            time.sleep(2 * (a + 1))
        else:
            failed += 1
    return out if out or not failed else None


US_BUDGET = float(os.environ.get('US_BUDGET_MIN', '40')) * 60  # seconds per run for Yahoo statements


def us_yahoo(syms):
    """Statements per stock from Yahoo; with ~4,500 US stocks one run cannot do them all, so stocks without a file come
    first, then the oldest files, and the run stops after US_BUDGET (the rest continues on the next run)."""
    def age(s):
        p = OUT / 'us' / f'{s}.json'
        return p.stat().st_mtime if p.exists() else 0
    syms = sorted(syms, key=age)
    nd_p = OUT / 'us_nodata.json'
    try:
        nodata = json.loads(nd_p.read_text())
    except Exception:  # noqa: BLE001
        nodata = {}
    n = ok = 0
    t0 = time.time()
    for s in syms:
        if time.time() - t0 > US_BUDGET:
            log(f'US (Yahoo): time budget reached after {n} stocks; the rest next run')
            break
        res = yf_one(s.replace('.', '-'))
        n += 1
        time.sleep(0.3)
        if not res:
            if res is not None:
                nodata[s] = NOW.strftime('%Y-%m-%d')
            continue
        ser = {}
        for blk in res:
            t = (blk.get('meta') or {}).get('type', [None])[0]
            pts = [x for x in (blk.get(t) or []) if x and x.get('reportedValue')]
            if t:
                ser[t] = {x['asOfDate']: x['reportedValue'].get('raw') for x in pts}
        # revenue: Yahoo stopped filling TotalRevenue (Dec 2026); fall back to OperatingRevenue, then gross profit + cost of revenue
        for sc in ('annual', 'trailing', 'quarterly'):
            if not ser.get(sc + 'TotalRevenue'):
                alt = dict(ser.get(sc + 'OperatingRevenue') or {})
                g, c = ser.get(sc + 'GrossProfit') or {}, ser.get(sc + 'CostOfRevenue') or {}
                for d in set(g) & set(c):
                    if d not in alt and g[d] is not None and c[d] is not None:
                        alt[d] = g[d] + c[d]
                if alt:
                    ser[sc + 'TotalRevenue'] = alt
        ann = sorted({d for k, v in ser.items() if k.startswith('annual') for d in v})
        if not ann or not ser.get('annualTotalRevenue'):
            if _YF_EMPTY[0] < 3:
                _YF_EMPTY[0] += 1
                log(f'  {s}: no annual revenue from Yahoo; filled {sorted(k for k, v in ser.items() if v)[:12]}')
        if not ann:
            nodata[s] = NOW.strftime('%Y-%m-%d')
            continue
        items = {}
        for k, t in list(YF_FLOW.items()) + list(YF_BAL.items()):
            items[k] = [ser.get('annual' + t, {}).get(d) for d in ann]
        periods = [d[:7] for d in ann]
        # LTM: trailing twelve months for flows (or the sum of the last four quarters when Yahoo leaves trailing empty),
        # latest quarter for the balance sheet
        tr = {k: ser.get('trailing' + t, {}) for k, t in YF_FLOW.items()}
        qd = sorted({d for k, t in YF_BAL.items() for d in ser.get('quarterly' + t, {})})
        lt = max((d for v in tr.values() for d in v), default=None)
        if not lt:
            qf = sorted({d for t in YF_FLOW.values() for d in ser.get('quarterly' + t, {})})
            if len(qf) >= 4:
                last4 = qf[-4:]
                tr = {}
                for k, t in YF_FLOW.items():
                    q = ser.get('quarterly' + t, {})
                    vals = [q.get(d) for d in last4]
                    tr[k] = {last4[-1]: sum(vals)} if all(v is not None for v in vals) else {}
                lt = last4[-1]
        if lt and lt > ann[-1] and qd:
            q = qd[-1]
            for k in YF_FLOW:
                items[k].append(tr[k].get(lt))
            for k, t in YF_BAL.items():
                items[k].append(ser.get('quarterly' + t, {}).get(q))
            periods.append('LTM ' + lt[:7])
        obj = {'sym': s, 'grp': 'US', 'src': 'Yahoo Finance', 'periods': periods, 'items': {k: v for k, v in items.items() if any(x is not None for x in v)},
               'fetched': NOW.strftime('%Y-%m-%d %H:%M')}
        if obj['items'].get('rev'):
            ok += write_json(OUT / 'us' / f'{s}.json', obj) or 1
            nodata.pop(s, None)
        else:
            nodata[s] = NOW.strftime('%Y-%m-%d')
    log(f'US (Yahoo): {n} requested, {ok} with statements')
    nd_p.write_text(json.dumps(dict(sorted(nodata.items())), separators=(',', ':')))


# ------------------------------------------------------------------ list, beta, market inputs
TV_H = {'User-Agent': H['User-Agent'], 'Content-Type': 'application/json'}
TV_COLS = {'name': ['description'], 'sector': ['sector'], 'industry': ['industry'], 'close': ['close'], 'mcap': ['market_cap_basic'],
           'shares': ['total_shares_outstanding_fundamental', 'total_shares_outstanding'], 'hi52': ['price_52_week_high', 'High.All'],
           'lo52': ['price_52_week_low', 'Low.All'], 'beta': ['beta_1_year'], 'emp': ['number_of_employees'], 'dy': ['dividends_yield_current', 'dividend_yield_recent'],
           'curr': ['currency'], 'ev': ['enterprise_value_fq', 'enterprise_value_current'], 'perf_y': ['Perf.Y']}


def tv_scan(market, tickers, cols):
    return requests.post(f'https://scanner.tradingview.com/{market}/scan', headers=TV_H, timeout=60,
                         data=json.dumps({'symbols': {'tickers': tickers, 'query': {'types': []}}, 'columns': cols}))


def tv_meta(market, prefixes, syms):
    if not syms:
        return {}
    probe = prefixes[0] + syms[0]
    ok = {}
    for k, cands in TV_COLS.items():
        for c in cands:
            try:
                r = tv_scan(market, [probe], [c])
                if r.status_code == 200 and r.json().get('data') is not None:
                    ok[k] = c
                    break
            except Exception:  # noqa: BLE001
                pass
            time.sleep(0.2)
    keys = list(ok)
    out = {}
    for i in range(0, len(syms), 300):
        chunk = syms[i:i + 300]
        tick = [p + s for s in chunk for p in prefixes]
        try:
            r = tv_scan(market, tick, [ok[k] for k in keys])
            for row in r.json().get('data') or []:
                s = row['s'].split(':', 1)[1]
                if s in out:
                    continue
                out[s] = {k: v for k, v in zip(keys, row['d']) if v is not None}
        except Exception as e:  # noqa: BLE001
            log(f'  TV {market}: {e}')
        time.sleep(1)
    log(f'TV {market}: {len(out)} rows, fields {keys}')
    return out


def yahoo_daily(sym):
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=2y&interval=1d'
    try:
        r = requests.get(url, headers={'User-Agent': H['User-Agent']}, timeout=30)
        j = r.json()['chart']['result'][0]
        ts = j['timestamp']
        cl = j['indicators']['adjclose'][0]['adjclose'] if j['indicators'].get('adjclose') else j['indicators']['quote'][0]['close']
        return {dt.datetime.fromtimestamp(t, TZ).strftime('%Y-%m-%d'): c for t, c in zip(ts, cl) if c}
    except Exception as e:  # noqa: BLE001
        log(f'  yahoo {sym}: {e}')
        return {}


def weekly(px):
    """Friday-close (last trading day of each ISO week) series from a {date: close} map."""
    wk = {}
    for d in sorted(px):
        y, w, _ = dt.date.fromisoformat(d).isocalendar()
        wk[(y, w)] = (d, px[d])
    return {d: c for d, c in wk.values()}


def beta_of(stock, index):
    s, m = weekly(stock), weekly(index)
    ds = sorted(set(s) & set(m))
    if len(ds) < 52:
        return None, None
    rs = [math.log(s[ds[i]] / s[ds[i - 1]]) for i in range(1, len(ds))]
    rm = [math.log(m[ds[i]] / m[ds[i - 1]]) for i in range(1, len(ds))]
    n = len(rs)
    ms, mm = sum(rs) / n, sum(rm) / n
    cov = sum((a - ms) * (b - mm) for a, b in zip(rs, rm)) / (n - 1)
    var = sum((b - mm) ** 2 for b in rm) / (n - 1)
    vs = sum((a - ms) ** 2 for a in rs) / (n - 1)
    if not var:
        return None, None
    b = cov / var
    r2 = cov * cov / (var * vs) if vs else None
    return round(b, 3), round(r2, 3) if r2 is not None else None


def px_file(sym):
    p = D / 'px' / f'{sym}.tsv'
    if not p.exists():
        return {}
    out = {}
    for l in p.read_text(encoding='utf-8').splitlines()[1:]:
        c = l.split('\t')
        if len(c) >= 5 and fnum(c[4]):
            out[c[0]] = float(c[4])
    return out


def market_inputs():
    m = {'asof': NOW.strftime('%Y-%m-%d %H:%M')}
    for r in tsv('wgb.txt'):
        if r.get('tenor') == '10Y' and r.get('country') in ('Turkey', 'United States'):
            m['tr10' if r['country'] == 'Turkey' else 'us10'] = fnum(r.get('yield'))
            m[('tr10' if r['country'] == 'Turkey' else 'us10') + '_date'] = r.get('date')
        if r.get('tenor') == '2Y' and r.get('country') == 'Turkey':
            m['tr2'] = fnum(r.get('yield'))
    for r in tsv('cds.txt'):
        if r.get('country') == 'Turkey':
            m['cds_tr'] = fnum(r.get('cds5y'))
            m['cds_date'] = r.get('date')
            m['rating_tr'] = r.get('sp')
    txt = (D / 'fx_fwd.txt').read_text(encoding='utf-8') if (D / 'fx_fwd.txt').exists() else ''
    mm = re.search(r'spot_usdtry:\s*([0-9.]+)', txt)
    m['usdtry'] = float(mm.group(1)) if mm else None
    # CBRT Survey of Market Participants (makro/data45/bie_pkauo.json)
    p = ROOT / 'makro' / 'data45' / 'bie_pkauo.json'
    if p.exists():
        d = json.loads(p.read_text(encoding='utf-8'))
        last = lambda code: next((v[i] for c, v in zip(d['c'], d['v']) if c == code for i in range(len(v) - 1, -1, -1) if v[i] is not None), None)  # noqa: E731
        m['survey'] = {'date': d['d'][-1], 'cpi_ye': last('TP.PKAUO.S01.D.U'), 'cpi_12m': last('TP.PKAUO.S01.E.U'), 'cpi_ny': last('TP.PKAUO.S01.I.U'),
                       'cpi_24m': last('TP.PKAUO.S01.F.U'), 'cpi_5y': last('TP.PKAUO.S01.G.U'), 'gdp_cy': last('TP.PKAUO.S07.A.U'),
                       'gdp_ny': last('TP.PKAUO.S07.B.U'), 'usd_12m': last('TP.PKAUO.S05.C.U'), 'usd_ye': last('TP.PKAUO.S05.B.U'),
                       'policy_12m': last('TP.PKAUO.S04.D.U'), 'policy_24m': last('TP.PKAUO.S04.E.U')}
    # TÜİK CPI, annual December change by year (to restate reported TRY growth in real terms)
    p = ROOT / 'makro' / 'tuik' / 'd' / 'DF_TUFE_SDMX_TT10.json.gz'
    if p.exists():
        d = json.loads(gzip.decompress(p.read_bytes()))
        ann = dict(zip(d['d'], d['v'][d['n'].index('Annual rate of change (%)')]))
        m['cpi_dec'] = {k[:4]: v for k, v in ann.items() if k[5:7] == '12' and v is not None}
        lastk = max(k for k, v in ann.items() if v is not None)
        m['cpi_last'] = {'date': lastk, 'yoy': ann[lastk]}
    # defaults the page starts from (all editable there)
    m['erp_mature'] = 4.23        # Damodaran implied ERP over US T-bond, start of 2026
    m['erp_src'] = 'Damodaran, implied ERP for the S&P 500 at the start of 2026'
    m['crp_mult'] = 1.5           # equity / government-bond volatility ratio used to scale the CDS spread
    # Damodaran's current country-risk workbook (scripts/academic.py → data/acad/ref.json) replaces the defaults when present
    p = ROOT / 'data' / 'acad' / 'ref.json'
    if p.exists():
        try:
            ref = json.loads(p.read_text(encoding='utf-8'))
            if ref.get('mature_erp'):
                m['erp_mature'] = round(ref['mature_erp'] * 100, 2)
                m['erp_src'] = 'Damodaran mature-market ERP (' + (ref.get('ctry_title') or 'country risk premiums').split('(')[-1].rstrip(')') + ')'
            if ref.get('mult'):
                m['crp_mult'] = round(ref['mult'], 3)
            tr = (ref.get('country') or {}).get('Turkey')
            if tr:
                m['dam_tr'] = {k: tr.get(k) for k in ('rating', 'spread', 'crp', 'erp', 'cds', 'crp_cds')}
        except Exception as e:  # noqa: BLE001
            log(f'ref.json: {e}')
    m['us_infl_lr'] = 2.3         # long-run US inflation (10Y breakeven area)
    m['tax_tr'] = 25.0
    m['tax_us'] = 23.0            # 21% federal + typical state
    return m


def lists():
    uni = universe()
    bist = [s for s, _, mkt, _ in uni if mkt == 'BIST']
    usl = [s for s, _, mkt, _ in uni if mkt == 'US']
    tvb = tv_meta('turkey', ['BIST:'], bist)
    tvu = tv_meta('america', ['NASDAQ:', 'NYSE:', 'AMEX:', 'NYSE ARCA:'], [s.replace('-', '.') for s in usl])
    fa = {r['symbol']: r for r in tsv('fa_bist.txt') + tsv('fa_ndx.txt')}
    fin = {r['symbol']: r for r in tsv('fin_bist.txt')}
    xu = yahoo_daily('XU100.IS')
    spx = yahoo_daily('^GSPC')
    log(f'index history: XU100 {len(xu)}, SPX {len(spx)}')
    rows = []
    for s, name, mkt, src in uni:
        tv = (tvb if mkt == 'BIST' else tvu).get(s if mkt == 'BIST' else s.replace('-', '.'), {})
        f = fa.get(s, {})
        b, r2 = beta_of(px_file(s), xu if mkt == 'BIST' else spx) if (D / 'px' / f'{s}.tsv').exists() else (None, None)
        row = {'s': s, 'n': tv.get('name') or f.get('name') or name, 'm': mkt, 'u': {'uni_bist.txt': 'BIST100', 'uni_bistx.txt': 'BISTX', 'uni_ndx.txt': 'NDX', 'uni_usx.txt': 'USX', 'uni_usall.txt': 'USALL'}[src],
               'sec': tv.get('sector') or f.get('sector'), 'ind': tv.get('industry'), 'px': tv.get('close'), 'mc': tv.get('mcap') or fnum(f.get('mcap')),
               'sh': tv.get('shares'), 'hi': tv.get('hi52'), 'lo': tv.get('lo52'), 'bt': b, 'r2': r2, 'btv': tv.get('beta'), 'emp': tv.get('emp'),
               'dy': tv.get('dy'), 'pe': fnum(f.get('pe')), 'pb': fnum(f.get('pb')), 'eve': fnum(f.get('ev_ebitda')), 'grp': (fin.get(s) or {}).get('grp') if mkt == 'BIST' else 'US',
               'fq': (fin.get(s) or {}).get('period'), 'py': tv.get('perf_y'), 'cur': tv.get('curr') or ('TRY' if mkt == 'BIST' else 'USD'),
               'f': 1 if (OUT / ('bist' if mkt == 'BIST' else 'us') / f'{s}.json').exists() else 0}
        rows.append({k: (round(v, 6) if isinstance(v, float) else v) for k, v in row.items() if v is not None})
    write_json(OUT / 'list.json', {'asof': NOW.strftime('%Y-%m-%d %H:%M'), 'rows': rows})
    write_json(OUT / 'market.json', market_inputs())
    log(f'list.json: {len(rows)} stocks')


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else 'update'
    only = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None
    OUT.mkdir(parents=True, exist_ok=True)
    if mode in ('full', 'update'):
        bist(mode, only)
        usyms = [s for s, _, mkt, _ in universe() if mkt == 'US']
        if os.environ.get('SEC_USER_AGENT') and (mode == 'full' or not (OUT / 'us').exists() or NOW.weekday() == 5):
            us(usyms)  # SEC frames: every company in a few dozen requests
        elif not os.environ.get('SEC_USER_AGENT'):
            # Yahoo: missing files every run (time budget), all files on full runs and Saturdays
            have = {p.stem for p in (OUT / 'us').glob('*.json')} if (OUT / 'us').exists() else set()
            todo = usyms if (mode == 'full' or NOW.weekday() == 5) else [s for s in usyms if s not in have]
            if todo:
                us_yahoo(todo)
    elif mode == 'usnew':
        # sync with the live US screen (uni_usall, refreshed just before by usall.py --uni): statements only for companies
        # without a file; ones Yahoo had nothing for are retried after 7 days
        have = {p.stem for p in (OUT / 'us').glob('*.json')} if (OUT / 'us').exists() else set()
        try:
            nodata = json.loads((OUT / 'us_nodata.json').read_text())
        except Exception:  # noqa: BLE001
            nodata = {}
        cut = (NOW - dt.timedelta(days=7)).strftime('%Y-%m-%d')
        todo = [s for s, _, mkt, _ in universe() if mkt == 'US' and s not in have and nodata.get(s, '0') < cut]
        log(f'usnew: {len(todo)} US companies without statements')
        if todo:
            us_yahoo(todo)
    elif mode == 'us':
        us_yahoo([s for s, _, mkt, _ in universe() if mkt == 'US' and (not only or s in only)])
    lists()


if __name__ == '__main__':
    main()
