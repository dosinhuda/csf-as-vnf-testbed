// SPDX-License-Identifier: AGPL-3.0-or-later
// Gộp kết quả testbed bài báo 4 (results/testbed-p4). Mỗi tệp jsonl là một lần chạy vehsim.js.
// Mỗi lần chạy: tỉ lệ mất thông báo, tỉ lệ bản trùng, trễ p50/p95/p99, thời gian gián đoạn mỗi lần chuyển RSU
// (từ thông báo cuối nhận ở RSU cũ tới thông báo đầu nhận sau khi đăng ký ở RSU mới), trễ đăng ký,
// số NOTIFY đổi điểm đăng ký trên một lần chuyển, bản sao không giao được ở MN-CSE, số thông báo đệm.
// Nhóm theo cấu hình (tên tệp bỏ -r<n>), lấy trung bình và khoảng tin cậy 95% (t-Student) qua các lần chạy.
// V1, LEAD, SUMO: dùng r1b thay r1 (UPF2 bật giữa lượt r1 gốc). Dùng: node aggregate-p4.js > aggregate-p4.json
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results', 'testbed-p4');
const TQ = { 2: 12.71, 3: 4.303, 4: 3.182, 5: 2.776, 6: 2.571 };
const q = (v, p) => { if (!v.length) return NaN; const s = v.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const agg = v => { v = v.filter(Number.isFinite); const n = v.length; if (!n) return null; const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0; return { mean: +m.toFixed(4), ci: +(n > 1 ? TQ[n] * sd / Math.sqrt(n) : 0).toFixed(4), n }; };

function one(f) {
  const L = fs.readFileSync(f, 'utf8').trim().split('\n').map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  const st = L.find(x => x.ev === 'start'); const end = L.find(x => x.ev === 'end'); if (!st || !end) return null;
  const gen = L.filter(x => x.ev === 'gen'); const byV = {};
  for (const x of L) if (x.v != null) (byV[x.v] = byV[x.v] || []).push(x);
  let exp = 0, got = 0, dup = 0, hand = 0; const delay = [], regMs = [], gaps = [];
  for (const ev of Object.values(byV)) {
    const sub = ev.find(x => x.ev === 'sub'); const leaves = ev.filter(x => x.ev === 'leave'); if (!sub || !leaves.length) continue;
    const t1 = sub.t, t2 = leaves[leaves.length - 1].t;
    const want = new Set(gen.filter(g => g.tg >= t1 && g.tg < t2).map(g => g.src + g.id));
    const rx = ev.filter(x => x.ev === 'rx'); const seen = new Set();
    for (const r of rx) { const k = r.src + r.id; if (r.dup) { dup++; continue; } if (!want.has(k)) continue; seen.add(k); delay.push(r.t - r.tg); }
    exp += want.size; got += seen.size;
    const regs = ev.filter(x => x.ev === 'reg'); for (const x of regs) regMs.push(x.ms);
    // gián đoạn: mỗi lần đăng ký ở RSU thứ hai trở đi
    for (let i = 1; i < regs.length; i++) {
      hand++;
      const lv = leaves.find(l => l.cb !== regs[i].cb && l.t <= regs[i].t + 1e9 && l.t >= regs[i - 1].t) || leaves[i - 1];
      const before = rx.filter(r => !r.dup && r.t <= Math.min(lv ? lv.t : regs[i].t, regs[i].t)).map(r => r.t);
      const after = rx.filter(r => !r.dup && r.t >= Math.min(lv ? lv.t : regs[i].t, regs[i].t)).map(r => r.t);
      if (before.length && after.length) gaps.push(Math.min(...after) - Math.max(...before));
    }
  }
  const m = end.metrics || {}; const sum = k => Object.values(m).reduce((s, x) => s + ((x && x.ops && x.ops[k]) || 0), 0);
  return { mob: st.mob, n: st.n, rsu: st.rsu, v: st.v, gap_m: st.d - st.c, bh: st.bh, lead: st.in && st.in.lead, plan: st.plan,
    loss: exp ? 1 - got / exp : NaN, dup: got ? dup / got : 0, d50: q(delay, 0.5), d95: q(delay, 0.95), d99: q(delay, 0.99),
    gap50: q(gaps, 0.5), gap95: q(gaps, 0.95), reg50: q(regMs, 0.5), reg95: q(regMs, 0.95), handovers: hand,
    rpc_per_ho: hand ? sum('RPC_NOTIFY') / hand : 0, lost_copies: sum('NOTIFY_LOST'), buffered: sum('NOTIFY_BUFFERED'), expected: exp };
}
const out = { runs: {}, agg: {} };
for (const dir of fs.readdirSync(R).filter(d => fs.statSync(path.join(R, d)).isDirectory() && d !== 'smoke')) {
  for (const f of fs.readdirSync(path.join(R, dir)).filter(f => f.endsWith('.jsonl'))) {
    const name = f.replace(/\.jsonl$/, ''); const m = name.match(/^(.*)-r(\d+b?)$/); if (!m) continue;
    if (['v1', 'lead', 'sumo'].includes(dir) && m[2] === '1') continue;   // thay bằng r1b
    const r = one(path.join(R, dir, f)); if (!r) continue;
    const key = `${dir}/${m[1]}`; (out.runs[key] = out.runs[key] || []).push({ run: m[2], ...r });
  }
}
const F = ['loss', 'dup', 'd50', 'd95', 'd99', 'gap50', 'gap95', 'reg50', 'reg95', 'rpc_per_ho', 'lost_copies', 'buffered'];
for (const [k, list] of Object.entries(out.runs)) { out.agg[k] = { runs: list.length }; for (const f of F) out.agg[k][f] = agg(list.map(x => x[f])); }
console.log(JSON.stringify(out, null, 1));
