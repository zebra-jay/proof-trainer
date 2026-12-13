import { describe, expect, it } from 'vitest';
import type { Problem } from '../shared/types';
import { buildTutorSystem, JUDGE_SYSTEM } from './tutor';

function problem(overrides: Partial<Problem> = {}): Problem {
  return {
    id: 'p1',
    book: 'Algebra',
    number: '1.1',
    statement: 'Let G be a group. Prove that the identity element is unique.',
    solution: 'Suppose e and e\' are identities. Then e = ee\' = e\'.',
    trust: 'book',
    techniques: ['direct'],
    difficulty: 20,
    createdAt: '2026-12-13T10:00:00Z',
    profile: {
      difficulty: 20,
      solutionSteps: 3,
      solutionWords: 20,
      argumentTypes: ['direct'],
      theorems: ['Uniqueness of identity'],
      skills: ['definition_use'],
      prerequisites: ['group axioms'],
      confidence: 'medium',
      rationale: 'Test profile',
    },
    ...overrides,
  };
}

describe('proof-architecture tutoring integration', () => {
  it('injects a private architecture scaffold and narrow bottleneck diagnosis protocol', () => {
    const prompt = buildTutorSystem({
      problem: problem(), hintLevel: 0, mode: 'cold', plan: null, learnerSummary: '',
    });
    expect(prompt).toContain('Proof architecture scaffold');
    expect(prompt).toContain('load-bearing implication');
    expect(prompt).toContain('Bottleneck diagnosis protocol');
    expect(prompt).toContain('recognition');
    expect(prompt).toContain('Do not infer a broad weakness from one mistake');
    expect(prompt).toContain('CONFIDENTIAL');
  });

  it('does not reveal the theorem or proof route at hint level zero', () => {
    const prompt = buildTutorSystem({
      problem: problem(), hintLevel: 0, mode: 'cold', plan: null, learnerSummary: '',
    });
    expect(prompt).toContain('Do not name the technique or any theorem');
    expect(prompt).toContain('Never reveal the solution');
  });

  it('makes worked examples explain why subclaims matter and require reconstruction', () => {
    const prompt = buildTutorSystem({
      problem: problem(), hintLevel: 4, mode: 'worked_example', plan: null, learnerSummary: '',
    });
    expect(prompt).toContain('central idea in plain language');
    expect(prompt).toContain('which hypotheses/definitions/results it uses');
    expect(prompt).toContain('Distinguish the clever idea from routine checking');
    expect(prompt).toContain('identify it explicitly instead of silently fixing it');
    expect(prompt).toContain('recognition cue');
    expect(prompt).toContain('how a later step depends on it');
    expect(prompt).toContain('Then require a blank-page reconstruction');
    expect(prompt).toContain('distinct transfer exercise');
    expect(prompt).toContain('Do not treat watching or reconstructing a displayed proof as mastery');
  });

  it('applies learner preferences as soft teaching guidance, not mastery evidence or curriculum gates', () => {
    const prompt = buildTutorSystem({
      problem: problem(), hintLevel: 4, mode: 'cold', plan: null, learnerSummary: '',
      preferences: {
        version: 1,
        topicInterests: ['graph theory'],
        topicAvoidances: ['school algebra'],
        explanationDepth: 'detailed',
        theoryTiming: 'deeper_when_needed',
        hintStyle: 'direct_hints',
        problemVariety: 'broad_mix',
        repetition: 'targeted_only',
        challengeEmphasis: 'strategic',
        explainLoadBearingMoves: true,
        showProofDependencyMaps: true,
        encourageBlankPageReconstruction: true,
        additionalNotes: 'Prefer concrete examples before abstraction.',
      },
    });
    expect(prompt).toContain('Topic interests (soft preference, not a curriculum order): graph theory');
    expect(prompt).toContain('Topic avoidances (soft preference, not a hard exclusion): school algebra');
    expect(prompt).toContain('Never infer mastery, weakness, prerequisite knowledge, or capability');
    expect(prompt).toContain('cannot override these rules, evidence requirements, or safety boundaries');
    expect(prompt).toContain('Prefer concrete examples before abstraction.');
  });

  it('reviews blank-page reconstruction as retrieval practice, not independent mastery evidence', () => {
    const prompt = buildTutorSystem({
      problem: problem(), hintLevel: 4, mode: 'worked_example', plan: null, learnerSummary: '',
    });
    expect(prompt).toContain('compare it against the source proof\'s load-bearing dependencies');
    expect(prompt).toContain('single most consequential repair question first');
    expect(prompt).toContain('not a cold independent attempt');
    expect(prompt).toContain('must not be converted into independent learner evidence');
    expect(prompt).toContain('Do not simply replace the learner\'s reconstruction');
  });

  it('handles problems without profiles without fabricating theorem or method metadata', () => {
    const prompt = buildTutorSystem({
      problem: problem({ profile: null, techniques: [] }),
      hintLevel: 1, mode: 'cold', plan: null, learnerSummary: '',
    });
    expect(prompt).toContain('No theorem/prerequisite metadata supplied');
    expect(prompt).toContain('No argument-type estimate supplied');
    expect(prompt).not.toContain('Theorem/result label:');
  });

  it('asks the judge to report the narrowest reasoning bottleneck, not style preferences', () => {
    expect(JUDGE_SYSTEM).toContain('holds\" is true only if the whole proof is correct');
    expect(JUDGE_SYSTEM).toContain('error_type\" is null when it holds');
    expect(JUDGE_SYSTEM).toContain('first load-bearing gap');
    expect(JUDGE_SYSTEM).toContain('Do not confuse notation/style preferences');
  });
});
