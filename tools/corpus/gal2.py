import re, json, sys
t=open('/mnt/user-data/uploads/2019__Contemporary_Abstract_Algebra-7.txt',errors='replace').read()
pages=t.split('\f'); L=t.split('\n')
# TOC lines 80..390 in L
toc=[]; chap=None
for l in L[80:390]:
    m=re.match(r'^(\d+) ([A-Z].*?) (\d+)$',l)
    if m and not l.startswith('Exercises'): chap=int(m.group(1)); toc.append(('chapter',chap,int(m.group(3)),m.group(2))); continue
    m=re.match(r'^(Supplementary Exercises.*?|Exercises|Computer Exercises|Biography of.*?|Suggested Readings?.*?|Reference.*?) (\d+)$',l.strip())
    if m: toc.append((m.group(1).split(' ')[0] if not m.group(1).startswith('Supp') else 'Supp',chap,int(m.group(2)),m.group(1)))
secs=[]
for k,e in enumerate(toc):
    if e[0] in('Exercises','Supp'):
        nxt=next((x for x in toc[k+1:] if x[2]>e[2] or x[0]!=e[0]),None)
        end=nxt[2] if nxt else e[2]+6
        secs.append((e[1],e[0]=='Supp',e[2],end,e[3]))
print(len(secs),'TOC exercise sections',file=sys.stderr)
# calibrate offset: find page idx whose text has Exercises line near printed+14
def find_page(pn):
    for off in (14,13,15,12,16,11,17,10,18,9,19,8,20):
        k=pn+off
        if 0<=k<len(pages):
            ls=[x.strip() for x in pages[k].split('\n')]
            if any(x=='Exercises' or x.startswith('Supplementary Exercises') for x in ls): return k
    return None
out=[]
for chap,supp,s,e,label in secs:
    k=find_page(s)
    if k is None: print('NOFIND',chap,label,s,file=sys.stderr); continue
    kend=k+max(1,e-s)+0
    txt='\n'.join(pages[k:kend+1])
    a=re.search(r'^(Supplementary Exercises.*|Exercises)\s*$',txt,re.M)
    txt=txt[a.end():]
    stop=re.search(r'^(Computer Exercises|Suggested Reading|Biography of|References?|\d+ [A-Z][A-Za-z ]+$)',txt,re.M)
    items=[];cur=None;want=1
    for l in txt.split('\n'):
        if re.match(r'^(Computer Exercises|Suggested Reading|Biography of)',l): break
        mi=re.match(r'^(\d+)\. (.*)',l)
        if mi and int(mi.group(1))==want: cur=[want,mi.group(2)]; items.append(cur); want+=1
        elif cur and l.strip() and not re.match(r'^\d+$|^\d+ \| |^\d+ +[A-Z]',l.strip()) : cur[1]+=' '+l.strip()
    out.append((chap,supp,label,s,items))
    print(chap,supp,label[:40],s,'->',len(items),file=sys.stderr)
json.dump(out,open('gal_raw.json','w'))
print(sum(len(o[4]) for o in out),'items',file=sys.stderr)
