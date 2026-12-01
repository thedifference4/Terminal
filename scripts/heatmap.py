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
import re
import sys

import numpy as np
import pandas as pd

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
COLS = ['symbol', 'name', 'price', 'chg1d', 'chg1w', 'chg1m', 'rsi', 'macd', 'macd_signal', 'macd_hist', 'ma20', 'ma50', 'ma200',
        'stoch_k', 'stoch_d', 'cci', 'adx', 'pdi', 'mdi', 'mom10', 'supertrend', 'bbp', 'wr', 'relvol', 'hi52', 'atrp',
        'ichimoku', 'psar', 'mfi', 'cross',
        'v_sma20', 'v_sma50', 'v_sma200', 'v_st', 'v_adx', 'v_ichi', 'v_psar', 'v_rsi', 'v_stoch', 'v_cci', 'v_macd', 'v_mom', 'v_mfi', 'v_obv',
        'ma_rating', 'osc_rating', 'rating', 'trend']


UNI = {'heat_bist.txt': 'uni_bist.txt', 'heat_ndx.txt': 'uni_ndx.txt', 'heat_bistx.txt': 'uni_bistx.txt', 'heat_usx.txt': 'uni_usx.txt'}
MIN_UNI = {'heat_bist.txt': 90, 'heat_ndx.txt': 95, 'heat_bistx.txt': 300, 'heat_usx.txt': 300}


def fetch_components(fname):
    """Current index members: BIST 100 from borsapy (Borsa İstanbul list), Nasdaq-100 from Wikipedia's component table."""
    if fname in ('heat_bist.txt', 'heat_bistx.txt'):
        import borsapy as bp
        comp = bp.Index('XU100' if fname == 'heat_bist.txt' else 'XTUMY').components  # XTUMY = BIST Tüm-100
        out = [(str(c.get('symbol', '')).strip().upper(), str(c.get('name') or c.get('symbol') or '').strip()) for c in comp]
        return [(s, n) for s, n in out if re.fullmatch(r'[A-Z0-9]{3,6}', s)]
    import requests
    from bs4 import BeautifulSoup
    ua = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'}
    urls = ('https://www.slickcharts.com/nasdaq100', 'https://en.wikipedia.org/wiki/Nasdaq-100')
    if fname == 'heat_usx.txt':  # S&P 500 members (Nasdaq-100 removed later) plus Yahoo's most-active screens
        urls = ('https://www.slickcharts.com/sp500',)
    for url in urls:
        try:
            r = requests.get(url, headers=ua, timeout=30)
            r.raise_for_status()
        except Exception as e:  # noqa: BLE001
            print('  ', url, str(e)[:80]); continue
        best = []
        for tb in BeautifulSoup(r.text, 'html.parser').find_all('table'):
            first = tb.find('tr')
            if first is None:
                continue
            hdr = [th.get_text(' ', strip=True).lower() for th in first.find_all(['th', 'td'])]
            ti = next((i for i, x in enumerate(hdr) if x in ('ticker', 'symbol') or x.startswith('ticker') or x.startswith('symbol')), None)
            if ti is None:
                continue
            ni = next((i for i, x in enumerate(hdr) if 'company' in x or 'security' in x or x == 'name'), None)
            rows = []
            for tr in tb.find_all('tr')[1:]:
                c = [td.get_text(' ', strip=True) for td in tr.find_all(['td', 'th'])]
                if len(c) > ti and re.fullmatch(r'[A-Z]{1,5}', c[ti]):
                    rows.append((c[ti], c[ni] if ni is not None and ni < len(c) else c[ti]))
            if len(rows) > len(best):
                best = rows
        print('  ', url, len(best))
        if fname == 'heat_usx.txt':
            if len(best) >= 400:
                return best
            continue
        if len(best) >= 95:
            return best
    return []


def universe_list(fname):
    """Index members, refreshed once a day; falls back to the cached list, then to the symbols in the heat file."""
    up = DATA / UNI[fname]
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d')
    cached, stamp = [], ''
    if up.exists():
        for line in up.read_text(encoding='utf-8').splitlines():
            if line.startswith('updated:'):
                stamp = line.split(':', 1)[1].strip()
            elif '\t' in line and not line.startswith('symbol'):
                s_, n_ = line.split('\t', 1)
                cached.append((s_, n_))
    if stamp != today or not cached:
        try:
            comp = fetch_components(fname)
            if len(comp) >= MIN_UNI[fname]:
                names = dict(universe(fname))
                comp = [(s_, names.get(s_) or n_) for s_, n_ in comp]
                up.write_text('updated: ' + today + '\n' + 'symbol\tname\n' + ''.join(f'{a}\t{b}\n' for a, b in comp), encoding='utf-8')
                print(fname, 'universe refreshed:', len(comp))
                return comp
            print(fname, 'component list too short:', len(comp))
        except Exception as e:  # noqa: BLE001
            print(fname, 'components failed:', str(e)[:120])
    if not cached:  # keep today's file symbols as the universe so a failed download cannot shrink it
        cached = universe(fname)
        if cached:
            up.write_text('updated: \n' + 'symbol\tname\n' + ''.join(f'{a}\t{b}\n' for a, b in cached), encoding='utf-8')
    return cached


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
    # Ichimoku (9, 26, 52): cloud plotted 26 bars ahead, so today's cloud = spans computed 26 bars ago
    mid_hl = lambda n: (h.rolling(n).max() + l.rolling(n).min()) / 2
    r['tenkan'], r['kijun'] = mid_hl(9), mid_hl(26)
    span_a, span_b = ((r['tenkan'] + r['kijun']) / 2).shift(26), mid_hl(52).shift(26)
    r['cloud_top'], r['cloud_bot'] = np.maximum(span_a, span_b), np.minimum(span_a, span_b)
    # Parabolic SAR (0.02, step 0.02, max 0.2)
    hv, lv = h.values, l.values
    sar, up_, af, ep = np.full(len(cc), np.nan), True, 0.02, hv[0]
    if len(cc) > 1:
        sar[0] = lv[0]
        for i in range(1, len(cc)):
            prev_sar = sar[i - 1]
            sar[i] = prev_sar + af * (ep - prev_sar)
            if up_:
                sar[i] = min(sar[i], lv[i - 1], lv[i - 2] if i > 1 else lv[i - 1])
                if lv[i] < sar[i]:
                    up_, sar[i], ep, af = False, ep, lv[i], 0.02
                elif hv[i] > ep:
                    ep, af = hv[i], min(af + 0.02, 0.2)
            else:
                sar[i] = max(sar[i], hv[i - 1], hv[i - 2] if i > 1 else hv[i - 1])
                if hv[i] > sar[i]:
                    up_, sar[i], ep, af = True, ep, hv[i], 0.02
                elif lv[i] < ep:
                    ep, af = lv[i], min(af + 0.02, 0.2)
    r['psar'] = pd.Series(sar, index=c.index)
    # Money Flow Index (14)
    mf = tp * v
    pos = mf.where(tp > tp.shift(), 0.0).rolling(14).sum()
    neg = mf.where(tp < tp.shift(), 0.0).rolling(14).sum()
    r['mfi'] = 100 - 100 / (1 + pos / neg.replace(0, np.nan))
    # On-Balance Volume vs its 20-day average
    obv = (np.sign(c.diff()).fillna(0) * v).cumsum()
    r['obv'], r['obv_ma'] = obv, obv.rolling(20).mean()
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
    tk, kj, ct, cb = last(r['tenkan']), last(r['kijun']), last(r['cloud_top']), last(r['cloud_bot'])
    o['ichimoku'] = None if None in (ct, cb) else (1 if px > ct else (-1 if px < cb else 0))
    o['v_ichi'] = None if None in (tk, kj, ct, cb) else sgn(px > ct and tk > kj, px < cb and tk < kj)
    ps = last(r['psar'])
    o['psar'] = ps
    o['v_psar'] = None if ps is None else (1 if px > ps else -1)
    fv, fp = last(r['mfi']), prev('mfi')
    o['mfi'] = fv
    o['v_mfi'] = None if None in (fv, fp) else sgn(fv < 20 and fv > fp, fv > 80 and fv < fp)
    ob, obm = last(r['obv']), last(r['obv_ma'])
    o['v_obv'] = None if None in (ob, obm) else (1 if ob > obm else (-1 if ob < obm else 0))
    # golden / death cross of SMA50 and SMA200 within the last 10 sessions
    d50 = (r['ma50'] - r['ma200']).dropna().tail(11)
    o['cross'] = ''
    if len(d50) == 11:
        sg = np.sign(d50.values)
        if sg[-1] > 0 and (sg[:-1] < 0).any():
            o['cross'] = 'golden'
        elif sg[-1] < 0 and (sg[:-1] > 0).any():
            o['cross'] = 'death'
    ma_v = [o[k] for k in ['v_sma20', 'v_sma50', 'v_sma200', 'v_st', 'v_adx', 'v_ichi', 'v_psar'] if o[k] is not None]
    os_v = [o[k] for k in ['v_rsi', 'v_stoch', 'v_cci', 'v_macd', 'v_mom', 'v_mfi', 'v_obv'] if o[k] is not None]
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


def write(fname, rows, label, extra=()):
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%Y-%m-%d %H:%M')
    lines = ['## metadata', 'source: Yahoo Finance günlük OHLCV, göstergeler scripts/heatmap.py ile hesaplandı (TradingView Technical Ratings kuralları)',
             'universe: ' + label, 'updated: ' + now + ' Istanbul', '## data', '```tsv', '\t'.join(list(COLS) + list(extra))]
    lines += ['\t'.join(fmt(r.get(k)) for k in list(COLS) + list(extra)) for r in rows]
    lines.append('```')
    (DATA / fname).write_text('\n'.join(lines) + '\n', encoding='utf-8')


def run(fname, suffix, label, download):
    uni = universe_list(fname)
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


SCAN = {  # outside-index volume leaders: relative volume, turnover and price floors, how many to keep
    'heat_bistx.txt': {'suffix': '.IS', 'label': 'BIST 100 dışı · hacimle öne çıkanlar', 'inside': 'heat_bist.txt', 'relvol': 2.0, 'turnover': 50e6, 'price': 1.0, 'top': 30},
    'heat_usx.txt': {'suffix': '', 'label': 'Nasdaq-100 dışı ABD · hacimle öne çıkanlar', 'inside': 'heat_ndx.txt', 'relvol': 2.0, 'turnover': 50e6, 'price': 2.0, 'top': 30},
}


def us_movers():
    """Yahoo's most-active / gainers / losers screens (any US listing), if this yfinance version has them."""
    out = []
    try:
        import yfinance as yf
        for q in ('most_actives', 'day_gainers', 'day_losers'):
            try:
                res = yf.screen(q, count=100)
                out += [(x['symbol'], x.get('shortName') or x.get('longName') or x['symbol']) for x in res.get('quotes', []) if x.get('symbol')]
            except Exception as e:  # noqa: BLE001
                print('  screen', q, str(e)[:80])
    except Exception:  # noqa: BLE001
        pass
    return out


def fresh(fname, minutes):
    p = DATA / fname
    if not p.exists():
        return False
    m = re.search(r'^updated: (\d{4}-\d{2}-\d{2} \d{2}:\d{2})', p.read_text(encoding='utf-8'), re.M)
    if not m:
        return False
    t = dt.datetime.strptime(m.group(1), '%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone(dt.timedelta(hours=3)))
    return (dt.datetime.now(dt.timezone(dt.timedelta(hours=3))) - t).total_seconds() < minutes * 60


def run_scan(fname, download, force=False):
    cfg = SCAN[fname]
    if not force and fresh(fname, 50):  # hourly is enough for a scan of ~500 stocks
        print(fname, 'fresh, skipped'); return True
    inside = {s_ for s_, _ in universe(cfg['inside'])} | {s_ for s_, _ in universe_list(cfg['inside'])}
    uni = dict(universe_list(fname))
    if fname == 'heat_usx.txt':
        for s_, n_ in us_movers():
            uni.setdefault(s_, n_)
    uni = {s_: n_ for s_, n_ in uni.items() if s_ not in inside and re.fullmatch(r'[A-Z0-9.\-]{1,7}', s_)}
    if not uni:
        print(fname, 'no universe'); return False
    tick = {(s_.replace('.', '-') if not cfg['suffix'] else s_) + cfg['suffix']: (s_, n_) for s_, n_ in uni.items()}
    data = download(list(tick))
    # during the session compare today's volume with the share of a normal day that has elapsed (floor 25 %)
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3)))
    o_, c_ = ((10, 0), (18, 10)) if fname == 'heat_bistx.txt' else ((16, 30), (23, 0))
    t0, t1 = now.replace(hour=o_[0], minute=o_[1], second=0), now.replace(hour=c_[0], minute=c_[1], second=0)
    frac = 1.0 if not (t0 <= now <= t1) else max(0.25, (now - t0).total_seconds() / (t1 - t0).total_seconds())
    print(fname, f'session fraction {frac:.2f}')
    cand = []
    for t, (s_, n_) in tick.items():
        try:
            df = (data[t] if isinstance(data, dict) else data.xs(t, axis=1, level=0)).dropna(subset=['Close'])
            if len(df) < 60:
                continue
            c, v = df['Close'], df['Volume']
            px, vol = float(c.iloc[-1]), float(v.iloc[-1])
            avg = float(v.iloc[-21:-1].mean())
            if not avg or px < cfg['price']:
                continue
            rv, turn = vol / (avg * frac), px * vol
            if rv >= cfg['relvol'] and turn >= cfg['turnover'] * frac:
                cand.append((rv, s_, n_, df, turn))
        except Exception:  # noqa: BLE001
            continue
    cand.sort(key=lambda x: x[0], reverse=True)
    rows = []  # x[0] is the session-adjusted relative volume
    for rv, s_, n_, df, turn in cand[:cfg['top']]:
        o = row(s_, n_, df)
        if o:
            o['turnover'], o['relvol_adj'] = turn, rv
            rows.append(o)
    print(fname, f'{len(tick)} hisse tarandı, {len(cand)} aday, {len(rows)} yazıldı')
    if len(tick) < 0.5 * len(uni):
        return False
    write(fname, rows, cfg['label'], extra=['turnover', 'relvol_adj'])
    return True


def yf_download(tickers):
    import yfinance as yf
    return yf.download(tickers, period='15mo', interval='1d', group_by='ticker', auto_adjust=True, threads=True, progress=False)


if __name__ == '__main__':
    # `heatmap.py bist ndx bistx usx [force]`; no argument = bist + ndx
    want = set(a.lower() for a in sys.argv[1:]) or {'bist', 'ndx'}
    oks = []
    if 'bist' in want:
        oks.append(run('heat_bist.txt', '.IS', 'BIST 100', yf_download))
    if 'ndx' in want:
        oks.append(run('heat_ndx.txt', '', 'Nasdaq-100', yf_download))
    force = 'force' in want
    if 'bistx' in want:
        oks.append(run_scan('heat_bistx.txt', yf_download, force))
    if 'usx' in want:
        oks.append(run_scan('heat_usx.txt', yf_download, force))
    sys.exit(0 if any(oks) else 1)
