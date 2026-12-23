#!/usr/bin/env python3
"""Anlık fiyat dosyalarını (UPDATE.md bölüm 1) Borsa MCP get_quote biçiminde yfinance'tan yeniler.

Her dosyanın `market:` ve `symbols:` satırları çağrının kendisidir. Hata veren dosyaya dokunulmaz.
fx.txt: yfinance kurları (gram-altin = GC=F * USDTRY / 31.1035). crypto.txt: Coinbase ticker.
"""
import datetime as dt, os, re, sys, time
import requests, yfinance as yf

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
FILES = ('b30q1 b30q2 b30q3 bsq1 bsq2 cmc_bz cmc_cl cmc_ng cmq1 cmq2 cmq3 crypto etq1 etq2 etq3 etq4 etq5 etq6 futq futs1 futs2 '
         'futs_spot fx fxq1 fxq2 gq1 gq2 gq3 kq pmq1 pmq2 pmq3 pmqt struct us_quotes usmm volq1 volq2 wiq1 wiq2 wiq3 '
         'bist_quotes nav_q').split()
COLS = ['symbol', 'name', 'market', 'currency', 'current_price', 'prev_close', 'volume', 'market_cap', 'pe_ratio', 'pb_ratio',
        'dividend_yield', 'week_52_high', 'week_52_low', 'avg_volume']
FULL = os.environ.get('QUOTES_FULL') == '1'  # hourly (feeds.yml): PRIVATE tab files symbol by symbol, for roe and beta
EXTRA = ['roe', 'beta', 'forward_pe']  # only for the PRIVATE tab files (pm*); other files keep their layout


def num(v, nd=4):
    if v is None: return ''
    try: f = float(v)
    except (TypeError, ValueError): return ''
    if f != f: return ''
    if f == int(f) and abs(f) > 1e3: return str(int(f))
    return ('%.*f' % (nd, f)).rstrip('0').rstrip('.')


def header(market, syms, src, ok, bad):
    ts = dt.datetime.utcnow().isoformat()
    return (f"## metadata\nmarket: {market}\nsymbols: {', '.join(syms)}\ntimestamp: {ts}\nsource: {src}\n"
            f"successful_count: {ok}\nfailed_count: {bad}\n## data\n```tsv\n")


BATCH = {}  # Yahoo ticker -> quote dict, filled once per run


def load_batch(tickers):
    """All quotes in a few calls of 50 symbols (one call per symbol took over 3 minutes for ~360 symbols). Whatever is
    missing here is fetched symbol by symbol as before."""
    try:
        from yfinance.data import YfData
        yd = YfData()
    except Exception as e:  # noqa: BLE001
        print('batch quotes unavailable:', e, file=sys.stderr); return
    ts = sorted(set(tickers))
    for i in range(0, len(ts), 50):
        try:
            r = yd.get('https://query1.finance.yahoo.com/v7/finance/quote', params={'symbols': ','.join(ts[i:i + 50]), 'formatted': 'false'}, timeout=20)
            for q in r.json()['quoteResponse']['result']:
                BATCH[q['symbol']] = q
        except Exception as e:  # noqa: BLE001
            print('batch', i, str(e)[:150], file=sys.stderr)
        time.sleep(0.3)
    print('batch quotes:', len(BATCH), '/', len(ts))


def previous(path):
    """symbol -> row of the file as it is now (return on equity and beta are only in the slow per-symbol call)"""
    try:
        ls = open(path, encoding='utf-8').read().split('```tsv\n', 1)[1].split('```', 1)[0].strip().split('\n')
        h = ls[0].split('\t'); return {r[0]: dict(zip(h, r)) for r in (l.split('\t') for l in ls[1:])}
    except Exception:  # noqa: BLE001
        return {}


def batch_row(market, s, q, old):
    return {
        'symbol': s, 'name': s if market == 'bist' else (q.get('shortName') or q.get('longName') or s), 'market': market,
        'currency': q.get('currency') or '', 'current_price': num(q['regularMarketPrice']), 'prev_close': num(q.get('regularMarketPreviousClose')) if s.endswith('=X') or s.startswith('^') or '.' in s else '', 'volume': num(q.get('regularMarketVolume'), 0),
        'market_cap': num(q.get('marketCap'), 0) if q.get('quoteType') == 'EQUITY' else '', 'pe_ratio': num(q.get('trailingPE'), 2),
        'pb_ratio': num(q.get('priceToBook'), 2), 'dividend_yield': num(q.get('dividendYield'), 2),
        # the batch answer has a 0 for the 52-week low of some indices and futures (VIX): keep the last good value
        'week_52_high': num(q.get('fiftyTwoWeekHigh') or old.get('week_52_high')), 'week_52_low': num(q.get('fiftyTwoWeekLow') or old.get('week_52_low')),
        'avg_volume': '' if market == 'bist' else num(q.get('averageDailyVolume3Month'), 0),
        'roe': old.get('roe', ''), 'beta': old.get('beta', ''), 'forward_pe': num(q.get('forwardPE'), 2)}


def stock_rows(market, syms, extra=False, old=None):
    rows = []
    for s in syms:
        t = s + '.IS' if market == 'bist' else s
        q = BATCH.get(t)
        if q and q.get('regularMarketPrice') is not None and not (extra and FULL):
            rows.append(batch_row(market, s, q, (old or {}).get(s, {}))); continue
        try:
            tk = yf.Ticker(t); fi = tk.fast_info
            try: info = tk.info or {}
            except Exception: info = {}
            px = info.get('regularMarketPrice') or fi.get('lastPrice')
            if px is None: continue
            dy = info.get('dividendYield')
            rows.append({
                'symbol': s, 'name': s if market == 'bist' else (info.get('shortName') or info.get('longName') or s),
                'market': market, 'currency': info.get('currency') or fi.get('currency') or '',
                'current_price': num(px), 'volume': num(info.get('regularMarketVolume') or fi.get('lastVolume'), 0),
                'market_cap': num(info.get('marketCap'), 0), 'pe_ratio': num(info.get('trailingPE'), 2),
                'pb_ratio': num(info.get('priceToBook'), 2), 'dividend_yield': num(dy, 2),
                'week_52_high': num(info.get('fiftyTwoWeekHigh') or fi.get('yearHigh')),
                'week_52_low': num(info.get('fiftyTwoWeekLow') or fi.get('yearLow')),
                'avg_volume': '' if market == 'bist' else num(info.get('averageVolume'), 0),
                'roe': num(info.get('returnOnEquity'), 4), 'beta': num(info.get('beta'), 2), 'forward_pe': num(info.get('forwardPE'), 2)})
        except Exception as e:
            print('  ', s, e, file=sys.stderr)
        time.sleep(0.3)
    cols = [c for c in COLS + (EXTRA if extra else []) if c in ('symbol', 'name', 'market', 'currency', 'current_price') or any(r.get(c) for r in rows)]
    return cols, rows


def fx_rows(syms):
    m = {'USD': 'USDTRY=X', 'EUR': 'EURTRY=X', 'GBP': 'GBPTRY=X', 'CHF': 'CHFTRY=X', 'JPY': 'JPYTRY=X', 'BRENT': 'BZ=F'}
    last = lambda t: float((BATCH.get(t) or {}).get('regularMarketPrice') or yf.Ticker(t).fast_info['lastPrice'])
    today = dt.date.today().isoformat(); rows = []
    for s in syms:
        try:
            v = last('GC=F') * last('USDTRY=X') / 31.1035 if s == 'gram-altin' else last(m[s])
            rows.append({'symbol': s, 'name': s, 'last': num(v), 'as_of': today})
        except Exception as e:
            print('  ', s, e, file=sys.stderr)
    return ['symbol', 'name', 'last', 'as_of'], rows


def crypto_rows(syms):
    rows = []
    for s in syms:
        try:
            j = requests.get(f'https://api.exchange.coinbase.com/products/{s}/ticker', timeout=15).json()
            rows.append({'symbol': s, 'pair': s, 'exchange': 'coinbase', 'price': num(j['price'], 2),
                         'bid': num(j.get('bid'), 2) or '0', 'ask': num(j.get('ask'), 2) or '0'})
        except Exception as e:
            print('  ', s, e, file=sys.stderr)
    return ['symbol', 'pair', 'exchange', 'price', 'bid', 'ask'], rows


MCODE = 'FGHJKMNQUVXZ'


def roll(f, syms):
    """Keep the rate-futures strips current: 12 monthly Fed funds (ZQ) contracts from this month, 9 quarterly SOFR
    (SR3) contracts from the current quarter month; other symbols (e.g. ZT=F) are kept as they are."""
    if f not in ('futs1', 'futs2'):
        return syms
    t = dt.date.today()
    if f == 'futs1':
        out = []
        for k in range(12):
            y, m = t.year + (t.month - 1 + k) // 12, (t.month - 1 + k) % 12 + 1
            out.append(f'ZQ{MCODE[m - 1]}{y % 100:02d}.CBT')
        return out + [x for x in syms if not x.startswith('ZQ')]
    q = [3, 6, 9, 12]
    m0 = next(m for m in q if m >= t.month)
    out, y, m = [], t.year, m0
    for _ in range(9):
        out.append(f'SR3{MCODE[m - 1]}{y % 100:02d}.CME')
        m += 3
        if m > 12:
            m -= 12
            y += 1
    return out + [x for x in syms if not x.startswith('SR3')]


def main():
    only = set(sys.argv[1:]); n = 0
    want = ['USDTRY=X', 'EURTRY=X', 'EURUSD=X', 'GBPTRY=X', 'CHFTRY=X', 'JPYTRY=X', 'BZ=F', 'GC=F']
    for f in FILES:
        if f in ('fx', 'crypto') or (only and f not in only): continue
        try:
            t = open(os.path.join(D, f + '.txt'), encoding='utf-8').read(); m = re.search(r'^market: *(\S+)', t, re.M).group(1)
            want += [x + '.IS' if m == 'bist' else x for x in roll(f, [x.strip() for x in re.search(r'^symbols: *(.+)$', t, re.M).group(1).split(',') if x.strip()])]
        except Exception: pass
    load_batch(want)
    # Yahoo's EURTRY=X is thinly quoted and lags the two legs (0.2% off on 23 Dec 2026), so EUR/TRY is USD/TRY x EUR/USD everywhere
    u, e = (BATCH.get(t, {}).get('regularMarketPrice') for t in ('USDTRY=X', 'EURUSD=X'))
    if u and e and 'EURTRY=X' in BATCH:
        BATCH['EURTRY=X']['regularMarketPrice'] = u * e
    for f in FILES:
        if only and f not in only: continue
        p = os.path.join(D, f + '.txt')
        try:
            txt = open(p, encoding='utf-8').read()
            market = re.search(r'^market: *(\S+)', txt, re.M).group(1)
            syms = [x.strip() for x in re.search(r'^symbols: *(.+)$', txt, re.M).group(1).split(',') if x.strip()]
            syms = roll(f, syms)
            if f == 'fx': cols, rows = fx_rows(syms); src = 'yfinance'
            elif f == 'crypto': cols, rows = crypto_rows(syms); src = 'exchange'
            else: cols, rows = stock_rows(market, syms, extra=f.startswith('pm'), old=previous(p)); src = 'yfinance'
            if not rows: print(f, 'boş, atlandı'); continue
            out = header(market, syms, src, len(rows), len(syms) - len(rows)) + '\t'.join(cols) + '\n'
            out += ''.join('\t'.join(r.get(c, '') for c in cols) + '\n' for r in rows) + '```\n'
            open(p, 'w', encoding='utf-8').write(out)
            print(f, len(rows), '/', len(syms)); n += 1
        except Exception as e:
            print(f, 'HATA', e)
    if n:
        now = dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).strftime('%d.%m.%Y %H:%M')
        open(os.path.join(D, 'asof.txt'), 'w').write(now + '\n')


if __name__ == '__main__':
    main()
