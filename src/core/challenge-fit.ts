import type { CapabilityDimension, CapabilityStatus, EvidenceLedger } from './learner-evidence';
import { summarizeCapability } from './learner-evidence';
import { problemConceptKeys } from './pool';
import { seedGraph, type KnowledgeGraph } from './graph';
import type { Problem, ProblemProfileVector } from '../shared/types';

const MIN_PROFILE_CONFIDENCE = 0.7;

const TARGET_BY_STATUS: Partial<Record<CapabilityStatus, number>> = {
  exposed: 0.25,
  assisted: 0.3,
  emerging: 0.45,
  demonstrated: 0.65,
  durable: 0.85,
};

type DemandAxis =
  | 'argumentCount'
  | 'reasoningDepth'
  | 'abstractionLevel'
  | 'strategicDemand'
  | 'technicalDemand'
  | 'proofComplexity'
  | 'transferPotential';

const AXIS_DIMENSIONS: ReadonlyArray<{ axis: DemandAxis; dimension: CapabilityDimension; scale: 'unit' | 'hundred' }> = [
  { axis: 'strategicDemand', dimension: 'strategy', scale: 'unit' },
  { axis: 'reasoningDepth', dimension: 'decomposition', scale: 'hundred' },
  { axis: 'argumentCount', dimension: 'decomposition', scale: 'hundred' },
  { axis: 'technicalDemand', dimension: 'execution', scale: 'unit' },
  { axis: 'proofComplexity', dimension: 'execution', scale: 'unit' },
  { axis: 'abstractionLevel', dimension: 'abstraction', scale: 'unit' },
  { axis: 'transferPotential', dimension: 'transfer', scale: 'unit' },
];

export interface ChallengeFitSignal {
  nodeId: string;
  dimension: CapabilityDimension;
  axis: DemandAxis;
  status: CapabilityStatus;
  demand: number;
  target: number;
  distance: number;
  confidence: number;
  source: string;
}

export interface ChallengeFit {
  /** 0..1; null means no sufficiently supported vector/evidence intersection exists. */
  score: number | null;
  signals: ChallengeFitSignal[];
  /** Only a reviewed/high-confidence effort estimate is surfaced. */
  effortMinutes: number | null;
  effortConfidence: number | null;
}

function normalizeDemand(axis: DemandAxis, value: number): number {
  return axis === 'argumentCount' || axis === 'reasoningDepth'
    ? Math.max(0, Math.min(1, value / 100))
    : Math.max(0, Math.min(1, value));
}

/**
 * Compare independent learner evidence with the problem's separately sourced demand axes.
 * Unknown/low-confidence dimensions are omitted, never imputed from legacy scalar difficulty.
 */
export function assessChallengeFit(
  problem: Problem,
  ledger?: EvidenceLedger,
  graph: KnowledgeGraph = seedGraph(),
  labelFor?: (id: string) => string,
): ChallengeFit {
  const vector: ProblemProfileVector | null | undefined = problem.profileVector;
  if (!vector) return { score: null, signals: [], effortMinutes: null, effortConfidence: null };

  const effort = vector.estimatedEffortMinutes;
  const effortKnown = effort.value !== null && effort.source !== 'unknown' &&
    effort.confidence !== null && effort.confidence >= MIN_PROFILE_CONFIDENCE;
  const effortMinutes = effortKnown ? effort.value : null;
  const effortConfidence = effortKnown ? effort.confidence : null;
  if (!ledger || ledger.observations.length === 0) {
    return { score: null, signals: [], effortMinutes, effortConfidence };
  }

  const concepts = problemConceptKeys(problem, labelFor, graph);
  const signals: ChallengeFitSignal[] = [];
  let weightedDistance = 0;
  let totalWeight = 0;

  for (const nodeId of concepts) {
    for (const mapping of AXIS_DIMENSIONS) {
      const estimate = vector[mapping.axis];
      if (
        estimate.value === null ||
        estimate.source === 'unknown' ||
        estimate.confidence === null ||
        estimate.confidence < MIN_PROFILE_CONFIDENCE
      ) continue;

      const summary = summarizeCapability(ledger, nodeId, mapping.dimension);
      const target = summary.status === 'emerging' && summary.independentSuccessCount === 0
        ? 0.25
        : TARGET_BY_STATUS[summary.status];
      if (target === undefined) continue;

      const demand = normalizeDemand(mapping.axis, estimate.value);
      const distance = Math.abs(demand - target);
      const learnerConfidence = summary.meanConfidence ?? 0.5;
      const weight = estimate.confidence * Math.max(0.25, learnerConfidence);
      signals.push({
        nodeId,
        dimension: mapping.dimension,
        axis: mapping.axis,
        status: summary.status,
        demand,
        target,
        distance,
        confidence: estimate.confidence,
        source: estimate.source,
      });
      weightedDistance += distance * weight;
      totalWeight += weight;
    }
  }

  return {
    score: totalWeight > 0 ? Math.max(0, Math.min(1, 1 - weightedDistance / totalWeight)) : null,
    signals,
    effortMinutes,
    effortConfidence,
  };
}
