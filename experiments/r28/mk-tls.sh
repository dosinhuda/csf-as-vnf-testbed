#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# R28 (bài 3): tạo CA và một chứng chỉ cho mỗi CNF (CN = vai trò) trong thư mục $1; không có mật khẩu, khoá chỉ dùng cho testbed.
# Dùng: bash mk-tls.sh <thư mục>   rồi (trên lab) tạo Secret csf-tls-<vai trò> từ ca.crt, <vai trò>.crt, <vai trò>.key.
set -euo pipefail; D=$1; mkdir -p "$D"; cd "$D"; umask 077
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 30 -subj "/CN=csf-ca-r28" -keyout ca.key -out ca.crt 2>/dev/null
for r in regsec dmrsub subnot dmr dmg misc; do
  openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -subj "/CN=$r" -keyout $r.key -out $r.csr 2>/dev/null
  openssl x509 -req -in $r.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 30 -out $r.crt 2>/dev/null; rm $r.csr; done
rm -f ca.key ca.srl; ls
