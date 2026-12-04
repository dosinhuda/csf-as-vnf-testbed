#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Thử R28 bằng quyền thường (không UE, không tc): TLS trong cụm, thu hồi giao và mất với đệm 5 s, 2 lần mỗi điều kiện; rồi khôi phục. Số đo không dùng.
export R28_R=$HOME/csf-testbed/results-r28-thu; . $HOME/csf-testbed/r28/goi.sh; mkdir -p $R/saoluu; L=$R/thu.log; exec >$L 2>&1
$K get deploy cse-mono -o json | python3 -c "import json,sys;d=json.load(sys.stdin);d.pop('status',None);M=d['metadata'];d['metadata']={k:M[k] for k in('name','namespace','labels') if k in M};print(json.dumps(d))" > $R/saoluu/cse-mono.json && $K get svc -o json > $R/saoluu/svc.json && $K exec deploy/cse-mono -- tar cf - -C /data . > $R/saoluu/data.tar && [ -s $R/saoluu/cse-mono.json ] && [ -s $R/saoluu/svc.json ] || { echo DUNG sao luu; exit; }
tar tf $R/saoluu/data.tar | grep -cv '/$' > $R/saoluu/so-tep; echo "tệp /data: $(cat $R/saoluu/so-tep)"; touch $R/DACHAM; trap 'bash $A/khoiphuc.sh; echo HETTHU' EXIT
T=$(mktemp -d); bash $A/mk-tls.sh $T/c; for r in regsec dmrsub dmg misc; do $K create secret generic csf-tls-$r --from-file=ca.crt=$T/c/ca.crt --from-file=tls.crt=$T/c/$r.crt --from-file=tls.key=$T/c/$r.key --dry-run=client -o yaml | $K apply -f - && $K label secret csf-tls-$r r28=tls --overwrite; done; rm -rf $T
$K create configmap csf-cse-code-r28 --from-file=csf-cse.js=$A/csf-cse-r28.js --dry-run=client -o yaml | $K apply -f -
for x in mat:1 giao:0; do ten=${x%%:*}; dr=${x#*:}
  $K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true >/dev/null
  CM=csf-cse-code-r28 MODE=pool PLACE= CSF_TRANSPORT=tcp CSF_TLS=1 ACCESS_TTL=5 POLICY_DROP=$dr bash $A/csf-cse8-r28.sh | $K apply -f - >/dev/null
  for d in regsec dmrsub dmg misc; do $K rollout status deploy $d --timeout=300s; done; sleep 5
  curl -s -m 5 -o /dev/null -w "HTTP %{http_code}\n" http://192.168.250.1:30083/cse-in -H 'X-M2M-Origin: CAdmin' -H 'X-M2M-RI: r' -H 'X-M2M-RVI: 3'
  node $A/thu-hoi.js --host 192.168.250.1 --reg 30081 --dmr 30083 --ttl 5 --n 2 --seed 7 --tag $ten-5 --out $R/$ten.jsonl; cat $R/$ten.jsonl
  curl -s -m 5 "$(csfurl regsec)/metrics" | python3 -c "import json,sys;d=json.load(sys.stdin);print('regsec r28',d['r28'],'calls',d['calls'])"
  curl -s -m 5 "$(csfurl dmr)/metrics" | python3 -c "import json,sys;d=json.load(sys.stdin);print('dmrsub r28',d['r28'],'calls',d['calls'])"; done
