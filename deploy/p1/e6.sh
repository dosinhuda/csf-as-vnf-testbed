#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Bài báo 1 vòng 2, E6: thời gian và CPU của bộ trích khai báo với N AE (tạo từ pod trên node3), CSE split ở trạng thái rảnh.
# Với mỗi N: tạo N AE, chạy p1v2-controller.js chế độ history có --hints-only trong 60 s (đọc khai báo mỗi 10 s), đo
# thời gian mỗi lần đọc (sự kiện hints, trường ms) và CPU của REGSEC, DMR, SUBNOT, MISC trong 60 s; rồi xoá các AE.
# Dùng: ./p1/e6.sh "50 200 500" [CONC]; kết quả ~/csf-testbed/results-p1v2/E6/
set -euo pipefail
D=~/csf-testbed; OUT=$D/results-p1v2/E6; mkdir -p $OUT; CONC=${2:-8}
kubectl -n onem2m create configmap p1-aegen --from-file=$D/deploy/p1/aegen.js --dry-run=client -o yaml | kubectl apply -f - >/dev/null
CFG=B3 SC=S3 DUR=10 $D/deploy/p1/run-p1v2.sh _e6-base >/dev/null 2>&1 || true   # dựng CSE split sạch
svc() { echo "http://$(kubectl -n onem2m get svc $1 -o jsonpath='{.spec.clusterIP}'):$2"; }
csf() { echo "http://$(kubectl -n onem2m get svc $1-csf -o jsonpath='{.spec.clusterIP}'):9100"; }
REG=$(svc regsec 8001); DMR=$(svc dmr 8003); SUB=$(svc subnot 8002)
CN=""; for r in regsec subnot dmr misc; do CN="$CN,$r=$(csf $r)"; done; CN=${CN#,}
gen() {   # act N
  kubectl -n onem2m delete pod p1-aegen --ignore-not-found --wait=true >/dev/null 2>&1
  kubectl -n onem2m run p1-aegen --image=node:20-alpine --restart=Never --overrides="{\"spec\":{\"nodeSelector\":{\"kubernetes.io/hostname\":\"node3\"},\"tolerations\":[{\"key\":\"testbed.role/edge\",\"operator\":\"Exists\",\"effect\":\"NoSchedule\"}],\"volumes\":[{\"name\":\"g\",\"configMap\":{\"name\":\"p1-aegen\"}}],\"containers\":[{\"name\":\"g\",\"image\":\"node:20-alpine\",\"command\":[\"node\",\"/g/aegen.js\",\"$1\",\"$2\",\"$REG\",\"$DMR\",\"$SUB\"],\"volumeMounts\":[{\"name\":\"g\",\"mountPath\":\"/g\"}]}]}}" >/dev/null
  kubectl -n onem2m wait --for=jsonpath='{.status.phase}'=Succeeded pod/p1-aegen --timeout=900s >/dev/null || true
  kubectl -n onem2m logs p1-aegen
}
for N in $1; do
  gen create $N > $OUT/create-$N.json
  for r in regsec subnot dmr misc; do echo "{\"role\":\"$r\",\"m\":$(curl -s "$(csf $r)/metrics")}"; done > $OUT/before-$N.jsonl
  node $D/deploy/controller/p1v2-controller.js --mode history --hints-only --conc $CONC --mca http://192.168.250.1:30083 --cnf "$CN" --dur 60 --out $OUT/ctrl-$N-c$CONC.jsonl
  for r in regsec subnot dmr misc; do echo "{\"role\":\"$r\",\"m\":$(curl -s "$(csf $r)/metrics")}"; done > $OUT/after-$N.jsonl
  gen delete $N > $OUT/delete-$N.json
  echo "N=$N $(cat $OUT/create-$N.json) $(grep '"ev":"hints"' $OUT/ctrl-$N-c$CONC.jsonl | sed 's/.*"aes":\([0-9]*\),"ms":\([0-9]*\).*/aes=\1 ms=\2/' | tr '\n' ' ')"
done
kubectl -n onem2m delete pod p1-aegen --ignore-not-found >/dev/null 2>&1
