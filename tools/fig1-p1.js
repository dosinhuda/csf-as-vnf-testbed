// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình 1 của bài báo 1: luồng gợi ý từ tầng dịch vụ oneM2M tới bộ điều khiển co giãn trước của CSE tách CSF.
// Cùng phong cách với fig1-v4.js (nền phẳng sáng, viền rõ, chữ đen từ 28 px trên khổ 1900 px, không đường nào cắt chữ).
// Dùng: node fig1-p1.js <out.svg>
'use strict';
const fs = require('fs');
const W = 1900, H = 950, F = 'Helvetica, Arial, sans-serif';
const C = { panel: '#EEF1F5', line: '#8E99A8', bar: '#F6E3A1', barLine: '#B8973A', hint: '#2E7D32', tel: '#8B3A12', act: '#1F5FBF', data: '#4E9A2E', legend: '#9B3FB5', cnf: '#FFFFFF' };
let b = '';
const t = (x, y, s, o = {}) => { b += `<text x="${x}" y="${y}" font-family="${F}" font-size="${o.size || 30}" fill="#000" text-anchor="${o.anchor || 'middle'}">${s}</text>`; };
const box = (x, y, w, h, fill, stroke, o = {}) => { b += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx == null ? 10 : o.rx}" fill="${fill}" stroke="${stroke}" stroke-width="${o.sw || 2.5}"/>`; };
// Mũi tên vẽ bằng tam giác (không dùng marker, để trình chuyển SVG sang PNG nào cũng vẽ đúng).
const arrow = (pts, col, o = {}) => {
  b += `<polyline fill="none" points="${pts.map(p => p.join(',')).join(' ')}" stroke="${col}" stroke-width="${o.w || 3.5}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`;
  const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1]; const a = Math.atan2(y2 - y1, x2 - x1), L = 16, Wd = 8;
  const p = [[x2, y2], [x2 - L * Math.cos(a) + Wd * Math.sin(a), y2 - L * Math.sin(a) - Wd * Math.cos(a)], [x2 - L * Math.cos(a) - Wd * Math.sin(a), y2 - L * Math.sin(a) + Wd * Math.cos(a)]];
  b += `<polygon points="${p.map(q => q.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="${col}"/>`;
};
const mk = c => `<marker id="a${c.slice(1)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;

// Tenant và AE với gợi ý
box(20, 20, 520, 420, C.panel, C.line);
t(280, 66, 'Tenants and devices');
[['AE t0', 110], ['AE t1', 225], ['AE tN', 340]].forEach(([n, y]) => { box(50, y - 20, 460, 90, '#FFFFFF', C.line, { rx: 8 }); t(80, y + 18, n, { anchor: 'start' }); t(80, y + 54, 'ape: schedule (sce), dsi', { anchor: 'start', size: 26 }); });
// CSE tách CSF
box(640, 20, 640, 420, C.panel, C.line);
t(960, 66, 'Split CSE (CNFs)');
[['REGSEC', 700, 100], ['SUBNOT', 960, 100], ['DMR', 1220, 100], ['DMG', 830, 220], ['MISC', 1090, 220]].forEach(([n, x, y]) => { box(x - 105, y, 210, 76, C.cnf, C.line, { rx: 8 }); t(x, y + 49, n, { size: 28 }); });
box(640, 380, 640, 60, C.bar, C.barLine, { rx: 6 }); t(960, 420, 'CPU limit per CNF, resized in place', { size: 28 });
arrow([[510, 155], [592, 155]], C.data); t(552, 140, 'Mca', { size: 26 });
// 5G core
box(1380, 20, 500, 420, C.panel, C.line);
t(1630, 66, 'SD-Core 5G network');
box(1420, 100, 420, 76, '#FFFFFF', C.line, { rx: 8 }); t(1630, 149, 'gNB, UPF per tenant', { size: 28 });
box(1420, 220, 420, 76, '#FFFFFF', C.line, { rx: 8 }); t(1630, 269, 'Edge server, RAPL', { size: 28 });
arrow([[1420, 138], [1290, 138]], C.data); t(1355, 124, 'N6', { size: 26 });
// Bộ điều khiển
box(20, 540, 1860, 230, C.panel, C.line);
t(950, 582, 'Predictive controller (every 0.5 s)');
const stage = [['Hint extractor', 'discovery, retrieve ape', 250], ['Forecaster', 'Holt + hint rate', 730], ['Demand model', 'rate x CPU per op', 1170], ['Actuator', 'resize ahead by lead', 1630]];
stage.forEach(([n, s, x]) => { box(x - 200, 620, 400, 120, '#FFFFFF', C.line, { rx: 8 }); t(x, 670, n, { size: 30 }); t(x, 715, s, { size: 26 }); });
for (let k = 0; k < 3; k++) arrow([[stage[k][2] + 200, 680], [stage[k + 1][2] - 205, 680]], C.act);
// luồng gợi ý, đo đạc, tác động
arrow([[250, 440], [250, 614]], C.hint, { dash: '10 6' }); t(266, 505, 'ape via Mca', { anchor: 'start', size: 26 });
arrow([[860, 440], [860, 500], [730, 500], [730, 614]], C.tel); t(875, 490, '/metrics: rates, p95, evq', { anchor: 'start', size: 26 });
arrow([[1630, 620], [1630, 500], [1180, 500], [1180, 446]], C.act); t(1300, 488, 'Kubernetes resize', { anchor: 'start', size: 26 });
// Chú giải
box(20, 800, 1860, 120, '#FFFFFF', C.legend, { sw: 3, rx: 8 });
const leg = [['Service-layer hints', C.hint, '10 6'], ['Telemetry', C.tel, ''], ['Control and actuation', C.act, ''], ['Data path', C.data, '']];
leg.forEach(([s, col, d], i) => { const x = 70 + i * 460; b += `<line x1="${x}" y1="860" x2="${x + 70}" y2="860" stroke="${col}" stroke-width="4"${d ? ` stroke-dasharray="${d}"` : ''}/>`; t(x + 90, 870, s, { anchor: 'start', size: 28 }); });
const defs = `<defs>${[C.hint, C.tel, C.act, C.data].map(mk).join('')}</defs>`;
fs.writeFileSync(process.argv[2] || 'fig1-p1.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#FFFFFF"/>${defs}${b}</svg>`);
console.log('ok');
