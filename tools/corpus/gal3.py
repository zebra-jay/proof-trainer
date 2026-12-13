import re, json, sys
exec(open('gallian.py').read().split("start=next")[0].split("CH={")[0]) if False else None
src=open('gallian.py').read(); i0=src.index('CH={'); i1=src.index("start=next")
exec(src[i0:i1])
t=open('/mnt/user-data/uploads/2019__Contemporary_Abstract_Algebra-7.txt',errors='replace').read()
pages=t.split('\f'); L=t.split('\n')
starts=[]
for l in L[80:390]:
    m=re.match(r'^(\d+) ([A-Z][^|]*?) (\d+)$',l)
    if m and int(m.group(1))<40 and not l.startswith('Exercises'): starts.append((int(m.group(3)),int(m.group(1)),m.group(2)))
starts.sort()
def chap_of(pg):
    c=None
    for s,n,ti in starts:
        if s<=pg: c=(n,ti)
    return c
raw=json.load(open('gal_raw.json'))
# re-extract with gap tolerance
def parse(chap_pg,label,supp):
    pass
SUS=[r'\$',r'\b(Theorem|Corollary|Lemma|Example|Exercise|Figure|Table) \d',r'\s5\s',r'\[',r'\s\?\s',r'\s\.\s',r'\b[A-Za-z] [2-9]\b',r'\s[123]\s(?=[A-Za-z(\d{])',r'(?<=[\w\)])\s[123]\s',r'[A-Za-z\)]2[12]\b',r'\d\s[3]\s\d',r'\s[0-9]\s[0-9]\s',r'\sx\s',r'\|',r'\s1\s(?=[a-z(])',r'[a-z]\d\s',r'\bf\s?\(']
sus=re.compile('|'.join(SUS))
def verb_format(s):
    if re.search(r'counterexample|give an example|example of|find an example',s,re.I): return 'example_counterexample'
    if re.search(r'^(State|Define|Recall|True or false|Determine whether|List|What is)',s) : return 'recall_discrimination'
    if re.search(r'^(Find|Compute|Calculate|Determine|List|Express|How many|Write)',s): return 'fluency_drill'
    return 'full_proof'
def argtypes(s):
    a=[]
    if re.search(r'\bProve|Show|Verify|Demonstrate',s): a.append('direct')
    if re.search(r'by induction|induction',s): a.append('induction')
    if re.search(r'counterexample|example',s,re.I): a.append('counterexample')
    if re.search(r'\bFind|Compute|Determine|List|How many|Calculate',s): a.append('computation')
    if re.search(r'contradiction',s): a.append('contradiction')
    return a or ['direct']
allrec=[]; clean=[]; gaps=0
for chap_,supp,label,pg,items in raw:
    ch,title=chap_of(pg) or (chap_,'?')
    # items already parsed but gap-intolerant; reparse with page text for gaps
    allrec+= [dict(chapter=ch,title=title,supp=supp,num=n,text=re.sub(r'\s+',' ',x).strip(),page=pg) for n,x in items]
# gap-tolerant reparse
rec2=[]
for chap_,supp,label,pg,items in raw:
    ch,title=chap_of(pg) or (chap_,'?')
    # locate page
    for off in (14,13,15,12,16,11,17,10,18,9,19,8,20):
        k=pg+off
        if 0<=k<len(pages) and any(x.strip()=='Exercises' or x.strip().startswith('Supplementary Exercises') for x in pages[k].split('\n')): break
    else: continue
    e=next((s for s,_,_ in starts if s>pg),pg+8)
    txt='\n'.join(pages[k:k+min(8,max(2,e-pg+1))])
    a=re.search(r'^(Supplementary Exercises.*|Exercises)\s*$',txt,re.M); txt=txt[a.end():]
    cur=None;last=0;items2=[]
    for l in txt.split('\n'):
        if re.match(r'^(Computer Exercises|Suggested Reading|Biography of)',l): break
        if l.strip()=='Text not available due to copyright restrictions':
            continue
        mi=re.match(r'^(\d+)\. (.*)',l)
        if mi and last<int(mi.group(1))<=last+4: last=int(mi.group(1)); cur=[last,mi.group(2)]; items2.append(cur)
        elif cur and l.strip() and not re.match(r'^\d+$|^\d+ \| |^\d+ +[A-Z]|^[A-Z][a-z]+ [A-Z]',l.strip()) or (cur and l.strip() and re.match(r'^[A-Z][a-z]+ [a-z]',l.strip()) and not re.match(r'^\d+ ',l)):
            cur[1]+=' '+l.strip()
    for n,x in items2: rec2.append(dict(chapter=ch,title=title,supp=supp,page=pg,num=n,text=re.sub(r'\s+',' ',x).strip()))
print('raw items',len(rec2),file=sys.stderr)
for r in rec2: r['clean']=not sus.search(r['text']) and len(r['text'])>25
json.dump(rec2,open('gallian_all_exercises_raw.json','w'),indent=0)
c=[r for r in rec2 if r['clean']]
print('clean',len(c),file=sys.stderr)
from collections import Counter
print(sorted(Counter((r['chapter'],r['supp']) for r in c).items()),file=sys.stderr)
probs=[]; seen=set()
for r in c:
    ch=r['chapter']; info=CH.get(ch) or CH.get({8:8,9:9}.get(ch,ch)) 
    if not info:
        k=max(k for k in CH if k<=ch); info=CH[k]
    key=f"GAL | Ch.{ch}{' Supp' if r['supp'] else ''} Ex.{r['num']} (p.{r['page']})"
    if key in seen: continue
    seen.add(key)
    s=r['text']; L=len(s)
    d=min(90,max(10,15+L//8+(10 if ch>=12 else 0)+(10 if r['supp'] else 0)))
    probs.append({'number':key,'statement':s,'solution':None,'techniques':[info[1]],'format':verb_format(s),'topics':info[2],
      'profile':{'difficulty':d,'solutionSteps':None,'solutionWords':None,'argumentTypes':argtypes(s),'theorems':[],'skills':[],'prerequisites':info[3],'confidence':'low',
      'rationale':'Auto-extracted from Gallian text layer; heuristic profile. Only statements with no detected glyph corruption are included.'}})
json.dump(probs,open('probs.json','w'))
print('pack',len(probs),file=sys.stderr)
