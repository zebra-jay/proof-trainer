import { describe, expect, it } from 'vitest';
import type { ProblemProfile } from '../shared/types';
import {
  adaptLegacyProblemProfile,
  assertValidProblemProfileVector,
  emptyProblemProfileVector,
  validateProblemProfileVector,
} from './profile-vector';

function legacy(overrides: Partial<ProblemProfile> = {}): ProblemProfile {
  return {
    difficulty: 72,
    solutionSteps: 8,
    solutionWords: 220,
    argumentTypes: ['induction', 'direct'],
    theorems: ['Lagrange theorem'],
    skills: ['subgroup_test'],
    prerequisites: ['group axioms', 'cosets'],
    confidence: 'medium',
    rationale: 'Estimated from the author solution.',
    ...overrides,
  };
}

describe('multidimensional problem profile vector', () => {
  it('validates all retained per-estimate evidence references', () => {
    const vector = emptyProblemProfileVector();
    vector.strategicDemand = {
      value: 0.6, confidence: 0.9, source: 'model_estimate', rationale: 'Two independent source passages.',
      evidenceRefs: ['p. 14, exercise 3', 'p. 16, definition 2'],
    };
    expect(validateProblemProfileVector(vector)).toEqual([]);
    vector.strategicDemand.evidenceRefs = ['p. 14', '   '];
    expect(validateProblemProfileVector(vector).some((issue) => issue.path === 'strategicDemand' && issue.message.includes('evidenceRefs'))).toBe(true);
  });

  it('starts with genuinely unknown independent dimensions', () => {
    const vector = emptyProblemProfileVector();
    expect(vector.argumentCount.value).toBeNull();
    expect(vector.reasoningDepth.value).toBeNull();
    expect(vector.concretePrerequisites.value).toBeNull();
    expect(vector.softPrerequisites.value).toBeNull();
    expect(vector.abstractionLevel.value).toBeNull();
    expect(vector.strategicDemand.value).toBeNull();
    expect(vector.technicalDemand.value).toBeNull();
    expect(vector.proofComplexity.value).toBeNull();
    expect(vector.estimatedEffortMinutes.value).toBeNull();
    expect(vector.transferPotential.value).toBeNull();
    expect(validateProblemProfileVector(vector)).toEqual([]);
  });

  it('maps only fields that exist in the legacy profile and keeps scalar difficulty separate', () => {
    const adapted = adaptLegacyProblemProfile(legacy());
    expect(adapted.legacyDifficulty).toBe(72);
    expect(adapted.vector.argumentTypes.value).toEqual(['induction', 'direct']);
    expect(adapted.vector.theoremLabels.value).toEqual(['Lagrange theorem']);
    expect(adapted.vector.skillLabels.value).toEqual(['subgroup_test']);
    expect(adapted.vector.legacyPrerequisiteLabels.value).toEqual(['group axioms', 'cosets']);
    expect(adapted.vector.argumentCount.value).toBeNull();
    expect(adapted.vector.reasoningDepth.value).toBeNull();
    expect(adapted.vector.concretePrerequisites.value).toBeNull();
    expect(adapted.vector.softPrerequisites.value).toBeNull();
    expect(adapted.vector.estimatedEffortMinutes.value).toBeNull();
    expect(adapted.vector.transferPotential.value).toBeNull();
    expect(validateProblemProfileVector(adapted.vector)).toEqual([]);
  });

  it('preserves low confidence and never converts missing profile data into zero', () => {
    const adapted = adaptLegacyProblemProfile(legacy({
      confidence: 'low',
      argumentTypes: [],
      theorems: [],
      skills: [],
      prerequisites: [],
      rationale: '',
    }));
    expect(adapted.vector.argumentTypes.value).toBeNull();
    expect(adapted.vector.argumentTypes.confidence).toBeNull();
    expect(adapted.vector.argumentCount.value).toBeNull();
    expect(adapted.vector.argumentTypes.source).toBe('unknown');
    expect(adapted.vector.argumentTypes.rationale).toContain('Not estimated');
  });

  it('validates numeric bounds and integer-valued dimensions independently', () => {
    const vector = emptyProblemProfileVector();
    vector.argumentCount = { value: 2.5, confidence: 0.8, source: 'human_review', rationale: 'Reviewed.' };
    vector.abstractionLevel = { value: 1.2, confidence: 0.8, source: 'human_review', rationale: 'Reviewed.' };
    vector.estimatedEffortMinutes = { value: 0, confidence: 0.8, source: 'human_review', rationale: 'Reviewed.' };
    const issues = validateProblemProfileVector(vector);
    expect(issues.map((issue) => issue.path)).toEqual(expect.arrayContaining([
      'argumentCount', 'abstractionLevel', 'estimatedEffortMinutes',
    ]));
    expect(() => assertValidProblemProfileVector(vector)).toThrow(/argumentCount/);
  });

  it('requires provenance and confidence for every populated estimate', () => {
    const vector = emptyProblemProfileVector();
    vector.strategicDemand = { value: 0.7, confidence: null, source: 'unknown', rationale: '' };
    const issues = validateProblemProfileVector(vector);
    expect(issues.some((issue) => issue.path === 'strategicDemand')).toBe(true);
  });

  it('requires canonical IDs and confidence on each concrete/soft prerequisite edge', () => {
    const vector = emptyProblemProfileVector();
    vector.concretePrerequisites = {
      value: [
        { nodeId: 'group_axioms', confidence: 0.9, rationale: 'Definition needed.' },
        { nodeId: 'group_axioms', confidence: 0.8, rationale: 'Duplicate.' },
        { nodeId: ' ', confidence: 0.5, rationale: 'Missing ID.' },
      ],
      confidence: 0.9,
      source: 'human_review',
      rationale: 'Reviewed prerequisite edges.',
    };
    const issues = validateProblemProfileVector(vector);
    expect(issues.some((issue) => issue.message.includes('Duplicate canonical node ID'))).toBe(true);
    expect(issues.some((issue) => issue.message.includes('canonical node ID is required'))).toBe(true);
  });

  it('keeps soft prerequisites separate from concrete gating prerequisites', () => {
    const vector = emptyProblemProfileVector();
    vector.concretePrerequisites = {
      value: [{ nodeId: 'group_axioms', confidence: 0.95, rationale: 'Required by the definition.' }],
      confidence: 0.9,
      source: 'human_review',
      rationale: 'Reviewed hard prerequisite.',
    };
    vector.softPrerequisites = {
      value: [{ nodeId: 'set_notation', confidence: 0.7, rationale: 'Helpful context only.' }],
      confidence: 0.7,
      source: 'model_estimate',
      rationale: 'Estimated familiarity aid.',
    };
    expect(validateProblemProfileVector(vector)).toEqual([]);
    expect(vector.concretePrerequisites.value?.[0].nodeId).not.toBe(vector.softPrerequisites.value?.[0].nodeId);
  });

  it('checks prerequisite IDs against the supplied canonical graph vocabulary', () => {
    const vector = emptyProblemProfileVector();
    vector.concretePrerequisites = {
      value: [{ nodeId: 'not-in-graph', confidence: 0.8, rationale: 'Estimated.' }],
      confidence: 0.8,
      source: 'model_estimate',
      rationale: 'Estimated edge.',
    };
    expect(validateProblemProfileVector(vector).some((issue) => issue.message.includes('Unknown canonical node ID'))).toBe(false);
    expect(validateProblemProfileVector(vector, new Set(['group_axioms'])).some((issue) => issue.message.includes('Unknown canonical node ID'))).toBe(true);
  });

  it('rejects the same prerequisite being classified as both concrete and soft', () => {
    const vector = emptyProblemProfileVector();
    vector.concretePrerequisites = {
      value: [{ nodeId: 'group_axioms', confidence: 0.9, rationale: 'Required.' }],
      confidence: 0.9, source: 'human_review', rationale: 'Reviewed.',
    };
    vector.softPrerequisites = {
      value: [{ nodeId: 'group_axioms', confidence: 0.6, rationale: 'Helpful.' }],
      confidence: 0.6, source: 'model_estimate', rationale: 'Estimated.',
    };
    expect(validateProblemProfileVector(vector).some((issue) => issue.message.includes('cannot be both concrete and soft'))).toBe(true);
  });

  it('rejects unsupported argument-type identifiers', () => {
    const vector = emptyProblemProfileVector();
    vector.argumentTypes = {
      value: ['made_up_method'] as never,
      confidence: 0.8, source: 'model_estimate', rationale: 'Bad import.',
    };
    expect(validateProblemProfileVector(vector).some((issue) => issue.path === 'argumentTypes')).toBe(true);
  });

  it('validates labels without treating them as canonical concept IDs', () => {
    const vector = emptyProblemProfileVector();
    vector.legacyPrerequisiteLabels = {
      value: ['group axioms'],
      confidence: 0.6,
      source: 'legacy_profile',
      rationale: 'Unresolved free-text labels.',
    };
    expect(validateProblemProfileVector(vector)).toEqual([]);
    expect(vector.concretePrerequisites.value).toBeNull();
  });
});
