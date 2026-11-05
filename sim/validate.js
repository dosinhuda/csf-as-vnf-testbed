// SPDX-License-Identifier: AGPL-3.0-or-later
// Kiểm chứng lõi mô phỏng bằng công thức giải tích.
// V0: đường truyền ưu tiên không ngắt, đến Poisson, gói cố định (M/D/1 hai lớp, công thức Cobham).
// V1: nhóm máy chủ M/M/c (Erlang C).
'use strict';
const { Sim, Link, Pool } = require('./core');

function v0(rho, seed, dur = 2000) {
  const sim = new Sim(seed), rate = 1e6, size = 1000, S = size * 8 / rate;
  const link = new Link(sim, { rate, mode: 'prio', key: p => p.k, prioKeys: [0], buf: 1e9 });
  const lam = rho / S / 2;                     // hai lớp có cùng tốc độ đến
  const soj = [[], []];
  for (const k of [0, 1]) {
    const go = () => { const t0 = sim.now; link.in({ size, k, drop() {} }, () => { if (t0 > 100) soj[k].push(sim.now - t0); }); sim.after(sim.r.exp(1 / lam), go); };
    sim.after(sim.r.exp(1 / lam), go);
  }
  sim.run(dur);
  const W0 = 2 * lam * S * S / 2, s1 = lam * S, s2 = 2 * lam * S;
  const an = [W0 / (1 - s1) + S, W0 / ((1 - s1) * (1 - s2)) + S];
  const m = soj.map(a => a.reduce((x, y) => x + y, 0) / a.length);
  return { rho, sim: m, analytic: an, n: soj.map(a => a.length) };
}

function erlangC(c, a) {
  let sum = 0, term = 1;
  for (let k = 0; k < c; k++) { if (k > 0) term *= a / k; sum += term; }
  const last = term * a / c * (c / (c - a));
  return last / (sum + last);
}
function v1(c, rho, seed, dur = 2000) {
  const sim = new Sim(seed), mean = 0.001, lam = rho * c / mean;
  const pool = new Pool(sim, 'x', c, 1, 1e9); const soj = [];
  const go = () => { const t0 = sim.now; pool.submit(mean, () => { if (t0 > 100) soj.push(sim.now - t0); }); sim.after(sim.r.exp(1 / lam), go); };
  sim.after(sim.r.exp(1 / lam), go); sim.run(dur);
  const a = lam * mean, Wq = erlangC(c, a) * mean / (c - a);
  return { c, rho, sim: soj.reduce((x, y) => x + y, 0) / soj.length, analytic: Wq + mean, n: soj.length };
}

if (require.main === module) {
  const out = { v0: [], v1: [] };
  for (const rho of [0.5, 0.7, 0.9]) out.v0.push(v0(rho, 7));
  for (const [c, rho] of [[1, 0.7], [3, 0.7], [3, 0.9], [8, 0.9]]) out.v1.push(v1(c, rho, 11));
  const pct = (s, a) => ((s - a) / a * 100).toFixed(2) + '%';
  for (const r of out.v0) console.log(`V0 rho=${r.rho} cao: sim ${(r.sim[0] * 1e3).toFixed(3)} ms, giai tich ${(r.analytic[0] * 1e3).toFixed(3)} ms (${pct(r.sim[0], r.analytic[0])}); thap: sim ${(r.sim[1] * 1e3).toFixed(3)}, giai tich ${(r.analytic[1] * 1e3).toFixed(3)} (${pct(r.sim[1], r.analytic[1])})`);
  for (const r of out.v1) console.log(`V1 c=${r.c} rho=${r.rho}: sim ${(r.sim * 1e3).toFixed(4)} ms, Erlang C ${(r.analytic * 1e3).toFixed(4)} ms (${pct(r.sim, r.analytic)}), n=${r.n}`);
  require('fs').writeFileSync(__dirname + '/../results/sim/validation.json', JSON.stringify(out, null, 1));
}
module.exports = { v0, v1 };
