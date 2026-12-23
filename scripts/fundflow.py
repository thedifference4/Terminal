#!/usr/bin/env python3
"""Money going in and out of TEFAS funds (daily.yml, after fundall.py).

fundall.py keeps, per fund, the latest size and price and the day they were read. Each new reading is stored in data/fund_size.tsv
(code, then day:size:price:investors, …; 40 days plus the first reading of every month). The flow between two readings is
  size now − size then × (price now / price then)
Output: data/fund_flow.txt, one row per fund over about a month (or as long as the history goes).
`python3 scripts/fundflow.py old1.txt old2.txt` first reads older versions of fund_all.txt.
"""
import datetime as dt
import pathlib
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
STORE = D / 'fund_size.tsv'
NOW = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))


def table(p):
    ls = p.read_text(encoding='utf-8').split('```tsv\n', 1)[1].split('```', 1)[0].strip().split('\n')
    h = ls[0].split('\t')
    return [dict(zip(h, l.split('\t'))) for l in ls[1:]]


def main():
    S = {}
    if STORE.exists():
        for l in STORE.read_text(encoding='utf-8').splitlines():
            c, v = l.split('\t')
            S[c] = {x.split(':')[0]: x.split(':')[1:] for x in v.split(',')}
    for p in [pathlib.Path(a) for a in sys.argv[1:]] + [D / 'fund_all.txt']:
        for r in table(p):
            d = (r.get('det_date') or '')[:10]
            if d and float(r.get('size') or 0) > 0 and float(r.get('price') or 0) > 0:
                S.setdefault(r['code'], {})[d] = [f"{float(r['size']):.7g}", f"{float(r['price']):.7g}", f"{float(r.get('investors') or 0):.0f}"]
    cut = (NOW.date() - dt.timedelta(days=40)).isoformat()
    rows = []
    for c, v in S.items():
        firsts = {}
        for d in sorted(v):
            firsts.setdefault(d[:7], d)
        for d in list(v):
            if d < cut and firsts[d[:7]] != d:
                del v[d]
        ds = sorted(v)
        d1, d0 = ds[-1], min(ds, key=lambda d: abs((dt.date.fromisoformat(ds[-1]) - dt.date.fromisoformat(d)).days - 30))
        if d0 == d1 or (dt.date.fromisoformat(d1) - dt.date.fromisoformat(d0)).days < 6:
            continue
        a, b = [float(x) for x in v[d0]], [float(x) for x in v[d1]]
        k = b[1] / a[1]
        if not 0.6 < k < 1.6:  # unit split or re-denomination
            continue
        rows.append([c, d0, d1, f'{b[0] - a[0] * k:.0f}', f'{a[0]:.0f}', f'{b[2] - a[2]:.0f}' if a[2] and b[2] else ''])
    STORE.write_text('\n'.join(c + '\t' + ','.join(':'.join([d] + v[d]) for d in sorted(v)) for c, v in sorted(S.items())) + '\n', encoding='utf-8')
    if len(rows) < 1000:
        sys.exit(f'only {len(rows)} funds with two readings')
    rows.sort()
    (D / 'fund_flow.txt').write_text('## metadata\nsource: TEFAS sizes and prices (scripts/fundflow.py)\n' + f'updated: {NOW:%Y-%m-%d %H:%M} Istanbul\n## data\n```tsv\ncode\tfrom\tto\tflow\tsize0\tinv_chg\n' +
                                      '\n'.join('\t'.join(r) for r in rows) + '\n```\n', encoding='utf-8')
    print(len(rows), 'funds, net', round(sum(float(r[3]) for r in rows) / 1e9, 1), 'bn TRY')


if __name__ == '__main__':
    main()
