#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Công suất package theo số lõi bận (bài báo 1, mô hình công suất). Mỗi bước: k vòng lặp bận ghim vào lõi 14..(14+k-1)
# (nửa sau của 28 luồng, tránh các lõi đầu mà UPF BESS và hệ thống dùng), đo 15 s, lặp 3 lần.
# Dùng: ./p1/power-cores.sh > power-cores.csv
set -u
R=/sys/class/powercap/intel-rapl:0/energy_uj
echo "k,rep,watts"
for rep in 1 2 3; do
  for k in 0 1 2 4 6 8; do
    pids=(); for j in $(seq 0 $((k-1))); do taskset -c $((14+j)) sh -c 'while :; do :; done' & pids+=($!); done
    sleep 3; a=$(sudo cat $R); ta=$(date +%s%N); sleep 15; b=$(sudo cat $R); tb=$(date +%s%N)
    for p in "${pids[@]}"; do kill $p 2>/dev/null; done; wait 2>/dev/null
    echo "$k,$rep,$(awk -v e=$((b-a)) -v t=$((tb-ta)) 'BEGIN{printf "%.2f", e/1e6/(t/1e9)}')"
    sleep 3
  done
done
