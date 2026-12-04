#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R13: thêm gỡ acme-r13 và trả cả cổng (targetPort) của Service, vì lượt ACME đổi targetPort sang 8080.
# Trả lại dịch vụ oneM2M như trước loạt đo. Chỉ làm khi loạt này đã sao lưu và đã chạm (tệp DACHAM). Người dùng thường.
set -u; . "$(dirname "$0")/goi.sh"; [ -e $R/DACHAM ] || { echo "chưa chạm gì"; exit 0; }
$K delete deploy regsec subnot dmr dmg misc cse-mono acme-r13 --ignore-not-found --wait=true; $K delete configmap acme-r13-ini --ignore-not-found
$K apply -f $R/saoluu/cse-mono.json
python3 - "$R/saoluu/svc.json" <<'P' > $R/saoluu/lenh-svc.sh
import json,sys,shlex
for s in json.load(open(sys.argv[1]))['items']:
  n=s['metadata']['name']
  if n.split('-csf')[0] in('regsec','subnot','dmr','dmg','misc'): print('kubectl -n onem2m patch svc',n,'--type=merge -p',shlex.quote(json.dumps({'spec':{'selector':s['spec']['selector'],'ports':s['spec']['ports']}})))
P
bash $R/saoluu/lenh-svc.sh; $K rollout status deploy cse-mono --timeout=180s
if [ "$(cat $R/saoluu/so-tep 2>/dev/null || echo 0)" -gt 0 ]; then  # /data không rỗng: chép lại rồi cho container nạp lại nhật ký
  $K exec -i deploy/cse-mono -- tar xf - -C /data < $R/saoluu/data.tar && $K exec deploy/cse-mono -- kill 1; sleep 5; $K rollout status deploy cse-mono --timeout=180s; fi
$K get deploy,pods -o wide; rm -f $R/DACHAM; echo "ĐÃ KHÔI PHỤC dịch vụ"
