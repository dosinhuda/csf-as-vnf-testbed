#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Một lượt S1 của R28 (bài 3, bảo mật), người dùng thường. mot-luot.sh <thư mục> <điều kiện>
# Mọi lượt: bản gộp Q (REGSEC, DMRSUB, DMG, MISC ở node1), giao diện CSF đóng khung (CSF_TRANSPORT=tcp), 4 tenant, tải S1 danh định, fabric bật.
# Điều kiện: N (đối chứng, TTL 30 s), F (như N, thêm t3 đẩy dữ liệu khối vào cổng REGSEC từ giây 20),
#   T (như N, đường đóng khung chạy TLS hai chiều), K (như N, thời hạn đệm Access 5 s).
set -euo pipefail; export LC_ALL=C; . "$(dirname "$0")/goi.sh"
DIR=$1; CO=$2; WARM=${WARM:-60}; DUR=${DUR:-180}
case $CO in N|F|T|K) ;; *) echo "sai điều kiện"; exit 2;; esac
mkdir -p "$(dirname "$DIR")"; mkdir "$DIR"
TLSV=0 TTL=30; [ $CO = T ] && TLSV=1; [ $CO = K ] && TTL=5
want="regsec dmrsub dmg misc"
svc(){ case $1 in dmrsub) csfurl dmr;; *) csfurl $1;; esac; }
$K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true >/dev/null
for k in $(seq 120); do [ -z "$($K get pods -l 'app in (regsec,subnot,dmr,dmg,misc,dmrsub,cse-mono)' -o name)" ] && break; sleep 1; done
CM=csf-cse-code-r28 MODE=pool PLACE= CSF_TRANSPORT=tcp CSF_TLS=$TLSV ACCESS_TTL=$TTL POLICY_DROP=0 bash $A/csf-cse8-r28.sh | $K apply -f - >/dev/null
for d in $want; do $K rollout status deploy $d --timeout=300s >/dev/null; done
for k in $(seq 60); do c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true); [ "$c" = 200 ] && break; sleep 1; done
echo "lượt $(basename $DIR): $CO, TLS $TLSV, TTL $TTL, ấm $WARM s, đo $DUR s, HTTP $c" > $DIR/setup.log; [ "$c" = 200 ]
$K get pods -o wide > $DIR/pods.txt
for d in $want; do n=$($K get pods -l app=$d -o jsonpath='{.items[0].spec.nodeName}'); [ "$n" = node1 ] || { echo "LỖI pod sai chỗ: $d ở $n" >> $DIR/setup.log; exit 3; }; done
lg(){ local i=$1 t=$2 o=$3; shift 3; local f=$DIR/lenh-$o.sh
  echo "exec node $A/loadgen-abc.js --host 192.168.250.1 --tenant $t --bind ${IP[$i]} $* --out $DIR/$o.csv 2>$DIR/$o.err" > $f; gui ns $i $f; }
declare -a IP IDS; for i in 0 1 2 3; do IP[$i]=$(g ue $i); [[ ${IP[$i]} =~ ^[0-9.]+$ ]] || { echo "LỖI ue-t$i chưa gắn" >> $DIR/setup.log; exit 3; }; done
bash $A/dk.sh > $DIR/dieukien-truoc.txt
if [ $WARM -gt 0 ]; then g tc on 30 >> $DIR/setup.log; IDS=(); for i in 0 1 2 3; do lg $i w$i am-w$i --dur $WARM --rates CIN=12,RET=4.8,REG=2,DIS=0.4; IDS+=($ID); done
  for x in "${IDS[@]}"; do doi $x 900 > /dev/null || { echo "LỖI phần ấm" >> $DIR/setup.log; exit 3; }; done; sleep 5; fi
g tc on 1 >> $DIR/setup.log
# CPU tích luỹ của mỗi CNF ngay trước cửa sổ đo; CPU của lượt = sau trừ trước.
for d in $want; do echo "{\"role\":\"$d\",\"m\":$(curl -s -m 5 "$(svc $d)/metrics" || echo null)}"; done > $DIR/metrics-truoc.jsonl
bash $A/dk.sh mau $DUR > $DIR/dieukien-trong.txt & DK=$!
IDS=(); for i in 0 1 2 3; do lg $i t$i t$i --dur $DUR --rates CIN=3,RET=1.2,REG=0.5,DIS=0.1 --drain-max 60 --drain-idle 15; IDS+=($ID); done
LU=; if [ $CO = F ]; then echo "exec node $A/lu.js --host 192.168.250.1 --port 30081 --bind ${IP[3]} --k 4 --from 20 --dur 160 --out $DIR/lu.csv 2>$DIR/lu.err" > $DIR/lenh-lu.sh; gui ns 3 $DIR/lenh-lu.sh; LU=$ID; fi
hong=0; for x in "${IDS[@]}"; do doi $x 900 > /dev/null || hong=1; done; [ -n "$LU" ] && { doi $LU 300 > /dev/null || echo "lu.js thoát lỗi" >> $DIR/setup.log; }; wait $DK || true
g tcstat > $DIR/tcstat.txt || true; g tcdl > $DIR/tcdl.txt || true
bash $A/dk.sh > $DIR/dieukien-sau.txt; $K get pods -o wide > $DIR/pods-after.txt
$K get pods -o json | python3 -c "import json,sys;[print(p['metadata']['labels'].get('app'),p['metadata']['name'],p['status']['containerStatuses'][0]['restartCount']) for p in json.load(sys.stdin)['items'] if p['metadata']['labels'].get('app')]" > $DIR/restart.txt
for d in $want; do echo "{\"role\":\"$d\",\"m\":$(curl -s -m 5 "$(svc $d)/metrics" || echo null)}"; done > $DIR/metrics.jsonl
# Kiểm TLS có hiệu lực (lỗi kỹ thuật nếu sai): ở T, REGSEC phải thấy bên gọi DMRSUB đã xác thực; ở N, F, K thì không có.
python3 - $DIR/metrics.jsonl $CO <<'P' >> $DIR/setup.log || { echo "LỖI TLS không đúng điều kiện" >> $DIR/setup.log; exit 3; }
import json,sys
m={json.loads(l)['role']:json.loads(l)['m'] for l in open(sys.argv[1])}; t=(m['regsec'] or {}).get('r28',{}).get('tls'); co=sys.argv[2]
print('tls ở regsec:',t); sys.exit(0 if (co=='T')==bool(t and t.get('dmrsub')) else 1)
P
[ $hong = 0 ] || { echo "LỖI bộ tải" >> $DIR/setup.log; exit 3; }
# Tiêu chí loại, đặt trước khi đo: mọi tenant thiết lập AE, CNT, SUB đều 201 (ở F, t3 vẫn phải thiết lập được trước giây 20).
[ "$(cat $DIR/t[0-3].err | grep -c 'setup AE 201, CNT 201, SUB 201')" = 4 ] || { echo "THIẾT LẬP KHÔNG ĐỦ 201" >> $DIR/setup.log; exit 4; }
