import re, json, sys
F='/mnt/user-data/uploads/prasolov-1994-problems.txt'
L=open(F,errors='replace').read().replace('\f','\n').split('\n')
sol=[i for i,l in enumerate(L) if l.strip()=='Solutions' and i>600]
chap=[(i,l) for i,l in enumerate(L) if re.match(r'^CHAPTER [IVX]+|^Chapter [IVX]+\.',l) and i>600]
print(sol,[(i,l[:40]) for i,l in chap],file=sys.stderr)
CHN=['I','II','III','IV','V','VI','VII']
probs={}; sols={}
item=re.compile(r'^(\d+)\.(\d+)\. (.*)')
sec_title=re.compile(r'^\d+\. [A-Z][a-z]')
def run(a,b,mode,store):
    cur=None; on = (mode=='sol')
    for i in range(a,b):
        l=L[i]
        if mode=='prob':
            if l.strip()=='Problems': on=True; cur=None; continue
            if sec_title.match(l) or l.strip().startswith('Solutions'): on=False; cur=None
        if not on: continue
        m=item.match(l)
        if m:
            cur=(int(m.group(1)),int(m.group(2))); store[cur]=[m.group(3)]
        elif cur and l.strip() and not re.match(r'^\d+$|^\d+\. [A-Z ,\-–]+$',l.strip()):
            store[cur].append(l.strip())
# chapter boundaries
starts=[0]+[i for i,_ in chap if i>600]
for k,s in enumerate(sol):
    prev=sol[k-1] if k else 0
    # problems region for chapter k: from previous chapter's solutions end (next chapter heading) to s
    pstart=max([c for c,_ in chap if c<s]+[0]) if False else prev
    nxt=sol[k+1] if k+1<len(sol) else len(L)
    run(prev if k==0 else prev, s,'prob',probs) if False else None
print(len(sol),'solution markers',file=sys.stderr)
# Simpler: global pass; problems mode driven by markers, solutions region = [sol_k, next chapter theory start]
# Determine solution regions as [sol_k, first section-1 title line after sol_k that is a theory heading '1. ' following 'Chapter' ]
cs=[764,5736,7370,9920,11799,13747,16210]
for k in range(7):
    run(cs[k],sol[k],'prob',probs)
    run(sol[k],cs[k+1] if k<6 else len(L),'sol',sols)
print(len(probs),'problems',len(sols),'solutions',file=sys.stderr)
chapter_of={}
for k in range(7):
    pass
def chap_for_sec(s):
    # sections per chapter from TOC (I:1-5? derive from problem order)
    return None
out=[]
for key in sorted(probs):
    txt=re.sub(r'\s+',' ',' '.join(probs[key])).strip()
    s=re.sub(r'\s+',' ',' '.join(sols.get(key,[]))).strip()
    out.append(dict(sec=key[0],n=key[1],text=txt,solution=s or None))
json.dump(out,open('prasolov_raw.json','w'))
import collections
print(collections.Counter(o['sec'] for o in out),file=sys.stderr)
print(sum(1 for o in out if o['solution']),'with solutions',file=sys.stderr)
