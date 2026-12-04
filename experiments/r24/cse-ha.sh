#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R24: monolith dự phòng nóng. In manifest: hai Deployment cse-a (PRIMARY=1) và cse-b cùng nhãn app=cse-mono, mỗi pod có PEER là
# Service nội bộ của pod kia (cse-a-int, cse-b-int), readinessProbe trên cổng Mca 8003 để pod dự phòng không nhận tải; các Service
# Mca và CSF giữ như csf-cse8-sm2.sh MODE=mono. Dùng: CM=<configmap> bash cse-ha.sh | kubectl apply -f -
set -euo pipefail
MODE=mono PLACE= bash "$(dirname "$0")/csf-cse8-sm2.sh" | python3 -c '
import sys,re
t=sys.stdin.read(); docs=t.split("\n---\n")
dep=[d for d in docs if "kind: Deployment" in d]; rest=[d for d in docs if "kind: Deployment" not in d and d.strip()]
assert len(dep)==1; d=dep[0]
out=[]
for x,peer,prim in (("a","b","1"),("b","a","0")):
  y=d.replace("name: cse-mono","name: cse-"+x).replace("labels: { app: cse-mono, stage: \"2\" }","labels: { app: cse-mono, inst: "+x+", stage: \"2\" }")
  y=y.replace("matchLabels: { app: cse-mono }","matchLabels: { app: cse-mono, inst: "+x+" }")
  y=y.replace("env: [","env: [{ name: PEER, value: \"http://cse-"+peer+"-int:9100\" }, { name: PRIMARY, value: \""+prim+"\" }, ",1)
  y=y.replace("readinessProbe: { tcpSocket: { port: 9100 }","readinessProbe: { tcpSocket: { port: 8003 }")
  assert y.count("inst: "+x)==3 and "PEER" in y and "port: 8003" in y, x
  out.append(y)
  out.append("apiVersion: v1\nkind: Service\nmetadata: { name: cse-"+x+"-int, namespace: onem2m }\nspec: { publishNotReadyAddresses: true, selector: { app: cse-mono, inst: "+x+" }, ports: [{ name: http, port: 9100, targetPort: 9100 }] }")
print("\n---\n".join([o.strip("\n") for o in out]+[r.strip("\n") for r in rest]))
'
