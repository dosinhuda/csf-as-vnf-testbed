// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình đánh giá của bài báo 9 từ results/testbed-p9 (aggregate-p9.json và tệp s2/*.sum.jsonl). Cùng kiểu chữ với charts-p8.js.
//   fig2-s1: theo số biến tần, ba cách đọc: (a) thời gian một lượt đọc và cập nhật của IPE (p50), (b) CPU của MN-CSE (% một lõi)
//   fig3-s2: công suất xuất tuyến trong ngày 2025-05-17, khả dụng và ba chế độ, đường giới hạn; lần chạy 1
// Màu Okabe-Ito, có chú giải chữ. Dùng: node charts-p9.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results'), D = path.join(R, 'testbed-p9'), OUT = path.join(R, 'fig-p9'); fs.mkdirSync(OUT, { recursive: true });
const A = JSON.parse(fs.readFileSync(path.join(D, 'aggregate-p9.json'), 'utf8')).agg;
const COL = { model: '#0072B2', span: '#009E73', point: '#E69F00', avail: '#999999', none: '#D55E00', reactive: '#CC79A7', forecast: '#0072B2', limit: '#1f1f1e' };
const DASH = { point: '6 4', avail: '3 4', reactive: '6 4', limit: '10 5' };
const NAME = { model: 'Whole model', span: 'Spans', point: 'Per point', avail: 'Available', none: 'No control', reactive: 'Reactive', forecast: 'Forecast', limit: 'Feeder limit' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif', FS = 16;
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || FS}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${s}</text>`;
const svg = (f, w, h, b) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${b}</svg>`);
const legend = (x, y, ks, step) => ks.map((c, i) => `<line x1="${x + i * step}" x2="${x + i * step + 24}" y1="${y - 6}" y2="${y - 6}" stroke="${COL[c]}" stroke-width="3"${DASH[c] ? ` stroke-dasharray="${DASH[c]}"` : ''}/>` + txt(x + i * step + 30, y, NAME[c], { fill: INK })).join('');
const get = (k, f) => (A[k] && A[k][f]) || { mean: NaN, ci: 0 };
const poly = (pts, col, dash, w = 2.5) => `<polyline fill="none" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} points="${pts.filter(p => Number.isFinite(p[1])).map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>`;
const dots = (pts, col) => pts.filter(p => Number.isFinite(p[1])).map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="${col}" stroke="#fff" stroke-width="2"/>`).join('');
const axes = (off, m, pw, y, ticks, lab = v => v) => ticks.map(v => `<line x1="${off + m.l}" x2="${off + pw - 12}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(off + m.l - 8, y(v) + 5, lab(v), { anchor: 'end' })).join('');

// ---- Hình 2: S1 ---- trục x logarit
{
  const W = 1000, H = 360, pw = 500, m = { l: 70, t: 70, b: 56 }, N = [10, 100, 1000, 2000, 5000], RD = ['model', 'span', 'point'];
  const X = (off, n) => off + m.l + 20 + (pw - m.l - 50) * Math.log10(n / 10) / Math.log10(500);
  const panel = (off, title, field, top, ticks, ylab, scale = 1) => {
    const y = v => m.t + (H - m.t - m.b) * (1 - Math.min(v, top) / top);
    let s = txt(off + m.l, 24, title, { fill: INK }) + axes(off, m, pw, y, ticks);
    for (const rd of RD) { const pts = N.map(n => [X(off, n), y(get(`s1/n${n}-${rd}`, field).mean * scale)]); s += poly(pts, COL[rd], DASH[rd]) + dots(pts, COL[rd]); }
    N.forEach(n => { s += txt(X(off, n), H - m.b + 22, n, { anchor: 'middle' }); });
    return s + txt(off + (m.l + pw) / 2, H - 12, 'Inverters (log scale)', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, ylab, { rot: -90, anchor: 'middle' });
  };
  const top1 = Math.max(10, ...N.flatMap(n => RD.map(rd => get(`s1/n${n}-${rd}`, 'ipe_p50').mean)).filter(Number.isFinite)) * 1.15;
  const top2 = Math.max(10, ...N.flatMap(n => RD.map(rd => get(`s1/n${n}-${rd}`, 'cse_cpu_pct').mean)).filter(Number.isFinite)) * 1.15;
  const tk = top => { const st = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find(s => top / s <= 6); return Array.from({ length: Math.floor(top / st) + 1 }, (_, i) => i * st); };
  let b = legend(W / 2 - 230, 52, RD, 170);
  b += panel(0, '(a) Read and update per inverter, median', 'ipe_p50', top1, tk(top1), 'Time (ms)');
  b += panel(500, '(b) MN-CSE processor load', 'cse_cpu_pct', top2, tk(top2), 'One core (%)');
  svg('fig2-s1.svg', W, H, b);
}
// ---- Hình 3: S2 ----
{
  const W = 1000, H = 380, m = { l: 80, r: 20, t: 70, b: 56 }, day = '2025-05-17', run = 1;
  const load = md => { const f = path.join(D, 's2', `${day}-${md}-r${run}.sum.jsonl`); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : []; };
  const cfg = JSON.parse(fs.readFileSync(path.join(D, 's2', `${day}-none-r${run}.cfg.json`), 'utf8'));
  const t0 = Date.parse(`${day}T08:00:00+07:00`), hr = s => (s - t0) / 3600000 + 8, top = cfg.rated / 1000;
  const X = h => m.l + (W - m.l - m.r) * (h - 8) / 8, Y = v => m.t + (H - m.t - m.b) * (1 - v / top);
  let b = legend(m.l + 10, 52, ['avail', 'none', 'reactive', 'forecast', 'limit'], 165);
  b += axes(0, m, W - m.r + 12, Y, [0, 200, 400, 600, 800, 1000, 1200].filter(v => v <= top));
  const series = { none: load('none'), reactive: load('reactive'), forecast: load('forecast') };
  const thin = a => a.filter((_, i) => i % 2 === 0);
  b += poly(thin(series.none).map(x => [X(hr(x.sim)), Y(x.pav / 1000)]), COL.avail, DASH.avail, 2);
  for (const md of ['none', 'reactive', 'forecast']) b += poly(thin(series[md]).filter(x => hr(x.sim) >= 8 && hr(x.sim) <= 16).map(x => [X(hr(x.sim)), Y(x.p / 1000)]), COL[md], DASH[md], md === 'forecast' ? 2.5 : 2);
  b += `<line x1="${X(8)}" x2="${X(16)}" y1="${Y(cfg.limit / 1000)}" y2="${Y(cfg.limit / 1000)}" stroke="${COL.limit}" stroke-width="1.5" stroke-dasharray="${DASH.limit}"/>`;
  for (let h = 8; h <= 16; h += 2) b += txt(X(h), H - m.b + 22, `${String(h).padStart(2, '0')}:00`, { anchor: 'middle' });
  b += txt(m.l, 24, `Feeder power on ${day}, ${cfg.n} inverters, ${(cfg.rated / 1000).toFixed(0)} kW rated`, { fill: INK });
  b += txt(W / 2, H - 12, 'Local time', { anchor: 'middle' }) + txt(22, m.t + (H - m.t - m.b) / 2, 'Power (kW)', { rot: -90, anchor: 'middle' });
  svg('fig3-s2.svg', W, H, b);
}
console.log('fig-p9: fig2-s1.svg, fig3-s2.svg');
