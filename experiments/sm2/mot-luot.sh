#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Một lượt SM, người dùng thường. mot-luot.sh <thư mục> <B3|P-dmr|P-misc|Q-dmrsub> <v1|v2>
# v1: chép một lần (mã đã đo trước đây). v2: chuyển hai pha (csf-cse-sm2.js). THU=1: không root, gọi thẳng NodePort, không tc.
set -euo pipefail; . "$(dirname "$0")/goi.sh"
DIR=$1; CF=$2; V=$3; WARM=${WARM:-60}; DUR=${DUR:-120}; MIG=${MIG:-60}; THU=${THU:-0}
[[ $CF =~ ^(B3|P-dmr|P-misc|Q-dmrsub)$ && $V =~ ^v[12]$ ]]; mkdir -p "$(dirname "$DIR")"; mkdir "$DIR"
case $CF in B3) MODE=mono MC=cse-mono want=cse-mono;; P-*) MODE=split MC=${CF#P-} want="regsec subnot dmr dmg misc";; Q-*) MODE=pool MC=dmrsub want="regsec dmrsub dmg misc";; esac
svc(){ case $1 in cse-mono|dmrsub) csfurl dmr;; *) csfurl $1;; esac; }
$K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true >/dev/null
for k in $(seq 120); do [ -z "$($K get pods -l 'app in (regsec,subnot,dmr,dmg,misc,dmrsub,cse-mono)' -o name)" ] && break; sleep 1; done   # đợi pod cũ tắt hẳn
CM=csf-cse-code-sm2$V MODE=$MODE PLACE= bash $A/csf-cse8-sm2.sh | $K apply -f - >/dev/null
for d in $want; do $K rollout status deploy $d --timeout=300s >/dev/null; done
for k in $(seq 60); do c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true); [ "$c" = 200 ] && break; sleep 1; done
echo "lượt $(basename $DIR): $CF $V, ấm $WARM s, đo $DUR s, chuyển $MC ở giây $MIG, HTTP $c" > $DIR/setup.log; [ "$c" = 200 ]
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
sleep $MIG
read -r OP OI ON <<< "$($K get pod -l app=$MC -o jsonpath='{.items[0].metadata.name} {.items[0].status.podIP} {.items[0].spec.nodeName}')"; t0=$(date +%s%3N)
$K logs -f $OP > $DIR/log-cu.txt 2>&1 &
$K patch deploy $MC --type=json -p "[{\"op\":\"replace\",\"path\":\"/spec/strategy\",\"value\":{\"type\":\"RollingUpdate\",\"rollingUpdate\":{\"maxSurge\":1,\"maxUnavailable\":0}}},{\"op\":\"add\",\"path\":\"/spec/template/spec/nodeSelector\",\"value\":{\"kubernetes.io/hostname\":\"node2\"}},{\"op\":\"add\",\"path\":\"/spec/template/spec/tolerations\",\"value\":[{\"key\":\"testbed.role/edge\",\"operator\":\"Exists\",\"effect\":\"NoSchedule\"}]},{\"op\":\"add\",\"path\":\"/spec/template/spec/containers/0/env/-\",\"value\":{\"name\":\"STATE_FROM\",\"value\":\"http://$OI:9100\"}}]" >/dev/null
$K rollout status deploy $MC --timeout=120s >/dev/null; t1=$(date +%s%3N)
while $K get pod $OP >/dev/null 2>&1; do sleep 0.2; done; t2=$(date +%s%3N)
read -r NP NN RC <<< "$($K get pod -l app=$MC -o jsonpath='{.items[0].metadata.name} {.items[0].spec.nodeName} {.items[0].status.containerStatuses[0].restartCount}')"
echo "{\"cnf\":\"$MC\",\"ma\":\"$V\",\"old\":\"$OP\",\"from\":\"$ON\",\"new\":\"$NP\",\"to\":\"$NN\",\"restart\":$RC,\"t0\":$t0,\"ready_ms\":$((t1-t0)),\"old_gone_ms\":$((t2-t0))}" > $DIR/mig.json
hong=0; for x in "${IDS[@]}"; do cho $x || hong=1; done; wait $DK || true
bash $A/dk.sh > $DIR/dieukien-sau.txt; $K get pods -o wide > $DIR/pods-after.txt
for d in $want; do echo "{\"role\":\"$d\",\"m\":$(curl -s -m 5 "$(svc $d)/metrics" || echo null)}"; done > $DIR/metrics.jsonl
# Journal cuối của mọi CNF (so với số 201 mà bộ tải nhận), số mã của pod mới.
for d in $want; do curl -s -m 20 "$(svc $d)/state" > $DIR/state-$d.jsonl; done; $K logs deploy/$MC > $DIR/log-moi.txt 2>&1 || true
[ $hong = 0 ] || { echo "LỖI bộ tải" >> $DIR/setup.log; exit 3; }
[ "$NN" = node2 ] && [ "$ON" = node1 ] || { echo "LỖI chuyển sai node" >> $DIR/setup.log; exit 3; }
# Tiêu chí loại, đặt trước khi đo: mọi tenant thiết lập AE, CNT, SUB đều 201. Lỗi, mất ghi, độ trễ KHÔNG là tiêu chí.
[ "$(cat $DIR/t[0-3].err | grep -c 'setup AE 201, CNT 201, SUB 201')" = 4 ] || { echo "THIẾT LẬP KHÔNG ĐỦ 201" >> $DIR/setup.log; exit 4; }
