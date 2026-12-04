#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Vòng 3 của bài báo 3: một lần chạy testbed. Dựa trên run-exp8.sh, thêm:
#   MODE=pool (REGSEC, DMRSUB, DMG, MISC; csf-cse8.sh), CSF_TRANSPORT=tcp, CSF_BATCH=1, CPU_* (quota), PLACE (node của pod);
#   DMG_MODE=police|police-ack|shape (tc-fabric2.sh); TENANTS (số UE ue-t0.., mặc định 4);
#   LOADX nhân mọi tốc độ của tải danh định (hiệu chỉnh và dự báo: S1 với LOADX=2, 4, 8);
#   SM: tải danh định, ở giây MIG_AT (60) chuyển deployment MIG_CNF (dmr) sang node MIG_TO (node2). Pod mới tải journal của
#   pod cũ (STATE_FROM) rồi mới sẵn sàng; RollingUpdate maxSurge 1, maxUnavailable 0. Mốc thời gian ghi ở mig.json.
# Dùng: MODE=... FABRIC=on|off ./run-exp3.sh <tên> <S1|S2|S3|S4|S6|S7|S8|SM> [thời-lượng]; kết quả ~/csf-testbed/results3/<tên>.
set -euo pipefail
NAME=${1:?tên}; SC=${2:-S1}; DUR=${3:-60}; MODE=${MODE:-split}; FABRIC=${FABRIC:-off}; TENANTS=${TENANTS:-4}; LOADX=${LOADX:-1}
RATES=${RATES:-CIN=3,RET=1.2,REG=0.5,DIS=0.1}
[ "$LOADX" != 1 ] && RATES=$(echo "$RATES" | tr ',' '\n' | LC_ALL=C awk -F= -v k="$LOADX" '{printf "%s%s=%g", (NR>1?",":""), $1, $2*k}')
D=~/csf-testbed; DIR=$D/results-r27/$NAME; mkdir -p $D/results-r27; mkdir "$DIR"
cd $D/deploy/csf-cse
case $MODE in
  mono) want=cse-mono; other="regsec subnot dmr dmg misc dmrsub"; ROLES=dmr;;
  pool) want="regsec dmrsub dmg misc"; other="cse-mono subnot dmr"; ROLES="regsec dmrsub dmg misc";;
  *) want="regsec subnot dmr dmg misc"; other="cse-mono dmrsub"; ROLES="regsec subnot dmr dmg misc";;
esac
kubectl -n onem2m delete deploy $other --ignore-not-found --wait=true >/dev/null 2>&1 || true
MODE=$MODE PLACE="${PLACE:-}" $D/r27/csf-cse8-r27.sh | kubectl apply -f - >/dev/null
for d in $want; do kubectl -n onem2m rollout restart deploy $d >/dev/null; done
for d in $want; do kubectl -n onem2m rollout status deploy $d --timeout=300s >/dev/null; done
for k in $(seq 1 60); do
  c=$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3' -H 'Accept: application/json' || true)
  [ "$c" = 200 ] && break; sleep 1
done
sudo UL_SCALE=30 DMG_MODE=${DMG_MODE:-police} TENANTS=$TENANTS $D/deploy/fabric/tc-fabric2.sh "$FABRIC" > "$DIR/setup.log"
echo "CSE $MODE sẵn sàng (HTTP $c), fabric $FABRIC, $SC, tenant $TENANTS, LOADX $LOADX, RATES $RATES, tcp ${CSF_TRANSPORT:-http}, batch ${CSF_BATCH:-0}" >> "$DIR/setup.log"
kubectl -n onem2m get pods -o wide > "$DIR/pods.txt"
csfurl() { local s=$1; [ "$s" = dmrsub ] && s=dmr; echo "http://$(kubectl -n onem2m get svc "$s-csf" -o jsonpath='{.spec.clusterIP}'):9100"; }
$D/r27/dk.sh > "$DIR/dieukien-truoc.txt"
LGW=$D/deploy/loadgen/onem2m-loadgen.js
if [ "${WARM:-1}" = 1 ]; then  # ấm máy: 60 s, LOADX 4, tenant w0..w3 riêng, policer nới 30 lần; như nhau ở mọi cấu hình
  for i in 0 1 2 3; do P=$(sudo docker inspect -f '{{.State.Pid}}' ue-t$i); IP=$(sudo nsenter -t "$P" -n ip -4 -o addr show uesimtun0 | awk '{print $4}' | cut -d/ -f1)
   sudo nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0
   sudo nsenter -t "$P" -n node "$LGW" --host 192.168.250.1 --tenant w$i --bind "$IP" --dur 60 --rates CIN=12,RET=4.8,REG=2,DIS=0.4 --out "$DIR/am-w$i.csv" 2>>"$DIR/setup.log" & done; wait
  sleep 5
fi
sudo UL_SCALE=${UL_SCALE:-1} DMG_MODE=${DMG_MODE:-police} TENANTS=$TENANTS $D/deploy/fabric/tc-fabric2.sh "$FABRIC" >> "$DIR/setup.log"
for r in $ROLES; do curl -s "$(csfurl $r)/reset" >/dev/null || true; done
$D/r27/dk.sh mau "$DUR" > "$DIR/dieukien-trong.txt" & DKP=$!
if [ "$SC" = S4 ] || [ "${CTRL_OBSERVE:-0}" = 1 ]; then
  case $MODE in
    mono) CN="cse-mono=$(csfurl dmr)"; CTRL_DEF=0; TO_DEF=1.7;;
    pool) CN="regsec=$(csfurl regsec),dmrsub=$(csfurl dmrsub),misc=$(csfurl misc)"; CTRL_DEF=1; TO_DEF=1,dmrsub=1.3;;
    *) CN=""; for r in regsec subnot dmr misc; do CN="$CN,$r=$(csfurl $r)"; done; CN=${CN#,}; CTRL_DEF=1; TO_DEF=1;;
  esac
  OBS=""; [ "${CTRL:-$CTRL_DEF}" = 0 ] && OBS=--observe
  node $D/deploy/controller/s4-controller.js --cnf "$CN" --to "${SCALE_TO:-$TO_DEF}" ${TH:+--th $TH} --dur $((DUR+5)) --out "$DIR/ctrl.jsonl" $OBS &
  CP=$!
fi
LG=$D/deploy/loadgen/onem2m-loadgen.js
pids=()
for i in $(seq 0 $((TENANTS-1))); do
  U=ue-t$i; [ "$i" -ge 4 ] && U=ue-x$i   # tenant 4 trở đi: ue-x<i> (ue-extra.sh)
  P=$(sudo docker inspect -f '{{.State.Pid}}' $U)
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
  FT=${FAULT_CNF:-dmg}; [ "$MODE" = mono ] && FT=dmr
  ( sleep "${FAULT_AT:-60}"; echo "{\"t\":$(date +%s%3N),\"cnf\":\"$FT\",\"mode\":\"$MODE\"}" > "$DIR/fault.json"; curl -s -m 2 -X POST "$(csfurl $FT)/fault" >/dev/null || true ) &
fi
if [ "$SC" = SM ]; then
  MC=${MIG_CNF:-dmr}; [ "$MODE" = mono ] && MC=cse-mono; [ "$MODE" = pool ] && [ "$MC" = dmr ] && MC=dmrsub
  ( sleep "${MIG_AT:-60}"
    OLD=$(kubectl -n onem2m get pod -l app=$MC -o jsonpath='{.items[0].metadata.name} {.items[0].status.podIP} {.items[0].spec.nodeName}')
    set -- $OLD; t0=$(date +%s%3N)
    kubectl -n onem2m patch deploy $MC --type=json -p "[{\"op\":\"replace\",\"path\":\"/spec/strategy\",\"value\":{\"type\":\"RollingUpdate\",\"rollingUpdate\":{\"maxSurge\":1,\"maxUnavailable\":0}}},{\"op\":\"add\",\"path\":\"/spec/template/spec/nodeSelector\",\"value\":{\"kubernetes.io/hostname\":\"${MIG_TO:-node2}\"}},{\"op\":\"add\",\"path\":\"/spec/template/spec/tolerations\",\"value\":[{\"key\":\"testbed.role/edge\",\"operator\":\"Exists\",\"effect\":\"NoSchedule\"}]},{\"op\":\"add\",\"path\":\"/spec/template/spec/containers/0/env/-\",\"value\":{\"name\":\"STATE_FROM\",\"value\":\"http://$2:9100\"}}]" >/dev/null
    kubectl -n onem2m rollout status deploy $MC --timeout=120s >/dev/null; t1=$(date +%s%3N)
    while kubectl -n onem2m get pod "$1" >/dev/null 2>&1; do sleep 0.2; done; t2=$(date +%s%3N)
    NEW=$(kubectl -n onem2m get pod -l app=$MC -o jsonpath='{.items[0].metadata.name} {.items[0].spec.nodeName}')
    echo "{\"cnf\":\"$MC\",\"mode\":\"$MODE\",\"old\":\"$1\",\"from\":\"$3\",\"new\":\"${NEW% *}\",\"to\":\"${NEW#* }\",\"t0\":$t0,\"ready_ms\":$((t1-t0)),\"old_gone_ms\":$((t2-t0))}" > "$DIR/mig.json" ) &
  MP=$!
fi
for p in "${pids[@]}"; do wait "$p" || true; done
wait $DKP || true; $D/r27/dk.sh > "$DIR/dieukien-sau.txt"; kubectl -n onem2m get pods -o wide > "$DIR/pods-after.txt"
[ -n "${CP:-}" ] && wait "$CP" || true
[ -n "${MP:-}" ] && wait "$MP" || true
for r in $ROLES; do echo "{\"role\":\"$r\",\"m\":$(curl -s "$(csfurl $r)/metrics" || echo null)}"; done > "$DIR/metrics.jsonl"
sudo tc -s class show dev core > "$DIR/tc-class.txt" 2>&1 || true
sudo tc -s filter show dev core parent ffff: 2>/dev/null | grep -E "police|Sent|dropped" > "$DIR/tc-police.txt" || true
# SM: deployment đã chuyển giữ nodeSelector và STATE_FROM do patch thêm, kubectl apply lần sau không gỡ; xoá để lần sau dựng mới.
[ "$SC" = SM ] && kubectl -n onem2m delete deploy "$MC" --wait=true >/dev/null 2>&1 || true
tail -5 "$DIR/setup.log"
node $D/deploy/loadgen/analyze.js --from 15 --to "$DUR" "$DIR"/t*.csv | tee "$DIR/summary.txt"
