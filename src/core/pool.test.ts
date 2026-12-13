import { describe, expect, it } from 'vitest';
import type { Outcome, Problem, SkillState } from '../shared/types';
import {
  buildCorpusConceptIndex, buildLearnerConceptMastery, canonicalStatementKey, findDuplicateProblem,
  inferExerciseFormat, isNearDuplicate, mergeProblemSources, normalizeStatement, prerequisiteStatus, statementSimilarity,
} from './pool';
import { buildPortfolioQueue, reviewCard, type ProblemState } from './scheduler';
import { buildGraph } from './graph';
import { emptyProblemProfileVector } from './profile-vector';
import { EMPTY_EVIDENCE_LEDGER, recordEvidence } from './learner-evidence';
import { DEFAULT_LEARNER_PREFERENCES } from './learner-preferences';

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
    const advancedVector = emptyProblemProfileVector();
    advancedVector.concretePrerequisites = {
      value: [{ nodeId: 'subgroups', confidence: 0.95, rationale: 'The author solution applies the subgroup criterion.' }],
      confidence: 0.95,
      source: 'author_solution',
      rationale: 'Explicitly used as a prerequisite by the author solution.',
    };
    const advanced = makeProblem('adv', {
      profileVector: advancedVector,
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

  it('uses topic interests as a soft ranking preference, never a hard exclusion', () => {
    const problems = [
      makeProblem('topology', { topics: ['topology'], format: 'full_proof' }),
      makeProblem('algebra', { topics: ['algebra'], format: 'full_proof' }),
    ];
    const interested = buildPortfolioQueue({
      problems, states: new Map(), skills: new Map(), now: NOW, budgetMinutes: 20, rng: () => 0.5,
      learnerPreferences: { ...DEFAULT_LEARNER_PREFERENCES, topicInterests: ['topology'] },
    });
    expect(interested.queue[0].problemId).toBe('topology');

    const onlyAvoided = buildPortfolioQueue({
      problems: [makeProblem('only-avoided', { topics: ['school algebra'] })],
      states: new Map(), skills: new Map(), now: NOW, budgetMinutes: 20, rng: () => 0.5,
      learnerPreferences: { ...DEFAULT_LEARNER_PREFERENCES, topicAvoidances: ['school algebra'] },
    });
    expect(onlyAvoided.queue.map((item) => item.problemId)).toContain('only-avoided');
  });

  it('lets challenge emphasis softly reweight strategic versus technical demand axes', () => {
    const strategic = emptyProblemProfileVector();
    strategic.strategicDemand = { value: 0.65, confidence: 0.95, source: 'human_review', rationale: 'Strategic choice.' };
    strategic.technicalDemand = { value: 0.9, confidence: 0.95, source: 'human_review', rationale: 'Long execution.' };
    const technical = emptyProblemProfileVector();
    technical.strategicDemand = { value: 0.1, confidence: 0.95, source: 'human_review', rationale: 'Routine method.' };
    technical.technicalDemand = { value: 0.25, confidence: 0.95, source: 'human_review', rationale: 'Short execution.' };
    const problems = [
      makeProblem('strategic-fit', { profileVector: strategic, topics: ['subgroups'], templateGroup: 'centralizer', statement: 'Prove that the centralizer of a subset of a group is a subgroup.', format: 'full_proof', difficulty: 1 }),
      makeProblem('technical-fit', { profileVector: technical, topics: ['subgroups'], templateGroup: 'normal-intersection', statement: 'Show that the intersection of two normal subgroups is normal.', format: 'full_proof', difficulty: 1 }),
    ];
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, {
      id: 'strategy-proof', nodeId: 'subgroups', dimension: 'strategy', taskId: 'strategy-task',
      kind: 'independent', outcome: 'success', assistance: 'none', confidence: 0.9, quality: 0.9,
      occurredAt: NOW.toISOString(), provenance: { source: 'problem_attempt', sourceId: 'strategy-proof' },
    });
    ledger = recordEvidence(ledger, {
      id: 'execution-failure', nodeId: 'subgroups', dimension: 'execution', taskId: 'execution-task',
      kind: 'independent', outcome: 'success', assistance: 'none', confidence: 0.9, quality: 0.9,
      occurredAt: NOW.toISOString(), provenance: { source: 'problem_attempt', sourceId: 'execution-failure' },
    });
    const select = (challengeEmphasis: 'strategic' | 'technical') => buildPortfolioQueue({
      problems, states: new Map(), skills: new Map(), now: NOW, budgetMinutes: 20, rng: () => 0.5,
      learnerEvidence: ledger,
      learnerPreferences: { ...DEFAULT_LEARNER_PREFERENCES, challengeEmphasis },
    }).queue[0].problemId;
    expect(select('strategic')).toBe('strategic-fit');
    expect(select('technical')).toBe('technical-fit');
  });

  it('uses repetition preference only as a soft sibling-ranking adjustment', () => {
    const past = new Date(NOW.getTime() - 5 * DAY);
    const original = makeProblem('review-original', { book: 'Artin', format: 'full_proof' });
    const seenSibling = makeProblem('seen-sibling', { book: 'Other', format: 'full_proof' });
    const newSibling = makeProblem('new-sibling', { book: 'Artin', format: 'example_counterexample' });
    const states = new Map<string, ProblemState>([
      ['review-original', {
        problemId: 'review-original', card: { ...reviewCard(null, 'hit', past), due: new Date(past.getTime()).toISOString() },
        mode: 'cold', lastOutcome: 'hit', lastAttemptAt: past.toISOString(), attempts: 1,
      }],
      ['seen-sibling', {
        problemId: 'seen-sibling', card: null, mode: 'cold', lastOutcome: 'hit',
        lastAttemptAt: past.toISOString(), attempts: 1,
      }],
    ]);
    const select = (repetition: 'targeted_only' | 'frequent') => buildPortfolioQueue({
      problems: [original, seenSibling, newSibling], states, skills: new Map(), now: NOW,
      budgetMinutes: 20, rng: () => 0.5,
      learnerPreferences: { ...DEFAULT_LEARNER_PREFERENCES, repetition },
    }).queue[0].problemId;
    expect(select('targeted_only')).toBe('new-sibling');
    expect(select('frequent')).toBe('seen-sibling');
  });

  it('ranks candidates by demand fit to the matching learner capability, not one global level', () => {
    const goodFit = emptyProblemProfileVector();
    goodFit.strategicDemand = {
      value: 0.45, confidence: 0.95, source: 'human_review', rationale: 'Moderate method-selection demand.',
    };
    const poorFit = emptyProblemProfileVector();
    poorFit.strategicDemand = {
      value: 0.9, confidence: 0.95, source: 'human_review', rationale: 'Very high method-selection demand.',
    };
    const problems = [
      makeProblem('fit', {
        statement: 'Prove that the intersection of two subgroups is a subgroup.',
        format: 'full_proof', difficulty: 2, profileVector: goodFit,
      }),
      makeProblem('over-demand', {
        statement: 'Show that the centralizer of a subset in a group is a subgroup.',
        format: 'full_proof', difficulty: 2, profileVector: poorFit,
      }),
    ];
    const learnerEvidence = recordEvidence(EMPTY_EVIDENCE_LEDGER, {
      id: 'strategy-evidence',
      nodeId: 'subgroups',
      dimension: 'strategy',
      taskId: 'strategy-task',
      kind: 'independent',
      outcome: 'success',
      assistance: 'none',
      confidence: 0.9,
      quality: 0.9,
      occurredAt: NOW.toISOString(),
      provenance: { source: 'problem_attempt', sourceId: 'strategy-attempt' },
    });
    const result = buildPortfolioQueue({
      problems,
      states: new Map(),
      skills: new Map<string, SkillState>([['subgroup_test', { technique: 'subgroup_test', level: 2, recent: ['hit'] }]]),
      now: NOW,
      budgetMinutes: 20,
      rng: () => 0.5,
      learnerEvidence,
    });
    expect(result.queue[0].problemId).toBe('fit');
    expect(result.queue[0].reason.reasons.some((reason) => reason.includes('strategicDemand'))).toBe(true);
  });

  it('softly penalizes reviewed effort estimates that exceed the standard slot', () => {
    const long = emptyProblemProfileVector();
    long.strategicDemand = {
      value: 0.45, confidence: 0.95, source: 'human_review', rationale: 'Same strategy demand.',
    };
    long.estimatedEffortMinutes = {
      value: 50, confidence: 0.95, source: 'human_review', rationale: 'Extended proof.',
    };
    const short = emptyProblemProfileVector();
    short.strategicDemand = {
      value: 0.45, confidence: 0.95, source: 'human_review', rationale: 'Same strategy demand.',
    };
    short.estimatedEffortMinutes = {
      value: 15, confidence: 0.95, source: 'author_solution', rationale: 'Short proof.',
    };
    const problems = [
      makeProblem('long', { statement: 'Prove the intersection of two subgroups is a subgroup.', format: 'full_proof', difficulty: 2, profileVector: long }),
      makeProblem('short', { statement: 'Show the centralizer of a subset is a subgroup.', format: 'full_proof', difficulty: 2, profileVector: short }),
    ];
    const ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, {
      id: 'strategy-effort',
      nodeId: 'subgroups', dimension: 'strategy', taskId: 'strategy-effort-task',
      kind: 'independent', outcome: 'success', assistance: 'none', confidence: 0.9, quality: 0.9,
      occurredAt: NOW.toISOString(), provenance: { source: 'problem_attempt', sourceId: 'strategy-effort-attempt' },
    });
    const result = buildPortfolioQueue({
      problems, states: new Map(),
      skills: new Map<string, SkillState>([['subgroup_test', { technique: 'subgroup_test', level: 2, recent: ['hit'] }]]),
      now: NOW, budgetMinutes: 20, rng: () => 0.5, learnerEvidence: ledger,
    });
    expect(result.queue[0].problemId).toBe('short');
    expect(result.queue[0].reason.reasons.some((reason) => reason.includes('Reviewed effort estimate'))).toBe(true);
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


describe('canonical graph prerequisite integration', () => {
  const graph = buildGraph(
    [
      { id: 'foundation', label: 'Foundational sets', aliases: ['sets', 'basic set theory'] },
      { id: 'advanced', label: 'Advanced algebra', aliases: ['advanced algebra'] },
      { id: 'independent', label: 'Independent topic', aliases: ['standalone topic'] },
    ],
    [{ from: 'foundation', to: 'advanced' }],
  );

  const prof = (skills: string[], prerequisites: string[] = []): NonNullable<Problem['profile']> => ({
    difficulty: 30,
    solutionSteps: 3,
    solutionWords: 40,
    argumentTypes: ['direct'],
    theorems: [],
    skills,
    prerequisites,
    confidence: 'high' as const,
    rationale: 'Test profile.',
  });

  it('canonicalizes aliases and gates graph prerequisites when another corpus exercise can teach them', () => {
    const foundation = makeProblem('foundation-ex', {
      profile: prof(['sets']),
    });
    const advanced = makeProblem('advanced-ex', {
      profile: prof(['Advanced Algebra'], ['Foundational sets']),
    });
    const problems = [foundation, advanced];
    const corpus = buildCorpusConceptIndex(problems, undefined, graph);
    const mastery = buildLearnerConceptMastery(problems, new Map(), new Map(), undefined, graph);

    expect(corpus.get('foundation')).toEqual(new Set(['foundation-ex']));
    expect(corpus.get('advanced')).toEqual(new Set(['advanced-ex']));
    expect(prerequisiteStatus(advanced, corpus, mastery, graph)).toEqual({
      unmet: ['foundation'],
      unresolved: [],
      unavailable: [],
      soft: [],
      unclassified: ['Foundational sets'],
    });
  });

  it('does not turn ordinary skills or topics into hard prerequisites', () => {
    const problem = makeProblem('independent-ex', {
      profile: prof(['Foundational sets']),
    });
    const corpus = buildCorpusConceptIndex([problem], undefined, graph);
    const mastery = buildLearnerConceptMastery([problem], new Map(), new Map(), undefined, graph);

    expect(prerequisiteStatus(problem, corpus, mastery, graph).unmet).toEqual([]);
  });
  it('keeps even resolvable legacy prerequisite labels unclassified instead of hard-gating', () => {
    const foundation = makeProblem('foundation-ex', { profile: prof(['sets']) });
    const problem = makeProblem('legacy-prereq', {
      profile: prof(['Independent topic'], ['Foundational sets']),
    });
    const corpus = buildCorpusConceptIndex([foundation, problem], undefined, graph);
    const mastery = buildLearnerConceptMastery([foundation, problem], new Map(), new Map(), undefined, graph);
    const status = prerequisiteStatus(problem, corpus, mastery, graph);
    expect(status.unmet).toEqual([]);
    expect(status.unclassified).toEqual(['Foundational sets']);
  });


  it('reports unknown prerequisite labels without blocking the problem', () => {
    const problem = makeProblem('unknown-prereq', {
      profile: prof(['Independent topic'], ['A theorem absent from the graph']),
    });
    const corpus = buildCorpusConceptIndex([problem], undefined, graph);
    const mastery = buildLearnerConceptMastery([problem], new Map(), new Map(), undefined, graph);
    const status = prerequisiteStatus(problem, corpus, mastery, graph);

    expect(status.unmet).toEqual([]);
    expect(status.unresolved).toEqual([]);
    expect(status.unclassified).toEqual(['A theorem absent from the graph']);
  });

  it('does not deadlock when a graph prerequisite has no other provider in the corpus', () => {
    const problem = makeProblem('advanced-only', {
      profile: prof(['Advanced Algebra']),
    });
    const corpus = buildCorpusConceptIndex([problem], undefined, graph);
    const mastery = buildLearnerConceptMastery([problem], new Map(), new Map(), undefined, graph);
    const status = prerequisiteStatus(problem, corpus, mastery, graph);

    expect(status.unmet).toEqual([]);
    expect(status.unavailable).toEqual(['foundation']);
  });
  it('indexes source-aware vector skill and theorem labels as concepts', () => {
    const vector = emptyProblemProfileVector();
    vector.skillLabels = {
      value: ['Advanced Algebra'],
      confidence: 0.9,
      source: 'human_review',
      rationale: 'Reviewed skill label.',
    };
    vector.theoremLabels = {
      value: ['Foundational sets'],
      confidence: 0.9,
      source: 'author_solution',
      rationale: 'Named in the author solution.',
    };
    const problem = makeProblem('vector-labelled', { profileVector: vector });
    const corpus = buildCorpusConceptIndex([problem], undefined, graph);
    expect(corpus.get('advanced')).toEqual(new Set(['vector-labelled']));
    expect(corpus.get('foundation')).toEqual(new Set(['vector-labelled']));
  });

  it('gates only high-confidence author-reviewed concrete vector prerequisites', () => {
    const foundationVector = emptyProblemProfileVector();
    foundationVector.skillLabels = {
      value: ['sets'],
      confidence: 0.9,
      source: 'human_review',
      rationale: 'Reviewed concept mapping.',
    };
    const foundation = makeProblem('foundation-vector', { profileVector: foundationVector });

    const advancedVector = emptyProblemProfileVector();
    advancedVector.concretePrerequisites = {
      value: [{ nodeId: 'foundation', confidence: 0.9, rationale: 'The proof uses set membership.' }],
      confidence: 0.9,
      source: 'human_review',
      rationale: 'Explicitly reviewed hard prerequisite.',
    };
    const advanced = makeProblem('advanced-vector', { profileVector: advancedVector });
    const problems = [foundation, advanced];
    const corpus = buildCorpusConceptIndex(problems, undefined, graph);
    const mastery = buildLearnerConceptMastery(problems, new Map(), new Map(), undefined, graph);
    expect(prerequisiteStatus(advanced, corpus, mastery, graph).unmet).toEqual(['foundation']);
  });
  it('uses reviewed concrete vector prerequisites in the actual queue and unlocks after evidence', () => {
    const foundationVector = emptyProblemProfileVector();
    foundationVector.skillLabels = {
      value: ['sets'], confidence: 0.9, source: 'human_review', rationale: 'Reviewed concept mapping.',
    };
    const foundation = makeProblem('foundation-vector', { profileVector: foundationVector });
    const advancedVector = emptyProblemProfileVector();
    advancedVector.concretePrerequisites = {
      value: [{ nodeId: 'foundation', confidence: 0.9, rationale: 'Required before this proof.' }],
      confidence: 0.9,
      source: 'author_solution',
      rationale: 'Explicit prerequisite used by the source proof.',
    };
    const advanced = makeProblem('advanced-vector', { profileVector: advancedVector });
    const problems = [foundation, advanced];
    const gated = buildPortfolioQueue({
      problems, states: new Map(), skills: new Map(), now: NOW, budgetMinutes: 60, graph, rng: () => 0.5,
    });
    expect(gated.mix.gatedCount).toBe(1);
    expect(gated.queue.map((item) => item.problemId)).not.toContain('advanced-vector');

    const demonstrated: ProblemState = {
      problemId: 'foundation-vector',
      card: null,
      mode: 'cold',
      lastOutcome: 'hit',
      lastAttemptAt: NOW.toISOString(),
      attempts: 1,
    };
    const unlocked = buildPortfolioQueue({
      problems,
      states: new Map([['foundation-vector', demonstrated]]),
      skills: new Map(),
      now: NOW,
      budgetMinutes: 60,
      graph,
      rng: () => 0.5,
    });
    expect(unlocked.queue.map((item) => item.problemId)).toContain('advanced-vector');
  });


  it('does not gate on low-confidence, model-estimated, soft, or legacy free-text prerequisites', () => {
    const foundation = makeProblem('foundation-vector', {
      profileVector: (() => {
        const vector = emptyProblemProfileVector();
        vector.skillLabels = {
          value: ['sets'], confidence: 0.9, source: 'human_review', rationale: 'Reviewed.',
        };
        return vector;
      })(),
    });
    const lowConfidence = emptyProblemProfileVector();
    lowConfidence.concretePrerequisites = {
      value: [{ nodeId: 'foundation', confidence: 0.79, rationale: 'Weak edge.' }],
      confidence: 0.9,
      source: 'human_review',
      rationale: 'Weak edge confidence.',
    };
    const modelEstimated = emptyProblemProfileVector();
    modelEstimated.concretePrerequisites = {
      value: [{ nodeId: 'foundation', confidence: 0.99, rationale: 'Model guess.' }],
      confidence: 0.99,
      source: 'model_estimate',
      rationale: 'Model-estimated edge.',
    };
    const softOnly = emptyProblemProfileVector();
    softOnly.softPrerequisites = {
      value: [{ nodeId: 'foundation', confidence: 0.99, rationale: 'Helpful but not required.' }],
      confidence: 0.99,
      source: 'human_review',
      rationale: 'Explicitly soft prerequisite.',
    };
    const legacyOnly = emptyProblemProfileVector();
    legacyOnly.legacyPrerequisiteLabels = {
      value: ['Foundational sets'],
      confidence: 0.99,
      source: 'legacy_profile',
      rationale: 'Unclassified legacy label.',
    };

    for (const [id, vector] of [
      ['low', lowConfidence],
      ['model', modelEstimated],
      ['soft', softOnly],
      ['legacy', legacyOnly],
    ] as const) {
      const problem = makeProblem(id, { profileVector: vector });
      const corpus = buildCorpusConceptIndex([foundation, problem], undefined, graph);
      const mastery = buildLearnerConceptMastery([foundation, problem], new Map(), new Map(), undefined, graph);
      const status = prerequisiteStatus(problem, corpus, mastery, graph);
      expect(status.unmet).toEqual([]);
      if (id === 'soft') expect(status.soft).toEqual(['foundation']);
      if (id === 'legacy') expect(status.unclassified).toEqual(['Foundational sets']);
    }
  });


  it('uses graph readiness in the actual portfolio queue and unlocks after evidence', () => {
    const foundation = makeProblem('foundation-ex', {
      profile: prof(['sets']),
    });
    const advanced = makeProblem('advanced-ex', {
      profile: prof(['Advanced Algebra'], ['A theorem absent from the graph']),
    });
    const problems = [foundation, advanced];
    const empty = buildPortfolioQueue({
      problems, states: new Map(), skills: new Map(), now: NOW, budgetMinutes: 60, graph, rng: () => 0.5,
    });

    expect(empty.mix.gatedCount).toBe(1);
    expect(empty.queue.map((item) => item.problemId)).not.toContain('advanced-ex');

    const demonstrated: ProblemState = {
      problemId: 'foundation-ex',
      card: null,
      mode: 'cold',
      lastOutcome: 'hit',
      lastAttemptAt: NOW.toISOString(),
      attempts: 1,
    };
    const progressed = buildPortfolioQueue({
      problems,
      states: new Map([['foundation-ex', demonstrated]]),
      skills: new Map(),
      now: NOW,
      budgetMinutes: 60,
      graph,
      rng: () => 0.5,
    });

    expect(progressed.mix.gatedCount).toBe(0);
    expect(progressed.queue.map((item) => item.problemId)).toContain('advanced-ex');
    const advancedItem = progressed.queue.find((item) => item.problemId === 'advanced-ex');
    expect(advancedItem?.reason.reasons.join(' ')).toContain('not used as gates');
  });
});
