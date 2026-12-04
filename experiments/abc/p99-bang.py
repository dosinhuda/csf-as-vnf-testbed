# SPDX-License-Identifier: AGPL-3.0-or-later
# p99 cho Bảng VII, IX, XII (CHO-P99): bản sao kiem-bang-con-lai.py thêm p99, cùng cửa sổ, cùng định nghĩa phân vị. Chạy từ paper3-testbed/results.
import csv,glob,json,os,re,sys,statistics as st,collections
SLO=dict(REG=100,NOTIFY=50,CIN=100,RET=100,DIS=200)
WIN=dict(S1=(15,180),S2=(15,180),S3=(10,180),S4=(5,180),S6=(15,180),S7=(15,180),S8=(10,180),L2=(15,180),L4=(15,180),L8=(15,180),SM=(15,120))
q=lambda a,p:sorted(a)[int(p*(len(a)-1))] if a else float('nan')
good=lambda r:r[3]>=0 and 200<=r[4]<300
def rows(d):
  o=[]
  for f in glob.glob(d+'/t[0-9]*.csv'):
    for r in csv.reader(open(f)):
      if len(r)>=5 and r[0].isdigit():o.append((int(r[0]),r[1],r[2],float(r[3]),int(r[4])))
  return o
def run(d,sc):
  R=rows(d);t0=min(r[0] for r in R if r[1]!='NOTIFY');a,b=WIN[sc];T=sorted({r[2] for r in R});o={}
  G=[t for t in T if t!='t0'] if sc in('S2','S6') else ['t2','t3'] if sc in('S3','S8') else T
  W=[r for r in R if a<=(r[0]-t0)/1000<b and r[2] in G]
  for op in('REG','CIN','RET','DIS','NOTIFY'):
    s=[r for r in W if r[1]==op];g=[r[3] for r in s if good(r)]
    if s:o[op+' p50']=q(g,.5);o[op+' p95']=q(g,.95);o[op+' p99']=q(g,.99);o[op+' viol%']=100*sum(not good(r) or r[3]>SLO[op] for r in s)/len(s)
  f=[r for r in R if r[1]=='FW']
  if f:o['FW xong%']=100*sum(r[3]>=0 for r in f)/len(f);o['FW tb s']=st.mean([r[3] for r in f if r[3]>=0] or [float('nan')])/1000
  if sc=='S4':
    for op in('CIN','NOTIFY'):
      s=[r for r in R if r[1]==op and 15<=(r[0]-t0)/1000<60];o['đợt '+op+' viol%']=100*sum(not good(r) or r[3]>SLO[op] for r in s)/len(s)
  if sc=='S2':
    s=[r for r in W if 0];f0=[r for r in R if r[2]=='t0' and a<=(r[0]-t0)/1000<b and r[1]=='CIN'];o['t0 CIN viol%']=100*sum(not good(r) or r[3]>100 for r in f0)/max(1,len(f0))
  if os.path.exists(d+'/metrics.jsonl'):
    node={};pod=d+'/pods.txt'
    if os.path.exists(pod):
      for l in open(pod).read().splitlines()[1:]:
        c=l.split()
        if len(c)>6:node[c[0].split('-')[0]]=c[6]
    tot=collections.Counter()
    for l in open(d+'/metrics.jsonl'):
      try:j=json.loads(l)
      except Exception:continue
      if j.get('m'):tot[node.get(j['role'],node.get('cse','?'))]+=j['m']['cpu_ms']/1000;tot['CPU']+=j['m']['cpu_ms']/1000
    for k,v in tot.items():o['cpu '+k]=v
  if os.path.exists(d+'/mig.json'):
    m=json.load(open(d+'/mig.json'));o['mig ready ms']=m['ready_ms'];w=[r for r in R if m['t0']-2000<=r[0]<m['t0']+30000]
    o['mig lỗi']=sum(not good(r) for r in w if r[1] in SLO);o['mig 404']=sum(r[4]==404 and r[1]=='RET' and r[0]>=m['t0'] for r in w)
    for op in SLO:o['mig max '+op]=max([r[3] for r in w if r[1]==op and good(r)] or [float('nan')])
  if os.path.exists(d+'/fault.json'):
    tf=json.load(open(d+'/fault.json'))['t'];w=[r for r in R if tf-2000<=r[0]<tf+30000];o['lỗi REG+CIN+RET']=sum(not good(r) for r in w if r[1] in('REG','CIN','RET'));o['lỗi mọi op']=sum(not good(r) for r in w if r[1] in SLO)
    g=sorted(r[0] for r in w if r[1]=='CIN' and good(r));o['khoảng CIN s']=max(b-a for a,b in zip(g,g[1:]))/1000
  su=open(d+'/setup.log').read() if os.path.exists(d+'/setup.log') else ''
  o['_set']=len(re.findall(r'setup AE 201, CNT 201, SUB 201',su));o['_T']=len(T);return o
def cell(base,c,alt=False):
  D=sorted(glob.glob(f'{base}/{c}-r*'));D=[d for d in D if re.search(re.escape(c)+r'-r\d+$',d)];ten={os.path.basename(d) for d in D}
  for d in sorted(glob.glob(f'{base}/{c}-r*-failed-1')):
    n=os.path.basename(d)[:-9]
    if n not in ten:D.append(base+'/'+n+('-failed-2' if n=='S2-B2-r1' else '-failed-1'))
  sc=c.split('-')[0];X=[run(d,sc) for d in D];o={'n':len(X),'thiết lập thiếu':[os.path.basename(d) for d,x in zip(D,X) if x['_set']!=x['_T']]}
  for k in sorted({k for x in X for k in x if k[0]!='_'}):
    v=[x[k] for x in X if k in x and x[k]==x[k]]
    if v:o[k]=(st.mean(v),min(v),max(v))
  return o
if __name__=='__main__':
  v2,v3='testbed-vong2','testbed-vong3';OUT={}
  for b,c in [(v2,f'{s}-{x}') for s in('S2','S3','S7') for x in('B0','B3','B2','P')]+[(v2,'S8-B3e'),(v2,'S8-B3c')]+[(v3,c) for c in sorted({re.sub(r'-r\d+$','',os.path.basename(d)) for d in glob.glob(v3+'/*-r[0-9]*') if re.match(r'.*/(S\d|L\d|SM)-',d)})]:
    OUT[b[-5:]+' '+c]=cell(b,c)
  json.dump(OUT,open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
