# SPDX-License-Identifier: AGPL-3.0-or-later
# Tính từng lượt R22. Dùng: python3 tinh-r22.py <thư mục chứa các lượt> [tệp json ra]
# S4: tỉ lệ vi phạm của CIN và NOTIFY mọi tenant, gửi trong giây 15 tới 60 (lỗi hoặc quá SLO: CIN 100 ms, NOTIFY 50 ms), p95 CIN.
# S6: các tenant khác (t1..t3), p95 CIN, RET, NOTIFY và tỉ lệ vi phạm NOTIFY từ giây 15 tới hết lượt.
import csv,glob,json,os,sys
SLO={'CIN':100,'RET':100,'REG':100,'DIS':200,'NOTIFY':50}; out=[]
def p95(v): v=sorted(v); return round(v[int(.95*(len(v)-1))],1) if v else None
for d in sorted(glob.glob(sys.argv[1]+'/S*')):
    if 'hong' in d or not os.path.exists(d+'/metrics.jsonl'): continue
    r=[]
    for f in glob.glob(d+'/t[0-3].csv'):
        for x in csv.reader(open(f)):
            if x and x[0].isdigit(): r.append((int(x[0]),x[1],x[2],float(x[3]),x[4]))
    t0=min(x[0] for x in r); sc=os.path.basename(d)[:2]
    vi=lambda xs:round(100*sum(1 for x in xs if x[4][0]!='2' or x[3]<0 or x[3]>SLO[x[1]])/len(xs),2) if xs else None
    o=dict(ten=os.path.basename(d))
    if sc=='S4':
        w=[x for x in r if 15000<=x[0]-t0<60000]
        o.update(cin_vi=vi([x for x in w if x[1]=='CIN']),not_vi=vi([x for x in w if x[1]=='NOTIFY']),cin_p95=p95([x[3] for x in w if x[1]=='CIN' and x[4][0]=='2']))
    else:
        w=[x for x in r if x[0]-t0>=15000 and x[2]!='t0']
        o.update(cin_p95=p95([x[3] for x in w if x[1]=='CIN' and x[4][0]=='2']),ret_p95=p95([x[3] for x in w if x[1]=='RET' and x[4][0]=='2']),not_p95=p95([x[3] for x in w if x[1]=='NOTIFY']),not_vi=vi([x for x in w if x[1]=='NOTIFY']))
    if os.path.exists(d+'/ctrl.jsonl'):
        c=[json.loads(l) for l in open(d+'/ctrl.jsonl') if l.strip()]
        o['doi']=sum(1 for x in c if 'doi' in x); o['q_dmr']=[x['doi']['dmr'] for x in c if 'doi' in x][:12]
    out.append(o); print(o)
if len(sys.argv)>2: json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
