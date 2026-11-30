#!/usr/bin/env python3
"""Fetches IMF PortWatch data for the SHIPPING tab and writes data/portwatch.txt (compact JSON).

Runs daily on GitHub Actions (.github/workflows/portwatch.yml). The PortWatch ArcGIS gateway answers
the same query sometimes with data and sometimes with 400 "Invalid URL", 499 "Token Required" or a 5xx
without CORS headers, which breaks live queries from the browser. Here we can go slowly and retry.
The page uses this file when present and only falls back to live browser queries without it.

Output keys:
  updated   UTC timestamp of the fetch
  last      last date with Türkiye port data
  tr        daily Türkiye totals (sum over ports), ~800 days
  p1, p0    per-port sums: last 28 days, and the same 28 days a year earlier
  chk       daily rows for the chokepoints the page shows, ~440 days
  missing   ports that could not be fetched
If more than half of the ports fail, the script exits non-zero and the old file is kept.
"""
import datetime as dt
import json
import pathlib
import sys
import time
import urllib.parse
import urllib.request

import os
BASE = os.environ.get('PORTWATCH_BASE', 'https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/')
TR_PORTS = ['port33', 'port54', 'port109', 'port162', 'port163', 'port286', 'port287', 'port327', 'port385', 'port401', 'port429',
            'port457', 'port477', 'port503', 'port504', 'port510', 'port527', 'port542', 'port735', 'port805', 'port1139', 'port1280',
            'port1313', 'port1316', 'port1406', 'port1407', 'port1430', 'port2034', 'port2037', 'port2043', 'port2049', 'port2233',
            'port2295', 'port2307', 'port2328', 'port2341', 'port2464', 'port2484']
CHOKE = ['chokepoint3', 'chokepoint1', 'chokepoint4', 'chokepoint6', 'chokepoint8', 'chokepoint7', 'chokepoint2', 'chokepoint28', 'chokepoint5']
PF = ['portcalls', 'portcalls_tanker', 'portcalls_container', 'portcalls_dry_bulk', 'portcalls_general_cargo', 'portcalls_roro',
      'import', 'export', 'import_tanker', 'export_tanker', 'export_container', 'import_container']
PP = ['portcalls', 'import', 'export', 'portcalls_tanker', 'portcalls_container']
CF = 'date,portid,n_total,n_tanker,n_cargo,n_container,n_dry_bulk,capacity'
UA = {'User-Agent': 'agababa-terminal/1.0 (github.com/thedifference4/Terminal)'}
PAUSE = float(os.environ.get('PORTWATCH_PAUSE', '1.0'))  # seconds between requests


def query(layer, params, tries=6):
    url = BASE + layer + '/FeatureServer/0/query?' + urllib.parse.urlencode(dict({'f': 'json'}, **params))
    err = None
    for a in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                j = json.load(r)
            if 'error' in j:
                raise RuntimeError('ArcGIS %s %s' % (j['error'].get('code'), j['error'].get('message')))
            time.sleep(PAUSE)
            return [f['attributes'] for f in j.get('features', [])], bool(j.get('exceededTransferLimit'))
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(min(90, 4 * 2 ** a))
    raise RuntimeError('%s %s: %s' % (layer, params.get('where'), err))


def paged(layer, params, limit, tries=6):
    out = []
    for off in range(0, limit, 1000):
        rows, more = query(layer, dict(params, resultOffset=off), tries=tries)
        out += rows
        if not more or not rows:
            break
    return out


def dkey(v):
    if isinstance(v, (int, float)):
        return dt.datetime.fromtimestamp(v / 1000, dt.timezone.utc).strftime('%Y-%m-%d')
    return str(v)[:10].replace('/', '-')


HUB_IDS = ['3da2b9ca97684916b75c4013f95d18ab', '42132aa4e2fc4d41bdaf9a445f688931']  # Daily_Chokepoints_Data item (and the "Chokepoint Transit" item)
HUB_URLS = ['https://hub.arcgis.com/api/v3/datasets/{}_0/downloads/data?format=csv&spatialRefId=4326&where=1%3D1',
            'https://opendata.arcgis.com/api/v3/datasets/{}_0/downloads/data?format=csv&spatialRefId=4326']
NUM = ['n_total', 'n_tanker', 'n_cargo', 'n_container', 'n_dry_bulk', 'capacity']


def chk_query_filter(c0):
    rows = []
    for cid in CHOKE:
        rows += paged('Daily_Chokepoints_Data', {'where': "portid='%s'" % cid, 'outFields': CF}, 10000, tries=3)
    return rows


def chk_query_all(c0):
    want, rows = set(CHOKE), []
    for off in range(0, 40000, 1000):
        page, more = query('Daily_Chokepoints_Data', {'where': '1=1', 'outFields': CF, 'orderByFields': 'date DESC', 'resultOffset': off, 'resultRecordCount': 1000}, tries=3)
        rows += [r for r in page if r['portid'] in want]
        if not more or not page or dkey(page[-1]['date']) < c0:
            break
    return rows


def chk_hub_csv(c0):
    """Full-table CSV export from the ArcGIS Hub download API (does not go through the query gateway)."""
    import csv
    import io
    err = None
    for item in HUB_IDS:
        for tpl in HUB_URLS:
            url = tpl.format(item)
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                    text = r.read().decode('utf-8-sig')
                rd = csv.DictReader(io.StringIO(text))
                want, rows = set(CHOKE), []
                for x in rd:
                    x = {k.strip().lower(): v for k, v in x.items() if k}
                    if x.get('portid') in want:
                        o = {'date': dkey(x.get('date', '')), 'portid': x['portid']}
                        for k in NUM:
                            try:
                                o[k] = float(x.get(k) or 0)
                            except ValueError:
                                o[k] = 0
                        rows.append(o)
                if rows:
                    print('hub csv ok:', url, len(rows), 'rows', file=sys.stderr)
                    return rows
                err = RuntimeError('no matching rows in ' + url)
            except Exception as e:  # noqa: BLE001
                err = e
                print('hub csv failed:', url, e, file=sys.stderr)
    raise RuntimeError(err)


def chokepoints(c0):
    for name, fn in (('filter', chk_query_filter), ('all', chk_query_all), ('hub-csv', chk_hub_csv)):
        try:
            rows = [r for r in fn(c0) if dkey(r['date']) >= c0]
            if rows:
                print('chokepoints via', name, len(rows), 'rows, last', max(dkey(r['date']) for r in rows), file=sys.stderr)
                return rows
        except Exception as e:  # noqa: BLE001
            print('chokepoints via %s failed: %s' % (name, e), file=sys.stderr)
    raise RuntimeError('all chokepoint sources failed')


def main():
    today = dt.date.today()
    d0, c0 = (today - dt.timedelta(800)).isoformat(), (today - dt.timedelta(440)).isoformat()

    ports, missing = [], []
    for pid in TR_PORTS:
        try:
            ports += paged('Daily_Ports_Data', {'where': "portid = '%s' AND date >= DATE '%s'" % (pid, d0), 'outFields': 'date,portname,' + ','.join(PF)}, 3000)
        except Exception as e:  # noqa: BLE001
            print('port failed', pid, e, file=sys.stderr)
            missing.append(pid)
    if not ports or len(missing) > len(TR_PORTS) // 2:
        sys.exit('too many ports failed (%d/%d); keeping the old file' % (len(missing), len(TR_PORTS)))

    tr = {}
    for r in ports:
        k = dkey(r['date'])
        o = tr.setdefault(k, {'date': k})
        for f in PF:
            o[f] = o.get(f, 0) + (r.get(f) or 0)
    last = max(tr)
    lt = dt.date.fromisoformat(last)

    def agg(a, b):
        a, b, m = a.isoformat(), b.isoformat(), {}
        for r in ports:
            if a <= dkey(r['date']) <= b:
                o = m.setdefault(r['portname'], {'portname': r['portname']})
                for f in PP:
                    o[f] = o.get(f, 0) + (r.get(f) or 0)
        return list(m.values())

    try:
        chk = chokepoints(c0)
    except Exception as e:  # noqa: BLE001
        print('chokepoints failed:', e, file=sys.stderr)
        chk = []
    for r in chk:
        r['date'] = dkey(r['date'])

    out = {'updated': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'last': last,
           'tr': [tr[k] for k in sorted(tr)],
           'p1': agg(lt - dt.timedelta(27), lt), 'p0': agg(lt - dt.timedelta(391), lt - dt.timedelta(364)),
           'chk': sorted(chk, key=lambda r: (r['portid'], r['date'])), 'missing': missing}
    p = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'portwatch.txt'
    if not chk and p.exists():  # keep yesterday's chokepoints rather than blanking them
        try:
            out['chk'] = json.loads(p.read_text(encoding='utf-8')).get('chk', [])
        except Exception:  # noqa: BLE001
            pass
    p.write_text(json.dumps(out, separators=(',', ':')), encoding='utf-8')
    print('portwatch: %d days to %s, %d/%d ports, %d chokepoint rows' % (len(out['tr']), last, len(TR_PORTS) - len(missing), len(TR_PORTS), len(out['chk'])))


if __name__ == '__main__':
    main()
