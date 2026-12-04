#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Tiến trình root của loạt R12 (bài 3, 16 tới 64 tenant; sao từ R13, thêm UE ue-x4 tới ue-x63 và số tenant cho tc). Chạy từ bản sao root sở hữu ở /run/r12-p3/bin, do r12.sh dựng bằng systemd-run.
# Chỉ nhận sáu lệnh, đối số kiểm bằng biểu thức chính quy:
#   dk dat|tra|xem           điều kiện máy (dieu-kien-do.sh)
#   tc on|off|clear 1|30 N   tc trên giao diện core (tc-fabric2.sh)
#   tcstat                   số đếm tc, chỉ đọc
#   uex up                   dựng ue-x4 tới ue-x63 (ue-x.sh); khi trả máy thì gỡ
#   ue 0..63                 IP và tuyến của UE trong không gian mạng của nó
#   ns 0..63 <tệp>           chạy tệp trong không gian mạng của UE BẰNG NGƯỜI DÙNG THƯỜNG, không còn đặc quyền
# Mọi phép đo (do.sh) cũng chạy bằng người dùng thường (setpriv, no-new-privs).
set -u; B=/run/r12-p3; U=$1; GI=$2; H=$3; export PATH=/usr/sbin:/usr/bin:/sbin:/bin
haquyen(){ setpriv --reuid="$U" --regid="$GI" --clear-groups --no-new-privs --inh-caps=-all env HOME="$H" "$@"; }
ten(){ if [ "$1" -lt 4 ]; then echo ue-t$1; else echo ue-x$1; fi; }
chan(){ local p; p=$(docker inspect -f '{{.State.Pid}}' "$(ten $1)") && [[ $p =~ ^[1-9][0-9]*$ ]] && echo "$p"; }
tra(){ [ -e $B/datra ] && return; touch $B/datra; trap '' INT TERM HUP
  [ -n "${DO:-}" ] && { kill -TERM -- "-$DO" 2>/dev/null; sleep 3; kill -KILL -- "-$DO" 2>/dev/null; }
  jobs -p | xargs -r kill 2>/dev/null
  haquyen bash "$B/bin/khoiphuc.sh" >> $B/goc.log 2>&1
  [ -e $B/uex-len ] && bash $B/bin/ue-x.sh down 64 >> $B/goc.log 2>&1
  bash $B/bin/tc-fabric2.sh clear >> $B/goc.log 2>&1
  [ -f /var/tmp/dieu-kien-do.cu ] && sh $B/bin/dieu-kien-do.sh tra >> $B/goc.log 2>&1
  sh $B/bin/dieu-kien-do.sh xem >> $B/goc.log; echo "$(date '+%F %T') ĐÃ TRẢ điều kiện máy, tc, dịch vụ" >> $B/goc.log
  haquyen cp $B/goc.log "$H/csf-testbed/results-r12/goc.log"; }
[ "${4:-}" = chitra ] && { tra; exit 0; }
trap tra EXIT; trap 'exit 1' INT TERM HUP
exec 9<>$B/vao
setsid setpriv --reuid="$U" --regid="$GI" --clear-groups --no-new-privs --inh-caps=-all env HOME="$H" bash $B/bin/do.sh 9<&- </dev/null >/dev/null 2>&1 & DO=$!
xl(){ case "$v" in
  dk) [[ $a =~ ^(dat|tra|xem)$ ]] && sh $B/bin/dieu-kien-do.sh "$a";;
  tc) [[ $a =~ ^(on|off|clear)$ && $b =~ ^(1|30)$ && $x =~ ^(4|16|32|64)$ ]] && UL_SCALE=$b DMG_MODE=police TENANTS=$x bash $B/bin/tc-fabric2.sh "$a";;
  tcstat) tc -s class show dev core; tc -s filter show dev core parent ffff: | grep -E 'police|Sent|dropped' || true;;
  uex) [[ $a = up ]] && touch $B/uex-len && bash $B/bin/ue-x.sh up 64;;
  ue) [[ $a =~ ^([0-9]|[1-5][0-9]|6[0-3])$ ]] && P=$(chan "$a") && nsenter -t "$P" -n ip route replace 192.168.250.0/24 dev uesimtun0 && nsenter -t "$P" -n ip -4 -o addr show uesimtun0 | awk '{print $4}' | cut -d/ -f1;;
  *) echo "lệnh lạ"; false;; esac; }
echo "$(date '+%F %T') bắt đầu, do.sh pid $DO" > $B/goc.log
while kill -0 $DO 2>/dev/null; do
  id=; IFS=' ' read -r -t 5 -u 9 id v a b x || continue
  [[ $id =~ ^[0-9]{10,30}$ ]] || continue
  if [ "$v" = ns ]; then
    ( if [[ $a =~ ^([0-9]|[1-5][0-9]|6[0-3])$ && $b =~ ^/[A-Za-z0-9_./-]+$ ]] && P=$(chan "$a"); then
        nsenter -t "$P" -n setpriv --reuid="$U" --regid="$GI" --clear-groups --no-new-privs --inh-caps=-all --bounding-set=-all env HOME="$H" bash "$b" 9<&- > $B/ra/$id.txt 2>&1; rc=$?
      else echo "đối số sai" > $B/ra/$id.txt; rc=2; fi; echo $rc > $B/ra/$id.tam; mv $B/ra/$id.tam $B/ra/$id.rc ) 9<&- &
  else xl > $B/ra/$id.txt 2>&1; rc=$?; echo $rc > $B/ra/$id.tam; mv $B/ra/$id.tam $B/ra/$id.rc; fi
done
