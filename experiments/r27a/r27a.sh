#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Loạt R27A của bài 3 (gNB, UE và bộ tải trên lab2), chạy trên máy lab SAU lab2.sh trên lab2: sudo bash ~/csf-testbed/r27a/r27a.sh
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-r27a/chuoi.log   Dừng êm: touch ~/csf-testbed/results-r27a/DUNGLAI   Dừng ngay: sudo systemctl stop r27a-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/r27a-p3; N=$H/csf-testbed/r27a
[ -s "$H/.ssh/r27a" ] || { echo "thiếu khoá ~/.ssh/r27a"; exit 1; }
systemctl is-active -q r27a-p3 && { echo "đang chạy rồi"; exit 1; }
[ -e "$H/csf-testbed/results-r27a/chuoi.log" ] && { echo "đã có results-r27a/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $B/bin/; cp $N/tc-fabric-r27a.sh $N/dieu-kien-do.sh $B/bin/; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
f03fea0ec946ae011a2a1424716a2a06bd50fbfeb5bcb805d8a5e32e8c337ddb  goc.sh
c4159b74d51b50fc7ea94b2d7fea2758ea2b836349f542a6df929d022c0ec769  do.sh
51ca689bc5084e05c337e5967bfbb1ecae5d76f0fd29c67a65cbfcb1f7f6604b  goi.sh
af62449ffaabb8de7291e9309df46c6ac1bd0a38538c1d8c3df05ee6ba21da6b  khoiphuc.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
c6d71ad49769dede6cabf8dc0fc100ea1d9b6514401bbbfdcaa49ea491863d02  tc-fabric-r27a.sh
S
)
(cd $N && sha256sum -c - <<'S'
51ca689bc5084e05c337e5967bfbb1ecae5d76f0fd29c67a65cbfcb1f7f6604b  goi.sh
c4d51a3f19e876afb05063248ba2124ee8695f5ef99f73473a48704a855637e9  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
5aef482001d3c82c9fbe6bb4c4d6d3bf49462a69404c9b9e69cdd8a4c7e9fe8c  loadgen-abc.js
06290132a62cb48dd91821ef904371c8fb4072cf890a14821dac1fb2ed368945  csf-cse-p3.js
27ed3143eb7fde1ba422c25f2e21f9d9532c7e3599a555791434fd2b13214786  csf-cse8-r27.sh
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=r27a-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu. Có thể đóng Terminal. Theo dõi: tail -f $H/csf-testbed/results-r27a/chuoi.log"
