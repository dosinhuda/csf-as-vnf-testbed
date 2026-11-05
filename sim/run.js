// SPDX-License-Identifier: AGPL-3.0-or-later
// Chạy toàn bộ thí nghiệm, gom kết quả theo hạt giống, ghi results/*.json và results/summary.md.
// Dùng: node sim/run.js [số hạt giống, mặc định 5]
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('./scenarios');

const SEEDS = +(process.argv[2] || 5);
const OUT = path.join(__dirname, '..', 'results', 'sim');
fs.mkdirSync(OUT, { recursive: true });
const CFGS = ['B0', 'B1', 'B2', 'P'];

const pct = (a, q) => a.length ? a[Math.min(a.length - 1, Math.floor(q * (a.length - 1)))] : NaN;
// Thống kê một nhóm bản ghi: p50, p95, p99 (ms), tỷ lệ lỗi, tỷ lệ vi phạm SLO.
function stats(recs, slo) {
  const ok = recs.filter(r => r[2] >= 0).map(r => r[2]).sort((a, b) => a - b);
  const n = recs.length;
  return { n, p50: pct(ok, 0.5) * 1e3, p95: pct(ok, 0.95) * 1e3, p99: pct(ok, 0.99) * 1e3,
           fail: n ? (n - ok.length) / n : 0, viol: n ? recs.filter(r => r[2] < 0 || r[2] > slo).length / n : 0 };
}
// Trung bình và nửa khoảng tin cậy 95% (phân phối t) qua các hạt giống.
const TQ = { 2: 12.71, 3: 4.303, 4: 3.182, 5: 2.776, 6: 2.571, 8: 2.365, 10: 2.262 };
function agg(vals) {
  const v = vals.filter(x => Number.isFinite(x)); const n = v.length; if (!n) return { mean: NaN, ci: NaN };
  const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0;
  return { mean: m, ci: n > 1 ? (TQ[n] || 2) * sd / Math.sqrt(n) : 0 };
}
function group(sys, sel) {
  const out = {};
  for (const ty of ['REG', 'CIN', 'RET', 'DIS', 'NOTIFY']) for (const [gname, tset] of Object.entries(sel)) {
    out[`${ty}|${gname}`] = stats(sys.rec.filter(r => r[0] === ty && tset.includes(r[1])), sys.P.slo[ty]);
  }
  return out;
}
function combine(perSeed) {
  const keys = Object.keys(perSeed[0]); const res = {};
  for (const k of keys) {
    res[k] = {};
    for (const f of Object.keys(perSeed[0][k])) res[k][f] = agg(perSeed.map(x => x[k][f]));
  }
  return res;
}
function cpu(sys, dur) { const o = {}; for (const [k, p] of Object.entries(sys.pools)) o[k] = p.workDone / dur / (p.servers * p.speed); return o; }

const results = {};
const t0 = Date.now();
const log = m => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`);

// S1, S2, S3, S4 cho bốn cấu hình.
const plan = {
  S1: { fn: S.S1, sel: { all: [0, 1, 2, 3] } },
  S2: { fn: S.S2, sel: { flooder: [0], victims: [1, 2, 3] } },
  S3: { fn: S.S3, sel: { updated: [0, 1], others: [2, 3] } },
  S4: { fn: S.S4, sel: { all: [0, 1, 2, 3] } },
};
for (const [sc, { fn, sel }] of Object.entries(plan)) {
  results[sc] = {};
  for (const cfg of CFGS) {
    const per = [], extra = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      const sys = fn(cfg, seed * 7919 + sc.charCodeAt(1));
      per.push(group(sys, sel));
      const e = { events: sys.sim.events, cpu: cpu(sys, sys.sim.now), drops: { fabUL: sys.fabUL.drops, fabDL: sys.fabDL.drops } };
      if (sc === 'S3') {
        const done = sys.bulk.filter(b => b.done).map(b => b.done - b.t0);
        e.bulkDone = done.length / sys.bulk.length; e.bulkMean = done.length ? done.reduce((a, b) => a + b, 0) / done.length : NaN;
        e.bulkGoodput = sys.bulk.reduce((s, b) => s + (b.done ? b.bytes : 0), 0);
      }
      if (sc === 'S4') { e.scale = sys.scaleAt || null; e.series = sys.ctl; }
      extra.push(e);
    }
    results[sc][cfg] = { stats: combine(per), extra };
    log(`${sc} ${cfg} xong (${extra[0].events} sự kiện/lần)`);
  }
}

// H2: độ mịn khi nhóm CSF (G5 theo Bảng II, G17 mỗi CSF một CNF), tải CIN gấp 4 lần.
results.H2 = {};
for (const [cfg, g] of [['B0', 'G5'], ['B2', 'G5'], ['B2', 'G17'], ['P', 'G5'], ['P', 'G17']]) {
  const per = [], hops = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const sys = S.S1(cfg, seed * 104729, g, { CIN: 4 });
    per.push(group(sys, { all: [0, 1, 2, 3] }));
    const nOps = sys.rec.length; hops.push((sys.hops || 0) / Math.max(1, nOps));
  }
  results.H2[`${cfg}-${g}`] = { stats: combine(per), hopsPerOp: agg(hops) };
  log(`H2 ${cfg}-${g} xong`);
}

// S5 và so sánh hội tụ rule.
results.S5 = S.S5();
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
log('đã ghi results/results.json');
