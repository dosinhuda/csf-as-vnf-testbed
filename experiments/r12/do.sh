#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi R12 (bài 3, CHO-R12: S1 với 4, 16, 32, 64 tenant), người dùng thường, do goc.sh gọi.
# Dừng êm sau lượt đang chạy: touch ~/csf-testbed/results-r12/DUNGLAI
set -u; . "$(dirname "$0")/goi.sh"; mkdir -p $R/out $R/saoluu; L=$R/chuoi.log
m(){ echo "$(date '+%F %T') $*" >> $L; }
thoat(){ m "DUNG $1"; exit; }
[ -s $L ] && { m "loạt này đã chạy, không ghi đè"; exit 1; }; m "bắt đầu"
# Sao lưu trước khi chạm.
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json || thoat "không sao lưu được dịch vụ"
[ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || thoat "bản sao lưu rỗng"
$K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && tar tf $R/saoluu/data.tar > $R/saoluu/data.ds && grep -cv '/$' $R/saoluu/data.ds > $R/saoluu/so-tep; tar tf $R/saoluu/data.tar >/dev/null 2>&1 || thoat "không sao được /data"
m "sao lưu cse-mono: $(cat $R/saoluu/so-tep) tệp trong /data, $(stat -c %s $R/saoluu/data.tar) byte"
[ "$(sha256sum < $A/csf-cse-p3.js | cut -c1-64)" = 06290132a62cb48dd91821ef904371c8fb4072cf890a14821dac1fb2ed368945 ] || thoat "mã CSE khác"
g dk dat > $R/out/dk-dat.txt || thoat "không đặt được điều kiện máy"
gui uex up; doi $ID 900 > $R/out/uex-up.txt || thoat "không dựng đủ UE: $(grep -c 'CHƯA GẮN' $R/out/uex-up.txt) UE chưa gắn"
for i in $(seq 0 63); do g ue $i > $R/out/ue-$i.txt || thoat "UE $i chưa gắn"; done
[ "$(cat $R/out/ue-*.txt | sort -u | wc -l)" = 64 ] || thoat "IP của UE trùng hoặc thiếu"
g tc on 1 64 > $R/out/tc-thu.txt && g tc off 1 64 >> $R/out/tc-thu.txt || thoat "tc lỗi: $(tail -1 $R/out/tc-thu.txt)"
echo 'id -u; grep -E "CapEff|NoNewPrivs" /proc/self/status; ip -4 -o addr show uesimtun0; curl -s -m 5 -o /dev/null -w "%{http_code}\n" http://192.168.250.1:30083/cse-in -H "X-M2M-Origin: CAdmin" -H "X-M2M-RI: r" -H "X-M2M-RVI: 3"' > $R/out/ktra.sh
for i in $(seq 0 63); do g ns $i $R/out/ktra.sh > $R/out/ktra-$i.txt; grep -q '^200' $R/out/ktra-$i.txt && grep -q "^$(id -u)$" $R/out/ktra-$i.txt || thoat "UE $i không gọi được CSE hoặc chưa hạ quyền"; done
touch $R/DACHAM
$K create configmap csf-cse-code-r27 --from-file=csf-cse.js=$A/csf-cse-p3.js --dry-run=client -o yaml | $K apply -f - >> $R/out/cm.txt || thoat "configmap"
dung(){ [ -e $R/DUNGLAI ] && thoat "theo yêu cầu (DUNGLAI)"; [ "$(df --output=avail -B1G $R | tail -1)" -gt 20 ] || thoat "đĩa còn dưới 20 GB"; }
LOI=0
run(){ local p=$1 n=$2 sc=$3 cf=$4 k rc; shift 4  # thử tối đa 3 lần; lượt hỏng đổi tên -hong-k và giữ lại
  for k in 1 2 3; do dung; m "$p/$n lần $k: $sc $cf $*"
    env "$@" timeout 2400 bash $A/mot-luot.sh $R/$p/$n $sc $cf > $R/out/$p-$n-$k.txt 2>&1; rc=$?
    [ $rc = 0 ] && { m "  xong; $(grep -ho 'chưa tới [0-9]*' $R/$p/$n/t[0-9]*.err | awk '{s+=$3}END{print "chưa tới",s+0}')"; LOI=0; return; }
    m "  HỎNG rc=$rc ($(tail -1 $R/$p/$n/setup.log 2>/dev/null)), giữ ở $n-hong-$k"; mv $R/$p/$n $R/$p/$n-hong-$k 2>/dev/null; pkill -u "$(id -u)" -f r12/loadgen-abc.js; sleep 15; done
  m "  THIẾU $p/$n sau 3 lần"; LOI=$((LOI+1)); [ $LOI -lt 3 ] || thoat "3 lượt liền không đo được"; }
# R12: S1 tải danh định mỗi tenant; B3 và P ở 4, 16, 32, 64 tenant, Q ở 64 tenant; 5 vòng.
# Thứ tự: số tenant xoay theo vòng, trong mỗi số tenant thì cấu hình đổi chiều theo vòng.
TT=(4 16 32 64)
for v in 1 2 3 4 5; do for i in 0 1 2 3; do n=${TT[$(((v+i)%4))]}; o="B3 P"; [ $((v%2)) = 0 ] && o="P B3"; [ $n = 64 ] && o="$o Q"
  for c in $o; do run R S1-$c-T$n-r$v S1 $c TEN=$n; done; done; m "R vòng $v xong"; done
m "XONG R"; thoat "het"
