# SPDX-License-Identifier: AGPL-3.0-or-later
import re,json,subprocess,html
for l in open('/private/tmp/claude-501/-Users-peterDo-Desktop-Science-Research/237157b9-e286-49b3-8f62-4db1dc11950f/scratchpad/p64.md'):
  m=re.match(r'\[(\d+)\] ',l)
  if not m:continue
  d=re.search(r'doi: (10\.\S+?)\.?\s*$',l);a=re.search(r'arXiv:(\d+\.\d+)',l)
  if d:
    r=subprocess.run(['curl','-sL','--max-time','30','https://api.crossref.org/works/'+d[1]],capture_output=True,text=True).stdout
    try:x=json.loads(r)['message']
    except Exception:print(m[1],'LOI',r[:80]);continue
    print(f"[{m[1]}]",'; '.join((p.get('given','')+' '+p.get('family','')) for p in x.get('author',[])),'|',x.get('title'),'|',x.get('container-title'),'| v',x.get('volume'),'n',x.get('issue'),'pp',x.get('page'),'art',x.get('article-number'),'| in',x.get('issued',{}).get('date-parts'),'print',x.get('published-print',{}).get('date-parts'),'| ',(x.get('event')or{}).get('name'),(x.get('event')or{}).get('location'),'upd',[u.get('type') for u in x.get('update-to',[])+x.get('updated-by',[])])
  elif a:
    r=subprocess.run(['curl','-sL','--max-time','30','https://export.arxiv.org/api/query?id_list='+a[1]],capture_output=True,text=True).stdout
    e=r.split('<entry>')[-1];g=lambda t:[re.sub(r'\s+',' ',v) for v in re.findall(f'<{t}[^>]*>(.*?)</{t}>',e,re.S)]
    print(f"[{m[1]}] arXiv",g('title'),g('name'),g('published'),g('arxiv:journal_ref'),g('arxiv:doi'),g('arxiv:comment'))
  else:print(f"[{m[1]}] không DOI")
