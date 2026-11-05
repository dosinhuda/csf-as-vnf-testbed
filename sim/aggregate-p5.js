// SPDX-License-Identifier: AGPL-3.0-or-later
// Gộp kết quả bài báo 5 thành results/testbed-p5/aggregate-p5.json: agg[<khoá>][<trường>] = {mean, ci, n} (khoảng tin cậy 95% theo t),
// cùng dạng với aggregate-p4.json để công cụ điền số dùng được.
//   e3/<cấu hình>  từ results/testbed-p5/e3/*.json (bỏ hậu tố -r<k>)
//   e4/<cấu hình>  từ results/testbed-p5/e4/*.json
//   e1/<cấu hình>  từ results/testbed-p5/e1/*.json
// Dùng: node aggregate-p5.js
'use strict';
const fs = require('fs'); const path = require('path');
const R = path.join(__dirname, '..', 'results', 'testbed-p5');
const TQ = { 2: 12.71, 3: 4.303, 4: 3.182, 5: 2.776, 6: 2.571, 7: 2.447, 8: 2.365, 9: 2.306, 10: 2.262 };
const agg = v => { v = v.filter(Number.isFinite); const n = v.length; if (!n) return null; const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0; return { mean: +m.toPrecision(6), ci: +(n > 1 ? (TQ[n] || 1.96) * sd / Math.sqrt(n) : 0).toPrecision(4), n }; };
const out = { agg: {}, created: new Date().toISOString() };
const load = d => { const p = path.join(R, d); if (!fs.existsSync(p)) return []; return fs.readdirSync(p).filter(f => /-r\d+\.json$/.test(f)).map(f => { try { return JSON.parse(fs.readFileSync(path.join(p, f), 'utf8')); } catch { return null; } }).filter(Boolean); };
const group = (rows, f) => { const g = {}; for (const r of rows) { const k = r.name.replace(/-r\d+$/, ''); (g[k] = g[k] || []).push(f(r)); } return g; };
const put = (key, rows) => { out.agg[key] = { runs: rows.length }; for (const k of Object.keys(rows[0] || {})) out.agg[key][k] = agg(rows.map(r => r[k])); };
const cpu = (a, b, dur) => a && b && a.cpu && b.cpu ? 100 * ((b.cpu.user + b.cpu.system) - (a.cpu.user + a.cpu.system)) / 1e6 / dur : NaN;
const sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);

// E3
for (const [k, rows] of Object.entries(group(load('e3'), r => {
  const i0 = r.ipe0 || {}, i1 = r.ipe1 || {}, d = r.dur, ready = r.ready || {}, m = i1.m2m || {};
  const sent = i1.valuesSent ?? i1.valuesSent, vin = i1.valuesIn ?? i1.msgsIn, req = sum(m.req);
  const o = { values_in_s: vin / d, values_sent_s: sent / d, loss: vin ? 1 - sent / vin : NaN, coalesced_s: (i1.coalesced || 0) / d, failed: i1.failed || 0,
    req_per_value: sent ? req / sent : NaN, bytes_per_value: sent ? m.bytesOut / sent : NaN, kB_s: m.bytesOut / 1024 / d,
    ipe_p50: i1.ipe_ms_p50, ipe_p99: i1.ipe_ms_p99, e2e_p50: i1.e2e_ms_p50, e2e_p99: i1.e2e_ms_p99, req_ms_p50: m.lat_p50_ms, req_ms_p99: m.lat_p99_ms,
    ipe_cpu: cpu(i0, i1, d), ipe_rss: i1.rss_mb, cse_cpu: cpu(r.cse0, r.cse1, d), cse_rss: r.cse1 ? r.cse1.rss_mb : NaN,
    resources: ready.resources ?? i1.resources, setup_s: (ready.setup_ms ?? i1.setup_ms) / 1000, setup_req: ready.setupReq ?? i1.setupReq,
    errors5000: (m.rsc || {})[5000] || 0 };
  if (i1.polls !== undefined) Object.assign(o, { polls_s: i1.polls / d, updates_s: i1.updates / d, retrieves_s: i1.retrieves / d, poll_ms_p50: i1.poll_ms_p50 });
  return o;
}))) put(`e3/${k}`, rows);

// E4
for (const [k, rows] of Object.entries(group(load('e4'), r => {
  const c = r.cloud || {}, e = r.edge, d = r.dur, up = e ? e.upstream || {} : null;
  const loops = e ? e.loopLog || [] : c.loopLog || [];
  return { up_kB_s: (e ? up.bytesOut : c.bytesIn) / 1024 / d, up_req_s: e ? sum(up.req) / d : c.notifications / d, cloud_values_s: c.values / d,
    cloud_lat_p50: c.lat_ms_p50, cloud_lat_p99: c.lat_ms_p99, loops: loops.length, loop_fail: e ? e.loopFail : c.loopFail,
    loop_p50: e ? e.loop_ms_p50 : c.loop_ms_p50, loop_p99: e ? e.loop_ms_p99 : c.loop_ms_p99, device_writes: Array.isArray(r.writes) ? r.writes.length : NaN,
    nrmse: e ? e.db_nrmse : 0, nmax: e ? e.db_nmax : 0, alarms_s: e ? e.alarms / d : NaN, alarm_p50: e ? e.alarm_ms_p50 : NaN,
    db_fraction: e && e.samples ? e.dbSent / e.samples : 1, ipe_values_s: r.ipe ? r.ipe.valuesSent / d : NaN };
}))) put(`e4/${k}`, rows);

// E1
for (const [k, rows] of Object.entries(group(load('e1'), r => {
  const i = r.ipe || {}, d = r.dur, o = { e2e_p50: i.e2e_ms_p50, e2e_p99: i.e2e_ms_p99, ipe_p50: i.ipe_ms_p50 };
  if (r.act) Object.assign(o, { act_rsc_ok: (r.act.rsc || {})[2004] || 0, act_matched: r.act.matched, act_upd_p50: r.act.update_ms_p50, act_upd_p99: r.act.update_ms_p99, act_dev_p50: r.act.to_device_ms_p50, act_dev_p99: r.act.to_device_ms_p99, values_s: i.valuesSent / d });
  if (r.plant1) {
    const l1 = r.plant1.link || {}, l0 = (r.plant0 && r.plant0.link) || {}, gen = (l1.sent || 0) - (l0.sent || 0);
    Object.assign(o, { generated: gen, delivered_ipe: i.valuesSent, delivery: gen ? Math.min(1, i.valuesSent / gen) : NaN,
      collisions: ((l1.drop || {}).collision || 0) - ((l0.drop || {}).collision || 0), superseded: ((l1.drop || {}).superseded || 0) - ((l0.drop || {}).superseded || 0),
      loss: ((l1.drop || {}).loss || 0) - ((l0.drop || {}).loss || 0), msgs_s: i.msgsIn / d });
  }
  return o;
}))) put(`e1/${k}`, rows);

// E2 (ngoại tuyến): mỗi hạt giống là một lần
const E2F = path.join(R, 'e2.json');
if (fs.existsSync(E2F)) {
  const e2 = JSON.parse(fs.readFileSync(E2F, 'utf8'));
  for (const x of e2.lora) out.agg[`e2/lora-${x.N}-${x.sf}-${x.T}`] = { runs: x.ratio.length, ratio: agg(x.ratio), mJ: agg(x.mJperDelivered), years: { mean: x.years, ci: 0, n: 1 } };
  for (const x of e2.nbiot) out.agg[`e2/nbiot-${x.rai ? 'rai' : 'norai'}-${x.msgJ}-${x.T}`] = { runs: 1, ymin: { mean: x.yearsMin, ci: 0, n: 1 }, ymax: { mean: x.yearsMax, ci: 0, n: 1 } };
  for (const x of e2.sens) out.agg[`e2/sens-${x.param}-${x.rai ? 'rai' : 'norai'}`] = { runs: 1, lo: { mean: x['x0.5'], ci: 0, n: 1 }, mid: { mean: x.x1, ci: 0, n: 1 }, hi: { mean: x['x1.5'], ci: 0, n: 1 } };
}

// E5 và E6 (nhiều IPE, nhiều CSE)
const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const multi = r => {
  const ips = r.ipes || [], d = r.dur, g = ((r.plant1 || {}).mqtt || {}).generated - ((r.plant0 || {}).mqtt || {}).generated;
  const uniq = ips.reduce((a, i) => a + (i.uniqueAcked || 0), 0), sent = ips.reduce((a, i) => a + (i.valuesSent || 0), 0);
  const cses = r.cses || [];
  const o = { generated_s: g / d, delivered_s: uniq / d, loss: g ? Math.max(0, 1 - uniq / g) : NaN, dup: ips.reduce((a, i) => a + (i.dupAcked || 0), 0), failed: ips.reduce((a, i) => a + (i.failed || 0), 0),
    ipe_p50: Math.max(...ips.map(i => i.ipe_ms_p50 || 0)), ipe_p99: Math.max(...ips.map(i => i.ipe_ms_p99 || 0)), e2e_p50: Math.max(...ips.map(i => i.e2e_ms_p50 || 0)), e2e_p99: Math.max(...ips.map(i => i.e2e_ms_p99 || 0)),
    cse_cpu_max: cses.length ? Math.max(...cses.map((c, j) => { const c0 = (r.cses0 || [])[j]; return c0 && c0.cpu ? cpu(c0, c, d) : NaN; })) : NaN, sent_s: sent / d };
  if (r.fault) {   // thời gian phục hồi: từ lúc hết lỗi tới giây đầu tiên đạt 90% mức nền (trung vị số xác nhận mỗi giây trong 20s trước lỗi)
    const per = {}; for (const i of ips) for (const [s, c] of Object.entries(i.okPerSec || {})) per[s] = (per[s] || 0) + c;
    const f0 = Math.floor(r.fault[0] / 1000), f1 = r.fault[1] / 1000, base = med(Array.from({ length: 20 }, (_, k) => per[f0 - 20 + k] || 0));
    let rec = NaN; for (let s = Math.floor(f1); s < Math.floor(f1) + 60; s++) if ((per[s] || 0) >= 0.9 * base) { rec = Math.max(0, s - f1); break; }
    Object.assign(o, { recovery_s: rec, base_s: base, retried: ips.reduce((a, i) => a + (i.retried || 0), 0), recreated: ips.reduce((a, i) => a + (i.recreated || 0), 0) });
  }
  return o;
};
for (const d of ['e5', 'e6']) for (const [k, rows] of Object.entries(group(load(d), multi))) put(`${d}/${k}`, rows);

fs.writeFileSync(path.join(R, 'aggregate-p5.json'), JSON.stringify(out, null, 1));
console.log(Object.keys(out.agg).length, 'khoá');
