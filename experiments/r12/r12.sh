#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Loạt R12 của bài 3 (S1 với 4, 16, 32, 64 tenant; dựng thêm UE ue-x4 tới ue-x63), chạy trên máy lab: sudo bash ~/csf-testbed/r12/r12.sh
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-r12/chuoi.log   Dừng êm: touch ~/csf-testbed/results-r12/DUNGLAI   Dừng ngay: sudo systemctl stop r12-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/r12-p3; N=$H/csf-testbed/r12
systemctl is-active -q r12-p3 && { echo "đang chạy rồi"; exit 1; }; systemctl is-active -q r13-p3 && { echo "R13 còn chạy, đợi xong"; exit 1; }
[ -e "$H/csf-testbed/results-r12/chuoi.log" ] && { echo "đã có results-r12/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $N/ue-x.sh $B/bin/; cp $H/csf-testbed/deploy/fabric/tc-fabric2.sh $N/dieu-kien-do.sh $B/bin/; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
7d237cc72a011e1c3379322172fa52dccd8257433014b7f52d6add92a3113c43  goc.sh
95f03eba40c3d94dc84608b2658bda518a3d13fdde96aadd34c45959577f8c6a  do.sh
e17327b50587437236923872f26b157a63e7afcd80f087707dbbde789848d610  goi.sh
405708803154a087a9364cb7d3591a23170bf9b1c7e35dd33dc45253a076ab87  khoiphuc.sh
49981859169728b51d508c5c31c23df239de2bce0e8e6d079be35354ab50b6cf  ue-x.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
18cc36c48e2c3b12a9a994de27c9f45b843ee93afa31e11550b095fea27377da  tc-fabric2.sh
S
)
(cd $N && sha256sum -c - <<'S'
e17327b50587437236923872f26b157a63e7afcd80f087707dbbde789848d610  goi.sh
94913cf442a7e4502111756092bde4b2471bb8b487e8c065b3c8f104770eb358  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
5aef482001d3c82c9fbe6bb4c4d6d3bf49462a69404c9b9e69cdd8a4c7e9fe8c  loadgen-abc.js
06290132a62cb48dd91821ef904371c8fb4072cf890a14821dac1fb2ed368945  csf-cse-p3.js
27ed3143eb7fde1ba422c25f2e21f9d9532c7e3599a555791434fd2b13214786  csf-cse8-r27.sh
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=r12-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu. Có thể đóng Terminal. Theo dõi: tail -f $H/csf-testbed/results-r12/chuoi.log"
