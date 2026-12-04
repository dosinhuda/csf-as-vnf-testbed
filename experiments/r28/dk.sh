#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Ghi điều kiện máy (chỉ đọc). dk.sh: một lần; dk.sh mau <giây>: lấy mẫu mỗi 10 s.
C=/sys/devices/system/cpu
f(){ awk '/cpu MHz/{s+=$4;n++;if($4>m)m=$4}END{printf "MHz tb %.0f max %.0f\n",s/n,m}' /proc/cpuinfo; }
if [ "${1:-}" = mau ]; then e=$(( $(date +%s)+$2-10 )); while [ $(date +%s) -lt $e ]; do echo "$(date +%T) load $(cut -d' ' -f1 /proc/loadavg) $(f)"; sleep 10; done; exit; fi
date '+%F %T'; echo "governor $(cat $C/cpu*/cpufreq/scaling_governor | sort | uniq -c | tr '\n' ';')"
for s in $C/cpu0/cpuidle/state*; do n=$(basename $s); echo "$(cat $s/name) tắt=$(cat $C/cpu*/cpuidle/$n/disable | sort -u | tr '\n' ' ') số lần vào=$(cat $C/cpu*/cpuidle/$n/usage | awk '{x+=$1}END{printf "%.0f",x}')"; done
echo "load $(cat /proc/loadavg) $(f)"; kubectl top pods -A --no-headers 2>/dev/null | sort -k3 -rn | head -15
