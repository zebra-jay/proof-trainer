import type { ArgumentType, Confidence, ProblemProfile } from '../shared/types';

export type ProfileEvidenceSource =
  | 'author_solution'
  | 'human_review'
  | 'model_estimate'
  | 'legacy_profile'
  | 'unknown';

export interface ProfileEstimate<T> {
  /** Null means genuinely unknown; do not fill gaps with a global difficulty score. */
  value: T | null;
  /** Confidence in this field only, not confidence in the whole problem profile. */
  confidence: number | null;
  source: ProfileEvidenceSource;
  rationale: string;
  sourceRef?: string | null;
}

export interface ConceptRequirement {
  /** Canonical knowledge-graph node ID. Free-text labels are not accepted here. */
  nodeId: string;
  /** Evidence confidence for this individual prerequisite edge. */
  confidence: number;
  rationale: string;
}

export interface ProblemProfileVector {
  version: 1;
  argumentCount: ProfileEstimate<number>;
  reasoningDepth: ProfileEstimate<number>;
  concretePrerequisites: ProfileEstimate<ConceptRequirement[]>;
  softPrerequisites: ProfileEstimate<ConceptRequirement[]>;
  abstractionLevel: ProfileEstimate<number>;
  strategicDemand: ProfileEstimate<number>;
  technicalDemand: ProfileEstimate<number>;
  proofComplexity: ProfileEstimate<number>;
  estimatedEffortMinutes: ProfileEstimate<number>;
  transferPotential: ProfileEstimate<number>;
  argumentTypes: ProfileEstimate<ArgumentType[]>;
  /** Legacy free-text associations are retained as labels, never promoted to graph IDs. */
  theoremLabels: ProfileEstimate<string[]>;
  skillLabels: ProfileEstimate<string[]>;
  legacyPrerequisiteLabels: ProfileEstimate<string[]>;
}

export interface LegacyProfileProjection {
  vector: ProblemProfileVector;
  /** Old 0–100 scalar retained for display/backward compatibility only. */
  legacyDifficulty: number;
}

export interface ProfileValidationIssue {
  path: string;
  message: string;
}

const UNKNOWN = <T>(): ProfileEstimate<T> => ({
  value: null,
  confidence: null,
  source: 'unknown',
  rationale: 'Not estimated or reviewed yet.',
});

function estimate<T>(
  value: T,
  confidence: number,
  source: ProfileEvidenceSource,
  rationale: string,
): ProfileEstimate<T> {
  return { value, confidence, source, rationale };
}

const NUMERIC_BOUNDS: Record<string, { min: number; max: number; integer?: boolean }> = {
  argumentCount: { min: 0, max: 100, integer: true },
  reasoningDepth: { min: 0, max: 100, integer: true },
  abstractionLevel: { min: 0, max: 1 },
  strategicDemand: { min: 0, max: 1 },
  technicalDemand: { min: 0, max: 1 },
  proofComplexity: { min: 0, max: 1 },
  estimatedEffortMinutes: { min: 1, max: 10000, integer: true },
  transferPotential: { min: 0, max: 1 },
};

export function emptyProblemProfileVector(): ProblemProfileVector {
  return {
    version: 1,
    argumentCount: UNKNOWN(),
    reasoningDepth: UNKNOWN(),
    concretePrerequisites: UNKNOWN(),
    softPrerequisites: UNKNOWN(),
    abstractionLevel: UNKNOWN(),
    strategicDemand: UNKNOWN(),
    technicalDemand: UNKNOWN(),
    proofComplexity: UNKNOWN(),
    estimatedEffortMinutes: UNKNOWN(),
    transferPotential: UNKNOWN(),
    argumentTypes: UNKNOWN(),
    theoremLabels: UNKNOWN(),
    skillLabels: UNKNOWN(),
    legacyPrerequisiteLabels: UNKNOWN(),
  };
}

/**
 * Preserve only information actually present in the old profile.
 * In particular, solutionSteps is not silently equated with argumentCount or
 * reasoningDepth, free-text prerequisites are not promoted to hard graph edges,
 * and scalar difficulty is returned separately from the multidimensional vector.
 */
export function adaptLegacyProblemProfile(profile: ProblemProfile): LegacyProfileProjection {
  const confidence: Record<Confidence, number> = { high: 0.9, medium: 0.65, low: 0.35 };
  const score = confidence[profile.confidence];
  const rationale = profile.rationale.trim() || 'Inherited from a legacy problem profile; review before treating as authoritative.';
  const vector = emptyProblemProfileVector();

  if (profile.argumentTypes.length) {
    vector.argumentTypes = estimate([...profile.argumentTypes], score, 'legacy_profile', rationale);
  }
  if (profile.theorems.length) {
    vector.theoremLabels = estimate([...profile.theorems], score, 'legacy_profile', rationale);
  }
  if (profile.skills.length) {
    vector.skillLabels = estimate([...profile.skills], score, 'legacy_profile', rationale);
  }
  if (profile.prerequisites.length) {
    vector.legacyPrerequisiteLabels = estimate([...profile.prerequisites], score, 'legacy_profile',
      `${rationale} These labels have no hard/soft classification or canonical graph resolution yet.`);
  }
  return { vector, legacyDifficulty: profile.difficulty };
}

function validateEstimate<T>(
  path: string,
  value: ProfileEstimate<T>,
  issues: ProfileValidationIssue[],
  validateValue: (value: T, path: string, issues: ProfileValidationIssue[]) => void,
): void {
  if (!value || typeof value !== 'object') {
    issues.push({ path, message: 'Estimate must be an object.' });
    return;
  }
  if (value.value === null) {
    if (value.source !== 'unknown') issues.push({ path, message: 'Unknown values must use source="unknown".' });
    if (value.confidence !== null) issues.push({ path, message: 'Unknown values must have null confidence.' });
    if (typeof value.rationale !== 'string' || !value.rationale.trim()) issues.push({ path, message: 'Unknown values require an explanation.' });
    return;
  }
  if (value.source === 'unknown') issues.push({ path, message: 'Known values require an explicit evidence source.' });
  if (!Number.isFinite(value.confidence) || (value.confidence ?? -1) < 0 || (value.confidence ?? 2) > 1) {
    issues.push({ path, message: 'Known values require confidence in [0, 1].' });
  }
  if (typeof value.rationale !== 'string' || !value.rationale.trim()) issues.push({ path, message: 'Known values require a rationale.' });
  if (value.sourceRef !== undefined && value.sourceRef !== null && (typeof value.sourceRef !== 'string' || !value.sourceRef.trim())) {
    issues.push({ path, message: 'sourceRef must be non-empty text when supplied.' });
  }
  validateValue(value.value, path, issues);
}

export function validateProblemProfileVector(
  vector: ProblemProfileVector,
  canonicalNodeIds?: ReadonlySet<string>,
): ProfileValidationIssue[] {
  const issues: ProfileValidationIssue[] = [];
  if (!vector || typeof vector !== 'object' || vector.version !== 1) {
    return [{ path: 'version', message: 'Unsupported or missing profile-vector version.' }];
  }

  for (const [field, bounds] of Object.entries(NUMERIC_BOUNDS)) {
    const value = vector[field as keyof ProblemProfileVector] as ProfileEstimate<number>;
    validateEstimate(field, value, issues, (number, path, out) => {
      if (!Number.isFinite(number) || number < bounds.min || number > bounds.max) {
        out.push({ path, message: `Value must be between ${bounds.min} and ${bounds.max}.` });
      } else if (bounds.integer && !Number.isInteger(number)) {
        out.push({ path, message: 'Value must be an integer.' });
      }
    });
  }

  for (const field of ['concretePrerequisites', 'softPrerequisites'] as const) {
    validateEstimate(field, vector[field], issues, (requirements, path, out) => {
      if (!Array.isArray(requirements)) {
        out.push({ path, message: 'Prerequisites must be an array.' });
        return;
      }
      const seen = new Set<string>();
      requirements.forEach((item, index) => {
        const itemPath = `${path}.value[${index}]`;
        if (!item || typeof item.nodeId !== 'string' || !item.nodeId.trim()) {
          out.push({ path: itemPath, message: 'A canonical node ID is required.' });
          return;
        }
        if (seen.has(item.nodeId)) out.push({ path: itemPath, message: `Duplicate canonical node ID: ${item.nodeId}.` });
        seen.add(item.nodeId);
        if (canonicalNodeIds && !canonicalNodeIds.has(item.nodeId)) {
          out.push({ path: itemPath, message: `Unknown canonical node ID: ${item.nodeId}.` });
        }
        if (!Number.isFinite(item.confidence) || item.confidence < 0 || item.confidence > 1) {
          out.push({ path: itemPath, message: 'Requirement confidence must be in [0, 1].' });
        }
        if (typeof item.rationale !== 'string' || !item.rationale.trim()) {
          out.push({ path: itemPath, message: 'Each prerequisite requires a rationale.' });
        }
      });
    });
  }

  const validArgumentTypes = new Set<ArgumentType>([
    'direct', 'contradiction', 'contrapositive', 'induction', 'construction',
    'counterexample', 'case_analysis', 'bijection', 'computation', 'structural', 'extremal',
  ]);
  validateEstimate('argumentTypes', vector.argumentTypes, issues, (items, path, out) => {
    if (!Array.isArray(items) || items.some((item) => !validArgumentTypes.has(item))) {
      out.push({ path, message: 'Argument types must use a supported argument-type identifier.' });
    }
  });
  for (const field of ['theoremLabels', 'skillLabels', 'legacyPrerequisiteLabels'] as const) {
    validateEstimate(field, vector[field], issues, (items, path, out) => {
      if (!Array.isArray(items) || items.some((item) => typeof item !== 'string' || !item.trim())) {
        out.push({ path, message: 'Labels must be a non-empty-string array.' });
      }
    });
  }
  const concrete = vector.concretePrerequisites?.value;
  const soft = vector.softPrerequisites?.value;
  if (Array.isArray(concrete) && Array.isArray(soft)) {
    const concreteIds = new Set(concrete.flatMap((item) => item && typeof item.nodeId === 'string' ? [item.nodeId] : []));
    for (const item of soft) {
      if (item && typeof item.nodeId === 'string' && concreteIds.has(item.nodeId)) {
        issues.push({ path: 'softPrerequisites', message: `Prerequisite ${item.nodeId} cannot be both concrete and soft.` });
      }
    }
  }
  return issues;
}

export function assertValidProblemProfileVector(vector: ProblemProfileVector, canonicalNodeIds?: ReadonlySet<string>): void {
  const issues = validateProblemProfileVector(vector, canonicalNodeIds);
  if (issues.length) {
    throw new Error(issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n'));
  }
}
