#!/usr/bin/env python3
"""Technical heatmap data for the H · ISI HARİTASI tab (BIST 100 and Nasdaq-100).

Runs on GitHub Actions (.github/workflows/heatmap.yml). Downloads ~14 months of daily OHLCV from Yahoo Finance
(yfinance; BIST tickers get the .IS suffix), computes the indicators below and writes data/heat_bist.txt and
data/heat_ndx.txt as ```tsv blocks the page reads. Universe = symbols already in those files (the scheduled
Claude update refreshes the component lists from Borsa MCP get_index_data).

Voting indicators (TradingView "Technical Ratings" rules, each −1/0/+1):
  trend group  : close vs SMA20, SMA50, SMA200; Supertrend(10,3) direction; ADX(14) with +DI/−DI
  oscillators  : RSI(14), Stochastic(14,3,3), CCI(20), MACD(12,26,9) vs signal, Momentum(10)
  rating       = (mean(trend votes) + mean(oscillator votes)) / 2   in [−1, 1]
Context only (not voted): Bollinger %B(20,2), relative volume (volume / 20-day average), distance from 52-week high,
ATR(14) as % of price, Williams %R(14), 1-day / 1-week / 1-month returns.
If fewer than 60% of a universe's symbols compute, the old file is kept and the script exits non-zero.
"""
import datetime as dt
import pathlib
import sys

import numpy as np
import pandas as pd

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
COLS = ['symbol', 'name', 'price', 'chg1d', 'chg1w', 'chg1m', 'rsi', 'macd', 'macd_signal', 'macd_hist', 'ma20', 'ma50', 'ma200',
        'stoch_k', 'stoch_d', 'cci', 'adx', 'pdi', 'mdi', 'mom10', 'supertrend', 'bbp', 'wr', 'relvol', 'hi52', 'atrp',
        'v_sma20', 'v_sma50', 'v_sma200', 'v_st', 'v_adx', 'v_rsi', 'v_stoch', 'v_cci', 'v_macd', 'v_mom', 'ma_rating', 'osc_rating', 'rating', 'trend']


def universe(fname):
    p = DATA / fname
    out = []
    if not p.exists():
        return out
    t = p.read_text(encoding='utf-8')
    if '```tsv' not in t:
        return out
    body = t.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')
    head = body[0].split('\t')
    for line in body[1:]:
        c = line.split('\t')
        if len(c) >= 2 and c[0]:
            out.append((c[0].strip(), c[head.index('name')].strip() if 'name' in head and head.index('name') < len(c) else c[0]))
    return out


def rma(s, n):
    return s.ewm(alpha=1 / n, adjust=False).mean()


def indicators(df):
    o, h, l, c, v = df['Open'], df['High'], df['Low'], df['Close'], df['Volume']
    r = {}
    r['ma20'], r['ma50'], r['ma200'] = c.rolling(20).mean(), c.rolling(50).mean(), c.rolling(200).mean()
    d = c.diff()
    rs = rma(d.clip(lower=0), 14) / rma((-d).clip(lower=0), 14)
    r['rsi'] = 100 - 100 / (1 + rs)
    e12, e26 = c.ewm(span=12, adjust=False).mean(), c.ewm(span=26, adjust=False).mean()
    r['macd'] = e12 - e26
    r['macd_signal'] = r['macd'].ewm(span=9, adjust=False).mean()
    r['macd_hist'] = r['macd'] - r['macd_signal']
    ll, hh = l.rolling(14).min(), h.rolling(14).max()
    raw_k = 100 * (c - ll) / (hh - ll)
    r['stoch_k'] = raw_k.rolling(3).mean()
    r['stoch_d'] = r['stoch_k'].rolling(3).mean()
    r['wr'] = -100 * (hh - c) / (hh - ll)
    tp = (h + l + c) / 3
    sma_tp = tp.rolling(20).mean()
    mad = tp.rolling(20).apply(lambda x: np.mean(np.abs(x - x.mean())), raw=True)
    r['cci'] = (tp - sma_tp) / (0.015 * mad)
    pc = c.shift()
    tr = pd.concat([h - l, (h - pc).abs(), (l - pc).abs()], axis=1).max(axis=1)
    atr = rma(tr, 14)
    up, dn = h.diff(), -l.diff()
    pdm = pd.Series(np.where((up > dn) & (up > 0), up, 0.0), index=c.index)
    mdm = pd.Series(np.where((dn > up) & (dn > 0), dn, 0.0), index=c.index)
    r['pdi'] = 100 * rma(pdm, 14) / atr
    r['mdi'] = 100 * rma(mdm, 14) / atr
    dx = 100 * (r['pdi'] - r['mdi']).abs() / (r['pdi'] + r['mdi'])
    r['adx'] = rma(dx, 14)
    r['mom10'] = c - c.shift(10)
    mid, sd = c.rolling(20).mean(), c.rolling(20).std(ddof=0)
    r['bbp'] = (c - (mid - 2 * sd)) / (4 * sd)
    r['relvol'] = v / v.rolling(20).mean().shift()
    r['atrp'] = 100 * atr / c
    # Supertrend(10, 3)
    atr10 = rma(tr, 10)
    hl2 = (h + l) / 2
    ub, lb = (hl2 + 3 * atr10).values, (hl2 - 3 * atr10).values
    cc = c.values
    fub, flb, dirn = ub.copy(), lb.copy(), np.ones(len(cc))
    for i in range(1, len(cc)):
        fub[i] = ub[i] if (ub[i] < fub[i - 1] or cc[i - 1] > fub[i - 1]) else fub[i - 1]
        flb[i] = lb[i] if (lb[i] > flb[i - 1] or cc[i - 1] < flb[i - 1]) else flb[i - 1]
        if dirn[i - 1] == 1 and cc[i] < flb[i]:
            dirn[i] = -1
        elif dirn[i - 1] == -1 and cc[i] > fub[i]:
            dirn[i] = 1
        else:
            dirn[i] = dirn[i - 1]
    r['supertrend'] = pd.Series(dirn, index=c.index)
    return r


def last(s, k=-1):
    try:
        v = float(s.iloc[k])
        return v if np.isfinite(v) else None
    except Exception:
        return None


def row(sym, name, df):
    df = df.dropna(subset=['Close'])
    if len(df) < 60:
        return None
    r = indicators(df)
    c = df['Close']
    px = last(c)
    o = {'symbol': sym, 'name': name, 'price': px}
    for k in ['rsi', 'macd', 'macd_signal', 'macd_hist', 'ma20', 'ma50', 'ma200', 'stoch_k', 'stoch_d', 'cci', 'adx', 'pdi', 'mdi', 'mom10', 'supertrend', 'bbp', 'wr', 'relvol', 'atrp']:
        o[k] = last(r[k])
    pct = lambda n: (px / last(c, -1 - n) - 1) * 100 if len(c) > n and last(c, -1 - n) else None
    o['chg1d'], o['chg1w'], o['chg1m'] = pct(1), pct(5), pct(21)
    hi = float(df['High'].tail(252).max())
    o['hi52'] = (px / hi - 1) * 100 if hi else None
    prev = lambda k: last(r[k], -2)
    sgn = lambda b_buy, b_sell: 1 if b_buy else (-1 if b_sell else 0)
    for k in ['ma20', 'ma50', 'ma200']:
        o['v_s' + k] = None if o[k] is None else (1 if px > o[k] else -1)
    o['v_st'] = None if o['supertrend'] is None else int(o['supertrend'])
    a, ap = o['adx'], prev('adx')
    o['v_adx'] = None if None in (a, ap, o['pdi'], o['mdi']) else sgn(o['pdi'] > o['mdi'] and a > 20 and a > ap, o['pdi'] < o['mdi'] and a > 20 and a < ap)
    rv, rp = o['rsi'], prev('rsi')
    o['v_rsi'] = None if None in (rv, rp) else sgn(rv < 30 and rv > rp, rv > 70 and rv < rp)
    k_, d_ = o['stoch_k'], o['stoch_d']
    o['v_stoch'] = None if None in (k_, d_) else sgn(k_ < 20 and d_ < 20 and k_ > d_, k_ > 80 and d_ > 80 and k_ < d_)
    cv, cp = o['cci'], prev('cci')
    o['v_cci'] = None if None in (cv, cp) else sgn(cv < -100 and cv > cp, cv > 100 and cv < cp)
    o['v_macd'] = None if None in (o['macd'], o['macd_signal']) else sgn(o['macd'] > o['macd_signal'], o['macd'] < o['macd_signal'])
    mv, mp = o['mom10'], prev('mom10')
    o['v_mom'] = None if None in (mv, mp) else sgn(mv > mp, mv < mp)
    ma_v = [o[k] for k in ['v_sma20', 'v_sma50', 'v_sma200', 'v_st', 'v_adx'] if o[k] is not None]
    os_v = [o[k] for k in ['v_rsi', 'v_stoch', 'v_cci', 'v_macd', 'v_mom'] if o[k] is not None]
    o['ma_rating'] = float(np.mean(ma_v)) if ma_v else None
    o['osc_rating'] = float(np.mean(os_v)) if os_v else None
    parts = [x for x in (o['ma_rating'], o['osc_rating']) if x is not None]
    o['rating'] = float(np.mean(parts)) if parts else None
    o['trend'] = 'yükseliş' if (o['ma50'] and o['ma200'] and px > o['ma50'] > o['ma200']) else ('düşüş' if (o['ma50'] and o['ma200'] and px < o['ma50'] < o['ma200']) else 'yatay')
    return o


def fmt(v):
    if v is None:
        return ''
    if isinstance(v, str):
        return v.replace('\t', ' ')
    if isinstance(v, (int, np.integer)):
        return str(int(v))
    return ('%.4f' % v).rstrip('0').rstrip('.') if abs(v) < 1e6 else '%.0f' % v


def write(fname, rows, label):
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    lines = ['## metadata', 'source: Yahoo Finance günlük OHLCV, göstergeler scripts/heatmap.py ile hesaplandı (TradingView Technical Ratings kuralları)',
             'universe: ' + label, 'updated: ' + now + ' Istanbul', '## data', '```tsv', '\t'.join(COLS)]
    lines += ['\t'.join(fmt(r.get(k)) for k in COLS) for r in rows]
    lines.append('```')
    (DATA / fname).write_text('\n'.join(lines) + '\n', encoding='utf-8')


def run(fname, suffix, label, download):
    uni = universe(fname)
    if not uni:
        print(fname, 'no universe'); return False
    tick = {s + suffix: (s, n) for s, n in uni}
    data = download(list(tick))
    rows = []
    for t, (s, n) in tick.items():
        try:
            df = data[t] if isinstance(data, dict) else data.xs(t, axis=1, level=0)
            o = row(s, n, df)
            if o:
                rows.append(o)
        except Exception as e:  # noqa: BLE001
            print('skip', t, e)
    print(fname, len(rows), '/', len(uni))
    if len(rows) < 0.6 * len(uni):
        return False
    write(fname, rows, label)
    return True


def yf_download(tickers):
    import yfinance as yf
    return yf.download(tickers, period='15mo', interval='1d', group_by='ticker', auto_adjust=True, threads=True, progress=False)


if __name__ == '__main__':
    # `heatmap.py bist`, `heatmap.py ndx` or no argument for both
    want = set(a.lower() for a in sys.argv[1:]) or {'bist', 'ndx'}
    oks = []
    if 'bist' in want:
        oks.append(run('heat_bist.txt', '.IS', 'BIST 100', yf_download))
    if 'ndx' in want:
        oks.append(run('heat_ndx.txt', '', 'Nasdaq-100', yf_download))
    sys.exit(0 if any(oks) else 1)
