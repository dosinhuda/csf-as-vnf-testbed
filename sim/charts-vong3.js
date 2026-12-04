// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình kết quả testbed vòng 3 cho bản 6.0 (final_V2), cùng kiểu với charts-vong2.js (chữ lớn để đọc được khi in một cột 3.5 in):
//   fig3-s6:     S6, tenant khác: p95 của CIN, RET, NOTIFY cho B3, P, PT, Q, QT, thang log, thanh sai số là khoảng tin cậy 95% bootstrap
//   fig4-s4:     S4, p95 của CIN theo từng giây (trung bình các lần chạy), đợt tải 15 s đến 45 s
//   fig5-calib:  hiệu chỉnh trên S1 và L2, dự báo so với đo (log-log), chấm đặc trong mẫu, chấm rỗng ngoài mẫu
//   fig6-extra:  ngoại suy p95 của NOTIFY theo số tenant (8 tới 128) cho B3 và P, kèm điểm đo ở 4, 8, 16 tenant;
//                có tệp R12 thì thêm chấm tròn đặc: loạt R12 (điều kiện cố định) ở 4, 16, 32, 64 tenant cho B3, P và Q ở 64
// Dùng: node charts-vong3.js <aggregate vòng 3.json> <calibration-vong3.json> [tong-hop-r12.json]   (ghi results/fig-v6)
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results');
const A = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const C = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const R12 = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')).do : null;
const OUT = path.join(R, 'fig-v6'); fs.mkdirSync(OUT, { recursive: true });
const CFGS = ['B3', 'P', 'PT', 'Q', 'QT'];
const COL = { B3: '#7c5cc4', P: '#eda100', PT: '#c4570d', Q: '#1baf7a', QT: '#2a78d6' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || 15}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, body) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`);
const bar = (x, y, w, h, c) => h <= 0 ? '' : `<path d="M${x},${y + h} V${y + Math.min(4, h)} Q${x},${y} ${x + 4},${y} H${x + w - 4} Q${x + w},${y} ${x + w},${y + Math.min(4, h)} V${y + h} Z" fill="${c}"/>`;
const legend = (x, y, items, step = 64) => items.map(([c, l], i) => `<rect x="${x + i * step}" y="${y - 12}" width="14" height="14" rx="2" fill="${COL[c] || c}"/>` + txt(x + 20 + i * step, y, l, { fill: INK, size: 15 })).join('');
const yTicks = (m, W, y, vals) => vals.map(v => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'end', size: 14 })).join('');

// ---- Fig. 3: S6 ----
{
  const groups = [['others|CIN', 'CIN'], ['others|RET', 'RET'], ['others|NOTIFY', 'NOTIFY']];
  const W = 560, H = 320, m = { l: 62, r: 8, t: 34, b: 40 }, lo = 1, hi = 1000;
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = legend(m.l, 20, CFGS.map(c => [c, c]), 70) + yTicks(m, W, y, [1, 10, 100, 1000]);
  const gw = (W - m.l - m.r) / groups.length, bw = 24;
  groups.forEach(([key, lab], gi) => {
    const x0 = m.l + gi * gw + (gw - CFGS.length * (bw + 2)) / 2;
    CFGS.forEach((c, ci) => {
      const s = ((A.S6[c] || {})[key] || {}).p95; if (!s) return;
      const x = x0 + ci * (bw + 2), yy = y(s.mean), cx = x + bw / 2;
      b += bar(x, yy, bw, y(lo) - yy, COL[c]);
      if (s.hi - s.lo > 0.1 * s.mean) b += `<line x1="${cx}" x2="${cx}" y1="${y(s.hi)}" y2="${y(Math.max(lo, s.lo))}" stroke="${INK}" stroke-width="1.2"/><line x1="${cx - 4}" x2="${cx + 4}" y1="${y(s.hi)}" y2="${y(s.hi)}" stroke="${INK}" stroke-width="1.2"/>`;
    });
    b += txt(m.l + gi * gw + gw / 2, H - m.b + 24, lab, { anchor: 'middle', fill: INK });
  });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(50)}" y2="${y(50)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt(18, m.t + (H - m.t - m.b) / 2, 'p95 latency (ms)', { rot: -90, anchor: 'middle' });
  svg('fig3-s6.svg', W, H, b);
}

// ---- Fig. 4: S4 ----
{
  const W = 560, H = 320, m = { l: 62, r: 12, t: 34, b: 52 }, lo = 1, hi = 10000, T0 = 5, T1 = 75;
  const x = t => m.l + (W - m.l - m.r) * (t - T0) / (T1 - T0);
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = `<rect x="${x(15)}" y="${m.t}" width="${x(45) - x(15)}" height="${H - m.t - m.b}" fill="#f3f2ee"/>` + txt(x(30), y(5000), 'burst', { anchor: 'middle', size: 14 });
  b += legend(m.l, 20, CFGS.map(c => [c, c]), 70);
  b += yTicks(m, W, y, [1, 10, 100, 1000, 10000]);
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(100)}" y2="${y(100)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const c of CFGS) {
    const sers = A.S4[c].series; const pts = [];
    for (let t = T0; t < T1; t++) { const v = sers.map(s => (s.find(p => p[0] === t) || [])[1]).filter(Number.isFinite); if (v.length) pts.push([t, v.reduce((p, q) => p + q, 0) / v.length]); }
    b += `<polyline fill="none" stroke="${COL[c]}" stroke-width="2.5" points="${pts.map(([t, v]) => `${x(t + 0.5).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
  }
  for (let t = 10; t <= 70; t += 10) b += txt(x(t), H - m.b + 20, t, { anchor: 'middle', size: 14 });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Time (s)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'CIN p95 per second (ms)', { rot: -90, anchor: 'middle' });
  svg('fig4-s4.svg', W, H, b);
}

// ---- Fig. 5: hiệu chỉnh ----
{
  const rows = C.rows.filter(r => (r.stat === 'p50' || r.stat === 'p95') && r.measured > 0 && r.predicted > 0);
  const W = 440, H = 400, m = { l: 62, r: 26, t: 56, b: 52 }, lo = 1;
  const hi = 10 ** Math.ceil(Math.log10(Math.max(...rows.flatMap(r => [r.measured, r.predicted]))));
  const x = v => m.l + (W - m.l - m.r) * Math.log10(Math.max(v, lo)) / Math.log10(hi);
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = legend(m.l, 20, [['B3', 'B3'], ['P', 'P']]);
  b += `<circle cx="${m.l + 7}" cy="${40}" r="5" fill="${INK2}"/>` + txt(m.l + 18, 45, 'in sample (1x, 2x)', { size: 14, fill: INK }) +
    `<circle cx="${m.l + 172}" cy="${40}" r="5" fill="#ffffff" stroke="${INK2}" stroke-width="2"/>` + txt(m.l + 183, 45, 'out of sample', { size: 14, fill: INK });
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
  svg('fig5-calib.svg', W, H, b);
}

// ---- Fig. 6: ngoại suy theo số tenant ----
{
  const E = C.extrapolation; const Ts = [...new Set(E.map(e => e.T))].sort((a, b) => a - b);
  const W = 560, H = R12 ? 344 : 320, m = { l: 62, r: 26, t: R12 ? 58 : 34, b: 52 }, lo = 1, hi = 100000;
  const x = t => m.l + (W - m.l - m.r) * Math.log2(t / 4) / Math.log2(Ts[Ts.length - 1] / 4);
  const y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = legend(m.l, 20, [['B3', 'B3 (model)'], ['P', 'P (model)']], 130);
  b += `<rect x="${m.l + 270}" y="8" width="14" height="14" fill="#ffffff" stroke="${INK2}" stroke-width="2"/>` + txt(m.l + 290, 20, 'measured', { size: 15, fill: INK });
  if (R12) b += `<circle cx="${m.l + 7}" cy="${38}" r="6" fill="${INK2}"/>` + txt(m.l + 20, 44, 'measured, controlled', { size: 15, fill: INK })
    + `<circle cx="${m.l + 270 + 7}" cy="${38}" r="6" fill="${COL.Q}"/>` + txt(m.l + 290, 44, 'Q, controlled', { size: 15, fill: INK });
  b += yTicks(m, W, y, [1, 10, 100, 1000, 10000, 100000]);
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(50)}" y2="${y(50)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const c of ['B3', 'P']) {
    const pts = Ts.map(t => [t, (E.find(e => e.T === t && e.cfg === c) || {}).NOTIFY]).filter(p => p[1]).map(([t, v]) => [t, v.p95]);
    const s1 = ((A.S1[c] || {})['all|NOTIFY'] || {}).p95; if (s1) pts.unshift([4, s1.mean]);
    b += `<polyline fill="none" stroke="${COL[c]}" stroke-width="2.5" points="${pts.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
    for (const [t, cell] of [[4, c], [8, `${c}-T8`], [16, `${c}-T16`]]) {
      const s = ((A.S1[cell] || {})['all|NOTIFY'] || {}).p95; if (s) b += `<rect x="${x(t) - 6}" y="${y(s.mean) - 6}" width="12" height="12" fill="#ffffff" stroke="${COL[c]}" stroke-width="2"/>`;
    }
  }
  if (R12) {
    const dx = { B3: -6, P: 6, Q: 18 };
    for (const [c, ts] of [['B3', [4, 16, 32, 64]], ['P', [4, 16, 32, 64]], ['Q', [64]]]) for (const t of ts) {
      const o = R12[`${c}-T${t}`]; if (o) b += `<circle cx="${(x(t) + dx[c]).toFixed(1)}" cy="${y(o['NOTIFY p95'][0]).toFixed(1)}" r="5.5" fill="${COL[c]}" stroke="#ffffff" stroke-width="1"/>`;
    }
  }
  for (const t of [4, ...Ts]) b += txt(x(t), H - m.b + 20, t, { anchor: 'middle', size: 14 });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Tenants at nominal load (log scale)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'NOTIFY p95 (ms)', { rot: -90, anchor: 'middle' });
  svg('fig6-extra.svg', W, H, b);
}
console.log('fig3, fig4, fig5, fig6 (fig-v6)');
