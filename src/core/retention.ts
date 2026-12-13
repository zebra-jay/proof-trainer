/**
 * Retention, cold retrieval, and transfer assessment (PT-18).
 *
 * Pure and deterministic: no database, UI, scheduler, clock or randomness (callers pass `now`).
 * Consumes the PT-14 evidence ledger and produces
 *   1. when a capability is due a delayed COLD check (retention ladder, regression handling),
 *   2. which capabilities still need near/far TRANSFER evidence,
 *   3. which distinct task to use for each, with an inspectable reason,
 *   4. validated `LearnerEvidence` for the outcome — and an honest downgrade when the attempt
 *      did not actually meet the bar (not delayed enough, helped, repeated task/template).
 *
 * Principles (docs/PEDAGOGICAL_SPEC.md, AGENTS.md section 2.2):
 * - "Retained" means a delayed, unaided retrieval. A same-session success is not retention.
 * - "Transfer" means a task that is genuinely distinct (different task AND template group).
 * - Assisted or repeated work never silently becomes retained/transfer evidence.
 * - Missing distinct tasks are reported, never papered over by repeating the same exercise.
 */

import type { KnowledgeGraph } from './graph';
import {
  summarizeCapability,
  type AssistanceLevel,
  type CapabilityDimension,
  type EvidenceLedger,
  type LearnerEvidence,
} from './learner-evidence';

const DAY = 24 * 60 * 60 * 1000;

export interface RetentionPolicy {
  /** Intervals (days) after the reference time for the 1st, 2nd, ... retained check. */
  intervalDays: number[];
  /** Days until a retry after a failed retained check. */
  retryAfterFailureDays: number;
  /** Minimum real delay (days) for an attempt to be recorded as 'retained'. */
  minRetainedDelayDays: number;
}

export const DEFAULT_RETENTION_POLICY: RetentionPolicy = {
  intervalDays: [2, 7, 21, 60, 180],
  retryAfterFailureDays: 1,
  minRetainedDelayDays: 1,
};

export interface AssessmentTask {
  /** Stable task id (the evidence taskId). */
  id: string;
  /** Canonical graph nodes this task exercises. */
  nodeIds: string[];
  /** Template/variant family; tasks in one group are near-duplicates for transfer purposes. */
  templateGroup?: string;
  format?: string;
  /** False when known hard prerequisites are unmet or the problem is outside the qualified active pool. */
  eligible?: boolean;
}

export type TransferScope = 'near' | 'far';
export type AssessmentKind = 'retention' | 'transfer_near' | 'transfer_far';

export type RetentionStage = 'not_ready' | 'scheduled' | 'due' | 'regressed';

export interface RetentionStatus {
  nodeId: string;
  dimension: CapabilityDimension;
  stage: RetentionStage;
  /** ISO timestamp when the next cold check is/was due; null when not_ready. */
  dueAt: string | null;
  overdueDays: number;
  retainedSuccesses: number;
  reason: string;
}

export interface PlannedAssessment {
  kind: AssessmentKind;
  nodeId: string;
  dimension: CapabilityDimension;
  task: AssessmentTask | null;
  /** True when the only available task is a repeat (weaker evidence); never true for transfer. */
  weaker: boolean;
  priority: number;
  reasons: string[];
  /** Why no task could be chosen, when task is null. */
  blocked?: string;
}

const isoOf = (ms: number) => new Date(ms).toISOString();
const ms = (iso: string) => Date.parse(iso);

function successful(e: LearnerEvidence): boolean {
  return e.outcome === 'success' && (e.quality ?? 0) >= 0.7 && e.confidence >= 0.5;
}

function pairObservations(ledger: EvidenceLedger, nodeId: string, dimension: CapabilityDimension): LearnerEvidence[] {
  return ledger.observations
    .filter((o) => o.nodeId === nodeId && o.dimension === dimension)
    .slice()
    .sort((a, b) => ms(a.occurredAt) - ms(b.occurredAt) || a.id.localeCompare(b.id));
}

function scopeOf(e: LearnerEvidence): TransferScope | null {
  if (e.kind !== 'transfer') return null;
  const note = e.provenance.note ?? '';
  if (/scope=far/.test(note)) return 'far';
  return 'near';
}

/** Pairs (node, dimension) that have at least one successful independent observation. */
function retainablePairs(ledger: EvidenceLedger): Array<{ nodeId: string; dimension: CapabilityDimension }> {
  const keys = new Map<string, { nodeId: string; dimension: CapabilityDimension }>();
  for (const o of ledger.observations) {
    if (o.kind === 'independent' && successful(o)) keys.set(`${o.nodeId}\u0000${o.dimension}`, { nodeId: o.nodeId, dimension: o.dimension });
  }
  return [...keys.values()].sort((a, b) => a.nodeId.localeCompare(b.nodeId) || a.dimension.localeCompare(b.dimension));
}

/**
 * Reference time for the retention delay: the last time the learner demonstrated, practised or was
 * helped with this capability (anything except a failed retained attempt). Delay is measured from here.
 */
function referenceTime(obs: LearnerEvidence[]): number | null {
  let ref: number | null = null;
  for (const o of obs) {
    if (o.kind === 'retained' && !successful(o)) continue;
    ref = Math.max(ref ?? 0, ms(o.occurredAt));
  }
  return ref;
}

export function retentionStatus(
  ledger: EvidenceLedger,
  nodeId: string,
  dimension: CapabilityDimension,
  now: string,
  policy: RetentionPolicy = DEFAULT_RETENTION_POLICY,
): RetentionStatus {
  const nowMs = ms(now);
  if (!Number.isFinite(nowMs)) throw new Error('now must be an ISO-8601 timestamp.');
  const obs = pairObservations(ledger, nodeId, dimension);
  const hasIndependent = obs.some((o) => o.kind === 'independent' && successful(o));
  if (!hasIndependent) {
    return { nodeId, dimension, stage: 'not_ready', dueAt: null, overdueDays: 0, retainedSuccesses: 0, reason: 'No successful independent work yet, so there is nothing to retain.' };
  }
  const retained = obs.filter((o) => o.kind === 'retained');
  const last = retained.at(-1);
  // successes since the most recent failed retained attempt
  let streak = 0;
  for (let i = retained.length - 1; i >= 0; i--) {
    if (successful(retained[i])) streak += 1; else break;
  }
  if (last && !successful(last)) {
    const dueMs = ms(last.occurredAt) + policy.retryAfterFailureDays * DAY;
    const overdue = Math.max(0, (nowMs - dueMs) / DAY);
    return {
      nodeId, dimension, stage: 'regressed', dueAt: isoOf(dueMs), overdueDays: +overdue.toFixed(2), retainedSuccesses: retained.filter(successful).length,
      reason: 'The last delayed cold check failed; the capability has regressed and needs a prompt re-check (after brief repair).',
    };
  }
  const ref = referenceTime(obs)!;
  // After a regression the ladder restarts: the recovery success re-establishes the first interval.
  const hadFailure = retained.some((r) => !successful(r));
  const position = Math.max(0, streak - (hadFailure ? 1 : 0));
  const idx = Math.min(position, policy.intervalDays.length - 1);
  const dueMs = ref + policy.intervalDays[idx] * DAY;
  const due = nowMs >= dueMs;
  return {
    nodeId, dimension, stage: due ? 'due' : 'scheduled', dueAt: isoOf(dueMs), overdueDays: due ? +((nowMs - dueMs) / DAY).toFixed(2) : 0,
    retainedSuccesses: retained.filter(successful).length,
    reason: position === 0
      ? `${hadFailure ? 'Re-check after recovery' : 'First delayed cold check'}, ${policy.intervalDays[0]} day(s) after the last practice.`
      : `Retention check #${position + 1}, ${policy.intervalDays[idx]} day(s) after the last success (interval grows with each success).`,
  };
}

/** Every capability whose delayed cold check is due or regressed, most urgent first. */
export function dueRetention(ledger: EvidenceLedger, now: string, policy: RetentionPolicy = DEFAULT_RETENTION_POLICY): RetentionStatus[] {
  return retainablePairs(ledger)
    .map((p) => retentionStatus(ledger, p.nodeId, p.dimension, now, policy))
    .filter((s) => s.stage === 'due' || s.stage === 'regressed')
    .sort((a, b) => (a.stage === b.stage ? b.overdueDays - a.overdueDays || a.nodeId.localeCompare(b.nodeId) : a.stage === 'regressed' ? -1 : 1));
}

export interface TransferNeed {
  nodeId: string;
  dimension: CapabilityDimension;
  /** Which scope still lacks successful evidence. */
  scope: TransferScope;
  reason: string;
}

/**
 * Capabilities that are 'demonstrated' (two distinct independent successes) but lack successful
 * transfer. Near transfer comes first; far transfer is only requested once near transfer succeeded.
 */
export function transferNeeds(ledger: EvidenceLedger): TransferNeed[] {
  const out: TransferNeed[] = [];
  for (const p of retainablePairs(ledger)) {
    const s = summarizeCapability(ledger, p.nodeId, p.dimension);
    if (s.status !== 'demonstrated' && s.status !== 'durable') continue;
    const obs = pairObservations(ledger, p.nodeId, p.dimension).filter((o) => o.kind === 'transfer' && successful(o));
    const hasNear = obs.some((o) => scopeOf(o) === 'near');
    const hasFar = obs.some((o) => scopeOf(o) === 'far');
    if (!hasNear && !hasFar) out.push({ ...p, scope: 'near', reason: 'Demonstrated on distinct tasks but never in a distinct template or setting.' });
    else if (hasNear && !hasFar) out.push({ ...p, scope: 'far', reason: 'Near transfer succeeded; test use in a different context or combined with another area.' });
  }
  return out;
}

function usedTasks(ledger: EvidenceLedger, nodeId: string, dimension: CapabilityDimension): Set<string> {
  return new Set(pairObservations(ledger, nodeId, dimension).filter((o) => o.kind !== 'exposure').map((o) => o.taskId));
}

function taskById(tasks: AssessmentTask[]): Map<string, AssessmentTask> {
  return new Map(tasks.map((t) => [t.id, t]));
}

function usedTemplates(ledger: EvidenceLedger, nodeId: string, dimension: CapabilityDimension, tasks: AssessmentTask[]): Set<string> {
  const byId = taskById(tasks);
  const out = new Set<string>();
  for (const id of usedTasks(ledger, nodeId, dimension)) {
    const g = byId.get(id)?.templateGroup;
    if (g) out.add(g);
  }
  return out;
}

function usedFormats(ledger: EvidenceLedger, nodeId: string, dimension: CapabilityDimension, tasks: AssessmentTask[]): Set<string> {
  const byId = taskById(tasks);
  const out = new Set<string>();
  for (const id of usedTasks(ledger, nodeId, dimension)) {
    const f = byId.get(id)?.format;
    if (f) out.add(f);
  }
  return out;
}

/** Choose a cold-retrieval task: unseen beats repeated; a different template/format beats the same. */
export function selectColdTask(
  ledger: EvidenceLedger, nodeId: string, dimension: CapabilityDimension, tasks: AssessmentTask[],
): { task: AssessmentTask | null; weaker: boolean; reasons: string[] } {
  const candidates = tasks.filter((t) => t.eligible !== false && t.nodeIds.includes(nodeId)).sort((a, b) => a.id.localeCompare(b.id));
  if (!candidates.length) return { task: null, weaker: false, reasons: [`No task in the pool exercises ${nodeId}.`] };
  const used = usedTasks(ledger, nodeId, dimension);
  const templates = usedTemplates(ledger, nodeId, dimension, tasks);
  const formats = usedFormats(ledger, nodeId, dimension, tasks);
  const unseen = candidates.filter((t) => !used.has(t.id));
  if (unseen.length) {
    const rank = (t: AssessmentTask) => (t.templateGroup && !templates.has(t.templateGroup) ? 0 : 2) + (t.format && !formats.has(t.format) ? 0 : 1);
    const best = unseen.slice().sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0];
    const reasons = ['Unseen task, so success reflects retained skill rather than memory of a previous solution.'];
    if (best.templateGroup && !templates.has(best.templateGroup)) reasons.push('Different template from earlier work on this capability.');
    return { task: best, weaker: false, reasons };
  }
  return {
    task: candidates[0], weaker: true,
    reasons: ['Every task for this concept has been used; repeating one gives weaker evidence (the learner may recall the solution). Add more exercises for this concept.'],
  };
}

/** Choose a transfer task. Never repeats a used task or template group; far transfer needs another area. */
export function selectTransferTask(
  ledger: EvidenceLedger, graph: KnowledgeGraph, nodeId: string, dimension: CapabilityDimension, scope: TransferScope, tasks: AssessmentTask[],
): { task: AssessmentTask | null; reasons: string[] } {
  const used = usedTasks(ledger, nodeId, dimension);
  const byId = taskById(tasks);
  const missingHistoryTemplate = [...used].some((id) => !byId.get(id)?.templateGroup);
  if (missingHistoryTemplate) {
    return { task: null, reasons: ['Transfer is blocked because earlier tasks lack reviewed template-group metadata; distinctness cannot be verified.'] };
  }
  const templates = usedTemplates(ledger, nodeId, dimension, tasks);
  const formats = usedFormats(ledger, nodeId, dimension, tasks);
  const area = graph.nodes.get(nodeId)?.area;
  let cands = tasks
    .filter((t) => t.eligible !== false && t.nodeIds.includes(nodeId) && !!t.templateGroup &&
      !used.has(t.id) && !templates.has(t.templateGroup!))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!cands.length) return { task: null, reasons: ['No eligible distinct task with a reviewed, unused template group is available for this concept.'] };
  if (scope === 'far') {
    const far = cands.filter((t) => t.nodeIds.some((n) => n !== nodeId && graph.nodes.get(n)?.area !== undefined && graph.nodes.get(n)?.area !== area));
    if (!far.length) return { task: null, reasons: ['No distinct task combines this concept with another area, as far transfer requires.'] };
    cands = far;
  }
  const best = cands.slice().sort((a, b) => Number(!!b.format && !formats.has(b.format)) - Number(!!a.format && !formats.has(a.format)) || a.id.localeCompare(b.id))[0];
  const reasons = [scope === 'near' ? 'Distinct exercise and template covering the same concept.' : 'Distinct exercise combining this concept with another area.'];
  if (best.format && !formats.has(best.format)) reasons.push('Uses an exercise format not yet seen for this capability.');
  return { task: best, reasons };
}

/**
 * Ordered plan: regressed retention, due retention, near transfer, far transfer. At most one item
 * per (node, dimension); a task is never planned twice. Items with no available task are returned
 * with `task: null` and a `blocked` reason so corpus coverage gaps are visible.
 */
export function planAssessments(
  ledger: EvidenceLedger, graph: KnowledgeGraph, tasks: AssessmentTask[], now: string,
  options: { max?: number; policy?: RetentionPolicy } = {},
): PlannedAssessment[] {
  const policy = options.policy ?? DEFAULT_RETENTION_POLICY;
  const max = options.max ?? 5;
  const plan: PlannedAssessment[] = [];
  const claimedPairs = new Set<string>();
  const claimedTasks = new Set<string>();
  const key = (n: string, d: string) => `${n}\u0000${d}`;

  for (const s of dueRetention(ledger, now, policy)) {
    const sel = selectColdTask(ledger, s.nodeId, s.dimension, tasks.filter((t) => !claimedTasks.has(t.id)));
    plan.push({
      kind: 'retention', nodeId: s.nodeId, dimension: s.dimension, task: sel.task, weaker: sel.weaker,
      priority: s.stage === 'regressed' ? 0 : 1,
      reasons: [s.reason, ...(s.overdueDays > 0 ? [`${s.overdueDays} day(s) overdue.`] : []), ...sel.reasons],
      ...(sel.task ? {} : { blocked: sel.reasons[0] }),
    });
    claimedPairs.add(key(s.nodeId, s.dimension));
    if (sel.task) claimedTasks.add(sel.task.id);
  }
  for (const need of transferNeeds(ledger)) {
    if (claimedPairs.has(key(need.nodeId, need.dimension))) continue;
    const sel = selectTransferTask(ledger, graph, need.nodeId, need.dimension, need.scope, tasks.filter((t) => !claimedTasks.has(t.id)));
    plan.push({
      kind: need.scope === 'near' ? 'transfer_near' : 'transfer_far', nodeId: need.nodeId, dimension: need.dimension, task: sel.task, weaker: false,
      priority: need.scope === 'near' ? 2 : 3, reasons: [need.reason, ...sel.reasons],
      ...(sel.task ? {} : { blocked: sel.reasons[0] }),
    });
    claimedPairs.add(key(need.nodeId, need.dimension));
    if (sel.task) claimedTasks.add(sel.task.id);
  }
  return plan
    .sort((a, b) => a.priority - b.priority || Number(!!a.blocked) - Number(!!b.blocked) || a.nodeId.localeCompare(b.nodeId))
    .slice(0, max);
}

export interface AssessmentOutcome {
  /** Unique observation id. */
  id: string;
  nodeId: string;
  dimension: CapabilityDimension;
  task: AssessmentTask;
  /** What the attempt was meant to be. */
  intended: 'retained' | 'transfer';
  scope?: TransferScope;
  outcome: 'success' | 'partial' | 'failure';
  quality: number;
  assistance: AssistanceLevel;
  confidence?: number;
  occurredAt: string;
  sourceId: string;
}

export interface BuiltEvidence {
  evidence: LearnerEvidence;
  /** True when the attempt did not meet the bar for its intended kind and was recorded as something weaker. */
  downgraded: boolean;
  reasons: string[];
}

/**
 * Build ledger-ready evidence from an attempt. Retained/transfer kinds are only granted when the
 * attempt really was delayed, unaided and (for transfer) distinct; otherwise the evidence is
 * downgraded to 'independent' (unaided but not qualifying) or 'assisted' and the reason is explained.
 */
export function buildAssessmentEvidence(
  ledger: EvidenceLedger, tasks: AssessmentTask[], o: AssessmentOutcome, policy: RetentionPolicy = DEFAULT_RETENTION_POLICY,
): BuiltEvidence {
  const reasons: string[] = [];
  let kind: LearnerEvidence['kind'] = o.intended;
  let downgraded = false;
  const down = (to: LearnerEvidence['kind'], why: string) => { kind = to; downgraded = true; reasons.push(why); };

  if (o.assistance !== 'none') {
    down('assisted', `Help was used (${o.assistance}); this cannot count as an unaided ${o.intended} check.`);
  } else {
    const obs = pairObservations(ledger, o.nodeId, o.dimension);
    if (o.intended === 'retained') {
      const ref = referenceTime(obs);
      if (ref === null) down('independent', 'No earlier practice exists for this capability, so nothing is being retained.');
      else if (ms(o.occurredAt) - ref < policy.minRetainedDelayDays * DAY) {
        down('independent', `Only ${(((ms(o.occurredAt) - ref) / DAY)).toFixed(2)} day(s) since the last practice; a retained check needs at least ${policy.minRetainedDelayDays}.`);
      }
    } else {
      const used = usedTasks(ledger, o.nodeId, o.dimension);
      const byId = taskById(tasks);
      const templates = usedTemplates(ledger, o.nodeId, o.dimension, tasks);
      const missingHistoryTemplate = [...used].some((id) => !byId.get(id)?.templateGroup);
      if (used.has(o.task.id)) down('independent', 'This exact task was already used for this capability, so it is not transfer.');
      else if (!o.task.templateGroup) down('independent', 'Transfer requires an explicit reviewed template-group identity for the new task.');
      else if (missingHistoryTemplate) down('independent', 'Earlier tasks lack reviewed template-group metadata, so distinctness cannot be verified.');
      else if (templates.has(o.task.templateGroup)) down('independent', 'Same template group as earlier work, so it is near-duplicate practice, not transfer.');
    }
  }
  const evidence: LearnerEvidence = {
    id: o.id, nodeId: o.nodeId, dimension: o.dimension, taskId: o.task.id, kind,
    outcome: o.outcome, assistance: o.assistance, confidence: o.confidence ?? 0.7, quality: o.quality, occurredAt: o.occurredAt,
    provenance: {
      source: kind === 'retained' ? 'delayed_review' : kind === 'transfer' ? 'transfer_task' : 'problem_attempt',
      sourceId: o.sourceId,
      ...(o.intended === 'transfer' ? { note: `scope=${o.scope ?? 'near'}${downgraded ? ' (downgraded)' : ''}` } : downgraded ? { note: 'downgraded from retained' } : {}),
    },
  };
  return { evidence, downgraded, reasons };
}

export interface CapabilityAssessmentReport {
  nodeId: string;
  dimension: CapabilityDimension;
  status: ReturnType<typeof summarizeCapability>['status'];
  retention: RetentionStatus;
  transfer: 'none' | 'near' | 'far';
  transferFailures: number;
  nextStep: string;
}

/** Skill-level result of retention and transfer work, for display and for scheduling. */
export function assessmentReport(ledger: EvidenceLedger, now: string, policy: RetentionPolicy = DEFAULT_RETENTION_POLICY): CapabilityAssessmentReport[] {
  const keys = new Map<string, { nodeId: string; dimension: CapabilityDimension }>();
  for (const o of ledger.observations) keys.set(`${o.nodeId}\u0000${o.dimension}`, { nodeId: o.nodeId, dimension: o.dimension });
  return [...keys.values()]
    .sort((a, b) => a.nodeId.localeCompare(b.nodeId) || a.dimension.localeCompare(b.dimension))
    .map(({ nodeId, dimension }) => {
      const summary = summarizeCapability(ledger, nodeId, dimension);
      const retention = retentionStatus(ledger, nodeId, dimension, now, policy);
      const tr = pairObservations(ledger, nodeId, dimension).filter((o) => o.kind === 'transfer');
      const okScopes = tr.filter(successful).map(scopeOf);
      const transfer: CapabilityAssessmentReport['transfer'] = okScopes.includes('far') ? 'far' : okScopes.includes('near') ? 'near' : 'none';
      const transferFailures = tr.filter((o) => !successful(o)).length;
      let nextStep: string;
      if (retention.stage === 'regressed') nextStep = 'Repair, then re-check cold soon.';
      else if (retention.stage === 'due') nextStep = 'Delayed cold check is due.';
      else if (summary.status === 'durable') nextStep = retention.stage === 'scheduled' ? `Maintain; next check ${retention.dueAt}.` : 'Maintain.';
      else if (summary.status === 'demonstrated') nextStep = transfer === 'none' ? 'Needs near transfer.' : transfer === 'near' ? 'Needs far transfer.' : 'Needs a delayed retention check.';
      else nextStep = 'Needs more independent work on distinct tasks.';
      return { nodeId, dimension, status: summary.status, retention, transfer, transferFailures, nextStep };
    });
}
