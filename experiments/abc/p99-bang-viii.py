# SPDX-License-Identifier: AGPL-3.0-or-later
# p99 cho Bảng VIII (CHO-P99): cùng hàm pct, cửa sổ 15 tới 180s và tenant như tinh-abc.py, loạt C, 10 lượt mỗi ô.
import csv,math,statistics as st,collections,sys
R=sys.argv[1] if len(sys.argv)>1 else '/Volumes/Daeun/SCIENCE_RESEARCH_2026_10_22_LUUTRU/_lab-data/lab-abc-2026-12-01/results-abc/'
def pct(x,p):
    x=sorted(x); return x[min(len(x)-1,max(0,math.ceil(p*len(x))-1))] if x else float('nan')
def lat(d,ten):
    r=collections.defaultdict(list)
    for t in ten:
        rows=list(csv.DictReader(open(f'{d}/t{t}.csv'))); t0=min(int(x['t_send_ms']) for x in rows)
        for x in rows:
            s=(int(x['t_send_ms'])-t0)/1000
            if 15<=s<180 and x['status'][:1]=='2': r[x['op']].append(float(x['latency_ms']))
    return r
for s in ('S2','S3'):
  for c in ('B0','B3','B2','P'):
    A=collections.defaultdict(list)
    for v in range(1,11):
      q=lat(R+f'C/{s}-{c}-r{v}',[1,2,3] if s=='S2' else [2,3])
      for op in ('REG','CIN','NOTIFY'):
        if q[op]: A[op+' p95'].append(pct(q[op],.95)); A[op+' p99'].append(pct(q[op],.99))
    print(s,c,' '.join(f'{k}:{st.mean(v):.1f}' for k,v in A.items()))
