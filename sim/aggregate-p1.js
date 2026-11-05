// SPDX-License-Identifier: AGPL-3.0-or-later
// Gộp kết quả testbed của bài báo 1 (results-p1). Mỗi lần chạy:
//   QoS: tỉ lệ vi phạm SLO của CIN (100 ms), NOTIFY (50 ms), REG (100 ms); p95 của CIN và NOTIFY; trong [t0+5, t0+60) s.
//   Dung lượng giữ trước: tổng giới hạn CPU của các CNF theo thời gian (lõi-giây) trong [t0, t0+60), dựng lại từ ctrl.jsonl.
//   Năng lượng: RAPL package; mức nền = công suất trung bình trước t0 - 6 s; năng lượng tải = J trong [t0, t0+60);
//     J trên mức nền và J mỗi yêu cầu thành công.
//   Điều khiển: thời điểm nâng CPU đầu tiên của DMR và SUBNOT so với lúc đợt tải bắt đầu (âm là đi trước); số lần thay đổi.
//   Dự báo (B3, P): tỉ lệ nhịp điều khiển trong 5 s đầu mỗi lần tải tăng có nhu cầu dự báo < 0.9 x nhu cầu đo được.
//   UPF (PU1, PU03): lõi-giây của giới hạn CPU bessd (upf_core_s, ban đầu 4 lõi), tách khỏi core_s của CSE.
// Dùng: node aggregate-p1.js <thư mục results-p1> [x-] > aggregate-p1.json   (x-: chỉ gộp chuỗi bổ sung x-*)
'use strict';
const fs = require('fs'); const path = require('path');
const D = process.argv[2], PFX = process.argv[3] || '';
const SLO = { CIN: 100, NOTIFY: 50, REG: 100 };
const W = { regsec: { REG: 0.00067 }, dmr: { CIN: 0.00124, RET: 0.00032, DIS: 0.00056 }, subnot: { NOTIFY_SENT: 0.00140 }, misc: { DIS: 0.00227 } };
const BASE = { regsec: 0.2, subnot: 0.3, dmr: 0.3, dmg: 0.1, misc: 0.1 };
const TQ = { 2: 12.71, 3: 4.303, 4: 3.182, 5: 2.776 };
const q = (v, p) => { v = v.slice().sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))] : NaN; };
const agg = v => { v = v.filter(Number.isFinite); const n = v.length; if (!n) return null; const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0; return { mean: +m.toFixed(4), ci: +(n > 1 ? TQ[n] * sd / Math.sqrt(n) : 0).toFixed(4), n }; };
const readJl = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean) : [];

function rises(sc, t0) {   // thời điểm (ms) bắt đầu mỗi lần tải tăng trong lần chạy
  if (sc === 'S1') { const r = []; for (let t = Math.ceil((t0 + 5000) / 10000) * 10000 - 1000; t < t0 + 60000; t += 10000) r.push(t); return r; }
  return [t0 + 15000];
}
function run(dir) {
  const name = path.basename(dir); const [sc, cfg] = name.slice(PFX.length).split('-');
  const t0 = +fs.readFileSync(path.join(dir, 't0_ms'), 'utf8');
  const rows = [];
  for (const f of fs.readdirSync(dir).filter(f => /^t\d\.csv$/.test(f)))
    for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').slice(1)) { if (!l) continue; const p = l.split(','); rows.push({ t: +p[0], op: p[1], ms: +p[3], st: +p[4] }); }
  const win = rows.filter(r => r.t >= t0 + 5000 && r.t < t0 + 60000);
  const o = { sc, cfg, run: name };
  for (const op of ['CIN', 'NOTIFY', 'REG']) {
    const s = win.filter(r => r.op === op); const ok = s.filter(r => r.ms >= 0 && r.st >= 200 && r.st < 300);
    o[`${op}_viol`] = s.length ? s.filter(r => !(r.ms >= 0 && r.st >= 200 && r.st < 300) || r.ms > SLO[op]).length / s.length : NaN;
    o[`${op}_p95`] = q(ok.map(r => r.ms), 0.95); o[`${op}_n`] = s.length;
  }
  const okAll = win.filter(r => r.ms >= 0 && r.st >= 200 && r.st < 300 && r.op !== 'NOTIFY').length;
  // dung lượng giữ trước (lõi-giây)
  const ev = readJl(path.join(dir, 'ctrl.jsonl'));
  const lim = cfg === 'B0' ? { mono: 1 } : Object.assign({}, BASE); const changes = [];
  for (const e of ev) {
    if (e.ev === 'resize' && !e.err) changes.push([e.t + (e.ms || 0), e.cnf, e.to]);
    if (e.ev === 'scale') changes.push([e.t + (e.cgroup_ms || e.applied_ms || 0), e.cnf, 1]);
  }
  changes.sort((a, b) => a[0] - b[0]);
  let cs = 0, t = t0, cur = Object.assign({}, lim);
  const sum = () => Object.values(cur).reduce((a, b) => a + b, 0);
  let us = 0, up = 4;
  for (const [tc, k, v] of changes) {
    if (tc > t0 + 60000) break;
    if (tc > t) { cs += sum() * (tc - t) / 1000; us += up * (tc - Math.max(t, t0)) / 1000; t = tc; }
    if (k === 'upf') up = v; else cur[k] = v;
  }
  cs += sum() * (t0 + 60000 - t) / 1000; us += up * (t0 + 60000 - Math.max(t, t0)) / 1000; o.core_s = cs; o.upf_core_s = us; o.resizes = changes.filter(c => c[0] >= t0 && c[0] < t0 + 60000).length;
  // điều khiển: lần nâng đầu tiên của dmr và subnot sau t0+5 s, so với lúc tải tăng đầu tiên
  const r0 = rises(sc, t0); const first = k => { const c = changes.find(x => x[1] === k && x[0] >= r0[0] - 5000 && x[0] < r0[0] + 15000 && x[2] > BASE[k]); return c ? (c[0] - r0[0]) / 1000 : NaN; };
  if (sc !== 'S1') { o.lead_dmr = first('dmr'); o.lead_subnot = first('subnot'); }
  // dự báo thiếu
  const ticks = ev.filter(e => e.ev === 'tick' && e.cnf); let under = 0, nt = 0;
  for (const tk of ticks) {
    if (!r0.some(r => tk.t >= r && tk.t < r + 5000)) continue;
    for (const k of ['dmr', 'subnot']) {
      const c = tk.cnf[k]; if (!c || !c.r) continue;
      const act = Object.keys(W[k]).reduce((a, op) => a + (c.r[op] || 0) * W[k][op], 0);
      if (act < 0.05) continue; nt++; if (c.dem < 0.9 * act) under++;
    }
  }
  if (nt) o.under = under / nt;
  // năng lượng
  const rp = path.join(dir, 'rapl.csv');
  if (fs.existsSync(rp)) {
    const s = fs.readFileSync(rp, 'utf8').trim().split('\n').map(l => l.split(',').map(Number)).filter(x => x.length === 2 && x[1] > 0);
    const W8 = (a, b) => { const v = s.filter(x => x[0] >= a && x[0] <= b); if (v.length < 2) return NaN; let e = 0; for (let i = 1; i < v.length; i++) { let d = v[i][1] - v[i - 1][1]; if (d < 0) d += 262143328850; e += d; } return e / 1e6 / ((v[v.length - 1][0] - v[0][0]) / 1000); };
    o.idle_W = W8(s[0][0], t0 - 6500); o.load_W = W8(t0, t0 + 60000);
    o.extra_J = (o.load_W - o.idle_W) * 60; o.J_per_req = o.load_W * 60 / Math.max(1, okAll); o.extraJ_per_req = o.extra_J / Math.max(1, okAll);
  }
  o.ok_req = okAll;
  return o;
}
const runs = fs.readdirSync(D).filter(d => d.startsWith(PFX) && /^S\d[ab]?-(B[0-3]|P|PU1|PU03|PM)-r\d$/.test(d.slice(PFX.length))).map(d => { try { return run(path.join(D, d)); } catch (e) { return null; } }).filter(Boolean);
const res = {};
for (const r of runs) ((res[r.sc] = res[r.sc] || {})[r.cfg] = res[r.sc][r.cfg] || []).push(r);
const outAgg = {};
const F = ['CIN_viol', 'NOTIFY_viol', 'REG_viol', 'CIN_p95', 'NOTIFY_p95', 'core_s', 'upf_core_s', 'resizes', 'lead_dmr', 'lead_subnot', 'under', 'idle_W', 'load_W', 'extra_J', 'J_per_req', 'extraJ_per_req', 'ok_req'];
for (const [sc, cfgs] of Object.entries(res)) { outAgg[sc] = {}; for (const [cfg, list] of Object.entries(cfgs)) { outAgg[sc][cfg] = { runs: list.length }; for (const f of F) outAgg[sc][cfg][f] = agg(list.map(x => x[f])); } }
console.log(JSON.stringify({ agg: outAgg, runs }, null, 1));
