#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Một lượt R24 (lỗi monolith, một pod hay dự phòng nóng), người dùng thường. mot-luot.sh <thư mục> <B3|B3s>
# B3: một pod cse-mono như R26. B3s: cse-a (chủ) và cse-b (dự phòng nóng, csf-cse-r24.js, cse-ha.sh).
# Tải danh định 4 tenant, ấm CSE 60 s, đo 180 s, ở giây FAULT_AT (60) tiến trình của CNF bị gây lỗi (process.abort), Kubernetes khởi động lại
# container trong cùng pod, journal nằm trong emptyDir nên còn. THU=1: không root, gọi thẳng NodePort, không tc.
set -euo pipefail; export LC_ALL=C; . "$(dirname "$0")/goi.sh"
DIR=$1; CF=$2; WARM=${WARM:-60}; DUR=${DUR:-180}; AT=${FAULT_AT:-60}; THU=${THU:-0}
[[ $CF =~ ^(B3|B3s)$ ]]; mkdir -p "$(dirname "$DIR")"; mkdir "$DIR"
case $CF in B3) want=cse-mono;; B3s) want="cse-a cse-b";; esac
sel(){ case $1 in cse-a) echo app=cse-mono,inst=a;; cse-b) echo app=cse-mono,inst=b;; *) echo app=$1;; esac; }
vai(){ curl -s -m 1 "http://$1:9100/role" | python3 -c "import json,sys;print(json.load(sys.stdin)['role'])" 2>/dev/null || echo -; }
$K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono cse-a cse-b --ignore-not-found --wait=true >/dev/null
for k in $(seq 120); do [ -z "$($K get pods -l 'app in (regsec,subnot,dmr,dmg,misc,dmrsub,cse-mono)' -o name)" ] && break; sleep 1; done
if [ $CF = B3s ]; then CM=csf-cse-code-r24 bash $A/cse-ha.sh | $K apply -f - >/dev/null; else CM=csf-cse-code-r24 MODE=mono PLACE= bash $A/csf-cse8-sm2.sh | $K apply -f - >/dev/null; fi
# Pod dự phòng cố ý không sẵn sàng (readiness trên cổng Mca), nên chỉ đợi pod chủ sẵn sàng và pod dự phòng chạy.
$K rollout status deploy ${want%% *} --timeout=300s >/dev/null
[ $CF = B3s ] && $K wait --for=jsonpath='{.status.phase}'=Running pod -l app=cse-mono,inst=b --timeout=300s >/dev/null
[ $CF = B3s ] && for k in $(seq 60); do $K get pods -l app=cse-mono -o jsonpath='{range .items[*]}{.status.podIP} {end}' > /tmp/r24ip.$$; n=0; for ip in $(cat /tmp/r24ip.$$); do [ "$(vai $ip)" = standby ] && n=1; done; [ $n = 1 ] && break; sleep 1; done; rm -f /tmp/r24ip.$$
for k in $(seq 60); do c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true); [ "$c" = 200 ] && break; sleep 1; done
echo "lượt $(basename $DIR): $CF, lỗi pod chủ ở giây $AT, ấm $WARM s, đo $DUR s, HTTP $c" > $DIR/setup.log; [ "$c" = 200 ]
$K get pods -o wide > $DIR/pods.txt
for d in $want; do [ "$($K get pods -l $(sel $d) -o json | python3 -c "import json,sys;print(' '.join(p['spec']['nodeName'] for p in json.load(sys.stdin)['items'] if not p['metadata'].get('deletionTimestamp')))")" = node1 ] || { echo "LỖI pod sai chỗ: $d" >> $DIR/setup.log; exit 3; }; done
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
declare -A PIP; for d in $want; do PIP[$d]=$($K get pod -l $(sel $d) -o jsonpath='{.items[0].status.podIP}'); done
FT=; for d in $want; do [ $CF = B3 ] || [ "$(vai ${PIP[$d]})" = active ] && FT=$d; done; [ -n "$FT" ] || { echo "LỖI không thấy pod chủ" >> $DIR/setup.log; exit 3; }
DMR=$($K get svc dmr -o jsonpath='{.spec.clusterIP}'); P0="$($K get pod -l $(sel $FT) -o jsonpath='{.items[0].metadata.name} {.items[0].status.containerStatuses[0].restartCount}')"
t0=$(date +%s%3N); curl -s -m 2 -X POST "http://${PIP[$FT]}:9100/fault" >/dev/null || true
# Thời điểm Mca trả lời lại qua Service dmr (cổng 8003), đo mỗi 50 ms tới 60 s.
up=-1; for k in $(seq 1200); do [ "$(curl -s --connect-timeout 1 -m 1 -o /dev/null -w '%{http_code}' http://$DMR:8003/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json')" = 200 ] && { up=$(( $(date +%s%3N) - t0 )); break; }; sleep 0.05; done
echo "{\"cnf\":\"$FT\",\"pod\":\"${P0% *}\",\"restart_before\":${P0#* },\"t\":$t0,\"up_ms\":$up}" > $DIR/fault.json
hong=0; for x in "${IDS[@]}"; do cho $x || hong=1; done; wait $DK || true
bash $A/dk.sh > $DIR/dieukien-sau.txt; $K get pods -o wide > $DIR/pods-after.txt
$K get pods -o json | python3 -c "import json,sys;[print(p['metadata']['labels'].get('app')+'-'+p['metadata']['labels'].get('inst','x'),p['metadata']['name'],p['status']['containerStatuses'][0]['restartCount']) for p in json.load(sys.stdin)['items'] if p['metadata']['labels'].get('app')]" > $DIR/restart.txt
for d in $want; do echo "{\"role\":\"$d\",\"vai\":\"$(vai ${PIP[$d]})\",\"m\":$(curl -s -m 5 "http://${PIP[$d]}:9100/metrics" || echo null)}"; done > $DIR/metrics.jsonl
# Journal của pod đang làm chủ (state-chu.jsonl, dùng để đếm ghi mất); pod kia ghi vào ban-sao-*.jsonl.
for d in $want; do if [ "$(vai ${PIP[$d]})" = active ]; then o=state-chu.jsonl; else o=ban-sao-$d.jsonl; fi; curl -s -m 20 "http://${PIP[$d]}:9100/state" > $DIR/$o; done
$K logs --previous ${P0% *} > $DIR/log-truoc-loi.txt 2>&1 || true; for d in $want; do $K logs -l $(sel $d) --tail 20 > $DIR/log-$d.txt 2>&1 || true; done
[ $hong = 0 ] || { echo "LỖI bộ tải" >> $DIR/setup.log; exit 3; }
[ $up -ge 0 ] || { echo "LỖI CNF không trả lời lại trong 60 s" >> $DIR/setup.log; exit 3; }
# Tiêu chí loại, đặt trước khi đo: mọi tenant thiết lập AE, CNT, SUB đều 201. Lỗi, mất ghi, mất thông báo, độ trễ KHÔNG là tiêu chí.
[ "$(cat $DIR/t[0-3].err | grep -c 'setup AE 201, CNT 201, SUB 201')" = 4 ] || { echo "THIẾT LẬP KHÔNG ĐỦ 201" >> $DIR/setup.log; exit 4; }
