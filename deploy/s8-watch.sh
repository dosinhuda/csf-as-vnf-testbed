#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy trên máy điều khiển khi p3-s8.sh đang chạy trên lab mà s8-driver2.sh đã thoát giữa chừng (bẫy EXIT gỡ netem sớm).
# Đặt lại netem WAN_MS ms và đường tạm trên lab2 như s8-driver2.sh, chờ s8.log có "S8 DONE" rồi gỡ và trả fq_codel.
set -u
WAN_MS=${WAN_MS:-30}
off() { ssh lab2 'sudo ip route del 192.168.100.0/24 via 192.168.1.36 2>/dev/null; sudo tc qdisc del dev enp7s0 root 2>/dev/null; sudo tc qdisc replace dev enp7s0 root fq_codel; tc qdisc show dev enp7s0 | head -1; ip route | grep -c 192.168.100'; }
trap off EXIT
ssh lab2 "sudo ip route replace 192.168.100.0/24 via 192.168.1.36 dev enp7s0 &&
  sudo tc qdisc replace dev enp7s0 root handle 1: prio bands 3 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 &&
  sudo tc qdisc add dev enp7s0 parent 1:3 handle 30: netem delay ${WAN_MS}ms limit 10000 &&
  for d in 192.168.1.36/32 192.168.1.112/32 192.168.100.0/24; do sudo tc filter add dev enp7s0 parent 1: protocol ip prio 1 u32 match ip dst \$d flowid 1:3 || exit 1; done &&
  tc qdisc show dev enp7s0 && tc filter show dev enp7s0 | grep -c match" || exit 1
echo "netem bật lại lúc $(date +%T)"
ssh lab2 "for d in 192.168.1.36 192.168.1.112 192.168.100.3; do ping -c 3 -q \$d | tail -1; done"
until ssh -o ConnectTimeout=10 lab 'tail -1 ~/csf-testbed/results2/vong2/s8.log | grep -q "S8 DONE"'; do sleep 60; done
ssh lab 'grep -c "(lần 1)" ~/csf-testbed/results2/vong2/s8.log; grep LỖI ~/csf-testbed/results2/vong2/s8.log | tail -5; tail -1 ~/csf-testbed/results2/vong2/s8.log'
