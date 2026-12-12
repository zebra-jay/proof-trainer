import { describe, expect, it } from 'vitest';
import type { Outcome, Problem, SkillState } from '../shared/types';
import {
  canonicalStatementKey, findDuplicateProblem, inferExerciseFormat, isNearDuplicate, mergeProblemSources,
  normalizeStatement, statementSimilarity,
} from './pool';
import { buildPortfolioQueue, reviewCard, type ProblemState } from './scheduler';

const NOW = new Date('2026-12-12T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function makeProblem(id: string, over: Partial<Problem> = {}): Problem {
  return {
    id,
    book: 'Book A',
    number: id,
    statement: `Prove statement ${id} about algebra.`,
    solution: `Proof for ${id}.`,
    trust: 'book',
    techniques: ['subgroup_test'],
    difficulty: 1,
    createdAt: NOW.toISOString(),
    ...over,
  };
}

describe('unified exercise pool helpers', () => {
  it('infers distinct exercise formats when not explicitly set', () => {
    expect(inferExerciseFormat(makeProblem('1', { statement: 'Give a counterexample to show that union of subgroups need not be a subgroup.' }))).toBe('example_counterexample');
    expect(inferExerciseFormat(makeProblem('2', { statement: 'Find the error in the following flawed proof that every group is abelian.' }))).toBe('proof_diagnosis');
    expect(inferExerciseFormat(makeProblem('3', { statement: 'Complete the proof by filling in the missing step.' }))).toBe('proof_fragment');
    expect(inferExerciseFormat(makeProblem('4', { statement: 'State the definition of a normal subgroup.' }))).toBe('recall_discrimination');
    expect(inferExerciseFormat(makeProblem('5', {
      statement: 'Compute the order of (1 2 3)(4 5) in S_5.',
      profile: {
        difficulty: 20, solutionSteps: 2, solutionWords: 20, argumentTypes: ['computation'],
        theorems: [], skills: ['cycle decomposition'], prerequisites: [], confidence: 'high', rationale: 'Routine computation.',
      },
    }))).toBe('fluency_drill');
    expect(inferExerciseFormat(makeProblem('6', { format: 'transfer' }))).toBe('transfer');
  });

  it('detects exact duplicates across books and merges source provenance', () => {
    const existing = [
      makeProblem('p1', {
        book: 'Artin',
        number: '2.3.1',
        statement: 'Prove that the intersection of two subgroups of $G$ is a subgroup.',
      }),
    ];
    const dup = findDuplicateProblem('Prove that the intersection of two subgroups of G is a subgroup', existing);
    expect(dup?.id).toBe('p1');
    expect(canonicalStatementKey(existing[0].statement)).toBe(
      canonicalStatementKey('Prove that the intersection of two subgroups of G is a subgroup'),
    );
    expect(normalizeStatement(existing[0].statement)).toBe(
      normalizeStatement('Prove that the intersection of two subgroups of G is a subgroup'),
    );

    const merged = mergeProblemSources(
      [{ book: 'Artin', section: '2.3', number: '2.3.1' }],
      { book: 'Dummit & Foote', section: '2.1', number: '2.1.4' },
    );
    expect(merged).toHaveLength(2);
    expect(mergeProblemSources(merged, { book: 'Dummit & Foote', section: '2.1', number: '2.1.4' })).toHaveLength(2);
  });

  it('identifies near-duplicates by template group or high token similarity', () => {
    const a = makeProblem('a', { statement: 'Prove that every cyclic group is abelian.', templateGroup: 'cyclic_abelian' });
    const b = makeProblem('b', { statement: 'Show that if a group G is cyclic then G is abelian.', templateGroup: 'cyclic_abelian' });
    const c = makeProblem('c', { statement: 'Prove that every cyclic subgroup of an abelian group is normal.' });
    const d = makeProblem('d', { statement: 'Show that every cyclic subgroup of an abelian group is normal in the group.' });
    expect(isNearDuplicate(a, b)).toBe(true);
    expect(statementSimilarity(c.statement, d.statement)).toBeGreaterThanOrEqual(0.8);
    expect(isNearDuplicate(c, d)).toBe(true);
  });
});

describe('portfolio scheduler', () => {
  it('builds a mixed-topic and mixed-format session with explicit reasons', () => {
    const problems = [
      makeProblem('p1', { techniques: ['subgroup_test'], format: 'full_proof', statement: 'Prove H intersect K is a subgroup.' }),
      makeProblem('p2', { techniques: ['subgroup_test'], format: 'full_proof', statement: 'Prove the center Z(G) is a subgroup.' }),
      makeProblem('p3', { techniques: ['normality'], format: 'example_counterexample', statement: 'Give a counterexample where H is not normal.' }),
      makeProblem('p4', { techniques: ['quotient'], format: 'proof_diagnosis', statement: 'Find the error in the quotient map argument.' }),
    ];
    const result = buildPortfolioQueue({
      problems,
      states: new Map(),
      skills: new Map(),
      now: NOW,
      budgetMinutes: 60,
      rng: () => 0.5,
    });

    expect(result.queue).toHaveLength(3);
    expect(result.mix.topics.length).toBeGreaterThan(1);
    expect(result.mix.formats.length).toBeGreaterThan(1);
    expect(result.queue.every((item) => item.reason.summary.length > 0 && item.reason.prerequisitesMet)).toBe(true);
  });

  it('gates problems whose known prerequisites are unmet and serves different mixes to different learners', () => {
    const intro = makeProblem('intro', {
      techniques: ['subgroup_test'],
      format: 'fluency_drill',
      statement: 'Verify that nZ is a subgroup of Z.',
      profile: {
        difficulty: 15, solutionSteps: 2, solutionWords: 25, argumentTypes: ['direct'],
        theorems: [], skills: ['Subgroup criterion'], prerequisites: [], confidence: 'high', rationale: 'Foundational subgroup drill.',
      },
    });
    const advanced = makeProblem('adv', {
      techniques: ['quotient'],
      format: 'full_proof',
      statement: 'Prove the First Isomorphism Theorem for groups.',
      profile: {
        difficulty: 45, solutionSteps: 6, solutionWords: 90, argumentTypes: ['structural'],
        theorems: [], skills: ['Quotient groups'], prerequisites: ['Subgroup criterion'], confidence: 'high', rationale: 'Depends on subgroup criterion.',
      },
    });
    const independent = makeProblem('indep', {
      techniques: ['permutations'],
      format: 'recall_discrimination',
      statement: 'Decompose (1 2 3)(2 4) into disjoint cycles.',
    });

    // Learner A has no demonstrated mastery of Subgroup criterion -> advanced is gated.
    const learnerA = buildPortfolioQueue({
      problems: [intro, advanced, independent],
      states: new Map(),
      skills: new Map(),
      now: NOW,
      budgetMinutes: 40,
      rng: () => 0.5,
    });
    expect(learnerA.queue.map((item) => item.problemId)).not.toContain('adv');
    expect(learnerA.mix.gatedCount).toBe(1);

    // Learner B mastered intro (and Subgroup criterion) -> advanced is unlocked.
    const past = new Date(NOW.getTime() - 2 * DAY);
    const learnerBStates = new Map<string, ProblemState>([
      ['intro', {
        problemId: 'intro',
        card: reviewCard(null, 'hit', past),
        mode: 'cold',
        lastOutcome: 'hit',
        lastAttemptAt: past.toISOString(),
        attempts: 1,
      }],
    ]);
    const learnerBSkills = new Map<string, SkillState>([
      ['subgroup_test', { technique: 'subgroup_test', level: 2, recent: ['hit'] }],
    ]);
    const learnerB = buildPortfolioQueue({
      problems: [intro, advanced, independent],
      states: learnerBStates,
      skills: learnerBSkills,
      now: NOW,
      budgetMinutes: 40,
      rng: () => 0.5,
    });
    expect(learnerB.queue.map((item) => item.problemId)).toContain('adv');
    expect(learnerB.mix.gatedCount).toBe(0);
  });

  it('revisits weak skills with a distinct exercise and different format rather than repeating a near-duplicate', () => {
    const past = new Date(NOW.getTime() - 5 * DAY);
    const original = makeProblem('orig', {
      book: 'Artin',
      techniques: ['subgroup_test'],
      format: 'full_proof',
      templateGroup: 'sub_intersection',
      statement: 'Prove that the intersection of two subgroups is a subgroup.',
    });
    const nearDup = makeProblem('near_dup', {
      book: 'DF',
      techniques: ['subgroup_test'],
      format: 'full_proof',
      templateGroup: 'sub_intersection',
      statement: 'Show that if H and K are subgroups of G, their intersection is a subgroup.',
    });
    const variedSibling = makeProblem('varied', {
      book: 'Carter',
      techniques: ['subgroup_test'],
      format: 'example_counterexample',
      statement: 'Give an example of two subgroups whose union is not a subgroup.',
    });
    const states = new Map<string, ProblemState>([
      ['orig', {
        problemId: 'orig',
        card: reviewCard(null, 'partial' as Outcome, past),
        mode: 'cold',
        lastOutcome: 'partial',
        lastAttemptAt: past.toISOString(),
        attempts: 1,
      }],
    ]);

    const result = buildPortfolioQueue({
      problems: [original, nearDup, variedSibling],
      states,
      skills: new Map(),
      now: NOW,
      budgetMinutes: 60,
      rng: () => 0.5,
    });

    expect(result.queue[0].problemId).toBe('varied');
    expect(result.queue[0].reviewOf).toBe('orig');
    expect(result.queue[0].reason.summary).toContain('Example / counterexample');
    expect(result.queue.map((item) => item.problemId)).not.toContain('near_dup');
  });

  it('never schedules two near-duplicates in the same session', () => {
    const p1 = makeProblem('p1', { templateGroup: 'lagrange_1', statement: 'Prove Lagrange theorem for finite groups.' });
    const p2 = makeProblem('p2', { templateGroup: 'lagrange_1', statement: 'Show that the order of a subgroup divides the order of a finite group.' });
    const p3 = makeProblem('p3', { techniques: ['ring_ideal'], statement: 'Prove that every maximal ideal in a commutative ring with 1 is prime.' });

    const result = buildPortfolioQueue({
      problems: [p1, p2, p3],
      states: new Map(),
      skills: new Map(),
      now: NOW,
      budgetMinutes: 60,
      rng: () => 0.5,
    });

    const ids = result.queue.map((item) => item.problemId);
    expect(ids).toContain('p3');
    expect(ids.filter((id) => id === 'p1' || id === 'p2')).toHaveLength(1);
  });

  it('handles a narrow single-topic corpus sensibly without fabricating breadth', () => {
    const p1 = makeProblem('p1', { techniques: ['subgroup_test'], format: 'full_proof', statement: 'Prove A_n is a subgroup of S_n.' });
    const p2 = makeProblem('p2', { techniques: ['subgroup_test'], format: 'full_proof', statement: 'Prove SL_n(R) is a subgroup of GL_n(R).' });

    const result = buildPortfolioQueue({
      problems: [p1, p2],
      states: new Map(),
      skills: new Map(),
      now: NOW,
      budgetMinutes: 60,
      rng: () => 0.5,
    });

    expect(result.queue).toHaveLength(2);
    expect(result.mix.topics).toEqual(['subgroup_test']);
    expect(result.mix.formats).toEqual(['full_proof']);
    expect(result.mix.gatedCount).toBe(0);
  });
});
