import json,re
exec(open('gal3.py').read().split("def verb_format")[0].split("raw=json.load")[0].split("starts=[]")[0]) if False else None
src=open('gal3.py').read(); a=src.index('SUS=['); b=src.index('sus=re.compile')
exec(src[a:b]); sus=re.compile('|'.join(SUS))
ex=json.load(open('gallian_all_exercises_raw.json'))
ans=json.load(open('gal_answers.json'))
SUPP={1:4,5:8,9:10,12:14,15:18,19:23,24:33}
A={}
for (sec,n,t) in ans:
    ch,supp=sec[0],sec[1]
    if ch is None: A[(SUPP[supp],True,n)]=t
    else: A[(ch,False,n)]=t
tot=0;both=0;stm=0
res=[]
for e in ex:
    ch=e['chapter']
    if ch==10 and not e['supp'] and e['page']>=226: ch=11
    k=(ch,e['supp'],e['num'])
    if k in A:
        tot+=1
        sc=e['clean']; ac=not sus.search(A[k])
        res.append(dict(e,chapter=ch,answer=A[k],ans_clean=ac))
        stm+=sc; both+=(sc and ac)
print('matched',tot,'stmt clean',stm,'both clean',both)
json.dump(res,open('gal_joined.json','w'))
import random;random.seed(1)
for r in random.sample([r for r in res if r['clean'] and r['ans_clean']],4): print(r['chapter'],r['num'],r['text'][:100],'=>',r['answer'][:160])
