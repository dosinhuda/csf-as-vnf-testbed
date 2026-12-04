#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Một lượt R26 (lỗi một CNF khi đang tải), người dùng thường. mot-luot.sh <thư mục> <B3|P-regsec|P-subnot|P-dmr|P-dmg|Q-dmrsub>
# Tải danh định 4 tenant, ấm CSE 60 s, đo 180 s, ở giây FAULT_AT (60) tiến trình của CNF bị gây lỗi (process.abort), Kubernetes khởi động lại
# container trong cùng pod, journal nằm trong emptyDir nên còn. THU=1: không root, gọi thẳng NodePort, không tc.
set -euo pipefail; export LC_ALL=C; . "$(dirname "$0")/goi.sh"
DIR=$1; CF=$2; WARM=${WARM:-60}; DUR=${DUR:-180}; AT=${FAULT_AT:-60}; THU=${THU:-0}
[[ $CF =~ ^(B3|P-regsec|P-subnot|P-dmr|P-dmg|Q-dmrsub)$ ]]; mkdir -p "$(dirname "$DIR")"; mkdir "$DIR"
case $CF in B3) MODE=mono FT=cse-mono want=cse-mono;; P-*) MODE=split FT=${CF#P-} want="regsec subnot dmr dmg misc";; Q-*) MODE=pool FT=dmrsub want="regsec dmrsub dmg misc";; esac
svc(){ case $1 in cse-mono|dmrsub) csfurl dmr;; *) csfurl $1;; esac; }
$K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true >/dev/null
for k in $(seq 120); do [ -z "$($K get pods -l 'app in (regsec,subnot,dmr,dmg,misc,dmrsub,cse-mono)' -o name)" ] && break; sleep 1; done
CM=csf-cse-code-r26 MODE=$MODE PLACE= bash $A/csf-cse8-sm2.sh | $K apply -f - >/dev/null
for d in $want; do $K rollout status deploy $d --timeout=300s >/dev/null; done
for k in $(seq 60); do c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true); [ "$c" = 200 ] && break; sleep 1; done
echo "lượt $(basename $DIR): $CF, lỗi $FT ở giây $AT, ấm $WARM s, đo $DUR s, HTTP $c" > $DIR/setup.log; [ "$c" = 200 ]
$K get pods -o wide > $DIR/pods.txt
for d in $want; do [ "$($K get pods -l app=$d -o json | python3 -c "import json,sys;print(' '.join(p['spec']['nodeName'] for p in json.load(sys.stdin)['items'] if not p['metadata'].get('deletionTimestamp')))")" = node1 ] || { echo "LỖI pod sai chỗ: $d" >> $DIR/setup.log; exit 3; }; done
lg(){ local i=$1 t=$2 o=$3; shift 3; local f=$DIR/lenh-$o.sh X=; [ $THU = 1 ] && X="--notify-port 91$i$i"
  echo "exec node $A/loadgen-abc.js --host 192.168.250.1 --tenant $t --bind ${IP[$i]} $X $* --out $DIR/$o.csv 2>$DIR/$o.err" > $f
  if [ $THU = 1 ]; then bash $f & ID=$!; else gui ns $i $f; fi; }
cho(){ if [ $THU = 1 ]; then wait $1; else doi $1 900 > /dev/null; fi; }
tcd(){ if [ $THU = 1 ]; then echo "THU: bỏ qua tc $*"; else g tc $1 $2; fi >> $DIR/setup.log; }
declare -a IP IDS; for i in 0 1 2 3; do if [ $THU = 1 ]; then IP[$i]=192.168.1.112; else IP[$i]=$(g ue $i); fi; [[ ${IP[$i]} =~ ^[0-9.]+$ ]] || { echo "LỖI ue-t$i chưa gắn" >> $DIR/setup.log; exit 3; }; done
bash $A/dk.sh > $DIR/dieukien-truoc.txt
if [ $WARM -gt 0 ]; then tcd on 30; IDS=(); for i in 0 1 2 3; do lg $i w$i am-w$i --dur $WARM --rates CIN=12,RET=4.8,REG=2,DIS=0.4; IDS+=($ID); done; for x in "${IDS[@]}"; do cho $x || { echo "LỖI phần ấm" >> $DIR/setup.log; exit 3; }; done; sleep 5; fi
tcd on 1
bash $A/dk.sh mau $DUR > $DIR/dieukien-trong.txt & DK=$!
IDS=(); for i in 0 1 2 3; do lg $i t$i t$i --dur $DUR --rates CIN=3,RET=1.2,REG=0.5,DIS=0.1 --drain-max 60 --drain-idle 15; IDS+=($ID); done
sleep $AT
U=$(svc $FT); P0=$($K get pod -l app=$FT -o jsonpath='{.items[0].metadata.name} {.items[0].status.containerStatuses[0].restartCount}')
t0=$(date +%s%3N); curl -s -m 2 -X POST "$U/fault" >/dev/null || true
# Thời điểm CNF trả lời lại (giao diện CSF), đo mỗi 50 ms tới 60 s.
up=-1; for k in $(seq 1200); do curl -s --connect-timeout 1 -m 1 -o /dev/null "$U/metrics" && { up=$(( $(date +%s%3N) - t0 )); break; }; sleep 0.05; done
echo "{\"cnf\":\"$FT\",\"pod\":\"${P0% *}\",\"restart_before\":${P0#* },\"t\":$t0,\"up_ms\":$up}" > $DIR/fault.json
hong=0; for x in "${IDS[@]}"; do cho $x || hong=1; done; wait $DK || true
bash $A/dk.sh > $DIR/dieukien-sau.txt; $K get pods -o wide > $DIR/pods-after.txt
$K get pods -o json | python3 -c "import json,sys;[print(p['metadata']['labels'].get('app'),p['metadata']['name'],p['status']['containerStatuses'][0]['restartCount']) for p in json.load(sys.stdin)['items'] if p['metadata']['labels'].get('app')]" > $DIR/restart.txt
for d in $want; do echo "{\"role\":\"$d\",\"m\":$(curl -s -m 5 "$(svc $d)/metrics" || echo null)}"; done > $DIR/metrics.jsonl
for d in $want; do curl -s -m 20 "$(svc $d)/state" > $DIR/state-$d.jsonl; done
$K logs --previous deploy/$FT > $DIR/log-truoc-loi.txt 2>&1 || true
[ $hong = 0 ] || { echo "LỖI bộ tải" >> $DIR/setup.log; exit 3; }
[ $up -ge 0 ] || { echo "LỖI CNF không trả lời lại trong 60 s" >> $DIR/setup.log; exit 3; }
# Tiêu chí loại, đặt trước khi đo: mọi tenant thiết lập AE, CNT, SUB đều 201. Lỗi, mất ghi, mất thông báo, độ trễ KHÔNG là tiêu chí.
[ "$(cat $DIR/t[0-3].err | grep -c 'setup AE 201, CNT 201, SUB 201')" = 4 ] || { echo "THIẾT LẬP KHÔNG ĐỦ 201" >> $DIR/setup.log; exit 4; }
