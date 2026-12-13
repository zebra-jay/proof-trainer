import { describe, expect, it } from 'vitest';
import { emptyProblemProfileVector } from './profile-vector';
import { assessChallengeFit } from './challenge-fit';
import { EMPTY_EVIDENCE_LEDGER, recordEvidence } from './learner-evidence';
import { seedGraph } from './graph';
import type { Problem } from '../shared/types';

function problem(vector = emptyProblemProfileVector()): Problem {
  return {
    id: 'challenge-problem',
    book: 'Test',
    number: '1',
    statement: 'Prove that the intersection of two subgroups is a subgroup.',
    solution: 'By the subgroup criterion.',
    trust: 'verified',
    techniques: ['subgroup_test'],
    difficulty: 4,
    createdAt: '2026-12-01T00:00:00Z',
    profileVector: vector,
  };
}

function strategyLedger() {
  return recordEvidence(EMPTY_EVIDENCE_LEDGER, {
    id: 'strategy-1',
    nodeId: 'subgroups',
    dimension: 'strategy',
    taskId: 'strategy-task-1',
    kind: 'independent',
    outcome: 'success',
    assistance: 'none',
    confidence: 0.9,
    quality: 0.9,
    occurredAt: '2026-12-01T10:00:00Z',
    provenance: { source: 'problem_attempt', sourceId: 'strategy-attempt-1' },
  });
}

describe('multidimensional challenge fit', () => {
  it('matches strategic demand to the strategy evidence for the same canonical concept', () => {
    const vector = emptyProblemProfileVector();
    vector.strategicDemand = {
      value: 0.45, confidence: 0.95, source: 'human_review', rationale: 'Requires choosing a useful criterion.',
    };
    const fit = assessChallengeFit(problem(vector), strategyLedger(), seedGraph());
    expect(fit.score).toBe(1);
    expect(fit.signals).toMatchObject([
      { nodeId: 'subgroups', dimension: 'strategy', axis: 'strategicDemand', status: 'emerging', demand: 0.45, target: 0.45 },
    ]);
  });

  it('keeps independent axes separate rather than collapsing them into one difficulty label', () => {
    const vector = emptyProblemProfileVector();
    vector.strategicDemand = {
      value: 0.45, confidence: 0.9, source: 'human_review', rationale: 'Method selection.',
    };
    vector.technicalDemand = {
      value: 0.9, confidence: 0.9, source: 'author_solution', rationale: 'Long technical execution.',
    };
    const ledger = strategyLedger();
    const fit = assessChallengeFit(problem(vector), ledger, seedGraph());
    expect(fit.signals.map((signal) => signal.axis)).toEqual(['strategicDemand']);
    expect(fit.score).toBe(1);
    // No execution evidence exists, so technical demand is not compared to a guessed target.
  });

  it('ignores unknown and low-confidence demand values and never imputes from legacy difficulty', () => {
    const vector = emptyProblemProfileVector();
    vector.strategicDemand = {
      value: 0.9, confidence: 0.69, source: 'model_estimate', rationale: 'Low-confidence estimate.',
    };
    const fit = assessChallengeFit(problem(vector), strategyLedger(), seedGraph());
    expect(fit.score).toBeNull();
    expect(fit.signals).toHaveLength(0);

    const legacy = problem(emptyProblemProfileVector());
    legacy.difficulty = 100;
    expect(assessChallengeFit(legacy, strategyLedger(), seedGraph()).score).toBeNull();
  });

  it('uses a high-confidence effort estimate but ignores uncertain effort', () => {
    const vector = emptyProblemProfileVector();
    vector.estimatedEffortMinutes = {
      value: 45, confidence: 0.9, source: 'human_review', rationale: 'Long multi-claim proof.',
    };
    expect(assessChallengeFit(problem(vector), strategyLedger()).effortMinutes).toBe(45);
    vector.estimatedEffortMinutes.confidence = 0.69;
    expect(assessChallengeFit(problem(vector), strategyLedger()).effortMinutes).toBeNull();

    vector.estimatedEffortMinutes.confidence = 0.9;
    expect(assessChallengeFit(problem(vector)).effortMinutes).toBe(45);
  });

  it('does not score a problem when the learner has no evidence for its concepts', () => {
    const vector = emptyProblemProfileVector();
    vector.strategicDemand = {
      value: 0.5, confidence: 0.9, source: 'human_review', rationale: 'Reviewed.',
    };
    expect(assessChallengeFit(problem(vector), EMPTY_EVIDENCE_LEDGER).score).toBeNull();
  });
});
