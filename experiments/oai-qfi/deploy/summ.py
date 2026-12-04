# SPDX-License-Identifier: AGPL-3.0-or-later
import json,sys,glob
for f in sorted(glob.glob(sys.argv[1])):
    try:
        d=json.load(open(f)); e=d["end"]
        print(f.split("/")[-1], "sent %.2f Mbps recv %.2f Mbps retr %s"%(e["sum_sent"]["bits_per_second"]/1e6, e["sum_received"]["bits_per_second"]/1e6, e["sum_sent"].get("retransmits","-")), d.get("error",""))
    except Exception as x: print(f, "ERR", x, open(f).read()[:200])
