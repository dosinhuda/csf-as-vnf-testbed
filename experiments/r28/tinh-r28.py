# SPDX-License-Identifier: AGPL-3.0-or-later
# Tính R28 (bài 3). Dùng: python3 tinh-r28.py <thư mục results-r28> [tệp json ra]
# Phần 1 (F/<lượt>): thao tác REG, CIN, RET, DIS, NOTIFY gửi từ giây 15: p50, p95, p99 (chỉ 2xx) và tỉ lệ vi phạm SLO, tính riêng
# t0-t2 (tenant khác) và t3; CPU mỗi CNF trong cửa sổ đo (cpu_ms sau trừ trước, ms CPU mỗi giây); số lời gọi access tới REGSEC.
# Ô: trung bình 5 lượt kèm nhỏ nhất và lớn nhất. Phần 2 (TH/*.jsonl): cửa sổ sau thu hồi mỗi điều kiện.
import csv,glob,json,os,re,statistics as st,sys
SLO={'CIN':100,'RET':100,'REG':100,'DIS':200,'NOTIFY':50}; OPS=['REG','CIN','RET','DIS','NOTIFY']; R=sys.argv[1]; DUR=180
def pq(v,q): v=sorted(v); return round(v[int(q*(len(v)-1))],2) if v else None
def tk(w,op):
    xs=[x for x in w if x[1]==op]; ok=[x[3] for x in xs if x[4][:1]=='2' and x[3]>=0]
    return dict(n=len(xs),p50=pq(ok,.5),p95=pq(ok,.95),p99=pq(ok,.99),vi=round(100*sum(1 for x in xs if x[4][:1]!='2' or x[3]<0 or x[3]>SLO[op])/len(xs),2) if xs else None)
def met(f): return {json.loads(l)['role']:json.loads(l)['m'] for l in open(f) if l.strip()}
def mot(d):
    ten=os.path.basename(d); r=[]
    for f in glob.glob(d+'/t[0-3].csv'):
        for x in csv.reader(open(f)):
            if x and x[0].isdigit(): r.append((int(x[0]),x[1],x[2],float(x[3]),x[4]))
    t0=min(x[0] for x in r); w=[x for x in r if x[0]-t0>=15000]
    o=dict(ten=ten,o=ten.rsplit('-r',1)[0])
    o['khac']={op:tk([x for x in w if x[2]!='t3'],op) for op in OPS}; o['t3']={op:tk([x for x in w if x[2]=='t3'],op) for op in OPS}
    a,b=met(d+'/metrics-truoc.jsonl'),met(d+'/metrics.jsonl')
    o['cpu']={k:round((b[k]['cpu_ms']-a[k]['cpu_ms'])/DUR,1) for k in b if a.get(k) and b.get(k)}
    c=lambda m,k: (m.get('calls',{}).get(k) or {}).get('n',0)
    o['access']=c(b['dmrsub'],'access->regsec')-c(a['dmrsub'],'access->regsec')
    o['tcstat']=open(d+'/tcstat.txt').read() if os.path.exists(d+'/tcstat.txt') else ''
    if os.path.exists(d+'/lu.csv'):
        L=[x for x in csv.reader(open(d+'/lu.csv'))][1:]; o['lu_byte']=int(L[-1][1]) if L else None; o['lu_tra_loi']=int(L[-1][2]) if L else None
    return o
runs=[mot(d) for d in sorted(glob.glob(R+'/F/*-r[0-9]')) if 'hong' not in d and os.path.exists(d+'/metrics.jsonl')]
def tom(v): v=[a for a in v if a is not None]; return f"{st.mean(v):.2f} ({min(v):.2f}-{max(v):.2f})" if v else '-'
bang={}
for k in sorted({x['o'] for x in runs}):
    v=[x for x in runs if x['o']==k]; b={'luot':len(v)}
    for g in ('khac','t3'):
        for op in OPS:
            for m in ('p50','p95','p99','vi'): b[f'{g}_{op}_{m}']=tom([x[g][op][m] for x in v])
    for role in v[0]['cpu']: b[f'cpu_{role}']=tom([x['cpu'].get(role) for x in v])
    b['access']=tom([x['access'] for x in v])
    if 'lu_byte' in v[0]: b['lu_MB']=tom([x['lu_byte']/1e6 for x in v])
    bang[k]=b
for k,b in bang.items(): print(k,json.dumps({x:y for x,y in b.items() if 'p50' not in x},ensure_ascii=False))
th={}
for f in sorted(glob.glob(R+'/TH/*.jsonl')):
    L=[json.loads(l) for l in open(f) if l.strip()]; ok=[x for x in L if 'cua_so_ms' in x]; w=[x['cua_so_ms'] for x in ok]
    th[os.path.basename(f)[:-6]]=dict(n=len(ok),loi=len(L)-len(ok),duong=sum(1 for x in w if x>0),min=min(w) if w else None,trung_vi=pq(w,.5),tb=round(st.mean(w),1) if w else None,max=max(w) if w else None)
for k,v in th.items(): print('thu hồi',k,v)
if len(sys.argv)>2: json.dump({'luot':runs,'o':bang,'thu_hoi':th},open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
