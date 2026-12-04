// SPDX-License-Identifier: AGPL-3.0-or-later
// Mô hình S1 của R21 (bài 3): mô hình đã hiệu chỉnh ở mục V-J (calibrate-vong3.js, tham số giữ nguyên) thêm ba yếu tố:
//  - đến bật tắt: mỗi tenant luân phiên BẬT và TẮT, độ dài mũ trung bình 2 s và 4 s; khi BẬT mọi tốc độ nhân 3, khi TẮT không gửi;
//  - trễ vô tuyến có rung pha: mỗi chiều, mỗi UE một hàng netem giữ thứ tự, trễ 4 ms + 2 ms x paretonormal (gần đúng), cộng
//    trễ một chiều đã hiệu chỉnh;
//  - thông báo mở kết nối mới: trước khi gửi thông báo, một gói SYN xuống và một gói SYN-ACK lên (như CSE trên testbed).
// Mô hình chỉ có B3 và P. Vì mô hình hiệu chỉnh trên loạt hai (độ trễ tuyệt đối khoảng gấp đôi loạt điều kiện cố định),
// so sánh phần tăng so với N: O - N và OR - N của p95, p99 (ms), mô hình với đo.
// Dùng: node r21-s1.js <calibration-vong3.json> <tong-hop.json của testbed-r21a>
'use strict';
const fs = require('fs');
const { System } = require('./model');
const { send } = require('./core');
const { Netem } = require('./r21-tcp');
const [CAL, AGG] = process.argv.slice(2);
const C = JSON.parse(fs.readFileSync(CAL, 'utf8')); const A = JSON.parse(fs.readFileSync(AGG, 'utf8')).o;
const { Wmono, Wsplit, cores: CORES, oneWay_ms, hop_ms } = C.params; const FIT = C.fit;
const QER = { 0: [64e3, 1e9], 1: [32e3, 1e9], 2: [48e3, 1e9], 3: [16e3, 4e6] };
const PARAMS = { coreBudget: 1, svcDet: true, fabricRate: 20e6, fabricBuf: 1000, ran: [oneWay_ms / 1000, 0], hop: [hop_ms / 1000, 0], ingress: 0,
  size: { REG: [480, 330], CIN: [380, 300], RET: [300, 420], DIS: [550, 380], NOTIFY: 560 }, rate: { CIN: 3, RET: 1.2, REG: 0.5, DIS: 0.1 }, notifyProb: 1,
  qer: QER, shaperBuf: 3, shaperBurst: 3000, drrWeight: { 1: 2, 2: 6, 3: 1 }, meterFactor: 1.25, meterBurst: 64000, slo: { REG: 0.1, NOTIFY: 0.05, CIN: 0.1, RET: 0.1, DIS: 0.2 } };
const ROLE = { regsec: 'REGSEC', subnot: 'SUBNOT', dmr: 'DMR', misc: 'MISC' };
function scaled(F) { // như calibrate-vong3.js
  const g = r => (F[r] ? F[r].k : 1); const cores = { ...CORES };
  for (const [r, v] of Object.entries(F)) if (ROLE[r]) cores[ROLE[r]] = Math.max(0.02, CORES[ROLE[r]] - v.bg_cores);
  return { coreBudget: F.mono ? Math.max(0.05, 1 - F.mono.bg_cores) : 1, cores,
    work: Object.fromEntries(Object.entries(Wmono).map(([k, v]) => [k, v * g('mono')])),
    workSplit: { ...Wsplit, REG: Wsplit.REG * g('regsec'), DMR_C: Wsplit.DMR_C * g('dmr'), DMR_R: Wsplit.DMR_R * g('dmr'), DIS_Q: Wsplit.DIS_Q * g('dmr'),
      EVT: Wsplit.EVT * g('dmr'), SUB: Wsplit.SUB * g('subnot'), NOT: Wsplit.NOT * g('subnot'), DIS: Wsplit.DIS * g('misc') } };
}
const DUR = 180, T = 4, SEEDS = +(process.env.SEEDS || 5);
const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : NaN;
function one(cfg, cond, seed) {
  const sc = scaled(FIT[cfg]);
  const s = new System(cfg, { T, seed, grouping: 'TB', cores: sc.cores, quota: true, warm: 15, params: { ...PARAMS, work: sc.work, workSplit: sc.workSplit, coreBudget: sc.coreBudget } });
  const sim = s.sim, ow = oneWay_ms / 1000;
  if (cond === 'OR') { // thay đoạn vô tuyến cố định bằng hai hàng netem giữ thứ tự cho mỗi UE
    const ul = [], dl = []; for (let t = 0; t < T; t++) { ul.push(new Netem(sim, ow + 0.004, 0.002, 0)); dl.push(new Netem(sim, ow + 0.004, 0.002, 0)); }
    const pU = s.pathUL.bind(s), pD = s.pathDL.bind(s);
    s.pathUL = (t, k) => { const x = pU(t, k); x[0] = ul[t]; return x; };
    s.pathDL = (t, k) => { const x = pD(t, k); x[x.length - 1] = dl[t]; return x; };
  }
  // Thông báo mở kết nối mới: SYN xuống, SYN-ACK lên, rồi gửi thông báo.
  s.notify = function (t, t0) {
    const W = this.W, k = this.cls('NOT'); const fail = () => this.record('NOTIFY', t, t0, false);
    const steps = this.split && W.EVT ? [['DMR', W.EVT], ['SUB', W.SUB], ['NOT', W.NOT]] : [['SUB', W.SUB], ['NOT', W.NOT]];
    this.chain(t, steps, () => send(sim, this.pathDL(t, k), 74, { t, cls: k }, () => send(sim, this.pathUL(t, k), 74, { t, cls: k }, () =>
      send(sim, this.pathDL(t, k), this.P.size.NOTIFY, { t, cls: k }, () => this.record('NOTIFY', t, t0, true), fail), fail), fail), fail, this.split ? this.cnf('DMR', t) : null);
  };
  for (let t = 0; t < T; t++) {
    if (cond === 'N') { s.nominal(t, 0, DUR); continue; }
    // Bật tắt: dãy BẬT, TẮT độc lập mỗi tenant; trong BẬT, Poisson nhân 3.
    let x = sim.r.u() < 1 / 3 ? 0 : sim.r.exp(4); // bắt đầu ở BẬT với xác suất 1/3
    while (x < DUR) { const on = sim.r.exp(2); s.nominal(t, x, Math.min(DUR, x + on), { CIN: 3, RET: 3, REG: 3, DIS: 3 }); x += on + sim.r.exp(4); }
  }
  s.sim.run(DUR + 6);
  const o = {};
  for (const op of ['CIN', 'NOTIFY']) {
    const all = s.rec.filter(r => r[0] === op); const ok = all.filter(r => r[2] >= 0).map(r => r[2] * 1000).sort((a, b) => a - b);
    o[op] = { p95: pct(ok, 0.95), p99: pct(ok, 0.99), vi: 100 * all.filter(r => r[2] < 0 || r[2] > PARAMS.slo[op]).length / all.length };
  }
  return o;
}
const avg = v => v.reduce((a, b) => a + b, 0) / v.length;
const m = (cfg, cond) => { const r = []; for (let sd = 1; sd <= SEEDS; sd++) r.push(one(cfg, cond, sd));
  return Object.fromEntries(['CIN', 'NOTIFY'].map(op => [op, Object.fromEntries(['p95', 'p99', 'vi'].map(q => [q, +avg(r.map(x => x[op][q])).toFixed(2)]))])); };
const meas = (cell, op, q) => parseFloat(A[cell][`${op}_${q}`]);
const out = {};
for (const cfg of ['B3', 'P']) {
  const M = { N: m(cfg, 'N'), O: m(cfg, 'O'), OR: m(cfg, 'OR') }; out[cfg] = M;
  for (const cond of ['O', 'OR']) for (const op of ['CIN', 'NOTIFY']) for (const q of ['p95', 'p99']) {
    const dm = +(M[cond][op][q] - M.N[op][q]).toFixed(2), dd = +(meas(`${cfg}-${cond}`, op, q) - meas(`${cfg}-N`, op, q)).toFixed(2);
    console.log(cfg, cond, op, q, 'tăng đo', dd, 'tăng mô hình', dm, '| mô hình tuyệt đối', M[cond][op][q], 'vi phạm mô hình %', M[cond][op].vi.toFixed(2));
  }
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
