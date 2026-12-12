import type { Problem } from '../shared/types';

/** Conservative, deterministic hints assembled only from the imported profile metadata. */
export function offlineHint(problem: Problem, level: 1 | 2 | 3): string {
  const profile = problem.profile;
  const theorems = profile?.theorems ?? [];
  const skills = profile?.skills ?? [];
  const prerequisites = profile?.prerequisites ?? [];
  const argumentsUsed = profile?.argumentTypes ?? [];
  if (level === 1) {
    const concepts = [...theorems.slice(0, 2), ...skills.slice(0, 2)];
    return concepts.length
      ? `Conceptual hint: focus on ${concepts.join('; ')}. Check which definition or result connects the hypotheses to the conclusion.`
      : 'Conceptual hint: identify the exact definitions in the statement. Rewrite the conclusion as a condition you can prove from the hypotheses.';
  }
  if (level === 2) {
    const context = prerequisites.length ? ` Recall: ${prerequisites.slice(0, 3).join('; ')}.` : '';
    const theorem = theorems[0] ? ` The relevant result may be ${theorems[0]}.` : '';
    return `First-step hint: write down the definition of the main object and identify the hypothesis you can use first.${context}${theorem}`;
  }
  const strategy: Record<string, string> = {
    direct: 'Organize a direct proof: state what must be shown, expand the key definition, and derive the target one implication at a time.',
    contradiction: 'Assume the negation of the desired conclusion. Combine it with the hypotheses and aim for a contradiction.',
    contrapositive: 'Prove the contrapositive instead: assume the conclusion fails and derive that the hypothesis must fail.',
    induction: 'Set up a base case, state the induction hypothesis precisely, and prove the next case using it.',
    construction: 'Build the required object explicitly. Verify existence first, then check every required property.',
    counterexample: 'To disprove the universal claim, search for a small boundary case and check every hypothesis.',
    case_analysis: 'Partition the possibilities into exhaustive cases, then prove the claim separately in each case.',
    bijection: 'Try to define a map between the two sets. Prove it is well-defined and then establish injectivity and surjectivity.',
    computation: 'Translate the claim into an algebraic or numerical expression and simplify using the stated assumptions.',
    structural: 'Use the structure-preserving properties of the objects; check which operations or relations must be preserved.',
    extremal: 'Choose a minimal or maximal counterexample and use its extremal property to force a contradiction.',
  };
  const selected = argumentsUsed.find((kind) => strategy[kind]);
  return selected
    ? `Outline hint: ${strategy[selected]}${theorems.length ? ` Keep ${theorems.slice(0, 2).join(' and ')} in view.` : ''}`
    : 'Outline hint: separate the proof into the main claim and the conditions needed to establish it. Use the relevant definitions, prove one intermediate statement at a time, and check that the final step gives exactly the conclusion.';
}
