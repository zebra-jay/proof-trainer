import { describe, expect, it } from 'vitest';
import { allPrerequisites, seedGraph, type KnowledgeGraph } from './graph';
import {
  createDiagnostic, nextProbe, placement, recordResult, toEvidence, assessNodes,
  type DiagnosticProbe, type DiagnosticState, type ProbeOutcome,
} from './diagnostic';
import { EMPTY_EVIDENCE_LEDGER, recordEvidence, summarizeCapability, type EvidenceLedger } from './learner-evidence';

const g = seedGraph();
const T = '2026-12-13T12:00:00Z';
const probesFor = (graph: KnowledgeGraph): DiagnosticProbe[] =>
  [...graph.nodes.keys()].sort().map((id) => ({ id: `p-${id}`, nodeId: id, dimension: 'execution' as const }));

/** A learner who truly knows a prerequisite-closed set; answers every probe consistently. */
function oracleKnown(graph: KnowledgeGraph, seeds: string[]): Set<string> {
  const known = new Set<string>();
  for (const s of seeds) { known.add(s); allPrerequisites(graph, s).forEach((p) => known.add(p)); }
  return known;
}

function runOracle(known: Set<string>, maxProbes: number, ledger?: EvidenceLedger): { state: DiagnosticState; asked: string[] } {
  let state = createDiagnostic(g, 'diag-oracle', probesFor(g), { maxProbes });
  const asked: string[] = [];
  for (;;) {
    const next = nextProbe(g, state, ledger);
    if (!next) break;
    asked.push(next.probe.nodeId);
    const outcome: ProbeOutcome = known.has(next.probe.nodeId) ? 'success' : 'failure';
    state = recordResult(state, { probeId: next.probe.id, outcome, assistance: 'none', answeredAt: T });
  }
  return { state, asked };
}

describe('diagnostic placement', () => {
  it('starts mid-graph, not at a root or a leaf', () => {
    const state = createDiagnostic(g, 'd1', probesFor(g));
    const first = nextProbe(g, state)!;
    expect(allPrerequisites(g, first.probe.nodeId).size).toBeGreaterThan(0);
    expect(g.dependents.get(first.probe.nodeId)!.size).toBeGreaterThan(0);
    expect(first.reason).toMatch(/Resolves up to/);
  });

  it('independent success infers prerequisites as known (not as direct evidence)', () => {
    let state = createDiagnostic(g, 'd2', probesFor(g));
    state = recordResult(state, { probeId: 'p-lagrange', outcome: 'success', assistance: 'none', answeredAt: T });
    const a = assessNodes(g, state);
    expect(a.get('lagrange')!.belief).toBe('known');
    expect(a.get('cosets')!.belief).toBe('inferred_known');
    expect(a.get('cosets')!.direct).toBe(false);
    expect(a.get('sets')!.belief).toBe('inferred_known');
    expect(a.get('rings')!.belief).toBe('unknown');
    // inferred nodes are not probed again
    const rest = new Set<string>();
    let s2 = state;
    for (let i = 0; i < 12; i++) { const n = nextProbe(g, s2); if (!n) break; rest.add(n.probe.nodeId); s2 = recordResult(s2, { probeId: n.probe.id, outcome: 'success', assistance: 'none', answeredAt: T }); }
    expect(rest.has('cosets')).toBe(false);
  });

  it('independent failure marks dependents as not yet reachable and steers probing downward', () => {
    let state = createDiagnostic(g, 'd3', probesFor(g));
    state = recordResult(state, { probeId: 'p-cosets', outcome: 'failure', assistance: 'none', answeredAt: T });
    const a = assessNodes(g, state);
    expect(a.get('cosets')!.belief).toBe('gap');
    expect(a.get('lagrange')!.belief).toBe('inferred_gap');
    expect(a.get('normal_subgroups')!.belief).toBe('inferred_gap');
    expect(a.get('sets')!.belief).toBe('unknown');
    const next = nextProbe(g, state)!;
    expect(['lagrange', 'normal_subgroups', 'isomorphism_theorems']).not.toContain(next.probe.nodeId);
  });

  it('assisted success neither marks a node known nor propagates', () => {
    let state = createDiagnostic(g, 'd4', probesFor(g));
    state = recordResult(state, { probeId: 'p-lagrange', outcome: 'success', assistance: 'hint', answeredAt: T });
    const a = assessNodes(g, state);
    expect(a.get('lagrange')!.belief).toBe('unknown');
    expect(a.get('cosets')!.belief).toBe('unknown');
    expect(placement(g, state).byDimension.execution!.assisted).toBe(1);
    expect(toEvidence(state)[0].kind).toBe('assisted');
  });

  it('partial results are unresolved and do not propagate', () => {
    let state = createDiagnostic(g, 'd5', probesFor(g));
    state = recordResult(state, { probeId: 'p-cosets', outcome: 'partial', assistance: 'none', answeredAt: T });
    const a = assessNodes(g, state);
    expect(a.get('cosets')!.belief).toBe('partial');
    expect(a.get('sets')!.belief).toBe('unknown');
    expect(placement(g, state).unresolved).toContain('cosets');
  });

  it('respects the probe budget and reports exhaustion', () => {
    const { state, asked } = runOracle(oracleKnown(g, ['cosets']), 3);
    expect(asked).toHaveLength(3);
    expect(nextProbe(g, state)).toBeNull();
    const p = placement(g, state);
    expect(p.status).toBe('budget_exhausted');
    expect(p.probesRemaining).toBe(0);
    expect(() => recordResult(state, { probeId: 'p-sets', outcome: 'success', assistance: 'none', answeredAt: T })).toThrow(/budget/);
  });

  it('places uneven learners with far fewer probes than concepts, and never overreaches', () => {
    const cases = [
      ['cosets', 'matrix_algebra'],
      ['sets'],
      ['permutations', 'linear_systems'],
      ['eigenvalues'],
      [],
    ];
    for (const seeds of cases) {
      const truth = oracleKnown(g, seeds);
      const { state, asked } = runOracle(truth, 14);
      expect(asked.length).toBeLessThan(g.nodes.size);
      const p = placement(g, state);
      // consistent learner: every concept placed as known really is known
      for (const k of p.known) expect(truth.has(k)).toBe(true);
      // every frontier concept: all direct prerequisites really known, concept itself not known
      for (const f of p.frontier) {
        expect(truth.has(f.nodeId)).toBe(false);
        for (const pre of g.prereqs.get(f.nodeId)!) expect(truth.has(pre)).toBe(true);
      }
      expect(p.conflicts).toEqual([]);
    }
  });

  it('a diagnostic that runs to completion pins the exact boundary for a consistent learner', () => {
    const truth = oracleKnown(g, ['cosets', 'matrix_algebra']);
    const { state } = runOracle(truth, g.nodes.size);
    const p = placement(g, state);
    expect(p.status).toBe('complete');
    expect(new Set(p.known)).toEqual(truth);
    expect(p.unresolved).toEqual([]);
    expect(p.frontier.map((f) => f.nodeId)).toContain('lagrange');
    expect(p.frontier.map((f) => f.nodeId)).toContain('linear_systems');
  });

  it('reports blocking roots for gaps whose prerequisites are not secure', () => {
    let state = createDiagnostic(g, 'd6', probesFor(g));
    state = recordResult(state, { probeId: 'p-sets', outcome: 'failure', assistance: 'none', answeredAt: T });
    const p = placement(g, state);
    expect(p.known).toEqual([]);
    expect(p.frontier.map((f) => f.nodeId)).toEqual(['sets']);
    expect(p.frontier[0].kind).toBe('repair');
    const lag = p.gaps.find((x) => x.nodeId === 'lagrange')!;
    expect(lag.blockingRoots).toContain('sets');
  });

  it('flags contradictory results for review', () => {
    let state = createDiagnostic(g, 'd7', probesFor(g));
    state = recordResult(state, { probeId: 'p-cosets', outcome: 'failure', assistance: 'none', answeredAt: T });
    state = recordResult(state, { probeId: 'p-lagrange', outcome: 'success', assistance: 'none', answeredAt: T });
    const p = placement(g, state);
    expect(p.conflicts.length).toBeGreaterThan(0);
  });

  it('honours prior demonstrated evidence and does not re-probe it', () => {
    let ledger: EvidenceLedger = EMPTY_EVIDENCE_LEDGER;
    for (let i = 0; i < 2; i++) {
      ledger = recordEvidence(ledger, {
        id: `e${i}`, nodeId: 'sets', dimension: 'execution', taskId: `t${i}`, kind: 'independent', outcome: 'success',
        assistance: 'none', confidence: 0.9, quality: 0.9, occurredAt: T, provenance: { source: 'problem_attempt', sourceId: `x${i}` },
      });
    }
    expect(summarizeCapability(ledger, 'sets', 'execution').status).toBe('demonstrated');
    const state = createDiagnostic(g, 'd8', probesFor(g));
    expect(placement(g, state, ledger).known).toContain('sets');
    const { asked } = runOracle(oracleKnown(g, ['sets', 'functions']), 14, ledger);
    expect(asked).not.toContain('sets');
  });

  it('emits evidence a single probe cannot turn into mastery', () => {
    let state = createDiagnostic(g, 'd9', probesFor(g));
    state = recordResult(state, { probeId: 'p-cosets', outcome: 'success', assistance: 'none', answeredAt: T });
    let ledger: EvidenceLedger = EMPTY_EVIDENCE_LEDGER;
    for (const e of toEvidence(state)) ledger = recordEvidence(ledger, e);
    expect(ledger.observations).toHaveLength(1);
    expect(ledger.observations[0].provenance.source).toBe('diagnostic');
    expect(summarizeCapability(ledger, 'cosets', 'execution').status).not.toBe('demonstrated');
    // inferred prerequisites are never written as evidence
    expect(ledger.observations.map((o) => o.nodeId)).toEqual(['cosets']);
  });

  it('samples across capability dimensions and areas when asked to', () => {
    const probes: DiagnosticProbe[] = [
      { id: 'a', nodeId: 'cosets', dimension: 'execution' },
      { id: 'b', nodeId: 'eigenvalues', dimension: 'execution' },
      { id: 'c', nodeId: 'eigenvalues', dimension: 'theorem_recognition' },
    ];
    let state = createDiagnostic(g, 'd10', probes, { maxProbes: 3 });
    state = recordResult(state, { probeId: 'a', outcome: 'partial', assistance: 'none', answeredAt: T });
    const n = nextProbe(g, state)!;
    expect(n.score.areaBonus).toBeGreaterThan(0);
  });

  it('validates probes and results', () => {
    expect(() => createDiagnostic(g, 'x', [{ id: 'p', nodeId: 'nope', dimension: 'recall' }])).toThrow(/unknown concept/);
    expect(() => createDiagnostic(g, 'x', [{ id: 'p', nodeId: 'sets', dimension: 'recall' }, { id: 'p', nodeId: 'functions', dimension: 'recall' }])).toThrow(/Duplicate/);
    expect(() => createDiagnostic(g, '', [])).toThrow();
    const state = createDiagnostic(g, 'x', probesFor(g));
    expect(() => recordResult(state, { probeId: 'zzz', outcome: 'success', assistance: 'none', answeredAt: T })).toThrow(/Unknown probe/);
    expect(() => recordResult(state, { probeId: 'p-sets', outcome: 'success', assistance: 'none', answeredAt: 'not a date' })).toThrow(/ISO/);
    const s2 = recordResult(state, { probeId: 'p-sets', outcome: 'success', assistance: 'none', answeredAt: T });
    expect(() => recordResult(s2, { probeId: 'p-sets', outcome: 'success', assistance: 'none', answeredAt: T })).toThrow(/already answered/);
  });

  it('handles an empty probe set safely', () => {
    const state = createDiagnostic(g, 'empty', []);
    expect(nextProbe(g, state)).toBeNull();
    const p = placement(g, state);
    expect(p.status).toBe('complete');
    expect(p.frontier.map((f) => f.nodeId)).toEqual(['sets']);
  });
});
