// SPDX-License-Identifier: AGPL-3.0-or-later
// Bộ điều khiển co giãn trước cho CSE tách CSF (bài báo 1). Viết cho Node 12 (máy lab).
// Mỗi TAU giây: đọc /metrics của từng CNF (số thao tác, p95 phục vụ, trễ sự kiện, hàng sự kiện evq của DMR), ước lượng
// tốc độ từng thao tác, dự báo cho chân trời H giây và đặt giới hạn CPU của mỗi CNF bằng thay đổi kích thước tại chỗ.
// Chế độ (--mode):
//   static   giữ giới hạn cố định (--static "regsec=0.2,subnot=1,...") suốt lần chạy (dự phòng tĩnh)
//   history  dự báo Holt (làm trơn hàm mũ hai tham số) từ tốc độ đo được, cộng cơ chế bảo vệ
//   hint     như history, cộng gợi ý của tầng dịch vụ: activityPatternElements (ape) của mọi AE, đọc qua Mca
//            (discovery ty=2 tại CSEBase rồi retrieve từng AE), số subscription của container dữ liệu (fan-out)
// Nhu cầu CPU của CNF g = tổng theo thao tác (tốc độ x thời gian CPU mỗi thao tác ở g, đo trên máy chủ, bảng VIII bài báo 3)
// chia cho mức sử dụng đích RHO. Cơ chế bảo vệ: p95 phục vụ vượt SLO của thao tác chính, hoặc evq vượt EVQ, thì nhân
// giới hạn hiện tại lên GUARD lần. Giảm giới hạn chỉ khi nhu cầu thấp hơn liên tục HOLD giây.
// --upf lo:hi  co giãn cả UPF (container bessd của pod upf-0, namespace aether-5gc): giới hạn CPU lo khi không có cửa sổ
//              khai báo nào trong LEAD giây tới, hi khi có (chế độ hint) hoặc khi tổng tốc độ CIN đo được vượt UPF_RATE (chế độ history).
//              BESS thăm dò liên tục nên giữ lõi bận bất kể tải; bóp nó khi rảnh giảm công suất, đổi lại tăng trễ gói.
// --misread    đọc dsi sai: chia cho tổng số giây của mọi cửa sổ trong 10 phút tới thay vì cho độ dài một cửa sổ
//              (một cách hiểu khác của dataSizeIndicator, dùng để đo hậu quả của định nghĩa chưa chặt).
// Dùng: node p1-controller.js --mode hint --cnf regsec=http://ip:9100,... --mca http://192.168.250.1:30083 --dur 70 --out ctrl.jsonl
'use strict';
const http = require('http'); const { execFile } = require('child_process'); const fs = require('fs');
const a = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) { const nx = av[i + 1]; a[av[i].slice(2)] = nx && !nx.startsWith('--') ? (i++, nx) : true; }
const MODE = a.mode || 'hint', TAU = +(a.tau || 0.5), H = +(a.h || 2), RHO = +(a.rho || 0.6), HOLD = +(a.hold || 5), EVQ = +(a.evq || 20), GUARD = +(a.guard || 2);
const LEAD = +(a.lead || 2);            // gợi ý được áp dụng sớm LEAD giây trước cửa sổ (thay đổi kích thước mất khoảng 0.33 s)
const out = fs.createWriteStream(a.out || 'ctrl.jsonl');
const CNF = {}; String(a.cnf).split(',').forEach(kv => { const p = kv.split('='); CNF[p[0]] = p[1]; });
// Giới hạn CPU mặc định (lõi) như bài báo 3 và trần mỗi CNF.
const BASE = { regsec: 0.2, subnot: 0.3, dmr: 0.3, dmg: 0.1, misc: 0.1 }, MAX = +(a.max || 2), MIN = 0.1;
// Thời gian CPU mỗi thao tác (giây) theo CNF, đo trên máy chủ (bài báo 3, bảng VIII, chế độ split).
const W = { regsec: { REG: 0.00067 }, dmr: { CIN: 0.00124, RET: 0.00032, DIS: 0.00056 }, subnot: { NOTIFY_SENT: 0.00140 }, misc: { DIS: 0.00227 } };
const SLO = { subnot: 50, dmr: 100, regsec: 100, misc: 200 };
const CS = 16;   // byte nội dung của một CIN do bộ sinh tải tạo

const kc = (args, cb) => execFile('kubectl', ['-n', 'onem2m'].concat(args), { encoding: 'utf8' }, (e, so) => cb(e, (so || '').trim()));
function getJSON(url, hdr) {
  return new Promise(res => {
    const u = new URL(url);
    http.get({ host: u.hostname, port: u.port, path: u.pathname + u.search, headers: hdr || {} }, r => { let b = ''; r.on('data', d => { b += d; }); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); }).on('error', () => res(null));
  });
}
const pods = {};
function podOf(app) { return new Promise(res => kc(['get', 'pod', '-l', `app=${app}`, '-o', 'jsonpath={.items[0].metadata.name}'], (e, s) => res(s))); }

// ---------- Gợi ý: đọc ape của các AE và đổi lịch thành cửa sổ tuyệt đối (ms) ----------
function expand(field, lo, hi) {   // "*", "a-b", "a,b,c" -> tập giá trị
  if (field === '*') { const r = []; for (let v = lo; v <= hi; v++) r.push(v); return r; }
  const r = [];
  field.split(',').forEach(p => { const m = p.split('-').map(Number); if (m.length === 2) { for (let v = m[0]; v <= m[1]; v++) r.push(v); } else r.push(m[0]); });
  return r;
}
// Các giây (epoch, giây) trong [from, to) khớp một dòng sce 7 trường theo UTC.
function matchSecs(sce, from, to) {
  const f = sce.trim().split(/\s+/); const S = new Set(expand(f[0], 0, 59)), Mi = new Set(expand(f[1], 0, 59)), Ho = new Set(expand(f[2], 0, 23)),
    D = new Set(expand(f[3], 1, 31)), Mo = new Set(expand(f[4], 1, 12)), Dw = new Set(expand(f[5], 0, 6)), Y = new Set(expand(f[6], 2000, 9999));
  const r = [];
  for (let t = Math.floor(from / 1000); t < to / 1000; t++) {
    const d = new Date(t * 1000);
    if (S.has(d.getUTCSeconds()) && Mi.has(d.getUTCMinutes()) && Ho.has(d.getUTCHours()) && D.has(d.getUTCDate()) && Mo.has(d.getUTCMonth() + 1) && Dw.has(d.getUTCDay()) && Y.has(d.getUTCFullYear())) r.push(t);
  }
  return r;
}
let hints = [];   // [{ae, secs:Set, rate (CIN/s trong cửa sổ), fan}]
async function loadHints() {
  const hdr = { 'X-M2M-Origin': 'CAdmin', 'X-M2M-RI': 'h', 'X-M2M-RVI': '3', Accept: 'application/json' };
  const l = await getJSON(`${a.mca}/cse-in?fu=1&ty=2`, hdr); const list = (l && l['m2m:uril']) || [];
  const now = Date.now(), res = [];
  for (const p of list) {
    const ae = await getJSON(`${a.mca}${p}`, hdr); const ape = ae && ae['m2m:ae'] && ae['m2m:ae'].ape; if (!ape) continue;
    const subs = await getJSON(`${a.mca}${p}/data?fu=1&ty=23&lim=100`, hdr);
    const fan = Math.max(1, ((subs && subs['m2m:uril']) || []).length);
    for (const ap of ape) {
      const secs = new Set(); ((ap.se && ap.se.sce) || []).forEach(s => matchSecs(s, now - 5000, now + 600000).forEach(t => secs.add(t)));
      if (!secs.size) continue;
      // độ dài một cửa sổ: số giây của dãy liên tục đầu tiên
      const arr = [...secs].sort((x, y) => x - y); let w = 1; while (w < arr.length && arr[w] === arr[0] + w) w++;
      res.push({ ae: p, secs, w, rate: (ap.dsi || 0) / CS / (a.misread ? secs.size : w), fan });
    }
  }
  hints = res;
  out.write(JSON.stringify({ t: now, ev: 'hints', n: res.length, hints: res.map(h => ({ ae: h.ae, w: h.w, rate: h.rate, fan: h.fan, first: Math.min(...h.secs) })) }) + '\n');
}
// Tốc độ CIN gợi ý cho thời điểm t (ms), gộp mọi AE; trả về {cin, notify}
function hintRate(t) {
  let cin = 0, notify = 0;
  for (const h of hints) for (let s = Math.floor((t) / 1000); s <= Math.floor((t + 1000 * LEAD) / 1000); s++) if (h.secs.has(s)) { cin += h.rate; notify += h.rate * h.fan; break; }
  return { cin, notify };
}

// ---------- Dự báo Holt theo từng (CNF, thao tác) ----------
const AL = 0.5, BE = 0.3; const holt = {};
function holtStep(k, x) { const s = holt[k]; if (!s) { holt[k] = { l: x, b: 0 }; return; } const l = AL * x + (1 - AL) * (s.l + s.b); s.b = BE * (l - s.l) + (1 - BE) * s.b; s.l = l; }
const holtF = (k, h) => { const s = holt[k]; return s ? Math.max(0, s.l + h * s.b) : 0; };

// ---------- Thay đổi kích thước ----------
const cur = {}, below = {}, busy = {};
function resize(app, cores, why) {
  cores = Math.min(MAX, Math.max(MIN, Math.ceil(cores * 20) / 20));
  if (busy[app] || Math.abs(cores - cur[app]) < 0.05) return;
  busy[app] = true; const t = Date.now(); const v = `${Math.round(cores * 1000)}m`;
  const patch = JSON.stringify({ spec: { containers: [{ name: 'cse', resources: { requests: { cpu: v }, limits: { cpu: v } } }] } });
  kc(['patch', 'pod', pods[app], '--subresource', 'resize', '--patch', patch], e => {
    busy[app] = false; out.write(JSON.stringify({ t, ev: 'resize', cnf: app, from: cur[app], to: cores, why, ms: Date.now() - t, err: e ? String(e.message).slice(0, 120) : undefined }) + '\n');
    if (!e) cur[app] = cores;
  });
}

// UPF: giới hạn và yêu cầu CPU của bessd đặt cùng một giá trị (yêu cầu không được lớn hơn giới hạn).
const UPF = a.upf ? String(a.upf).split(':').map(Number) : null, UPF_RATE = +(a['upf-rate'] || 40);
let upfCur = UPF ? UPF[1] : 0, upfBelow = 0, upfBusy = false;
function upfSet(v, why) {
  if (upfBusy || Math.abs(v - upfCur) < 0.05) return; upfBusy = true; const t = Date.now(); const s = `${Math.round(v * 1000)}m`;
  const patch = JSON.stringify({ spec: { containers: [{ name: 'bessd', resources: { requests: { cpu: s }, limits: { cpu: s } } }] } });
  execFile('kubectl', ['-n', 'aether-5gc', 'patch', 'pod', 'upf-0', '--subresource', 'resize', '--patch', patch], { encoding: 'utf8' }, e => {
    upfBusy = false; out.write(JSON.stringify({ t, ev: 'resize', cnf: 'upf', from: upfCur, to: v, why, ms: Date.now() - t, err: e ? String(e.message).slice(0, 120) : undefined }) + '\n');
    if (!e) upfCur = v;
  });
}
const last = {}; const t0 = Date.now(); const END = t0 + 1000 * +(a.dur || 70);
async function tick() {
  const t = Date.now();
  const m = {}; await Promise.all(Object.keys(CNF).map(async k => { m[k] = await getJSON(CNF[k] + '/metrics'); }));
  const rate = {};
  for (const k of Object.keys(m)) {
    if (!m[k]) continue; const ops = m[k].ops || {}; const prev = last[k] || {}; const dt = prev.t ? (m[k].t - prev.t) / 1000 : 0;
    rate[k] = {}; for (const op of Object.keys(W[k] || {})) { const r = dt > 0 ? Math.max(0, ((ops[op] || 0) - (prev.ops && prev.ops[op] || 0)) / dt) : 0; rate[k][op] = r; holtStep(`${k}|${op}`, r); }
    last[k] = { t: m[k].t, ops: Object.assign({}, ops) };
  }
  const hr = MODE === 'hint' ? hintRate(t) : { cin: 0, notify: 0 };
  const rec = { t, ev: 'tick', cnf: {} };
  for (const k of Object.keys(CNF)) {
    if (!m[k] || !W[k]) continue;
    let dem = 0;
    for (const op of Object.keys(W[k])) {
      let f = holtF(`${k}|${op}`, H);
      if (MODE === 'hint') { if (k === 'dmr' && op === 'CIN') f = Math.max(f, hr.cin); if (k === 'subnot') f = Math.max(f, hr.notify); }
      dem += f * W[k][op];
    }
    let want = Math.max(BASE[k], dem / RHO);
    const p95 = Math.max(m[k].served.p95 || 0, (m[k].lag || {}).p95 || 0), evq = m[k].evq || 0;
    let why = MODE;
    if (MODE !== 'static' && (p95 > SLO[k] || evq > EVQ)) { want = Math.max(want, cur[k] * GUARD); why = 'guard'; }
    if (k === 'subnot' && MODE !== 'static' && (m.dmr && (m.dmr.evq || 0) > EVQ)) { want = Math.max(want, cur[k] * GUARD); why = 'guard-evq'; }
    rec.cnf[k] = { r: rate[k], dem: +dem.toFixed(3), want: +want.toFixed(2), cur: cur[k], p95: +p95.toFixed(1), evq };
    if (MODE === 'static') continue;
    if (want > cur[k] + 0.05) { below[k] = 0; resize(k, want, why); }
    else if (want < cur[k] - 0.1) { below[k] = (below[k] || 0) + TAU; if (below[k] >= HOLD) { below[k] = 0; resize(k, want, 'down'); } }
    else below[k] = 0;
  }
  if (UPF) {
    const cinNow = Object.keys(rate).reduce((s, k) => s + ((rate[k] || {}).CIN || 0), 0);
    const hi = MODE === 'hint' ? hr.cin > 0 : cinNow > UPF_RATE;
    if (hi) { upfBelow = 0; upfSet(UPF[1], MODE); }
    else if (upfCur > UPF[0]) { upfBelow += TAU; if (upfBelow >= HOLD) { upfBelow = 0; upfSet(UPF[0], 'down'); } }
    rec.upf = upfCur;
  }
  rec.hint = hr; out.write(JSON.stringify(rec) + '\n');
}

(async () => {
  for (const k of Object.keys(CNF)) { pods[k] = await podOf(k); cur[k] = BASE[k]; }
  if (MODE === 'static') { String(a.static || '').split(',').filter(Boolean).forEach(kv => { const p = kv.split('='); if (pods[p[0]]) resize(p[0], +p[1], 'static'); }); }
  if (MODE === 'hint') { await loadHints(); setInterval(() => { loadHints(); }, 10000); }
  if (UPF) { upfCur = 4; upfSet(UPF[0], 'start'); }
  const loop = async () => { if (Date.now() > END) { setTimeout(() => process.exit(0), 1500); return; } const s = Date.now(); try { await tick(); } catch (e) { out.write(JSON.stringify({ t: s, ev: 'err', msg: String(e.message) }) + '\n'); } setTimeout(loop, Math.max(0, TAU * 1000 - (Date.now() - s))); };
  loop();
})();
