#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Đo bù (lib2.sh đã sửa lỗi tcset đè biến r): 4 UE vòng 11 tới 14 đủ N, F, U; 16 UE vòng 6, 7 F và U. Đợi loạt chính xong.
until grep -q XONGCHINH ~/qfi-thu/s2q/results/chinh.log && ! pgrep -f "chinh[.]sh" >/dev/null; do sleep 20; done
. ~/qfi-thu/s2q/lib2.sh
blk(){ local v=$2 m s c; core $1 $3 || { sleep 10; core $1 $3 || { echo "LOI core $1 vong $v"; return; }; }
 for m in mono split; do for s in $5; do for c in $4; do n=$s-$c-$m-n$3-r$v; cse $m; echo "$n pid $(docker inspect -f '{{.State.StartedAt}}' $(docker ps -q --filter name=qfi-cse) | tr '\n' ' ')" >> $R/cse-start.log; tcset $c $3; load $n $s $3 180; echo "$(date +%T) $n $(zcat $R/$n/*.gz | wc -l)"; done; done; done; }
for v in 11 12 13 14; do
 if [ $((v%2)) = 1 ]; then blk off $v 4 "N F" "S1 S2"; blk on $v 4 U "S1 S2"; else blk on $v 4 U "S2 S1"; blk off $v 4 "F N" "S2 S1"; fi; done
blk off 6 16 F S2; blk on 6 16 U S2; blk on 7 16 U S2; blk off 7 16 F S2
echo XONGBU
