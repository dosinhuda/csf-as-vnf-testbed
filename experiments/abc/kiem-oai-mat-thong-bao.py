# SPDX-License-Identifier: AGPL-3.0-or-later
# Tách phần mất và phần còn trong hàng đợi ở cấu hình N trên lõi OAI: ghép thông báo với CIN theo (tenant, mốc gửi).
# t_send_ms của NOTIFY là mốc gửi của CIN. Dưới mốc của thông báo cuối nhận được (trừ lề), CIN thiếu thông báo là mất, không phải đang đợi.
import csv,gzip,glob,os,sys,collections,statistics as st
R=sys.argv[1]; q=lambda a,p:sorted(a)[int(p*(len(a)-1))]
for c in sys.argv[2:]:
 for d in sorted(glob.glob(f'{R}/{c}-r*')):
  tot=collections.Counter();un=0;res=[];lo=[];lat=[]
  fs=sorted(f for f in glob.glob(d+'/t[0-9]*.csv*'))
  D=[list(csv.DictReader(gzip.open(f,'rt') if f.endswith('.gz') else open(f))) for f in fs]
  t0=min(int(r['t_send_ms']) for x in D for r in x if r['op']!='NOTIFY')
  for x in D:
   s=sorted(int(r['t_send_ms'])-t0 for r in x if r['op'] in('CIN','CINF') and r['status'][:1]=='2')
   n=[int(r['t_send_ms'])-t0 for r in x if r['op']=='NOTIFY']; C=collections.Counter(n); fr=max(n)
   miss=[]
   for t in s:
    if C[t]>0:C[t]-=1
    else:miss.append(t)
   # thiếu theo 10 giây của mốc gửi
   h=collections.Counter(t//10000 for t in miss);g=collections.Counter(t//10000 for t in s)
   res.append((len(s),len(n),len(miss),sum(C.values()),sum(1 for t in miss if t<fr-20000),sum(1 for t in s if t<fr-20000),fr//1000))
   if D.index(x)==0: lo=[f'{h[k]}/{g[k]}' for k in range(19)]
  print(os.path.basename(d),'t0: CIN,NOTIFY,thiếu,thừa,thiếu dưới mốc,tổng dưới mốc,mốc',res[0],'| khác thiếu',sum(r[2] for r in res[1:]),'dưới mốc',sum(r[4] for r in res[1:]),'/',sum(r[5] for r in res[1:]),'mốc',[r[6] for r in res[1:]])
  print('   t0 thiếu/10s',*lo)
