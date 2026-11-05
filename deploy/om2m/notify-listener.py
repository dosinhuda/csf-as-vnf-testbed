# SPDX-License-Identifier: AGPL-3.0-or-later
# Bộ nhận thông báo oneM2M đơn giản: trả 200 cho mọi POST và ghi nội dung vào notify.log.
import http.server, json, datetime, sys
LOG = sys.argv[2] if len(sys.argv) > 2 else "notify.log"
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode("utf-8", "replace")
        with open(LOG, "a") as f:
            f.write(json.dumps({"t": datetime.datetime.now().isoformat(timespec="seconds"), "path": self.path,
                                "ri": self.headers.get("X-M2M-RI"), "from": self.headers.get("X-M2M-Origin"), "body": body}) + "\n")
        self.send_response(200); self.send_header("X-M2M-RSC", "2000"); self.send_header("Content-Length", "0"); self.end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("0.0.0.0", int(sys.argv[1]) if len(sys.argv) > 1 else 1400), H).serve_forever()
