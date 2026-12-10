#!/usr/bin/env python3
"""Market files that used to be refreshed by hand with Borsa MCP (UPDATE.md §2 and §7). Runs on GitHub Actions (feeds.yml).

  usd, gold_hist                daily OHLC, 3 months            borsapy FX (same source as Borsa MCP)
  xu100_daily, xu100_hist, bist XU100 daily / weekly / summary  borsapy Index
  gainers, losers               BIST 100 stocks moving ≥ 3 %    yfinance (universe = heat_bist.txt)
  nav_h                         shipping names, weekly closes  yfinance
  etr*, wir*, b30r*, pmr*, pmrt return tables per window        yfinance (+ USD/TRY for the currency leg)
  bsa*                          sector-index base closes        borsapy Index
Every file keeps its layout; a file whose data cannot be built is left untouched. `python3 scripts/market.py usd xu100 returns` runs only those parts (usd, gold_hist, xu100, movers, nav_h, returns, bsa).
"""
import datetime as dt
import glob
import json
import math
import os
import re
import sys

import pandas as pd

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
TZ = dt.timezone(dt.timedelta(hours=3))
TODAY = dt.datetime.now(TZ).date()
ONLY = set(sys.argv[1:])


def want(name):
    return not ONLY or name in ONLY or any(name.startswith(o) for o in ONLY)


def num(v, nd=4):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return ''
    if not math.isfinite(f):
        return ''
    if f == int(f) and abs(f) >= 1e5:
        return str(int(f))
    return ('%.*f' % (nd, f)).rstrip('0').rstrip('.')


def read(name):
    return open(os.path.join(D, name + '.txt'), encoding='utf-8').read()


def write(name, text):
    open(os.path.join(D, name + '.txt'), 'w', encoding='utf-8').write(text)


def meta_block(txt):
    m = re.search(r'^## metadata\n(.*?)(?=^## )', txt, re.M | re.S)
    lines = m.group(1).rstrip('\n').split('\n') if m else []
    return [l for l in lines if l.strip()]


def set_meta(lines, **kv):
    out, seen = [], set()
    for l in lines:
        k = l.split(':', 1)[0]
        if k in kv:
            out.append(f'{k}: {kv[k]}'); seen.add(k)
        else:
            out.append(l)
    out += [f'{k}: {v}' for k, v in kv.items() if k not in seen]
    return out


def stamp():
    return dt.datetime.utcnow().isoformat()


def tsv_section(meta, sect, cols, rows, tail=''):
    body = '\n'.join('\t'.join(r) for r in rows)
    return '## metadata\n' + '\n'.join(meta) + f'\n## {sect}\n```tsv\n' + '\t'.join(cols) + '\n' + body + '\n```\n' + tail


def run(label, fn):
    if not want(label):
        return
    try:
        print(label, fn())
    except Exception as e:  # noqa: BLE001
        print(label, 'HATA', str(e)[:200])


def ohlc(df):
    df = df.rename(columns=str.title)
    return df[[c for c in ('Open', 'High', 'Low', 'Close', 'Volume') if c in df.columns]].dropna(subset=['Close'])


# ---------- borsapy: FX and XU100 ----------
def fx_hist(name, sym):
    import borsapy as bp
    df = ohlc(bp.FX(sym).history(period='3mo'))
    if len(df) < 20:
        raise RuntimeError('az veri')
    rows = [[pd.Timestamp(i).strftime('%Y-%m-%d'), num(r.Open), num(r.High), num(r.Low), num(r.Close)] for i, r in df.iterrows()]
    meta = set_meta(meta_block(read(name)), timestamp=stamp())
    write(name, tsv_section(meta, 'data', ['date', 'open', 'high', 'low', 'close'], rows))
    return f'{len(rows)} gün, son {rows[-1][0]} {rows[-1][4]}'


def xu100():
    import borsapy as bp
    ix = bp.Index('XU100')
    df = ohlc(ix.history(start=(TODAY - dt.timedelta(days=100)).isoformat()))
    if len(df) < 20:
        raise RuntimeError('az veri')
    df.index = pd.to_datetime(df.index).tz_localize(None).normalize()
    out = []
    d1 = df[df.index >= pd.Timestamp(TODAY - dt.timedelta(days=34))]
    rows = [[i.strftime('%Y-%m-%dT00:00:00'), num(r.Open, 2), num(r.High, 2), num(r.Low, 2), num(r.Close, 2), num(r.Volume, 0)] for i, r in d1.iterrows()]
    meta = set_meta(meta_block(read('xu100_daily')), timestamp=stamp(), start_date=rows[0][0][:10], end_date=TODAY.isoformat())
    write('xu100_daily', tsv_section(meta, 'data', ['date', 'open', 'high', 'low', 'close', 'volume'], rows))
    out.append(f'daily {len(rows)}')
    w = df.resample('W-FRI').agg({'Open': 'first', 'High': 'max', 'Low': 'min', 'Close': 'last', 'Volume': 'sum'}).dropna(subset=['Close'])
    wrows = [[i.strftime('%Y-%m-%dT00:00:00'), num(r.Open, 2), num(r.High, 2), num(r.Low, 2), num(r.Close, 2), num(r.Volume, 0)] for i, r in w.tail(14).iterrows()]
    meta = set_meta(meta_block(read('xu100_hist')), timestamp=stamp(), start_date=(TODAY - dt.timedelta(days=94)).isoformat(), end_date=TODAY.isoformat())
    write('xu100_hist', tsv_section(meta, 'data', ['date', 'open', 'high', 'low', 'close', 'volume'], wrows))
    out.append(f'weekly {len(wrows)}')
    try:
        q = ix.info
        last = q.get('last') or q.get('price') or float(df.Close.iloc[-1])
        prev = q.get('close') or q.get('previous_close') or (float(df.Close.iloc[-2]) if len(df) > 1 else None)
        chg = q.get('change') if q.get('change') is not None else (last - prev if prev else None)
        pct = q.get('change_percent') if q.get('change_percent') is not None else (chg / prev * 100 if prev else None)
        blk = {'code': 'XU100', 'name': 'BIST 100', 'market': 'bist', 'value': num(last, 2), 'change': num(chg, 2), 'change_percent': num(pct, 2),
               'open': num(q.get('open'), 2), 'high': num(q.get('high'), 2), 'low': num(q.get('low'), 2), 'previous_close': num(prev, 2), 'volume': num(q.get('volume'), 0)}
        meta = set_meta(meta_block(read('bist')), timestamp=stamp())
        write('bist', '## metadata\n' + '\n'.join(meta) + '\n## index\n' + ''.join(f'{k}: {v}\n' for k, v in blk.items()))
        out.append(f'bist {blk["value"]} ({blk["change_percent"]}%)')
    except Exception as e:  # noqa: BLE001
        out.append(f'bist HATA {e}')
    return ', '.join(out)


# ---------- yfinance ----------
_YF = {}


def closes(tickers, period='2y'):
    import yfinance as yf
    need = [t for t in tickers if t not in _YF]
    if need:
        df = yf.download(need, period=period, interval='1d', auto_adjust=True, progress=False, group_by='ticker', threads=True)
        for t in need:
            try:
                s = (df[t]['Close'] if isinstance(df.columns, pd.MultiIndex) else df['Close']).dropna()
                s.index = pd.to_datetime(s.index).tz_localize(None).normalize()
                _YF[t] = s
            except Exception:  # noqa: BLE001
                _YF[t] = pd.Series(dtype=float)
    return {t: _YF.get(t, pd.Series(dtype=float)) for t in tickers}


def movers():
    import yfinance as yf
    txt = read('heat_bist')
    body = txt.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')
    syms = [l.split('\t')[0] for l in body[1:] if l.strip()]
    df = yf.download([s + '.IS' for s in syms], period='10d', interval='1d', auto_adjust=False, progress=False, group_by='ticker', threads=True)
    rec = []
    for s in syms:
        try:
            x = df[s + '.IS'].dropna(subset=['Close'])
            if len(x) < 2:
                continue
            c, p = float(x.Close.iloc[-1]), float(x.Close.iloc[-2])
            rec.append((s, c, (c / p - 1) * 100, float(x.Volume.iloc[-1])))
        except Exception:  # noqa: BLE001
            continue
    if len(rec) < 50:
        raise RuntimeError(f'yalnız {len(rec)} hisse')
    out = []
    for name, preset, sel in (('gainers', 'big_gainers', lambda r: r[2] >= 3), ('losers', 'big_losers', lambda r: r[2] <= -3)):
        rows = sorted([r for r in rec if sel(r)], key=lambda r: r[2], reverse=(name == 'gainers'))
        meta = set_meta(meta_block(read(name)), timestamp=stamp(), source='yfinance')
        tsv = [[r[0], r[0], num(r[1], 2), num(r[2], 2), num(r[3], 0), '{}'] for r in rows]
        write(name, tsv_section(meta, 'stocks', ['symbol', 'name', 'close', 'change', 'volume', 'additional_indicators'], tsv, f'total_count: {len(tsv)}\n'))
        out.append(f'{name} {len(tsv)}')
    return ', '.join(out) + f' / {len(rec)} hisse'


def nav_h(name='nav_h'):
    txt = read(name)
    syms = [x.strip() for x in re.search(r'^symbols: *(.+)$', txt, re.M).group(1).split(',')]
    start = TODAY - dt.timedelta(days=365)
    cl = closes(syms)
    rows = []
    for s in syms:
        c = cl[s][cl[s].index >= pd.Timestamp(start)]
        if len(c) < 20:
            continue
        iso = c.index.isocalendar()  # last close of each ISO week (the page's 1M / 3M / 1Y changes read these points)
        pts = [c.index[0]] + list(c.groupby([iso.year.values, iso.week.values]).apply(lambda x: x.index[-1]))
        pts = sorted(set(pts))
        data = [{'date': p.strftime('%Y-%m-%d'), 'close': round(float(c[p]), 4)} for p in pts]
        rows.append([s, data[0]['date'], data[-1]['date'], json.dumps(data, ensure_ascii=False), str(len(data)), '1wk'])
    if not rows:
        raise RuntimeError('veri yok')
    meta = set_meta(meta_block(txt), timestamp=stamp(), source='yfinance')
    write(name, tsv_section(meta, 'data', ['symbol', 'start_date', 'end_date', 'data', 'data_points', 'bar_interval'], rows))
    return f'{len(rows)} sembol'


def win_start(w):
    if w == '1w':
        return TODAY - dt.timedelta(days=7)
    if w == 'ytd':
        return dt.date(TODAY.year - 1, 12, 31)
    months = {'1m': 1, '3m': 3, '1y': 12}[w]
    y, m = TODAY.year, TODAY.month - months
    while m <= 0:
        m += 12; y -= 1
    return dt.date(y, m, min(TODAY.day, 28))


def at_or_before(s, d):
    s = s[s.index <= pd.Timestamp(d)]
    return (s.index[-1], float(s.iloc[-1])) if len(s) else (None, None)


def returns_tables():
    files = sorted(glob.glob(os.path.join(D, '*.txt')))
    files = [os.path.basename(f)[:-4] for f in files if re.fullmatch(r'(etr\d|wir\d|b30r\d|pmr\d|pmrt)_(1w|1m|3m|ytd|1y)', os.path.basename(f)[:-4])]
    plan, tick = {}, {'USDTRY=X'}
    for f in files:
        txt = read(f)
        m = re.search(r'^resolved: *(.+)$', txt, re.M)
        if m:
            assets = [tuple(x.strip().split('=')) for x in m.group(1).split(',') if '=' in x]
        else:
            body = txt.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')[1:]
            assets = [(l.split('\t')[0], l.split('\t')[1]) for l in body if l.strip()]
        plan[f] = assets
        for a, mk in assets:
            tick.add(a + '.IS' if mk == 'bist' else a)
    cl = closes(sorted(tick))
    fx = cl['USDTRY=X']
    done = 0
    for f, assets in plan.items():
        w = f.split('_')[1]
        st = win_start(w)
        rows = []
        for a, mk in assets:
            s = cl[a + '.IS' if mk == 'bist' else a]
            if len(s) < 5:
                continue
            d0, p0 = at_or_before(s, st)
            d1, p1 = s.index[-1], float(s.iloc[-1])
            _, f0 = at_or_before(fx, d0) if d0 is not None else (None, None)
            _, f1 = at_or_before(fx, d1)
            if not (p0 and p1 and f0 and f1):
                continue
            fxr = f1 / f0
            if mk == 'bist':
                rt = p1 / p0 - 1; ru = (1 + rt) / fxr - 1; cur = 'TRY'
            else:
                ru = p1 / p0 - 1; rt = (1 + ru) * fxr - 1; cur = 'USD'
            rows.append([a, mk, cur, 'last', d0.strftime('%Y-%m-%d'), d1.strftime('%Y-%m-%d'), num(p0), num(p1), num(rt), num(ru)])
        if len(rows) < max(1, len(assets) // 2):
            print('  ', f, f'yalnız {len(rows)}/{len(assets)}; atlandı')
            continue
        rows.sort(key=lambda r: float(r[8] or -9), reverse=True)
        txt = read(f)
        meta = set_meta(meta_block(txt), window=f'{st.isoformat()} .. {TODAY.isoformat()}')
        cols = ['asset', 'market', 'currency', 'price_basis', 'start_date', 'end_date', 'start_price', 'end_price', 'return_try', 'return_usd']
        note = re.search(r'^> .*$', txt, re.M)
        write(f, tsv_section(meta, 'comparison', cols, rows, (note.group(0) if note else '')))
        done += 1
    return f'{done}/{len(plan)} tablo'


def sector_bases():
    import borsapy as bp
    files = [os.path.basename(f)[:-4] for f in sorted(glob.glob(os.path.join(D, 'bsa*_*.txt')))]
    hist, done = {}, 0
    for f in files:
        txt = read(f)
        body = txt.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')
        syms = [l.split('\t')[0] for l in body[1:] if l.strip()]
        base = win_start(f.split('_')[1])
        rows = []
        for s in syms:
            try:
                if s not in hist:
                    h = ohlc(bp.Index(s).history(start=(TODAY - dt.timedelta(days=400)).isoformat()))
                    h.index = pd.to_datetime(h.index).tz_localize(None).normalize()
                    hist[s] = h.Close
                c = hist[s][hist[s].index <= pd.Timestamp(base)].tail(2)
                if len(c) < 1:
                    continue
                data = [{'date': i.strftime('%Y-%m-%d'), 'close': round(float(v), 2)} for i, v in c.items()]
                rows.append([s, data[0]['date'], data[-1]['date'], json.dumps(data, ensure_ascii=False), str(len(data))])
            except Exception as e:  # noqa: BLE001
                print('  ', f, s, str(e)[:80])
        if len(rows) < max(1, len(syms) // 2):
            print('  ', f, f'yalnız {len(rows)}/{len(syms)}; atlandı')
            continue
        meta = meta_block(txt)
        write(f, tsv_section(meta, 'data', ['symbol', 'start_date', 'end_date', 'data', 'data_points'], rows))
        done += 1
    return f'{done}/{len(files)} dosya'


def main():
    run('usd', lambda: fx_hist('usd', 'USD'))
    run('gold_hist', lambda: fx_hist('gold_hist', 'gram-altin'))
    run('xu100', xu100)
    run('movers', movers)
    run('nav_h', nav_h)
    run('returns', returns_tables)
    run('bsa', sector_bases)


if __name__ == '__main__':
    main()
