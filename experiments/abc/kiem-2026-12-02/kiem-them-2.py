# SPDX-License-Identifier: AGPL-3.0-or-later
import json,glob,re,statistics as st,sys
print('== Bảng VI: trung vị 5 lần từ cpu_reps')
for f in('mono','split','split-tcp','pool','pool-tcp'):
  j=json.load(open(f'testbed-vong3/calib/{f}-c1.json'))['result']
  for op in j:
    R=j[op]['cpu_reps'];print(f,op,len(R),{k:round(st.median(x[k] for x in R),3) for k in R[0] if st.median(x[k] for x in R)>.05},'lỗi',j[op].get('fail'))
print('== vòng 2 CIN',{f:{k:v for k,v in json.load(open(f'testbed-vong2/calib/{f}-c1.json'))['result']['CIN']['cpu_ms_per_op'].items() if v>.05} for f in('mono','split')})
ev=[]
for c in('P','PT','Q','QT','E1','E2','E3'):
  for d in glob.glob(f'testbed-vong3/S4-{c}-r*'):
    try:
      for l in open(d+'/ctrl.jsonl'):
        e=json.loads(l)
        if e.get('ev')=='scale':ev.append(e['applied_ms'])
    except FileNotFoundError:pass
print('resize',len(ev),st.median(ev),min(ev),max(ev))
print('== policer DMR ở L4 (index theo tenant, trung bình theo lượt; lớp 48 kb/s)')
A=[]
for c in('L4-B3','L4-P'):
  for d in sorted(glob.glob(f'testbed-vong3/{c}-r*')):
    t=open(d+'/tc-police.txt').read();x={}
    for m in re.finditer(r'police (0x\w+) rate (\w+) .*?\n\s*Sent (\d+) bytes (\d+) pkt \(dropped (\d+)',t):
      if m[2]=='48Kbit':x[m[1]]=int(m[5])
    print(c,d[-2:],x);A+=x.values()
print(min(A),max(A),st.mean(A))
print('== S7 khởi động lại')
for c in('S7-B0','S7-B3','S7-B2','S7-P'):
  print(c,[ [ (l.split()[0].split('-')[0],l.split()[3]) for l in open(d+'/pods-after.txt').read().splitlines()[1:] if l.split() and l.split()[3]!='0'] for d in sorted(glob.glob(f'testbed-vong2/{c}-r*'))][:10])
