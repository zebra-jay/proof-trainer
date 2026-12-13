import json,re
recs=[r for r in json.load(open('solved_records.json')) if r['src']!='DF']
def fmt(s):
    if re.search(r'counterexample|give an example|example of|find an example',s,re.I): return 'example_counterexample'
    if re.match(r'^(State|Define|Recall|True or false|Determine whether|What is|Which)',s): return 'recall_discrimination'
    if re.match(r'^(Find|Compute|Calculate|Determine|List|Express|How many|Write|Exhibit|Evaluate|Reduce)',s): return 'fluency_drill'
    return 'full_proof'
# ---- Schaum's
SCH={1:('Sets',['Sets and set operations'],'well_defined','linear_none'),2:('Relations and operations',['Relations','Equivalence relations and partitions','Binary operations and their laws','Functions'],'well_defined',''),
3:('Natural numbers',['Induction and well-ordering','Number systems and arithmetic'],'order_induction',''),4:('Integers',['Number systems and arithmetic','Induction and well-ordering'],'order_induction',''),
5:('Properties of integers',['Divisibility, primes and gcd'],'order_induction',''),6:('Rational numbers',['Number systems and arithmetic'],'well_defined',''),7:('Real numbers',['Number systems and arithmetic'],'well_defined',''),8:('Complex numbers',['Number systems and arithmetic'],'well_defined',''),
9:('Groups',['Group axioms and examples'],'subgroup_test',''),10:('Group theory topics',['Subgroups','Normal subgroups and quotient groups'],'quotient',''),11:('Rings',['Rings and ideals'],'ring_ideal',''),12:('Integral domains and fields',['Rings and ideals','Fields and field extensions'],'ring_ideal',''),
13:('Polynomials',['Polynomial rings'],'ring_ideal',''),14:('Vector spaces',['Vector spaces and subspaces','Span, independence, basis and dimension'],'la_vector_spaces','LA'),15:('Matrices',['Matrix arithmetic','Linear systems and elimination'],'la_linear_maps','LA'),16:('Matrix polynomials',['Matrix arithmetic','Eigenvalues and eigenvectors'],'la_eigenvalues','LA')}
def gtech(s,default):
    for kw,t in [(r'Sylow','sylow'),(r'normal|quotient|coset','quotient'),(r'cyclic|order of|generator','cyclic_order'),(r'permutation|symmetric','permutations'),(r'homomorphism|isomorphi','hom_iso_construction'),(r'subgroup','subgroup_test')]:
        if re.search(kw,s,re.I): return t
    return default
n=0
for r in json.load(open('schaums_solved_raw.json')):
    if r['bad'] or r['chapter'] not in SCH: continue
    nm,pre,te,la=SCH[r['chapter']]
    if r['chapter'] in (9,10): te=gtech(r['statement'],te)
    recs.append(dict(src='SCH',subject='linear_algebra' if la=='LA' else 'abstract_algebra',id=f"SCH | Prob.{r['chapter']}.{r['num']} (p.{r['page']})",statement=r['statement'],solution=r['solution'],technique=te,topics=[nm.lower()],prereq=pre,format=fmt(r['statement']),chapter=r['chapter'])); n+=1
print('schaums',n)
# ---- D&F solutions guide
SEC={(0,1):('basics',['Sets and set operations','Functions'],'well_defined'),(0,2):('integers',['Divisibility, primes and gcd','Induction and well-ordering'],'order_induction'),(0,3):('integers mod n',['Modular arithmetic'],'well_defined'),
(1,1):('group axioms',['Group axioms and examples','Binary operations and their laws'],'subgroup_test'),(1,2):('dihedral groups',['Group axioms and examples','Permutations and cycle notation'],'subgroup_test'),(1,3):('symmetric groups',['Permutations and cycle notation'],'permutations'),
(1,4):('matrix groups',['Group axioms and examples','Matrix arithmetic'],'subgroup_test'),(1,5):('quaternion group',['Group axioms and examples'],'subgroup_test'),(1,6):('homomorphisms and isomorphisms',['Homomorphisms and isomorphisms'],'hom_iso_construction'),(1,7):('group actions',['Group actions'],'orbit_stabilizer'),
(2,1):('subgroups',['Subgroups'],'subgroup_test'),(2,2):('centralizers and normalizers',['Subgroups','Group actions'],'orbit_stabilizer'),(2,3):('cyclic groups',['Cyclic groups, generators and element order'],'cyclic_order'),(2,4):('generated subgroups',['Subgroups','Cyclic groups, generators and element order'],'cyclic_order'),(2,5):('subgroup lattices',['Subgroups'],'subgroup_test'),
(3,1):('quotient groups',['Normal subgroups and quotient groups','Cosets'],'quotient'),(3,2):('cosets and Lagrange',['Cosets',"Lagrange's theorem and index"],'order_induction'),(3,3):('isomorphism theorems',['Isomorphism theorems','Homomorphisms and isomorphisms'],'hom_iso_construction'),(3,4):('composition series',['Normal subgroups and quotient groups'],'normality'),(3,5):('transpositions and alternating group',['Permutations and cycle notation'],'permutations')}
m=0
for r in json.load(open('dfsol_raw.json')):
    if r['bad']: continue
    nm,pre,te=SEC.get((r['ch'],r['sec']),('algebra',['Group axioms and examples'],'subgroup_test'))
    recs.append(dict(src='DFS',subject='abstract_algebra',id=f"DFS | D&F §{r['ch']}.{r['sec']} Ex.{r['ex']}",statement=r['statement'],solution=r['solution'],technique=te,topics=[nm],prereq=pre,format=fmt(r['statement']),chapter=r['ch'])); m+=1
print('dfsol',m)
json.dump(recs,open('solved_records.json','w'))
import collections; print(len(recs),collections.Counter(r['src'] for r in recs))
