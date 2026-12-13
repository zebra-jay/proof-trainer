import re, json, glob, sys, collections
pages={int(f[2:5]):open(f,errors='replace').read() for f in sorted(glob.glob('q-*.txt'))}
ROM={'I':1,'II':2,'Ill':3,'III':3,'IV':4,'V':5,'VI':6,'VII':7,'VIII':8,'IX':9,'X':10,'XI':11,'XII':12,'XIII':13,'XIV':14,'XV':15,'XVI':16,'XVII':17,'XVIII':18,'XIX':19,'XX':20,'XXI':21}
chap_start=[]
for p,t in pages.items():
    m=re.search(r'^CHAPTER\s+([IVXl]+)\b',t,re.M)
    if m: chap_start.append((p,ROM.get(m.group(1).replace('l','I'))))
print(chap_start,file=sys.stderr)
def chap(p):
    c=None
    for s,n in chap_start:
        if s<=p and n: c=n
    return c
def is_ex(t):
    h=t.strip().split('\n')[0]
    return bool(re.search(r'EXERCISES|\bEx\b',h))
STOPH=re.compile(r'^(CHAPTER|Appendix|APPENDIX|BIBLIOGRAPHY|INDEX)')
items=[]
p0=sorted(pages)
runs=[];cur=[]
for p in p0:
    if is_ex(pages[p]): cur.append(p)
    else:
        if cur: runs.append(cur); cur=[]
if cur: runs.append(cur)
print(len(runs),'exercise runs',sum(len(r) for r in runs),'pages',file=sys.stderr)
for r in runs:
    txt='\n'.join(re.sub(r'^.*(EXERCISES|\bEx\b).*\n','',pages[p],count=1) if i>=0 else pages[p] for i,p in enumerate(r))
    ch=chap(r[0]); last=0; cur=None
    lines=txt.split('\n')
    for k,l in enumerate(lines):
        m=re.match(r'^(\d{1,2})[.,] (.+)',l)
        if m and last<int(m.group(1))<=last+4:
            last=int(m.group(1)); cur=[ch,last,m.group(2),r[0]]; items.append(cur); continue
        if cur and l.strip():
            s=l.strip()
            prev_blank = k>0 and not lines[k-1].strip()
            if prev_blank and len(s)<55 and not re.search(r'[.,;:)?$]$',s) and not re.search(r'\d',s) and s[0].isupper() and not re.match(r'^(Let|Show|Prove|Find|If|For|Give|Determine|Assume|Suppose|Compute|Is|Does|Define)\b',s): continue
            cur[2]+=' '+s
print(len(items),'raw items',file=sys.stderr)
def noisy(s):
    if re.search(r'[|¥©§{}~°¢€£¬®«»\\@#]',s): return True
    if re.search(r'\w\?(?!\s*$)',s): return True
    if s.count('(')!=s.count(')'): return True
    if re.search(r'\b[A-Za-z]*[a-z][A-Z][a-z]+\b',s) and not re.search(r'GL|SL|PGL|Gal',s) : return True
    toks=re.findall(r'[A-Za-z]+',s)
    if not toks: return True
    long=[t for t in toks if len(t)>=4]
    # crude word sanity: fraction of long tokens with vowels
    if long and sum(1 for t in long if re.search(r'[aeiouAEIOU]',t))/len(long)<0.95: return True
    if len(s)<35 or len(s)>1500: return True
    return False
out=[];seen=set()
for ch,n,s,pg in items:
    s=re.sub(r'\s+',' ',s).strip()
    s=re.sub(r'(\w)- (\w)',r'\1\2',s)
    out.append(dict(chapter=ch,num=n,page=pg,text=s,clean=not noisy(s)))
json.dump(out,open('/home/claude/work/lang_all_exercises_raw.json','w'))
c=[o for o in out if o['clean']]
print(len(c),'clean',collections.Counter(o['chapter'] for o in c),file=sys.stderr)
