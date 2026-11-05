#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy trên máy điều khiển: đặt netem trên lab2 (trễ một chiều WAN_MS ms cho gói từ lab2 tới node1 192.168.1.112),
# chạy p3-s8.sh trên lab, chờ xong rồi gỡ netem và trả qdisc gốc (fq_codel) của enp7s0.
set -u
WAN_MS=${WAN_MS:-30}
off() { ssh lab2 'sudo tc qdisc del dev enp7s0 root 2>/dev/null; sudo tc qdisc replace dev enp7s0 root fq_codel; tc qdisc show dev enp7s0 | head -1'; }
trap off EXIT
ssh lab2 "sudo tc qdisc replace dev enp7s0 root handle 1: prio bands 3 priomap 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 &&
  sudo tc qdisc add dev enp7s0 parent 1:3 handle 30: netem delay ${WAN_MS}ms &&
  sudo tc filter add dev enp7s0 parent 1: protocol ip prio 1 u32 match ip dst 192.168.1.112/32 flowid 1:3 && tc qdisc show dev enp7s0" || exit 1
ssh lab2 "ping -c 3 -q 192.168.1.112 | tail -1"
ssh lab "cd ~/csf-testbed/deploy && ROUNDS=${ROUNDS:-10} R0=${R0:-1} DUR=${DUR:-180} setsid nohup bash p3-s8.sh > /dev/null 2>&1 < /dev/null &"
sleep 30
until ssh -o ConnectTimeout=10 lab 'tail -1 ~/csf-testbed/results2/vong2/s8.log | grep -q "S8 DONE"'; do sleep 120; done
ssh lab 'grep -c "(lần 1)" ~/csf-testbed/results2/vong2/s8.log; grep LỖI ~/csf-testbed/results2/vong2/s8.log | tail -5; tail -1 ~/csf-testbed/results2/vong2/s8.log'
