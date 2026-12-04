#!/usr/bin/env python3
"""Builds index.html (a single self-contained page: the TCMB terminal) from src/, vendor/ and data/.

data/ holds raw EVDS answers (markdown tables). They are kept current by scripts/update.py,
which merges small recent-window fetches into them; see that file for the series codes.
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
IDS = ['cb_ab', 'cb_res', 'cb_irfcl', 'cb_m', 'cb_fx', 'cb_liqd', 'mc_gdp', 'mc_sec', 'mc_lab', 'mc_fis', 'bp_ca', 'bp_fin', 'bp_trd', 'bp_px', 'bp_ext', 'bp_iip', 'bp_st',
       'bp_srv', 'bp_inc', 'bp_isx', 'bp_ism', 'bp_gold', 'bp_und', 'tr_tou', 'tr_touq', 'fdi_in', 'fdi_out', 'fdi_stk', 'fdi_ult', 'prt', 'prt_eb', 'ed_cur', 'ed_ins', 'ed_crt', 'ed_crk', 'ed_cro', 'ed_crc', 'ed_poz', 'ed_stm', 'ed_rm', 'ed_ds', 'ed_wk', 'rs_lr', 'und_tih', 'und_tit', 'und_yih', 'und_yit', 'und_tbg', 'und_ybg', 'tr_zyvs', 'ed_kvdk', 'iip_dep', 'rs_irfcl', 'bp_uv', 'cli', 'fis_gen', 'fis_gel', 'fis_gid', 'fis_debt', 'lab_sa', 'lab_y', 'lab_nsa', 'lab_ynsa', 'gdp_sa', 'gdp_inc', 'gdp_prod', 'gdp_prsa', 'gdp_gfcf', 'gdp_hh', 'gdpa_main', 'gdpa_a21', 'gdpa_a21z', 'gdpa_coi', 'gdpa_coiz', 'prv']


def read(p):
    return (ROOT / p).read_text(encoding='utf-8')


def main():
    raw = {}
    for i in IDS:
        f = ROOT / 'data' / f'{i}.txt'
        raw[i] = f.read_text(encoding='utf-8') if f.exists() else ''
    # sanity checks so a bad fetch never replaces a good page
    for i, n in (('cb_ab', 50), ('cb_res', 50), ('cb_liqd', 50), ('cb_irfcl', 12), ('mc_gdp', 20), ('mc_sec', 20), ('mc_lab', 24), ('mc_fis', 24), ('bp_ca', 24), ('bp_fin', 24), ('bp_trd', 24), ('bp_px', 24), ('bp_ext', 12), ('bp_iip', 12), ('bp_st', 24),
                 ('bp_srv', 24), ('bp_inc', 24), ('bp_isx', 24), ('bp_ism', 24), ('bp_gold', 24), ('bp_und', 24), ('tr_tou', 24), ('tr_touq', 12), ('fdi_in', 24), ('fdi_out', 24), ('fdi_stk', 8), ('fdi_ult', 4), ('prt', 12), ('prt_eb', 24), ('ed_cur', 12), ('ed_ins', 12), ('ed_crt', 12), ('ed_crk', 8), ('ed_cro', 8), ('ed_crc', 8), ('ed_poz', 12), ('ed_stm', 24), ('ed_rm', 8), ('ed_ds', 24), ('ed_wk', 40), ('rs_lr', 60), ('und_tih', 12), ('und_tit', 12), ('und_yih', 12), ('und_yit', 12), ('und_tbg', 12), ('und_ybg', 12), ('tr_zyvs', 12), ('ed_kvdk', 12), ('iip_dep', 12), ('rs_irfcl', 12), ('bp_uv', 12), ('cli', 10), ('fis_gen', 10), ('fis_gel', 10), ('fis_gid', 10), ('fis_debt', 10), ('lab_sa', 10), ('lab_y', 10), ('lab_nsa', 10), ('lab_ynsa', 10), ('gdp_sa', 10), ('gdp_inc', 10), ('gdp_prod', 10), ('gdp_prsa', 10), ('gdp_gfcf', 10), ('gdp_hh', 10), ('gdpa_main', 10), ('gdpa_a21', 10), ('gdpa_a21z', 10), ('gdpa_coi', 10), ('gdpa_coiz', 10), ('prv', 10)):
        if raw[i].count('\n|') < n:
            sys.exit(f'{i}.txt looks empty or malformed; not building')
    asof = read('data/asof.txt').strip()

    part = read('src/template.html').replace('__ASOF__', asof)
    style_start, style_end = part.index('<style>'), part.index('</style>') + len('</style>')
    style, body = part[style_start:style_end], (part[:style_start] + part[style_end:]).strip()
    g45 = []
    gf = ROOT / 'data45' / 'groups.tsv'
    if gf.exists():
        g45 = [l.split('\t')[:5] for l in gf.read_text(encoding='utf-8').splitlines() if l.strip() and (ROOT / 'data45' / (l.split('\t')[0] + '.json')).exists()]
    cats = []
    cf = ROOT / 'meta' / 'categories.tsv'
    if cf.exists():
        cats = [[l.split('\t')[0].replace('.0', ''), l.split('\t')[1].strip()] for l in cf.read_text(encoding='utf-8').splitlines() if '\t' in l]
    data_js = 'window.TT_CAT = ' + json.dumps(cats, ensure_ascii=False) + ';\nwindow.TT_ASOF = ' + json.dumps(asof) + ';\nwindow.TT_RAW = ' + json.dumps(raw, ensure_ascii=False) + ';\nwindow.TT_G45 = ' + json.dumps(g45, ensure_ascii=False) + ';'
    safe = lambda s: s.replace('</script', '<\\/script')

    html = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="1800">
<title>Ağababa Terminal · TCMB-EVDS · BDDK · TBB</title>
{style}
<script>{read('vendor/d3.min.js')}</script>
<script>{safe(data_js)}</script>
<script>{read('src/shim.js')}</script>
</head>
<body>
<div id="dash-root">
{body}
</div>
<script>{read('src/charts.js')}</script>
<script>{read('src/logic.js')}</script>
<script>{read('src/clock.js')}</script>
<script>{read('src/cbrt.js')}</script>
<script>{read('src/macro.js')}</script>
<script>{read('src/macro2.js')}</script>
<script>{read('src/bop.js')}</script>
<script>{read('src/bop2.js')}</script>
<script>{read('src/bop3.js')}</script>
<script>{read('src/fin1.js')}</script>
<script>{read('src/fin2.js')}</script>
<script>{read('src/real.js')}</script>
<script>{read('src/cbm.js')}</script>
<script>{read('src/fxm.js')}</script>
<script>{read('src/svy.js')}</script>
<script>{read('src/bddk.js')}</script>
<script>{read('src/bddk2.js')}</script>
<script>{read('src/tbb.js')}</script>
<script>{read('src/calc.js')}</script>
<script>{read('src/tuik.js')}</script>
<script>{read('src/tuik2.js')}</script>
<script>{read('src/hmb.js')}</script>
<script>{read('src/home.js')}</script>
<script>{read('src/nav.js')}</script>
</body>
</html>
'''
    (ROOT / 'index.html').write_text(html, encoding='utf-8')
    print('index.html built,', len(html), 'bytes, as of', asof)


if __name__ == '__main__':
    main()
