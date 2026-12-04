#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Thử bằng quyền thường (không UE, không tc): mỗi cấu hình một lượt ngắn, rồi khôi phục. Số đo không dùng.
export ABC_R=$HOME/csf-testbed/results-abc-thu; . $HOME/csf-testbed/abc/goi.sh; mkdir -p $R/saoluu; L=$R/thu.log; exec >$L 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/svc.json ] || { echo DUNG sao luu; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; echo "tệp /data: $(cat $R/saoluu/so-tep)"; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HETTHU' EXIT
t(){ local n=$1; shift; env THU=1 WARM=15 DUR=40 "${@:3}" timeout 1200 bash $A/mot-luot.sh $R/$n $1 $2; echo "$n rc=$?"; cat $R/$n/*.err | grep -E "drain" ; cat $R/$n/cpu-moc.txt | grep -E "^c[01] " | head -10; }
t S1-B0 S1 B0; t S3-B3 S3 B3; t S2-B2 S2 B2; t S1-P S1 P LGWARM=20; t L8-B3 S1 B3 LOADX=8 LGWARM=20
