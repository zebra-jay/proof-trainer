import { describe, expect, it } from 'vitest';
import type { Problem } from '../shared/types';
import {
  emptyProblemProfileVector,
  type LegacyProfileProjection,
} from '../core/profile-vector';
import { openDb, Store } from './db';

function problem(): Problem {
  return {
    id: 'problem-vector-1',
    book: 'Linear Algebra',
    number: '1.A.1',
    statement: 'Prove the zero vector is unique.',
    solution: 'Use the additive identity axiom.',
    trust: 'book',
    techniques: ['la_vector_spaces'],
    difficulty: 22,
    createdAt: '2026-12-01T10:00:00.000Z',
    profile: null,
    format: 'full_proof',
  };
}

function projection(): LegacyProfileProjection {
  const vector = emptyProblemProfileVector();
  vector.argumentCount = {
    value: 2,
    confidence: 0.85,
    source: 'human_review',
    rationale: 'Two distinct claims are required.',
  };
  vector.concretePrerequisites = {
    value: [{ nodeId: 'sets', confidence: 0.9, rationale: 'The statement uses set membership.' }],
    confidence: 0.9,
    source: 'human_review',
    rationale: 'Explicitly required by the exercise.',
  };
  vector.skillLabels = {
    value: ['Apply vector-space axioms'],
    confidence: 0.7,
    source: 'author_solution',
    rationale: 'The source solution applies the axioms directly.',
  };
  return { vector, legacyDifficulty: 22 };
}

function withStore(run: (store: Store) => void): void {
  const db = openDb(':memory:');
  const store = new Store(db);
  store.insertProblem(problem());
  try {
    run(store);
  } finally {
    db.close();
  }
}

describe('SQLite problem profile-vector persistence', () => {
  it('round-trips a vector while preserving unknown dimensions and legacy difficulty separately', () => {
    withStore((store) => {
      const expected = projection();
      store.putProblemProfileVector('problem-vector-1', expected);
      expect(store.getProblemProfileVector('problem-vector-1')).toEqual(expected);
      expect(store.getProblem('problem-vector-1')?.difficulty).toBe(22);
      expect(store.getProblem('problem-vector-1')?.profile).toBeNull();
      expect(store.getProblem('problem-vector-1')?.profileVector).toEqual(expected.vector);
      expect(store.getProblemProfileVector('problem-vector-1')?.vector.reasoningDepth.value).toBeNull();
      expect(store.getProblemProfileVector('problem-vector-1')?.vector.reasoningDepth.source).toBe('unknown');
    });
  });

  it('hydrates a supplied vector when a problem is inserted', () => {
    withStore((store) => {
      const expected = projection();
      store.deleteProblem('problem-vector-1');
      store.insertProblem({ ...problem(), profileVector: expected.vector });
      expect(store.getProblem('problem-vector-1')?.profileVector).toEqual(expected.vector);
      expect(store.getProblemProfileVector('problem-vector-1')).toEqual(expected);
    });
  });

  it('upserts vectors and lists them by problem ID', () => {
    withStore((store) => {
      const first = projection();
      store.putProblemProfileVector('problem-vector-1', first);
      const second = projection();
      second.vector.strategicDemand = {
        value: 0.75,
        confidence: 0.8,
        source: 'human_review',
        rationale: 'The exercise requires selecting a proof route.',
      };
      second.legacyDifficulty = 30;
      store.putProblemProfileVector('problem-vector-1', second);

      expect(store.getProblemProfileVector('problem-vector-1')).toEqual(second);
      expect(store.listProblemProfileVectors()).toEqual(new Map([['problem-vector-1', second]]));
    });
  });

  it('rejects vectors with invalid numeric values or non-canonical prerequisite IDs', () => {
    withStore((store) => {
      const badNumber = projection();
      badNumber.vector.argumentCount = {
        value: -1,
        confidence: 0.8,
        source: 'human_review',
        rationale: 'Invalid negative argument count.',
      };
      expect(() => store.putProblemProfileVector('problem-vector-1', badNumber)).toThrow(/between 0 and 100/);

      const badNode = projection();
      badNode.vector.concretePrerequisites = {
        value: [{ nodeId: 'not-a-canonical-node', confidence: 0.8, rationale: 'Unknown node.' }],
        confidence: 0.8,
        source: 'human_review',
        rationale: 'Invalid graph reference.',
      };
      expect(() => store.putProblemProfileVector('problem-vector-1', badNode)).toThrow(/Unknown canonical node ID/);
      expect(store.getProblemProfileVector('problem-vector-1')).toBeNull();
    });
  });

  it('rejects out-of-range legacy difficulty and vectors for unknown problems', () => {
    withStore((store) => {
      expect(() => store.putProblemProfileVector('problem-vector-1', { ...projection(), legacyDifficulty: 101 })).toThrow(/between 0 and 100/);
      expect(() => store.putProblemProfileVector('missing-problem', projection())).toThrow(/Unknown problem ID/);
      expect(store.listProblemProfileVectors().size).toBe(0);
    });
  });

  it('removes the associated vector when its problem is deleted', () => {
    withStore((store) => {
      store.putProblemProfileVector('problem-vector-1', projection());
      expect(store.getProblemProfileVector('problem-vector-1')).not.toBeNull();
      store.deleteProblem('problem-vector-1');
      expect(store.getProblemProfileVector('problem-vector-1')).toBeNull();
      expect(store.listProblemProfileVectors().size).toBe(0);
    });
  });
});
