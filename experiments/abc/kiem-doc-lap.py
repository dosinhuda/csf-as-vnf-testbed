# SPDX-License-Identifier: AGPL-3.0-or-later
import json,glob,os,re,statistics as st,csv,random,hashlib,collections,datetime as dt
R='/Volumes/Daeun/SCIENCE_RESEARCH_2026_10_22_LUUTRU/_lab-data/lab-abc-2026-12-01/results-abc/'
T=os.path.dirname(os.path.abspath(__file__))  # chạy từ thư mục paper3-testbed
o=json.load(open('results/testbed-vong2/aggregate-vong2.json'));n=json.load(open(T+'/aggregate-C.json'))
print('SO SANH (cu | C) mean [lo,hi]')
for s,g in(('S1','all'),('S2','others'),('S3','others')):
  for op in('REG','CIN','RET','DIS','NOTIFY'):
    for m in('p50','p95','viol','fail'):
      if m in('p50',) and op not in('CIN','NOTIFY'):continue
      r=[]
      for c in('B0','B3','B2','P'):
        a,b=o[s][c][f'{g}|{op}'][m],n[s][c][f'{g}|{op}'][m]
        r.append(f"{a['mean']:.3f}[{a['lo']},{a['hi']}]|{b['mean']:.3f}[{b['lo']},{b['hi']}] n{b['n']}")
      if m in('fail','viol') and all(x[:5]=='0.000' and '|0.000' in x for x in r):continue
      print(s,op,m,' ; '.join(r))
for c in('B0','B3','B2','P'):
  for k in('done','mean_s'): a,b=o['S3'][c]['updated|FW'][k],n['S3'][c]['updated|FW'][k];print('FW',c,k,a['mean'],b['mean'],b['lo'],b['hi'])
  for s in('S1','S2','S3'):print('cpu cu',s,c,round(sum(v['mean'] for v in o[s][c]['cpu'].values()),2))
def runs():return sorted(glob.glob(R+'[ABC]/*'))
bad=collections.Counter();CP={};miss=collections.defaultdict(list)
for d in runs():
  k=d[len(R):]
  e=''.join(open(d+f'/t{i}.err').read() for i in range(4))
  if e.count('setup AE 201, CNT 201, SUB 201')!=4:bad['setup']+=1
  x=re.findall(r'thành công (\d+), NOTIFY nhận (\d+), chưa tới (\d+), đợi ([\d.]+)',e);
  if len(x)!=4:print('drain?',k,e)
  miss[k]=[tuple(map(float,y)) for y in x]
  m=collections.defaultdict(dict)
  for l in open(d+'/cpu-moc.txt'):
    a=l.split()
    if a[2]=='cgroup':m[a[0]][a[3]]=(int(a[1]),int(a[4]))
  dt_={p:(m['c1'][p][0]-m['c0'][p][0])/1e3 for p in m['c0']}
  if any(abs(v-165)>1 for v in dt_.values()):bad['cuaso']+=1;print(k,dt_)
  CP[k]=sum((m['c1'][p][1]-m['c0'][p][1])/1e3/dt_[p] for p in m['c0'])
  def dk(f):
    t=open(d+'/'+f).read();return re.findall(r'governor +(.*)',t),dict((a,(b,int(c))) for a,b,c in re.findall(r'^(\w+) tắt=(\d).*?vào=(\d+)',t,re.M))
  a,b=dk('dieukien-truoc.txt'),dk('dieukien-sau.txt')
  want='schedutil' if '/B/' in '/'+k and '-c-' in k else 'performance'
  if not all(len(z[0])==1 and z[0][0].strip()=='28 '+want+';' for z in(a,b)):bad['gov']+=1;print(k,a[0],b[0])
  dl={c:b[1][c][1]-a[1][c][1] for c in('C1E','C3','C6')}
  if want=='performance' and(any(dl.values()) or any(z[1][c][0]!='1' for z in(a,b) for c in dl)):bad['cstate']+=1;print(k,dl)
  if any(' node1' not in l for l in open(d+'/uid.txt')):bad['node']+=1
print('LUOT',len(CP),dict(collections.Counter(k[0] for k in CP)),'loi',dict(bad))
print('sha',hashlib.sha256(open(R+'../abc/csf-cse-p3.js','rb').read()).hexdigest()[:8])
r=[CP[f'A/S1-P-r{v}']/CP[f'A/S1-B3-r{v}'] for v in range(1,6)];s=r[:2]+r[3:];print('A',[round(x,3) for x in r],st.mean(s),st.stdev(s))
for s in('S1','S2','S3'):
  for c in('B0','B3','B2','P'):
    v=[CP[f'C/{s}-{c}-r{i}'] for i in range(1,11)];print('CPU',s,c,round(st.mean(v),2),round(st.stdev(v),2))
  v=[CP[f'C/{s}-P-r{i}']/CP[f'C/{s}-B3-r{i}'] for i in range(1,11)];print('P/B3',s,round(st.mean(v),3),round(st.stdev(v),3))
v=[CP[f'C/S1-P-r{i}']/CP[f'C/S1-B3-r{i}'] for i in range(1,11)];print('S1 cap',[round(x,2) for x in v])
for k,z in miss.items():
  if any(y[2] for y in z) and not k.startswith('C/S2-'):print('thieu ngoai S2',k,z)
for c in('B0','B3','B2','P'):
  for i in range(1,11):
    z=miss[f'C/S2-{c}-r{i}']
    if any(y[2] for y in z):print('S2',c,i,[(int(a),int(b),int(x),w) for a,b,x,w in z])
# B
def q(a,p):a=sorted(a);return a[int(p*(len(a)-1))]
for k in('S1','L8u'):
  for x in'abc':
    p5=[];cp=[]
    for v in range(1,6):
      if (k,x,v)==('L8u','c',1):continue
      d=R+f'B/{k}-{x}-r{v}';rows=[y for f in glob.glob(d+'/t?.csv') for y in csv.DictReader(open(f))]
      t0=min(int(y['t_send_ms']) for y in rows if y['op']!='NOTIFY')
      lw=60 if False else 0
      p5.append(q([float(y['latency_ms']) for y in rows if y['op']=='CIN' and y['status'][0]=='2' and 15<=(int(y['t_send_ms'])-t0)/1e3<180],.5));cp.append(CP[f'B/{k}-{x}-r{v}'])
    print('B',k,x,len(p5),round(st.mean(p5),3),round(st.mean(cp),2))
