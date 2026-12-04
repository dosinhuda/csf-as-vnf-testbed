// SPDX-License-Identifier: AGPL-3.0-or-later
// Mô hình tải ảnh S8 của R21 (bài 3): 2 tenant, mỗi tenant 20 luồng TCP song song, mỗi luồng tải 1 MiB từ DMG ở cloud.
// Chiều xuống: DMG -> policer DMG của tenant (4 Mbit/s, burst 64 KiB, bỏ gói) -> UE. Không netem chiều này.
// Chiều lên: UE -> policer ACK của tenant (112 kbit/s, burst 3 KiB, bỏ gói) -> netem WAN dùng chung (trễ, rung pha, mất gói,
// giữ thứ tự gói như netem có rate) -> DMG.
// TCP bên gửi: cửa sổ đầu 10, khởi động chậm, tránh nghẽn kiểu Reno, phát hiện mất bằng SACK (3 đoạn SACK phía trên),
// hết giờ chờ theo RFC 6298 với RTO tối thiểu 200 ms và lùi gấp đôi; khi hết giờ, cwnd = 1 và mọi đoạn chưa SACK coi như mất
// (gửi lại từ snd_una như Linux). Không mô hình TLP, RACK, F-RTO, CUBIC, pacing. Bên nhận: ACK mỗi 2 đoạn, ACK trễ 40 ms,
// ACK ngay khi nhận đoạn sai thứ tự hoặc lấp lỗ; ACK mang đủ các khối SACK.
// Mọi tham số lấy từ cấu hình testbed (tc-fabric2.sh, netem của R21), không chỉnh theo kết quả đo.
// Dùng: node r21-tcp.js [số hạt giống]  -> in JSON theo hồ sơ WAN.
'use strict';
const { Sim } = require('./core');

const MSS = 1448, WIRE = 1514, ACKB = 66, FILE = 1048576;
const NSEG = Math.ceil(FILE / MSS);
const CFG = { dlRate: 4e6, dlBurst: 65536, ackRate: 112e3, ackBurst: 3072, edgeOneWay: 0.0004, ueOneWay: 0.00088,
  cloudExtra: 0.0004, nicRate: 1e9, dsRate: 0, dsBuf: 0, flows: 20, tenants: 2, start: 10, rtoMin: 0.2, rtoInit: 1, delack: 0.04, iw: 10, end: 400 };

// Phân phối paretonormal của netem, gần đúng: 3/4 chuẩn + 1/4 Pareto (alpha 3) chuẩn hoá về trung bình 0, độ lệch 1.
function pn(r) {
  const z = Math.sqrt(-2 * Math.log(1 - r.u())) * Math.cos(2 * Math.PI * r.u());
  const a = 3, xm = 1, mean = a * xm / (a - 1), sd = Math.sqrt(xm * xm * a / ((a - 1) ** 2 * (a - 2)));
  const p = (xm / Math.pow(1 - r.u(), 1 / a) - mean) / sd;
  return 0.75 * z + 0.25 * p;
}
// Netem: trễ base + jitter*pn, mất với xác suất loss, giữ thứ tự (thời điểm gửi không sớm hơn gói trước).
class Netem {
  constructor(sim, base, jitter, loss) { Object.assign(this, { sim, base, jitter, loss }); this.last = 0; this.lost = 0; }
  in(p, next) {
    if (this.loss && this.sim.r.u() < this.loss) { this.lost++; return; }
    const d = Math.max(0, this.base + (this.jitter ? this.jitter * pn(this.sim.r) : 0));
    const t = Math.max(this.sim.now + d, this.last); this.last = t;
    this.sim.at(t, () => next(p));
  }
}
class Police {
  constructor(sim, rate, burst) { Object.assign(this, { sim, rate, burst }); this.tok = burst; this.t = 0; this.drops = 0; this.pass = 0; this.bytes = 0; }
  in(p, next) {
    this.tok = Math.min(this.burst, this.tok + (this.sim.now - this.t) * this.rate / 8); this.t = this.sim.now;
    if (this.tok >= p.size) { this.tok -= p.size; this.pass++; this.bytes += p.size; next(p); } else this.drops++;
  }
}
// Hàng FIFO có giới hạn sau policer (đoạn UPF, gNB, UE): tốc độ dsRate, tối đa dsBuf gói, đầy thì bỏ gói đến sau.
class Fifo {
  constructor(sim, rate, buf) { Object.assign(this, { sim, rate, buf }); this.free = 0; this.n = 0; this.drops = 0; }
  in(p, next) { if (this.n >= this.buf) { this.drops++; return; } this.n++;
    const t = Math.max(this.sim.now, this.free) + p.size * 8 / this.rate; this.free = t; this.sim.at(t, () => { this.n--; next(p); }); }
}
class Nic { // hàng FIFO tốc độ cố định (card mạng của nút cloud), không bỏ gói
  constructor(sim, rate) { this.sim = sim; this.rate = rate; this.free = 0; }
  in(p, next) { const t = Math.max(this.sim.now, this.free) + p.size * 8 / this.rate; this.free = t; this.sim.at(t, () => next(p)); }
}

function run(prof, seed, base = 0.030, over = {}) {
  const sim = new Sim(seed); const C = { ...CFG, ...over };
  const wan = prof.wan ? new Netem(sim, base, prof.jitter || 0, prof.loss || 0) : null;
  const nic = new Nic(sim, C.nicRate);
  const st = { timeouts: 0, sackRec: 0, retx: 0, sent: 0, flows: [] };
  const dl = [], ul = [], ds = [];
  for (let t = 0; t < C.tenants; t++) { dl.push(new Police(sim, C.dlRate, C.dlBurst)); ul.push(new Police(sim, C.ackRate, C.ackBurst)); ds.push(C.dsRate ? new Fifo(sim, C.dsRate, C.dsBuf) : null); }
  const up = (t, p, fin) => ul[t].in(p, q => sim.after(C.ueOneWay + C.edgeOneWay, () => (wan ? wan.in(q, r => sim.after(C.cloudExtra, () => fin(r))) : sim.after(C.cloudExtra, () => fin(q)))));
  const down = (t, p, fin) => nic.in(p, q => sim.after(C.cloudExtra + (wan ? 0.0004 : 0), () => dl[t].in(q, r => (ds[t] ? ds[t].in(r, u => sim.after(C.edgeOneWay + C.ueOneWay, () => fin(u))) : sim.after(C.edgeOneWay + C.ueOneWay, () => fin(r))))));

  for (let t = 0; t < C.tenants; t++) for (let f = 0; f < C.flows; f++) {
    const F = { t, t0: C.start, done: null }; st.flows.push(F); F.dbg = () => ({ una, nxt, infl, cwnd, backoff, rnxt, started, tgen, cnt: [0,1,2,3,4].map(v => S.filter(x => x === v).length) });
    // Trạng thái đoạn bên gửi: 0 chưa gửi, 1 đang bay, 2 đã SACK, 3 coi là mất, 4 gửi lại đang bay. Dưới una là đã ACK.
    const S = new Uint8Array(NSEG), tx = new Float64Array(NSEG), nretx = new Uint8Array(NSEG);
    let una = 0, nxt = 0, infl = 0, cwnd = C.iw, ssth = 1e9, recov = -1, srtt = 0, rttvar = 0, rto = C.rtoInit, backoff = 0, timer = null, tgen = 0;
    const R = new Uint8Array(NSEG); let rnxt = 0, pend = 0, dtimer = null;
    let ton = false; const arm = () => { tgen++; const g = tgen; ton = infl > 0 || una < nxt; if (ton) sim.after(Math.min(120, rto * 2 ** backoff), () => { if (g === tgen) { ton = false; onRto(); } }); };
    const xmit = (i, re) => {
      if (re) { S[i] = 4; nretx[i]++; st.retx++; } else S[i] = 1;
      tx[i] = sim.now; infl++; st.sent++;
      down(t, { size: WIRE }, () => rcv(i));
    };
    const pump = () => {
      let any = false;
      while (infl < Math.floor(cwnd)) {
        let i = -1; for (let k = una; k < nxt; k++) if (S[k] === 3) { i = k; break; }
        if (i >= 0) { xmit(i, true); any = true; continue; }
        if (nxt < NSEG) { xmit(nxt++, false); any = true; continue; }
        break;
      }
      if (any && !ton) arm();
    };
    const onRto = () => {
      if (una >= NSEG) return;
      st.timeouts++; if (backoff === 0) ssth = Math.max(2, Math.floor(cwnd / 2)); cwnd = 1; backoff++;
      for (let k = una; k < nxt; k++) if (S[k] === 1 || S[k] === 4 || S[k] === 3) { S[k] = 3; }
      infl = 0; recov = nxt; pump(); arm();
    };
    const onAck = (a, sack) => {
      let newly = 0;
      for (let k = una; k < a; k++) { if (S[k] === 1 || S[k] === 4) infl--; newly++; }
      if (a > una) { const k = a - 1; if (nretx[k] === 0 && S[k] === 1 || nretx[k] === 0 && S[k] === 2) {
        const r = sim.now - tx[k]; if (!srtt) { srtt = r; rttvar = r / 2; } else { rttvar = 0.75 * rttvar + 0.25 * Math.abs(srtt - r); srtt = 0.875 * srtt + 0.125 * r; }
        rto = Math.max(C.rtoMin, srtt + 4 * rttvar); } }
      for (let k = una; k < a; k++) S[k] = 2;
      if (a > una) { una = a; backoff = 0; }
      for (const k of sack) if (k >= una && k < nxt) { if (S[k] === 1 || S[k] === 4) { infl--; S[k] = 2; } else if (S[k] === 3) S[k] = 2; }
      // Mất theo SACK: đoạn đang bay (lần đầu) có ít nhất 3 đoạn đã SACK phía trên.
      let above = 0, marked = 0;
      for (let k = nxt - 1; k >= una; k--) { if (S[k] === 2) above++; else if (S[k] === 1 && above >= 3) { S[k] = 3; infl--; marked++; } }
      if (marked && recov < 0) { st.sackRec++; ssth = Math.max(2, Math.floor(cwnd / 2)); cwnd = ssth; recov = nxt; }
      if (recov >= 0 && una >= recov) recov = -1;
      if (recov < 0 && newly) cwnd += cwnd < ssth ? newly : newly / cwnd;
      if (una >= NSEG) { F.done = sim.now; tgen++; return; }
      if (newly) arm();
      pump();
    };
    const sendAck = () => {
      pend = 0; if (dtimer) { dtimer.c = true; dtimer = null; }
      const sack = []; for (let k = rnxt; k < NSEG; k++) if (R[k]) sack.push(k);
      const a = rnxt; up(t, { size: ACKB }, () => onAck(a, sack));
    };
    const rcv = i => {
      if (F.done) return;
      const ooo = i !== rnxt; const hole = [];
      if (!R[i]) R[i] = 1;
      const was = rnxt; while (rnxt < NSEG && R[rnxt]) rnxt++;
      if (ooo || rnxt > was + 1 || i < was) return sendAck();
      if (++pend >= 2) return sendAck();
      if (!dtimer) { const d = { c: false }; dtimer = d; sim.after(C.delack, () => { if (!d.c) sendAck(); }); }
    };
    // Bắt tay: SYN lên, SYN-ACK xuống, GET lên. Gói nào của bắt tay mất thì bên khách gửi lại sau 1 s, 2 s, 4 s ...
    let started = false, synTry = 0;
    const trySyn = () => { const n = synTry++;
      up(t, { size: 74 }, () => down(t, { size: 74 }, () => up(t, { size: 200 }, () => { if (!started) { started = true; pump(); } })));
      sim.after(1 * 2 ** n, () => { if (!started) trySyn(); }); };
    sim.at(C.start + sim.r.u() * 0.002, trySyn);
  }
  sim.run(C.end); if (process.env.DBG) for (const f of st.flows) if (!f.done) console.error(JSON.stringify(f.dbg()));
  const d = st.flows.map(f => f.done ? f.done - f.t0 : NaN).sort((a, b) => a - b);
  const med = d[Math.floor((d.length - 1) / 2)];
  return { p50_s: +med.toFixed(1), max_s: +Math.max(...d.filter(x => x === x)).toFixed(1), xong: d.filter(x => x === x).length,
    after150: d.filter(x => x > 140).length, timeouts: st.timeouts, sackRec: st.sackRec, retx: st.retx,
    dlDrops: dl.reduce((s, x) => s + x.drops, 0), ackDrops: ul.reduce((s, x) => s + x.drops, 0), dlMB: +(dl.reduce((s, x) => s + x.bytes, 0) / 1e6).toFixed(1), dsDrops: ds.reduce((s, x) => s + (x ? x.drops : 0), 0) };
}

const PROF = { Qe: {}, W0: { wan: 1 }, W1: { wan: 1, jitter: 0.005, loss: 0.001 }, W2: { wan: 1, jitter: 0.010, loss: 0.01 },
  W0J: { wan: 1, jitter: 0.005 }, W0L: { wan: 1, loss: 0.001 } };
if (require.main === module) {
  const N = +(process.argv[2] || 5); const out = {};
  for (const [k, p] of Object.entries(PROF)) { out[k] = []; for (let s = 1; s <= N; s++) out[k].push(run(p, s)); console.error(k, JSON.stringify(out[k].map(x => [x.p50_s, x.max_s, x.timeouts, x.dlDrops]))); }
  console.log(JSON.stringify(out));
}
module.exports = { run, PROF, Netem, pn };
