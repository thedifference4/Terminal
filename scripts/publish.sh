#!/bin/bash
# Build the page and push data/*.txt with it (GitHub Actions): publish.sh "commit title"
git config user.name "feeds-bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
python3 build.py || exit 1
git add data/*.txt data/fund_size.tsv index.html
if git diff --cached --quiet; then echo "no change"; exit 0; fi
git commit -q -m "$1 $(TZ=Europe/Istanbul date +'%d.%m.%Y %H:%M')"
for i in 1 2 3; do
  git pull -q --rebase -X theirs origin main || { git rebase --abort; exit 1; }
  python3 build.py
  git add index.html data/manifest.txt
  git diff --cached --quiet || git commit -q -m "Rebuild index.html after $1 update"
  git push -q origin HEAD:main && exit 0
  sleep 10
done
exit 1
