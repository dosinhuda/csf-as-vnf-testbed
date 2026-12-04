// SPDX-License-Identifier: AGPL-3.0-or-later
// Thử cục bộ: bộ cân bằng TCP, pod cũ, pod mới, tải giữ kết nối; đếm CIN 201, bản ghi ở pod mới, rn trùng, NOTIFY.
const http=require('http'),net=require('net'),fs=require('fs'),{spawn}=require('child_process');
const [,,FILE,ROLE='mono',STATE='1']=process.argv;const T=fs.mkdtempSync('/tmp/sm2-');
const N=ROLE==='mono'?5:1;const P=b=>Array.from({length:N},(_,i)=>b+i).join(',');
const up=(b,x)=>spawn(process.execPath,[FILE],{env:{...process.env,ROLE:'mono',PORTS:P(b),INT_PORT:String(b+50),JOURNAL:T+'/j'+b,HANDOFF_HOST:'127.0.0.1',...x},stdio:'inherit'});
let target=18000;net.createServer(c=>{const s=net.connect(target,'127.0.0.1');c.pipe(s).pipe(c);s.on('error',()=>c.destroy());c.on('error',()=>s.destroy());s.on('close',()=>c.destroy())}).listen(17000);
const ag=new http.Agent({keepAlive:true});let n=0,ok=0,bad=[],notes=0;const acks=new Set();
http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',()=>{if(b.includes('m2m:cin'))notes++;r.end()})}).listen(17100);
const rq=(m,p,ty,b)=>new Promise(res=>{const d=b?JSON.stringify(b):'';const r=http.request({host:'127.0.0.1',port:17000,path:p,method:m,agent:ag,headers:{'X-M2M-Origin':'Ca','X-M2M-RI':'x','X-M2M-RVI':'3','Content-Type':'application/json;ty='+ty,'Content-Length':Buffer.byteLength(d)}},s=>{let x='';s.on('data',d=>x+=d);s.on('end',()=>res({c:s.statusCode,x}))});r.on('error',e=>res({c:0,x:e.message}));r.end(d)});
const sl=t=>new Promise(r=>setTimeout(r,t));
(async()=>{const o=up(18000,{});await sl(600);
for(const a of [['POST','/cse-in',2,{'m2m:ae':{rn:'a',api:'N1',rr:true}}],['POST','/cse-in/a',3,{'m2m:cnt':{rn:'c',mni:100}}],['POST','/cse-in/a/c',23,{'m2m:sub':{rn:'s',nu:['http://127.0.0.1:17100/'],enc:{net:[3]}}}]])console.log(a[1],(await rq(...a)).c);
const t0=Date.now();let run=true;const load=setInterval(()=>{for(let k=0;k<3;k++)rq('POST','/cse-in/a/c',4,{'m2m:cin':{con:'v'+(++n)}}).then(r=>{if(r.c===201){ok++;acks.add(JSON.parse(r.x)['m2m:cin'].rn)}else bad.push([Date.now()-t0,r.c,r.x])})},5);
await sl(2000);const nw=up(19000,{STATE_FROM:'http://127.0.0.1:18050'});
for(;;){const r=await new Promise(k=>http.get('http://127.0.0.1:19050/metrics',s=>{s.resume();k(1)}).on('error',()=>k(0)));if(r)break;await sl(20)}
await sl(300);target=19000;await sl(300);o.kill('SIGTERM');const s=setTimeout(()=>o.kill('SIGKILL'),30000);await new Promise(r=>o.on('exit',r));console.log('cũ thoát',Date.now()-t0);clearTimeout(s);
await sl(1500);clearInterval(load);await sl(700);
const L=fs.readFileSync(T+'/j19000','utf8').trim().split('\n').map(x=>JSON.parse(x)).filter(x=>x.k==='cin'),rn=L.map(x=>x.rep.rn),S=new Set(rn);
console.log({gui:n,ok,loi:bad.length,bad:bad.slice(0,3),o_pod_moi:L.length,rn_trung:rn.length-S.size,mat:[...acks].filter(x=>!S.has(x)).length,notes});nw.kill('SIGKILL');fs.rmSync(T,{recursive:true});process.exit()})();
