# SPDX-License-Identifier: AGPL-3.0-or-later
import sys,glob,os,json
sys.path.insert(0,'paper3-testbed/abc/kiem-2026-12-02')
from importlib import import_module
k=import_module('kiem-sm-s7-toan-luot')
for d in sorted(glob.glob(k.V3+'/SM-*')):
    m=json.load(open(d+'/mig.json')); t0=m['t0']; r=k.doc(d); n=os.path.basename(d)
    M={x['role']:x['m'] for x in map(json.loads,open(d+'/metrics.jsonl'))}
    role='misc' if 'misc' in n else 'dmrsub' if '-Q-' in n else 'dmr'
    y=M[role]; c=[x for x in r if x[1]=='CIN' and x[4]=='201']; nt=sum(x[1]=='NOTIFY' for x in r)
    if role=='misc':
        dis=[x for x in r if x[1]=='DIS' and x[0]>t0]; late=[x for x in dis if x[0]-t0>32000]
        print(n,'DIS sau chuyển',len(dis),'sau 32s',len(late),'pod mới',y['ops'].get('DIS')); continue
    extra={'dmr':4,'dmrsub':8}[role]
    if '-B3-' in n: rep='-'; lost=len(c)-y['ops']['CIN']-sum(x[0]-t0<(m['ready_ms']) for x in c); kind='theo giờ ready'
    else: rep=y['replay']['n']-extra; lost=len(c)-y['ops']['CIN']-rep; kind='theo replay'
    print(n,'CIN201',len(c),'replay',y['replay']['n'],'cin mới',y['ops']['CIN'],'mất ghi',lost,kind,'| trước t0',sum(x[0]<t0 for x in c),'CIN sau 31.4s',sum(x[0]-t0>31400 for x in c),'| NOTIFY thiếu',len(c)-nt)
