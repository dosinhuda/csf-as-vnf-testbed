// SPDX-License-Identifier: AGPL-3.0-or-later
// AE thử cho T8 (bài báo 3, vòng 3): cùng một chuỗi thao tác oneM2M, một lần qua ACME MN-CSE (Mca tới ACME, ACME chuyển tiếp qua
// Mcc tới CSE của bài, đích SP-relative /~/id-in/cse-in/...), một lần gửi thẳng tới CSE của bài (Mca tới REGSEC, địa chỉ duy nhất).
// Mỗi lần: kiểm tra đăng ký <remoteCSE>, tạo AE, container, subscription (thông báo về máy chủ HTTP của AE), N CIN, đọc la,
// discovery, xoá AE. In JSON: mã trả về và độ trễ (ms) từng thao tác, số thông báo nhận được.
'use strict';
const http = require('http'); const os = require('os');
const N = +(process.env.N || 50); const MODE = process.env.MODE || '';
const ip = Object.values(os.networkInterfaces()).flat().find(x => x.family === 'IPv4' && !x.internal).address;
let notified = 0; http.createServer((q, s) => { q.resume(); q.on('end', () => { notified++; s.writeHead(200, { 'X-M2M-RSC': '2000' }); s.end(); }); }).listen(9999);
const agent = new http.Agent({ keepAlive: true });
let ri = 0;
function rq(base, m, p, ty, body, orig) {
  return new Promise(res => {
    const u = new URL(base); const d = body ? JSON.stringify(body) : null; const t0 = process.hrtime.bigint();
    const h = { 'X-M2M-Origin': orig, 'X-M2M-RI': `i${++ri}`, 'X-M2M-RVI': '3', Accept: 'application/json' };
    if (d) { h['Content-Type'] = `application/json;ty=${ty}`; h['Content-Length'] = Buffer.byteLength(d); }
    const r = http.request({ host: u.hostname, port: u.port, path: p, method: m, headers: h, agent }, rs => {
      let b = ''; rs.on('data', x => { b += x; }); rs.on('end', () => res({ st: rs.statusCode, rsc: rs.headers['x-m2m-rsc'], ms: Number(process.hrtime.bigint() - t0) / 1e6, b }));
    });
    r.on('error', e => res({ st: 0, ms: -1, b: e.message })); r.setTimeout(10000, () => r.destroy()); if (d) r.write(d); r.end();
  });
}
const med = v => { const s = v.filter(x => x >= 0).sort((a, b) => a - b); return s.length ? +s[Math.floor(s.length / 2)].toFixed(2) : null; };
const p95 = v => { const s = v.filter(x => x >= 0).sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(0.95 * s.length))].toFixed(2) : null; };
async function suite(label, base, pre, orig) {
  const o = { label }; const T = `${pre}/cse-in`; const ae = `ae-${label}`;
  await rq(base, 'DELETE', `${T}/${ae}`, null, null, orig);
  const reg = await rq(base, 'POST', T, 2, { 'm2m:ae': { rn: ae, api: 'Ninterop', rr: true, srv: ['3'], poa: [`http://${ip}:9999`] } }, orig);
  o.REG = { st: reg.st, rsc: reg.rsc, ms: +reg.ms.toFixed(2), aei: (() => { try { return JSON.parse(reg.b)['m2m:ae'].aei; } catch (e) { return reg.b.slice(0, 120); } })() };
  const cnt = await rq(base, 'POST', `${T}/${ae}`, 3, { 'm2m:cnt': { rn: 'data', mni: 100 } }, orig); o.CNT = { st: cnt.st, ms: +cnt.ms.toFixed(2) };
  const sub = await rq(base, 'POST', `${T}/${ae}/data`, 23, { 'm2m:sub': { rn: 'sub', nu: [`http://${ip}:9999`], enc: { net: [3] }, nct: 1 } }, orig); o.SUB = { st: sub.st, ms: +sub.ms.toFixed(2), b: sub.st >= 300 ? sub.b.slice(0, 160) : undefined };
  const n0 = notified; const cins = [];
  for (let i = 0; i < N; i++) cins.push(await rq(base, 'POST', `${T}/${ae}/data`, 4, { 'm2m:cin': { con: `v${i}`, cnf: 'text/plain:0' } }, orig));
  await new Promise(r => setTimeout(r, 1500));
  o.CIN = { n: N, ok: cins.filter(x => x.st === 201).length, p50: med(cins.map(x => x.ms)), p95: p95(cins.map(x => x.ms)), notified: notified - n0 };
  const rets = []; for (let i = 0; i < 20; i++) rets.push(await rq(base, 'GET', `${T}/${ae}/data/la`, null, null, orig));
  o.RET = { ok: rets.filter(x => x.st === 200).length, p50: med(rets.map(x => x.ms)), con: (() => { try { return JSON.parse(rets[0].b)['m2m:cin'].con; } catch (e) { return rets[0].b.slice(0, 80); } })() };
  const dis = await rq(base, 'GET', `${T}/${ae}?fu=1&ty=4&lim=5`, null, null, orig); o.DIS = { st: dis.st, ms: +dis.ms.toFixed(2), n: (() => { try { return JSON.parse(dis.b)['m2m:uril'].length; } catch (e) { return dis.b.slice(0, 80); } })() };
  const del = await rq(base, 'DELETE', `${T}/${ae}`, null, null, orig); o.DEL = { st: del.st, ms: +del.ms.toFixed(2) };
  return o;
}
(async () => {
  const out = { mode: MODE, ip };
  const csr = await rq('http://regsec:8001', 'GET', '/cse-in/id-mn', null, null, 'CAdmin'); out.csrAtOurCSE = { st: csr.st, b: csr.b.slice(0, 200) };
  let cb, w = 0; for (; w < 120; w++) { cb = await rq('http://acme:8080', 'GET', '/~/id-in/cse-in', null, null, 'CAdmin'); if (cb.st === 200) break; await new Promise(r => setTimeout(r, 1000)); }   // đợi ACME đăng ký xong
  out.cbViaAcme = { st: cb.st, waited_s: w, b: cb.b.slice(0, 200) };
  out.viaAcme = await suite('via-acme', 'http://acme:8080', '/~/id-in', 'Cinterop1');
  out.direct = await suite('direct', 'http://regsec:8001', '', 'Cinterop2');
  console.log(JSON.stringify(out, null, 1)); process.exit(0);
})();
