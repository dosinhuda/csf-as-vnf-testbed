#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Thử bằng quyền thường (không UE, không tc): mỗi cấu hình và mã một lượt ngắn, rồi khôi phục. Số đo không dùng.
export SM2_R=$HOME/csf-testbed/results-sm2-thu; . $HOME/csf-testbed/sm2/goi.sh; mkdir -p $R/saoluu; L=$R/thu.log; exec >$L 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || { echo DUNG sao luu; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; echo "tệp /data: $(cat $R/saoluu/so-tep)"; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HETTHU' EXIT
for v in v1:csf-cse-v1.js v2:csf-cse-sm2.js; do $K create configmap csf-cse-code-sm2${v%%:*} --from-file=csf-cse.js=$A/${v#*:} --dry-run=client -o yaml | $K apply -f -; done
for c in B3 P-dmr P-misc Q-dmrsub; do for v in v2 v1; do THU=1 WARM=0 DUR=70 MIG=20 timeout 600 bash -x $A/mot-luot.sh $R/$c-$v $c $v 2> $R/$c-$v.x; echo "$c-$v rc=$?"; cat $R/$c-$v/mig.json; grep -h drain $R/$c-$v/t?.err; done; done
