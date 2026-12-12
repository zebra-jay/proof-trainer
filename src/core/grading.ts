import type { ErrorType, HintLevel, Outcome, Verdict } from '../shared/types';

const RANK: Record<Outcome, number> = { miss: 0, partial: 1, hit: 2 };

export function worseOf(a: Outcome, b: Outcome): Outcome {
  return RANK[a] <= RANK[b] ? a : b;
}

/** A proof holds only if the tutor says so AND no step is wrong or an unjustified load-bearing step. */
export function verdictHolds(v: Verdict): boolean {
  const badStep = v.steps.some((s) => s.status === 'wrong' || (s.status === 'unjustified' && s.loadBearing));
  return v.holds && !badStep;
}

/** Best outcome the hints used still allow. */
export function hintCap(hintLevel: HintLevel): Outcome {
  if (hintLevel >= 2) return 'miss';
  if (hintLevel === 1) return 'partial';
  return 'hit';
}

/**
 * Final outcome. `holds` is null when no verdict was issued (no reference, or low trust);
 * then the user's self-grade stands. Hints always cap the result.
 */
export function finalOutcome(args: { hintLevel: HintLevel; holds: boolean | null; selfGrade: Outcome }): Outcome {
  const base: Outcome = args.holds === null ? args.selfGrade : args.holds ? 'hit' : 'miss';
  return worseOf(base, hintCap(args.hintLevel));
}

export type Calibration = 'agree' | 'overconfident' | 'underconfident';

export function calibration(selfGrade: Outcome, final: Outcome): Calibration {
  if (RANK[selfGrade] > RANK[final]) return 'overconfident';
  if (RANK[selfGrade] < RANK[final]) return 'underconfident';
  return 'agree';
}

export const NEXT_ACTION: Record<ErrorType, string> = {
  wrong_technique: 'You picked the wrong approach. Expect more mixed problems where your first job is to name the technique.',
  execution_gap: 'Right idea, gap in the execution. This technique stays at the same level until it is clean.',
  forgotten_fact: 'A definition or theorem was missing. Write it out from memory once, then re-check it tomorrow.',
  slip: 'A slip in notation or computation. Noted, no penalty.',
};

export const ERROR_LABELS: Record<ErrorType, string> = {
  wrong_technique: 'Wrong technique',
  execution_gap: 'Right technique, gap in execution',
  forgotten_fact: 'Forgotten definition or theorem',
  slip: 'Notation or computation slip',
};
