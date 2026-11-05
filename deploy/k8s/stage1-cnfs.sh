#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# In manifest của năm CNF giai đoạn 1 (Bảng II). Dùng: [CSE_KIND=acme|om2m] ./stage1-cnfs.sh | kubectl apply -f -
# CSE_KIND=om2m: CNF chuyển tới OM2M IN-CSE trên máy chủ (10.250.0.1:8080), đổi /cse-in thành /~/in-cse/in-name, /cse-ri thành /~/in-cse,
# và đặt originator admin:admin (OM2M phân quyền theo tài khoản).
# ACCT=1 (bài báo 2): bật ghi bản ghi tính cước, gửi tới Ledger IPE ở ACCT_URL (mặc định http://10.250.0.1:7400/records),
# và đặt externalTrafficPolicy: Local để pod thấy địa chỉ UE thật (cần để gán tenant).
# tên  cổng  NodePort  DSCP  CPU
set -euo pipefail
if [ "${CSE_KIND:-acme}" = om2m ]; then
  CSE_URL=http://10.250.0.1:8080; PMAP='/cse-in=/~/in-cse/in-name,/cse-ri=/~/in-cse'; ORIG='admin:admin'
else
  CSE_URL=http://acme:8080; PMAP=''; ORIG=''
fi
if [ "${ACCT:-0}" = 1 ]; then
  AURL=${ACCT_URL:-http://10.250.0.1:7400/records}; ETP=Local
else
  AURL=''; ETP=Cluster
fi
while read -r name port np dscp cpu group; do
cat <<EOF
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: $name, namespace: onem2m, labels: { app: $name, csf-group: $group } }
spec:
  replicas: 1
  selector: { matchLabels: { app: $name } }
  template:
    metadata: { labels: { app: $name, csf-group: $group } }
    spec:
      initContainers:
        - name: dscp
          image: alpine:3.19
          securityContext: { capabilities: { add: ["NET_ADMIN"] } }
          command: ["sh", "-c", "apk add --no-cache iptables >/dev/null && iptables -t mangle -A OUTPUT -p tcp --sport $port -j DSCP --set-dscp $dscp"]
      containers:
        - name: forward
          image: node:20-alpine
          command: ["node", "/app/csf-forward.js"]
          env: [{ name: PORT, value: "$port" }, { name: CSE, value: "$CSE_URL" }, { name: GROUP, value: "$group" }, { name: PATH_MAP, value: "$PMAP" }, { name: FORCE_ORIGIN, value: "$ORIG" }, { name: ACCT_URL, value: "$AURL" }]
          ports: [{ containerPort: $port }]
          resources: { limits: { cpu: "$cpu" } }
          volumeMounts: [{ name: app, mountPath: /app }]
      volumes: [{ name: app, configMap: { name: csf-forward-code } }]
---
apiVersion: v1
kind: Service
metadata: { name: $name, namespace: onem2m }
spec: { type: NodePort, externalTrafficPolicy: $ETP, selector: { app: $name }, ports: [{ port: $port, targetPort: $port, nodePort: $np }] }
EOF
done <<'ROWS'
regsec 8001 30081 46 2 REGSEC
subnot 8002 30082 46 2 SUBNOT
dmr 8003 30083 18 3 DMR
dmg 8004 30084 8 500m DMG
misc 8005 30085 26 500m MISC
ROWS
