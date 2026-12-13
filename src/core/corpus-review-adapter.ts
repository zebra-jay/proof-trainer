import type {
  ArgumentType,
  AuthorSolutionProvenance,
  ExerciseFormat,
  IndependentVerification,
  ProfileEstimate,
  ProfileEvidenceSource,
  ProblemProfileVector,
} from '../shared/types';
import { emptyProblemProfileVector, validateProblemProfileVector } from './profile-vector';
import { assessCorpusAdmission } from './admission';

export type ReviewEstimateSource = 'model_estimate' | 'human_review' | 'author_solution' | 'unknown';

export interface ReviewEstimate<T> {
  value: T | null;
  confidence: number | null;
  rationale: string;
  evidenceRefs: string[];
  source: ReviewEstimateSource;
}

export interface CorpusReviewSource {
  sourceId: string;
  kind: 'textbook' | 'problem_set' | 'solution_manual' | 'lecture_notes' | 'personal_notes' | 'other';
  author: string;
  title: string;
  editionOrVersion: string;
  publisher?: string | null;
  publicationYear?: string | null;
  sourceReference?: string | null;
  rightsStatus: 'public_domain' | 'open_license' | 'permission_granted' | 'user_owned' | 'unknown' | 'restricted';
  licenseName?: string | null;
  rightsEvidence?: string | null;
  sourceAssetId?: string | null;
  extractionMethod?: 'text_layer' | 'ocr' | 'manual_transcription' | 'mixed' | 'unknown';
}

export interface CorpusReviewContextSource {
  sourceId: string;
  kind: 'notes' | 'definition_reference' | 'theorem_reference' | 'earlier_section' | 'other';
  locator: string;
  purpose: string;
}

export interface CorpusReviewPrerequisite {
  label: string;
  rationale: string;
  confidence: number | null;
  evidenceRefs: string[];
}

export interface CorpusReviewSolutionSource {
  sourceType: 'author_published' | 'instructor_provided' | 'user_supplied';
  author: string;
  workTitle: string;
  editionOrVersion: string;
  exerciseNumber: string;
  page?: string | null;
  section?: string | null;
  sourceLocation?: string | null;
  permissionStatus: 'public_domain' | 'open_license' | 'permission_granted' | 'user_owned' | 'unknown' | 'restricted';
  licenseName?: string | null;
  permissionReference?: string | null;
}

export interface CorpusReviewIndependentVerification {
  status: 'not_reviewed' | 'verified' | 'discrepancy' | 'rejected';
  verifierKind: 'none' | 'human' | 'human_plus_tool';
  verifier: string | null;
  verifiedAt: string | null;
  method: 'none' | 'independent_redo' | 'source_cross_check' | 'formal_checker' | 'expert_review' | 'other';
  evidenceRefs: string[];
  note: string;
}

export interface CorpusReviewSolutionAssessment {
  status: 'not_assessed' | 'appears_valid' | 'possible_gap' | 'incorrect' | 'unclear';
  reviewerKind: 'model' | 'human' | 'none';
  reviewer?: string | null;
  rationale: string;
  issues: Array<{ location: string; description: string; severity: string }>;
}

export interface CorpusReviewTeaching {
  pedagogicalRole?: ReviewEstimate<string>;
  centralIdea?: string | null;
  proofMap?: string | null;
  recognitionCue?: string | null;
  commonTraps?: string[];
  reusableTools?: string[];
}

export interface CorpusReviewProblem {
  problemId: string;
  number: string;
  subpart?: string | null;
  statement: string;
  statementLocator: string;
  solution: string | null;
  solutionLocator: string | null;
  solutionSource: CorpusReviewSolutionSource | null;
  independentVerification: CorpusReviewIndependentVerification;
  extractionNotes: string[];
  profile: {
    format: ReviewEstimate<ExerciseFormat>;
    overallDifficulty: ReviewEstimate<number>;
    argumentCount: ReviewEstimate<number>;
    reasoningDepth: ReviewEstimate<number>;
    concretePrerequisites: CorpusReviewPrerequisite[];
    softPrerequisites: CorpusReviewPrerequisite[];
    abstractionLevel: ReviewEstimate<number>;
    strategicDemand: ReviewEstimate<number>;
    technicalDemand: ReviewEstimate<number>;
    proofComplexity: ReviewEstimate<number>;
    estimatedEffortMinutes: ReviewEstimate<number>;
    transferPotential: ReviewEstimate<number>;
    topicLabels: ReviewEstimate<string[]>;
    conceptLabels: ReviewEstimate<string[]>;
    skillLabels: ReviewEstimate<string[]>;
    theoremLabels: ReviewEstimate<string[]>;
    techniqueLabels: ReviewEstimate<string[]>;
    argumentTypes: ReviewEstimate<ArgumentType[]>;
  };
  solutionAssessment: CorpusReviewSolutionAssessment;
  teaching?: CorpusReviewTeaching;
  duplicateCandidates?: Array<{ problemIdOrSourceRef: string; rationale: string }>;
  reviewFlags?: string[];
}

export interface CorpusReviewDocument {
  format: 'proof-trainer-corpus-review';
  version: 1 | 2;
  source: CorpusReviewSource;
  contextSources?: CorpusReviewContextSource[];
  reviewRun: {
    model: string;
    modelVersion: string | null;
    reviewedAt: string;
    promptVersion: string;
    runNotes?: string | null;
  };
  problems: CorpusReviewProblem[];
}

export interface CorpusReviewProjection {
  problemId: string;
  source: CorpusReviewSource;
  contextSources: CorpusReviewContextSource[];
  number: string;
  subpart: string | null;
  statement: string;
  statementLocator: string;
  solution: string | null;
  solutionLocator: string | null;
  solutionProvenance: AuthorSolutionProvenance | null;
  independentVerification: IndependentVerification;
  profileVector: ProblemProfileVector;
  formatSuggestion: ProfileEstimate<ExerciseFormat>;
  overallDifficulty: ProfileEstimate<number>;
  candidateLabels: {
    topics: ProfileEstimate<string[]>;
    concepts: ProfileEstimate<string[]>;
    skills: ProfileEstimate<string[]>;
    theorems: ProfileEstimate<string[]>;
    techniques: ProfileEstimate<string[]>;
  };
  candidatePrerequisites: {
    concrete: CorpusReviewPrerequisite[];
    soft: CorpusReviewPrerequisite[];
  };
  solutionAssessment: CorpusReviewSolutionAssessment;
  teaching: CorpusReviewTeaching;
  extractionNotes: string[];
  duplicateCandidates: Array<{ problemIdOrSourceRef: string; rationale: string }>;
  reviewFlags: string[];
  reviewRun: CorpusReviewDocument['reviewRun'];
  admission: {
    status: 'qualified' | 'candidate' | 'blocked';
    reasons: string[];
  };
}

const ARGUMENT_TYPES = new Set<ArgumentType>([
  'direct', 'contradiction', 'contrapositive', 'induction', 'construction',
  'counterexample', 'case_analysis', 'bijection', 'computation', 'structural', 'extremal',
]);
const FORMATS = new Set<ExerciseFormat>([
  'fluency_drill', 'recall_discrimination', 'example_counterexample', 'method_selection',
  'proof_fragment', 'proof_diagnosis', 'full_proof', 'transfer',
]);
const SOURCES = new Set<ReviewEstimateSource>(['model_estimate', 'human_review', 'author_solution', 'unknown']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireText(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${path} must be non-empty text.`);
  return value.trim();
}

function validateEstimate<T>(
  value: unknown,
  path: string,
  validateValue: (item: unknown) => item is T,
): ReviewEstimate<T> {
  if (!isRecord(value)) throw new Error(`${path} must be an estimate object.`);
  const source = value.source;
  if (typeof source !== 'string' || !SOURCES.has(source as ReviewEstimateSource)) {
    throw new Error(`${path}.source is invalid.`);
  }
  const confidence = value.confidence;
  if (confidence !== null && (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1)) {
    throw new Error(`${path}.confidence must be null or in [0, 1].`);
  }
  if (!Array.isArray(value.evidenceRefs) || value.evidenceRefs.some((ref) => typeof ref !== 'string' || !ref.trim())) {
    throw new Error(`${path}.evidenceRefs must contain non-empty locators.`);
  }
  if (typeof value.rationale !== 'string') throw new Error(`${path}.rationale must be text.`);
  const rationale = value.rationale;
  if (value.value === null) {
    if (source !== 'unknown' || confidence !== null) {
      throw new Error(`${path}: unknown estimates must have null confidence and source=unknown.`);
    }
  } else {
    if (source === 'unknown' || confidence === null) {
      throw new Error(`${path}: populated estimates require a non-unknown source and confidence.`);
    }
    if (!validateValue(value.value)) throw new Error(`${path}.value has an invalid type or range.`);
  }
  return {
    value: value.value as T | null,
    confidence: confidence as number | null,
    rationale,
    evidenceRefs: [...value.evidenceRefs] as string[],
    source: source as ReviewEstimateSource,
  };
}

function numberEstimate(value: unknown, path: string, min: number, max: number, integer = false): ReviewEstimate<number> {
  return validateEstimate(value, path, (item): item is number =>
    typeof item === 'number' && Number.isFinite(item) && item >= min && item <= max && (!integer || Number.isInteger(item)),
  );
}

function stringListEstimate(value: unknown, path: string): ReviewEstimate<string[]> {
  return validateEstimate(value, path, (item): item is string[] =>
    Array.isArray(item) && item.every((label) => typeof label === 'string' && !!label.trim()),
  );
}

function argumentTypesEstimate(value: unknown, path: string): ReviewEstimate<ArgumentType[]> {
  return validateEstimate(value, path, (item): item is ArgumentType[] =>
    Array.isArray(item) && item.every((label) => typeof label === 'string' && ARGUMENT_TYPES.has(label as ArgumentType)),
  );
}

function formatEstimate(value: unknown, path: string): ReviewEstimate<ExerciseFormat> {
  return validateEstimate(value, path, (item): item is ExerciseFormat =>
    typeof item === 'string' && FORMATS.has(item as ExerciseFormat),
  );
}

function validatePrerequisites(value: unknown, path: string): CorpusReviewPrerequisite[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array.`);
  return value.map((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isRecord(item)) throw new Error(`${itemPath} must be an object.`);
    const confidence = item.confidence;
    if (confidence !== null && (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1)) {
      throw new Error(`${itemPath}.confidence must be null or in [0, 1].`);
    }
    if (!Array.isArray(item.evidenceRefs) || item.evidenceRefs.some((ref) => typeof ref !== 'string' || !ref.trim())) {
      throw new Error(`${itemPath}.evidenceRefs must contain non-empty locators.`);
    }
    return {
      label: requireText(item.label, `${itemPath}.label`),
      rationale: typeof item.rationale === 'string' ? item.rationale : '',
      confidence: confidence as number | null,
      evidenceRefs: [...item.evidenceRefs] as string[],
    };
  });
}

function mapEstimate<T>(estimate: ReviewEstimate<T>): ProfileEstimate<T> {
  return {
    value: estimate.value,
    confidence: estimate.confidence,
    source: estimate.source as ProfileEvidenceSource,
    rationale: estimate.rationale || (estimate.value === null ? 'Unknown; no estimate was supported.' : 'No rationale supplied.'),
    evidenceRefs: [...estimate.evidenceRefs],
    sourceRef: estimate.evidenceRefs[0] ?? null,
  };
}

function unknownEstimate<T>(rationale: string): ProfileEstimate<T> {
  return { value: null, confidence: null, source: 'unknown', rationale, evidenceRefs: [] };
}

function validateTeaching(value: unknown, path: string): CorpusReviewTeaching {
  if (!isRecord(value)) throw new Error(`${path} must be an object.`);
  const stringOrNull = (key: string, max: number): string | null | undefined => {
    const item = value[key];
    if (item === undefined) return undefined;
    if (item !== null && (typeof item !== 'string' || item.length > max)) {
      throw new Error(`${path}.${key} must be text or null (maximum ${max} characters).`);
    }
    return item as string | null;
  };
  const stringArray = (key: string, max: number): string[] | undefined => {
    const item = value[key];
    if (item === undefined) return undefined;
    if (!Array.isArray(item) || item.some((entry) => typeof entry !== 'string' || entry.length > max)) {
      throw new Error(`${path}.${key} must be a list of strings (maximum ${max} characters each).`);
    }
    return [...item] as string[];
  };
  const pedagogicalRole = value.pedagogicalRole === undefined
    ? undefined
    : validateEstimate(value.pedagogicalRole, `${path}.pedagogicalRole`, (item): item is string => typeof item === 'string');
  return {
    ...(pedagogicalRole ? { pedagogicalRole } : {}),
    ...(value.centralIdea !== undefined ? { centralIdea: stringOrNull('centralIdea', 3000) } : {}),
    ...(value.proofMap !== undefined ? { proofMap: stringOrNull('proofMap', 6000) } : {}),
    ...(value.recognitionCue !== undefined ? { recognitionCue: stringOrNull('recognitionCue', 2000) } : {}),
    ...(value.commonTraps !== undefined ? { commonTraps: stringArray('commonTraps', 1000) } : {}),
    ...(value.reusableTools !== undefined ? { reusableTools: stringArray('reusableTools', 300) } : {}),
  };
}

function validateSolutionSource(
  value: unknown,
  solution: string | null,
  solutionLocator: string | null,
  path: string,
): CorpusReviewSolutionSource | null {
  if (solution === null) {
    if (value !== null) throw new Error(`${path} must be null when no solution is supplied.`);
    if (solutionLocator !== null) throw new Error(`${path}: solutionLocator must be null when no solution is supplied.`);
    return null;
  }
  if (!isRecord(value)) throw new Error(`${path} must identify the source of the supplied solution.`);
  if (!solutionLocator?.trim()) throw new Error(`${path} requires a non-empty solution locator.`);
  const sourceTypes = ['author_published', 'instructor_provided', 'user_supplied'];
  const permissionStatuses = ['public_domain', 'open_license', 'permission_granted', 'user_owned', 'unknown', 'restricted'];
  if (!sourceTypes.includes(String(value.sourceType))) throw new Error(`${path}.sourceType is invalid.`);
  if (!permissionStatuses.includes(String(value.permissionStatus))) throw new Error(`${path}.permissionStatus is invalid.`);
  const optionalText = (key: string): string | null | undefined => {
    const item = value[key];
    if (item === undefined) return undefined;
    if (item !== null && typeof item !== 'string') throw new Error(`${path}.${key} must be text or null.`);
    return item as string | null;
  };
  return {
    sourceType: value.sourceType as CorpusReviewSolutionSource['sourceType'],
    author: requireText(value.author, `${path}.author`),
    workTitle: requireText(value.workTitle, `${path}.workTitle`),
    editionOrVersion: requireText(value.editionOrVersion, `${path}.editionOrVersion`),
    exerciseNumber: requireText(value.exerciseNumber, `${path}.exerciseNumber`),
    page: optionalText('page'),
    section: optionalText('section'),
    sourceLocation: optionalText('sourceLocation') ?? solutionLocator,
    permissionStatus: value.permissionStatus as CorpusReviewSolutionSource['permissionStatus'],
    licenseName: optionalText('licenseName'),
    permissionReference: optionalText('permissionReference'),
  };
}

function validateIndependentVerification(value: unknown, path: string): CorpusReviewIndependentVerification {
  if (!isRecord(value)) throw new Error(`${path} must be an explicit independent-verification record.`);
  const statuses = ['not_reviewed', 'verified', 'discrepancy', 'rejected'];
  const verifierKinds = ['none', 'human', 'human_plus_tool'];
  const methods = ['none', 'independent_redo', 'source_cross_check', 'formal_checker', 'expert_review', 'other'];
  if (!statuses.includes(String(value.status))) throw new Error(`${path}.status is invalid.`);
  if (!verifierKinds.includes(String(value.verifierKind))) throw new Error(`${path}.verifierKind is invalid.`);
  if (!methods.includes(String(value.method))) throw new Error(`${path}.method is invalid.`);
  const verifier = value.verifier;
  const verifiedAt = value.verifiedAt;
  if (verifier !== null && typeof verifier !== 'string') throw new Error(`${path}.verifier must be text or null.`);
  if (verifiedAt !== null && (typeof verifiedAt !== 'string' || !Number.isFinite(Date.parse(verifiedAt)))) {
    throw new Error(`${path}.verifiedAt must be a valid timestamp or null.`);
  }
  if (!Array.isArray(value.evidenceRefs) || value.evidenceRefs.some((ref) => typeof ref !== 'string' || !ref.trim())) {
    throw new Error(`${path}.evidenceRefs must contain non-empty source locators.`);
  }
  if (typeof value.note !== 'string') throw new Error(`${path}.note must be text.`);
  if (value.status === 'not_reviewed') {
    if (value.verifierKind !== 'none' || value.method !== 'none' || verifier !== null || verifiedAt !== null || value.evidenceRefs.length !== 0) {
      throw new Error(`${path}: not_reviewed records must not claim a verifier, timestamp, method, or evidence.`);
    }
  } else {
    if (value.verifierKind === 'none' || typeof verifier !== 'string' || !verifier.trim()) {
      throw new Error(`${path}: reviewed records require a named human verifier.`);
    }
    if (typeof verifiedAt !== 'string' || !Number.isFinite(Date.parse(verifiedAt)) || value.method === 'none' || value.evidenceRefs.length === 0) {
      throw new Error(`${path}: reviewed records require a timestamp, method, and evidence reference.`);
    }
  }
  return {
    status: value.status as CorpusReviewIndependentVerification['status'],
    verifierKind: value.verifierKind as CorpusReviewIndependentVerification['verifierKind'],
    verifier: verifier as string | null,
    verifiedAt: verifiedAt as string | null,
    method: value.method as CorpusReviewIndependentVerification['method'],
    evidenceRefs: [...value.evidenceRefs] as string[],
    note: value.note,
  };
}

function validateProblem(problem: unknown, index: number, schemaVersion: 1 | 2): CorpusReviewProblem {
  const path = `problems[${index}]`;
  if (!isRecord(problem)) throw new Error(`${path} must be an object.`);
  const profile = problem.profile;
  if (!isRecord(profile)) throw new Error(`${path}.profile must be an object.`);
  const solution = problem.solution;
  if (solution !== null && typeof solution !== 'string') throw new Error(`${path}.solution must be text or null.`);
  if (!Array.isArray(problem.extractionNotes) || problem.extractionNotes.some((note) => typeof note !== 'string')) {
    throw new Error(`${path}.extractionNotes must be a list of text notes.`);
  }
  if (!isRecord(problem.teaching)) throw new Error(`${path}.teaching must be an object.`);
  const solutionLocator = problem.solutionLocator;
  if (solutionLocator !== null && typeof solutionLocator !== 'string') throw new Error(`${path}.solutionLocator must be text or null.`);
  const solutionLocatorValue = solutionLocator as string | null;
  const solutionSource = schemaVersion === 1 && problem.solutionSource === undefined
    ? null
    : validateSolutionSource(problem.solutionSource, solution as string | null, solutionLocatorValue, `${path}.solutionSource`);
  const independentVerification = schemaVersion === 1 && problem.independentVerification === undefined
    ? {
        status: 'not_reviewed', verifierKind: 'none', verifier: null, verifiedAt: null,
        method: 'none', evidenceRefs: [], note: 'Legacy v1 record; independent verification was not recorded.',
      } as CorpusReviewIndependentVerification
    : validateIndependentVerification(problem.independentVerification, `${path}.independentVerification`);
  const assessment = problem.solutionAssessment;
  if (!isRecord(assessment)) throw new Error(`${path}.solutionAssessment must be an object.`);
  const statuses = ['not_assessed', 'appears_valid', 'possible_gap', 'incorrect', 'unclear'];
  const reviewerKinds = ['model', 'human', 'none'];
  if (!statuses.includes(String(assessment.status)) || !reviewerKinds.includes(String(assessment.reviewerKind))) {
    throw new Error(`${path}.solutionAssessment has an invalid status or reviewer kind.`);
  }
  const sourceProblem: CorpusReviewProblem = {
    problemId: requireText(problem.problemId, `${path}.problemId`),
    number: requireText(problem.number, `${path}.number`),
    subpart: typeof problem.subpart === 'string' ? problem.subpart : null,
    statement: requireText(problem.statement, `${path}.statement`),
    statementLocator: requireText(problem.statementLocator, `${path}.statementLocator`),
    solution: solution as string | null,
    solutionLocator: solutionLocatorValue,
    solutionSource,
    independentVerification,
    extractionNotes: [...problem.extractionNotes] as string[],
    profile: {
      format: formatEstimate(profile.format, `${path}.profile.format`),
      overallDifficulty: numberEstimate(profile.overallDifficulty, `${path}.profile.overallDifficulty`, 0, 100, true),
      argumentCount: numberEstimate(profile.argumentCount, `${path}.profile.argumentCount`, 0, 100, true),
      reasoningDepth: numberEstimate(profile.reasoningDepth, `${path}.profile.reasoningDepth`, 0, 100, true),
      concretePrerequisites: validatePrerequisites(profile.concretePrerequisites, `${path}.profile.concretePrerequisites`),
      softPrerequisites: validatePrerequisites(profile.softPrerequisites, `${path}.profile.softPrerequisites`),
      abstractionLevel: numberEstimate(profile.abstractionLevel, `${path}.profile.abstractionLevel`, 0, 1),
      strategicDemand: numberEstimate(profile.strategicDemand, `${path}.profile.strategicDemand`, 0, 1),
      technicalDemand: numberEstimate(profile.technicalDemand, `${path}.profile.technicalDemand`, 0, 1),
      proofComplexity: numberEstimate(profile.proofComplexity, `${path}.profile.proofComplexity`, 0, 1),
      estimatedEffortMinutes: numberEstimate(profile.estimatedEffortMinutes, `${path}.profile.estimatedEffortMinutes`, 1, 10000, true),
      transferPotential: numberEstimate(profile.transferPotential, `${path}.profile.transferPotential`, 0, 1),
      topicLabels: stringListEstimate(profile.topicLabels, `${path}.profile.topicLabels`),
      conceptLabels: stringListEstimate(profile.conceptLabels, `${path}.profile.conceptLabels`),
      skillLabels: stringListEstimate(profile.skillLabels, `${path}.profile.skillLabels`),
      theoremLabels: stringListEstimate(profile.theoremLabels, `${path}.profile.theoremLabels`),
      techniqueLabels: stringListEstimate(profile.techniqueLabels, `${path}.profile.techniqueLabels`),
      argumentTypes: argumentTypesEstimate(profile.argumentTypes, `${path}.profile.argumentTypes`),
    },
    solutionAssessment: {
      status: assessment.status as CorpusReviewSolutionAssessment['status'],
      reviewerKind: assessment.reviewerKind as CorpusReviewSolutionAssessment['reviewerKind'],
      reviewer: typeof assessment.reviewer === 'string' ? assessment.reviewer : null,
      rationale: typeof assessment.rationale === 'string' ? assessment.rationale : '',
      issues: Array.isArray(assessment.issues) ? assessment.issues.filter(isRecord).map((item) => ({
        location: typeof item.location === 'string' ? item.location : '',
        description: typeof item.description === 'string' ? item.description : '',
        severity: typeof item.severity === 'string' ? item.severity : 'note',
      })) : [],
    },
    teaching: validateTeaching(problem.teaching, `${path}.teaching`),
    duplicateCandidates: Array.isArray(problem.duplicateCandidates) ? problem.duplicateCandidates.filter(isRecord).map((item) => ({
      problemIdOrSourceRef: typeof item.problemIdOrSourceRef === 'string' ? item.problemIdOrSourceRef : '',
      rationale: typeof item.rationale === 'string' ? item.rationale : '',
    })) : [],
    reviewFlags: Array.isArray(problem.reviewFlags) ? problem.reviewFlags.filter((x): x is string => typeof x === 'string') : [],
  };
  return sourceProblem;
}

export function validateCorpusReviewDocument(input: unknown): CorpusReviewDocument {
  if (!isRecord(input) || input.format !== 'proof-trainer-corpus-review' || (input.version !== 1 && input.version !== 2)) {
    throw new Error('Unsupported corpus-review format or version.');
  }
  const schemaVersion = input.version as 1 | 2;
  if (!isRecord(input.source)) throw new Error('source must be an object.');
  const source = input.source;
  const rights = ['public_domain', 'open_license', 'permission_granted', 'user_owned', 'unknown', 'restricted'];
  if (!rights.includes(String(source.rightsStatus))) throw new Error('source.rightsStatus is invalid.');
  const sourceKinds = ['textbook', 'problem_set', 'solution_manual', 'lecture_notes', 'personal_notes', 'other'];
  if (!sourceKinds.includes(String(source.kind))) throw new Error('source.kind is invalid.');
  const extractionMethods = ['text_layer', 'ocr', 'manual_transcription', 'mixed', 'unknown'];
  if (source.extractionMethod !== undefined && !extractionMethods.includes(String(source.extractionMethod))) throw new Error('source.extractionMethod is invalid.');
  const sourceValue: CorpusReviewSource = {
    sourceId: requireText(source.sourceId, 'source.sourceId'),
    kind: requireText(source.kind, 'source.kind') as CorpusReviewSource['kind'],
    author: requireText(source.author, 'source.author'),
    title: requireText(source.title, 'source.title'),
    editionOrVersion: requireText(source.editionOrVersion, 'source.editionOrVersion'),
    publisher: typeof source.publisher === 'string' ? source.publisher : null,
    publicationYear: typeof source.publicationYear === 'string' ? source.publicationYear : null,
    sourceReference: typeof source.sourceReference === 'string' ? source.sourceReference : null,
    rightsStatus: source.rightsStatus as CorpusReviewSource['rightsStatus'],
    licenseName: typeof source.licenseName === 'string' ? source.licenseName : null,
    rightsEvidence: typeof source.rightsEvidence === 'string' ? source.rightsEvidence : null,
    sourceAssetId: typeof source.sourceAssetId === 'string' ? source.sourceAssetId : null,
    extractionMethod: typeof source.extractionMethod === 'string' ? source.extractionMethod as CorpusReviewSource['extractionMethod'] : 'unknown',
  };
  if (!isRecord(input.reviewRun)) throw new Error('reviewRun must be an object.');
  const reviewRun = {
    model: requireText(input.reviewRun.model, 'reviewRun.model'),
    modelVersion: typeof input.reviewRun.modelVersion === 'string' ? input.reviewRun.modelVersion : null,
    reviewedAt: requireText(input.reviewRun.reviewedAt, 'reviewRun.reviewedAt'),
    promptVersion: requireText(input.reviewRun.promptVersion, 'reviewRun.promptVersion'),
    runNotes: typeof input.reviewRun.runNotes === 'string' ? input.reviewRun.runNotes : null,
  };
  if (!Array.isArray(input.problems) || input.problems.length < 1 || input.problems.length > 200) {
    throw new Error('problems must contain between 1 and 200 items.');
  }
  const problems = input.problems.map((problem, index) => validateProblem(problem, index, schemaVersion));
  const ids = new Set<string>();
  for (const problem of problems) {
    if (ids.has(problem.problemId)) throw new Error(`Duplicate problemId: ${problem.problemId}.`);
    ids.add(problem.problemId);
  }
  if (input.contextSources !== undefined && !Array.isArray(input.contextSources)) throw new Error('contextSources must be an array.');
  const contextSources = Array.isArray(input.contextSources) ? input.contextSources.map((raw, index) => {
    if (!isRecord(raw)) throw new Error(`contextSources[${index}] must be an object.`);
    const kind = requireText(raw.kind, `contextSources[${index}].kind`);
    const allowedKinds = ['notes', 'definition_reference', 'theorem_reference', 'earlier_section', 'other'];
    if (!allowedKinds.includes(kind)) throw new Error(`contextSources[${index}].kind is invalid.`);
    return {
      sourceId: requireText(raw.sourceId, `contextSources[${index}].sourceId`),
      kind: kind as CorpusReviewContextSource['kind'],
      locator: requireText(raw.locator, `contextSources[${index}].locator`),
      purpose: requireText(raw.purpose, `contextSources[${index}].purpose`),
    };
  }) : [];
  return { format: 'proof-trainer-corpus-review', version: schemaVersion, source: sourceValue, contextSources, reviewRun, problems };
}

export function projectCorpusReviewDocument(input: unknown): CorpusReviewProjection[] {
  const document = validateCorpusReviewDocument(input);
  return document.problems.map((problem) => {
    const vector = emptyProblemProfileVector();
    vector.argumentCount = mapEstimate(problem.profile.argumentCount);
    vector.reasoningDepth = mapEstimate(problem.profile.reasoningDepth);
    vector.abstractionLevel = mapEstimate(problem.profile.abstractionLevel);
    vector.strategicDemand = mapEstimate(problem.profile.strategicDemand);
    vector.technicalDemand = mapEstimate(problem.profile.technicalDemand);
    vector.proofComplexity = mapEstimate(problem.profile.proofComplexity);
    vector.estimatedEffortMinutes = mapEstimate(problem.profile.estimatedEffortMinutes);
    vector.transferPotential = mapEstimate(problem.profile.transferPotential);
    vector.argumentTypes = mapEstimate(problem.profile.argumentTypes);
    vector.theoremLabels = mapEstimate(problem.profile.theoremLabels);
    vector.skillLabels = mapEstimate(problem.profile.skillLabels);
    vector.concretePrerequisites = unknownEstimate('Free-text prerequisite labels are retained separately until human mapping to canonical graph IDs.');
    vector.softPrerequisites = unknownEstimate('Free-text prerequisite labels are retained separately until human mapping to canonical graph IDs.');
    vector.legacyPrerequisiteLabels = unknownEstimate('Concrete and soft prerequisite labels are preserved separately in candidatePrerequisites; they are not graph edges.');
    const vectorIssues = validateProblemProfileVector(vector);
    if (vectorIssues.length) throw new Error(`Invalid projected profile vector for ${problem.problemId}: ${vectorIssues.map((issue) => issue.message).join(' ')}`);

    const solutionProvenance: AuthorSolutionProvenance | null = problem.solutionSource ? {
      sourceType: problem.solutionSource.sourceType,
      author: problem.solutionSource.author,
      workTitle: problem.solutionSource.workTitle,
      editionOrVersion: problem.solutionSource.editionOrVersion,
      exerciseNumber: problem.solutionSource.exerciseNumber,
      page: problem.solutionSource.page ?? null,
      section: problem.solutionSource.section ?? null,
      sourceLocation: problem.solutionSource.sourceLocation ?? problem.solutionLocator,
      permissionStatus: problem.solutionSource.permissionStatus,
      licenseName: problem.solutionSource.licenseName ?? null,
      permissionReference: problem.solutionSource.permissionReference ?? null,
    } : null;
    const independentVerification: IndependentVerification = {
      status: problem.independentVerification.status,
      verifier: problem.independentVerification.verifier,
      verifiedAt: problem.independentVerification.verifiedAt,
      note: [
        problem.independentVerification.note,
        `Method: ${problem.independentVerification.method}.`,
        ...problem.independentVerification.evidenceRefs.map((ref) => `Evidence: ${ref}`),
      ].filter(Boolean).join(' '),
      verifierKind: problem.independentVerification.verifierKind,
      method: problem.independentVerification.method,
      evidenceRefs: problem.independentVerification.evidenceRefs,
    };
    const admissionDecision = assessCorpusAdmission({
      solution: problem.solution,
      solutionProvenance,
      independentVerification,
    });
    const reasons = [...admissionDecision.reasons];
    let hardBlocked = admissionDecision.status === 'blocked';
    if (document.source.rightsStatus === 'restricted') {
      hardBlocked = true;
      reasons.push('Problem-statement source rights are marked restricted.');
    } else if (document.source.rightsStatus === 'unknown') {
      reasons.push('Problem-statement source rights status is unknown.');
    }
    if (document.source.rightsStatus === 'open_license' && !document.source.licenseName?.trim()) {
      reasons.push('Problem-statement source open-license name is missing.');
    }
    if (document.source.rightsStatus === 'permission_granted' && !document.source.rightsEvidence?.trim()) {
      reasons.push('Problem-statement source permission evidence is missing.');
    }
    if (problem.solutionAssessment.status === 'possible_gap' || problem.solutionAssessment.status === 'incorrect' || problem.solutionAssessment.status === 'unclear') {
      reasons.push(`Solution review flag requires reconciliation: ${problem.solutionAssessment.status}.`);
    }
    const status: 'qualified' | 'candidate' | 'blocked' = hardBlocked
      ? 'blocked'
      : admissionDecision.status === 'qualified' && reasons.length === 1
        ? 'qualified'
        : 'candidate';
    return {
      problemId: problem.problemId,
      source: document.source,
      contextSources: document.contextSources ?? [],
      number: problem.number,
      subpart: problem.subpart ?? null,
      statement: problem.statement,
      statementLocator: problem.statementLocator,
      solution: problem.solution,
      solutionLocator: problem.solutionLocator,
      solutionProvenance,
      independentVerification,
      profileVector: vector,
      formatSuggestion: mapEstimate(problem.profile.format),
      overallDifficulty: mapEstimate(problem.profile.overallDifficulty),
      candidateLabels: {
        topics: mapEstimate(problem.profile.topicLabels),
        concepts: mapEstimate(problem.profile.conceptLabels),
        skills: mapEstimate(problem.profile.skillLabels),
        theorems: mapEstimate(problem.profile.theoremLabels),
        techniques: mapEstimate(problem.profile.techniqueLabels),
      },
      candidatePrerequisites: {
        concrete: problem.profile.concretePrerequisites,
        soft: problem.profile.softPrerequisites,
      },
      solutionAssessment: problem.solutionAssessment,
      teaching: problem.teaching ?? {},
      extractionNotes: problem.extractionNotes,
      duplicateCandidates: problem.duplicateCandidates ?? [],
      reviewFlags: problem.reviewFlags ?? [],
      reviewRun: document.reviewRun,
      admission: { status, reasons },
    };
  });
}

export function parseAndProjectCorpusReviewDocument(raw: string): CorpusReviewProjection[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Corpus-review file is not valid JSON.');
  }
  return projectCorpusReviewDocument(parsed);
}
