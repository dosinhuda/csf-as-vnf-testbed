#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# S8 (vòng 2) của bài báo 3 trên máy lab: đặt chức năng ở edge (node1) hoặc cloud (node2 trên lab2, trễ WAN do netem trên lab2).
# Cấu hình, mọi cấu hình có fabric: B3e = nguyên khối ở edge, B3c = nguyên khối ở cloud, Pe = tách ở edge,
# Ph = tách, DMG và MISC ở cloud. Tải S3. ROUNDS vòng (mặc định 10), mỗi lần DUR giây (180), thứ tự xen kẽ.
# netem trên lab2 do máy điều khiển đặt trước khi chạy (lab không ssh được tới lab2).
# Nhật ký: ~/csf-testbed/results2/vong2/s8.log; kết quả: ~/csf-testbed/results2/vong2/S8-<cấu hình>-r<n>.
set -u
cd ~/csf-testbed/deploy; R=~/csf-testbed/results2/vong2; L=$R/s8.log; mkdir -p $R
ROUNDS=${ROUNDS:-10}; R0=${R0:-1}; DUR=${DUR:-180}
m() { echo "$(date +%T) $*" >> $L; }
declare -A CFG=( [B3e]="MODE=mono FABRIC=on" [B3c]="MODE=mono FABRIC=on PLACE=cse-mono=node2" [Pe]="MODE=split FABRIC=on" [Ph]="MODE=split FABRIC=on PLACE=dmg=node2,misc=node2" )
run() { # cấu hình, vòng
  local cfg=$1 r=$2 name="S8-$1-r$2" envs="${CFG[$1]}"
  for try in 1 2; do
    m "$name $envs (lần $try)"
    env $envs ./run-exp8.sh "vong2/$name" S8 "$DUR" > $R/.last8.out 2>&1 && return 0
    m "LỖI $name: $(tail -2 $R/.last8.out | tr '\n' ' ')"
    [ -d "$R/$name" ] && mv "$R/$name" "$R/$name-failed-$try"
    grep -q "chưa gắn" $R/.last8.out && bash ue-restart.sh >> $L 2>&1
  done
}
m "BẮT ĐẦU S8: vòng $R0 đến $ROUNDS x $DUR s"
for r in $(seq $R0 $ROUNDS); do for cfg in B3e B3c Pe Ph; do run $cfg $r; done; done
sudo fabric/tc-fabric2.sh clear >> $L 2>&1
m "S8 DONE"
