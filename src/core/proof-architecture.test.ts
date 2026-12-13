import { describe, expect, it } from 'vitest';
import type { Problem } from '../shared/types';
import {
  allBottleneckInstructions,
  bottleneckInstruction,
  buildProofArchitectureGuide,
  renderProofArchitectureGuide,
} from './proof-architecture';

const problem = (overrides: Partial<Problem> = {}): Pick<Problem, 'statement' | 'profile' | 'techniques' | 'format'> => ({
  statement: 'Let G be a group. Prove that the identity element is unique.',
  techniques: ['direct'],
  format: 'full_proof',
  profile: {
    difficulty: 20,
    solutionSteps: 3,
    solutionWords: 50,
    argumentTypes: ['direct', 'contradiction'],
    theorems: ['Uniqueness of identity'],
    skills: ['definition_use'],
    prerequisites: ['group axioms'],
    confidence: 'medium',
    rationale: 'Estimated profile for tests.',
  },
  ...overrides,
});

describe('proof architecture scaffold', () => {
  it('organizes target, reusable tools, candidate approaches, and proof dependencies', () => {
    const guide = buildProofArchitectureGuide(problem());
    expect(guide.goal).toContain('identity element is unique');
    expect(guide.availableTools.join(' ')).toContain('Uniqueness of identity');
    expect(guide.candidateApproaches).toHaveLength(2);
    expect(guide.architecture.join(' ')).toContain('intermediate claim');
    expect(guide.architecture.join(' ')).toContain('load-bearing implication');
  });

  it('labels estimated methods as candidates rather than asserting the correct proof', () => {
    const guide = buildProofArchitectureGuide(problem());
    expect(guide.candidateApproaches.join(' ')).toContain('Would assuming the negation');
    expect(guide.guardrails.join(' ')).toContain('not mathematical facts');
    expect(renderProofArchitectureGuide(guide)).toContain('not endorsements');
  });

  it('handles missing profile metadata without inventing tools or methods', () => {
    const guide = buildProofArchitectureGuide(problem({ profile: null, techniques: [] }));
    expect(guide.availableTools).toEqual([]);
    expect(guide.candidateApproaches).toEqual([]);
    const rendered = renderProofArchitectureGuide(guide);
    expect(rendered).toContain('No theorem/prerequisite metadata supplied');
    expect(rendered).toContain('No argument-type estimate supplied');
  });

  it('does not silently add unprovided theorem names or proof claims', () => {
    const guide = buildProofArchitectureGuide(problem({
      profile: {
        difficulty: 10, solutionSteps: null, solutionWords: null, argumentTypes: [],
        theorems: [], skills: [], prerequisites: [], confidence: 'low', rationale: '',
      },
    }));
    expect(guide.availableTools.join(' ')).toContain('Technique association (candidate, not a prescribed method): direct');
    expect(guide.availableTools.join(' ')).not.toContain('Theorem/result label');
    expect(guide.candidateApproaches).toEqual([]);
    expect(guide.goal).toBe(problem().statement);
  });

  it('adapts the architecture to all supported exercise formats', () => {
    const formats = [
      'fluency_drill', 'recall_discrimination', 'example_counterexample', 'method_selection',
      'proof_fragment', 'proof_diagnosis', 'full_proof', 'transfer',
    ] as const;
    for (const format of formats) {
      const guide = buildProofArchitectureGuide(problem({ format }));
      expect(guide.formatFocus.length).toBeGreaterThan(40);
    }
    expect(buildProofArchitectureGuide(problem({ format: 'transfer' })).formatFocus).toContain('what changed');
    expect(buildProofArchitectureGuide(problem({ format: 'proof_diagnosis' })).formatFocus).toContain('first invalid');
  });

  it('provides distinct diagnostic guidance for every bottleneck', () => {
    const all = allBottleneckInstructions();
    for (const kind of ['knowledge', 'parsing', 'recognition', 'strategy', 'decomposition', 'execution', 'communication'] as const) {
      expect(bottleneckInstruction(kind).length).toBeGreaterThan(30);
      expect(all).toContain(`- ${kind}:`);
    }
  });

  it('preserves every supported argument type without assuming one is best', () => {
    const types = ['direct', 'contradiction', 'contrapositive', 'induction', 'construction', 'counterexample', 'case_analysis', 'bijection', 'computation', 'structural', 'extremal'] as const;
    for (const type of types) {
      const guide = buildProofArchitectureGuide(problem({
        profile: { ...problem().profile!, argumentTypes: [type] },
      }));
      expect(guide.candidateApproaches).toHaveLength(1);
    }
  });
});
