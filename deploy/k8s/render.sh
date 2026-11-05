#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Sinh manifest cho năm CNF từ mẫu csf-cnfs.yaml và cho Ingress. Dùng: CSE_IMAGE=<ảnh CSE> ./render.sh > out.yaml
set -euo pipefail
cd "$(dirname "$0")"
IMG="${CSE_IMAGE:?đặt CSE_IMAGE, ví dụ ảnh ACME CSE đã đóng gói}"
# tên  cổng  lớp  DSCP  CPU (tổng 8 lõi như mô phỏng; regsec và subnot là 2 lõi chia cho các tenant)
ROWS="regsec 8001 0 46 2
subnot 8002 0 46 2
dmr 8003 2 18 3
dmg 8004 3 8 500m
misc 8005 1 26 500m"
awk '/^---/{n++} n<=1' csf-cnfs.yaml
echo "---"
TPL=$(awk '/^---/{n++} n>=2' csf-cnfs.yaml | sed '1d')
while read -r name port cls dscp cpu; do
  echo "$TPL" | sed -e "s/__NAME__/$name/g" -e "s/__PORT__/$port/g" -e "s/__CLASS__/$cls/g" -e "s/__DSCP__/$dscp/g" \
    -e "s/__CPU__/$cpu/g" -e "s#__CSE_IMAGE__#$IMG#g"
  echo "---"
done <<< "$ROWS"
cat <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata: { name: csf-ingress, namespace: onem2m }
spec:
  replicas: 1
  selector: { matchLabels: { app: csf-ingress } }
  template:
    metadata: { labels: { app: csf-ingress } }
    spec:
      containers:
        - name: ingress
          image: node:20-alpine
          command: ["node", "/app/csf-ingress.js"]
          envFrom: [{ configMapRef: { name: csf-map } }]
          ports: [{ containerPort: 8080 }]
          volumeMounts: [{ name: app, mountPath: /app }]
      volumes: [{ name: app, configMap: { name: csf-ingress-code } }]
---
apiVersion: v1
kind: Service
metadata: { name: csf-ingress, namespace: onem2m }
spec: { type: NodePort, selector: { app: csf-ingress }, ports: [{ port: 8080, targetPort: 8080, nodePort: 30080 }] }
EOF
