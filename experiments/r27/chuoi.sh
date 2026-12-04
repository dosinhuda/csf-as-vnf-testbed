#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi R2.7 (bài 3), chạy bằng root: sudo bash chuoi.sh. Chạy thử một lượt rồi đợi tệp ~user/csf-testbed/results-r27/CHAY (tối đa 3 giờ).
set -u; H=/home/user; export HOME=$H KUBECONFIG=${KUBECONFIG:-$H/.kube/config} PATH=$PATH:/usr/local/bin
D=$H/csf-testbed; R=$D/results-r27; L=$R/chuoi.log; mkdir -p $R $R/out; [ -s $L ] && { echo "chuỗi đã chạy"; exit 1; }
m(){ echo "$(date +%T) $*" | tee -a $L; }
xong(){ m "khôi phục cse-mono cũ"; kubectl -n onem2m delete deploy regsec subnot dmr dmg misc cse-mono --ignore-not-found >>$L 2>&1; kubectl apply -f $R/cse-mono-cu.json >>$L 2>&1; for sv in regsec subnot dmr dmg misc; do for x in $sv $sv-csf; do kubectl -n onem2m patch svc $x --type=merge -p '{"spec":{"selector":{"app":"cse-mono"}}}' >>$L 2>&1; done; done; kubectl -n onem2m rollout status deploy cse-mono --timeout=120s >>$L 2>&1; $D/deploy/fabric/tc-fabric2.sh clear >>$L 2>&1; chown -R 1000:1000 $R; m "DUNG $1"; }
[ -s $R/cse-mono-cu.json ] || kubectl -n onem2m get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/cse-mono-cu.json
[ -s $R/cse-mono-cu.json ] || { m "không sao lưu được cse-mono"; exit 1; }
tc qdisc show dev core > $R/tc-truoc.txt; kubectl -n onem2m get svc -o json > $R/svc-cu.json
kubectl -n onem2m create configmap csf-cse-code-r27 --from-file=csf-cse.js=$D/r27/csf-cse-p3.js --dry-run=client -o yaml | kubectl apply -f - >> $L
trap 'xong ngat; exit 1' INT TERM
run(){ local n=$1; shift; m "$n $*"; env "$@" $D/r27/run-r27.sh "$n" S1 180 > $R/out/$n.txt 2>&1 || m "LOI $n: $(tail -1 $R/out/$n.txt)"; [ -s $R/$n/summary.txt ] || m "THIEU $n"; }
run THU-S1-B3-a MODE=mono FABRIC=on; run THU-S1-P-a MODE=split FABRIC=on; chown -R 1000:1000 $R
m "đợi tệp CHAY"; for i in $(seq 1080); do [ -e $R/CHAY ] && break; [ -e $R/DUNGLAI ] && break; sleep 10; done
[ -e $R/CHAY ] || { xong "không có CHAY"; exit 1; }
for v in 1 2 3 4 5; do for k in "S1 1 1" "L2 2 1" "L4u 4 30" "L8u 8 30"; do read -r s x u <<< "$k"
  o="B3 P"; [ $((v%2)) = 0 ] && o="P B3"; for c in $o; do mo=mono; [ $c = P ] && mo=split; run $s-$c-r$v MODE=$mo FABRIC=on LOADX=$x UL_SCALE=$u; done
  { [ $v = 2 ] || [ $v = 4 ]; } && { [ $s = S1 ] || [ $s = L8u ]; } && run $s-B3nguoi-r$v MODE=mono FABRIC=on LOADX=$x UL_SCALE=$u WARM=0; done
  m "vòng $v: số thư mục $(ls -d $R/*-r* | wc -l)"; chown -R 1000:1000 $R; done
xong het
