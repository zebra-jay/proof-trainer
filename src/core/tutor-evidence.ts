import type { ProofBottleneck, Verdict } from '../shared/types';
import {
  recordEvidence,
  type AssistanceLevel,
  type CapabilityDimension,
  type EvidenceLedger,
  type EvidenceOutcome,
  type LearnerEvidence,
} from './learner-evidence';
import { verdictHolds } from './grading';

export type TutorAssistance = 'none' | 'hint' | 'worked_example' | 'solution';

/** Map the tutor's narrow diagnosis to the corresponding PT-14 evidence dimension. */
export function capabilityDimensionForBottleneck(bottleneck: ProofBottleneck): CapabilityDimension {
  switch (bottleneck) {
    case 'knowledge': return 'recall';
    case 'parsing': return 'understanding';
    case 'recognition': return 'theorem_recognition';
    case 'strategy': return 'strategy';
    case 'decomposition': return 'decomposition';
    case 'execution': return 'execution';
    case 'communication': return 'formal_communication';
  }
}

export interface TutorVerdictEvidenceInput {
  /** Existing immutable ledger; the returned ledger is a new value. */
  ledger: EvidenceLedger;
  verdict: Verdict;
  /** Canonical graph node IDs selected explicitly by the caller. */
  nodeIds: string[];
  /** The capability dimension this particular assessment actually tested. */
  dimension: CapabilityDimension;
  /** Stable exercise/variant identity, not a display label. */
  taskId: string;
  /** Stable attempt/source identity, unique for this assessment. */
  attemptId: string;
  /** Actual help delivered, not the maximum hint level the UI had unlocked. */
  assistance: TutorAssistance;
  occurredAt: string;
  note?: string;
}

export interface TutorVerdictEvidenceResult {
  ledger: EvidenceLedger;
  observations: LearnerEvidence[];
  outcome: EvidenceOutcome;
  quality: number;
  confidence: number;
}

/** Map judge confidence conservatively to the evidence ledger's [0, 1] scale. */
export function evidenceConfidence(confidence: Verdict['confidence']): number {
  if (confidence === 'high') return 0.9;
  if (confidence === 'medium') return 0.65;
  return 0.35;
}

/**
 * Transparent weighted proof-quality score.
 * Load-bearing steps count twice. Valid steps earn full credit; an unjustified
 * routine step earns half credit; a load-bearing gap or wrong step earns none.
 */
export function scoreVerdictQuality(verdict: Verdict): number {
  if (verdict.steps.length === 0) throw new Error('A tutor verdict must contain at least one proof step.');
  let possible = 0;
  let earned = 0;
  for (const step of verdict.steps) {
    const weight = step.loadBearing ? 2 : 1;
    possible += weight;
    if (step.status === 'valid') earned += weight;
    else if (step.status === 'unjustified' && !step.loadBearing) earned += weight * 0.5;
  }
  return possible === 0 ? 0 : earned / possible;
}

function outcomeFor(verdict: Verdict, quality: number): EvidenceOutcome {
  if (verdictHolds(verdict)) return 'success';
  return quality >= 0.4 && verdict.steps.some((step) => step.status === 'valid')
    ? 'partial'
    : 'failure';
}

function evidenceKind(assistance: TutorAssistance): LearnerEvidence['kind'] {
  return assistance === 'none' ? 'independent' : 'assisted';
}

function ledgerAssistance(assistance: TutorAssistance): AssistanceLevel {
  return assistance;
}

/**
 * Convert one tutor judgment into evidence for one explicitly selected capability.
 *
 * This adapter deliberately does not infer node IDs or dimensions from broad
 * problem metadata. Callers must resolve canonical IDs and decide what the
 * assessment actually measured. Assisted success remains assisted; low judge
 * confidence remains low evidence confidence and cannot satisfy PT-14's
 * independent-success threshold.
 */
export function recordTutorVerdictEvidence(
  input: TutorVerdictEvidenceInput,
): TutorVerdictEvidenceResult {
  if (!input.nodeIds.length) throw new Error('At least one canonical node ID is required.');
  if (!input.taskId.trim()) throw new Error('A stable taskId is required.');
  if (!input.attemptId.trim()) throw new Error('A stable attemptId is required.');
  const nodeIds = [...new Set(input.nodeIds.map((id) => id.trim()).filter(Boolean))];
  if (!nodeIds.length) throw new Error('At least one non-empty canonical node ID is required.');

  const quality = scoreVerdictQuality(input.verdict);
  const outcome = outcomeFor(input.verdict, quality);
  const confidence = evidenceConfidence(input.verdict.confidence);
  const kind = evidenceKind(input.assistance);
  const assistance = ledgerAssistance(input.assistance);
  const observations: LearnerEvidence[] = nodeIds.map((nodeId) => ({
    id: `${input.attemptId}:${nodeId}:${input.dimension}`,
    nodeId,
    dimension: input.dimension,
    taskId: input.taskId,
    kind,
    outcome,
    assistance,
    confidence,
    quality,
    occurredAt: input.occurredAt,
    provenance: {
      source: 'problem_attempt',
      sourceId: input.attemptId,
      ...(input.note ? { note: input.note } : {}),
    },
  }));

  const ledger = observations.reduce(recordEvidence, input.ledger);
  return { ledger, observations, outcome, quality, confidence };
}
