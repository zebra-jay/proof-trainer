import type { ArgumentType, Confidence, ProblemProfile } from '../shared/types';

const ARGUMENT_TYPES: ArgumentType[] = [
  'direct', 'contradiction', 'contrapositive', 'induction', 'construction',
  'counterexample', 'case_analysis', 'bijection', 'computation', 'structural', 'extremal',
];

const stringList = (value: unknown, max: number): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean))].slice(0, max)
    : [];

/** Parse and validate a model-produced profile; never trust arbitrary model fields. */
export function parseProblemProfile(value: unknown): ProblemProfile | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const difficulty = Number(v.difficulty);
  if (!Number.isFinite(difficulty) || difficulty < 0 || difficulty > 100) return null;
  const confidence: Confidence = v.confidence === 'high' || v.confidence === 'medium' ? v.confidence : 'low';
  const nullableCount = (x: unknown): number | null => {
    if (x === null || x === undefined) return null;
    const n = Number(x);
    return Number.isInteger(n) && n >= 0 && n <= 10000 ? n : null;
  };
  const argumentTypes = Array.isArray(v.argumentTypes)
    ? [...new Set(v.argumentTypes.filter((x): x is ArgumentType => typeof x === 'string' && ARGUMENT_TYPES.includes(x as ArgumentType)))]
    : [];
  return {
    difficulty: Math.round(difficulty),
    solutionSteps: nullableCount(v.solutionSteps),
    solutionWords: nullableCount(v.solutionWords),
    argumentTypes,
    theorems: stringList(v.theorems, 30),
    skills: stringList(v.skills, 40),
    prerequisites: stringList(v.prerequisites, 40),
    confidence,
    rationale: typeof v.rationale === 'string' ? v.rationale.slice(0, 500) : '',
  };
}

export const PROFILE_SYSTEM = `You are a mathematical exercise analyst. Profile a textbook problem for a long-term proof-training system. Do not solve the problem unless a reference solution is supplied. Extract only what is supported by the supplied statement and solution; never invent a theorem, prerequisite, or technique.

Return one JSON object with:
- difficulty: integer 0-100 on a cross-book scale (0 routine recall, 20 standard one-idea exercise, 40 multi-step undergraduate exercise, 60 demanding proof combining several ideas, 80 advanced synthesis, 100 exceptional/research-level). Calibrate to the mathematical work actually required, not the book's reputation.
- solutionSteps: count of meaningful logical/computational steps in the reference solution, or null if no solution.
- solutionWords: approximate word count of the reference solution, or null if no solution.
- argumentTypes: any of direct, contradiction, contrapositive, induction, construction, counterexample, case_analysis, bijection, computation, structural, extremal.
- theorems: named theorems or precise theorem statements explicitly used by the solution.
- skills: atomic mathematical skills demonstrated or required.
- prerequisites: skills that must already be known before attempting this problem; do not include skills taught by the problem itself.
- confidence: high when a clear reference solution is supplied, medium when the statement strongly determines the profile, low when important details are missing.
- rationale: one short sentence explaining the difficulty estimate.

For theorem, skill, and prerequisite names use concise canonical phrases. Separate prerequisites from techniques. Do not treat the problem's topic as a prerequisite. Respond with JSON only.`;

export function buildProfileRequest(input: { book: string; section?: string; number: string; statement: string; solution: string | null; bookTier?: string }): string {
  return [
    `Book: ${input.book}`,
    `Section: ${input.section?.trim() || 'unknown'}`,
    `Exercise: ${input.number}`,
    `Book tier: ${input.bookTier?.trim() || 'unspecified'}`,
    '',
    'Problem statement:',
    input.statement,
    '',
    'Reference solution:',
    input.solution ?? '(not supplied)',
    '',
    'Profile this exercise. Return the required JSON object.',
  ].join('\\n');
}


/** Batch profile one import in one model request to avoid one API call per exercise. */
export const PROFILE_BATCH_SYSTEM = `You are a mathematical exercise analyst. Profile every supplied exercise for a long-term proof-training system. Return JSON only in the shape {"profiles":[{"number":"...","difficulty":0,"solutionSteps":null,"solutionWords":null,"argumentTypes":[],"theorems":[],"skills":[],"prerequisites":[],"confidence":"low","rationale":"..."}]}.

Use a cross-book difficulty scale: 0 routine recall, 20 standard one-idea exercise, 40 multi-step undergraduate exercise, 60 demanding proof combining several ideas, 80 advanced synthesis, 100 exceptional/research-level. Judge mathematical work, not book reputation. Count meaningful logical steps and approximate solution word count only when a reference solution is supplied; otherwise use null. Classify argument types only from: direct, contradiction, contrapositive, induction, construction, counterexample, case_analysis, bijection, computation, structural, extremal. Extract named theorems explicitly used, atomic skills, and prerequisites that must already be known. Do not invent theorem names or prerequisites. Separate prerequisites from skills exercised. Confidence high with a clear book solution, medium when statement strongly determines the profile, low when key evidence is absent. Include a concise rationale. Preserve each exercise number exactly.`;

export function parseProfileBatch(text: string, candidates: import('./importer').Candidate[]): import('./importer').Candidate[] {
  const start = text.indexOf('{');
  if (start < 0) return candidates;
  let depth = 0, quoted = false, escaped = false, end = -1;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (escaped) escaped = false; else if (ch === '\\\\') escaped = true; else if (ch === '"') quoted = false; continue; }
    if (ch === '"') quoted = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) { end = i + 1; break; }
  }
  if (end < 0) return candidates;
  try {
    const parsed = JSON.parse(text.slice(start, end)) as { profiles?: Array<Record<string, unknown> & { number?: string }> };
    if (!Array.isArray(parsed.profiles)) return candidates;
    const byNumber = new Map<string, import('../shared/types').ProblemProfile>();
    for (const item of parsed.profiles) {
      if (typeof item.number !== 'string') continue;
      const profile = parseProblemProfile(item);
      if (profile) byNumber.set(item.number.trim().toLowerCase(), profile);
    }
    return candidates.map((candidate) => ({
      ...candidate,
      profile: byNumber.get(candidate.number.trim().toLowerCase()) ?? null,
    }));
  } catch {
    return candidates;
  }
}

import { describe, expect, it } from 'vitest';
import { parseProfileBatch } from './profile';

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
