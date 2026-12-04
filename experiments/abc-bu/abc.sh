#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Đo lại A, B, C của bài 3, chạy trên máy lab: sudo bash ~/csf-testbed/abc-bu/abc.sh
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-abc-bu/chuoi.log   Dừng êm: touch ~/csf-testbed/results-abc-bu/DUNGLAI   Dừng ngay: sudo systemctl stop abc-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/abc-p3; N=$H/csf-testbed/abc-bu
systemctl is-active -q abc-p3 && { echo "đang chạy rồi"; exit 1; }
[ -e "$H/csf-testbed/results-abc-bu/chuoi.log" ] && { echo "đã có results-abc-bu/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
case $(date +%H%M) in 025[0-9]|03[0-3][0-9]|06[1-5][0-9]|07[0-4][0-9]) echo "gần giờ apt, chờ sang giờ khác"; exit 1;; esac
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $B/bin/; cp $H/csf-testbed/deploy/fabric/tc-fabric2.sh $N/dieu-kien-do.sh $B/bin/; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
e5e1cf164f53168ff7ca04cca6a34c79530d41d425718827fd38bccce4974c02  goc.sh
8e07dfc5f71ceb0950f25dfce927ee0b2508170d1c66e950efbd25704a2d0dcd  do.sh
262de5096513a37786e3db5511bf412c81864b2887fce61581dc66135ad4da6e  goi.sh
a7f2349bc80c84ed5647b4615af2448cd4214cf5fa913259fb206952a2acf1f2  khoiphuc.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
18cc36c48e2c3b12a9a994de27c9f45b843ee93afa31e11550b095fea27377da  tc-fabric2.sh
S
)
(cd $N && sha256sum -c - <<'S'
262de5096513a37786e3db5511bf412c81864b2887fce61581dc66135ad4da6e  goi.sh
3952286eade9e9d25653bb1215c31f761bd8753d5757743bab8728c45f00820d  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
5aef482001d3c82c9fbe6bb4c4d6d3bf49462a69404c9b9e69cdd8a4c7e9fe8c  loadgen-abc.js
06290132a62cb48dd91821ef904371c8fb4072cf890a14821dac1fb2ed368945  csf-cse-p3.js
27ed3143eb7fde1ba422c25f2e21f9d9532c7e3599a555791434fd2b13214786  csf-cse8-r27.sh
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=abc-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu. Có thể đóng Terminal. Theo dõi: tail -f $H/csf-testbed/results-abc-bu/chuoi.log"
