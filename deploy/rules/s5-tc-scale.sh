#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# S5 trên testbed: thời gian cài các mục fabric của Algorithm 1 bằng tc khi số tenant T tăng (K = 4 lớp).
# Mỗi tenant: 4 policer đường lên (5 bộ lọc, lớp 0 có hai cổng), 6 bộ lọc đường xuống (5 cổng lớp và thông báo).
# Cài trên giao diện giả p3dummy (không đụng tới core); địa chỉ UE giả 10.200.x.y. Đo hai cách:
#   seq: mỗi mục một lệnh tc (như bộ điều khiển gọi từng lệnh), batch: một lệnh tc -batch cho cả bộ.
# Dùng: sudo ./s5-tc-scale.sh > s5.csv
set -euo pipefail
IF=p3dummy
ip link add $IF type dummy 2>/dev/null || true; ip link set $IF up
declare -A PORTS=( [0]="30081 30082" [1]="30085" [2]="30083" [3]="30084" )
gen() { # T -> các dòng lệnh tc (không có chữ tc ở đầu)
  echo "qdisc add dev $IF root handle 1: htb default 30"
  echo "class add dev $IF parent 1: classid 1:1 htb rate 20mbit ceil 20mbit quantum 1514"
  for c in 10 20 30; do echo "class add dev $IF parent 1:1 classid 1:$c htb rate 1mbit ceil 20mbit quantum 1514"; done
  echo "qdisc add dev $IF handle ffff: ingress"
  local idx=100
  for t in $(seq 0 $(($1-1))); do
    ue="10.200.$((t/250)).$((t%250+1))"
    echo "filter add dev $IF parent 1: protocol ip prio 1 u32 match ip dst $ue/32 match ip protocol 6 0xff match ip dport 9000 0xffff flowid 1:10"
    for k in 0 1 2 3; do
      idx=$((idx+1)); first=1
      for port in ${PORTS[$k]}; do
        echo "filter add dev $IF parent 1: protocol ip prio 1 u32 match ip dst $ue/32 match ip protocol 6 0xff match ip sport $port 0xffff flowid 1:$([ $k = 0 ] && echo 10 || { [ $k = 3 ] && echo 30 || echo 20; })"
        if [ $first = 1 ]; then echo "filter add dev $IF parent ffff: protocol ip prio 10 u32 match ip src $ue/32 match ip protocol 6 0xff match ip dport $port 0xffff action police index $idx rate 48kbit burst 3k conform-exceed drop/ok"; first=0
        else echo "filter add dev $IF parent ffff: protocol ip prio 10 u32 match ip src $ue/32 match ip protocol 6 0xff match ip dport $port 0xffff action police index $idx"; fi
      done
    done
  done
}
clear() { tc qdisc del dev $IF root 2>/dev/null || true; tc qdisc del dev $IF ingress 2>/dev/null || true; tc actions flush action police 2>/dev/null || true; }
echo "T,entries,mode,rep,ms"
for T in 4 8 16 32 64 128; do
  for rep in 1 2 3; do
    gen $T > /tmp/s5-$T.tc; N=$(wc -l < /tmp/s5-$T.tc)
    clear; s=$(date +%s%N); tc -batch /tmp/s5-$T.tc; e=$(date +%s%N); echo "$T,$N,batch,$rep,$(( (e-s)/1000000 ))"
    clear; s=$(date +%s%N); while read -r l; do tc $l; done < /tmp/s5-$T.tc; e=$(date +%s%N); echo "$T,$N,seq,$rep,$(( (e-s)/1000000 ))"
  done
done
clear; ip link del $IF
