export type Outcome = 'hit' | 'partial' | 'miss';
export type ErrorType = 'wrong_technique' | 'execution_gap' | 'forgotten_fact' | 'slip';
/** 0 = no hint, 1 = concept, 2 = first step, 3 = outline, 4 = full solution shown. */
export type HintLevel = 0 | 1 | 2 | 3 | 4;
/** book = solution from the textbook; generated_agree = two tutor-written references agree; none = no reference. */
export type Trust = 'book' | 'generated_agree' | 'none';
export type StepStatus = 'valid' | 'unjustified' | 'wrong';
export type Confidence = 'high' | 'medium' | 'low';
export type ItemMode = 'cold' | 'worked_example';
export type Phase = 'plan' | 'working' | 'judged' | 'done';

export interface Problem {
  id: string;
  book: string;
  number: string;
  statement: string;
  solution: string | null;
  trust: Trust;
  /** Technique ids; the first one is the primary technique. */
  techniques: string[];
  /** 1 (easy) to 5 (hard). */
  difficulty: number;
  createdAt: string;
}

export interface NewProblem {
  book: string;
  number: string;
  statement: string;
  solution: string | null;
  techniques: string[];
  difficulty: number;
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
  /** If a sibling problem is served as the review of another problem, the reviewed problem's id. */
  reviewOf?: string;
  kind: 'review' | 'core' | 'stretch' | 'new';
  mode: ItemMode;
}
