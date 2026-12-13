import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LEARNER_PREFERENCES,
  parseLearnerPreferences,
  renderLearnerPreferences,
  validateLearnerPreferences,
} from './learner-preferences';

describe('learner preference model', () => {
  it('provides flexible teaching defaults without claiming mastery', () => {
    const p = parseLearnerPreferences(null);
    expect(p.topicInterests).toEqual(['real analysis', 'algebra']);
    expect(p.problemVariety).toBe('broad_mix');
    expect(p.repetition).toBe('targeted_only');
    expect(renderLearnerPreferences(p)).toContain('Never infer mastery');
    expect(renderLearnerPreferences(p)).toContain('not a curriculum order');
  });

  it('normalizes topic labels and removes case-insensitive duplicates', () => {
    const p = validateLearnerPreferences({
      ...DEFAULT_LEARNER_PREFERENCES,
      topicInterests: [' Graph theory ', 'graph   theory', 'Combinatorics'],
      topicAvoidances: ['school algebra', ' School Algebra '],
    });
    expect(p.topicInterests).toEqual(['Graph theory', 'Combinatorics']);
    expect(p.topicAvoidances).toEqual(['school algebra']);
  });

  it('keeps interests and avoidances as guidance rather than hard gates', () => {
    const p = validateLearnerPreferences({
      ...DEFAULT_LEARNER_PREFERENCES,
      topicInterests: ['topology'],
      topicAvoidances: ['number theory'],
    });
    const prompt = renderLearnerPreferences(p);
    expect(prompt).toContain('Topic interests (soft preference, not a curriculum order): topology');
    expect(prompt).toContain('Topic avoidances (soft preference, not a hard exclusion): number theory');
    expect(prompt).toContain('Never infer mastery, weakness, prerequisite knowledge, or capability');
  });

  it('rejects unsupported versions, unknown fields, invalid choices, and wrong types', () => {
    expect(() => validateLearnerPreferences({ ...DEFAULT_LEARNER_PREFERENCES, version: 2 })).toThrow(/version/);
    expect(() => validateLearnerPreferences({ ...DEFAULT_LEARNER_PREFERENCES, hidden: true })).toThrow(/Unknown/);
    expect(() => validateLearnerPreferences({ ...DEFAULT_LEARNER_PREFERENCES, hintStyle: 'answer_first' })).toThrow(/hintStyle/);
    expect(() => validateLearnerPreferences({ ...DEFAULT_LEARNER_PREFERENCES, showProofDependencyMaps: 'yes' })).toThrow(/boolean/);
  });

  it('enforces bounded notes and topic-list sizes', () => {
    expect(() => validateLearnerPreferences({ ...DEFAULT_LEARNER_PREFERENCES, additionalNotes: 'x'.repeat(4001) })).toThrow(/4000/);
    expect(() => validateLearnerPreferences({ ...DEFAULT_LEARNER_PREFERENCES, topicInterests: Array(31).fill('topic') })).toThrow(/30/);
    expect(() => validateLearnerPreferences({ ...DEFAULT_LEARNER_PREFERENCES, topicAvoidances: [42] })).toThrow(/text/);
  });

  it('rejects malformed saved JSON rather than silently resetting preferences', () => {
    expect(() => parseLearnerPreferences('{')).toThrow(/valid JSON/);
    expect(() => parseLearnerPreferences('{"version":9}')).toThrow(/version/);
  });
});
