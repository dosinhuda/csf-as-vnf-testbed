// SPDX-License-Identifier: AGPL-3.0-or-later
// Bộ điều khiển co giãn trước, vòng 2 của bài báo 1 (dựa trên p1-controller.js). Viết cho Node 12 (máy lab).
// Thêm so với p1-controller.js:
//   - chi phí CPU mỗi thao tác đo sau khởi động (bài báo 3 vòng 3, results3/calib), bảng theo cấu hình --wtab split|pool|splitT|poolT;
//     CNF có thể là dmrsub (CSE gộp DMR và SUBNOT): nhận cả tốc độ CIN và tốc độ thông báo khai báo;
//   - --cs: kích thước nội dung một CIN (byte) dùng để đổi dsi thành tốc độ; --t0: mốc bắt đầu tải (epoch ms) của lần chạy;
//   - ba baseline mới:
//       cron      lịch tĩnh kiểu KEDA cron do người vận hành đặt: trong cửa sổ đã biết (--cron-win F:T giây từ t0, hoặc
//                 --cron-period P:W quanh mỗi bội số P giây theo đồng hồ) đặt giới hạn --cron-set (ví dụ dmr=1,subnot=1,misc=0.3),
//                 sớm --cron-lead giây; --cron-shift lệch lịch (giây) để mô phỏng lịch đặt sai giờ; ngoài cửa sổ trả về mặc định
//       vpa       theo mục tiêu sử dụng CPU (kiểu Vertical Pod Autoscaler lý tưởng): mỗi chu kỳ đo CPU đã dùng của CNF (cpu_ms trong
//                 /metrics), đặt giới hạn = dùng / RHO; không có dự báo, không có cơ chế bảo vệ
//       seasonal  Holt-Winters cộng tính theo mùa: --season S (giây) học trực tuyến trong lần chạy; hoặc --profile <ctrl.jsonl của
//                 lần chạy trước cùng kịch bản> làm thành phần mùa ("cùng giờ hôm qua"), dự báo = max(Holt, hồ sơ tại t + H)
//   - --noguard: tắt cơ chế bảo vệ (dùng cho phép thử độ nhạy);
//   - đo thời gian mỗi lần đọc khai báo (ms, số AE) để thử quy mô của bộ trích khai báo (E6); --conc số yêu cầu song song khi đọc AE.
//   - --wtab mono (thêm 2026-11-08, cấu hình B0P): một CNF tên mono là CSE nguyên khối (pod cse-mono), nhận cả CIN lẫn thông báo
//     khai báo; chi phí từ results3/calib/mono-c1.json (NOTIFY_SENT = CIN có subscription trừ CIN không subscription).
// Các chế độ cũ giữ nguyên ý nghĩa: static, history, hint (cùng tham số --tau --h --rho --hold --evq --guard --lead --max --misread).
// Dùng: node p1v2-controller.js --mode hint --wtab split --cnf regsec=http://ip:9100,... --mca http://192.168.250.1:30083 --t0 <ms> --dur 190 --out ctrl.jsonl
'use strict';
const http = require('http'); const { execFile } = require('child_process'); const fs = require('fs');
const a = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) { const nx = av[i + 1]; a[av[i].slice(2)] = nx && !nx.startsWith('--') ? (i++, nx) : true; }
const MODE = a.mode || 'hint', TAU = +(a.tau || 0.5), H = +(a.h || 2), RHO = +(a.rho || 0.6), HOLD = +(a.hold || 5), EVQ = +(a.evq || 20), GUARD = +(a.guard || 2);
const LEAD = +(a.lead || 2), CS = +(a.cs || 16), T0 = +(a.t0 || Date.now()), NOGUARD = !!a.noguard || MODE === 'vpa' || MODE === 'cron' || MODE === 'static';
const out = fs.createWriteStream(a.out || 'ctrl.jsonl');
const CNF = {}; String(a.cnf).split(',').forEach(kv => { const p = kv.split('='); CNF[p[0]] = p[1]; });
const BASE = { regsec: 0.2, subnot: 0.3, dmr: 0.3, dmg: 0.1, misc: 0.1, dmrsub: 0.6, mono: 1 }, MAX = +(a.max || 2), MIN = 0.1;
// Thời gian CPU mỗi thao tác (giây), trung vị 5 lần đo sau khởi động (bài báo 3 vòng 3, calib/*-c1.json).
// Với SUBNOT, NOTIFY_SENT gộp cả phần nhận sự kiện của một CIN có một subscription (0.25 + 0.35 ms ở split).
const WT = {
  split: { regsec: { REG: 0.00044 }, dmr: { CIN: 0.00050, RET: 0.00024, DIS: 0.00031 }, subnot: { NOTIFY_SENT: 0.00060 }, misc: { DIS: 0.00142 } },
  splitT: { regsec: { REG: 0.00044 }, dmr: { CIN: 0.00041, RET: 0.00022, DIS: 0.00025 }, subnot: { NOTIFY_SENT: 0.00048 }, misc: { DIS: 0.00064 } },
  pool: { regsec: { REG: 0.00038 }, dmrsub: { CIN: 0.00035, RET: 0.00022, DIS: 0.00028, NOTIFY_SENT: 0.00040 }, misc: { DIS: 0.00132 } },
  mono: { mono: { REG: 0.00034, CIN: 0.00033, RET: 0.00020, DIS: 0.00022, NOTIFY_SENT: 0.00038 } },
  poolT: { regsec: { REG: 0.00037 }, dmrsub: { CIN: 0.00036, RET: 0.00023, DIS: 0.00025, NOTIFY_SENT: 0.00029 }, misc: { DIS: 0.00063 } },
};
const W = WT[a.wtab || 'split'];
// Chi phí biên dưới tải so với đo một client (hệ số k của hiệu chỉnh hai mức tải, bài báo 3 vòng 3, calibration-vong3.json);
// DMRSUB lấy hệ số của DMR. --kfac 1 để dùng chi phí một client.
const KF = a.kfac ? { regsec: +a.kfac, subnot: +a.kfac, dmr: +a.kfac, misc: +a.kfac, dmrsub: +a.kfac, mono: +a.kfac } : { regsec: 2.4, subnot: 2.23, dmr: 2.4, misc: 1.3, dmrsub: 2.4, mono: 2.4 };
const SLO = { subnot: 50, dmr: 100, dmrsub: 50, regsec: 100, misc: 200, mono: 50 };

const kc = (args, cb) => execFile('kubectl', ['-n', 'onem2m'].concat(args), { encoding: 'utf8' }, (e, so) => cb(e, (so || '').trim()));
const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
function getJSON(url, hdr) {
  return new Promise(res => {
    const u = new URL(url);
    const r = http.get({ host: u.hostname, port: u.port, path: u.pathname + u.search, headers: hdr || {}, agent }, rs => { let b = ''; rs.on('data', d => { b += d; }); rs.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); });
    r.on('error', () => res(null)); r.setTimeout(5000, () => r.destroy());
  });
}
const pods = {};
function podOf(app) { return new Promise(res => kc(['get', 'pod', '-l', `app=${app}`, '-o', 'jsonpath={.items[0].metadata.name}'], (e, s) => res(s))); }

// ---------- Gợi ý từ ape (như p1-controller.js), đọc AE song song theo lô --conc ----------
function expand(field, lo, hi) {
  if (field === '*') { const r = []; for (let v = lo; v <= hi; v++) r.push(v); return r; }
  const r = [];
  field.split(',').forEach(p => { const m = p.split('-').map(Number); if (m.length === 2) { for (let v = m[0]; v <= m[1]; v++) r.push(v); } else r.push(m[0]); });
  return r;
}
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
let hints = [];
const CONC = +(a.conc || 8);
// Đọc tăng dần (sửa 2026-11-08): AE đã đọc mà không có ape thì không GET lại; làm mới toàn bộ mỗi --hint-refresh giây (mặc định 0 là tắt).
const NOAPE = new Set(); const HREF = 1000 * +(a["hint-refresh"] || 0); let lastFull = Date.now();
async function loadHints() {
  const t1 = Date.now();
  const hdr = { 'X-M2M-Origin': 'CAdmin', 'X-M2M-RI': 'h', 'X-M2M-RVI': '3', Accept: 'application/json' };
  const l = await getJSON(`${a.mca}/cse-in?fu=1&ty=2&lim=100000`, hdr); const list = (l && l['m2m:uril']) || [];
  if (HREF > 0 && Date.now() - lastFull > HREF) { NOAPE.clear(); lastFull = Date.now(); }
  const todo = list.filter(p => !NOAPE.has(p));
  const now = Date.now(), res = []; let i = 0;
  const worker = async () => {
    while (i < todo.length) {
      const p = todo[i++];
      const ae = await getJSON(`${a.mca}${p}`, hdr); const ape = ae && ae['m2m:ae'] && ae['m2m:ae'].ape; if (!ape) { if (ae && ae['m2m:ae']) NOAPE.add(p); continue; }
      const subs = await getJSON(`${a.mca}${p}/data?fu=1&ty=23&lim=100`, hdr);
      const fan = Math.max(1, ((subs && subs['m2m:uril']) || []).length);
      for (const ap of ape) {
        // Đọc lịch trong khoảng 10 phút trước và sau; mỗi dãy giây liên tục là một cửa sổ, tốc độ = dsi / (cỡ CIN x độ dài cả cửa sổ),
        // kể cả khi đọc lại giữa cửa sổ. Chỉ giữ cửa sổ chưa kết thúc.
        const all = new Set(); ((ap.se && ap.se.sce) || []).forEach(s => matchSecs(s, now - 600000, now + 600000).forEach(t => all.add(t)));
        const arr = [...all].sort((x, y) => x - y); const nowS = Math.floor(now / 1000) - 5;
        const fut = arr.filter(t => t >= nowS);
        for (let i0 = 0; i0 < arr.length;) {
          let i1 = i0; while (i1 + 1 < arr.length && arr[i1 + 1] === arr[i1] + 1) i1++;
          const w = i1 - i0 + 1;
          if (arr[i1] >= nowS) { const secs = new Set(arr.slice(i0, i1 + 1).filter(t => t >= nowS)); res.push({ ae: p, secs, w, rate: (ap.dsi || 0) / CS / (a.misread ? fut.length : w), fan }); }
          i0 = i1 + 1;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: CONC }, worker));
  hints = res;
  out.write(JSON.stringify({ t: now, ev: 'hints', n: res.length, aes: list.length, read: todo.length, ms: Date.now() - t1, hints: res.slice(0, 32).map(h => ({ ae: h.ae, w: h.w, rate: h.rate, fan: h.fan, first: Math.min(...h.secs) })) }) + '\n');
}
function hintRate(t) {
  let cin = 0, notify = 0;
  for (const h of hints) for (let s = Math.floor(t / 1000); s <= Math.floor((t + 1000 * LEAD) / 1000); s++) if (h.secs.has(s)) { cin += h.rate; notify += h.rate * h.fan; break; }
  return { cin, notify };
}

// ---------- Dự báo ----------
const AL = 0.5, BE = 0.3, GA = 0.3; const holt = {};
function holtStep(k, x) { const s = holt[k]; if (!s) { holt[k] = { l: x, b: 0 }; return; } const l = AL * x + (1 - AL) * (s.l + s.b); s.b = BE * (l - s.l) + (1 - BE) * s.b; s.l = l; }
const holtF = (k, h) => { const s = holt[k]; return s ? Math.max(0, s.l + h * s.b) : 0; };
// Holt-Winters cộng tính, mùa M = SEASON / TAU khe; khe theo thời gian đồng hồ để khớp tải dồn quanh bội số của chu kỳ.
const SEASON = +(a.season || 0), M = SEASON ? Math.round(SEASON / TAU) : 0; const hw = {};
const slotOf = t => Math.floor(t / (TAU * 1000)) % M;
function hwStep(k, x, t) {
  let s = hw[k]; if (!s) s = hw[k] = { l: x, b: 0, c: new Array(M).fill(0), n: 0 };
  const j = slotOf(t), c = s.c[j]; const l = AL * (x - c) + (1 - AL) * (s.l + s.b);
  s.b = BE * (l - s.l) + (1 - BE) * s.b; s.c[j] = GA * (x - l) + (1 - GA) * c; s.l = l; s.n++;
}
const hwF = (k, t, h) => { const s = hw[k]; if (!s) return 0; return Math.max(0, s.l + h * s.b + s.c[slotOf(t + h * 1000)]); };
// Hồ sơ "cùng giờ hôm qua": tốc độ đo được theo khe TAU kể từ t0 của lần chạy trước.
const PROF = {};
if (a.profile) {
  let pt0 = 0;
  for (const ln of fs.readFileSync(a.profile, 'utf8').split('\n')) {
    if (!ln) continue; let j; try { j = JSON.parse(ln); } catch (e) { continue; }
    if (j.ev === 'start') pt0 = j.t0;
    if (j.ev !== 'tick' || !pt0) continue;
    const slot = Math.round((j.t - pt0) / (TAU * 1000));
    for (const k of Object.keys(j.cnf || {})) for (const op of Object.keys(j.cnf[k].r || {})) { const key = `${k}|${op}`; (PROF[key] = PROF[key] || {})[slot] = j.cnf[k].r[op]; }
  }
}
const profF = (k, t, h) => { const p = PROF[k]; if (!p) return 0; const s = Math.round((t + h * 1000 - T0) / (TAU * 1000)); let v = 0; for (let d = -1; d <= 1; d++) v = Math.max(v, p[s + d] || 0); return v; };

// ---------- Lịch cron ----------
const CRON_SET = {}; String(a['cron-set'] || '').split(',').filter(Boolean).forEach(kv => { const p = kv.split('='); CRON_SET[p[0]] = +p[1]; });
const CLEAD = +(a['cron-lead'] || 2), CSHIFT = 1000 * +(a['cron-shift'] || 0);
function inCron(t) {
  const u = t + CLEAD * 1000 - CSHIFT;
  if (a['cron-win']) { const [F, T] = String(a['cron-win']).split(':').map(Number); return u >= T0 + F * 1000 && t - CSHIFT < T0 + T * 1000; }
  if (a['cron-period']) { const [P, Wd] = String(a['cron-period']).split(':').map(Number); const ph = ((u % (P * 1000)) + P * 1000) % (P * 1000); return ph < (Wd / 2 + CLEAD) * 1000 || ph >= P * 1000 - Wd * 500; }
  return false;
}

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

const last = {}; const END = Date.now() + 1000 * +(a.dur || 70);
async function tick() {
  const t = Date.now();
  const m = {}; await Promise.all(Object.keys(CNF).map(async k => { m[k] = await getJSON(CNF[k] + '/metrics'); }));
  const rate = {}, use = {};
  for (const k of Object.keys(m)) {
    if (!m[k]) continue; const ops = m[k].ops || {}; const prev = last[k] || {}; const dt = prev.t ? (m[k].t - prev.t) / 1000 : 0;
    use[k] = dt > 0 ? Math.max(0, (m[k].cpu_ms - prev.cpu) / 1000 / dt) : 0;
    rate[k] = {}; for (const op of Object.keys(W[k] || {})) { const r = dt > 0 ? Math.max(0, ((ops[op] || 0) - (prev.ops && prev.ops[op] || 0)) / dt) : 0; rate[k][op] = r; holtStep(`${k}|${op}`, r); if (M) hwStep(`${k}|${op}`, r, t); }
    last[k] = { t: m[k].t, ops: Object.assign({}, ops), cpu: m[k].cpu_ms };
  }
  const hr = MODE === 'hint' ? hintRate(t) : { cin: 0, notify: 0 };
  const cron = MODE === 'cron' ? inCron(t) : false;
  const rec = { t, ev: 'tick', cnf: {} };
  for (const k of Object.keys(CNF)) {
    if (!m[k] || !W[k]) continue;
    let dem = 0;
    for (const op of Object.keys(W[k])) {
      const key = `${k}|${op}`;
      let f = holtF(key, H);
      if (MODE === 'seasonal') f = Math.max(f, a.profile ? profF(key, t, H) : hwF(key, t, H));
      if (MODE === 'hint') {
        if ((k === 'dmr' || k === 'dmrsub' || k === 'mono') && op === 'CIN') f = Math.max(f, hr.cin);
        if ((k === 'subnot' || k === 'dmrsub' || k === 'mono') && op === 'NOTIFY_SENT') f = Math.max(f, hr.notify);
      }
      dem += f * W[k][op] * (KF[k] || 1);
    }
    let want = Math.max(BASE[k], dem / RHO), why = MODE;
    if (MODE === 'vpa') want = Math.max(BASE[k], (use[k] || 0) / RHO);
    if (MODE === 'cron') want = cron && CRON_SET[k] ? CRON_SET[k] : BASE[k];
    const p95 = Math.max((m[k].served || {}).p95 || 0, (m[k].lag || {}).p95 || 0), evq = m[k].evq || 0;
    if (!NOGUARD && (p95 > SLO[k] || evq > EVQ)) { want = Math.max(want, cur[k] * GUARD); why = 'guard'; }
    if (k === 'subnot' && !NOGUARD && (m.dmr && (m.dmr.evq || 0) > EVQ)) { want = Math.max(want, cur[k] * GUARD); why = 'guard-evq'; }
    rec.cnf[k] = { r: rate[k], use: +(use[k] || 0).toFixed(3), dem: +dem.toFixed(3), want: +want.toFixed(2), cur: cur[k], p95: +p95.toFixed(1), evq };
    if (MODE === 'static') continue;
    if (want > cur[k] + 0.05) { below[k] = 0; resize(k, want, why); }
    else if (want < cur[k] - 0.1) { below[k] = (below[k] || 0) + TAU; if (below[k] >= (MODE === 'cron' ? 0 : HOLD)) { below[k] = 0; resize(k, want, 'down'); } }
    else below[k] = 0;
  }
  rec.hint = hr; if (MODE === 'cron') rec.cron = cron; out.write(JSON.stringify(rec) + '\n');
}

(async () => {
  out.write(JSON.stringify({ t: Date.now(), ev: 'start', t0: T0, mode: MODE, wtab: a.wtab || 'split', rho: RHO, lead: LEAD, tau: TAU, h: H, season: SEASON, profile: a.profile || null }) + '\n');
  for (const k of Object.keys(CNF)) { pods[k] = await podOf(k === 'mono' ? 'cse-mono' : k); cur[k] = BASE[k]; }
  if (MODE === 'static') { String(a.static || '').split(',').filter(Boolean).forEach(kv => { const p = kv.split('='); if (pods[p[0]]) resize(p[0], +p[1], 'static'); }); }
  if (MODE === 'hint' || a['hints-only']) { const hl = async () => { const s0 = Date.now(); try { await loadHints(); } catch (e) { out.write(JSON.stringify({ t: s0, ev: 'err', msg: 'hints ' + String(e.message) }) + '\n'); } setTimeout(hl, Math.max(0, 10000 - (Date.now() - s0))); }; await hl(); }
  const loop = async () => { if (Date.now() > END) { setTimeout(() => process.exit(0), 1500); return; } const s = Date.now(); try { await tick(); } catch (e) { out.write(JSON.stringify({ t: s, ev: 'err', msg: String(e.message) }) + '\n'); } setTimeout(loop, Math.max(0, TAU * 1000 - (Date.now() - s))); };
  loop();
})();
