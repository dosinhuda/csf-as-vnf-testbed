#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R27A (bài 3), phần root trên lab2: sudo bash ~/csf-testbed/r27a/lab2.sh
# Gắn địa chỉ GTP mượn 10.250.0.25 vào lo (gNB), đặt hai tuyến tới SD-Core trên lab (AMF 10.250.0.0/24, UPF access 192.168.252.0/24 qua 192.168.1.36) và điều kiện máy
# (performance, tắt C1E, C3, C6) như trên lab. Một dịch vụ tạm của systemd đợi chuỗi R27A xong (tệp XONG do dieu-phoi.sh tra ghi)
# hoặc tối đa 10 giờ, rồi gỡ tuyến và trả điều kiện máy. Dừng ngay: sudo systemctl stop r27a-lab2
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = user2 ] || { echo "chỉ chạy trên lab2"; exit 1; }
U=${SUDO_UID:?}; H=$(getent passwd "$U" | cut -d: -f6); N=$H/csf-testbed/r27a; R=$H/csf-testbed/results-r27a; B=/run/r27a-lab2
systemctl is-active -q r27a-lab2 && { echo "đang chạy rồi"; exit 1; }
rm -rf $B; install -d -m 755 $B; cp $N/dieu-kien-do.sh $B/; chmod 644 $B/*
(cd $B && sha256sum -c - <<'S'
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
S
)
cat > $B/cho.sh <<S2
ip route replace 10.250.0.0/24 via 192.168.1.36
ip route replace 192.168.252.0/24 via 192.168.1.36
ip addr replace 10.250.0.25/32 dev lo
sh $B/dieu-kien-do.sh dat > $B/dk.log 2>&1
echo "\$(date '+%F %T') đặt tuyến và điều kiện máy" >> $B/dk.log
trap 'ip addr del 10.250.0.25/32 dev lo 2>/dev/null; ip route del 10.250.0.0/24 via 192.168.1.36 2>/dev/null; ip route del 192.168.252.0/24 via 192.168.1.36 2>/dev/null; sh $B/dieu-kien-do.sh tra >> $B/dk.log 2>&1; echo "\$(date "+%F %T") ĐÃ TRẢ tuyến và điều kiện máy" >> $B/dk.log; install -o $U -m 644 $B/dk.log $R/lab2-goc.log' EXIT
for k in \$(seq 7200); do [ -e $R/XONG ] && break; sleep 5; done
S2
install -d -o "$U" -m 755 $R; rm -f $R/XONG
systemd-run --unit=r27a-lab2 --collect -p RuntimeMaxSec=11h /bin/bash $B/cho.sh
sleep 2; ip route get 10.250.0.1 | head -1; echo "Đã đặt. Chạy tiếp trên lab: sudo bash ~/csf-testbed/r27a/r27a.sh"
