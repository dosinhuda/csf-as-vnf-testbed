#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy thử S6 với nhiều bộ tham số, mỗi lần 90 giây. Dùng: bash s6cal.sh "tên OP RATE LIM SUBS [mono|split] [NOTIFY_FAIR] [NOTIFY_RATE]" ...
cd ~/csf-testbed/deploy; R=~/csf-testbed/results2
for spec in "$@"; do
  set -- $spec; n=$1
  NOTIFY_FAIR=${7:-0} NOTIFY_RATE=${8:-0} MODE=${6:-mono} FABRIC=on S6_OP=$2 S6_RATE=$3 S6_LIM=$4 S6_SUBS=$5 ./run-exp2.sh "vong2/s6cal-$n" S6 90 > $R/.s6cal-$n.out 2>&1
  D=$R/vong2/s6cal-$n
  cpu=$(node -e '
    const fs = require("fs"); let s = "";
    for (const l of fs.readFileSync(process.argv[1], "utf8").trim().split("\n")) { const j = JSON.parse(l); if (j.m) s += `${j.role}=${Math.round(j.m.cpu_ms / 950)}% `; }
    console.log(s)' $D/metrics.jsonl)
  drops=$(grep -A1 -E "police 0x6(5|6|7|8) " $D/tc-police.txt | grep -o "dropped [0-9]*" | awk '{s=s" "$2} END{print s}')
  echo "== $spec | CPU (phần trăm một lõi, cả lần chạy): $cpu| drop t0 lớp0-3:$drops"
  node loadgen/cmp-groups.js 15 90 $D | grep -E "others|DISF|CINF|'t0'.*NOTIFY"
done
sudo fabric/tc-fabric2.sh clear >/dev/null
