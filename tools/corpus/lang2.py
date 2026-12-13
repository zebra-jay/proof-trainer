import json,re
d=[o for o in json.load(open('lang_all_exercises_raw.json')) if o['clean']]
def tech(s):
    for kw,t,pre,top in [(r'Sylow',"sylow",['Group actions',"Lagrange's theorem and index"],['sylow']),(r'normal subgroup|quotient',"quotient",['Normal subgroups and quotient groups'],['normal subgroups']),
        (r'cyclic|order of|element of order',"cyclic_order",['Cyclic groups, generators and element order'],['cyclic groups']),(r'permutation|symmetric group|S_?n',"permutations",['Permutations and cycle notation'],['permutations']),
        (r'operat|orbit|stabilizer|acts',"orbit_stabilizer",['Group actions'],['group actions']),(r'subgroup|group',"subgroup_test",['Group axioms and examples','Subgroups'],['groups']),
        (r'homomorphism|isomorphism',"hom_iso_construction",['Homomorphisms and isomorphisms'],['homomorphisms'])]:
        if re.search(kw,s,re.I): return t,pre,top
    return 'ring_ideal',['Rings and ideals'],['rings and modules']
probs=[]
for o in d:
    s=o['text']; t,pre,top=tech(s)
    fmt='example_counterexample' if re.search(r'example',s,re.I) else ('fluency_drill' if re.match(r'^(Compute|Find|Determine|Calculate)',s) else 'full_proof')
    probs.append({'number':f"LANG | p.{o['page']} Ex.{o['num']}",'statement':s,'solution':None,'techniques':[t],'format':fmt,'topics':top,
     'profile':{'difficulty':min(95,50+len(s)//15),'solutionSteps':None,'solutionWords':None,'argumentTypes':['direct'],'theorems':[],'skills':[],'prerequisites':pre,'confidence':'low',
     'rationale':'OCR-extracted from scanned Lang Algebra; heuristic profile; noisy statements excluded; verify against page image.'}})
json.dump(probs,open('lang_probs.json','w')); print(len(probs))
