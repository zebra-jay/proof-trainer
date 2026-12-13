import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade, type State } from 'ts-fsrs';
import { techniqueLabelFor } from '../shared/subjects';
import type {
  ExerciseFormat, ItemMode, Outcome, Problem, QueueItem, QueueSelectionReason, SessionMixSummary, SkillState,
} from '../shared/types';
import {
  buildCorpusConceptIndex, buildLearnerConceptMastery, formatLabel, inferExerciseFormat, isNearDuplicate,
  problemConceptKeys, problemTopics, prerequisiteStatus,
} from './pool';
import { seedGraph, type KnowledgeGraph } from './graph';
import { assessChallengeFit, type ChallengeFit } from './challenge-fit';
import type { EvidenceLedger } from './learner-evidence';
import type { LearnerPreferences } from './learner-preferences';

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
  /** Optional resolver for custom technique labels when computing concept overlap and reasons. */
  labelFor?: (id: string) => string;
  /** Canonical concept graph. Defaults to the reviewed introductory-algebra seed graph. */
  graph?: KnowledgeGraph;
  /** Optional independent/assisted capability history used for soft demand matching. */
  learnerEvidence?: EvidenceLedger;
  /** Soft teaching preferences; never a gate or evidence source. */
  learnerPreferences?: LearnerPreferences;
}

export interface PortfolioResult {
  queue: Array<QueueItem & { reason: QueueSelectionReason }>;
  mix: SessionMixSummary;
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

function effortPenalty(fit: ChallengeFit, slotMinutes: number): number {
  if (fit.effortMinutes === null) return 0;
  return Math.min(15, Math.max(0, fit.effortMinutes - slotMinutes) * 0.25);
}

function fitScoreForPreferences(fit: ChallengeFit, preferences?: LearnerPreferences): number | null {
  if (!preferences || !fit.signals.length) return fit.score;
  let weightedDistance = 0;
  let totalWeight = 0;
  for (const signal of fit.signals) {
    let preferenceWeight = 1;
    if (preferences.challengeEmphasis === 'strategic') {
      if (signal.axis === 'strategicDemand') preferenceWeight = 2;
      else if (signal.axis === 'technicalDemand' || signal.axis === 'proofComplexity') preferenceWeight = 0.5;
    } else if (preferences.challengeEmphasis === 'technical') {
      if (signal.axis === 'technicalDemand' || signal.axis === 'proofComplexity') preferenceWeight = 2;
      else if (signal.axis === 'strategicDemand') preferenceWeight = 0.5;
    }
    const weight = signal.confidence * preferenceWeight;
    weightedDistance += signal.distance * weight;
    totalWeight += weight;
  }
  return totalWeight > 0 ? Math.max(0, Math.min(1, 1 - weightedDistance / totalWeight)) : fit.score;
}

function fitAdjustment(fit: ChallengeFit, weight: number, preferences?: LearnerPreferences): number {
  const score = fitScoreForPreferences(fit, preferences);
  return score === null ? 0 : (score - 0.5) * weight;
}

function normalizePreferenceLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\\s+/g, ' ');
}

function topicPreferenceAdjustment(problem: Problem, preferences?: LearnerPreferences): number {
  if (!preferences) return 0;
  const topics = new Set(problemTopics(problem).map(normalizePreferenceLabel));
  const interested = preferences.topicInterests.some((topic) => topics.has(normalizePreferenceLabel(topic)));
  const avoided = preferences.topicAvoidances.some((topic) => topics.has(normalizePreferenceLabel(topic)));
  return (interested ? 4 : 0) - (avoided ? 4 : 0);
}

function varietyScale(preferences?: LearnerPreferences): number {
  if (preferences?.problemVariety === 'focused') return 0.65;
  if (preferences?.problemVariety === 'broad_mix') return 1.15;
  return 1;
}

function seenSiblingBase(preferences?: LearnerPreferences): number {
  if (preferences?.repetition === 'targeted_only') return 35;
  if (preferences?.repetition === 'frequent') return 60;
  return 50;
}

function challengeReasons(fit: ChallengeFit, graph: KnowledgeGraph): string[] {
  const reasons = fit.signals
    .slice()
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2)
    .map((signal) => {
      const label = graph.nodes.get(signal.nodeId)?.label ?? signal.nodeId;
      return `Demand fit: ${signal.axis} ${Math.round(signal.demand * 100)}/100 vs ${signal.status} target ${Math.round(signal.target * 100)}/100 for ${label} (profile confidence ${signal.confidence.toFixed(2)}).`;
    });
  if (fit.effortMinutes !== null) {
    reasons.push(`Reviewed effort estimate: ${fit.effortMinutes} min (confidence ${fit.effortConfidence?.toFixed(2)}).`);
  }
  return reasons;
}

function overlapCount(a: Set<string>, b: Set<string>): number {
  let count = 0;
  for (const item of a) {
    if (b.has(item)) count++;
  }
  return count;
}

/**
 * Build today's varied portfolio queue across all eligible topics, skills, and exercise formats.
 * Respects prerequisite readiness, avoids near-duplicate repetition, and records why each item was chosen.
 */
export function buildPortfolioQueue(input: QueueInput): PortfolioResult {
  const { problems, states, skills, now } = input;
  const rng = input.rng ?? Math.random;
  const maxNew = input.maxNew ?? 3;
  const slots = slotsFor(input.budgetMinutes, input.minutesPerProblem);
  const today = input.attemptedToday ?? new Set<string>();
  const labelFor = input.labelFor ?? techniqueLabelFor;
  const graph = input.graph ?? seedGraph();
  const slotMinutes = input.minutesPerProblem ?? 20;
  const preferences = input.learnerPreferences;
  const variety = varietyScale(preferences);
  const fitOf = (problem: Problem) => assessChallengeFit(problem, input.learnerEvidence, graph, labelFor);
  const level = (t: string): number => skills.get(t)?.level ?? 1;
  const attempts = (p: Problem): number => states.get(p.id)?.attempts ?? 0;
  const byId = new Map(problems.map((p) => [p.id, p]));

  const corpusIndex = buildCorpusConceptIndex(problems, labelFor, graph);
  const mastery = buildLearnerConceptMastery(problems, states, skills, labelFor, graph);
  const conceptCache = new Map<string, Set<string>>();
  const conceptsOf = (p: Problem): Set<string> => {
    let cached = conceptCache.get(p.id);
    if (!cached) {
      cached = problemConceptKeys(p, labelFor, graph);
      conceptCache.set(p.id, cached);
    }
    return cached;
  };
  const readyCache = new Map<string, boolean>();
  const isReady = (p: Problem): boolean => {
    let cached = readyCache.get(p.id);
    if (cached === undefined) {
      cached = prerequisiteStatus(p, corpusIndex, mastery, graph, labelFor).unmet.length === 0;
      readyCache.set(p.id, cached);
    }
    return cached;
  };

  const queue: Array<QueueItem & { reason: QueueSelectionReason }> = [];
  const used = new Set<string>(today);
  const usedProblems: Problem[] = problems.filter((p) => today.has(p.id));
  const coveredTopicCounts = new Map<string, number>();
  const coveredFormats = new Set<ExerciseFormat>();
  let lastBook: string | null = null;
  let newCount = 0;

  const full = (): boolean => queue.length >= slots;
  const hasNearDuplicateInSession = (candidate: Problem): boolean =>
    usedProblems.some((existing) => isNearDuplicate(candidate, existing));

  const recordCoverage = (p: Problem, fmt: ExerciseFormat): string[] => {
    const topics = problemTopics(p);
    for (const t of topics) coveredTopicCounts.set(t, (coveredTopicCounts.get(t) ?? 0) + 1);
    coveredFormats.add(fmt);
    lastBook = p.book;
    return topics;
  };

  // Count gated unattempted problems and how many gated items each concept would help unlock.
  const gatedPrereqDemand = new Map<string, number>();
  let gatedCount = 0;
  for (const p of problems) {
    if (attempts(p) === 0 && !used.has(p.id) && !isReady(p)) {
      gatedCount++;
      for (const req of prerequisiteStatus(p, corpusIndex, mastery, graph, labelFor).unmet) {
        gatedPrereqDemand.set(req, (gatedPrereqDemand.get(req) ?? 0) + 1);
      }
    }
  }

  // 1. Misses waiting to be re-shown as worked examples, once due.
  const workedDue = [...states.values()]
    .filter((s) => s.mode === 'worked_example' && isDue(s, now) && byId.has(s.problemId) && !used.has(s.problemId))
    .sort((a, b) => new Date(a.card!.due).getTime() - new Date(b.card!.due).getTime());
  for (const s of workedDue) {
    if (full()) break;
    const p = byId.get(s.problemId)!;
    if (hasNearDuplicateInSession(p)) continue;
    const fmt = inferExerciseFormat(p);
    const topics = recordCoverage(p, fmt);
    queue.push({
      problemId: p.id,
      kind: 'review',
      mode: 'worked_example',
      reason: {
        summary: 'Missed earlier; walk through this worked example step by step.',
        reasons: ['Due worked example from an earlier miss', `Format: ${formatLabel(fmt)}`],
        topics,
        format: fmt,
        prerequisitesMet: true,
      },
    });
    used.add(p.id);
    usedProblems.push(p);
  }

  // 2. Due spaced reviews. Prefer a distinct, non-near-duplicate problem sharing skills/topics, ideally in a different format.
  const dueReviews = [...states.values()]
    .filter((s) => s.mode === 'cold' && isDue(s, now) && byId.has(s.problemId) && !used.has(s.problemId))
    .sort((a, b) => new Date(a.card!.due).getTime() - new Date(b.card!.due).getTime());
  for (const s of dueReviews) {
    if (full()) break;
    const p = byId.get(s.problemId)!;
    const pConcepts = conceptsOf(p);
    const pTopics = new Set(problemTopics(p));
    const pFmt = inferExerciseFormat(p);

    const siblings = problems
      .filter((q) => {
        if (q.id === p.id || used.has(q.id) || hasNearDuplicateInSession(q) || isNearDuplicate(q, p)) return false;
        if (isDue(states.get(q.id), now) || !isReady(q)) return false;
        const qTopics = new Set(problemTopics(q));
        const shared = overlapCount(pConcepts, conceptsOf(q)) + overlapCount(pTopics, qTopics);
        if (shared === 0) return false;
        if (attempts(q) > 0) return true;
        return Math.abs(q.difficulty - level(primary(p))) <= 1 && newCount < maxNew;
      })
      .map((q) => {
        const qFmt = inferExerciseFormat(q);
        const qSeen = attempts(q) > 0;
        const shared = overlapCount(pConcepts, conceptsOf(q)) + overlapCount(pTopics, new Set(problemTopics(q)));
        const fit = fitOf(q);
        let score = qSeen ? seenSiblingBase(preferences) : 20;
        score += fitAdjustment(fit, 12, preferences) - effortPenalty(fit, slotMinutes);
        score += topicPreferenceAdjustment(q, preferences);
        if (qFmt !== pFmt) score += 25 * variety;
        if (!coveredFormats.has(qFmt)) score += 10 * variety;
        if (q.book !== p.book) score += 10;
        score += Math.min(20, shared * 6);
        return { q, qFmt, qSeen, score, fit, lastAttempt: states.get(q.id)?.lastAttemptAt ?? '' };
      })
      .sort((a, b) => b.score - a.score || a.lastAttempt.localeCompare(b.lastAttempt));

    const picked = siblings[0];
    if (picked) {
      if (!picked.qSeen) newCount++;
      const topics = recordCoverage(picked.q, picked.qFmt);
      const primaryLabel = labelFor(primary(p));
      const variedNote = picked.qFmt !== pFmt ? ` using ${formatLabel(picked.qFmt)}` : '';
      const fitNotes = challengeReasons(picked.fit, graph);
      const reasonText =
        s.lastOutcome && s.lastOutcome !== 'hit'
          ? `Revisits weak skill (${primaryLabel}) with a distinct problem${variedNote}.`
          : `Spaced review of ${primaryLabel} via a distinct problem${variedNote} instead of repeating the same proof.`;
      queue.push({
        problemId: picked.q.id,
        reviewOf: p.id,
        kind: 'review',
        mode: 'cold',
        reason: {
          summary: reasonText,
          reasons: [
            `Spaced review for ${p.book} ${p.number}`,
            picked.qFmt !== pFmt ? `Varied format: ${formatLabel(picked.qFmt)}` : `Format: ${formatLabel(picked.qFmt)}`,
            'Distinct exercise avoids template memorization',
            ...fitNotes,
          ],
          topics,
          format: picked.qFmt,
          prerequisitesMet: true,
        },
      });
      used.add(picked.q.id);
      used.add(p.id);
      usedProblems.push(picked.q, p);
    } else if (!hasNearDuplicateInSession(p)) {
      const topics = recordCoverage(p, pFmt);
      queue.push({
        problemId: p.id,
        kind: 'review',
        mode: 'cold',
        reason: {
          summary: `Due spaced review for ${labelFor(primary(p))}.`,
          reasons: ['Due FSRS review', `Format: ${formatLabel(pFmt)}`],
          topics,
          format: pFmt,
          prerequisitesMet: true,
        },
      });
      used.add(p.id);
      usedProblems.push(p);
    }
  }

  // 3 & 4. Eligible unattempted problems (prerequisites met). Break exact ties with Fisher-Yates shuffle.
  const fresh = problems.filter((p) => attempts(p) === 0 && !used.has(p.id) && isReady(p));
  const tieOrder = shuffled(fresh, rng);
  const tieRank = new Map(tieOrder.map((p, index) => [p.id, index]));

  // Reserve up to one stretch problem (+1 level above current technique level) when room allows.
  let stretch: Problem | undefined;
  let stretchFit: ChallengeFit | null = null;
  if (slots - queue.length >= 2 && newCount < maxNew) {
    const stretchCandidates = fresh
      .filter((p) => !hasNearDuplicateInSession(p))
      .map((p) => {
        const fit = fitOf(p);
        const vectorExcess = fit.signals.length
          ? fit.signals.reduce((sum, signal) => sum + Math.max(0, signal.demand - signal.target), 0) / fit.signals.length
          : null;
        const isStretch = vectorExcess !== null
          ? vectorExcess >= 0.15
          : p.difficulty > level(primary(p));
        if (!isStretch) return null;
        const target = level(primary(p)) + 1;
        const fmt = inferExerciseFormat(p);
        const topics = problemTopics(p);
        let score = vectorExcess !== null
          ? 35 + vectorExcess * 60
          : p.difficulty === target ? 40 : 20 - Math.abs(p.difficulty - target) * 5;
        score += vectorExcess === null ? level(primary(p)) * 4 : 0;
        score += fitAdjustment(fit, 6, preferences) + topicPreferenceAdjustment(p, preferences);
        score -= effortPenalty(fit, slotMinutes);
        if (topics.some((t) => !coveredTopicCounts.has(t))) score += 10 * variety;
        if (!coveredFormats.has(fmt)) score += 8 * variety;
        return { p, score, fit };
      })
      .filter((item): item is { p: Problem; score: number; fit: ChallengeFit } => item !== null)
      .sort((a, b) => b.score - a.score || (tieRank.get(a.p.id)! - tieRank.get(b.p.id)!));
    stretch = stretchCandidates[0]?.p;
    stretchFit = stretchCandidates[0]?.fit ?? null;
  }

  const coreSlots = slots - queue.length - (stretch ? 1 : 0);
  const remainingCore = fresh.filter((p) => p.id !== stretch?.id);

  for (let slot = 0; slot < coreSlots && newCount < maxNew; slot++) {
    const scored: Array<{
      p: Problem;
      fmt: ExerciseFormat;
      score: number;
      weakHits: number;
      unlocks: number;
      fit: ChallengeFit;
      addsTopic: boolean;
      addsFormat: boolean;
    }> = [];

    for (const p of remainingCore) {
      if (used.has(p.id) || hasNearDuplicateInSession(p)) continue;
      const fmt = inferExerciseFormat(p);
      const topics = problemTopics(p);
      const concepts = conceptsOf(p);
      const targetLevel = level(primary(p));
      const diffGap = Math.abs(p.difficulty - targetLevel);
      const fit = fitOf(p);

      let weakHits = 0;
      let unlocks = 0;
      for (const c of concepts) {
        weakHits += mastery.get(c)?.weakScore ?? 0;
        unlocks += gatedPrereqDemand.get(c) ?? 0;
      }

      const addsTopic = topics.some((t) => !coveredTopicCounts.has(t));
      const minTopicRep = topics.length
        ? Math.min(...topics.map((t) => coveredTopicCounts.get(t) ?? 0))
        : 0;
      const addsFormat = !coveredFormats.has(fmt);

      let score = 0;
      score += (addsTopic ? 30 : -10 * minTopicRep) * variety;
      score += (addsFormat ? 22 : 0) * variety;
      const scalarWeight = fit.signals.length > 0 ? 0 : 12;
      score += diffGap <= 1 ? (scalarWeight - diffGap * (scalarWeight * 0.4)) : -scalarWeight * diffGap;
      score += fitAdjustment(fit, 20, preferences) - effortPenalty(fit, slotMinutes);
      score += topicPreferenceAdjustment(p, preferences);
      score += Math.min(18, weakHits * 4);
      score += Math.min(18, unlocks * 6);
      if (lastBook && p.book !== lastBook) score += 4;

      scored.push({ p, fmt, score, weakHits, unlocks, fit, addsTopic, addsFormat });
    }

    if (scored.length === 0) break;
    scored.sort((a, b) => b.score - a.score || (tieRank.get(a.p.id)! - tieRank.get(b.p.id)!));
    const best = scored[0];
    const topics = recordCoverage(best.p, best.fmt);
    const primaryLabel = labelFor(primary(best.p));
    const prerequisiteInfo = prerequisiteStatus(best.p, corpusIndex, mastery, graph, labelFor);

    const reasons: string[] = [];
    if (best.weakHits > 0) reasons.push(`Reinforces weaker skill area (${primaryLabel})`);
    if (best.unlocks > 0) reasons.push(`Prerequisite for ${best.unlocks} queued problem${best.unlocks === 1 ? '' : 's'}`);
    if (best.addsTopic) reasons.push(`Broadens topic mix: ${primaryLabel}`);
    if (best.addsFormat) reasons.push(`Adds exercise format: ${formatLabel(best.fmt)}`);
    reasons.push(...challengeReasons(best.fit, graph));
    if (reasons.length === 0) reasons.push(`Matches current level (${level(primary(best.p))}/5) in ${primaryLabel}`);
    reasons.push('All resolvable hard prerequisites are met');
    if (prerequisiteInfo.unresolved.length > 0) {
      reasons.push(`Unresolved canonical prerequisite IDs (not used as gates): ${prerequisiteInfo.unresolved.slice(0, 3).join(', ')}`);
    }
    if (prerequisiteInfo.unavailable.length > 0) {
      const labels = prerequisiteInfo.unavailable.map((id) => graph.nodes.get(id)?.label ?? id);
      reasons.push(`Prerequisites not covered by another corpus exercise (not blocking): ${labels.slice(0, 3).join(', ')}`);
    }
    if (prerequisiteInfo.soft.length > 0) {
      const labels = prerequisiteInfo.soft.map((id) => graph.nodes.get(id)?.label ?? id);
      reasons.push(`Helpful soft prerequisites not yet demonstrated (not blocking): ${labels.slice(0, 3).join(', ')}`);
    }
    if (prerequisiteInfo.unclassified.length > 0) {
      reasons.push(`Unclassified legacy prerequisite labels (not used as gates): ${prerequisiteInfo.unclassified.slice(0, 3).join(', ')}`);
    }

    const summary = best.weakHits > 0
      ? `Targets weaker skill (${primaryLabel}) via ${formatLabel(best.fmt)}.`
      : best.unlocks > 0
        ? `Builds ${primaryLabel} (needed to unlock ${best.unlocks} gated problem${best.unlocks === 1 ? '' : 's'}).`
        : best.addsTopic || best.addsFormat
          ? `Balances today's mix with ${primaryLabel} (${formatLabel(best.fmt)}).`
          : `Next ready exercise in ${primaryLabel} (${formatLabel(best.fmt)}).`;

    queue.push({
      problemId: best.p.id,
      kind: 'core',
      mode: 'cold',
      reason: {
        summary,
        reasons,
        topics,
        format: best.fmt,
        prerequisitesMet: true,
      },
    });
    used.add(best.p.id);
    usedProblems.push(best.p);
    newCount++;
  }

  if (stretch && newCount < maxNew && !used.has(stretch.id) && !hasNearDuplicateInSession(stretch)) {
    const fmt = inferExerciseFormat(stretch);
    const topics = recordCoverage(stretch, fmt);
    const primaryLabel = labelFor(primary(stretch));
    const vectorStretch = !!stretchFit?.signals.length;
    const leadingAxis = stretchFit?.signals
      .slice()
      .sort((a, b) => (b.demand - b.target) - (a.demand - a.target))[0];
    queue.push({
      problemId: stretch.id,
      kind: 'stretch',
      mode: 'cold',
      reason: {
        summary: vectorStretch && leadingAxis
          ? `Stretch challenge with elevated ${leadingAxis.axis} demand in ${primaryLabel}.`
          : `Stretch problem (+1 difficulty above level ${level(primary(stretch))}) in ${primaryLabel}.`,
        reasons: [
          vectorStretch ? 'Multidimensional demand exceeds current evidence targets.' : 'Stretch challenge above current level',
          `Format: ${formatLabel(fmt)}`,
          'Prerequisites met',
          ...challengeReasons(stretchFit ?? { score: null, signals: [], effortMinutes: null, effortConfidence: null }, graph),
        ],
        topics,
        format: fmt,
        prerequisitesMet: true,
      },
    });
  }

  return {
    queue,
    mix: {
      topics: [...coveredTopicCounts.keys()],
      formats: [...coveredFormats],
      gatedCount,
    },
  };
}

/** Build today's queue: worked examples and due reviews first, then interleaved portfolio items, then one stretch. */
export function buildQueue(input: QueueInput): QueueItem[] {
  return buildPortfolioQueue(input).queue.map(({ problemId, reviewOf, kind, mode }) =>
    reviewOf !== undefined ? { problemId, reviewOf, kind, mode } : { problemId, kind, mode },
  );
}
