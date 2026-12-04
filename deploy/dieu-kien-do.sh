#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-or-later
# Điều kiện đo (bài 3, R2.7). Dùng: sudo sh dieu-kien-do.sh dat | tra | xem. Chỉ đổi governor và trạng thái nghỉ sâu hơn C1; khởi động lại là về như cũ.
S=/var/tmp/dieu-kien-do.cu; C=/sys/devices/system/cpu
xem(){ echo "governor: $(cat $C/cpu*/cpufreq/scaling_governor | sort | uniq -c | tr '\n' ';')"; for s in $C/cpu0/cpuidle/state*; do echo "$(cat $s/name) tắt=$(cat $s/disable)"; done; }
case "$1" in
 dat) if [ ! -f $S ]; then for f in $C/cpu[0-9]*/cpufreq/scaling_governor $C/cpu[0-9]*/cpuidle/state*/disable; do echo "$f $(cat $f)"; done > $S; fi
   for f in $C/cpu[0-9]*/cpufreq/scaling_governor; do echo performance > $f; done
   for s in $C/cpu[0-9]*/cpuidle/state*; do [ "$(cat $s/latency)" -gt 2 ] && echo 1 > $s/disable; done; xem;;
 tra) [ -f $S ] || { echo "không có trạng thái cũ"; exit 1; }; while read f v; do echo "$v" > "$f"; done < $S; rm -f $S; xem;;
 *) xem;;
esac
