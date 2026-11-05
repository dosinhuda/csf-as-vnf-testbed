#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy trên lab: S1 với LOADX 4 và 8, policer chiều lên nới 30 lần (UL_SCALE=30) để đo CSE thay vì policer fabric; B3 và P,
# 3 vòng, tên L<x>-<cfg>u-r<n> (aggregate-vong3.js tính như S1). Ghi "LU DONE" vào chain3.log khi xong.
cd ~/csf-testbed/deploy; R=~/csf-testbed/results3; m() { echo "$(date +%T) $*" >> $R/chain3.log; }
for r in 1 2 3; do for x in 4 8; do for c in "B3 MODE=mono" "P MODE=split"; do
  set -- $c; n="L$x-${1}u-r$r"; shift; [ -f "$R/$n/summary.txt" ] && continue
  for try in 1 2; do m "$n S1 $* FABRIC=on LOADX=$x UL_SCALE=30 (lần $try)"
    env "$@" FABRIC=on LOADX=$x UL_SCALE=30 ./run-exp3.sh "$n" S1 180 > $R/.last3.out 2>&1 && [ -s "$R/$n/summary.txt" ] && break
    m "LỖI $n: $(tail -2 $R/.last3.out | tr "\n" " ")"; [ -d "$R/$n" ] && mv "$R/$n" "$R/$n-failed-$try"; done
done; done; done; m "LU DONE"
