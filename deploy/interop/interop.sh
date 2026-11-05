#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Vòng 3 (T8): thử Mca và Mcc với CSE bên thứ ba. Trong namespace p3-interop trên node3 (không đụng namespace onem2m của chuỗi đo):
# CSE của bài (MODE=mono|split, mã csf-cse.js có Mcc) và ACME CSE 2026.5.3 làm MN-CSE (id-mn) đăng ký vào CSE của bài (id-in) qua Mcc.
# Một AE thử (interop-ae.js) gửi tới ACME các yêu cầu có đích ở CSE của bài (/~/id-in/cse-in/...); ACME chuyển tiếp qua Mcc.
# Dùng: MODE=split ./interop.sh ; kết quả ~/csf-testbed/results3/interop/<MODE>.json
set -euo pipefail
MODE=${MODE:-split}; NS=p3-interop; D=~/csf-testbed/deploy; OUT=~/csf-testbed/results3/interop; mkdir -p $OUT
kubectl create ns $NS --dry-run=client -o yaml | kubectl apply -f - >/dev/null
kubectl -n $NS delete deploy --all --wait=true >/dev/null 2>&1 || true
kubectl -n $NS create configmap csf-cse-code --from-file=$D/interop/csf-cse.js -o yaml --dry-run=client | kubectl apply -f - >/dev/null
P=""; for r in regsec subnot dmr dmg misc cse-mono; do P="$P,$r=node3"; done
( cd $D/csf-cse && MODE=$MODE PLACE=${P#,} ./csf-cse8.sh ) | sed -e "s/namespace: onem2m/namespace: $NS/" -e 's/type: NodePort, externalTrafficPolicy: Cluster, //' -e 's/, nodePort: [0-9]*//' \
  -e 's|{ name: JOURNAL|{ name: CSE_POA, value: "http://regsec:8001" }, { name: JOURNAL|' | kubectl apply -f - >/dev/null
for d in $(kubectl -n $NS get deploy -o name); do kubectl -n $NS rollout status $d --timeout=300s >/dev/null; done   # CSE của bài sẵn sàng trước khi ACME nối
kubectl -n $NS create configmap acme-ini --from-literal=acme.ini="[basic.config]
cseType=MN
cseID=id-mn
cseName=cse-mn
adminID=CAdmin
dataDirectory=\${baseDirectory}
networkInterface=0.0.0.0
cseHost=acme
httpPort=8080
logLevel=debug
databaseType=memory
registrarCseHost=regsec
registrarCsePort=8001
registrarCseID=id-in
registrarCseName=cse-in
[cse.registration]
allowedAEOriginators=C*,S*,/*/C*,/*/S*
checkInterval=10
[textui]
startWithTUI=False
[logging]
enableBindingsLogging=True
" -o yaml --dry-run=client | kubectl apply -f - >/dev/null
cat <<Y | kubectl apply -f - >/dev/null
apiVersion: apps/v1
kind: Deployment
metadata: { name: acme, namespace: $NS }
spec:
  replicas: 1
  selector: { matchLabels: { app: acme } }
  template:
    metadata: { labels: { app: acme } }
    spec:
      nodeSelector: { kubernetes.io/hostname: node3 }
      tolerations: [{ key: testbed.role/edge, operator: Exists, effect: NoSchedule }]
      containers:
        - name: acme
          image: docker.io/ankraft/acme-onem2m-cse:latest
          command: ["acmecse", "-dir", "/data"]   # không headless: log ra màn hình, đọc bằng kubectl logs
          tty: true
          imagePullPolicy: IfNotPresent
          volumeMounts: [{ name: ini, mountPath: /data/acme.ini, subPath: acme.ini }]
      volumes: [{ name: ini, configMap: { name: acme-ini } }]
---
apiVersion: v1
kind: Service
metadata: { name: acme, namespace: $NS }
spec: { selector: { app: acme }, ports: [{ port: 8080, targetPort: 8080 }] }
Y
for d in $(kubectl -n $NS get deploy -o name); do kubectl -n $NS rollout status $d --timeout=300s >/dev/null; done
sleep 15
kubectl -n $NS logs deploy/acme --tail=200 | grep -i -E "registrar|registered|csr|error|warn" | tail -8 > $OUT/$MODE-acme.log || true
kubectl -n $NS create configmap interop-ae --from-file=$D/interop/interop-ae.js -o yaml --dry-run=client | kubectl apply -f - >/dev/null
kubectl -n $NS delete pod interop-ae --ignore-not-found >/dev/null
kubectl -n $NS run interop-ae --restart=Never --image=node:20-alpine --overrides='{"spec":{"nodeSelector":{"kubernetes.io/hostname":"node3"},"tolerations":[{"key":"testbed.role/edge","operator":"Exists","effect":"NoSchedule"}],"volumes":[{"name":"c","configMap":{"name":"interop-ae"}}],"containers":[{"name":"interop-ae","image":"node:20-alpine","command":["node","/c/interop-ae.js"],"env":[{"name":"MODE","value":"'$MODE'"}],"volumeMounts":[{"name":"c","mountPath":"/c"}]}]}}' >/dev/null
for i in $(seq 1 120); do s=$(kubectl -n $NS get pod interop-ae -o jsonpath='{.status.phase}'); [ "$s" = Succeeded ] || [ "$s" = Failed ] && break; sleep 2; done
kubectl -n $NS logs interop-ae > $OUT/$MODE.json
for r in regsec dmr subnot; do s=$r; [ $MODE = mono ] && s=dmr; echo "{\"role\":\"$r\",\"m\":$(kubectl -n $NS exec deploy/$( [ $MODE = mono ] && echo cse-mono || echo $r ) -- wget -qO- http://127.0.0.1:9100/metrics 2>/dev/null || echo null)}"; [ $MODE = mono ] && break; done > $OUT/$MODE-metrics.jsonl
cat $OUT/$MODE-acme.log; tail -c 1500 $OUT/$MODE.json
