// SPDX-License-Identifier: AGPL-3.0-or-later
// R28B (bài 3): cửa sổ sau thu hồi. Mỗi lượt: đăng ký AE, tạo container, ghi CIN mỗi 20 ms bằng chính AE; sau một khoảng ngẫu nhiên
// đều trong [1, TTL + 1] giây, CAdmin huỷ đăng ký AE; ghi tiếp tới khi 5 lần liền lỗi hoặc quá TTL + 5 giây.
// Cửa sổ = thời điểm gửi của lần ghi thành công cuối trừ thời điểm nhận trả lời DELETE (âm hoặc 0 nghĩa là không còn ghi được).
// Dùng: node thu-hoi.js --host 192.168.1.112 --reg 30081 --dmr 30083 --ttl 30 --n 20 --tag Q-giao-30 --out kq.jsonl
'use strict';
const http = require('http'); const fs = require('fs');
const a = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i += 2) a[av[i].slice(2)] = av[i + 1];
const H = a.host || '127.0.0.1', REG = +(a.reg || 8001), DMR = +(a.dmr || 8003), TTL = +(a.ttl || 30), N = +(a.n || 20), TAG = a.tag || 'x';
const agent = new http.Agent({ keepAlive: true, maxSockets: 4 });
const now = () => Number(process.hrtime.bigint()) / 1e6;
function rq(port, method, path, orig, ty, body) {
  return new Promise(res => {
    const d = body ? JSON.stringify(body) : '';
    const r = http.request({ host: H, port, path, method, agent, headers: { 'X-M2M-Origin': orig, 'X-M2M-RI': 'r', 'X-M2M-RVI': '3', Accept: 'application/json',
      ...(ty ? { 'Content-Type': `application/json;ty=${ty}` } : {}), 'Content-Length': Buffer.byteLength(d) } }, rs => { rs.resume(); rs.on('end', () => res(rs.statusCode)); });
    r.on('error', () => res(0)); r.setTimeout(5000, () => r.destroy()); r.end(d);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let seed = +(a.seed || 1); const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
(async () => {
  const out = fs.createWriteStream(a.out || '/dev/stdout', { flags: 'a' }); const run = Date.now();
  for (let i = 0; i < N; i++) {
    const rn = `r28-${run}-${i}`, orig = `C${rn}`;
    const c1 = await rq(REG, 'POST', '/cse-in', orig, 2, { 'm2m:ae': { rn, api: 'Nr28', rr: false, srv: ['3'] } });
    const c2 = await rq(DMR, 'POST', `/cse-in/${rn}`, orig, 3, { 'm2m:cnt': { rn: 'd' } });
    if (c1 !== 201 || c2 !== 201) { out.write(JSON.stringify({ tag: TAG, i, loi: `thiết lập ${c1} ${c2}` }) + '\n'); continue; }
    const wait = 1000 * (1 + rnd() * TTL); const rec = []; let stop = false, tDel = null, codeDel = null, fail = 0;
    const writer = (async () => { while (!stop) { const t = now(); const c = await rq(DMR, 'POST', `/cse-in/${rn}/d`, orig, 4, { 'm2m:cin': { con: 'x' } }); rec.push([t, c]);
      if (tDel !== null) { fail = c === 201 ? 0 : fail + 1; if (fail >= 5 || now() - tDel > 1000 * (TTL + 5)) stop = true; } await sleep(Math.max(0, 20 - (now() - t))); } })();
    await sleep(wait); codeDel = await rq(REG, 'DELETE', `/cse-in/${rn}`, 'CAdmin'); tDel = now();
    await writer;
    const okAfter = rec.filter(([t, c]) => t >= tDel && c === 201); const last = okAfter.length ? okAfter[okAfter.length - 1][0] : null;
    const firstFail = rec.find(([t, c]) => t >= tDel && c !== 201);
    out.write(JSON.stringify({ tag: TAG, i, ttl: TTL, cho_ms: Math.round(wait), del: codeDel, ghi_truoc: rec.filter(([t]) => t < tDel).length,
      ghi_sau_ok: okAfter.length, cua_so_ms: last === null ? 0 : +(last - tDel).toFixed(1), loi_dau: firstFail ? firstFail[1] : null }) + '\n');
  }
  out.end(); agent.destroy();
})();
