// SPDX-License-Identifier: AGPL-3.0-or-later
// Hình đánh giá của bài báo 1 (JNSM) từ results/testbed-p1. Chữ đen hoặc xám đậm, Helvetica, cỡ đồng đều (S13);
// bốn màu B0, B1, B2, P đã kiểm tra ở bài báo 3; B3 thêm màu tím và luôn vẽ nét đứt để không chỉ dựa vào màu.
//   fig2-s3-cin: p95 của CIN theo từng giây trong S3, trung bình các lần chạy, trục log
//   fig3-s1-cores: tổng giới hạn CPU của các CNF theo thời gian trong S1, trung bình các lần chạy
//   fig4-violations: tỉ lệ thông báo vi phạm 50 ms theo kịch bản và cấu hình, có thanh khoảng tin cậy 95%
//   fig5-power: công suất package theo số lõi bận và đường thẳng khớp
// Dùng: node charts-p1.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results', 'testbed-p1'); const OUT = path.join(__dirname, '..', 'results', 'fig-p1');
const A = JSON.parse(fs.readFileSync(path.join(R, 'aggregate-p1.json'), 'utf8')).agg;
const COL = { B0: '#2a78d6', B1: '#eb6834', B2: '#1baf7a', B3: '#7d4fc4', P: '#eda100' }, DASH = { B3: '6 4' };
const INK = '#1f1f1e', INK2 = '#4a4945', GRID = '#e4e3df', FONT = 'Helvetica, Arial, sans-serif', FS = 16, NB = ' ';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${o.size || FS}" fill="${o.fill || INK2}" text-anchor="${o.anchor || 'start'}"${o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : ''}>${esc(s)}</text>`;
const svg = (f, w, h, b) => fs.writeFileSync(path.join(OUT, f), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${b}</svg>`);
const legend = (x, y, cfgs, step = 74) => cfgs.map((c, i) => (DASH[c] ? `<line x1="${x + i * step}" x2="${x + i * step + 16}" y1="${y - 6}" y2="${y - 6}" stroke="${COL[c]}" stroke-width="3" stroke-dasharray="${DASH[c]}"/>` : `<rect x="${x + i * step}" y="${y - 13}" width="15" height="15" rx="2" fill="${COL[c]}"/>`) + txt(x + i * step + 21, y, c, { fill: INK })).join('');
const runs = re => fs.readdirSync(R).filter(d => re.test(d) && fs.existsSync(path.join(R, d, 't0_ms')) && fs.existsSync(path.join(R, d, 'summary.txt'))).map(d => path.join(R, d));
const rows = dir => { const o = []; for (const f of fs.readdirSync(dir).filter(f => /^t\d\.csv$/.test(f))) for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').slice(1)) { if (!l) continue; const p = l.split(','); o.push({ t: +p[0], op: p[1], ms: +p[3] }); } return o; };
const q = (v, p) => { v.sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))]; };
const t0Of = d => +fs.readFileSync(path.join(d, 't0_ms'), 'utf8');

// ---- Hình 2: S3, p95 CIN theo giây ----
{
  const W = 560, H = 330, m = { l: 66, r: 12, t: 38, b: 52 }, lo = 1, hi = 20000;
  const x = s => m.l + (W - m.l - m.r) * (s - 5) / 55, y = v => m.t + (H - m.t - m.b) * (1 - Math.log10(Math.max(v, lo)) / Math.log10(hi));
  let b = `<rect x="${x(15)}" y="${m.t}" width="${x(45) - x(15)}" height="${H - m.t - m.b}" fill="#f3f2ee"/>` + legend(m.l, 22, ['B0', 'B1', 'B2', 'B3', 'P']);
  for (const v of [1, 10, 100, 1000, 10000]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v >= 1000 ? `${v / 1000}k` : v, { anchor: 'end' });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(100)}" y2="${y(100)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const c of ['B0', 'B1', 'B2', 'B3', 'P']) {
    const per = {};
    for (const d of runs(new RegExp(`^S3-${c}-r\\d$`))) { const t0 = t0Of(d); const sec = {}; for (const r of rows(d)) if (r.op === 'CIN') { const k = Math.floor((r.t - t0) / 1000); (sec[k] = sec[k] || []).push(r.ms < 0 ? 5000 : r.ms); } for (const k of Object.keys(sec)) (per[k] = per[k] || []).push(q(sec[k], 0.95)); }
    const pts = Object.keys(per).map(Number).filter(k => k >= 5 && k < 60).sort((a, b) => a - b).map(k => [k + 0.5, per[k].reduce((a, v) => a + v, 0) / per[k].length]);
    b += `<polyline fill="none" stroke="${COL[c]}" stroke-width="2.5"${DASH[c] ? ` stroke-dasharray="${DASH[c]}"` : ''} points="${pts.map(([s, v]) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
  }
  for (const s of [10, 20, 30, 40, 50, 60]) b += txt(x(s), H - m.b + 20, s, { anchor: 'middle' });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>` + txt(x(39), y(1.5), 'burst', { anchor: 'middle', size: 14 });
  b += txt((m.l + W - m.r) / 2, H - 10, 'Time (s)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'CIN p95 per second (ms)', { rot: -90, anchor: 'middle' });
  svg('fig2-s3-cin.svg', W, H, b);
}
// ---- Hình 3: S1, tổng giới hạn CPU theo thời gian ----
{
  const W = 560, H = 320, m = { l: 66, r: 12, t: 44, b: 52 }, top = 5;
  const x = s => m.l + (W - m.l - m.r) * s / 60, y = v => m.t + (H - m.t - m.b) * (1 - v / top);
  const BASE = { regsec: 0.2, subnot: 0.3, dmr: 0.3, dmg: 0.1, misc: 0.1 };
  let b = legend(m.l, 22, ['B1', 'B2', 'B3', 'P']);
  for (const v of [0, 1, 2, 3, 4, 5]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v, { anchor: 'end' });
  for (const c of ['B2', 'B3', 'P', 'B1']) {
    const per = []; const dirs = runs(new RegExp(`^S1-${c}-r\\d$`));
    for (const d of dirs) {
      const t0 = t0Of(d); const ev = fs.readFileSync(path.join(d, 'ctrl.jsonl'), 'utf8').trim().split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
      const ch = []; for (const e of ev) { if (e.ev === 'resize' && !e.err) ch.push([e.t + (e.ms || 0), e.cnf, e.to]); if (e.ev === 'scale') ch.push([e.t + (e.cgroup_ms || 0), e.cnf, 1]); } ch.sort((a, b2) => a[0] - b2[0]);
      const cur = Object.assign({}, BASE); let k = 0; const ser = [];
      for (let s = 0; s <= 60; s += 0.5) { while (k < ch.length && ch[k][0] <= t0 + s * 1000) { cur[ch[k][1]] = ch[k][2]; k++; } ser.push(Object.values(cur).reduce((a, v) => a + v, 0)); }
      per.push(ser);
    }
    if (!per.length) continue;
    const mean = per[0].map((_, i) => per.reduce((a, s) => a + s[i], 0) / per.length);
    b += `<polyline fill="none" stroke="${COL[c]}" stroke-width="2.5"${DASH[c] ? ` stroke-dasharray="${DASH[c]}"` : ''} points="${mean.map((v, i) => `${x(i / 2).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
  }
  for (const s of [0, 10, 20, 30, 40, 50, 60]) b += txt(x(s), H - m.b + 20, s, { anchor: 'middle' });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Time (s)', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'CPU limit, all CNFs (cores)', { rot: -90, anchor: 'middle' });
  svg('fig3-s1-cores.svg', W, H, b);
}
// ---- Hình 4: tỉ lệ thông báo vi phạm theo kịch bản ----
{
  const W = 560, H = 330, m = { l: 66, r: 12, t: 38, b: 56 }, top = 50;
  const y = v => m.t + (H - m.t - m.b) * (1 - v / top);
  const groups = [['S1', 'S1'], ['S2', 'S2'], ['S3', 'S3'], ['S4a', 'S4a'], ['S4b', 'S4b']];
  const cfgs = ['B0', 'B1', 'B2', 'B3', 'P'];
  let b = legend(m.l, 22, cfgs);
  for (const v of [0, 10, 20, 30, 40, 50]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v, { anchor: 'end' });
  const gw = (W - m.l - m.r) / groups.length, bw = 16;
  groups.forEach(([sc, lab], gi) => {
    const present = cfgs.filter(c => A[sc] && A[sc][c]); const x0 = m.l + gi * gw + (gw - present.length * (bw + 2)) / 2;
    present.forEach((c, ci) => {
      const v = A[sc][c].NOTIFY_viol; const mv = 100 * v.mean, e = 100 * v.ci; const xx = x0 + ci * (bw + 2), yy = y(Math.max(mv, 0.3));
      b += `<rect x="${xx}" y="${yy}" width="${bw}" height="${y(0) - yy}" fill="${COL[c]}"${DASH[c] ? ` stroke="${INK}" stroke-width="1" stroke-dasharray="3 2"` : ''}/>`;
      if (e > 0.5) b += `<line x1="${xx + bw / 2}" x2="${xx + bw / 2}" y1="${y(Math.min(top, mv + e))}" y2="${y(Math.max(0, mv - e))}" stroke="${INK}" stroke-width="1.2"/>`;
    });
    b += txt(m.l + gi * gw + gw / 2, H - m.b + 22, lab, { anchor: 'middle', fill: INK });
  });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 12, 'Scenario', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, `NOTIFY over 50${NB}ms (%)`, { rot: -90, anchor: 'middle' });
  svg('fig4-violations.svg', W, H, b);
}
// ---- Hình 5: công suất theo số lõi bận ----
{
  const rs = fs.readFileSync(path.join(R, 'power-cores.csv'), 'utf8').trim().split('\n').slice(1).map(l => l.split(',').map(Number));
  const W = 460, H = 300, m = { l: 66, r: 16, t: 20, b: 52 }, lo = 30, hi = 80;
  const x = k => m.l + (W - m.l - m.r) * k / 8, y = v => m.t + (H - m.t - m.b) * (1 - (v - lo) / (hi - lo));
  let b = '';
  for (const v of [30, 40, 50, 60, 70, 80]) b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>` + txt(m.l - 8, y(v) + 5, v, { anchor: 'end' });
  const g = {}; for (const [k, , w] of rs) (g[k] = g[k] || []).push(w);
  const ks = Object.keys(g).map(Number), mean = ks.map(k => [k, g[k].reduce((a, v) => a + v, 0) / g[k].length]);
  const n = mean.length, sx = mean.reduce((a, p) => a + p[0], 0), sy = mean.reduce((a, p) => a + p[1], 0), sxx = mean.reduce((a, p) => a + p[0] * p[0], 0), sxy = mean.reduce((a, p) => a + p[0] * p[1], 0);
  const sl = (n * sxy - sx * sy) / (n * sxx - sx * sx), ic = (sy - sl * sx) / n;
  b += `<line x1="${x(0)}" x2="${x(8)}" y1="${y(ic)}" y2="${y(ic + 8 * sl)}" stroke="${INK2}" stroke-dasharray="5 4"/>`;
  for (const [k, , w] of rs) b += `<circle cx="${x(k).toFixed(1)}" cy="${y(w).toFixed(1)}" r="4.5" fill="${COL.B0}" stroke="#fff" stroke-width="1.5"/>`;
  for (const k of [0, 1, 2, 4, 6, 8]) b += txt(x(k), H - m.b + 20, k, { anchor: 'middle' });
  b += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}" stroke="${INK2}"/>`;
  b += txt((m.l + W - m.r) / 2, H - 10, 'Busy cores', { anchor: 'middle' }) + txt(18, m.t + (H - m.t - m.b) / 2, 'Package power (W)', { rot: -90, anchor: 'middle' });
  svg('fig5-power.svg', W, H, b);
  fs.writeFileSync(path.join(R, 'power-fit.json'), JSON.stringify({ intercept_W: ic, per_core_W: sl, mean }, null, 1));
}
console.log('fig2..fig5');
