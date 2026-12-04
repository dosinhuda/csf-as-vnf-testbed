# SPDX-License-Identifier: AGPL-3.0-or-later
# Phần C của R21 (chẩn đoán tải ảnh chậm ở W0). Dùng: python3 tinh-chan-doan.py <thư mục F của results-r21c> [tệp json ra]
# Mỗi lượt: FW của t0, t1 (số xong, trung vị, lâu nhất, số ảnh xong sau giây 150 của lượt); số đếm TCP của pod DMG
# (hiệu sau trừ trước: OutSegs, RetransSegs, TCPTimeouts, TCPLossProbes, TCPSackRecovery, TCPRenoRecovery);
# gói bị policer đường xuống DMG của t0, t1 bỏ (index 0x1f4, 0x1f5) và tổng gói đã qua.
import csv,glob,json,os,re,sys,statistics as st
def dem(f):
    d={}; L=open(f).read().split('\n')
    for a,b in zip(L,L[1:]):
        if a.split(':')[0] in('Tcp','TcpExt') and a.split(':')[0]==b.split(':')[0] and b.split()[1].lstrip('-').isdigit():
            for k,v in zip(a.split()[1:],b.split()[1:]):
                if v.lstrip('-').isdigit(): d[k]=int(v)
    return d
K=['OutSegs','RetransSegs','TCPTimeouts','TCPLossProbes','TCPSackRecovery','TCPRenoRecovery']
ra=[]
for d in sorted(glob.glob(sys.argv[1]+'/*-r[0-9]')):
    if 'hong' in d or not os.path.exists(d+'/metrics.jsonl'): continue
    o=dict(ten=os.path.basename(d)); o['o']=o['ten'].rsplit('-r',1)[0]
    r=[x for t in('t0','t1') for x in csv.reader(open(f'{d}/{t}.csv')) if x and x[0].isdigit()]
    t00=min(int(x[0]) for x in r); fw=[x for x in r if x[1]=='FW']; ok=sorted(float(x[3])/1000 for x in fw if x[4]=='200' and float(x[3])>=0)
    o['FW']=dict(n=len(fw),xong=len(ok),p50_s=round(ok[len(ok)//2],1) if ok else None,max_s=round(ok[-1],1) if ok else None,
                 sau150=sum(1 for x in fw if (int(x[0])-t00+float(x[3]))/1000>150))
    try: a,b=dem(d+'/tcp-truoc.txt'),dem(d+'/tcp-sau.txt'); o['tcp']={k:b[k]-a[k] for k in K if k in a and k in b}
    except Exception as e: o['tcp']=str(e)
    try:
        s=open(d+'/tcdl.txt').read().split('---')[0]; p={}
        for m in re.finditer(r'police (0x[0-9a-f]+).*?\n\s*Sent (\d+) bytes (\d+) pkt \(dropped (\d+)',s):
            p.setdefault(m.group(1),(int(m.group(3)),int(m.group(4))))
        o['police_dl']={k:dict(qua=v[0],bo=v[1]) for k,v in p.items() if k in('0x1f4','0x1f5')}
    except Exception as e: o['police_dl']=str(e)
    m=re.search(r'kiểm WAN: trung vị kết nối tới pod cloud ([0-9.]+)',open(d+'/setup.log').read()); o['kiem_wan_s']=float(m.group(1)) if m else None
    ra.append(o); print(json.dumps(o,ensure_ascii=False))
if len(sys.argv)>2: json.dump(ra,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
