// SPDX-License-Identifier: AGPL-3.0-or-later
// CSF-QoS controller (Algorithm 1): sinh cấu hình cho SD-Core (qua ROC) và luồng fabric cho ONOS từ tenants.json.
// Dùng:
//   node csf-qos-controller.js tenants.json out/          -> ghi out/roc-applications.json, out/onos-flows.json, out/rules.json
//   node csf-qos-controller.js tenants.json out/ --apply  -> gửi thêm luồng tới ONOS REST (biến ONOS_URL, ONOS_AUTH)
// Lưu ý: mô hình ROC (application/endpoint/traffic-class) khác nhau giữa các phiên bản Aether.
// File roc-applications.json là bản nháp để đối chiếu và nhập tay; kiểm tra lại tên trường theo phiên bản ROC đang chạy.
'use strict';
const fs = require('fs');
const path = require('path');
const rules = require('../../sim/rules');

const [, , tenantsFile, outDir, flag] = process.argv;
if (!tenantsFile || !outDir) { console.error('Dùng: node csf-qos-controller.js tenants.json out/ [--apply]'); process.exit(1); }
const cfg = JSON.parse(fs.readFileSync(tenantsFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

// cfg.csfPorts: CSF -> cổng của CNF chứa CSF đó (theo bản đồ nhóm trong k8s/csf-cnfs.yaml).
const { P, F } = rules.aggregated(cfg.tenants, rules.CSFS, cfg.csfPorts);
fs.writeFileSync(path.join(outDir, 'rules.json'), JSON.stringify({ pfcp: P, fabric: F, counts: rules.count({ P, F }) }, null, 1));

// Mỗi lớp QoS thành một "application" của ROC, endpoint là dải cổng của các CNF trong lớp, kèm MBR.
const roc = [];
for (const t of cfg.tenants) for (const pdr of P.filter(x => x.type === 'PDR' && x.dir === 'UL' && x.tenant === t.id)) {
  const q = P.find(x => x.type === 'QER' && x.id === pdr.qer);
  roc.push({ 'application-id': `csf-c${pdr.cls}-${t.id}`, slice: t.slice, dnn: t.dnn,
    endpoint: pdr.sdf.map(port => ({ 'endpoint-id': `p${port}`, 'port-start': port, 'port-end': port, protocol: 'TCP',
      mbr: { uplink: q.mbrUL, downlink: q.mbrDL }, 'traffic-class': `class-${pdr.cls}` })) });
}
fs.writeFileSync(path.join(outDir, 'roc-applications.json'), JSON.stringify(roc, null, 1));

// Luồng ONOS (REST /onos/v1/flows): khớp VNI (tunnel id) và DSCP, đặt hàng đợi theo lớp.
// Meter theo tenant cần tạo trước qua /onos/v1/meters; ở đây chỉ ghi hàng đợi để chạy được trên OVS.
const flows = F.map(f => ({
  priority: 40000, timeout: 0, isPermanent: true, deviceId: cfg.onosDevice,
  selector: { criteria: [{ type: 'ETH_TYPE', ethType: '0x0800' }, { type: 'TUNNEL_ID', tunnelId: f.match.vni }, { type: 'IP_DSCP', ipDscp: f.match.dscp }] },
  treatment: { instructions: [{ type: 'QUEUE', queueId: f.queue }, { type: 'OUTPUT', port: 'NORMAL' }] },
}));
fs.writeFileSync(path.join(outDir, 'onos-flows.json'), JSON.stringify({ flows }, null, 1));
console.log('PDR', P.filter(x => x.type === 'PDR').length, 'QER', P.filter(x => x.type === 'QER').length, 'fabric', F.length, '->', outDir);

if (flag === '--apply') {
  const url = (process.env.ONOS_URL || 'http://127.0.0.1:8181') + '/onos/v1/flows';
  const auth = 'Basic ' + Buffer.from(process.env.ONOS_AUTH || 'onos:rocks').toString('base64');
  const t0 = Date.now();
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: JSON.stringify({ flows }) })
    .then(r => console.log('ONOS', r.status, 'sau', Date.now() - t0, 'ms'))
    .catch(e => { console.error('Lỗi gửi ONOS:', e.message); process.exit(2); });
}
