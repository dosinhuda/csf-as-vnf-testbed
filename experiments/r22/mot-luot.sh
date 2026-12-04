#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Một lượt R22 (chia lại quota giữa DMR và SUBNOT), người dùng thường. mot-luot.sh <thư mục> <S4|S6> <P|PC|Q>
# P: CSE tách, quota cố định (SUBNOT 0,3, DMR 0,3). PC: như P, thêm ctrl-r22.js chia lại 0,6 lõi. Q: gộp DMRSUB 0,6 lõi.
# S4: CIN mọi tenant nhân 25 từ giây 15 tới 45, policer đường lên nhân 30. S6: tenant 0 thêm 6 CIN/giây với 40 subscription từ giây 10,
# hàng đợi thông báo công bằng (NOTIFY_FAIR=1). THU=1: không root, gọi thẳng NodePort, không tc.
set -euo pipefail; export LC_ALL=C; . "$(dirname "$0")/goi.sh"
DIR=$1; SC=$2; CF=$3; WARM=${WARM:-60}; DUR=${DUR:-180}; THU=${THU:-0}
[[ $SC =~ ^S[46]$ && $CF =~ ^(P|PC|Q)$ ]]; mkdir -p "$(dirname "$DIR")"; mkdir "$DIR"
case $CF in P|PC) MODE=split want="regsec subnot dmr dmg misc";; Q) MODE=pool want="regsec dmrsub dmg misc";; esac
FAIR=0; [ $SC = S6 ] && FAIR=1
svc(){ case $1 in cse-mono|dmrsub) csfurl dmr;; *) csfurl $1;; esac; }
$K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true >/dev/null
for k in $(seq 120); do [ -z "$($K get pods -l 'app in (regsec,subnot,dmr,dmg,misc,dmrsub,cse-mono)' -o name)" ] && break; sleep 1; done
NOTIFY_FAIR=$FAIR CM=csf-cse-code-r22 MODE=$MODE PLACE= bash $A/csf-cse8-sm2.sh | $K apply -f - >/dev/null
for d in $want; do $K rollout status deploy $d --timeout=300s >/dev/null; done
for k in $(seq 60); do c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true); [ "$c" = 200 ] && break; sleep 1; done
echo "lượt $(basename $DIR): $SC $CF, NOTIFY_FAIR $FAIR, ấm $WARM s, đo $DUR s, HTTP $c" > $DIR/setup.log; [ "$c" = 200 ]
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
UL=1; [ $SC = S4 ] && UL=30; tcd on $UL
bash $A/dk.sh mau $DUR > $DIR/dieukien-trong.txt & DK=$!
if [ $CF = PC ]; then  # bộ điều khiển chạy trên máy chủ bằng quyền thường, đọc cgroup của hai pod
  uid(){ $K get pod -l app=$1 -o jsonpath='{.items[0].metadata.uid}'; }; pn(){ $K get pod -l app=$1 -o jsonpath='{.items[0].metadata.name}'; }
  node $A/ctrl-r22.js --dmr-uid $(uid dmr) --sub-uid $(uid subnot) --dmr-pod $(pn dmr) --sub-pod $(pn subnot) --dmr-url $(csfurl dmr) --dur $((DUR+5)) --out $DIR/ctrl.jsonl 2> $DIR/ctrl.err & CP=$!
fi
IDS=(); for i in 0 1 2 3; do E=""; [ $SC = S4 ] && E="--window 15:45:25"; [ $SC = S6 ] && [ $i = 0 ] && E="--flood-op CIN --flood-rate 6 --flood-lim 100 --flood-from 10 --subs 40"
  lg $i t$i t$i --dur $DUR --rates CIN=3,RET=1.2,REG=0.5,DIS=0.1 --drain-max 60 --drain-idle 15 $E; IDS+=($ID); done
hong=0; for x in "${IDS[@]}"; do cho $x || hong=1; done; wait $DK || true
bash $A/dk.sh > $DIR/dieukien-sau.txt; $K get pods -o wide > $DIR/pods-after.txt
$K get pods -o json | python3 -c "import json,sys;[print(p['metadata']['labels'].get('app'),p['metadata']['name'],p['status']['containerStatuses'][0]['restartCount']) for p in json.load(sys.stdin)['items'] if p['metadata']['labels'].get('app')]" > $DIR/restart.txt
for d in $want; do echo "{\"role\":\"$d\",\"m\":$(curl -s -m 5 "$(svc $d)/metrics" || echo null)}"; done > $DIR/metrics.jsonl
[ -n "${CP:-}" ] && { wait $CP || echo "LỖI bộ điều khiển" >> $DIR/setup.log; }
$K get pods -o json | python3 -c "import json,sys;[print(p['metadata']['labels'].get('app'),p['spec']['containers'][0]['resources']['limits']['cpu']) for p in json.load(sys.stdin)['items'] if p['metadata']['labels'].get('app')]" > $DIR/quota-cuoi.txt
[ $hong = 0 ] || { echo "LỖI bộ tải" >> $DIR/setup.log; exit 3; }
# Tiêu chí loại, đặt trước khi đo: mọi tenant thiết lập AE, CNT, SUB đều 201. Lỗi, mất ghi, mất thông báo, độ trễ KHÔNG là tiêu chí.
[ "$(cat $DIR/t[0-3].err | grep -c 'setup AE 201, CNT 201, SUB 201')" = 4 ] || { echo "THIẾT LẬP KHÔNG ĐỦ 201" >> $DIR/setup.log; exit 4; }
