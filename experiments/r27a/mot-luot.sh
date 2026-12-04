#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R27A (bài 3): một lượt đo, người dùng thường. mot-luot.sh <thư mục> <S1|S2> <B3|P>; NOI=lab (gNB, UE, bộ tải trên lab, như loạt C)
# hoặc NOI=lab2 (gNB, UE, bộ tải trên lab2 qua dieu-phoi.sh; CSE, SD-Core, fabric vẫn trên lab). Sao từ mot-luot.sh của R13.
# Biến: LOADX, UL (1|30), WARM (giây ấm CSE, 60), LGWARM (giây ấm chính bộ tải, 0), DUR (180). THU=1: không root, gọi thẳng NodePort, không tc.
set -euo pipefail; . "$(dirname "$0")/goi.sh"
DIR=$1; SC=$2; CF=$3; LOADX=${LOADX:-1}; UL=${UL:-1}; WARM=${WARM:-60}; LGWARM=${LGWARM:-0}; DUR=${DUR:-180}; THU=${THU:-0}; NOI=${NOI:-lab}
[[ $SC =~ ^S[12]$ && $CF =~ ^(B3|P)$ && $NOI =~ ^(lab|lab2)$ ]]; mkdir -p "$(dirname "$DIR")"; mkdir "$DIR"
case $CF in A0) MODE=acme F=off;; A3) MODE=acme F=on;; B0) MODE=mono F=off;; B3) MODE=mono F=on;; B2) MODE=split F=off;; P) MODE=split F=on;; esac
RATES=$(LC_ALL=C awk -v k="$LOADX" 'BEGIN{printf "CIN=%g,RET=%g,REG=%g,DIS=%g",3*k,1.2*k,.5*k,.1*k}')
case $MODE in mono) want=cse-mono other="regsec subnot dmr dmg misc acme-r13" ROLES=dmr;; split) want="regsec subnot dmr dmg misc" other="cse-mono acme-r13" ROLES=$want;;
  acme) want=acme-r13 other="regsec subnot dmr dmg misc cse-mono acme-r13" ROLES=;; esac
$K delete deploy $other --ignore-not-found --wait=true >/dev/null
for k in $(seq 120); do [ -z "$($K get pods -l 'app in (regsec,subnot,dmr,dmg,misc,cse-mono,acme-r13)' -o name | grep -v -E "$(echo $want | tr ' ' '|')-" || true)" ] && break; sleep 1; done
if [ $MODE = acme ]; then bash $A/acme-r13.sh | $K apply -f - >/dev/null; else MODE=$MODE PLACE= bash $A/csf-cse8-r27.sh | $K apply -f - >/dev/null
  for d in $want; do $K rollout restart deploy $d >/dev/null; done; fi
for d in $want; do $K rollout status deploy $d --timeout=300s >/dev/null; done
for k in $(seq 60); do c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true); [ "$c" = 200 ] && break; sleep 1; done
echo "lượt $(basename $DIR): $SC $CF kiểu $MODE, fabric $F, gNB và UE ở $NOI, LOADX $LOADX, UL $UL, ấm CSE $WARM s, ấm bộ tải $LGWARM s, đo $DUR s, HTTP $c" > $DIR/setup.log; [ "$c" = 200 ]
# Pod đang chạy (không tính pod cũ đang kết thúc) phải nằm ở node1; ghi uid để đọc cgroup.
for d in $want; do $K get pods -l app=$d -o json | python3 -c "import json,sys;[print('$d',p['metadata']['uid'],p['spec']['nodeName']) for p in json.load(sys.stdin)['items'] if not p['metadata'].get('deletionTimestamp')]"; done > $DIR/uid.txt
[ "$(wc -l < $DIR/uid.txt)" = "$(wc -w <<< "$want")" ] && ! grep -qv ' node1$' $DIR/uid.txt || { echo "LỖI pod sai chỗ hoặc thừa" >> $DIR/setup.log; exit 3; }
declare -A CG URL; while read -r d u n; do CG[$d]=$(find /sys/fs/cgroup/kubepods.slice -maxdepth 2 -type d -name "*pod${u//-/_}.slice" | head -1); [ -r "${CG[$d]}/cpu.stat" ]; done < $DIR/uid.txt
for r in $ROLES; do URL[$r]=$(csfurl $r); done
# Mốc CPU: cgroup của pod (mỗi pod) và bộ đếm CPU của tiến trình qua /metrics. Không dựa vào /reset.
moc(){ local d r; for d in "${!CG[@]}"; do echo "$1 $(date +%s%3N) cgroup $d $(awk '/usage_usec/{print $2}' ${CG[$d]}/cpu.stat) $(awk '/nr_throttled/{print $2}' ${CG[$d]}/cpu.stat)"; done >> $DIR/cpu-moc.txt
  [ "${2:-}" = nhanh ] || for r in $ROLES; do echo "{\"moc\":\"$1\",\"role\":\"$r\",\"m\":$(curl -s -m 5 "${URL[$r]}/metrics" || echo null)}"; done >> $DIR/metrics-moc.jsonl; }
lg(){ # i tenant tiền-tố bộ-tham-số: chạy bộ tải; đặt ID trả lời ở biến ID
  local i=$1 t=$2 o=$3; shift 3; local f=$DIR/lenh-$o.sh X=
  [ $THU = 1 ] && X="--notify-port 91$i$i"
  echo "exec node $A/loadgen-abc.js --host 192.168.250.1 --tenant $t --bind ${IP[$i]} $X $* --out $DIR/$o.csv 2>$DIR/$o.err" > $f
  if [ $NOI = lab2 ]; then ID=$(L2 lg "$(basename $DIR)" $i $o --tenant $t $*) || return 1; [[ $ID =~ ^lg27- ]] || return 1; return 0; fi
  if [ $THU = 1 ]; then bash $f & ID=$!; else gui ns $i $f; fi; }
cho(){ if [ $NOI = lab2 ]; then L2 cho $1 ${2:-1500} > /dev/null; elif [ $THU = 1 ]; then wait $1; else doi $1 ${2:-1500} > /dev/null; fi; }
tcd(){ if [ $THU = 1 ]; then echo "THU: bỏ qua tc $*"; elif [ $NOI = lab2 ]; then g tc2 $1 $2 $IPS; else g tc $1 $2; fi >> $DIR/setup.log; }
declare -a IP IDS; IPS=; [ $NOI = lab2 ] && { IPS=$(L2 ip); IFS=, read -r -a IP <<< "$IPS"; }
for i in 0 1 2 3; do [ $NOI = lab2 ] || if [ $THU = 1 ]; then IP[$i]=192.168.1.112; else IP[$i]=$(g ue $i); fi; [[ ${IP[$i]:-} =~ ^192\.168\.100\.[0-9]+$ || $THU = 1 ]] || { echo "LỖI UE $i ($NOI) chưa gắn" >> $DIR/setup.log; exit 3; }; done
echo "IP UE: ${IP[*]}" >> $DIR/setup.log; [ $NOI = lab2 ] && L2 dk > $DIR/dieukien-lab2-truoc.txt
bash $A/dk.sh > $DIR/dieukien-truoc.txt
tcd $F 30
if [ $WARM -gt 0 ]; then IDS=(); for i in 0 1 2 3; do lg $i w$i am-w$i --dur $WARM --rates CIN=12,RET=4.8,REG=2,DIS=0.4; IDS+=($ID); done; for x in "${IDS[@]}"; do cho $x 900 || { echo "LỖI phần ấm" >> $DIR/setup.log; exit 3; }; done; sleep 5; fi
tcd $F $UL
bash $A/dk.sh mau $DUR > $DIR/dieukien-trong.txt & DK=$!
moc dau
IDS=(); for i in 0 1 2 3; do E=""; [ $SC = S2 ] && [ $i = 0 ] && E="--flood 16 --flood-from 10"; [ $SC = S3 ] && [ $i -le 1 ] && E="--update 20:1048576:10"
  lg $i t$i t$i --dur $DUR --rates $RATES --warm $LGWARM --drain-max 600 --drain-idle 60 $E; IDS+=($ID); done
# Cửa sổ CPU như nhau ở mọi lượt: mốc c0 ở giây 15, c1 ở giây DUR kể từ lúc gọi bộ tải (cộng phần ấm của bộ tải).
T0=$(date +%s%3N); ngu(){ sleep $(awk -v a=$T0 -v b=$(date +%s%3N) -v s=$1 'BEGIN{d=s-(b-a)/1000;print (d>0?d:0)}'); }
ngu $((LGWARM+15)); moc c0; ngu $((LGWARM+DUR)); moc c1 nhanh; moc c1m
hong=0; for x in "${IDS[@]}"; do cho $x 1500 || hong=1; done; moc cuoi; wait $DK || true
# Bộ tải trên lab2 ghi csv, err ở lab2: kéo về thư mục lượt trước khi kiểm và phân tích.
[ $NOI = lab2 ] && { L2 keo "$(basename $DIR)" | tar xf - -C $DIR || hong=1; L2 dk > $DIR/dieukien-lab2-sau.txt; }
bash $A/dk.sh > $DIR/dieukien-sau.txt; $K get pods -o wide > $DIR/pods-after.txt
[ $MODE = acme ] && { $K logs deploy/acme-r13 --tail=200 > $DIR/acme-cuoi.log 2>&1 || true; $K get pods -l app=acme-r13 -o jsonpath='{.items[0].status.containerStatuses[0].restartCount}{"\n"}' > $DIR/acme-restart.txt; }
[ $THU = 1 ] || g tcstat > $DIR/tc.txt || true
[ $hong = 0 ] || { echo "LỖI bộ tải" >> $DIR/setup.log; exit 3; }
# Tiêu chí loại, đặt trước khi đo: mọi tenant phải thiết lập AE, CNT, SUB đều 201. Mã thoát 4. Độ trễ không được xét.
[ "$(cat $DIR/t[0-3].err | grep -c 'setup AE 201, CNT 201, SUB 201')" = 4 ] || { echo "THIẾT LẬP KHÔNG ĐỦ 201" >> $DIR/setup.log; exit 4; }
node $D/deploy/loadgen/analyze.js --from 15 --to $DUR $DIR/t[0-3].csv > $DIR/summary.txt
