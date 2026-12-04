#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Dựng bộ đo lại S2 với QER trong UPF (bài 3, R2.3): 16 thuê bao, chính sách lớp, cấu hình UPF bật và tắt QER. Không sudo.
set -e; cd ~/qfi-thu; N=16; Q=s2q; mkdir -p $Q/{pol/pcc_rules,pol/qos_data,pol/policy_decisions,pol/traffic_rules,ue,results}
cp goc/config.yaml $Q/conf-on.yaml; sed -i 's/qos_burst_ms: 400/qos_burst_ms: 500/' $Q/conf-on.yaml; sed 's/enable_qos: yes/enable_qos: no /' $Q/conf-on.yaml > $Q/conf-off.yaml
{ echo "USE oai_db;"; for i in $(seq 0 $((N-1))); do s=$(printf 2089500000009%02d $i); for t in AccessAndMobilitySubscriptionData AuthenticationSubscription SmfSelectionSubscriptionData SessionManagementSubscriptionData; do
 echo "DROP TEMPORARY TABLE IF EXISTS x; CREATE TEMPORARY TABLE x AS SELECT * FROM $t WHERE ueid='208950000000038'; UPDATE x SET ueid='$s'; "; [ $t = AuthenticationSubscription ] && echo "UPDATE x SET supi='$s';"; echo "INSERT INTO $t SELECT * FROM x;"; done; done; } > $Q/zzz-s2q.sql
q(){ printf 'q%s:\n  5qi: %s\n  maxbrUl: %s\n  maxbrDl: %s\n  arp:\n    priorityLevel: %s\n    preemptCap: NOT_PREEMPT\n    preemptVuln: PREEMPTABLE\n  priorityLevel: %s\n' "$@"; }
{ q 0 5 "64 Kbps" "20 Mbps" 1 10; q 0n 5 "20 Mbps" "20 Mbps" 1 10; q 1 8 "32 Kbps" "20 Mbps" 8 80; q 2 3 "48 Kbps" "20 Mbps" 2 30; q 3 9 "16 Kbps" "4 Mbps" 9 90
printf 'qd:\n  5qi: 6\n  arp:\n    priorityLevel: 9\n    preemptCap: NOT_PREEMPT\n    preemptVuln: PREEMPTABLE\n  priorityLevel: 60\n'; } > $Q/pol/qos_data/qos_data.yaml
sed -i "s/^  maxbrDl: 20 Mbps\$/&/; /^q2:/,/^q3:/s/  maxbrDl: 20 Mbps/  maxbrDl: 20 Mbps\n  gbrUl: 32 Kbps\n  gbrDl: 32 Kbps/" $Q/pol/qos_data/qos_data.yaml
p(){ printf '%s:\n  flowInfos:\n    - flowDescription: permit out %s\n      packetFilterUsage: true\n  precedence: %s\n  refQosData:\n    - %s\n' "$1" "$2" $3 $4; }
{ p r0a "6 from any 30081 to assigned" 10 q0; p r0b "6 from any 30082 to assigned" 11 q0; p r1 "6 from any 30085 to assigned" 12 q1; p r2 "6 from any 30083 to assigned" 13 q2; p r3 "6 from any 30084 to assigned" 14 q3; p r0n "6 from any to assigned 9000" 15 q0n; p rd "ip from any to any" 10000 qd; } > $Q/pol/pcc_rules/pcc_rules.yaml
for i in $(seq 0 $((N-1))); do s=$(printf 2089500000009%02d $i); printf 'd%s:\n  supi_imsi: "%s"\n  pcc_rules:\n' $i $s; for r in rd r0a r0b r1 r2 r3 r0n; do echo "    - $r"; done; sed "s/imsi-208950000000038/imsi-$s/" ueransim/ue.yaml > $Q/ue/ue$i.yaml; done > $Q/pol/policy_decisions/policy_decision.yaml
sed -e "s#\./policies#./$Q/pol#g" -e "s#\./conf/config.yaml#./$Q/conf-cur.yaml#g" -e "s#\(- ./database/zz-qfi.sql.*\)#\1\n            - ./$Q/zzz-s2q.sql:/docker-entrypoint-initdb.d/zzz-s2q.sql#" docker-compose.yaml > dc-s2q.yaml
cp $Q/conf-on.yaml $Q/conf-cur.yaml; grep -n "s2q" dc-s2q.yaml
