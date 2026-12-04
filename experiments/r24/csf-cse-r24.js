// SPDX-License-Identifier: AGPL-3.0-or-later
// CSE oneM2M tách theo nhóm CSF (bài báo 3, giai đoạn 2). Cùng một mã chạy theo hai cách:
//   ROLE=mono                     một tiến trình giữ mọi nhóm CSF, lời gọi giữa các CSF là gọi hàm
//   ROLE=regsec|subnot|dmr|dmg|misc  mỗi nhóm một CNF, lời gọi giữa các CSF đi qua giao diện CSF (HTTP/JSON, cổng INT_PORT)
// Phần CSE hỗ trợ đủ cho bộ sinh tải: AE (ty 2), container (ty 3), contentInstance (ty 4), subscription (ty 23),
// đọc 'la', discovery (fu=1, ty, lim) và tải ảnh phần mềm của DMG (GET /cse-in/fw/<byte>).
//
// Giao diện CSF (đề xuất cho oneM2M; thân là JSON, mọi thông điệp mang tenant = service subscriber):
//   POST /csf/access    Security -> CSF bất kỳ: {orig, op, target} -> {ok, ae, ttl}   (kết quả được lưu đệm ttl giây)
//   POST /csf/policy    Security -> mọi CSF: {ae, op: "delete"}                     (xoá đệm khi AE bị xoá)
//   POST /csf/event     CSF giữ tài nguyên -> Subscription and Notification: {ri, pi, ty, op, rep, eid, ts}
//   POST /csf/query     Discovery -> CSF giữ tài nguyên: {base, ty, lim} -> {uril}
//   POST /csf/get       CSF bất kỳ -> CSF giữ tài nguyên: {ri} -> {ty, rep} hoặc 404
//   POST /csf/ae        CSF bất kỳ -> Registration: {ae} -> {aei, poa}
// Biến môi trường: ROLE, PORTS (mono: "8001,8002,8003,8004,8005"; CNF: một cổng), INT_PORT (9100),
//   REGSEC_URL, SUBNOT_URL, DMR_URL, DMG_URL, MISC_URL (URL giao diện CSF của các CNF khác), CSE_ID (/cse-in),
//   JOURNAL (tệp ghi nối tiếp các tài nguyên đã tạo, để trống thì không ghi).
// Vòng 2 (S7, cô lập lỗi): mỗi nhóm ghi journal phần trạng thái nó giữ (k: ae, deae, cnt, cin, sub) và đọc lại khi khởi động,
//   nên tiến trình chết rồi chạy lại (cùng pod, journal nằm trong emptyDir) vẫn giữ AE, container, CIN và subscription.
//   POST /fault trên cổng INT_PORT làm tiến trình dừng ngay (process.abort), để gây lỗi trong S7.
// Vòng 2 (S6, giới hạn theo tenant trong SUBNOT): NOTIFY_FAIR=1 thì thông báo vào hàng đợi riêng của từng tenant (khoá là AE gốc
//   của tài nguyên, mỗi tenant một AE ứng dụng trong testbed); bộ phát lấy lần lượt từng tenant, tối đa NOTIFY_INFLIGHT thông báo
//   đang gửi (16), mỗi tenant tối đa NOTIFY_RATE thông báo mỗi giây (0: không giới hạn) và NOTIFY_QMAX thông báo chờ (1000, quá thì bỏ).
// Vòng 3:
//   ROLE=dmrsub giữ DMR và SUBNOT trong một tiến trình (chế độ pool); sự kiện DMR -> SUBNOT là gọi hàm.
//   CSF_TRANSPORT=tcp: giao diện CSF đi qua kết nối TCP giữ lâu tới cổng INT_PORT+1, mỗi thông điệp một khung
//   (4 byte độ dài + JSON {i, k, m}), thay cho một yêu cầu HTTP mỗi lời gọi. CSF_BATCH=1: sự kiện tài nguyên gom trong
//   một vòng lặp sự kiện rồi gửi một lần (/csf/events, {list: [...]}).
//   Mcc (thử với CSE bên thứ ba): nhận đăng ký <remoteCSE> (ty 16: tạo, đọc, sửa, xoá ở REGSEC), CSEBase trả csi, cst, srv, poa;
//   hiểu đường dẫn SP-relative /~/<csi>/... và tuyệt đối /_/<sp>/<csi>/... (TS-0009). Ở chế độ tách, CNF nhận một yêu cầu Mca
//   không thuộc nhóm của nó (vì CSE bên kia chỉ biết một địa chỉ) thì chuyển nguyên yêu cầu tới cổng Mca của CNF chủ (MCA_<NHÓM>_URL,
//   mặc định http://<nhóm>:<cổng nhóm>); CSE_CSI (/id-in), CSE_SPI (SP-ID, //p3.example.net; ACME cần thuộc tính này), CSE_POA (địa chỉ Mca công bố trong CSEBase).
//   Migration: GET /state trên INT_PORT trả journal; STATE_FROM=<url giao diện CSF của pod cũ> thì pod mới tải journal
//   đó khi khởi động rồi đọc lại, trước khi mở cổng.
'use strict';
const http = require('http');
const fs = require('fs');
const net = require('net');

const ROLE = process.env.ROLE || 'mono';
const MONO = ROLE === 'mono';
const HAS = new Set(MONO ? ['regsec', 'subnot', 'dmr', 'dmg', 'misc'] : ROLE === 'dmrsub' ? ['dmr', 'subnot'] : [ROLE]);
const TCP = process.env.CSF_TRANSPORT === 'tcp', BATCH = process.env.CSF_BATCH === '1';
const PORTS = (process.env.PORTS || (MONO ? '8001,8002,8003,8004,8005' : '8001')).split(',').map(Number);
const INT_PORT = +(process.env.INT_PORT || 9100);
const BASE = process.env.CSE_ID || '/cse-in';
const CSI = process.env.CSE_CSI || '/id-in', SPI = process.env.CSE_SPI || '//p3.example.net', POA = (process.env.CSE_POA || '').split(',').filter(Boolean);
const MCA = { regsec: process.env.MCA_REGSEC_URL || 'http://regsec:8001', subnot: process.env.MCA_SUBNOT_URL || 'http://subnot:8002', dmr: process.env.MCA_DMR_URL || 'http://dmr:8003', dmg: process.env.MCA_DMG_URL || 'http://dmg:8004', misc: process.env.MCA_MISC_URL || 'http://misc:8005' };
const PEER = { regsec: process.env.REGSEC_URL, subnot: process.env.SUBNOT_URL, dmr: process.env.DMR_URL, dmg: process.env.DMG_URL, misc: process.env.MISC_URL };
const JF = process.env.JOURNAL;
let journal = null;   // mở khi ghi lần đầu, sau khi đã tải trạng thái (STATE_FROM)
const jw = o => { if (!JF) return; if (!journal) journal = fs.createWriteStream(JF, { flags: 'a' }); journal.write(JSON.stringify({ t: Date.now(), ...o }) + '\n'); };
const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });
const notifyAgent = new http.Agent({ keepAlive: false, maxSockets: 1024 });
let seq = 0;
const now = () => Date.now();
const ts = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, '');
const newRi = p => `${p}${(++seq).toString(36)}${process.pid.toString(36)}`;

// Thống kê cho hiệu chỉnh: số thao tác, thời gian CPU, số lời gọi CSF và thời gian của chúng, độ trễ phục vụ theo giây.
const stats = { ops: {}, calls: {}, served: [], lag: [], evq: 0, evqMax: 0, started: now() };
const cnt = (o, k, v = 1) => { o[k] = (o[k] || 0) + v; };
const callStat = (k, ms) => { const c = stats.calls[k] || (stats.calls[k] = { n: 0, ms: 0 }); c.n++; c.ms += ms; };

// ---------- Các nhóm CSF: trạng thái riêng của từng nhóm ----------
const reg = { aes: new Map(), csrs: new Map() };            // REGSEC: rn -> {ri, rn, aei, api, poa, ct}
const dmr = { res: new Map() };            // DMR: đường dẫn -> {ty, ri, rn, pi, rep, kids:[]}; CIN giữ tối đa mni bản
const sub = { byTarget: new Map() };       // SUBNOT: đường dẫn đích -> [{ri, rn, nu, net, nct, path}]
const FAIR = process.env.NOTIFY_FAIR === '1', NINF = +(process.env.NOTIFY_INFLIGHT || 16), NRATE = +(process.env.NOTIFY_RATE || 0), NQMAX = +(process.env.NOTIFY_QMAX || 1000);
const nq = new Map(), nOrder = []; let nInf = 0, nRr = 0, nTimer = null;   // hàng đợi thông báo theo tenant
const accessCache = new Map();             // mỗi CNF: `${orig}|${ae}` -> hết hạn (ms)

// Security: quyết định truy cập. Chủ AE (aei) và CAdmin được phép trên cây con của AE.
function accessDecide(m) {
  const ae = reg.aes.get(m.target);
  if (!ae) return { ok: false, code: 404 };
  return { ok: m.orig === 'CAdmin' || m.orig === ae.aei, ae: ae.rn, ttl: 30 };
}
function aeInfo(m) { const ae = reg.aes.get(m.ae); return ae ? { aei: ae.aei, poa: ae.poa } : null; }
// Bài báo 1: biểu diễn đầy đủ của AE (kèm activityPatternElements, "ape") và danh sách AE cho discovery tại CSEBase.
const aeRep = ae => ({ rn: ae.rn, ri: ae.ri, aei: ae.aei, api: ae.api, poa: ae.poa, ty: 2, ct: ae.ct, ...(ae.ape ? { ape: ae.ape } : {}) });
function aeGet(m) { const ae = reg.aes.get(m.ae); return ae ? { code: 200, rep: { 'm2m:ae': aeRep(ae) } } : { code: 404 }; }
function aeList() { return { uril: [...reg.aes.keys()].map(rn => `${BASE}/${rn}`) }; }

// DMR: tạo và đọc tài nguyên dữ liệu; mỗi CIN sinh một sự kiện tài nguyên gửi cho SUBNOT.
function dmrCreate(path, ty, body, orig) {
  const parent = dmr.res.get(path);
  const segs = path.split('/');
  if (!parent && !(segs.length === 3 && ty === 3)) return { code: 404 };
  if (ty === 3) {
    const c = body['m2m:cnt'] || {};
    const p = `${path}/${c.rn}`;
    if (dmr.res.has(p)) return { code: 409 };
    const r = { ty: 3, ri: newRi('cnt'), rn: c.rn, pi: path, mni: c.mni || 100, kids: [], rep: { rn: c.rn, ty: 3, ct: ts(), mni: c.mni || 100 } };
    r.rep.ri = r.ri; dmr.res.set(p, r);
    jw({ k: 'cnt', p, r: { ty: 3, ri: r.ri, rn: r.rn, pi: r.pi, mni: r.mni, rep: r.rep } });
    return { code: 201, rep: { 'm2m:cnt': r.rep } };
  }
  if (ty === 4) {
    if (!parent || parent.ty !== 3) return { code: 400 };
    const c = body['m2m:cin'] || {};
    const rn = `cin_${newRi('')}`;
    const rep = { rn, ri: newRi('cin'), ty: 4, pi: parent.ri, ct: ts(), cnf: c.cnf, con: c.con, cs: (c.con || '').length };
    parent.kids.push(rep);
    if (parent.kids.length > parent.mni) parent.kids.shift();
    jw({ k: 'cin', p: path, rep });
    return { code: 201, rep: { 'm2m:cin': rep }, event: { ri: rep.ri, pi: path, ty: 4, op: 'create', rep: { 'm2m:cin': rep }, eid: rep.ri, ts: now() } };
  }
  return { code: 400 };
}
function dmrGet(path) {
  if (path.endsWith('/la')) { const c = dmr.res.get(path.slice(0, -3)); const l = c && c.kids[c.kids.length - 1]; return l ? { code: 200, rep: { 'm2m:cin': l } } : { code: 404 }; }
  const r = dmr.res.get(path); return r ? { code: 200, rep: { [`m2m:${r.ty === 3 ? 'cnt' : 'cin'}`]: r.rep } } : { code: 404 };
}
function dmrQuery(m) {
  const out = [];
  for (const [p, r] of dmr.res) {
    if (!p.startsWith(m.base + '/')) continue;
    if (m.ty === 3 || !m.ty) out.push(p);
    if (m.ty === 4 || !m.ty) for (const k of r.kids) out.push(`${p}/${k.rn}`);
    if (out.length >= m.lim) break;
  }
  return { uril: out.slice(0, m.lim) };
}
function dmrDeleteAe(ae) { for (const p of [...dmr.res.keys()]) if (p === ae || p.startsWith(ae + '/')) dmr.res.delete(p); }

// SUBNOT: subscription và gửi thông báo. Thông báo đi thẳng từ CNF này tới AE (nu), mỗi thông báo một kết nối.
function subCreate(path, body) {
  const s = body['m2m:sub'] || {};
  const list = sub.byTarget.get(path) || [];
  if (list.some(x => x.rn === s.rn)) return { code: 409 };
  const x = { ri: newRi('sub'), rn: s.rn, nu: s.nu || [], net: (s.enc && s.enc.net) || [3], nct: s.nct || 1, path: `${path}/${s.rn}` };
  list.push(x); sub.byTarget.set(path, list); jw({ k: 'sub', p: path, x });
  for (const u of x.nu) sendNotify(u, { 'm2m:sgn': { vrq: true, sur: x.path } });   // yêu cầu xác minh
  return { code: 201, rep: { 'm2m:sub': { rn: x.rn, ri: x.ri, ty: 23, nu: x.nu, enc: { net: x.net }, nct: x.nct, ct: ts() } } };
}
function subEvent(e) {
  if (e.ts && stats.lag.length < 200000) stats.lag.push(now() - e.ts);   // trễ từ lúc tạo tài nguyên tới lúc SUBNOT xử lý sự kiện
  const list = sub.byTarget.get(e.pi); if (!list) return 0;
  let n = 0;
  for (const x of list) {
    if (!x.net.includes(3) || e.op !== 'create') continue;
    const rep = x.nct === 3 ? { 'm2m:uri': e.pi + '/' + e.rep['m2m:cin'].rn } : e.rep;
    for (const u of x.nu) { queueNotify(e.pi.split('/')[2], u, { 'm2m:sgn': { nev: { rep, net: 3 }, sur: x.path } }); n++; }
  }
  return n;
}
function subQuery(m) { const l = sub.byTarget.get(m.base) || []; return { uril: l.slice(0, m.lim || 100).map(x => x.path) }; }
function subDeleteAe(ae) { for (const p of [...sub.byTarget.keys()]) if (p === ae || p.startsWith(ae + '/')) sub.byTarget.delete(p); }
function queueNotify(ten, u, body) {
  if (!FAIR) return sendNotify(u, body);
  let t = nq.get(ten);
  if (!t) { t = { q: [], tok: NRATE, last: now() }; nq.set(ten, t); nOrder.push(ten); }
  if (t.q.length >= NQMAX) return cnt(stats.ops, 'NOTIFY_DROP');
  t.q.push([u, body]); pumpNotify();
}
// Lấy lần lượt từng tenant còn thông báo chờ và còn hạn mức; dừng khi đủ NOTIFY_INFLIGHT thông báo đang gửi.
function pumpNotify() {
  while (nInf < NINF) {
    let t = null;
    for (let k = 0; k < nOrder.length; k++) {
      const c = nq.get(nOrder[(nRr + k) % nOrder.length]);
      if (!c.q.length) continue;
      if (NRATE) { const n = now(); c.tok = Math.min(NRATE, c.tok + (n - c.last) * NRATE / 1000); c.last = n; if (c.tok < 1) continue; c.tok--; }
      t = c; nRr = (nRr + k + 1) % nOrder.length; break;
    }
    if (!t) { if (NRATE && !nTimer && nOrder.some(x => nq.get(x).q.length)) nTimer = setTimeout(() => { nTimer = null; pumpNotify(); }, 10); return; }
    const [u, body] = t.q.shift(); nInf++;
    sendNotify(u, body, () => { nInf--; pumpNotify(); });
  }
}
function sendNotify(u, body, done) {
  cnt(stats.ops, 'NOTIFY_SENT');
  const url = new URL(u); const data = JSON.stringify(body);
  const r = http.request({ host: url.hostname, port: url.port, path: url.pathname || '/', method: 'POST', agent: notifyAgent,
    headers: { 'X-M2M-Origin': BASE, 'X-M2M-RI': `n${++seq}`, 'X-M2M-RVI': '3', 'Content-Type': 'application/json;ty=0', 'Content-Length': Buffer.byteLength(data) } },
  res => res.resume());
  r.on('error', () => cnt(stats.ops, 'NOTIFY_ERR')); if (done) r.on('close', done); r.setTimeout(5000, () => r.destroy()); r.end(data);
}

// ---------- Giao diện CSF: gọi hàm khi mono, HTTP khi tách ----------
const LOCAL = {
  access: accessDecide, ae: aeInfo, aeget: aeGet, aelist: aeList, subq: subQuery,
  policy: m => { for (const k of [...accessCache.keys()]) if (k.endsWith('|' + m.ae)) accessCache.delete(k); if (!MONO && ROLE !== 'regsec') jw({ k: 'deae', rn: m.ae }); if (HAS.has('dmr')) dmrDeleteAe(`${BASE}/${m.ae}`); if (HAS.has('subnot')) subDeleteAe(`${BASE}/${m.ae}`); return {}; },
  event: m => ({ sent: subEvent(m) }),
  events: m => ({ sent: (m.list || []).reduce((a, e) => a + subEvent(e), 0) }),
  query: dmrQuery,
  get: m => dmrGet(m.ri),
};
const OWNER = { access: 'regsec', ae: 'regsec', aeget: 'regsec', aelist: 'regsec', subq: 'subnot', event: 'subnot', events: 'subnot', query: 'dmr', get: 'dmr', policy: null };
// Đường TCP: một kết nối giữ lâu tới mỗi CNF đích, khung = 4 byte độ dài (big-endian) + JSON.
const tcpPeers = new Map(); let tcpId = 0;
function frameReader(sock, onMsg) {
  let buf = Buffer.alloc(0);
  sock.on('data', d => { buf = buf.length ? Buffer.concat([buf, d]) : d;
    while (buf.length >= 4) { const n = buf.readUInt32BE(0); if (buf.length < 4 + n) break; const j = JSON.parse(buf.subarray(4, 4 + n)); buf = buf.subarray(4 + n); onMsg(j); } });
}
const frame = o => { const b = Buffer.from(JSON.stringify(o)); const h = Buffer.alloc(4); h.writeUInt32BE(b.length); return Buffer.concat([h, b]); };
function tcpPeer(owner) {
  let p = tcpPeers.get(owner); if (p && !p.dead) return p;
  const url = new URL(PEER[owner]); p = { wait: new Map(), dead: false };
  p.sock = net.connect(+url.port + 1, url.hostname); p.sock.setNoDelay(true);
  frameReader(p.sock, j => { const w = p.wait.get(j.i); if (w) { p.wait.delete(j.i); w(j.r); } });
  const fail = () => { p.dead = true; for (const w of p.wait.values()) w({ code: 502 }); p.wait.clear(); };
  p.sock.on('error', fail); p.sock.on('close', fail);
  tcpPeers.set(owner, p); return p;
}
function csfCallTcp(kind, msg, owner) {
  const t0 = process.hrtime.bigint(); const p = tcpPeer(owner); const i = ++tcpId;
  return new Promise(res => {
    const tm = setTimeout(() => { if (p.wait.delete(i)) res({ code: 502 }); }, 5000);
    p.wait.set(i, r => { clearTimeout(tm); callStat(`${kind}->${owner}`, Number(process.hrtime.bigint() - t0) / 1e6); res(r); });
    p.sock.write(frame({ i, k: kind, m: msg }));
  });
}
// Gom sự kiện: các sự kiện sinh trong cùng một vòng lặp sự kiện đi chung một lời gọi /csf/events.
let evBatch = null;
function sendEvent(e) {
  if (!BATCH || HAS.has('subnot')) return csfCall('event', e);
  if (!evBatch) { const b = evBatch = { list: [], done: null }; b.p = new Promise(r => { b.done = r; }); setImmediate(() => { evBatch = null; csfCall('events', { list: b.list }).then(b.done); }); }
  evBatch.list.push(e); return evBatch.p;
}
function csfCall(kind, msg, to) {
  const owner = to || OWNER[kind];
  if (HAS.has(owner)) return Promise.resolve(LOCAL[kind](msg));
  if (TCP) return csfCallTcp(kind, msg, owner);
  const t0 = process.hrtime.bigint(); const data = JSON.stringify(msg); const url = new URL(PEER[owner]);
  return new Promise(res => {
    const r = http.request({ host: url.hostname, port: url.port, path: `/csf/${kind}`, method: 'POST', agent,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, rs => {
      let b = ''; rs.on('data', d => { b += d; }); rs.on('end', () => { callStat(`${kind}->${owner}`, Number(process.hrtime.bigint() - t0) / 1e6); try { res(JSON.parse(b)); } catch (e) { res({ code: 500 }); } });
    });
    r.on('error', () => { cnt(stats.calls, `${kind}_err`); res({ code: 502 }); });
    r.setTimeout(5000, () => r.destroy()); r.end(data);
  });
}
async function checkAccess(orig, ae) {
  const k = `${orig}|${ae}`; const e = accessCache.get(k);
  if (e && e > now()) return { ok: true };
  const d = await csfCall('access', { orig, op: 'any', target: ae });
  if (d.ok) accessCache.set(k, now() + 1000 * (d.ttl || 30));
  return d;
}
const broadcastPolicy = ae => { if (MONO) return LOCAL.policy({ ae }); for (const r of ['dmr', 'subnot', 'misc', 'dmg']) if (PEER[r]) csfCall('policy', { ae, op: 'delete' }, r); };

// ---------- Mca: HTTP binding ----------
const RSC = { 200: 2000, 201: 2001, 202: 2002, 400: 4000, 403: 4103, 404: 4004, 409: 4105, 500: 5000, 502: 5000 };
function reply(res, rq, code, rep) {
  const data = rep ? JSON.stringify(rep) : '';
  res.writeHead(code, { 'X-M2M-RSC': RSC[code] || 5000, 'X-M2M-RI': rq.headers['x-m2m-ri'] || '', 'X-M2M-RVI': '3', 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
  res.end(data);
}
const FW = Buffer.alloc(4 << 20, 0x5a);    // ảnh phần mềm mẫu, tối đa 4 MiB

// Nhóm chủ của một yêu cầu Mca (chế độ tách), theo Bảng II: REGSEC đăng ký AE và CSE, SUBNOT subscription, DMR dữ liệu, MISC discovery, DMG ảnh.
function ownerOf(m, path, segs, ty, u) {
  if (segs[2] === 'fw') return 'dmg';
  if (u.searchParams.get('fu') === '1') return +u.searchParams.get('ty') === 2 ? 'regsec' : 'misc';
  if (path === BASE) return 'regsec';
  if (segs.length === 3 && !(m === 'POST' && (ty === 3 || ty === 4))) return 'regsec';   // AE hoặc <remoteCSE>; tạo con dưới AE thuộc DMR
  if (m === 'POST' && ty === 23) return 'subnot';
  return 'dmr';
}
function forward(own, rq, res, body, path, u) {
  cnt(stats.ops, 'FWD'); const t0 = process.hrtime.bigint(); const url = new URL(MCA[own]); const data = body && Object.keys(body).length ? JSON.stringify(body) : '';
  const h = { ...rq.headers }; delete h.host; h['content-length'] = Buffer.byteLength(data);
  const r = http.request({ host: url.hostname, port: url.port, path: path + u.search, method: rq.method, headers: h, agent }, rs => {
    res.writeHead(rs.statusCode, rs.headers); rs.pipe(res); rs.on('end', () => callStat(`mca->${own}`, Number(process.hrtime.bigint() - t0) / 1e6));
  });
  r.on('error', () => reply(res, rq, 502)); r.end(data);
}
async function mca(rq, res, body) {
  const u = new URL(rq.url, 'http://x'); let p0 = u.pathname;
  if (p0.startsWith('/_/')) p0 = p0.slice(p0.indexOf('/', 3)); else if (p0.startsWith('/~/')) p0 = p0.slice(2);   // tuyệt đối, SP-relative
  if (p0.startsWith(CSI + '/')) p0 = p0.slice(CSI.length);
  const path = p0.replace(/\/$/, ''); const orig = rq.headers['x-m2m-origin'] || '';
  const ty = +((rq.headers['content-type'] || '').match(/ty=(\d+)/) || [])[1];
  const segs = path.split('/');                     // ['', 'cse-in', ae, cnt, ...]
  const aeRn = segs[2];
  // Chế độ tách: chuyển yêu cầu không thuộc nhóm này tới CNF chủ (Mcc chỉ biết một địa chỉ).
  if (!MONO) { const own = ownerOf(rq.method, path, segs, ty, u); if (own && !HAS.has(own)) return forward(own, rq, res, body, path, u); }
  // <remoteCSE> (Mcc): REGSEC giữ các bản đăng ký của CSE khác
  if (path === BASE && rq.method === 'POST' && ty === 16) {
    cnt(stats.ops, 'CSR'); const c = body['m2m:csr'] || {}; const rn = c.rn || (c.csi || orig).replace(/^\//, '');
    if (reg.csrs.has(rn)) return reply(res, rq, 409);
    const rep = { ...c, rn, ri: newRi('csr'), ty: 16, pi: CSI.slice(1), ct: ts(), lt: ts() }; reg.csrs.set(rn, rep); jw({ k: 'csr', rep });
    return reply(res, rq, 201, { 'm2m:csr': rep });
  }
  if (segs.length === 3 && reg.csrs.has(aeRn)) {
    const c = reg.csrs.get(aeRn);
    if (rq.method === 'GET') return reply(res, rq, 200, { 'm2m:csr': c });
    if (rq.method === 'PUT') { Object.assign(c, (body || {})['m2m:csr'] || {}, { lt: ts() }); return reply(res, rq, 200, { 'm2m:csr': c }); }
    if (rq.method === 'DELETE') { reg.csrs.delete(aeRn); jw({ k: 'decsr', rn: aeRn }); return reply(res, rq, 200); }
  }
  // Tải ảnh phần mềm (DMG): GET /cse-in/fw/<byte>
  if (aeRn === 'fw' && rq.method === 'GET') {
    cnt(stats.ops, 'FW'); const n = Math.min(+segs[3] || 1 << 20, FW.length);
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': n, 'X-M2M-RSC': 2000 }); return res.end(FW.subarray(0, n));
  }
  if (path === BASE && rq.method === 'GET' && u.searchParams.get('fu') !== '1') return reply(res, rq, 200, { 'm2m:cb': { ri: CSI.slice(1), rn: BASE.slice(1), csi: CSI, spi: SPI, ty: 5, cst: 1, srv: ['3'], srt: [2, 3, 4, 5, 16, 23], poa: POA, ct: '20260101T000000' } });
  // Đăng ký AE (Registration)
  if (path === BASE && rq.method === 'POST' && ty === 2) {
    cnt(stats.ops, 'REG');
    const a = body['m2m:ae'] || {};
    if (reg.aes.has(a.rn)) return reply(res, rq, 409);
    const ae = { ri: newRi('ae'), rn: a.rn, aei: orig || `C${newRi('')}`, api: a.api, poa: a.poa || [], ct: ts(), ape: a.ape };
    reg.aes.set(a.rn, ae); jw({ k: 'ae', ae });
    return reply(res, rq, 201, { 'm2m:ae': { ...aeRep(ae), rr: !!a.rr } });
  }
  if (segs.length === 3 && rq.method === 'DELETE') {
    cnt(stats.ops, 'DEREG');
    const ae = reg.aes.get(aeRn); if (!ae) return reply(res, rq, 404);
    if (orig !== ae.aei && orig !== 'CAdmin') return reply(res, rq, 403);
    reg.aes.delete(aeRn); jw({ k: 'deae', rn: aeRn }); broadcastPolicy(aeRn); return reply(res, rq, 200);
  }
  // Discovery tại CSEBase (CAdmin): danh sách AE, để bộ trích gợi ý đọc activityPatternElements.
  if (path === BASE && rq.method === 'GET' && u.searchParams.get('fu') === '1' && +u.searchParams.get('ty') === 2) {
    if (orig !== 'CAdmin') return reply(res, rq, 403);
    cnt(stats.ops, 'DIS'); const q = await csfCall('aelist', {}); return reply(res, rq, 200, { 'm2m:uril': q.uril || [] });
  }
  if (!aeRn) return reply(res, rq, 400);
  const acc = await checkAccess(orig, aeRn);
  if (!acc.ok) return reply(res, rq, acc.code === 404 ? 404 : 403);
  // Discovery
  if (rq.method === 'GET' && u.searchParams.get('fu') === '1') {
    cnt(stats.ops, 'DIS');
    const dty = +u.searchParams.get('ty') || 0, lim = +u.searchParams.get('lim') || 100;
    const q = await csfCall(dty === 23 ? 'subq' : 'query', { base: path, ty: dty, lim });
    return reply(res, rq, 200, { 'm2m:uril': q.uril || [] });
  }
  if (rq.method === 'GET' && segs.length === 3) { cnt(stats.ops, 'RET'); const r = await csfCall('aeget', { ae: aeRn }); return reply(res, rq, r.code || 200, r.rep); }
  if (rq.method === 'GET') { cnt(stats.ops, 'RET'); const r = HAS.has('dmr') ? dmrGet(path) : await csfCall('get', { ri: path }); return reply(res, rq, r.code, r.rep); }
  if (rq.method === 'POST' && ty === 23) {
    cnt(stats.ops, 'SUB');
    const t = HAS.has('dmr') ? dmrGet(path) : await csfCall('get', { ri: path });
    if (t.code !== 200) return reply(res, rq, 404);
    const r = subCreate(path, body); return reply(res, rq, r.code, r.rep);
  }
  if (rq.method === 'POST' && (ty === 3 || ty === 4)) {
    cnt(stats.ops, ty === 3 ? 'CNT' : 'CIN');
    const r = dmrCreate(path, ty, body, orig);
    reply(res, rq, r.code, r.rep);
    // sự kiện tài nguyên, gửi sau khi đã trả lời AE; evq đếm sự kiện đã gửi mà chưa được SUBNOT trả lời (bài báo 1)
    if (r.event) { stats.evq++; if (stats.evq > stats.evqMax) stats.evqMax = stats.evq; Promise.resolve(sendEvent(r.event)).then(() => { stats.evq--; }); }
    return;
  }
  return reply(res, rq, 400);
}

// Đọc lại journal: áp các bản ghi của nhóm này (mono: mọi bản ghi), bỏ bản ghi kiểu cũ (không có k).
function applyLine(j) {
  if (j.k === 'ae') reg.aes.set(j.ae.rn, j.ae);
  else if (j.k === 'csr') reg.csrs.set(j.rep.rn, j.rep);
  else if (j.k === 'decsr') reg.csrs.delete(j.rn);
  else if (j.k === 'deae') { reg.aes.delete(j.rn); dmrDeleteAe(`${BASE}/${j.rn}`); subDeleteAe(`${BASE}/${j.rn}`); }
  else if (j.k === 'cnt') dmr.res.set(j.p, { ...j.r, kids: [] });
  else if (j.k === 'cin') { const c = dmr.res.get(j.p); if (c) { c.kids.push(j.rep); if (c.kids.length > c.mni) c.kids.shift(); } }
  else if (j.k === 'sub') { const list = sub.byTarget.get(j.p) || []; if (!list.some(x => x.rn === j.x.rn)) list.push(j.x); sub.byTarget.set(j.p, list); }
  else return false;
  return true;
}
function applyText(s) { let n = 0; for (const l of s.split('\n')) { let j; try { j = JSON.parse(l); } catch (e) { continue; } if (applyLine(j)) n++; } return n; }
function replay() {
  if (!JF || !fs.existsSync(JF)) return;
  const t0 = now(); const n = applyText(fs.readFileSync(JF, 'utf8'));
  seq += 2 * n;   // ri mới không trùng ri đã đọc lại (mỗi bản ghi dùng tối đa hai số thứ tự)
  stats.replay = { n, ms: now() - t0 };
  console.log(`journal: đọc lại ${n} bản ghi trong ${stats.replay.ms} ms`);
}
function readBody(rq, cb) { let b = ''; rq.on('data', d => { b += d; }); rq.on('end', () => { let j = {}; try { j = b ? JSON.parse(b) : {}; } catch (e) { j = null; } cb(j); }); }

// ---------- SM2: chuyển hai pha ----------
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

function listenAll() { listenMca(); listenInt(); }
let mcaUp = false;
function listenMca() {
if (mcaUp) return; mcaUp = true;
PORTS.forEach((p, pi) => track(http.createServer((rq, res) => {
  const t0 = process.hrtime.bigint();
  res.on('finish', () => { if (stats.served.length < 200000) stats.served.push(Number(process.hrtime.bigint() - t0) / 1e6); });
  let raw = ''; rq.on('data', d => { raw += d; });
  readBody(rq, j => { if (j === null) return reply(res, rq, 400);
    gate(() => { const done = enter(); res.on('close', done); mca(rq, res, j).catch(e => { console.error(e); reply(res, rq, 500); }); }, () => fwdMig(rq, res, raw, mig.to.ports[pi])); });
})).listen(p));
}
function listenInt() {
// Giao diện CSF và số liệu
track(http.createServer((rq, res) => {
  const kind = rq.url.replace(/^\/csf\//, '');
  if (rq.url === '/metrics') {
    const s = stats.served.splice(0).sort((a, b) => a - b); const q = x => s.length ? s[Math.min(s.length - 1, Math.floor(x * s.length))] : 0;
    const l = stats.lag.splice(0).sort((a, b) => a - b); const ql = x => l.length ? l[Math.min(l.length - 1, Math.floor(x * l.length))] : 0;
    const c = process.cpuUsage(); const m = process.memoryUsage();
    const d = JSON.stringify({ role: ROLE, t: now(), ops: stats.ops, calls: stats.calls, cpu_ms: (c.user + c.system) / 1000, rss_mb: m.rss / 1048576, served: { n: s.length, p50: q(0.5), p95: q(0.95), p99: q(0.99) }, lag: { n: l.length, p50: ql(0.5), p95: ql(0.95) }, evq: stats.evq, evqMax: stats.evqMax, replay: stats.replay || null, migrate: stats.migrate || null, ha: HA ? { role: HA.role, off: HA.off, polls: HA.polls, promoted: HA.promoted || null } : null, mig: { st: mig.st, ...migStat, hold_ms: mig.hold || null }, nq: FAIR ? Object.fromEntries(nOrder.map(x => [x, nq.get(x).q.length])) : null, up_s: (now() - stats.started) / 1000 });
    stats.evqMax = stats.evq;
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(d);
  }
  if (rq.url === '/fault' && rq.method === 'POST') { console.error('fault: dừng tiến trình theo yêu cầu (S7)'); process.abort(); }
  if (rq.url === '/role') { const d = JSON.stringify({ role: HA ? HA.role : 'active' }); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(d); }
  if (rq.url.startsWith('/state') && HA && HA.role === 'standby') { res.writeHead(503); return res.end(); }
  if (rq.url.startsWith('/state')) { const off = +(new URL(rq.url, 'http://x').searchParams.get('off') || 0);
    return flushJ().then(() => { res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'X-Seq': seq }); if (!(JF && fs.existsSync(JF))) return res.end(); const b = fs.readFileSync(JF); res.end(b.subarray(Math.min(off, b.length))); }); }
  if (rq.url === '/handoff' && rq.method === 'POST') return readBody(rq, m => handoff(m, res));
  if (rq.url === '/handoff-done' && rq.method === 'POST') { const ok = mig.st === 'hold'; if (ok) { clearTimeout(mig.timer); mig.hold = now() - mig.t0; mig.st = 'fwd'; release(); } res.writeHead(ok ? 200 : 409); return res.end(JSON.stringify({ hold_ms: mig.hold, ...migStat })); }
  if (rq.url === '/reset') { stats.ops = {}; stats.calls = {}; stats.served = []; stats.lag = []; res.writeHead(200); return res.end(); }
  if (!LOCAL[kind]) { res.writeHead(404); return res.end(); }
  let raw = ''; rq.on('data', d => { raw += d; });
  readBody(rq, j => gate(() => { const r = LOCAL[kind](j || {}); const d = JSON.stringify(r || {}); res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) }); res.end(d); }, () => fwdMig(rq, res, raw, mig.to.int)));
})).listen(INT_PORT, () => console.log(`csf-cse ${ROLE} Mca ${PORTS.join(',')} CSF ${INT_PORT}${TCP ? ' tcp ' + (INT_PORT + 1) : ''}${BATCH ? ' batch' : ''}`));
// Giao diện CSF qua TCP (CSF_TRANSPORT=tcp ở phía gọi); phía nhận luôn mở cổng INT_PORT+1.
net.createServer(sock => { sock.setNoDelay(true); frameReader(sock, j => gate(() => { const r = LOCAL[j.k] ? LOCAL[j.k](j.m || {}) : { code: 404 }; sock.write(frame({ i: j.i, r: r || {} })); }, () => {
  const r = http.request({ host: mig.to.host, port: mig.to.int, path: `/csf/${j.k}`, method: 'POST', agent }, rs => { let b = ''; rs.on('data', d => { b += d; }); rs.on('end', () => { let o = { code: 500 }; try { o = JSON.parse(b); } catch (e) {} sock.write(frame({ i: j.i, r: o })); }); });
  r.on('error', () => sock.write(frame({ i: j.i, r: { code: 502 } }))); r.end(JSON.stringify(j.m || {})); })); sock.on('error', () => {}); }).listen(INT_PORT + 1);
}
// R24, dự phòng nóng (PEER=<giao diện CSF của pod kia>, PRIMARY=1 ở pod chủ ban đầu): pod dự phòng chép journal của pod chủ mỗi
// HA_POLL_MS (100) và áp từng bản ghi; HA_FAILS (3) lần liền không lấy được thì lên làm chủ, cộng 10000 vào seq và mở cổng Mca.
// Pod khởi động lại thì xuống làm dự phòng, xoá journal của mình và chép lại toàn bộ khi pod kia đã làm chủ. Pod dự phòng trả 503
// cho /state, nên pod kia vẫn thấy lỗi và lên làm chủ.
const HA = process.env.PEER ? { peer: process.env.PEER.replace(/\/$/, ''), role: 'standby', off: 0, fails: 0, polls: 0, synced: false } : null;
function getRaw(u, ms) { return new Promise((ok, no) => { const r = http.get(u, rs => { const b = []; rs.on('data', d => b.push(d)); rs.on('error', no); rs.on('end', () => rs.statusCode === 200 ? ok({ b: Buffer.concat(b), h: rs.headers }) : no(new Error('' + rs.statusCode))); }); r.on('error', no); r.setTimeout(ms, () => r.destroy(new Error('quá hạn'))); }); }
async function haStart() {
  // Chỉ lần khởi động đầu (journal trống) của pod PRIMARY mới làm chủ; mọi lần khởi động lại (journal trong emptyDir còn) đều làm dự phòng.
  const first = !JF || !fs.existsSync(JF) || fs.statSync(JF).size === 0;
  if (process.env.PRIMARY === '1' && first) { HA.role = 'active'; replay(); listenAll(); console.log('HA: làm chủ'); return; }
  console.log('HA: dự phòng' + (first ? '' : ' (khởi động lại)')); if (JF) fs.writeFileSync(JF, ''); listenInt();
  const P = +(process.env.HA_POLL_MS || 100), N = +(process.env.HA_FAILS || 3);
  const loop = async () => {
    if (HA.role !== 'standby') return;
    try {
      const r = await getRaw(`${HA.peer}/state?off=${HA.off}`, 2 * P); let b = r.b; b = b.subarray(0, b.lastIndexOf(10) + 1);
      if (b.length) { fs.appendFileSync(JF, b); applyText(b.toString('utf8')); HA.off += b.length; }
      seq = Math.max(seq, +r.h['x-seq'] || 0); HA.fails = 0; HA.synced = true; HA.polls++;
    } catch (e) {
      if (++HA.fails >= N && HA.synced) { HA.role = 'active'; seq += 10000; HA.promoted = { t: now(), off: HA.off }; listenMca(); console.log('HA: lên làm chủ, off ' + HA.off); return; }
    }
    setTimeout(loop, P);
  };
  loop();
}
// Khởi động: tải trạng thái từ pod cũ (migration) nếu có STATE_FROM, đọc lại journal, rồi mới mở cổng.
(async () => {
  if (HA) return haStart();
  if (process.env.STATE_FROM && JF) {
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
  replay(); listenAll();
})();
