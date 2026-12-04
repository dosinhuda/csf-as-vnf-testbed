#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Thử bằng quyền thường (không UE, không tc): mỗi cấu hình và mã một lượt ngắn, rồi khôi phục. Số đo không dùng.
export R26_R=$HOME/csf-testbed/results-r26-thu2; . $HOME/csf-testbed/r26/goi.sh; mkdir -p $R/saoluu; L=$R/thu.log; exec >$L 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || { echo DUNG sao luu; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; echo "tệp /data: $(cat $R/saoluu/so-tep)"; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HETTHU' EXIT
$K create configmap csf-cse-code-r26 --from-file=csf-cse.js=$A/csf-cse-sm2.js --dry-run=client -o yaml | $K apply -f -
for c in ${THU_C:-B3 P-regsec P-subnot P-dmr P-dmg Q-dmrsub}; do THU=1 WARM=0 DUR=60 FAULT_AT=20 timeout 600 bash -x $A/mot-luot.sh $R/$c $c 2> $R/$c.x; echo "$c rc=$?"; cat $R/$c/fault.json; cat $R/$c/restart.txt; grep -h drain $R/$c/t?.err; done
