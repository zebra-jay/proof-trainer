import Database from 'better-sqlite3';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_METHODS } from '../shared/api';
import type { NewProblem } from '../shared/types';
import { emptyProblemProfileVector } from '../core/profile-vector';
import { openDb, Store } from './db';
import type { LlmFn, LlmRequest } from './llm';
import { localDate, Trainer } from './trainer';

const judgeJson = (
  holds: boolean,
  errorType: string | null = null,
  confidence = 'high',
  bottleneck: string | null = null,
) => JSON.stringify({
  steps: [{ n: 1, text: 'step', status: holds ? 'valid' : 'wrong', load_bearing: true, note: 'n' }],
  holds, first_break_step: holds ? null : 1, error_type: holds ? null : errorType,
  bottleneck, confidence, summary: 'ok',
});

function setup(opts: { hasKey?: boolean; judge?: () => string } = {}) {
  const store = new Store(openDb(':memory:'));
  const calls: LlmRequest[] = [];
  let t = new Date('2026-12-12T10:00:00');
  const clock = { advance: (min: number) => (t = new Date(t.getTime() + min * 60000)) };
  let judgeReply = opts.judge ?? (() => judgeJson(true));
  const llm: LlmFn = async (req) => {
    calls.push(req);
    return req.system.startsWith('You grade') ? judgeReply() : 'What do you know about the definition?';
  };
  const trainer = new Trainer({ store, llm, hasApiKey: () => opts.hasKey ?? true, now: () => t });
  return { trainer, store, calls, clock, setJudge: (f: () => string) => (judgeReply = f) };
}

const np = (n: string, over: Partial<NewProblem> = {}): NewProblem => {
  const solution = over.solution === undefined ? `Proof of ${n}.` : over.solution;
  return {
    book: 'Test', number: n, statement: `Prove ${n}.`, solution, techniques: ['subgroup_test'], difficulty: 1, ...over,
    solutionProvenance: over.solutionProvenance === undefined
      ? (solution ? {
          sourceType: 'author_published',
          author: 'Test Author',
          workTitle: 'Test',
          editionOrVersion: '1',
          exerciseNumber: n,
          page: '1',
          permissionStatus: 'public_domain',
        } : null)
      : over.solutionProvenance,
    independentVerification: over.independentVerification === undefined
      ? (solution ? { status: 'verified', verifier: 'Test Reviewer', verifiedAt: '2026-12-12T10:00:00Z' } : null)
      : over.independentVerification,
  };
};

async function solve(h: ReturnType<typeof setup>, selfGrade: 'hit' | 'partial' | 'miss' = 'hit', hints = 0) {
  const a = (await h.trainer.startAttempt())!;
  await h.trainer.submitPlan(a.id, 'subgroup_test', 'check closure and inverses');
  for (let i = 0; i < hints; i++) await h.trainer.requestHint(a.id);
  h.clock.advance(5);
  const judged = await h.trainer.submitSolution(a.id, 'my proof', selfGrade);
  return { a, judged };
}


describe('structured bottleneck evidence integration', () => {
  it('records a failed proof against the judge-selected strategy dimension', async () => {
    const h = setup({ judge: () => judgeJson(false, 'wrong_technique', 'high', 'strategy') });
    await h.trainer.addProblem(np('bottleneck-strategy'));
    const { a, judged } = await solve(h, 'miss');
    expect(judged.verdict?.bottleneck).toBe('strategy');
    await h.trainer.finishAttempt(a.id, null, false);
    expect(h.store.getEvidenceLedger().observations).toMatchObject([
      { nodeId: 'subgroups', dimension: 'strategy', kind: 'independent', outcome: 'failure' },
    ]);
  });

  it('does not guess a capability dimension when a failed verdict has no structured bottleneck', async () => {
    const h = setup({ judge: () => judgeJson(false, 'execution_gap') });
    await h.trainer.addProblem(np('bottleneck-unknown'));
    const { a, judged } = await solve(h, 'miss');
    expect(judged.verdict?.bottleneck).toBeNull();
    await h.trainer.finishAttempt(a.id, null, false);
    expect(h.store.getEvidenceLedger().observations).toHaveLength(0);
  });

  it('treats a successful proof as execution evidence even if the response includes a bottleneck field', async () => {
    const h = setup({ judge: () => judgeJson(true, null, 'high', 'strategy') });
    await h.trainer.addProblem(np('bottleneck-success'));
    const { a, judged } = await solve(h, 'hit');
    expect(judged.verdict?.bottleneck).toBeNull();
    await h.trainer.finishAttempt(a.id, null, false);
    expect(h.store.getEvidenceLedger().observations).toMatchObject([
      { nodeId: 'subgroups', dimension: 'execution', kind: 'independent', outcome: 'success' },
    ]);
  });
});

describe('profile-vector challenge matching in Trainer sessions', () => {
  it('passes persisted learner evidence into demand-aware queue selection', async () => {
    const h = setup();
    const moderate = emptyProblemProfileVector();
    moderate.strategicDemand = {
      value: 0.45, confidence: 0.95, source: 'human_review', rationale: 'Moderate method-selection demand.',
    };
    const excessive = emptyProblemProfileVector();
    excessive.strategicDemand = {
      value: 0.95, confidence: 0.95, source: 'human_review', rationale: 'Very high method-selection demand.',
    };
    const selected = await h.trainer.addProblem(np('vector-fit', {
      statement: 'Prove that the intersection of two subgroups is a subgroup.',
      difficulty: 2,
    }));
    const over = await h.trainer.addProblem(np('vector-over', {
      statement: 'Show that the centralizer of a subset in a group is a subgroup.',
      difficulty: 2,
    }));
    h.store.putProblemProfileVector(selected.id, { vector: moderate, legacyDifficulty: 2 });
    h.store.putProblemProfileVector(over.id, { vector: excessive, legacyDifficulty: 2 });
    h.store.appendEvidenceBatch([{
      id: 'strategy-evidence-for-queue',
      nodeId: 'subgroups',
      dimension: 'strategy',
      taskId: 'strategy-history-task',
      kind: 'independent',
      outcome: 'success',
      assistance: 'none',
      confidence: 0.9,
      quality: 0.9,
      occurredAt: '2026-12-12T10:00:00Z',
      provenance: { source: 'problem_attempt', sourceId: 'strategy-history-attempt' },
    }]);

    await h.trainer.today();
    const session = h.store.getSession(localDate(new Date('2026-12-12T10:00:00Z')))!;
    expect(session.queue[0].problemId).toBe(selected.id);
    expect(session.queue[0].reason?.reasons.some((reason) => reason.includes('strategicDemand'))).toBe(true);
  });
});

describe('corpus coverage and reviewed aliases', () => {
  it('reports the full taxonomy and persists field-scoped human-reviewed aliases', async () => {
    const h = setup();
    await h.trainer.addProblem(np('coverage-1', {
      topics: ['Real analysis'],
      profile: {
        difficulty: 30, solutionSteps: 3, solutionWords: 45, argumentTypes: ['direct'],
        theorems: [], skills: ['Measure theory'], prerequisites: ['sets'],
        confidence: 'medium', rationale: 'Coverage fixture.',
      },
    }));

    const before = await h.trainer.getCoverage();
    expect(before.report.totalSubtopicCount).toBe(162);
    expect(before.report.problemCount).toBe(1);
    expect(before.report.unmappedLabels).toContainEqual({ field: 'skill', label: 'Measure theory' });
    expect(before.report.prerequisites).toContainEqual({
      label: 'sets', problemCount: 1, problemIds: [expect.any(String)],
    });

    const mapped = await h.trainer.setCoverageAlias('skill', 'Measure theory', 'analysis', 'Real analysis');
    expect(mapped.aliases['skill:Measure theory']).toEqual({
      categoryId: 'analysis', subtopic: 'Real analysis',
    });
    expect(mapped.report.unmappedLabels).not.toContainEqual({ field: 'skill', label: 'Measure theory' });
    expect(mapped.report.categories.find((category) => category.id === 'analysis')?.subtopics
      .find((subtopic) => subtopic.label === 'Real analysis')?.problemCount).toBe(1);

    const persisted = await h.trainer.getCoverage();
    expect(persisted.aliases).toEqual(mapped.aliases);
    const removed = await h.trainer.removeCoverageAlias('skill', 'Measure theory');
    expect(removed.aliases['skill:Measure theory']).toBeUndefined();
    expect(removed.report.unmappedLabels).toContainEqual({ field: 'skill', label: 'Measure theory' });
  });

  it('rejects alias targets from the wrong field category or unknown subtopics', async () => {
    const h = setup();
    await expect(h.trainer.setCoverageAlias('topic', 'measure theory', 'techniques', 'Proof by induction'))
      .rejects.toThrow(/subject category/);
    await expect(h.trainer.setCoverageAlias('skill', 'measure theory', 'analysis', 'Imaginary subtopic'))
      .rejects.toThrow(/subtopic/);
  });

  it('requires removing a reviewed mapping before changing its target', async () => {
    const h = setup();
    await h.trainer.setCoverageAlias('skill', 'measure theory', 'analysis', 'Real analysis');
    await expect(h.trainer.setCoverageAlias('skill', 'measure theory', 'algebra', 'Linear algebra'))
      .rejects.toThrow(/Remove it before assigning/);
  });
});

describe('scheduled retention and transfer assessments', () => {
  it('schedules a delayed cold retention check and records retained evidence', async () => {
    const h = setup();
    await h.trainer.addProblem(np('retention-task', { templateGroup: 'subgroup-template-a' }));
    const first = await solve(h);
    await h.trainer.finishAttempt(first.a.id, null, false);

    const now = h.clock.advance(2 * 24 * 60);
    await h.trainer.today();
    const session = h.store.getSession(localDate(now))!;
    expect(session.queue.some((item) => item.assessment?.kind === 'retention')).toBe(true);

    const second = await solve(h);
    await h.trainer.finishAttempt(second.a.id, null, false);
    expect(h.store.getEvidenceLedger().observations).toMatchObject([
      { kind: 'independent', taskId: first.a.problem.id },
      { kind: 'retained', taskId: second.a.problem.id, provenance: { source: 'delayed_review' } },
    ]);
  });

  it('schedules near transfer on a distinct reviewed template and records transfer evidence', async () => {
    const h = setup();
    await h.trainer.addProblem(np('transfer-a', { statement: 'Prove that the intersection of two subgroups is a subgroup.', templateGroup: 'subgroup-template-a' }));
    await h.trainer.addProblem(np('transfer-b', { statement: 'Show that the centralizer of a subset in a group is a subgroup.', templateGroup: 'subgroup-template-b' }));
    await h.trainer.addProblem(np('transfer-c', { statement: 'Establish that the kernel of a group homomorphism forms a subgroup.', templateGroup: 'subgroup-template-c' }));

    const first = await solve(h);
    await h.trainer.finishAttempt(first.a.id, null, false);
    const second = await solve(h);
    await h.trainer.finishAttempt(second.a.id, null, false);
    expect(first.a.problem.id).not.toBe(second.a.problem.id);

    const now = h.clock.advance(24 * 60);
    await h.trainer.today();
    const session = h.store.getSession(localDate(now))!;
    const transferItem = session.queue.find((item) => item.assessment?.kind === 'transfer_near');
    expect(transferItem).toBeDefined();
    expect(transferItem?.assessment).toMatchObject({ nodeId: 'subgroups', dimension: 'execution', scope: 'near' });

    const third = await solve(h);
    expect(third.a.problem.id).toBe(transferItem?.problemId);
    await h.trainer.finishAttempt(third.a.id, null, false);
    const transferEvidence = h.store.getEvidenceLedger().observations.find((item) => item.kind === 'transfer');
    expect(transferEvidence).toMatchObject({
      nodeId: 'subgroups',
      dimension: 'execution',
      taskId: third.a.problem.id,
      provenance: { source: 'transfer_task', note: 'scope=near' },
    });
  });
});

describe('evidence-based capability progress', () => {
  it('exposes only observed atomic capabilities with independent and retention status', async () => {
    const h = setup();
    expect((await h.trainer.today()).capabilityProgress).toEqual([]);

    await h.trainer.addProblem(np('progress-1'));
    await h.trainer.addProblem(np('progress-2'));
    const first = await solve(h);
    await h.trainer.finishAttempt(first.a.id, null, false);
    const afterOne = (await h.trainer.today()).capabilityProgress;
    expect(afterOne).toHaveLength(1);
    expect(afterOne[0]).toMatchObject({
      nodeId: 'subgroups',
      dimension: 'execution',
      status: 'emerging',
      independentSuccessCount: 1,
      distinctIndependentTasks: 1,
      retention: { stage: 'scheduled' },
      transfer: 'none',
    });

    const second = await solve(h);
    await h.trainer.finishAttempt(second.a.id, null, false);
    const afterTwo = (await h.trainer.today()).capabilityProgress;
    expect(afterTwo[0]).toMatchObject({
      status: 'demonstrated',
      independentSuccessCount: 2,
      distinctIndependentTasks: 2,
    });
  });
});

describe('persistent learner evidence from real attempts', () => {
  it('records independent execution evidence only for exactly resolved canonical skills', async () => {
    const h = setup();
    const problem = await h.trainer.addProblem(np('evidence-1', {
      profile: {
        difficulty: 20, solutionSteps: 2, solutionWords: 30, argumentTypes: ['direct'],
        theorems: [], skills: ['Subgroup criterion'], prerequisites: [],
        confidence: 'high', rationale: 'Reviewed exercise profile.',
      },
    }));
    const { a } = await solve(h);
    await h.trainer.finishAttempt(a.id, null, false);
    const ledger = h.store.getEvidenceLedger();
    expect(ledger.version).toBe(1);
    expect(ledger.observations).toHaveLength(1);
    expect(ledger.observations[0]).toMatchObject({
      nodeId: 'subgroups', dimension: 'execution', taskId: problem.id,
      kind: 'independent', outcome: 'success', assistance: 'none',
      provenance: { source: 'problem_attempt', sourceId: a.id },
    });
  });

  it('records hint and reference-solution assistance as assisted evidence', async () => {
    const hinted = setup();
    await hinted.trainer.addProblem(np('evidence-hint'));
    const first = await solve(hinted, 'hit', 1);
    await hinted.trainer.finishAttempt(first.a.id, null, false);
    expect(hinted.store.getEvidenceLedger().observations[0]).toMatchObject({ kind: 'assisted', assistance: 'hint' });

    const solved = setup();
    await solved.trainer.addProblem(np('evidence-solution'));
    const second = await solve(solved, 'hit', 4);
    await solved.trainer.finishAttempt(second.a.id, null, false);
    expect(solved.store.getEvidenceLedger().observations[0]).toMatchObject({ kind: 'assisted', assistance: 'solution' });
  });

  it('does not turn disputed or unjudged attempts into capability evidence', async () => {
    const disputed = setup();
    await disputed.trainer.addProblem(np('evidence-disputed'));
    const first = await solve(disputed);
    await disputed.trainer.finishAttempt(first.a.id, null, true);
    expect(disputed.store.getEvidenceLedger().observations).toHaveLength(0);

    const offline = setup({ hasKey: false });
    await offline.trainer.addProblem(np('evidence-offline'));
    const second = await solve(offline);
    expect(second.judged.verdict).toBeNull();
    await offline.trainer.finishAttempt(second.a.id, null, false);
    expect(offline.store.getEvidenceLedger().observations).toHaveLength(0);
  });

  it('does not guess canonical nodes from broad or unknown labels', async () => {
    const h = setup();
    const subject = await h.trainer.addSubject('Topology', ['Open sets']);
    await h.trainer.addProblem(np('evidence-custom', {
      techniques: [subject.techniques[0].id],
      profile: {
        difficulty: 25, solutionSteps: 2, solutionWords: 30, argumentTypes: ['direct'],
        theorems: [], skills: ['Open sets'], prerequisites: [],
        confidence: 'high', rationale: 'Custom vocabulary not in the reviewed graph.',
      },
    }));
    const attempt = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(attempt.id, subject.techniques[0].id, 'Use the definition of an open set.');
    h.clock.advance(5);
    await h.trainer.submitSolution(attempt.id, 'A complete proof.', 'hit');
    await h.trainer.finishAttempt(attempt.id, null, false);
    expect(h.store.getEvidenceLedger().observations).toHaveLength(0);
  });

  it('rolls back the attempt update if evidence validation fails', async () => {
    const h = setup();
    await h.trainer.addProblem(np('evidence-rollback'));
    const { a } = await solve(h);
    const row = h.store.getAttempt(a.id)!;
    row.phase = 'done';
    row.endedAt = '2026-12-12T10:10:00.000Z';
    const invalid = {
      id: 'invalid-retention', nodeId: 'subgroups', dimension: 'execution', taskId: 'later-task',
      kind: 'retained', outcome: 'success', assistance: 'none', confidence: 0.9, quality: 0.9,
      occurredAt: '2026-12-12T10:10:00.000Z',
      provenance: { source: 'delayed_review', sourceId: 'invalid-review' },
    };
    expect(() => h.store.updateAttemptWithEvidence(row, [invalid])).toThrow(/prior successful independent/);
    expect(h.store.getAttempt(a.id)?.phase).toBe('judged');
    expect(h.store.getEvidenceLedger().observations).toHaveLength(0);
  });
});

describe('custom subjects', () => {
  it('persists user-defined subjects and their techniques', async () => {
    const { trainer } = setup();
    const created = await trainer.addSubject('Topology', ['Open and closed sets', 'Compactness']);
    expect(created.techniques).toHaveLength(2);
    expect((await trainer.listSubjects()).find((subject) => subject.id === created.id)).toEqual(created);
    await expect(trainer.addSubject(' topology ', ['Another technique'])).rejects.toThrow(/already exists/);
  });
  it('uses custom subject techniques for problem validation, sessions and tutor context', async () => {
    const { trainer, calls } = setup();
    const subject = await trainer.addSubject('Topology', ['Open sets', 'Compactness']);
    const problem = await trainer.addProblem(np('T1', { techniques: [subject.techniques[0].id] }));
    expect(problem.subjectId).toBe(subject.id);

    const attempt = (await trainer.startAttempt())!;
    expect(attempt.problem.subjectId).toBe(subject.id);
    expect(attempt.problem.availableTechniques).toEqual(subject.techniques);
    await trainer.submitPlan(attempt.id, subject.techniques[1].id, 'Use compactness');
    expect(calls[0].system).toContain('Topology');
    expect(calls[0].system).toContain('Compactness');
  });
  it('rejects techniques mixed across different subjects', async () => {
    const { trainer } = setup();
    const subject = await trainer.addSubject('Topology', ['Open sets']);
    await expect(trainer.addProblem(np('T2', { techniques: ['subgroup_test', subject.techniques[0].id] }))).rejects.toThrow(/one subject/);
  });
});

describe('offline-first practice', () => {
  it('provides progressive metadata-based hints without calling the model', async () => {
    const h = setup({ hasKey: false });
    await h.trainer.addProblem(np('offline-1', {
      profile: {
        difficulty: 22, solutionSteps: 3, solutionWords: 40, argumentTypes: ['induction'],
        theorems: ['Principle of mathematical induction'], skills: ['Choose an induction variable'],
        prerequisites: ['Natural numbers'], confidence: 'high', rationale: 'A standard induction proof.',
      },
    }));
    const attempt = (await h.trainer.startAttempt())!;
    expect(attempt.tutorOnline).toBe(false);
    await h.trainer.submitPlan(attempt.id, 'subgroup_test', 'Use the definition');
    await h.trainer.requestHint(attempt.id);
    expect(h.calls).toHaveLength(0);
    expect((await h.trainer.startAttempt())?.messages.some((message) => message.content.includes('Principle of mathematical induction'))).toBe(true);
    await h.trainer.requestHint(attempt.id);
    await h.trainer.requestHint(attempt.id);
    const latest = await h.trainer.startAttempt();
    expect(latest?.hintLevel).toBe(3);
    expect(latest?.messages.some((message) => message.content.includes('base case'))).toBe(true);
  });
});

describe('offline problem-pack import', () => {
  const rawPack = (overrides: Record<string, unknown> = {}) => JSON.stringify({
    format: 'proof-trainer-problems', version: 1, book: 'Linear Algebra Done Right',
    subjectId: 'linear_algebra', section: '1.A Vector spaces',
    problems: [{
      number: '1.A.1', statement: 'Prove the additive identity is unique.',
      solution: 'Suppose 0 and 0-prime are both identities. Then 0 = 0 + 0-prime = 0-prime.',
      techniques: ['la_vector_spaces'],
      profile: {
        difficulty: 18, solutionSteps: 2, solutionWords: 20, argumentTypes: ['direct'],
        theorems: ['Uniqueness of the additive identity'], skills: ['Apply vector-space axioms'],
        prerequisites: ['Field operations'], confidence: 'high', rationale: 'A short axiom check.',
      },
    }],
    ...overrides,
  });
  it('records self-grades and schedules reviews without calling the model', async () => {
    const h = setup({ hasKey: false });
    await h.trainer.addProblem(np('offline-review'));
    const attempt = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(attempt.id, 'subgroup_test', 'Use the definition');
    const judged = await h.trainer.submitSolution(attempt.id, 'A complete proof.', 'hit');
    expect(judged.verdict).toBeNull();
    expect(judged.verdictWithheld).toMatch(/offline/);
    const result = await h.trainer.finishAttempt(attempt.id, null, false);
    expect(result.outcome).toBe('hit');
    expect(result.nextReview).toBeTruthy();
    expect(h.calls).toHaveLength(0);
  });

  it('previews and imports the profile as a single slice without an API key', async () => {
    const { trainer, calls } = setup({ hasKey: false });
    const preview = await trainer.previewProblemJson(rawPack());
    expect(preview.subjectLabel).toBe('Linear algebra');
    expect(preview.problems[0].profile?.difficulty).toBe(18);
    const result = await trainer.commitProblemJson(rawPack());
    expect(result).toMatchObject({ added: 1, skipped: 0, sliceStatus: 'active' });
    expect((await trainer.listProblems())[0].profile?.theorems).toContain('Uniqueness of the additive identity');
    expect(calls).toHaveLength(0);
  });

  it('deduplicates exact statements across different books while preserving source provenance', async () => {
    const { trainer } = setup({ hasKey: false });
    await trainer.commitProblemJson(rawPack());
    const secondBook = rawPack({ book: 'Hoffman & Kunze', section: '2.1 Vector spaces' });
    const result = await trainer.commitProblemJson(secondBook);
    expect(result).toMatchObject({ added: 0, skipped: 1, mergedSources: 1 });
    const problems = await trainer.listProblems();
    expect(problems).toHaveLength(1);
    expect(problems[0].sources).toEqual([
      { book: 'Linear Algebra Done Right', section: '1.A Vector spaces', number: '1.A.1' },
      { book: 'Hoffman & Kunze', section: '2.1 Vector spaces', number: '1.A.1' },
    ]);
  });
});

describe('unified portfolio sessions and reasons', () => {
  it('exposes today mix, selection reasons, formats, and prerequisite gating end to end', async () => {
    const { trainer, store } = setup({ hasKey: false });
    await trainer.addProblem(np('1', {
      techniques: ['subgroup_test'],
      format: 'fluency_drill',
      statement: 'Check that 3Z is a subgroup of Z.',
      profile: {
        difficulty: 15, solutionSteps: 2, solutionWords: 20, argumentTypes: ['direct'],
        theorems: [], skills: ['Subgroup criterion'], prerequisites: [], confidence: 'high', rationale: 'Basic check.',
      },
    }));
    await trainer.addProblem(np('2', {
      techniques: ['quotient'],
      format: 'full_proof',
      statement: 'Prove the correspondence theorem for quotient groups.',
      profile: {
        difficulty: 45, solutionSteps: 6, solutionWords: 80, argumentTypes: ['structural'],
        theorems: [], skills: ['Quotient groups'], prerequisites: ['Subgroup criterion'], confidence: 'high', rationale: 'Needs subgroup criterion.',
      },
    }));
    const advanced = store.allProblems().find((problem) => problem.number === '2')!;
    const advancedVector = emptyProblemProfileVector();
    advancedVector.concretePrerequisites = {
      value: [{ nodeId: 'subgroups', confidence: 0.95, rationale: 'The author solution applies the subgroup criterion.' }],
      confidence: 0.95,
      source: 'author_solution',
      rationale: 'Explicitly used as a prerequisite by the author solution.',
    };
    store.putProblemProfileVector(advanced.id, { vector: advancedVector, legacyDifficulty: 45 });
    await trainer.addProblem(np('3', {
      techniques: ['permutations'],
      format: 'example_counterexample',
      statement: 'Give an example of two non-commuting 3-cycles in S_4.',
    }));

    const today = await trainer.today();
    expect(today.sessionMix.gatedCount).toBe(1);
    expect(today.upcoming.map((u) => u.label)).not.toContain('Test 2');
    expect(today.sessionMix.formats.length).toBeGreaterThan(1);
    expect(today.upcoming[0].reason?.summary).toBeTruthy();

    const attempt = (await trainer.startAttempt())!;
    expect(attempt.selectionReason?.summary).toBeTruthy();
    expect(['fluency_drill', 'example_counterexample']).toContain(attempt.problem.format);
  });
});

describe('library', () => {
  it('validates problems and infers trust from the presence of a solution', async () => {
    const { trainer } = setup();
    await expect(trainer.addProblem(np('1', { techniques: [] }))).rejects.toThrow(/technique/);
    await expect(trainer.addProblem(np('1', { techniques: ['nonsense'] }))).rejects.toThrow(/technique/);
    await expect(trainer.addProblem(np('1', { statement: ' ' }))).rejects.toThrow(/required/);
    expect((await trainer.addProblem(np('1'))).trust).toBe('book');
    expect((await trainer.addProblem(np('2', { solution: '  ' }))).trust).toBe('none');
    expect((await trainer.listProblems()).length).toBe(2);
  });
  it('deleting a problem also removes its attempt history and stale queue entries', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1'));
    const started = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(started.id, 'subgroup_test', 'check closure');

    const sessionDate = (h.store.db.prepare('SELECT date FROM sessions').get() as { date: string }).date;
    expect(h.store.messages(started.id).length).toBeGreaterThan(0);
    expect(h.store.getSession(sessionDate)!.queue.some((item) => item.problemId === started.problem.id)).toBe(true);

    await h.trainer.deleteProblem(started.problem.id);

    expect(h.store.getProblem(started.problem.id)).toBeNull();
    expect(h.store.getAttempt(started.id)).toBeNull();
    expect(h.store.messages(started.id)).toEqual([]);
    expect(h.store.getState(started.problem.id)).toBeUndefined();
    expect(h.store.getSession(sessionDate)!.queue.some((item) => item.problemId === started.problem.id)).toBe(false);
  });
  it('clears review targets when the referenced problem is deleted', async () => {
    const h = setup();
    const target = await h.trainer.addProblem(np('1'));
    const sibling = await h.trainer.addProblem(np('2'));
    const sessionDate = '2026-12-12';
    h.store.putSession(sessionDate, [
      { problemId: sibling.id, reviewOf: target.id, kind: 'review', mode: 'cold' },
    ], false);

    await h.trainer.deleteProblem(target.id);

    expect(h.store.getSession(sessionDate)!.queue).toEqual([
      { problemId: sibling.id, kind: 'review', mode: 'cold' },
    ]);
  });
  it('rejects out-of-range settings', async () => {
    const { trainer } = setup();
    await expect(trainer.saveSettings({ budgetMinutes: 5 })).rejects.toThrow();
    await expect(trainer.saveSettings({ stuckCapMinutes: 100 })).rejects.toThrow();
    expect((await trainer.saveSettings({ budgetMinutes: 90 })).budgetMinutes).toBe(90);
  });
});

describe('today and queue', () => {
  it('shows newly added problems before the first attempt starts', async () => {
    const { trainer } = setup();
    expect((await trainer.today()).itemsRemaining).toBe(0);
    await trainer.addProblem(np('1'));
    expect((await trainer.today()).itemsRemaining).toBe(1);
  });
  it('returns null when there is nothing to do', async () => {
    const { trainer } = setup();
    expect(await trainer.startAttempt()).toBeNull();
  });
});

describe('a clean solve', () => {
  it('runs plan, chat, solution, verdict and finish, and updates every piece of state', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1'));
    const a = (await h.trainer.startAttempt())!;
    expect(a.phase).toBe('plan');
    expect(a.referenceSolution).toBeNull();

    const planned = await h.trainer.submitPlan(a.id, 'subgroup_test', 'closure and inverses');
    expect(planned.phase).toBe('working');
    expect(planned.messages.some((m) => m.role === 'tutor')).toBe(true);
    expect(planned.referenceSolution).toBeNull();
    // the tutor was told the hint level, and the reference was sent only inside the system prompt
    expect(h.calls[0].system).toContain('Unlocked hint level: 0');

    h.clock.advance(6);
    const judged = await h.trainer.submitSolution(a.id, 'my proof', 'hit');
    expect(judged.phase).toBe('judged');
    expect(judged.verdict?.holds).toBe(true);
    expect(judged.referenceSolution).toBe('Proof of 1.');

    const fin = await h.trainer.finishAttempt(a.id, null, false);
    expect(fin.outcome).toBe('hit');
    expect(fin.calibration).toBe('agree');
    expect(new Date(fin.nextReview!).getTime()).toBeGreaterThan(new Date('2026-12-12T10:00:00').getTime());
    expect(fin.today.itemsDone).toBe(1);
    expect(fin.today.minutesUsed).toBeGreaterThan(0);
    expect(fin.today.skills[0]).toMatchObject({ technique: 'subgroup_test', recent: ['hit'] });
    expect((await h.trainer.listProblems())[0]).toMatchObject({ attempts: 1, lastOutcome: 'hit' });
  });
});

describe('hints', () => {
  it('go one level at a time, cap the outcome, and reveal the solution only at level 4', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1'));
    const a = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(a.id, 'subgroup_test', 'plan');
    const v1 = await h.trainer.requestHint(a.id);
    expect(v1.hintLevel).toBe(1);
    expect(v1.referenceSolution).toBeNull();
    expect(h.calls.at(-1)!.system).toContain('Unlocked hint level: 1');
    await h.trainer.requestHint(a.id);
    await h.trainer.requestHint(a.id);
    const v4 = await h.trainer.requestHint(a.id);
    expect(v4.hintLevel).toBe(4);
    expect(v4.referenceSolution).toBe('Proof of 1.');
    await expect(h.trainer.requestHint(a.id)).rejects.toThrow(/No more hints/);
  });
  it('a correct proof after a level-1 hint is only a partial', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1'));
    const { a } = await solve(h, 'hit', 1);
    const fin = await h.trainer.finishAttempt(a.id, null, false);
    expect(fin.outcome).toBe('partial');
    expect(fin.calibration).toBe('overconfident');
  });
  it('without a reference solution the hint ladder stops at level 3', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1', { solution: null }));
    const a = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(a.id, 'subgroup_test', 'plan');
    await h.trainer.requestHint(a.id);
    await h.trainer.requestHint(a.id);
    const v = await h.trainer.requestHint(a.id);
    expect(v.maxHintLevel).toBe(3);
    await expect(h.trainer.requestHint(a.id)).rejects.toThrow();
  });
  it('raises the hint level by itself after the stuck cap, using the idle clock', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1'));
    const a = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(a.id, 'subgroup_test', 'plan');
    h.clock.advance(10);
    expect((await h.trainer.pollStuck(a.id)).hintLevel).toBe(0);
    h.clock.advance(6);
    const v = await h.trainer.pollStuck(a.id);
    expect(v.hintLevel).toBe(1);
    expect(v.messages.some((m) => m.role === 'system' && /No progress/.test(m.content))).toBe(true);
  });
});

describe('misses and worked examples', () => {
  it('a miss sends the problem back as a worked example and records the error type from the verdict', async () => {
    const h = setup({ judge: () => judgeJson(false, 'execution_gap') });
    await h.trainer.addProblem(np('1'));
    const { a, judged } = await solve(h, 'hit');
    expect(judged.verdict?.holds).toBe(false);
    const fin = await h.trainer.finishAttempt(a.id, null, false);
    expect(fin.outcome).toBe('miss');
    expect(fin.errorType).toBe('execution_gap');
    expect(fin.nextAction).toMatch(/same level/);
    expect(fin.calibration).toBe('overconfident');
    const due = new Date(fin.nextReview!).getTime();
    expect(due - new Date('2026-12-12T10:00:00').getTime()).toBeGreaterThanOrEqual(24 * 3600 * 1000);
  });
  it('two misses with the same error type switch the rest of the day to worked examples', async () => {
    const h = setup({ judge: () => judgeJson(false, 'execution_gap') });
    await h.trainer.addProblem(np('1'));
    await h.trainer.addProblem(np('2', { techniques: ['normality'] }));
    await h.trainer.addProblem(np('3', { techniques: ['sylow'] }));
    const first = await solve(h);
    const r1 = await h.trainer.finishAttempt(first.a.id, null, false);
    expect(r1.switchedToWorkedExamples).toBe(false);
    const second = await solve(h);
    const r2 = await h.trainer.finishAttempt(second.a.id, null, false);
    expect(r2.switchedToWorkedExamples).toBe(true);
    expect(r2.today.workedExampleMode).toBe(true);
    // the next item is a worked example of a problem missed today, with the full solution unlocked
    const next = (await h.trainer.startAttempt())!;
    expect(next.mode).toBe('worked_example');
    expect(next.hintLevel).toBe(4);
    expect(next.referenceSolution).not.toBeNull();
    expect(next.messages.some((m) => m.role === 'tutor')).toBe(true);
    const done = await h.trainer.finishAttempt(next.id, null, false);
    expect(done.outcome).toBeNull();
  });
  it('a worked example does not move the skill ladder', async () => {
    const h = setup({ judge: () => judgeJson(false, 'slip') });
    await h.trainer.addProblem(np('1'));
    await h.trainer.addProblem(np('2'));
    const x = await solve(h);
    await h.trainer.finishAttempt(x.a.id, null, false);
    const y = await solve(h);
    const r = await h.trainer.finishAttempt(y.a.id, null, false);
    const before = r.today.skills.find((s) => s.technique === 'subgroup_test')!.recent.length;
    const w = (await h.trainer.startAttempt())!;
    const after = (await h.trainer.finishAttempt(w.id, null, false)).today.skills.find((s) => s.technique === 'subgroup_test')!.recent.length;
    expect(after).toBe(before);
  });
});

describe('degraded modes', () => {
  it('with no API key the tutor is offline but the user can still solve and self-grade', async () => {
    const h = setup({ hasKey: false });
    await h.trainer.addProblem(np('1'));
    const { a, judged } = await solve(h, 'partial');
    expect(h.calls.length).toBe(0);
    expect(judged.verdict).toBeNull();
    expect(judged.verdictWithheld).toMatch(/offline/);
    const fin = await h.trainer.finishAttempt(a.id, 'execution_gap', false);
    expect(fin.outcome).toBe('partial');
    expect(fin.errorType).toBe('execution_gap');
  });
  it('a problem with no reference never reaches the judge; the self-grade stands', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1', { solution: null }));
    const { a, judged } = await solve(h, 'hit');
    expect(h.calls.some((c) => c.system.startsWith('You grade'))).toBe(false);
    expect(judged.verdictWithheld).toMatch(/no reference/);
    expect((await h.trainer.finishAttempt(a.id, null, false)).outcome).toBe('hit');
  });
  it('a low-confidence verdict is withheld', async () => {
    const h = setup({ judge: () => judgeJson(true, null, 'low') });
    await h.trainer.addProblem(np('1'));
    const { judged } = await solve(h, 'hit');
    expect(judged.verdict).toBeNull();
    expect(judged.verdictWithheld).toMatch(/not confident/);
  });
  it('an unreadable verdict is retried once, then withheld', async () => {
    let n = 0;
    const h = setup({ judge: () => (++n, 'not json at all') });
    await h.trainer.addProblem(np('1'));
    const { judged } = await solve(h, 'hit');
    expect(n).toBe(2);
    expect(judged.verdict).toBeNull();
    expect(judged.verdictWithheld).toMatch(/No verdict/);
  });
  it('a tutor failure is shown as a system message and does not break the attempt', async () => {
    const store = new Store(openDb(':memory:'));
    const trainer = new Trainer({ store, hasApiKey: () => true, llm: async () => { throw new Error('boom'); } });
    await trainer.addProblem(np('1'));
    const a = (await trainer.startAttempt())!;
    const v = await trainer.submitPlan(a.id, 'subgroup_test', 'plan');
    expect(v.phase).toBe('working');
    expect(v.messages.at(-1)).toMatchObject({ role: 'system' });
    expect(v.messages.at(-1)!.content).toContain('boom');
  });
});


describe('author-solution corpus admission', () => {
  it('keeps legacy solution strings visible but out of the qualified practice queue', async () => {
    const { trainer, store } = setup();
    const candidate = await trainer.addProblem(np('candidate', {
      solutionProvenance: null,
      independentVerification: null,
    }));
    const qualified = await trainer.addProblem(np('qualified'));
    expect(candidate.admissionStatus).toBe('candidate');
    expect(candidate.admissionReasons.join(' ')).toContain('author-solution provenance');
    expect(qualified.admissionStatus).toBe('qualified');

    const today = await trainer.today();
    expect(today.upcoming.map((item) => item.problemId)).toContain(qualified.id);
    expect(today.upcoming.map((item) => item.problemId)).not.toContain(candidate.id);
    expect(store.getProblem(candidate.id)?.solution).toBe('Proof of candidate.');
  });

  it('uses an explicitly labelled candidate fallback only when no qualified-core item is available', async () => {
    const { trainer } = setup();
    await trainer.addProblem(np('candidate-only', {
      solution: null,
      solutionProvenance: null,
      independentVerification: null,
    }));
    const today = await trainer.today();
    expect(today.upcoming).toHaveLength(1);
    expect(today.upcoming[0].reason?.summary).toContain('Candidate practice');
    const attempt = await trainer.startAttempt();
    expect(attempt).not.toBeNull();
    expect(attempt?.referenceSolution).toBeNull();
    expect(attempt?.selectionReason?.summary).toContain('Candidate practice');
  });

  it('persists author provenance, independent verification, and assistance separately', async () => {
    const { trainer, store } = setup();
    const problem = await trainer.addProblem(np('metadata', {
      solutionAssistance: [{
        id: 'hint-1', kind: 'hint', origin: 'ai', content: 'Try the definition.',
        createdAt: '2026-12-12T10:00:00Z', model: 'test-model',
      }],
    }));
    const stored = store.getProblem(problem.id)!;
    expect(stored.solutionProvenance?.sourceType).toBe('author_published');
    expect(stored.independentVerification?.status).toBe('verified');
    expect(stored.solutionAssistance?.[0].origin).toBe('ai');
  });

  it('allows a later import to enrich an existing candidate without replacing a different solution', async () => {
    const { trainer, store } = setup();
    const candidate = await trainer.addProblem(np('1', {
      solutionProvenance: null,
      independentVerification: null,
    }));
    const enriched = await trainer.commitImport('Test', [np('1')], 'Imported section');
    expect(enriched.skipped).toBe(1);
    expect(store.getProblem(candidate.id)?.solutionProvenance?.sourceType).toBe('author_published');
    expect(store.getProblem(candidate.id)?.independentVerification?.status).toBe('verified');

    const other = await trainer.addProblem(np('2', {
      solution: 'Different existing proof.',
      solutionProvenance: null,
      independentVerification: null,
    }));
    await trainer.commitImport('Test', [np('2')], 'Imported section');
    expect(store.getProblem(other.id)?.solution).toBe('Different existing proof.');
    expect(store.getProblem(other.id)?.solutionProvenance).toBeNull();
  });
});

describe('legacy slice migration', () => {
  it('assigns existing problems to at most three active slices without dropping them', () => {
    const directory = mkdtempSync(join(tmpdir(), 'proof-trainer-legacy-'));
    const path = join(directory, 'legacy.db');
    const legacy = new Database(path);
    legacy.exec(`CREATE TABLE problems (
      id TEXT PRIMARY KEY, book TEXT NOT NULL, number TEXT NOT NULL, statement TEXT NOT NULL,
      solution TEXT, trust TEXT NOT NULL, techniques TEXT NOT NULL, difficulty INTEGER NOT NULL, created_at TEXT NOT NULL
    )`);
    const insert = legacy.prepare('INSERT INTO problems(id, book, number, statement, solution, trust, techniques, difficulty, created_at) VALUES(?,?,?,?,?,?,?,?,?)');
    for (let i = 1; i <= 4; i++) insert.run('p' + i, 'Book ' + i, '1', 'Prove it.', 'Proof.', 'book', JSON.stringify(['subgroup_test']), 1, '2026-12-12T10:00:00.000Z');
    legacy.close();

    const store = new Store(openDb(path));
    try {
      const problems = store.allProblems();
      const slices = store.listSlices();
      const problemColumns = (store.db.prepare('PRAGMA table_info(problems)').all() as Array<{ name: string }>).map((column) => column.name);
      expect(['solution_provenance_json', 'independent_verification_json', 'solution_assistance_json'].every((name) => problemColumns.includes(name))).toBe(true);
      expect(problems).toHaveLength(4);
      expect(problems.every((problem) => !!problem.sliceId)).toBe(true);
      expect(problems.every((problem) => problem.format === 'full_proof' && (problem.sources?.length ?? 0) === 1)).toBe(true);
      expect(problems.every((problem) => problem.solutionProvenance === null && problem.independentVerification === null)).toBe(true);
      expect(slices).toHaveLength(4);
      expect(slices.filter((slice) => slice.status === 'active')).toHaveLength(3);
      expect(slices.filter((slice) => slice.status === 'queued')).toHaveLength(1);
    } finally {
      store.db.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe('material slice lifecycle', () => {
  it('keeps only three slices active and excludes queued material from today', async () => {
    const { trainer } = setup();
    for (let i = 1; i <= 4; i++) {
      await trainer.commitImport('Book ' + i, [np('1')], 'Section ' + i);
    }
    const slices = await trainer.listSlices();
    expect(slices.map((slice) => slice.status)).toEqual(['active', 'active', 'active', 'queued']);
    const today = await trainer.today();
    expect(today.upcoming.some((item) => item.label.startsWith('Book 4'))).toBe(false);
    await expect(trainer.activateSlice(slices[3].id)).rejects.toThrow(/At most 3/);
  });

  it('activates the oldest queued slice when an active slice is retired', async () => {
    const { trainer } = setup();
    for (let i = 1; i <= 4; i++) await trainer.commitImport('Book ' + i, [np('1')], 'Section ' + i);
    const before = await trainer.listSlices();
    const after = await trainer.retireSlice(before[0].id);
    expect(after.find((slice) => slice.id === before[0].id)?.status).toBe('retired');
    expect(after.find((slice) => slice.id === before[3].id)?.status).toBe('active');
    expect(after.filter((slice) => slice.status === 'active')).toHaveLength(3);
  });

  it('marks a slice stable after all its problems have a clean no-hint hit', async () => {
    const h = setup();
    const committed = await h.trainer.commitImport('Linear Algebra', [np('1', { techniques: ['la_vector_spaces'] })], 'Vector spaces');
    const attempt = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(attempt.id, 'la_vector_spaces', 'Apply the definition');
    await h.trainer.submitSolution(attempt.id, 'A proof.', 'hit');
    await h.trainer.finishAttempt(attempt.id, null, false);
    const slice = (await h.trainer.listSlices()).find((item) => item.id === committed.sliceId);
    expect(slice?.status).toBe('stable');
    expect(slice?.attemptedCount).toBe(1);
    expect(slice?.cleanHitCount).toBe(1);
  });
});

describe('guards', () => {
  it('rejects out-of-order calls', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1'));
    const a = (await h.trainer.startAttempt())!;
    await expect(h.trainer.submitSolution(a.id, 'x', 'hit')).rejects.toThrow();
    await expect(h.trainer.sendMessage(a.id, 'hi')).rejects.toThrow();
    await expect(h.trainer.finishAttempt(a.id, null, false)).rejects.toThrow();
    await expect(h.trainer.submitPlan(a.id, 'subgroup_test', '  ')).rejects.toThrow();
    await h.trainer.submitPlan(a.id, 'subgroup_test', 'plan');
    await expect(h.trainer.submitPlan(a.id, 'subgroup_test', 'again')).rejects.toThrow();
    await expect(h.trainer.sendMessage('missing', 'hi')).rejects.toThrow(/Unknown/);
  });
  it('resumes the open attempt instead of starting another', async () => {
    const h = setup();
    await h.trainer.addProblem(np('1'));
    await h.trainer.addProblem(np('2'));
    const a = (await h.trainer.startAttempt())!;
    expect((await h.trainer.startAttempt())!.id).toBe(a.id);
  });
  it('ends the day when the budget is used up', async () => {
    const h = setup();
    await h.trainer.saveSettings({ budgetMinutes: 10 });
    await h.trainer.addProblem(np('1'));
    await h.trainer.addProblem(np('2', { techniques: ['sylow'] }));
    const a = (await h.trainer.startAttempt())!;
    await h.trainer.submitPlan(a.id, 'subgroup_test', 'plan');
    h.clock.advance(4);
    await h.trainer.submitSolution(a.id, 'proof', 'hit');
    h.clock.advance(4);
    const fin = await h.trainer.finishAttempt(a.id, null, false);
    expect(fin.today.minutesUsed).toBeGreaterThanOrEqual(8);
  });
});

describe('learner teaching preferences', () => {
  it('returns defaults, persists validated choices, and leaves mastery evidence unchanged', async () => {
    const h = setup();
    const defaults = await h.trainer.getLearnerPreferences();
    expect(defaults.topicInterests).toEqual(['real analysis', 'algebra']);
    const before = h.store.getEvidenceLedger();
    const saved = await h.trainer.saveLearnerPreferences({
      ...defaults,
      topicInterests: ['graph theory', 'combinatorics'],
      topicAvoidances: ['school algebra'],
      explanationDepth: 'detailed',
      hintStyle: 'direct_hints',
      additionalNotes: 'Use concrete examples when introducing abstraction.',
    });
    expect(saved.topicInterests).toEqual(['graph theory', 'combinatorics']);
    expect(await h.trainer.getLearnerPreferences()).toEqual(saved);
    expect(h.store.getEvidenceLedger()).toEqual(before);
    await expect(h.trainer.saveLearnerPreferences({ ...saved, explanationDepth: 'magic' } as never))
      .rejects.toThrow(/explanationDepth/);
    expect(await h.trainer.getLearnerPreferences()).toEqual(saved);
  });

  it('passes saved preferences to live tutor calls without changing the evidence model', async () => {
    const h = setup();
    await h.trainer.addProblem(np('preference-prompt'));
    const prefs = await h.trainer.getLearnerPreferences();
    await h.trainer.saveLearnerPreferences({ ...prefs, topicInterests: ['graph theory'] });
    await h.trainer.today();
    const attempt = await h.trainer.startAttempt();
    expect(attempt).not.toBeNull();
    await h.trainer.submitPlan(attempt!.id, 'subgroup_test', 'check closure and inverses');
    await h.trainer.sendMessage(attempt!.id, 'What should I notice?');
    expect(h.calls.at(-1)?.system).toContain('Topic interests (soft preference, not a curriculum order): graph theory');
    expect(h.calls.at(-1)?.system).toContain('Never infer mastery, weakness, prerequisite knowledge, or capability');
    expect(h.store.getEvidenceLedger().observations).toHaveLength(0);
  });
});

describe('adaptive diagnostic workflow', () => {
  it('requires qualified single-concept material and persists a bounded diagnostic', async () => {
    const h = setup();
    await h.trainer.addProblem(np('candidate-only', {
      solutionProvenance: { sourceType: 'author_published', author: 'A', workTitle: 'W', editionOrVersion: '1', exerciseNumber: '1', page: '1', permissionStatus: 'unknown' },
    }));
    expect((await h.trainer.getDiagnostic()).availableProbeCount).toBe(0);
    await expect(h.trainer.startDiagnostic()).rejects.toThrow(/No qualified/);

    await h.trainer.addProblem(np('qualified-subgroup'));
    const started = await h.trainer.startDiagnostic(1);
    expect(started.state?.maxProbes).toBe(1);
    expect(started.currentProblem).toMatchObject({ nodeId: 'subgroups', dimension: 'execution' });
    expect((await h.trainer.getDiagnostic()).state?.id).toBe(started.state?.id);
  });

  it('records self-reported assistance as assisted evidence and stops at budget', async () => {
    const h = setup();
    await h.trainer.addProblem(np('diagnostic-assisted'));
    const started = await h.trainer.startDiagnostic(1);
    const probeId = started.next!.probe.id;
    const result = await h.trainer.submitDiagnosticResult(probeId, 'success', 'hint');
    expect(result.placement?.status).toBe('budget_exhausted');
    expect(result.currentProblem).toBeNull();
    const ledger = h.store.getEvidenceLedger();
    expect(ledger.observations).toHaveLength(1);
    expect(ledger.observations[0]).toMatchObject({
      nodeId: 'subgroups', dimension: 'execution', kind: 'assisted', assistance: 'hint',
      provenance: { source: 'diagnostic', sourceId: started.state!.id },
    });
    expect((await h.trainer.getDiagnostic()).state?.results).toHaveLength(1);
    await expect(h.trainer.submitDiagnosticResult(probeId, 'success', 'none')).rejects.toThrow(/no longer the current/);
  });

  it('writes only direct probe evidence, never graph placement inferences', async () => {
    const h = setup();
    await h.trainer.addProblem(np('diagnostic-independent'));
    const started = await h.trainer.startDiagnostic(1);
    const result = await h.trainer.submitDiagnosticResult(started.next!.probe.id, 'success', 'none');
    expect(result.placement?.known).toContain('subgroups');
    expect(h.store.getEvidenceLedger().observations).toHaveLength(1);
    expect(h.store.getEvidenceLedger().observations[0]).toMatchObject({
      nodeId: 'subgroups', kind: 'independent', outcome: 'success',
      provenance: { source: 'diagnostic' },
    });
  });

  it('cancels the active diagnostic without deleting observations already recorded', async () => {
    const h = setup();
    await h.trainer.addProblem(np('diagnostic-cancel'));
    const started = await h.trainer.startDiagnostic(2);
    await h.trainer.submitDiagnosticResult(started.next!.probe.id, 'partial', 'none');
    const before = h.store.getEvidenceLedger().observations;
    const cancelled = await h.trainer.cancelDiagnostic();
    expect(cancelled.state).toBeNull();
    expect(h.store.getEvidenceLedger().observations).toEqual(before);
  });
});

describe('preload', () => {
  it('lists exactly the methods the main process registers', () => {
    const src = readFileSync(new URL('./preload.ts', import.meta.url), 'utf8');
    const listed = [...src.matchAll(/^\s+'(\w+)',$/gm)].map((m) => m[1]).sort();
    expect(listed).toEqual([...API_METHODS].sort());
  });
});
