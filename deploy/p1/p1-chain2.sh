#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi bổ sung của bài báo 1: co giãn UPF cùng CSE (PU1, PU03) và đọc sai dsi (PM), với P làm đối chứng cùng ngày.
# Nhật ký: ~/csf-testbed/results-p1/chain2.log
set -u
export LC_ALL=C
cd ~/csf-testbed/deploy; R=~/csf-testbed/results-p1; L=$R/chain2.log; mkdir -p $R
m() { echo "$(date +%T) $*" >> $L; }
P2=$(docker ps --format '{{.Names}}' | grep -E '^(p2-|host-a-|dev-peer)' | tr '\n' ' ')
P2="$P2 $(cat /tmp/p2-stopped 2>/dev/null)"
m "BẮT ĐẦU; dừng tạm: $P2"; docker stop $(docker ps --format '{{.Names}}' | grep -E '^(p2-|host-a-|dev-peer)') >> $L 2>&1
run() { local cfg=$1 sc=$2 r=$3; local n="x-$sc-$cfg-r$r"; m "$n"
  CFG=$cfg SC=$sc ./p1/run-p1.sh "$n" > $R/.last.out 2>&1 || m "LỖI $n: $(tail -2 $R/.last.out | tr '\n' ' ')"
  [ -s $R/$n/t0.csv ] || m "LỖI $n: không có dữ liệu"; }
for r in 1 2 3 4 5; do
  for c in P PU1 PU03; do run $c S3 $r; done
  for c in P PU1 PU03 PM; do run $c S1 $r; done
done
for n in $(grep -o "LỖI [^:]*" $L | awk '{print $2}' | sort -u); do
  rest=${n#x-}; sc=${rest%%-*}; rest=${rest#*-}; cfg=${rest%%-*}; m "chạy lại $n"; [ -d "$R/$n" ] && mv "$R/$n" "$R/$n-failed"
  CFG=$cfg SC=$sc ./p1/run-p1.sh "$n" > $R/.last.out 2>&1 || m "LỖI LẦN 2 $n"
done
kubectl -n aether-5gc patch pod upf-0 --subresource resize --patch '{"spec":{"containers":[{"name":"bessd","resources":{"requests":{"cpu":"1"},"limits":{"cpu":"4"}}}]}}' >> $L 2>&1
for c in $P2; do docker start $c >> $L 2>&1; done; m "bật lại: $P2"
m "CHAIN2 DONE"
