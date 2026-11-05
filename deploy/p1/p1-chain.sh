#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi thí nghiệm bài báo 1. Nhật ký: ~/csf-testbed/results-p1/chain.log
# Tạm dừng các container của bài báo 2 trên máy này để đo năng lượng sạch; bật lại khi xong.
set -u
export LC_ALL=C
cd ~/csf-testbed/deploy; R=~/csf-testbed/results-p1; L=$R/chain.log; mkdir -p $R
m() { echo "$(date +%T) $*" >> $L; }
P2=$(docker ps --format '{{.Names}}' | grep -E '^(p2-|host-a-|dev-peer)' | tr '\n' ' ')
m "BẮT ĐẦU; dừng tạm: $P2"; [ -n "$P2" ] && docker stop $P2 >> $L 2>&1
m "đo công suất theo lõi"; ./p1/power-cores.sh > $R/power-cores.csv 2>> $L
run() { local cfg=$1 sc=$2 r=$3; local n="$sc-$cfg-r$r"; m "$n"
  CFG=$cfg SC=$sc ./p1/run-p1.sh "$n" > $R/.last.out 2>&1 || m "LỖI $n: $(tail -2 $R/.last.out | tr '\n' ' ')"
  [ -s $R/$n/t0.csv ] || m "LỖI $n: không có dữ liệu"; }
for r in 1 2 3 4 5; do
  for c in B0 B1 B2 B3 P; do run $c S3 $r; done
  for c in B1 B2 B3 P; do run $c S1 $r; done
  for c in B2 B3 P; do run $c S2 $r; done
  run P S4a $r; run P S4b $r
done
# chạy lại các lần lỗi (đổi tên thư mục lỗi, không xoá)
for n in $(grep -o "LỖI [^:]*" $L | awk '{print $2}' | sort -u); do
  sc=${n%%-*}; rest=${n#*-}; cfg=${rest%%-*}; m "chạy lại $n"; [ -d "$R/$n" ] && mv "$R/$n" "$R/$n-failed"
  CFG=$cfg SC=$sc ./p1/run-p1.sh "$n" > $R/.last.out 2>&1 || m "LỖI LẦN 2 $n"
done
[ -n "$P2" ] && docker start $P2 >> $L 2>&1; m "bật lại: $P2"
m "CHAIN-P1 DONE"
