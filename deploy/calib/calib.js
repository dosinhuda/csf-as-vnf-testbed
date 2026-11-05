// SPDX-License-Identifier: AGPL-3.0-or-later
// Hiệu chỉnh mô hình (bài báo 3, giai đoạn 2): đo thời gian CPU của từng thao tác ở từng CNF và thời gian một bước
// gọi qua giao diện CSF. Chạy trên máy chủ, gửi thẳng tới NodePort (không qua UE), vòng kín với C luồng trong T giây
// cho mỗi thao tác, đọc /metrics của các CNF trước và sau để lấy phần CPU tăng thêm.
// Dùng: node calib.js --host 192.168.250.1 --ntf http://10.250.0.1:19000 --csf regsec=http://..:9100,dmr=... --c 4 --t 10 --out calib.json
// Vòng 3 (M5): --warm W chạy mỗi thao tác W giây trước khi đo (bỏ kết quả, để JIT và bộ nhớ ổn định); --reps R lặp cả bộ R lần,
// mỗi lần đổi thứ tự thao tác (xoay vòng); kết quả từng lần nằm trong reps[], result[op] là trung vị cpu_ms_per_op qua các lần.
'use strict';
const http = require('http'); const fs = require('fs');
const a = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) { const nx = av[i + 1]; a[av[i].slice(2)] = nx && !nx.startsWith('--') ? (i++, nx) : true; }
const HOST = a.host || '192.168.250.1'; const C = +(a.c || 4); const T = +(a.t || 10); const WARM = +(a.warm || 0); const REPS = +(a.reps || 1);
const PORT = { reg: 30081, sub: 30082, dmr: 30083, dmg: 30084, misc: 30085 };
const CSF = Object.fromEntries((a.csf || '').split(',').filter(Boolean).map(kv => kv.split('=')));
const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });
let rid = 0, notified = 0;
const ntf = new URL(a.ntf || 'http://10.250.0.1:19000');
http.createServer((q, s) => { q.resume(); q.on('end', () => { notified++; s.writeHead(200, { 'X-M2M-RSC': '2000' }); s.end(); }); }).listen(+ntf.port, '0.0.0.0');
function req(g, m, p, ty, body, orig) {
  return new Promise(res => {
    const t0 = process.hrtime.bigint(); const d = body ? JSON.stringify(body) : null;
    const h = { 'X-M2M-Origin': orig || 'Ccal', 'X-M2M-RI': `c${++rid}`, 'X-M2M-RVI': '3', Accept: 'application/json' };
    if (d) { h['Content-Type'] = `application/json;ty=${ty}`; h['Content-Length'] = Buffer.byteLength(d); }
    const r = http.request({ host: HOST, port: PORT[g], path: '/cse-in' + p, method: m, headers: h, agent }, rs => { rs.resume(); rs.on('end', () => res({ ms: Number(process.hrtime.bigint() - t0) / 1e6, st: rs.statusCode })); });
    r.on('error', () => res({ ms: -1, st: 0 })); if (d) r.write(d); r.end();
  });
}
const metrics = url => new Promise(res => http.get(url + '/metrics', r => { let b = ''; r.on('data', x => { b += x; }); r.on('end', () => res(JSON.parse(b))); }).on('error', () => res(null)));
const snap = async () => { const o = {}; for (const [k, u] of Object.entries(CSF)) o[k] = await metrics(u); return o; };
const q = (v, p) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))];
(async () => {
  await req('reg', 'DELETE', '/ae-cal', null, null, 'CAdmin');
  await req('reg', 'POST', '', 2, { 'm2m:ae': { rn: 'ae-cal', api: 'Ncal', rr: true, srv: ['3'], poa: [ntf.href] } });
  await req('dmr', 'POST', '/ae-cal', 3, { 'm2m:cnt': { rn: 'data', mni: 100 } });
  const OPS = {
    REG: () => { const id = `Ccal${rid + 1}`; return req('reg', 'POST', '', 2, { 'm2m:ae': { rn: id, api: 'Ncal', rr: false, srv: ['3'] } }, id); },
    CIN_nosub: () => req('dmr', 'POST', '/ae-cal/data', 4, { 'm2m:cin': { con: 'ts=0', cnf: 'text/plain:0' } }),
    RET: () => req('dmr', 'GET', '/ae-cal/data/la'),
    DIS: () => req('misc', 'GET', '/ae-cal?fu=1&ty=4&lim=10'),
    CIN: () => req('dmr', 'POST', '/ae-cal/data', 4, { 'm2m:cin': { con: 'ts=0', cnf: 'text/plain:0' } }),
  };
  const measure = async (op, secs, keep) => {
    await new Promise(r => setTimeout(r, 1500)); const n0 = notified;
    const before = await snap(); const lat = []; let fail = 0; const end = Date.now() + secs * 1000;
    await Promise.all(Array.from({ length: C }, async () => { while (Date.now() < end) { const x = await OPS[op](); if (x.ms < 0 || x.st >= 300) fail++; else lat.push(x.ms); } }));
    await new Promise(r => setTimeout(r, 1500));
    if (!keep) return null;
    const after = await snap(); lat.sort((x, y) => x - y);
    const cpu = {}; for (const k of Object.keys(CSF)) if (before[k] && after[k]) cpu[k] = +((after[k].cpu_ms - before[k].cpu_ms) / Math.max(1, lat.length)).toFixed(4);
    const calls = {}; for (const k of Object.keys(CSF)) for (const [c, v] of Object.entries((after[k] || {}).calls || {})) { const b = ((before[k] || {}).calls || {})[c] || { n: 0, ms: 0 }; if (v.n > b.n) calls[`${k}:${c}`] = { n: v.n - b.n, mean_ms: +((v.ms - b.ms) / (v.n - b.n)).toFixed(3) }; }
    return { c: C, n: lat.length, fail, perSec: +(lat.length / secs).toFixed(1), p50: +q(lat, 0.5).toFixed(3), p95: +q(lat, 0.95).toFixed(3), cpu_ms_per_op: cpu, calls, notified: notified - n0 };
  };
  // CIN có thông báo cần subscription; CIN_nosub dùng container riêng không có subscription, nên thứ tự không làm đổi điều kiện.
  await req('dmr', 'POST', '/ae-cal', 3, { 'm2m:cnt': { rn: 'subd', mni: 100 } });
  await req('sub', 'POST', '/ae-cal/subd', 23, { 'm2m:sub': { rn: 'sub', nu: [ntf.href], enc: { net: [3] }, nct: 1 } });
  OPS.CIN = () => req('dmr', 'POST', '/ae-cal/subd', 4, { 'm2m:cin': { con: 'ts=0', cnf: 'text/plain:0' } });
  const names = Object.keys(OPS);
  if (WARM) for (const op of names) await measure(op, WARM, false);
  const reps = [];
  for (let r = 0; r < REPS; r++) {
    const order = names.map((_, i) => names[(i + r) % names.length]); const one = {};
    for (const op of order) { one[op] = await measure(op, T, true); console.error(r, op, JSON.stringify(one[op].cpu_ms_per_op)); }
    reps.push({ order, result: one });
  }
  const med = v => { const s2 = [...v].sort((x, y) => x - y); return s2[Math.floor(s2.length / 2)]; };
  const result = {};
  for (const op of names) {
    const cpu = {}; for (const k of Object.keys(CSF)) { const v = reps.map(x => x.result[op].cpu_ms_per_op[k]).filter(x => x !== undefined); if (v.length) cpu[k] = +med(v).toFixed(4); }
    result[op] = { ...reps[0].result[op], cpu_ms_per_op: cpu, cpu_reps: reps.map(x => x.result[op].cpu_ms_per_op), p50: med(reps.map(x => x.result[op].p50)) };
  }
  fs.writeFileSync(a.out || 'calib.json', JSON.stringify({ host: HOST, c: C, t: T, warm: WARM, reps: REPS, result, runs: reps }, null, 1)); process.exit(0);
})();
