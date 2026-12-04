#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R28 (bảo mật) của bài 3, chạy trên máy lab: sudo bash ~/csf-testbed/r28/r28.sh
# Phần 1: S1 với bản gộp Q đóng khung: N (đối chứng), F (t3 đẩy dữ liệu vào cổng REGSEC), T (TLS hai chiều), K (đệm Access 5 s); 5 vòng, 20 lượt.
# Phần 2: cửa sổ sau thu hồi (Policy giao hoặc mất, đệm 30 s hoặc 5 s), mỗi điều kiện 20 lần. Tổng khoảng 2,5 giờ.
# Hỏi mật khẩu một lần (sudo của Terminal), rồi chạy thành dịch vụ tạm của systemd, sống qua việc đóng Terminal.
# Xem: tail -f ~/csf-testbed/results-r28/chuoi.log   Dừng êm: touch ~/csf-testbed/results-r28/DUNGLAI   Dừng ngay: sudo systemctl stop r28-p3
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "cần sudo"; exit 1; }; [ "$(hostname)" = peterdoLAB ] || { echo "chỉ chạy trên lab"; exit 1; }
U=${SUDO_UID:?}; G=${SUDO_GID:?}; H=$(getent passwd "$U" | cut -d: -f6); [ "$U" != 0 ]; B=/run/r28-p3; N=$H/csf-testbed/r28; RR=$H/csf-testbed/results-r28
systemctl is-active -q r28-p3 && { echo "đang chạy rồi"; exit 1; }
for u in r21-p3 r22-p3 r24-p3 r26-p3 sm2-p3; do systemctl is-active -q $u && { echo "loạt $u đang chạy"; exit 1; }; done
[ -e "$RR/chuoi.log" ] && { echo "đã có $RR/chuoi.log; chuyển đi trước khi chạy lại"; exit 1; }
case $(date +%H%M) in 025[0-9]|03[0-3][0-9]|06[1-5][0-9]|07[0-4][0-9]) echo "gần giờ apt, chờ sang giờ khác"; exit 1;; esac
rm -rf $B; install -d -m 755 $B $B/bin; install -d -m 755 $B/ra
cp $N/goc.sh $N/do.sh $N/goi.sh $N/khoiphuc.sh $B/bin/; cp $H/csf-testbed/deploy/fabric/tc-fabric2.sh $N/dieu-kien-do.sh $B/bin/; echo A > $B/bin/phan; chmod 644 $B/bin/*
# So với mã băm ghi sẵn ở đây trên BẢN SAO root sở hữu: tệp bị đổi sau khi soát thì không chạy.
(cd $B/bin && sha256sum -c - <<'S'
92db05e185989c9002ad7db170cd99482d314c3ca7cbc18665dcc2a3bea4175b  goc.sh
1b7516ad9c87970d964bd0eee23c66ab6d125f8df5316e64d0f252eff3c8ac8d  do.sh
995ab0637429ac979a539b8a7c8c50b3be1d132e2ee500b3c65c3c60f1e4c4cd  goi.sh
3edb0a781c96a85355b08d66a0386728f3eee5f13dbc996bec0f7938a627a476  khoiphuc.sh
5ad5f50d4d4ceedc9a707d929d9a3f65969d0f69c356a2d0d8733249626acd09  dieu-kien-do.sh
18cc36c48e2c3b12a9a994de27c9f45b843ee93afa31e11550b095fea27377da  tc-fabric2.sh
S
)
(cd $N && sha256sum -c - <<'S'
995ab0637429ac979a539b8a7c8c50b3be1d132e2ee500b3c65c3c60f1e4c4cd  goi.sh
0843938509c51effc32413ade3756c2a2d2c3b1617a08417a8fde84f8518fe6f  mot-luot.sh
f8e2f0f9c7e50f923632b38aac0d4af6abba444bad625e4230138f6bde976069  dk.sh
decffa0e8d7fe39c397f392afaacd31d60a6c21e890fda0a037ed247950b021c  loadgen-abc.js
177e560e02d0aff920c2387c16663718b5a432054a96c987a330ebe51b5a497c  lu.js
c539b359f1f65a8453a271b582079bd567edf32bdb4c5d52004a73057bc3f2ff  thu-hoi.js
dc1d26b33faf3ed9d51ddba6e97d3168ea8fd40fec85b337883393d403174155  mk-tls.sh
21fea806f9abe0c84c625feb70b1087c499493b22332c02350498ff98decc5a9  csf-cse-r28.js
7ab4317a33818c831bde52e1fcc5d1e6333242c3bc3f60dc04395e9d49c2611d  csf-cse8-r28.sh
S
)
mkfifo -m 600 $B/vao; chown "$U:$G" $B/vao
systemd-run --unit=r28-p3 --collect -p KillMode=mixed -p TimeoutStopSec=900 -p RuntimeMaxSec=24h -p "ExecStopPost=/bin/bash $B/bin/goc.sh $U $G $H chitra" /bin/bash $B/bin/goc.sh "$U" "$G" "$H"
echo "Đã bắt đầu R28. Có thể đóng Terminal. Theo dõi: tail -f $RR/chuoi.log"
