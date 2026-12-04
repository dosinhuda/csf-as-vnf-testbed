// SPDX-License-Identifier: AGPL-3.0-or-later
// R28A (bài 3): tenant đẩy dữ liệu khối vào cổng REGSEC. Chạy trong không gian mạng của UE, người dùng thường.
// K kết nối, mỗi kết nối gửi liên tục yêu cầu POST /cse-in thân 1 MiB rác (CSE trả 400), từ giây --from trong --dur giây.
// Ghi mỗi giây tổng bytesWritten (gồm phần còn trong bộ đệm của socket) và số trả lời nhận được; byte thật sự qua policer lấy từ tcstat.
// Dùng: node lu.js --host 192.168.250.1 --port 30081 --bind <IP UE> --k 4 --from 20 --dur 160 --out lu.csv
'use strict';
const net = require('net'); const fs = require('fs');
const a = {}; const av = process.argv.slice(2); for (let i = 0; i < av.length; i += 2) a[av[i].slice(2)] = av[i + 1];
const H = a.host, P = +a.port, BIND = a.bind, K = +(a.k || 4), FROM = +(a.from || 20), DUR = +(a.dur || 160);
const BODY = Buffer.alloc(1 << 20, 0x41);
const st = { gui: 0, tl: 0 }; const socks = [];
function mo() {
  const s = net.connect({ host: H, port: P, localAddress: BIND }); s.setNoDelay(true); socks.push(s);
  const day = () => { if (s.destroyed) return; const hd = `POST /cse-in HTTP/1.1\r\nHost: ${H}\r\nX-M2M-Origin: Clu\r\nX-M2M-RI: lu\r\nX-M2M-RVI: 3\r\nContent-Type: application/json;ty=2\r\nContent-Length: ${BODY.length}\r\n\r\n`;
    s.write(hd); if (s.write(BODY)) setImmediate(day); else s.once('drain', day); st.gui += BODY.length + hd.length; };
  s.on('connect', day); s.on('data', d => { st.tl += (d.toString().match(/HTTP\/1\.1 /g) || []).length; });
  s.on('error', () => {}); s.on('close', () => { const i = socks.indexOf(s); if (i >= 0) { socks.splice(i, 1); dong += s.bytesWritten; } if (!het) setTimeout(mo, 200); });
}
let het = false, dong = 0; const out = fs.createWriteStream(a.out); out.write('giay,da_day_byte,tra_loi\n');
setTimeout(() => { for (let i = 0; i < K; i++) mo();
  let t = 0; const iv = setInterval(() => { t++; const w = socks.reduce((x, s) => x + s.bytesWritten, 0) + dong; out.write(`${t},${w},${st.tl}\n`);
    if (t >= DUR) { het = true; clearInterval(iv); for (const s of [...socks]) s.destroy(); out.end(() => process.exit(0)); } }, 1000); }, FROM * 1000);
