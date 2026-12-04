#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R24 (monolith dự phòng nóng) của bài 3, chạy trên máy lab: sudo bash ~/csf-testbed/r24/sm2.sh
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-r24/chuoi.log   Dừng êm: touch ~/csf-testbed/results-r24/DUNGLAI   Dừng ngay: sudo systemctl stop r24-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/r24-p3; N=$H/csf-testbed/r24
systemctl is-active -q r24-p3 && { echo "đang chạy rồi"; exit 1; }
[ -e "$H/csf-testbed/results-r24/chuoi.log" ] && { echo "đã có results-r24/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
case $(date +%H%M) in 025[0-9]|03[0-3][0-9]|06[1-5][0-9]|07[0-4][0-9]) echo "gần giờ apt, chờ sang giờ khác"; exit 1;; esac
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $B/bin/; cp $H/csf-testbed/deploy/fabric/tc-fabric2.sh $N/dieu-kien-do.sh $B/bin/; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
1a1ca714262f4619cfb6f9e802c6b5a5d57c82c049be403211b275343ba0d873  goc.sh
145e5aea95b665e9003e67ef7daa45c4211c132d6a66beaddadb9cd0b47a162b  do.sh
a3350d2aaab11602bbd52c3beabaca3de3bf2bbf8ded0931e397d7f34ed2aefb  goi.sh
6ffb16f4b7464bb8e9e2886cdf8f8830a65cc4449fe78e9281199a4777bbfa2a  khoiphuc.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
18cc36c48e2c3b12a9a994de27c9f45b843ee93afa31e11550b095fea27377da  tc-fabric2.sh
S
)
(cd $N && sha256sum -c - <<'S'
a3350d2aaab11602bbd52c3beabaca3de3bf2bbf8ded0931e397d7f34ed2aefb  goi.sh
cfb4839a998087659e88beba1a2bf219fbecf1fabcf7092760edb0e096635e12  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
5aef482001d3c82c9fbe6bb4c4d6d3bf49462a69404c9b9e69cdd8a4c7e9fe8c  loadgen-abc.js
37b3851546c4f94e41a6bb153fa318f0c5c994fa210a3f3500bc9d35c14f80cf  csf-cse-r24.js
f71c8ea1f8e53922a8de5c247dc945289329c7e7589c443e1b2e642ac54b425a  csf-cse8-sm2.sh
caa04962869adc63ea4648cba71095d7281504b011ac679f58a657cff0c898d5  cse-ha.sh
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=r24-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu. Có thể đóng Terminal. Theo dõi: tail -f $H/csf-testbed/results-r24/chuoi.log"
