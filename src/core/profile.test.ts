import { describe, expect, it } from 'vitest';
import { parseProblemProfile, parseProfileBatch } from './profile';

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

describe('batch profile parsing', () => {
  const candidate = {
    number: '1', statement: 'Prove that a subspace contains zero.', solution: 'Since it is a subspace, it contains zero.',
    techniques: ['subgroup_test'], difficulty: 1, hasFigure: false, solutionFromAnswers: false,
  };
  it('matches profiles to exercises by their printed number', () => {
    const result = parseProfileBatch(JSON.stringify({ profiles: [{
      number: '1', difficulty: 18, solutionSteps: 1, solutionWords: 9, argumentTypes: ['direct'],
      theorems: [], skills: ['subspace axiom'], prerequisites: ['vector space definition'],
      confidence: 'high', rationale: 'Direct use of the definition.',
    }] }), [candidate]);
    expect(result[0].profile).toMatchObject({ difficulty: 18, argumentTypes: ['direct'], confidence: 'high' });
  });
  it('does not attach a profile to the wrong exercise number', () => {
    const result = parseProfileBatch(JSON.stringify({ profiles: [{ number: '2', difficulty: 90 }] }), [candidate]);
    expect(result[0].profile).toBeNull();
  });
  it('keeps candidates usable when the model response is malformed', () => {
    const result = parseProfileBatch('not json', [candidate]);
    expect(result[0].number).toBe('1');
    expect(result[0].profile).toBeUndefined();
  });
});
