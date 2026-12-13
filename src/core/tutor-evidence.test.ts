import { describe, expect, it } from 'vitest';
import type { Verdict } from '../shared/types';
import { EMPTY_EVIDENCE_LEDGER, summarizeCapability } from './learner-evidence';
import { recordTutorVerdictEvidence, scoreVerdictQuality } from './tutor-evidence';

function verdict(overrides: Partial<Verdict> = {}): Verdict {
  return {
    steps: [
      { n: 1, text: 'Use the definition.', status: 'valid', loadBearing: true, note: '' },
      { n: 2, text: 'Conclude the target.', status: 'valid', loadBearing: true, note: '' },
    ],
    holds: true,
    firstBreakStep: null,
    errorType: null,
    confidence: 'high',
    summary: 'A complete proof.',
    ...overrides,
  };
}

function input(overrides: Partial<Parameters<typeof recordTutorVerdictEvidence>[0]> = {}) {
  return {
    ledger: EMPTY_EVIDENCE_LEDGER,
    verdict: verdict(),
    nodeIds: ['group_axioms'],
    dimension: 'execution' as const,
    taskId: 'exercise-1-variant-a',
    attemptId: 'attempt-1',
    assistance: 'none' as const,
    occurredAt: '2026-12-13T10:00:00Z',
    ...overrides,
  };
}

describe('tutor verdict evidence adapter', () => {
  it('records a confident cold proof as independent success for the explicitly selected capability', () => {
    const result = recordTutorVerdictEvidence(input());
    expect(result.outcome).toBe('success');
    expect(result.quality).toBe(1);
    expect(result.observations[0]).toMatchObject({
      nodeId: 'group_axioms',
      dimension: 'execution',
      kind: 'independent',
      outcome: 'success',
      assistance: 'none',
      confidence: 0.9,
      quality: 1,
      taskId: 'exercise-1-variant-a',
    });
    expect(summarizeCapability(result.ledger, 'group_axioms', 'execution').status).toBe('emerging');
  });

  it('records hint-assisted success as assisted rather than independent evidence', () => {
    const result = recordTutorVerdictEvidence(input({ assistance: 'hint' }));
    expect(result.observations[0].kind).toBe('assisted');
    expect(result.observations[0].assistance).toBe('hint');
    expect(summarizeCapability(result.ledger, 'group_axioms', 'execution').status).toBe('assisted');
  });

  it('keeps worked-example and full-solution assistance distinct', () => {
    const worked = recordTutorVerdictEvidence(input({ assistance: 'worked_example' }));
    const solution = recordTutorVerdictEvidence(input({ assistance: 'solution' }));
    expect(worked.observations[0]).toMatchObject({ kind: 'assisted', assistance: 'worked_example' });
    expect(solution.observations[0]).toMatchObject({ kind: 'assisted', assistance: 'solution' });
  });

  it('does not let a low-confidence correct verdict satisfy the evidence confidence threshold', () => {
    const result = recordTutorVerdictEvidence(input({
      verdict: verdict({ confidence: 'low' }),
    }));
    expect(result.observations[0].confidence).toBe(0.35);
    expect(summarizeCapability(result.ledger, 'group_axioms', 'execution').status).toBe('emerging');
    expect(summarizeCapability(result.ledger, 'group_axioms', 'execution').independentSuccessCount).toBe(0);
  });

  it('uses weighted quality and does not call a load-bearing gap a success', () => {
    const routineGap = verdict({
      holds: true,
      steps: [
        { n: 1, text: 'Main step', status: 'valid', loadBearing: true, note: '' },
        { n: 2, text: 'Routine detail', status: 'unjustified', loadBearing: false, note: '' },
      ],
    });
    expect(scoreVerdictQuality(routineGap)).toBeCloseTo(5 / 6);
    expect(recordTutorVerdictEvidence(input({ verdict: routineGap })).outcome).toBe('success');

    const loadBearingGap = verdict({
      holds: false,
      steps: [
        { n: 1, text: 'Main step', status: 'unjustified', loadBearing: true, note: '' },
        { n: 2, text: 'Conclusion', status: 'valid', loadBearing: false, note: '' },
      ],
    });
    expect(scoreVerdictQuality(loadBearingGap)).toBeCloseTo(1 / 3);
    expect(recordTutorVerdictEvidence(input({ verdict: loadBearingGap })).outcome).toBe('failure');
  });

  it('deduplicates canonical nodes and records separate evidence for each', () => {
    const result = recordTutorVerdictEvidence(input({
      nodeIds: ['group_axioms', 'group_axioms', 'subgroups'],
    }));
    expect(result.observations.map((item) => item.nodeId)).toEqual(['group_axioms', 'subgroups']);
    expect(result.ledger.observations).toHaveLength(2);
  });

  it('requires explicit canonical nodes, task identity, and attempt identity', () => {
    expect(() => recordTutorVerdictEvidence(input({ nodeIds: [] }))).toThrow(/canonical node ID/);
    expect(() => recordTutorVerdictEvidence(input({ taskId: ' ' }))).toThrow(/taskId/);
    expect(() => recordTutorVerdictEvidence(input({ attemptId: ' ' }))).toThrow(/attemptId/);
  });

  it('rejects reusing an attempt identity rather than overwriting evidence', () => {
    const first = recordTutorVerdictEvidence(input());
    expect(() => recordTutorVerdictEvidence(input({ ledger: first.ledger }))).toThrow(/Duplicate evidence id/);
  });

  it('rejects a verdict without proof steps', () => {
    expect(() => recordTutorVerdictEvidence(input({ verdict: verdict({ steps: [] }) }))).toThrow(/at least one proof step/);
  });

  it('does not mutate the original ledger', () => {
    const original = EMPTY_EVIDENCE_LEDGER;
    const result = recordTutorVerdictEvidence(input({ ledger: original }));
    expect(original.observations).toHaveLength(0);
    expect(result.ledger.observations).toHaveLength(1);
  });
});
