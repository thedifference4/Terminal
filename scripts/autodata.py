#!/usr/bin/env python3
"""Files that used to be refreshed by hand, now rebuilt on GitHub Actions in their existing layout.

  hist   weekly 6-month closes: cmh1 cmh2 fxh1 fxh2 fxh3 volh us_yh etf_h etf_h2; daily 1-month: spxd   (yfinance)
  bist   bist_hist (last 5 sessions OHLCV) and tech (SMA/EMA, RSI, MACD for XU100 + 9 stocks)           (yfinance)
  cal    cal_this / cal_next (Türkiye, this and next week) and cal_global (G7 + China, this week)      (doviz.com via borsapy)
  fd     fd1–fd6 fund cards: details, returns, profile, allocation, last prices                         (TEFAS /api/funds)

Usage: python3 scripts/autodata.py hist bist cal fd   (any subset). A file is left untouched if its data cannot be built.
"""
import datetime as dt
import json
import math
import pathlib
import re
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(TZ)


def split(name):
    """-> (head text before ```tsv, header columns, rows as lists, tail text after the block)."""
    t = (D / f'{name}.txt').read_text(encoding='utf-8')
    head, rest = t.split('```tsv\n', 1)
    body, tail = rest.split('```', 1)
    lines = [ln for ln in body.split('\n') if ln.strip()]
    return head, lines[0].split('\t'), [ln.split('\t') for ln in lines[1:]], tail


def stamp(head):
    return re.sub(r'^timestamp: .*$', 'timestamp: ' + NOW.strftime('%Y-%m-%dT%H:%M:%S'), head, flags=re.M)


def write(name, head, cols, rows, tail):
    out = head + '```tsv\n' + '\t'.join(cols) + '\n' + ''.join('\t'.join(str(c) for c in r) + '\n' for r in rows) + '```' + tail
    (D / f'{name}.txt').write_text(out, encoding='utf-8')
    print(f'{name}: {len(rows)} rows')


def fnum(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- yfinance histories
def closes(tickers, period, interval='1d', adj=False):
    import yfinance as yf
    df = yf.download(tickers, period=period, interval=interval, group_by='ticker', auto_adjust=adj, threads=True, progress=False)
    out = {}
    for t in tickers:
        try:
            s = (df[t] if len(tickers) > 1 else df)['Close'].dropna()
        except Exception:  # noqa: BLE001
            continue
        if len(s):
            out[t] = s
    return out


def weekly(s):
    """Friday-ending weeks; each point is the last trading day of its week."""
    g = s.groupby(s.index.to_period('W-FRI'))
    return [(grp.index[-1].strftime('%Y-%m-%d'), float(grp.iloc[-1])) for _, grp in g]


def refs(s):
    """Closes 1 week, 1, 3 and 6 calendar months before today: the weekly points alone cannot give a true 1W change
    (on a Tuesday the last weekly point is two sessions old)"""
    def back(months):
        y, m = NOW.year, NOW.month - months
        while m <= 0:
            m += 12; y -= 1
        return f'{y}-{m:02d}-{min(NOW.day, 28):02d}'
    out = {}
    for k, d in (('w1', (NOW - dt.timedelta(days=7)).strftime('%Y-%m-%d')), ('m1', back(1)), ('m3', back(3)), ('m6', back(6))):
        p = s[[i.strftime('%Y-%m-%d') <= d for i in s.index]]
        if len(p):
            out[k] = float(p.iloc[-1])
    return out


def hist():
    files = ['cmh1', 'cmh2', 'cmh3', 'fxh1', 'fxh2', 'fxh3', 'volh', 'us_yh', 'etf_h', 'etf_h2']
    plan = {}
    for f in files:
        try:
            plan[f] = split(f)
        except Exception as e:  # noqa: BLE001
            print(f'{f}: {e}', file=sys.stderr)
    syms = sorted({r[0] for p in plan.values() for r in p[2]})
    data = closes(syms, '8mo')
    etf = sorted({r[0] for f in ('etf_h', 'etf_h2') if f in plan for r in plan[f][2]})
    adj = closes(etf, '8mo', adj=True) if etf else {}   # bond ETFs: distributions are most of the return
    cutoff = (NOW - dt.timedelta(days=183)).strftime('%Y-%m-%d')
    for f, (head, cols, rows, tail) in plan.items():
        new, ok = [], 0
        for r in rows:
            s = (adj if f.startswith('etf_h') else data).get(r[0])
            if s is None or len(s) < 10:
                new.append(r)
                print(f'  {f} {r[0]}: no data, row kept', file=sys.stderr)
                continue
            pts = [{'date': d, 'close': c} for d, c in weekly(s) if d >= cutoff]
            new.append([r[0], '6mo', json.dumps(pts), len(pts), 'weekly', json.dumps(refs(s))])
            ok += 1
        if ok:
            cols = [c for c in cols if c != 'ref'][:5] + ['ref']
            write(f, stamp(head), cols, [list(r) + [''] * (len(cols) - len(r)) for r in new], tail)
    try:
        head, cols, rows, tail = split('spxd')
        data = closes([r[0] for r in rows], '1mo')
        new = []
        for r in rows:
            s = data.get(r[0])
            if s is None:
                new.append(r)
                continue
            pts = [{'date': i.strftime('%Y-%m-%d'), 'close': float(v)} for i, v in s.items()]
            new.append([r[0], '1mo', json.dumps(pts), len(pts)][:len(cols)])
        write('spxd', stamp(head), cols, new, tail)
    except Exception as e:  # noqa: BLE001
        print(f'spxd: {e}', file=sys.stderr)


def ema(s, n):
    return s.ewm(span=n, adjust=False).mean()


def bist():
    import yfinance as yf
    try:
        head, cols, rows, tail = split('bist_hist')
        syms = [r[0] for r in rows]
        df = yf.download([s + '.IS' for s in syms], period='1mo', interval='1d', group_by='ticker', auto_adjust=False, threads=True, progress=False)
        new = []
        for s in syms:
            try:
                d = df[s + '.IS'].dropna(subset=['Close']).tail(5)
            except Exception:  # noqa: BLE001
                d = None
            if d is None or not len(d):
                new.append(next(r for r in rows if r[0] == s))
                continue
            pts = [{'date': i.strftime('%Y-%m-%dT00:00:00'), 'open': float(x.Open), 'high': float(x.High), 'low': float(x.Low), 'close': float(x.Close), 'volume': float(x.Volume)}
                   for i, x in d.iterrows()]
            end = d.index[-1]
            new.append([s, (end - dt.timedelta(days=5)).strftime('%Y-%m-%d'), end.strftime('%Y-%m-%d'), json.dumps(pts), len(pts)][:len(cols)])
        write('bist_hist', stamp(head), cols, new, tail)
    except Exception as e:  # noqa: BLE001
        print(f'bist_hist: {e}', file=sys.stderr)
    try:
        head, cols, rows, tail = split('tech')
        syms = [r[0] for r in rows]
        df = yf.download([s + '.IS' for s in syms], period='1y', interval='1d', group_by='ticker', auto_adjust=False, threads=True, progress=False)
        new = []
        for s in syms:
            try:
                c = df[s + '.IS']['Close'].dropna()
            except Exception:  # noqa: BLE001
                c = None
            if c is None or len(c) < 60:
                new.append(next(r for r in rows if r[0] == s))
                continue
            px = float(c.iloc[-1])
            sma20, e20, e50 = float(c.rolling(20).mean().iloc[-1]), float(ema(c, 20).iloc[-1]), float(ema(c, 50).iloc[-1])
            dlt = c.diff()
            up, dn = dlt.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean(), (-dlt.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
            rsi = float(100 - 100 / (1 + up.iloc[-1] / dn.iloc[-1])) if dn.iloc[-1] else 100.0
            macd = ema(c, 12) - ema(c, 26)
            sig = ema(macd, 9)
            hist_ = float(macd.iloc[-1] - sig.iloc[-1])
            trend = 'yükseliş' if px > e20 > e50 else 'düşüş' if px < e20 < e50 else 'yatay'
            rsig = 'AL' if rsi <= 30 else 'SAT' if rsi >= 70 else 'NÖTR'
            msig = 'AL' if hist_ > 0 else 'SAT' if hist_ < 0 else 'NÖTR'
            new.append([s, '1d', round(px, 4), json.dumps({'sma_20': sma20, 'ema_20': e20, 'ema_50': e50}),
                        json.dumps({'rsi_14': rsi, 'macd': float(macd.iloc[-1]), 'macd_signal': float(sig.iloc[-1]), 'macd_histogram': hist_}),
                        json.dumps({'trend': trend, 'rsi_signal': rsig, 'macd_signal': msig}, ensure_ascii=False)][:len(cols)])
        write('tech', stamp(head), cols, new, tail)
    except Exception as e:  # noqa: BLE001
        print(f'tech: {e}', file=sys.stderr)


# ---------------------------------------------------------------- economic calendar
def _fix_calendar_parser(prov):
    """borsapy reads only the first date header of each calendar block, so every event of the week got the block's first
    date (CPI of 3 Dec showed as 1 Dec). Walk the block in document order instead and switch date at every header."""
    from bs4 import BeautifulSoup

    def parse(html_content, country_code):
        soup = BeautifulSoup(html_content, 'html.parser')
        events, current = [], None
        for el in soup.find_all(lambda tag: (tag.name == 'div' and 'text-bold' in (tag.get('class') or []) and 'text-center' in (tag.get('class') or []))
                                or tag.name == 'tr'):
            if el.name == 'div':
                d = prov._parse_turkish_date(el.get_text(strip=True))
                if d:
                    current = d
                continue
            cells = el.find_all('td')
            if len(cells) < 7 or current is None:
                continue
            name = cells[3].get_text(strip=True)
            if not name:
                continue
            imp = 'low'
            sp = cells[2].find('span', class_=lambda x: x and 'importance' in str(x))
            for c in (sp.get('class', []) if sp else []):
                if c in ('low', 'mid', 'high'):
                    imp = c
            events.append({'date': current, 'time': prov._parse_time(cells[0].get_text(strip=True)), 'country_code': country_code,
                           'country': prov.COUNTRY_MAP.get(country_code, country_code), 'event': name, 'importance': imp,
                           'period': prov._extract_period(name), 'actual': cells[4].get_text(strip=True) or None,
                           'forecast': cells[5].get_text(strip=True) or None, 'previous': cells[6].get_text(strip=True) or None})
        return events

    prov._parse_html = parse


def cal():
    from borsapy._providers.dovizcom_calendar import get_calendar_provider
    prov = get_calendar_provider()
    _fix_calendar_parser(prov)
    today = NOW.date()
    mon = today - dt.timedelta(days=today.weekday())
    weeks = {'this_week': (mon, mon + dt.timedelta(days=6)), 'next_week': (mon + dt.timedelta(days=7), mon + dt.timedelta(days=13))}
    clean = lambda v: '' if v is None or (isinstance(v, float) and math.isnan(v)) else re.sub(r'[\t\n]', ' ', str(v)).strip()

    def get(period, countries, importance):
        a, b = weeks[period]
        ev = prov.get_economic_calendar(start=dt.datetime.combine(a, dt.time()), end=dt.datetime.combine(b, dt.time()), countries=countries)
        keep = {'high': ('high',), 'mid': ('high', 'mid')}[importance]
        rows, seen = [], set()
        for r in ev:
            if r.get('importance') not in keep:
                continue
            d = r['date']
            d = d.date() if hasattr(d, 'date') else dt.date.fromisoformat(str(d)[:10])
            tm = clean(r.get('time')) or '00:00'
            cc = r.get('country_code') or r.get('country')
            key = (d, tm, cc, clean(r.get('event')))
            if key in seen:
                continue
            seen.add(key)
            rows.append([d.isoformat(), f'{d.isoformat()} {tm[:5]}:00', cc, clean(r.get('event')), r.get('importance'), clean(r.get('actual')), clean(r.get('forecast')), clean(r.get('previous'))])
        return sorted(rows, key=lambda x: x[1])

    cols = ['date', 'time', 'country', 'event', 'importance', 'actual', 'forecast', 'previous']
    jobs = [('cal_this', 'this_week', ['TR'], 'mid', 'TR'), ('cal_next', 'next_week', ['TR'], 'mid', 'TR'),
            ('cal_global', 'this_week', ['US', 'EU', 'DE', 'GB', 'JP', 'CN'], 'high', 'US, EU, DE, GB, JP, CN'),
            ('cal_global_next', 'next_week', ['US', 'EU', 'DE', 'GB', 'JP', 'CN'], 'high', 'US, EU, DE, GB, JP, CN')]
    for name, period, countries, imp, label in jobs:
        try:
            rows = get(period, countries, imp)
        except Exception as e:  # noqa: BLE001
            print(f'{name}: {e}', file=sys.stderr)
            continue
        head = (f'## metadata\nmarket: fx\nsymbols: calendar\nsource: doviz.com ekonomik takvim (borsapy)\ntimestamp: {NOW:%Y-%m-%dT%H:%M:%S}\n'
                f'period: {period}\ncountry_filter: {label}\nimportance: {imp} ve üstü\n## events\n')
        write(name, head, cols, rows, f'\nperiod: {period}\n')


# ---------------------------------------------------------------- TEFAS fund cards
LABELS = {'hs': 'Hisse Senedi', 'yhs': 'Yabancı Hisse Senedi', 'dt': 'Devlet Tahvili', 'hb': 'Hazine Bonosu', 'fb': 'Finansman Bonosu', 'ost': 'Özel Sektör Tahvili',
          'vdm': 'Varlığa Dayalı Menkul Kıymetler', 'kba': 'Kamu Dış Borçlanma Araçları', 'osdb': 'Özel Sektör Dış Borçlanma Araçları',
          'kibd': 'Döviz Cinsi Kamu İç Borçlanma Araçları', 'kkstl': 'Kamu Kira Sertifikaları (TL)', 'osks': 'Özel Sektör Kira Sertifikaları',
          'oksyd': 'Özel Sektör Yurt Dışı Kira Sertifikaları', 'tr': 'Ters-Repo', 'r': 'Repo', 'btas': 'BİST Taahhütlü İşlem Pazarı Satım', 'tpp': 'Takasbank Para Piyasası',
          'bpp': 'Borsa İstanbul Para Piyasası', 'vmtl': 'Mevduat (TL)', 'vmd': 'Mevduat (Döviz)', 'khtl': 'Katılma Hesabı (TL)', 'khd': 'Katılma Hesabı (Döviz)',
          'km': 'Kıymetli Madenler', 'kmkba': 'Kıymetli Madenler Cinsinden İhraç Edilen Kamu Borçlanma Araçları',
          'kmkks': 'Kıymetli Madenler Cinsinden İhraç Edilen Kamu Kira Sertifikaları', 'ybyf': 'Yabancı Borsa Yatırım Fonları',
          'ybosb': 'Yabancı Özel Sektör Borçlanma Araçları', 'ybkb': 'Yabancı Kamu Borçlanma Araçları', 'byf': 'Borsa Yatırım Fonları Katılma Payları',
          'yyf': 'Yatırım Fonları Katılma Payları', 'gykb': 'Gayrimenkul Yatırım Fonları Katılma Payları', 'gsykb': 'Girişim Sermayesi Yatırım Fonları Katılma Payları',
          'vint': 'Vadeli İşlemler Nakit Teminatları', 'd': 'Diğer'}


def fd():
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
    from tefas import api, f  # noqa: E402  (same session + retry logic as the daily TEFAS job)
    rets = {}
    for kind in ('YAT', 'EMK'):
        try:
            for r in api('fonGetiriBazliBilgiGetir', {'fonTipi': kind, 'dil': 'TR', 'calismaTipi': 2, 'donemGetiri1a': '1', 'donemGetiri3a': '1', 'donemGetiri6a': '1',
                                                     'donemGetiriyb': '1', 'donemGetiri1y': '1', 'donemGetiri3y': '1', 'donemGetiri5y': '1'}):
                rets.setdefault(r.get('fonKodu'), dict(r, _kind=kind))
        except Exception as e:  # noqa: BLE001
            print(f'returns {kind}: {e}', file=sys.stderr)
    for i in range(1, 7):
        name = f'fd{i}'
        try:
            t = (D / f'{name}.txt').read_text(encoding='utf-8')
            code = re.search(r'^symbols:\s*(\S+)', t, re.M).group(1).strip()
            info = (api('fonBilgiGetir', {'fonKodu': code}) or [{}])[0]
            if not info:
                raise RuntimeError('no fonBilgiGetir row')
            ret = rets.get(code, {})
            kind = ret.get('_kind', 'YAT')
            try:
                prof = (api('fonProfilBilgiGetir', {'fonKodu': code, 'dil': 'TR'}) or [{}])[0]
            except Exception:  # noqa: BLE001
                prof = {}
            prices = sorted(((str(r.get('tarih'))[:10], f(r.get('fiyat'))) for r in api('fonFiyatBilgiGetir', {'fonKodu': code, 'dil': 'TR', 'periyod': 1})
                             if r.get('tarih') and f(r.get('fiyat'))), reverse=True)
            alloc, adate = [], ''
            try:
                a = api('dagilimSiraliGetirT', {'fonTipi': kind, 'fonKodu': code, 'aramaMetni': None, 'fonTurKod': None, 'fonGrubu': None, 'sfonTurKod': None,
                                                'basTarih': (NOW - dt.timedelta(days=7)).strftime('%Y%m%d'), 'bitTarih': NOW.strftime('%Y%m%d'), 'basSira': 1, 'bitSira': 500,
                                                'fonTurAciklama': None, 'dil': 'TR', 'kurucuKod': None, 'sFonTurKod': '', 'fonKod': code, 'fonGrup': '', 'fonUnvanTip': ''})
                if a:
                    row = max(a, key=lambda r: str(r.get('tarih') or ''))
                    adate = str(row.get('tarih') or '')[:10]
                    alloc = sorted(((k, LABELS.get(k, k), f(v)) for k, v in row.items() if k not in ('fonKodu', 'fonUnvan', 'tarih', 'bilFiyat') and f(v)), key=lambda x: -abs(x[2]))
            except Exception as e:  # noqa: BLE001
                print(f'{name} allocation: {e}', file=sys.stderr)
            wk = None
            if prices:
                d0 = dt.date.fromisoformat(prices[0][0])
                old = [p for p in prices if dt.date.fromisoformat(p[0]) <= d0 - dt.timedelta(days=7)]
                wk = (prices[0][1] / old[0][1] - 1) * 100 if old else None
            g = lambda v, d=4: '' if v is None else ('%.*f' % (d, v)).rstrip('0').rstrip('.')
            fields = [('code', code), ('name', info.get('fonUnvan') or ret.get('fonUnvan') or ''), ('category', info.get('fonKategori') or ret.get('fonTurAciklama') or ''),
                      ('company', ''), ('price', g(f(info.get('sonFiyat')) or (prices[0][1] if prices else None), 6)), ('total_assets', g(f(info.get('portBuyukluk')), 2)),
                      ('investor_count', g(f(info.get('yatirimciSayi')), 0)), ('daily_return', g(f(info.get('gunlukGetiri')))), ('weekly_return', g(wk)),
                      ('return_1m', g(f(ret.get('getiri1a')))), ('return_3m', g(f(ret.get('getiri3a')))), ('return_6m', g(f(ret.get('getiri6a')))),
                      ('return_ytd', g(f(ret.get('getiriyb')))), ('return_1y', g(f(ret.get('getiri1y')))), ('return_3y', g(f(ret.get('getiri3y')))),
                      ('return_5y', g(f(ret.get('getiri5y')))), ('category_rank', g(f(info.get('kategoriDerece')), 0)), ('category_fund_count', g(f(info.get('kategoriFonSay')), 0)),
                      ('market_share', g(f(info.get('pazarPayi')), 2)), ('isin', prof.get('isinKodu') or ''), ('kap_link', prof.get('kapLink') or ''),
                      ('order_cutoff_time', prof.get('sonIsSaat') or ''), ('order_open_time', prof.get('basIsSaat') or ''),
                      ('buy_valor_days', g(f(prof.get('fonGeriAlisValor')), 0)), ('sell_valor_days', g(f(prof.get('fonSatisValor')), 0))]
            out = ['## metadata', 'market: fund', f'symbols: {code}', f'timestamp: {NOW:%Y-%m-%dT%H:%M:%S}', 'source: TEFAS (tefas.gov.tr)', 'successful_count: 1', 'failed_count: 0',
                   '## fund'] + [f'{k}: {v}' for k, v in fields]
            if alloc:
                out += ['## portfolio', f'date: {adate}', '### allocation', '```tsv', 'code\tlabel\tweight'] + [f'{k}\t{lab}\t{g(w, 2)}' for k, lab, w in alloc] + ['```']
            if prices:
                out += ['## recent_prices', '```tsv', 'date\tprice'] + [f'{d}\t{g(p, 6)}' for d, p in prices[:7]] + ['```']
            (D / f'{name}.txt').write_text('\n'.join(out) + '\n', encoding='utf-8')
            print(f'{name}: {code} ok ({len(alloc)} asset rows, {len(prices)} prices)')
        except Exception as e:  # noqa: BLE001
            print(f'{name}: {e}, kept', file=sys.stderr)


if __name__ == '__main__':
    jobs = {'hist': hist, 'bist': bist, 'cal': cal, 'fd': fd}
    for a in sys.argv[1:] or list(jobs):
        try:
            jobs[a]()
        except Exception as e:  # noqa: BLE001
            print(f'{a} failed: {e}', file=sys.stderr)
