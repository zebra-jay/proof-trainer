import re, json
L=open('/mnt/user-data/uploads/prasolov-1994-problems.txt',errors='replace').read().replace('\f','\n').split('\n')
titles={}; chap=None; chapof={}
for l in L[10:600]:
    m=re.match(r'^Chapter ([IVX]+)\. (.*)',l)
    if m: chap=m.group(1); continue
    m=re.match(r'^(\d+)\. ([A-Z].{3,})$',l)
    if m and chap: titles[int(m.group(1))]=m.group(2); chapof[int(m.group(1))]=chap
print(len(titles),'sections',list(titles.items())[:6])
# technique/prereq mapping by keywords
def tech(t):
    t=t.lower()
    for kw,(te,pre,top) in [('determinant',('la_determinants',['Determinants'],['determinants'])),('minor',('la_determinants',['Determinants'],['determinants'])),
      ('eigen',('la_eigenvalues',['Eigenvalues and eigenvectors'],['eigenvalues'])),('canonical',('la_duality',['Eigenvalues and eigenvectors','Linear transformations'],['canonical forms'])),
      ('jordan',('la_duality',['Eigenvalues and eigenvectors'],['jordan form'])),('dual',('la_duality',['Vector spaces and subspaces'],['dual spaces'])),
      ('orthogonal',('la_inner_products',['Inner product spaces'],['orthogonality'])),('unitary',('la_inner_products',['Inner product spaces'],['unitary matrices'])),
      ('hermitian',('la_spectral',['Inner product spaces','Eigenvalues and eigenvectors'],['hermitian matrices'])),('symmetric',('la_spectral',['Inner product spaces','Eigenvalues and eigenvectors'],['symmetric matrices'])),
      ('quadratic',('la_spectral',['Inner product spaces'],['quadratic forms'])),('inequalit',('la_spectral',['Inner product spaces','Eigenvalues and eigenvectors'],['matrix inequalities'])),
      ('linear space',('la_vector_spaces',['Vector spaces and subspaces','Span, independence, basis and dimension'],['vector spaces'])),('subspace',('la_basis_dimension',['Span, independence, basis and dimension'],['subspaces'])),
      ('linear operator',('la_linear_maps',['Linear transformations','Matrix arithmetic'],['linear operators'])),('tensor',('la_linear_maps',['Linear transformations','Vector spaces and subspaces'],['tensors'])),
      ('matrix',('la_linear_maps',['Matrix arithmetic'],['matrices']))]:
        if kw in t: return te,pre,top
    return 'la_linear_maps',['Matrix arithmetic'],['matrices']
raw=json.load(open('prasolov_raw.json'))
BAD=re.compile(r'[°¤¡¢ţűťŕ¯¹¶]|\.\s\.\s\.|\bdots\b')
probs=[];kept=0
for o in raw:
    s=o['sec']; ti=titles.get(s,'?'); te,pre,top=tech(ti)
    clean=not BAD.search(o['text']) and len(o['text'])>20
    if not clean: continue
    sol=o['solution'] if o['solution'] and not BAD.search(o['solution']) and len(o['solution'])<=50000 else None
    t=o['text']
    fmt='fluency_drill' if re.match(r'^(Compute|Calculate|Find|Evaluate)',t) else ('example_counterexample' if re.search(r'example',t,re.I) else 'full_proof')
    at=[]
    if re.search(r'Prove|Show',t): at.append('direct')
    if re.search(r'Compute|Calculate|Find|Evaluate',t): at.append('computation')
    if re.search(r'example',t,re.I): at.append('counterexample')
    probs.append({'number':f"PRA | Sec.{s} ({ti[:40]}) Pr.{s}.{o['n']}",'statement':t,'solution':sol,'techniques':[te],'format':fmt,'topics':top,
      'profile':{'difficulty':min(95,35+len(t)//10+(10 if s>20 else 0)),'solutionSteps':None,'solutionWords':(len(sol.split()) if sol else None),'argumentTypes':at or ['direct'],'theorems':[],'skills':[],'prerequisites':pre,'confidence':'low',
      'rationale':'Auto-extracted from Prasolov text layer; heuristic profile. Statements with garbled matrix notation excluded.'}})
print(len(probs),'clean of',len(raw),'; with solutions',sum(1 for p in probs if p['solution']))
json.dump(probs,open('pra_probs.json','w'))
