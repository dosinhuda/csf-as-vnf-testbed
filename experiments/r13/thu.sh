#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R13: thử bằng quyền thường (không UE, không tc): lượt ngắn A3 S1, A0 S2, rồi B3 S1 để kiểm Service trở lại, rồi khôi phục. Số đo không dùng.
export ABC_R=$HOME/csf-testbed/results-r13-thu; . $HOME/csf-testbed/r13/goi.sh; mkdir -p $R/saoluu; L=$R/thu.log; exec >$L 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/svc.json ] || { echo DUNG sao luu; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; echo "tệp /data: $(cat $R/saoluu/so-tep)"; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HETTHU' EXIT
$K create configmap acme-r13-ini --from-file=acme.ini=$A/acme-r13.ini --dry-run=client -o yaml | $K apply -f -
$K create configmap csf-cse-code-r27 --from-file=csf-cse.js=$A/csf-cse-p3.js --dry-run=client -o yaml | $K apply -f -
t(){ local n=$1; shift; env THU=1 WARM=15 DUR=40 "${@:3}" timeout 1200 bash $A/mot-luot.sh $R/$n $1 $2; echo "$n rc=$?"; tail -2 $R/$n/setup.log; cat $R/$n/*.err | head -8; cat $R/$n/summary.txt 2>/dev/null | head -30; }
t S1-A3 S1 A3; t S2-A0 S2 A0; t S1-B3 S1 B3
