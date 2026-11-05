// SPDX-License-Identifier: AGPL-3.0-or-later
// In bảng tóm tắt từ results/results.json ra results/summary.md (trung bình ± nửa khoảng tin cậy 95%, 5 hạt giống).
'use strict';
const fs = require('fs');
const path = require('path');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'results', 'sim', 'results.json'), 'utf8'));
const f = (x, d = 1) => Number.isFinite(x.mean) ? `${x.mean.toFixed(d)} ± ${x.ci.toFixed(d)}` : 'n/a';
const pc = x => Number.isFinite(x.mean) ? `${(x.mean * 100).toFixed(1)}%` : 'n/a';
const L = ['# Kết quả mô phỏng CSF-as-VNF', '', 'Độ trễ tính bằng ms, dạng trung bình ± nửa khoảng tin cậy 95% qua 5 hạt giống. "Vi phạm" là tỷ lệ thao tác lỗi hoặc vượt mục tiêu SLO.', ''];
const table = (sc, rows) => {
  L.push(`## ${sc}`, '', '| Cấu hình | Nhóm | Thao tác | p50 | p95 | p99 | Lỗi | Vi phạm |', '|---|---|---|---|---|---|---|---|');
  for (const cfg of Object.keys(R[sc])) for (const [k, s] of Object.entries(R[sc][cfg].stats)) {
    const [op, g] = k.split('|'); if (!rows.includes(op)) continue;
    L.push(`| ${cfg} | ${g} | ${op} | ${f(s.p50)} | ${f(s.p95)} | ${f(s.p99)} | ${pc(s.fail)} | ${pc(s.viol)} |`);
  }
  L.push('');
};
table('S1', ['REG', 'CIN', 'RET', 'NOTIFY']);
table('S2', ['REG', 'CIN', 'NOTIFY']);
table('S3', ['NOTIFY', 'REG']);
L.push('### S3: luồng cập nhật phần mềm', '', '| Cấu hình | Tỷ lệ hoàn tất | Thời gian trung bình (s) |', '|---|---|---|');
for (const cfg of Object.keys(R.S3)) {
  const e = R.S3[cfg].extra; const m = a => a.reduce((x, y) => x + y, 0) / a.length;
  L.push(`| ${cfg} | ${(m(e.map(x => x.bulkDone)) * 100).toFixed(0)}% | ${m(e.map(x => x.bulkMean)).toFixed(1)} |`);
}
L.push('');
table('S4', ['CIN', 'REG', 'NOTIFY']);
L.push('### S4: mở rộng quy mô', '', '| Cấu hình | Phát hiện (s) | Sẵn sàng (s) | Khởi động (s) | Hội tụ rule (s) |', '|---|---|---|---|---|');
for (const cfg of Object.keys(R.S4)) {
  const e = R.S4[cfg].extra.map(x => x.scale).filter(Boolean);
  if (!e.length) { L.push(`| ${cfg} | không kích hoạt | | | |`); continue; }
  const m = k => (e.reduce((s, x) => s + x[k], 0) / e.length).toFixed(2);
  L.push(`| ${cfg} | ${m('detect')} | ${m('ready')} | ${m('start')} | ${m('conv')} |`);
}
L.push('', '## H2: độ mịn nhóm CSF (CIN gấp 4)', '', '| Biến thể | CIN p50 | NOTIFY p50 | NOTIFY p99 | REG p50 | Bước nhảy / thao tác |', '|---|---|---|---|---|---|');
for (const [k, v] of Object.entries(R.H2)) {
  const s = v.stats;
  L.push(`| ${k} | ${f(s['CIN|all'].p50, 2)} | ${f(s['NOTIFY|all'].p50, 2)} | ${f(s['NOTIFY|all'].p99, 2)} | ${f(s['REG|all'].p50, 2)} | ${v.hopsPerOp.mean.toFixed(3)} |`);
}
L.push('', '## S5: số rule và hội tụ theo số tenant (K = 4, n = 17)', '', '| T | PDR ngây thơ | PDR gộp | QER ngây thơ | QER gộp | Fabric ngây thơ | Fabric gộp | Hội tụ gộp (s) | Hội tụ ngây thơ (s) |', '|---|---|---|---|---|---|---|---|---|');
for (const r of R.S5) L.push(`| ${r.T} | ${r.naive.PDR} | ${r.agg.PDR} | ${r.naive.QER} | ${r.agg.QER} | ${r.naive.fabric} | ${r.agg.fabric} | ${r.convAgg.toFixed(3)} | ${r.convNaive.toFixed(3)} |`);
fs.writeFileSync(path.join(__dirname, '..', 'results', 'sim', 'summary.md'), L.join('\n') + '\n');
console.log(L.join('\n'));
