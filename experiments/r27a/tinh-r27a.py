# SPDX-License-Identifier: AGPL-3.0-or-later
# Tổng hợp R27A (bài 3, CHO-R27A): gNB, UE và bộ tải trên lab2 so với trên lab, B3 và P, S1 và S2, 5 vòng.
# Theo r27a/QUY-TAC.md: độ trễ theo abc/p99-bang.py (cửa sổ 15-180 s; S2 chỉ tính tenant khác t0),
# hiệu lab2 trừ lab theo cặp trong cùng vòng, khoảng tin cậy bootstrap 95% (10000 lần lấy lại cặp, hạt giống 27),
# tỉ số P trên B3 của CIN p95 ở S1 theo nơi đặt, CPU của CSE theo cgroup từ c0 tới c1.
# Dùng: python3 r27a/tinh-r27a.py results/testbed-r27a/R [json ra]
import glob, importlib.util, json, os, random, statistics as st, sys
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('pb', os.path.join(here, '..', 'abc', 'p99-bang.py')); pb = importlib.util.module_from_spec(spec); spec.loader.exec_module(pb)
R = sys.argv[1]; OPS = ('REG', 'CIN', 'RET', 'DIS', 'NOTIFY')

def cpu(d):
    m = {}
    for l in open(d + '/cpu-moc.txt'):
        c = l.split()
        if c[0] in ('c0', 'c1'): m.setdefault(c[3], {})[c[0]] = (int(c[1]), int(c[4]))
    lo = {k: v for k, v in m.items() if 'c0' in v and 'c1' in v}
    t = max((v['c1'][0] - v['c0'][0]) / 1e3 for v in lo.values())
    return sum((v['c1'][1] - v['c0'][1]) / 1e6 for v in lo.values()) / t

def ci(v, rg):
    b = sorted(st.mean(rg.choice(v) for _ in v) for _ in range(10000)); return b[249], b[9749]

DO, HIEU = {}, {}
rg = random.Random(27)
for sc in ('S1', 'S2'):
    for cf in ('B3', 'P'):
        for noi in ('lab', 'lab2'):
            X = {}
            for d in sorted(glob.glob(f'{R}/{sc}-{cf}-{noi}-r[0-9]')):
                o = pb.run(d, sc); o['cpu lõi'] = cpu(d); X[d[-1]] = o
            DO[f'{sc}-{cf}-{noi}'] = X
        a, b = DO[f'{sc}-{cf}-lab'], DO[f'{sc}-{cf}-lab2']; vong = sorted(set(a) & set(b))
        for k in [f'{op} {s}' for op in OPS for s in ('p95', 'p99', 'viol%')] + (['t0 CIN viol%'] if sc == 'S2' else []) + ['cpu lõi']:
            d = [b[r][k] - a[r][k] for r in vong if k in a[r] and k in b[r]]
            if len(d) < 2: continue
            lo, hi = ci(d, rg)
            HIEU[f'{sc}-{cf} {k}'] = {'lab': round(st.mean(a[r][k] for r in vong), 3), 'lab2': round(st.mean(b[r][k] for r in vong), 3),
                                    'hiệu': round(st.mean(d), 3), 'ci': [round(lo, 3), round(hi, 3)], 'n': len(d)}
TS = {noi: round(st.mean(DO[f'S1-P-{noi}'][r]['CIN p95'] for r in DO[f'S1-P-{noi}']) / st.mean(DO[f'S1-B3-{noi}'][r]['CIN p95'] for r in DO[f'S1-B3-{noi}']), 3) for noi in ('lab', 'lab2')}
for k, v in HIEU.items(): print(f"{k:24} lab {v['lab']:8.3f} lab2 {v['lab2']:8.3f} hiệu {v['hiệu']:+8.3f} [{v['ci'][0]:+.3f},{v['ci'][1]:+.3f}] n={v['n']}")
print('P/B3 CIN p95 S1', TS)
for c, X in DO.items(): print(c, 'n', len(X), 'NOTIFY p95 max', max(x['NOTIFY p95'] for x in X.values()), 'viol% max', round(max(x['NOTIFY viol%'] for x in X.values()), 3))
if len(sys.argv) > 2: json.dump({'do': DO, 'hieu': HIEU, 'p_tren_b3_cin_p95_s1': TS}, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
