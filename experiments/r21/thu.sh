#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Thử bằng quyền thường (không UE, không tc, không netem): mỗi cấu hình một lượt ngắn, rồi khôi phục. Số đo không dùng.
export R21_R=$HOME/csf-testbed/results-r21-thu; . $HOME/csf-testbed/r21/goi.sh; mkdir -p $R/saoluu; L=$R/thu.log; exec >$L 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || { echo DUNG sao luu; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; echo "tệp /data: $(cat $R/saoluu/so-tep)"; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HETTHU' EXIT
$K create configmap csf-cse-code-r21 --from-file=csf-cse.js=$A/csf-cse-sm2.js --dry-run=client -o yaml | $K apply -f -
for x in ${THU_C:-P:O Qh:W1 B3c:W2}; do c=${x%%:*}; o=${x#*:}; n=$c-${o/-/E}; THU=1 WARM=0 DUR=40 timeout 900 bash -x $A/mot-luot.sh $R/$n $c $o 2> $R/$n.x; echo "$n rc=$?"; cat $R/$n/setup.log; cat $R/$n/t*.err | grep -E "onoff|setup|drain"; grep -c ",FW," $R/$n/t0.csv; done
