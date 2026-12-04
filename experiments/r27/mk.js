// SPDX-License-Identifier: AGPL-3.0-or-later
// Sinh run-r27.sh từ run-exp3.sh: thư mục kết quả, ConfigMap riêng, khởi động ấm, ghi điều kiện máy, không ghi đè.
const fs=require('fs');let t=fs.readFileSync('../deploy/run-exp3.sh','utf8');
const r=(a,b)=>{if(t.split(a).length!==2)throw new Error(a);t=t.replace(a,()=>b)};
r('DIR=$D/results3/$NAME; mkdir -p "$DIR"','DIR=$D/results-r27/$NAME; mkdir -p $D/results-r27; mkdir "$DIR"');
r('./csf-cse8.sh | kubectl','$D/r27/csf-cse8-r27.sh | kubectl');
r('sudo UL_SCALE=${UL_SCALE:-1} DMG_MODE','sudo UL_SCALE=30 DMG_MODE');
r('for r in $ROLES; do curl -s "$(csfurl $r)/reset" >/dev/null || true; done',`$D/r27/dk.sh > "$DIR/dieukien-truoc.txt"
LGW=$D/deploy/loadgen/onem2m-loadgen.js
if [ "\${WARM:-1}" = 1 ]; then  # ấm máy: 60 s, LOADX 4, tenant w0..w3 riêng, policer nới 30 lần; như nhau ở mọi cấu hình
  for i in 0 1 2 3; do P=$(sudo docker inspect -f '{{.State.Pid}}' ue-t$i); IP=$(sudo nsenter -t "$P" -n ip -4 -o addr show uesimtun0 | awk '{print $4}' | cut -d/ -f1)
   sudo nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0
   sudo nsenter -t "$P" -n node "$LGW" --host 192.168.250.1 --tenant w$i --bind "$IP" --dur 60 --rates CIN=12,RET=4.8,REG=2,DIS=0.4 --out "$DIR/am-w$i.csv" 2>>"$DIR/setup.log" & done; wait
  sleep 5
fi
sudo UL_SCALE=\${UL_SCALE:-1} DMG_MODE=\${DMG_MODE:-police} TENANTS=$TENANTS $D/deploy/fabric/tc-fabric2.sh "$FABRIC" >> "$DIR/setup.log"
for r in $ROLES; do curl -s "$(csfurl $r)/reset" >/dev/null || true; done
$D/r27/dk.sh mau "$DUR" > "$DIR/dieukien-trong.txt" & DKP=$!`);
r('kubectl -n onem2m get pods -o wide > "$DIR/pods-after.txt"','wait $DKP || true; $D/r27/dk.sh > "$DIR/dieukien-sau.txt"; kubectl -n onem2m get pods -o wide > "$DIR/pods-after.txt"');
fs.writeFileSync('run-r27.sh',t);
