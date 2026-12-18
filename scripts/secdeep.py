#!/usr/bin/env python3
"""Long statement history for US stocks from SEC EDGAR XBRL (companyfacts: every 10-K since ~2009) →
data/dcf/deepus/SYM.json, in the shape of the Yahoo files in data/dcf/us/ (periods 'YYYY-MM' = fiscal year-end,
items keyed rev, ebit, net, cash, ... with the same signs). The regular files keep Yahoo's last four or five years;
the DCF page (src/analiz.js) and VCR (scripts/valcr.py) prepend the older years from here.
Usage: python3 scripts/secdeep.py AAPL[,MSFT,...]|ALL [--force]   (Actions › Deep statements US)
ALL: every non-financial US company on the DCF list, largest first, skipping those with a file (unless --force);
the run stops after a time budget and the next run continues."""
import json
import os
import pathlib
import sys
import time
from datetime import date

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'dcf' / 'deepus'
UA = os.environ.get('SEC_USER_AGENT') or 'thedifference4-terminal terminal-dcf@users.noreply.github.com'
BUDGET = float(os.environ.get('SEC_BUDGET_MIN', '100')) * 60

# key -> candidate us-gaap concepts, first one with a value for a year wins (concept names changed over the years,
# e.g. revenue under ASC 606 from 2018). 'sum:' keys add their parts when the single concept is missing.
FLOW = {
    'rev': ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax',
            'SalesRevenueGoodsNet', 'SalesRevenueServicesNet', 'RevenuesNetOfInterestExpense'],
    'cogs': ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold', 'CostOfServices'],
    'gross': ['GrossProfit'],
    'ebit': ['OperatingIncomeLoss'],
    'da': ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'Depreciation'],
    'tax': ['IncomeTaxExpenseBenefit'],
    'pbt': ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest',
            'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments',
            'IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic'],
    'net': ['NetIncomeLossAvailableToCommonStockholdersBasic', 'NetIncomeLoss', 'ProfitLoss'],
    'int': ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestPaidNet'],
    'cfo': ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
    'capex': ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets'],
    'sbc': ['ShareBasedCompensation', 'AllocatedShareBasedCompensationExpense'],
    'div': ['PaymentsOfDividendsCommonStock', 'PaymentsOfDividends'],
    'rnd': ['ResearchAndDevelopmentExpense', 'ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost'],
    'wsh': ['WeightedAverageNumberOfDilutedSharesOutstanding'],
}
INST = {
    'cash': ['CashAndCashEquivalentsAtCarryingValue', 'Cash', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
    'sti': ['ShortTermInvestments', 'MarketableSecuritiesCurrent', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent', 'AvailableForSaleSecuritiesCurrent'],
    'ltd': ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermDebt'],
    'std': ['DebtCurrent', 'sum:LongTermDebtCurrent,ShortTermBorrowings,CommercialPaper', 'LongTermDebtAndCapitalLeaseObligationsCurrent'],
    'lease': ['OperatingLeaseLiabilityNoncurrent'],
    'equity': ['StockholdersEquity'],
    'mi': ['MinorityInterest'],
    'ar': ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent'],
    'inv': ['InventoryNet'],
    'ap': ['AccountsPayableCurrent', 'AccountsPayableAndAccruedLiabilitiesCurrent'],
    'ca': ['AssetsCurrent'], 'cl': ['LiabilitiesCurrent'], 'assets': ['Assets'],
    'ppe': ['PropertyPlantAndEquipmentNet'],
    'intang': ['IntangibleAssetsNetIncludingGoodwill', 'sum:Goodwill,IntangibleAssetsNetExcludingGoodwill', 'Goodwill'],
    'shares': ['CommonStockSharesOutstanding'],
}


def get(url, tries=3):
    for a in range(tries):
        try:
            r = requests.get(url, headers={'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate'}, timeout=(10, 60))
            if r.status_code == 200:
                return r.json()
            if r.status_code == 404:
                return None
            print('SEC', r.status_code, url, flush=True)
            if r.status_code in (403, 429):
                time.sleep(10 * (a + 1))
        except Exception as e:  # noqa: BLE001
            print('SEC', url, type(e).__name__, str(e)[:100], flush=True)
        time.sleep(1 + a)
    return None


def days(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def annual(facts, concept, unit, flow):
    """{fiscal year-end date: value} from 10-K filings; the latest filing wins (restated comparatives)."""
    rows = (((facts.get(concept) or {}).get('units') or {}).get(unit)) or []
    best = {}
    for x in rows:
        if not str(x.get('form', '')).startswith('10-K') or x.get('val') is None:
            continue
        if flow and not (x.get('start') and 340 <= days(x['start'], x['end']) <= 380):
            continue
        if not flow and x.get('start'):
            continue
        e, f = x['end'], x.get('filed', '')
        if e not in best or f > best[e][1]:
            best[e] = (x['val'], f)
    return {e: v for e, (v, _) in best.items()}


def pick(facts, cands, unit, flow):
    out = {}
    for c in cands:
        if c.startswith('sum:'):
            parts = [annual(facts, p, unit, flow) for p in c[4:].split(',')]
            vals = {}
            for d in parts:
                for e, v in d.items():
                    vals[e] = vals.get(e, 0) + v
        else:
            vals = annual(facts, c, unit, flow)
        for e, v in vals.items():
            out.setdefault(e, v)
    return out


def one(sym, cik):
    j = get(f'https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json')
    if not j:
        return None
    facts = (j.get('facts') or {}).get('us-gaap') or {}
    if not facts:
        return None
    flows = {k: pick(facts, c, 'shares' if k == 'wsh' else 'USD', True) for k, c in FLOW.items()}
    # fiscal year-ends: where revenue or net income has a full-year value
    fye = sorted(set(flows['rev']) | set(flows['net']))
    # 52/53-week years: keep one end per calendar month
    seen, ends = set(), []
    for e in fye:
        if e[:7] not in seen:
            seen.add(e[:7]); ends.append(e)
    if not ends:
        return None
    inst = {k: pick(facts, c, 'shares' if k == 'shares' else 'USD', False) for k, c in INST.items()}
    items = {}
    for k, d in list(flows.items()) + list(inst.items()):
        row = [d.get(e) for e in ends]
        if any(v is not None for v in row):
            items[k] = row
    if 'shares' not in items and 'wsh' in items:
        items['shares'] = items['wsh']
    items.pop('wsh', None)
    if 'gross' not in items and 'rev' in items and 'cogs' in items:
        items['gross'] = [r - c if r is not None and c is not None else None for r, c in zip(items['rev'], items['cogs'])]
    return {'sym': sym, 'grp': 'US', 'src': 'SEC EDGAR (10-K XBRL)', 'periods': [e[:7] for e in ends], 'items': items,
            'name': j.get('entityName'), 'fetched': time.strftime('%Y-%m-%d %H:%M')}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    arg = (args[0] if args else 'ALL').strip().upper()
    tick = get('https://www.sec.gov/files/company_tickers.json') or {}
    cik = {str(v['ticker']).upper(): int(v['cik_str']) for v in tick.values()}
    if not cik:
        print('no SEC ticker map (SEC unreachable?)', flush=True)
        sys.exit(1)
    if arg == 'ALL':
        lst = json.loads((ROOT / 'data' / 'dcf' / 'list.json').read_text())['rows']
        rows = sorted((r for r in lst if r['m'] == 'US' and r.get('f')), key=lambda r: -(r.get('mc') or 0))
        syms = [r['s'] for r in rows if force or not (OUT / f"{r['s']}.json").exists()]
    else:
        syms = [x.strip() for x in arg.split(',') if x.strip()]
    print(f'{len(syms)} companies to fetch', flush=True)
    OUT.mkdir(parents=True, exist_ok=True)
    t0, n, ok = time.time(), 0, 0
    for s in syms:
        if time.time() - t0 > BUDGET:
            print(f'time budget reached after {n}; the rest waits for the next run', flush=True)
            break
        n += 1
        c = cik.get(s.replace('.', '-')) or cik.get(s)
        if not c:
            (OUT / f'{s}.json').write_text(json.dumps({'sym': s, 'periods': [], 'items': {}, 'none': 'no SEC CIK'}))
            continue
        try:
            obj = one(s, c)
        except Exception as e:  # noqa: BLE001
            print(s, type(e).__name__, str(e)[:120], flush=True)
            obj = None
        time.sleep(0.15)  # SEC fair-access: well under 10 requests a second
        if not obj:
            obj = {'sym': s, 'periods': [], 'items': {}, 'none': 'no us-gaap 10-K facts'}
        else:
            ok += 1
            if ok <= 3 or ok % 250 == 0:
                print(s, obj['periods'][:1], '…', obj['periods'][-1:], len(obj['items']), 'items', flush=True)
        (OUT / f'{s}.json').write_text(json.dumps(obj, separators=(',', ':')))
    print(f'done: {n} requested, {ok} with statements', flush=True)


if __name__ == '__main__':
    main()
