#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Fabric mềm: cầu OVS do ONOS điều khiển, cổng hướng về cụm biên có 4 hàng đợi theo lớp (HTB, hàng 0 ưu tiên cao nhất).
# Dùng: sudo ./ovs-queues.sh <cầu> <cổng-uplink> <tốc-độ-bit/s> <ONOS-IP>
set -euo pipefail
BR=${1:-br-fabric}; PORT=${2:?cổng uplink}; RATE=${3:-20000000}; ONOS=${4:-127.0.0.1}
ovs-vsctl --may-exist add-br "$BR"
ovs-vsctl set bridge "$BR" protocols=OpenFlow13 other-config:datapath-id=0000000000000001
ovs-vsctl set-controller "$BR" "tcp:$ONOS:6653"
# Tỷ lệ tối thiểu theo trọng số DRR của mô phỏng (lớp 1:2, lớp 2:6, lớp 3:1); lớp 0 ưu tiên tuyệt đối.
ovs-vsctl -- set port "$PORT" qos=@q -- --id=@q create qos type=linux-htb other-config:max-rate=$RATE \
  queues:0=@q0 queues:1=@q1 queues:2=@q2 queues:3=@q3 \
  -- --id=@q0 create queue other-config:priority=0 other-config:max-rate=$RATE \
  -- --id=@q1 create queue other-config:priority=1 other-config:min-rate=$((RATE*2/9)) other-config:max-rate=$RATE \
  -- --id=@q2 create queue other-config:priority=1 other-config:min-rate=$((RATE*6/9)) other-config:max-rate=$RATE \
  -- --id=@q3 create queue other-config:priority=2 other-config:min-rate=$((RATE/9)) other-config:max-rate=$RATE
ovs-vsctl list qos | head -5
echo "Xong. Nạp luồng: node ../controller/csf-qos-controller.js tenants.json out/ --apply"
