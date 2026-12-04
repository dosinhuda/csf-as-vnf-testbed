#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Một lượt R21 (rung pha, mất gói, đến bật tắt), người dùng thường. mot-luot.sh <thư mục> <cấu hình> <điều kiện>
# Phần A, tải S1 danh định ở edge: cấu hình B3 (nguyên khối), P (tách), Q (gộp DMRSUB); điều kiện N (Poisson),
#   O (bật tắt 2:4 mọi tenant), OR (bật tắt và trễ vô tuyến 4 ms rung pha 2 ms mỗi chiều).
# Phần B, S8 (tải S3: t0, t1 tải 20 ảnh 1 MiB từ giây 10, mọi tenant giữ tải danh định), Poisson:
#   cấu hình Qe (gộp, mọi pod ở edge, không WAN), Qh (gộp, DMG và MISC ở cloud), Ph (tách, DMG và MISC ở cloud),
#   B3c (nguyên khối ở cloud); điều kiện W0, W1, W2 (hồ sơ WAN trong goc.sh), Qe dùng điều kiện "-".
# THU=1: không root, gọi thẳng NodePort, không tc, không netem.
set -euo pipefail; export LC_ALL=C; . "$(dirname "$0")/goi.sh"
DIR=$1; CF=$2; CO=$3; WARM=${WARM:-60}; DUR=${DUR:-180}; THU=${THU:-0}
case "$CF:$CO" in B3:N|B3:O|B3:OR|P:N|P:O|P:OR|Q:N|Q:O|Q:OR) PHAN=A;; Qe:-|Qh:W[012]|Ph:W[012]|B3c:W[012]|Qh:W0J|Qh:W0L) PHAN=B;; *) echo "sai cấu hình"; exit 2;; esac
mkdir -p "$(dirname "$DIR")"; mkdir "$DIR"
case $CF in B3) MODE=mono PL= want=cse-mono;; B3c) MODE=mono PL=cse-mono=node2 want=cse-mono;;
  P) MODE=split PL= want="regsec subnot dmr dmg misc";; Ph) MODE=split PL=dmg=node2,misc=node2 want="regsec subnot dmr dmg misc";;
  Q|Qe) MODE=pool PL= want="regsec dmrsub dmg misc";; Qh) MODE=pool PL=dmg=node2,misc=node2 want="regsec dmrsub dmg misc";; esac
cho_node(){ case "$PL" in *"$1=node2"*) echo node2;; *) echo node1;; esac; }
svc(){ case $1 in cse-mono|dmrsub) csfurl dmr;; *) csfurl $1;; esac; }
$K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true >/dev/null
for k in $(seq 120); do [ -z "$($K get pods -l 'app in (regsec,subnot,dmr,dmg,misc,dmrsub,cse-mono)' -o name)" ] && break; sleep 1; done
CM=csf-cse-code-r21 MODE=$MODE PLACE=$PL bash $A/csf-cse8-sm2.sh | $K apply -f - >/dev/null
for d in $want; do $K rollout status deploy $d --timeout=300s >/dev/null; done
for k in $(seq 60); do c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true); [ "$c" = 200 ] && break; sleep 1; done
echo "lượt $(basename $DIR): phần $PHAN, $CF $CO, MODE $MODE, PLACE '$PL', ấm $WARM s, đo $DUR s, HTTP $c" > $DIR/setup.log; [ "$c" = 200 ]
$K get pods -o wide > $DIR/pods.txt
CLOUD=(); for d in $want; do n=$($K get pods -l app=$d -o json | python3 -c "import json,sys;print(' '.join(p['spec']['nodeName'] for p in json.load(sys.stdin)['items'] if not p['metadata'].get('deletionTimestamp')))")
  [ "$n" = "$(cho_node $d)" ] || { echo "LỖI pod sai chỗ: $d ở $n" >> $DIR/setup.log; exit 3; }
  [ "$n" = node2 ] && CLOUD+=("$($K get pods -l app=$d -o jsonpath='{.items[0].status.podIP}')"); done
lg(){ local i=$1 t=$2 o=$3; shift 3; local f=$DIR/lenh-$o.sh X=; [ $THU = 1 ] && X="--notify-port 91$i$i"
  echo "exec node $A/loadgen-abc.js --host 192.168.250.1 --tenant $t --bind ${IP[$i]} $X $* --out $DIR/$o.csv 2>$DIR/$o.err" > $f
  if [ $THU = 1 ]; then bash $f & ID=$!; else gui ns $i $f; fi; }
cho(){ if [ $THU = 1 ]; then wait $1; else doi $1 900 > /dev/null; fi; }
gr(){ if [ $THU = 1 ]; then echo "THU: bỏ qua $*"; else g "$@"; fi >> $DIR/setup.log; }
declare -a IP IDS; for i in 0 1 2 3; do if [ $THU = 1 ]; then IP[$i]=192.168.1.112; else IP[$i]=$(g ue $i); fi; [[ ${IP[$i]} =~ ^[0-9.]+$ ]] || { echo "LỖI ue-t$i chưa gắn" >> $DIR/setup.log; exit 3; }; done
bash $A/dk.sh > $DIR/dieukien-truoc.txt
# Phần ấm như các loạt trước: Poisson, chưa bật netem.
if [ $WARM -gt 0 ]; then gr tc on 30; IDS=(); for i in 0 1 2 3; do lg $i w$i am-w$i --dur $WARM --rates CIN=12,RET=4.8,REG=2,DIS=0.4; IDS+=($ID); done; for x in "${IDS[@]}"; do cho $x || { echo "LỖI phần ấm" >> $DIR/setup.log; exit 3; }; done; sleep 5; fi
gr tc on 1
# Bật netem rồi đo kiểm trước khi tải. Đo kiểm sai là lỗi kỹ thuật (lượt hỏng, chạy lại), không xét kết quả đo.
med(){ sort -n | awk '{a[NR]=$1} END{print (NR? a[int((NR+1)/2)] : -1)}'; }
if [ $PHAN = B ] && [ "$CO" != - ]; then gr wan on $CO "${CLOUD[@]}"
  [ $THU = 1 ] || { for ip in "${CLOUD[@]}"; do for k in $(seq 11); do curl -s -m 3 -o /dev/null -w '%{time_connect}\n' http://$ip:9100/metrics; sleep 0.2; done; done > $DIR/kiem-wan.txt
    m=$(med < $DIR/kiem-wan.txt); echo "kiểm WAN: trung vị kết nối tới pod cloud $m s" >> $DIR/setup.log
    awk -v m=$m 'BEGIN{exit !(m>=0.025)}' || { echo "LỖI netem WAN không có hiệu lực" >> $DIR/setup.log; exit 3; }; }; fi
if [ "$CO" = OR ]; then gr radio on
  if [ $THU != 1 ]; then echo 'for k in $(seq 11); do curl -s -m 3 -o /dev/null -w "%{time_connect}\n" http://192.168.250.1:30083/cse-in -H "X-M2M-Origin: CAdmin" -H "X-M2M-RI: r" -H "X-M2M-RVI: 3"; sleep 0.2; done' > $DIR/kiem-radio.sh
    g ns 0 $DIR/kiem-radio.sh > $DIR/kiem-radio.txt; m=$(med < $DIR/kiem-radio.txt); echo "kiểm vô tuyến: trung vị kết nối từ ue-t0 $m s" >> $DIR/setup.log
    awk -v m=$m 'BEGIN{exit !(m>=0.004)}' || { echo "LỖI netem vô tuyến không có hiệu lực" >> $DIR/setup.log; exit 3; }; fi; fi
# Từ phần C: số đếm TCP trong không gian mạng của pod DMG (hoặc cse-mono) trước và sau tải, và số đếm policer sau tải.
DP=dmg; case " $want " in *" dmg "*) ;; *) DP=cse-mono;; esac
tcp(){ if [ $PHAN = B ] && [ $THU != 1 ]; then $K exec deploy/$DP -- cat /proc/net/snmp /proc/net/netstat > $DIR/tcp-$1.txt 2>&1 || true; fi; }
tcp truoc
# Từ phần D: số gói qua từng chặng trước và sau tải (goc.sh dem, chỉ đọc).
dem(){ if [ "${DEM:-0}" = 1 ] && [ $THU != 1 ]; then g dem > $DIR/dem-$1.txt 2>&1 || true; fi; }
dem truoc
bash $A/dk.sh mau $DUR > $DIR/dieukien-trong.txt & DK=$!
IDS=(); for i in 0 1 2 3; do E=""; [ "$CO" = O ] || [ "$CO" = OR ] && E="--onoff 2:4"; [ $PHAN = B ] && [ $i -le 1 ] && E="--update 20:1048576:10"
  lg $i t$i t$i --dur $DUR --rates CIN=3,RET=1.2,REG=0.5,DIS=0.1 --drain-max 60 --drain-idle 15 $E; IDS+=($ID); done
hong=0; for x in "${IDS[@]}"; do cho $x || hong=1; done; wait $DK || true
tcp sau; dem sau; if [ $PHAN = B ] && [ $THU != 1 ]; then g tcdl > $DIR/tcdl.txt || true; fi
[ $PHAN = B ] && [ "$CO" != - ] && { [ $THU = 1 ] || g wan xem > $DIR/wan-cuoi.txt; gr wan off; }
[ "$CO" = OR ] && { [ $THU = 1 ] || g radio xem > $DIR/radio-cuoi.txt; gr radio off; }
bash $A/dk.sh > $DIR/dieukien-sau.txt; $K get pods -o wide > $DIR/pods-after.txt
$K get pods -o json | python3 -c "import json,sys;[print(p['metadata']['labels'].get('app'),p['metadata']['name'],p['status']['containerStatuses'][0]['restartCount']) for p in json.load(sys.stdin)['items'] if p['metadata']['labels'].get('app')]" > $DIR/restart.txt
for d in $want; do echo "{\"role\":\"$d\",\"m\":$(curl -s -m 5 "$(svc $d)/metrics" || echo null)}"; done > $DIR/metrics.jsonl
[ $hong = 0 ] || { echo "LỖI bộ tải" >> $DIR/setup.log; exit 3; }
# Tiêu chí loại, đặt trước khi đo: mọi tenant thiết lập AE, CNT, SUB đều 201. Lỗi, mất ghi, mất thông báo, độ trễ KHÔNG là tiêu chí.
[ "$(cat $DIR/t[0-3].err | grep -c 'setup AE 201, CNT 201, SUB 201')" = 4 ] || { echo "THIẾT LẬP KHÔNG ĐỦ 201" >> $DIR/setup.log; exit 4; }
