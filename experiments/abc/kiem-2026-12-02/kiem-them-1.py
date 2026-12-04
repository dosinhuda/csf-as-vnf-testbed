# SPDX-License-Identifier: AGPL-3.0-or-later
import json,sys,glob,re,statistics as st,collections;sys.path.insert(0,'../abc')
import importlib;K=importlib.import_module('kiem-bang-con-lai');rows,good,q=K.rows,K.good,K.q
D=lambda b,c:sorted(d for d in glob.glob(f'{b}/{c}-r*') if re.search(c+r'-r\d+$',d))
v2,v3='testbed-vong2','testbed-vong3'
print('S4 B3 CIN trễ/lỗi 15-60s từng lượt');tot=0
for d in D(v3,'S4-B3'):
  R=rows(d);t0=min(r[0] for r in R if r[1]!='NOTIFY');s=[r for r in R if r[1]=='CIN' and 15<=(r[0]-t0)/1e3<60];b=[r for r in s if not good(r) or r[3]>100];print('  ',d[-5:],len(b),len(s),b[:3])
print('L4-B3 CPU',[round(K.run(d,'L4')['cpu CPU'],2) for d in D(v3,'L4-B3')])
for c in('S8-Pha','S8-Qha'):print(c,'node1',[round(K.run(d,'S8')['cpu node1'],3) for d in D(v3,c)])
print('S7 gap',[(c,round(st.mean(K.run(d,'S7')['khoảng CIN s'] for d in D(v2,c)),4)) for c in('S7-P','S7-B2')])
ev=[]
for c in('S4-P','S4-PT','S4-Q','S4-QT','S4-E1','S4-E2','S4-E3'):
  n=0;burst=collections.Counter();x=[]
  for d in D(v3,c):
    R=rows(d);t0=min(r[0] for r in R if r[1]!='NOTIFY');seen=set()
    try:
      for l in open(d+'/ctrl.jsonl'):
        j=json.loads(l)
        if j.get('ev')=='scale':
          x.append(j['applied_ms'])
          if 15<=(j['t']-t0)/1e3<45:seen.add(j['cnf'])
    except FileNotFoundError:pass
    for k in seen:burst[k]+=1
  print(c,'resize',len(x),'lượt có resize trong đợt',dict(burst),'/',len(D(v3,c)));ev+= x if c in('S4-P','S4-PT','S4-Q','S4-QT') else []
print('resize P,PT,Q,QT',len(ev),'trung vị',st.median(ev),min(ev),max(ev))
def cpu(d,role):
  for l in open(d+'/metrics.jsonl'):
    j=json.loads(l)
    if j.get('m') and j['role']==role:return j['m']['cpu_ms']/1e3
print('S6-P subnot',st.mean(cpu(d,'subnot') for d in D(v3,'S6-P')),'S4 regsec',{c:round(st.mean(cpu(d,'regsec') for d in D(v3,c)),2) for c in('S4-P','S4-E3')})
print('P3n S1',{r:round(st.mean(cpu(d,r) for d in D(v3,'S1-P3n')),2) for r in('regsec','dmr','misc','subnot','dmg')})
print('S2 DIS p95',{c:round(st.mean(K.run(d,'S2')['DIS p95'] for d in D(v3,c)),3) for c in('S2-Pn1','S2-P3n')})
for c in('L4-B3u','L4-Pu','L8-B3u','L8-Pu'):print(c,'NOTIFY trễ%',round(st.mean(K.run(d,'L8')['NOTIFY viol%'] for d in D(v3,c)),3))
A={c:K.cell(v2,c) for c in('S2-B0','S2-B3','S2-P')}
for op in('REG','CIN','RET','DIS','NOTIFY'):print(op,'B0/B3',round(A['S2-B0'][op+' p95'][0]/A['S2-B3'][op+' p95'][0],1),'P/B3',round(A['S2-P'][op+' p95'][0]/A['S2-B3'][op+' p95'][0],2),'B0 p50',round(A['S2-B0'][op+' p50'][0],1))
for c in('S4-B2','S4-P','S6-B3','S6-P','S1-P','S1-B3'):
  X=K.cell(v2,c);print('vong2',c,X['n'],{k:round(X[k][0],2) for k in('đợt CIN viol%','NOTIFY p95','CIN p95','cpu CPU') if k in X})
X=K.cell(v2,'S7-B3')
print(open(D(v3,'L4-B3')[0]+'/tc-police.txt').read()[:700])
