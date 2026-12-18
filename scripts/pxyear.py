#!/usr/bin/env python3
"""Year-end share prices for ANALYSIS › VCR (historical P/E, EV/NOPAT, market-value leverage): data/dcf/pxy.json
{asof, p: {SYM: {YYYY: close}}}. BIST stocks (uni_bist + uni_bistx) and the US companies on the DCF list, from Yahoo Finance, monthly bars back to 2007,
closing price of the last December bar. Prices are split-adjusted (bonus issues count as splits) but not
dividend-adjusted, so price x today's share count = market value at the time, except around rights issues."""
import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'data'
OUT = D / 'dcf' / 'pxy.json'


def syms(name):
    p = D / name
    if not p.exists():
        return []
    out = []
    for line in p.read_text(encoding='utf-8').splitlines():
        c = line.split('\t')[0].strip()
        if re.fullmatch(r'[A-Z0-9]{2,8}', c):
            out.append(c)
    return out


def main():
    import yfinance as yf
    bist = sorted(set(syms('uni_bist.txt') + syms('uni_bistx.txt')))
    if not bist:
        bist = sorted(p.stem for p in (D / 'dcf' / 'bist').glob('*.json'))
    old = json.loads(OUT.read_text()) if OUT.exists() else {'p': {}}
    res = dict(old.get('p', {}))
    lst = json.loads((D / 'dcf' / 'list.json').read_text())['rows'] if (D / 'dcf' / 'list.json').exists() else []
    us = sorted({r['s'] for r in lst if r.get('m') == 'US'})
    ymap = {s + '.IS': s for s in bist}
    ymap.update({s.replace('.', '-'): s for s in us})
    keys = list(ymap)
    ok = 0
    for i in range(0, len(keys), 150):
        part = keys[i:i + 150]
        try:
            data = yf.download(part, start='2007-01-01', interval='1mo', group_by='ticker', auto_adjust=False, threads=True, progress=False)
        except Exception as e:  # noqa: BLE001
            print('batch', i, e, file=sys.stderr)
            continue
        for t in part:
            try:
                df = (data[t] if len(part) > 1 else data)['Close'].dropna()
            except Exception:  # noqa: BLE001
                continue
            ye = {}
            for d, v in df.items():
                if d.month == 12 and v > 0:
                    ye[str(d.year)] = round(float(v), 4)
            if ye:
                res[ymap[t]] = ye
                ok += 1
    OUT.write_text(json.dumps({'asof': dt.datetime.utcnow().strftime('%Y-%m-%d %H:%M'), 'p': res}, separators=(',', ':')))
    print(f'pxyear: {len(keys)} tickers, {ok} with year-end prices')
    sys.exit(0 if ok > 0.3 * len(keys) else 1)


if __name__ == '__main__':
    main()
