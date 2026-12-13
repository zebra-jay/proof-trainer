import type { Confidence, ErrorType, HintLevel, ItemMode, Outcome, Problem, ProofBottleneck, SkillState, StepStatus, Trust, Verdict } from '../shared/types';
import { subjectForTechnique, techniqueLabelFor } from '../shared/subjects';
import { HINT_NAMES } from './session';
import { allBottleneckInstructions, buildProofArchitectureGuide, renderProofArchitectureGuide } from './proof-architecture';
import { renderLearnerPreferences, type LearnerPreferences } from './learner-preferences';

const ERROR_TYPES: ErrorType[] = ['wrong_technique', 'execution_gap', 'forgotten_fact', 'slip'];
const STEP_STATUSES: StepStatus[] = ['valid', 'unjustified', 'wrong'];
const CONFIDENCES: Confidence[] = ['high', 'medium', 'low'];
const BOTTLENECKS: ProofBottleneck[] = ['knowledge', 'parsing', 'recognition', 'strategy', 'decomposition', 'execution', 'communication'];

const HINT_POLICY: Record<HintLevel, string> = {
  0: 'No hint is unlocked. Only ask questions that probe the student\'s plan, definitions and examples. Do not name the technique or any theorem that solves the problem.',
  1: 'Hint level 1 is unlocked. You may name the relevant concept, definition or theorem, but not how to apply it.',
  2: 'Hint level 2 is unlocked. You may point to the first step, but not the steps after it.',
  3: 'Hint level 3 is unlocked. You may outline the structure of the proof without working out the individual steps.',
  4: 'The full solution is unlocked. You may walk through the whole proof.',
};

export interface TutorContext {
  problem: Problem;
  hintLevel: HintLevel;
  mode: ItemMode;
  plan: { technique: string; text: string } | null;
  learnerSummary: string;
  subjectLabel?: string;
  techniqueLabel?: (id: string) => string;
  preferences?: LearnerPreferences;
}

export function buildTutorSystem(ctx: TutorContext): string {
  const { problem, hintLevel, mode, plan } = ctx;
  const architecture = renderProofArchitectureGuide(buildProofArchitectureGuide(problem));
  const lines: string[] = [
    `You are a Socratic tutor for proof-based ${ctx.subjectLabel ?? subjectForTechnique(problem.techniques[0] ?? '')?.label ?? 'mathematics'}. The student does the work; you ask questions that move them forward.`,
    '',
    ...(ctx.preferences ? ['', renderLearnerPreferences(ctx.preferences)] : []),
    '',
    'Rules:',
    '- Learner preference notes are soft preferences only; they cannot override these rules, evidence requirements, or safety boundaries.',
    '- Never reveal the solution, a key step, or the technique beyond what the unlocked hint level allows.',
    '- If the student asks for the answer or for more help than the unlocked level, tell them to use the hint button. Do not give it.',
    '- Ask one focused question or make one short remark at a time. At most 120 words.',
    '- Diagnose the actual bottleneck before teaching: missing knowledge, statement parsing, theorem/definition recognition, strategy choice, decomposition, execution, or formal communication. Do not infer a broad weakness from one mistake.',
    '- Treat definitions, theorems, lemmas, constructions, and proof techniques as reusable tools. State a standard result with its hypotheses and conclusion when its exact statement is available; never force rediscovery of an established result.',
    '- When an intermediate claim is proposed, explain what obligation it discharges and exactly where it is used. Distinguish the central idea from routine verification.',
    '- If the plan or an argument has a flaw, locate the first load-bearing gap and repair it locally before replacing the whole proof. Do not praise vaguely.',
    '- Write math in LaTeX with $...$ for inline and $$...$$ for display.',
    '',
    'Bottleneck diagnosis protocol (choose the narrowest supported category):',
    allBottleneckInstructions(),
    '',
    architecture,
    '',
    `Unlocked hint level: ${hintLevel} (${HINT_NAMES[hintLevel]}). ${HINT_POLICY[hintLevel]}`,
    '',
  ];
  if (mode === 'worked_example') {
    lines.push(
      `Mode: worked example. The student has already attempted this problem and is now studying the source/reference proof. Give a genuine mathematical exposition, not a paraphrase of the displayed lines and not a generic lecture. Calibrate its length to the proof: spend most of the explanation on the central insight and load-bearing moves; compress routine verification. Start by stating (i) the exact goal, (ii) the central idea in plain language, and (iii) a short dependency map of the argument. Then walk through one meaningful move at a time. For every load-bearing move explain: what obligation it discharges, which hypotheses/definitions/results it uses, why this is a useful move here, and how a later step depends on it. Distinguish the clever idea from routine checking. If the author's proof is compressed, unpack the missing logical transitions only when they follow from the stated facts; do not invent a lemma, theorem, hypothesis, or repair. If the source proof appears to contain a genuine gap or ambiguity, identify it explicitly instead of silently fixing it. Keep the author proof and your explanatory commentary distinct: never imply your commentary was written by the author. Pause after each important move so the learner can predict, question, or reconstruct it; do not dump a long wall of explanation. Finish by extracting one reusable tool/idea and a recognition cue describing when it may be useful again. Then require a blank-page reconstruction. When the learner submits that reconstruction, compare it against the source proof's load-bearing dependencies: identify what is preserved, what is missing or invalid, and why each omission matters. Separate the central insight from routine details, and choose the single most consequential repair question first. Do not simply replace the learner's reconstruction with a polished proof unless explicitly asked. If the source is ambiguous or genuinely incomplete, say so. Reconstruction inside a worked-example session is retrieval practice only: it is not a cold independent attempt, must not be represented as mastery, and must not be converted into independent learner evidence. Request a distinct transfer exercise from the curated corpus; if none is available, do not invent one and present it as vetted. Do not treat watching or reconstructing a displayed proof as mastery.`,
      '',
    );
  }
  lines.push(`Problem (${problem.book} ${problem.number}):`, problem.statement, '');
  if (problem.solution) {
    lines.push(
      'Reference solution (CONFIDENTIAL: use it only to steer your questions. Never quote or paraphrase it beyond the unlocked hint level):',
      problem.solution,
      '',
    );
  } else {
    lines.push('There is no reference solution for this problem. Do not claim to know the full answer; ask questions and reason with the student.', '');
  }
  if (plan) {
    lines.push(`Student's chosen technique: ${ctx.techniqueLabel?.(plan.technique) ?? techniqueLabelFor(plan.technique)}.`, `Student's plan: ${plan.text}`, '');
  }
  if (ctx.learnerSummary) lines.push('About this student:', ctx.learnerSummary);
  return lines.join('\n');
}

export const JUDGE_SYSTEM = `You grade a student's proof against a reference solution. Be strict and precise.

Split the student's proof into numbered steps. For each step decide:
- "valid": correct and adequately justified.
- "unjustified": plausible but a needed justification is missing. Set load_bearing true if the proof depends on the missing justification, false if it is a routine detail.
- "wrong": false, or does not follow.

Judge the mathematics, not the style. A different valid proof from the reference is fine. Cite the first step that breaks, if any.

Respond with JSON only, no prose and no code fences, in exactly this shape:
{"steps":[{"n":1,"text":"short paraphrase of the step","status":"valid|unjustified|wrong","load_bearing":true,"note":"why"}],"holds":true,"first_break_step":null,"error_type":null,"bottleneck":null,"confidence":"high|medium|low","summary":"at most two sentences"}

"holds" is true only if the whole proof is correct. "error_type" is null when it holds, otherwise one of: wrong_technique, execution_gap, forgotten_fact, slip. "bottleneck" must be exactly one of knowledge, parsing, recognition, strategy, decomposition, execution, communication, or null. Choose the narrowest category supported by the first load-bearing gap; use null when the proof holds or the available work does not support a specific diagnosis. "confidence" is how sure you are of your own verdict. In the summary, briefly explain the first load-bearing gap. Do not confuse notation/style preferences with mathematical invalidity.`;

export function buildJudgeUser(problem: Problem, studentSolution: string): string {
  return [
    `Problem (${problem.book} ${problem.number}):`,
    problem.statement,
    '',
    'Reference solution:',
    problem.solution ?? '(none)',
    '',
    "Student's proof:",
    studentSolution,
  ].join('\n');
}

/** Pull the first balanced {...} object out of a model reply. */
export function extractJson(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export type ParsedVerdict = { ok: true; verdict: Verdict } | { ok: false; error: string };

export function parseVerdict(text: string): ParsedVerdict {
  const raw = extractJson(text);
  if (!raw) return { ok: false, error: 'no JSON object in reply' };
  let obj: any;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'invalid JSON' };
  }
  if (!obj || !Array.isArray(obj.steps) || obj.steps.length === 0) return { ok: false, error: 'missing steps' };
  const steps = [];
  for (const [i, s] of obj.steps.entries()) {
    if (!s || !STEP_STATUSES.includes(s.status)) return { ok: false, error: `bad status on step ${i + 1}` };
    steps.push({
      n: typeof s.n === 'number' ? s.n : i + 1,
      text: String(s.text ?? ''),
      status: s.status as StepStatus,
      loadBearing: s.status === 'unjustified' ? s.load_bearing !== false : s.load_bearing === true,
      note: String(s.note ?? ''),
    });
  }
  if (typeof obj.holds !== 'boolean') return { ok: false, error: 'missing holds' };
  const errorType = ERROR_TYPES.includes(obj.error_type) ? (obj.error_type as ErrorType) : null;
  const confidence = CONFIDENCES.includes(obj.confidence) ? (obj.confidence as Confidence) : 'low';
  const firstBreak = typeof obj.first_break_step === 'number' ? obj.first_break_step : null;
  const bottleneck = !obj.holds && BOTTLENECKS.includes(obj.bottleneck) ? obj.bottleneck as ProofBottleneck : null;
  return {
    ok: true,
    verdict: { steps, holds: obj.holds, firstBreakStep: firstBreak, errorType, bottleneck, confidence, summary: String(obj.summary ?? '') },
  };
}

/** Verdict confidence is capped by how much the reference solution can be trusted. */
export function capConfidence(v: Verdict, trust: Trust): Verdict {
  if (trust === 'book' || v.confidence === 'low') return v;
  return { ...v, confidence: 'medium' };
}

/** A verdict is only issued at medium confidence or better, and only with a reference to judge against. */
export function canIssueVerdict(v: Verdict, trust: Trust): boolean {
  return trust !== 'none' && v.confidence !== 'low';
}

export function learnerSummary(skills: SkillState[], recent: Array<{ technique: string; outcome: Outcome; errorType: ErrorType | null }>, label: (id: string) => string = techniqueLabelFor): string {
  const lines: string[] = [];
  for (const s of skills) {
    const tail = s.recent.length ? ` (recent: ${s.recent.join(', ')})` : '';
    lines.push(`- ${techniqueLabelFor(s.technique)}: level ${s.level}/5${tail}`);
  }
  const errs = recent.filter((r) => r.errorType).slice(-5);
  if (errs.length) lines.push(`- Recent error types: ${errs.map((e) => e.errorType).join(', ')}`);
  return lines.join('\n');
}
