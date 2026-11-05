#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Hiệu chỉnh: đo split rồi mono, mỗi chế độ với C=1 (không tải) và C=4. Kết quả trong results2/calib/.
set -euo pipefail
cd ~/csf-testbed/deploy/csf-cse; R=${CALIB_OUT:-~/csf-testbed/results2/calib}; mkdir -p $R   # vòng 2: CALIB_OUT đổi thư mục kết quả
sudo ../fabric/tc-fabric2.sh clear >/dev/null
for MODE in split mono; do
  if [ $MODE = mono ]; then want=cse-mono; other="regsec subnot dmr dmg misc"; else want="regsec subnot dmr dmg misc"; other=cse-mono; fi
  for C in 1 4; do
    kubectl -n onem2m delete deploy $other --ignore-not-found --wait=true >/dev/null 2>&1 || true
    MODE=$MODE ./csf-cse.sh | kubectl apply -f - >/dev/null
    kubectl -n onem2m rollout restart deploy $want >/dev/null; kubectl -n onem2m rollout status deploy $want --timeout=300s >/dev/null; sleep 3
    U=""; for r in regsec subnot dmr dmg misc; do U="$U,$r=http://$(kubectl -n onem2m get svc $r-csf -o jsonpath="{.spec.clusterIP}"):9100"; done
    [ $MODE = mono ] && U=",mono=http://$(kubectl -n onem2m get svc dmr-csf -o jsonpath="{.spec.clusterIP}"):9100"
    node ../calib/calib.js --csf ${U#,} --c $C --t 10 --out $R/$MODE-c$C.json 2>&1 | cut -c1-300
  done
done
echo CALIB DONE
