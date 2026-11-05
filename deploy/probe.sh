#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Thử 4 cổng lớp CSF từ mỗi UE qua giao diện 5G, và in số rule trong UPF. Dùng: ./probe.sh
U="kubectl -n aether-5gc exec upf-0 -c bessd -- bessctl"
for m in pdrLookup appQERLookup sessionQERLookup; do $U show module $m 2>/dev/null | head -1; done
for i in 0 1 2 3; do
  P=$(sudo docker inspect -f '{{.State.Pid}}' ue-t$i); r=""
  for p in 30081 30083 30084 30085; do
    r="$r $p:$(sudo nsenter -t "$P" -n curl -s -m 3 --interface uesimtun0 -o /dev/null -w '%{http_code}' http://192.168.250.1:$p/)"
  done
  echo "ue-t$i$r"
done
