#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Các lần chạy chốt bước 2 (2026-11-30). Không sudo, chỉ động tới vùng chứa qfi-*.
cd ~/qfi-thu; R=results; IMG=oaisoftwarealliance/trf-gen-cn5g:latest
mkdir -p goc; [ -f goc/qos_data.yaml ] || { cp policies/qos_data/qos_data.yaml goc/; cp conf/config.yaml goc/; cp policies/pcc_rules/pcc_rules.yaml goc/; }
cap(){ docker rm -f $1 >/dev/null 2>&1; docker run -d --name $1 --net container:$2 --cap-add NET_ADMIN --cap-add NET_RAW -v $PWD/$R:/out --entrypoint tcpdump $IMG -i eth0 -U -s $5 -w /out/$3 $4 >/dev/null; }
core(){ docker rm -f qfi-cn2 qfi-cn4 qfi-n3 qfi-ugnb qfi-uue >/dev/null 2>&1
 docker compose -f docker-compose-ran.yaml down >/dev/null 2>&1; docker compose -f docker-compose.yaml down >/dev/null 2>&1
 docker compose -f docker-compose.yaml up -d >/dev/null 2>&1; for i in $(seq 40); do [ "$(docker inspect -f '{{.State.Health.Status}}' qfi-amf qfi-smf qfi-upf 2>/dev/null | grep -c '^healthy')" = 3 ] && break; sleep 3; done; sleep 15
 cap qfi-cn4 qfi-upf $1-n4.pcap "udp port 8805" 0; cap qfi-cn2 qfi-amf $1-n2.pcap "sctp" 0
 docker exec qfi-ext-dn sh -c 'for p in 30081 30082 30083 30084 30085 5201; do iperf3 -s -D -p $p; done'; }
ran(){ docker compose -f docker-compose-ran.yaml up -d >/dev/null 2>&1; UE=qfi-ue; TUN=oaitun_ue1; waitue; }
waitue(){ IP=; for i in $(seq 40); do IP=$(docker exec $UE ip -4 -o a show $TUN 2>/dev/null | awk '{print $4}' | cut -d/ -f1); [ -n "$IP" ] && break; sleep 3; done; echo "ue ip=$IP"
 docker exec $UE sh -c "ip rule add from $IP table 100; ip route replace default dev $TUN table 100" 2>/dev/null; docker exec -d $UE iperf3 -s -B $IP -p 9000; sleep 3; docker stop qfi-cn4 qfi-cn2 >/dev/null; docker rm qfi-cn4 qfi-cn2 >/dev/null; }
tcp(){ L=$1; for p in 30081 30082 30083 30084 30085 5201; do
 docker exec $UE timeout 30 iperf3 -c 192.168.70.135 -B $IP -p $p -t 10 -O 2 -J > $R/$L-ul-$p.json 2>&1
 docker exec $UE timeout 30 iperf3 -c 192.168.70.135 -B $IP -p $p -t 10 -O 2 -R -J > $R/$L-dl-$p.json 2>&1; done
 docker exec qfi-ext-dn timeout 30 iperf3 -c $IP -p 9000 -t 10 -O 2 -J > $R/$L-dl-notify9000.json 2>&1
 python3 summ.py "$R/$L-*l-*.json" > $R/$L-iperf-summary.txt; }
n3on(){ cap qfi-n3 qfi-upf $1-n3.pcap "udp port 2152" 100; sleep 2; }
n3off(){ sleep 1; docker stop qfi-n3 >/dev/null; docker rm qfi-n3 >/dev/null
 docker run --rm -v $PWD/$R:/out --entrypoint tshark $IMG -r /out/$1-n3.pcap -Y "gtp && (tcp||udp.port==30083)" -T fields -e gtp.ext_hdr.pdu_ses_con.pdu_type -e gtp.ext_hdr.pdu_ses_con.qos_flow_id -e gtp.teid -e tcp.srcport -e tcp.dstport 2>/dev/null | awk -F"\t" '{d=($1==1)?"UL":"DL";p=($1==1)?$5:$4; if($4==9000||$5==9000)p="notify9000"; if(p+0>32000&&p+0!=30081&&p!="notify9000")p="eph"; c[d" port="p" QFI="$2" TEID="$3]++} END{for(k in c)print c[k],k}' | sort -k2,3 > $R/$1-qfi-summary.txt; }
logs(){ for n in smf upf pcf; do docker logs qfi-$n > $R/$1-$n.log 2>&1; done; docker logs qfi-gnb > $R/$1-gnb.log 2>&1; }
goc(){ cp goc/qos_data.yaml policies/qos_data/; cp goc/pcc_rules.yaml policies/pcc_rules/; cp goc/config.yaml conf/; }
mbr3(){ python3 - "$1" <<'P'
import re,sys
f='policies/qos_data/qos_data.yaml';t=open(f).read()
a,b=t.split('csf-qos-class3:');b1,b2=b.split('csf-qos-default:')
b1=re.sub(r'(maxbr[UD]l:).*',r'\1 '+sys.argv[1],b1);open(f,'w').write(a+'csf-qos-class3:'+b1+'csf-qos-default:'+b2)
P
}
# D: giá trị policer của bài (64/32/48/16 kb/s chiều lên, 4 Mb/s lớp 3 chiều xuống); cổng 9000 về lớp 0
goc; python3 - <<'P'
f='policies/qos_data/qos_data.yaml';t=open(f).read()
import re
v={'0':('64 Kbps','20 Mbps'),'1':('32 Kbps','10 Mbps'),'2':('48 Kbps','20 Mbps'),'3':('16 Kbps','4 Mbps')}
o=[];k=None
for l in t.split('\n'):
    m=re.match(r'csf-qos-(\w+):',l); k=m.group(1)[-1] if m else k
    if 'maxbrUl' in l and k in v: l='  maxbrUl: '+v[k][0]
    if 'maxbrDl' in l and k in v: l='  maxbrDl: '+v[k][1]
    if 'gbrUl' in l: l='  gbrUl: 32 Kbps'
    o.append(l)
open(f,'w').write('\n'.join(o))
f='policies/pcc_rules/pcc_rules.yaml';t=open(f).read();a,b=t.split('csf-class3n:');b=b.replace('csf-qos-class3','csf-qos-class0',1);open(f,'w').write(a+'csf-class3n:'+b)
P

# 13D dùng UDP trong khi rule lọc TCP (giao thức 6) nên UDP rơi vào luồng mặc định; 15 đổi rule sang UDP, 16 giữ TCP với MSS 400.
cp policies/pcc_rules/pcc_rules.yaml goc/pcc-tcp-D.yaml; sed -i 's/permit out 6 /permit out 17 /' policies/pcc_rules/pcc_rules.yaml
core 15D; ran; for p in 30081 30082 30083 30084 30085 5201; do docker exec $UE timeout 40 iperf3 -u -c 192.168.70.135 -B $IP -p $p -b 1M -l 200 -t 20 -J > $R/15D-udpul-$p.json 2>&1; done; logs 15D
cp goc/pcc-tcp-D.yaml policies/pcc_rules/pcc_rules.yaml
core 16D; ran; for p in 30081 30082 30083 30084 30085; do docker exec $UE timeout 80 iperf3 -c 192.168.70.135 -B $IP -p $p -M 400 -t 20 -J > $R/16D-tcpul-$p.json 2>&1; done; logs 16D
goc; echo XONG2
