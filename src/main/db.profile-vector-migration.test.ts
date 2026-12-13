import { describe, expect, it, vi } from 'vitest';
import type { Problem, ProblemProfile } from '../shared/types';
import { openDb, Store } from './db';

const legacyProfile: ProblemProfile = {
  difficulty: 22,
  solutionSteps: 3,
  solutionWords: 30,
  argumentTypes: ['direct', 'induction'],
  theorems: ['Uniqueness of identity'],
  skills: ['Apply subgroup criterion'],
  prerequisites: ['Sets', 'Binary operations'],
  confidence: 'high',
  rationale: 'Derived from the author-provided solution.',
};

function problem(overrides: Partial<Problem> = {}): Problem {
  return {
    id: 'legacy-profile-1',
    book: 'Abstract Algebra',
    number: '1.1',
    statement: 'Prove the identity is unique.',
    solution: 'Use the identity axioms.',
    trust: 'book',
    techniques: ['subgroup_test'],
    difficulty: 22,
    createdAt: '2026-12-01T10:00:00.000Z',
    profile: null,
    format: 'full_proof',
    ...overrides,
  };
}

describe('legacy profile-vector bridge', () => {
  it('automatically persists an adapted vector when a problem with a legacy profile is inserted', () => {
    const db = openDb(':memory:');
    try {
      const store = new Store(db);
      store.insertProblem(problem({ profile: legacyProfile }));
      const projection = store.getProblemProfileVector('legacy-profile-1');
      expect(projection?.legacyDifficulty).toBe(22);
      expect(projection?.vector.argumentTypes.value).toEqual(['direct', 'induction']);
      expect(store.getProblem('legacy-profile-1')?.profileVector).toEqual(projection?.vector);
      expect(projection?.vector.theoremLabels.value).toEqual(['Uniqueness of identity']);
      expect(projection?.vector.skillLabels.value).toEqual(['Apply subgroup criterion']);
      expect(projection?.vector.legacyPrerequisiteLabels.value).toEqual(['Sets', 'Binary operations']);
      expect(projection?.vector.concretePrerequisites.value).toBeNull();
      expect(projection?.vector.softPrerequisites.value).toBeNull();
      expect(projection?.vector.reasoningDepth.value).toBeNull();
      expect(store.getProblem('legacy-profile-1')?.difficulty).toBe(22);
    } finally {
      db.close();
    }
  });

  it('backfills old database rows once without promoting free-text prerequisites', () => {
    const db = openDb(':memory:');
    try {
      const originalStore = new Store(db);
      originalStore.insertProblem(problem());
      db.prepare('UPDATE problems SET profile_json = ? WHERE id = ?')
        .run(JSON.stringify(legacyProfile), 'legacy-profile-1');

      const migratedStore = new Store(db);
      const projection = migratedStore.getProblemProfileVector('legacy-profile-1');
      expect(projection?.vector.argumentTypes.value).toEqual(['direct', 'induction']);
      expect(migratedStore.getProblem('legacy-profile-1')?.profileVector).toEqual(projection?.vector);
      expect(projection?.vector.legacyPrerequisiteLabels.value).toEqual(['Sets', 'Binary operations']);
      expect(projection?.vector.concretePrerequisites.value).toBeNull();
      expect(migratedStore.listProblemProfileVectors().size).toBe(1);

      // Reopening the Store does not append or overwrite an existing vector.
      const reopened = new Store(db);
      expect(reopened.listProblemProfileVectors().size).toBe(1);
      expect(reopened.getProblemProfileVector('legacy-profile-1')).toEqual(projection);
    } finally {
      db.close();
    }
  });

  it('does not prevent startup when one legacy profile row is malformed', () => {
    const db = openDb(':memory:');
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const store = new Store(db);
      store.insertProblem(problem());
      db.prepare("UPDATE problems SET profile_json = 'not-json' WHERE id = ?").run('legacy-profile-1');
      expect(() => new Store(db)).not.toThrow();
      expect(new Store(db).getProblemProfileVector('legacy-profile-1')).toBeNull();
      expect(warning).toHaveBeenCalledWith(
        expect.stringContaining('Could not adapt legacy profile for problem legacy-profile-1'),
        expect.anything(),
      );
    } finally {
      warning.mockRestore();
      db.close();
    }
  });

  it('does not create a vector for a problem without a legacy profile', () => {
    const db = openDb(':memory:');
    try {
      const store = new Store(db);
      store.insertProblem(problem());
      expect(store.getProblemProfileVector('legacy-profile-1')).toBeNull();
    } finally {
      db.close();
    }
  });
});
