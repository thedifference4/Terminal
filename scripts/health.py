#!/usr/bin/env python3
"""Source health for the page's warning line → data/health.txt (hourly, feeds.yml).

For every scheduled workflow: is the newest finished run a failure, or is the last success too old? Plus files that only
arrive once a secret is set. Reads the GitHub REST API with the workflow's own token (GH_TOKEN, actions: read).
Only problems are listed; an empty table means every source is healthy. src/health.js shows them."""
import datetime as dt
import json
import os
import pathlib
import subprocess
import sys

D = pathlib.Path(__file__).resolve().parent.parent / 'data'
REPO = os.environ.get('GITHUB_REPOSITORY', 'thedifference4/Terminal')
TZ = dt.timezone(dt.timedelta(hours=3))
NOW = dt.datetime.now(dt.timezone.utc)
# workflow file: (name on the page, longest normal gap between two successes in weekday hours)
WF = {
    'heatmap.yml': ('Fiyatlar ve ısı haritası', 13), 'feeds.yml': ('KAP, VİOP ve piyasa geçmişi', 14), 'wgb.yml': ('Dünya tahvilleri ve CDS', 15),
    'mm.yml': ('Para piyasası', 15), 'daily.yml': ('EVDS günlük', 26), 'funds.yml': ('TEFAS fonları', 28), 'fundhold.yml': ('Fon portföyleri', 28),
    'fundamentals.yml': ('Temel analiz', 28), 'options.yml': ('Opsiyonlar', 24), 'treasury.yml': ('Hazine borçlanması', 26), 'dcf.yml': ('DCF verileri', 14),
    'makro-evds.yml': ('Makro · EVDS', 24), 'makro-bddk.yml': ('Makro · BDDK', 30), 'makro-tbb.yml': ('Makro · TBB', 30), 'makro-tuik.yml': ('Makro · TÜİK', 30),
    'ecocore.yml': ('Enflasyon çekirdek', 30), 'portwatch.yml': ('Limanlar (PortWatch)', 30), 'flights.yml': ('Uçuşlar', 30), 'pol.yml': ('POL', 20),
    'pxhist.yml': ('Fiyat geçmişi', 28), 'fred.yml': ('FRED makro', 28), 'deepus.yml': ('ABD uzun bilançolar', 24 * 6), 'deepfin.yml': ('BIST uzun bilançolar', 24 * 6),
    'acad.yml': ('Akademik veri', 24 * 6), 'pxyear.yml': ('Yıl sonu fiyatları', 24 * 6),
}
# data that has never arrived because its source wants a secret first: file → (workflow, secret)
KEYS = {'fred.json': ('fred.yml', 'FRED_API_KEY'), 'dcf/deepus': ('deepus.yml', 'SEC_USER_AGENT')}


def weekday_hours(a, b):
    """Hours from a to b without Saturday and Sunday (most jobs rest at the weekend)."""
    h, t = 0, a
    while t < b:
        step = min(dt.timedelta(hours=1), b - t)
        if t.astimezone(TZ).weekday() < 5:
            h += step.total_seconds() / 3600
        t += step
    return h


def runs(wf):
    r = subprocess.run(['gh', 'api', f'repos/{REPO}/actions/workflows/{wf}/runs?status=completed&branch=main&per_page=40'], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[:150])
    # a job killed by its time limit is reported as 'cancelled', like a run replaced in the queue; the long ones are the time-outs
    long = lambda x: (when(x) - dt.datetime.fromisoformat(x['run_started_at'].replace('Z', '+00:00'))).total_seconds() > 900
    return [x for x in json.loads(r.stdout)['workflow_runs']
            if x['conclusion'] in ('success', 'failure', 'timed_out', 'startup_failure') or (x['conclusion'] == 'cancelled' and long(x))]


def when(x):
    return dt.datetime.fromisoformat(x['updated_at'].replace('Z', '+00:00'))


def main():
    rows, seen = [], 0
    waiting = {wf: key for f, (wf, key) in KEYS.items() if not (D / f).exists()}
    for wf, (name, gap) in WF.items():
        if wf in waiting:
            rows.append((name, 'anahtar', '', f'GitHub secret bekliyor: {waiting[wf]}'))
            continue
        try:
            rs = runs(wf)
        except Exception as e:  # noqa: BLE001
            print(wf, e)
            continue
        seen += 1
        ok = next((x for x in rs if x['conclusion'] == 'success'), None)
        last = when(ok).astimezone(TZ).strftime('%d.%m %H:%M') if ok else ''
        bad = 0
        for x in rs:
            if x['conclusion'] == 'success':
                break
            bad += 1
        if bad >= 2 or (bad and gap > 20):  # one failed run of an hourly job repairs itself
            rows.append((name, 'hata', last, f'son {bad} çalışma hata verdi'))
        elif ok and weekday_hours(when(ok), NOW) > gap:
            rows.append((name, 'eski', last, 'beklenen sürede yenilenmedi'))
    if not seen:
        sys.exit('no workflow could be read; keeping the previous file')
    out = ('## metadata\nsource: GitHub Actions run history (scripts/health.py)\n' f'updated: {NOW.astimezone(TZ):%Y-%m-%d %H:%M} Istanbul\nchecked: {seen}\n'
           '## data\n```tsv\nname\tstate\tlast_ok\tnote\n' + ''.join('\t'.join(r) + '\n' for r in rows) + '```\n')
    (D / 'health.txt').write_text(out, encoding='utf-8')
    print(out)


if __name__ == '__main__':
    main()
