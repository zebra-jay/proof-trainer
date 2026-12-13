import { describe, expect, it } from 'vitest';
import { CHAPTER_ONE_UNITS, getStudyUnit } from './study-content';

describe('Chapter 1 study content', () => {
  it('provides the complete ordered path from sets to inverses', () => {
    expect(CHAPTER_ONE_UNITS).toHaveLength(11);
    expect(CHAPTER_ONE_UNITS.map((unit) => unit.section)).toEqual([
      '1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10', '1.11',
    ]);
    expect(new Set(CHAPTER_ONE_UNITS.map((unit) => unit.id)).size).toBe(11);
  });

  it('gives every topic an explanation, worked example, proof tool, and understanding check', () => {
    for (const unit of CHAPTER_ONE_UNITS) {
      expect(unit.goal.trim(), unit.id).not.toBe('');
      expect(unit.exposition.length, unit.id).toBeGreaterThanOrEqual(2);
      expect(unit.example.steps.length, unit.id).toBeGreaterThanOrEqual(2);
      expect(unit.proofTool.steps.length, unit.id).toBeGreaterThanOrEqual(2);
      expect(unit.recognition.length, unit.id).toBeGreaterThan(0);
      expect(unit.pitfalls.length, unit.id).toBeGreaterThan(0);
      expect(unit.check.choices.length, unit.id).toBeGreaterThanOrEqual(2);
      expect(unit.check.answerIndex, unit.id).toBeGreaterThanOrEqual(0);
      expect(unit.check.answerIndex, unit.id).toBeLessThan(unit.check.choices.length);
      expect(unit.practiceLocators, unit.id).toContain('Schaum Chapter 1');
      expect(unit.practiceNumbers.length, unit.id).toBeGreaterThan(0);
    }
  });

  it('keeps the book natural-number convention explicit', () => {
    const membership = getStudyUnit('sets.membership-and-description');
    expect(membership?.exposition.join(' ')).toContain('natural numbers begin at 1');
  });

  it('distinguishes injectivity from surjectivity and ties inverses to bijections', () => {
    const functions = getStudyUnit('functions.injective-surjective-bijective');
    const inverses = getStudyUnit('functions.composition-and-inverses');
    expect(functions?.exposition.join(' ')).toContain('Injectivity is about collisions');
    expect(functions?.exposition.join(' ')).toContain('Surjectivity is about missed targets');
    expect(inverses?.exposition.join(' ')).toContain('two-sided inverse therefore exists exactly for bijections');
  });

  it('returns no content for unknown canonical topic IDs', () => {
    expect(getStudyUnit('sets.not-a-topic')).toBeUndefined();
  });
});
