#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Dùng: ./run-ports.sh <nhãn> <giây>. Bắt gói N3 trong không gian mạng của UPF, chạy iperf3 theo từng cổng, đọc QFI.
L=$1; T=${2:-10}; cd $(dirname $0)
docker exec qfi-ue sh -c "ip rule add from 12.1.1.2 table 100 2>/dev/null; ip route replace default dev oaitun_ue1 table 100"
docker exec qfi-ext-dn sh -c "for p in 30081 30082 30083 30084 30085 5201; do ss -ltn | grep -q :\$p || iperf3 -s -D -p \$p; done"
docker exec qfi-ue sh -c "ss -ltn | grep -q :9000" || { docker exec -d qfi-ue iperf3 -s -B 12.1.1.2 -p 9000; docker exec -d qfi-ue iperf3 -s -B 12.1.1.2 -p 5201; }
docker rm -f qfi-cap >/dev/null 2>&1
docker run -d --name qfi-cap --net container:qfi-upf --cap-add NET_ADMIN --cap-add NET_RAW -v $PWD/results:/out --entrypoint tcpdump oaisoftwarealliance/trf-gen-cn5g:latest -i eth0 -U -s 128 -w /out/$L-n3.pcap "udp port 2152" >/dev/null; sleep 2
for p in 30081 30082 30083 30084 30085 5201; do
  docker exec qfi-ue iperf3 -c 192.168.70.135 -B 12.1.1.2 -p $p -t $T -O 2 -J > results/$L-ul-$p.json 2>&1
  docker exec qfi-ue iperf3 -c 192.168.70.135 -B 12.1.1.2 -p $p -t $T -O 2 -R -J > results/$L-dl-$p.json 2>&1
done
docker exec qfi-ext-dn iperf3 -c 12.1.1.2 -p 9000 -t $T -O 2 -J > results/$L-dl-notify9000.json 2>&1
docker exec qfi-ext-dn iperf3 -c 12.1.1.2 -p 9000 -t $T -O 2 -R -J > results/$L-ul-notify9000.json 2>&1
sleep 2; docker stop qfi-cap >/dev/null; docker rm qfi-cap >/dev/null
python3 summ.py "results/$L-*.json" | tee results/$L-iperf-summary.txt
docker run --rm -v $PWD/results:/out --entrypoint tshark oaisoftwarealliance/trf-gen-cn5g:latest -r /out/$L-n3.pcap -Y "gtp && tcp" -T fields -e gtp.ext_hdr.pdu_ses_con.pdu_type -e gtp.ext_hdr.pdu_ses_con.qos_flow_id -e gtp.teid -e tcp.srcport -e tcp.dstport 2>/dev/null > results/$L-qfi-fields.tsv
awk -F"\t" "{dir=\$1; qfi=\$2; teid=\$3; n=split(\$4,a,\",\"); sp=a[n]; n=split(\$5,b,\",\"); dp=b[n]; port=(dir==1)?dp:sp; if(sp==9000||dp==9000) port=\"notify9000\"; else if(port>40000) port=\"ephemeral\"; k=(dir==1?\"UL\":\"DL\")\" port=\"port\" QFI=\"qfi\" TEID=\"teid; c[k]++} END{for(k in c) print c[k], k}" results/$L-qfi-fields.tsv | sort -k2,3 | tee results/$L-qfi-summary.txt
rm -f results/$L-qfi-fields.tsv
