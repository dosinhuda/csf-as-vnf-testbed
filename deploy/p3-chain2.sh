#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi thí nghiệm vòng 2 của bài báo 3 trên máy lab: thiết kế 2x2 (B0, B2, B3, P), kịch bản S1, S2, S3, S4, S6, S7,
# ROUNDS vòng (mặc định 5), mỗi lần DUR giây (mặc định 180). Thứ tự cấu hình xen kẽ trong mỗi vòng.
# Nhật ký: ~/csf-testbed/results2/vong2/chain2.log; kết quả: ~/csf-testbed/results2/vong2/<kịch bản>-<cấu hình>-r<n>.
# Lần lỗi được chạy lại một lần (thư mục cũ đổi tên thành ...-failed); UE chưa gắn mạng thì chạy ue-restart.sh trước.
set -u
cd ~/csf-testbed/deploy; R=~/csf-testbed/results2/vong2; L=$R/chain2.log; mkdir -p $R
ROUNDS=${ROUNDS:-5}; R0=${R0:-1}; DUR=${DUR:-180}
m() { echo "$(date +%T) $*" >> $L; }
declare -A CFG=( [B0]="MODE=mono FABRIC=off" [B2]="MODE=split FABRIC=off" [B3]="MODE=mono FABRIC=on" [P]="MODE=split FABRIC=on" )
declare -A S4X=( [B0]="" [B2]="CTRL=1" [B3]="CTRL=1 UL_SCALE=30" [P]="CTRL=1 UL_SCALE=30" )
S6X="S6_OP=CIN S6_RATE=6 S6_SUBS=40 NOTIFY_FAIR=1"
run() { # kịch bản, cấu hình, vòng
  local sc=$1 cfg=$2 r=$3 name="$1-$2-r$3" envs="${CFG[$2]}"
  [ "$sc" = S4 ] && envs="$envs ${S4X[$cfg]}"
  [ "$sc" = S6 ] && envs="$envs $S6X"
  for try in 1 2; do
    m "$name $envs (lần $try)"
    env $envs ./run-exp2.sh "vong2/$name" "$sc" "$DUR" > $R/.last.out 2>&1 && return 0
    m "LỖI $name: $(tail -2 $R/.last.out | tr '\n' ' ')"
    [ -d "$R/$name" ] && mv "$R/$name" "$R/$name-failed-$try"
    grep -q "chưa gắn" $R/.last.out && bash ue-restart.sh >> $L 2>&1
  done
}
m "BẮT ĐẦU vòng 2: vòng $R0 đến $ROUNDS x $DUR s"; [ "$R0" = 1 ] && { CALIB_OUT=$R/calib bash calib/run-calib.sh >> $L 2>&1; m "CALIB xong"; }
for r in $(seq $R0 $ROUNDS); do
  for sc in S1 S2 S3 S6 S7 S4; do
    for cfg in B0 B2 B3 P; do run $sc $cfg $r; done
  done
done
sudo fabric/tc-fabric2.sh clear >> $L 2>&1
m "CHAIN2 DONE"
