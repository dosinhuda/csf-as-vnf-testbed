// SPDX-License-Identifier: AGPL-3.0-or-later
// Lõi mô phỏng sự kiện rời rạc cho CSF-as-VNF.
// Đơn vị thời gian: giây. Kích thước: byte. Tốc độ: bit/giây.
'use strict';

// Bộ sinh số ngẫu nhiên có hạt giống (mulberry32), để mỗi lần chạy lặp lại được.
function rng(seed) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { u, exp: mean => -mean * Math.log(1 - u()), uni: (lo, hi) => lo + (hi - lo) * u() };
}

// Hàng sự kiện dạng heap nhị phân, sắp theo (thời gian, thứ tự chèn).
class Sim {
  constructor(seed) { this.now = 0; this.h = []; this.seq = 0; this.r = rng(seed); this.events = 0; }
  at(t, fn) { this._push([t, this.seq++, fn]); }
  after(d, fn) { this.at(this.now + d, fn); }
  _push(x) {
    const h = this.h; h.push(x); let i = h.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (lt(h[p], x)) break; h[i] = h[p]; i = p; }
    h[i] = x;
  }
  _pop() {
    const h = this.h, top = h[0], last = h.pop();
    if (h.length) {
      let i = 0; const n = h.length;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && lt(h[c + 1], h[c])) c++;
        if (lt(last, h[c])) break;
        h[i] = h[c]; i = c;
      }
      h[i] = last;
    }
    return top;
  }
  run(until) {
    while (this.h.length && this.h[0][0] <= until) { const [t, , fn] = this._pop(); this.now = t; this.events++; fn(); }
    this.now = until;
  }
}
const lt = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

const MTU = 1400;

// Trễ cố định cộng nhiễu đều (dùng cho đoạn vô tuyến và bước nhảy giữa các CNF).
class Delay {
  constructor(sim, base, jitter) { this.sim = sim; this.base = base; this.jitter = jitter; }
  in(p, next) { this.sim.after(this.base + this.sim.r.u() * this.jitter, () => next(p)); }
}

// Đường truyền có bộ lập lịch. mode: 'fifo' | 'drr' | 'prio' (ưu tiên tuyệt đối cho prioKeys, DRR cho phần còn lại).
class Link {
  constructor(sim, o) {
    Object.assign(this, { sim, rate: o.rate, mode: o.mode || 'fifo', key: o.key || (() => 0), buf: o.buf || 1000,
      weights: o.weights || {}, prioKeys: new Set(o.prioKeys || []), quantum: o.quantum || 1500 });
    this.q = new Map(); this.order = []; this.deficit = new Map(); this.busy = false; this.rr = 0;
    this.sentBytes = 0; this.drops = 0; this.busyTime = 0;
  }
  in(p, next) {
    const k = this.mode === 'fifo' ? 0 : this.key(p);
    if (!this.q.has(k)) { this.q.set(k, []); this.order.push(k); this.deficit.set(k, 0); }
    const q = this.q.get(k);
    if (q.length >= this.buf) { this.drops++; p.drop(); return; }
    q.push([p, next]);
    if (!this.busy) this._serve();
  }
  _pick() {
    if (this.mode === 'fifo') { const q = this.q.get(0); return q && q.length ? q : null; }
    for (const k of this.order) if (this.prioKeys.has(k) && this.q.get(k).length) return this.q.get(k);
    const ks = this.order.filter(k => !this.prioKeys.has(k));
    const any = ks.some(k => this.q.get(k).length);
    if (!any) return null;
    // DRR: đi vòng các hàng, cộng quantum theo trọng số cho tới khi gói đầu hàng đủ hạn mức.
    for (let guard = 0; guard < 10000; guard++) {
      const k = ks[this.rr % ks.length]; const q = this.q.get(k);
      if (!q.length) { this.deficit.set(k, 0); this.rr++; continue; }
      const need = q[0][0].size;
      if (this.deficit.get(k) >= need) { this.deficit.set(k, this.deficit.get(k) - need); return q; }
      this.deficit.set(k, this.deficit.get(k) + this.quantum * (this.weights[k] || 1)); this.rr++;
    }
    return null;
  }
  _serve() {
    const q = this._pick();
    if (!q) { this.busy = false; return; }
    this.busy = true;
    const [p, next] = q.shift();
    const tx = p.size * 8 / this.rate;
    this.busyTime += tx;
    this.sim.after(tx, () => { this.sentBytes += p.size; next(p); this._serve(); });
  }
}

// Bộ định dạng lưu lượng kiểu token bucket có hàng đợi (mô hình QER/AMBR trong UPF).
class Shaper {
  constructor(sim, rate, burst, buf) { Object.assign(this, { sim, rate, burst, buf }); this.tokens = burst; this.t = 0; this.q = []; this.wait = false; this.drops = 0; }
  _fill() { this.tokens = Math.min(this.burst, this.tokens + (this.sim.now - this.t) * this.rate / 8); this.t = this.sim.now; }
  in(p, next) {
    if (this.q.length >= this.buf) { this.drops++; p.drop(); return; }
    this.q.push([p, next]); if (!this.wait) this._go();
  }
  _go() {
    this._fill();
    // Dung sai 1 byte để sai số dấu phẩy động không tạo vòng hẹn lại với độ trễ bằng 0.
    while (this.q.length && this.tokens + 1 >= this.q[0][0].size) { const [p, n] = this.q.shift(); this.tokens -= p.size; n(p); }
    if (this.q.length) { this.wait = true; this.sim.after(Math.max(1e-7, (this.q[0][0].size - this.tokens) * 8 / this.rate), () => this._go()); }
    else this.wait = false;
  }
}

// Meter (policer) token bucket: gói vượt hạn mức bị hủy (màu đỏ).
class Meter {
  constructor(sim, rate, burst) { Object.assign(this, { sim, rate, burst }); this.tokens = burst; this.t = 0; this.drops = 0; }
  in(p, next) {
    this.tokens = Math.min(this.burst, this.tokens + (this.sim.now - this.t) * this.rate / 8); this.t = this.sim.now;
    if (this.tokens >= p.size) { this.tokens -= p.size; next(p); } else { this.drops++; p.drop(); }
  }
}

// Nhóm máy chủ xử lý (một CNF hoặc một CSE nguyên khối): c máy chủ, tốc độ speed, hàng FIFO.
class Pool {
  constructor(sim, name, servers, speed, qmax = 20000) {
    Object.assign(this, { sim, name, servers, speed, qmax }); this.busy = 0; this.q = []; this.workDone = 0; this.rejects = 0; this.pending = [];
  }
  submit(work, done, fail) {
    if (this.q.length >= this.qmax) { this.rejects++; fail && fail(); return; }
    this.q.push([work, done, this.sim.now]); this._go();
  }
  addServers(n) { this.servers += n; this._go(); }
  setSpeed(s) { this.speed = s; }
  _go() {
    while (this.busy < this.servers && this.q.length) {
      const [work, done] = this.q.shift(); this.busy++;
      const s = this.det ? work / this.speed : this.sim.r.exp(work / this.speed); this.workDone += s;
      this.sim.after(s, () => { this.busy--; done(); this._go(); });
    }
  }
}

// Nhóm một máy chủ có hạn mức CPU kiểu CFS (bài báo 3, hiệu chỉnh giai đoạn 2): chạy hết tốc độ cho tới khi dùng hết
// quota*period giây CPU trong chu kỳ hiện tại, phần còn lại chờ sang chu kỳ sau (period mặc định 0,1 s như Linux).
class QuotaPool {
  constructor(sim, name, quota, period = 0.1, qmax = 20000) {
    Object.assign(this, { sim, name, quota, period, qmax }); this.servers = 1; this.speed = 1; this.q = []; this.busy = 0; this.workDone = 0; this.rejects = 0; this.pIdx = -1; this.used = 0;
  }
  submit(work, done, fail) { if (this.q.length >= this.qmax) { this.rejects++; fail && fail(); return; } this.q.push([work, done]); this._go(); }
  setQuota(q) { this.quota = q; }
  addServers() {}
  // Thời điểm xong một việc cần s giây CPU, bắt đầu lúc t, theo hạn mức của từng chu kỳ.
  _finish(t, s) {
    for (;;) {
      const k = Math.floor(t / this.period + 1e-9); if (k !== this.pIdx) { this.pIdx = k; this.used = 0; }
      const avail = Math.max(0, this.quota * this.period - this.used);
      const left = (k + 1) * this.period - t;
      const run = Math.min(avail, left, s);
      this.used += run; s -= run; t += run;
      if (s <= 1e-12) return t;
      if (run < left) t = (k + 1) * this.period;   // hết hạn mức: chờ sang chu kỳ sau
    }
  }
  _go() {
    if (this.busy || !this.q.length) return;
    const [work, done] = this.q.shift(); this.busy = 1;
    const s = this.det ? work : this.sim.r.exp(work); this.workDone += s;
    const end = this._finish(this.sim.now, s);
    this.sim.after(end - this.sim.now, () => { this.busy = 0; done(); this._go(); });
  }
}

// Gửi một thông điệp qua chuỗi chặng: chia thành gói MTU; thông điệp tới nơi khi gói cuối tới; mất một gói là mất thông điệp.
function send(sim, stages, size, meta, onArrive, onLost) {
  const n = Math.max(1, Math.ceil(size / MTU));
  let left = n, lost = false;
  for (let i = 0; i < n; i++) {
    const p = { size: i < n - 1 ? MTU : size - MTU * (n - 1) || Math.min(size, MTU), ...meta };
    p.drop = () => { if (!lost) { lost = true; onLost && onLost(); } };
    hop(p, stages, 0, () => { if (!lost && --left === 0) onArrive(); });
  }
}
function hop(p, stages, i, fin) { if (i === stages.length) return fin(p); stages[i].in(p, q => hop(q, stages, i + 1, fin)); }

module.exports = { Sim, rng, Delay, Link, Shaper, Meter, Pool, QuotaPool, send, hop, MTU };
