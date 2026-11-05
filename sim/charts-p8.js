// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình đánh giá của bài báo 8 (IEEE TCE) từ results/testbed-p8/aggregate-p8.json. Cùng kiểu chữ với charts-p5.js.
//   fig2-m1: (a) thời gian đăng ký mọi thiết bị theo số thiết bị, (b) CPU của MN-CSE mỗi thuộc tính cập nhật, ba cách ánh xạ
//   fig3-m2: độ trễ cảm biến tới cơ cấu chấp hành theo trễ một chiều của đường lên, quy tắc ở nhà và trên đám mây, (a) p50, (b) p95
// Màu Okabe-Ito, có chú giải chữ. Dùng: node charts-p8.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results'); const OUT = path.join(R, 'fig-p8'); fs.mkdirSync(OUT, { recursive: true });
const A = JSON.parse(fs.readFileSync(path.join(R, 'testbed-p8', 'aggregate-p8.json'), 'utf8')).agg;
const COL = { attr: '#0072B2', cluster: '#E69F00', sdt: '#009E73', local: '#009E73', cloud: '#D55E00' };
const DASH = { cluster: '6 4', cloud: '6 4' };
const NAME = { attr: 'Per attribute', cluster: 'Per cluster', sdt: 'SDT modules', local: 'Home rules', cloud: 'Cloud rules' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif', FS = 16;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || FS}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, b) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${b}</svg>`);
const legend = (x, y, ks, step) => ks.map((c, i) => `<line x1="${x + i * step}" x2="${x + i * step + 24}" y1="${y - 6}" y2="${y - 6}" stroke="${COL[c]}" stroke-width="3"${DASH[c] ? ` stroke-dasharray="${DASH[c]}"` : ''}/>`
  + txt(x + i * step + 30, y, NAME[c], { fill: INK })).join('');
const get = (k, f) => (A[k] && A[k][f]) || { mean: NaN, ci: 0 };
const errb = (x, y1, y2) => Math.abs(y2 - y1) < 1 ? '' : `<line x1="${x}" x2="${x}" y1="${y1}" y2="${y2}" stroke="${INK}" stroke-width="1.5"/><line x1="${x - 4}" x2="${x + 4}" y1="${y1}" y2="${y1}" stroke="${INK}" stroke-width="1.5"/><line x1="${x - 4}" x2="${x + 4}" y1="${y2}" y2="${y2}" stroke="${INK}" stroke-width="1.5"/>`;
const line = (pts, col, dash) => { const p = pts.filter(q => Number.isFinite(q[1]));
  return `<polyline fill="none" stroke="${col}" stroke-width="2.5"${dash ? ` stroke-dasharray="${dash}"` : ''} points="${p.map(q => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ')}"/>`
    + p.map(q => (q[2] != null ? errb(q[0], q[2], q[3]) : '') + `<circle cx="${q[0]}" cy="${q[1]}" r="5" fill="${col}" stroke="#fff" stroke-width="2"/>`).join(''); };
const axes = (off, m, pw, y, ticks) => ticks.map(v => `<line x1="${off + m.l}" x2="${off + pw - 12}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(off + m.l - 8, y(v) + 5, v, { anchor: 'end' })).join('');

// ---- Hình 2: M1 ----
{
  const W = 1000, H = 360, pw = 500, m = { l: 70, t: 70, b: 56 }, N = [10, 50, 100, 200, 400], maps = ['attr', 'cluster', 'sdt'];
  const X = (off, n) => off + m.l + 10 + (pw - m.l - 40) * n / 400;
  const panel = (off, title, field, scale, top, ticks, ylab) => {
    const y = v => m.t + (H - m.t - m.b) * (1 - Math.min(v, top) / top);
    let s = txt(off + m.l, 24, title, { fill: INK }) + axes(off, m, pw, y, ticks);
    for (const mp of maps) s += line(N.map(n => { const g = get(`m1/${mp}-n${n}`, field); return [X(off, n), y(g.mean * scale), g.ci > 0 ? y((g.mean + g.ci) * scale) : null, y(Math.max(0, g.mean - g.ci) * scale)]; }), COL[mp], DASH[mp]);
    N.forEach(n => { if (n !== 10) s += txt(X(off, n), H - m.b + 22, n, { anchor: 'middle' }); });
    s += txt(X(off, 0), H - m.b + 22, '0', { anchor: 'middle' });
    return s + txt(off + (m.l + pw) / 2, H - 12, 'Matter devices', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, ylab, { rot: -90, anchor: 'middle' });
  };
  let b = legend(W / 2 - 250, 52, maps, 180);
  b += panel(0, '(a) Time to subscribe to all devices', 'subscribe_ms', 1 / 1000, 120, [0, 20, 40, 60, 80, 100, 120], 'Time (s)');
  b += panel(500, '(b) MN-CSE processor time per update', 'cse_cpu_ms_per_attr', 1, 2.5, [0, 0.5, 1, 1.5, 2, 2.5], 'Processor time (ms)');
  svg('fig2-m1.svg', W, H, b);
}
// ---- Hình 3: M2 ----
{
  const W = 1000, H = 360, pw = 500, m = { l: 70, t: 70, b: 56 }, D = [5, 25, 50, 100], modes = ['local', 'cloud'];
  const X = (off, d) => off + m.l + 10 + (pw - m.l - 40) * d / 100;
  const panel = (off, title, field, top, ticks) => {
    const y = v => m.t + (H - m.t - m.b) * (1 - Math.min(v, top) / top);
    let s = txt(off + m.l, 24, title, { fill: INK }) + axes(off, m, pw, y, ticks);
    for (const md of modes) s += line(D.map(d => { const g = get(`m2/${md}-d${d}`, field); return [X(off, d), y(g.mean), g.ci > 0 ? y(g.mean + g.ci) : null, y(Math.max(0, g.mean - g.ci))]; }), COL[md], DASH[md]);
    D.forEach(d => { s += txt(X(off, d), H - m.b + 22, d, { anchor: 'middle' }); });
    return s + txt(off + (m.l + pw) / 2, H - 12, 'One-way uplink delay (ms)', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, 'Latency (ms)', { rot: -90, anchor: 'middle' });
  };
  let b = legend(W / 2 - 130, 52, modes, 150);
  b += panel(0, '(a) Sensor to actuator, median', 'lat_p50_ms', 250, [0, 50, 100, 150, 200, 250]);
  b += panel(500, '(b) Sensor to actuator, 95th percentile', 'lat_p95_ms', 500, [0, 100, 200, 300, 400, 500]);
  svg('fig3-m2.svg', W, H, b);
}
console.log('fig-p8: fig2-m1.svg, fig3-m2.svg');
