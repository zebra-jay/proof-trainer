import type { ExerciseFormat, Problem } from '../shared/types';
import type { CapabilityDimension } from '../core/learner-evidence';
import { resolveAll, seedGraph } from '../core/graph';
import { capabilityDimensionForBottleneck, recordTutorVerdictEvidence } from '../core/tutor-evidence';
import type { AttemptRow, Store } from './db';

const FORMAT_DIMENSION: Record<ExerciseFormat, CapabilityDimension> = {
  fluency_drill: 'execution',
  recall_discrimination: 'recall',
  example_counterexample: 'understanding',
  method_selection: 'strategy',
  proof_fragment: 'decomposition',
  proof_diagnosis: 'execution',
  full_proof: 'execution',
  transfer: 'transfer',
};

export type AttemptEvidenceResult =
  | {
      recorded: true;
      nodeId: string;
      dimension: CapabilityDimension;
      evidenceId: string;
      outcome: string;
      quality: number;
    }
  | {
      recorded: false;
      reason: string;
    };

function primaryDimension(problem: Problem, attempt: AttemptRow): CapabilityDimension | null {
  const verdict = attempt.verdict;
  if (!verdict) return null;
  if (!verdict.holds) {
    return verdict.bottleneck ? capabilityDimensionForBottleneck(verdict.bottleneck) : null;
  }
  return problem.format ? FORMAT_DIMENSION[problem.format] : null;
}

/**
 * Convert one completed cold attempt into conservative, durable learner evidence.
 *
 * Only a single unambiguous skill-to-node mapping is accepted. Topics, prerequisite
 * labels, techniques, and free-text aliases that do not resolve exactly are never
 * promoted into evidence. A failed verdict needs a structured bottleneck; a successful
 * verdict uses the primary capability designated by the exercise format.
 */
export function recordCompletedAttemptEvidence(store: Store, attemptId: string): AttemptEvidenceResult {
  const attempt = store.getAttempt(attemptId);
  if (!attempt) return { recorded: false, reason: 'attempt_not_found' };
  if (attempt.phase !== 'done') return { recorded: false, reason: 'attempt_not_completed' };
  if (attempt.mode !== 'cold') return { recorded: false, reason: 'worked_example_not_assessed' };
  if (attempt.disputed) return { recorded: false, reason: 'verdict_disputed' };
  if (!attempt.verdict || attempt.verdict.confidence === 'low') return { recorded: false, reason: 'no_confident_tutor_verdict' };
  if (!attempt.endedAt) return { recorded: false, reason: 'missing_completion_timestamp' };

  const problem = store.getProblem(attempt.problemId);
  if (!problem) return { recorded: false, reason: 'problem_not_found' };
  const skillLabels = problem.profile?.skills ?? [];
  if (skillLabels.length === 0) return { recorded: false, reason: 'no_problem_skill_metadata' };

  const resolved = resolveAll(seedGraph(), skillLabels);
  if (resolved.unresolved.length > 0 || resolved.ids.length !== 1) {
    return { recorded: false, reason: resolved.unresolved.length > 0 ? 'unresolved_skill_labels' : 'ambiguous_skill_mapping' };
  }
  const nodeId = resolved.ids[0];
  const dimension = primaryDimension(problem, attempt);
  if (!dimension) return { recorded: false, reason: 'no_supported_assessment_dimension' };

  const ledger = store.getEvidenceLedger();
  const evidenceId = `${attempt.id}:${nodeId}:${dimension}`;
  if (ledger.observations.some((observation) => observation.id === evidenceId)) {
    return { recorded: false, reason: 'already_recorded' };
  }

  // Template-group siblings are near-duplicates and must not count as distinct tasks.
  const taskId = problem.templateGroup?.trim()
    ? `${problem.book}::${problem.templateGroup.trim()}`
    : problem.canonicalKey?.trim() || problem.id;
  const result = recordTutorVerdictEvidence({
    ledger,
    verdict: attempt.verdict,
    nodeIds: [nodeId],
    dimension,
    taskId,
    attemptId: attempt.id,
    assistance: attempt.hintLevel > 0 ? 'hint' : 'none',
    occurredAt: attempt.endedAt,
    note: `format=${problem.format ?? 'unspecified'}`,
  });

  store.appendEvidenceBatch(result.observations);
  return {
    recorded: true,
    nodeId,
    dimension,
    evidenceId,
    outcome: result.outcome,
    quality: result.quality,
  };
}
