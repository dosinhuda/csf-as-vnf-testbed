# SPDX-License-Identifier: AGPL-3.0-or-later
# Mô hình độ trễ thao tác ở S8 của R21 (tenant khác t2, t3) với rung pha và mất gói trên WAN.
# Hiệu chỉnh trên W0 (trong mẫu): mỗi thao tác đo ở W0 gồm phần ở edge cộng n lần qua WAN; n = làm tròn((độ trễ W0 - trung vị
# của cùng thao tác ở Qe) / RTT 30.8 ms), lấy cả phân phối n từ các lượt W0 của cùng ô.
# Dự báo W1, W2 (ngoài mẫu): lấy mẫu lại thao tác W0, giữ phần còn lại, thay mỗi lần qua WAN bằng mẫu của netem:
#   trễ 30 ms + rung pha (paretonormal gần đúng) theo thứ tự gói, trong hàng netem chung với dòng ACK nền của lượt tải ảnh
#   (Poisson 350 gói/s từ giây 10 tới giây 80, ước từ policer ACK), cộng 0.8 ms đường truyền;
#   mất gói với xác suất loss, khôi phục sau RTO = 0.231 s (srtt + 200 ms của Linux), gấp đôi nếu mất tiếp.
# Không chỉnh tham số theo kết quả W1, W2. Dùng: python3 mo-hinh-s8.py <thư mục F của testbed-r21b> [json ra]
import csv, glob, json, math, os, random, sys
D = sys.argv[1]; RTT = 0.0308; RTO = 0.231; OPS = ['CIN', 'DIS', 'NOTIFY']; SLO = {'CIN': 100, 'DIS': 200, 'NOTIFY': 50}
PROF = {'W1': (0.005, 0.001), 'W2': (0.010, 0.01)}

def doc(d):
    r = []
    for f in glob.glob(d + '/t[23].csv'):
        for x in csv.reader(open(f)):
            if x and x[0].isdigit(): r.append((int(x[0]), x[1], float(x[3]), x[4]))
    t0 = min(x[0] for x in r); return [x for x in r if x[0] - t0 >= 15000]
def pq(v, q): v = sorted(v); return v[int(q * (len(v) - 1))] if v else None
def pn(rg):
    z = rg.gauss(0, 1); a = 3.0; mean = a / (a - 1); sd = math.sqrt(a / ((a - 1) ** 2 * (a - 2)))
    return 0.75 * z + 0.25 * ((1 / (1 - rg.random()) ** (1 / a) - mean) / sd)
def netem_mau(rg, jit, n=200000):
    # Trễ của gói thăm dò (50 gói/s) trong hàng netem giữ thứ tự, có dòng ACK nền 350 gói/s trong 70 s đầu của mỗi 170 s đo.
    out = []; last = 0.0; t = 0.0
    while len(out) < n:
        bg = (t % 170) < 70; lam = 400 if bg else 50
        t += rg.expovariate(lam); probe = (not bg) or rg.random() < 50 / 400
        d = max(0.0, 0.030 + jit * pn(rg)); tts = max(t + d, last); last = tts
        if probe: out.append(tts - t)
    return out
def mo(rg, W, jit, loss, edge_med, pool):
    res = {}
    for op in OPS:
        v = W[op]; lat = []; bad = 0
        for _ in range(20000):
            ms, ok = rg.choice(v)
            if not ok: bad += 1; continue
            n = max(0, round((ms - edge_med[op]) / (RTT * 1000)))
            x = ms - n * RTT * 1000
            for _ in range(n):
                x += (rg.choice(pool) + 0.0008) * 1000
                k = 0
                while rg.random() < loss: x += RTO * 1000 * 2 ** k; k += 1
            lat.append(x)
        tot = len(lat) + bad
        res[op] = {'p50': round(pq(lat, .5), 2), 'p95': round(pq(lat, .95), 2), 'p99': round(pq(lat, .99), 2),
                   'vi': round(100 * (bad + sum(1 for x in lat if x > SLO[op])) / tot, 2)}
    return res
def do_o(o):
    runs = [d for d in sorted(glob.glob(f'{D}/{o}-r[0-9]')) if 'hong' not in d]; rows = [x for d in runs for x in doc(d)]
    out = {}
    for op in OPS:
        xs = [x for x in rows if x[1] == op]; ok = [x[2] for x in xs if x[3][:1] == '2' and x[2] >= 0]
        out[op] = {'p50': round(pq(ok, .5), 2), 'p95': round(pq(ok, .95), 2), 'p99': round(pq(ok, .99), 2),
                   'vi': round(100 * sum(1 for x in xs if x[3][:1] != '2' or x[2] < 0 or x[2] > SLO[op]) / len(xs), 2)}
    return rows, out
_, qe = do_o('Qe-E'); edge_med = {op: qe[op]['p50'] for op in OPS}
rg = random.Random(1); pools = {k: netem_mau(rg, j) for k, (j, _) in PROF.items()}
KQ = {'edge_med': edge_med}
for cf in ['Qh', 'Ph', 'B3c']:
    rows, m0 = do_o(f'{cf}-W0')
    W = {op: [(x[2], x[3][:1] == '2' and x[2] >= 0) for x in rows if x[1] == op] for op in OPS}
    ncnt = {op: {} for op in OPS}
    for op in OPS:
        for ms, ok in W[op]:
            if ok: n = max(0, round((ms - edge_med[op]) / (RTT * 1000))); ncnt[op][n] = ncnt[op].get(n, 0) + 1
    KQ[cf] = {'W0_do': m0, 'so_lan_qua_WAN': ncnt}
    for k, (j, l) in PROF.items():
        _, md = do_o(f'{cf}-{k}')
        KQ[cf][k] = {'do': md, 'mo_hinh': mo(random.Random(7), W, j, l, edge_med, pools[k])}
    for k in PROF:
        for op in OPS:
            a, b = KQ[cf][k]['do'][op], KQ[cf][k]['mo_hinh'][op]
            print(cf, k, op, 'đo', a, 'mô hình', b)
if len(sys.argv) > 2: json.dump(KQ, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
