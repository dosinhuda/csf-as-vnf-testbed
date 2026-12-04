# SPDX-License-Identifier: AGPL-3.0-or-later
# Hàm dùng chung của bộ đo S2 với QER.
cd ~/qfi-thu; Q=$PWD/s2q; R=$Q/results-fair0; IMG=oaisoftwarealliance/trf-gen-cn5g:latest; NODE=node:20-bookworm-slim; CSE=192.168.70.135
core(){ # on|off số-UE
 local i k ip ok
 docker rm -f qfi-ugnb $(docker ps -aq --filter name=qfi-u-) $(docker ps -aq --filter name=qfi-cse) >/dev/null 2>&1
 docker compose -f docker-compose-ran.yaml down >/dev/null 2>&1; docker compose -f dc-s2q.yaml down >/dev/null 2>&1
 cp $Q/conf-$1.yaml $Q/conf-cur.yaml; docker compose -f dc-s2q.yaml up -d >/dev/null 2>&1
 for i in $(seq 60); do [ "$(docker inspect -f '{{.State.Health.Status}}' qfi-amf qfi-smf qfi-upf 2>/dev/null | grep -c '^healthy')" = 3 ] && break; sleep 3; done; sleep 15
 docker run -d --name qfi-ugnb --network qfi-net --ip 192.168.70.160 -v $PWD/ueransim:/c qfi-ueransim:v3.2.7 /ueransim/nr-gnb -c /c/gnb.yaml >/dev/null; sleep 5
 ok=0; IPS=(); for i in $(seq 0 $(($2-1))); do
  docker run -d --name qfi-u-$i --network qfi-net --cap-add NET_ADMIN --device /dev/net/tun -v $Q/ue:/c:ro qfi-ueransim:v3.2.7 /ueransim/nr-ue -c /c/ue$i.yaml >/dev/null
  ip=; for k in $(seq 30); do ip=$(docker exec qfi-u-$i ip -4 -o a show uesimtun0 2>/dev/null | awk '{print $4}' | cut -d/ -f1); [ -n "$ip" ] && break; sleep 1; done
  IPS[$i]=$ip; docker exec qfi-u-$i ip route replace $CSE/32 dev uesimtun0 && ok=$((ok+1)); done; echo "core $1: $ok/$2 UE: ${IPS[*]}"; [ $ok = $2 ]; }
tcset(){ # N | U | F, số UE. N6 là eth0 của qfi-ext-dn. U: chỉ ba lớp ưu tiên; F: như tc-fabric2.sh on (DMG police).
 local i c p u x f a r k pt B pol
 { echo "I=eth0; tc qdisc del dev \$I root 2>/dev/null; tc qdisc del dev \$I ingress 2>/dev/null"
 if [ $1 = N ]; then echo "tc qdisc add dev \$I root handle 1: htb default 10; tc class add dev \$I parent 1: classid 1:10 htb rate 20mbit ceil 20mbit quantum 1514; tc qdisc add dev \$I parent 1:10 handle 10: pfifo limit 1000"
 else echo "tc qdisc add dev \$I root handle 1: htb default 30; tc class add dev \$I parent 1: classid 1:1 htb rate 20mbit ceil 20mbit quantum 1514
tc class add dev \$I parent 1:1 classid 1:10 htb rate 4mbit ceil 20mbit prio 0 quantum 1514; tc class add dev \$I parent 1:1 classid 1:20 htb rate 8mbit ceil 20mbit prio 1 quantum 1514; tc class add dev \$I parent 1:1 classid 1:30 htb rate 1mbit ceil 20mbit prio 2 quantum 1514
for c in 10 20 30; do tc qdisc add dev \$I parent 1:\$c handle \$c: pfifo limit 1000; done"
  x=100; [ $1 = F ] && echo "tc qdisc add dev \$I handle ffff: ingress"
  for i in $(seq 0 $(($2-1))); do u=${IPS[$i]}; B="tc filter add dev \$I parent 1: protocol ip prio 1 u32 match ip dst $u/32 match ip protocol 6 0xff"
   echo "$B match ip dport 9000 0xffff flowid 1:10"; for p in 30081:10 30082:10 30085:20 30083:20; do echo "$B match ip sport ${p%:*} 0xffff flowid 1:${p#*:}"; done
   pol=; [ $1 = F ] && pol="action police index $((500+i)) rate 4mbit burst 64k conform-exceed drop/ok"; echo "$B match ip sport 30084 0xffff flowid 1:30 $pol"
   if [ $1 = F ]; then for k in "64 30081 30082" "32 30085" "48 30083" "16 30084"; do set -- $1 $2 $k; x=$((x+1)); r=$3; f=1; for pt in "${@:4}"; do a="rate ${r}kbit burst 3k conform-exceed drop/ok"; [ $f = 1 ] || a=; f=0
     echo "tc filter add dev \$I parent ffff: protocol ip prio 10 u32 match ip src $u/32 match ip protocol 6 0xff match ip dport $pt 0xffff action police index $x $a"; done; done; fi; done; fi; } > $Q/tc.sh
 docker cp -q $Q/tc.sh qfi-ext-dn:/tmp/tc.sh; docker exec qfi-ext-dn sh -e -c 'sh /tmp/tc.sh' 2>&1 | head -3; }
cse(){ # mono | split. Các vùng chứa CSE dùng chung không gian mạng của qfi-ext-dn; cổng Mca 30081..30085, cổng giao diện 9111..9131. 
 docker rm -f $(docker ps -aq --filter name=qfi-cse) >/dev/null 2>&1
 c(){ docker run -d --name qfi-cse-$1 --network container:qfi-ext-dn --cpus $4 -v $Q/app:/app:ro --tmpfs /data -e ROLE=$1 -e PORTS=$2 -e INT_PORT=$3 -e JOURNAL=/data/j.jsonl -e NOTIFY_FAIR=0 \
  -e REGSEC_URL=http://127.0.0.1:9111 -e SUBNOT_URL=http://127.0.0.1:9114 -e DMR_URL=http://127.0.0.1:9117 -e DMG_URL=http://127.0.0.1:9120 -e MISC_URL=http://127.0.0.1:9123 \
  -e MCA_REGSEC_URL=http://127.0.0.1:30081 -e MCA_SUBNOT_URL=http://127.0.0.1:30082 -e MCA_DMR_URL=http://127.0.0.1:30083 -e MCA_DMG_URL=http://127.0.0.1:30084 -e MCA_MISC_URL=http://127.0.0.1:30085 $NODE node /app/csf-cse.js >/dev/null; }
 if [ $1 = mono ]; then c mono 30081,30082,30083,30084,30085 9117 1; else c regsec 30081 9111 0.2; c subnot 30082 9114 0.3; c dmr 30083 9117 0.3; c dmg 30084 9120 0.1; c misc 30085 9123 0.1; fi; sleep 8; }
load(){ # tên, kịch bản, số UE, giây
 local i e; [ -e "$R/$1" ] && { echo "LOI trung ten $1"; return 1; }
 O=$R/$1; mkdir $O || return 1; for i in $(seq 0 $(($3-1))); do e=; [ $2 = S2 ] && [ $i = 0 ] && e="--flood 16 --flood-from 10"
 docker run --rm --name qfi-u-lg$i --user $(id -u):$(id -g) --network container:qfi-u-$i -v $Q/app:/app:ro -v $O:/o $NODE node /app/onem2m-loadgen.js --host $CSE --tenant t$i --bind ${IPS[$i]} --dur $4 --rates CIN=3,RET=1.2,REG=0.5,DIS=0.1 $e --out /o/t$i.csv >> $O/log.txt 2>&1 & done; wait
 docker exec qfi-ext-dn sh -c 'tc -s filter show dev eth0 parent ffff: 2>/dev/null | grep -E "police|dropped" | head -40' > $O/tc.txt
 docker run --rm -v $Q/app:/app:ro -v $O:/o -e JSON=1 $NODE sh -c "node /app/analyze.js --from 15 --to $4 /o/t*.csv" > $O/sum.json
 gzip -f $O/*.csv; }
