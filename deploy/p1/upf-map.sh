#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Bản đồ công suất và trễ theo hạn mức CPU của bessd (UPF SD-Core, pod upf-0).
# Mỗi mức: 20 s công suất package (RAPL), 200 ping từ UE t1 tới CSE, 40 lần GET HTTP tới CSE qua UE t1.
# Yêu cầu và giới hạn CPU đặt bằng nhau (trừ mức 4: yêu cầu 1, như cấu hình gốc). Xong thì trả về gốc.
# Dùng: ./p1/upf-map.sh > upf-map.csv   (nên tạm dừng container của bài báo 2 trước)
export LC_ALL=C
R=/sys/class/powercap/intel-rapl:0/energy_uj
P=$(sudo docker inspect -f '{{.State.Pid}}' ue-t1)
IP=$(sudo nsenter -t "$P" -n ip -4 -o addr show uesimtun0 | awk '{print $4}' | cut -d/ -f1)
sudo nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0
set_upf() { kubectl -n aether-5gc patch pod upf-0 --subresource resize --patch \
  "{\"spec\":{\"containers\":[{\"name\":\"bessd\",\"resources\":{\"requests\":{\"cpu\":\"$1\"},\"limits\":{\"cpu\":\"$2\"}}}]}}" >/dev/null; }
pw() { a=$(sudo cat $R); sleep 20; b=$(sudo cat $R); echo "scale=2; ($b-$a)/20000000" | bc; }
echo "limit,cpu_max,watts,ping_avg_ms,ping_p95_ms,ping_loss,http_avg_ms,http_p95_ms,bessd_pct"
for lim in 4 2 1 0.5 0.3 0.2 0.1; do
  if [ $lim = 4 ]; then set_upf 1 4; else
    # hạ: đặt yêu cầu trước rồi giới hạn trong cùng một lệnh
    set_upf $lim $lim || { echo "$lim,failed"; continue; }; fi
  sleep 5
  q=$(kubectl -n aether-5gc exec upf-0 -c bessd -- cat /sys/fs/cgroup/cpu.max 2>/dev/null | tr ' ' '/')
  w=$(pw)
  pg=$(sudo nsenter -t "$P" -n ping -c 200 -i 0.05 -I uesimtun0 192.168.250.1 2>/dev/null)
  ps=$(echo "$pg" | grep -o 'time=[0-9.]*' | cut -d= -f2 | sort -n | awk '{a[NR]=$1;s+=$1} END{if(NR) printf "%.2f,%.2f", s/NR, a[int(NR*0.95)]; else printf "nan,nan"}')
  loss=$(echo "$pg" | grep -o '[0-9.]*% packet loss' | cut -d% -f1)
  hs=$(for i in $(seq 1 40); do sudo nsenter -t "$P" -n curl -s -o /dev/null --interface "$IP" -m 3 -w '%{time_total}\n' \
       http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3'; sleep 0.1; done \
       | sort -n | awk '{a[NR]=$1*1000;s+=$1*1000} END{printf "%.2f,%.2f", s/NR, a[int(NR*0.95)]}')
  bp=$(top -b -n1 -p $(pgrep -f bessd | head -1) | tail -1 | awk '{print $9}')
  echo "$lim,$q,$w,$ps,$loss,$hs,$bp"
done
set_upf 1 4
