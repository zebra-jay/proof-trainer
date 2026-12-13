export type Outcome = 'hit' | 'partial' | 'miss';
export type ErrorType = 'wrong_technique' | 'execution_gap' | 'forgotten_fact' | 'slip';
export type HintLevel = 0 | 1 | 2 | 3 | 4;
export type Trust = 'book' | 'generated_agree' | 'none';
export type StepStatus = 'valid' | 'unjustified' | 'wrong';
export type Confidence = 'high' | 'medium' | 'low';

/** Narrowest observed failure point in a learner's mathematical reasoning. */
export type ProofBottleneck = 'knowledge' | 'parsing' | 'recognition' | 'strategy' | 'decomposition' | 'execution' | 'communication';
export type ItemMode = 'cold' | 'worked_example';
export type Phase = 'plan' | 'working' | 'judged' | 'done';

export type ArgumentType =
  | 'direct' | 'contradiction' | 'contrapositive' | 'induction'
  | 'construction' | 'counterexample' | 'case_analysis'
  | 'bijection' | 'computation' | 'structural' | 'extremal';

export type ExerciseFormat =
  | 'fluency_drill'
  | 'recall_discrimination'
  | 'example_counterexample'
  | 'method_selection'
  | 'proof_fragment'
  | 'proof_diagnosis'
  | 'full_proof'
  | 'transfer';

export interface ProblemSource {
  book: string;
  section?: string | null;
  number: string;
}

export interface ProblemProfile {
  /** Cross-book estimated difficulty, 0 (routine) to 100 (exceptional). */
  difficulty: number;
  /** Number of meaningful proof or solution steps, not displayed lines. */
  solutionSteps: number | null;
  /** Approximate number of words in the reference solution. */
  solutionWords: number | null;
  argumentTypes: ArgumentType[];
  theorems: string[];
  skills: string[];
  prerequisites: string[];
  /** Confidence is lower when no reference solution was available. */
  confidence: Confidence;
  rationale: string;
}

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
  /** All source locators supporting this individual estimate. */
  evidenceRefs?: string[];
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


export type SolutionSourceType = 'author_published' | 'instructor_provided' | 'user_supplied';
export type SolutionPermissionStatus =
  | 'public_domain'
  | 'open_license'
  | 'permission_granted'
  | 'user_owned'
  | 'unknown'
  | 'restricted';

/** Provenance for the original, human-authored reference solution. */
export interface AuthorSolutionProvenance {
  sourceType: SolutionSourceType;
  author: string;
  workTitle: string;
  editionOrVersion: string;
  exerciseNumber: string;
  page?: string | null;
  section?: string | null;
  sourceLocation?: string | null;
  permissionStatus: SolutionPermissionStatus;
  licenseName?: string | null;
  permissionReference?: string | null;
}

/** Independent review is separate from the source's own solution text. */
export interface IndependentVerification {
  status: 'not_reviewed' | 'verified' | 'discrepancy' | 'rejected';
  verifier?: string | null;
  verifiedAt?: string | null;
  note?: string | null;
  verifierKind?: 'none' | 'human' | 'human_plus_tool';
  method?: 'none' | 'independent_redo' | 'source_cross_check' | 'formal_checker' | 'expert_review' | 'other';
  evidenceRefs?: string[];
}

/** AI/human-generated tutoring material is stored separately from the author's solution. */
export interface SolutionAssistanceRecord {
  id: string;
  kind: 'hint' | 'explanation' | 'alternate_solution';
  origin: 'ai' | 'human';
  content: string;
  createdAt: string;
  model?: string | null;
  basedOn?: string | null;
}

export interface Problem {
  id: string;
  book: string;
  number: string;
  statement: string;
  solution: string | null;
  /** Null for legacy/unqualified material; never infer authorship from `trust`. */
  solutionProvenance?: AuthorSolutionProvenance | null;
  independentVerification?: IndependentVerification | null;
  solutionAssistance?: SolutionAssistanceRecord[];
  trust: Trust;
  techniques: string[];
  difficulty: number;
  createdAt: string;
  profile?: ProblemProfile | null;
  /** Separate, source-aware difficulty/skill profile; unknown dimensions remain null. */
  profileVector?: ProblemProfileVector | null;
  sliceId?: string | null;
  format?: ExerciseFormat;
  topics?: string[];
  canonicalKey?: string;
  templateGroup?: string | null;
  sources?: ProblemSource[];
}

export interface NewProblem {
  book: string;
  number: string;
  statement: string;
  solution: string | null;
  solutionProvenance?: AuthorSolutionProvenance | null;
  independentVerification?: IndependentVerification | null;
  solutionAssistance?: SolutionAssistanceRecord[];
  techniques: string[];
  difficulty: number;
  profile?: ProblemProfile | null;
  format?: ExerciseFormat;
  topics?: string[];
  templateGroup?: string | null;
}

export interface StepCheck {
  n: number;
  text: string;
  status: StepStatus;
  loadBearing: boolean;
  note: string;
}

export interface Verdict {
  steps: StepCheck[];
  /** Structured diagnostic from the judge; null when no narrow bottleneck is supported. */
  bottleneck?: ProofBottleneck | null;
  holds: boolean;
  firstBreakStep: number | null;
  errorType: ErrorType | null;
  confidence: Confidence;
  summary: string;
}

export interface SkillState {
  technique: string;
  level: number;
  recent: Outcome[];
}

export interface ChatMessage {
  role: 'user' | 'tutor' | 'system';
  content: string;
  ts: string;
}

export interface QueueSelectionReason {
  summary: string;
  reasons: string[];
  topics: string[];
  format: ExerciseFormat;
  prerequisitesMet: boolean;
}

export interface SessionMixSummary {
  topics: string[];
  formats: ExerciseFormat[];
  gatedCount: number;
}

export interface QueueAssessment {
  kind: 'retention' | 'transfer_near' | 'transfer_far';
  nodeId: string;
  dimension: import('../core/learner-evidence').CapabilityDimension;
  scope?: 'near' | 'far';
}

export interface QueueItem {
  problemId: string;
  reviewOf?: string;
  kind: 'review' | 'core' | 'stretch' | 'new';
  mode: ItemMode;
  reason?: QueueSelectionReason;
  /** True when this item is served from the candidate fallback, never the qualified core. */
  candidate?: boolean;
  /** Assessment intent survives session persistence and determines the evidence kind at finish. */
  assessment?: QueueAssessment;
}
