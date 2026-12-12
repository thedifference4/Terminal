#!/usr/bin/env python3
"""Fundamental scores for the H · ISI HARİTASI › TEMEL tab.

One request per market to TradingView's public scanner (scanner.tradingview.com/{turkey|america}/scan):
  BIST pool   = BIST 100 (uni_bist.txt) + BIST Tüm-100 / XTUMY (uni_bistx.txt), ~575 stocks
  Nasdaq pool = Nasdaq-100 (uni_ndx.txt)
Metrics are ranked as percentiles inside the pool, half against the whole pool and half against the stock's own
sector (when the sector has ≥ 8 members), so a bank is compared with banks as well as with the market. Four pillars:
  Değerleme   P/E, P/B, EV/EBITDA, P/S (lower is better), dividend yield (higher)
  Karlılık    ROE, ROA, net margin, operating margin
  Büyüme      revenue growth y/y, EPS growth y/y
  Sağlamlık   debt/equity (lower), current ratio, free-cash-flow margin
fscore 0–100 = 30 % value + 30 % profitability + 20 % growth + 20 % health (pillars without data drop out and the
weights are re-normalised; at least two pillars are needed). The page turns it into −1…+1 and averages it 50/50 with
the technical rating of data/heat_*.txt. Negative P/E or EV/EBITDA (losses) rank at the bottom of their metric.
BIST: the financial-statement ratios are recomputed from the KAP filings in data/fin_bist.txt (scripts/kapfin.py:
trailing-12-month flows and the latest balance sheet) with TradingView's market cap; TradingView stays as the fallback
for stocks or items without a KAP row, and for dividend yield, Piotroski and Altman. Column fsrc: K = KAP, T = TradingView.
Writes data/fa_bist.txt and data/fa_ndx.txt (tsv). Runs daily on GitHub Actions (fundamentals.yml).
"""
import datetime as dt
import json
import math
import pathlib
import re
import sys
import time

import requests

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
H = {'User-Agent': UA, 'Content-Type': 'application/json', 'Origin': 'https://www.tradingview.com', 'Referer': 'https://www.tradingview.com/'}

# metric -> (candidate TradingView fields, direction: +1 higher is better, -1 lower is better, pillar)
METRICS = {
    'pe': (['price_earnings_ttm'], -1, 'val'),
    'pb': (['price_book_fq', 'price_book_ratio'], -1, 'val'),
    'ev_ebitda': (['enterprise_value_ebitda_ttm'], -1, 'val'),
    'ps': (['price_sales_current', 'price_revenue_ttm'], -1, 'val'),
    'dy': (['dividends_yield_current', 'dividend_yield_recent', 'dividends_yield'], 1, 'val'),
    'roe': (['return_on_equity', 'return_on_equity_fq'], 1, 'prof'),
    'roa': (['return_on_assets', 'return_on_assets_fq'], 1, 'prof'),
    'net_margin': (['net_margin', 'net_margin_ttm'], 1, 'prof'),
    'op_margin': (['operating_margin', 'operating_margin_ttm'], 1, 'prof'),
    'rev_g': (['total_revenue_yoy_growth_ttm', 'total_revenue_yoy_growth_fq'], 1, 'growth'),
    'eps_g': (['earnings_per_share_diluted_yoy_growth_ttm', 'net_income_yoy_growth_ttm', 'earnings_per_share_diluted_yoy_growth_fq'], 1, 'growth'),
    'de': (['debt_to_equity', 'debt_to_equity_fq'], -1, 'health'),
    'cr': (['current_ratio', 'current_ratio_fq'], 1, 'health'),
    'fcf_m': (['free_cash_flow_margin_ttm', 'free_cash_flow_margin_fy'], 1, 'health'),
    'p_fcf': (['price_free_cash_flow_ttm'], -1, 'val'),
    'roic': (['return_on_invested_capital', 'return_on_invested_capital_fq'], 1, 'prof'),
    'gross_margin': (['gross_margin', 'gross_margin_ttm'], 1, 'prof'),
    'piotroski': (['piotroski_f_score_ttm', 'piotroski_f_score_fy'], 1, 'health'),
    'altman': (['altman_z_score_ttm', 'altman_z_score_fy'], 1, 'health'),
    # computed from the KAP statements (no TradingView field): earnings surprise and debt service
    'q_sales_yoy': ([], 1, 'growth'),
    'q_net_yoy': ([], 1, 'growth'),
    'int_cov': ([], 1, 'health'),
    'nd_ebitda': ([], -1, 'health'),
}
EXTRA = {'name': ['name'], 'desc': ['description'], 'sector': ['sector'], 'mcap': ['market_cap_basic'], 'close': ['close']}
PILLARS = {'val': 0.25, 'prof': 0.25, 'growth': 0.15, 'health': 0.15, 'cash': 0.20}  # cash = cf_score (cash-flow score)
LOSS_BOTTOM = {'pe', 'ev_ebitda', 'p_fcf'}  # a negative multiple means losses: rank it last
SECTOR_TR = {'Finance': 'Finans', 'Electronic Technology': 'Elektronik teknoloji', 'Technology Services': 'Teknoloji hizmetleri', 'Health Technology': 'Sağlık teknolojisi',
             'Consumer Durables': 'Dayanıklı tüketim', 'Consumer Non-Durables': 'Dayanıksız tüketim', 'Consumer Services': 'Tüketici hizmetleri', 'Retail Trade': 'Perakende',
             'Energy Minerals': 'Enerji hammaddeleri', 'Non-Energy Minerals': 'Metal ve madencilik', 'Process Industries': 'Proses sanayi', 'Producer Manufacturing': 'İmalat',
             'Industrial Services': 'Endüstriyel hizmetler', 'Transportation': 'Ulaştırma', 'Utilities': 'Kamu hizmetleri (enerji)', 'Communications': 'İletişim',
             'Distribution Services': 'Dağıtım', 'Commercial Services': 'Ticari hizmetler', 'Health Services': 'Sağlık hizmetleri', 'Miscellaneous': 'Diğer'}


def scan(market, tickers, cols):
    r = requests.post(f'https://scanner.tradingview.com/{market}/scan', headers=H, timeout=60,
                      data=json.dumps({'symbols': {'tickers': tickers, 'query': {'types': []}}, 'columns': cols}))
    return r


def valid_columns(market, probe):
    """Pick, for every metric, the first candidate field this scanner accepts (an unknown field fails the whole request)."""
    ok = {}
    for key, cands in list({k: v[0] for k, v in METRICS.items()}.items()) + list(EXTRA.items()):
        for c in cands:
            r = scan(market, [probe], [c])
            if r.status_code == 200 and r.json().get('data') is not None:
                ok[key] = c
                break
            time.sleep(0.3)
        else:
            print(f'  {market}: no field for {key}', file=sys.stderr)
    return ok


def fetch(market, prefix, syms):
    """prefix: 'NASDAQ:' for every symbol, or a dict symbol -> 'NYSE:' / 'NASDAQ:' / 'AMEX:'."""
    pre = (lambda s: prefix.get(s, 'NASDAQ:')) if isinstance(prefix, dict) else (lambda s: prefix)
    probe = pre(syms[0]) + syms[0]
    cols = valid_columns(market, probe)
    names = list(cols)
    out = {}
    for i in range(0, len(syms), 200):
        chunk = [pre(s) + s for s in syms[i:i + 200]]
        for attempt in range(3):
            r = scan(market, chunk, [cols[k] for k in names])
            if r.status_code == 200:
                break
            print(f'  {market} HTTP {r.status_code}: {r.text[:200]}', file=sys.stderr)
            time.sleep(5 * (attempt + 1))
        else:
            continue
        for row in r.json().get('data') or []:
            sym = row['s'].split(':', 1)[1]
            out[sym] = dict(zip(names, row.get('d') or []))
    print(f'{market}: {len(out)}/{len(syms)} symbols, fields: {", ".join(f"{k}={v}" for k, v in cols.items())}')
    return out


def num(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def pct_rank(vals, direction, loss_bottom):
    """vals: {sym: value}. Returns {sym: 0..100}; ties share the average rank."""
    good, bad = {}, []
    for s, v in vals.items():
        if v is None:
            continue
        if loss_bottom and v <= 0:
            bad.append(s)
        else:
            good[s] = v * direction
    order = sorted(good.items(), key=lambda kv: kv[1])
    n = len(order) + len(bad)
    if n < 3:
        return {}
    res = {s: 0.0 for s in bad}
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and order[j + 1][1] == order[i][1]:
            j += 1
        r = (len(bad) + (i + j) / 2) / (n - 1) * 100 if n > 1 else 50
        for k in range(i, j + 1):
            res[order[k][0]] = r
        i = j + 1
    if bad:
        for s in bad:
            res[s] = 0.0
    return res


def score(rows):
    """rows: {sym: {metric: value, sector: ...}} -> adds s_<pillar>, fscore (0..100)."""
    by_sector = {}
    for s, r in rows.items():
        by_sector.setdefault(r.get('sector') or '?', []).append(s)
    ranks = {}
    for m, (_, direction, _) in METRICS.items():
        vals = {s: r.get(m) for s, r in rows.items()}
        mk = pct_rank(vals, direction, m in LOSS_BOTTOM)
        sec = {}
        for sector, members in by_sector.items():
            if len(members) >= 8 and sector != '?':
                sec.update(pct_rank({s: vals[s] for s in members}, direction, m in LOSS_BOTTOM))
        ranks[m] = {s: (mk[s] + sec[s]) / 2 if s in sec else mk[s] for s in mk}
    for s, r in rows.items():
        tot = wsum = 0.0
        used = 0
        for p, w in PILLARS.items():
            xs = [ranks[m][s] for m, v in METRICS.items() if v[2] == p and s in ranks[m]]
            if p == 'cash':
                xs = [r['cf_score']] if r.get('cf_score') is not None else []
            r['s_' + p] = sum(xs) / len(xs) if xs else None
            if xs:
                tot += w * r['s_' + p]
                wsum += w
                used += 1
        r['fscore'] = tot / wsum if used >= 2 else None


def read_fin():
    """data/fin_bist.txt (scripts/kapfin.py) -> {symbol: {col: float|str}}"""
    p = D / 'fin_bist.txt'
    if not p.exists():
        return {}
    lines = p.read_text(encoding='utf-8').splitlines()
    try:
        i = lines.index('```tsv')
    except ValueError:
        return {}
    head = lines[i + 1].split('\t')
    out = {}
    for l in lines[i + 2:]:
        if l.startswith('```'):
            break
        c = dict(zip(head, l.split('\t')))
        if not c.get('grp') or not c.get('period'):
            continue
        out[c['symbol']] = {k: (v if k in ('symbol', 'grp', 'period', 'fetched') else num(v)) for k, v in c.items()}
    return out


def kap_overlay(rows, fin):
    """Replace TradingView's statement-based ratios with ones computed from the KAP filings (same units: %, ratios)."""
    today = dt.date.today()
    n = 0
    for s, r in rows.items():
        f = fin.get(s)
        r['fsrc'] = 'T'
        if not f:
            continue
        y, m = (int(x) for x in f['period'].split('/'))
        if (today - dt.date(y, m, 28)).days > 300:  # older than ~3 quarters: not trustworthy any more
            continue
        mc = r.get('mcap')
        net, eq, sales = f.get('net'), f.get('equity'), f.get('sales')
        div = lambda a, b, k=1.0: a / b * k if a is not None and b not in (None, 0) else None  # noqa: E731
        new = {}
        if mc:
            new['pe'] = div(mc, net)
            new['pb'] = div(mc, eq) if eq and eq > 0 else None
            new['ps'] = div(mc, sales) if sales and sales > 0 else None
        avg_eq = (eq + f['equity_prev']) / 2 if eq and f.get('equity_prev') and f['equity_prev'] > 0 else eq
        new['roe'] = div(net, avg_eq, 100) if avg_eq and avg_eq > 0 else None
        new['roa'] = div(net, f.get('assets'), 100)
        new['rev_g'] = f.get('sales_g')
        new['eps_g'] = f.get('net_g')
        if f['grp'] == 'XI_29':
            debt, cash = f.get('fin_debt') or 0, f.get('cash') or 0
            ebitda, ebit = f.get('ebitda'), f.get('ebit')
            r['net_debt'] = debt - cash
            if mc and ebitda:
                new['ev_ebitda'] = (mc + debt - cash) / ebitda
            new['net_margin'] = div(net, sales, 100) if sales and sales > 0 else None
            new['op_margin'] = div(ebit, sales, 100) if sales and sales > 0 else None
            new['gross_margin'] = div(f.get('gross'), sales, 100) if sales and sales > 0 else None
            new['de'] = div(debt, eq) if eq and eq > 0 else None
            new['cr'] = div(f.get('cur_a'), f.get('cur_l'))
            new['fcf_m'] = div(f.get('fcf'), sales, 100) if sales and sales > 0 else None
            new['p_fcf'] = div(mc, f.get('fcf')) if mc else None
            ic = (eq or 0) + debt - cash
            new['roic'] = div(ebit * 0.75, ic, 100) if ebit is not None and ic > 0 else None
            r['fxpos'] = div(f.get('fxpos'), eq, 100) if eq and eq > 0 else None
            r['exp_share'] = f.get('exp_share')
            r['ebitda_ttm'] = ebitda
        else:
            for k in ('ev_ebitda', 'net_margin', 'op_margin', 'gross_margin', 'de', 'cr', 'fcf_m', 'p_fcf', 'roic'):
                new[k] = None  # not meaningful for banks and insurers
        for k, v in new.items():
            r[k] = v
        r['net_ttm'], r['sales_ttm'], r['equity'], r['q_net'] = net, sales, eq, f.get('q_net')
        # earnings surprise: latest single quarter vs the same quarter a year earlier
        qs, qsp, qn, qnp = f.get('q_sales'), f.get('q_sales_prev'), f.get('q_net'), f.get('q_net_prev')
        r['q_sales'], r['q_sales_prev'], r['q_net_prev'] = qs, qsp, qnp
        r['q_sales_yoy'] = (qs / qsp - 1) * 100 if qs is not None and qsp and qsp > 0 else None
        r['q_net_yoy'] = (qn / qnp - 1) * 100 if qn is not None and qnp and qnp > 0 else None
        r['q_turn'] = 'zarardan kâra' if qn is not None and qnp is not None and qnp <= 0 < qn else 'kârdan zarara' if qn is not None and qnp is not None and qn <= 0 < qnp else ''
        r['q_margin_chg'] = (qn / qs - qnp / qsp) * 100 if None not in (qn, qs, qnp, qsp) and qs > 0 and qsp > 0 else None
        if f['grp'] == 'XI_29':  # cash flow (trailing 12 months, as filed)
            cfo, capex, fcf, dv, fe, dep = (f.get(k) for k in ('cfo', 'capex', 'fcf', 'div_paid', 'fin_exp', 'dep'))
            r['cfo_ttm'], r['capex_ttm'], r['fcf_ttm'], r['div_ttm'] = cfo, capex, fcf, dv
            r['fcf_yield'] = div(fcf, mc, 100) if mc else None
            r['cfo_yield'] = div(cfo, mc, 100) if mc else None
            r['cfo_ni'] = div(cfo, net) if net and net > 0 else None
            r['cash_conv'] = div(cfo, f.get('ebitda'), 100) if f.get('ebitda') and f['ebitda'] > 0 else None
            r['capex_sales'] = div(-capex, sales, 100) if capex is not None and sales and sales > 0 else None
            r['capex_dep'] = div(-capex, dep) if capex is not None and dep and dep > 0 else None
            nd = (f.get('fin_debt') or 0) - (f.get('cash') or 0)
            r['nd_ebitda'] = div(nd, f.get('ebitda')) if f.get('ebitda') and f['ebitda'] > 0 else None
            r['int_cov'] = div(f.get('ebitda'), -fe) if fe is not None and fe < 0 and f.get('ebitda') else None
            r['div_fcf'] = div(-dv, fcf, 100) if dv and fcf and fcf > 0 else None
        r['fsrc'], r['fper'] = 'K', f['period']
        n += 1
    print(f'KAP overlay: {n}/{len(rows)} BIST stocks from KAP filings')


def cf_score(rows):
    """Cash-flow score 0–100 (percentile in the pool): FCF yield 35%, CFO / net profit 20%, cash conversion (CFO / EBITDA) 15%,
    net debt / EBITDA 15% (lower better, net cash best), interest cover 15%. US rows: FCF yield and FCF margin only."""
    def clip(v, lo, hi):
        return None if v is None else max(lo, min(hi, v))
    for r in rows.values():
        if r.get('fcf_yield') is None and r.get('p_fcf'):
            r['fcf_yield'] = 100 / r['p_fcf'] if r['p_fcf'] else None
    parts = [('fcf_yield', 1, .35, None), ('cfo_ni', 1, .20, (-1, 2.5)), ('cash_conv', 1, .15, (-50, 150)), ('nd_ebitda', -1, .15, (-3, 8)), ('int_cov', 1, .15, (0, 30)), ('fcf_m', 1, .0, None)]
    have = [p for p in parts if sum(1 for r in rows.values() if r.get(p[0]) is not None) >= 10]
    if not any(p[0] in ('cfo_ni', 'cash_conv') for p in have):  # US: FCF yield + FCF margin
        have = [('fcf_yield', 1, .6, None), ('fcf_m', 1, .4, None)]
    ranks = {k: pct_rank({s: clip(r.get(k), *rng) if rng else r.get(k) for s, r in rows.items()}, d, False) for k, d, w, rng in have}
    for s, r in rows.items():
        num = den = 0.0
        for k, d, w, rng in have:
            if s in ranks[k] and w:
                num += ranks[k][s] * w; den += w
        r['cf_score'] = round(num / den, 1) if den >= .5 else None


def read_uni(name):
    p = D / name
    if not p.exists():
        return {}
    out = {}
    for line in p.read_text(encoding='utf-8').splitlines()[2:]:
        parts = line.split('\t')
        if parts and parts[0].strip():
            out[parts[0].strip()] = parts[1].strip() if len(parts) > 1 else ''
    return out


def fmt(v):
    if v is None:
        return ''
    if isinstance(v, float):
        return ('%.4f' % v).rstrip('0').rstrip('.')
    return re.sub(r'[\t\n]', ' ', str(v))


COLS = ['symbol', 'name', 'sector', 'mcap', 'pe', 'pb', 'ev_ebitda', 'ps', 'dy', 'roe', 'roa', 'net_margin', 'op_margin', 'rev_g', 'eps_g', 'de', 'cr', 'fcf_m',
        'p_fcf', 'roic', 'gross_margin', 'piotroski', 'altman', 'peg', 'sec_pe', 'sec_pb', 'sec_ev', 'pe_rel', 'pb_rel',
        's_val', 's_prof', 's_growth', 's_health', 'fscore', 'in100', 'fsrc', 'fper', 'fxpos', 'exp_share', 'net_ttm', 'sales_ttm', 'ebitda_ttm', 'equity', 'net_debt', 'q_net',
        'cfo_ttm', 'capex_ttm', 'fcf_ttm', 'div_ttm', 'fcf_yield', 'cfo_yield', 'cfo_ni', 'cash_conv', 'capex_sales', 'capex_dep', 'nd_ebitda', 'int_cov', 'div_fcf', 'cf_score', 's_cash',
        'q_sales', 'q_sales_prev', 'q_net_prev', 'q_sales_yoy', 'q_net_yoy', 'q_turn', 'q_margin_chg']
SCOLS = ['sector', 'n', 'n100', 'mcap', 'pe', 'pe_w', 'pb', 'ev_ebitda', 'roe', 'net_margin', 'rev_g', 'dy', 'de', 'fscore', 'cheap', 'rich']


def med(xs):
    xs = sorted(x for x in xs if x is not None and math.isfinite(x))
    if not xs:
        return None
    n = len(xs)
    return xs[n // 2] if n % 2 else (xs[n // 2 - 1] + xs[n // 2]) / 2


def sector_stats(rows):
    """Per sector: medians of the main ratios (P/E and EV/EBITDA over profitable firms only), market-cap weighted
    P/E (sum of market caps / sum of earnings) and the cheapest / richest member by P/E relative to the sector."""
    by = {}
    for s, r in rows.items():
        by.setdefault(r.get('sector') or 'Diğer', []).append((s, r))
    out = []
    for sec, mem in by.items():
        pos = [r['pe'] for _, r in mem if r.get('pe') and r['pe'] > 0]
        ev = [r['ev_ebitda'] for _, r in mem if r.get('ev_ebitda') and r['ev_ebitda'] > 0]
        earn = sum(r['mcap'] / r['pe'] for _, r in mem if r.get('pe') and r['pe'] > 0 and r.get('mcap'))
        cap = sum(r['mcap'] for _, r in mem if r.get('pe') and r['pe'] > 0 and r.get('mcap'))
        st = {'sector': sec, 'n': len(mem), 'n100': sum(1 for _, r in mem if r.get('in100')), 'mcap': sum(r.get('mcap') or 0 for _, r in mem),
              'pe': med(pos), 'pe_w': cap / earn if earn else None, 'pb': med([r.get('pb') for _, r in mem if r.get('pb') and r['pb'] > 0]), 'ev_ebitda': med(ev),
              'roe': med([r.get('roe') for _, r in mem]), 'net_margin': med([r.get('net_margin') for _, r in mem]), 'rev_g': med([r.get('rev_g') for _, r in mem]),
              'dy': med([r.get('dy') for _, r in mem]), 'de': med([r.get('de') for _, r in mem]), 'fscore': med([r.get('fscore') for _, r in mem])}
        for s, r in mem:
            r['sec_pe'], r['sec_pb'], r['sec_ev'] = st['pe'], st['pb'], st['ev_ebitda']
            r['pe_rel'] = (r['pe'] / st['pe'] - 1) * 100 if r.get('pe') and r['pe'] > 0 and st['pe'] else None
            r['pb_rel'] = (r['pb'] / st['pb'] - 1) * 100 if r.get('pb') and r['pb'] > 0 and st['pb'] else None
            r['peg'] = r['pe'] / r['eps_g'] if r.get('pe') and r['pe'] > 0 and r.get('eps_g') and r['eps_g'] > 0 else None
        rel = sorted((r['pe_rel'], s) for s, r in mem if r.get('pe_rel') is not None)
        st['cheap'] = ', '.join(s for _, s in rel[:3])
        st['rich'] = ', '.join(s for _, s in rel[-3:][::-1]) if len(rel) > 3 else ''
        out.append(st)
    return sorted(out, key=lambda x: -(x['mcap'] or 0))


def build(market, prefix, uni, in100, fname, label):
    syms = sorted(uni)
    raw = fetch(market, prefix, syms)
    if len(raw) < max(20, len(syms) // 3):
        print(f'{fname}: only {len(raw)} rows, file kept', file=sys.stderr)
        return False
    rows = {}
    for s, d in raw.items():
        r = {m: num(d.get(m)) for m in METRICS}
        r['sector'] = SECTOR_TR.get(d.get('sector') or '', d.get('sector') or '')
        r['mcap'] = num(d.get('mcap'))
        r['name'] = uni.get(s) or d.get('desc') or ''
        r['in100'] = 1 if s in in100 else 0
        rows[s] = r
    if market == 'turkey':
        kap_overlay(rows, read_fin())
    cf_score(rows)
    score(rows)
    secs = sector_stats(rows)
    now = dt.datetime.now(TZ)
    lines = ['## metadata', f'source: TradingView scanner ({market}); skorlar scripts/fundamentals.py', f'universe: {label}',
             f'updated: {now:%Y-%m-%d %H:%M} Istanbul', '## data', '```tsv', '\t'.join(COLS)]
    for s in sorted(rows):
        r = dict(rows[s], symbol=s)
        lines.append('\t'.join(fmt(r.get(c)) for c in COLS))
    lines.append('```')
    (D / fname).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    sl = ['## metadata', f'source: TradingView scanner ({market}); sektör medyanları scripts/fundamentals.py', f'universe: {label}', f'updated: {now:%Y-%m-%d %H:%M} Istanbul',
          '## data', '```tsv', '\t'.join(SCOLS)] + ['\t'.join(fmt(st.get(c)) for c in SCOLS) for st in secs] + ['```']
    (D / fname.replace('fa_', 'fa_sec_')).write_text('\n'.join(sl) + '\n', encoding='utf-8')
    have = sum(1 for r in rows.values() if r['fscore'] is not None)
    print(f'{fname}: {len(rows)} rows, {have} with a score')
    return True


def main():
    b100 = read_uni('uni_bist.txt')
    bx = read_uni('uni_bistx.txt')
    pool = dict(bx)
    pool.update(b100)
    ok = build('turkey', 'BIST:', pool, set(b100), 'fa_bist.txt', 'BIST 100 + BIST Tüm-100 (XTUMY)')
    ndx = read_uni('uni_ndx.txt')
    ok = build('america', 'NASDAQ:', ndx, set(ndx), 'fa_ndx.txt', 'Nasdaq-100') and ok
    # every US company of the DCF / VCR universe (Nasdaq-100 + US large caps + all other US stocks ≥ $50 mn, uni_usall):
    # scored against the whole US pool; fa_us.txt is read by the page on demand (not embedded)
    usall, ex = {}, {}
    p = D / 'uni_usall.txt'
    if p.exists():
        for line in p.read_text(encoding='utf-8').splitlines()[2:]:
            c = line.split('\t')
            if c and c[0].strip():
                usall[c[0].strip()] = c[1].strip() if len(c) > 1 else ''
                ex[c[0].strip()] = (c[2].strip() if len(c) > 2 and c[2].strip() else 'NASDAQ') + ':'
    for f in ('uni_ndx.txt', 'uni_usx.txt'):
        for k, v in read_uni(f).items():
            usall.setdefault(k, v)
    if usall:
        build('america', ex, usall, set(ndx), 'fa_us.txt', 'ABD · tüm şirketler (DCF / VCR evreni)')
    if not ok:
        sys.exit(1)


if __name__ == '__main__':
    main()
