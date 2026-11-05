// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình bổ sung của bài báo 1 (bản 2.0), cùng kiểu chữ và màu với charts-p1.js.
//   fig6-upf-map: công suất package (trái) và p95 thời gian GET HTTP qua UPF (phải) theo hạn mức CPU của bessd
//   fig7-cluster: năng lượng package mỗi ngày và thời gian thiếu dung lượng của cụm mô phỏng theo chính sách và mức dự phòng
// Dùng: node charts-p1x.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results'); const OUT = path.join(R, 'fig-p1'); fs.mkdirSync(OUT, { recursive: true });
const COL = { B1: '#eb6834', B3: '#7d4fc4', P: '#eda100', PD: '#2a78d6', PK: '#1baf7a', U: '#2a78d6' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif', FS = 16;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || FS}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, b) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${b}</svg>`);
const dot = (x, y, c, sh) => sh === 'sq' ? `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" fill="${c}" stroke="#fff" stroke-width="2"/>` : `<circle cx="${x}" cy="${y}" r="6.5" fill="${c}" stroke="#fff" stroke-width="2"/>`;

// ---- Hình 6: bản đồ UPF, hai ô cùng trục hoành (lõi), không dùng hai trục tung ----
{
  const rows = fs.readFileSync(path.join(R, 'testbed-p1x', 'upf-map.csv'), 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).filter(p => p.length > 8)
    .map(p => ({ lim: +p[0], W: +p[2], http: +p[7] }));
  const W = 900, H = 330, pw = 390, m = { l: 66, t: 40, b: 56 };
  const xs = [0.1, 0.2, 0.3, 0.5, 1, 2, 4], x0 = (i, off) => off + m.l + (pw - m.l - 10) * i / (xs.length - 1);
  let b = '';
  const panel = (off, key, top, ticks, label, title) => {
    const y = v => m.t + (H - m.t - m.b) * (1 - v / top);
    let s = txt(off + m.l, 24, title, { fill: INK });
    for (const v of ticks) s += `<line x1="${off + m.l}" x2="${off + pw - 10}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(off + m.l - 8, y(v) + 5, v, { anchor: 'end' });
    s += `<line x1="${off + m.l}" x2="${off + pw - 10}" y1="${y(0)}" y2="${y(0)}" stroke="${INK2}"/>`;
    const pts = rows.map(r => [x0(xs.indexOf(r.lim), off), y(r[key])]).filter(p => Number.isFinite(p[0])).sort((a, c) => a[0] - c[0]);
    s += `<polyline fill="none" stroke="${COL.U}" stroke-width="2.5" points="${pts.map(p => p.join(',')).join(' ')}"/>` + pts.map(p => dot(p[0], p[1], COL.U)).join('');
    xs.forEach((v, i) => { s += txt(x0(i, off), H - m.b + 22, v, { anchor: 'middle' }); });
    s += txt(off + (m.l + pw) / 2, H - 12, 'bessd CPU limit (cores)', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, label, { rot: -90, anchor: 'middle' });
    return s;
  };
  b += panel(0, 'W', 40, [0, 10, 20, 30, 40], 'Package power (W)', '(a) Power');
  b += panel(470, 'http', 100, [0, 25, 50, 75, 100], 'HTTP GET p95 (ms)', '(b) Latency through the UPF');
  svg('fig6-upf-map.svg', W, H, b);
}
console.log('ok');

// ---- Hình 7: cụm mô phỏng, WAKE 120 s; mỗi đường là một chính sách qua các mức dự phòng 0, 0.2, 0.5, 1 ----
{
  const RC = path.join(R, 'cluster'), WK = 120, SP = [0, 0.2, 0.5, 1];
  const mean = (rows, f) => rows.reduce((s, r) => s + r[f], 0) / rows.length;
  const load = sp => JSON.parse(fs.readFileSync(path.join(RC, `cluster-load10-pidle18.1-fdecl1-spare${sp}.json`), 'utf8')).rows;
  const b1 = JSON.parse(fs.readFileSync(path.join(RC, 'cluster-load10-pidle18.1-fdecl1-spare0.2.json'), 'utf8')).rows.filter(r => r.policy === 'B1');
  const W = 620, H = 380, m = { l: 70, r: 20, t: 46, b: 58 }, xmin = 20, xmax = 46, ymax = 80;
  const x = v => m.l + (W - m.l - m.r) * (v - xmin) / (xmax - xmin), y = v => m.t + (H - m.t - m.b) * (1 - v / ymax);
  let b = '';
  const pols = ['B3', 'P', 'PD', 'PK'], SH = { B3: 'sq', P: 'c', PD: 'c', PK: 'sq' }, DS = { PD: '6 4', PK: '6 4' };
  pols.forEach((p, i) => { const lx = m.l + i * 92; b += (DS[p] ? `<line x1="${lx}" x2="${lx + 18}" y1="${22 - 6}" y2="${22 - 6}" stroke="${COL[p]}" stroke-width="3" stroke-dasharray="${DS[p]}"/>` : `<line x1="${lx}" x2="${lx + 18}" y1="16" y2="16" stroke="${COL[p]}" stroke-width="3"/>`) + txt(lx + 24, 22, p, { fill: INK }); });
  b += dot(m.l + 4 * 92 + 8, 16, COL.B1, 'sq') + txt(m.l + 4 * 92 + 22, 22, 'B1', { fill: INK });
  for (const v of [0, 20, 40, 60, 80]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v, { anchor: 'end' });
  for (const v of [20, 25, 30, 35, 40, 45]) b += txt(x(v), H - m.b + 22, v, { anchor: 'middle' });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${INK2}"/>`;
  for (const p of pols) {
    const pts = SP.map(sp => { const rs = load(sp).filter(r => r.policy === p && r.wake === WK); return [x(mean(rs, 'kwh')), y(mean(rs, 'short_min'))]; });
    b += `<polyline fill="none" stroke="${COL[p]}" stroke-width="2.5"${DS[p] ? ` stroke-dasharray="${DS[p]}"` : ''} points="${pts.map(q => q.map(v => v.toFixed(1)).join(',')).join(' ')}"/>` + pts.map(q => dot(q[0], q[1], COL[p], SH[p])).join('');
  }
  b += dot(x(mean(b1, 'kwh')), y(0), COL.B1, 'sq');
  b += txt((m.l + W - m.r) / 2, H - 12, 'Package energy of the cluster per day (kWh)', { anchor: 'middle' }) + txt(20, m.t + (H - m.t - m.b) / 2, 'Time short of capacity (min/day)', { rot: -90, anchor: 'middle' });
  svg('fig7-cluster.svg', W, H, b);
}
