#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Chuỗi vòng 3 của bài báo 3 trên máy lab (run-exp3.sh, mỗi lần DUR giây, mặc định 180). Chạy tiếp được: lần nào đã có summary.txt
# thì bỏ qua; lần lỗi thử lại một lần, lần hỏng đổi tên -failed-<n>. PHASES chọn pha (mặc định "A C D F E G"). Kết quả và nhật ký:
# ~/csf-testbed/results3/, chain3.log.
#   A  S1, S4, S6 với Q (pool), PT (split + tcp), QT (pool + tcp): 10 vòng; B3 và P chạy lại 5 vòng để đối chiếu với vòng 2
#   C  S3 lớp DMG: P và B3 với DMG_MODE police-ack và shape, 5 vòng
#   D  S1 với LOADX 2, 4, 8 cho B3 và P (hiệu chỉnh và dự báo), 5 vòng
#   F  SM (migration ở giây 60, DUR 120): P chuyển dmr, P chuyển misc, B3 chuyển cse-mono, Q chuyển dmrsub; 5 vòng
#   E  độ nhạy quota ở S4, S6 (P): SUBNOT/DMR 0.2/0.4 (E1), 0.4/0.2 (E2), REGSEC 0.1 SUBNOT 0.35 DMR 0.35 (E3); 5 vòng
#   G  8 và 16 tenant ở S1, S2 cho B3 và P (ue-extra.sh up 16 trước); 5 vòng
#   B8 S8 cho pool (cần netem 30 ms trên lab2, do p3-v3-driver.sh trên máy điều khiển đặt): Qe ở edge, Qh với DMG và MISC trên node2; 10 vòng
#   N3 ba máy, không netem: P3n = split với SUBNOT, DMG trên node3, DMR, MISC trên node2, REGSEC trên node1; P trên node1 làm mốc; S1, S2; 5 vòng
set -u
cd ~/csf-testbed/deploy; R=~/csf-testbed/results3; L=$R/chain3.log; mkdir -p $R
DUR=${DUR:-180}; PHASES=${PHASES:-"A C D F E G"}
m() { echo "$(date +%T) $*" >> $L; }
declare -A CFG=( [B3]="MODE=mono FABRIC=on" [P]="MODE=split FABRIC=on" [Q]="MODE=pool FABRIC=on"
  [PT]="MODE=split FABRIC=on CSF_TRANSPORT=tcp CSF_BATCH=1" [QT]="MODE=pool FABRIC=on CSF_TRANSPORT=tcp CSF_BATCH=1" )
S4X="CTRL=1 UL_SCALE=30"; S6X="S6_OP=CIN S6_RATE=6 S6_SUBS=40 NOTIFY_FAIR=1"
run() { # tên, kịch bản, thời lượng, biến môi trường...
  local name=$1 sc=$2 dur=$3; shift 3; local envs="$*"
  [ "$sc" = S4 ] && envs="$envs $S4X"; [ "$sc" = S6 ] && envs="$envs $S6X"
  [ -f "$R/$name/summary.txt" ] && return 0
  for try in 1 2; do
    m "$name $sc $envs (lần $try)"
    env $envs ./run-exp3.sh "$name" "$sc" "$dur" > $R/.last3.out 2>&1 && [ -s "$R/$name/summary.txt" ] && return 0
    m "LỖI $name: $(tail -2 $R/.last3.out | tr '\n' ' ')"
    [ -d "$R/$name" ] && mv "$R/$name" "$R/$name-failed-$try"
    grep -q "chưa gắn" $R/.last3.out && { bash ue-restart.sh >> $L 2>&1; [ -x ./ue-extra.sh ] && ./ue-extra.sh up 16 >> $L 2>&1; }
  done
}
m "BẮT ĐẦU chuỗi vòng 3: pha $PHASES, $DUR s"
for ph in $PHASES; do
  case $ph in
  A) for r in $(seq 1 10); do for sc in S1 S4 S6; do
       for c in Q PT QT; do run "$sc-$c-r$r" $sc $DUR ${CFG[$c]}; done
       [ $r -le 5 ] && for c in B3 P; do run "$sc-$c-r$r" $sc $DUR ${CFG[$c]}; done
     done; done;;
  C) for r in $(seq 1 5); do for dm in police-ack shape; do for c in P B3; do
       run "S3-$c-$dm-r$r" S3 $DUR ${CFG[$c]} DMG_MODE=$dm; done; done; done;;
  D) for r in $(seq 1 5); do for x in 2 4 8; do for c in B3 P; do
       run "L$x-$c-r$r" S1 $DUR ${CFG[$c]} LOADX=$x; done; done; done;;
  F) for r in $(seq 1 5); do
       run "SM-P-dmr-r$r" SM 120 ${CFG[P]} MIG_CNF=dmr
       run "SM-P-misc-r$r" SM 120 ${CFG[P]} MIG_CNF=misc
       run "SM-B3-r$r" SM 120 ${CFG[B3]}
       run "SM-Q-dmrsub-r$r" SM 120 ${CFG[Q]} MIG_CNF=dmr
     done;;
  E) for r in $(seq 1 5); do for sc in S4 S6; do
       run "$sc-E1-r$r" $sc $DUR ${CFG[P]} CPU_SUBNOT=200m CPU_DMR=400m
       run "$sc-E2-r$r" $sc $DUR ${CFG[P]} CPU_SUBNOT=400m CPU_DMR=200m
       run "$sc-E3-r$r" $sc $DUR ${CFG[P]} CPU_REGSEC=100m CPU_SUBNOT=350m CPU_DMR=350m
     done; done;;
  G) ./ue-extra.sh up 16 >> $L 2>&1
     for r in $(seq 1 5); do for n in 8 16; do for sc in S1 S2; do for c in B3 P; do
       run "$sc-$c-T$n-r$r" $sc $DUR ${CFG[$c]} TENANTS=$n; done; done; done; done;;
  B8) for r in $(seq 1 10); do
       run "S8-Qe-r$r" S8 $DUR ${CFG[Q]}
       run "S8-Qh-r$r" S8 $DUR ${CFG[Q]} PLACE=dmg=node2,misc=node2
     done;;
  N3) for r in $(seq 1 5); do for sc in S1 S2; do
       run "$sc-P3n-r$r" $sc $DUR ${CFG[P]} PLACE=subnot=node3,dmg=node3,dmr=node2,misc=node2,regsec=node1
       run "$sc-Pn1-r$r" $sc $DUR ${CFG[P]}
     done; done;;
  esac
  m "PHA $ph xong"
done
sudo fabric/tc-fabric2.sh clear >> $L 2>&1
m "CHAIN3 DONE"
