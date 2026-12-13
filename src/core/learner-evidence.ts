/**
 * Evidence ledger for the adaptive learner model.
 *
 * This module is intentionally pure and persistence-agnostic. It records observations
 * against canonical graph node IDs and capability dimensions; it does not infer evidence
 * from ProblemState, SkillState, a score, or a single successful attempt.
 *
 * Integration contract (PT-14):
 * - callers resolve labels/aliases to canonical node IDs before recording evidence;
 * - each distinct exercise/variant receives a stable taskId;
 * - each observation receives a stable, unique id and explicit provenance;
 * - "retained" means a delayed, cold retrieval; "transfer" means a distinct task/context;
 * - assisted evidence never counts as independent evidence;
 * - mastery requires repeated independent success on distinct tasks;
 * - durable mastery additionally requires retained and transfer evidence.
 *
 * The ledger can be serialized as JSON. No database, UI, scheduler, or shared-domain
 * types are imported here so the evidence contract can be reviewed independently.
 */

export type CapabilityDimension =
  | 'recall'
  | 'understanding'
  | 'definition_use'
  | 'theorem_recognition'
  | 'strategy'
  | 'decomposition'
  | 'execution'
  | 'formal_communication'
  | 'abstraction'
  | 'transfer'
  | 'retention'
  | 'confidence_calibration';

export type EvidenceKind = 'exposure' | 'assisted' | 'independent' | 'retained' | 'transfer';
export type EvidenceOutcome = 'success' | 'partial' | 'failure' | 'observed';
export type AssistanceLevel = 'none' | 'hint' | 'worked_example' | 'solution' | 'not_recorded';
export type EvidenceSourceKind =
  | 'problem_attempt'
  | 'diagnostic'
  | 'delayed_review'
  | 'transfer_task'
  | 'tutor_observation'
  | 'external_assessment'
  | 'learner_report';

export interface EvidenceProvenance {
  source: EvidenceSourceKind;
  /** Stable source reference, e.g. problem ID, diagnostic ID, or assessment ID. */
  sourceId: string;
  /** Optional human-readable context; never used to calculate mastery. */
  note?: string;
}

export interface LearnerEvidence {
  /** Unique observation ID. Reusing an ID is an error, not an implicit overwrite. */
  id: string;
  /** Canonical KnowledgeGraph node ID, not a free-text label. */
  nodeId: string;
  dimension: CapabilityDimension;
  /** Stable identity for the exercise/variant. Distinct IDs are needed for independent repetition. */
  taskId: string;
  kind: EvidenceKind;
  outcome: EvidenceOutcome;
  assistance: AssistanceLevel;
  /** 0..1 estimate of how trustworthy this observation is. */
  confidence: number;
  /** 0..1 quality estimate; meaningful for success/partial/failure, not exposure. */
  quality: number | null;
  /** ISO-8601 timestamp with timezone. */
  occurredAt: string;
  provenance: EvidenceProvenance;
}

export type CapabilityStatus =
  | 'unseen'
  | 'exposed'
  | 'assisted'
  | 'emerging'
  | 'demonstrated'
  | 'durable';

export interface CapabilityEvidenceSummary {
  nodeId: string;
  dimension: CapabilityDimension;
  status: CapabilityStatus;
  observationCount: number;
  exposureCount: number;
  assistedCount: number;
  independentSuccessCount: number;
  retainedSuccessCount: number;
  transferSuccessCount: number;
  distinctIndependentTasks: number;
  meanConfidence: number | null;
  lastObservedAt: string | null;
  /** Reasons make conservative status decisions inspectable. */
  reasons: string[];
}

export interface EvidenceLedger {
  version: 1;
  observations: LearnerEvidence[];
}

export const EMPTY_EVIDENCE_LEDGER: EvidenceLedger = {
  version: 1,
  observations: [],
};

const VALID_DIMENSIONS = new Set<CapabilityDimension>([
  'recall', 'understanding', 'definition_use', 'theorem_recognition', 'strategy',
  'decomposition', 'execution', 'formal_communication', 'abstraction', 'transfer',
  'retention', 'confidence_calibration',
]);

const VALID_KINDS = new Set<EvidenceKind>(['exposure', 'assisted', 'independent', 'retained', 'transfer']);
const VALID_OUTCOMES = new Set<EvidenceOutcome>(['success', 'partial', 'failure', 'observed']);
const VALID_ASSISTANCE = new Set<AssistanceLevel>(['none', 'hint', 'worked_example', 'solution', 'not_recorded']);
const SUCCESS_QUALITY_THRESHOLD = 0.7;
const SUCCESS_CONFIDENCE_THRESHOLD = 0.5;
const MIN_RETAINED_DELAY_MS = 24 * 60 * 60 * 1000;

const VALID_SOURCES = new Set<EvidenceSourceKind>([
  'problem_attempt', 'diagnostic', 'delayed_review', 'transfer_task',
  'tutor_observation', 'external_assessment', 'learner_report',
]);

function assertNonEmpty(value: string, field: string): void {
  if (!value.trim()) throw new Error(`Evidence ${field} must be non-empty.`);
}

function validateEvidence(evidence: LearnerEvidence): void {
  assertNonEmpty(evidence.id, 'id');
  assertNonEmpty(evidence.nodeId, 'nodeId');
  assertNonEmpty(evidence.taskId, 'taskId');
  assertNonEmpty(evidence.provenance.sourceId, 'provenance.sourceId');
  if (!VALID_DIMENSIONS.has(evidence.dimension)) throw new Error(`Unknown capability dimension: ${evidence.dimension}`);
  if (!VALID_KINDS.has(evidence.kind)) throw new Error(`Unknown evidence kind: ${evidence.kind}`);
  if (!VALID_OUTCOMES.has(evidence.outcome)) throw new Error(`Unknown evidence outcome: ${evidence.outcome}`);
  if (!VALID_ASSISTANCE.has(evidence.assistance)) throw new Error(`Unknown assistance level: ${evidence.assistance}`);
  if (!VALID_SOURCES.has(evidence.provenance.source)) throw new Error(`Unknown evidence source: ${evidence.provenance.source}`);
  if (!Number.isFinite(evidence.confidence) || evidence.confidence < 0 || evidence.confidence > 1) {
    throw new Error('Evidence confidence must be between 0 and 1.');
  }
  if (evidence.quality !== null && (!Number.isFinite(evidence.quality) || evidence.quality < 0 || evidence.quality > 1)) {
    throw new Error('Evidence quality must be null or between 0 and 1.');
  }
  if (evidence.kind === 'exposure' && evidence.quality !== null) {
    throw new Error('Exposure evidence must not carry a performance quality score.');
  }
  if (evidence.kind === 'assisted' && evidence.assistance === 'none') {
    throw new Error('Assisted evidence must record the assistance that was provided.');
  }
  if (evidence.kind !== 'exposure' && evidence.quality === null) {
    throw new Error(`${evidence.kind} evidence requires a quality score.`);
  }
  if (evidence.kind === 'independent' && evidence.assistance !== 'none') {
    throw new Error('Independent evidence must have assistance="none".');
  }
  if ((evidence.kind === 'retained' || evidence.kind === 'transfer') && evidence.assistance !== 'none') {
    throw new Error(`${evidence.kind} evidence must be independently produced (assistance="none").`);
  }
  const time = Date.parse(evidence.occurredAt);
  if (!Number.isFinite(time) || !/[zZ]|[+-]\d\d:\d\d$/.test(evidence.occurredAt)) {
    throw new Error('Evidence occurredAt must be a valid timezone-qualified ISO-8601 timestamp.');
  }
}

function isSuccessfulEvidence(evidence: LearnerEvidence): boolean {
  return evidence.outcome === 'success' &&
    (evidence.quality ?? 0) >= SUCCESS_QUALITY_THRESHOLD &&
    evidence.confidence >= SUCCESS_CONFIDENCE_THRESHOLD;
}

/** Latest relevant practice; a failed retained check does not reset the original reference point. */
function latestRelevantPracticeTime(observations: LearnerEvidence[]): number | null {
  let latest: number | null = null;
  for (const item of observations) {
    if (item.kind === 'retained' && !isSuccessfulEvidence(item)) continue;
    const time = Date.parse(item.occurredAt);
    latest = Math.max(latest ?? time, time);
  }
  return latest;
}

/**
 * Validate the evidence kind against the history it claims to summarize.
 * This is deliberately enforced at the ledger boundary: callers cannot bypass
 * delayed-retention or demonstrated-transfer requirements by constructing records
 * directly instead of using the assessment helper.
 */
function validateAgainstHistory(ledger: EvidenceLedger, evidence: LearnerEvidence): void {
  const history = ledger.observations.filter(
    (item) => item.nodeId === evidence.nodeId && item.dimension === evidence.dimension,
  );

  if (evidence.kind === 'retained') {
    const hasIndependentSuccess = history.some(
      (item) => item.kind === 'independent' && isSuccessfulEvidence(item),
    );
    if (!hasIndependentSuccess) {
      throw new Error('Retained evidence requires prior successful independent evidence for this capability.');
    }
    const reference = latestRelevantPracticeTime(history);
    const current = Date.parse(evidence.occurredAt);
    if (reference === null || current - reference < MIN_RETAINED_DELAY_MS) {
      throw new Error('Retained evidence requires at least 24 hours since the latest relevant practice.');
    }
  }

  if (evidence.kind === 'transfer') {
    const successfulIndependent = history.filter(
      (item) => item.kind === 'independent' && isSuccessfulEvidence(item),
    );
    const distinctTasks = new Set(successfulIndependent.map((item) => item.taskId));
    if (distinctTasks.size < 2) {
      throw new Error('Transfer evidence requires demonstrated independent success on two distinct tasks first.');
    }
    if (history.some((item) => item.kind !== 'exposure' && item.taskId === evidence.taskId)) {
      throw new Error('Transfer evidence must use a task not previously attempted for this capability.');
    }
    const reference = latestRelevantPracticeTime(history);
    if (reference !== null && Date.parse(evidence.occurredAt) < reference) {
      throw new Error('Transfer evidence cannot predate the independent work it is meant to transfer from.');
    }
  }
}

/** Validate and append an immutable observation. Existing IDs are never silently replaced. */
export function recordEvidence(ledger: EvidenceLedger, evidence: LearnerEvidence): EvidenceLedger {
  if (ledger.version !== 1) throw new Error(`Unsupported evidence ledger version: ${ledger.version}`);
  validateEvidence(evidence);
  validateAgainstHistory(ledger, evidence);
  if (ledger.observations.some((item) => item.id === evidence.id)) {
    throw new Error(`Duplicate evidence id: ${evidence.id}`);
  }
  return {
    version: 1,
    observations: [...ledger.observations, {
      ...evidence,
      provenance: { ...evidence.provenance },
    }],
  };
}

/**
 * Summarize one node/dimension conservatively.
 *
 * A successful observation must have quality >= 0.7 and confidence >= 0.5.
 * Demonstrated: at least two successful independent observations on distinct tasks.
 * Durable: demonstrated plus at least one successful delayed-retention observation
 * and one successful transfer observation. Partial/failure/assisted evidence remains
 * visible but cannot satisfy these thresholds.
 */
export function summarizeCapability(
  ledger: EvidenceLedger,
  nodeId: string,
  dimension: CapabilityDimension,
): CapabilityEvidenceSummary {
  assertNonEmpty(nodeId, 'nodeId');
  if (!VALID_DIMENSIONS.has(dimension)) throw new Error(`Unknown capability dimension: ${dimension}`);
  const observations = ledger.observations
    .filter((item) => item.nodeId === nodeId && item.dimension === dimension)
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));

  const successful = (item: LearnerEvidence) =>
    item.outcome === 'success' &&
    (item.quality ?? 0) >= SUCCESS_QUALITY_THRESHOLD &&
    item.confidence >= SUCCESS_CONFIDENCE_THRESHOLD;
  const independentAttempts = observations.filter((item) => item.kind === 'independent');
  const independent = independentAttempts.filter(successful);
  const retainedAttempts = observations.filter((item) => item.kind === 'retained');
  const transferAttempts = observations.filter((item) => item.kind === 'transfer');
  const retained = retainedAttempts.filter(successful);
  const transfer = transferAttempts.filter(successful);
  const distinctTasks = new Set(independent.map((item) => item.taskId));
  const exposureCount = observations.filter((item) => item.kind === 'exposure').length;
  const assistedCount = observations.filter((item) => item.kind === 'assisted').length;
  const confidenceValues = observations.map((item) => item.confidence);
  const meanConfidence = confidenceValues.length
    ? confidenceValues.reduce((sum, value) => sum + value, 0) / confidenceValues.length
    : null;

  let status: CapabilityStatus = 'unseen';
  const reasons: string[] = [];
  if (observations.length === 0) {
    reasons.push('No evidence has been recorded for this capability.');
  } else if (distinctTasks.size >= 2) {
    status = 'demonstrated';
    reasons.push('Successful independent work is recorded on at least two distinct tasks.');
    if (retained.length > 0 && transfer.length > 0) {
      status = 'durable';
      reasons.push('A successful delayed-retention check and a successful transfer task are also recorded.');
    } else {
      if (retained.length === 0) reasons.push('Durability is unverified: no successful delayed-retention check.');
      if (transfer.length === 0) reasons.push('Durability is unverified: no successful transfer task.');
    }
  } else if (independent.length > 0) {
    status = 'emerging';
    reasons.push('Independent success is present, but not yet on two distinct tasks.');
  } else if (independentAttempts.length > 0 || retainedAttempts.length > 0 || transferAttempts.length > 0) {
    status = 'emerging';
    reasons.push('Independent, retention, or transfer attempts exist, but successful evidence across distinct tasks is not yet sufficient.');
  } else if (assistedCount > 0) {
    status = 'assisted';
    reasons.push('Only assisted performance is recorded; this is not independent mastery evidence.');
  } else if (exposureCount > 0) {
    status = 'exposed';
    reasons.push('The capability has been introduced, but no independent success is recorded.');
  } else {
    reasons.push('Observations exist, but none meet the independent-success threshold.');
  }

  if (independent.length > 0 && distinctTasks.size < 2) {
    reasons.push('A single successful task cannot establish mastery, regardless of confidence.');
  }

  return {
    nodeId,
    dimension,
    status,
    observationCount: observations.length,
    exposureCount,
    assistedCount,
    independentSuccessCount: independent.length,
    retainedSuccessCount: retained.length,
    transferSuccessCount: transfer.length,
    distinctIndependentTasks: distinctTasks.size,
    meanConfidence,
    lastObservedAt: observations.at(-1)?.occurredAt ?? null,
    reasons,
  };
}

/** Return summaries only for node/dimension pairs represented in the ledger. */
export function summarizeEvidence(ledger: EvidenceLedger): CapabilityEvidenceSummary[] {
  const keys = new Map<string, { nodeId: string; dimension: CapabilityDimension }>();
  for (const item of ledger.observations) {
    keys.set(`${item.nodeId}\u0000${item.dimension}`, { nodeId: item.nodeId, dimension: item.dimension });
  }
  return [...keys.values()]
    .sort((a, b) => a.nodeId.localeCompare(b.nodeId) || a.dimension.localeCompare(b.dimension))
    .map(({ nodeId, dimension }) => summarizeCapability(ledger, nodeId, dimension));
}
