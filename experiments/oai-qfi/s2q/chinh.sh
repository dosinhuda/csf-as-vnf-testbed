#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Loạt chính: 10 vòng, 4 UE, {N,F (QER tắt), U (QER bật)} x {mono = B3 hoặc B0, split = P hoặc B2} x {S1,S2}, 180 s; rồi 5 vòng 16 UE S2 với F và U.
. ~/qfi-thu/s2q/lib.sh
blk(){ # on|off, vòng, số UE, các cấu hình, các kịch bản
 core $1 $3 || { sleep 10; core $1 $3 || { echo "LOI core $1 vong $2"; return; }; }
 for m in mono split; do for s in $5; do for c in $4; do cse $m; tcset $c $3; load $s-$c-$m-n$3-r$2 $s $3 180; echo "$(date +%T) $s-$c-$m-n$3-r$2 $(zcat $R/$s-$c-$m-n$3-r$2/*.gz | wc -l)"; done; done; done; }
for r in 1 2 3 4 5 6 7 8 9 10; do
 if [ $((r%2)) = 1 ]; then blk off $r 4 "N F" "S1 S2"; blk on $r 4 U "S1 S2"; else blk on $r 4 U "S2 S1"; blk off $r 4 "F N" "S2 S1"; fi; done
for r in 1 2 3 4 5; do blk off $r 16 F S2; blk on $r 16 U S2; done
echo XONGCHINH
