# SPDX-License-Identifier: AGPL-3.0-or-later
p='csf-cse-r24.js'; t=open(p).read()
def s(a,b,n=1):
    global t
    assert t.count(a)==n,(t.count(a),a[:70]); t=t.replace(a,b)
# 1) replay tách thành applyLine
i=t.index("function replay() {"); j=t.index("function readBody")
t=t[:i]+r"""function applyLine(j) {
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
"""+t[j:]
# 2) listenAll -> listenMca + listenInt
s("function listenAll() {\nPORTS.forEach(","function listenAll() { listenMca(); listenInt(); }\nlet mcaUp = false;\nfunction listenMca() {\nif (mcaUp) return; mcaUp = true;\nPORTS.forEach(")
s("})).listen(p));\n\n// Giao diện CSF và số liệu\n","})).listen(p));\n}\nfunction listenInt() {\n// Giao diện CSF và số liệu\n")
# 3) /state?off=N, /role
s("  if (rq.url === '/state') { res.writeHead(200, { 'Content-Type': 'application/x-ndjson' }); return JF && fs.existsSync(JF) ? fs.createReadStream(JF).pipe(res) : res.end(); }",
"""  if (rq.url === '/role') { const d = JSON.stringify({ role: HA ? HA.role : 'active' }); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(d); }
  if (rq.url.startsWith('/state')) { const off = +(new URL(rq.url, 'http://x').searchParams.get('off') || 0);
    return flushJ().then(() => { res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'X-Seq': seq }); if (!(JF && fs.existsSync(JF))) return res.end(); const b = fs.readFileSync(JF); res.end(b.subarray(Math.min(off, b.length))); }); }""")
s("migrate: stats.migrate || null,","migrate: stats.migrate || null, ha: HA ? { role: HA.role, off: HA.off, polls: HA.polls, promoted: HA.promoted || null } : null,")
# 4) khởi động dự phòng
s("// Khởi động: tải trạng thái từ pod cũ (migration) nếu có STATE_FROM, đọc lại journal, rồi mới mở cổng.\n(async () => {",
r"""// R24, dự phòng nóng (PEER=<giao diện CSF của pod kia>, PRIMARY=1 ở pod chủ ban đầu): pod dự phòng chép journal của pod chủ mỗi
// HA_POLL_MS (100) và áp từng bản ghi; HA_FAILS (3) lần liền không lấy được thì lên làm chủ, cộng 10000 vào seq và mở cổng Mca.
// Pod khởi động lại mà pod kia đang làm chủ thì xuống làm dự phòng, xoá journal của mình và chép lại toàn bộ.
const HA = process.env.PEER ? { peer: process.env.PEER.replace(/\/$/, ''), role: 'standby', off: 0, fails: 0, polls: 0, synced: false } : null;
function getRaw(u, ms) { return new Promise((ok, no) => { const r = http.get(u, rs => { const b = []; rs.on('data', d => b.push(d)); rs.on('error', no); rs.on('end', () => rs.statusCode === 200 ? ok({ b: Buffer.concat(b), h: rs.headers }) : no(new Error('' + rs.statusCode))); }); r.on('error', no); r.setTimeout(ms, () => r.destroy(new Error('quá hạn'))); }); }
async function haStart() {
  let peerRole = null; try { peerRole = JSON.parse((await getRaw(HA.peer + '/role', 500)).b).role; } catch (e) {}
  if (process.env.PRIMARY === '1' && peerRole !== 'active') { HA.role = 'active'; replay(); listenAll(); console.log('HA: làm chủ'); return; }
  console.log('HA: dự phòng, pod kia ' + peerRole); if (JF) fs.writeFileSync(JF, ''); listenInt();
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
  if (HA) return haStart();""")
open(p,'w').write(t)
