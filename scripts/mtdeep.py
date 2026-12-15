#!/usr/bin/env python3
"""Long statement history for chosen BIST stocks: every year-end İş Yatırım's MaliTablo has (from 2005), all item
codes, saved to data/dcf/deep/SYM.json in the same shape as data/dcf/bist/SYM.json (periods, items, names).
The regular DCF files keep the latest seven year-ends; this is for long-run analysis on request.
Usage: python3 scripts/mtdeep.py ASELS[,THYAO,...] [first_year]   (Actions › Deep statements › Run workflow)"""
import json
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from dcfdata import mt_fetch, fnum, log  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'dcf' / 'deep'


def one(sym, y0):
    src = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'dcf' / 'bist' / f'{sym}.json'
    grp = json.loads(src.read_text()).get('grp', 'XI_29') if src.exists() else 'XI_29'
    last = int(json.loads(src.read_text())['periods'][2][:4]) if src.exists() else time.localtime().tm_year - 1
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
    obj = {'sym': sym, 'grp': grp, 'periods': [per[i] for i in keep], 'items': {c: [items[c][i] for i in keep] for c in items}, 'names': names}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{sym}.json').write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')))
    log(f'{sym}: {len(keep)} year-ends {obj["periods"][:1]}…{obj["periods"][-1:]}, {len(items)} items')


if __name__ == '__main__':
    syms = [s.strip().upper() for s in (sys.argv[1] if len(sys.argv) > 1 else 'ASELS').split(',') if s.strip()]
    y0 = int(sys.argv[2]) if len(sys.argv) > 2 else 2005
    for s in syms:
        one(s, y0)
