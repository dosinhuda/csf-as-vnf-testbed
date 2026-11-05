// SPDX-License-Identifier: AGPL-3.0-or-later
// Mô phỏng cụm theo bước thời gian (bài báo 1, phần mở rộng): dung lượng dành sẵn giữ máy chủ phải bật.
// Mỗi bản CSE tách CSF phục vụ 4 tenant; yêu cầu CPU của mỗi CNF tính như p1-controller.js
// (want = max(BASE, demand / RHO)), chi phí mỗi thao tác lấy từ đo đạc (bài báo 3, bảng VIII).
// Tốc độ nền mỗi tenant bằng testbed nhân LOAD. Máy chủ có C lõi; bật mất WAKE giây; tắt khi thừa liên tục HOLD giây.
// Công suất package đo bằng RAPL trên lab: bật mà rảnh PIDLE W, mỗi lõi bận thêm PCORE W, tắt 0 W
// (chỉ package; nguồn, quạt, ổ đĩa không đo). Xếp chỗ coi như chất lỏng: yêu cầu của mọi pod chia đều cho máy đang bật.
// Chính sách:
//   B1  dự phòng tĩnh: mỗi bản CSE giữ cố định yêu cầu bằng đỉnh trong ngày của chính nó (biết trước), máy bật suốt ngày.
//   B3  theo lịch sử: yêu cầu bám nhu cầu bước trước; số máy = tổng yêu cầu x (1 + SPARE) / C, máy thêm đến sau WAKE.
//   P   theo khai báo: tenant có khai báo được dành chỗ từ WAKE + LEADM giây trước cửa sổ; tenant không khai báo như B3.
//   PD  như P nhưng hiểu dsi là tổng của cả ngày (2 cửa sổ), nên tốc độ đợt bị chia đôi.
//   PK  như P nhưng hiểu dsi theo kilobit như ví dụ "30 kb" trong TS-0001 bảng 8.3.5.2-1 (byte đọc thành bit, chia 8).
// Dùng: node cluster-sim.js [--seeds 5] [--wake 60] [--spare 0.2] [--fdecl 1] [--pidle 18.1] [--load 10] [--out dir]
'use strict';
const fs = require('fs'); const path = require('path');
const { rng } = require('./core');
const a = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) { a[av[i].slice(2)] = av[i + 1]; i++; }

const DT = 10, DAY = 86400, STEPS = DAY / DT;
const RHO = 0.6, C = 16, HOLD = 300, LEADM = 60, MPEAK = 25;
const SPARE = a.spare != null ? +a.spare : 0.2, PIDLE = +(a.pidle || 18.1), PCORE = 4.72;
const INST = +(a.inst || 250), TEN = 4, FDECL = a.fdecl != null ? +a.fdecl : 1, LOAD = +(a.load || 10);
const BASE = { regsec: 0.2, subnot: 0.3, dmr: 0.3, dmg: 0.1, misc: 0.1 };
const W = { REG: 0.00067, CIN: 0.00124, RET: 0.00032, DIS: 0.00056, NOTIFY: 0.00140, MDIS: 0.00227 };
const RATE = { CIN: 3, RET: 1.2, REG: 0.5, DIS: 0.1 };   // tốc độ nền mỗi tenant trên testbed (thao tác/giây)

// Nhu cầu CPU (lõi) theo CNF của một bản CSE khi tổng hệ số nhân CIN của 4 tenant là S (không đợt: S = 4).
function dem(S) {
  return { regsec: LOAD * TEN * RATE.REG * W.REG, dmr: LOAD * (S * RATE.CIN * W.CIN + TEN * (RATE.RET * W.RET + RATE.DIS * W.DIS)),
    subnot: LOAD * S * RATE.CIN * W.NOTIFY, dmg: 0, misc: LOAD * TEN * RATE.DIS * W.MDIS };
}
const want = S => { const d = dem(S); return Object.keys(BASE).reduce((s, k) => s + Math.max(BASE[k], d[k] / RHO), 0); };
const busy = S => Object.values(dem(S)).reduce((s, v) => s + v, 0);

// Lịch cửa sổ: 2 cửa sổ mỗi tenant mỗi ngày; 60% bắt đầu đúng giờ chẵn trong 7-22 h, còn lại rải đều; dài 5-30 phút; nhân 5-25.
function workload(seed) {
  const r = rng(seed); const ten = [];
  for (let i = 0; i < INST * TEN; i++) {
    const w = [];
    for (let j = 0; j < 2; j++) {
      const s = r.u() < 0.6 ? 3600 * (7 + Math.floor(r.u() * 16)) : Math.floor(r.u() * (DAY - 1800) / DT) * DT;
      w.push({ s, e: s + 60 * Math.round(r.uni(5, 30)), m: r.uni(5, MPEAK) });
    }
    ten.push({ inst: Math.floor(i / TEN), decl: r.u() < FDECL, w });
  }
  return ten;
}

// Tổng đỉnh trong ngày của từng bản CSE (cận dưới cho dự phòng tĩnh không chia sẻ).
function staticPeak(ten) {
  const pk = new Float64Array(INST), S = new Float64Array(INST);
  for (let st = 0; st < STEPS; st++) {
    const t = st * DT; S.fill(0);
    for (const tk of ten) { let m = 1; for (const w of tk.w) if (t >= w.s && t < w.e) m = Math.max(m, w.m); S[tk.inst] += m; }
    for (let j = 0; j < INST; j++) pk[j] = Math.max(pk[j], want(S[j]));
  }
  return pk.reduce((s, v) => s + v, 0);
}

function run(policy, seed, wake) {
  const ten = workload(seed), lead = wake + LEADM;
  const scale = policy === 'PD' ? 1 / 2 : policy === 'PK' ? 1 / 8 : 1;
  const hint = policy[0] === 'P', fixed = policy === 'B1' ? staticPeak(ten) : 0;
  let on = 0, pending = [], lowFor = 0, nodeSec = 0, energy = 0, short = 0, shortSteps = 0, resSum = 0, peak = 0;
  const prevM = new Float64Array(ten.length).fill(1);
  const Sact = new Float64Array(INST), Splan = new Float64Array(INST);
  for (let st = 0; st < STEPS; st++) {
    const t = st * DT; Sact.fill(0); Splan.fill(0);
    for (let i = 0; i < ten.length; i++) {
      const tk = ten[i]; let m = 1, mh = prevM[i];
      for (const w of tk.w) {
        if (t >= w.s && t < w.e) m = Math.max(m, w.m);
        if (hint && tk.decl && w.e > t && w.s <= t + lead) mh = Math.max(mh, 1 + (w.m - 1) * scale);
      }
      Sact[tk.inst] += m; Splan[tk.inst] += mh; prevM[i] = m;
    }
    let need = 0, plan = 0, cpu = 0;
    for (let j = 0; j < INST; j++) { need += want(Sact[j]); plan += want(Splan[j]); cpu += busy(Sact[j]); }
    if (policy === 'B1') plan = fixed;
    const target = policy === 'B1' ? Math.ceil(fixed / C) : Math.ceil(plan * (1 + SPARE) / C);
    pending = pending.filter(p => { if (p <= t) { on++; return false; } return true; });
    if (st === 0) on = target;
    if (target > on + pending.length) for (let k = on + pending.length; k < target; k++) pending.push(t + wake);
    if (target < on) { lowFor += DT; if (lowFor >= HOLD) { on = target; lowFor = 0; } } else lowFor = 0;
    const cap = on * C, lack = Math.max(0, need - cap);
    if (lack > 0) { short += lack * DT; shortSteps++; }
    const powered = on + pending.length;   // máy đang khởi động cũng tốn điện
    nodeSec += powered * DT; peak = Math.max(peak, powered);
    energy += (powered * PIDLE + Math.min(cpu, cap) * PCORE) * DT;
    resSum += plan * DT;
  }
  return { policy, seed, wake, node_h: nodeSec / 3600, kwh: energy / 3.6e6, short_core_s: short, short_min: shortSteps * DT / 60, peak_nodes: peak, reserved_core_h: resSum / 3600 };
}

if (require.main === module) {
  const SEEDS = +(a.seeds || 5), OUT = a.out || path.join(__dirname, '..', 'results', 'cluster');
  fs.mkdirSync(OUT, { recursive: true });
  const wakes = a.wake ? String(a.wake).split(',').map(Number) : [30, 60, 120, 300];
  const pols = a.pol ? String(a.pol).split(',') : ['B1', 'B3', 'P', 'PD', 'PK'];
  const rows = [];
  for (const wake of wakes) for (const p of pols) for (let s = 1; s <= SEEDS; s++) { if (p === 'B1' && wake !== wakes[0]) continue; rows.push(run(p, s, wake)); }
  const tag = `load${LOAD}-pidle${PIDLE}-fdecl${FDECL}-spare${SPARE}`;
  fs.writeFileSync(path.join(OUT, `cluster-${tag}.json`), JSON.stringify({ params: { DT, RHO, C, HOLD, SPARE, LEADM, PIDLE, PCORE, INST, TEN, FDECL, LOAD, MPEAK }, rows }, null, 1));
  const g = {}; rows.forEach(r => { const k = `${r.wake} ${r.policy}`; (g[k] = g[k] || []).push(r); });
  console.log(`# ${tag}\nwake pol node_h kwh peak short_core_s short_min res_core_h`);
  for (const k of Object.keys(g)) {
    const rs = g[k], mean = f => rs.reduce((s, r) => s + r[f], 0) / rs.length;
    console.log(k, mean('node_h').toFixed(1), mean('kwh').toFixed(2), mean('peak_nodes').toFixed(1), mean('short_core_s').toFixed(0), mean('short_min').toFixed(1), mean('reserved_core_h').toFixed(0));
  }
}
module.exports = { run, dem, want };
