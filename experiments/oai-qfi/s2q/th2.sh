# SPDX-License-Identifier: AGPL-3.0-or-later
. ~/qfi-thu/s2q/lib.sh
core off 4; cse mono; tcset F 4; load thu-F-mono S2 4 45; tcset N 4; load thu-N-mono S2 4 45
core on 16; cse mono; tcset U 16; load thu-U16-mono S2 16 45; docker stats --no-stream --format '{{.Name}} {{.CPUPerc}}' qfi-upf qfi-ugnb
