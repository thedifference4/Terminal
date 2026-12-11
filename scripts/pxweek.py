#!/usr/bin/env python3
"""Weekly closing prices (3 years, adjusted) for the Markowitz portfolio builder: data/pxw/us/<SYM>.tsv, data/pxw/bist/<SYM>.tsv
and data/pxw/fx/USDTRY.tsv (to put TRY and USD stocks in one currency).

Universe: all US common stocks and ADRs in data/uni_usall.txt (scripts/usall.py), BIST (uni_bist + uni_bistx).
Yahoo Finance via yfinance, in batches. Files are rewritten only when their content changed.
"""
import datetime as dt
import pathlib
import re
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
OUT = D / 'pxw'


def syms(name, col=0):
    p = D / name
    out = []
    if p.exists():
        for line in p.read_text(encoding='utf-8').splitlines():
            c = line.split('\t')
            s = c[col].strip() if len(c) > col else ''
            if re.fullmatch(r'[A-Z0-9.\-]{1,8}', s) and s != 'symbol':
                out.append(s)
    return out


def main():
    import yfinance as yf
    us = syms('uni_usall.txt') or (syms('uni_ndx.txt') + syms('uni_usx.txt'))
    bist = sorted(set(syms('uni_bist.txt') + syms('uni_bistx.txt')))
    tick = {s.replace('.', '-'): ('us', s) for s in us}
    tick.update({s + '.IS': ('bist', s) for s in bist})
    tick['USDTRY=X'] = ('fx', 'USDTRY')
    for sub in ('us', 'bist', 'fx'):
        (OUT / sub).mkdir(parents=True, exist_ok=True)
    keys = list(tick)
    wrote = same = 0
    bad = []
    for i in range(0, len(keys), 250):
        part = keys[i:i + 250]
        try:
            data = yf.download(part, period='3y', interval='1wk', group_by='ticker', auto_adjust=True, threads=True, progress=False)
        except Exception as e:  # noqa: BLE001
            print(f'batch {i}: {e}', file=sys.stderr)
            continue
        for t in part:
            sub, s = tick[t]
            try:
                df = (data[t] if len(part) > 1 else data)['Close'].dropna()
            except Exception:  # noqa: BLE001
                bad.append(s); continue
            if len(df) < 26:
                bad.append(s); continue
            txt = 'date\tclose\n' + '\n'.join(f'{d:%Y-%m-%d}\t{v:.4f}' for d, v in df.items()) + '\n'
            p = OUT / sub / f'{s}.tsv'
            if p.exists() and p.read_text(encoding='utf-8') == txt:
                same += 1; continue
            p.write_text(txt, encoding='utf-8'); wrote += 1
    for sub in ('us', 'bist'):
        (OUT / sub / 'index.txt').write_text('\n'.join(sorted(p.stem for p in (OUT / sub).glob('*.tsv'))) + '\n', encoding='utf-8')
    print(f'pxweek: {len(keys)} tickers, {wrote} written, {same} unchanged, {len(bad)} without enough data')
    sys.exit(0 if wrote + same > 0.5 * len(keys) else 1)


if __name__ == '__main__':
    main()
