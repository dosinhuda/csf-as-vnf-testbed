// SPDX-License-Identifier: AGPL-3.0-or-later
// Vẽ Fig. 1 bản 4.0 (kiến trúc CSF-as-VNF, CSE tách thành năm CNF và giao diện CSF). Giữ các ký hiệu của bản trước
// (máy chủ xám, switch fabric xanh có sao đỏ, UPF, gNB, màu đường: nâu API, xanh lá đứt P4Runtime/tc, tím PFCP,
// xanh lá liền đường dữ liệu, khung chú giải viền tím). Thay đổi cho rõ khi in hai cột: nền phẳng sáng, viền rõ,
// không chuyển sắc, không bóng đổ, không họa tiết nền; chữ đen từ 28 px trở lên trên khổ 1900 px (khoảng 8 pt khi in
// rộng 7.16 in); không đường nào cắt qua chữ.
// Dùng: node fig1-v4.js <out.svg>
'use strict';
const fs = require('fs');
const W = 1900, H = 1000;
const F = 'Helvetica, Arial, sans-serif';
const C = {
  panel: '#EEF1F5', panelLine: '#8E99A8', bar: '#F6E3A1', barLine: '#B8973A', dc: '#FBF5D6', dcLine: '#C9B65C',
  ell: '#E4EC9A', ellLine: '#9DAE2A', http: '#8B3A12', of: '#6FA22C', data: '#4E9A2E', pfcp: '#8E44AD', csf: '#1F5FBF', legend: '#9B3FB5',
};
let b = '';
const t = (x, y, s, o = {}) => { b += `<text x="${x}" y="${y}" font-family="${F}" font-size="${o.size || 30}" fill="#000" text-anchor="${o.anchor || 'middle'}"${o.weight ? ` font-weight="${o.weight}"` : ''}>${s}</text>`; };
const box = (x, y, w, h, fill, stroke, o = {}) => { b += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx ?? 10}" fill="${fill}" stroke="${stroke}" stroke-width="${o.sw || 2.5}"/>`; };
const ell = (cx, cy, rx, ry, fill, stroke) => { b += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`; };
const line = (x1, y1, x2, y2, col, o = {}) => { b += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${o.w || 3}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.arrow ? ` marker-end="url(#${o.arrow})"` : ''}${o.arrowStart ? ` marker-start="url(#${o.arrowStart})"` : ''}/>`; };
const poly = (pts, col, o = {}) => { b += `<polyline fill="none" points="${pts.map(p => p.join(',')).join(' ')}" stroke="${col}" stroke-width="${o.w || 3.5}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}/>`; };

function server(cx, cy, s = 1) {
  const w = 44 * s, h = 54 * s, d = 12 * s, x = cx - w / 2, y = cy - h / 2;
  b += `<polygon points="${x},${y} ${x + d},${y - d} ${x + w + d},${y - d} ${x + w},${y}" fill="#F4F4F4" stroke="#6E6E6E"/>`;
  b += `<polygon points="${x + w},${y} ${x + w + d},${y - d} ${x + w + d},${y + h - d} ${x + w},${y + h}" fill="#A6A6A6" stroke="#6E6E6E"/>`;
  b += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#DCDCDC" stroke="#6E6E6E"/>`;
  for (let k = 0; k < 4; k++) b += `<line x1="${x + 6 * s}" y1="${y + (10 + k * 7) * s}" x2="${x + w - 6 * s}" y2="${y + (10 + k * 7) * s}" stroke="#6E6E6E" stroke-width="1.2"/>`;
  b += `<circle cx="${x + w - 9 * s}" cy="${y + h - 9 * s}" r="${2.6 * s}" fill="#4CAF3A"/><circle cx="${x + w - 17 * s}" cy="${y + h - 9 * s}" r="${2.6 * s}" fill="#D9382A"/>`;
}
function cube(cx, cy, w, h) {
  const d = 9, x = cx - w / 2, y = cy - h / 2;
  b += `<polygon points="${x},${y} ${x + d},${y - d} ${x + w + d},${y - d} ${x + w},${y}" fill="#A9C4EE" stroke="#2C4E86"/>`;
  b += `<polygon points="${x + w},${y} ${x + w + d},${y - d} ${x + w + d},${y + h - d} ${x + w},${y + h}" fill="#3A63A5" stroke="#2C4E86"/>`;
  b += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#5F8BD0" stroke="#2C4E86"/>`;
}
function sw(cx, cy) {
  cube(cx, cy, 58, 30);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; b += `<line x1="${cx}" y1="${cy}" x2="${(cx + 20 * Math.cos(a)).toFixed(1)}" y2="${(cy + 11 * Math.sin(a)).toFixed(1)}" stroke="#14254A" stroke-width="1.6"/>`; }
  b += `<ellipse cx="${cx}" cy="${cy}" rx="7" ry="5" fill="#D92B2B" stroke="#7A1010"/>`;
}
function upf(cx, cy) { cube(cx, cy, 62, 36); b += `<path d="M${cx - 16},${cy + 7} h12 v-13 h10 M${cx + 2},${cy - 10} l4,4 l-4,4" fill="none" stroke="#fff" stroke-width="2.6"/>`; }
function gnb(cx, cy) {
  const w = 62, h = 28;
  b += `<path d="M${cx - w / 2},${cy - h / 2} v${h} a${w / 2},7 0 0 0 ${w},0 v${-h}" fill="#5F8BD0" stroke="#2C4E86" stroke-width="1.5"/>`;
  b += `<ellipse cx="${cx}" cy="${cy - h / 2}" rx="${w / 2}" ry="7" fill="#A9C4EE" stroke="#2C4E86" stroke-width="1.5"/>`;
  b += `<path d="M${cx - 14},${cy + 2} h20 m-7,-7 l7,7 l-7,7" fill="none" stroke="#fff" stroke-width="2.6"/>`;
}
const sensor = (x, y) => { b += `<rect x="${x - 14}" y="${y - 8}" width="28" height="16" rx="2" fill="#F2F2F2" stroke="#666"/><line x1="${x}" y1="${y - 8}" x2="${x}" y2="${y - 20}" stroke="#666" stroke-width="2"/>`; };
const phone = (x, y) => { b += `<rect x="${x - 10}" y="${y - 16}" width="20" height="32" rx="3" fill="#4F6382" stroke="#2F3E55"/><rect x="${x - 6}" y="${y - 11}" width="12" height="16" fill="#D7E6F7"/>`; };

// ---- CSE tách CSF (trên, trái) ----
box(20, 20, 940, 280, C.panel, C.panelLine);
const cnfs = [['REGSEC', 'class 0', 115], ['SUBNOT', 'class 0', 300], ['DMR', 'class 2', 485], ['DMG', 'class 3', 670], ['MISC', 'class 1', 855]];
cnfs.forEach(([n, k, cx]) => { server(cx, 70, 0.95); t(cx, 140, n); t(cx, 172, k, { size: 28 }); line(cx, 182, cx, 204, C.csf, { w: 3 }); });
line(70, 206, 910, 206, C.csf, { w: 4, dash: '12 7' });
t(490, 240, 'CSF interface: access, event, query, get', { size: 28 });
box(20, 256, 940, 44, C.bar, C.barLine, { rx: 6 });
t(490, 288, 'Split CSE on Kubernetes (one CNF per CSF group)');

// ---- Bộ điều khiển (trên, phải) ----
box(1100, 20, 780, 200, C.panel, C.panelLine);
[['Tenant SLAs', 1230], ['QoS profiles', 1490], ['Telemetry', 1750]].forEach(([s, cx]) => { server(cx, 72, 0.95); t(cx, 144, s); });
box(1100, 166, 780, 54, C.bar, C.barLine, { rx: 6 });
t(1490, 203, 'CSF-QoS controller');
line(1100, 196, 966, 196, C.http, { arrow: 'ah' });
t(1030, 182, 'K8s API', { size: 28 });

// ---- Vùng điều khiển mạng ----
box(980, 258, 900, 90, C.panel, C.panelLine);
server(1050, 306, 0.85); t(1092, 316, 'ONOS / tc (fabric)', { anchor: 'start' });
server(1520, 306, 0.85); t(1562, 316, 'SD-Core SMF', { anchor: 'start' });
line(1170, 220, 1080, 262, C.http, { arrow: 'ah' });
line(1640, 220, 1548, 262, C.http, { arrow: 'ah' });

// ---- Edge cloud và 5G core ----
box(20, 380, 880, 210, C.dc, C.dcLine);
ell(410, 470, 330, 72, C.ell, C.ellLine);
t(410, 482, 'SDN FABRIC', { size: 34 });
const fsw = [[150, 470], [670, 470], [280, 422], [540, 422], [410, 524]];
fsw.forEach(([x, y]) => sw(x, y));
t(885, 572, 'EDGE CLOUD', { size: 28, anchor: 'end' });
box(1000, 380, 880, 210, C.dc, C.dcLine);
ell(1440, 470, 300, 72, C.ell, C.ellLine);
t(1440, 482, 'USER PLANE', { size: 34 });
upf(1210, 462); upf(1670, 462);
t(1166, 530, 'UPF', { size: 28, anchor: 'end' }); t(1714, 530, 'UPF', { size: 28, anchor: 'start' });
t(1865, 572, '5G CORE', { size: 28, anchor: 'end' });
line(700, 470, 1176, 470, C.data, { w: 4 });
t(950, 456, 'N6', { size: 28 });

// ---- Đường điều khiển và dữ liệu giữa các tầng ----
line(1040, 340, 560, 412, C.of, { dash: '9 6', w: 3 });
line(1050, 342, 688, 458, C.of, { dash: '9 6', w: 3 });
line(1510, 344, 1222, 440, C.pfcp, { w: 3 });
line(1530, 344, 1660, 440, C.pfcp, { w: 3 });
poly([[485, 300], [485, 340], [540, 340], [540, 408]], C.data, { w: 4 });

// ---- gNB và tenant ----
poly([[1210, 482], [1210, 612], [300, 612], [300, 640]], C.data, { w: 4 });
poly([[800, 612], [800, 640]], C.data, { w: 4 });
poly([[1670, 482], [1670, 600], [1240, 600], [1240, 640]], C.data, { w: 4 });
gnb(300, 662); gnb(800, 662); gnb(1240, 662);
t(355, 700, 'gNB', { size: 28, anchor: 'start' }); t(855, 700, 'gNB', { size: 28, anchor: 'start' }); t(1295, 700, 'gNB', { size: 28, anchor: 'start' });
ell(300, 860, 270, 112, '#E7EBF0', '#9AA5B3');
ell(800, 860, 210, 112, '#EEF4C2', '#A9B84A');
ell(1240, 860, 200, 112, '#F3E6D2', '#B79C72');
const devA = [[190, 800], [300, 790], [410, 800]], devB = [[700, 800], [800, 790], [900, 800]], devN = [[1150, 805], [1240, 790], [1330, 805]];
devA.forEach(([x, y], i) => { line(300, 676, x, y - 20, C.data, { w: 3 }); i === 1 ? phone(x, y) : sensor(x, y); });
devB.forEach(([x, y], i) => { line(800, 676, x, y - 20, C.data, { w: 3 }); i === 1 ? phone(x, y) : sensor(x, y); });
devN.forEach(([x, y]) => { line(1240, 676, x, y - 20, C.data, { w: 3 }); sensor(x, y); });
t(300, 885, 'TENANT A'); t(300, 922, 'UEs, sensors', { size: 28 });
t(800, 885, 'TENANT B'); t(800, 922, 'UEs, sensors', { size: 28 });
t(1240, 885, 'TENANT N'); t(1240, 922, 'sensor network', { size: 28 });

// ---- Chú giải ----
box(1480, 618, 400, 372, '#FFFFFF', C.legend, { sw: 3, rx: 8 });
const L = 1515, X = 1580; let y = 654;
sw(L + 10, y); t(X, y + 10, 'Fabric switch', { size: 28, anchor: 'start' }); y += 47;
upf(L + 10, y); t(X, y + 10, 'UPF', { size: 28, anchor: 'start' }); y += 47;
gnb(L + 10, y); t(X, y + 10, 'gNB', { size: 28, anchor: 'start' }); y += 45;
const leg = [['API (REST, K8s)', C.http, {}], ['P4Runtime / tc', C.of, { dash: '9 6' }], ['PFCP', C.pfcp, {}], ['Data path', C.data, { w: 4 }], ['CSF interface', C.csf, { dash: '12 7', w: 4 }]];
leg.forEach(([s, col, o]) => { line(L - 18, y, L + 40, y, col, { w: 3, ...o }); t(X, y + 10, s, { size: 28, anchor: 'start' }); y += 42; });

const defs = `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${C.http}"/></marker></defs>`;
fs.writeFileSync(process.argv[2] || 'fig1-architecture.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#FFFFFF"/>${defs}${b}</svg>`);
console.log('ok');
