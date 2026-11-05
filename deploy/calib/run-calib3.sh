#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Vòng 3 (M5): đo lại thời gian CPU mỗi thao tác cho Bảng IX. Mỗi chế độ (split, mono, và MODES khác nếu có): C=1, làm nóng WARM giây
# mỗi thao tác, REPS lần đo xoay vòng thứ tự, mỗi lần T giây. Kết quả: results3/calib/<chế độ>-c1.json.
set -euo pipefail
cd ~/csf-testbed/deploy/csf-cse; R=${CALIB_OUT:-~/csf-testbed/results3/calib}; mkdir -p $R
WARM=${WARM:-5}; REPS=${REPS:-5}; T=${T:-10}; MODES=${MODES:-"split mono"}
sudo ../fabric/tc-fabric2.sh clear >/dev/null
# Chế độ có hậu tố +tcp: giao diện CSF qua TCP và gom sự kiện (CSF_TRANSPORT=tcp, CSF_BATCH=1). Manifest từ csf-cse8.sh.
for M in $MODES; do
  MODE=${M%+tcp}; TCPX=""; [ "$M" != "$MODE" ] && TCPX="CSF_TRANSPORT=tcp CSF_BATCH=1"
  case $MODE in
    mono) want=cse-mono; other="regsec subnot dmr dmg misc dmrsub";;
    pool) want="regsec dmrsub dmg misc"; other="cse-mono subnot dmr";;
    *) want="regsec subnot dmr dmg misc"; other="cse-mono dmrsub";;
  esac
  kubectl -n onem2m delete deploy $other --ignore-not-found --wait=true >/dev/null 2>&1 || true
  env MODE=$MODE $TCPX ./csf-cse8.sh | kubectl apply -f - >/dev/null
  for d in $want; do kubectl -n onem2m rollout restart deploy $d >/dev/null; done
  for d in $want; do kubectl -n onem2m rollout status deploy $d --timeout=300s >/dev/null; done; sleep 3
  U=""; for r in regsec subnot dmr dmg misc; do U="$U,$r=http://$(kubectl -n onem2m get svc $r-csf -o jsonpath="{.spec.clusterIP}"):9100"; done
  [ $MODE = mono ] && U=",mono=http://$(kubectl -n onem2m get svc dmr-csf -o jsonpath="{.spec.clusterIP}"):9100"
  [ $MODE = pool ] && U=",regsec=http://$(kubectl -n onem2m get svc regsec-csf -o jsonpath="{.spec.clusterIP}"):9100,dmrsub=http://$(kubectl -n onem2m get svc dmr-csf -o jsonpath="{.spec.clusterIP}"):9100,dmg=http://$(kubectl -n onem2m get svc dmg-csf -o jsonpath="{.spec.clusterIP}"):9100,misc=http://$(kubectl -n onem2m get svc misc-csf -o jsonpath="{.spec.clusterIP}"):9100"
  node ../calib/calib.js --csf ${U#,} --c 1 --t $T --warm $WARM --reps $REPS --out $R/${M/+/-}-c1.json 2>&1 | tail -3 | cut -c1-200
done
echo CALIB3 DONE
