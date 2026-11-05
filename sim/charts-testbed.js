// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình kết quả testbed thật (Fig. 7) từ results/testbed/aggregate.json. Dùng: node sim/charts-testbed.js
// Cột: p50 của các tenant khác trong S2, B0 so với P, thang log, thanh sai số là nửa khoảng tin cậy 95%.
'use strict';
const fs = require('fs');
const path = require('path');
const A = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'results', 'testbed', 'aggregate.json'), 'utf8'));
const OUT = path.join(__dirname, '..', 'results', 'fig');
const COL = { B0: '#2a78d6', P: '#eda100' };
const INK = '#1f1f1e', INK2 = '#5f5e5a', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif';
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || 12}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${s}</text>`;
const fmt = v => v >= 100 ? v.toFixed(0) : v.toFixed(1);

const W = 460, H = 300, m = { l: 54, r: 10, t: 30, b: 40 }, lo = 10, hi = 10000;
const y = v => m.t + (H - m.t - m.b) * (1 - (Math.log10(Math.max(v, lo)) - 1) / (Math.log10(hi) - 1));
const ops = [['REG', 'REG'], ['CIN', 'CIN'], ['RET', 'RET'], ['NOTIFY', 'NOTIFY']];
let b = '';
['B0', 'P'].forEach((c, i) => { b += `<rect x="${m.l + i * 64}" y="8" width="12" height="12" rx="2" fill="${COL[c]}"/>` + txt(m.l + 18 + i * 64, 18, c, { fill: INK }); });
for (const v of [10, 100, 1000, 10000]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 6, y(v) + 4, v, { anchor: 'end' });
const gw = (W - m.l - m.r) / ops.length, bw = 30;
ops.forEach(([op, label], gi) => {
  const x0 = m.l + gi * gw + (gw - 2 * bw - 4) / 2;
  ['B0', 'P'].forEach((c, ci) => {
    const s = A[`${c}-S2`][`others|${op}`].p50; const x = x0 + ci * (bw + 4), yy = y(s.mean), base = y(lo);
    b += `<path d="M${x},${base} V${yy + 4} Q${x},${yy} ${x + 4},${yy} H${x + bw - 4} Q${x + bw},${yy} ${x + bw},${yy + 4} V${base} Z" fill="${COL[c]}"/>`;
    const e1 = y(s.mean + s.ci), e0 = y(Math.max(lo, s.mean - s.ci)), cx = x + bw / 2;
    b += `<line x1="${cx}" x2="${cx}" y1="${e1}" y2="${e0}" stroke="${INK}" stroke-width="1.2"/><line x1="${cx - 5}" x2="${cx + 5}" y1="${e1}" y2="${e1}" stroke="${INK}" stroke-width="1.2"/>`;
    b += txt(cx, e1 - 4, fmt(s.mean), { anchor: 'middle', size: 10, fill: INK });
  });
  b += txt(m.l + gi * gw + gw / 2, H - m.b + 16, label, { anchor: 'middle', fill: INK });
});
b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
b += txt(14, m.t + (H - m.t - m.b) / 2, 'p50 latency (ms)', { rot: -90, anchor: 'middle' });
fs.writeFileSync(path.join(OUT, 'fig7-testbed-s2.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${b}</svg>`);
console.log('fig7-testbed-s2.svg');
