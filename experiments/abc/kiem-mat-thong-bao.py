# SPDX-License-Identifier: AGPL-3.0-or-later
import json,glob,re,csv,statistics as st
R='/Volumes/Daeun/SCIENCE_RESEARCH_2026_10_22_LUUTRU/_lab-data/lab-abc-2026-12-01/results-abc/C/'
q=lambda a,p:sorted(a)[int(p*(len(a)-1))]
A=[];B=[];V=[]
for i in range(1,11):
  d=R+f'S2-B2-r{i}';m={}
  for l in open(d+'/metrics-moc.jsonl'):
    j=json.loads(l)
    if j['m']:m[(j['moc'],j['role'])]=j['m']
  D,S=m[('cuoi','dmr')],m[('cuoi','subnot')]
  if i in(1,9):print(json.dumps(D)[:1500]);print(json.dumps(S)[:1500]);print(open(d+'/pods-after.txt').read()[:600])
  print(i,'dmr CIN',D['ops'].get('CIN'),'subnot sent',S['ops'].get('NOTIFY_SENT'),'evq',D.get('evq'),S.get('evq'),'evqMax',D.get('evqMax'),S.get('evqMax'),'rss',S['rss_mb'])
  n=[];lost=0;tot=0
  rows=[x for t in(1,2,3) for x in csv.DictReader(open(d+f'/t{t}.csv'))]
  alls=[int(x['t_send_ms']) for t in range(4) for x in csv.DictReader(open(d+f'/t{t}.csv')) if x['op']!='NOTIFY'];t0=min(alls)
  w=lambda x:15<=(int(x['t_send_ms'])-t0)/1e3<180
  n=[float(x['latency_ms']) for x in rows if x['op']=='NOTIFY' and w(x)];c=sum(1 for x in rows if x['op']=='CIN' and x['status'][0]=='2' and w(x))
  L=c-len(n);A.append(q(n,.95));B.append(q(n+[9e9]*max(0,L),.95));V.append((L,c))
print(st.mean(A),st.mean(B),V)
