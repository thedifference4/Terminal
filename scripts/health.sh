#!/usr/bin/env bash
# Data freshness per tab, for the status reports. Needs only `gh` (REST).
# Usage: bash health.sh            (prints one line per item: OK / ESKİ / YOK)
# Limits are minutes since the file's last commit; "gün" = must be from today (Istanbul) once its daily run is due.
R=repos/thedifference4/Terminal
now=$(date +%s); today=$(TZ=Europe/Istanbul date +%F); hm=$(TZ=Europe/Istanbul date +%H%M); dow=$(TZ=Europe/Istanbul date +%u)
age() { local t; t=$(gh api "$R/commits?path=$1&per_page=1" --jq '.[0].commit.committer.date' 2>/dev/null); [ -z "$t" ] && { echo "- -"; return; }; echo "$(( (now - $(date -d "$t" +%s)) / 60 )) $(TZ=Europe/Istanbul date -d "$t" +'%d.%m %H:%M')"; }
chk() { # label path limit_min|gun from_hhmm [until_hhmm]
  local a; read -r m when <<<"$(age "$2")"
  if [ "$m" = "-" ]; then echo "YOK  $1 ($2)"; return; fi
  local st=OK
  if [ "$dow" -le 5 ] && [ "$hm" -ge "${4:-0000}" ] && [ "$hm" -le "${5:-2359}" ]; then
    if [ "$3" = gun ]; then [ "$(TZ=Europe/Istanbul date -d "$(gh api "$R/commits?path=$2&per_page=1" --jq '.[0].commit.committer.date')" +%F)" = "$today" ] || st=ESKİ
    elif [ "$m" -gt "$3" ]; then st=ESKİ; fi
  fi
  printf '%-4s %-28s son %s\n' "$st" "$1" "$when"
}
chk "Piyasa/BIST fiyatları"   data/bist_quotes.txt 35  0930 2240
chk "ABD fiyatları"           data/us_quotes.txt   35  0930 2240
chk "Isı haritası BIST"       data/heat_bist.txt   35  1030 1845
chk "Isı haritası Nasdaq"     data/heat_ndx.txt    35  0930 2240
chk "Hacim liderleri ABD"     data/heat_usx.txt    45  0930 2240
chk "FX kurlar"               data/fx.txt          35  0930 2240
chk "Bant"                    data/band.txt        35  0930 2240
chk "FX forward/olasılık"     data/fx_fwd.txt      95  1000 1945
chk "VİOP endeks vadeli"       data/viop_idx.txt    95  1000 1945
chk "Emtia kontango"          data/metal_curve.txt 95  1000 1945
chk "Piyasa özeti/kazananlar" data/gainers.txt     95  1000 1945
chk "Ekonomik takvim"         data/cal_global.txt  95  1000 1945
chk "Emtia/FX geçmiş grafikleri" data/cmh1.txt     95  1000 1945
chk "BIST teknik özet"         data/tech.txt        95  1000 1945
chk "Bant başlıkları (stories)" data/stories.txt  95  1000 1945
chk "Haber gündem"            data/gundem.txt      95  1000 1945
chk "KAP"                     data/kap.txt         95  1000 2240
chk "Faizler/EVDS (günlük)"   data/rates.txt       gun 1030
chk "Fonlar TEFAS"            data/fq1.txt         gun 1030
chk "Fon kartları (fd1-6)"     data/fd1.txt         gun 1030
chk "Fon kategorileri"        data/fc_hisse.txt    gun 1030
chk "Temel analiz (TEMEL)"    data/fa_bist.txt     gun 1100
chk "KAP mali tablolar"       data/fin_bist.txt    gun 1100
chk "Denizcilik/PortWatch"    data/portwatch.txt   gun 0900
wf() { # label workflow due_hhmm : today's latest run must be a success (these commit only when the source has new data)
  local r run; r=$(gh api "$R/actions/workflows/$2/runs?per_page=10" --jq '[.workflow_runs[]|select(.conclusion!=null)][0]|"\(.conclusion) \(.created_at)"')
  run=$(gh api "$R/actions/workflows/$2/runs?per_page=1" --jq '.workflow_runs[0].status'); [ "$run" = completed ] && run="" || run=", şu an çalışıyor"
  read -r c t <<<"$r"; local st=OK
  if [ "$dow" -le 5 ] && [ "$hm" -ge "$3" ]; then [ "$c" = success ] && [ "$(TZ=Europe/Istanbul date -d "$t" +%F)" = "$today" ] || st=ESKİ; fi
  printf '%-4s %-28s son %s (%s%s)\n' "$st" "$1" "$(TZ=Europe/Istanbul date -d "$t" +'%d.%m %H:%M')" "$c" "$run"
}
wf "E·EVDS bölümü" makro-evds.yml 0900
wf "B·BDDK bölümü" makro-bddk.yml 0900
wf "K·TBB bölümü"  makro-tbb.yml  0900
# site yayını: son başarılı Pages yayını 30 dk içinde mi (yeni commit gelince önceki yayın "cancelled" olur, bu normal)
pt=$(gh api "$R/actions/workflows/434012430/runs?per_page=30" --jq '[.workflow_runs[]|select(.conclusion=="success")][0].updated_at')
pm=$(( (now - $(date -d "$pt" +%s)) / 60 )); st=OK
[ "$dow" -le 5 ] && [ "$hm" -ge 0930 ] && [ "$hm" -le 2240 ] && [ "$pm" -gt 30 ] && st=ESKİ
printf '%-4s %-28s son %s\n' "$st" "Site yayını (Pages)" "$(TZ=Europe/Istanbul date -d "$pt" +'%d.%m %H:%M')"
