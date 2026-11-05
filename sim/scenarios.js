// SPDX-License-Identifier: AGPL-3.0-or-later
// Các kịch bản đánh giá theo mục V.C của bài báo. Mỗi hàm chạy một lần (một cấu hình, một hạt giống) và trả về bản ghi thô.
'use strict';
const { System } = require('./model');
const rules = require('./rules');

const T = 4;

// S1: tải danh định.
function S1(cfg, seed, grouping = 'G5', mult = {}) {
  const s = new System(cfg, { T, seed, grouping, warm: 5 });
  for (let t = 0; t < T; t++) s.nominal(t, 0, 40, mult);
  s.sim.run(41); return s;
}
// S2: tenant 0 gửi dồn dữ liệu (CIN gấp 60 lần) từ giây 10, vượt SLA của nó.
function S2(cfg, seed) {
  const s = new System(cfg, { T, seed, warm: 10 });
  for (let t = 0; t < T; t++) s.nominal(t, 0, 40);
  s.poisson('CIN', 0, s.P.rate.CIN * 59, 10, 40);
  s.sim.run(41); return s;
}
// S3: cập nhật phần mềm hàng loạt cho tenant 0 và 1 (mỗi tenant 20 luồng, 1 MB mỗi luồng) từ giây 10,
// cùng lúc với thông báo khẩn của mọi tenant.
function S3(cfg, seed) {
  const s = new System(cfg, { T, seed, warm: 10 });
  for (let t = 0; t < T; t++) s.nominal(t, 0, 70);
  s.sim.at(10, () => { for (const t of [0, 1]) for (let i = 0; i < 20; i++) s.swUpdate(t, 1e6); });
  s.sim.run(71); return s;
}
// S4: tải DMR tăng 25 lần (CIN 200 byte) ở mọi tenant trong [15, 45). Bộ điều khiển vòng kín kiểm tra p95 của CIN
// mỗi giây; vượt mục tiêu thì thêm 3 lõi cho CNF DMR (tách CSF) hoặc cho CSE (nguyên khối).
// Giả định thời gian khởi động: CNF DMR 3 s, CSE nguyên khối 8 s. Cấu hình P cần thêm thời gian hội tụ rule.
// Tenant ở S4 có hồ sơ SLA gấp 3 (QER và AMBR nhân 3) để đợt tăng tải nằm trong SLA: kịch bản đo việc mở rộng, không đo việc áp SLA.
function S4(cfg, seed, ruleMode = 'agg') {
  const { PARAMS } = require('./model');
  const qer = Object.fromEntries(Object.entries(PARAMS.qer).map(([k, v]) => [k, v.map(x => x * 3)]));
  const s = new System(cfg, { T, seed, warm: 5, params: { qer } });
  for (let t = 0; t < T; t++) { s.nominal(t, 0, 60); s.poisson('CIN', t, s.P.rate.CIN * 24, 15, 45, { cinSize: 200 }); }
  const start = s.split ? 3 : 8;
  const conv = cfg === 'P' ? rules.convergence(T, ruleMode) : 0;
  let scaled = false; let mark = 0;
  const tick = () => {
    const now = s.sim.now;
    const win = [];
    for (let i = mark; i < s.rec.length; i++) if (s.rec[i][0] === 'CIN' && s.rec[i][2] >= 0) win.push(s.rec[i][2]);
    mark = s.rec.length;
    win.sort((a, b) => a - b);
    const p95 = win.length ? win[Math.floor(0.95 * (win.length - 1))] : 0;
    s.ctl.push({ t: now, p95, n: win.length });
    if (!scaled && p95 > s.P.slo.CIN) {
      scaled = true; s.scaleAt = { detect: now, ready: now + start + conv, start, conv };
      s.sim.after(start + conv, () => {
        if (cfg === 'B1') for (let t = 0; t < T; t++) s.pools['CSE' + t].addServers(1);
        else if (cfg === 'B0') s.pools.CSE.addServers(3);
        else s.pools.DMR.addServers(3);
      });
    }
    if (now < 59) s.sim.after(1, tick);
  };
  s.sim.at(6, tick);
  s.sim.run(61); return s;
}
// S5: số rule và thời gian hội tụ theo số tenant (giải tích, sinh bằng Algorithm 1).
function S5(Ts = [2, 4, 8, 16, 32, 64, 128]) {
  return Ts.map(T => {
    const t = rules.mkTenants(T);
    const a = rules.count(rules.aggregated(t)), n = rules.count(rules.naive(t));
    return { T, agg: a, naive: n, convAgg: rules.convergence(T, 'agg'), convNaive: rules.convergence(T, 'naive') };
  });
}

module.exports = { S1, S2, S3, S4, S5, T };
