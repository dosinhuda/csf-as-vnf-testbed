// SPDX-License-Identifier: AGPL-3.0-or-later
// Tổng hợp R2.7: node tonghop.js <results-r27> <testbed-vong3>. Cửa sổ 15 tới 180s, gộp bốn tenant; p theo floor(q(n-1)) như analyze.js.
const fs=require('fs'),[, ,A,O]=process.argv;let sd=1;const rnd=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296};
const p=(a,q)=>a.length?a[Math.min(a.length-1,Math.floor(q*(a.length-1)))]:NaN,mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
const ci=x=>{const b=[];for(let i=0;i<10000;i++){let s=0;for(let j=0;j<x.length;j++)s+=x[Math.floor(rnd()*x.length)];b.push(s/x.length)}b.sort((a,b)=>a-b);return[b[249],b[9749]]};
function run(d){const R=[];for(const f of fs.readdirSync(d).filter(f=>/^t\d\.csv$/.test(f)))for(const l of fs.readFileSync(d+'/'+f,'utf8').split('\n').slice(1)){const x=l.split(',');if(x.length===5)R.push([+x[0],x[1],+x[3],+x[4]])}
 const t0=R.filter(r=>r[1]!=='NOTIFY').reduce((m,r)=>Math.min(m,r[0]),1e18),W=R.filter(r=>r[0]-t0>=15e3&&r[0]-t0<18e4),o={};let bad=0;
 for(const op of['CIN','REG','RET','DIS','NOTIFY']){const g=W.filter(r=>r[1]===op),k=g.filter(r=>r[2]>=0&&r[3]>=200&&r[3]<300).map(r=>r[2]).sort((a,b)=>a-b);bad+=g.length-k.length;o[op+'.p50']=p(k,.5);o[op+'.p95']=p(k,.95);o[op+'.p99']=p(k,.99)}
 o.fail=bad;try{o.cpu=fs.readFileSync(d+'/metrics.jsonl','utf8').trim().split('\n').reduce((s,l)=>s+(JSON.parse(l).m?JSON.parse(l).m.cpu_ms:0),0)/1000}catch(e){o.cpu=NaN}return o}
const f=x=>x.toFixed(2),cell=x=>{const c=ci(x);return`${f(mean(x))} [${f(c[0])},${f(c[1])}]`},G={};
const get=(r,n)=>fs.existsSync(`${r}/${n}`)?run(`${r}/${n}`):null;
for(const s of['S1','L2','L4u','L8u'])for(const c of['B3','P']){G[s+c]=[];G['o'+s+c]=[];for(let v=1;v<=5;v++){const a=get(A,`${s}-${c}-r${v}`);if(a)G[s+c].push(a);const on=s.endsWith('u')?`${s.slice(0,-1)}-${c}u-r${v}`:`${s}-${c}-r${v}`;const b=get(O,on);if(b)G['o'+s+c].push(b)}}
for(const s of['S1','L8u'])G['nguoi'+s]=[2,4].map(v=>get(A,`${s}-B3nguoi-r${v}`));
for(const k of['CIN','REG','RET','DIS','NOTIFY'])for(const q of['.p50','.p95','.p99']){console.log('\n'+k+q+'  (mới | cũ)');for(const s of['S1','L2','L4u','L8u']){for(const c of['B3','P'])console.log(`  ${s} ${c} n${G[s+c].length}/${G['o'+s+c].length}: ${cell(G[s+c].map(r=>r[k+q]))} | ${G['o'+s+c].length?cell(G['o'+s+c].map(r=>r[k+q])):'-'}`);const d=(a,b)=>a.map((r,i)=>r[k+q]-b[i][k+q]);console.log(`     P-B3: mới ${cell(d(G[s+'P'],G[s+'B3']))}  cũ ${cell(d(G['o'+s+'P'],G['o'+s+'B3']))}`)}}
console.log('\nB3 không ấm r2, r4 so với B3 ấm cùng vòng');for(const s of['S1','L8u'])for(const k of['CIN.p50','CIN.p95','CIN.p99','NOTIFY.p95'])console.log(s,k,'không ấm',G['nguoi'+s].map(r=>f(r[k])).join(' '),'ấm',[1,3].map(i=>f(G[s+'B3'][i][k])).join(' '));
console.log('\nCPU CSE (s) mới|cũ, lỗi mới');for(const s of['S1','L2','L4u','L8u'])for(const c of['B3','P'])console.log(s,c,cell(G[s+c].map(r=>r.cpu)),'|',G['o'+s+c].length?cell(G['o'+s+c].map(r=>r.cpu)):'-','lỗi',G[s+c].map(r=>r.fail).join(','));
for(const c of['B3','P']){const d=[0,1,2,3,4].map(i=>G['L8u'+c][i]['CIN.p95']-G['S1'+c][i]['CIN.p95']);console.log('CIN p95 L8u-S1',c,cell(d))}
for(const s of['S1','L2','L4u','L8u'])console.log('số CIN mỗi lượt',s,fs.readFileSync(`${A}/${s}-B3-r1/t0.csv`,'utf8').split('\n').filter(l=>l.includes(',CIN,')).length*4);
const C=fs.readdirSync(A).filter(d=>/^(S1|L)/.test(d));console.log('C-state sâu tăng?',C.filter(d=>{const g=n=>(fs.readFileSync(`${A}/${d}/${n}`,'utf8').match(/^(C1E|C3|C6) .*vào=\d+/gm)||[]).join();return g('dieukien-truoc.txt')!==g('dieukien-sau.txt')}).length,'governor khác:',C.filter(d=>!/28 performance/.test(fs.readFileSync(`${A}/${d}/dieukien-truoc.txt`,'utf8'))).length,'lượt',C.length);
