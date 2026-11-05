// SPDX-License-Identifier: AGPL-3.0-or-later
// Mô hình hệ thống CSF-as-VNF và các cấu hình so sánh B0, B1, B2, P.
// Mọi tham số ở PARAMS là giả định của mô phỏng, chưa hiệu chỉnh bằng đo đạc thật.
'use strict';
const { Sim, Delay, Link, Shaper, Meter, Pool, QuotaPool, send } = require('./core');

const PARAMS = {
  coreBudget: 8,                 // tổng số lõi CPU cho tầng dịch vụ oneM2M, như nhau ở mọi cấu hình
  fabricRate: 20e6,              // đường fabric chung tới cụm biên, mỗi chiều (bit/s)
  fabricBuf: 1000,               // bộ đệm fabric FIFO (gói)
  ran: [0.004, 0.002],           // trễ vô tuyến một chiều: 4 ms + đều(0, 2 ms)
  hop: [0.00025, 0.0001],        // một bước nhảy giữa hai CNF: 0,25 ms + đều(0, 0,1 ms)
  ingress: 0.00005,              // xử lý ở Mca/Mcc Ingress (chỉ ở cấu hình tách CSF)
  work: { REG: 0.002, DMR_C: 0.001, DMR_R: 0.0006, SUB: 0.0002, NOT: 0.0003, DMG: 0.001, DIS: 0.0015 },
  size: { REG: [600, 400], CIN: [1000, 200], RET: [300, 2000], DIS: [300, 800], NOTIFY: 500 },
  rate: { CIN: 50, RET: 20, REG: 1, DIS: 2 },   // yêu cầu/giây mỗi tenant ở tải danh định
  notifyProb: 0.3,
  // QER theo lớp cho cấu hình P (bit/s, [UL, DL]) và AMBR theo tenant cho B1 (= tổng các lớp).
  qer: { 0: [1e6, 1e6], 1: [0.5e6, 0.5e6], 2: [4e6, 2e6], 3: [0.2e6, 4e6] },
  shaperBuf: 200, shaperBurst: 10000,
  drrWeight: { 1: 2, 2: 6, 3: 1 },
  meterFactor: 1.25, meterBurst: 30000,
  // Mục tiêu SLA dùng để tính tỷ lệ vi phạm (giây).
  slo: { REG: 0.1, NOTIFY: 0.05, CIN: 0.1, RET: 0.1, DIS: 0.2 },
};

// Ánh xạ CSF sang CNF theo hai cách nhóm. perTenant: CNF có một bản cho mỗi tenant.
const GROUPING = {
  G5: { map: { REG: 'REGSEC', DMR: 'DMR', SUB: 'SUBNOT', NOT: 'SUBNOT', DMG: 'DMG', DIS: 'MISC' },
        perTenant: ['REGSEC', 'SUBNOT'], cores: { REGSEC: 2, SUBNOT: 2, DMR: 3, DMG: 0.5, MISC: 0.5 } },
  // TB: CSE tách CSF trên testbed (giai đoạn 2): năm CNF dùng chung cho mọi tenant, giới hạn CPU theo lõi (tổng 1 lõi).
  TB: { map: { REG: 'REGSEC', DMR: 'DMR', SUB: 'SUBNOT', NOT: 'SUBNOT', DMG: 'DMG', DIS: 'MISC' },
        perTenant: [], cores: { REGSEC: 0.2, SUBNOT: 0.3, DMR: 0.3, DMG: 0.1, MISC: 0.1 } },
  G17: { map: { REG: 'REG', DMR: 'DMR', SUB: 'SUB', NOT: 'NOT', DMG: 'DMG', DIS: 'DIS' },
         perTenant: ['REG', 'SUB', 'NOT'], cores: { REG: 2, SUB: 1, NOT: 1, DMR: 3, DMG: 0.5, DIS: 0.5 } },
};
// Lớp QoS của từng CNF (K = 4): 0 ưu tiên cao, 1 trung bình, 2 bảo đảm tốc độ, 3 nền.
const CLASS = { REGSEC: 0, SUBNOT: 0, REG: 0, SUB: 0, NOT: 0, MISC: 1, DIS: 1, DMR: 2, DMG: 3 };

class System {
  // cfg: 'B0' | 'B1' | 'B2' | 'P' | 'B3' (vòng 2: CSE nguyên khối với mạng như P); opt: { T, seed, grouping, params }
  constructor(cfg, opt) {
    this.cfg = cfg; this.T = opt.T; this.P = { ...PARAMS, ...(opt.params || {}) };
    this.sim = new Sim(opt.seed); this.grouping = GROUPING[opt.grouping || 'G5'];
    if (opt.cores) this.grouping = { ...this.grouping, cores: opt.cores };
    this.quota = !!opt.quota;
    // Hiệu chỉnh: workSplit là thời gian CPU mỗi bước khi tách CSF (đo được lớn hơn khi nguyên khối).
    this.split = cfg === 'B2' || cfg === 'P';
    this.qos = cfg === 'P' || cfg === 'B3';   // luật fabric theo lớp CSF (P, B3)
    this.W = this.split && this.P.workSplit ? this.P.workSplit : this.P.work;
    this.rec = []; this.bulk = []; this.ctl = []; this.warm = opt.warm || 0;
    this._buildNet(); this._buildCompute();
    // P.svcDet: thời gian xử lý tất định (hiệu chỉnh testbed); mặc định phân phối mũ như các kết quả mô phỏng trước.
    if (this.P.svcDet) for (const p of Object.values(this.pools)) p.det = true;
  }

  _buildNet() {
    const { sim, P, T, cfg } = this;
    this.ran = new Delay(sim, P.ran[0], P.ran[1]);
    const fab = mode => new Link(sim, { rate: P.fabricRate, buf: mode === 'fifo' ? P.fabricBuf : Math.floor(P.fabricBuf / 4), mode,
      key: mode === 'drr' ? (p => p.t) : (p => p.cls), prioKeys: mode === 'prio' ? [0] : [], weights: mode === 'prio' ? P.drrWeight : {} });
    const mode = cfg === 'B1' ? 'drr' : this.qos ? 'prio' : 'fifo';
    this.fabUL = fab(mode); this.fabDL = fab(mode);
    this.upfUL = []; this.upfDL = []; this.meterDL = [];
    for (let t = 0; t < T; t++) {
      if (cfg === 'B1') {
        const amb = d => Object.values(P.qer).reduce((s, r) => s + r[d], 0);
        this.upfUL.push(new Shaper(sim, amb(0), P.shaperBurst, P.shaperBuf * 2));
        this.upfDL.push(new Shaper(sim, amb(1), P.shaperBurst, P.shaperBuf * 2));
      } else if (this.qos) {
        const mk = d => [0, 1, 2, 3].map(k => new Shaper(sim, P.qer[k][d], P.shaperBurst, P.shaperBuf));
        this.upfUL.push(mk(0)); this.upfDL.push(mk(1));
        this.meterDL.push([0, 1, 2, 3].map(k => new Meter(sim, P.qer[k][1] * P.meterFactor, P.meterBurst)));
      }
    }
  }
  // Chuỗi chặng lên (thiết bị -> CSE) và xuống (CSE -> thiết bị) cho tenant t, lớp k.
  pathUL(t, k) {
    const s = [this.ran];
    if (this.cfg === 'B1') s.push(this.upfUL[t]); else if (this.qos) s.push(this.upfUL[t][k]);
    s.push(this.fabUL); return s;
  }
  pathDL(t, k) {
    const s = [];
    if (this.qos) s.push(this.meterDL[t][k]);
    s.push(this.fabDL);
    if (this.cfg === 'B1') s.push(this.upfDL[t]); else if (this.qos) s.push(this.upfDL[t][k]);
    s.push(this.ran); return s;
  }

  _buildCompute() {
    const { sim, P, T, cfg } = this;
    this.pools = {};
    if (cfg === 'B0' || cfg === 'B3') this.pools.CSE = new Pool(sim, 'CSE', P.coreBudget, 1);
    else if (cfg === 'B1') for (let t = 0; t < T; t++) this.pools['CSE' + t] = new Pool(sim, 'CSE' + t, Math.max(1, Math.round(P.coreBudget / T)), P.coreBudget / T / Math.max(1, Math.round(P.coreBudget / T)));
    else for (const [g, c] of Object.entries(this.grouping.cores)) {
      const per = this.grouping.perTenant.includes(g);
      // opt.quota: CNF một luồng có hạn mức CPU kiểu CFS (testbed); mặc định: nhóm máy chủ chạy chậm theo số lõi.
      const mk = (name, cores) => { if (this.quota) return new QuotaPool(sim, name, cores); const n = Math.max(1, Math.floor(cores)); return new Pool(sim, name, n, cores / n); };
      if (per) for (let t = 0; t < T; t++) this.pools[g + t] = mk(g + t, c / T);
      else this.pools[g] = mk(g, c);
    }
  }
  cnf(csf, t) {
    if (this.cfg === 'B0' || this.cfg === 'B3') return 'CSE';
    if (this.cfg === 'B1') return 'CSE' + t;
    const g = this.grouping.map[csf];
    return this.grouping.perTenant.includes(g) ? g + t : g;
  }
  cls(csf) { return this.split || this.qos ? CLASS[this.grouping.map[csf]] : 0; }

  // Chạy chuỗi CSF trên phía CSE. Nguyên khối: một công việc gộp, không có bước nhảy.
  // Tách CSF: mỗi CSF là một công việc trên CNF của nó, thêm trễ khi chuyển sang CNF khác.
  // from: CNF gọi chuỗi này (thông báo đi từ DMR sang SUB); không có from thì yêu cầu đi qua Ingress.
  chain(t, steps, done, fail, from) {
    if (!this.split) {
      const work = steps.reduce((s, [, w]) => s + w, 0);
      return this.pools[this.cnf(steps[0][0], t)].submit(work, done, fail);
    }
    if (!this.hopD) this.hopD = new Delay(this.sim, this.P.hop[0], this.P.hop[1]);
    const run = (i, prev) => {
      if (i === steps.length) return done();
      const [csf, w] = steps[i]; const c = this.cnf(csf, t);
      const go = () => this.pools[c].submit(w, () => run(i + 1, c), fail);
      if (prev && prev !== c) { this.hops = (this.hops || 0) + 1; this.hopD.in({}, go); } else go();
    };
    if (from) run(0, from); else this.sim.after(this.P.ingress, () => run(0, null));
  }

  record(type, t, t0, ok) { if (t0 >= this.warm) this.rec.push([type, t, ok ? this.sim.now - t0 : -1, t0]); }

  // Một yêu cầu oneM2M từ thiết bị: lên mạng, xử lý chuỗi CSF, phản hồi xuống.
  request(type, t, opts = {}) {
    const { P, W } = this; const t0 = this.sim.now;
    const spec = {
      REG: { csf: 'REG', sz: P.size.REG, steps: [['REG', W.REG]] },
      CIN: { csf: 'DMR', sz: [opts.cinSize || P.size.CIN[0], P.size.CIN[1]], steps: [['DMR', W.DMR_C]] },
      RET: { csf: 'DMR', sz: P.size.RET, steps: [['DMR', W.DMR_R]] },
      DIS: { csf: 'DIS', sz: P.size.DIS, steps: W.DIS_Q ? [['DIS', W.DIS], ['DMR', W.DIS_Q], ['DIS', 0]] : [['DIS', W.DIS]] },
    }[type];
    const k = this.cls(spec.csf);
    const cb = opts.cb || (() => {});
    const fail = () => { this.record(type, t, t0, false); cb(); };
    send(this.sim, this.pathUL(t, k), spec.sz[0], { t, cls: k }, () => {
      this.chain(t, spec.steps, () => {
        send(this.sim, this.pathDL(t, k), spec.sz[1], { t, cls: k }, () => { this.record(type, t, t0, true); cb(); }, fail);
        if (type === 'CIN' && this.sim.r.u() < P.notifyProb) this.notify(t, t0);
      }, fail);
    }, fail);
  }
  // Thông báo: SUB khớp đăng ký, NOT dựng và gửi thông báo xuống AE của cùng tenant.
  notify(t, t0) {
    const { P, W } = this; const k = this.cls('NOT');
    const fail = () => this.record('NOTIFY', t, t0, false);
    // W.EVT (chỉ khi tách CSF có hiệu chỉnh): DMR gửi sự kiện tài nguyên sau khi đã trả lời AE, tốn CPU của DMR.
    const steps = this.split && W.EVT ? [['DMR', W.EVT], ['SUB', W.SUB], ['NOT', W.NOT]] : [['SUB', W.SUB], ['NOT', W.NOT]];
    this.chain(t, steps, () => {
      send(this.sim, this.pathDL(t, k), P.size.NOTIFY, { t, cls: k }, () => this.record('NOTIFY', t, t0, true), fail);
    }, fail, this.split ? this.cnf('DMR', t) : null);
  }
  // Cập nhật phần mềm: DMG khởi tạo, sau đó một luồng tải xuống kiểu cửa sổ (giống TCP, cửa sổ cố định).
  swUpdate(t, bytes, win = 16, rto = 0.3) {
    const { sim, P } = this; const k = this.cls('DMG'); const t0 = sim.now;
    const npk = Math.ceil(bytes / 1400); let next = 0, acked = 0; const f = { t, t0, done: null, bytes };
    this.bulk.push(f);
    const path = this.pathDL(t, k);
    const sendPk = () => {
      if (next >= npk) return; next++;
      const go = () => send(sim, path, 1400, { t, cls: k }, () => {
        sim.after(P.ran[0], () => { if (++acked === npk) f.done = sim.now; else sendPk(); });
      }, () => sim.after(rto, go));
      go();
    };
    this.pools[this.cnf('DMG', t)].submit(this.W.DMG, () => { for (let i = 0; i < win; i++) sendPk(); });
  }

  // Sinh lưu lượng Poisson cho tenant t với hệ số tải mult theo loại thao tác, trong khoảng [from, to).
  poisson(type, t, rate, from, to, opts) {
    const { sim } = this; if (rate <= 0) return;
    const tick = () => { if (sim.now >= to) return; this.request(type, t, opts); sim.after(sim.r.exp(1 / rate), tick); };
    sim.at(from + sim.r.exp(1 / rate), tick);
  }
  // N luồng vòng kín (như bộ sinh tải trên testbed, kịch bản S2): mỗi luồng gửi yêu cầu kế tiếp khi yêu cầu trước xong;
  // yêu cầu không có phản hồi được coi là hết thời gian chờ sau timeout giây.
  closedLoop(type, t, N, from, to, timeout = 5) {
    const { sim } = this;
    const one = () => { if (sim.now >= to) return; let fin = false; const next = () => { if (!fin) { fin = true; one(); } };
      this.request(type, t, { cb: next }); sim.after(timeout, next); };
    for (let i = 0; i < N; i++) sim.at(from, one);
  }
  nominal(t, from, to, mult = {}) {
    for (const ty of ['CIN', 'RET', 'REG', 'DIS']) this.poisson(ty, t, this.P.rate[ty] * (mult[ty] || 1), from, to);
  }
}

module.exports = { System, PARAMS, GROUPING, CLASS };
