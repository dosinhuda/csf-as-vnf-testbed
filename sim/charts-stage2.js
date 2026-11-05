// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình kết quả testbed giai đoạn 2 cho bản 4.0 (chữ lớn để đọc được khi in một cột 3.5 in):
//   fig8-testbed2-s2s3: S2 (tenant khác) và S3 (mọi tenant), B0/B2/P, thang log, thanh sai số là nửa khoảng tin cậy 95%
//   fig9-testbed2-s4:   S4, p95 của CIN theo từng giây (trung bình 5 lần chạy), đợt tải 15 s đến 45 s
//   fig10-calibration:  hiệu chỉnh mô hình, dự báo so với đo (log-log), đường y = x
// Dùng: node charts-stage2.js   (đọc results/testbed2/aggregate-stage2.json và calibration-stage2.json, ghi results/fig-v4)
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results');
const A = JSON.parse(fs.readFileSync(path.join(R, 'testbed2', 'aggregate-stage2.json'), 'utf8'));
const CAL = JSON.parse(fs.readFileSync(path.join(R, 'testbed2', 'calibration-stage2.json'), 'utf8'));
const OUT = path.join(R, 'fig-v4'); fs.mkdirSync(OUT, { recursive: true });
const COL = { B0: '#2a78d6', B2: '#1baf7a', P: '#eda100' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif';
const NB = ' ';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || 15}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, body) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`);
const fmt = v => v >= 1000 ? (v / 1000).toFixed(1) + NB + 's' : v >= 100 ? v.toFixed(0) : v.toFixed(1);
const bar = (x, y, w, h, c) => h <= 0 ? '' : `<path d="M${x},${y + h} V${y + Math.min(4, h)} Q${x},${y} ${x + 4},${y} H${x + w - 4} Q${x + w},${y} ${x + w},${y + Math.min(4, h)} V${y + h} Z" fill="${c}"/>`;
const legend = (x, y, items) => items.map(([c, l], i) => `<rect x="${x + i * 78}" y="${y - 12}" width="14" height="14" rx="2" fill="${COL[c]}"/>` + txt(x + 20 + i * 78, y, l, { fill: INK, size: 15 })).join('');

// ---- Fig. 8 ----
{
  const W = 520, H = 330, m = { l: 62, r: 8, t: 34, b: 58 }, lo = 1, hi = 20000;
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  const groups = [['S2', 'others|REG', 'p50', ['S2: REG', 'p50']], ['S2', 'others|CIN', 'p50', ['S2: CIN', 'p50']], ['S2', 'others|NOTIFY', 'p95', ['S2: NOTIFY', 'p95']],
    ['S3', 'others|NOTIFY', 'p95', ['S3: NOTIFY', 'p95']]];
  let b = legend(m.l, 20, [['B0', 'B0'], ['B2', 'B2'], ['P', 'P']]);
  for (const v of [1, 10, 100, 1000, 10000]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'end', size: 14 });
  const gw = (W - m.l - m.r) / groups.length, bw = 30;
  groups.forEach(([sc, key, st, lab], gi) => {
    const x0 = m.l + gi * gw + (gw - 3 * bw - 4) / 2;
    ['B0', 'B2', 'P'].forEach((c, ci) => {
      const s = A[sc][c][key][st]; const x = x0 + ci * (bw + 2), yy = y(s.mean);
      b += bar(x, yy, bw, y(lo) - yy, COL[c]);
      const e1 = y(s.mean + s.ci), cx = x + bw / 2;
      if (s.ci > 0.05 * s.mean) b += `<line x1="${cx}" x2="${cx}" y1="${e1}" y2="${y(Math.max(lo, s.mean - s.ci))}" stroke="${INK}" stroke-width="1.2"/><line x1="${cx - 4}" x2="${cx + 4}" y1="${e1}" y2="${e1}" stroke="${INK}" stroke-width="1.2"/>`;
      b += txt(cx, Math.min(e1, yy) - 5, fmt(s.mean), { anchor: 'middle', size: 12, fill: INK, rot: 0 });
    });
    b += txt(m.l + gi * gw + gw / 2, H - m.b + 22, lab[0], { anchor: 'middle', fill: INK }) + txt(m.l + gi * gw + gw / 2, H - m.b + 42, lab[1], { anchor: 'middle', fill: INK });
  });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt(18, m.t + (H - m.t - m.b) / 2, `Latency (ms)`, { rot: -90, anchor: 'middle' });
  svg('fig8-testbed2-s2s3.svg', W, H, b);
}

// ---- Fig. 9 ----
{
  const W = 520, H = 320, m = { l: 62, r: 12, t: 34, b: 52 }, lo = 1, hi = 20000, T0 = 5, T1 = 60;
  const x = t => m.l + (W - m.l - m.r) * (t - T0) / (T1 - T0);
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = `<rect x="${x(15)}" y="${m.t}" width="${x(45) - x(15)}" height="${H - m.t - m.b}" fill="#f3f2ee"/>` + txt(x(39), y(1.45), 'burst', { anchor: 'middle', size: 14 });
  b += legend(m.l, 20, [['B0', 'B0'], ['B2', 'B2'], ['P', 'P']]);
  for (const v of [1, 10, 100, 1000, 10000]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'end', size: 14 });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(100)}" y2="${y(100)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const c of ['B0', 'B2', 'P']) {
    const sers = A.S4[c].series; const pts = [];
    for (let t = T0; t < T1; t++) { const v = sers.map(s => (s.find(p => p[0] === t) || [])[1]).filter(Number.isFinite); if (v.length) pts.push([t, v.reduce((p, q) => p + q, 0) / v.length]); }
    b += `<polyline fill="none" stroke="${COL[c]}" stroke-width="2.5" points="${pts.map(([t, v]) => `${x(t + 0.5).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
  }
  // mốc tăng CPU của SUBNOT (trung vị các lần chạy có tăng trong đợt tải)
  const at = [].concat(...['B2', 'P'].map(c => A.S4[c].ctrl.map(r => r && r.scale.find(s => s.cnf === 'subnot')).filter(s => s && s.at_s > 10).map(s => s.at_s))).sort((p, q) => p - q);
  const med = at[Math.floor((at.length - 1) / 2)];
  b += `<line x1="${x(med)}" x2="${x(med)}" y1="${m.t}" y2="${H - m.b}" stroke="${INK}" stroke-dasharray="3 3"/>` + txt(x(med) + 5, y(1.45), 'SUBNOT resized', { size: 13, fill: INK });
  for (const t of [10, 20, 30, 40, 50, 60]) b += txt(x(t), H - m.b + 20, t, { anchor: 'middle', size: 14 });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Time (s)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'CIN p95 per second (ms)', { rot: -90, anchor: 'middle' });
  svg('fig9-testbed2-s4.svg', W, H, b);
}

// ---- Fig. 10 ----
{
  const W = 420, H = 380, m = { l: 62, r: 14, t: 36, b: 52 }, lo = 1, hi = 20000;
  const x = v => m.l + (W - m.l - m.r) * Math.log10(Math.max(v, lo)) / Math.log10(hi);
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  const cc = c => c === 'mono' ? 'B0' : c === 'split' ? 'B2' : c;
  let b = legend(m.l, 22, [['B0', 'B0'], ['B2', 'B2'], ['P', 'P']]);
  for (const v of [1, 10, 100, 1000, 10000]) {
    b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/><line x1="${x(v)}" x2="${x(v)}" y1="${m.t}" y2="${H - m.b}" stroke="${GRID}"/>`;
    b += txt(m.l - 8, y(v) + 5, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'end', size: 14 }) + txt(x(v), H - m.b + 20, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'middle', size: 14 });
  }
  b += `<line x1="${x(lo)}" y1="${y(lo)}" x2="${x(hi)}" y2="${y(hi)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const r of CAL.rows.filter(r => r.op !== 'FW')) b += `<circle cx="${x(r.measured).toFixed(1)}" cy="${y(r.predicted).toFixed(1)}" r="5" fill="${COL[cc(r.cfg)]}" fill-opacity="0.85" stroke="#ffffff" stroke-width="1.5"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Measured on testbed (ms)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'Predicted by model (ms)', { rot: -90, anchor: 'middle' });
  svg('fig10-calibration.svg', W, H, b);
}
console.log('fig8, fig9, fig10');
