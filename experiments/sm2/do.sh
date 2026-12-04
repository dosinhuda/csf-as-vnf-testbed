#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi SM đo lại (bài 3), người dùng thường, do goc.sh gọi. Dừng êm sau lượt đang chạy: touch ~/csf-testbed/results-sm2/DUNGLAI
set -u; . "$(dirname "$0")/goi.sh"; mkdir -p $R/out $R/saoluu; L=$R/chuoi.log
m(){ echo "$(date '+%F %T') $*" >> $L; }
thoat(){ m "DUNG $1"; exit; }
[ -s $L ] && { m "loạt này đã chạy, không ghi đè"; exit 1; }; m "bắt đầu"
# Sao lưu trước khi chạm.
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json || thoat "không sao lưu được dịch vụ"
[ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || thoat "bản sao lưu rỗng"
$K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && tar tf $R/saoluu/data.tar > $R/saoluu/data.ds && grep -cv '/$' $R/saoluu/data.ds > $R/saoluu/so-tep; tar tf $R/saoluu/data.tar >/dev/null 2>&1 || thoat "không sao được /data"
m "sao lưu cse-mono: $(cat $R/saoluu/so-tep) tệp trong /data, $(stat -c %s $R/saoluu/data.tar) byte"
g dk dat > $R/out/dk-dat.txt || thoat "không đặt được điều kiện máy"
for i in 0 1 2 3; do g ue $i > $R/out/ue-$i.txt || thoat "ue-t$i chưa gắn"; done
g tc on 1 > $R/out/tc-thu.txt && g tc off 1 >> $R/out/tc-thu.txt || thoat "tc lỗi: $(tail -1 $R/out/tc-thu.txt)"
echo 'id -u; grep -E "CapEff|NoNewPrivs" /proc/self/status; ip -4 -o addr show uesimtun0; curl -s -m 5 -o /dev/null -w "%{http_code}\n" http://192.168.250.1:30083/cse-in -H "X-M2M-Origin: CAdmin" -H "X-M2M-RI: r" -H "X-M2M-RVI: 3"' > $R/out/ktra.sh
for i in 0 1 2 3; do g ns $i $R/out/ktra.sh > $R/out/ktra-$i.txt; grep -q '^200' $R/out/ktra-$i.txt && grep -q "^$(id -u)$" $R/out/ktra-$i.txt || thoat "UE $i không gọi được CSE hoặc chưa hạ quyền"; done
# Tuyến từ pod ở node2 tới UE: cse-mono (trước khi chạm) đang ở node2.
for i in 0 1 2 3; do ip=$(cut -d' ' -f1 $R/out/ue-$i.txt | tail -1); $K exec deploy/cse-mono -- ping -c 2 -W 2 "$ip" > $R/out/ping-$i.txt 2>&1 || thoat "pod ở node2 không tới được UE $ip; cần tuyến 192.168.100.0/24 trên lab2"; done
touch $R/DACHAM
for v in v1:csf-cse-v1.js v2:csf-cse-sm2.js; do $K create configmap csf-cse-code-sm2${v%%:*} --from-file=csf-cse.js=$A/${v#*:} --dry-run=client -o yaml | $K apply -f - >> $R/out/cm.txt || thoat "configmap"; done
dung(){ [ -e $R/DUNGLAI ] && thoat "theo yêu cầu (DUNGLAI)"; [ "$(df --output=avail -B1G $R | tail -1)" -gt 20 ] || thoat "đĩa còn dưới 20 GB"; }
LOI=0
run(){ local n=$1 cf=$2 v=$3 k rc  # thử tối đa 3 lần; lượt hỏng đổi tên -hong-k và giữ lại
  for k in 1 2 3; do dung; m "$n lần $k: $cf $v"
    timeout 900 bash $A/mot-luot.sh $R/SM/$n $cf $v > $R/out/$n-$k.txt 2>&1; rc=$?
    [ $rc = 0 ] && { m "  xong; $(grep -ho 'chưa tới [0-9]*' $R/SM/$n/t[0-3].err | tr '\n' ' ')"; LOI=0; return; }
    m "  HỎNG rc=$rc ($(tail -1 $R/SM/$n/setup.log 2>/dev/null)), giữ ở $n-hong-$k"; mv $R/SM/$n $R/SM/$n-hong-$k 2>/dev/null; pkill -u "$(id -u)" -f sm2/loadgen-abc.js; sleep 15; done
  m "  THIẾU $n sau 3 lần"; LOI=$((LOI+1)); [ $LOI -lt 3 ] || thoat "3 lượt liền không đo được"; }
C=(B3 P-dmr P-misc Q-dmrsub)
for r in 1 2 3 4 5; do for j in 0 1 2 3; do c=${C[$(( (j+r-1)%4 ))]}; if [ $((r%2)) = 1 ]; then vv="v1 v2"; else vv="v2 v1"; fi
  for v in $vv; do run $c-$v-r$r $c $v; done; done; m "XONG vòng $r"; done; thoat "het"
