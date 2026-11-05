// SPDX-License-Identifier: AGPL-3.0-or-later
// Gộp kết quả phần mở rộng của bài báo 4 (AI tránh va chạm, sổ cái) thành results/testbed-p4/aggregate-cav.json, cùng dạng với
// aggregate-p4.json để fill-p4.js điền số: agg[<khoá>][<trường>] = {mean, ci, n}.
//   cv/<mô hình>        5 lần kiểm định chéo theo hạt giống SUMO (cav/fold*/results.json)
//   v8a/<mô hình>       trực tuyến, hai hạt giống kiểm tra s4, s5 (trung bình); v8a/<hạt giống>-<mô hình> từng lần
//   v8b/c<k>            mở rộng tải, k bản; v8c/a1, v8c/a0 có và không neo (3 lần); ledger/v8c độ trễ sổ cái khi có neo
//   v9/<tên>            toàn vẹn: số cửa sổ lệch, độ trễ phát hiện
// Dùng: node aggregate-cav.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results', 'testbed-p4');
const TQ = { 2: 12.71, 3: 4.303, 4: 3.182, 5: 2.776 };
const agg = v => { v = v.filter(Number.isFinite); const n = v.length; if (!n) return null; const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0; return { mean: +m.toFixed(4), ci: +(n > 1 ? TQ[n] * sd / Math.sqrt(n) : 0).toFixed(4), n }; };
const out = { agg: {} }; const put = (key, rows, fields) => { out.agg[key] = { runs: rows.length }; for (const f of fields) out.agg[key][f] = agg(rows.map(r => r[f])); };
// kiểm định chéo
const folds = [1, 2, 3, 4, 5].map(f => JSON.parse(fs.readFileSync(path.join(R, 'cav', `fold${f}`, 'results.json'), 'utf8')));
const CVF = ['detection', 'false_per_veh_hour', 'f1', 'precision', 'recall', 'auc', 'lead_p50', 'lead_p10', 'us_per_pair', 'events'];
for (const m of ['mlp', 'lr', 'ttc']) put(`cv/${m}`, folds.map(r => ({ ...r.models[m], events: r.models[m].events })), CVF);
put('cv/sizes', folds.map(r => r.sizes), ['train', 'train_pos', 'test', 'test_pos', 'test_veh_hours']);
// trực tuyến và sổ cái
const S = fs.existsSync(path.join(R, 'cav-summary.jsonl')) ? fs.readFileSync(path.join(R, 'cav-summary.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
const ON = ['detection', 'lead_p50', 'lead_p10', 'false_per_veh_hour', 'warn_lat_p50', 'warn_lat_p95', 'warn_lat_p99', 'events', 'warnings_rx'];
const flat = s => ({ ...s.online, ...(s.online.rsu['/mn2'] ? { tick_p50: s.online.rsu['/mn2'].tick_p50, tick_p95: s.online.rsu['/mn2'].tick_p95, tick_p99: s.online.rsu['/mn2'].tick_p99, pairs: s.online.rsu['/mn2'].pairs_per_tick, states: s.online.rsu['/mn2'].states, cpu_ms: s.online.rsu['/mn2'].cpu_ms } : {}), ...(s.ledger || {}) });
const by = re => S.filter(s => re.test(s.name)).map(flat);
for (const m of ['mlp', 'lr', 'ttc']) { put(`v8a/${m}`, by(new RegExp(`^v8a-s[45]-${m}$`)), ON); for (const s of ['s4', 's5']) put(`v8a/${s}-${m}`, by(new RegExp(`^v8a-${s}-${m}$`)), ON); }
for (const c of [1, 2, 4, 8]) put(`v8b/c${c}`, by(new RegExp(`^v8b-c${c}$`)), ['tick_p50', 'tick_p95', 'tick_p99', 'pairs', 'states', 'cpu_ms', 'warn_lat_p50', 'warn_lat_p95', 'warn_lat_p99']);
for (const an of [0, 1]) put(`v8c/a${an}`, by(new RegExp(`^v8c-a${an}-r\\d$`)), ['warn_lat_p50', 'warn_lat_p95', 'warn_lat_p99', 'detection', 'tick_p95']);
const LG = ['anchors', 'anchor_err', 'submit_p50', 'commit_p50', 'commit_p95', 'checks', 'check_err', 'mismatch', 'detect_p50', 'detect_p95'];
put('ledger/v8c', by(/^v8c-a1-r\d$/), LG);
put('ledger/v8a', by(/^v8a-/), LG);
for (const n of ['tamper0.001', 'tamper0.01', 'lie0.01', 'lie0.05']) put(`v9/${n}`, by(new RegExp(`^v9-${n.replace('.', '\\.')}$`)), LG);
fs.writeFileSync(path.join(R, 'aggregate-cav.json'), JSON.stringify(out, null, 1));
console.log(Object.keys(out.agg).length, 'khoá');
