# SPDX-License-Identifier: AGPL-3.0-or-later
import csv,gzip,glob,statistics as st,sys
q=lambda a,p:sorted(a)[int(p*(len(a)-1))]
def m(d,all_):
  R=[]
  for f in glob.glob(d+'/t[0-9]*.csv.gz'):
    for r in csv.reader(gzip.open(f,'rt')):
      if len(r)>=5 and r[0].isdigit():R.append((int(r[0]),r[1],r[2],float(r[3]),int(r[4])))
  t0=min(r[0] for r in R if r[1]!='NOTIFY');o={}
  for op in('REG','CIN','RET','DIS','NOTIFY'):
    v=[r[3] for r in R if r[1]==op and 15<=(r[0]-t0)/1e3<180 and (all_ or r[2]!='t0') and r[3]>=0 and 200<=r[4]<300];o[op]=q(v,.95)
  return o
P='s2q/results/'
V=[2,4,6,8,9,10,11,12,13,14]
D=lambda s,c,mo,v:P+f'{s}-{c}-{mo}-n4-r{16 if c=="U" and v==9 else v}'
for s in('S1','S2'):
  for mo in('mono','split'):
    X={c:[m(D(s,c,mo,v),s=='S1') for v in V] for c in'NFU'};print(s,mo,{c:round(st.mean(x['NOTIFY'] for x in X[c]),2) for c in X},'|U-F| lớn nhất',max((round(abs(st.mean(u[o]-f[o] for u,f in zip(X['U'],X['F']))),3),o) for o in('REG','CIN','RET','DIS','NOTIFY')))
for mo,(a,b,c) in(('mono',('0417','0433','0449')),('split',('0420','0436','0452'))):
  F=[m(P+f'S2-F-{mo}-n16-r{v}',False) for v in(3,4,5,6,7)];U=[m(f's2q/luu/S2-U-{mo}-n16-r16-{x}',False) for x in(a,b,c)]+[m(P+f'S2-U-{mo}-n16-r{v}',False) for v in(6,7)]
  print('n16',mo,len(U),'F',round(st.mean(x['NOTIFY'] for x in F),2),'U',round(st.mean(x['NOTIFY'] for x in U),2))
