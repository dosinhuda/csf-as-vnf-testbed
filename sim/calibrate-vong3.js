// SPDX-License-Identifier: AGPL-3.0-or-later
// Vòng 3 (bài báo 3): hiệu chỉnh mô hình trên hai mức tải (S1 = 1x, L2 = 2x) cho B3 và P, tách CPU nền và chi phí biên mỗi thao tác của từng CNF; rồi dự báo ngoài mẫu: L4 và L8 với policer
// mặc định, L4 và L8 với policer chiều lên nới 30 lần (ô B3u, Pu), 8 và 16 tenant ở S1 (ô B3-T8 ...), và ngoại suy 8 tới 128 tenant.
// Khác calibrate-vong2.js: chi phí CPU mỗi thao tác lấy từ calib vòng 3 (đo sau khi khởi động, xem calib.js --warm); kích thước yêu cầu
// chiều lên lấy từ bộ đếm byte của policer ở S1 (khoảng 360 byte mỗi CIN hay RET, 480 byte mỗi REG, 550 byte mỗi DIS); trễ một chiều lấy từ S1-B3 (vòng 3 không
// chạy B0); trễ một bước gọi CSF lấy từ S1-P.
// Dùng: node calibrate-vong3.js <thư mục kết quả vòng 3> <aggregate vòng 3.json> > calibration-vong3.json
'use strict';
const fs = require('fs'); const path = require('path');
const { System } = require('./model');
const [D, AGG] = process.argv.slice(2);
const DUR = 180, LOADED = DUR - 10;
const A = JSON.parse(fs.readFileSync(AGG, 'utf8'));
const cal = f => JSON.parse(fs.readFileSync(path.join(D, 'calib', f), 'utf8')).result;
const m1 = cal('mono-c1.json'), s1 = cal('split-c1.json');
const ms = x => x / 1000;
const Wmono = { REG: ms(m1.REG.cpu_ms_per_op.mono), DMR_C: ms(m1.CIN_nosub.cpu_ms_per_op.mono), DMR_R: ms(m1.RET.cpu_ms_per_op.mono), DIS: ms(m1.DIS.cpu_ms_per_op.mono),
  SUB: 0, NOT: ms(m1.CIN.cpu_ms_per_op.mono - m1.CIN_nosub.cpu_ms_per_op.mono), DMG: 0.0001 };
const Wsplit = { REG: ms(s1.REG.cpu_ms_per_op.regsec), DMR_C: ms(s1.CIN_nosub.cpu_ms_per_op.dmr), DMR_R: ms(s1.RET.cpu_ms_per_op.dmr), DIS: ms(s1.DIS.cpu_ms_per_op.misc),
  DIS_Q: ms(s1.DIS.cpu_ms_per_op.dmr), SUB: ms(s1.CIN_nosub.cpu_ms_per_op.subnot), NOT: ms(Math.max(0, s1.CIN.cpu_ms_per_op.subnot - s1.CIN_nosub.cpu_ms_per_op.subnot)), DMG: 0.0001 };
Wsplit.EVT = Math.max(0, Wsplit.DMR_C - Wmono.DMR_C); Wsplit.DMR_C = Wmono.DMR_C;
const CORES = { REGSEC: 0.2, SUBNOT: 0.3, DMR: 0.3, DMG: 0.1, MISC: 0.1 };
const retB3 = A.S1.B3['all|RET'].p50.mean;
const oneWay = ms(Math.max(0.2, (retB3 - Wmono.DMR_R * 1000) / 2));
let hc = 0, hn = 0;
for (const d of fs.readdirSync(D).filter(x => /^S1-P-r\d+$/.test(x)))
  for (const l of fs.readFileSync(path.join(D, d, 'metrics.jsonl'), 'utf8').trim().split('\n')) { const j = JSON.parse(l); const c = j.m && j.m.calls && j.m.calls['event->subnot']; if (c) { hc += c.ms; hn += c.n; } }
const callMs = hn ? hc / hn : 1;
const hop = ms(Math.max(0.1, callMs - 1000 * Wsplit.SUB / CORES.SUBNOT));
const QER = { 0: [64e3, 1e9], 1: [32e3, 1e9], 2: [48e3, 1e9], 3: [16e3, 4e6] };
const PARAMS = {
  coreBudget: 1, svcDet: true, fabricRate: 20e6, fabricBuf: 1000, ran: [oneWay, 0], hop: [hop, 0], ingress: 0,
  work: Wmono, workSplit: Wsplit,
  size: { REG: [480, 330], CIN: [380, 300], RET: [300, 420], DIS: [550, 380], NOTIFY: 560 },
  rate: { CIN: 3, RET: 1.2, REG: 0.5, DIS: 0.1 }, notifyProb: 1,
  qer: QER, shaperBuf: 3, shaperBurst: 3000,
  drrWeight: { 1: 2, 2: 6, 3: 1 }, meterFactor: 1.25, meterBurst: 64000,
  slo: { REG: 0.1, NOTIFY: 0.05, CIN: 0.1, RET: 0.1, DIS: 0.2 },
};
const ulScaled = k => Object.fromEntries(Object.entries(QER).map(([c, [u, d]]) => [c, [u * k, d]]));
// CPU của một CNF trong một lần chạy = CPU nền c0 (bộ hẹn giờ, thu gom rác của Node.js, đo trong cả lần chạy) + k x CPU dự báo từ
// chi phí đo trên máy chủ. Hai mức tải (S1, L2) cho hai điểm, nên k và c0 xác định duy nhất (trung vị qua các lần chạy ở mỗi mức).
// Trong mô hình, thời gian xử lý mỗi thao tác nhân k, và CPU nền trừ khỏi hạn mức của CNF: lõi còn lại = hạn mức - c0 / thời gian chạy.
const med = v => { v = [...v].sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]; };
function cpuAt(prefix, cfg) {
  const f = {};
  for (const d of fs.readdirSync(D).filter(n => new RegExp(`^${prefix}-${cfg}-r\\d+$`).test(n))) {
    for (const l of fs.readFileSync(path.join(D, d, "metrics.jsonl"), "utf8").trim().split("\n")) {
      const j = JSON.parse(l); if (!j.m) continue; const o = j.m.ops || {}; const n = k => o[k] || 0; let pred;
      if (j.m.role === "mono") pred = n("CIN") * (Wmono.DMR_C + Wmono.NOT) + n("RET") * Wmono.DMR_R + n("REG") * Wmono.REG + n("DIS") * Wmono.DIS;
      else if (j.m.role === "dmr") pred = n("CIN") * (Wsplit.DMR_C + Wsplit.EVT) + n("RET") * Wsplit.DMR_R + n("DIS") * Wsplit.DIS_Q;
      else if (j.m.role === "subnot") pred = n("NOTIFY_SENT") * (Wsplit.SUB + Wsplit.NOT);
      else if (j.m.role === "regsec") pred = n("REG") * Wsplit.REG;
      else if (j.m.role === "misc") pred = n("DIS") * Wsplit.DIS;
      else continue;
      (f[j.m.role] = f[j.m.role] || { cpu: [], pred: [], up: [] }); f[j.m.role].cpu.push(j.m.cpu_ms / 1000); f[j.m.role].pred.push(pred); f[j.m.role].up.push(j.m.up_s || DUR);
    }
  }
  return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, { cpu: med(v.cpu), pred: med(v.pred), up: med(v.up) }]));
}
const FIT = {};
for (const cfg of ["B3", "P"]) {
  const a1 = cpuAt("S1", cfg), a2 = cpuAt("L2", cfg); FIT[cfg] = {};
  for (const r of Object.keys(a1)) {
    const p = a1[r], q = a2[r] || p; let k = q.pred > p.pred ? (q.cpu - p.cpu) / (q.pred - p.pred) : p.cpu / p.pred;
    k = Math.max(0.5, k); const c0 = Math.max(0, p.cpu - k * p.pred);
    FIT[cfg][r] = { k: +k.toFixed(3), c0_s: +c0.toFixed(2), bg_cores: +(c0 / p.up).toFixed(4), cpu1: +p.cpu.toFixed(2), cpu2: +q.cpu.toFixed(2) };
  }
}
const ROLE = { regsec: "REGSEC", subnot: "SUBNOT", dmr: "DMR", misc: "MISC" };
const fAt = cfg => FIT[cfg];
function scaled(F) {
  const g = r => (F[r] ? F[r].k : 1);
  const cores = { ...CORES }; for (const [r, v] of Object.entries(F)) if (ROLE[r]) cores[ROLE[r]] = Math.max(0.02, CORES[ROLE[r]] - v.bg_cores);
  return { coreBudget: F.mono ? Math.max(0.05, 1 - F.mono.bg_cores) : 1, cores,
    work: Object.fromEntries(Object.entries(Wmono).map(([k, v]) => [k, v * g("mono")])),
    workSplit: { ...Wsplit, REG: Wsplit.REG * g("regsec"), DMR_C: Wsplit.DMR_C * g("dmr"), DMR_R: Wsplit.DMR_R * g("dmr"), DIS_Q: Wsplit.DIS_Q * g("dmr"),
      EVT: Wsplit.EVT * g("dmr"), SUB: Wsplit.SUB * g("subnot"), NOT: Wsplit.NOT * g("subnot"), DIS: Wsplit.DIS * g("misc") } };
}
const SEEDS = +(process.env.SEEDS || 3);
const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : NaN;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// Một lần mô phỏng S1 với T tenant, mỗi tốc độ nhân x, qer cho trước; trả p50, p95 và tỷ lệ vi phạm của từng thao tác.
function sim(cfg, T, x, qer, f, dur = DUR) {
  const res = {};
  for (let seed = 1; seed <= SEEDS; seed++) {
    const sc = scaled(f); const s = new System(cfg, { T, seed, grouping: 'TB', cores: sc.cores, quota: true, warm: 15, params: { ...PARAMS, work: sc.work, workSplit: sc.workSplit, coreBudget: sc.coreBudget, qer } });
    const m = { CIN: x, RET: x, REG: x, DIS: x };
    for (let t = 0; t < T; t++) s.nominal(t, 0, dur, m);
    s.sim.run(dur + 6);
    for (const op of ['REG', 'CIN', 'RET', 'NOTIFY']) {
      const all = s.rec.filter(r => r[0] === op); const ok = all.filter(r => r[2] >= 0).map(r => r[2] * 1000).sort((a, b) => a - b);
      const lim = PARAMS.slo[op] * 1000;
      (res[op] = res[op] || []).push({ p50: pct(ok, 0.5), p95: pct(ok, 0.95), viol: all.length ? all.filter(r => r[2] < 0 || r[2] * 1000 > lim).length / all.length : NaN });
    }
  }
  return Object.fromEntries(Object.entries(res).map(([op, v]) => [op, { p50: +mean(v.map(z => z.p50)).toFixed(2), p95: +mean(v.map(z => z.p95)).toFixed(2), viol: +mean(v.map(z => z.viol)).toFixed(4) }]));
}
const rows = [];
function compare(label, sample, sc, cell, cfg, T, x, qer) {
  const meas = A[sc] && A[sc][cell]; if (!meas) return;
  const pr = sim(cfg, T, x, qer, fAt(cfg));
  for (const op of ['REG', 'CIN', 'RET', 'NOTIFY']) {
    const mm = meas[`all|${op}`]; if (!mm) continue;
    for (const p of ['p50', 'p95']) rows.push({ label, sample, cfg, T, x, op, stat: p, measured: +mm[p].mean.toFixed(2), predicted: pr[op][p], err: +((pr[op][p] - mm[p].mean) / mm[p].mean).toFixed(3) });
    rows.push({ label, sample, cfg, T, x, op, stat: 'viol', measured: +mm.viol.mean.toFixed(4), predicted: pr[op].viol });
  }
}
for (const cfg of ['B3', 'P']) {
  compare('S1', 'in', 'S1', cfg, cfg, 4, 1, QER);
  compare('L2', 'in', 'L2', cfg, cfg, 4, 2, QER);
  compare('L4', 'out', 'L4', cfg, cfg, 4, 4, QER);
  compare('L8', 'out', 'L8', cfg, cfg, 4, 8, QER);
  compare('L4u', 'out', 'L4', `${cfg}u`, cfg, 4, 4, ulScaled(30));
  compare('L8u', 'out', 'L8', `${cfg}u`, cfg, 4, 8, ulScaled(30));
  compare('T8', 'out', 'S1', `${cfg}-T8`, cfg, 8, 1, QER);
  compare('T16', 'out', 'S1', `${cfg}-T16`, cfg, 16, 1, QER);
}
// Ngoại suy: T tenant ở tải danh định, policer mặc định; mức tải của CNF là T / 4.
const extra = [];
for (const T of [8, 16, 32, 64, 128]) for (const cfg of ['B3', 'P']) {
  const pr = sim(cfg, T, 1, QER, fAt(cfg), 90);
  extra.push({ T, cfg, ...Object.fromEntries(Object.entries(pr).map(([op, v]) => [op, v])) });
}
console.log(JSON.stringify({ params: { Wmono, Wsplit, cores: CORES, oneWay_ms: oneWay * 1000, hop_ms: hop * 1000, callMs, retB3, seeds: SEEDS }, fit: FIT, rows, extrapolation: extra }, null, 1));
