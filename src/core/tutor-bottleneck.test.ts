import { describe, expect, it } from 'vitest';
import { parseVerdict, JUDGE_SYSTEM } from './tutor';
import { capabilityDimensionForBottleneck } from './tutor-evidence';
import type { ProofBottleneck } from '../shared/types';

function reply(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    steps: [{ n: 1, text: 'The key inference.', status: 'wrong', load_bearing: true, note: 'The implication does not follow.' }],
    holds: false,
    first_break_step: 1,
    error_type: 'wrong_technique',
    bottleneck: 'strategy',
    confidence: 'high',
    summary: 'The proof chooses an unhelpful route.',
    ...overrides,
  });
}

describe('structured tutor bottleneck diagnosis', () => {
  it('parses each supported narrow bottleneck category', () => {
    const categories: ProofBottleneck[] = [
      'knowledge', 'parsing', 'recognition', 'strategy', 'decomposition', 'execution', 'communication',
    ];
    for (const bottleneck of categories) {
      const parsed = parseVerdict(reply({ bottleneck }));
      expect(parsed.ok).toBe(true);
      if (parsed.ok) expect(parsed.verdict.bottleneck).toBe(bottleneck);
    }
  });

  it('maps bottleneck categories to the corresponding learner evidence dimension', () => {
    expect(capabilityDimensionForBottleneck('knowledge')).toBe('recall');
    expect(capabilityDimensionForBottleneck('parsing')).toBe('understanding');
    expect(capabilityDimensionForBottleneck('recognition')).toBe('theorem_recognition');
    expect(capabilityDimensionForBottleneck('strategy')).toBe('strategy');
    expect(capabilityDimensionForBottleneck('decomposition')).toBe('decomposition');
    expect(capabilityDimensionForBottleneck('execution')).toBe('execution');
    expect(capabilityDimensionForBottleneck('communication')).toBe('formal_communication');
  });

  it('uses null for successful proofs even if the model emits a category', () => {
    const parsed = parseVerdict(reply({ holds: true, bottleneck: 'execution', error_type: null }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.verdict.bottleneck).toBeNull();
  });

  it('does not guess when the field is missing or malformed', () => {
    const missing = parseVerdict(reply({ bottleneck: undefined }));
    const invalid = parseVerdict(reply({ bottleneck: 'confidence' }));
    expect(missing.ok).toBe(true);
    expect(invalid.ok).toBe(true);
    if (missing.ok) expect(missing.verdict.bottleneck).toBeNull();
    if (invalid.ok) expect(invalid.verdict.bottleneck).toBeNull();
  });

  it('asks the judge for one narrow category and permits null when evidence is insufficient', () => {
    expect(JUDGE_SYSTEM).toContain('"bottleneck":null');
    expect(JUDGE_SYSTEM).toContain('Choose the narrowest category supported by the first load-bearing gap');
    expect(JUDGE_SYSTEM).toContain('use null when the proof holds or the available work does not support a specific diagnosis');
  });
});
