# SPDX-License-Identifier: AGPL-3.0-or-later
# Tính từng lượt và từng ô của R21. Dùng: python3 tinh-r21.py <thư mục F chứa các lượt> [tệp json ra]
# Phần A (S1 ở edge): mọi tenant. Phần B (S8): các tenant khác (t2, t3); lượt tải ảnh (FW) của t0 và t1.
# Mỗi thao tác REG, CIN, RET, DIS, NOTIFY gửi từ giây 15 tới hết lượt: p50, p95, p99 (chỉ trả lời 2xx; NOTIFY là thời gian
# tới AE, độ phân giải 1 ms) và tỉ lệ vi phạm (lỗi hoặc quá SLO: REG, CIN, RET 100 ms, DIS 200 ms, NOTIFY 50 ms).
# Thông báo chưa tới: tổng "chưa tới" trong t*.err của các tenant được tính. Ô: trung bình 5 lượt, kèm nhỏ nhất và lớn nhất.
import csv,glob,json,os,re,statistics as st,sys
SLO={'CIN':100,'RET':100,'REG':100,'DIS':200,'NOTIFY':50}; OPS=['REG','CIN','RET','DIS','NOTIFY']
def pq(v,q): v=sorted(v); return round(v[int(q*(len(v)-1))],2) if v else None
def mot(d):
    ten=os.path.basename(d); cf=ten.split('-')[0]; B=cf in('Qe','Qh','Ph','B3c'); tn=['t2','t3'] if B else ['t0','t1','t2','t3']
    r=[]
    for f in glob.glob(d+'/t[0-3].csv'):
        for x in csv.reader(open(f)):
            if x and x[0].isdigit(): r.append((int(x[0]),x[1],x[2],float(x[3]),x[4]))
    t0=min(x[0] for x in r if x[1]!='FW'); w=[x for x in r if x[0]-t0>=15000 and x[2] in tn]
    o=dict(ten=ten,o=ten.rsplit('-r',1)[0])
    for op in OPS:
        xs=[x for x in w if x[1]==op]; ok=[x[3] for x in xs if x[4][:1]=='2' and x[3]>=0]
        o[op]=dict(n=len(xs),p50=pq(ok,.5),p95=pq(ok,.95),p99=pq(ok,.99),vi=round(100*sum(1 for x in xs if x[4][:1]!='2' or x[3]<0 or x[3]>SLO[op])/len(xs),2) if xs else None)
    o['chua_toi']=sum(int(m) for t in tn for m in re.findall(r'chưa tới (\d+)',open(f'{d}/{t}.err').read()))
    if B:
        fw=[x for x in r if x[1]=='FW']; okf=[x[3]/1000 for x in fw if x[3]>=0 and x[4]=='200']
        o['FW']=dict(n=len(fw),xong=len(okf),p50_s=pq(okf,.5),max_s=round(max(okf),1) if okf else None)
    s=open(d+'/setup.log').read()
    for k,pat in (('kiem_wan_s',r'kiểm WAN: trung vị kết nối tới pod cloud ([0-9.]+)'),('kiem_radio_s',r'kiểm vô tuyến: trung vị kết nối từ ue-t0 ([0-9.]+)')):
        m=re.search(pat,s); o[k]=float(m.group(1)) if m else None
    return o
runs=[mot(d) for d in sorted(glob.glob(sys.argv[1]+'/*-r[0-9]')) if 'hong' not in d and os.path.exists(d+'/metrics.jsonl')]
o_={}
for x in runs: o_.setdefault(x['o'],[]).append(x)
def tom(v): v=[a for a in v if a is not None]; return f"{st.mean(v):.2f} ({min(v):.2f}-{max(v):.2f})" if v else '-'
bang={}
for k,v in o_.items():
    b={'luot':len(v),'chua_toi':tom([x['chua_toi'] for x in v])}
    for op in OPS:
        for m in ('p50','p95','p99','vi'): b[f'{op}_{m}']=tom([x[op][m] for x in v])
    if 'FW' in v[0]: b['FW_xong']=tom([x['FW']['xong'] for x in v]); b['FW_p50_s']=tom([x['FW']['p50_s'] for x in v]); b['FW_max_s']=tom([x['FW']['max_s'] for x in v])
    for m in ('kiem_wan_s','kiem_radio_s'): b[m]=tom([x[m] for x in v])
    bang[k]=b; print(k,json.dumps(b,ensure_ascii=False))
if len(sys.argv)>2: json.dump({'luot':runs,'o':bang},open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
