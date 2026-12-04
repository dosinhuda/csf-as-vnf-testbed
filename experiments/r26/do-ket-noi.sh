#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Kiểm nguyên nhân thao tác chậm khoảng 1 s khi một CNF hỏng (R26). Quyền thường. Dựng CSE tách, đo thời gian kết nối tới
# Service regsec-csf (ClusterIP) và tới IP pod mỗi 20 ms, ghi EndpointSlice, gây lỗi REGSEC, rồi khôi phục dịch vụ. Số đo không dùng cho bảng.
export LC_ALL=C R26_R=$HOME/csf-testbed/results-r26-ketnoi; . $HOME/csf-testbed/r26/goi.sh; mkdir -p $R/saoluu; exec >$R/log.txt 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/cse-mono.json ] || { echo DUNG; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HET' EXIT
$K delete deploy cse-mono --wait=true; CM=csf-cse-code-r26 MODE=split PLACE= bash $A/csf-cse8-sm2.sh | $K apply -f -
for d in regsec subnot dmr dmg misc; do $K rollout status deploy $d --timeout=300s; done; sleep 5
CIP=$($K get svc regsec-csf -o jsonpath='{.spec.clusterIP}'); PIP=$($K get pod -l app=regsec -o jsonpath='{.items[0].status.podIP}')
echo "clusterIP $CIP podIP $PIP"; kubectl get svc -n kube-system -o name | head -3; ps -eo args | grep -m1 -o 'kube-proxy.*proxy-mode[= ][a-z]*' || true
$K get endpointslices -l kubernetes.io/service-name=regsec-csf -w -o json | python3 -u -c "
import sys,json,time
b=''
for l in sys.stdin:
  b+=l
  try: o=json.loads(b)
  except Exception: continue
  b=''; print('EP',int(time.time()*1000),[(e.get('addresses'),e.get('conditions')) for e in o.get('endpoints') or []],flush=True)" &
W=$!; sleep 2
thu1(){ for k in $(seq 400); do echo "$1 $(date +%s%3N) $(curl -s -o /dev/null --connect-timeout 3 -m 4 -w '%{time_connect} %{time_total} %{http_code}' http://$2:9100/metrics)"; sleep 0.02; done; }
thu1 svc $CIP > $R/svc.txt & A1=$!; thu1 pod $PIP > $R/pod.txt & A2=$!
sleep 1; echo "FAULT $(date +%s%3N)"; curl -s -m 2 -X POST http://$CIP:9100/fault
wait $A1 $A2; kill $W
