# SPDX-License-Identifier: AGPL-3.0-or-later
# Nguồn chung phía người dùng thường. g <lệnh> <đối số>: gửi một yêu cầu cho tiến trình root, đợi kết quả, in đầu ra, trả mã thoát.
B=${ABC_B:-/run/r27a-p3}; D=$HOME/csf-testbed; A=$D/r27a; R=${ABC_R:-$D/results-r27a}; export KUBECONFIG=${KUBECONFIG:-$HOME/.kube/config} PATH=$PATH:/usr/local/bin
gui(){ ID=$(date +%s%N)$RANDOM; printf '%s %s\n' "$ID" "$*" > $B/vao; }
doi(){ local i=$1 n=${2:-1200} k=0; while [ ! -e $B/ra/$i.rc ]; do k=$((k+1)); [ $k -gt $((n*5)) ] && { echo "quá hạn $n s"; return 99; }; sleep 0.2; done; cat $B/ra/$i.txt; return $(cat $B/ra/$i.rc); }
g(){ gui "$@"; doi $ID 120; }
K="kubectl -n onem2m"
# lab2: gNB, UE và bộ tải của nhóm L2. Khoá hạn chế chỉ chạy dieu-phoi.sh, lệnh đầu là động từ.
L2(){ ssh -i $HOME/.ssh/r27a -o BatchMode=yes -o ConnectTimeout=10 user2@192.168.1.25 "$@"; }
csfurl(){ echo "http://$($K get svc "$1-csf" -o jsonpath='{.spec.clusterIP}'):9100"; }
