#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Một lần chạy của bài báo 1 (co giãn trước theo gợi ý tầng dịch vụ) trên CSE tách CSF.
# Dùng: CFG=B0|B1|B2|B3|P SC=S1|S2|S3|S4a|S4b ./p1/run-p1.sh <tên>
#   B0 mono 1 lõi; B1 split dự phòng tĩnh; B2 split, bộ điều khiển phản ứng của bài báo 3; B3 split, dự báo Holt + bảo vệ;
#   P split, dự báo Holt + gợi ý ape + bảo vệ. PU1, PU03: như P và co giãn cả bessd của UPF (thấp 1 hoặc 0.3 lõi, cao 2 lõi).
#   PM: như P nhưng đọc dsi sai (chia cho tổng số giây cửa sổ trong 10 phút).
#   S1 tải dồn theo chu kỳ 10 s (gấp 15 trong 2 s quanh mỗi bội số của 10 s); S2 đợt CIN gấp 10 với 3 subscription mỗi tenant;
#   S3 đợt CIN gấp 25 từ giây 15 đến 45 (S4 của bài báo 3); S4a như S3 nhưng t3 không khai báo; S4b như S3 nhưng lịch khai muộn 5 s.
# Năng lượng: RAPL package mỗi giây, 10 s nền trước khi tải, suốt lần chạy.
set -euo pipefail
NAME=${1:?tên}; CFG=${CFG:?}; SC=${SC:?}; DUR=60
D=~/csf-testbed; DIR=$D/results-p1/$NAME; mkdir -p "$DIR"; cd $D/deploy/csf-cse
MODE=split; [ "$CFG" = B0 ] && MODE=mono
if [ "$MODE" = mono ]; then want=cse-mono; other="regsec subnot dmr dmg misc"; else want="regsec subnot dmr dmg misc"; other=cse-mono; fi
kubectl -n onem2m delete deploy $other --ignore-not-found --wait=true >/dev/null 2>&1 || true
CPU_MONO=1 MODE=$MODE ./csf-cse.sh | kubectl apply -f - >/dev/null
kubectl -n onem2m rollout restart deploy $want >/dev/null
kubectl -n onem2m rollout status deploy $want --timeout=300s >/dev/null
for k in $(seq 1 60); do
  c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' || true)
  [ "$c" = 200 ] && break; sleep 1
done
sudo $D/deploy/fabric/tc-fabric2.sh clear > "$DIR/setup.log"
echo "CSE $MODE (HTTP $c), $CFG, $SC" >> "$DIR/setup.log"
csfurl() { echo "http://$(kubectl -n onem2m get svc "$1-csf" -o jsonpath='{.spec.clusterIP}'):9100"; }
CN=""; for r in regsec subnot dmr misc; do CN="$CN,$r=$(csfurl $r)"; done; CN=${CN#,}
[ "$MODE" = mono ] && CN="dmr=$(csfurl dmr)"
# năng lượng nền 10 s
R=/sys/class/powercap/intel-rapl:0/energy_uj
( for i in $(seq 1 $((DUR+30))); do echo "$(date +%s%3N),$(sudo cat $R)"; sleep 1; done ) > "$DIR/rapl.csv" &
RP=$!
sleep 10
T0=$(( $(date +%s%3N) + 6000 )); echo "$T0" > "$DIR/t0_ms"
case $CFG in
  B1) node $D/deploy/controller/p1-controller.js --mode static --static "regsec=0.2,subnot=1,dmr=1,misc=0.3" --cnf "$CN" --dur $((DUR+12)) --out "$DIR/ctrl.jsonl" & CP=$! ;;
  B2) node $D/deploy/controller/s4-controller.js --cnf "$CN" --to 1 --dur $((DUR+12)) --out "$DIR/ctrl.jsonl" & CP=$! ;;
  B3) node $D/deploy/controller/p1-controller.js --mode history --cnf "$CN" --dur $((DUR+12)) --out "$DIR/ctrl.jsonl" & CP=$! ;;
  P|PU1|PU03|PM) XA=; case $CFG in PU1) XA="--upf 1:2";; PU03) XA="--upf 0.3:2";; PM) XA="--misread";; esac
      sleep 4; node $D/deploy/controller/p1-controller.js --mode hint --mca http://192.168.250.1:30083 --cnf "$CN" $XA --dur $((DUR+8)) --out "$DIR/ctrl.jsonl" & CP=$! ;;
  *) CP= ;;
esac
LG=$D/deploy/loadgen/onem2m-loadgen.js; pids=()
for i in 0 1 2 3; do
  P=$(sudo docker inspect -f '{{.State.Pid}}' ue-t$i)
  IP=$(sudo nsenter -t "$P" -n ip -4 -o addr show uesimtun0 2>/dev/null | awk '{print $4}' | cut -d/ -f1)
  [ -n "$IP" ] || { echo "LỖI: ue-t$i chưa gắn vào mạng 5G"; exit 1; }
  sudo nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0
  X="--t0 $T0"
  case $SC in
    S1) X="$X --burst 10:2:15 --announce" ;;
    S2) X="$X --window 15:45:10 --subs 3 --announce" ;;
    S3) X="$X --window 15:45:25 --announce" ;;
    S4a) X="$X --window 15:45:25"; [ $i -lt 3 ] && X="$X --announce" ;;
    S4b) X="$X --window 15:45:25 --announce --hint-shift 5" ;;
  esac
  sudo nsenter -t "$P" -n node "$LG" --host 192.168.250.1 --tenant t$i --bind "$IP" --dur "$DUR" --rates CIN=3,RET=1.2,REG=0.5,DIS=0.1 $X --out "$DIR/t$i.csv" 2>>"$DIR/setup.log" &
  pids+=($!)
done
for p in "${pids[@]}"; do wait "$p" || true; done
[ -n "${CP:-}" ] && wait "$CP" || true
kill $RP 2>/dev/null || true
# trả UPF về cấu hình gốc (yêu cầu 1, giới hạn 4)
kubectl -n aether-5gc patch pod upf-0 --subresource resize --patch '{"spec":{"containers":[{"name":"bessd","resources":{"requests":{"cpu":"1"},"limits":{"cpu":"4"}}}]}}' >/dev/null 2>&1 || true
for r in regsec subnot dmr dmg misc; do echo "{\"role\":\"$r\",\"m\":$(curl -s "$(csfurl $r)/metrics" || echo null)}"; done > "$DIR/metrics.jsonl"
kubectl -n onem2m get pods -o custom-columns=N:.metadata.name,CPU:.status.containerStatuses[0].resources.limits.cpu > "$DIR/pods-end.txt" 2>&1 || true
node $D/deploy/loadgen/analyze.js --from 15 --to "$DUR" "$DIR"/t*.csv > "$DIR/summary.txt" 2>&1 || true
tail -3 "$DIR/setup.log"
