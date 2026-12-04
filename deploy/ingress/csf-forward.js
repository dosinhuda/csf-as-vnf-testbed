// SPDX-License-Identifier: AGPL-3.0-or-later
// CNF giai đoạn 1: nhận primitive oneM2M trên cổng của nhóm CSF và chuyển tới CSE dùng chung.
// Mỗi nhóm CSF là một pod riêng với giới hạn CPU riêng; phản hồi rời pod từ cổng của nhóm nên UPF và fabric phân loại được theo cổng.
// Biến môi trường:
//   PORT          cổng lắng nghe
//   CSE           URL gốc của CSE (ví dụ http://acme:8080 hoặc http://10.250.0.1:8080 cho OM2M)
//   GROUP         tên nhóm CSF
//   PATH_MAP      đổi tiền tố đường dẫn, dạng "/cse-in=/~/in-cse/in-name,/cse-ri=/~/in-cse" (để trống: giữ nguyên)
//   FORCE_ORIGIN  nếu đặt, thay X-M2M-Origin của mọi yêu cầu (OM2M phân quyền theo tài khoản, ví dụ admin:admin)
//   ACCT_URL      (bài báo 2) nếu đặt, ghi mỗi primitive {id, ts, ip, m, up, dn, st} và mỗi giây gửi lô tới Ledger IPE,
//                 ví dụ http://10.250.0.1:7400/records. up, dn là byte HTTP (dòng đầu, header, thân) theo hai chiều.
'use strict';
const http = require('http');

const PORT = +(process.env.PORT || 8001);
const CSE = new URL(process.env.CSE || 'http://acme:8080');
const GROUP = process.env.GROUP || 'DMR';
const MAP = (process.env.PATH_MAP || '').split(',').filter(Boolean).map(kv => kv.split('='));
const ORIGIN = process.env.FORCE_ORIGIN || '';
const ACCT = process.env.ACCT_URL ? new URL(process.env.ACCT_URL) : null;
const agent = new http.Agent({ keepAlive: true, maxSockets: 512 });
let n = 0, errs = 0, acct = [], seq = 0, acctLost = 0;

// Byte của dòng đầu và phần header như trên dây: "Tên: giá trị\r\n" cho mỗi header, thêm một "\r\n" kết thúc.
function headBytes(first, raw) {
  let b = first.length + 2;
  for (let i = 0; i < raw.length; i += 2) b += raw[i].length + raw[i + 1].length + 4;
  return b + 2;
}

function mapPath(p) {
  for (const [from, to] of MAP) if (p === from || p.startsWith(from + '/') || p.startsWith(from + '?')) return to + p.slice(from.length);
  return p;
}

// TLS_CERT, TLS_KEY (bài 2, vòng sửa REVIEW_P2): nếu có thì nhận HTTPS từ UE; chiều tới CSE vẫn là HTTP.
const mkServer = h => process.env.TLS_CERT ? require('https').createServer({ cert: require('fs').readFileSync(process.env.TLS_CERT), key: require('fs').readFileSync(process.env.TLS_KEY) }, h) : http.createServer(h);
mkServer((req, res) => {
  n++;
  const t0 = Date.now();
  let upB = 0;
  if (ACCT) {
    upB = headBytes(`${req.method} ${req.url} HTTP/${req.httpVersion}`, req.rawHeaders);
    req.on('data', c => { upB += c.length; });
  }
  const done = (st, dnB) => {
    if (ACCT) acct.push({ id: `${GROUP}-${process.pid}-${++seq}`, ts: t0, ip: (req.socket.remoteAddress || '').replace(/^::ffff:/, ''), m: req.method, up: upB, dn: dnB, st });
  };
  const headers = Object.assign({}, req.headers, { host: CSE.host });
  if (ORIGIN) headers['x-m2m-origin'] = ORIGIN;
  const up = http.request({ host: CSE.hostname, port: CSE.port, path: mapPath(req.url), method: req.method, headers, agent }, r => {
    res.writeHead(r.statusCode, r.headers);
    if (ACCT) {
      let dnB = headBytes(`HTTP/1.1 ${r.statusCode} ${r.statusMessage}`, r.rawHeaders);
      r.on('data', c => { dnB += c.length; });
      r.on('end', () => done(r.statusCode, dnB));
    }
    r.pipe(res);
  });
  up.on('error', () => { errs++; res.writeHead(502); res.end(); done(502, 0); });
  req.pipe(up);
}).listen(PORT, () => console.log(`csf-forward ${GROUP} :${PORT} -> ${CSE.href}${MAP.length ? ' map ' + process.env.PATH_MAP : ''}${ACCT ? ' acct ' + ACCT.href : ''}`));

// Gửi lô bản ghi tới Ledger IPE mỗi giây; gửi lỗi thì giữ lại cho lần sau (tối đa 100000 bản ghi).
if (ACCT) setInterval(() => {
  if (!acct.length) return;
  const recs = acct; acct = [];
  const body = JSON.stringify({ group: GROUP, recs });
  const p = http.request({ host: ACCT.hostname, port: ACCT.port, path: ACCT.pathname, method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, r => r.resume());
  p.on('error', () => { acct = recs.concat(acct); if (acct.length > 100000) { acctLost += acct.length - 100000; acct = acct.slice(-100000); } });
  p.end(body);
}, 1000).unref();

setInterval(() => console.log(JSON.stringify({ t: Date.now(), group: GROUP, requests: n, errors: errs, acctLost })), 10000).unref();
