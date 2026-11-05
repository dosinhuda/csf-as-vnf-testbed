#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy trên máy điều khiển (Mac): S8 với DMG_MODE=police-ack (chừa 96kbit cho ACK ở chiều lên DMG, pha C cho thấy police làm nghẽn ACK).
# Đợi chuỗi trên lab ghi đủ $NEED dòng "CHAIN3 DONE" (sau khi chạy lại D và P3n), đặt netem WAN_MS ms trên lab2 như p3-v3-driver.sh,
# chạy Qe, Qh (pool) và Ph (split, DMG và MISC ở node2) mỗi ô $RUNS lần với tên S8-<ô>a-r<n>, rồi gỡ netem (bẫy EXIT).
set -u
WAN_MS=${WAN_MS:-30}; NEED=${NEED:-4}; RUNS=${RUNS:-5}; L='~/csf-testbed/results3/chain3.log'
done_n() { ssh -o ConnectTimeout=10 lab "grep -c 'CHAIN3 DONE' $L" 2>/dev/null | head -1; }
until [ "$(done_n)" -ge "$NEED" ] 2>/dev/null; do sleep 120; done
until ! ssh lab 'pgrep -f "[p]3-chain3.sh" > /dev/null'; do sleep 60; done
off() { ssh lab2 'sudo ip route del 192.168.100.0/24 via 192.168.1.36 2>/dev/null; sudo tc qdisc del dev enp7s0 root 2>/dev/null; sudo tc qdisc replace dev enp7s0 root fq_codel; tc qdisc show dev enp7s0 | head -1'; }
trap off EXIT
ssh lab2 "sudo ip route replace 192.168.100.0/24 via 192.168.1.36 dev enp7s0 &&
  sudo tc qdisc replace dev enp7s0 root handle 1: prio bands 3 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 &&
  sudo tc qdisc add dev enp7s0 parent 1:3 handle 30: netem delay ${WAN_MS}ms limit 10000 &&
  for d in 192.168.1.36/32 192.168.1.112/32 192.168.100.0/24; do sudo tc filter add dev enp7s0 parent 1: protocol ip prio 1 u32 match ip dst \$d flowid 1:3 || exit 1; done" || exit 1
ssh lab2 "ping -c 3 -q 192.168.1.36 | tail -1"
b0=$(ssh lab "grep -c 'B8A DONE' $L" | head -1)
scp -q s8a-lab.sh lab:csf-testbed/deploy/ && ssh lab "cd ~/csf-testbed/deploy && RUNS=$RUNS setsid nohup bash s8a-lab.sh > /dev/null 2>&1 < /dev/null &"
until [ "$(ssh -o ConnectTimeout=10 lab "grep -c 'B8A DONE' $L" 2>/dev/null | head -1)" -gt "$b0" ] 2>/dev/null; do sleep 120; done
ssh lab "grep -E 'S8-..a|LỖI S8' $L | tail -3"
