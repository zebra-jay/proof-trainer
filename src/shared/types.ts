export type Outcome = 'hit' | 'partial' | 'miss';
export type ErrorType = 'wrong_technique' | 'execution_gap' | 'forgotten_fact' | 'slip';
export type HintLevel = 0 | 1 | 2 | 3 | 4;
export type Trust = 'book' | 'generated_agree' | 'none';
export type StepStatus = 'valid' | 'unjustified' | 'wrong';
export type Confidence = 'high' | 'medium' | 'low';
export type ItemMode = 'cold' | 'worked_example';
export type Phase = 'plan' | 'working' | 'judged' | 'done';

export type ArgumentType =
  | 'direct' | 'contradiction' | 'contrapositive' | 'induction'
  | 'construction' | 'counterexample' | 'case_analysis'
  | 'bijection' | 'computation' | 'structural' | 'extremal';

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

export interface Problem {
  id: string;
  book: string;
  number: string;
  statement: string;
  solution: string | null;
  trust: Trust;
  techniques: string[];
  difficulty: number;
  createdAt: string;
  profile?: ProblemProfile | null;
  sliceId?: string | null;
}

export interface NewProblem {
  book: string;
  number: string;
  statement: string;
  solution: string | null;
  techniques: string[];
  difficulty: number;
  profile?: ProblemProfile | null;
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

export interface QueueItem {
  problemId: string;
  reviewOf?: string;
  kind: 'review' | 'core' | 'stretch' | 'new';
  mode: ItemMode;
}