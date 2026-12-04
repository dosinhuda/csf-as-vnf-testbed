#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R21 (rung pha, mất gói, đến bật tắt) của bài 3, chạy trên máy lab: sudo bash ~/csf-testbed/r21/r21.sh A   (hoặc B)
# A: S1 ở edge, B3, P, Q với Poisson, bật tắt, bật tắt và trễ vô tuyến (45 lượt, khoảng 3,5 giờ).
# B: S8, Qe, Qh, Ph, B3c với WAN W0, W1, W2 (50 lượt, khoảng 4,5 giờ). Mỗi lần chạy một phần.
# C: chẩn đoán tải ảnh chậm ở W0 (2026-12-03): Qh với W0, W1, W0J (chỉ rung pha), W0L (chỉ mất gói), 2 vòng, 8 lượt, khoảng 50 phút;
#    ghi số đếm TCP của pod DMG và số đếm policer. Không thuộc bảng R21.
# D: tìm chặng mất gói (2026-12-03): Qe, Qh với W0, Qh với W0J, 2 vòng, 6 lượt, khoảng 35 phút; thêm số gói qua từng chặng
#    (core, access, gNB, UE) trước và sau tải. Không thuộc bảng R21.
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-r21a/chuoi.log   Dừng êm: touch ~/csf-testbed/results-r21a/DUNGLAI   Dừng ngay: sudo systemctl stop r21-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
PH=${1:-}; [[ $PH =~ ^[ABCD]$ ]] || { echo "dùng: sudo bash r21.sh A|B|C|D"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/r21-p3; N=$H/csf-testbed/r21; RR=$H/csf-testbed/results-r21${PH,,}
systemctl is-active -q r21-p3 && { echo "đang chạy rồi"; exit 1; }
for u in r22-p3 r24-p3 r26-p3 sm2-p3; do systemctl is-active -q $u && { echo "loạt $u đang chạy"; exit 1; }; done
[ -e "$RR/chuoi.log" ] && { echo "đã có $RR/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
case $(date +%H%M) in 025[0-9]|03[0-3][0-9]|06[1-5][0-9]|07[0-4][0-9]) echo "gần giờ apt, chờ sang giờ khác"; exit 1;; esac
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $B/bin/; cp $H/csf-testbed/deploy/fabric/tc-fabric2.sh $N/dieu-kien-do.sh $B/bin/; echo $PH > $B/bin/phan; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
98cb3484d278d4273049fe92750c028c7613af7f717d2f648749d6ed2116d8ef  goc.sh
914b8664fa7c9818e82b183606905dfec2037ad0814451b03fdce700f2b0a985  do.sh
4a574aed83813fd1549655cc9130aca6f5d5bc5a0fc918f44ed2d9bad4f5cd88  goi.sh
2ae5b3a6cd7f79d89ed879577da26fd9d9cb34f89c3d85cf5eee9b7de0cd7423  khoiphuc.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
18cc36c48e2c3b12a9a994de27c9f45b843ee93afa31e11550b095fea27377da  tc-fabric2.sh
S
)
(cd $N && sha256sum -c - <<'S'
4a574aed83813fd1549655cc9130aca6f5d5bc5a0fc918f44ed2d9bad4f5cd88  goi.sh
97e6e66b7290aa95751478becda6954e435d7a81dd1a2d48ea1cced6c996786c  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
decffa0e8d7fe39c397f392afaacd31d60a6c21e890fda0a037ed247950b021c  loadgen-abc.js
afe66d09eb87d430851ea5a8ed6e4675435016d08736fd730235c75003a723c8  csf-cse-sm2.js
f71c8ea1f8e53922a8de5c247dc945289329c7e7589c443e1b2e642ac54b425a  csf-cse8-sm2.sh
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=r21-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu phần $PH. Có thể đóng Terminal. Theo dõi: tail -f $RR/chuoi.log"
