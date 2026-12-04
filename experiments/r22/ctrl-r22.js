// SPDX-License-Identifier: AGPL-3.0-or-later
// R22 (bài 3): bộ điều khiển chia lại quota CPU giữa DMR và SUBNOT trong một tổng cố định (mặc định 0,6 lõi).
// Mỗi --chu-ky ms (500) đọc cpu.stat của cgroup hai pod trên máy chủ: u = CPU đã dùng (lõi), θ = tỉ lệ chu kỳ bị bóp quota.
// Nhu cầu d = u·(1 + θ), làm trơn d ← α·d + (1−α)·d_cũ (α = 0,5). Quota đích q_x = C·d_x/(d_dmr + d_subnot), kẹp trong
// [q_min, C − q_min], làm tròn bước 0,05; chỉ đổi khi có bên bị bóp ít nhất --th-min (0,1) số chu kỳ, lệch ít nhất một bước và cách
// lần đổi trước ít nhất --giu ms (1000).
// Đổi bằng in-place resize (giảm bên kia trước, rồi tăng). Ghi thêm hàng đợi sự kiện của DMR (evqMax qua /metrics) để đối chiếu.
// Dùng: node ctrl-r22.js --dmr-uid <uid> --sub-uid <uid> --dmr-pod <tên> --sub-pod <tên> --dmr-url http://ip:9100 --dur 185 --out ctrl.jsonl
'use strict';
const fs = require('fs'), http = require('http'), { execFileSync } = require('child_process');
const a = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i += 2) a[av[i].replace(/^--/, '')] = av[i + 1];
const TH_MIN = +(a['th-min'] || 0.1), C = +(a.tong || 0.6), QMIN = +(a['q-min'] || 0.1), STEP = 0.05, P = +(a['chu-ky'] || 500), HOLD = +(a.giu || 1000), AL = 0.5;
const out = fs.createWriteStream(a.out || 'ctrl.jsonl'); const end = Date.now() + 1000 * +(a.dur || 185);
const cg = uid => { const d = '/sys/fs/cgroup/kubepods.slice'; const n = `kubepods-pod${uid.replace(/-/g, '_')}.slice`;
  for (const p of [`${d}/${n}`, `${d}/kubepods-burstable.slice/kubepods-burstable-pod${uid.replace(/-/g, '_')}.slice`]) if (fs.existsSync(p + '/cpu.stat')) return p; throw new Error('không thấy cgroup ' + uid); };
const X = { dmr: { cg: cg(a['dmr-uid']), pod: a['dmr-pod'], q: 0.3 }, subnot: { cg: cg(a['sub-uid']), pod: a['sub-pod'], q: 0.3 } };
const stat = p => Object.fromEntries(fs.readFileSync(p + '/cpu.stat', 'utf8').trim().split('\n').map(l => l.split(' ')).map(([k, v]) => [k, +v]));
const evq = () => new Promise(r => { http.get(a['dmr-url'] + '/metrics', s => { let b = ''; s.on('data', d => b += d); s.on('end', () => { try { r(JSON.parse(b).evqMax); } catch (e) { r(null); } }); }).on('error', () => r(null)).setTimeout(300, function () { this.destroy(); }); });
const resize = (x, q) => { const t = Date.now(); const m = `${Math.round(q * 1000)}m`;
  execFileSync('kubectl', ['-n', 'onem2m', 'patch', 'pod', X[x].pod, '--subresource', 'resize', '--patch', JSON.stringify({ spec: { containers: [{ name: 'cse', resources: { requests: { cpu: m }, limits: { cpu: m } } }] } })], { stdio: 'ignore' });
  X[x].q = q; return Date.now() - t; };
let last = 0; for (const x in X) { X[x].s = stat(X[x].cg); X[x].d = null; }
(async function loop() {
  while (Date.now() < end) {
    const t = Date.now(); await new Promise(r => setTimeout(r, P));
    const e = await evq(); const row = { t: Date.now(), evq: e };
    for (const x in X) { const s = stat(X[x].cg), o = X[x].s; X[x].s = s;
      const dt = (s.usage_usec - o.usage_usec) / 1e6, dur = (Date.now() - t) / 1000, per = s.nr_periods - o.nr_periods;
      const u = dt / dur, th = per > 0 ? (s.nr_throttled - o.nr_throttled) / per : 0, d = u * (1 + th);
      X[x].d = X[x].d === null ? d : AL * d + (1 - AL) * X[x].d; row[x] = { u: +u.toFixed(3), th: +th.toFixed(2), d: +X[x].d.toFixed(3), q: X[x].q }; }
    const sum = X.dmr.d + X.subnot.d;
    const ep = Math.max(row.dmr.th, row.subnot.th);   // vùng chết: chỉ chia lại khi có bên bị bóp quota ít nhất TH_MIN chu kỳ
    if (sum > 0.02 && ep >= TH_MIN && Date.now() - last >= HOLD) {
      let qd = Math.round(Math.min(C - QMIN, Math.max(QMIN, C * X.dmr.d / sum)) / STEP) * STEP; qd = +qd.toFixed(2); const qs = +(C - qd).toFixed(2);
      if (Math.abs(qd - X.dmr.q) >= STEP - 1e-9) {
        const [lo, hi] = qd < X.dmr.q ? [['dmr', qd], ['subnot', qs]] : [['subnot', qs], ['dmr', qd]];
        row.doi = { dmr: qd, subnot: qs, ms: [resize(...lo), resize(...hi)] }; last = Date.now();
      }
    }
    out.write(JSON.stringify(row) + '\n');
  }
  out.end();
})();
