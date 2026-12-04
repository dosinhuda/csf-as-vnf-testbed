#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Loạt R13 của bài 3 (ACME làm CSE nguyên khối đối chứng), chạy trên máy lab: sudo bash ~/csf-testbed/r13/r13.sh
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-r13/chuoi.log   Dừng êm: touch ~/csf-testbed/results-r13/DUNGLAI   Dừng ngay: sudo systemctl stop r13-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/r13-p3; N=$H/csf-testbed/r13
systemctl is-active -q r13-p3 && { echo "đang chạy rồi"; exit 1; }
[ -e "$H/csf-testbed/results-r13/chuoi.log" ] && { echo "đã có results-r13/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $B/bin/; cp $H/csf-testbed/deploy/fabric/tc-fabric2.sh $N/dieu-kien-do.sh $B/bin/; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
4086aacac12c80569b4794f8862e4a80d6c0401f923d8bfb6a3ca2a6eed4a899  goc.sh
8e92f9a319bd3c10dc5fcfc48001946f450b398b7bcde81563818c6a4d89ac8f  do.sh
45066db1053a402e3bf9bc685332c4de23d25288fd4c5c84f64831ffff9e74d5  goi.sh
af62449ffaabb8de7291e9309df46c6ac1bd0a38538c1d8c3df05ee6ba21da6b  khoiphuc.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
18cc36c48e2c3b12a9a994de27c9f45b843ee93afa31e11550b095fea27377da  tc-fabric2.sh
S
)
(cd $N && sha256sum -c - <<'S'
45066db1053a402e3bf9bc685332c4de23d25288fd4c5c84f64831ffff9e74d5  goi.sh
98c5bd8c1df23675046aaf145f0f3b184e9de11498af2f84a1d394dcf52c0f8e  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
5aef482001d3c82c9fbe6bb4c4d6d3bf49462a69404c9b9e69cdd8a4c7e9fe8c  loadgen-abc.js
06290132a62cb48dd91821ef904371c8fb4072cf890a14821dac1fb2ed368945  csf-cse-p3.js
27ed3143eb7fde1ba422c25f2e21f9d9532c7e3599a555791434fd2b13214786  csf-cse8-r27.sh
29b03c7cd234d0ae3631b856b6d85b02b27b5f0954f665267dc17072bb807587  acme-r13.sh
558779a853b37a9dbb2ed41712e5c2635079c60216f17251c71b2c3502167a6b  acme-r13.ini
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=r13-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu. Có thể đóng Terminal. Theo dõi: tail -f $H/csf-testbed/results-r13/chuoi.log"
