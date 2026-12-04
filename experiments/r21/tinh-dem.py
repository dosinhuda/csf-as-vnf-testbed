# SPDX-License-Identifier: AGPL-3.0-or-later
# Tính gói mất theo chặng cho phần D của R21. Dùng: python3 tinh-dem.py <results-r21d/out> [json ra]
import glob, json, os, re, sys
def doc(f):
    k = {}; sec = None; ifc = None; lines = open(f, errors='replace').read().splitlines(); i = 0
    while i < len(lines):
        L = lines[i]
        if L.startswith('## '): sec = L[3:].strip(); k[sec] = {}; i += 1; continue
        m = re.match(r'^\d+: ([^:@]+)[@:]', L)
        if m: ifc = m.group(1)
        if 'RX:' in L and ifc and i + 1 < len(lines):
            v = lines[i + 1].split(); k[sec][ifc + '.rx'] = int(v[1]); k[sec][ifc + '.rxdrop'] = int(v[3])
        if 'TX:' in L and ifc and i + 1 < len(lines):
            v = lines[i + 1].split(); k[sec][ifc + '.tx'] = int(v[1]); k[sec][ifc + '.txdrop'] = int(v[3])
        m = re.match(r'^(Tcp|Udp|TcpExt|Ip): (\d.*)$', L)
        if m and i > 0 and lines[i - 1].startswith(m.group(1) + ':'):
            for a, b in zip(lines[i - 1].split()[1:], m.group(2).split()): k[sec][m.group(1) + '.' + a] = int(b)
        i += 1
    return k
def tang(a, b): return {s: {x: b[s][x] - a[s].get(x, 0) for x in b[s]} for s in b if s in a}
KQ = {}
for d in sorted(glob.glob(sys.argv[1] + '/*')):
    t, s = d + '/dem-truoc.txt', d + '/dem-sau.txt'
    if 'hong' in d or not (os.path.exists(t) and os.path.exists(s)): continue
    D = tang(doc(t), doc(s)); g = lambda sec, x: D.get(sec, {}).get(x, 0)
    ue = ['ue-t%d' % i for i in range(4)]
    r = {'vao_UPF': g('host', 'core.tx'), 'ra_UPF': g('host', 'access.rx'),
         # ueransim dùng mạng của máy (host network): gNB nhận đúng gói ra khỏi UPF trên access, gửi qua cầu uenet tới eth0 của UE.
         'udp_may_loi': g('ueransim', 'Udp.InErrors') + g('ueransim', 'Udp.RcvbufErrors'),
         'UE_nhan': sum(g(u, 'eth0.rx') for u in ue), 'UE_tun': sum(g(u, 'uesimtun0.rx') for u in ue),
         'UE_udp_loi': sum(g(u, 'Udp.InErrors') + g(u, 'Udp.RcvbufErrors') for u in ue),
         'bo_giao_dien': sum(g('host', i + d) for i in ('core', 'access') for d in ('.rxdrop', '.txdrop')) + sum(g(u, i + d) for u in ue for i in ('eth0', 'uesimtun0') for d in ('.rxdrop', '.txdrop'))}
    r['mat_UPF'] = r['vao_UPF'] - r['ra_UPF']; r['mat_gNB'] = r['ra_UPF'] - r['UE_nhan']; r['mat_UE'] = r['UE_nhan'] - r['UE_tun']
    r['tcp_UE_phat_lai_nhan'] = sum(g(u, 'TcpExt.TCPDSACKRecv') for u in ue)  # để so, không dùng để kết luận
    KQ[os.path.basename(d)] = r; print(os.path.basename(d), r)
if len(sys.argv) > 2: json.dump(KQ, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
