#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi R28 (bài 3, bảo mật), người dùng thường, do goc.sh gọi. Dừng êm sau lượt đang chạy: touch ~/csf-testbed/results-r28/DUNGLAI
# Phần 1: S1 với N, F, T, K, 5 vòng xoay thứ tự (20 lượt). Phần 2: cửa sổ sau thu hồi, 4 điều kiện, mỗi điều kiện 20 lần (thu-hoi.js từ máy lab).
set -u; export R28_R=$HOME/csf-testbed/results-r28; . "$(dirname "$0")/goi.sh"; mkdir -p $R/out $R/saoluu; L=$R/chuoi.log
m(){ echo "$(date '+%F %T') $*" >> $L; }
thoat(){ m "DUNG $1"; exit; }
[ -s $L ] && { m "loạt này đã chạy, không ghi đè"; exit 1; }; m "bắt đầu"
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json || thoat "không sao lưu được dịch vụ"
[ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || thoat "bản sao lưu rỗng"
$K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && tar tf $R/saoluu/data.tar > $R/saoluu/data.ds && grep -cv '/$' $R/saoluu/data.ds > $R/saoluu/so-tep; tar tf $R/saoluu/data.tar >/dev/null 2>&1 || thoat "không sao được /data"
m "sao lưu cse-mono: $(cat $R/saoluu/so-tep) tệp trong /data, $(stat -c %s $R/saoluu/data.tar) byte"
g dk dat > $R/out/dk-dat.txt || thoat "không đặt được điều kiện máy"
for i in 0 1 2 3; do g ue $i > $R/out/ue-$i.txt || thoat "ue-t$i chưa gắn"; done
g tc on 1 > $R/out/tc-thu.txt && g tc off 1 >> $R/out/tc-thu.txt || thoat "tc lỗi: $(tail -1 $R/out/tc-thu.txt)"
echo 'id -u; grep -E "CapEff|NoNewPrivs" /proc/self/status; ip -4 -o addr show uesimtun0; curl -s -m 5 -o /dev/null -w "%{http_code}\n" http://192.168.250.1:30083/cse-in -H "X-M2M-Origin: CAdmin" -H "X-M2M-RI: r" -H "X-M2M-RVI: 3"' > $R/out/ktra.sh
for i in 0 1 2 3; do g ns $i $R/out/ktra.sh > $R/out/ktra-$i.txt; grep -q '^200' $R/out/ktra-$i.txt && grep -q "^$(id -u)$" $R/out/ktra-$i.txt || thoat "UE $i không gọi được CSE hoặc chưa hạ quyền"; done
touch $R/DACHAM
# Chứng chỉ TLS: CA và một chứng chỉ mỗi CNF, chỉ nằm trong Secret của cụm (nhãn r28=tls, khoiphuc.sh xoá); bản tạm xoá ngay.
T=$(mktemp -d); bash $A/mk-tls.sh $T/c > $R/out/tls.txt 2>&1 || thoat "không tạo được chứng chỉ"
for r in regsec dmrsub dmg misc; do $K create secret generic csf-tls-$r --from-file=ca.crt=$T/c/ca.crt --from-file=tls.crt=$T/c/$r.crt --from-file=tls.key=$T/c/$r.key --dry-run=client -o yaml | $K apply -f - >> $R/out/tls.txt && $K label secret csf-tls-$r r28=tls --overwrite >> $R/out/tls.txt || { rm -rf $T; thoat "không tạo được Secret"; }; done
openssl x509 -in $T/c/ca.crt -noout -subject -enddate >> $R/out/tls.txt; rm -rf $T
$K create configmap csf-cse-code-r28 --from-file=csf-cse.js=$A/csf-cse-r28.js --dry-run=client -o yaml | $K apply -f - >> $R/out/cm.txt || thoat "configmap"
dung(){ [ -e $R/DUNGLAI ] && thoat "theo yêu cầu (DUNGLAI)"; [ "$(df --output=avail -B1G $R | tail -1)" -gt 20 ] || thoat "đĩa còn dưới 20 GB"
  local h; while h=$(date +%H%M); [[ $h =~ ^(024[4-9]|025[0-9]|03[0-3][0-9]|060[4-9]|06[1-5][0-9]|07[0-4][0-9])$ ]]; do m "  đợi qua giờ apt ($h)"; sleep 300; done; }
LOI=0
run(){ local n=$1 co=$2 k rc  # thử tối đa 3 lần; lượt hỏng đổi tên -hong-k và giữ lại
  for k in 1 2 3; do dung; m "$n lần $k: $co"
    timeout 1200 bash $A/mot-luot.sh $R/F/$n $co > $R/out/$n-$k.txt 2>&1; rc=$?
    [ $rc = 0 ] && { m "  xong; $(grep -ho 'chưa tới [0-9]*' $R/F/$n/t[0-3].err | tr '\n' ' ')"; LOI=0; return; }
    m "  HỎNG rc=$rc ($(tail -1 $R/F/$n/setup.log 2>/dev/null)), giữ ở $n-hong-$k"; mv $R/F/$n $R/F/$n-hong-$k 2>/dev/null; pkill -u "$(id -u)" -f r28/loadgen-abc.js; pkill -u "$(id -u)" -f r28/lu.js; sleep 15; done
  m "  THIẾU $n sau 3 lần"; LOI=$((LOI+1)); [ $LOI -lt 3 ] || thoat "3 lượt liền không đo được"; }
C=(N F T K); for r in 1 2 3 4 5; do for j in 0 1 2 3; do co=${C[$(( (j+r-1)%4 ))]}; run Q-$co-r$r $co; done; m "XONG vòng $r"; done
# Phần 2: thu hồi, không tải nền, tc tắt. Mỗi điều kiện dựng lại Q (đóng khung) với ACCESS_TTL và POLICY_DROP tương ứng.
g tc off 1 > /dev/null; mkdir -p $R/TH
for x in giao:30:0 mat:30:1 giao:5:0 mat:5:1; do dung; IFS=: read -r ten ttl dr <<< "$x"; n=$ten-$ttl; m "thu hồi $n"
  $K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true >/dev/null
  CM=csf-cse-code-r28 MODE=pool PLACE= CSF_TRANSPORT=tcp CSF_TLS=0 ACCESS_TTL=$ttl POLICY_DROP=$dr bash $A/csf-cse8-r28.sh | $K apply -f - >/dev/null
  for d in regsec dmrsub dmg misc; do $K rollout status deploy $d --timeout=300s >/dev/null; done; sleep 5
  timeout 3600 node $A/thu-hoi.js --host 192.168.250.1 --reg 30081 --dmr 30083 --ttl $ttl --n 20 --seed 7 --tag $n --out $R/TH/$n.jsonl 2> $R/TH/$n.err || m "  thu-hoi.js lỗi"
  curl -s -m 5 "$(csfurl regsec)/metrics" > $R/TH/$n-regsec.json; m "  xong $(wc -l < $R/TH/$n.jsonl) lần"; done
thoat "het"
