#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R27A (bài 3): bộ điều phối trên lab2, người dùng thường (nhóm docker), không sudo.
# Chạy qua khoá hạn chế của lab: authorized_keys có from="192.168.1.36",command=".../dieu-phoi.sh",restrict.
# Lệnh nằm trong SSH_ORIGINAL_COMMAND (hoặc đối số khi gọi tay), động từ đầu dòng, đối số kiểm bằng biểu thức chính quy.
#   chuan-bi           dừng lõi OAI (qfi-*), dựng gNB (mạng host, 192.168.1.25) và bốn UE ue27-t0..3, in IP UE
#   ip                 in bốn IP UE, cách nhau dấu phẩy
#   lg <lượt> <i> <tệp> <tham số bộ tải...>   chạy bộ tải trong không gian mạng của ue27-t<i>, in tên container
#   cho <container> <giây>                    đợi bộ tải xong, in mã thoát
#   keo <lượt>         gửi kết quả của lượt (tar) ra stdout
#   dk                 điều kiện máy lab2 (chỉ đọc)
#   tra                gỡ UE, gNB, mạng; bật lại lõi OAI; ghi XONG cho lab2.sh trả tuyến và điều kiện máy
set -u
D=$HOME/csf-testbed; A=$D/r27a; R=$D/results-r27a; mkdir -p $R/lg
IMG=aetherproject/ueransim:rel-1.0.0; NODE=node:20-bookworm-slim; NET=uenet27; LIP=10.253.0.1
read -r -a W <<< "${SSH_ORIGINAL_COMMAND:-$*}"; v=${W[0]:-}
[[ "${SSH_ORIGINAL_COMMAND:-$*}" =~ ^[A-Za-z0-9_.,=:\ -]*$ ]] || { echo "ký tự lạ"; exit 2; }
ueip(){ docker exec ue27-t$1 ip -4 -o addr show uesimtun0 2>/dev/null | awk '{print $4}' | cut -d/ -f1; }
case "$v" in
chuan-bi)
  ip route get 10.250.0.1 | grep -q 'via 192.168.1.36' && ip route get 192.168.252.3 | grep -q 'via 192.168.1.36' || { echo "LỖI chưa có tuyến tới lab (lab2.sh)"; exit 3; }
  docker image inspect $IMG >/dev/null 2>&1 || { echo "LỖI thiếu ảnh $IMG"; exit 3; }
  [ -s $R/qfi-dung.txt ] || docker ps --format '{{.Names}}' | grep '^qfi-' > $R/qfi-dung.txt || true
  [ -s $R/qfi-dung.txt ] && docker stop $(cat $R/qfi-dung.txt) >/dev/null
  docker network inspect $NET >/dev/null 2>&1 || docker network create --subnet 10.253.0.0/24 $NET >/dev/null
  docker rm -f gnb27 >/dev/null 2>&1; docker run -d --name gnb27 --network host -v $A/gnb27.yaml:/gnb.yaml:ro $IMG nr-gnb -c /gnb.yaml >/dev/null
  sleep 3; docker logs gnb27 2>&1 | grep -q 'NG Setup procedure is successful' || { sleep 5; docker logs gnb27 2>&1 | grep -q 'NG Setup procedure is successful'; } || { echo "LỖI gNB chưa NG Setup"; docker logs gnb27 2>&1 | tail -5; exit 3; }
  for i in 0 1 2 3; do F=$A/ue27-t$i.yaml
    sed -e "s/^supi: .*/supi: 'imsi-$(printf '0010101000075%02d' $((64+i)))'/" -e "s/^  - 10.250.0.1$/  - $LIP/" $A/ue-mau.yaml > $F
    docker rm -f ue27-t$i >/dev/null 2>&1; docker run -d --name ue27-t$i --network $NET --cap-add NET_ADMIN --device /dev/net/tun -v $F:/ue.yaml:ro $IMG nr-ue -c /ue.yaml >/dev/null; done
  for i in 0 1 2 3; do ip=; for k in $(seq 90); do ip=$(ueip $i); [ -n "$ip" ] && break; sleep 1; done
    [ -n "$ip" ] || { echo "LỖI ue27-t$i chưa gắn"; exit 3; }; docker exec ue27-t$i ip route replace 192.168.250.0/24 dev uesimtun0 || exit 3; done
  echo "$(ueip 0),$(ueip 1),$(ueip 2),$(ueip 3)";;
ip) echo "$(ueip 0),$(ueip 1),$(ueip 2),$(ueip 3)";;
lg)
  n=${W[1]:-}; i=${W[2]:-}; o=${W[3]:-}; [[ $n =~ ^[A-Za-z0-9-]+$ && $i =~ ^[0-3]$ && $o =~ ^[a-z0-9-]+$ ]] || { echo "đối số sai"; exit 2; }
  mkdir -p $R/$n; c=lg27-$n-$o; docker rm -f $c >/dev/null 2>&1
  docker run -d --name $c --network container:ue27-t$i -u "$(id -u):$(id -g)" -v $A:/a:ro -v $R/$n:/o $NODE \
    sh -c "exec node /a/loadgen-abc.js --host 192.168.250.1 --bind $(ueip $i) ${W[*]:4} --out /o/$o.csv 2>/o/$o.err" >/dev/null && echo $c;;
cho)
  c=${W[1]:-}; t=${W[2]:-1500}; [[ $c =~ ^lg27-[A-Za-z0-9-]+$ && $t =~ ^[0-9]+$ ]] || { echo "đối số sai"; exit 2; }
  rc=$(timeout $t docker wait $c) || { docker rm -f $c >/dev/null; echo 124; exit 1; }; docker rm $c >/dev/null; echo $rc; [ "$rc" = 0 ];;
keo) n=${W[1]:-}; [[ $n =~ ^[A-Za-z0-9-]+$ && -d $R/$n ]] && tar cf - -C $R/$n .;;
dk) bash $A/dk.sh 2>/dev/null | head -12;;
tra)
  for i in 0 1 2 3; do docker rm -f ue27-t$i >/dev/null 2>&1; done; docker rm -f gnb27 >/dev/null 2>&1
  docker ps -aq --filter name=lg27- | xargs -r docker rm -f >/dev/null; docker network rm $NET >/dev/null 2>&1
  [ -s $R/qfi-dung.txt ] && docker start $(cat $R/qfi-dung.txt) >/dev/null && mv $R/qfi-dung.txt $R/qfi-da-bat.txt
  touch $R/XONG; echo "đã trả lab2";;
*) echo "lệnh lạ"; exit 2;;
esac
