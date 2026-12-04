#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chạy thử: 16 UE, QER bật, S1 và S2 với mono và split, 40 s; rồi F.
. ~/qfi-thu/s2q/lib.sh
core on 4; for m in mono split; do cse $m; tcset U 4; load thu-U-$m S2 4 45; tcset F 4; load thu-Fon-$m S1 4 45; done
core off 16; cse mono; tcset F 16; load thu-F16 S2 16 45; tcset N 16; load thu-N16 S2 16 45; echo XONGTHU
