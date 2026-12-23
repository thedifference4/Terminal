#!/usr/bin/env python3
"""What TEFAS funds bought and sold on Borsa İstanbul (.github/workflows/fundhold.yml, after fundhold.py).

Every portfolio report read by fundhold.py leaves a small snapshot of its shares in data/fund_snap.json (fund -> report end date ->
{stock: value}); 100 days are kept. For each fund the newest snapshot is set against the one about a month older:
  bought (+) or sold (−) = value now − value then × (price now / price then)
so the move of the share price is taken out. Prices: data/px (split-adjusted). Sum over funds -> data/fund_moves.txt.
"""
import datetime as dt
import json
import pathlib
import re
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
SNAP = D / 'fund_snap.json'
NOW = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))


def end(period):
    m = re.fullmatch(r'(\d{4}) (\d+)\. (Ay|Hafta)', period or '')
    if not m or int(m.group(2)) < 1:
        return None
    y, n = int(m.group(1)), int(m.group(2))
    try:
        if m.group(3) == 'Hafta':
            return dt.date.fromisocalendar(y, n, 5).isoformat()
        return (dt.date(y + n // 12, n % 12 + 1, 1) - dt.timedelta(days=1)).isoformat()
    except ValueError:
        return None


def add(snap, funds):
    n = 0
    for c, f in funds.items():
        d = end(f.get('period'))
        if f.get('status') != 'ok' or not d or not f.get('rows') or not 85 < (f.get('sum') or 0) < 115:
            continue
        if d in snap.get(c, {}):
            continue
        h = {}
        for r in f['rows']:
            if r[0] == 'Hisse' and r[1] and isinstance(r[5], (int, float)) and r[5] > 0:
                h[r[1]] = h.get(r[1], 0) + round(r[5])
        snap.setdefault(c, {})[d] = h
        n += 1
    return n


def prices():
    P = {}

    def at(s, d):
        if s not in P:
            p = D / 'px' / (s + '.tsv')
            P[s] = [(l.split('\t')[0], float(l.split('\t')[4])) for l in p.read_text(encoding='utf-8').splitlines()[1:]] if p.exists() else []
        v = [x for x in P[s] if x[0] <= d]
        return v[-1][1] if v and (dt.date.fromisoformat(d) - dt.date.fromisoformat(v[-1][0])).days <= 9 else None
    return at


def main():
    snap = json.loads(SNAP.read_text(encoding='utf-8')) if SNAP.exists() else {}
    for p in [D / 'fund_hold.json'] + [pathlib.Path(a) for a in sys.argv[1:]]:
        print(p.name, add(snap, json.loads(p.read_text(encoding='utf-8'))['funds']), 'new snapshots')
    old = (NOW.date() - dt.timedelta(days=100)).isoformat()
    snap = {c: {d: h for d, h in v.items() if d >= old} for c, v in snap.items()}
    snap = {c: v for c, v in snap.items() if v}
    SNAP.write_text(json.dumps(snap, ensure_ascii=False, separators=(',', ':'), sort_keys=True), encoding='utf-8')
    at, S, pairs, froms, tos = prices(), {}, 0, [], []
    for c, v in snap.items():
        d1 = max(v)
        prev = [d for d in v if 17 <= (dt.date.fromisoformat(d1) - dt.date.fromisoformat(d)).days <= 45]
        if not prev or (NOW.date() - dt.date.fromisoformat(d1)).days > 50:
            continue
        d0 = min(prev, key=lambda d: abs((dt.date.fromisoformat(d1) - dt.date.fromisoformat(d)).days - 30))
        a, b = v[d0], v[d1]
        if not a and not b:
            continue
        pairs += 1; froms.append(d0); tos.append(d1)
        for s in set(a) | set(b):
            p0, p1 = at(s, d0), at(s, d1)
            if not p0 or not p1:
                continue
            was, now = a.get(s, 0) * p1 / p0, b.get(s, 0)
            o = S.setdefault(s, dict(net=0, held=0, up=0, dn=0, new=0, out=0))
            o['net'] += now - was; o['held'] += now
            if was == 0:
                o['new'] += 1
            elif now == 0:
                o['out'] += 1
            elif now > was * 1.05:
                o['up'] += 1
            elif now < was * 0.95:
                o['dn'] += 1
    if pairs < 50:
        print(f'only {pairs} funds with two reports: data/fund_moves.txt left as it is'); return
    rows = sorted(S.items(), key=lambda x: -x[1]['net'])
    froms.sort(); tos.sort()
    (D / 'fund_moves.txt').write_text(
        '## metadata\nsource: KAP portfolio reports of TEFAS funds (scripts/fundmoves.py)\n'
        f'updated: {NOW:%Y-%m-%d %H:%M} Istanbul\nfunds: {pairs}\nfrom: {froms[len(froms) // 2]}\nto: {tos[len(tos) // 2]}\n## data\n```tsv\n'
        'symbol\tnet\theld\tup\tdn\tnew\tout\n' + '\n'.join(f"{s}\t{o['net']:.0f}\t{o['held']:.0f}\t{o['up']}\t{o['dn']}\t{o['new']}\t{o['out']}" for s, o in rows) + '\n```\n', encoding='utf-8')
    print(f'{pairs} funds, {len(rows)} stocks, net {sum(o["net"] for o in S.values()) / 1e9:.1f} bn TRY')


if __name__ == '__main__':
    main()
