// SPDX-License-Identifier: AGPL-3.0-or-later
const fs=require("fs");const D=process.argv[2];
for(const pre of process.argv.slice(3)){const acc={};
for(const r of [1,2,3]){const p=`${D}/${pre}-r${r}`;if(!fs.existsSync(p))continue;const t0=+fs.readFileSync(p+"/t0_ms");const [W0,W1]=fs.readFileSync(p+"/win","utf8").trim().split(":").map(Number);
 const s=fs.readFileSync(p+"/cgstat.jsonl","utf8").trim().split("\n").map(l=>{try{return JSON.parse(l.replace(/,\s*}/,"}"))}catch(e){return null}}).filter(x=>x&&x.psi_some!=null);
 const at=T=>{let b=s[0];for(const x of s){if(x.t<=T)b=x;else break;}return b;};
 for(let k=0;k<7;k++){const a=t0+(W0+5*k)*1000,b=a+5000;const A=at(a),B=at(b);const o=(acc[k]=acc[k]||{psi:0,use:0,nv:0,n:0,runs:0});o.psi+=(B.psi_some-A.psi_some)/1000;o.use+=(B.usage_usec-A.usage_usec)/1000/((B.t-A.t)||1);o.runs++;}
 for(const f of fs.readdirSync(p).filter(x=>/^t\d+\.csv$/.test(x))){for(const l of fs.readFileSync(p+"/"+f,"utf8").split("\n").slice(1)){const c=l.split(",");if(c[1]!=="NOTIFY")continue;const t=+c[0];const k=Math.floor((t-t0-W0*1000)/5000);if(k<0||k>6)continue;acc[k].n++;if(+c[3]>50||c[4]>="400")acc[k].nv++;}}}
console.log("==",pre);for(const [k,o] of Object.entries(acc))console.log(`khe ${k*5}-${k*5+5}s  chờ CPU ${(o.psi/o.runs).toFixed(0)}ms  dùng ${(o.use/o.runs).toFixed(2)} lõi  NOTIFY vi phạm ${(100*o.nv/o.n).toFixed(1)}%`);}
