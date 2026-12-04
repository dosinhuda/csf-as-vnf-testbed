#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Tiến trình root của loạt R21 (bài 3). Chạy từ bản sao root sở hữu ở /run/r21-p3/bin, do r21.sh dựng bằng systemd-run.
# Chỉ nhận chín lệnh, đối số kiểm bằng biểu thức chính quy:
#   dk dat|tra|xem           điều kiện máy (dieu-kien-do.sh)
#   tc on|off|clear 1|30     tc trên giao diện core (tc-fabric2.sh)
#   tcstat                   số đếm tc, chỉ đọc
#   tcdl                     số đếm mọi policer trên core (đường xuống và đường lên), chỉ đọc; thêm cho phần C
#   dem                      số gói qua từng chặng (core, access của máy, gNB ueransim, ue-t0..3: snmp, netstat, ip -s link), chỉ đọc; thêm cho phần D
#   ue 0..3                  IP và tuyến của UE trong không gian mạng của nó
#   wan on W0|W1|W2|W0J|W0L <IP pod> [IP pod] [IP pod]   netem trên enp7s0 của lab, chỉ cho gói đi lab2 (192.168.1.25) mang pod
#                            đã cho (VXLAN, IP trong ở byte 66) hoặc gói của UE (192.168.100.0/24); wan off|xem
#   radio on|off|xem         netem hai chiều vô tuyến: cầu uenet (đường xuống tới UE) và eth0 trong mỗi UE (đường lên)
#   ns 0..3 <tệp>            chạy tệp trong không gian mạng của UE BẰNG NGƯỜI DÙNG THƯỜNG, không còn đặc quyền
# Mọi phép đo (do.sh) cũng chạy bằng người dùng thường (setpriv, no-new-privs).
set -u; B=/run/r21-p3; U=$1; GI=$2; H=$3; export PATH=/usr/sbin:/usr/bin:/sbin:/bin
haquyen(){ setpriv --reuid="$U" --regid="$GI" --clear-groups --no-new-privs --inh-caps=-all env HOME="$H" "$@"; }
chan(){ local p; p=$(docker inspect -f '{{.State.Pid}}' "ue-t$1") && [[ $p =~ ^[1-9][0-9]*$ ]] && echo "$p"; }
tra(){ [ -e $B/datra ] && return; touch $B/datra; trap '' INT TERM HUP
  [ -n "${DO:-}" ] && { kill -TERM -- "-$DO" 2>/dev/null; sleep 3; kill -KILL -- "-$DO" 2>/dev/null; }
  jobs -p | xargs -r kill 2>/dev/null
  haquyen bash "$B/bin/khoiphuc.sh" >> $B/goc.log 2>&1
  bash $B/bin/tc-fabric2.sh clear >> $B/goc.log 2>&1
  wan off >> $B/goc.log 2>&1; radio off >> $B/goc.log 2>&1
  [ -f /var/tmp/dieu-kien-do.cu ] && sh $B/bin/dieu-kien-do.sh tra >> $B/goc.log 2>&1
  sh $B/bin/dieu-kien-do.sh xem >> $B/goc.log; echo "$(date '+%F %T') ĐÃ TRẢ điều kiện máy, tc, dịch vụ" >> $B/goc.log
  haquyen cp $B/goc.log "$H/csf-testbed/results-r21$(tr ABCD abcd < $B/bin/phan)/goc.log"; }
# Hồ sơ trễ (đặt trước khi đo). WAN một chiều từ edge tới cloud: W0 cố định như S8 cũ; W1 rung pha 5 ms, mất 0,1% (ngưỡng IPLR
# của ITU-T Y.1541 lớp 0); W2 rung pha 10 ms, mất 1% (thử nặng). Vô tuyến mỗi chiều 4 ms (mục tiêu trễ mặt phẳng người dùng
# eMBB của 3GPP TR 38.913) rung pha 2 ms. rate 1gbit giữ thứ tự gói khi có rung pha.
WP(){ case $1 in W0) echo "delay 30ms";; W1) echo "delay 30ms 5ms distribution paretonormal loss 0.1%";; W2) echo "delay 30ms 10ms distribution paretonormal loss 1%";;
  W0J) echo "delay 30ms 5ms distribution paretonormal";; W0L) echo "delay 30ms loss 0.1%";; esac; }
# Phần C (chẩn đoán, 2026-12-03): W0J chỉ rung pha như W1, W0L chỉ mất gói như W1; tách hai yếu tố của W1.
RP="delay 4ms 2ms distribution paretonormal rate 1gbit limit 10000"
NIC=enp7s0; LAB2=192.168.1.25
wan(){ case $1 in
  off) tc qdisc del dev $NIC root 2>/dev/null; tc qdisc show dev $NIC | head -1;;
  xem) tc qdisc show dev $NIC; tc -s filter show dev $NIC | grep -cE 'match|flowid' || true; tc -s qdisc show dev $NIC | grep -A2 netem || true;;
  on) local p=$2 ip h; shift 2; tc qdisc del dev $NIC root 2>/dev/null
    tc qdisc replace dev $NIC root handle 1: prio bands 3 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 &&
    tc qdisc add dev $NIC parent 1:1 handle 10: fq_codel &&
    tc qdisc add dev $NIC parent 1:3 handle 30: netem $(WP $p) rate 1gbit limit 10000 &&
    tc filter add dev $NIC parent 1: protocol ip prio 1 u32 match ip dst $LAB2/32 match ip src 192.168.100.0/24 flowid 1:3 || { wan off; return 1; }
    for ip in "$@"; do set -- ${ip//./ }  # IP trong của VXLAN ở byte 66 tới 69: hai trường 16 bit (u32 cần căn 4 byte)
      tc filter add dev $NIC parent 1: protocol ip prio 1 u32 match ip dst $LAB2/32 match ip protocol 17 0xff match ip dport 8472 0xffff match u16 $(printf '0x%02x%02x' $1 $2) 0xffff at 66 match u16 $(printf '0x%02x%02x' $3 $4) 0xffff at 68 flowid 1:3 || { wan off; return 1; }; done
    tc qdisc show dev $NIC; echo "bộ lọc: $(tc filter show dev $NIC | grep -c flowid)";;
  esac; }
cau(){ local b; b=br-$(docker network inspect uenet -f '{{.Id}}' | cut -c1-12) && [[ $b =~ ^br-[0-9a-f]{12}$ ]] && echo "$b"; }
radio(){ local b i p; b=$(cau) || { echo "không thấy cầu uenet"; return 1; }
  case $1 in
  on) tc qdisc replace dev $b root netem $RP || return 1
      for i in 0 1 2 3; do p=$(chan $i) && nsenter -t "$p" -n tc qdisc replace dev eth0 root netem $RP || { radio off; return 1; }; done; radio xem;;
  off) tc qdisc del dev $b root 2>/dev/null; for i in 0 1 2 3; do p=$(chan $i) && nsenter -t "$p" -n tc qdisc del dev eth0 root 2>/dev/null; done; radio xem;;
  xem) echo "$b: $(tc qdisc show dev $b | head -1)"; for i in 0 1 2 3; do p=$(chan $i) && echo "ue-t$i: $(nsenter -t "$p" -n tc qdisc show dev eth0 | head -1)"; done;;
  esac; }
[ "${4:-}" = chitra ] && { tra; exit 0; }
trap tra EXIT; trap 'exit 1' INT TERM HUP
exec 9<>$B/vao
setsid setpriv --reuid="$U" --regid="$GI" --clear-groups --no-new-privs --inh-caps=-all env HOME="$H" bash $B/bin/do.sh 9<&- </dev/null >/dev/null 2>&1 & DO=$!
xl(){ case "$v" in
  dk) [[ $a =~ ^(dat|tra|xem)$ ]] && sh $B/bin/dieu-kien-do.sh "$a";;
  tc) [[ $a =~ ^(on|off|clear)$ && $b =~ ^(1|30)$ ]] && UL_SCALE=$b DMG_MODE=police-ack TENANTS=4 bash $B/bin/tc-fabric2.sh "$a";;
  wan) if [ "$a" = on ]; then [[ $b =~ ^(W[012]|W0J|W0L)$ ]] || return 2; set -- $x; [ $# -ge 1 ] && [ $# -le 3 ] || return 2
         for q in "$@"; do [[ $q =~ ^10\.42\.1\.([0-9]|[1-9][0-9]|1[0-9][0-9]|2[0-4][0-9]|25[0-4])$ ]] || return 2; done; wan on "$b" "$@"
       else [[ $a =~ ^(off|xem)$ ]] && wan "$a"; fi;;
  radio) [[ $a =~ ^(on|off|xem)$ ]] && radio "$a";;
  tcdl) tc -s filter show dev core parent 1: | grep -E 'police|Sent|dropped' || true; echo ---; tc -s filter show dev core parent ffff: | grep -E 'police|Sent|dropped' || true;;
  tcstat) tc -s class show dev core; tc -s filter show dev core parent ffff: | grep -E 'police|Sent|dropped' || true;;
  dem) echo "## host"; ip -s link show core; ip -s link show access
    for n in ueransim ue-t0 ue-t1 ue-t2 ue-t3; do P=$(docker inspect -f '{{.State.Pid}}' "$n") && [[ $P =~ ^[1-9][0-9]*$ ]] && { echo "## $n"; nsenter -t "$P" -n sh -c 'cat /proc/net/snmp /proc/net/netstat; ip -s link'; }; done;;
  ue) [[ $a =~ ^[0-3]$ ]] && P=$(chan "$a") && nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0 && nsenter -t "$P" -n ip -4 -o addr show uesimtun0 | awk '{print $4}' | cut -d/ -f1;;
  *) echo "lệnh lạ"; false;; esac; }
echo "$(date '+%F %T') bắt đầu, do.sh pid $DO" > $B/goc.log
while kill -0 $DO 2>/dev/null; do
  id=; IFS=' ' read -r -t 5 -u 9 id v a b x || continue
  [[ $id =~ ^[0-9]{10,30}$ ]] || continue
  if [ "$v" = ns ]; then
    ( if [[ $a =~ ^[0-3]$ && $b =~ ^/[A-Za-z0-9_./-]+$ ]] && P=$(chan "$a"); then
        nsenter -t "$P" -n setpriv --reuid="$U" --regid="$GI" --clear-groups --no-new-privs --inh-caps=-all --bounding-set=-all env HOME="$H" bash "$b" 9<&- > $B/ra/$id.txt 2>&1; rc=$?
      else echo "đối số sai" > $B/ra/$id.txt; rc=2; fi; echo $rc > $B/ra/$id.tam; mv $B/ra/$id.tam $B/ra/$id.rc ) 9<&- &
  else xl > $B/ra/$id.txt 2>&1; rc=$?; echo $rc > $B/ra/$id.tam; mv $B/ra/$id.tam $B/ra/$id.rc; fi
done
