// SPDX-License-Identifier: AGPL-3.0-or-later
// Mca/Mcc Ingress: nhận primitive oneM2M qua HTTP binding và chuyển tới CNF chứa CSF đích.
// Quy tắc định tuyến (giai đoạn 1 của nguyên mẫu):
//   POST ty=2 (AE), ty=16 (remoteCSE)       -> REGSEC
//   POST ty=23 (subscription)               -> SUBNOT
//   GET có fu=1 (discovery)                 -> MISC
//   ty=13 (mgmtObj) hoặc đường dẫn /mgmt    -> DMG
//   còn lại (CIN, CNT, retrieve...)         -> DMR
// BACKENDS='{"REGSEC":"http://regsec:8001","SUBNOT":"http://subnot:8002","DMR":"http://dmr:8003","DMG":"http://dmg:8004","MISC":"http://misc:8005"}'
'use strict';
const http = require('http');

const B = JSON.parse(process.env.BACKENDS || '{}');
const PORT = +(process.env.PORT || 8080);
const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });
const stats = {};

function route(req) {
  const ty = ((req.headers['content-type'] || '').match(/ty=(\d+)/) || [])[1];
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && (ty === '2' || ty === '16')) return 'REGSEC';
  if (req.method === 'POST' && ty === '23') return 'SUBNOT';
  if (req.method === 'GET' && url.searchParams.get('fu') === '1') return 'MISC';
  if (ty === '13' || url.pathname.includes('/mgmt')) return 'DMG';
  return 'DMR';
}

http.createServer((req, res) => {
  const g = route(req); const base = B[g];
  stats[g] = (stats[g] || 0) + 1;
  if (!base) { res.writeHead(503); return res.end(`no backend for ${g}`); }
  const u = new URL(req.url, base);
  const up = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: req.method, headers: req.headers, agent }, r => {
    res.writeHead(r.statusCode, r.headers); r.pipe(res);
  });
  up.on('error', () => { res.writeHead(502); res.end(); });
  req.pipe(up);
}).listen(PORT, () => console.log('csf-ingress', PORT, Object.keys(B).join(',')));

setInterval(() => console.log(JSON.stringify({ t: Date.now(), routed: stats })), 10000).unref();
