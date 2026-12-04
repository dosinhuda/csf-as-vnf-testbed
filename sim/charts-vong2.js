// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình kết quả testbed vòng 2 cho bản 5.0 (thiết kế 2x2: B0, B2, B3, P; chữ lớn để đọc được khi in một cột 3.5 in):
//   fig7-vong2-isolation: S2, S3, S6 (tenant khác), thang log, thanh sai số là khoảng tin cậy 95% bootstrap
//   fig8-vong2-s4:        S4, p95 của CIN theo từng giây (trung bình các lần chạy), đợt tải 15 s đến 45 s
//   fig9-vong2-calib:     hiệu chỉnh mô hình, dự báo so với đo (log-log), chấm đặc trong mẫu, chấm rỗng ngoài mẫu
// Dùng: node charts-vong2.js   (đọc results/testbed-vong2/aggregate-vong2.json, calibration-vong2-in.json, calibration-vong2-oos.json; ghi results/fig-v5)
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results');
const V = path.join(R, 'testbed-vong2');
const A = JSON.parse(fs.readFileSync(path.join(V, 'aggregate-vong2.json'), 'utf8'));
const OOS = JSON.parse(fs.readFileSync(path.join(V, 'calibration-vong2-oos.json'), 'utf8'));
const OUT = path.join(R, process.env.FIG || 'fig-v5'); fs.mkdirSync(OUT, { recursive: true });
const CFGS = ['B0', 'B3', 'B2', 'P'];
const COL = { B0: '#2a78d6', B3: '#7c5cc4', B2: '#1baf7a', P: '#eda100' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif';
const NB = ' ';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || 15}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, body) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`);
const fmt = v => v >= 1000 ? (v / 1000).toFixed(1) + NB + 's' : v >= 100 ? v.toFixed(0) : v.toFixed(1);
const bar = (x, y, w, h, c) => h <= 0 ? '' : `<path d="M${x},${y + h} V${y + Math.min(4, h)} Q${x},${y} ${x + 4},${y} H${x + w - 4} Q${x + w},${y} ${x + w},${y + Math.min(4, h)} V${y + h} Z" fill="${c}"/>`;
const legend = (x, y, items, step = 64) => items.map(([c, l], i) => `<rect x="${x + i * step}" y="${y - 12}" width="14" height="14" rx="2" fill="${COL[c]}"/>` + txt(x + 20 + i * step, y, l, { fill: INK, size: 15 })).join('');
const yTicks = (m, W, y, vals) => vals.map(v => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'end', size: 14 })).join('');

// ---- Fig. 7 ----
{
  const groups = [['S2', 'others|REG', 'p50', ['S2: REG', 'p50']], ['S2', 'others|CIN', 'p50', ['S2: CIN', 'p50']], ['S2', 'others|NOTIFY', 'p95', ['S2: NOT', 'p95']],
    ['S3', 'others|NOTIFY', 'p95', ['S3: NOT', 'p95']], ['S6', 'others|CIN', 'p95', ['S6: CIN', 'p95']], ['S6', 'others|NOTIFY', 'p95', ['S6: NOT', 'p95']]];
  const W = 720, H = 340, m = { l: 62, r: 8, t: 34, b: 58 }, lo = 1;
  const hi = 10 ** Math.ceil(Math.log10(Math.max(...groups.flatMap(([sc, k, st]) => CFGS.map(c => (((A[sc] || {})[c] || {})[k] || {})[st]).filter(Boolean).map(s => s.hi)))));
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = legend(m.l, 20, CFGS.map(c => [c, c]));
  const tv = []; for (let v = 1; v <= hi; v *= 10) tv.push(v); b += yTicks(m, W, y, tv);
  const gw = (W - m.l - m.r) / groups.length, bw = 22;
  groups.forEach(([sc, key, st, lab], gi) => {
    const x0 = m.l + gi * gw + (gw - 4 * bw - 6) / 2;
    CFGS.forEach((c, ci) => {
      const s = (((A[sc] || {})[c] || {})[key] || {})[st]; if (!s) return;
      const x = x0 + ci * (bw + 2), yy = y(s.mean), cx = x + bw / 2;
      b += bar(x, yy, bw, y(lo) - yy, COL[c]);
      if (s.hi - s.lo > 0.1 * s.mean) b += `<line x1="${cx}" x2="${cx}" y1="${y(s.hi)}" y2="${y(Math.max(lo, s.lo))}" stroke="${INK}" stroke-width="1.2"/><line x1="${cx - 4}" x2="${cx + 4}" y1="${y(s.hi)}" y2="${y(s.hi)}" stroke="${INK}" stroke-width="1.2"/>`;
    });
    b += txt(m.l + gi * gw + gw / 2, H - m.b + 22, lab[0], { anchor: 'middle', fill: INK }) + txt(m.l + gi * gw + gw / 2, H - m.b + 42, lab[1], { anchor: 'middle', fill: INK });
  });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt(18, m.t + (H - m.t - m.b) / 2, 'Latency (ms)', { rot: -90, anchor: 'middle' });
  svg('fig7-vong2-isolation.svg', W, H, b);
}

// ---- Fig. 8 ----
{
  const W = 560, H = 320, m = { l: 62, r: 12, t: 34, b: 52 }, lo = 1, hi = 100000, T0 = 5, T1 = 75;
  const x = t => m.l + (W - m.l - m.r) * (t - T0) / (T1 - T0);
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = `<rect x="${x(15)}" y="${m.t}" width="${x(45) - x(15)}" height="${H - m.t - m.b}" fill="#f3f2ee"/>` + txt(x(30), y(40000), 'burst', { anchor: 'middle', size: 14 });
  b += legend(m.l, 20, CFGS.map(c => [c, c]));
  b += yTicks(m, W, y, [1, 10, 100, 1000, 10000, 100000]);
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(100)}" y2="${y(100)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const c of CFGS) {
    if (!A.S4 || !A.S4[c]) continue;
    const sers = A.S4[c].series; const pts = [];
    for (let t = T0; t < T1; t++) { const v = sers.map(s => (s.find(p => p[0] === t) || [])[1]).filter(Number.isFinite); if (v.length) pts.push([t, v.reduce((p, q) => p + q, 0) / v.length]); }
    b += `<polyline fill="none" stroke="${COL[c]}" stroke-width="2.5" points="${pts.map(([t, v]) => `${x(t + 0.5).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
  }
  for (let t = 10; t <= 70; t += 10) b += txt(x(t), H - m.b + 20, t, { anchor: 'middle', size: 14 });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Time (s)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'CIN p95 per second (ms)', { rot: -90, anchor: 'middle' });
  svg('fig8-vong2-s4.svg', W, H, b);
}

// ---- Fig. 9 ----
{
  const rows = OOS.rows.filter(r => r.op !== 'FW' && r.measured > 0 && r.predicted > 0);
  const W = 440, H = 400, m = { l: 62, r: 26, t: 56, b: 52 }, lo = 1;
  const hi = 10 ** Math.ceil(Math.log10(Math.max(...rows.flatMap(r => [r.measured, r.predicted]))));
  const x = v => m.l + (W - m.l - m.r) * Math.log10(Math.max(v, lo)) / Math.log10(hi);
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = legend(m.l, 20, CFGS.map(c => [c, c]));
  b += `<circle cx="${m.l + 7}" cy="${40}" r="5" fill="${INK2}"/>` + txt(m.l + 18, 45, 'in sample (S1)', { size: 14, fill: INK }) +
    `<circle cx="${m.l + 152}" cy="${40}" r="5" fill="#ffffff" stroke="${INK2}" stroke-width="2"/>` + txt(m.l + 163, 45, 'out of sample (S2, S3)', { size: 14, fill: INK });
  for (let v = 1; v <= hi; v *= 10) {
    b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/><line x1="${x(v)}" x2="${x(v)}" y1="${m.t}" y2="${H - m.b}" stroke="${GRID}"/>`;
    b += txt(m.l - 8, y(v) + 5, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'end', size: 14 }) + txt(x(v), H - m.b + 20, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'middle', size: 14 });
  }
  b += `<line x1="${x(lo)}" y1="${y(lo)}" x2="${x(hi)}" y2="${y(hi)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const r of rows) {
    const f = r.sample === 'in' ? `fill="${COL[r.cfg]}" stroke="#ffffff" stroke-width="1.5"` : `fill="#ffffff" stroke="${COL[r.cfg]}" stroke-width="2"`;
    b += `<circle cx="${x(r.measured).toFixed(1)}" cy="${y(r.predicted).toFixed(1)}" r="5" ${f}/>`;
  }
  b += txt((m.l + W - m.r) / 2, H - 10, 'Measured on testbed (ms)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'Predicted by model (ms)', { rot: -90, anchor: 'middle' });
  svg('fig9-vong2-calib.svg', W, H, b);
}
console.log('fig7, fig8, fig9 (fig-v5)');
