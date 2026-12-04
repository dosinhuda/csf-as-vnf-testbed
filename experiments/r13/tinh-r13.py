# SPDX-License-Identifier: AGPL-3.0-or-later
# Tổng hợp R13 (bài 3, CHO-R13): ACME làm CSE nguyên khối đối chứng, S1 và S2 x A0, A3, B3, P, 5 vòng.
# Độ trễ và vi phạm của tenant khác theo đúng định nghĩa Bảng VII (abc/p99-bang.py: cửa sổ 15-180 s, S2 bỏ t0),
# CPU theo cgroup của pod từ mốc c0 tới c1 (cộng mọi pod của lượt), số lần bị giới hạn CPU (nr_throttled),
# trung bình theo lượt và khoảng tin cậy bootstrap 95% (10000 lần lấy lại lượt, hạt giống 13).
# Lượt chồng apt-daily (S2-A3-r2, 14:28:58) bị loại khỏi bảng chính; lượt đo bù S2-A3-r6 (17:32, r13bu) thay vào. Bảng phụ giữ mọi lượt.
# Dùng: python3 r13/tinh-r13.py results/testbed-r13/R [json ra]
import glob, importlib.util, json, os, random, re, statistics as st, sys
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('pb', os.path.join(here, '..', 'abc', 'p99-bang.py')); pb = importlib.util.module_from_spec(spec); spec.loader.exec_module(pb)
R = sys.argv[1]; LOAI = {'S2-A3-r2': 'apt-daily 14:28:58 trong cửa sổ đo'}

def cpu(d):
    m = {}
    for l in open(d + '/cpu-moc.txt'):
        c = l.split()
        if c[0] in ('c0', 'c1'): m.setdefault(c[3], {})[c[0]] = (int(c[1]), int(c[4]), int(c[5]))
    lo = [v for v in m.values() if 'c0' in v and 'c1' in v]
    s = sum((v['c1'][1] - v['c0'][1]) / 1e6 for v in lo); t = max((v['c1'][0] - v['c0'][0]) / 1e3 for v in lo)
    return s / t, sum(v['c1'][2] - v['c0'][2] for v in lo)

def ci(v, rg=random.Random(13)):
    if len(v) < 2: return (v[0], v[0]) if v else (float('nan'),) * 2
    b = sorted(st.mean(rg.choice(v) for _ in v) for _ in range(10000)); return b[249], b[9749]

def bang(bo):
    out = {}
    for sc in ('S1', 'S2'):
        for cf in ('A0', 'A3', 'B3', 'P'):
            D = [d for d in sorted(glob.glob(f'{R}/{sc}-{cf}-r[0-9]')) if not (bo and os.path.basename(d) in LOAI)]
            X = []
            for d in D:
                o = pb.run(d, sc); o['cpu lõi'], o['throttled'] = cpu(d)
                o['chưa tới'] = sum(int(x) for f in glob.glob(d + '/t[0-3].err') for x in re.findall(r'chưa tới (\d+)', open(f).read()))
                o['_set'] = sum(open(f).read().count('setup AE 201, CNT 201, SUB 201') for f in glob.glob(d + '/t[0-3].err')); o['_T'] = 4
                X.append(o)
            o = {'n': len(X), 'lượt': [os.path.basename(d) for d in D], 'thiết lập thiếu': [os.path.basename(d) for d, x in zip(D, X) if x['_set'] != x['_T']]}
            for k in sorted({k for x in X for k in x if k[0] != '_'}):
                v = [x[k] for x in X if k in x and x[k] == x[k]]
                if v: m = st.mean(v); lo, hi = ci(v); o[k] = [round(m, 3), round(lo, 3), round(hi, 3), round(min(v), 3), round(max(v), 3)]
            out[f'{sc}-{cf}'] = o
    return out

KQ = {'loai': LOAI, 'chinh': bang(True), 'du_5_luot': bang(False)}
for c, o in KQ['chinh'].items():
    g = lambda k: o.get(k, [float('nan')] * 3)
    print(f"{c:7} n={o['n']} REG p95 {g('REG p95')[0]:7.2f} p99 {g('REG p99')[0]:7.2f} vi {g('REG viol%')[0]:5.2f}% | CIN p95 {g('CIN p95')[0]:7.2f} p99 {g('CIN p99')[0]:7.2f} vi {g('CIN viol%')[0]:5.2f}% | "
          f"NOT p95 {g('NOTIFY p95')[0]:7.2f} p99 {g('NOTIFY p99')[0]:7.2f} vi {g('NOTIFY viol%')[0]:5.2f}% | CPU {g('cpu lõi')[0]:.3f} [{g('cpu lõi')[1]:.3f},{g('cpu lõi')[2]:.3f}] thr {g('throttled')[0]:.0f}"
          + (f" | t0 CIN vi {g('t0 CIN viol%')[0]:.1f}%" if c.startswith('S2') else '') + f" | chưa tới {g('chưa tới')[0]:.0f}")
if len(sys.argv) > 2: json.dump(KQ, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
