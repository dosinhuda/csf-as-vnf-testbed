#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chờ p3-chain.sh xong rồi chạy lại các lần bị ghi LỖI trong chain.log (cùng biến môi trường như trong chuỗi).
# Thư mục của lần lỗi được đổi tên thành <tên>-failed, không xoá.
set -u
cd ~/csf-testbed/deploy; R=~/csf-testbed/results2; L=$R/chain.log
while ! grep -q "CHAIN-P3 DONE" $L; do sleep 30; done
for name in $(grep -o "LỖI [^:]*" $L | awk "{print \$2}" | sort -u); do
  envs=$(grep -E "^[0-9:]+ $name " $L | head -1 | cut -d" " -f3-)
  sc=${name%%-*}; echo "$(date +%T) chạy lại $name $envs" >> $L
  [ -d "$R/$name" ] && mv "$R/$name" "$R/$name-failed"
  env $envs ./run-exp2.sh "$name" "$sc" 60 > $R/.last.out 2>&1 || echo "$(date +%T) LỖI LẦN 2 $name" >> $L
done
sudo fabric/tc-fabric2.sh clear >/dev/null 2>&1
echo "$(date +%T) RERUN DONE" >> $L
