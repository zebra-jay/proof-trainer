import re, json, sys
L=open('/mnt/user-data/uploads/2019__Contemporary_Abstract_Algebra-7.txt',errors='replace').read().replace('\f','\n').split('\n')
start=next(i for i,l in enumerate(L) if i>28000 and l.strip()=='Selected Answers')
sec=None; cur=None; out={}; last=0
for l in L[start:]:
    s=l.strip()
    m=re.match(r'^Chapter (\d+)\s*$',s)
    if m: sec=(int(m.group(1)),False); last=0; cur=None; continue
    m=re.match(r'^Supplementary Exercises for Chapters (\d+)',s)
    if m: sec=(None,int(m.group(1))); last=0; cur=None; continue
    if re.match(r'^(A\d+|Selected Answers)$',s) or s.startswith('Index') and len(s)<8: continue
    if re.match(r'^(Index|INDEX)\s*$',s): break
    if sec is None: continue
    mi=re.match(r'^(\d+)\. (.*)',s)
    if mi and int(mi.group(1))>last:
        last=int(mi.group(1)); cur=(sec,last); out[cur]=mi.group(2)
    elif cur and s: out[cur]+=' '+s
print(len(out),'answers',file=sys.stderr)
from collections import Counter
print(sorted(Counter(k[0] for k in out).items(),key=lambda x:str(x[0]))[:60],file=sys.stderr)
json.dump([[list(k[0]),k[1],re.sub(r'\s+',' ',v)] for k,v in out.items()],open('gal_answers.json','w'))
