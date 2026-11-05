#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Mục fabric của Algorithm 1 bằng tc trên giao diện N6 (core) của máy chủ, thay cho ONOS/OVS trên testbed một máy.
# Mỗi (tenant, lớp) một policer đường lên khớp (IP của UE, cổng của lớp); đường xuống có hàng đợi ưu tiên theo lớp.
# Dùng: sudo ./tc-fabric.sh on|off   (đọc IP của UE từ các container ue-t0 đến ue-t3)
# Bộ đếm cho bài báo 2: mỗi (tenant, lớp) có một action gact đếm byte đã qua, đường lên chỉ số 200+, đường xuống 300+.
# NOTIFY=1 (bài báo 2, bản 1.3): thêm bộ đếm cho thông báo CSE gửi tới AE (cổng NOTIFY_PORT, mặc định 9000) theo tenant,
#   lớp "N": đường lên (UE trả lời, cổng nguồn 9000) chỉ số 241+, đường xuống (cổng đích 9000) chỉ số 341+, băng 3 như trước.
# TENANTS_OUT=<file>: ghi bảng tenant -> {ip, ul: {lớp: chỉ số}, dl: {lớp: chỉ số}} cho Ledger IPE và bộ thu bên mạng.
# Lý do không dùng QER trong UPF: SD-Core 5.0 cấp TEID riêng cho mỗi PDR đường lên, gNB chỉ biết một TEID,
# nên khi slice có nhiều rule ứng dụng thì chỉ lớp đầu tiên thông (xem README).
set -euo pipefail
IF=${IF:-core}
# lớp: cổng (cách nhau bởi dấu cách) | tốc độ đường lên (kbit/s) | băng ưu tiên đường xuống (1 cao nhất)
declare -A PORTS=( [0]="30081 30082" [1]="30085" [2]="30083" [3]="30084" )
declare -A ULRATE=( [0]=64 [1]=32 [2]=48 [3]=16 )
declare -A BAND=( [0]=1 [1]=2 [2]=2 [3]=3 )
NPORT=${NOTIFY_PORT:-9000}

tc qdisc del dev "$IF" ingress 2>/dev/null || true
tc qdisc del dev "$IF" root 2>/dev/null || true
[ "${1:-on}" = off ] && { echo "fabric tc: tắt trên $IF"; exit 0; }

# Đường lên (UPF -> máy chủ đi vào core): policer theo tenant và lớp, vượt hạn mức thì bỏ gói.
tc qdisc add dev "$IF" handle ffff: ingress
idx=100; n=0; TJ="{"
declare -A UEIP
for i in 0 1 2 3; do
  P=$(docker inspect -f '{{.State.Pid}}' ue-t$i)
  UE=$(nsenter -t "$P" -n ip -4 -o addr show uesimtun0 | awk '{print $4}' | cut -d/ -f1)
  UEIP[$i]=$UE
  for k in 0 1 2 3; do
    idx=$((idx+1)); first=1; g=$((idx+100))
    for port in ${PORTS[$k]}; do
      if [ $first = 1 ]; then
        tc filter add dev "$IF" parent ffff: protocol ip prio 10 u32 match ip src "$UE"/32 match ip protocol 6 0xff match ip dport "$port" 0xffff \
          action police index $idx rate "${ULRATE[$k]}"kbit burst 3k conform-exceed drop/pipe action gact pass index $g
        first=0
      else
        tc filter add dev "$IF" parent ffff: protocol ip prio 10 u32 match ip src "$UE"/32 match ip protocol 6 0xff match ip dport "$port" 0xffff action police index $idx action gact index $g
      fi
    done
    n=$((n+1))
  done
  NU=""; ND=""
  if [ "${NOTIFY:-0}" = 1 ]; then
    tc filter add dev "$IF" parent ffff: protocol ip prio 10 u32 match ip src "$UE"/32 match ip protocol 6 0xff match ip sport "$NPORT" 0xffff action gact pass index $((241+i))
    NU=",\"N\":$((241+i))"; ND=",\"N\":$((341+i))"
  fi
  echo "tenant t$i ($UE): 4 lớp${NU:+, thông báo}"
  TJ="$TJ\"t$i\":{\"ip\":\"$UE\",\"ul\":{\"0\":$((201+4*i)),\"1\":$((202+4*i)),\"2\":$((203+4*i)),\"3\":$((204+4*i))$NU},\"dl\":{\"0\":$((301+4*i)),\"1\":$((302+4*i)),\"2\":$((303+4*i)),\"3\":$((304+4*i))$ND}}"
  [ $i -lt 3 ] && TJ="$TJ,"
done
TJ="$TJ}"

# Đường xuống (máy chủ -> UPF đi ra core): prio 3 băng, theo cổng nguồn của lớp; còn lại vào băng 3.
# Bộ lọc theo (UE, lớp) ở prio 1 có bộ đếm gact; bộ lọc theo cổng ở prio 2 bắt phần còn lại, cùng băng như trước.
tc qdisc add dev "$IF" root handle 1: prio bands 3 priomap 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2
for i in 0 1 2 3; do
  for k in 0 1 2 3; do
    g=$((301+4*i+k)); first=1
    for port in ${PORTS[$k]}; do
      if [ $first = 1 ]; then act="action gact pass index $g"; first=0; else act="action gact index $g"; fi
      tc filter add dev "$IF" parent 1: protocol ip prio 1 u32 match ip dst "${UEIP[$i]}"/32 match ip protocol 6 0xff match ip sport "$port" 0xffff flowid 1:${BAND[$k]} $act
    done
  done
done
if [ "${NOTIFY:-0}" = 1 ]; then
  for i in 0 1 2 3; do
    tc filter add dev "$IF" parent 1: protocol ip prio 1 u32 match ip dst "${UEIP[$i]}"/32 match ip protocol 6 0xff match ip dport "$NPORT" 0xffff flowid 1:3 action gact pass index $((341+i))
  done
fi
for k in 0 1 2 3; do
  for port in ${PORTS[$k]}; do
    tc filter add dev "$IF" parent 1: protocol ip prio 2 u32 match ip protocol 6 0xff match ip sport "$port" 0xffff flowid 1:${BAND[$k]}
  done
done
if [ -n "${TENANTS_OUT:-}" ]; then echo "$TJ" | python3 -m json.tool > "$TENANTS_OUT"; chmod 644 "$TENANTS_OUT"; echo "đã ghi $TENANTS_OUT"; fi
echo "fabric tc: bật trên $IF, $n mục (tenant x lớp) đường lên, 3 băng ưu tiên đường xuống"
