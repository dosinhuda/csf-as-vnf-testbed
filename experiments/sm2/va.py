# SPDX-License-Identifier: AGPL-3.0-or-later
p='sm2/csf-cse-sm2.js'; t=open(p).read()
def s(a,b):
    global t
    assert t.count(a)==1,(t.count(a),a); t=t.replace(a,b)
s("function listenAll() {\n",r"""// ---------- SM2: chuyển hai pha ----------
// Pod mới: GET /state (chép một, pod cũ vẫn phục vụ), rồi POST /handoff {host, ports, int, off}. Pod cũ ngừng nhận việc mới (giữ lại),
// đợi việc dở xong, đẩy hết journal xuống đĩa, trả phần journal từ byte off và seq. Pod mới đọc lại, mở cổng, POST /handoff-done.
// Pod cũ chuyển tiếp mọi việc bị giữ và việc đến sau sang pod mới, trả lời kèm Connection: close để kết nối dời đi.
// Nếu sau 10 s pod mới không báo xong thì pod cũ nhận việc lại và từ chối handoff-done (409); pod mới khi đó tự thoát.
const mig = { st: 'run', busy: 0, held: [], to: null, waiters: [] };
const migStat = { held: 0, fwd: 0, fwdErr: 0 };
const enter = () => { mig.busy++; let d = false; return () => { if (d) return; d = true; mig.busy--; if (!mig.busy) for (const w of mig.waiters.splice(0)) w(); }; };
// f chạy tại chỗ; g chuyển tiếp sang pod mới. Đang giữ thì xếp hàng.
function gate(f, g) {
  if (mig.st === 'run') return f();
  if (mig.st === 'fwd') return g();
  migStat.held++; mig.held.push([f, g]);
}
function release() { for (const [f, g] of mig.held.splice(0)) mig.st === 'fwd' ? g() : f(); }
function fwdMig(rq, res, body, port) {
  migStat.fwd++; res.setHeader('Connection', 'close');
  const h = { ...rq.headers }; delete h.connection; delete h['transfer-encoding']; h['content-length'] = Buffer.byteLength(body);
  const r = http.request({ host: mig.to.host, port, path: rq.url, method: rq.method, headers: h, agent }, rs => {
    const o = { ...rs.headers }; delete o.connection; delete o['keep-alive']; delete o['transfer-encoding']; res.writeHead(rs.statusCode, { ...o, Connection: 'close' }); rs.pipe(res); });
  r.on('error', e => { migStat.fwdErr++; console.error('chuyển tiếp:', e.message); if (!res.headersSent) res.writeHead(502); res.end(); });
  r.end(body);
}
const flushJ = () => new Promise(r => journal ? journal.write('', () => r()) : r());
async function handoff(m, res) {
  if (mig.st !== 'run') { res.writeHead(409); return res.end(); }
  mig.st = 'hold'; mig.t0 = now(); mig.to = m;
  if (mig.busy) await Promise.race([new Promise(r => mig.waiters.push(r)), new Promise(r => setTimeout(r, 5000))]);
  if (mig.busy) { mig.st = 'run'; release(); res.writeHead(503); return res.end(); }
  await flushJ();
  const b = fs.existsSync(JF) ? fs.readFileSync(JF) : Buffer.alloc(0);
  mig.timer = setTimeout(() => { if (mig.st === 'hold') { console.error('handoff quá hạn, nhận việc lại'); mig.st = 'run'; release(); } }, 10000);
  res.writeHead(200, { 'X-Seq': seq }); res.end(b.subarray(m.off));
}
const servers = [];
let conns = 0;
const track = s => { s.on('connection', c => { conns++; c.on('close', () => conns--); }); servers.push(s); return s; };
process.on('SIGTERM', () => {
  if (mig.st !== 'fwd') process.exit(0);
  const t0 = now();   // đợi ít nhất 7 s (dài hơn thời hạn 5 s của kết nối rỗi) và tới khi hết kết nối, tối đa 25 s
  setInterval(() => { const d = now() - t0; if ((d > 7000 && conns === 0) || d > 25000) { console.log(`thoát sau ${d} ms, còn ${conns} kết nối, ${JSON.stringify(migStat)}`); process.exit(0); } }, 200);
});

function listenAll() {
""")
s("for (const p of PORTS) http.createServer((rq, res) => {","PORTS.forEach((p, pi) => track(http.createServer((rq, res) => {")
s("readBody(rq, j => { if (j === null) return reply(res, rq, 400); mca(rq, res, j).catch(e => { console.error(e); reply(res, rq, 500); }); });\n}).listen(p);",
"""let raw = ''; rq.on('data', d => { raw += d; });
  readBody(rq, j => { if (j === null) return reply(res, rq, 400);
    gate(() => { const done = enter(); res.on('close', done); mca(rq, res, j).catch(e => { console.error(e); reply(res, rq, 500); }); }, () => fwdMig(rq, res, raw, mig.to.ports[pi])); });
})).listen(p));""")
s("// Giao diện CSF và số liệu\nhttp.createServer((rq, res) => {","// Giao diện CSF và số liệu\ntrack(http.createServer((rq, res) => {")
s("migrate: stats.migrate || null,","migrate: stats.migrate || null, mig: { st: mig.st, ...migStat, hold_ms: mig.hold || null },")
s("  if (rq.url === '/reset')","""  if (rq.url === '/handoff' && rq.method === 'POST') return readBody(rq, m => handoff(m, res));
  if (rq.url === '/handoff-done' && rq.method === 'POST') { const ok = mig.st === 'hold'; if (ok) { clearTimeout(mig.timer); mig.hold = now() - mig.t0; mig.st = 'fwd'; release(); } res.writeHead(ok ? 200 : 409); return res.end(JSON.stringify({ hold_ms: mig.hold, ...migStat })); }
  if (rq.url === '/reset')""")
s("readBody(rq, j => { const r = LOCAL[kind](j || {}); const d = JSON.stringify(r || {}); res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) }); res.end(d); });\n}).listen(INT_PORT,",
"""let raw = ''; rq.on('data', d => { raw += d; });
  readBody(rq, j => gate(() => { const r = LOCAL[kind](j || {}); const d = JSON.stringify(r || {}); res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) }); res.end(d); }, () => fwdMig(rq, res, raw, mig.to.int)));
})).listen(INT_PORT,""")
s("frameReader(sock, j => { const r = LOCAL[j.k] ? LOCAL[j.k](j.m || {}) : { code: 404 }; sock.write(frame({ i: j.i, r: r || {} })); });",
"""frameReader(sock, j => gate(() => { const r = LOCAL[j.k] ? LOCAL[j.k](j.m || {}) : { code: 404 }; sock.write(frame({ i: j.i, r: r || {} })); }, () => {
  const r = http.request({ host: mig.to.host, port: mig.to.int, path: `/csf/${j.k}`, method: 'POST', agent }, rs => { let b = ''; rs.on('data', d => { b += d; }); rs.on('end', () => { let o = { code: 500 }; try { o = JSON.parse(b); } catch (e) {} sock.write(frame({ i: j.i, r: o })); }); });
  r.on('error', () => sock.write(frame({ i: j.i, r: { code: 502 } }))); r.end(JSON.stringify(j.m || {})); }));""")
i=t.index("  if (process.env.STATE_FROM && JF) {"); j=t.index("  replay(); listenAll();")
t=t[:i]+r"""  if (process.env.STATE_FROM && JF) {
    const t0 = now(), U = process.env.STATE_FROM.replace(/\/$/, '');
    const get = (path, body) => new Promise((ok, no) => { const r = http.request(U + path, { method: body ? 'POST' : 'GET' }, rs => { const b = []; rs.on('data', d => b.push(d)); rs.on('error', no); rs.on('end', () => rs.statusCode === 200 ? ok({ b: Buffer.concat(b), h: rs.headers }) : no(new Error(`${path} ${rs.statusCode}`))); }); r.on('error', no); r.setTimeout(15000, () => r.destroy(new Error('quá hạn'))); r.end(body ? JSON.stringify(body) : undefined); });
    try {
      let b1 = (await get('/state')).b; b1 = b1.subarray(0, b1.lastIndexOf(10) + 1);   // bỏ dòng dở dang
      const t1 = now(), ip = process.env.HANDOFF_HOST || Object.values(require('os').networkInterfaces()).flat().find(x => x.family === 'IPv4' && !x.internal).address;
      const d = await get('/handoff', { host: ip, ports: PORTS, int: INT_PORT, off: b1.length });
      fs.writeFileSync(JF, Buffer.concat([b1, d.b]));
      replay(); seq = Math.max(seq, +d.h['x-seq'] || 0);
      listenAll();
      const e = await get('/handoff-done', {});
      stats.migrate = { ms: t1 - t0, bytes: b1.length, delta: d.b.length, total_ms: now() - t0, ...JSON.parse(e.b) };
      console.log('handoff ' + JSON.stringify(stats.migrate));
    } catch (e) { console.error('STATE_FROM:', e.message); process.exit(1); }
    return;
  }
"""+t[j:]
open(p,'w').write(t)
