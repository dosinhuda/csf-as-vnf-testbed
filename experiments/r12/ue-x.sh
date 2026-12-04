#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R12 (bài 3): bản root của deploy/ue-extra.sh, do goc.sh gọi. ue-x.sh up|down N: UE tenant 4 tới N-1 tên ue-x<i>,
# IMSI 0010101000075<i> (7504 tới 7563, có sẵn trong nhóm user-group1 của SD-Core, không sửa lõi).
# Cấu hình chép từ /opt/csf-testbed/ue/t0.yaml, chỉ đổi supi. Không đụng ue-t0 tới ue-t4.
set -u; ACT=$1; N=$2; [[ $ACT =~ ^(up|down)$ && $N =~ ^(16|32|64)$ ]] || { echo "đối số sai"; exit 2; }
IMG=$(docker inspect ue-t0 -f '{{.Config.Image}}') || exit 3
for i in $(seq 4 $((N-1))); do
  C=ue-x$i; F=/opt/csf-testbed/ue/x$i.yaml; IMSI=$(printf '0010101000075%02d' "$i")
  if [ "$ACT" = down ]; then
    docker exec $C sh -c 'for u in $(nr-cli -d); do timeout 5 nr-cli "$u" -e "deregister switch-off"; done' >/dev/null 2>&1 || true
    docker rm -f $C >/dev/null 2>&1 || true; continue
  fi
  [ -f "$F" ] || sed "s/^supi: .*/supi: 'imsi-$IMSI'/" /opt/csf-testbed/ue/t0.yaml > $F
  grep -q "imsi-$IMSI" $F || { echo "LỖI $F sai IMSI"; exit 3; }
  if docker inspect $C >/dev/null 2>&1; then docker restart $C >/dev/null
  else docker run -d --name $C --network uenet --cap-add NET_ADMIN --device /dev/net/tun -v $F:/ue.yaml:ro "$IMG" nr-ue -c /ue.yaml >/dev/null; fi
  sleep 0.5
done
[ "$ACT" = down ] && { echo "đã gỡ ue-x4 tới ue-x$((N-1))"; exit 0; }
thieu=0
for i in $(seq 4 $((N-1))); do
  C=ue-x$i; P=$(docker inspect -f '{{.State.Pid}}' $C); ip=""
  for k in $(seq 1 90); do ip=$(nsenter -t "$P" -n ip -4 -o addr show uesimtun0 2>/dev/null | awk '{print $4}'); [ -n "$ip" ] && break; sleep 1; done
  [ -n "$ip" ] && nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0 2>/dev/null
  echo "$C ${ip:-CHƯA GẮN}"; [ -n "$ip" ] || thieu=$((thieu+1))
done
[ $thieu = 0 ]
