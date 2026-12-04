#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# S2 trên lõi OAI với NOTIFY_FAIR=0 (khớp loạt gốc). 4 UE: 10 vòng N, F, U x mono, split. 16 UE: 5 vòng F, U. Máy: performance, C1E/C3/C6 tắt.
. ~/qfi-thu/s2q/lib3.sh; mkdir -p $R
net(){ awk '/enp7s0:/{print $2,$10}' /proc/net/dev; }
blk(){ local v=$2 m c n; core $1 $3 || { sleep 10; core $1 $3 || { echo "LOI core $1 vong $v"; return; }; }
 for m in ${5:-mono split}; do for c in $4; do n=S2-$c-$m-n$3-r$v; cse $m; tcset $c $3; a=$(net); load $n S2 $3 ${T:-180}; b=$(net)
  { docker inspect -f '{{.Name}} {{.State.StartedAt}} {{range .Config.Env}}{{.}} {{end}}' $(docker ps -q --filter name=qfi-cse); echo "mang truoc $a sau $b"; $Q/dk.sh; } > $R/$n/dieukien.txt 2>&1
  echo "$(date +%T) $n $(zcat $R/$n/*.gz | wc -l) tep $(ls $R/$n/*.gz | wc -l)"; done; done; }
if [ "$1" = thu ]; then R=$Q/results-fair0-thu; mkdir -p $R; T=45; blk off 0 4 "N F" mono; blk on 0 4 U "mono split"; echo XONGTHU; exit; fi
for v in 1 2 3 4 5 6 7 8 9 10; do
 if [ $((v%2)) = 1 ]; then blk off $v 4 "N F"; blk on $v 4 U; else blk on $v 4 U; blk off $v 4 "F N"; fi; echo "vong $v: $(ls -d $R/S2-*-n4-r* | wc -l) thu muc"; done
for v in 1 2 3 4 5; do if [ $((v%2)) = 1 ]; then blk off $v 16 F; blk on $v 16 U; else blk on $v 16 U; blk off $v 16 F; fi; done
echo "n16: $(ls -d $R/S2-*-n16-r* | wc -l)"; echo XONGFAIR0
