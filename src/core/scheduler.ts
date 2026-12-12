import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade, type State } from 'ts-fsrs';
import type { ItemMode, Outcome, Problem, QueueItem, SkillState } from '../shared/types';

/** FSRS card in a JSON-safe form. */
export interface StoredCard {
  due: string;
  last_review: string | null;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
}

export interface ProblemState {
  problemId: string;
  card: StoredCard | null;
  mode: ItemMode;
  lastOutcome: Outcome | null;
  lastAttemptAt: string | null;
  attempts: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
// Proof problems are reviewed on day-scale intervals, so short-term learning steps are off.
const F = fsrs(generatorParameters({ enable_short_term: false }));

const RATING: Record<Outcome, Grade> = { hit: Rating.Good, partial: Rating.Hard, miss: Rating.Again };

function toCard(s: StoredCard): Card {
  return {
    due: new Date(s.due),
    last_review: s.last_review ? new Date(s.last_review) : undefined,
    stability: s.stability,
    difficulty: s.difficulty,
    elapsed_days: s.elapsed_days,
    scheduled_days: s.scheduled_days,
    learning_steps: s.learning_steps,
    reps: s.reps,
    lapses: s.lapses,
    state: s.state as State,
  };
}

function fromCard(c: Card): StoredCard {
  return {
    due: c.due.toISOString(),
    last_review: c.last_review ? c.last_review.toISOString() : null,
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as number,
  };
}

/** Apply an outcome to a (possibly new) card. A miss always returns at least a day later. */
export function reviewCard(stored: StoredCard | null, outcome: Outcome, now: Date): StoredCard {
  const card = stored ? toCard(stored) : createEmptyCard(now);
  const next = F.next(card, now, RATING[outcome]).card;
  if (outcome === 'miss') {
    const earliest = new Date(now.getTime() + DAY_MS);
    if (next.due < earliest) next.due = earliest;
  }
  return fromCard(next);
}

export function isDue(state: ProblemState | undefined, now: Date): boolean {
  return !!state?.card && new Date(state.card.due) <= now;
}

export function slotsFor(budgetMinutes: number, minutesPerProblem = 20): number {
  return Math.max(1, Math.floor(budgetMinutes / minutesPerProblem));
}

export interface QueueInput {
  problems: Problem[];
  states: Map<string, ProblemState>;
  skills: Map<string, SkillState>;
  now: Date;
  budgetMinutes: number;
  minutesPerProblem?: number;
  maxNew?: number;
  rng?: () => number;
  /** Problem ids already attempted today; never served again in the same day. */
  attemptedToday?: Set<string>;
}

const primary = (p: Problem): string => p.techniques[0] ?? 'general';

/** Shuffle without relying on Array.sort's inconsistent random comparator. */
function shuffled<T>(items: T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Build today's queue: worked examples and due reviews first, then interleaved ladder-level problems, then one stretch. */
export function buildQueue(input: QueueInput): QueueItem[] {
  const { problems, states, skills, now } = input;
  const rng = input.rng ?? Math.random;
  const maxNew = input.maxNew ?? 3;
  const slots = slotsFor(input.budgetMinutes, input.minutesPerProblem);
  const today = input.attemptedToday ?? new Set<string>();
  const level = (t: string): number => skills.get(t)?.level ?? 1;
  const attempts = (p: Problem): number => states.get(p.id)?.attempts ?? 0;
  const byId = new Map(problems.map((p) => [p.id, p]));

  const queue: QueueItem[] = [];
  const used = new Set<string>(today);
  let newCount = 0;
  const full = (): boolean => queue.length >= slots;

  // 1. Misses waiting to be re-shown as worked examples, once due.
  const workedDue = [...states.values()]
    .filter((s) => s.mode === 'worked_example' && isDue(s, now) && byId.has(s.problemId) && !used.has(s.problemId))
    .sort((a, b) => new Date(a.card!.due).getTime() - new Date(b.card!.due).getTime());
  for (const s of workedDue) {
    if (full()) break;
    queue.push({ problemId: s.problemId, kind: 'review', mode: 'worked_example' });
    used.add(s.problemId);
  }

  // 2. Due reviews. Prefer a sibling (same primary technique) so the skill is trained, not one memorized proof.
  const dueReviews = [...states.values()]
    .filter((s) => s.mode === 'cold' && isDue(s, now) && byId.has(s.problemId) && !used.has(s.problemId))
    .sort((a, b) => new Date(a.card!.due).getTime() - new Date(b.card!.due).getTime());
  for (const s of dueReviews) {
    if (full()) break;
    const p = byId.get(s.problemId)!;
    const siblings = problems.filter(
      (q) => q.id !== p.id && !used.has(q.id) && primary(q) === primary(p) && !isDue(states.get(q.id), now),
    );
    const seen = siblings
      .filter((q) => attempts(q) > 0)
      .sort((a, b) => (states.get(a.id)!.lastAttemptAt ?? '').localeCompare(states.get(b.id)!.lastAttemptAt ?? ''));
    const unseen = siblings.filter((q) => attempts(q) === 0 && Math.abs(q.difficulty - level(primary(p))) <= 1);
    let chosen: Problem | undefined = seen[0];
    if (!chosen && unseen.length > 0 && newCount < maxNew) {
      chosen = unseen[0];
      newCount++;
    }
    if (chosen) {
      queue.push({ problemId: chosen.id, reviewOf: p.id, kind: 'review', mode: 'cold' });
      used.add(chosen.id);
    } else {
      queue.push({ problemId: p.id, kind: 'review', mode: 'cold' });
    }
    used.add(p.id);
  }

  // Candidates never attempted, grouped by primary technique.
  const fresh = problems.filter((p) => attempts(p) === 0 && !used.has(p.id));
  const groups = new Map<string, Problem[]>();
  for (const p of fresh) {
    const g = groups.get(primary(p)) ?? [];
    g.push(p);
    groups.set(primary(p), g);
  }

  // 4 (chosen before core so the slot is reserved). One stretch problem a level above the strongest technique.
  let stretch: Problem | undefined;
  if (slots - queue.length >= 2 && newCount < maxNew) {
    const techs = [...groups.keys()].sort((a, b) => level(b) - level(a));
    for (const t of techs) {
      const target = level(t) + 1;
      const pick = groups.get(t)!.find((p) => p.difficulty === target) ?? groups.get(t)!.find((p) => p.difficulty > level(t));
      if (pick) {
        stretch = pick;
        break;
      }
    }
  }

  // 3. Core: interleave techniques, each at its ladder level.
  const coreSlots = slots - queue.length - (stretch ? 1 : 0);
  const techOrder = shuffled([...groups.keys()], rng);
  const pools = new Map(
    techOrder.map((t) => [
      t,
      groups
        .get(t)!
        .filter((p) => p.id !== stretch?.id && Math.abs(p.difficulty - level(t)) <= 1)
        .sort((a, b) => Math.abs(a.difficulty - level(t)) - Math.abs(b.difficulty - level(t))),
    ]),
  );
  let added = 0;
  let progressed = true;
  while (added < coreSlots && newCount < maxNew && progressed) {
    progressed = false;
    for (const t of techOrder) {
      if (added >= coreSlots || newCount >= maxNew) break;
      const pick = pools.get(t)!.shift();
      if (pick) {
        queue.push({ problemId: pick.id, kind: 'core', mode: 'cold' });
        used.add(pick.id);
        added++;
        newCount++;
        progressed = true;
      }
    }
  }

  if (stretch && newCount < maxNew) {
    queue.push({ problemId: stretch.id, kind: 'stretch', mode: 'cold' });
  }
  return queue;
}
