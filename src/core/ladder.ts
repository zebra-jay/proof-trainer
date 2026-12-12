import type { Outcome, SkillState } from '../shared/types';

export const MAX_LEVEL = 5;
export const WINDOW = 5;
export const MIN_SAMPLES = 4;
export const RAISE_ABOVE = 0.85;
export const DROP_BELOW = 0.5;

export function newSkill(technique: string): SkillState {
  return { technique, level: 1, recent: [] };
}

/** No-hint success rate: only clean hits count. */
export function successRate(recent: Outcome[]): number {
  if (recent.length === 0) return 0;
  return recent.filter((o) => o === 'hit').length / recent.length;
}

/** Record an outcome. Moves the level when the recent window leaves the 50-85% band; resets the window when it moves. */
export function applyOutcome(state: SkillState, outcome: Outcome): SkillState {
  const recent = [...state.recent, outcome].slice(-WINDOW);
  if (recent.length >= MIN_SAMPLES) {
    const rate = successRate(recent);
    if (rate > RAISE_ABOVE && state.level < MAX_LEVEL) return { ...state, level: state.level + 1, recent: [] };
    if (rate < DROP_BELOW && state.level > 1) return { ...state, level: state.level - 1, recent: [] };
  }
  return { ...state, recent };
}
