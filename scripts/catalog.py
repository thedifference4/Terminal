"""Catalogue of every economic table stored in makro/, for the DATA › XPLR explorer (makro/explorer.html).

Runs on GitHub Actions (ecocore.yml) after the EVDS, BDDK, TBB and TÜİK refreshes. No API calls, no model.
Also lists Kenneth French's Data Library tables from data/acad/ (scripts/academic.py) as source 'acad'.
Writes makro/explorer/catalog.json:
  {"asof": ..., "tables": [{"id", "s": source, "p": [level1, level2, level3], "t": title, "f": frequency, "u": unit,
                            "a": first, "z": last, "n": series, "file": path under makro/, "k": file kind, "names": {...}}]}
File kinds: 'cv' = {c, n, d, v} JSON (EVDS data45, TÜİK), 'rows' = BDDK/TBB {items, cols, rows}, 'md' = EVDS markdown table.
"""
import collections
import datetime
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
M = ROOT / 'makro'
FREQ = {'AYLIK': 'M', 'ÜÇ AYLIK': 'Q', 'YILLIK': 'A', 'HAFTALIK(CUMA)': 'W', 'HAFTALIK': 'W', 'İŞ GÜNÜ': 'D', 'GÜNLÜK': 'D', 'ALTI AYLIK': 'S'}


def tsv(p):
    out = []
    for line in p.read_text(encoding='utf-8').splitlines():
        if line.startswith('#') or not line.strip():
            continue
        out.append(line.split('\t'))
    return out


def tr_title(s):
    """Title case that respects Turkish dotted/dotless i (str.title() turns İ into i̇)."""
    low = s.replace('I', 'ı').replace('İ', 'i').lower()
    out = []
    for w in low.split(' '):
        if not w:
            out.append(w)
            continue
        if w in ('ve', 'ile', 'ya', 'da', 'de', 'veya'):
            out.append(w)
            continue
        c = w[0]
        c = 'İ' if c == 'i' else 'I' if c == 'ı' else c.upper()
        out.append(c + w[1:])
    t = ' '.join(out)
    return re.sub(r'\((tcmb|tüik|bddk|hmb|spk|tbb)\)', lambda m: '(' + m.group(1).upper().replace('İ', 'İ') + ')', t)


def evds():
    cats = {}
    for r in tsv(M / 'meta' / 'categories.tsv'):
        code = r[0].split('.')[0]
        name = next((x.strip() for x in r[1:] if x.strip()), code)
        cats[code] = tr_title(name) if name.isupper() else name

    def path(code):
        code = code.split('.')[0]
        lv = [code[:2], code[:4], code[:6]] if len(code) >= 6 else [code[:2], code[:4]] if len(code) >= 4 else [code]
        names = []
        for c in lv:
            if c in cats and (not names or cats[c] != names[-1]):
                names.append(cats[c])
        return (names + ['', '', ''])[:3]

    out = []
    for r in tsv(M / 'data45' / 'groups.tsv'):
        g, cat, title, freq = r[0], r[1], r[2], r[3] if len(r) > 3 else ''
        f = M / 'data45' / f'{g}.json'
        if not f.exists():
            continue
        d = json.loads(f.read_text(encoding='utf-8'))
        dates = [x for x in d.get('d', [])]
        out.append({'id': 'e:' + g, 's': 'evds', 'p': path(cat), 't': d.get('t') or title, 'f': FREQ.get(d.get('f') or freq, '?'), 'u': '',
                    'a': dates[0] if dates else '', 'z': dates[-1] if dates else '', 'n': len(d.get('c', [])), 'file': f'data45/{g}.json', 'k': 'cv'})
    # the terminal's own EVDS sets (makro/data/*.txt): series that are not in data45, named from meta/series.tsv
    sname, sgroup = {}, {}
    for r in tsv(M / 'meta' / 'series.tsv') + tsv(M / 'data45' / 'series.tsv'):
        if len(r) >= 3:
            sname[r[1]] = r[2]
            sgroup[r[1]] = r[0]
    gcat, gtitle = {}, {}
    for r in tsv(M / 'meta' / 'datagroups.tsv'):
        if len(r) >= 3:
            gcat[r[1]] = r[0]
            gtitle[r[1]] = r[2]
    for r in tsv(M / 'data45' / 'groups.tsv'):
        if len(r) >= 3:
            gcat.setdefault(r[0], r[1])
            gtitle.setdefault(r[0], r[2])
    codes45 = {r[1] for r in tsv(M / 'data45' / 'series.tsv') if len(r) >= 2}
    have45 = {e['id'][2:] for e in out}
    for f in sorted((M / 'data').glob('*.txt')):
        lines = [l for l in f.read_text(encoding='utf-8').splitlines() if l.startswith('|')]
        if len(lines) < 3 or 'Tarih' not in lines[0]:
            continue
        codes = [c.strip().replace('_', '.') for c in lines[0].strip('|').split('|')[1:]]
        if all(c in codes45 for c in codes):
            continue  # every series is already in a data45 group
        groups = collections.Counter(sgroup.get(c) for c in codes if sgroup.get(c))
        g = groups.most_common(1)[0][0] if groups else None
        dates = [l.strip('|').split('|')[0].strip() for l in lines[2:]]
        title = gtitle.get(g, f.stem) if len(groups) <= 1 else ' + '.join(gtitle.get(x, x) for x in list(groups)[:3])
        out.append({'id': 'x:' + f.stem, 's': 'evds', 'p': path(gcat.get(g, '')) if g else ['Other EVDS series (named by code)', '', ''], 't': f'{title} · set {f.stem}',
                    'f': freq_of(dates), 'u': '', 'a': dates[0], 'z': dates[-1], 'n': len(codes), 'file': f'data/{f.name}', 'k': 'md',
                    'names': {c: sname.get(c, c) for c in codes}})
    return out


def freq_of(dates):
    d = dates[-1] if dates else ''
    if re.match(r'^\d{4}-Q\d$', d):
        return 'Q'
    if re.match(r'^\d{4}$', d):
        return 'A'
    if re.match(r'^\d{4}-\d{1,2}$', d):
        return 'M'
    return 'D'


BDDK_SEC = {'m': 'Monthly bulletin', 'w': 'Weekly bulletin', 'f': 'FinTürk · provinces', 'b': 'Non-bank finance (BDMK)', 'd': 'Daily bulletin'}
TBB_SEC = {'m': 'Bank financial statements', 'r': 'Risk Center', 'b': 'Provinces & regions'}


def rows_src(src, sec, base):
    idx = json.loads((M / src / 'index.json').read_text(encoding='utf-8'))
    out = []
    for f in idx['files']:
        pre = f['p'].split('/')[0]
        if pre not in sec:
            continue
        a, z = str(f.get('first') or ''), str(f.get('last') or '')
        fq = 'A' if a.endswith('-00') else ('D' if len(a) == 10 else 'M')
        if src == 'tbb' and pre == 'b':
            fq = 'A'
        if src == 'bddk' and pre == 'b':
            fq = 'Q'
        out.append({'id': f'{src[0]}:' + f['p'], 's': src, 'p': [sec[pre], f.get('group') or '', ''], 't': f.get('title') or f['p'], 'f': fq,
                    'u': f.get('unit') or '', 'a': a, 'z': z, 'n': (f.get('items') or 0) * max(1, len(f.get('cols') or [])), 'file': f'{base}/{f["p"]}.gz', 'k': 'rows'})
    return out


def tuik():
    flows = json.loads((M / 'tuik' / 'meta' / 'dataflows.json').read_text(encoding='utf-8'))
    out = []
    for fl in flows:
        th = (fl.get('theme') or []) + ['', '', '']
        for x in fl.get('files') or []:
            multi = len(fl['files']) > 1
            out.append({'id': 'u:' + x['p'], 's': 'tuik', 'p': [th[0] or 'Other', th[1] if th[1] != th[0] else '', th[2] if th[2] not in (th[0], th[1]) else ''],
                        't': (fl.get('tr') or fl['id']) + (f' ({x["f"].lower()})' if multi else ''), 'f': FREQ.get(x['f'], '?'), 'u': '',
                        'a': x.get('first', ''), 'z': x.get('last', ''), 'n': x.get('series', 0), 'file': f'tuik/{x["p"]}.gz', 'k': 'cv', 'kb': x.get('kb')})
    return out


def acad():
    """Kenneth French's Data Library tables (data/acad/, scripts/academic.py), one entry per table."""
    p = ROOT / 'data' / 'acad' / 'index.json'
    if not p.exists():
        return []
    idx = json.loads(p.read_text(encoding='utf-8'))
    out = []
    for f in idx.get('ff', []):
        sec = f.get('section') or 'Data Library'
        sub = 'Daily' if f.get('daily') else ''
        for t in f.get('tables', []):
            out.append({'id': f"f:{f['id']}__{t['k']}", 's': 'acad', 'p': ['Fama-French · ' + sec[:60], sub or f['title'][:70], ''],
                        't': f"{f['title']} — {t['name']}"[:200], 'f': t['f'], 'u': '%', 'a': t['a'], 'z': t['z'], 'n': t['n'],
                        'file': f"../data/acad/ff/{f['id']}__{t['k']}.json.gz", 'k': 'cv'})
    return out


def main():
    tables = evds() + rows_src('bddk', BDDK_SEC, 'bddk') + rows_src('tbb', TBB_SEC, 'tbb') + tuik() + acad()
    (M / 'explorer').mkdir(exist_ok=True)
    out = M / 'explorer' / 'catalog.json'
    try:
        if json.loads(out.read_text(encoding='utf-8')).get('tables') == tables:
            print('catalog.json unchanged')
            return
    except (OSError, ValueError):
        pass
    asof = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3))).strftime('%d.%m.%Y %H:%M')
    (M / 'explorer' / 'catalog.json').write_text(json.dumps({'asof': asof, 'tables': tables}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('catalog.json', collections.Counter(t['s'] for t in tables), sum(t['n'] for t in tables), 'series')


if __name__ == '__main__':
    main()
