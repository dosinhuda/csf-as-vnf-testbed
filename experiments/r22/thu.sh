#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Thử bằng quyền thường (không UE, không tc): mỗi cấu hình và mã một lượt ngắn, rồi khôi phục. Số đo không dùng.
export R22_R=$HOME/csf-testbed/results-r22-thu; . $HOME/csf-testbed/r22/goi.sh; mkdir -p $R/saoluu; L=$R/thu.log; exec >$L 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || { echo DUNG sao luu; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; echo "tệp /data: $(cat $R/saoluu/so-tep)"; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HETTHU' EXIT
$K create configmap csf-cse-code-r22 --from-file=csf-cse.js=$A/csf-cse-sm2.js --dry-run=client -o yaml | $K apply -f -
for x in ${THU_C:-S4:PC S6:PC}; do sc=${x%%:*}; c=${x#*:}; THU=1 WARM=0 DUR=70 timeout 900 bash -x $A/mot-luot.sh $R/$sc-$c $sc $c 2> $R/$sc-$c.x; echo "$sc-$c rc=$?"; grep -c doi $R/$sc-$c/ctrl.jsonl; grep doi $R/$sc-$c/ctrl.jsonl | head -5 | cut -c1-300; cat $R/$sc-$c/ctrl.err; cat $R/$sc-$c/quota-cuoi.txt; done
