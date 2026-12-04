#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R22 (chia lại quota DMR và SUBNOT) của bài 3, chạy trên máy lab: sudo bash ~/csf-testbed/r22/sm2.sh
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-r22/chuoi.log   Dừng êm: touch ~/csf-testbed/results-r22/DUNGLAI   Dừng ngay: sudo systemctl stop r22-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/r22-p3; N=$H/csf-testbed/r22
systemctl is-active -q r22-p3 && { echo "đang chạy rồi"; exit 1; }
[ -e "$H/csf-testbed/results-r22/chuoi.log" ] && { echo "đã có results-r22/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
case $(date +%H%M) in 025[0-9]|03[0-3][0-9]|06[1-5][0-9]|07[0-4][0-9]) echo "gần giờ apt, chờ sang giờ khác"; exit 1;; esac
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $B/bin/; cp $H/csf-testbed/deploy/fabric/tc-fabric2.sh $N/dieu-kien-do.sh $B/bin/; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
1727a3fcc9ea97e863d470e1248e6538ea0e0d5eff5feefa0bc487a533c22ee7  goc.sh
8ed3e0e36c5aa32a3cecdcd2e69b3268cab1ee5effe6c3e577b03a7b68b406b5  do.sh
b562b6beda0a3fa98f938b4259288ba62c9403958a19da90c70df68ea5725058  goi.sh
934acd393cec4d851dcb58295884bd4e871749892ad6da3d060112345fdef257  khoiphuc.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
18cc36c48e2c3b12a9a994de27c9f45b843ee93afa31e11550b095fea27377da  tc-fabric2.sh
S
)
(cd $N && sha256sum -c - <<'S'
b562b6beda0a3fa98f938b4259288ba62c9403958a19da90c70df68ea5725058  goi.sh
78503d2edeb44983a046ea6706980dd1a6fe9e9d4d09c2d480d881bcfda12744  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
5aef482001d3c82c9fbe6bb4c4d6d3bf49462a69404c9b9e69cdd8a4c7e9fe8c  loadgen-abc.js
afe66d09eb87d430851ea5a8ed6e4675435016d08736fd730235c75003a723c8  csf-cse-sm2.js
f71c8ea1f8e53922a8de5c247dc945289329c7e7589c443e1b2e642ac54b425a  csf-cse8-sm2.sh
9439b831dddb34b8842a781c6c978e9295fd115d4a6423defb10656837872fe9  ctrl-r22.js
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=r22-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu. Có thể đóng Terminal. Theo dõi: tail -f $H/csf-testbed/results-r22/chuoi.log"
