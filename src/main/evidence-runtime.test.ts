import { describe, expect, it } from 'vitest';
import type { Problem, Verdict } from '../shared/types';
import { summarizeCapability } from '../core/learner-evidence';
import type { AttemptRow } from './db';
import { openDb, Store } from './db';
import { recordCompletedAttemptEvidence } from './evidence-runtime';

function verdict(overrides: Partial<Verdict> = {}): Verdict {
  return {
    steps: [{ n: 1, text: 'Use the subgroup test.', status: 'valid', loadBearing: true, note: '' }],
    holds: true,
    firstBreakStep: null,
    errorType: null,
    bottleneck: null,
    confidence: 'high',
    summary: 'The proof is correct.',
    ...overrides,
  };
}

function problem(overrides: Partial<Problem> = {}): Problem {
  return {
    id: 'problem-1',
    book: 'Abstract Algebra',
    number: '1.1',
    statement: 'Prove that H is a subgroup.',
    solution: 'Check closure and inverses.',
    trust: 'book',
    techniques: ['subgroup_test'],
    difficulty: 20,
    createdAt: '2026-12-01T10:00:00.000Z',
    format: 'full_proof',
    canonicalKey: 'canonical-problem-1',
    profile: {
      difficulty: 20,
      solutionSteps: 3,
      solutionWords: 30,
      argumentTypes: ['direct'],
      theorems: [],
      skills: ['subgroup test'],
      prerequisites: [],
      confidence: 'high',
      rationale: 'Reviewed problem profile.',
    },
    ...overrides,
  };
}

function attempt(overrides: Partial<AttemptRow> = {}): AttemptRow {
  return {
    id: 'attempt-1',
    problemId: 'problem-1',
    reviewOf: null,
    kind: 'new',
    mode: 'cold',
    sessionDate: '2026-12-01',
    startedAt: '2026-12-01T10:00:00.000Z',
    lastProgressAt: '2026-12-01T10:05:00.000Z',
    endedAt: '2026-12-01T10:05:00.000Z',
    activeSeconds: 300,
    hintLevel: 0,
    phase: 'done',
    planTechnique: 'subgroup_test',
    planText: 'Use the subgroup test.',
    solutionText: 'The identity is present and closure/inverses hold.',
    selfGrade: 'hit',
    verdict: verdict(),
    verdictWithheld: null,
    outcome: 'hit',
    errorType: null,
    disputed: false,
    calibration: 'agree',
    ...overrides,
  };
}

function setup(problemOverrides: Partial<Problem> = {}, attemptOverrides: Partial<AttemptRow> = {}) {
  const db = openDb(':memory:');
  const store = new Store(db);
  store.insertProblem(problem(problemOverrides));
  store.insertAttempt(attempt(attemptOverrides));
  return { db, store };
}

describe('completed attempt evidence integration', () => {
  it('records one independent execution observation for a clean full-proof attempt', () => {
    const { db, store } = setup();
    try {
      const result = recordCompletedAttemptEvidence(store, 'attempt-1');
      expect(result).toMatchObject({ recorded: true, nodeId: 'subgroups', dimension: 'execution', outcome: 'success', quality: 1 });
      const ledger = store.getEvidenceLedger();
      expect(ledger.observations).toHaveLength(1);
      expect(ledger.observations[0]).toMatchObject({
        id: 'attempt-1:subgroups:execution',
        taskId: 'canonical-problem-1',
        kind: 'independent',
        assistance: 'none',
        provenance: { source: 'problem_attempt', sourceId: 'attempt-1' },
      });
      expect(summarizeCapability(ledger, 'subgroups', 'execution').status).toBe('emerging');
    } finally {
      db.close();
    }
  });

  it('uses the structured bottleneck instead of the broad exercise format for a failed proof', () => {
    const { db, store } = setup({}, {
      verdict: verdict({
        holds: false,
        firstBreakStep: 1,
        errorType: 'wrong_technique',
        bottleneck: 'strategy',
        steps: [{ n: 1, text: 'Wrong route.', status: 'wrong', loadBearing: true, note: 'The approach does not establish the target.' }],
        summary: 'The strategy is unsuitable.',
      }),
      selfGrade: 'miss',
      outcome: 'miss',
    });
    try {
      const result = recordCompletedAttemptEvidence(store, 'attempt-1');
      expect(result).toMatchObject({ recorded: true, dimension: 'strategy', outcome: 'failure', quality: 0 });
      expect(store.getEvidenceLedger().observations[0].dimension).toBe('strategy');
    } finally {
      db.close();
    }
  });

  it('records hint-assisted work as assisted rather than independent', () => {
    const { db, store } = setup({}, { hintLevel: 1 });
    try {
      expect(recordCompletedAttemptEvidence(store, 'attempt-1').recorded).toBe(true);
      const ledger = store.getEvidenceLedger();
      expect(ledger.observations[0]).toMatchObject({ kind: 'assisted', assistance: 'hint' });
      expect(summarizeCapability(ledger, 'subgroups', 'execution').status).toBe('assisted');
    } finally {
      db.close();
    }
  });

  it('uses the task format as the primary capability for successful method-selection work', () => {
    const { db, store } = setup({ format: 'method_selection' });
    try {
      const result = recordCompletedAttemptEvidence(store, 'attempt-1');
      expect(result).toMatchObject({ recorded: true, dimension: 'strategy' });
    } finally {
      db.close();
    }
  });

  it('skips unknown or ambiguous skill labels rather than guessing a canonical node', () => {
    const unknown = setup({ profile: { ...problem().profile!, skills: ['subgroup test', 'mystery skill'] } });
    try {
      expect(recordCompletedAttemptEvidence(unknown.store, 'attempt-1')).toEqual({ recorded: false, reason: 'unresolved_skill_labels' });
      expect(unknown.store.getEvidenceLedger().observations).toHaveLength(0);
    } finally {
      unknown.db.close();
    }

    const ambiguous = setup({ profile: { ...problem().profile!, skills: ['subgroup test', 'group axioms'] } });
    try {
      expect(recordCompletedAttemptEvidence(ambiguous.store, 'attempt-1')).toEqual({ recorded: false, reason: 'ambiguous_skill_mapping' });
      expect(ambiguous.store.getEvidenceLedger().observations).toHaveLength(0);
    } finally {
      ambiguous.db.close();
    }
  });

  it('skips worked examples, disputed attempts, missing verdicts, and unclassified failures', () => {
    const worked = setup({}, { mode: 'worked_example' });
    try {
      expect(recordCompletedAttemptEvidence(worked.store, 'attempt-1').reason).toBe('worked_example_not_assessed');
    } finally {
      worked.db.close();
    }

    const disputed = setup({}, { disputed: true });
    try {
      expect(recordCompletedAttemptEvidence(disputed.store, 'attempt-1').reason).toBe('verdict_disputed');
    } finally {
      disputed.db.close();
    }

    const missing = setup({}, { verdict: null });
    try {
      expect(recordCompletedAttemptEvidence(missing.store, 'attempt-1').reason).toBe('no_confident_tutor_verdict');
    } finally {
      missing.db.close();
    }

    const unclassifiedFailure = setup({}, {
      verdict: verdict({ holds: false, bottleneck: null }),
      selfGrade: 'miss',
      outcome: 'miss',
    });
    try {
      expect(recordCompletedAttemptEvidence(unclassifiedFailure.store, 'attempt-1').reason).toBe('no_supported_assessment_dimension');
    } finally {
      unclassifiedFailure.db.close();
    }
  });

  it('is idempotent for an already-recorded attempt', () => {
    const { db, store } = setup();
    try {
      expect(recordCompletedAttemptEvidence(store, 'attempt-1').recorded).toBe(true);
      expect(recordCompletedAttemptEvidence(store, 'attempt-1')).toEqual({ recorded: false, reason: 'already_recorded' });
      expect(store.getEvidenceLedger().observations).toHaveLength(1);
    } finally {
      db.close();
    }
  });
});
