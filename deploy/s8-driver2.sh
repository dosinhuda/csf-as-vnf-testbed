#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy trên máy điều khiển, bản 2 của s8-driver.sh. Bản 1 lọc netem theo đích 192.168.1.112, nhưng flannel (VXLAN) đóng gói
# lưu lượng pod giữa hai nút tới 192.168.1.36 (public-ip của node1), nên CSE trên lab2 không chịu trễ WAN. Lab2 cũng không có
# đường tới vùng địa chỉ UE (192.168.100.0/24), nên thông báo từ CSE trên lab2 bị mất.
# Bản 2: netem WAN_MS ms cho mọi gói từ lab2 tới 192.168.1.36, 192.168.1.112 và 192.168.100.0/24; thêm đường tạm
# 192.168.100.0/24 qua node1 (192.168.1.36). Xong thì gỡ đường tạm, gỡ netem và trả qdisc gốc (fq_codel) của enp7s0.
set -u
WAN_MS=${WAN_MS:-30}
off() { ssh lab2 'sudo ip route del 192.168.100.0/24 via 192.168.1.36 2>/dev/null; sudo tc qdisc del dev enp7s0 root 2>/dev/null; sudo tc qdisc replace dev enp7s0 root fq_codel; tc qdisc show dev enp7s0 | head -1; ip route | grep -c 192.168.100'; }
trap off EXIT
ssh lab2 "sudo ip route replace 192.168.100.0/24 via 192.168.1.36 dev enp7s0 &&
  sudo tc qdisc replace dev enp7s0 root handle 1: prio bands 3 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 &&
  sudo tc qdisc add dev enp7s0 parent 1:3 handle 30: netem delay ${WAN_MS}ms limit 10000 &&
  for d in 192.168.1.36/32 192.168.1.112/32 192.168.100.0/24; do sudo tc filter add dev enp7s0 parent 1: protocol ip prio 1 u32 match ip dst \$d flowid 1:3 || exit 1; done &&
  tc qdisc show dev enp7s0 && tc filter show dev enp7s0 | grep -c match" || exit 1
ssh lab2 "for d in 192.168.1.36 192.168.1.112 192.168.100.3; do ping -c 3 -q \$d | tail -1; done"
ssh lab "cd ~/csf-testbed/deploy && ROUNDS=${ROUNDS:-10} R0=${R0:-1} DUR=${DUR:-180} setsid nohup bash p3-s8.sh > /dev/null 2>&1 < /dev/null &"
sleep 30
until ssh -o ConnectTimeout=10 lab 'tail -1 ~/csf-testbed/results2/vong2/s8.log | grep -q "S8 DONE"'; do sleep 120; done
ssh lab 'grep -c "(lần 1)" ~/csf-testbed/results2/vong2/s8.log; grep LỖI ~/csf-testbed/results2/vong2/s8.log | tail -5; tail -1 ~/csf-testbed/results2/vong2/s8.log'
