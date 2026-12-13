import pymupdf as fitz, glob, re, json, sys, collections, statistics
doc=fitz.open(glob.glob('/mnt/user-data/uploads/schaums*.pdf')[0])
SY={'¼':'=','ð':'(','Þ':')','þ':'+','\x03':'−','f':'{','g':'}','2':'∈','[':'∪','\\':'∩','\t':'·','!':'→','\x08':'≤','\x02':'∼','\x05':'×','\x06':'⊂','\x07':'⊆','\x0b':'∘','\x0c':'÷','\x0e':'⊕','\x0f':'≥','\x11':'±','\x12':'≡','\x13':'⊙','\x14':'⊇','\x04':']','½':'[','0':'′'}
MI={'\x02':'λ','\x03':'α','\x04':'β','\x05':'γ','\x06':'δ','\x07':'π','\x08':'θ','\t':'ρ','\x0b':'η','\x0c':'μ','\r':'σ','\x0e':'τ','\x0f':'ι','\x10':'ν','\x11':'ξ','\x12':'ζ','\x13':'ε'}
COMMON={'¼':'=','ð':'(','Þ':')','þ':'+','\x03':'−'}
LIG={'ﬁ':'fi','ﬂ':'fl','ﬀ':'ff','ﬃ':'ffi','ﬄ':'ffl','‘':"'",'’':"'",'“':'"','”':'"','–':'-','\u00a0':' '}
BAD=re.compile(r'[\x00-\x08\x0b-\x1f\ufffd½]')
def span_text(s,font):
    t=s['text']; out=[]
    for ch in t:
        if font=='AdvMT_SY' and ch in SY and not (ch=='0' and s['size']>8): out.append(SY[ch])
        elif font=='AdvMT_MI' and ch in MI: out.append(MI[ch])
        elif font.startswith('AdvMT') and ch in COMMON: out.append(COMMON[ch])
        elif ch=='=' and font!='AdvMT_SY': out.append('/')
        else: out.append(LIG.get(ch,ch))
    return ''.join(out)
EXFLAG=[False]
def line_text(l):
    if any('AdvMT_EX' in x['font'] for x in l['spans'] if x['text'].strip()): EXFLAG[0]=True
    sp=[s for s in l['spans'] if s['text']!='']
    if not sp: return '',0,0,False
    base=statistics.median([s['origin'][1] for s in sp]); big=max(s['size'] for s in sp)
    out=[];prev=None
    for s in sp:
        font=s['font'].split('+')[-1]; t=span_text(s,font)
        if s['size']<big*0.85 and abs(s['origin'][1]-base)>0.8 and t.strip():
            mark='^' if s['origin'][1]<base else '_'
            t=mark+'{'+t.strip()+'}' if len(t.strip())>1 else mark+t.strip()
        out.append(t)
    first=sp[0]
    return ''.join(out),first['size'],first['bbox'][0],('-b' in first['font'] or first['font'].endswith('Bold')),big
items=[];sup=[];mode=None;cur=None
for pn in range(len(doc)):
    d=doc[pn].get_text('dict')
    for b in d['blocks']:
        for l in b.get('lines',[]):
            EXFLAG[0]=False
            res=line_text(l)
            if not res[0].strip(): continue
            t,fs,x0,bold,big=res; ts=t.strip()
            if bold and big>13 and ts=='Solved Problems': mode='sol'; cur=None; continue
            if bold and big>13 and ts=='Supplementary Problems': mode='sup'; cur=None; continue
            if big>13 and re.match(r'^(Chapter|CHAPTER) \d+|^[A-Z][a-z]+ [A-Z]',ts) and bold: mode=None; cur=None
            if mode is None: continue
            if re.match(r'^(CHAP\. \d+\]|\[CHAP\. \d+|\d+|[A-Z][A-Z ,\-\'’&]{2,})$',ts): continue
            if ts.startswith('Fig.') : continue
            m=re.match(r'^(\d+)\.(\d+)\.$',ts)
            if bold and m:
                cur=dict(chapter=int(m.group(1)),num=int(m.group(2)),page=pn+1,stmt=[],sol=[],mode=mode,ex=False); (items if mode=='sol' else sup).append(cur); continue
            if cur is None: continue
            if EXFLAG[0]: cur['ex']=True
            (cur['stmt'] if big>=9.7 else cur['sol']).append(ts)
print(len(items),'solved,',len(sup),'supplementary',file=sys.stderr)
recs=[];stats=collections.Counter()
def fix(s): return re.sub(r'\s+',' ',s.replace(' 6= ',' ≠ ')).strip()
for it in items:
    st=fix(' '.join(it['stmt'])); so=fix(' '.join(it['sol']))
    bad=None
    if it['ex'] or re.search(r'ffiff|\bffi\b',st+so): bad='matrix_or_radical'
    elif BAD.search(st+so): bad='glyph'
    elif len(so)<25: bad='nosol'
    elif re.search(r'\b(Fig\.|Table \d|Problem \d|Theorem [IVX]+|Chapter \d)',st): bad='xref'
    elif st.count('(')!=st.count(')') or st.count('{')!=st.count('}') or so.count('{')!=so.count('}'): bad='unbalanced'
    elif len(st)<20 or len(st)>900 or len(so)>7000: bad='len'
    stats[bad or 'ok']+=1
    recs.append(dict(chapter=it['chapter'],num=it['num'],page=it['page'],statement=st,solution=so,bad=bad))
print(stats,file=sys.stderr)
json.dump(recs,open('schaums_solved_raw.json','w'))
import random;random.seed(5)
for r in random.sample([r for r in recs if not r['bad']],5): print(r['chapter'],r['num'],'|',r['statement'][:220],'\n   ->',r['solution'][:220],'\n')
json.dump([dict(chapter=i['chapter'],num=i['num'],page=i['page'],stmt=fix(' '.join(i['stmt'])),extra=fix(' '.join(i['sol']))) for i in sup],open('schaums_sup_raw.json','w'))
