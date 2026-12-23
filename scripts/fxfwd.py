#!/usr/bin/env python3
"""Market USD/TRY and EUR/TRY forwards from VİOP for the FX › FRD panel.

Runs on GitHub Actions (.github/workflows/feeds.yml).
  * VİOP currency futures (F_USDTRYmmyy, F_EURTRYmmyy): İş Yatırım VİOP page (≈15 min delayed), the same source borsapy uses.
  * Spot USD/TRY, EUR/TRY and history for realised volatility: Yahoo Finance (yfinance).
  * USD short rate: 13-week T-bill (^IRX).
Writes data/fx_fwd.txt (curve + metadata) and appends/updates today's row in data/fx_fwd_hist.txt.
Implied TRY yield (covered interest parity, simple interest): y = ((F/S)·(1 + r_usd·d/360) − 1)·365/d; for EUR/TRY the
euro leg uses the ECB policy rate.
The page derives the CBRT path, MPC probabilities and the lognormal USD/TRY distribution from these numbers.
"""
import calendar
import datetime as dt
import math
import pathlib
import re
import sys

import numpy as np
import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
TZ = dt.timezone(dt.timedelta(hours=3))
URL = 'https://www.isyatirim.com.tr/tr-tr/analiz/Sayfalar/viop.aspx'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'


def num(t):
    t = (t or '').strip().replace('%', '')
    if not t or t in ('-', '—'):
        return None
    try:
        return float(t.replace('.', '').replace(',', '.'))
    except ValueError:
        return None


def last_bday(y, m):
    d = dt.date(y, m, calendar.monthrange(y, m)[1])
    while d.weekday() >= 5:
        d -= dt.timedelta(days=1)
    return d


def viop():
    from bs4 import BeautifulSoup
    r = requests.get(URL, headers={'User-Agent': UA, 'Accept-Language': 'tr-TR,tr;q=0.9'}, timeout=40)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, 'html.parser')
    out = []
    for tr in soup.find_all('tr'):
        tds = tr.find_all('td')
        if len(tds) < 5:
            continue
        title = tds[0].get('title', '') or ''
        code = title.split('|')[0].strip() if title else tds[0].get_text(strip=True)
        m = re.match(r'^F_(USDTRY|EURTRY)(\d{2})(\d{2})$', code)
        if not m:
            m2 = re.search(r'F_(USDTRY|EURTRY)(\d{2})(\d{2})', title + ' ' + tds[0].get_text(' ', strip=True))
            if not m2:
                continue
            m, code = m2, m2.group(0)
        pair, mm, yy = m.group(1), int(m.group(2)), 2000 + int(m.group(3))
        if not 1 <= mm <= 12:
            continue
        out.append({'code': code, 'pair': pair, 'expiry': last_bday(yy, mm), 'price': num(tds[1].get_text(strip=True)),
                    'change': num(tds[2].get_text(strip=True)),  # columns: Kontrat, Son, Değişim %, Değişim TL, Hacim TL, Hacim adet
                    'volume_tl': num(tds[4].get_text(strip=True)) if len(tds) > 5 else num(tds[3].get_text(strip=True)),
                    'volume_qty': num(tds[5].get_text(strip=True)) if len(tds) > 5 else num(tds[4].get_text(strip=True))})
    seen, uniq = set(), []
    for x in out:
        if x['code'] not in seen and x['price']:
            seen.add(x['code'])
            uniq.append(x)
    return uniq


def yahoo():
    import yfinance as yf
    px = yf.download(['USDTRY=X', 'EURTRY=X', 'EURUSD=X', '^IRX'], period='2y', interval='1d', auto_adjust=False, progress=False, group_by='ticker')
    res = {}
    for t in ('USDTRY=X', 'EURTRY=X', 'EURUSD=X', '^IRX'):
        try:
            s = px[t]['Close'].dropna()
            res[t] = s
        except Exception:  # noqa: BLE001
            res[t] = None
    # Yahoo's EURTRY=X is thinly quoted and lags the two legs (0.2% off on 23 Dec 2026), so EUR/TRY is USD/TRY x EUR/USD everywhere
    if res.get('USDTRY=X') is not None and res.get('EURUSD=X') is not None:
        j = (res['USDTRY=X'] * res['EURUSD=X']).dropna()
        if len(j):
            res['EURTRY=X'] = j
    return res


def vols(s):
    lr = np.log(s / s.shift(1)).dropna()
    lr = lr[np.isfinite(lr)]
    v = lambda n: float(lr.tail(n).std() * math.sqrt(252) * 100) if len(lr) >= n else None
    lam, var = 0.94, float(lr.head(30).var()) if len(lr) > 30 else 0.0
    for x in lr.values:
        var = lam * var + (1 - lam) * x * x
    big = lr.tail(252)
    jump = float((big.abs() > 0.02).mean() * 100) if len(big) else None
    return {'vol30': v(21), 'vol90': v(63), 'vol1y': v(252), 'vol_ewma': math.sqrt(var * 252) * 100, 'jump_days_pct': jump}


# CBRT meeting dates (decision days). Extend when the CBRT publishes the 2027 H2 calendar.
MEETINGS = ['2026-12-10', '2027-01-21', '2027-03-18', '2027-04-22', '2027-06-10']


def tlref():
    p = DATA / 'rates.txt'
    if not p.exists():
        return None
    last = None
    for line in p.read_text(encoding='utf-8').split('\n'):
        c = [x.strip() for x in line.strip().strip('|').split('|')]
        if len(c) > 1 and re.match(r'\d{2}-\d{2}-\d{4}', c[0]) and c[1]:
            try:
                last = (c[0], float(c[1]))
            except ValueError:
                pass
    return last


def _md_last(name, col):
    p = DATA / f'{name}.txt'
    if not p.exists():
        return None
    head, val = None, None
    for line in p.read_text(encoding='utf-8').split('\n'):
        c = [x.strip() for x in line.strip().strip('|').split('|')]
        if c and c[0] == 'Tarih':
            head = c
            continue
        if head and col in head and len(c) == len(head):
            try:
                val = float(c[head.index(col)])
            except ValueError:
                pass
    return val


def policy_rate():
    """CBRT one-week repo rate (EVDS BISPOLFAIZ_TUR, latest month)."""
    return _md_last('polrates1', 'TP_BISPOLFAIZ_TUR')


def funding_cost():
    """CBRT weighted average funding cost (EVDS APIFON4, latest day)."""
    return _md_last('rates', 'TP_APIFON4')


BASIS_DEFAULT = 0.0  # assumption: in normal funding the VİOP-implied TL yield tracks TLREF; replaced by a measured median once enough normal days are logged


def implied_basis(pol):
    """Basis between the front VİOP-implied TL yield and TLREF, measured on days when TLREF sat at the policy rate
    (|TLREF − policy| ≤ 30 bp, no corridor tightening). Fitting it freely together with the path is not identified:
    it soaked up the 300 bp corridor tightening of late Nov 2026 and pushed the whole path up."""
    tl = {}
    p = DATA / 'rates.txt'
    if p.exists():
        for line in p.read_text(encoding='utf-8').split('\n'):
            c = [x.strip() for x in line.strip().strip('|').split('|')]
            if len(c) > 1 and re.match(r'\d{2}-\d{2}-\d{4}', c[0]) and c[1]:
                try:
                    d, m, y = c[0].split('-')
                    tl[f'{y}-{m}-{d}'] = float(c[1])
                except ValueError:
                    pass
    diffs = []
    hp = DATA / 'fx_fwd_hist.txt'
    if hp.exists() and pol is not None:
        t = hp.read_text(encoding='utf-8')
        if '```tsv' in t:
            body = t.split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')
            cols = body[0].split('\t')
            for ln in body[1:]:
                r = dict(zip(cols, ln.split('\t')))
                try:
                    y1 = float(r.get('y1') or 'nan')
                except ValueError:
                    continue
                d = r.get('date')
                if d in tl and math.isfinite(y1) and abs(tl[d] - pol) <= 0.3:
                    diffs.append(y1 - tl[d])
    if len(diffs) >= 5:
        diffs.sort()
        return diffs[len(diffs) // 2], f'median of {len(diffs)} days with normal funding'
    return BASIS_DEFAULT, 'default 0 (with TLREF at the policy rate, the front implied yield ≈ TLREF)'


MIN_VOL_TL = 2e7  # min daily TL volume for a contract to enter the path fit
RIDGE = 5.0  # penalty weight on squared rate changes (percentage points); 0.5 let single noisy contracts set ±300 bp steps


def fit_path(today, usd_rows, l0, basis=None):
    """Piecewise-constant overnight-rate path L0 (today) → L1 (after meeting 1) → … plus a constant basis b, fitted by
    least squares to the forward-forward TRY yields between consecutive USD/TRY expiries:
        fwd_i = Σ_k (share of period i spent at level L_k) · L_k + b.  L0 = latest TLREF (known)."""
    mts = [dt.date.fromisoformat(m) for m in MEETINGS if dt.date.fromisoformat(m) > today]
    # only the liquid front of the curve: stop at the first contract thinly traded (illiquid forward-forwards jump
    # around and make the fitted path meaningless); meetings after the last liquid expiry get no estimate
    liquid = []
    for r in usd_rows:
        if float(r['volume_tl'] or 0) < MIN_VOL_TL:
            break
        liquid.append(r)
    if not liquid:
        return None
    usd_rows = liquid
    last_exp = dt.date.fromisoformat(liquid[-1]['expiry'])
    mts = [m for m in mts if m <= last_exp]
    if not mts:
        return None
    last_ok = last_exp
    obs, start = [], today
    for r in usd_rows:
        e = dt.date.fromisoformat(r['expiry'])
        if r['fwd_fwd'] == '' or e > last_ok:
            start = e
            continue
        n = (e - start).days
        if n <= 0:
            continue
        w = [0.0] * (len(mts) + 1)
        for k in range(n):
            day = start + dt.timedelta(days=k + 1)
            lvl = sum(1 for m in mts if day > m)
            w[lvl] += 1 / n
        vol = float(r['volume_tl'] or 0)
        obs.append((w, float(r['fwd_fwd']), r['code'], max(1.0, math.log10(vol + 10) - 4)))
        start = e
    n_unk = 1 + len(mts)  # b, L1..Ln
    if len(obs) < n_unk - (basis is not None):
        return None
    A = np.array([[1.0] + o[0][1:] for o in obs])
    y = np.array([o[1] - o[0][0] * l0 for o in obs])
    if basis is not None:  # fixed basis: move it to the left-hand side and drop its column
        y = y - basis
        A[:, 0] = 0.0
    W = np.sqrt(np.array([o[3] for o in obs]))
    # ridge on the per-meeting rate changes: with few, noisy (illiquid) forward-forward points the unregularised fit
    # is almost exactly identified and produces absurd −600 bp steps; the penalty prefers smooth, small moves
    nm = len(mts)
    P = np.zeros((nm, n_unk))
    for k in range(nm):
        P[k, 1 + k] = 1.0
        if k:
            P[k, k] = -1.0
    lam = math.sqrt(RIDGE)
    A_aug = np.vstack([A * W[:, None], lam * P])
    rhs = np.zeros(nm)
    rhs[0] = l0  # first penalty row is (L1 - L0)
    y_aug = np.concatenate([y * W, lam * rhs])
    x, *_ = np.linalg.lstsq(A_aug, y_aug, rcond=None)
    resid = y - A @ x
    b, L = (float(x[0]) if basis is None else basis), [float(v) for v in x[1:]]
    out, prev = [], l0
    for m, lv in zip(mts, L):
        out.append({'meeting': m.isoformat(), 'rate_after': lv, 'change_bp': (lv - prev) * 100, 'cum_bp': (lv - l0) * 100})
        prev = lv
    return {'basis': b, 'rmse_bp': float(np.sqrt(np.mean(resid ** 2)) * 100), 'n_obs': len(obs), 'meetings': out}


def r4(x):
    return '' if x is None or (isinstance(x, float) and not math.isfinite(x)) else f'{x:.4f}'.rstrip('0').rstrip('.')


def main():
    now = dt.datetime.now(TZ)
    today = now.date()
    try:
        fut = viop()
    except Exception as e:  # noqa: BLE001
        print(f'VİOP fetch failed: {e}', file=sys.stderr)
        fut = []
    if not fut:
        print('no VİOP currency futures parsed; old files kept', file=sys.stderr)
        return
    y = yahoo()
    usd, eur, irx = y.get('USDTRY=X'), y.get('EURTRY=X'), y.get('^IRX')
    if usd is None or not len(usd):
        print('no spot; old files kept', file=sys.stderr)
        return
    spot = {'USDTRY': float(usd.iloc[-1]), 'EURTRY': float(eur.iloc[-1]) if eur is not None and len(eur) else None}
    r_usd = float(irx.iloc[-1]) / 100 if irx is not None and len(irx) else 0.04
    xm = _md_last('polrates1', 'TP_BISPOLFAIZ_XM')
    r_eur = xm / 100 if xm is not None else 0.02
    vu = vols(usd)
    ve = vols(eur) if eur is not None and len(eur) > 60 else {}
    rows = []
    for pair in ('USDTRY', 'EURTRY'):
        S = spot.get(pair)
        if not S:
            continue
        prev = None
        for x in sorted((f for f in fut if f['pair'] == pair), key=lambda f: f['expiry']):
            d = (x['expiry'] - today).days
            if d <= 0:
                continue
            F = x['price']
            if F / S > 50:  # quoted per 1,000 units on some screens
                F /= 1000
            if not 0.9 < F / S < 3:
                continue
            prem = (F / S - 1) * 100
            ann = ((F / S) ** (365 / d) - 1) * 100
            iy = None
            if pair == 'USDTRY':
                iy = ((F / S) * (1 + r_usd * d / 360) - 1) * 365 / d * 100
            elif pair == 'EURTRY':  # euro leg at the ECB policy rate (BIS series via EVDS) as a €STR proxy
                iy = ((F / S) * (1 + r_eur * d / 360) - 1) * 365 / d * 100
            ff = None
            if iy is not None:
                if prev is None:
                    ff = iy
                else:
                    pd_, py = prev
                    ff = ((1 + iy / 100 * d / 365) / (1 + py / 100 * pd_ / 365) - 1) * 365 / (d - pd_) * 100 if d > pd_ else None
                prev = (d, iy)
            rows.append({'code': x['code'], 'pair': pair, 'expiry': x['expiry'].isoformat(), 'days': str(d), 'price': r4(F), 'change': r4(x['change']),
                         'volume_tl': r4(x['volume_tl']), 'volume_qty': r4(x['volume_qty']), 'prem_pct': r4(prem), 'ann_dep_pct': r4(ann),
                         'implied_try_yield': r4(iy), 'fwd_fwd': r4(ff)})
    if not rows:
        print('no usable rows; old files kept', file=sys.stderr)
        return
    meta = {'source': 'VİOP döviz vadeli (İş Yatırım, ~15 dk gecikmeli) · spot ve oynaklık Yahoo Finance · USD faizi ^IRX', 'updated': now.strftime('%Y-%m-%d %H:%M') + ' Istanbul',
            'spot_usdtry': r4(spot['USDTRY']), 'spot_eurtry': r4(spot['EURTRY']), 'usd_rate': r4(r_usd * 100), 'eur_rate': r4(r_eur * 100),
            'vol30': r4(vu['vol30']), 'vol90': r4(vu['vol90']), 'vol1y': r4(vu['vol1y']), 'vol_ewma': r4(vu['vol_ewma']), 'jump_days_pct': r4(vu['jump_days_pct']),
            'eur_vol90': r4(ve.get('vol90')), 'eur_vol_ewma': r4(ve.get('vol_ewma'))}
    cols = ['code', 'pair', 'expiry', 'days', 'price', 'change', 'volume_tl', 'volume_qty', 'prem_pct', 'ann_dep_pct', 'implied_try_yield', 'fwd_fwd']
    out = ['## metadata'] + [f'{k}: {v}' for k, v in meta.items()] + ['## data', '```tsv', '\t'.join(cols)] + ['\t'.join(r[c] for c in cols) for r in rows] + ['```']
    (DATA / 'fx_fwd.txt').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print(f'fx_fwd: {len(rows)} contracts, spot {spot["USDTRY"]:.4f}')
    tl = tlref()
    pol = policy_rate()
    usd_rows = [r for r in rows if r['pair'] == 'USDTRY']
    basis, basis_src = implied_basis(pol)
    path = fit_path(today, usd_rows, tl[1], basis=basis) if tl else None
    free = fit_path(today, usd_rows, tl[1]) if tl else None  # old method (basis fitted freely), kept for reference
    if path:
        aofm = funding_cost()
        pm = ['## metadata', 'source: VİOP USD/TRY implied TRY yields (forward-forward) + TLREF, scripts/fxfwd.py least squares', f'updated: {meta["updated"]}',
              f'tlref: {r4(tl[1])}', f'tlref_date: {tl[0]}', f'policy: {r4(pol)}', f'aofm: {r4(aofm)}', f'basis: {r4(path["basis"])}', f'basis_src: {basis_src}',
              f'rmse_bp: {r4(path["rmse_bp"])}', f'n_obs: {path["n_obs"]}', f'free_basis: {r4(free["basis"]) if free else ""}',
              f'free_first: {r4(free["meetings"][0]["rate_after"]) if free else ""}',
              '## data', '```tsv', 'meeting\trate_after\tchange_bp\tcum_bp\tvs_policy_bp\tpolicy_step_bp']
        prev = pol
        for m in path['meetings']:
            # reading: after each meeting the CBRT funds at the policy rate again, so the implied effective rate = implied policy rate
            step = (m['rate_after'] - prev) * 100 if pol is not None else ''
            pm.append(f'{m["meeting"]}\t{r4(m["rate_after"])}\t{r4(m["change_bp"])}\t{r4(m["cum_bp"])}\t{r4((m["rate_after"] - pol) * 100) if pol is not None else ""}\t{r4(step) if step != "" else ""}')
            prev = m['rate_after']
        pm.append('```')
        (DATA / 'fx_path.txt').write_text('\n'.join(pm) + '\n', encoding='utf-8')
        print('fx_path:', [(m['meeting'], round(m['rate_after'], 2)) for m in path['meetings']], 'basis', round(path['basis'], 2), basis_src, 'rmse bp', round(path['rmse_bp'], 1))
    # history: one row per day (front three USD/TRY contracts)
    us = [r for r in rows if r['pair'] == 'USDTRY'][:3]
    hp = DATA / 'fx_fwd_hist.txt'
    hcols = ['date', 'spot', 'f1', 'f2', 'f3', 'd1', 'd2', 'd3', 'y1', 'y2', 'y3', 'a1', 'a2', 'a3', 'next_mtg', 'next_rate', 'end_rate']
    hist = {}
    if hp.exists() and '```tsv' in hp.read_text(encoding='utf-8'):
        body = hp.read_text(encoding='utf-8').split('```tsv', 1)[1].split('```', 1)[0].strip().split('\n')[1:]
        for line in body:
            p = line.split('\t')
            if p and p[0]:
                hist[p[0]] = p + [''] * (len(hcols) - len(p))
    g = lambda i, k: us[i][k] if i < len(us) else ''
    hist[today.isoformat()] = [today.isoformat(), r4(spot['USDTRY'])] + [g(i, 'price') for i in range(3)] + [g(i, 'days') for i in range(3)] + \
                              [g(i, 'implied_try_yield') for i in range(3)] + [g(i, 'ann_dep_pct') for i in range(3)] + \
                              ([path['meetings'][0]['meeting'], r4(path['meetings'][0]['rate_after']), r4(path['meetings'][-1]['rate_after'])] if path else ['', '', ''])
    keep = sorted(hist)[-400:]
    hout = ['## metadata', 'source: scripts/fxfwd.py günlük kayıt (ön üç USD/TRY VİOP vadesi)', '## data', '```tsv', '\t'.join(hcols)] + ['\t'.join(hist[k][:len(hcols)]) for k in keep] + ['```']
    hp.write_text('\n'.join(hout) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
