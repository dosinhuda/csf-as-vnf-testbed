#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy trên máy điều khiển (Mac): pha B8 của p3-chain3.sh (S8 cho pool) cần netem trên lab2 như s8-driver2.sh. Đợi chuỗi chính trên lab
# ghi "CHAIN3 DONE", đặt netem WAN_MS ms và đường tạm trên lab2, chạy PHASES=B8, đợi thêm một dòng "CHAIN3 DONE", rồi gỡ netem và
# trả fq_codel (bẫy EXIT gỡ cả khi bộ này thoát giữa chừng; khi đó lần chạy B8 dở phải chạy lại).
set -u
WAN_MS=${WAN_MS:-30}; L='~/csf-testbed/results3/chain3.log'
done_n() { ssh -o ConnectTimeout=10 lab "grep -c 'CHAIN3 DONE' $L 2>/dev/null || echo 0"; }
until [ "$(done_n)" -ge 1 ]; do sleep 120; done
off() { ssh lab2 'sudo ip route del 192.168.100.0/24 via 192.168.1.36 2>/dev/null; sudo tc qdisc del dev enp7s0 root 2>/dev/null; sudo tc qdisc replace dev enp7s0 root fq_codel; tc qdisc show dev enp7s0 | head -1'; }
trap off EXIT
ssh lab2 "sudo ip route replace 192.168.100.0/24 via 192.168.1.36 dev enp7s0 &&
  sudo tc qdisc replace dev enp7s0 root handle 1: prio bands 3 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 &&
  sudo tc qdisc add dev enp7s0 parent 1:3 handle 30: netem delay ${WAN_MS}ms limit 10000 &&
  for d in 192.168.1.36/32 192.168.1.112/32 192.168.100.0/24; do sudo tc filter add dev enp7s0 parent 1: protocol ip prio 1 u32 match ip dst \$d flowid 1:3 || exit 1; done" || exit 1
ssh lab2 "for d in 192.168.1.36 192.168.1.112; do ping -c 3 -q \$d | tail -1; done"
n0=$(done_n)
ssh lab "cd ~/csf-testbed/deploy && PHASES=B8 setsid nohup bash p3-chain3.sh > /dev/null 2>&1 < /dev/null &"
until [ "$(done_n)" -gt "$n0" ]; do sleep 120; done
ssh lab "grep -E 'S8-Q|LỖI' $L | tail -3"
