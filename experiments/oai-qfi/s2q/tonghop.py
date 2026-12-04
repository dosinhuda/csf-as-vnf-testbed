# SPDX-License-Identifier: AGPL-3.0-or-later
# Tổng hợp S1, S2 của bộ đo QER (bài 3, R2.3). Đọc csv.gz thô, cửa sổ 15 tới 180s, tenant khác t0 (gộp các tenant trong mỗi lượt).
# So sánh U trừ F theo cặp vòng; khoảng tin cậy 95% bootstrap (10000 lần) của trung bình giữa các lượt.
import gzip,glob,json,os,random,sys
Q=os.path.expanduser(sys.argv[1] if len(sys.argv)>1 else '~/qfi-thu/s2q'); random.seed(1)
def p(a,q): return a[min(len(a)-1,int(q*(len(a)-1)))] if a else float('nan')
def mean(x): return sum(x)/len(x)
def ci(x):
    n=len(x); b=sorted(sum(random.choices(x,k=n))/n for _ in range(10000)); return [b[249],b[9749]]
def path(s,c,m,n,v):
    b=f'{s}-{c}-{m}-n{n}'
    if c=='U' and n==4 and v==9: return f'{Q}/results/{b}-r16'
    if c=='U' and n==16 and v<=5:
        l=sorted(glob.glob(f'{Q}/luu/{b}-r16-*')); return l[v-3] if len(l)==3 else None
    return f'{Q}/results/{b}-r{v}'
def run(d):
    R=[]
    for f in sorted(glob.glob(d+'/t*.csv.gz')):
        for l in gzip.open(f,'rt').read().split('\n')[1:]:
            x=l.split(',')
            if len(x)==5: R.append((int(x[0]),x[1],x[2],float(x[3]),int(x[4])))
    t0=min(r[0] for r in R if r[1]!='NOTIFY'); W=[r for r in R if 15000<=r[0]-t0<180000]; o={}
    for op in('REG','CIN','RET','DIS','NOTIFY'):
        g=[r for r in W if r[1]==op and r[2]!='t0']; ok=sorted(r[3] for r in g if r[3]>=0 and 200<=r[4]<300)
        o[op+'.n']=len(g); o[op+'.p50']=p(ok,.5);o[op+'.p95']=p(ok,.95);o[op+'.p99']=p(ok,.99); o[op+'.fail%']=100*(1-len(ok)/max(1,len(g)))
        if op=='NOTIFY': o['NOTIFY.viol50%']=100*sum(x>50 for x in ok)/max(1,len(ok))
    g=[r for r in W if r[2]=='t0' and r[1] in('CIN','CINF')]; ok=[r for r in g if r[3]>=0 and 200<=r[4]<300]
    o['t0.create/s']=len(ok)/165; o['t0.fail%']=100*(1-len(ok)/max(1,len(g))); return o
D={}
for s in('S1','S2'):
  for m in('mono','split'):
    for n,vs in((4,[2,4,6,8,9,10,11,12,13,14]),(16,[3,4,5,6,7])):
      if n==16 and s=='S1': continue
      for c in('N','F','U'):
        if n==16 and c=='N': continue
        for v in vs: D[s,m,n,c,v]=run(path(s,c,m,n,v))
K=[op+x for op in('REG','CIN','RET','DIS','NOTIFY') for x in('.p50','.p95','.p99','.fail%')]+['NOTIFY.viol50%','t0.create/s','t0.fail%']
J={}
for s,m,n in [('S1','mono',4),('S1','split',4),('S2','mono',4),('S2','split',4),('S2','mono',16),('S2','split',16)]:
    vs=sorted({k[4] for k in D if k[:3]==(s,m,n)}); print(f'\n== {s} {m} {n} UE, {len(vs)} vòng {vs}; số thông báo mỗi lượt ~{D[s,m,n,"F",vs[0]]["NOTIFY.n"]}, DIS ~{D[s,m,n,"F",vs[0]]["DIS.n"]}')
    for k in K:
        r={}
        for c in('N','F','U'):
            if (s,m,n,c,vs[0]) in D: x=[D[s,m,n,c,v][k] for v in vs]; r[c]=[mean(x)]+ci(x)
        d=[D[s,m,n,'U',v][k]-D[s,m,n,'F',v][k] for v in vs]; r['U-F']=[mean(d)]+ci(d); J[f'{s}|{m}|{n}|{k}']=r
        if k.endswith('p50') or (k.endswith('fail%') and all(abs(q[0])<.005 for q in r.values())): continue
        f=lambda q:f'{q[0]:.2f} [{q[1]:.2f},{q[2]:.2f}]'
        fl='' if r['U-F'][1]<=0<=r['U-F'][2] else (' U>F' if r['U-F'][0]>0 else ' U<F')
        print(f'{k:15}',' | '.join(f'{c} {f(q)}' for c,q in r.items()),fl)
json.dump({'tom_tat':J,'luot':{'|'.join(map(str,k)):v for k,v in D.items()}},open(Q+'/results/tonghop.json','w'))
