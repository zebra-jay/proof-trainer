export type ExplanationDepth = 'concise' | 'balanced' | 'detailed';
export type TheoryTiming = 'just_in_time' | 'brief_context' | 'deeper_when_needed';
export type HintStyle = 'focused_questions' | 'direct_hints' | 'worked_examples';
export type ProblemVariety = 'broad_mix' | 'balanced' | 'focused';
export type RepetitionPreference = 'targeted_only' | 'balanced' | 'frequent';
export type ChallengeEmphasis = 'balanced' | 'strategic' | 'technical';

export interface LearnerPreferences {
  version: 1;
  topicInterests: string[];
  topicAvoidances: string[];
  explanationDepth: ExplanationDepth;
  theoryTiming: TheoryTiming;
  hintStyle: HintStyle;
  problemVariety: ProblemVariety;
  repetition: RepetitionPreference;
  challengeEmphasis: ChallengeEmphasis;
  explainLoadBearingMoves: boolean;
  showProofDependencyMaps: boolean;
  encourageBlankPageReconstruction: boolean;
  additionalNotes: string;
}

export const DEFAULT_LEARNER_PREFERENCES: LearnerPreferences = {
  version: 1,
  topicInterests: ['real analysis', 'algebra'],
  topicAvoidances: [],
  explanationDepth: 'balanced',
  theoryTiming: 'just_in_time',
  hintStyle: 'focused_questions',
  problemVariety: 'broad_mix',
  repetition: 'targeted_only',
  challengeEmphasis: 'balanced',
  explainLoadBearingMoves: true,
  showProofDependencyMaps: true,
  encourageBlankPageReconstruction: true,
  additionalNotes: '',
};

const ENUMS = {
  explanationDepth: ['concise', 'balanced', 'detailed'],
  theoryTiming: ['just_in_time', 'brief_context', 'deeper_when_needed'],
  hintStyle: ['focused_questions', 'direct_hints', 'worked_examples'],
  problemVariety: ['broad_mix', 'balanced', 'focused'],
  repetition: ['targeted_only', 'balanced', 'frequent'],
  challengeEmphasis: ['balanced', 'strategic', 'technical'],
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeLabels(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length > 30) {
    throw new Error(`${field} must be a list of at most 30 topic labels.`);
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') throw new Error(`${field} entries must be text.`);
    const label = raw.trim().replace(/\\s+/g, ' ');
    if (!label) continue;
    if (label.length > 80) throw new Error(`${field} labels must be at most 80 characters.`);
    const key = label.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(label);
    }
  }
  return result;
}

/** Validate untrusted persisted/user input. Unknown fields are rejected to catch UI/schema drift. */
export function validateLearnerPreferences(value: unknown): LearnerPreferences {
  if (!isRecord(value)) throw new Error('Learner preferences must be an object.');
  const allowed = new Set([
    'version', 'topicInterests', 'topicAvoidances', 'explanationDepth', 'theoryTiming',
    'hintStyle', 'problemVariety', 'repetition', 'challengeEmphasis',
    'explainLoadBearingMoves', 'showProofDependencyMaps', 'encourageBlankPageReconstruction',
    'additionalNotes',
  ]);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  if (unknown.length) throw new Error(`Unknown learner preference field: ${unknown[0]}.`);
  if (value.version !== 1) throw new Error('Unsupported learner preference version.');
  const out = { ...DEFAULT_LEARNER_PREFERENCES };
  for (const key of Object.keys(ENUMS) as Array<keyof typeof ENUMS>) {
    const choices = ENUMS[key] as readonly string[];
    const selected = value[key];
    if (selected !== undefined && !choices.includes(String(selected))) {
      throw new Error(`Invalid learner preference: ${key}.`);
    }
    if (selected !== undefined) (out as unknown as Record<string, unknown>)[key] = selected;
  }
  out.topicInterests = value.topicInterests === undefined
    ? [...DEFAULT_LEARNER_PREFERENCES.topicInterests] : normalizeLabels(value.topicInterests, 'topicInterests');
  out.topicAvoidances = value.topicAvoidances === undefined
    ? [] : normalizeLabels(value.topicAvoidances, 'topicAvoidances');
  for (const key of ['explainLoadBearingMoves', 'showProofDependencyMaps', 'encourageBlankPageReconstruction'] as const) {
    const selected = value[key];
    if (selected !== undefined && typeof selected !== 'boolean') throw new Error(`${key} must be boolean.`);
    if (selected !== undefined) out[key] = selected;
  }
  const notes = value.additionalNotes ?? '';
  if (typeof notes !== 'string') throw new Error('additionalNotes must be text.');
  if (notes.length > 4000) throw new Error('additionalNotes must be at most 4000 characters.');
  out.additionalNotes = notes.trim();
  return out;
}

export function parseLearnerPreferences(raw: string | null | undefined): LearnerPreferences {
  if (!raw) return { ...DEFAULT_LEARNER_PREFERENCES, topicInterests: [...DEFAULT_LEARNER_PREFERENCES.topicInterests] };
  try {
    return validateLearnerPreferences(JSON.parse(raw));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Saved learner preferences are not valid JSON.');
    throw error;
  }
}

/**
 * Render preferences as soft teaching guidance. This text must never be used as
 * evidence of knowledge, a hard curriculum restriction, or a prerequisite gate.
 */
export function renderLearnerPreferences(preferences: LearnerPreferences): string {
  const p = validateLearnerPreferences(preferences);
  const lines = [
    'Learner teaching preferences (soft defaults; adapt to the actual task and the learner\'s latest feedback):',
    `- Explanation depth: ${p.explanationDepth}.`,
    `- Theory timing: ${p.theoryTiming.replaceAll('_', ' ')}.`,
    `- Hint style: ${p.hintStyle.replaceAll('_', ' ')}.`,
    `- Problem variety: ${p.problemVariety.replaceAll('_', ' ')}.`,
    `- Repetition preference: ${p.repetition.replaceAll('_', ' ')}; repetition is still appropriate for a diagnosed gap, delayed retention, or transfer check.`,
    `- Challenge emphasis: ${p.challengeEmphasis}.`,
    `- Explain the purpose of load-bearing moves: ${p.explainLoadBearingMoves ? 'yes' : 'when requested'}.`,
    `- Show proof dependency maps: ${p.showProofDependencyMaps ? 'yes' : 'when useful'}.`,
    `- Encourage blank-page reconstruction after worked examples: ${p.encourageBlankPageReconstruction ? 'yes' : 'when requested'}.`,
    `- Topic interests (soft preference, not a curriculum order): ${p.topicInterests.join(', ') || 'none specified'}.`,
    `- Topic avoidances (soft preference, not a hard exclusion): ${p.topicAvoidances.join(', ') || 'none specified'}.`,
    'Never infer mastery, weakness, prerequisite knowledge, or capability from these preferences. Use evidence from actual attempts for those decisions.',
  ];
  if (p.additionalNotes) lines.push('Additional learner notes (preferences only; not evidence):', p.additionalNotes);
  return lines.join('\\n');
}
