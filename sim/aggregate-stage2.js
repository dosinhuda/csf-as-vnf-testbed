// SPDX-License-Identifier: AGPL-3.0-or-later
// Gộp kết quả testbed giai đoạn 2 (CSE tách CSF): mỗi lần chạy tính p50, p95, tỷ lệ lỗi và tỷ lệ vi phạm SLO theo
// (kịch bản, cấu hình, nhóm tenant, thao tác), rồi lấy trung bình ± nửa khoảng tin cậy 95% qua các lần chạy.
// Dùng: node aggregate-stage2.js <thư mục results2> > aggregate-stage2.json
'use strict';
const fs = require('fs'); const path = require('path');
const D = process.argv[2];
const SLO = { REG: 100, NOTIFY: 50, CIN: 100, RET: 100, DIS: 200 };
const TQ = { 2: 12.71, 3: 4.303, 4: 3.182, 5: 2.776 };
const q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))] : NaN;
const agg = v => { v = v.filter(Number.isFinite); const n = v.length; if (!n) return null; const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0; return { mean: +m.toFixed(3), ci: +(n > 1 ? TQ[n] * sd / Math.sqrt(n) : 0).toFixed(3), n }; };
const GROUPS = { S1: { all: ['t0', 't1', 't2', 't3'] }, S2: { others: ['t1', 't2', 't3'], flooder: ['t0'] }, S3: { updated: ['t0', 't1'], others: ['t2', 't3'] },
  S4: { all: ['t0', 't1', 't2', 't3'] }, H2: { all: ['t0', 't1', 't2', 't3'] } };
const WIN = { S1: [15, 60], S2: [15, 60], S3: [10, 60], S4: [5, 60], H2: [15, 60] };

function readRun(dir) {
  const rows = [];
  for (const f of fs.readdirSync(dir).filter(f => /^t\d\.csv$/.test(f)))
    for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').slice(1)) { if (!l) continue; const [t, op, ten, ms, st] = l.split(','); rows.push({ t: +t, op, ten, ms: +ms, st: +st }); }
  return rows;
}
function runStats(sc, rows) {
  const t0 = Math.min(...rows.filter(r => r.op !== 'NOTIFY').map(r => r.t)); const [a, b] = WIN[sc];
  const sel = rows.filter(r => (r.t - t0) / 1000 >= a && (r.t - t0) / 1000 < b);
  const out = {};
  for (const [g, ts] of Object.entries(GROUPS[sc])) for (const op of ['REG', 'CIN', 'RET', 'DIS', 'NOTIFY', 'CINF']) {
    const s = sel.filter(r => r.op === op && ts.includes(r.ten)); if (!s.length) continue;
    const ok = s.filter(r => r.ms >= 0 && r.st >= 200 && r.st < 300).map(r => r.ms).sort((x, y) => x - y);
    const lim = SLO[op === 'CINF' ? 'CIN' : op];
    out[`${g}|${op}`] = { n: s.length, okPerSec: ok.length / (b - a), p50: q(ok, 0.5), p95: q(ok, 0.95), p99: q(ok, 0.99), fail: (s.length - ok.length) / s.length,
      viol: s.filter(r => !(r.ms >= 0 && r.st >= 200 && r.st < 300) || r.ms > lim).length / s.length };
  }
  if (sc === 'S3') {   // thời gian hoàn tất các lượt tải ảnh phần mềm (ms) của tenant được cập nhật
    const fw = rows.filter(r => r.op === 'FW'); const ok = fw.filter(r => r.ms >= 0).map(r => r.ms);
    out['updated|FW'] = { n: fw.length, done: ok.length / Math.max(1, fw.length), mean: ok.length ? ok.reduce((x, y) => x + y, 0) / ok.length : NaN, max: ok.length ? Math.max(...ok) : NaN };
  }
  if (sc === 'S4') {   // p95 của CIN theo từng giây (mọi tenant) để vẽ chuỗi thời gian
    const sec = {}; for (const r of rows.filter(r => r.op === 'CIN')) { const k = Math.floor((r.t - t0) / 1000); (sec[k] = sec[k] || []).push(r.ms >= 0 ? r.ms : 5000); }
    out.series = Object.keys(sec).map(Number).sort((x, y) => x - y).map(k => [k, q(sec[k].sort((x, y) => x - y), 0.95), sec[k].length]);
    out.t0 = t0;
  }
  return out;
}
const runs = fs.readdirSync(D).filter(d => /^(S[1-4]|H2)-[A-Za-z0-9]+-r\d$/.test(d));
const per = {};
for (const d of runs) {
  const [sc, cfg] = d.split('-'); const rows = readRun(path.join(D, d)); if (!rows.length) continue;
  const st = runStats(sc, rows);
  const ctl = path.join(D, d, 'ctrl.jsonl');
  if (fs.existsSync(ctl)) {
    const ev = fs.readFileSync(ctl, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
    st.ctrl = { detect: ev.filter(e => e.ev === 'detect').map(e => ({ cnf: e.cnf, at_s: (e.t - st.t0) / 1000 })), scale: ev.filter(e => e.ev === 'scale').map(e => ({ cnf: e.cnf, at_s: (e.t - st.t0) / 1000, patched_ms: e.patched_ms, applied_ms: e.applied_ms, cgroup_ms: e.cgroup_ms, before: e.before, after: e.after })) };
  }
  ((per[sc] = per[sc] || {})[cfg] = per[sc][cfg] || []).push({ run: d, st });
}
const res = {};
for (const [sc, cfgs] of Object.entries(per)) {
  res[sc] = {};
  for (const [cfg, list] of Object.entries(cfgs)) {
    const keys = [...new Set(list.flatMap(x => Object.keys(x.st)))].filter(k => k.includes('|'));
    const o = { runs: list.length };
    for (const k of keys) { o[k] = {}; for (const f of Object.keys(list.find(x => x.st[k]).st[k])) o[k][f] = agg(list.map(x => x.st[k] ? x.st[k][f] : NaN)); }
    if (sc === 'S4') { o.series = list.map(x => x.st.series); o.ctrl = list.map(x => x.st.ctrl || null); }
    res[sc][cfg] = o;
  }
}
console.log(JSON.stringify(res, null, 1));
