#!/usr/bin/env python3
"""TEFAS fon dosyalarını (fq*, fmm, fdebt, fc_*) borsapy ile yeniler (Borsa MCP'nin kullandığı kütüphane).

Her dosyanın kendi metadata'sı çağrıyı tanımlar: `symbols:` varsa o fonlar, yoksa fund_type / category_filter /
sort_by ile tarama; sütunlar ve satır sayısı mevcut dosyadan alınır. Hata veren dosyaya dokunulmaz.
"""
import datetime as dt, glob, inspect, math, os, re, sys
import borsapy as bp

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
GROUPS = [
    ['code', 'fund_code', 'fon_kodu', 'symbol'], ['name', 'fund_name', 'title'], ['category', 'fund_category'],
    ['company', 'founder', 'founder_name'], ['price', 'last_price'], ['daily_return', 'return_1d'],
    ['weekly_return', 'return_1w'], ['monthly_return', 'return_1m'], ['three_month_return', 'return_3m'],
    ['six_month_return', 'return_6m'], ['ytd_return', 'return_ytd'], ['one_year_return', 'return_1y'],
    ['three_year_return', 'return_3y'], ['five_year_return', 'return_5y'],
    ['total_assets', 'fund_size', 'portfolio_size'], ['investor_count', 'investors']]
ALIAS = {n: g for g in GROUPS for n in g}


def val(rec, col):
    for k in ALIAS.get(col, [col]):
        if k in rec and rec[k] is not None: return rec[k]
    return None


def fmt(v):
    if v is None: return ''
    if isinstance(v, float):
        return 'nan' if math.isnan(v) else ('%.4f' % v).rstrip('0').rstrip('.')
    return str(v)


def records(x):
    if hasattr(x, 'to_dict'):
        x = x.reset_index() if getattr(x.index, 'name', None) else x
        return x.to_dict('records')
    if isinstance(x, dict):
        for v in x.values():
            if isinstance(v, list): return v
        return [x]
    return list(x or [])


def call(fn, **kw):
    try: ok = inspect.signature(fn).parameters
    except (TypeError, ValueError): ok = kw
    return fn(**{k: v for k, v in kw.items() if k in ok})


def screen(meta, n):
    ft = meta.get('fund_type', 'YAT'); cat = meta.get('category_filter'); sb = meta.get('sort_by', 'return_1y')
    recs = records(call(bp.screen_funds, fund_type=ft, category=cat, sort_by=sb, limit=max(n * 20, 500)))
    if cat: recs = [r for r in recs if str(val(r, 'category') or '').startswith(cat)] or recs
    key = lambda r: (lambda v: -1e18 if v is None or (isinstance(v, float) and math.isnan(v)) else float(v))(val(r, sb))
    return sorted(recs, key=key, reverse=True)[:n]


def by_codes(codes):
    try: recs = records(bp.compare_funds(codes))
    except Exception as e: print('   compare_funds:', e); recs = []
    got = {str(val(r, 'code')): r for r in recs}
    out = []
    for c in codes:
        r = got.get(c)
        if r is None or val(r, 'price') is None:
            try: r = {'code': c, **(r or {}), **bp.Fund(c).info}
            except Exception as e: print('  ', c, e); continue
        out.append(r)
    return out


def update(p):
    txt = open(p, encoding='utf-8').read()
    m = re.search(r'^## metadata\n(.*?)^## (\w+)\n```tsv\n(.*?)\n(.*?)```', txt, re.M | re.S)
    meta = dict(l.split(': ', 1) for l in m.group(1).strip().split('\n') if ': ' in l)
    sect, cols = m.group(2), m.group(3).split('\t')
    n = int(meta.get('rows') or len([l for l in m.group(4).split('\n') if l.strip()]))  # 'rows:' in the metadata fixes the size (fmm_all: every money-market fund)
    codes = [x.strip() for x in meta['symbols'].split(',')] if 'symbols' in meta else None
    recs = by_codes(codes) if codes else screen(meta, n)
    rows = [[fmt(val(r, c)) for c in cols] for r in recs]
    rows = [r for r in rows if r[0] and any(r[3:])]
    if not rows: raise RuntimeError('boş sonuç')
    meta['timestamp'] = dt.datetime.utcnow().isoformat()
    if codes: meta['successful_count'], meta['failed_count'] = str(len(rows)), str(len(codes) - len(rows))
    out = '## metadata\n' + ''.join(f'{k}: {v}\n' for k, v in meta.items()) + f'## {sect}\n```tsv\n'
    out += '\t'.join(cols) + '\n' + ''.join('\t'.join(r) + '\n' for r in rows) + '```' + txt[m.end():]
    open(p, 'w', encoding='utf-8').write(out)
    return len(rows)


def main():
    try: print('screen_funds', inspect.signature(bp.screen_funds))
    except Exception: pass
    only = set(sys.argv[1:])
    files = [f for f in sorted(glob.glob(os.path.join(D, '*.txt')))
             if re.fullmatch(r'(fq\d+|fmm|fmm_all|fdebt|fc_\w+)', os.path.basename(f)[:-4])]
    for p in files:
        f = os.path.basename(p)[:-4]
        if only and f not in only: continue
        try: print(f, update(p), 'satır')
        except Exception as e: print(f, 'HATA', str(e)[:200])


if __name__ == '__main__':
    main()
