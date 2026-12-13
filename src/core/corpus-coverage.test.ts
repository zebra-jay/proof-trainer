import { describe, expect, it } from 'vitest';
import { buildCorpusCoverage, normalizeCoverageLabel } from './corpus-coverage';

const taxonomy = {
  categories: [
    { id: 'analysis', name: 'Analysis', subtopics: ['Real analysis', 'Dynamical systems'] },
    { id: 'differential-equations', name: 'Differential equations', subtopics: ['ODE', 'Dynamical systems'] },
    { id: 'algebra', name: 'Algebra', subtopics: ['Linear algebra'] },
    { id: 'techniques', name: 'Techniques', subtopics: ['Proof by induction', 'Contradiction'] },
  ],
};

describe('corpus coverage', () => {
  it('normalizes punctuation and spacing without fuzzy matching', () => {
    expect(normalizeCoverageLabel(' Proof-by_Induction /  II ')).toBe('proof by induction ii');
    const report = buildCorpusCoverage(taxonomy, [
      { id: 'p1', topics: ['real analysis'] },
      { id: 'p2', topics: ['real analytic functions'] },
    ]);
    expect(report.categories[0].subtopics[0].problemIds).toEqual(['p1']);
    expect(report.unmappedLabels).toContainEqual({ field: 'topic', label: 'real analytic functions' });
  });

  it('preserves intentional overlap across taxonomy categories', () => {
    const report = buildCorpusCoverage(taxonomy, [
      { id: 'p1', topics: ['Dynamical systems'] },
      { id: 'p2', profile: { skills: ['dynamical-systems'] } },
    ]);
    expect(report.categories[0].subtopics[1].problemIds).toEqual(['p1', 'p2']);
    expect(report.categories[1].subtopics[1].problemIds).toEqual(['p1', 'p2']);
    expect(report.categories[0].problemCount).toBe(2);
    expect(report.categories[1].problemCount).toBe(2);
  });

  it('uses reviewed aliases only and keeps invalid alias targets visible', () => {
    const report = buildCorpusCoverage(
      taxonomy,
      [
        { id: 'p1', topics: ['measure theory'] },
        { id: 'p2', topics: ['mystery area'] },
      ],
      { 'measure theory': 'Real analysis', 'mystery area': 'Not in taxonomy' },
    );
    expect(report.categories[0].subtopics[0].problemIds).toEqual(['p1']);
    expect(report.invalidAliasTargets).toEqual([{ alias: 'mystery area', target: 'Not in taxonomy' }]);
    expect(report.unmappedLabels).toContainEqual({ field: 'topic', label: 'mystery area' });
  });

  it('keeps techniques separate from subject topics', () => {
    const report = buildCorpusCoverage(taxonomy, [
      { id: 'p1', techniques: ['proof by induction'] },
      { id: 'p2', topics: ['proof by induction'] },
    ]);
    expect(report.categories[3].subtopics[0].problemIds).toEqual(['p1']);
    expect(report.unmappedLabels).toContainEqual({ field: 'topic', label: 'proof by induction' });
    expect(report.unclassifiedProblemIds).toEqual(['p2']);
  });

  it('reports prerequisites separately without treating them as topic coverage', () => {
    const report = buildCorpusCoverage(taxonomy, [
      { id: 'p1', profile: { prerequisites: ['equivalence relations', 'sets'] } },
      { id: 'p2', profile: { prerequisites: ['sets'] } },
    ]);
    expect(report.prerequisites).toEqual([
      { label: 'equivalence relations', problemCount: 1, problemIds: ['p1'] },
      { label: 'sets', problemCount: 2, problemIds: ['p1', 'p2'] },
    ]);
    expect(report.unclassifiedProblemIds).toEqual(['p1', 'p2']);
  });

  it('counts unique problems per category and exposes corpus gaps', () => {
    const report = buildCorpusCoverage(taxonomy, [
      { id: 'p1', topics: ['Real analysis', 'real-analysis'] },
      { id: 'p2', techniques: ['Contradiction'] },
    ]);
    expect(report.problemCount).toBe(2);
    expect(report.classifiedProblemCount).toBe(2);
    expect(report.coveredSubtopicCount).toBe(2);
    expect(report.totalSubtopicCount).toBe(7);
    expect(report.categories[0].subtopics[0].problemCount).toBe(1);
    expect(report.categories[3].subtopics[1].problemCount).toBe(1);
    expect(report.categories[2].subtopics[0].problemCount).toBe(0);
  });

  it('supports field-scoped, category-qualified aliases for repeated subtopic labels', () => {
    const report = buildCorpusCoverage(taxonomy, [
      { id: 'p1', topics: ['dynamical mechanics'] },
      { id: 'p2', techniques: ['induction'] },
    ], {
      'topic:dynamical mechanics': { categoryId: 'analysis', subtopic: 'Dynamical systems' },
      'technique:induction': { categoryId: 'techniques', subtopic: 'Proof by induction' },
    });
    expect(report.categories[0].subtopics[9].problemIds).toEqual(['p1']);
    expect(report.categories[5].subtopics[2].problemIds).toEqual([]);
    expect(report.categories[3].subtopics[0].problemIds).toEqual([]);
    expect(report.categories[3].subtopics[0].problemIds).toEqual([]);
    expect(report.categories[3].name).toBe('Algebra');
    expect(report.categories[11].subtopics[0].problemIds).toEqual(['p2']);
    expect(report.unmappedLabels).toEqual([]);
  });

  it('reports category-qualified aliases that target a subtopic in the wrong field category', () => {
    const report = buildCorpusCoverage(taxonomy, [
      { id: 'p1', topics: ['induction'] },
    ], {
      'topic:induction': { categoryId: 'techniques', subtopic: 'Proof by induction' },
    });
    expect(report.invalidAliasTargets).toEqual([
      { field: 'topic', alias: 'induction', target: 'techniques :: Proof by induction' },
    ]);
    expect(report.unmappedLabels).toContainEqual({ field: 'topic', label: 'induction' });
  });

  it('rejects duplicate problem IDs and invalid taxonomy IDs', () => {
    expect(() => buildCorpusCoverage(taxonomy, [{ id: 'p1' }, { id: 'p1' }])).toThrow(/Duplicate problem id/);
    expect(() => buildCorpusCoverage({ categories: [
      { id: 'same', name: 'A', subtopics: [] },
      { id: 'same', name: 'B', subtopics: [] },
    ] }, [])).toThrow(/unique/);
  });
});
