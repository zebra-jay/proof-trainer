import type { Candidate } from '../core/importer';
import type { LearnerPreferences } from '../core/learner-preferences';
import type { SubjectDefinition } from './subjects';
import type { Technique } from './techniques';
import type { CapabilityEvidenceSummary } from '../core/learner-evidence';
import type { CapabilityAssessmentReport } from '../core/retention';
import type { CoverageAliases, CoverageReport, CoverageTaxonomy } from '../core/corpus-coverage';
import type { DiagnosticState, NextProbe, Placement, ProbeOutcome, ProbeResult } from '../core/diagnostic';
import type { AssistanceLevel, CapabilityDimension } from '../core/learner-evidence';
import type {
  ChatMessage, ErrorType, ExerciseFormat, HintLevel, ItemMode, NewProblem, Outcome, Phase, Problem,
  AuthorSolutionProvenance, IndependentVerification, ProblemProfile, ProblemSource, QueueSelectionReason, SessionMixSummary, SkillState, SolutionAssistanceRecord, Trust, Verdict,
} from './types';

export interface Settings {
  apiKeySet: boolean;
  model: string;
  budgetMinutes: number;
  stuckCapMinutes: number;
}

export interface SettingsPatch {
  apiKey?: string;
  model?: string;
  budgetMinutes?: number;
  stuckCapMinutes?: number;
}

export interface ProblemSummary {
  id: string;
  book: string;
  number: string;
  statement: string;
  techniques: string[];
  difficulty: number;
  trust: Trust;
  hasSolution: boolean;
  attempts: number;
  lastOutcome: Outcome | null;
  profile: ProblemProfile | null;
  subjectId: string;
  sliceId: string | null;
  sliceStatus: 'queued' | 'active' | 'stable' | 'retired' | null;
  format: ExerciseFormat;
  topics: string[];
  sources: ProblemSource[];
  admissionStatus: 'qualified' | 'candidate' | 'blocked';
  admissionReasons: string[];
  solutionProvenance: AuthorSolutionProvenance | null;
  independentVerification: IndependentVerification | null;
  solutionAssistance: SolutionAssistanceRecord[];
}

export interface UpcomingItem {
  problemId: string;
  label: string;
  kind: 'review' | 'core' | 'stretch' | 'new';
  mode: ItemMode;
  format: ExerciseFormat;
  topics: string[];
  reason?: QueueSelectionReason;
}

export interface DiagnosticProblem {
  id: string;
  book: string;
  number: string;
  statement: string;
  solution: string | null;
  format: ExerciseFormat;
  nodeId: string;
  nodeLabel: string;
  dimension: CapabilityDimension;
}

export interface DiagnosticInfo {
  state: DiagnosticState | null;
  placement: Placement | null;
  next: NextProbe | null;
  currentProblem: DiagnosticProblem | null;
  lastResult: ProbeResult | null;
  lastAnsweredProblem: DiagnosticProblem | null;
  availableProbeCount: number;
}

export interface CoverageInfo {
  report: CoverageReport;
  taxonomy: CoverageTaxonomy;
  aliases: CoverageAliases;
}

export interface CapabilityProgress extends CapabilityEvidenceSummary {
  retention: CapabilityAssessmentReport['retention'];
  transfer: CapabilityAssessmentReport['transfer'];
  transferFailures: number;
  nextStep: string;
}

export interface TodayInfo {
  budgetMinutes: number;
  minutesUsed: number;
  itemsDone: number;
  itemsRemaining: number;
  inProgress: boolean;
  done: boolean;
  workedExampleMode: boolean;
  upcoming: UpcomingItem[];
  sessionMix: SessionMixSummary;
  problemCount: number;
  skills: SkillState[];
  /** Share of the last 20 self-graded attempts where the user graded themselves above the final outcome. */
  overconfidenceRate: number | null;
  /** Evidence-backed capability summaries; absent capabilities are intentionally not assigned a level. */
  capabilityProgress: CapabilityProgress[];
}

export interface AttemptView {
  id: string;
  problem: Pick<Problem, 'id' | 'book' | 'number' | 'statement' | 'techniques' | 'difficulty'> & {
    subjectId: string;
    availableTechniques: Technique[];
    format: ExerciseFormat;
    topics: string[];
  };
  kind: 'review' | 'core' | 'stretch' | 'new';
  mode: ItemMode;
  phase: Phase;
  hintLevel: HintLevel;
  maxHintLevel: HintLevel;
  plan: { technique: string; text: string } | null;
  messages: ChatMessage[];
  startedAt: string;
  stuckCapMinutes: number;
  /** Set once the full solution is unlocked, or after the solution is submitted. */
  referenceSolution: string | null;
  verdict: Verdict | null;
  /** Why no verdict was issued, when the phase is judged and verdict is null. */
  verdictWithheld: string | null;
  selfGrade: Outcome | null;
  tutorOnline: boolean;
  selectionReason?: QueueSelectionReason;
}

export interface ProblemFilePreview {
  book: string;
  subjectId: string;
  subjectLabel: string;
  section: string;
  problems: NewProblem[];
}

export interface PickedPdf {
  name: string;
  pages: number;
}

export interface ImportRequest {
  book: string;
  section?: string;
  subjectId?: string;
  from: number;
  to: number;
  answersFrom?: number;
  answersTo?: number;
}

export interface ImportPreview {
  book: string;
  section: string;
  candidates: Candidate[];
  warnings: string[];
  matchedAnswers: number;
  skippedDuplicates: number;
}

export interface ImportCommitResult {
  added: number;
  skipped: number;
  mergedSources?: number;
  sliceId: string | null;
  sliceStatus: 'queued' | 'active' | 'stable' | 'retired' | null;
}

export interface SliceSummary {
  id: string;
  subjectId: string;
  subjectLabel: string;
  book: string;
  section: string;
  status: 'queued' | 'active' | 'stable' | 'retired';
  problemCount: number;
  attemptedCount: number;
  cleanHitCount: number;
}

export interface FinishResult {
  outcome: Outcome | null;
  errorType: ErrorType | null;
  nextAction: string | null;
  skillChange: { technique: string; label: string; from: number; to: number } | null;
  nextReview: string | null;
  calibration: 'agree' | 'overconfident' | 'underconfident' | null;
  switchedToWorkedExamples: boolean;
  today: TodayInfo;
}

export interface Api {
  getSettings(): Promise<Settings>;
  saveSettings(patch: SettingsPatch): Promise<Settings>;
  getLearnerPreferences(): Promise<LearnerPreferences>;
  saveLearnerPreferences(preferences: LearnerPreferences): Promise<LearnerPreferences>;
  listProblems(): Promise<ProblemSummary[]>;
  getCoverage(): Promise<CoverageInfo>;
  setCoverageAlias(field: 'topic' | 'skill' | 'technique', label: string, categoryId: string, subtopic: string): Promise<CoverageInfo>;
  removeCoverageAlias(field: 'topic' | 'skill' | 'technique', label: string): Promise<CoverageInfo>;
  getDiagnostic(): Promise<DiagnosticInfo>;
  startDiagnostic(maxProbes?: number): Promise<DiagnosticInfo>;
  submitDiagnosticResult(probeId: string, outcome: ProbeOutcome, assistance: AssistanceLevel): Promise<DiagnosticInfo>;
  cancelDiagnostic(): Promise<DiagnosticInfo>;
  listSlices(): Promise<SliceSummary[]>;
  activateSlice(id: string): Promise<SliceSummary[]>;
  retireSlice(id: string): Promise<SliceSummary[]>;
  listSubjects(): Promise<SubjectDefinition[]>;
  addSubject(name: string, techniqueLabels: string[]): Promise<SubjectDefinition>;
  addProblem(p: NewProblem): Promise<ProblemSummary>;
  deleteProblem(id: string): Promise<void>;
  today(): Promise<TodayInfo>;
  startAttempt(): Promise<AttemptView | null>;
  submitPlan(attemptId: string, technique: string, text: string): Promise<AttemptView>;
  sendMessage(attemptId: string, text: string): Promise<AttemptView>;
  requestHint(attemptId: string): Promise<AttemptView>;
  pollStuck(attemptId: string): Promise<AttemptView>;
  submitSolution(attemptId: string, text: string, selfGrade: Outcome): Promise<AttemptView>;
  finishAttempt(attemptId: string, errorType: ErrorType | null, disputed: boolean): Promise<FinishResult>;
  pickPdf(): Promise<PickedPdf | null>;
  previewImport(req: ImportRequest): Promise<ImportPreview>;
  previewProblemJson(raw: string): Promise<ProblemFilePreview>;
  commitProblemJson(raw: string): Promise<ImportCommitResult>;
  commitImport(book: string, items: NewProblem[], section?: string): Promise<ImportCommitResult>;
}

export const API_METHODS: Array<keyof Api> = [
  'getSettings',
  'saveSettings',
  'getLearnerPreferences',
  'saveLearnerPreferences',
  'listProblems',
  'getCoverage',
  'setCoverageAlias',
  'removeCoverageAlias',
  'getDiagnostic',
  'startDiagnostic',
  'submitDiagnosticResult',
  'cancelDiagnostic',
  'listSlices',
  'activateSlice',
  'retireSlice',
  'listSubjects',
  'addSubject',
  'addProblem',
  'deleteProblem',
  'today',
  'startAttempt',
  'submitPlan',
  'sendMessage',
  'requestHint',
  'pollStuck',
  'submitSolution',
  'finishAttempt',
  'pickPdf',
  'previewImport',
  'previewProblemJson',
  'commitProblemJson',
  'commitImport',
];
