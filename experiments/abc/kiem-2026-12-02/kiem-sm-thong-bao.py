# SPDX-License-Identifier: AGPL-3.0-or-later
import sys,glob,os,json
sys.path.insert(0,'paper3-testbed/abc/kiem-2026-12-02')
from importlib import import_module
k=import_module('kiem-sm-s7-toan-luot')
for d in sorted(glob.glob(k.V3+'/SM-*')):
    m=json.load(open(d+'/mig.json')); t0=m['t0']; r=k.doc(d)
    h=lambda op:[sum(1 for x in r if x[1]==op and (op=='NOTIFY' or x[4]=='201') and a<=(x[0]-t0)/1e3<b) for a,b in((-999,0),(0,10),(10,20),(20,30),(30,40),(40,50),(50,99))]
    # khớp CIN với NOTIFY theo tenant, thời điểm gửi
    print(os.path.basename(d),'ready',m['ready_ms'],'gone',m['old_gone_ms'],'CIN',h('CIN'),'NOT',h('NOTIFY'))
    nt=[(x[0]-t0)/1e3 for x in r if x[1]=='NOTIFY' and x[0]>t0-100]
    if len(nt)>1:
        g=max(zip([b-a for a,b in zip(sorted(nt),sorted(nt)[1:])],sorted(nt))); print('   khoang trong NOTIFY dai nhat %.2f s tu %.2f; cuoi %.2f'%(g[0],g[1],max(nt)))
