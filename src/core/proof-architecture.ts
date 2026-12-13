import type { ArgumentType, ExerciseFormat, Problem } from '../shared/types';

export type ProofBottleneck =
  | 'knowledge'
  | 'parsing'
  | 'recognition'
  | 'strategy'
  | 'decomposition'
  | 'execution'
  | 'communication';

const BOTTLENECK_GUIDANCE: Record<ProofBottleneck, string> = {
  knowledge: 'Check the exact definition, theorem, or construction the learner needs. Supply a concise reusable statement with hypotheses and conclusion when it is available from a trusted source; do not make the learner rediscover a standard result.',
  parsing: 'Ask the learner to rewrite the claim with explicit quantifiers and identify the hypotheses, conclusion, and objects being quantified over.',
  recognition: 'Ask which definition or theorem could connect the available hypotheses to the desired conclusion, and have the learner check its hypotheses.',
  strategy: 'Compare a small number of plausible proof approaches and explain what each would make easier. Do not name a method as correct merely because it appears in estimated profile metadata.',
  decomposition: 'Ask for a useful intermediate claim or subgoal. Explain what it would let us conclude and which later step would use it.',
  execution: 'Focus on the first invalid or unjustified inference. Repair that step locally before replacing the whole proof.',
  communication: 'Ask the learner to make the logical dependency explicit: what follows from what, where a definition is used, and why the final conclusion follows.',
};

const ARGUMENT_PROMPTS: Record<ArgumentType, string> = {
  direct: 'Can the conclusion be obtained by starting from the hypotheses and applying definitions or results in sequence?',
  contradiction: 'Would assuming the negation of the conclusion create a contradiction with a hypothesis or established result?',
  contrapositive: 'Is the contrapositive easier to establish than the original implication?',
  induction: 'Is there a natural parameter, a base case, and an induction step that genuinely reduces to a smaller case?',
  construction: 'What object would witness the existential claim, and how can its required properties be verified?',
  counterexample: 'If the statement is universal, what would a counterexample have to satisfy? Can one be constructed?',
  case_analysis: 'Which exhaustive cases make the claim easier, and why do they cover every possibility?',
  bijection: 'Can the two sets be related by a map whose injectivity and surjectivity are both manageable?',
  computation: 'Which invariant or calculation directly expresses the quantity or relation in the claim?',
  structural: 'Can the objects be decomposed into simpler pieces while preserving the property being studied?',
  extremal: 'Can an extremal choice force a useful local property or contradiction?',
};


const FORMAT_FOCUS: Record<ExerciseFormat, string> = {
  fluency_drill: 'Keep the task short, but ask the learner to name the rule or invariant that makes the operation valid. Vary the representation rather than repeating cosmetic variants.',
  recall_discrimination: 'Ask for the exact definition or theorem statement, then test its hypotheses against a borderline example and a non-example.',
  example_counterexample: 'For a construction, specify the required properties and verify each one. For a refutation, identify the universal claim and exhibit a concrete witness that violates it.',
  method_selection: 'Compare plausible methods by the information they require and the conclusion they produce; justify the selection before executing it.',
  proof_fragment: 'Identify the missing inference or subclaim, the facts it may use, and the exact later step that depends on it.',
  proof_diagnosis: 'Find the first invalid or unjustified step, decide whether it is load-bearing, and repair the smallest part of the argument.',
  full_proof: 'Build a complete argument from the target and hypotheses, with explicit subgoals, dependency order, and closure.',
  transfer: 'Identify the invariant or proof idea that should transfer, then identify what changed in the new problem and which old steps no longer follow automatically.',
};

export interface ProofArchitectureGuide {
  goal: string;
  availableTools: string[];
  candidateApproaches: string[];
  formatFocus: string;
  architecture: string[];
  guardrails: string[];
}

/**
 * Produces a proof-planning scaffold from explicitly supplied problem metadata.
 * It never claims that estimated profile labels are mathematically correct and
 * never fabricates theorem statements or intermediate claims.
 */
export function buildProofArchitectureGuide(problem: Pick<Problem,
  'statement' | 'profile' | 'techniques' | 'format'
>): ProofArchitectureGuide {
  const profile = problem.profile;
  const availableTools = [
    ...(profile?.theorems ?? []).map((name) => `Theorem/result label (verify its exact statement and hypotheses): ${name}`),
    ...(profile?.prerequisites ?? []).map((name) => `Prerequisite label (check whether it is actually needed): ${name}`),
    ...(profile?.skills ?? []).map((name) => `Estimated skill association (not a mastery claim): ${name}`),
    ...problem.techniques.map((name) => `Technique association (candidate, not a prescribed method): ${name}`),
  ];
  const argumentTypes = profile?.argumentTypes ?? [];
  const candidateApproaches = [...new Set(argumentTypes)].map((type) => ARGUMENT_PROMPTS[type]);
  const architecture = [
    '1. Parse the target: state exactly what must be proved, including quantifiers and hypotheses.',
    '2. Identify the useful definitions and established results; state their hypotheses before applying them.',
    '3. Choose a route: explain why the selected method connects the hypotheses to the target.',
    '4. Set subgoals: introduce an intermediate claim only when it discharges a specific obligation.',
    '5. Order dependencies: prove each subgoal before the step that uses it; make the load-bearing implication explicit.',
    '6. Close the argument: show how the established subgoals imply the original target, then check edge cases and quantifiers.',
  ];
  const guardrails = [
    'Profile fields are estimates and suggestions, not mathematical facts or proof that the learner knows a tool.',
    'Do not invent a theorem statement, lemma, counterexample, or proof step. If the exact reusable result is unavailable, ask for its statement or explain that it needs verification.',
    'Do not dump the complete architecture at once. Reveal only the next useful question permitted by the current hint level.',
    'After assistance, ask the learner to reconstruct the proof without looking and explain why the intermediate claims work. Request a distinct, curated transfer exercise from the caller; do not present a generated example as a vetted corpus item.',
  ];
  return {
    goal: problem.statement,
    availableTools,
    candidateApproaches,
    formatFocus: problem.format ? FORMAT_FOCUS[problem.format] : 'Use the task format to decide whether the learner should recall, construct, diagnose, select, or write a complete proof.',
    architecture,
    guardrails,
  };
}

export function renderProofArchitectureGuide(guide: ProofArchitectureGuide): string {
  return [
    'Proof architecture scaffold (internal planning aid; reveal progressively):',
    'Target / goal:',
    guide.goal,
    'Potential reusable tools:',
    ...(guide.availableTools.length ? guide.availableTools.map((x) => `- ${x}`) : ['- No theorem/prerequisite metadata supplied. Work from the statement and ask for needed definitions.']),
    'Candidate approach prompts (not endorsements):',
    ...(guide.candidateApproaches.length ? guide.candidateApproaches.map((x) => `- ${x}`) : ['- No argument-type estimate supplied. Infer a route from the actual statement, not from a default template.']),
    'Exercise-format focus:',
    guide.formatFocus,
    'Proof architecture checkpoints:',
    ...guide.architecture.map((x) => `- ${x}`),
    'Reliability and teaching guardrails:',
    ...guide.guardrails.map((x) => `- ${x}`),
  ].join('\n');
}

export function bottleneckInstruction(kind: ProofBottleneck): string {
  return BOTTLENECK_GUIDANCE[kind];
}

export function allBottleneckInstructions(): string {
  return (Object.keys(BOTTLENECK_GUIDANCE) as ProofBottleneck[])
    .map((kind) => `- ${kind}: ${BOTTLENECK_GUIDANCE[kind]}`)
    .join('\n');
}
