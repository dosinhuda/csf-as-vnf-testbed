# SPDX-License-Identifier: AGPL-3.0-or-later
set -e
cd "/Users/peterDo/Desktop/Science Research/wiki/analysis"; S=/private/tmp/claude-501/-Users-peterDo-Desktop-Science-Research/237157b9-e286-49b3-8f62-4db1dc11950f/scratchpad
node paper3-testbed/tools/p3v6-build.js paper3-ieee-csf-as-vnf-ver-6-4-src.md $S/p64.md
# bản nháp: dấu chờ hiện thành [PENDING ...]; nguồn giữ nguyên
perl -pi -e 's/CHO-([A-Z0-9-]+)/[PENDING: $1]/g unless /^Ghi chú/' $S/p64.md
ln -sfn "$PWD/paper3-testbed" $S/paper3-testbed
node paper3-testbed/tools/access-build.js ../../raw/Access-Template-2024.docx $S/p64.md $S/p64.docx "CSF-Aware Network QoS for Multitenant oneM2M"
W=~/Library/Containers/com.microsoft.Word/Data/p2pdf; cp $S/p64.docx $W/p364.docx; rm -f $W/p364.pdf
osascript -e "with timeout of 170 seconds" -e 'tell application "Microsoft Word"' -e "open POSIX file \"$W/p364.docx\"" -e 'delay 3' -e "save as active document file name \"$W/p364.pdf\" file format format PDF" -e 'close active document saving no' -e 'end tell' -e 'end timeout'
cp $W/p364.pdf $S/p64.pdf;  rm -rf $S/pg; mkdir $S/pg; osascript -l JavaScript paper3-testbed/tools/pdf2png.js $S/p64.pdf $S/pg
