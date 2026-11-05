#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# S8 (vòng 2): bản sao của run-exp2.sh dùng csf-cse8.sh (biến PLACE đặt pod lên node2, vai trò cloud). Kịch bản S8 dùng tải của S3
# (t0, t1 tải 20 ảnh 1 MiB từ giây 10, mọi tenant giữ tải danh định). Trễ WAN do p3-s8.sh đặt bằng netem trên lab2.
# Chạy một lần thí nghiệm giai đoạn 2 (CSE tách CSF). Dùng:
#   MODE=mono|split FABRIC=on|off ./run-exp2.sh <tên> <S1|S2|S3|S4|H2> [thời-lượng, mặc định 60]
# B0 = MODE=mono FABRIC=off, B2 = MODE=split FABRIC=off, P = MODE=split FABRIC=on, B3 = MODE=mono FABRIC=on (vòng 2).
# Bộ điều khiển S4: mặc định bật ở split, tắt ở mono (B0); B3 đặt CTRL=1 để tăng CPU của cse-mono từ 1 lên 1.7 lõi
# (cùng mức tăng 0.7 lõi như DMR từ 0.3 lên 1 ở P). SCALE_TO ghi đè mức đích.
# S1 tải danh định; S2 t0 thêm 16 luồng CIN vòng kín từ giây 10; S3 t0 và t1 tải 20 ảnh 1 MiB từ giây 10;
# S4 CIN của mọi tenant nhân WIN_M (mặc định 25) từ giây 15 đến 45, có bộ điều khiển (CTRL=1) tăng CPU của DMR;
# H2 tải CIN nhân 4 (so sánh mono và split).
# Vòng 2: S6 t0 thêm tải vòng hở trong SLA từ giây 10: S6_OP (DIS mặc định, hoặc CIN), S6_RATE yêu cầu/giây (12), S6_LIM (100),
#   S6_SUBS (số subscription của t0, để mỗi CIN sinh nhiều thông báo);
# S7 gây lỗi ở giây FAULT_AT (mặc định 60): dừng tiến trình của FAULT_CNF (mặc định dmg) ở split, của cse-mono ở mono.
set -euo pipefail
NAME=${1:?tên}; SC=${2:-S1}; DUR=${3:-60}; MODE=${MODE:-split}; FABRIC=${FABRIC:-off}
RATES=${RATES:-CIN=3,RET=1.2,REG=0.5,DIS=0.1}
D=~/csf-testbed; DIR=$D/results2/$NAME; mkdir -p "$DIR"
cd $D/deploy/csf-cse
# CSE mới cho mỗi lần chạy, đúng chế độ; triển khai lại nếu đang ở chế độ khác.
if [ "$MODE" = mono ]; then want=cse-mono; other="regsec subnot dmr dmg misc"; else want="regsec subnot dmr dmg misc"; other=cse-mono; fi
kubectl -n onem2m delete deploy $other --ignore-not-found --wait=true >/dev/null 2>&1 || true
MODE=$MODE PLACE="${PLACE:-}" ./csf-cse8.sh | kubectl apply -f - >/dev/null
kubectl -n onem2m rollout restart deploy $want >/dev/null
kubectl -n onem2m rollout status deploy $want --timeout=300s >/dev/null
for k in $(seq 1 60); do
  c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true)
  [ "$c" = 200 ] && break; sleep 1
done
sudo UL_SCALE=${UL_SCALE:-1} $D/deploy/fabric/tc-fabric2.sh "$FABRIC" > "$DIR/setup.log"
echo "CSE $MODE sẵn sàng (HTTP $c), fabric $FABRIC, $SC" >> "$DIR/setup.log"
kubectl -n onem2m get pods -o wide > "$DIR/pods.txt"
csfurl() { echo "http://$(kubectl -n onem2m get svc "$1-csf" -o jsonpath='{.spec.clusterIP}'):9100"; }
ROLES="regsec subnot dmr dmg misc"; [ "$MODE" = mono ] && ROLES=dmr   # ở mono, dmr-csf trỏ tới pod cse-mono
for r in $ROLES; do curl -s "$(csfurl $r)/reset" >/dev/null || true; done
if [ "$SC" = S4 ] || [ "${CTRL_OBSERVE:-0}" = 1 ]; then
  if [ "$MODE" = mono ]; then CN="cse-mono=$(csfurl dmr)"; else CN=""; for r in regsec subnot dmr misc; do CN="$CN,$r=$(csfurl $r)"; done; CN=${CN#,}; fi
  CTRL_DEF=1; TO_DEF=1; [ "$MODE" = mono ] && CTRL_DEF=0 && TO_DEF=1.7
  OBS=""; [ "${CTRL:-$CTRL_DEF}" = 0 ] && OBS=--observe
  node $D/deploy/controller/s4-controller.js --cnf "$CN" --to "${SCALE_TO:-$TO_DEF}" ${TH:+--th $TH} --dur $((DUR+5)) --out "$DIR/ctrl.jsonl" $OBS &
  CP=$!
fi
LG=$D/deploy/loadgen/onem2m-loadgen.js
pids=()
for i in 0 1 2 3; do
  P=$(sudo docker inspect -f '{{.State.Pid}}' ue-t$i)
  IP=$(sudo nsenter -t "$P" -n ip -4 -o addr show uesimtun0 2>/dev/null | awk '{print $4}' | cut -d/ -f1)
  [ -n "$IP" ] || { echo "LỖI: ue-t$i chưa gắn vào mạng 5G"; exit 1; }
  sudo nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0
  EXTRA=""; R=$RATES
  [ "$SC" = S2 ] && [ $i = 0 ] && EXTRA="--flood 16 --flood-from 10"
  { [ "$SC" = S3 ] || [ "$SC" = S8 ]; } && [ $i -le 1 ] && EXTRA="--update 20:1048576:10"
  [ "$SC" = S4 ] && EXTRA="--window 15:45:${WIN_M:-25}"
  [ "$SC" = H2 ] && R=$(echo "$RATES" | sed 's/CIN=3/CIN=12/')
  [ "$SC" = S6 ] && [ $i = 0 ] && EXTRA="--flood-op ${S6_OP:-DIS} --flood-rate ${S6_RATE:-12} --flood-lim ${S6_LIM:-100} --flood-from 10 ${S6_SUBS:+--subs $S6_SUBS}"
  sudo nsenter -t "$P" -n node "$LG" --host 192.168.250.1 --tenant t$i --bind "$IP" --dur "$DUR" --rates "$R" $EXTRA --out "$DIR/t$i.csv" 2>>"$DIR/setup.log" &
  pids+=($!)
done
if [ "$SC" = S7 ]; then
  FT=${FAULT_CNF:-dmg}; [ "$MODE" = mono ] && FT=dmr   # ở mono, dmr-csf trỏ tới pod cse-mono
  ( sleep "${FAULT_AT:-60}"; echo "{\"t\":$(date +%s%3N),\"cnf\":\"$FT\",\"mode\":\"$MODE\"}" > "$DIR/fault.json"; curl -s -m 2 -X POST "$(csfurl $FT)/fault" >/dev/null || true ) &
fi
for p in "${pids[@]}"; do wait "$p" || true; done
kubectl -n onem2m get pods -o wide > "$DIR/pods-after.txt"
[ -n "${CP:-}" ] && wait "$CP" || true
for r in $ROLES; do echo "{\"role\":\"$r\",\"m\":$(curl -s "$(csfurl $r)/metrics" || echo null)}"; done > "$DIR/metrics.jsonl"
sudo tc -s class show dev core > "$DIR/tc-class.txt" 2>&1 || true
sudo tc -s filter show dev core parent ffff: 2>/dev/null | grep -E "police|Sent|dropped" > "$DIR/tc-police.txt" || true
cat "$DIR/setup.log" | tail -5
node $D/deploy/loadgen/analyze.js --from 15 --to "$DUR" "$DIR"/t*.csv | tee "$DIR/summary.txt"
