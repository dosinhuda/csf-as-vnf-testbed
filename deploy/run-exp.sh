#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy một lần thí nghiệm trên testbed thật. Dùng: ./run-exp.sh <tên-lần-chạy> <S1|S2> [thời-lượng-giây] [tốc-độ, mặc định CIN=3,RET=1.2,REG=0.5,DIS=0.1]
# Mỗi tenant chạy bộ sinh tải trong không gian mạng của UE riêng (container ue-t0 đến ue-t3).
# S2: tenant t0 thêm 16 luồng tạo CIN vòng kín từ giây thứ 10.
set -euo pipefail
NAME=${1:?tên}; SC=${2:-S1}; DUR=${3:-60}; RATES=${4:-CIN=3,RET=1.2,REG=0.5,DIS=0.1}
DIR=~/csf-testbed/results/$NAME; mkdir -p "$DIR"
# Mỗi lần chạy bắt đầu với CSE mới, xoá trạng thái của lần trước (AE, CIN, hàng đợi tồn sau khi dồn tải).
# CSE_KIND=acme (mặc định): khởi động lại pod ACME. CSE_KIND=om2m: dừng OM2M, xoá cơ sở dữ liệu H2, khởi động lại.
CSE_KIND=${CSE_KIND:-acme}
if [ "$CSE_KIND" = om2m ]; then
  sudo systemctl stop om2m-in-cse
  rm -rf /opt/om2m/1.5.0/in-cse/database
  sudo systemctl start om2m-in-cse
  kubectl -n onem2m rollout restart deploy regsec subnot dmr dmg misc >/dev/null
  kubectl -n onem2m rollout status deploy regsec subnot dmr dmg misc --timeout=300s >/dev/null
  ORIGIN_HDR='X-M2M-Origin: admin:admin'; CSEARG='--cse om2m'
else
  kubectl -n onem2m rollout restart deploy acme regsec subnot dmr dmg misc >/dev/null
  kubectl -n onem2m rollout status deploy acme regsec subnot dmr dmg misc --timeout=300s >/dev/null
  ORIGIN_HDR='X-M2M-Origin: CAdmin'; CSEARG=''
fi
for k in $(seq 1 60); do
  c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H "$ORIGIN_HDR" -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json')
  [ "$c" = 200 ] && break; sleep 2
done
echo "CSE $CSE_KIND sẵn sàng (HTTP $c)" > "$DIR/setup.log"
LG=~/csf-testbed/deploy/loadgen/onem2m-loadgen.js
pids=()
for i in 0 1 2 3; do
  P=$(sudo docker inspect -f '{{.State.Pid}}' ue-t$i)
  IP=$(sudo nsenter -t "$P" -n ip -4 -o addr show uesimtun0 2>/dev/null | awk '{print $4}' | cut -d/ -f1)
  # Không có giao diện 5G thì dừng: nếu chạy tiếp, lưu lượng sẽ đi vòng qua cầu Docker và bỏ qua UPF.
  [ -n "$IP" ] || { echo "LỖI: ue-t$i chưa gắn vào mạng 5G (không có uesimtun0), dừng."; exit 1; }
  sudo nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0
  EXTRA=""; [ "$SC" = S2 ] && [ $i = 0 ] && EXTRA="--flood 16 --flood-from 10"
  sudo nsenter -t "$P" -n node "$LG" --host 192.168.250.1 --tenant t$i --bind "$IP" --dur "$DUR" --rates "$RATES" $CSEARG $EXTRA --out "$DIR/t$i.csv" 2>>"$DIR/setup.log" &
  pids+=($!)
done
for p in "${pids[@]}"; do wait "$p" || true; done
cat "$DIR/setup.log"
node ~/csf-testbed/deploy/loadgen/analyze.js --from 10 --to "$DUR" "$DIR"/t*.csv | tee "$DIR/summary.txt"
