#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy trên lab (do p3-v3-driver-b8a.sh gọi): S8 với DMG_MODE=police-ack cho Qe, Qh, Ph, ghi "B8A DONE" vào chain3.log khi xong.
cd ~/csf-testbed/deploy; R=~/csf-testbed/results3; m() { echo "$(date +%T) $*" >> $R/chain3.log; }
  for r in $(seq 1 ${RUNS:-5}); do
    for c in "Qe MODE=pool" "Qh MODE=pool PLACE=dmg=node2,misc=node2" "Ph MODE=split PLACE=dmg=node2,misc=node2"; do
      set -- $c; n="S8-${1}a-r$r"; shift; [ -f "$R/$n/summary.txt" ] && continue
      for try in 1 2; do m "$n S8 $* FABRIC=on DMG_MODE=police-ack (lần $try)"
        env "$@" FABRIC=on DMG_MODE=police-ack ./run-exp3.sh "$n" S8 180 > $R/.last3.out 2>&1 && [ -s "$R/$n/summary.txt" ] && break
        m "LỖI $n: $(tail -2 $R/.last3.out | tr "\n" " ")"; [ -d "$R/$n" ] && mv "$R/$n" "$R/$n-failed-$try"; done
    done; done; m "B8A DONE"
