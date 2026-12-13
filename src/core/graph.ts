import { normalizeConceptKey } from './pool';

/** A canonical mathematical concept: definition, theorem, technique, or skill. */
export interface ConceptNode {
  id: string;
  label: string;
  /** Alternative phrasings that should resolve to this node (normalized on build). */
  aliases?: string[];
  area?: string;
}

/** `from` must be understood before `to`. */
export interface ConceptEdge {
  from: string;
  to: string;
}

export interface KnowledgeGraph {
  nodes: Map<string, ConceptNode>;
  /** concept id -> direct prerequisite ids */
  prereqs: Map<string, Set<string>>;
  /** concept id -> direct dependent ids */
  dependents: Map<string, Set<string>>;
  /** normalized label/alias/id -> concept id */
  lookup: Map<string, string>;
}

export class GraphError extends Error {}

/** Build and validate a graph. Throws GraphError on unknown ids, duplicate ids/aliases, or cycles. */
export function buildGraph(nodes: ConceptNode[], edges: ConceptEdge[]): KnowledgeGraph {
  const nodeMap = new Map<string, ConceptNode>();
  const lookup = new Map<string, string>();
  for (const n of nodes) {
    if (nodeMap.has(n.id)) throw new GraphError(`Duplicate concept id: ${n.id}`);
    nodeMap.set(n.id, n);
  }
  for (const n of nodes) {
    for (const name of [n.id, n.label, ...(n.aliases ?? [])]) {
      const key = normalizeConceptKey(name);
      if (!key) continue;
      const existing = lookup.get(key);
      if (existing && existing !== n.id) {
        throw new GraphError(`Name "${name}" is ambiguous between ${existing} and ${n.id}`);
      }
      lookup.set(key, n.id);
    }
  }
  const prereqs = new Map<string, Set<string>>();
  const dependents = new Map<string, Set<string>>();
  for (const id of nodeMap.keys()) {
    prereqs.set(id, new Set());
    dependents.set(id, new Set());
  }
  for (const e of edges) {
    if (!nodeMap.has(e.from)) throw new GraphError(`Unknown concept in edge: ${e.from}`);
    if (!nodeMap.has(e.to)) throw new GraphError(`Unknown concept in edge: ${e.to}`);
    if (e.from === e.to) throw new GraphError(`Self-dependency: ${e.from}`);
    prereqs.get(e.to)!.add(e.from);
    dependents.get(e.from)!.add(e.to);
  }
  const graph: KnowledgeGraph = { nodes: nodeMap, prereqs, dependents, lookup };
  const cycle = findCycle(graph);
  if (cycle) throw new GraphError(`Prerequisite cycle: ${cycle.join(' -> ')}`);
  return graph;
}

function findCycle(graph: KnowledgeGraph): string[] | null {
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    state.set(id, 1);
    stack.push(id);
    for (const next of graph.dependents.get(id) ?? []) {
      const s = state.get(next) ?? 0;
      if (s === 1) return [...stack.slice(stack.indexOf(next)), next];
      if (s === 0) {
        const found = visit(next);
        if (found) return found;
      }
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const id of graph.nodes.keys()) {
    if ((state.get(id) ?? 0) === 0) {
      const found = visit(id);
      if (found) return found;
    }
  }
  return null;
}

/** Resolve free text (a skill, topic, or prerequisite phrase) to a canonical concept id. */
export function resolveConcept(graph: KnowledgeGraph, raw: string): string | undefined {
  return graph.lookup.get(normalizeConceptKey(raw));
}

/** All (transitive) prerequisites of a concept. */
export function allPrerequisites(graph: KnowledgeGraph, id: string): Set<string> {
  const out = new Set<string>();
  const stack = [...(graph.prereqs.get(id) ?? [])];
  while (stack.length) {
    const cur = stack.pop()!;
    if (out.has(cur)) continue;
    out.add(cur);
    for (const p of graph.prereqs.get(cur) ?? []) stack.push(p);
  }
  return out;
}

/** Topological order: every concept appears after all its prerequisites. Ties broken by id for determinism. */
export function topologicalOrder(graph: KnowledgeGraph): string[] {
  const indeg = new Map<string, number>();
  for (const [id, p] of graph.prereqs) indeg.set(id, p.size);
  const ready = [...indeg].filter(([, d]) => d === 0).map(([id]) => id).sort();
  const order: string[] = [];
  while (ready.length) {
    const id = ready.shift()!;
    order.push(id);
    for (const dep of [...(graph.dependents.get(id) ?? [])].sort()) {
      const d = (indeg.get(dep) ?? 0) - 1;
      indeg.set(dep, d);
      if (d === 0) {
        ready.push(dep);
        ready.sort();
      }
    }
  }
  return order;
}

/**
 * Direct prerequisites of `id` that are not yet demonstrated.
 * Only direct prerequisites gate: if the learner has shown a concept, its own prerequisites are implied by that demonstration.
 */
export function missingPrerequisites(graph: KnowledgeGraph, id: string, demonstrated: ReadonlySet<string>): string[] {
  return [...(graph.prereqs.get(id) ?? [])].filter((p) => !demonstrated.has(p)).sort();
}

/** Concepts the learner has not demonstrated but whose direct prerequisites all are: what to learn next. */
export function learningFrontier(graph: KnowledgeGraph, demonstrated: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const id of graph.nodes.keys()) {
    if (demonstrated.has(id)) continue;
    if (missingPrerequisites(graph, id, demonstrated).length === 0) out.push(id);
  }
  return out.sort();
}

/**
 * Walk back from a concept to the earliest undemonstrated concepts that block it (the "roots of the gap").
 * Useful for just-in-time teaching: these are what to teach first.
 */
export function blockingRoots(graph: KnowledgeGraph, id: string, demonstrated: ReadonlySet<string>): string[] {
  const roots = new Set<string>();
  const seen = new Set<string>();
  const walk = (cur: string) => {
    if (seen.has(cur)) return;
    seen.add(cur);
    const missing = missingPrerequisites(graph, cur, demonstrated);
    if (missing.length === 0) {
      if (cur !== id) roots.add(cur);
      return;
    }
    for (const m of missing) walk(m);
  };
  walk(id);
  return [...roots].sort();
}

/** Map free-text concept phrases to graph ids, reporting phrases that could not be resolved. */
export function resolveAll(graph: KnowledgeGraph, phrases: string[]): { ids: string[]; unresolved: string[] } {
  const ids = new Set<string>();
  const unresolved: string[] = [];
  for (const p of phrases) {
    const id = resolveConcept(graph, p);
    if (id) ids.add(id);
    else if (p.trim()) unresolved.push(p);
  }
  return { ids: [...ids], unresolved };
}

/** Seed prerequisite graph for introductory algebra. Aliases were grown from the phrases actually used in the batch-1 problem packs. Meant to be reviewed and extended, not treated as final. */
export const SEED_NODES: ConceptNode[] = [
  { id: 'sets', label: 'Sets and set operations', area: 'foundations', aliases: ['set theory', 'union and intersection', 'finite sets', 'membership notation'] },
  { id: 'number_systems', label: 'Number systems and arithmetic', area: 'foundations', aliases: ['integers', 'integer arithmetic', 'integer powers', 'rational numbers', 'rational arithmetic', 'equivalent fractions', 'decimal expansion', 'real arithmetic', 'real and complex numbers', 'complex numbers', 'integers under addition', 'equality', 'addition'] },
  { id: 'functions', label: 'Functions', area: 'foundations', aliases: ['maps', 'injective surjective bijective', 'function composition', 'composition of functions', 'composition', 'bijection', 'injectivity and surjectivity', 'surjectivity', 'identity map', 'equality of functions', 'functions as transformations'] },
  { id: 'relations', label: 'Relations', area: 'foundations' },
  { id: 'combinatorics', label: 'Counting', area: 'foundations', aliases: ['factorials', 'combinatorial counting'] },
  { id: 'induction', label: 'Induction and well-ordering', area: 'foundations', aliases: ['mathematical induction', 'well ordering'] },
  { id: 'divisibility', label: 'Divisibility, primes and gcd', area: 'number theory', aliases: ['euclidean algorithm', 'gcd', 'definition of divisibility', 'prime numbers', 'composite integers', 'prime factorization', 'coprime integers', 'lowest terms', 'least common multiple'] },
  { id: 'modular_arithmetic', label: 'Modular arithmetic', area: 'number theory', aliases: ['congruences', 'integers mod n', 'modular addition', 'congruence classes'] },
  { id: 'equivalence_relations', label: 'Equivalence relations and partitions', area: 'foundations', aliases: ['equivalence classes', 'partitions'] },
  { id: 'binary_operations', label: 'Binary operations and their laws', area: 'groups', aliases: ['associativity', 'identity', 'closure', 'cancellation', 'inverse', 'inverses', 'group operation', 'group multiplication', 'group notation'] },
  { id: 'group_axioms', label: 'Group axioms and examples', area: 'groups', aliases: ['definition of a group', 'group', 'group inverse', 'non abelian examples', 'sets of actions'] },
  { id: 'subgroups', label: 'Subgroups', area: 'groups', aliases: ['subgroup', 'subgroup test', 'subgroup criterion', 'additive subgroup', 'center'] },
  { id: 'cyclic_groups', label: 'Cyclic groups, generators and element order', area: 'groups', aliases: ['order of an element', 'element order', 'element orders', 'finite element order', 'powers of a group element', 'generators', 'cyclic group', 'finite group order'] },
  { id: 'permutations', label: 'Permutations and cycle notation', area: 'groups', aliases: ['symmetric group', 'cycle decomposition', 'cycle notation', 'permutation composition', 'permutation inverse', 'permutation powers', 'permutation as a bijection', 'permutation groups', 'transposition', 'transpositions', 'parity', 'disjointness'] },
  { id: 'direct_products', label: 'Direct products', area: 'groups', aliases: ['direct product'] },
  { id: 'cosets', label: 'Cosets', area: 'groups', aliases: ['coset', 'left coset'] },
  { id: 'lagrange', label: "Lagrange's theorem and index", area: 'groups', aliases: ['lagrange theorem', 'index', 'finite index', 'finite groups'] },
  { id: 'homomorphisms', label: 'Homomorphisms and isomorphisms', area: 'groups', aliases: ['homomorphism', 'isomorphism', 'group homomorphism'] },
  { id: 'normal_subgroups', label: 'Normal subgroups and quotient groups', area: 'groups', aliases: ['quotient group', 'quotient groups', 'normal subgroup', 'factor group'] },
  { id: 'presentations', label: 'Generators and relations', area: 'groups', aliases: ['group presentation', 'group presentations', 'generators and relations'] },
  { id: 'isomorphism_theorems', label: 'Isomorphism theorems', area: 'groups', aliases: ['first isomorphism theorem'] },
  { id: 'group_actions', label: 'Group actions', area: 'groups', aliases: ['orbit stabilizer', 'group action'] },
  { id: 'rings', label: 'Rings and ideals', area: 'rings', aliases: ['ring', 'ideal', 'ring axioms', 'ring multiplication'] },
  { id: 'quotient_rings', label: 'Quotient rings', area: 'rings', aliases: ['ring homomorphism'] },
  { id: 'polynomials', label: 'Polynomial rings', area: 'rings', aliases: ['polynomial', 'polynomial division', 'polynomial addition', 'leading coefficient', 'polynomial arithmetic', 'polynomial factorization', 'elementary symmetric functions'] },
  { id: 'fields', label: 'Fields and field extensions', area: 'fields', aliases: ['field', 'field axioms', 'infinite fields', 'nonzero scalars'] },
  { id: 'matrix_algebra', label: 'Matrix arithmetic', area: 'linear algebra', aliases: ['matrix', 'matrix multiplication', 'matrix products', 'transpose', 'matrix transpose', 'matrix transpose conjugate transpose', 'conjugate transpose', 'complex conjugation', 'complex matrices', 'inverse matrices', 'matrix inverse', 'invertibility', 'matrix powers', 'matrix dimensions', 'triangular matrices', 'symmetric matrix', 'symmetric matrices', 'nilpotent matrix'] },
  { id: 'linear_systems', label: 'Linear systems and elimination', area: 'linear algebra', aliases: ['gaussian elimination', 'linear equations', 'linear system', 'linear systems'] },
  { id: 'vector_spaces', label: 'Vector spaces and subspaces', area: 'linear algebra', aliases: ['vector space', 'subspace', 'vector space axioms', 'vector addition', 'scalar multiplication'] },
  { id: 'span_basis', label: 'Span, independence, basis and dimension', area: 'linear algebra', aliases: ['span', 'linear combination', 'linear combinations', 'linear independence', 'linear dependence', 'basis', 'dimension', 'basis and dimension'] },
  { id: 'linear_maps', label: 'Linear transformations', area: 'linear algebra', aliases: ['linear map', 'linear transformation', 'kernel'] },
  { id: 'determinants', label: 'Determinants', area: 'linear algebra', aliases: ['determinant', 'determinant properties'] },
  { id: 'eigenvalues', label: 'Eigenvalues and eigenvectors', area: 'linear algebra', aliases: ['eigenvalue', 'eigenvector', 'characteristic polynomial'] },
  { id: 'inner_products', label: 'Inner product spaces', area: 'linear algebra', aliases: ['inner product', 'orthogonality', 'quadratic forms'] },
];

export const SEED_EDGES: ConceptEdge[] = [
  ['sets', 'functions'], ['sets', 'relations'], ['relations', 'equivalence_relations'], ['sets', 'combinatorics'],
  ['sets', 'number_systems'], ['number_systems', 'induction'], ['induction', 'divisibility'], ['number_systems', 'divisibility'],
  ['divisibility', 'modular_arithmetic'], ['equivalence_relations', 'modular_arithmetic'],
  ['functions', 'binary_operations'], ['binary_operations', 'group_axioms'],
  ['group_axioms', 'subgroups'], ['subgroups', 'cyclic_groups'], ['divisibility', 'cyclic_groups'],
  ['functions', 'permutations'], ['group_axioms', 'permutations'], ['combinatorics', 'permutations'],
  ['group_axioms', 'direct_products'],
  ['equivalence_relations', 'cosets'], ['subgroups', 'cosets'], ['cosets', 'lagrange'],
  ['group_axioms', 'homomorphisms'], ['functions', 'homomorphisms'],
  ['cosets', 'normal_subgroups'], ['homomorphisms', 'normal_subgroups'],
  ['cyclic_groups', 'presentations'], ['homomorphisms', 'presentations'],
  ['normal_subgroups', 'isomorphism_theorems'], ['lagrange', 'group_actions'], ['permutations', 'group_actions'],
  ['group_axioms', 'rings'], ['homomorphisms', 'rings'], ['rings', 'quotient_rings'], ['normal_subgroups', 'quotient_rings'],
  ['rings', 'polynomials'], ['rings', 'fields'], ['polynomials', 'fields'],
  ['number_systems', 'matrix_algebra'], ['matrix_algebra', 'linear_systems'],
  ['fields', 'vector_spaces'], ['vector_spaces', 'span_basis'], ['linear_systems', 'span_basis'],
  ['span_basis', 'linear_maps'], ['matrix_algebra', 'linear_maps'], ['linear_maps', 'determinants'],
  ['determinants', 'eigenvalues'], ['polynomials', 'eigenvalues'], ['vector_spaces', 'inner_products'], ['linear_maps', 'inner_products'],
].map(([from, to]) => ({ from, to }));

export function seedGraph(): KnowledgeGraph {
  return buildGraph(SEED_NODES, SEED_EDGES);
}
