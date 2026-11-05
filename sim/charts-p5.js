// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình đánh giá của bài báo 5 (IEEE TII) từ results/testbed-p5/aggregate-p5.json. Cùng kiểu chữ với charts-p4.js.
//   fig2-mapping: (a) byte mỗi giá trị (thang log), (b) CPU của CSE, theo số biến mỗi máy chủ, năm cấu hình A đến E
//   fig3-lpwan:   (a) tỷ lệ tới nơi của LoRaWAN với 1000 thiết bị theo chu kỳ, từng SF; (b) tuổi pin theo chu kỳ
//   fig4-edge:    (a) trễ vòng điều khiển theo trễ WAN một chiều, biên và đám mây; (b) tốc độ lên đám mây và sai số tái dựng
//   fig5-scale:   tốc độ giao và CPU của CSE bận nhất theo số thiết bị, 1, 2, 4 phân mảnh
// Màu Okabe-Ito (phân biệt được với người mù màu), có chú giải chữ. Dùng: node charts-p5.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results'); const OUT = path.join(R, 'fig-p5'); fs.mkdirSync(OUT, { recursive: true });
const A = JSON.parse(fs.readFileSync(path.join(R, 'testbed-p5', 'aggregate-p5.json'), 'utf8')).agg;
const COL = { A: '#0072B2', B: '#E69F00', C: '#009E73', D: '#CC79A7', E: '#D55E00', SF7: '#0072B2', SF9: '#E69F00', SF12: '#CC79A7', mix: '#009E73',
  edge: '#009E73', cloud: '#D55E00', LoRa: '#0072B2', 'NB no RAI': '#D55E00', 'NB RAI': '#009E73', k1: '#0072B2', k2: '#E69F00', k4: '#009E73' };
const DASH = { cloud: '6 4', 'NB no RAI': '6 4', SF12: '6 4' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif', FS = 16;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || FS}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, b) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${b}</svg>`);
const legend = (x, y, ks, step = 80, line = false) => ks.map((c, i) => (line ? `<line x1="${x + i * step}" x2="${x + i * step + 22}" y1="${y - 6}" y2="${y - 6}" stroke="${COL[c]}" stroke-width="3"${DASH[c] ? ` stroke-dasharray="${DASH[c]}"` : ''}/>` : `<rect x="${x + i * step}" y="${y - 13}" width="15" height="15" rx="2" fill="${COL[c]}"/>`) + txt(x + i * step + (line ? 28 : 21), y, c, { fill: INK })).join('');
const bar = (x, y, w, h, c) => h <= 0 ? '' : `<path d="M${x},${y + h} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, w / 2)},${y} H${x + w - Math.min(4, w / 2)} Q${x + w},${y} ${x + w},${y + Math.min(4, h)} V${y + h} Z" fill="${c}"/>`;
const errb = (x, y1, y2) => Math.abs(y2 - y1) < 1 ? '' : `<line x1="${x}" x2="${x}" y1="${y1}" y2="${y2}" stroke="${INK}" stroke-width="1.5"/><line x1="${x - 4}" x2="${x + 4}" y1="${y1}" y2="${y1}" stroke="${INK}" stroke-width="1.5"/><line x1="${x - 4}" x2="${x + 4}" y1="${y2}" y2="${y2}" stroke="${INK}" stroke-width="1.5"/>`;
const get = (k, f) => (A[k] && A[k][f]) || { mean: NaN, ci: 0 };
const line = (pts, col, dash) => `<polyline fill="none" stroke="${col}" stroke-width="2.5"${dash ? ` stroke-dasharray="${dash}"` : ''} points="${pts.filter(p => Number.isFinite(p[1])).map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>`
  + pts.filter(p => Number.isFinite(p[1])).map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="${col}" stroke="#fff" stroke-width="2"/>`).join('');
const axes = (off, m, pw, H, y, ticks, fmt = v => v) => ticks.map(v => `<line x1="${off + m.l}" x2="${off + pw - 12}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(off + m.l - 8, y(v) + 5, fmt(v), { anchor: 'end' })).join('');

// ---- Hình 2: chi phí ánh xạ ----
{
  const W = 1000, H = 360, pw = 500, m = { l: 70, t: 74, b: 56 }, V = [10, 100, 1000], maps = ['A', 'B', 'C', 'D', 'E'], bw = 16;
  const panel = (off, title, field, y, ticks, fmt, ylab) => {
    let s = txt(off + m.l, 24, title, { fill: INK }) + axes(off, m, pw, H, y, ticks, fmt);
    const gw = (pw - m.l - 12) / V.length;
    V.forEach((v, i) => {
      const x0 = off + m.l + i * gw + (gw - maps.length * (bw + 3)) / 2;
      maps.forEach((mp, j) => { const g = get(`e3/opcua-${mp}-v${v}`, field), x = x0 + j * (bw + 3), base = y(ticks[0]);
        if (!Number.isFinite(g.mean)) return; const yt = y(Math.max(g.mean, ticks[0]));
        s += bar(x, yt, bw, base - yt, COL[mp]) + (g.ci > 0 ? errb(x + bw / 2, y(Math.min(ticks[ticks.length - 1], g.mean + g.ci)), y(Math.max(ticks[0], g.mean - g.ci))) : ''); });
      s += txt(off + m.l + i * gw + gw / 2, H - m.b + 22, `${v}`, { anchor: 'middle' });
    });
    s += txt(off + (m.l + pw) / 2, H - 12, 'Variables per server', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, ylab, { rot: -90, anchor: 'middle' });
    return s;
  };
  const ylog = v => m.t + (H - m.t - m.b) * (1 - (Math.log10(v) - 1) / (3 - 1));
  const ylin = v => m.t + (H - m.t - m.b) * (1 - v / 70);
  let b = legend(W / 2 - 200, 52, maps, 80);
  b += panel(0, '(a) Bytes sent per value', 'bytes_per_value', ylog, [10, 100, 1000], v => v, 'Bytes per value (log)');
  b += panel(500, '(b) CPU of the CSE', 'cse_cpu', ylin, [0, 10, 20, 30, 40, 50, 60, 70], v => v, 'CPU (% of one core)');
  svg('fig2-mapping.svg', W, H, b);
}
// ---- Hình 3: LPWAN ----
{
  const W = 1000, H = 340, pw = 500, m = { l: 70, t: 54, b: 56 }, T = [10, 60, 300, 600], X = (off, i) => off + m.l + (pw - m.l - 30) * i / (T.length - 1);
  const y1 = v => m.t + (H - m.t - m.b) * (1 - v / 100);
  let b = txt(m.l, 24, '(a) LoRaWAN, 1000 devices: delivered', { fill: INK }) + axes(0, m, pw, H, y1, [0, 20, 40, 60, 80, 100]) + legend(m.l, 46, ['SF7', 'SF9', 'SF12', 'mix'], 90, true);
  for (const sf of ['SF7', 'SF9', 'SF12', 'mix']) b += line(T.map((t, i) => [X(0, i), y1(100 * get(`e2/lora-1000-${sf}-${t}`, 'ratio').mean)]), COL[sf], DASH[sf]);
  T.forEach((t, i) => { b += txt(X(0, i), H - m.b + 22, t, { anchor: 'middle' }); });
  b += txt((m.l + pw) / 2, H - 12, 'Reporting period (s)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'Values delivered (%)', { rot: -90, anchor: 'middle' });
  const T2 = [60, 300, 600, 3600], off = 500, X2 = i => off + m.l + (pw - m.l - 30) * i / (T2.length - 1), y2 = v => m.t + (H - m.t - m.b) * (1 - Math.min(v, 8) / 8);
  b += txt(off + m.l, 24, '(b) Battery life, 950 mAh', { fill: INK }) + axes(off, m, pw, H, y2, [0, 2, 4, 6, 8]) + legend(off + m.l, 46, ['LoRa', 'NB no RAI', 'NB RAI'], 120, true);
  // LoRa SF7: chỉ có 10..600s trong e2; 3600s bỏ trống
  b += line(T2.map((t, i) => [X2(i), y2(get(`e2/lora-1000-SF7-${t}`, 'years').mean)]), COL.LoRa);
  for (const [k, rai] of [['NB no RAI', 'norai'], ['NB RAI', 'rai']]) {
    const lo = T2.map((t, i) => [X2(i), y2(get(`e2/nbiot-${rai}-0.3-${t}`, 'ymin').mean)]), hi = T2.map((t, i) => [X2(i), y2(get(`e2/nbiot-${rai}-0.3-${t}`, 'ymax').mean)]);
    b += `<polygon points="${[...lo, ...hi.reverse()].map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}" fill="${COL[k]}" fill-opacity="0.18"/>`;
    b += line(T2.map((t, i) => [X2(i), y2((get(`e2/nbiot-${rai}-0.3-${t}`, 'ymin').mean + get(`e2/nbiot-${rai}-0.3-${t}`, 'ymax').mean) / 2)]), COL[k], DASH[k]);
  }
  T2.forEach((t, i) => { b += txt(X2(i), H - m.b + 22, t, { anchor: 'middle' }); });
  b += txt(off + (m.l + pw) / 2, H - 12, 'Reporting period (s)', { anchor: 'middle' }) + txt(off + 18, m.t + (H - m.t - m.b) / 2, 'Battery life (years)', { rot: -90, anchor: 'middle' });
  svg('fig3-lpwan.svg', W, H, b);
}
// ---- Hình 4: biên và đám mây ----
{
  const W = 1000, H = 340, pw = 500, m = { l: 70, t: 54, b: 56 }, D = [10, 25, 50], X = i => m.l + (pw - m.l - 30) * i / (D.length - 1);
  const yl = v => m.t + (H - m.t - m.b) * (1 - v / 400);
  let b = txt(m.l, 24, '(a) Control loop latency (median)', { fill: INK }) + axes(0, m, pw, H, yl, [0, 100, 200, 300, 400]) + legend(m.l, 46, ['edge', 'cloud'], 100, true);
  for (const [k, pre] of [['edge', 'edge'], ['cloud', 'raw']]) {
    const pts = D.map((d, i) => { const g = get(`e4/${pre}-D${d}`, 'loop_p50'); return [X(i), yl(g.mean), g]; });
    b += line(pts, COL[k], DASH[k]) + pts.map(p => p[2].ci > 0 ? errb(p[0], yl(p[2].mean + p[2].ci), yl(Math.max(0, p[2].mean - p[2].ci))) : '').join('');
  }
  D.forEach((d, i) => { b += txt(X(i), H - m.b + 22, d, { anchor: 'middle' }); });
  b += txt((m.l + pw) / 2, H - 12, 'One-way WAN delay (ms)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'Source to device write (ms)', { rot: -90, anchor: 'middle' });
  // (b) cột: tốc độ lên đám mây; nhãn: nRMSE
  const off = 500, cfg = [['raw', 'raw-D25', 'no edge'], ['f0', 'edge-f0-D25', 'db 1%, no batch'], ['f1', 'edge-D25', 'db 1%, 1 s'], ['db5', 'edge-db5-D25', 'db 5%, 1 s'], ['f5', 'edge-f5000-D25', 'db 1%, 5 s']];
  const top = Math.max(10, ...cfg.map(c => get(`e4/${c[1]}`, 'up_kB_s').mean).filter(Number.isFinite)) * 1.15, yb = v => m.t + (H - m.t - m.b) * (1 - v / top);
  const step = top > 20 ? 5 : 2;
  b += txt(off + m.l, 24, '(b) Upstream rate and error, 25 ms', { fill: INK }) + axes(off, m, pw, H, yb, Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step));
  const gw = (pw - m.l - 12) / cfg.length;
  cfg.forEach(([k, key, lab], i) => {
    const g = get(`e4/${key}`, 'up_kB_s'), e = get(`e4/${key}`, 'nrmse'), x = off + m.l + i * gw + gw / 2 - 14;
    if (Number.isFinite(g.mean)) b += bar(x, yb(g.mean), 28, yb(0) - yb(g.mean), k === 'raw' ? COL.cloud : COL.edge) + errb(x + 14, yb(g.mean + g.ci), yb(Math.max(0, g.mean - g.ci)));
    if (Number.isFinite(e.mean)) b += txt(x + 14, yb(g.mean) - 8, k === 'raw' ? '0' : e.mean.toFixed(3), { anchor: 'middle', size: 13, fill: INK });
    b += txt(off + m.l + i * gw + gw / 2, H - m.b + 18, lab.split(', ')[0], { anchor: 'middle', size: 13 }) + txt(off + m.l + i * gw + gw / 2, H - m.b + 34, lab.split(', ')[1] || '', { anchor: 'middle', size: 13 });
  });
  b += txt(off + 18, m.t + (H - m.t - m.b) / 2, 'Upstream (kB/s); label: nRMSE', { rot: -90, anchor: 'middle' });
  svg('fig4-edge.svg', W, H, b);
}
// ---- Hình 5: mở rộng ---- (hai ô cùng các cấu hình: (a) giá trị giao mỗi giây, vạch ngang là giá trị sinh ra; (b) CPU của CSE bận nhất)
{
  const W = 1000, H = 340, pw = 500, m = { l: 74, t: 54, b: 62 };
  const cfg = [['n100-k1', '100', 'k1'], ['n1000-k1', '1000', 'k1'], ['n5000-k1', '5000', 'k1'], ['n10000-k1', '10000', 'k1'], ['n10000-k2', '10000', 'k2'], ['n10000-k4', '10000', 'k4']];
  let b = legend(m.l + 250, 46, ['k1', 'k2', 'k4'], 70);
  const panel = (off, title, f, top, ticks, ylab, fmt, lab) => {
    const y = v => m.t + (H - m.t - m.b) * (1 - v / top), gw = (pw - m.l - 12) / cfg.length;
    let s = txt(off + m.l, 24, title, { fill: INK }) + axes(off, m, pw, H, y, ticks);
    cfg.forEach(([k, n, c], i) => {
      const g = get(`e5/${k}`, f), x = off + m.l + i * gw + gw / 2 - 14;
      if (Number.isFinite(g.mean)) s += bar(x, y(g.mean), 28, y(0) - y(g.mean), COL[c]) + errb(x + 14, y(g.mean + g.ci), y(Math.max(0, g.mean - g.ci))) + txt(x + 14, Math.min(y(g.mean), f === 'delivered_s' ? y(get(`e5/${k}`, 'generated_s').mean || 0) : 1e9) - 8, lab(g.mean), { anchor: 'middle', size: 12, fill: INK });
      if (f === 'delivered_s') { const gs = get(`e5/${k}`, 'generated_s'); if (Number.isFinite(gs.mean)) s += `<line x1="${x - 4}" x2="${x + 32}" y1="${y(gs.mean)}" y2="${y(gs.mean)}" stroke="${INK}" stroke-width="1.5" stroke-dasharray="3 2"/>`; }
      s += txt(off + m.l + i * gw + gw / 2, H - m.b + 18, n, { anchor: 'middle', size: 13 }) + txt(off + m.l + i * gw + gw / 2, H - m.b + 34, c, { anchor: 'middle', size: 13 });
    });
    return s + txt(off + 18, m.t + (H - m.t - m.b) / 2, ylab, { rot: -90, anchor: 'middle' });
  };
  b += panel(0, '(a) Delivered values/s (dashed: generated)', 'delivered_s', 12000, [0, 2500, 5000, 7500, 10000], 'Values per second', v => v, v => v.toFixed(0));
  b += panel(pw, '(b) CPU of the busiest CSE', 'cse_cpu_max', 100, [0, 25, 50, 75, 100], '% of one core', v => v, v => v.toFixed(0) + '%');
  b += txt(W / 2, H - 6, 'MQTT devices (1 s period) and number of shards', { anchor: 'middle' });
  svg('fig5-scale.svg', W, H, b);
}
console.log('ok');
