import { describe, expect, it } from 'vitest';
import type { Outcome, Problem, SkillState, Verdict } from '../shared/types';
import { calibration, finalOutcome, hintCap, verdictHolds } from './grading';
import { applyOutcome, newSkill } from './ladder';
import { buildQueue, isDue, reviewCard, slotsFor, type ProblemState } from './scheduler';
import { autoEscalate, nextHintLevel, sessionDone, shouldSwitchToWorkedExamples } from './session';
import { buildTutorSystem, canIssueVerdict, capConfidence, extractJson, parseVerdict } from './tutor';

const NOW = new Date('2026-12-12T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function prob(id: string, tech: string, difficulty: number, extra: Partial<Problem> = {}): Problem {
  return { id, book: 'B', number: id, statement: `stmt ${id}`, solution: `sol ${id}`, trust: 'book', techniques: [tech], difficulty, createdAt: NOW.toISOString(), ...extra };
}
function verdict(over: Partial<Verdict> = {}): Verdict {
  return { steps: [{ n: 1, text: 'a', status: 'valid', loadBearing: false, note: '' }], holds: true, firstBreakStep: null, errorType: null, confidence: 'high', summary: '', ...over };
}

describe('grading', () => {
  it('a verdict with a wrong step does not hold, even if the model said it did', () => {
    const v = verdict({ steps: [{ n: 1, text: 'a', status: 'wrong', loadBearing: true, note: '' }] });
    expect(verdictHolds(v)).toBe(false);
  });
  it('load-bearing unjustified steps fail the proof, routine ones do not', () => {
    expect(verdictHolds(verdict({ steps: [{ n: 1, text: 'a', status: 'unjustified', loadBearing: true, note: '' }] }))).toBe(false);
    expect(verdictHolds(verdict({ steps: [{ n: 1, text: 'a', status: 'unjustified', loadBearing: false, note: '' }] }))).toBe(true);
  });
  it('hints cap the outcome', () => {
    expect(hintCap(0)).toBe('hit');
    expect(hintCap(1)).toBe('partial');
    expect(hintCap(2)).toBe('miss');
    expect(hintCap(4)).toBe('miss');
  });
  it('final outcome: verdict beats self-grade, hints cap both', () => {
    expect(finalOutcome({ hintLevel: 0, holds: true, selfGrade: 'miss' })).toBe('hit');
    expect(finalOutcome({ hintLevel: 0, holds: false, selfGrade: 'hit' })).toBe('miss');
    expect(finalOutcome({ hintLevel: 1, holds: true, selfGrade: 'hit' })).toBe('partial');
    expect(finalOutcome({ hintLevel: 2, holds: true, selfGrade: 'hit' })).toBe('miss');
    expect(finalOutcome({ hintLevel: 0, holds: null, selfGrade: 'partial' })).toBe('partial');
    expect(finalOutcome({ hintLevel: 1, holds: null, selfGrade: 'hit' })).toBe('partial');
  });
  it('calibration compares self-grade with the final outcome', () => {
    expect(calibration('hit', 'miss')).toBe('overconfident');
    expect(calibration('miss', 'hit')).toBe('underconfident');
    expect(calibration('partial', 'partial')).toBe('agree');
  });
});

describe('ladder', () => {
  const run = (outs: Outcome[], s: SkillState = newSkill('t')) => outs.reduce(applyOutcome, s);
  it('does not move before 4 samples', () => {
    expect(run(['hit', 'hit', 'hit']).level).toBe(1);
  });
  it('rises after four clean hits and resets the window', () => {
    const s = run(['hit', 'hit', 'hit', 'hit']);
    expect(s.level).toBe(2);
    expect(s.recent).toEqual([]);
  });
  it('stays in the 50-85% band', () => {
    expect(run(['hit', 'hit', 'hit', 'miss']).level).toBe(1);
    expect(run(['hit', 'miss', 'hit', 'miss']).level).toBe(1);
  });
  it('drops below 50% but never below level 1 or above level 5', () => {
    const start: SkillState = { technique: 't', level: 3, recent: [] };
    expect(run(['miss', 'miss', 'miss', 'hit'], start).level).toBe(2);
    expect(run(['miss', 'miss', 'miss', 'miss'], newSkill('t')).level).toBe(1);
    expect(run(['hit', 'hit', 'hit', 'hit'], { technique: 't', level: 5, recent: [] }).level).toBe(5);
  });
  it('partials do not count as no-hint successes', () => {
    expect(run(['partial', 'partial', 'partial', 'partial']).level).toBe(1);
  });
});

describe('scheduler', () => {
  it('a hit schedules at least a day out; a miss comes back no sooner than a day', () => {
    const hit = reviewCard(null, 'hit', NOW);
    expect(new Date(hit.due).getTime() - NOW.getTime()).toBeGreaterThanOrEqual(DAY);
    const miss = reviewCard(null, 'miss', NOW);
    expect(new Date(miss.due).getTime() - NOW.getTime()).toBeGreaterThanOrEqual(DAY);
  });
  it('a card is due after its due date', () => {
    const card = reviewCard(null, 'hit', NOW);
    const st: ProblemState = { problemId: 'p', card, mode: 'cold', lastOutcome: 'hit', lastAttemptAt: NOW.toISOString(), attempts: 1 };
    expect(isDue(st, NOW)).toBe(false);
    expect(isDue(st, new Date(NOW.getTime() + 400 * DAY))).toBe(true);
  });
  it('60 minutes gives 3 slots', () => {
    expect(slotsFor(60)).toBe(3);
    expect(slotsFor(10)).toBe(1);
  });

  const base = (problems: Problem[], states = new Map<string, ProblemState>(), skills = new Map<string, SkillState>()) =>
    buildQueue({ problems, states, skills, now: NOW, budgetMinutes: 60, rng: () => 0.5 });

  it('interleaves techniques instead of blocking one', () => {
    const problems = [prob('a1', 'A', 1), prob('a2', 'A', 1), prob('a3', 'A', 1), prob('b1', 'B', 1), prob('b2', 'B', 1)];
    const q = base(problems);
    const techs = q.map((i) => problems.find((p) => p.id === i.problemId)!.techniques[0]);
    expect(new Set(techs).size).toBeGreaterThan(1);
  });
  it('uses a deterministic Fisher-Yates shuffle for technique order', () => {
    const problems = [prob('a1', 'A', 1), prob('b1', 'B', 1), prob('c1', 'C', 1)];
    const q = buildQueue({
      problems,
      states: new Map(),
      skills: new Map(),
      now: NOW,
      budgetMinutes: 60,
      rng: () => 0,
    });
    const techniques = q.map((item) => problems.find((p) => p.id === item.problemId)!.techniques[0]);
    expect(techniques).toEqual(['B', 'C', 'A']);
  });
  it('never serves more than the new-problem cap and never more than the slots', () => {
    const problems = Array.from({ length: 12 }, (_, i) => prob(`p${i}`, i % 2 ? 'A' : 'B', 1));
    const q = buildQueue({ problems, states: new Map(), skills: new Map(), now: NOW, budgetMinutes: 240, maxNew: 3, rng: () => 0.5 });
    expect(q.length).toBeLessThanOrEqual(3);
  });
  it('adds at most one stretch problem a level above', () => {
    const problems = [prob('a1', 'A', 1), prob('a2', 'A', 1), prob('a3', 'A', 2), prob('a4', 'A', 2)];
    const q = base(problems);
    const stretch = q.filter((i) => i.kind === 'stretch');
    expect(stretch.length).toBeLessThanOrEqual(1);
    if (stretch[0]) expect(problems.find((p) => p.id === stretch[0].problemId)!.difficulty).toBe(2);
    expect(q[q.length - 1].kind === 'stretch' || stretch.length === 0).toBe(true);
  });
  it('serves a due review first, using a sibling of the same technique, and records what it reviews', () => {
    const problems = [prob('a1', 'A', 1), prob('a2', 'A', 1), prob('b1', 'B', 1)];
    const past = new Date(NOW.getTime() - 40 * DAY);
    const card = reviewCard(null, 'hit', past);
    const states = new Map<string, ProblemState>([
      ['a1', { problemId: 'a1', card, mode: 'cold', lastOutcome: 'hit', lastAttemptAt: past.toISOString(), attempts: 1 }],
    ]);
    const q = base(problems, states);
    expect(q[0].kind).toBe('review');
    expect(q[0].problemId).toBe('a2');
    expect(q[0].reviewOf).toBe('a1');
    expect(q.some((i) => i.problemId === 'a1')).toBe(false);
  });
  it('falls back to the exact problem when there is no sibling', () => {
    const problems = [prob('a1', 'A', 1)];
    const past = new Date(NOW.getTime() - 40 * DAY);
    const states = new Map<string, ProblemState>([
      ['a1', { problemId: 'a1', card: reviewCard(null, 'hit', past), mode: 'cold', lastOutcome: 'hit', lastAttemptAt: past.toISOString(), attempts: 1 }],
    ]);
    const q = base(problems, states);
    expect(q).toEqual([{ problemId: 'a1', kind: 'review', mode: 'cold' }]);
  });
  it('re-shows a missed problem as a worked example once due', () => {
    const problems = [prob('a1', 'A', 1)];
    const missedAt = new Date(NOW.getTime() - 3 * DAY);
    const states = new Map<string, ProblemState>([
      ['a1', { problemId: 'a1', card: reviewCard(null, 'miss', missedAt), mode: 'worked_example', lastOutcome: 'miss', lastAttemptAt: missedAt.toISOString(), attempts: 1 }],
    ]);
    const q = base(problems, states);
    expect(q[0]).toMatchObject({ problemId: 'a1', mode: 'worked_example' });
  });
  it('skips problems already attempted today', () => {
    const problems = [prob('a1', 'A', 1), prob('a2', 'A', 1)];
    const q = buildQueue({ problems, states: new Map(), skills: new Map(), now: NOW, budgetMinutes: 60, attemptedToday: new Set(['a1']), rng: () => 0.5 });
    expect(q.map((i) => i.problemId)).not.toContain('a1');
  });
  it('returns an empty queue when there is nothing to serve', () => {
    expect(base([])).toEqual([]);
  });
});

describe('session rules', () => {
  it('hints go one level at a time and stop at 4', () => {
    expect(nextHintLevel(0)).toBe(1);
    expect(nextHintLevel(3)).toBe(4);
    expect(nextHintLevel(4)).toBeNull();
  });
  it('auto-escalates after the stuck cap but never to the full solution', () => {
    expect(autoEscalate({ minutesSinceProgress: 10, capMinutes: 15, hintLevel: 0 })).toBeNull();
    expect(autoEscalate({ minutesSinceProgress: 15, capMinutes: 15, hintLevel: 0 })).toBe(1);
    expect(autoEscalate({ minutesSinceProgress: 30, capMinutes: 15, hintLevel: 2 })).toBe(3);
    expect(autoEscalate({ minutesSinceProgress: 99, capMinutes: 15, hintLevel: 3 })).toBeNull();
  });
  it('switches to worked examples after two misses with the same error type', () => {
    expect(shouldSwitchToWorkedExamples([{ outcome: 'miss', errorType: 'execution_gap' }, { outcome: 'miss', errorType: 'execution_gap' }])).toBe(true);
    expect(shouldSwitchToWorkedExamples([{ outcome: 'miss', errorType: 'execution_gap' }, { outcome: 'miss', errorType: 'slip' }])).toBe(false);
    expect(shouldSwitchToWorkedExamples([{ outcome: 'hit', errorType: null }, { outcome: 'miss', errorType: 'slip' }])).toBe(false);
    expect(shouldSwitchToWorkedExamples([{ outcome: 'miss', errorType: 'slip' }])).toBe(false);
  });
  it('a session is done at the budget or when the queue is empty', () => {
    expect(sessionDone({ minutesUsed: 60, budgetMinutes: 60, remainingItems: 2 })).toBe(true);
    expect(sessionDone({ minutesUsed: 20, budgetMinutes: 60, remainingItems: 0 })).toBe(true);
    expect(sessionDone({ minutesUsed: 20, budgetMinutes: 60, remainingItems: 2 })).toBe(false);
  });
});

describe('tutor prompts and verdict parsing', () => {
  const ctx = (hintLevel: 0 | 1 | 2 | 3 | 4) => ({ problem: prob('a1', 'A', 1, { solution: 'SECRET-PROOF' }), hintLevel, mode: 'cold' as const, plan: null, learnerSummary: '' });
  it('the tutor prompt states the unlocked hint level and marks the solution confidential', () => {
    const p0 = buildTutorSystem(ctx(0));
    expect(p0).toContain('Unlocked hint level: 0');
    expect(p0).toContain('CONFIDENTIAL');
    expect(buildTutorSystem(ctx(2))).toContain('Unlocked hint level: 2');
  });
  it('omits the confidential block when there is no reference', () => {
    const p = buildTutorSystem({ ...ctx(0), problem: prob('a1', 'A', 1, { solution: null, trust: 'none' }) });
    expect(p).not.toContain('CONFIDENTIAL');
    expect(p).toContain('no reference solution');
  });
  it('extracts JSON from a reply wrapped in prose or fences', () => {
    const wrapped = 'Here you go:\n```json\n{"a":{"b":"}"}}\n```\nDone';
    expect(JSON.parse(extractJson(wrapped)!)).toEqual({ a: { b: '}' } });
    expect(extractJson('no json here')).toBeNull();
  });
  const good = JSON.stringify({ steps: [{ n: 1, text: 'x', status: 'unjustified', note: 'n' }, { n: 2, text: 'y', status: 'valid', load_bearing: false, note: '' }], holds: false, first_break_step: 1, error_type: 'execution_gap', confidence: 'high', summary: 's' });
  it('parses a verdict; unjustified steps default to load-bearing', () => {
    const r = parseVerdict(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.verdict.steps[0].loadBearing).toBe(true);
      expect(r.verdict.errorType).toBe('execution_gap');
      expect(r.verdict.firstBreakStep).toBe(1);
    }
  });
  it('rejects malformed verdicts', () => {
    expect(parseVerdict('nope').ok).toBe(false);
    expect(parseVerdict('{"steps":[],"holds":true}').ok).toBe(false);
    expect(parseVerdict('{"steps":[{"status":"great"}],"holds":true}').ok).toBe(false);
    expect(parseVerdict('{"steps":[{"status":"valid"}]}').ok).toBe(false);
  });
  it('unknown error types and confidences degrade safely', () => {
    const r = parseVerdict('{"steps":[{"status":"valid"}],"holds":true,"error_type":"vibes","confidence":"certain"}');
    expect(r.ok && r.verdict.errorType).toBeNull();
    expect(r.ok && r.verdict.confidence).toBe('low');
  });
  it('confidence is capped by reference trust, and no verdict is issued without a reference or at low confidence', () => {
    expect(capConfidence(verdict({ confidence: 'high' }), 'generated_agree').confidence).toBe('medium');
    expect(capConfidence(verdict({ confidence: 'high' }), 'book').confidence).toBe('high');
    expect(canIssueVerdict(verdict({ confidence: 'high' }), 'none')).toBe(false);
    expect(canIssueVerdict(verdict({ confidence: 'low' }), 'book')).toBe(false);
    expect(canIssueVerdict(verdict({ confidence: 'medium' }), 'generated_agree')).toBe(true);
  });
});
