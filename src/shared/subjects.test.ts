import { describe, expect, it } from 'vitest';
import { ALL_TECHNIQUES, SUBJECT_PRESETS, subjectForTechnique, techniquesForSubject } from './subjects';

describe('subject catalog', () => {
  it('ships the five requested subjects', () => {
    expect(SUBJECT_PRESETS.map((s) => s.id)).toEqual([
      'abstract_algebra', 'linear_algebra', 'real_analysis', 'game_theory', 'discrete_math',
    ]);
  });
  it('uses unique technique ids across all subjects', () => {
    const ids = ALL_TECHNIQUES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('keeps the existing abstract algebra technique ids intact', () => {
    expect(techniquesForSubject('abstract_algebra').map((t) => t.id)).toContain('subgroup_test');
    expect(subjectForTechnique('subgroup_test')?.id).toBe('abstract_algebra');
  });
  it('maps every preset technique to exactly one subject', () => {
    for (const subject of SUBJECT_PRESETS) {
      for (const t of subject.techniques) expect(subjectForTechnique(t.id)?.id).toBe(subject.id);
    }
  });
  it('returns no techniques for an unknown subject', () => {
    expect(techniquesForSubject('unknown')).toEqual([]);
  });
});
