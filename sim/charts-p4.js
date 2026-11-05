// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình đánh giá của bài báo 4 (IEEE TVT) từ results/testbed-p4/aggregate-p4.json. Cùng kiểu chữ với charts-p1.js.
//   fig2-v1-loss:   tỉ lệ thông báo mất theo tốc độ, bốn chế độ, có khoảng tin cậy 95%
//   fig3-lead:      M2 theo thời gian đăng ký trước: (a) mất, (b) bản trùng và trễ p95
//   fig4-fanout:    NOTIFY đổi điểm đăng ký trên một lần chuyển RSU theo số CSE, M1 và M1c
// Màu theo chế độ cố định; M1c vẽ nét đứt để không chỉ dựa vào màu. Dùng: node charts-p4.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results'); const OUT = path.join(R, 'fig-p4'); fs.mkdirSync(OUT, { recursive: true });
const A = JSON.parse(fs.readFileSync(path.join(R, 'testbed-p4', 'aggregate-p4.json'), 'utf8')).agg;
const COL = { M0: '#2a78d6', M1: '#eb6834', M1c: '#7d4fc4', M2: '#1baf7a' }, DASH = { M1c: '6 4' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif', FS = 16;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || FS}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, b) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${b}</svg>`);
const legend = (x, y, ks, step = 80, sq = false) => ks.map((c, i) => (DASH[c] && !sq ? `<line x1="${x + i * step}" x2="${x + i * step + 18}" y1="${y - 6}" y2="${y - 6}" stroke="${COL[c]}" stroke-width="3" stroke-dasharray="${DASH[c]}"/>` : `<rect x="${x + i * step}" y="${y - 13}" width="15" height="15" rx="2" fill="${COL[c]}"/>`) + txt(x + i * step + 23, y, c, { fill: INK })).join('');
const bar = (x, y, w, h, c) => h <= 0 ? '' : `<path d="M${x},${y + h} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, w / 2)},${y} H${x + w - Math.min(4, w / 2)} Q${x + w},${y} ${x + w},${y + Math.min(4, h)} V${y + h} Z" fill="${c}"/>`;
const errb = (x, y1, y2) => `<line x1="${x}" x2="${x}" y1="${y1}" y2="${y2}" stroke="${INK}" stroke-width="1.5"/><line x1="${x - 4}" x2="${x + 4}" y1="${y1}" y2="${y1}" stroke="${INK}" stroke-width="1.5"/><line x1="${x - 4}" x2="${x + 4}" y1="${y2}" y2="${y2}" stroke="${INK}" stroke-width="1.5"/>`;
const get = (k, f) => (A[k] && A[k][f]) || { mean: NaN, ci: 0 };

// ---- Hình 2: mất thông báo theo tốc độ ----
{
  const W = 620, H = 340, m = { l: 66, r: 12, t: 44, b: 56 }, top = 10;
  const speeds = [['8.33', 30], ['16.67', 60], ['25', 90], ['33.33', 120]], modes = ['M0', 'M1', 'M1c', 'M2'];
  const gw = (W - m.l - m.r) / speeds.length, bw = 22, y = v => m.t + (H - m.t - m.b) * (1 - v / top);
  let b = legend(m.l, 22, modes, 80, true);
  for (const v of [0, 2, 4, 6, 8, 10]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v, { anchor: 'end' });
  speeds.forEach(([s, kmh], i) => {
    const x0 = m.l + i * gw + (gw - modes.length * (bw + 4)) / 2;
    modes.forEach((mo, j) => { const g = get(`v1/v${s}-${mo}`, 'loss'); const v = 100 * g.mean, c = 100 * g.ci, x = x0 + j * (bw + 4);
      b += bar(x, y(v), bw, y(0) - y(v), COL[mo]) + (c > 0 ? errb(x + bw / 2, y(Math.min(top, v + c)), y(Math.max(0, v - c))) : ''); });
    b += txt(m.l + i * gw + gw / 2, H - m.b + 22, `${kmh}`, { anchor: 'middle' });
  });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Vehicle speed (km/h)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'Notifications lost (%)', { rot: -90, anchor: 'middle' });
  svg('fig2-v1-loss.svg', W, H, b);
}
// ---- Hình 3: M2 theo LEAD ----
{
  const W = 900, H = 330, pw = 420, m = { l: 66, t: 44, b: 56 }, leads = [250, 500, 1000, 2000, 4000];
  const xi = (i, off) => off + m.l + (pw - m.l - 16) * i / (leads.length - 1);
  const panel = (off, title, series, top, ticks, ylab) => {
    const y = v => m.t + (H - m.t - m.b) * (1 - v / top);
    let s = txt(off + m.l, 24, title, { fill: INK });
    for (const v of ticks) s += `<line x1="${off + m.l}" x2="${off + pw - 16}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(off + m.l - 8, y(v) + 5, v, { anchor: 'end' });
    s += `<line x1="${off + m.l}" x2="${off + pw - 16}" y1="${y(0)}" y2="${y(0)}" stroke="${INK2}"/>`;
    for (const [lab, f, scale, col, dash] of series) {
      const pts = leads.map((l, i) => { const g = get(`lead/lead${l}`, f); return [xi(i, off), y(g.mean * scale), g.ci * scale, g.mean * scale]; });
      s += `<polyline fill="none" stroke="${col}" stroke-width="2.5"${dash ? ` stroke-dasharray="${dash}"` : ''} points="${pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>`;
      for (const p of pts) s += `<circle cx="${p[0]}" cy="${p[1]}" r="5.5" fill="${col}" stroke="#fff" stroke-width="2"/>` + (p[2] > 0 ? errb(p[0], y(Math.min(top, p[3] + p[2])), y(Math.max(0, p[3] - p[2]))) : '');
      if (series.length > 1) s += txt(pts[4][0] - 6, pts[4][1] - 10, lab, { anchor: 'end', fill: INK, size: 14 });
    }
    leads.forEach((l, i) => { s += txt(xi(i, off), H - m.b + 22, l, { anchor: 'middle' }); });
    s += txt(off + (m.l + pw) / 2, H - 10, 'Lead time L (ms)', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, ylab, { rot: -90, anchor: 'middle' });
    return s;
  };
  let b = panel(0, '(a) Notifications lost', [['loss', 'loss', 100, COL.M2]], 5, [0, 1, 2, 3, 4, 5], 'Lost (%)');
  b += panel(470, '(b) Duplicates and p95 delay', [['duplicates (%)', 'dup', 100, COL.M2], ['p95 delay (x10 ms)', 'd95', 0.1, INK2, '6 4']], 30, [0, 10, 20, 30], 'Duplicates (%), delay (x10 ms)');
  svg('fig3-lead.svg', W, H, b);
}
// ---- Hình 4: NOTIFY trên một lần chuyển theo số CSE ----
{
  const W = 560, H = 320, m = { l: 66, r: 16, t: 44, b: 56 }, ks = [3, 6, 10, 20], top = 22;
  const x = k => m.l + (W - m.l - m.r) * (k - 0) / 21, y = v => m.t + (H - m.t - m.b) * (1 - v / top);
  let b = legend(m.l, 22, ['M1', 'M1c']);
  for (const v of [0, 5, 10, 15, 20]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v, { anchor: 'end' });
  for (const mo of ['M1', 'M1c']) {
    const pts = ks.map(k => [x(k), y(get(k === 3 ? `v1/v25-${mo}` : `v2/k${k}-${mo}`, 'rpc_per_ho').mean)]);
    b += `<polyline fill="none" stroke="${COL[mo]}" stroke-width="2.5"${DASH[mo] ? ` stroke-dasharray="${DASH[mo]}"` : ''} points="${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="5.5" fill="${COL[mo]}" stroke="#fff" stroke-width="2"/>`).join('');
  }
  for (const k of ks) b += txt(x(k), H - m.b + 22, k, { anchor: 'middle' });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Number of CSEs registered to the IN-CSE', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'NOTIFY messages per handover', { rot: -90, anchor: 'middle' });
  svg('fig4-fanout.svg', W, H, b);
}
console.log('fig2..fig4');

// ---- Hình 5 (bản 2.0): tải của dịch vụ tránh va chạm ở MN-CSE 2, từ aggregate-cav.json ----
{
  const CF = path.join(R, 'testbed-p4', 'aggregate-cav.json');
  if (fs.existsSync(CF)) {
    const C = JSON.parse(fs.readFileSync(CF, 'utf8')).agg; const cs = [1, 2, 4, 8];
    const g = (c, f) => (C[`v8b/c${c}`] && C[`v8b/c${c}`][f]) ? C[`v8b/c${c}`][f].mean : NaN;
    const W = 900, H = 330, pw = 420, m = { l: 66, t: 44, b: 56 };
    const xi = (i, off) => off + m.l + (pw - m.l - 16) * i / (cs.length - 1);
    const panel = (off, title, f, ylab) => {
      const vals = cs.map(c => g(c, f)); const top = Math.max(1, ...vals.filter(Number.isFinite)) * 1.25;
      const step = top > 100 ? 50 : top > 20 ? 10 : top > 5 ? 2 : top > 2 ? 0.5 : 0.25;
      const y = v => m.t + (H - m.t - m.b) * (1 - v / top);
      let s = txt(off + m.l, 24, title, { fill: INK });
      for (let v = 0; v <= top + 1e-9; v += step) s += `<line x1="${off + m.l}" x2="${off + pw - 16}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(off + m.l - 8, y(v) + 5, +v.toFixed(2), { anchor: 'end' });
      const pts = vals.map((v, i) => [xi(i, off), y(v)]);
      s += `<polyline fill="none" stroke="${COL.M2}" stroke-width="2.5" points="${pts.map(p => p.map(q => q.toFixed(1)).join(',')).join(' ')}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="5.5" fill="${COL.M2}" stroke="#fff" stroke-width="2"/>`).join('');
      cs.forEach((c, i) => { s += txt(xi(i, off), H - m.b + 22, c, { anchor: 'middle' }); });
      s += txt(off + (m.l + pw) / 2, H - 10, 'Copies of the junction grid', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, ylab, { rot: -90, anchor: 'middle' });
      return s;
    };
    svg('fig5-load.svg', W, H, panel(0, '(a) Prediction cycle', 'tick_p95', 'Cycle time p95 (ms)') + panel(470, '(b) Warning latency', 'warn_lat_p95', 'Warning latency p95 (ms)'));
  }
}
