# SPDX-License-Identifier: AGPL-3.0-or-later
# Độ trễ của tenant gây tải t0 trong S2 (bổ sung cho tonghop.py): cùng cửa sổ, vòng và cách chọn mẫu thành công.
import gzip,glob,os,sys,io,contextlib
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'tonghop.py')).read().split('D={}')[0]; exec(src)
for m in('mono','split'):
  for n,vs in((4,[2,4,6,8,9,10,11,12,13,14]),(16,[3,4,5,6,7])):
    for op in('CIN','CINF','RET','REG','NOTIFY'):
      for q in(.5,.95,.99):
        r={}
        for c in('N','F','U'):
            if c=='N' and n==16: continue
            r[c]=[]
            for v in vs:
                R=[]
                for l in gzip.open(path('S2',c,m,n,v)+'/t0.csv.gz','rt').read().split('\n')[1:]:
                    x=l.split(',')
                    if len(x)==5: R.append((int(x[0]),x[1],float(x[3]),int(x[4])))
                t0=min(a[0] for a in R if a[1]!='NOTIFY')
                ok=sorted(a[2] for a in R if a[1]==op and 15000<=a[0]-t0<180000 and a[2]>=0 and 200<=a[3]<300); r[c].append(p(ok,q))
        d=[u-f for u,f in zip(r['U'],r['F'])]
        print(m,n,op,q,' '.join(f'{c} {mean(x):.0f}' for c,x in r.items()),f'U-F {mean(d):.0f} [{ci(d)[0]:.0f},{ci(d)[1]:.0f}]')
