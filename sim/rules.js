// SPDX-License-Identifier: AGPL-3.0-or-later
// Algorithm 1 (sinh rule gộp theo lớp) và phương án ngây thơ theo từng CSF.
// Dùng chung cho mô phỏng (đếm rule, thời gian hội tụ) và bộ triển khai (xuất cấu hình).
'use strict';

// 17 CSF của TS-0001 và lớp QoS ban đầu (Bảng II): 0 cao, 1 trung bình, 2 bảo đảm tốc độ, 3 nền.
const CSFS = {
  REG: 0, SEC: 0, SUB: 0, NOT: 0,
  DMR: 2, CMDH: 1, DIS: 1, GMG: 1, LOC: 1, NSE: 1, SCA: 1, SEMANTICS: 1, TMG: 1, TM: 1,
  DMG: 3, ASM: 3, SCM: 3,
};
const PROFILE = {   // hồ sơ QoS theo lớp: tốc độ tối đa UL/DL (bit/s), DSCP, hàng đợi fabric
  0: { mbr: [1e6, 1e6], dscp: 46, queue: 0 },
  1: { mbr: [0.5e6, 0.5e6], dscp: 26, queue: 1 },
  2: { mbr: [4e6, 2e6], dscp: 18, queue: 2 },
  3: { mbr: [0.2e6, 4e6], dscp: 8, queue: 3 },
};

// tenants: [{ id, sla (hệ số nhân hồ sơ), vni, dnn, slice }]; ports: csf -> cổng của CNF chứa CSF đó.
function aggregated(tenants, csfs = CSFS, ports = defaultPorts(csfs)) {
  const P = [], F = [];
  for (const t of tenants) {
    P.push({ type: 'FAR', id: `far-n6-${t.id}`, vni: t.vni }, { type: 'FAR', id: `far-an-${t.id}` });
    for (const k of [...new Set(Object.values(csfs))].sort()) {
      const S = [...new Set(Object.keys(csfs).filter(c => csfs[c] === k).map(c => ports[c]))].sort((a, b) => a - b);
      if (!S.length) continue;
      const q = { id: `qer-${t.id}-c${k}`, mbrUL: PROFILE[k].mbr[0] * t.sla, mbrDL: PROFILE[k].mbr[1] * t.sla };
      P.push({ type: 'PDR', dir: 'UL', tenant: t.id, cls: k, sdf: S, qer: q.id, far: `far-n6-${t.id}` },
             { type: 'PDR', dir: 'DL', tenant: t.id, cls: k, sdf: S, qer: q.id, far: `far-an-${t.id}` },
             { type: 'QER', ...q });
      F.push({ match: { vni: t.vni, dscp: PROFILE[k].dscp }, queue: PROFILE[k].queue, meter: `m-${t.id}-c${k}`,
               meterRate: PROFILE[k].mbr[1] * t.sla * 1.25 });
    }
  }
  return { P, F };
}
// Phương án ngây thơ: mỗi CSF của mỗi tenant có PDR UL, PDR DL, QER và mục fabric riêng.
function naive(tenants, csfs = CSFS, ports = defaultPorts(csfs)) {
  const P = [], F = [];
  for (const t of tenants) for (const c of Object.keys(csfs)) {
    if (c === Object.keys(csfs)[0]) P.push({ type: 'FAR', id: `far-n6-${t.id}` }, { type: 'FAR', id: `far-an-${t.id}` });
    const k = csfs[c];
    P.push({ type: 'PDR', dir: 'UL', tenant: t.id, csf: c, sdf: [ports[c]] }, { type: 'PDR', dir: 'DL', tenant: t.id, csf: c, sdf: [ports[c]] },
           { type: 'QER', id: `qer-${t.id}-${c}` });
    F.push({ match: { vni: t.vni, port: ports[c] }, queue: PROFILE[k].queue });
  }
  return { P, F };
}
function defaultPorts(csfs) { const p = {}; Object.keys(csfs).forEach((c, i) => { p[c] = 8000 + i; }); return p; }
// Đếm theo loại; FAR không tính vào P_naive/P_agg của Eq. (1)-(2) vì FAR là một mục cho mỗi tenant ở cả hai phương án.
function count(r) {
  const c = { PDR: 0, QER: 0, FAR: 0, fabric: r.F.length };
  for (const x of r.P) c[x.type]++;
  return c;
}
function mkTenants(T) { return Array.from({ length: T }, (_, i) => ({ id: 't' + i, sla: 1, vni: 1000 + i, dnn: 'iot' + i, slice: 'slice-' + i })); }

// Thời gian hội tụ khi thêm một bản sao CNF (RQ4). Giả định: ROC đẩy cấu hình mất rocDelay;
// SMF gửi tuần tự các bản tin PFCP Session Modification, mỗi bản tin pfcpDelay; ONOS cài mục fabric song song, onosDelay.
// Gộp theo lớp: cổng mới vào bộ lọc SDF đã có, nên mỗi tenant cần 1 bản tin sửa (sửa 2 PDR trong cùng phiên).
// Ngây thơ: mỗi tenant cần tạo 2 PDR và 1 QER mới; cũng 1 bản tin cho mỗi tenant nhưng phần tử nhiều hơn,
// và fabric cần T mục mới thay vì 0 (mục fabric khớp theo DSCP nên không đổi khi thêm cổng).
function convergence(T, mode, a = { rocDelay: 0.3, pfcpDelay: 0.005, perIE: 0.0005, onosDelay: 0.02, onosPerRule: 0.001 }) {
  const ies = mode === 'agg' ? 2 : 3;
  const pfcp = T * (a.pfcpDelay + ies * a.perIE);
  const fab = mode === 'agg' ? 0 : a.onosDelay + T * a.onosPerRule;
  return a.rocDelay + Math.max(pfcp, fab);
}

module.exports = { CSFS, PROFILE, aggregated, naive, count, mkTenants, convergence, defaultPorts };
