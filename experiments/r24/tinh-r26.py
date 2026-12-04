# SPDX-License-Identifier: AGPL-3.0-or-later
# Tính từng lượt R26 từ lúc gây lỗi tới hết lượt. Dùng: python3 tinh-r26.py <thư mục chứa các lượt> [tệp json ra]
import csv,glob,json,os,sys,collections
G=sys.argv[1]; out=[]
J=lambda f:[json.loads(l) for l in open(f) if l.strip().startswith('{')]
for d in sorted(glob.glob(G+'/*')):
    if not os.path.exists(d+'/metrics.jsonl') or 'hong' in d: continue
    f=json.load(open(d+'/fault.json')); t0=f['t']; r=[]
    for fn in glob.glob(d+'/t[0-3].csv'):
        for x in csv.reader(open(fn)):
            if x and x[0].isdigit(): r.append((int(x[0]),x[1],x[2],float(x[3]),x[4]))
    cin=sorted(x for x in r if x[1]=='CIN' and x[4]=='201'); nt=[x for x in r if x[1]=='NOTIFY']
    S=[j for fn in glob.glob(d+'/state-*.jsonl') for j in J(fn) if j.get('k')=='cin']
    st=collections.Counter(j['p'].split('/')[2] for j in S)          # ae-t0.. -> số bản ghi
    ack=collections.Counter('ae-'+x[2] for x in cin)
    mat=sum(max(0,ack[k]-st.get(k,0)) for k in ack)
    bad=[x for x in r if x[0]>=t0 and x[4][0]!='2']
    bad30=[x for x in bad if x[0]<t0+30000]
    ts=[x[0] for x in cin]; gap=max((b-a for a,b in zip(ts,ts[1:]) if b>t0-5000),default=0)
    ok=[x for x in r if x[0]>=t0 and x[4][0]=='2']; mx=max(ok,key=lambda x:x[3])
    rs={l.split()[0]:int(l.split()[2]) for l in open(d+'/restart.txt')}
    o=dict(ten=os.path.basename(d),cnf=f['cnf'],up_ms=f['up_ms'],restart=rs,loi=len(bad),loi30=len(bad30),loict=collections.Counter((x[1],x[4]) for x in bad).most_common(4),
           gap_s=round(gap/1e3,2),thieuTB=len(cin)-len(nt),ack=len(cin),mat=mat,max=mx[3],maxop=mx[1],maxt=round((mx[0]-t0)/1e3,1))
    out.append(o); print(o)
if len(sys.argv)>2: json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
