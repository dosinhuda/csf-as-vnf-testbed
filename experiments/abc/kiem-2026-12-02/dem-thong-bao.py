# SPDX-License-Identifier: AGPL-3.0-or-later
import csv,sys,glob,os,re,collections
R=sys.argv[1];G=collections.defaultdict(list)
for d in sorted(glob.glob(R+'/*')):
 m=re.match(r'(.+)-r\d+(-failed-1)?$',os.path.basename(d))
 if not m:continue
 try:
  x=[]
  for f in sorted(glob.glob(d+'/t[0-9]*.csv')):
   a=b=0
   for r in csv.DictReader(open(f)):
    if r['op'] in('CIN','CINF') and r['status'][:1]=='2':a+=1
    elif r['op']=='NOTIFY':b+=1
   x.append((a,b))
  e=0
  for f in glob.glob(d+'/metric*'):
   for v in re.findall(r'"NOTIFY_ERR":(\d+)',open(f).read()):e=max(e,int(v))
  G[m[1]].append((sum(x[0]),x[0][0]-x[0][1],sum(p-q for p,q in x[1:]),e,x[0],sum(p for p,q in x[1:])))
 except Exception as ex:G[m[1]].append(None)
for k,v in G.items():
 v=[t for t in v if t]
 if v:print(k,len(v),'t0 mất',min(t[1] for t in v),max(t[1] for t in v),'khác mất',min(t[2] for t in v),max(t[2] for t in v),'ERR',min(t[3] for t in v),max(t[3] for t in v),'t0 vd',v[0][4],'khác CIN',v[0][5])
