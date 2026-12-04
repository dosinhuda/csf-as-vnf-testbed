# SPDX-License-Identifier: AGPL-3.0-or-later
# Tính từng lượt SM đo lại, tới hết lượt. Dùng: python3 tinh-sm2.py <thư mục chứa các lượt> [tệp json ra]
import csv,glob,json,os,sys,statistics as st,collections
G=sys.argv[1]; out=[]
J=lambda f:[json.loads(l) for l in open(f) if l.strip().startswith('{')]
for d in sorted(glob.glob(G+'/*-v[12]*')):
    if not os.path.exists(d+'/metrics.jsonl') or 'hong' in d: continue
    m=json.load(open(d+'/mig.json')); t0=m['t0']; r=[]
    for f in glob.glob(d+'/t[0-3].csv'):
        for x in csv.reader(open(f)):
            if x and x[0].isdigit(): r.append((int(x[0]),x[1],x[2],float(x[3]),x[4]))
    cin=[x for x in r if x[1]=='CIN' and x[4]=='201']; nt=[x for x in r if x[1]=='NOTIFY']
    S=[j for f in glob.glob(d+'/state-*.jsonl') for j in J(f) if j.get('k')=='cin' and '/w' not in j['p']]
    # chỉ các container của tenant đo (t0..t3), không tính phần ấm w0..w3
    P=collections.Counter(j['p'] for j in S); path={t:sum(n for p,n in P.items() if '/%s'%t in p or t+'/' in p or p.split('/')[2].endswith(t)) for t in('t0','t1','t2','t3')}
    ack=collections.Counter(x[2] for x in cin); rn=[(j['p'],j['rep']['rn']) for j in S]
    post=[x for x in r if x[0]>=t0-2000 and x[4] not in('200','201','202')]
    ok=[x for x in r if x[0]>=t0 and x[4][0]=='2']; mx=max(ok,key=lambda x:x[3])
    M={x['role']:x['m'] for x in map(json.loads,open(d+'/metrics.jsonl'))}; y=(M.get(m['cnf']) or {})
    o=dict(ten=os.path.basename(d),ready=m['ready_ms'],gone=m['old_gone_ms'],ack=sum(ack.values()),luu=sum(path.values()),mat=sum(ack.values())-sum(path.values()),trung=len(rn)-len(set(rn)),thieuTB=len(cin)-len(nt),loi=len(post),loict=collections.Counter((x[1],x[4]) for x in post).most_common(3),max=mx[3],maxop=mx[1],mig=y.get('migrate'))
    out.append(o); print(o)
if len(sys.argv)>2: json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
