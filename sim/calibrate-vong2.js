// SPDX-License-Identifier: AGPL-3.0-or-later
// Vòng 2 (bài báo 3): hiệu chỉnh mô hình bằng testbed vòng 2 (thiết kế 2x2, lần chạy 180 s) và so sánh dự báo với đo đạc,
// tách trong mẫu và ngoài mẫu. MODE=in: hệ số tại chỗ của từng (kịch bản, cấu hình) như calibrate-stage2.js. MODE=oos: hệ số chỉ
// lấy từ S1 của cùng cấu hình rồi dự báo S2, S3 (ngoài mẫu); S1 vẫn là trong mẫu.
// Dùng: node calibrate-vong2.js <thư mục kết quả vòng 2> <aggregate-vong2.json> <in|oos> > calibration-vong2-<mode>.json
// Phần dưới chép từ calibrate-stage2.js:
// Hiệu chỉnh mô hình mô phỏng bằng testbed giai đoạn 2 và so sánh dự báo với đo đạc.
// Tham số lấy từ đo đạc: thời gian CPU mỗi thao tác (calib/*.json, mono và split riêng), trễ vô tuyến và UPF một chiều
// (từ p50 của RET ở S1-B0), trễ một bước gọi CSF (từ thời gian gọi event->subnot ở S1-B2 trừ phần CPU của SUBNOT),
// ngân sách CPU của từng CNF (hạn mức kiểu CFS), policer của fabric. S2 dùng 16 luồng vòng kín như testbed.
// Thời gian CPU mỗi thao tác phụ thuộc tải và đường đi (thông báo qua UPF mở kết nối TCP mới), nên tỉ lệ giữa các thao tác
// lấy từ đo trên máy chủ, còn mức tuyệt đối được nhân với hệ số tại chỗ của từng CNF trong từng kịch bản:
// hệ số = (CPU đo được của CNF trong lần chạy - CPU lúc rỗi) / (số thao tác x thời gian CPU đo trên máy chủ).
// Dùng: node calibrate-stage2.js <thư mục results2> <aggregate-stage2.json> > calibration-stage2.json
'use strict';
const fs = require('fs'); const path = require('path');
const { System } = require('./model');
const [D, AGG, MODE = 'in'] = process.argv.slice(2);
const DUR = 180, LOADED = DUR - 10;
const A = JSON.parse(fs.readFileSync(AGG, 'utf8'));
const cal = f => JSON.parse(fs.readFileSync(path.join(D, 'calib', f), 'utf8')).result;
const m1 = cal('mono-c1.json'), s1 = cal('split-c1.json');
const ms = x => x / 1000;
const Wmono = { REG: ms(m1.REG.cpu_ms_per_op.mono), DMR_C: ms(m1.CIN_nosub.cpu_ms_per_op.mono), DMR_R: ms(m1.RET.cpu_ms_per_op.mono), DIS: ms(m1.DIS.cpu_ms_per_op.mono),
  SUB: 0, NOT: ms(m1.CIN.cpu_ms_per_op.mono - m1.CIN_nosub.cpu_ms_per_op.mono), DMG: 0.0001 };
const Wsplit = { REG: ms(s1.REG.cpu_ms_per_op.regsec), DMR_C: ms(s1.CIN_nosub.cpu_ms_per_op.dmr), DMR_R: ms(s1.RET.cpu_ms_per_op.dmr), DIS: ms(s1.DIS.cpu_ms_per_op.misc),
  DIS_Q: ms(s1.DIS.cpu_ms_per_op.dmr), SUB: ms(s1.CIN_nosub.cpu_ms_per_op.subnot), NOT: ms(Math.max(0, s1.CIN.cpu_ms_per_op.subnot - s1.CIN_nosub.cpu_ms_per_op.subnot)), DMG: 0.0001 };
// DMR gửi sự kiện sau khi trả lời AE: phần trước phản hồi lấy bằng chi phí tạo CIN của bản nguyên khối, phần còn lại là gửi sự kiện.
Wsplit.EVT = Math.max(0, Wsplit.DMR_C - Wmono.DMR_C); Wsplit.DMR_C = Wmono.DMR_C;
const CORES = { REGSEC: 0.2, SUBNOT: 0.3, DMR: 0.3, DMG: 0.1, MISC: 0.1 };
// Trễ một chiều thiết bị <-> CSE: (p50 RET của S1-B0 - CPU của RET) / 2.
const retB0 = A.S1.B0['all|RET'].p50.mean;
const oneWay = ms(Math.max(0.2, (retB0 - Wmono.DMR_R * 1000) / 2));
// Trễ một bước gọi CSF: trung bình thời gian gọi event->subnot đo ở DMR trong các lần S1-B2, trừ thời gian CPU của SUBNOT.
let hc = 0, hn = 0;
for (const d of fs.readdirSync(D).filter(x => /^S1-B2-r\d+$/.test(x))) {
  for (const l of fs.readFileSync(path.join(D, d, 'metrics.jsonl'), 'utf8').trim().split('\n')) { const j = JSON.parse(l); const c = j.m && j.m.calls && j.m.calls['event->subnot']; if (c) { hc += c.ms; hn += c.n; } }
}
const callMs = hn ? hc / hn : 1;
const hop = ms(Math.max(0.1, callMs - 1000 * Wsplit.SUB / CORES.SUBNOT));
const PARAMS = {
  coreBudget: 1, svcDet: true, fabricRate: 20e6, fabricBuf: 1000, ran: [oneWay, 0], hop: [hop, 0], ingress: 0,
  work: Wmono, workSplit: Wsplit,
  size: { REG: [420, 330], CIN: [330, 300], RET: [260, 420], DIS: [260, 380], NOTIFY: 560 },
  rate: { CIN: 3, RET: 1.2, REG: 0.5, DIS: 0.1 }, notifyProb: 1,
  qer: { 0: [64e3, 1e9], 1: [32e3, 1e9], 2: [48e3, 1e9], 3: [16e3, 4e6] }, shaperBuf: 3, shaperBurst: 3000,
  drrWeight: { 1: 2, 2: 6, 3: 1 }, meterFactor: 1.25, meterBurst: 64000,
  slo: { REG: 0.1, NOTIFY: 0.05, CIN: 0.1, RET: 0.1, DIS: 0.2 },
};
// Hệ số tại chỗ theo (kịch bản, cấu hình, CNF): trung vị qua các lần chạy.
const IDLE_S = 0.25;   // CPU lúc rỗi của một pod trong một lần chạy (đo ở DMG không có tải)
function factors(sc, cfg) {
  const f = {};
  for (const d of fs.readdirSync(D).filter(x => new RegExp(`^${sc}-${cfg}-r\\d+$`).test(x))) {
    for (const l of fs.readFileSync(path.join(D, d, 'metrics.jsonl'), 'utf8').trim().split('\n')) {
      const j = JSON.parse(l); if (!j.m) continue; const o = j.m.ops || {}; const n = k => o[k] || 0; let pred;
      if (j.m.role === 'mono') pred = n('CIN') * (Wmono.DMR_C + Wmono.NOT) + n('RET') * Wmono.DMR_R + n('REG') * Wmono.REG + n('DIS') * Wmono.DIS;
      else if (j.m.role === 'dmr') pred = n('CIN') * (Wsplit.DMR_C + Wsplit.EVT) + n('RET') * Wsplit.DMR_R + n('DIS') * Wsplit.DIS_Q;
      else if (j.m.role === 'subnot') pred = n('NOTIFY_SENT') * (Wsplit.SUB + Wsplit.NOT);
      else if (j.m.role === 'regsec') pred = n('REG') * Wsplit.REG;
      else if (j.m.role === 'misc') pred = n('DIS') * Wsplit.DIS;
      else continue;
      // Chỉ áp hệ số khi CNF bận (dùng quá nửa hạn mức trong khoảng 50 s có tải); ở tải thấp CPU đo được chủ yếu là CPU nền
      // của Node.js (thu gom rác, bộ hẹn giờ), không phải thời gian xử lý của từng yêu cầu, nên giữ hệ số 1.
      const util = (j.m.cpu_ms / 1000) / LOADED / (j.m.role === 'mono' ? 1 : CORES[{ dmr: 'DMR', subnot: 'SUBNOT', regsec: 'REGSEC', misc: 'MISC' }[j.m.role]]);
      if (pred > 0.05) (f[j.m.role] = f[j.m.role] || []).push(util < 0.5 ? 1 : Math.max(0.2, (j.m.cpu_ms / 1000 - IDLE_S) / pred));
    }
  }
  const med = v => { v = [...v].sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]; };
  const o = {}; for (const [k, v] of Object.entries(f)) o[k] = +med(v).toFixed(2);
  if (!o.subnot && o.dmr) o.subnot = o.dmr;   // SUBNOT không trả /metrics khi còn tồn sự kiện (S2-B2): dùng hệ số của DMR
  return o;
}
function scaled(f) {
  const g = r => f[r] || 1;
  return { work: Object.fromEntries(Object.entries(Wmono).map(([k, v]) => [k, v * (f.mono || 1)])),
    workSplit: { ...Wsplit, REG: Wsplit.REG * g('regsec'), DMR_C: Wsplit.DMR_C * g('dmr'), DMR_R: Wsplit.DMR_R * g('dmr'), DIS_Q: Wsplit.DIS_Q * g('dmr'),
      EVT: Wsplit.EVT * g('dmr'), SUB: Wsplit.SUB * g('subnot'), NOT: Wsplit.NOT * g('subnot'), DIS: Wsplit.DIS * g('misc') } };
}
const T = 4; const SEEDS = 5;
const mk = (cfg, seed, extra = {}) => new System(cfg, { T, seed, grouping: 'TB', cores: CORES, quota: true, warm: extra.warm || 15, params: { ...PARAMS, ...(extra.params || {}) } });
const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : NaN;
function stat(sys, op, ts) { const v = sys.rec.filter(r => r[0] === op && ts.includes(r[1]) && r[2] >= 0).map(r => r[2] * 1000).sort((a, b) => a - b); return { p50: pct(v, 0.5), p95: pct(v, 0.95) }; }
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
function runSc(sc, cfg, params) {
  const out = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    let s;
    if (sc === 'S1') { s = mk(cfg, seed, { params }); for (let t = 0; t < T; t++) s.nominal(t, 0, DUR); s.sim.run(DUR + 1); }
    if (sc === 'S2') { s = mk(cfg, seed, { params }); for (let t = 0; t < T; t++) s.nominal(t, 0, DUR); s.closedLoop('CIN', 0, 16, 10, DUR); s.sim.run(DUR + 6); }
    if (sc === 'S3') { s = mk(cfg, seed, { warm: 10, params }); for (let t = 0; t < T; t++) s.nominal(t, 0, DUR); s.sim.at(10, () => { for (const t of [0, 1]) for (let i = 0; i < 20; i++) s.swUpdate(t, 1048576); }); s.sim.run(DUR + 60); }
    out.push(s);
  }
  return out;
}
const CMP = {
  S1: [['all', [0, 1, 2, 3], ['REG', 'CIN', 'RET', 'NOTIFY']]],
  S2: [['others', [1, 2, 3], ['REG', 'CIN', 'RET', 'NOTIFY']]],
  S3: [['updated', [0, 1], ['NOTIFY', 'CIN']], ['others', [2, 3], ['NOTIFY']]],
};
const CFG = { S1: ['B0', 'B2', 'B3', 'P'], S2: ['B0', 'B2', 'B3', 'P'], S3: ['B0', 'B2', 'B3', 'P'] };
const rows = []; const FACT = {};
for (const [sc, groups] of Object.entries(CMP)) for (const cfg of CFG[sc]) {
  const simCfg = cfg;
  const fa = factors(MODE === 'oos' ? 'S1' : sc, cfg); FACT[`${sc}-${cfg}`] = fa;
  const runs = runSc(sc, simCfg, scaled(fa));
  for (const [g, ts, ops] of groups) for (const op of ops) {
    const meas = A[sc] && A[sc][cfg] && A[sc][cfg][`${g}|${op}`]; if (!meas) continue;
    for (const p of ['p50', 'p95']) {
      const pred = mean(runs.map(s => stat(s, op, ts)[p]));
      rows.push({ sc, cfg, sample: MODE === 'oos' && sc !== 'S1' ? 'out' : 'in', group: g, op, stat: p, measured: +meas[p].mean.toFixed(2), predicted: +pred.toFixed(2), err: +((pred - meas[p].mean) / meas[p].mean).toFixed(3) });
    }
  }
  if (sc === 'S3') {
    const pred = mean(runs.map(s => { const d = s.bulk.filter(b => b.done).map(b => (b.done - b.t0) * 1000); return d.length ? mean(d) : NaN; }));
    const meas = A.S3[cfg]['updated|FW'];
    if (meas) { const mm = meas.mean_s.mean * 1000; rows.push({ sc, cfg, sample: MODE === 'oos' ? 'out' : 'in', group: 'updated', op: 'FW', stat: 'mean', measured: +mm.toFixed(0), predicted: +pred.toFixed(0), err: +((pred - mm) / mm).toFixed(3) }); }
  }
}
console.log(JSON.stringify({ mode: MODE, params: { Wmono, Wsplit, cores: CORES, oneWay_ms: oneWay * 1000, hop_ms: hop * 1000, callMs, retB0 }, factors: FACT, rows }, null, 1));
