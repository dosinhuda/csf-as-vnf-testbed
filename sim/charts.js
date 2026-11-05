// SPDX-License-Identifier: AGPL-3.0-or-later
// Vẽ hình cho bài báo (SVG tĩnh) từ results/results.json. Dùng: node sim/charts.js
// STYLE=ieee: bản cho bài nộp IEEE (hồ sơ IEEE, I1), số và đơn vị cách bằng khoảng trắng không ngắt, ghi vào results/fig-ieee.
'use strict';
const fs = require('fs');
const path = require('path');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'results', 'sim', 'results.json'), 'utf8'));
const IEEE = process.env.STYLE === 'ieee';
const U = IEEE ? '\u00a0' : '';   // giữa số và đơn vị: trống theo T11, khoảng trắng không ngắt theo I1
// FONTK: hệ số phóng chữ (bản 4.0 dùng 1.3 để đọc được khi in một cột); OUTDIR: thư mục ghi hình.
const FK = +(process.env.FONTK || 1);
const OUT = process.env.OUTDIR || path.join(__dirname, '..', 'results', IEEE ? 'fig-ieee' : 'fig'); fs.mkdirSync(OUT, { recursive: true });

// Bảng màu theo thứ tự cố định (đã qua validate_palette.js, chế độ sáng). Màu đi theo cấu hình, không theo thứ hạng.
const COL = { B0: '#2a78d6', B1: '#eb6834', B2: '#1baf7a', P: '#eda100' };
const INK = '#1f1f1e', INK2 = '#5f5e5a', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${(o.size || 12) * FK}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>`;
// Cột có đầu bo tròn 4px phía dữ liệu, chân vuông nằm trên đường gốc.
const bar = (x, y, w, h, c) => h <= 0 ? '' : `<path d="M${x},${y + h} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, w / 2)},${y} H${x + w - Math.min(4, w / 2)} Q${x + w},${y} ${x + w},${y + Math.min(4, h)} V${y + h} Z" fill="${c}"/>`;
const fmt = v => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);

// Biểu đồ cột nhóm, trục y log. groups: [{label, values: {cfg: v}}]
// Khi FK > 1 (chữ lớn): nới lề trái và dưới, nhãn nhóm tách hai dòng tại dấu phẩy, nhãn mục tiêu SLO đưa lên dòng chú giải.
const BIG = FK > 1;
function groupedLog(file, title, groups, yLabel, o = {}) {
  const W = 460, H = BIG ? 330 : 300, m = BIG ? { l: 64, r: 10, t: 34, b: 58 } : { l: 50, r: 10, t: 30, b: 40 };
  const LS = BIG ? 56 : 64;
  const cfgs = o.cfgs || ['B0', 'B1', 'B2', 'P'];
  const lo = o.lo || 10, hi = o.hi || 1000;
  const y = v => m.t + (H - m.t - m.b) * (1 - (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)));
  let b = '';
  // Chú giải (luôn có khi nhiều hơn một chuỗi).
  cfgs.forEach((c, i) => { b += `<rect x="${m.l + i * LS}" y="${20 - 12 * FK}" width="${12 * FK}" height="${12 * FK}" rx="2" fill="${COL[c]}"/>` + txt(m.l + 6 + 12 * FK + i * LS, 20, c, { fill: INK }); });
  for (let e = Math.log10(lo); e <= Math.log10(hi); e++) {
    const v = 10 ** e; b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 4, v, { anchor: 'end' });
  }
  let sloSvg = '';
  if (o.slo && BIG) { const lx = m.l + cfgs.length * LS + 4; sloSvg = `<line x1="${m.l}" x2="${W - m.r}" y1="${y(o.slo)}" y2="${y(o.slo)}" stroke="${INK2}" stroke-dasharray="4 3"/><line x1="${lx}" x2="${lx + 20}" y1="${14}" y2="${14}" stroke="${INK2}" stroke-dasharray="4 3" stroke-width="1.5"/>` + txt(lx + 26, 19, o.sloLabel, { size: 11.5 }); }
  else if (o.slo) { sloSvg = `<line x1="${m.l}" x2="${W - m.r}" y1="${y(o.slo)}" y2="${y(o.slo)}" stroke="${INK2}" stroke-dasharray="4 3"/>` + `<rect x="${m.l + 4}" y="${y(o.slo) - 17}" width="${o.sloLabel.length * 6.2 + 8}" height="15" fill="#ffffff"/>` + txt(m.l + 8, y(o.slo) - 6, o.sloLabel, { size: 11 }); }
  const gw = (W - m.l - m.r) / groups.length, bw = Math.min(30, (gw - 24) / cfgs.length);
  groups.forEach((g, gi) => {
    const x0 = m.l + gi * gw + (gw - bw * cfgs.length - 2 * (cfgs.length - 1)) / 2;
    cfgs.forEach((c, ci) => {
      const v = g.values[c]; const x = x0 + ci * (bw + 2), yy = y(v);
      b += bar(x, yy, bw, y(lo) - yy, COL[c]) + txt(x + bw / 2, yy - 4, fmt(v), { anchor: 'middle', size: 10, fill: INK });
    });
    if (BIG) g.label.split(', ').forEach((s, li) => { b += txt(m.l + gi * gw + gw / 2, H - m.b + 22 + li * 19, s, { anchor: 'middle', fill: INK }); });
    else b += txt(m.l + gi * gw + gw / 2, H - m.b + 18, g.label, { anchor: 'middle', fill: INK });
  });
  b += sloSvg + `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt(16, m.t + (H - m.t - m.b) / 2, yLabel, { rot: -90, anchor: 'middle' });
  fs.writeFileSync(path.join(OUT, file), svg(W, H, b));
}

const S = (sc, cfg, key, f) => R[sc][cfg].stats[key][f].mean;
// Hình 2: S2, p99 (ms).
groupedLog('fig2-s2-flood.svg', 'S2: one tenant floods data (p99 latency, log scale)', [
  { label: 'REG, other tenants', values: Object.fromEntries(Object.keys(COL).map(c => [c, S('S2', c, 'REG|victims', 'p99')])) },
  { label: 'NOTIFY, other tenants', values: Object.fromEntries(Object.keys(COL).map(c => [c, S('S2', c, 'NOTIFY|victims', 'p99')])) },
  { label: 'REG, flooding tenant', values: Object.fromEntries(Object.keys(COL).map(c => [c, S('S2', c, 'REG|flooder', 'p99')])) },
], 'p99 latency (ms)', { slo: 100, sloLabel: BIG ? `Target 100${U}ms` : `REG target 100${U}ms` });
// Hình 3: S3, p95 thông báo (ms).
groupedLog('fig3-s3-update.svg', 'S3: mass software update (NOTIFY p95, log scale)', [
  { label: 'Tenants being updated', values: Object.fromEntries(Object.keys(COL).map(c => [c, S('S3', c, 'NOTIFY|updated', 'p95')])) },
  { label: 'Other tenants', values: Object.fromEntries(Object.keys(COL).map(c => [c, S('S3', c, 'NOTIFY|others', 'p95')])) },
], 'NOTIFY p95 latency (ms)', { slo: 50, sloLabel: BIG ? `Target 50${U}ms` : `NOTIFY target 50${U}ms` });

// Hình 4: S4, p95 của CIN theo từng giây (trung bình qua các hạt giống), trục y log.
(function () {
  const W = 460, H = BIG ? 300 : 280, m = BIG ? { l: 66, r: 12, t: 34, b: 54 } : { l: 50, r: 10, t: 30, b: 40 }, lo = 10, hi = 3000, x0 = 5, x1 = 60;
  const x = t => m.l + (W - m.l - m.r) * (t - x0) / (x1 - x0);
  const y = v => m.t + (H - m.t - m.b) * (1 - (Math.log10(Math.max(v, lo)) - 1) / (Math.log10(hi) - 1));
  let b = '';
  const cfgs = ['B0', 'B1', 'B2', 'P'];
  cfgs.forEach((c, i) => { b += `<rect x="${m.l + i * 64}" y="${20 - 12 * FK}" width="${12 * FK}" height="${12 * FK}" rx="2" fill="${COL[c]}"/>` + txt(m.l + 6 + 12 * FK + i * 64, 20, c, { fill: INK }); });
  b += `<rect x="${x(15)}" y="${m.t}" width="${x(45) - x(15)}" height="${H - m.t - m.b}" fill="#f3f2ee"/>`;
  for (const v of [10, 100, 1000]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 4, v, { anchor: 'end' });
  for (let t = 10; t <= 60; t += 10) b += txt(x(t), H - m.b + 16 * FK, t, { anchor: 'middle' });
  b += txt(m.l + (W - m.l - m.r) / 2, H - 8, 'Time (s)', { anchor: 'middle' });
  b += `<line x1="${x(19)}" x2="${x(19)}" y1="${m.t}" y2="${H - m.b}" stroke="${INK2}" stroke-dasharray="4 3"/>` + txt(x(19) + 4, m.t + 12, 'scale-out ready', { size: 11 });
  for (const c of cfgs) {
    const runs = R.S4[c].extra.map(e => e.series);
    const pts = runs[0].map((p, i) => [p.t, runs.reduce((s, r) => s + (r[i] ? r[i].p95 : 0), 0) / runs.length * 1e3]);
    b += `<polyline fill="none" stroke="${COL[c]}" stroke-width="2" stroke-linejoin="round" points="${pts.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
  }
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="${INK2}"/>`;
  b += txt(16, m.t + (H - m.t - m.b) / 2, 'CIN p95 (ms)', { rot: -90, anchor: 'middle' });
  fs.writeFileSync(path.join(OUT, 'fig4-s4-scaling.svg'), svg(W, H, b));
})();

// Hình 5: H2, trễ thông báo theo cách nhóm CSF (cột ngang, một chuỗi nên không cần chú giải).
(function () {
  const rows = Object.entries(R.H2).map(([k, v]) => [k, v.stats['NOTIFY|all'].p50.mean, v.hopsPerOp.mean]);
  // Bản IEEE thêm nhãn trục hoành (đại lượng và đơn vị trong ngoặc, I13).
  const XL = IEEE ? 18 : 0;
  const W = 460, H = 30 + rows.length * 36 + XL, m = { l: 62, r: 150, t: 8 };
  const max = Math.ceil(Math.max(...rows.map(r => r[1])) / 2) * 2;
  const x = v => m.l + (W - m.l - m.r) * v / max;
  let b = '';
  for (let v = 0; v <= max; v += 2) b += `<line x1="${x(v)}" x2="${x(v)}" y1="${m.t}" y2="${H - 24 - XL}" stroke="${GRID}"/>` + txt(x(v), H - 8 - XL, v, { anchor: 'middle' });
  if (IEEE) b += txt(m.l + (W - m.l - m.r) / 2, H - 4, 'Notification p50 latency (ms)', { anchor: 'middle' });
  rows.forEach(([k, v, hp], i) => {
    const yy = m.t + i * 36 + 4;
    b += txt(m.l - 8, yy + 16, k, { anchor: 'end', fill: INK });
    b += `<path d="M${m.l},${yy} H${x(v) - 4} Q${x(v)},${yy} ${x(v)},${yy + 4} V${yy + 20} Q${x(v)},${yy + 24} ${x(v) - 4},${yy + 24} H${m.l} Z" fill="${COL.B0}"/>`;
    b += txt(x(v) + 6, yy + 16, `${v.toFixed(2)}${U}ms, ${hp.toFixed(2)} hops`, { fill: INK, size: 11 });
  });
  fs.writeFileSync(path.join(OUT, 'fig5-h2-granularity.svg'), svg(W, H, b));
})();

// Hình 6: S5, số PDR theo số tenant (trục log cả hai chiều).
(function () {
  const W = 460, H = BIG ? 300 : 280, m = BIG ? { l: 80, r: 96, t: 34, b: 54 } : { l: 66, r: 110, t: 30, b: 40 };
  const d = R.S5, xs = d.map(r => r.T);
  const x = T => m.l + (W - m.l - m.r) * Math.log2(T / xs[0]) / Math.log2(xs[xs.length - 1] / xs[0]);
  const y = v => m.t + (H - m.t - m.b) * (1 - (Math.log10(v) - 1) / (Math.log10(10000) - 1));
  let b = '';
  const ser = [['Naive per-CSF', '#eb6834', r => r.naive.PDR], ['Class-aggregated', '#2a78d6', r => r.agg.PDR]];
  ser.forEach(([n, c], i) => { const lx = BIG ? 40 + i * 175 : m.l + i * 130; b += `<rect x="${lx}" y="${20 - 12 * FK}" width="${12 * FK}" height="${12 * FK}" rx="2" fill="${c}"/>` + txt(lx + 6 + 12 * FK, 20, n, { fill: INK }); });
  for (const v of [10, 100, 1000, 10000]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 4, v, { anchor: 'end' });
  for (const T of xs) b += txt(x(T), H - m.b + 16 * FK, T, { anchor: 'middle' });
  b += txt(m.l + (W - m.l - m.r) / 2, H - 8, 'Tenants T', { anchor: 'middle' });
  for (const [n, c, f] of ser) {
    b += `<polyline fill="none" stroke="${c}" stroke-width="2" points="${d.map(r => `${x(r.T)},${y(f(r))}`).join(' ')}"/>`;
    for (const r of d) b += `<circle cx="${x(r.T)}" cy="${y(f(r))}" r="4" fill="${c}" stroke="#fff" stroke-width="2"/>`;
    const last = d[d.length - 1]; b += txt(x(last.T) + 10, y(f(last)) + 4, `${f(last)}`, { fill: INK, size: 11 });
  }
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="${INK2}"/>`;
  b += txt(16, m.t + (H - m.t - m.b) / 2, 'PDRs (UL + DL)', { rot: -90, anchor: 'middle' });
  fs.writeFileSync(path.join(OUT, 'fig6-s5-rules.svg'), svg(W, H, b));
})();
console.log(fs.readdirSync(OUT).join('\n'));
