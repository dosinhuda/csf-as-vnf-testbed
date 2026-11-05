#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi thí nghiệm giai đoạn 2 của bài báo 3 trên máy lab. Nhật ký: ~/csf-testbed/results2/chain.log
# Thứ tự cấu hình xen kẽ trong mỗi vòng để giảm ảnh hưởng của trôi trạng thái máy.
set -u
cd ~/csf-testbed/deploy; R=~/csf-testbed/results2; L=$R/chain.log; mkdir -p $R
m() { echo "$(date +%T) $*" >> $L; }
m "BẮT ĐẦU"; calib/run-calib.sh >> $L 2>&1
run() { # tên cấu hình, kịch bản, vòng, biến môi trường...
  local cfg=$1 sc=$2 r=$3; shift 3; m "$sc-$cfg-r$r $*"
  env "$@" ./run-exp2.sh "$sc-$cfg-r$r" "$sc" 60 > $R/.last.out 2>&1 || m "LỖI $sc-$cfg-r$r: $(tail -2 $R/.last.out | tr '\n' ' ')"
}
for r in 1 2 3 4 5; do
  for sc in S1 S2 S3; do
    run B0 $sc $r MODE=mono FABRIC=off
    run B2 $sc $r MODE=split FABRIC=off
    run P  $sc $r MODE=split FABRIC=on
  done
  run B0 S4 $r MODE=mono FABRIC=off
  run B2 S4 $r MODE=split FABRIC=off CTRL=1
  run P  S4 $r MODE=split FABRIC=on CTRL=1 UL_SCALE=30
  run mono H2 $r MODE=mono FABRIC=off
  run split H2 $r MODE=split FABRIC=off
done
m "S5"; sudo rules/s5-tc-scale.sh > $R/s5-tc.csv 2>> $L
sudo fabric/tc-fabric2.sh clear >> $L 2>&1
m "CHAIN-P3 DONE"
