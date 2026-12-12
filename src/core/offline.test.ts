import { describe, expect, it } from 'vitest';
import { offlineHint } from './offline';
import type { Problem } from '../shared/types';

const problem: Problem = {
  id: 'p1', book: 'Book', number: '1', statement: 'Prove P(n).', solution: null,
  trust: 'none', techniques: ['dm_induction'], difficulty: 2, createdAt: '2026-01-01',
  profile: {
    difficulty: 25, solutionSteps: null, solutionWords: null, argumentTypes: ['induction'],
    theorems: ['Principle of mathematical induction'], skills: ['Choose an induction variable'],
    prerequisites: ['Natural numbers'], confidence: 'medium', rationale: 'An induction argument.',
  },
};

describe('offline hints', () => {
  it('uses profile concepts at the first level', () => {
    expect(offlineHint(problem, 1)).toContain('Principle of mathematical induction');
  });
  it('suggests prerequisites and a relevant theorem at the second level', () => {
    const hint = offlineHint(problem, 2);
    expect(hint).toContain('Natural numbers');
    expect(hint).toContain('Principle of mathematical induction');
  });
  it('provides an argument-type outline at the third level', () => {
    expect(offlineHint(problem, 3)).toContain('base case');
  });
  it('falls back to a conservative generic hint when profile metadata is absent', () => {
    expect(offlineHint({ ...problem, profile: null }, 1)).toContain('identify the exact definitions');
  });
});
