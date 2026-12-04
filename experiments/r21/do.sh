#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi R21 (bài 3): rung pha, mất gói, đến bật tắt; người dùng thường, do goc.sh gọi. Phần A, B, C hoặc D theo /run/r21-p3/bin/phan.
# Dừng êm sau lượt đang chạy: touch ~/csf-testbed/results-r21a/DUNGLAI (hoặc results-r21b)
set -u; PH=$(cat /run/r21-p3/bin/phan); [[ $PH =~ ^[ABCD]$ ]] || exit 1; export R21_R=$HOME/csf-testbed/results-r21${PH,,}; . "$(dirname "$0")/goi.sh"; mkdir -p $R/out $R/saoluu; L=$R/chuoi.log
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
g wan off > $R/out/wan-dau.txt; g radio off > $R/out/radio-dau.txt || thoat "radio off lỗi: $(tail -1 $R/out/radio-dau.txt)"
touch $R/DACHAM
$K create configmap csf-cse-code-r21 --from-file=csf-cse.js=$A/csf-cse-sm2.js --dry-run=client -o yaml | $K apply -f - >> $R/out/cm.txt || thoat "configmap"
dung(){ [ -e $R/DUNGLAI ] && thoat "theo yêu cầu (DUNGLAI)"; [ "$(df --output=avail -B1G $R | tail -1)" -gt 20 ] || thoat "đĩa còn dưới 20 GB"
  local h; while h=$(date +%H%M); [[ $h =~ ^(024[4-9]|025[0-9]|03[0-3][0-9]|060[4-9]|06[1-5][0-9]|07[0-4][0-9])$ ]]; do m "  đợi qua giờ apt ($h)"; sleep 300; done; }
LOI=0
run(){ local n=$1 sc=$2 cf=$3 k rc  # thử tối đa 3 lần; lượt hỏng đổi tên -hong-k và giữ lại
  for k in 1 2 3; do dung; m "$n lần $k: $sc $cf"
    timeout 1200 bash $A/mot-luot.sh $R/F/$n $sc $cf > $R/out/$n-$k.txt 2>&1; rc=$?
    [ $rc = 0 ] && { m "  xong; $(grep -ho 'chưa tới [0-9]*' $R/F/$n/t[0-3].err | tr '\n' ' ')"; LOI=0; return; }
    m "  HỎNG rc=$rc ($(tail -1 $R/F/$n/setup.log 2>/dev/null)), giữ ở $n-hong-$k"; mv $R/F/$n $R/F/$n-hong-$k 2>/dev/null; pkill -u "$(id -u)" -f r21/loadgen-abc.js; g wan off >/dev/null; g radio off >/dev/null; sleep 15; done
  m "  THIẾU $n sau 3 lần"; LOI=$((LOI+1)); [ $LOI -lt 3 ] || thoat "3 lượt liền không đo được"; }
V=5; if [ $PH = A ]; then C=(B3:N B3:O B3:OR P:N P:O P:OR Q:N Q:O Q:OR); elif [ $PH = B ]; then C=(Qe:- Qh:W0 Qh:W1 Qh:W2 Ph:W0 Ph:W1 Ph:W2 B3c:W0 B3c:W1 B3c:W2)
elif [ $PH = C ]; then C=(Qh:W0 Qh:W1 Qh:W0J Qh:W0L); V=2
else C=(Qe:- Qh:W0 Qh:W0J); V=2; export DEM=1; fi; N=${#C[@]}  # C: chẩn đoán tải ảnh chậm ở W0; D: tìm chặng mất gói; không thuộc bảng R21
for r in $(seq $V); do for j in $(seq 0 $((N-1))); do x=${C[$(( (j+r-1)%N ))]}; cf=${x%%:*}; co=${x#*:}; run $cf-${co/-/E}-r$r $cf $co; done; m "XONG vòng $r"; done; thoat "het"
