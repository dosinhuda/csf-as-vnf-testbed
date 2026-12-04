#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# S8 (vòng 2): bản sao của csf-cse.sh có thêm PLACE để đặt từng pod lên một node, ví dụ PLACE="dmg=node2,misc=node2"
# hoặc PLACE="cse-mono=node2". Pod đặt trên node2 được cho phép taint testbed.role/edge.
# In manifest của CSE tách CSF (giai đoạn 2). Dùng: MODE=mono|split ./csf-cse8.sh | kubectl apply -f -
# Tạo trước: kubectl create configmap csf-cse-code -n onem2m --from-file=csf-cse.js
# Cổng Mca và NodePort giữ như giai đoạn 1 (30081 đến 30085), nên luật fabric theo cổng không đổi.
# mono: một pod nghe cả năm cổng, CPU tổng CPU_MONO. split: năm CNF, mỗi CNF một giới hạn CPU riêng
# và một Service nội bộ <tên>-csf (cổng 9100) cho giao diện CSF.
# Vòng 2: NOTIFY_FAIR, NOTIFY_INFLIGHT, NOTIFY_RATE, NOTIFY_QMAX (giới hạn thông báo theo tenant, xem csf-cse.js) truyền vào mọi pod.
# Vòng 3: MODE=pool (REGSEC, DMRSUB giữ DMR và SUBNOT với CPU_DMRSUB, mặc định 600m, DMG, MISC); CSF_TRANSPORT, CSF_BATCH
# (giao diện CSF qua TCP, gom sự kiện) truyền vào mọi pod; Service <tên>-csf mở thêm cổng 9101 cho đường TCP.
# R28 (bài 3, bảo mật): thêm ACCESS_TTL, POLICY_DROP (chỉ REGSEC), CSF_TLS; khi CSF_TLS=1 mỗi pod gắn Secret csf-tls-<tên> vào /tls.
set -euo pipefail
MODE=${MODE:-split}
CPU_MONO=${CPU_MONO:-1}
declare -A CPU=( [regsec]=${CPU_REGSEC:-200m} [subnot]=${CPU_SUBNOT:-300m} [dmr]=${CPU_DMR:-300m} [dmg]=${CPU_DMG:-100m} [misc]=${CPU_MISC:-100m} )
ROWS="regsec 8001 30081
subnot 8002 30082
dmr 8003 30083
dmg 8004 30084
misc 8005 30085"
node_of() { local p; for p in ${PLACE:+${PLACE//,/ }}; do [ "${p%%=*}" = "$1" ] && echo "${p#*=}"; done; }
peers() { for r in regsec subnot dmr dmg misc; do echo -n "{ name: ${r^^}_URL, value: \"http://$r-csf:9100\" }, "; done; }
dep() { # tên, vai trò, cổng, cpu
cat <<Y
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: $1, namespace: onem2m, labels: { app: $1, stage: "2" } }
spec:
  replicas: 1
  strategy: { type: Recreate }
  selector: { matchLabels: { app: $1 } }
  template:
    metadata: { labels: { app: $1, stage: "2" } }
    spec:
$(n=$(node_of $1); [ -n "$n" ] && printf '      nodeSelector: { kubernetes.io/hostname: %s }\n      tolerations: [{ key: testbed.role/edge, operator: Exists, effect: NoSchedule }]\n' "$n")
      containers:
        - name: cse
          image: node:20-alpine
          command: ["node", "/app/csf-cse.js"]
          env: [{ name: ROLE, value: "$2" }, { name: PORTS, value: "$3" }, $(peers){ name: JOURNAL, value: /data/journal.jsonl }, { name: NOTIFY_FAIR, value: "${NOTIFY_FAIR:-0}" }, { name: NOTIFY_INFLIGHT, value: "${NOTIFY_INFLIGHT:-16}" }, { name: NOTIFY_RATE, value: "${NOTIFY_RATE:-0}" }, { name: NOTIFY_QMAX, value: "${NOTIFY_QMAX:-1000}" }, { name: CSF_TRANSPORT, value: "${CSF_TRANSPORT:-http}" }, { name: CSF_BATCH, value: "${CSF_BATCH:-0}" }, { name: ACCESS_TTL, value: "${ACCESS_TTL:-30}" }, { name: POLICY_DROP, value: "$([ "$2" = regsec ] && echo "${POLICY_DROP:-0}" || echo 0)" }, { name: CSF_TLS, value: "${CSF_TLS:-0}" }, { name: TLS_DIR, value: /tls }]
          resources: { requests: { cpu: "$4" }, limits: { cpu: "$4" } }
          resizePolicy: [{ resourceName: cpu, restartPolicy: NotRequired }]
          readinessProbe: { tcpSocket: { port: 9100 }, periodSeconds: 1 }
          volumeMounts: [{ name: app, mountPath: /app }, { name: data, mountPath: /data }$([ "${CSF_TLS:-0}" = 1 ] && echo ', { name: tls, mountPath: /tls, readOnly: true }')]
      volumes: [{ name: app, configMap: { name: ${CM:-csf-cse-code-sm2} } }, { name: data, emptyDir: {} }$([ "${CSF_TLS:-0}" = 1 ] && echo ", { name: tls, secret: { secretName: csf-tls-$1 } }")]
Y
}
if [ "$MODE" = mono ]; then dep cse-mono mono 8001,8002,8003,8004,8005 "$CPU_MONO"; fi
if [ "$MODE" = pool ]; then dep dmrsub dmrsub 8002,8003 "${CPU_DMRSUB:-600m}"; fi
while read -r name port np; do
  sel=$name; [ "$MODE" = mono ] && sel=cse-mono
  [ "$MODE" = pool ] && case $name in subnot|dmr) sel=dmrsub;; esac
  [ "$MODE" = split ] && dep "$name" "$name" "$port" "${CPU[$name]}"
  [ "$MODE" = pool ] && case $name in regsec|dmg|misc) dep "$name" "$name" "$port" "${CPU[$name]}";; esac
cat <<Y
---
apiVersion: v1
kind: Service
metadata: { name: $name, namespace: onem2m }
spec: { type: NodePort, externalTrafficPolicy: Cluster, selector: { app: $sel }, ports: [{ port: $port, targetPort: $port, nodePort: $np }] }
---
apiVersion: v1
kind: Service
metadata: { name: $name-csf, namespace: onem2m }
spec: { selector: { app: $sel }, ports: [{ name: http, port: 9100, targetPort: 9100 }, { name: tcp, port: 9101, targetPort: 9101 }] }
Y
done <<< "$ROWS"
