import type { ErrorType, HintLevel, Outcome } from '../shared/types';

export const HINT_NAMES: Record<HintLevel, string> = {
  0: 'No hint',
  1: 'Relevant concept',
  2: 'First step',
  3: 'Proof outline',
  4: 'Full solution',
};

/** Hints are requested one level at a time; none can be skipped. */
export function nextHintLevel(current: HintLevel): HintLevel | null {
  return current >= 4 ? null : ((current + 1) as HintLevel);
}

/** After the stuck cap passes with no progress the app raises the hint level itself, but never to the full solution. */
export function autoEscalate(args: { minutesSinceProgress: number; capMinutes: number; hintLevel: HintLevel }): HintLevel | null {
  if (args.hintLevel >= 3) return null;
  return args.minutesSinceProgress >= args.capMinutes ? ((args.hintLevel + 1) as HintLevel) : null;
}

export interface RecentAttempt {
  outcome: Outcome;
  errorType: ErrorType | null;
}

/** Two misses in a row with the same error type: stop grinding and switch to worked examples. `recent` is oldest first. */
export function shouldSwitchToWorkedExamples(recent: RecentAttempt[]): boolean {
  if (recent.length < 2) return false;
  const [a, b] = recent.slice(-2);
  return a.outcome !== 'hit' && b.outcome !== 'hit' && a.errorType !== null && a.errorType === b.errorType;
}

export function sessionDone(args: { minutesUsed: number; budgetMinutes: number; remainingItems: number }): boolean {
  return args.minutesUsed >= args.budgetMinutes || args.remainingItems <= 0;
}
