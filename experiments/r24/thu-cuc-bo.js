// SPDX-License-Identifier: AGPL-3.0-or-later
// Thử cục bộ dự phòng nóng: hai tiến trình, bộ cân bằng thử a rồi b, tải tạo CIN, gây lỗi a (SIGKILL), khởi động lại a.
const http=require('http'),net=require('net'),fs=require('fs'),{spawn}=require('child_process');
const FILE=process.argv[2];const T=fs.mkdtempSync('/tmp/r24-');const P=b=>[0,1,2,3,4].map(i=>b+i).join(',');
const up=(b,peer,prim)=>spawn(process.execPath,[FILE],{env:{...process.env,ROLE:'mono',PORTS:P(b),INT_PORT:String(b+50),JOURNAL:T+'/j'+b,PEER:'http://127.0.0.1:'+peer,PRIMARY:prim},stdio:['ignore','inherit','inherit']});
net.createServer(c=>{c.pause();const go=ports=>{const s=net.connect(ports[0],'127.0.0.1');s.once('connect',()=>{c.pipe(s).pipe(c);c.resume();s.on('close',()=>c.destroy());s.on('error',()=>c.destroy());c.on('error',()=>s.destroy())});s.once('error',e=>{if(ports.length>1&&!s.connecting===false)go(ports.slice(1));else if(ports.length>1)go(ports.slice(1));else c.destroy()})};go([18003,19003])}).listen(17000);
const ag=new http.Agent({keepAlive:true});let n=0,ok=0,bad=[];const acks=new Set();
const rq=(m,p,ty,b)=>new Promise(res=>{const d=b?JSON.stringify(b):'';const r=http.request({host:'127.0.0.1',port:17000,path:p,method:m,agent:ag,headers:{'X-M2M-Origin':'Ca','X-M2M-RI':'x','X-M2M-RVI':'3','Content-Type':'application/json;ty='+ty,'Content-Length':Buffer.byteLength(d)}},s=>{let x='';s.on('data',d=>x+=d);s.on('end',()=>res({c:s.statusCode,x}))});r.on('error',e=>res({c:0,x:e.message}));r.setTimeout(3000,()=>r.destroy());r.end(d)});
const sl=t=>new Promise(r=>setTimeout(r,t));const role=p=>new Promise(k=>http.get('http://127.0.0.1:'+p+'/role',s=>{let x='';s.on('data',d=>x+=d);s.on('end',()=>k(JSON.parse(x).role))}).on('error',()=>k('-')));
(async()=>{let a=up(18000,19050,'1');await sl(500);const b=up(19000,18050,'0');await sl(800);
console.log('vai',await role(18050),await role(19050));
for(const x of [['POST','/cse-in',2,{'m2m:ae':{rn:'a',api:'N1',rr:true}}],['POST','/cse-in/a',3,{'m2m:cnt':{rn:'c',mni:100000}}]])console.log(x[1],(await rq(...x)).c);
const t0=Date.now();const load=setInterval(()=>{for(let k=0;k<3;k++)rq('POST','/cse-in/a/c',4,{'m2m:cin':{con:'v'+(++n)}}).then(r=>{if(r.c===201){ok++;acks.add(JSON.parse(r.x)['m2m:cin'].rn)}else bad.push([Date.now()-t0,r.c,r.x.slice(0,30)])})},5);
await sl(2000);const tk=Date.now();a.kill('SIGKILL');console.log('gây lỗi a ở',tk-t0);
await sl(+(process.env.RESTART_MS||1000));a=up(18000,19050,'1');for(;;){if(await role(19050)==='active')break;await sl(10)}console.log('b lên làm chủ sau',Date.now()-tk,'ms');await sl(1500);console.log('vai sau khi a chạy lại',await role(18050),await role(19050));
await sl(500);clearInterval(load);await sl(1500);
const L=fs.readFileSync(T+'/j19000','utf8').trim().split('\n').map(x=>JSON.parse(x)).filter(x=>x.k==='cin'),rn=L.map(x=>x.rep.rn),S=new Set(rn);
const La=fs.readFileSync(T+'/j18000','utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x)).filter(x=>x.k==='cin').length;
console.log({gui:n,ok,loi:bad.length,mauLoi:bad.slice(0,3),o_b:L.length,o_a_sau_chep_lai:La,rn_trung:rn.length-S.size,mat:[...acks].filter(x=>!S.has(x)).length});
a.kill('SIGKILL');b.kill('SIGKILL');fs.rmSync(T,{recursive:true});process.exit()})();
