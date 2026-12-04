# SPDX-License-Identifier: AGPL-3.0-or-later
# Tổng hợp R12 (bài 3, CHO-R12): S1 tải danh định, B3 và P ở 4, 16, 32, 64 tenant, Q ở 64 tenant, 5 vòng.
# Độ trễ và tỉ lệ trễ quá SLO theo abc/p99-bang.py (cửa sổ 15-180 s, mọi tenant), CPU và nr_throttled theo cgroup từ c0 tới c1,
# trung bình theo lượt, khoảng tin cậy bootstrap 95% (10000 lần lấy lại lượt, hạt giống 13).
# So với mô hình (QUY-TAC.md): tỉ lệ p95 ở N tenant so với 4 tenant cùng cấu hình; tỉ lệ trễ quá SLO ở 64 tenant.
# Dùng: python3 r12/tinh-r12.py results/testbed-r12/R results/calibration-vong3.json [json ra]
import glob, importlib.util, json, os, random, re, statistics as st, sys
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('pb', os.path.join(here, '..', 'abc', 'p99-bang.py')); pb = importlib.util.module_from_spec(spec); spec.loader.exec_module(pb)
R, CAL = sys.argv[1], json.load(open(sys.argv[2])); LOAI = {}
OPS = ('REG', 'CIN', 'RET', 'NOTIFY')

def cpu(d):
    m = {}
    for l in open(d + '/cpu-moc.txt'):
        c = l.split()
        if c[0] in ('c0', 'c1'): m.setdefault(c[3], {})[c[0]] = (int(c[1]), int(c[4]), int(c[5]))
    lo = {k: v for k, v in m.items() if 'c0' in v and 'c1' in v}
    t = max((v['c1'][0] - v['c0'][0]) / 1e3 for v in lo.values())
    o = {'cpu lõi': sum((v['c1'][1] - v['c0'][1]) / 1e6 for v in lo.values()) / t}
    for k, v in lo.items(): o['thr ' + k] = v['c1'][2] - v['c0'][2]; o['cpu ' + k] = (v['c1'][1] - v['c0'][1]) / 1e6 / t
    return o

def ci(v, rg=random.Random(13)):
    if len(v) < 2: return (v[0], v[0]) if v else (float('nan'),) * 2
    b = sorted(st.mean(rg.choice(v) for _ in v) for _ in range(10000)); return b[249], b[9749]

def o_cell(cf, T):
    D = [d for d in sorted(glob.glob(f'{R}/S1-{cf}-T{T}-r[0-9]')) if os.path.basename(d) not in LOAI]
    X = []
    for d in D:
        o = pb.run(d, 'S1'); o.update(cpu(d))
        e = [open(f).read() for f in glob.glob(d + '/t[0-9]*.err')]
        o['chưa tới'] = sum(int(x) for s in e for x in re.findall(r'chưa tới (\d+)', s))
        o['_set'] = sum(s.count('setup AE 201, CNT 201, SUB 201') for s in e); o['_T'] = T
        X.append(o)
    o = {'n': len(X), 'lượt': [os.path.basename(d) for d in D], 'thiết lập thiếu': [os.path.basename(d) for d, x in zip(D, X) if x['_set'] != x['_T']]}
    for k in sorted({k for x in X for k in x if k[0] != '_'}):
        v = [x[k] for x in X if k in x and x[k] == x[k]]
        if v: m = st.mean(v); lo, hi = ci(v); o[k] = [round(m, 3), round(lo, 3), round(hi, 3), round(min(v), 3), round(max(v), 3)]
    return o

DO = {f'{cf}-T{T}': o_cell(cf, T) for cf, T in [(c, t) for c in ('B3', 'P') for t in (4, 16, 32, 64)] + [('Q', 64)]}
# Mô hình: 4 tenant lấy ở dòng S1 của phần hiệu chỉnh, 8 tới 128 tenant ở phần ngoại suy.
MH = {}
for r in CAL['rows']:
    if r['label'] == 'S1' and r['stat'] in ('p95', 'viol'): MH.setdefault(f"{r['cfg']}-T4", {})[f"{r['op']} {r['stat']}"] = r['predicted']
for e in CAL['extrapolation']:
    MH[f"{e['cfg']}-T{e['T']}"] = {f'{op} {s}': e[op][s] for op in OPS for s in ('p95', 'viol')}
SS = {}
for cf in ('B3', 'P'):
    for T in (16, 32, 64):
        for op in OPS:
            k = f'{op} p95'; d4, dN = DO[f'{cf}-T4'][k][0], DO[f'{cf}-T{T}'][k][0]; m4, mN = MH[f'{cf}-T4'][k], MH[f'{cf}-T{T}'][k]
            SS[f'{cf}-T{T} {op}'] = {'đo N/4': round(dN / d4, 3), 'mô hình N/4': round(mN / m4, 3), 'sai số tỉ lệ': round((mN / m4) / (dN / d4) - 1, 3)}
KQ = {'loai': LOAI, 'do': DO, 'mo_hinh': MH, 'so_sanh': SS}
g = lambda o, k: o.get(k, [float('nan')] * 3)
for c, o in DO.items():
    thr = ' '.join(f"{k[4:]} {o[k][0]:.0f}" for k in sorted(o) if k.startswith('thr '))
    print(f"{c:7} n={o['n']} thiếu={o['thiết lập thiếu']} | " + ' | '.join(f"{op[:3]} p95 {g(o, op + ' p95')[0]:7.2f} [{g(o, op + ' p95')[1]:.2f},{g(o, op + ' p95')[2]:.2f}] p99 {g(o, op + ' p99')[0]:7.2f} vi {g(o, op + ' viol%')[0]:5.2f}%" for op in ('CIN', 'NOTIFY'))
          + f" | CPU {g(o, 'cpu lõi')[0]:.3f} | thr {thr} | chưa tới {g(o, 'chưa tới')[0]:.0f}")
for k, v in SS.items(): print(k, v)
if len(sys.argv) > 3: json.dump(KQ, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
