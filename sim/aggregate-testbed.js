// SPDX-License-Identifier: AGPL-3.0-or-later
// Gộp kết quả testbed thật qua các lần chạy. Dùng: node sim/aggregate-testbed.js [tiền-tố, ví dụ OM2M-]
// Đọc results/testbed/<tiền-tố><CFG>-<SC>[-rN]/t*.csv (không tiền tố: các lần chạy với ACME), cửa sổ từ giây 15 đến 60 tính từ mẫu đầu tiên của lần chạy.
// Nhóm: S2 tách tenant gửi dồn (t0) và các tenant khác (t1 đến t3); S1 gộp cả bốn tenant.
// Ghi results/testbed/aggregate.json (hoặc aggregate-<tiền-tố>.json) và in bảng: trung bình ± nửa khoảng tin cậy 95% qua các lần chạy.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', 'results', 'testbed');
const FROM = 15, TO = 60;
const PREFIX = process.argv[2] || '';
const OUTF = PREFIX ? 'aggregate-' + PREFIX.replace(/-$/, '').toLowerCase() + '.json' : 'aggregate.json';
const TQ = { 2: 12.71, 3: 4.303, 4: 3.182, 5: 2.776, 6: 2.571, 7: 2.447, 8: 2.365 };
const q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : NaN;

function runStats(dir, groups) {
  const rows = [];
  for (const f of fs.readdirSync(dir).filter(x => /^t\d\.csv$/.test(x))) {
    for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').slice(1)) {
      if (!l) continue; const [t, op, ten, ms, st] = l.split(','); rows.push({ t: +t, op, ten, ms: +ms, st: +st });
    }
  }
  const t0 = Math.min(...rows.map(r => r.t));
  const sel = rows.filter(r => (r.t - t0) / 1000 >= FROM && (r.t - t0) / 1000 < TO);
  const out = {};
  for (const [g, tens] of Object.entries(groups)) for (const op of ['REG', 'CIN', 'RET', 'NOTIFY', 'CINF']) {
    const s = sel.filter(r => r.op === op && tens.includes(r.ten)); if (!s.length) continue;
    const ok = s.filter(r => r.ms >= 0 && r.st >= 200 && r.st < 300).map(r => r.ms).sort((x, y) => x - y);
    out[`${g}|${op}`] = { n: s.length, p50: q(ok, 0.5), p95: q(ok, 0.95), p99: q(ok, 0.99), fail: (s.length - ok.length) / s.length };
  }
  return out;
}
function agg(vals) {
  const v = vals.filter(Number.isFinite); const n = v.length; if (!n) return { mean: NaN, ci: NaN, n: 0 };
  const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0;
  return { mean: m, ci: n > 1 ? (TQ[n] || 2) * sd / Math.sqrt(n) : 0, n };
}

const res = {};
for (const cfg of ['B0', 'P']) for (const sc of ['S1', 'S2']) {
  const re = new RegExp('^' + PREFIX + cfg + '-' + sc + '(-r\\d+)?$');
  const runs = fs.readdirSync(ROOT).filter(d => re.test(d));
  const groups = sc === 'S2' ? { flooder: ['t0'], others: ['t1', 't2', 't3'] } : { all: ['t0', 't1', 't2', 't3'] };
  const per = runs.map(d => runStats(path.join(ROOT, d), groups));
  const keys = [...new Set(per.flatMap(p => Object.keys(p)))];
  res[`${cfg}-${sc}`] = { runs: runs.length };
  for (const k of keys) {
    res[`${cfg}-${sc}`][k] = {};
    for (const f of ['p50', 'p95', 'p99', 'fail']) res[`${cfg}-${sc}`][k][f] = agg(per.map(p => p[k] ? p[k][f] : NaN));
  }
}
fs.writeFileSync(path.join(ROOT, OUTF), JSON.stringify(res, null, 1));
const f = (x, d = 1) => Number.isFinite(x.mean) ? `${x.mean.toFixed(d)} ± ${x.ci.toFixed(d)}` : 'n/a';
for (const [k, v] of Object.entries(res)) {
  console.log(`\n${PREFIX}${k} (${v.runs} lần chạy)`);
  for (const [g, s] of Object.entries(v)) if (g !== 'runs') console.log(`  ${g.padEnd(16)} p50 ${f(s.p50).padEnd(18)} p95 ${f(s.p95).padEnd(20)} lỗi ${Number.isFinite(s.fail.mean) ? (100 * s.fail.mean).toFixed(1) + ' ± ' + (100 * s.fail.ci).toFixed(1) + '%' : 'n/a'}`);
}
