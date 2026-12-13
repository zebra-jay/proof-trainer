import { describe, expect, it } from 'vitest';
import {
  GraphError, allPrerequisites, blockingRoots, buildGraph, learningFrontier, missingPrerequisites,
  resolveAll, resolveConcept, seedGraph, topologicalOrder,
} from './graph';

describe('knowledge graph', () => {
  const g = seedGraph();

  it('seed graph is a valid DAG and orders prerequisites first', () => {
    const order = topologicalOrder(g);
    expect(order).toHaveLength(g.nodes.size);
    const pos = new Map(order.map((id, i) => [id, i]));
    for (const [to, froms] of g.prereqs) for (const from of froms) expect(pos.get(from)!).toBeLessThan(pos.get(to)!);
  });

  it('resolves aliases and free-text phrases', () => {
    expect(resolveConcept(g, 'Subgroup test')).toBe('subgroups');
    expect(resolveConcept(g, 'subgroup_test')).toBe('subgroups');
    expect(resolveConcept(g, 'Factor group')).toBe('normal_subgroups');
    expect(resolveConcept(g, 'banach spaces')).toBeUndefined();
    const r = resolveAll(g, ['cosets', 'Lagrange theorem', 'mystery']);
    expect(r.ids.sort()).toEqual(['cosets', 'lagrange']);
    expect(r.unresolved).toEqual(['mystery']);
  });

  it('computes transitive prerequisites', () => {
    const pre = allPrerequisites(g, 'lagrange');
    expect(pre.has('equivalence_relations')).toBe(true);
    expect(pre.has('sets')).toBe(true);
    expect(pre.has('rings')).toBe(false);
  });

  it('gates on direct missing prerequisites and finds the roots of a gap', () => {
    expect(missingPrerequisites(g, 'lagrange', new Set(['cosets']))).toEqual([]);
    expect(missingPrerequisites(g, 'lagrange', new Set())).toEqual(['cosets']);
    const known = new Set(['sets', 'functions', 'relations']);
    const roots = blockingRoots(g, 'lagrange', known);
    expect(roots).toContain('equivalence_relations');
    expect(roots).toContain('binary_operations');
    expect(roots).not.toContain('lagrange');
  });

  it('frontier starts at the foundations and advances with demonstrated skill', () => {
    expect(learningFrontier(g, new Set())).toEqual(['sets']);
    const f = learningFrontier(g, new Set(['sets']));
    expect(f).toEqual(expect.arrayContaining(['functions', 'relations', 'number_systems', 'combinatorics']));
    expect(f).not.toContain('lagrange');
  });

  it('rejects cycles, unknown ids, and ambiguous names', () => {
    const n = (id: string, aliases: string[] = []) => ({ id, label: id, aliases });
    expect(() => buildGraph([n('a'), n('b')], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }])).toThrow(GraphError);
    expect(() => buildGraph([n('a')], [{ from: 'a', to: 'zzz' }])).toThrow(/Unknown/);
    expect(() => buildGraph([n('a', ['shared']), n('b', ['shared'])], [])).toThrow(/ambiguous/);
  });
});
