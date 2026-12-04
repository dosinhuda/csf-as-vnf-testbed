#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R13 (bài 3, CHO-R13): in manifest của ACME CSE làm CSE nguyên khối đối chứng, sau đúng năm NodePort của CSE trong bài.
# Năm Service regsec, subnot, dmr, dmg, misc giữ cổng và NodePort (30081 đến 30085) nên luật fabric theo cổng không đổi;
# chỉ đổi selector sang app=acme-r13 và targetPort sang 8080 (cổng HTTP duy nhất của ACME).
# Ảnh ghim theo digest của thẻ latest trên Docker Hub (cập nhật 2026-10-12); phiên bản đọc từ nhật ký khởi động mỗi lượt.
# CPU 1 lõi như cse-mono (CPU_MONO). Dữ liệu trong bộ nhớ, ghi nhật ký mức error. Không đụng deploy acme cũ (replicas 0).
# Dùng: bash acme-r13.sh | kubectl apply -f -   (cần configmap acme-r13-ini, xem do.sh)
set -euo pipefail
CPU=${CPU_ACME:-1}
IMG=docker.io/ankraft/acme-onem2m-cse@sha256:7efba43c9afcc757f714ad76f7e5947d186e8868ff56465f8879e7e9707dcba4
cat <<Y
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: acme-r13, namespace: onem2m, labels: { app: acme-r13 } }
spec:
  replicas: 1
  strategy: { type: Recreate }
  selector: { matchLabels: { app: acme-r13 } }
  template:
    metadata: { labels: { app: acme-r13 } }
    spec:
      nodeSelector: { kubernetes.io/hostname: node1 }
      containers:
        - name: acme
          image: $IMG
          imagePullPolicy: IfNotPresent
          command: ["acmecse", "-dir", "/data", "--headless"]
          resources: { requests: { cpu: "$CPU" }, limits: { cpu: "$CPU" } }
          readinessProbe: { tcpSocket: { port: 8080 }, periodSeconds: 1 }
          volumeMounts: [{ name: ini, mountPath: /data/acme.ini, subPath: acme.ini }]
      volumes: [{ name: ini, configMap: { name: acme-r13-ini } }]
Y
while read -r name port np; do cat <<Y
---
apiVersion: v1
kind: Service
metadata: { name: $name, namespace: onem2m }
spec: { type: NodePort, externalTrafficPolicy: Cluster, selector: { app: acme-r13 }, ports: [{ port: $port, targetPort: 8080, nodePort: $np }] }
Y
done <<'R'
regsec 8001 30081
subnot 8002 30082
dmr 8003 30083
dmg 8004 30084
misc 8005 30085
R
