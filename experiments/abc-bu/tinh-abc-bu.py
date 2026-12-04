# SPDX-License-Identifier: AGPL-3.0-or-later
import os,re,csv,glob,statistics as st,collections,math,hashlib
R='/Volumes/Daeun/SCIENCE_RESEARCH_2026_10_22_LUUTRU/_lab-data/lab-abc-2026-12-01/results-abc/'
def pct(x,p):
    x=sorted(x); return x[min(len(x)-1,max(0,math.ceil(p*len(x))-1))] if x else float('nan')
BU='/Volumes/Daeun/SCIENCE_RESEARCH_2026_10_22_LUUTRU/_lab-data/lab-abc-bu-2026-12-04/results-abc-bu/'
def thay(d):
    for k in ('A/S1-P-r3','B/L8u-c-r1'):
        if d.endswith(k): return BU+k
    return d
def cpu(d):
    d=thay(d)
    m=collections.defaultdict(float)
    ts={}
    for l in open(d+'/cpu-moc.txt'):
        a=l.split(); m[a[0]]+=int(a[4]); ts.setdefault(a[0],int(a[1]))
    return (m['c1']-m['c0'])/1e6/((ts['c1']-ts['c0'])/1e3)*1000 # mCPU
def lat(d,ten):
    d=thay(d)
    r=collections.defaultdict(list);f=0;n=0
    for t in ten:
        rows=list(csv.DictReader(open(f'{d}/t{t}.csv')))
        t0=min(int(x['t_send_ms']) for x in rows)
        for x in rows:
            s=(int(x['t_send_ms'])-t0)/1000
            if 15<=s<180:
                n+=1
                if x['status'][:1]=='2': r[x['op']].append(float(x['latency_ms']))
                else:f+=1
    return r,f,n
def miss(d):
    d=thay(d); return [int(re.search(r'chưa tới (\d+)',open(f'{d}/t{i}.err').read()).group(1)) for i in range(4)]
def ms(x): return f'{st.mean(x):.2f}±{st.stdev(x):.2f}' if len(x)>1 else str(x)
print('A'); r=[]
for v in range(1,6):
    b=cpu(R+f'A/S1-B3-r{v}');p=cpu(R+f'A/S1-P-r{v}'); r.append(p/b); print(v,round(b,2),round(p,2),round(p/b,3))
print('tỉ lệ (r3 đo bù)',ms(r))
for P,keys,N in(('B',[f'{s}-{x}' for s in('S1','L8u') for x in'abc'],5),('C',[f'{s}-{c}' for s in('S1','S2','S3') for c in('B0','B2','B3','P')],10)):
  print(P,'CIN p50/p95, NOTIFY p95, CPU m, lỗi%, chưa tới (trung bình theo lượt)')
  for k in keys:
    A=collections.defaultdict(list)
    for v in range(1,N+1):
        d=R+f'{P}/{k}-r{v}'
        ten=[0,1,2,3] if 'S2' not in k and 'S3' not in k else ([1,2,3] if 'S2' in k else [2,3])
        q,f,n=lat(d,ten); A['c50'].append(pct(q['CIN'],.5));A['c95'].append(pct(q['CIN'],.95));A['n95'].append(pct(q['NOTIFY'],.95))
        A['cpu'].append(cpu(d));A['f'].append(100*f/n);A['m'].append(miss(d))
    M=A.pop('m'); print(k,*[f'{a} {ms(x)}' for a,x in A.items()],'chưa tới theo tenant',[sum(y[i] for y in M) for i in range(4)],'lượt có thiếu',sum(any(y) for y in M))

