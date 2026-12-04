# SPDX-License-Identifier: AGPL-3.0-or-later
import csv,glob,json,os,re,statistics as st,collections
V3='paper3-testbed/results/testbed-vong3'
LOAI='/Volumes/Daeun/SCIENCE_RESEARCH_2026_10_22_LUUTRU/_lab-data/lab-vong3-loai-2026-11-04/SM-P-dmr-r3-failed-1'
def doc(d):
    r=[]
    for f in glob.glob(d+'/t*.csv'):
        for x in csv.DictReader(open(f)):
            try:r.append((int(x['t_send_ms']),x['op'],x['tenant'],float(x['latency_ms'] or 0),x['status']))
            except ValueError:r.append((int(x['t_send_ms']),x['op'],x['tenant'],0,x['status']))
    return r
if __name__=='__main__':
  g=collections.defaultdict(list)
  for d in sorted(glob.glob(V3+'/SM-*'))+[LOAI]:
    m=json.load(open(d+'/mig.json')) if os.path.exists(d+'/mig.json') else {}
    r=doc(d); t0=m.get('t0') or m.get('tStart') or m.get('t_move') or m.get('start') 
    if not t0: print(d,m); continue
    post=[x for x in r if x[0]>=t0]
    ok=[x for x in post if x[4].startswith('2')]
    bad=[x for x in post if not x[4].startswith('2')]
    mx=max(ok,key=lambda x:x[3]); w=[x for x in ok if x[0]<t0+30000]; mw=max(w,key=lambda x:x[3])
    o={}
    print(os.path.basename(d),'n',len(post),'het',round((max(x[0] for x in r)-t0)/1e3,1),'loi',[(x[1],x[2],x[4],round(x[3]),round((x[0]-t0)/1e3,1)) for x in bad],'max30',mw[3],mw[1],'max',mx[3],mx[1],round((mx[0]-t0)/1e3,1))
    if 'failed' not in d: g[os.path.basename(d).rsplit('-r',1)[0]].append((len(bad),{p:max([x[3] for x in ok if x[1]==p],default=0) for p in('REG','CIN','RET','DIS','NOTIFY')},mw[3],len(post)))
  for k,v in g.items(): print(k,'loi',sum(x[0] for x in v),'n',sum(x[3] for x in v),{p:(round(st.mean(x[1][p] for x in v),1),max(x[1][p] for x in v)) for p in v[0][1]},'max30 lon nhat',max(x[2] for x in v))
  print('--- CIN 201 so với NOTIFY')
  for d in sorted(glob.glob(V3+'/SM-*'))+[LOAI]+sorted(glob.glob('paper3-testbed/results/testbed-vong2/S7-*')):
    r=doc(d); c=sum(x[1]=='CIN' and x[4]=='201' for x in r); n=sum(x[1]=='NOTIFY' for x in r)
    if c!=n: print(os.path.basename(d),'CIN',c,'NOTIFY',n)
  print('--- S7 toàn lượt')
  for d in sorted(glob.glob('paper3-testbed/results/testbed-vong2/S7-*')):
    r=doc(d); s=min(x[0] for x in r); bad=[x for x in r if not x[4].startswith('2')]
    print(os.path.basename(d),'n',len(r),'loi',len(bad),'sau50s',len([x for x in bad if x[0]-s>50000]),'sau95s',[(x[1],x[2],x[4],round((x[0]-s)/1e3,1)) for x in bad if x[0]-s>93000],'DNL',collections.Counter((x[1],x[4]) for x in bad).most_common(4))
