#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Trả lại dịch vụ oneM2M như trước loạt đo. Chỉ làm khi loạt này đã sao lưu và đã chạm (tệp DACHAM). Người dùng thường.
set -u
# goc.sh gọi không kèm R28_R: lấy phần đang chạy từ /run/r28-p3/bin/phan (sửa 2026-12-02, sau khi phần A bỏ sót bước này).
[ -n "${R28_R:-}" ] || { p=$(cat /run/r28-p3/bin/phan 2>/dev/null) && [[ $p =~ ^[A]$ ]] && export R28_R=$HOME/csf-testbed/results-r28; }
. "$(dirname "$0")/goi.sh"; [ -e $R/DACHAM ] || { echo "chưa chạm gì"; exit 0; }
$K delete deploy regsec subnot dmr dmg misc dmrsub cse-mono --ignore-not-found --wait=true
$K apply -f $R/saoluu/cse-mono.json
python3 - "$R/saoluu/svc.json" <<'P' > $R/saoluu/lenh-svc.sh
import json,sys,shlex
for s in json.load(open(sys.argv[1]))['items']:
  n=s['metadata']['name']
  if n.split('-csf')[0] in('regsec','subnot','dmr','dmg','misc'): print('kubectl -n onem2m patch svc',n,'--type=merge -p',shlex.quote(json.dumps({'spec':{'selector':s['spec']['selector']}})))
P
bash $R/saoluu/lenh-svc.sh; $K rollout status deploy cse-mono --timeout=180s
if [ "$(cat $R/saoluu/so-tep 2>/dev/null || echo 0)" -gt 0 ]; then  # /data không rỗng: chép lại rồi cho container nạp lại nhật ký
  $K exec -i deploy/cse-mono -- tar xf - -C /data < $R/saoluu/data.tar && $K exec deploy/cse-mono -- kill 1; sleep 5; $K rollout status deploy cse-mono --timeout=180s; fi
$K delete secret -l r28=tls --ignore-not-found
$K get deploy,pods -o wide; rm -f $R/DACHAM; echo "ĐÃ KHÔI PHỤC dịch vụ"
