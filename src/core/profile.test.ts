import { describe, expect, it } from 'vitest';
import { parseProblemProfile } from './profile';

describe('problem profile parsing', () => {
  it('accepts a complete profile and bounds its fields', () => {
    const p = parseProblemProfile({
      difficulty: 73.4, solutionSteps: 9, solutionWords: 220,
      argumentTypes: ['induction', 'direct', 'unknown'],
      theorems: ['Rank-nullity'], skills: ['kernel calculation'], prerequisites: ['linear independence'],
      confidence: 'high', rationale: 'Combines two structural arguments.',
    });
    expect(p).toMatchObject({
      difficulty: 73, solutionSteps: 9, solutionWords: 220,
      argumentTypes: ['induction', 'direct'], confidence: 'high',
    });
  });
  it('rejects missing or out-of-range difficulty', () => {
    expect(parseProblemProfile(null)).toBeNull();
    expect(parseProblemProfile({ difficulty: 101 })).toBeNull();
  });
  it('uses low confidence and null counts when evidence is absent', () => {
    expect(parseProblemProfile({ difficulty: 20 })).toMatchObject({
      confidence: 'low', solutionSteps: null, solutionWords: null,
      argumentTypes: [], theorems: [], skills: [], prerequisites: [],
    });
  });
  it('deduplicates and limits extracted lists', () => {
    const p = parseProblemProfile({ difficulty: 10, skills: ['basis', 'basis', '  '], argumentTypes: ['direct', 'direct'] })!;
    expect(p.skills).toEqual(['basis']);
    expect(p.argumentTypes).toEqual(['direct']);
  });
});
