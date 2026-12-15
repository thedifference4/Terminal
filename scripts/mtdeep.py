#!/usr/bin/env python3
"""Long statement history for chosen BIST stocks: every year-end İş Yatırım's MaliTablo has (from 2005), all item
codes, saved to data/dcf/deep/SYM.json in the same shape as data/dcf/bist/SYM.json (periods, items, names).
The regular DCF files keep the latest seven year-ends; this is for long-run analysis on request.
The DCF page's Financials tab prepends these older years to the regular file (src/analiz.js, deep history).
Usage: python3 scripts/mtdeep.py ASELS[,THYAO,...]|ALL [first_year] [--force]   (Actions › Deep statements)
ALL: every BIST company with statements, skipping those that already have a file (a new listing gets one too, so it is
not asked again); only year-ends older than the regular file's are fetched then."""
import json
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from dcfdata import mt_fetch, fnum, log  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'dcf' / 'deep'


def one(sym, y0, older_only=False):
    src = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'dcf' / 'bist' / f'{sym}.json'
    reg = json.loads(src.read_text()) if src.exists() else {}
    grp = reg.get('grp', 'XI_29')
    fys = sorted(int(p[:4]) for p in reg.get('periods', []) if p.endswith('/12'))
    last = (fys[0] - 1 if older_only else fys[-1]) if fys else time.localtime().tm_year - 1
    ys = list(range(last, y0 - 1, -1))
    items, per, names = {}, [], {}
    for k in range(0, len(ys), 4):
        block = [(y, 12) for y in ys[k:k + 4]]
        block += [block[-1]] * (4 - len(block))
        v = mt_fetch(sym, grp, block) or []
        k0 = len(per)
        per += [f'{a}/12' for a, _ in block]
        for it in v:
            c = it.get('itemCode')
            if not c:
                continue
            names[c] = [it.get('itemDescTr') or '', it.get('itemDescEng') or '']
            row = items.setdefault(c, [None] * k0)
            row += [fnum(it.get(f'value{i}')) for i in range(1, 5)]
        for c in items:
            items[c] += [None] * (len(per) - len(items[c]))
        time.sleep(0.5)
    seen, keep = set(), []
    for i, p in enumerate(per):
        if p in seen or not any(items[c][i] not in (None, 0) for c in items):
            continue
        seen.add(p); keep.append(i)
    keep.sort(key=lambda i: per[i])
    used = [c for c in items if any(items[c][i] not in (None, 0) for i in keep)]  # drop all-empty codes: smaller files
    obj = {'sym': sym, 'grp': grp, 'periods': [per[i] for i in keep], 'items': {c: [items[c][i] for i in keep] for c in used}, 'names': {c: names[c] for c in used if c in names}}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{sym}.json').write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
    log(f'{sym}: {len(keep)} year-ends {obj["periods"][:1]}…{obj["periods"][-1:]}, {len(items)} items')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    arg = (args[0] if args else 'ASELS').strip().upper()
    y0 = int(args[1]) if len(args) > 1 and args[1] else 2005
    if arg == 'ALL':
        lst = json.loads((OUT.parent / 'list.json').read_text())['rows']
        syms = [r['s'] for r in lst if r['m'] == 'BIST' and r.get('f') and (force or not (OUT / f"{r['s']}.json").exists())]
        log(f'ALL: {len(syms)} companies to fetch')
        t0 = time.time()
        for k, s in enumerate(syms):
            try:
                one(s, y0, older_only=True)
            except Exception as e:  # noqa: BLE001
                log(f'{s}: {e}')
            if time.time() - t0 > 95 * 60:
                log(f'time budget reached after {k + 1}; the rest waits for the next run')
                break
    else:
        for s in [x.strip() for x in arg.split(',') if x.strip()]:
            one(s, y0)
