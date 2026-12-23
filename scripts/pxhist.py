#!/usr/bin/env python3
"""Daily price history per stock for the stock card chart and the backtester (Equities › BT): data/px/<SYMBOL>.tsv.

Universe: every BIST stock in the fundamentals pool (uni_bist + uni_bistx ≈ 575), Nasdaq-100 (uni_ndx) and the current
US / BIST volume-leader scans (heat_usx, heat_bistx). Yahoo Finance daily OHLCV, adjusted for splits and dividends,
2 years. One small file per stock (date, open, high, low, close, volume), loaded by the page only when needed;
files are rewritten only when their content changed, so the daily commit is a few lines per stock.
"""
import datetime as dt
import pathlib
import re
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
OUT = D / 'px'


def syms(name):
    p = D / name
    out = []
    if p.exists():
        for line in p.read_text(encoding='utf-8').splitlines():
            c = line.split('\t')[0].strip()
            if re.fullmatch(r'[A-Z0-9.\-]{1,7}', c) and c != 'symbol':
                out.append(c)
    return out


def heat_syms(name):
    p = D / name
    if not p.exists():
        return []
    t = p.read_text(encoding='utf-8').splitlines()
    try:
        i = t.index('```tsv')
    except ValueError:
        return []
    return [l.split('\t')[0] for l in t[i + 2:] if l and not l.startswith('```')]


def fmt(v):
    if v != v:  # NaN
        return ''
    a = abs(v)
    return f'{v:.4f}' if a < 1 else f'{v:.3f}' if a < 100 else f'{v:.2f}'


def fill_gaps(syms_):
    """Yahoo sometimes drops a whole session of Borsa İstanbul (22 Dec 2026 was missing). Sessions of the last weeks that the
    BIST 100 has (data/xu100_daily.txt) and a stock file lacks are filled from borsapy, on the file's own adjusted scale."""
    ref = [l[:10] for l in (D / 'xu100_daily.txt').read_text(encoding='utf-8').splitlines() if re.match(r'\d{4}-\d\d-\d\d', l)]
    todo = {}
    for s in syms_:
        p = OUT / (s + '.tsv')
        if not p.exists():
            continue
        ds = {l[:10] for l in p.read_text(encoding='utf-8').splitlines()[1:]}
        miss = [d for d in ref[-15:] if d not in ds and min(ds) < d < max(ds)]
        if miss:
            todo[s] = miss
    if not todo:
        return 0
    import borsapy as bp
    n, bad = 0, 0
    for s, miss in todo.items():
        try:
            h = bp.Ticker(s).history(start=(dt.date.fromisoformat(min(miss)) - dt.timedelta(days=12)).isoformat())
            h.columns = [str(c).title() for c in h.columns]
            H = {f'{ix:%Y-%m-%d}': r for ix, r in h.iterrows()}
            p = OUT / (s + '.tsv')
            ls = p.read_text(encoding='utf-8').splitlines()
            cl = {l.split('\t')[0]: float(l.split('\t')[4]) for l in ls[1:]}
            for d in miss:
                if d not in H:
                    continue
                b = max(x for x in cl if x < d)
                k = cl[b] / float(H[b]['Close']) if b in H and H[b]['Close'] else 1
                k = 1 if abs(k - 1) < 0.002 else k
                r = H[d]
                ls.append('\t'.join([d] + [fmt(float(r[c]) * k) for c in ('Open', 'High', 'Low', 'Close')] + [str(int(r['Volume'] or 0))])); n += 1
            p.write_text('\n'.join([ls[0]] + sorted(ls[1:])) + '\n', encoding='utf-8')
        except Exception as e:  # noqa: BLE001
            bad += 1
            if bad <= 3:
                print('  fill', s, str(e)[:100])
            if bad > 25 and bad > n:
                print('  fill stopped: the source does not answer'); break
    return n


def main():
    import yfinance as yf
    bist = sorted(set(syms('uni_bist.txt') + syms('uni_bistx.txt') + heat_syms('heat_bistx.txt') + heat_syms('heat_bist.txt')))
    us = sorted(set(syms('uni_ndx.txt') + heat_syms('heat_ndx.txt') + heat_syms('heat_usx.txt')))
    tick = {s + '.IS': s for s in bist}
    tick.update({s.replace('.', '-'): s for s in us if s not in bist})
    OUT.mkdir(exist_ok=True)
    keys, wrote, same, bad = list(tick), 0, 0, []
    for i in range(0, len(keys), 120):
        part = keys[i:i + 120]
        data = yf.download(part, period='2y', interval='1d', group_by='ticker', auto_adjust=True, threads=True, progress=False)
        for t in part:
            s = tick[t]
            try:
                df = (data[t] if len(part) > 1 else data).dropna(subset=['Close'])
            except Exception:  # noqa: BLE001
                bad.append(s); continue
            if len(df) < 30:
                bad.append(s); continue
            lines = ['date\topen\thigh\tlow\tclose\tvolume']
            for idx, r in df.iterrows():
                lines.append(f"{idx:%Y-%m-%d}\t{fmt(r['Open'])}\t{fmt(r['High'])}\t{fmt(r['Low'])}\t{fmt(r['Close'])}\t{int(r['Volume']) if r['Volume'] == r['Volume'] else ''}")
            txt = '\n'.join(lines) + '\n'
            p = OUT / (s + '.tsv')
            if p.exists() and p.read_text(encoding='utf-8') == txt:
                same += 1; continue
            p.write_text(txt, encoding='utf-8'); wrote += 1
    try:
        print('sessions filled:', fill_gaps(bist))
    except Exception as e:  # noqa: BLE001
        print('fill_gaps', str(e)[:160])
    (OUT / 'index.txt').write_text('updated\t' + dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M') + '\n' +
                                   '\n'.join(sorted(p.stem for p in OUT.glob('*.tsv'))) + '\n', encoding='utf-8')
    print(f'pxhist: {len(tick)} tickers, {wrote} written, {same} unchanged, {len(bad)} without data ({",".join(bad[:20])})')
    sys.exit(0 if wrote + same > 0.5 * len(tick) else 1)


if __name__ == '__main__':
    main()
