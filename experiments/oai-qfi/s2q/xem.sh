# SPDX-License-Identifier: AGPL-3.0-or-later
for f in "$@"; do echo "$f"; python3 - "$f" <<'P'
import json,sys
print('; '.join(f"{r['tenant']} {r['op']} n{r['n']} {r['p50']}/{r['p95']} f{r['fail']}" for r in json.load(open(sys.argv[1])) if r['tenant'] in('t0','t1')))
P
done
