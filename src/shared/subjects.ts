import { TECHNIQUES, type Technique } from './techniques';

export interface SubjectDefinition {
  id: string;
  label: string;
  techniques: Technique[];
}

const technique = (id: string, label: string): Technique => ({ id, label });

/** Shipped curricula. A problem belongs to the subject of its primary technique. */
export const SUBJECT_PRESETS: SubjectDefinition[] = [
  { id: 'abstract_algebra', label: 'Abstract algebra', techniques: TECHNIQUES },
  { id: 'linear_algebra', label: 'Linear algebra', techniques: [
    technique('la_vector_spaces', 'Vector spaces and subspaces'),
    technique('la_span_independence', 'Span and linear independence'),
    technique('la_basis_dimension', 'Bases and dimension'),
    technique('la_linear_maps', 'Linear maps and matrix representations'),
    technique('la_kernel_image', 'Kernel, image and rank-nullity'),
    technique('la_determinants', 'Determinants and invertibility'),
    technique('la_eigenvalues', 'Eigenvalues and diagonalization'),
    technique('la_inner_products', 'Inner products and orthogonality'),
    technique('la_spectral', 'Spectral theorem and quadratic forms'),
    technique('la_duality', 'Dual spaces and canonical forms'),
  ] },
  { id: 'real_analysis', label: 'Real analysis', techniques: [
    technique('ra_limits', 'Limits and continuity'),
    technique('ra_sequences', 'Sequences and subsequences'),
    technique('ra_series', 'Series and convergence tests'),
    technique('ra_compactness', 'Compactness and completeness'),
    technique('ra_differentiation', 'Differentiation and mean value theorems'),
    technique('ra_riemann', 'Riemann integration'),
    technique('ra_function_sequences', 'Sequences of functions'),
    technique('ra_uniform_convergence', 'Uniform convergence'),
    technique('ra_metric_spaces', 'Metric spaces'),
    technique('ra_counterexamples', 'Counterexamples and pathological functions'),
  ] },
  { id: 'game_theory', label: 'Game theory', techniques: [
    technique('gt_dominance', 'Dominance and iterated elimination'),
    technique('gt_best_response', 'Best responses and Nash equilibrium'),
    technique('gt_mixed', 'Mixed strategies'),
    technique('gt_zero_sum', 'Zero-sum games and minimax'),
    technique('gt_extensive', 'Extensive-form games'),
    technique('gt_backward_induction', 'Backward induction and subgame perfection'),
    technique('gt_bayesian', 'Bayesian games and incomplete information'),
    technique('gt_cooperative', 'Cooperative games and Shapley value'),
  ] },
  { id: 'discrete_math', label: 'Discrete mathematics', techniques: [
    technique('dm_logic', 'Logic and proof methods'),
    technique('dm_induction', 'Mathematical induction'),
    technique('dm_counting', 'Counting and combinatorics'),
    technique('dm_pigeonhole', 'Pigeonhole principle'),
    technique('dm_recurrences', 'Recurrences and generating functions'),
    technique('dm_graphs', 'Graph theory'),
    technique('dm_trees', 'Trees and spanning structures'),
    technique('dm_relations', 'Relations, orders and lattices'),
    technique('dm_invariants', 'Invariants and extremal arguments'),
    technique('dm_number_theory', 'Elementary number theory'),
  ] },
];

export const ALL_TECHNIQUES: Technique[] = SUBJECT_PRESETS.flatMap((s) => s.techniques);

export function subjectById(id: string): SubjectDefinition | undefined {
  return SUBJECT_PRESETS.find((s) => s.id === id);
}

export function subjectForTechnique(id: string): SubjectDefinition | undefined {
  return SUBJECT_PRESETS.find((s) => s.techniques.some((t) => t.id === id));
}

export function techniquesForSubject(subjectId: string): Technique[] {
  return subjectById(subjectId)?.techniques ?? [];
}

export function subjectLabel(subjectId: string): string {
  return subjectById(subjectId)?.label ?? subjectId;
}

export function techniqueLabelFor(id: string): string {
  return ALL_TECHNIQUES.find((t) => t.id === id)?.label ?? id;
}
