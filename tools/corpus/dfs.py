import re, json, sys, collections
L=open('dfsol.txt',errors='replace').read().replace('\f','\n\x0c\n').split('\n')
head=re.compile(r'^\s*(\d+)\.(\d+)\.(\d+)\s+Exercises?\s+([\d, and–-]+)\s*$')
sec=re.compile(r'^\s*(\d+)\.(\d+)\s+([A-Z][A-Za-z ,\'’\-:]+)\s*$')
pghdr=re.compile(r'^\s*(\d+\s+CHAPTER \d+\..*|CHAPTER \d+\..*\s\d+|\d+|\x0c)\s*$|^\s*(\d+\s{3,}.*|.*\s{3,}\d+)\s*$')
cur=None; items=[]; secinfo={}; intro=collections.defaultdict(list); lastsec=None
for l in L:
    h=head.match(l)
    if h:
        cur=dict(ch=int(h.group(1)),sec=int(h.group(2)),idx=int(h.group(3)),ex=h.group(4).strip(),lines=[],lastsec=lastsec); items.append(cur); continue
    s=sec.match(l)
    if s and not l.startswith('    '):
        lastsec=(int(s.group(1)),int(s.group(2)),s.group(3).strip()); secinfo[lastsec[:2]]=lastsec[2]; cur=None; continue
    if re.match(r'^\s*Chapter \d+\s*$',l) or re.match(r'^\s*(Chapter|CHAPTER) \d+\s*$',l): cur=None
    if re.match(r'^\s*\d+\s+CHAPTER \d+\.',l) or re.match(r'^\s*CHAPTER \d+\.\s.*\d+\s*$',l) or re.match(r'^\s*\d+\s*$',l) or l=='\x0c': continue
    if cur is not None: cur['lines'].append(l)
    elif lastsec: intro[lastsec[:2]].append(l)
print(len(items),'exercise headings',file=sys.stderr)
def collapse(s):
    s=re.sub(r'(?:\^[^\s\^_{}]){2,}',lambda m:'^{'+m.group(0).replace('^','')+'}',s)
    s=re.sub(r'(?:_[^\s\^_{}]){2,}',lambda m:'_{'+m.group(0).replace('_','')+'}',s)
    return s
LIGS={'ﬁ':'fi','ﬂ':'fl','ﬀ':'ff','ﬃ':'ffi','ﬄ':'ffl','’':"'",'‘':"'",'“':'"','”':'"'}
def norm0(s): return re.sub(r'\s+',' ',s.replace(' 6= ',' ≠ ').replace('7→','↦').replace('6∈','∉')).strip()
BADCH=re.compile(r'[\x00-\x08\x0b-\x1f\uf8e0-\uf8ff\ufffd]')
def norm(s):
    s=norm0(s)
    for k,v in LIGS.items(): s=s.replace(k,v)
    s=s.replace('\u0338 =',' ≠').replace('\u0338','')
    return collapse(s)
recs=[];st=collections.Counter()
for it in items:
    txt='\n'.join(it['lines'])
    m=re.search(r'^\s*(Solution|Proof)[\.:]',txt,re.M)
    if not m: st['nosplit']+=1; continue
    stmt=norm(txt[:m.start()]); sol=norm(txt[m.start():])
    key=(it['ch'],it['sec'])
    ctx=norm(' '.join(intro.get(key,[])))
    bad=None
    if BADCH.search(stmt+sol): bad='glyph'
    elif len(stmt)<15: bad='short'
    elif len(sol)<40: bad='shortsol'
    elif len(stmt)>900 or len(sol)>12000: bad='len'
    elif ctx and len(ctx)>0 and re.search(r'\b(this|these|the above|the matrix|the set|the group|the ring|the map)\b',stmt,re.I) and len(ctx)<2500: bad='context'
    st[bad or 'ok']+=1
    recs.append(dict(ch=it['ch'],sec=it['sec'],sectitle=secinfo.get(key,''),idx=it['idx'],ex=it['ex'],statement=stmt,solution=sol,bad=bad,context=ctx[:600]))
print(st,file=sys.stderr)
json.dump(recs,open('dfsol_raw.json','w'))
import random;random.seed(4)
for r in random.sample([r for r in recs if not r['bad']],4): print(r['ch'],r['sec'],r['ex'],'|',r['statement'][:170],'\n   ->',r['solution'][:170],'\n')
