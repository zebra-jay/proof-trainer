import { techniqueLabelFor } from '../shared/subjects';
import type { ExerciseFormat, Problem, ProblemSource, SkillState } from '../shared/types';
import type { ProblemState } from './scheduler';
import type { KnowledgeGraph } from './graph';

export const EXERCISE_FORMATS: ExerciseFormat[] = [
  'fluency_drill',
  'recall_discrimination',
  'example_counterexample',
  'method_selection',
  'proof_fragment',
  'proof_diagnosis',
  'full_proof',
  'transfer',
];

export const FORMAT_LABELS: Record<ExerciseFormat, string> = {
  fluency_drill: 'Fluency drill',
  recall_discrimination: 'Recall & discrimination',
  example_counterexample: 'Example / counterexample',
  method_selection: 'Method selection',
  proof_fragment: 'Proof fragment',
  proof_diagnosis: 'Proof diagnosis',
  full_proof: 'Full proof',
  transfer: 'Transfer & synthesis',
};

export function formatLabel(format: ExerciseFormat): string {
  return FORMAT_LABELS[format] ?? format;
}

/** Infer a problem's exercise format from explicit metadata, argument types, or statement cues. */
export function inferExerciseFormat(problem: Pick<Problem, 'format' | 'statement' | 'profile'>): ExerciseFormat {
  if (problem.format && EXERCISE_FORMATS.includes(problem.format)) return problem.format;
  const statement = problem.statement;
  const argTypes = problem.profile?.argumentTypes ?? [];
  if (
    argTypes.includes('counterexample') ||
    /\b(counterexample|give an example|construct an example|find an example|non-?example)\b/i.test(statement)
  ) {
    return 'example_counterexample';
  }
  if (/\b(find the (error|flaw|mistake)|what is wrong|flawed proof|repair the proof|correct the proof)\b/i.test(statement)) {
    return 'proof_diagnosis';
  }
  if (/\b(fill in|complete the proof|missing step|justify step)\b/i.test(statement)) {
    return 'proof_fragment';
  }
  if (/\b(which (method|technique|theorem)|select the (method|theorem)|applicable theorem)\b/i.test(statement)) {
    return 'method_selection';
  }
  if (/^\s*(state|define|recall|true or false|determine whether each)\b/i.test(statement)) {
    return 'recall_discrimination';
  }
  if (argTypes.includes('computation') && (problem.profile?.difficulty ?? 40) <= 35) {
    return 'fluency_drill';
  }
  return 'full_proof';
}

const STOP_WORDS = new Set([
  'prove', 'show', 'that', 'let', 'the', 'for', 'all', 'each', 'every', 'any', 'some',
  'is', 'are', 'be', 'being', 'been', 'of', 'in', 'on', 'to', 'and', 'or', 'if', 'then',
  'with', 'from', 'by', 'an', 'a', 'as', 'such', 'where', 'when', 'find', 'determine',
  'suppose', 'assume', 'given', 'whether', 'true', 'false',
]);

/** Normalize a concept, skill, theorem, or topic phrase into a canonical lookup key. */
export function normalizeConceptKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Return the ordered, deduplicated topics/techniques associated with a problem. */
export function problemTopics(problem: Pick<Problem, 'topics' | 'techniques'>): string[] {
  const combined = [...(problem.topics ?? []), ...problem.techniques]
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(combined)];
}

/** Return canonical concept keys exercised or taught by a problem across topics, techniques, skills, and theorems. */
function resolveGraphConcept(graph: KnowledgeGraph, raw: string): string | undefined {
  return graph.lookup.get(normalizeConceptKey(raw));
}

export function problemConceptKeys(
  problem: Pick<Problem, 'topics' | 'techniques' | 'profile' | 'profileVector'>,
  labelFor: (id: string) => string = techniqueLabelFor,
  graph?: KnowledgeGraph,
): Set<string> {
  const reviewedVectorLabels = (estimate: NonNullable<Problem['profileVector']>['skillLabels']): string[] =>
    estimate.value && estimate.confidence !== null && estimate.confidence >= 0.8 &&
    (estimate.source === 'author_solution' || estimate.source === 'human_review')
      ? estimate.value
      : [];
  const raw: string[] = [
    ...(problem.topics ?? []),
    ...problem.techniques,
    ...problem.techniques.map((t) => labelFor(t)),
    ...(problem.profile?.skills ?? []),
    ...(problem.profile?.theorems ?? []),
    ...reviewedVectorLabels(problem.profileVector?.skillLabels ?? { value: null, confidence: null, source: 'unknown', rationale: '' }),
    ...reviewedVectorLabels(problem.profileVector?.theoremLabels ?? { value: null, confidence: null, source: 'unknown', rationale: '' }),
  ];
  const keys = new Set<string>();
  for (const entry of raw) {
    const k = graph ? (resolveGraphConcept(graph, entry) ?? normalizeConceptKey(entry)) : normalizeConceptKey(entry);
    if (k) keys.add(k);
  }
  return keys;
}

/** Normalize a statement for exact duplicate detection across textbooks. */
export function normalizeStatement(statement: string): string {
  return statement
    .toLowerCase()
    .replace(/\$\$?/g, '')
    .replace(/\\(left|right|mathrm|text|mathbf|mathcal|displaystyle)\b/g, '')
    .replace(/[.,;:!?()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Deterministic, browser-safe canonical identity key for a statement. */
export function canonicalStatementKey(statement: string): string {
  const norm = normalizeStatement(statement);
  let hash = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    hash ^= norm.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `stmt_${norm.length}_${(hash >>> 0).toString(16)}`;
}

/** Extract meaningful tokens from a mathematical statement for near-duplicate comparison. */
export function statementTokens(statement: string): Set<string> {
  const norm = normalizeStatement(statement);
  const tokens = norm.split(' ').filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
  return new Set(tokens);
}

/** Jaccard similarity between two problem statements in [0, 1]. */
export function statementSimilarity(a: string, b: string): number {
  if (normalizeStatement(a) === normalizeStatement(b)) return 1;
  const ta = statementTokens(a);
  const tb = statementTokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const tok of ta) {
    if (tb.has(tok)) shared++;
  }
  return shared / (ta.size + tb.size - shared);
}

const NEAR_DUPLICATE_THRESHOLD = 0.8;

/** True when two problems are exact duplicates, share a template group, or are structurally near-identical. */
export function isNearDuplicate(
  a: Pick<Problem, 'id' | 'statement' | 'canonicalKey' | 'templateGroup'>,
  b: Pick<Problem, 'id' | 'statement' | 'canonicalKey' | 'templateGroup'>,
): boolean {
  if (a.id === b.id) return true;
  if (a.templateGroup && b.templateGroup && a.templateGroup === b.templateGroup) return true;
  const keyA = a.canonicalKey ?? canonicalStatementKey(a.statement);
  const keyB = b.canonicalKey ?? canonicalStatementKey(b.statement);
  if (keyA === keyB && normalizeStatement(a.statement) === normalizeStatement(b.statement)) return true;
  return statementSimilarity(a.statement, b.statement) >= NEAR_DUPLICATE_THRESHOLD;
}

/** Find an existing exact-statement duplicate in the pool. */
export function findDuplicateProblem(statement: string, existing: Problem[]): Problem | undefined {
  const norm = normalizeStatement(statement);
  if (!norm) return undefined;
  return existing.find((item) => normalizeStatement(item.statement) === norm);
}

export function problemSources(problem: Pick<Problem, 'book' | 'number' | 'sources'>): ProblemSource[] {
  if (problem.sources && problem.sources.length > 0) return problem.sources;
  return [{ book: problem.book, number: problem.number }];
}

export function mergeProblemSources(existing: ProblemSource[], incoming: ProblemSource): ProblemSource[] {
  const norm = (s: ProblemSource) => `${s.book.trim().toLowerCase()}::${s.number.trim().toLowerCase()}`;
  const target = norm(incoming);
  if (existing.some((s) => norm(s) === target)) return existing;
  return [...existing, incoming];
}

export interface ConceptMastery {
  demonstrated: boolean;
  weakScore: number;
}

/** Index which corpus problems teach or exercise each normalized concept key. */
export function buildCorpusConceptIndex(
  problems: Problem[],
  labelFor: (id: string) => string = techniqueLabelFor,
  graph?: KnowledgeGraph,
): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>();
  for (const p of problems) {
    for (const key of problemConceptKeys(p, labelFor, graph)) {
      let set = index.get(key);
      if (!set) {
        set = new Set<string>();
        index.set(key, set);
      }
      set.add(p.id);
    }
  }
  return index;
}

/** Compute per-concept readiness and weakness signals from attempt states and skill levels. */
export function buildLearnerConceptMastery(
  problems: Problem[],
  states: Map<string, ProblemState>,
  skills: Map<string, SkillState>,
  labelFor: (id: string) => string = techniqueLabelFor,
  graph?: KnowledgeGraph,
): Map<string, ConceptMastery> {
  const mastery = new Map<string, ConceptMastery>();
  const ensure = (key: string): ConceptMastery => {
    let entry = mastery.get(key);
    if (!entry) {
      entry = { demonstrated: false, weakScore: 0 };
      mastery.set(key, entry);
    }
    return entry;
  };

  for (const [tech, sk] of skills.entries()) {
    const keys = [tech, labelFor(tech)].map((raw) => graph ? (resolveGraphConcept(graph, raw) ?? normalizeConceptKey(raw)) : normalizeConceptKey(raw)).filter(Boolean);
    const misses = sk.recent.filter((r) => r === 'miss').length;
    const partials = sk.recent.filter((r) => r === 'partial').length;
    const demonstrated = sk.level >= 2 || sk.recent.some((r) => r === 'hit' || r === 'partial');
    const weakScore = misses * 2 + partials + (sk.level === 1 && misses > 0 ? 1 : 0);
    for (const key of keys) {
      const entry = ensure(key);
      if (demonstrated) entry.demonstrated = true;
      entry.weakScore = Math.max(entry.weakScore, weakScore);
    }
  }

  for (const p of problems) {
    const st = states.get(p.id);
    if (!st || st.attempts === 0) continue;
    const keys = problemConceptKeys(p, labelFor, graph);
    for (const key of keys) {
      const entry = ensure(key);
      if (st.lastOutcome === 'hit' || st.lastOutcome === 'partial') entry.demonstrated = true;
      if (st.lastOutcome === 'miss') entry.weakScore += 2;
      else if (st.lastOutcome === 'partial') entry.weakScore += 1;
    }
  }

  return mastery;
}

/**
 * Return prerequisites that are known to be taught in the corpus yet not demonstrated by the learner.
 * Unknown/external prerequisites do not deadlock the learner.
 */
export interface PrerequisiteStatus {
  /** Canonical hard prerequisites taught elsewhere in the corpus but not yet demonstrated. */
  unmet: string[];
  /** Canonical node IDs referenced by vector metadata but absent from the active graph. Never hard gates. */
  unresolved: string[];
  /** Known canonical hard prerequisites with no other exercise in this corpus to teach them. */
  unavailable: string[];
  /** Reviewed soft prerequisites not yet demonstrated; advisory only, never a gate. */
  soft: string[];
  /** Legacy prerequisite labels without a hard/soft classification; never used as gates. */
  unclassified: string[];
}

/**
 * Resolve hard prerequisites against the canonical graph.
 *
 * A problem's graph concepts inherit their direct graph prerequisites.
 * Profile-vector concrete prerequisites are gated only when both estimate and
 * edge confidence are >= 0.8 and the source is author_solution or human_review.
 * Soft prerequisites and model/legacy estimates never hard-block. Legacy
 * profile.prerequisites are unclassified free text, not hard gates. Skills,
 * theorems, and topics describe what an exercise uses or develops; they are not
 * themselves prerequisite declarations.
 *
 * Unknown labels and graph concepts absent from the corpus are reported but do
 * not block scheduling. This prevents incomplete metadata or a narrow corpus
 * from deadlocking the learner.
 */
export function prerequisiteStatus(
  problem: Problem,
  corpusIndex: Map<string, Set<string>>,
  mastery: Map<string, ConceptMastery>,
  graph: KnowledgeGraph,
  labelFor: (id: string) => string = techniqueLabelFor,
): PrerequisiteStatus {
  const required = new Set<string>();
  const unresolved = new Set<string>();
  const unavailable = new Set<string>();
  const soft = new Set<string>();
  const unclassified = new Set<string>();

  for (const concept of problemConceptKeys(problem, labelFor, graph)) {
    if (graph.nodes.has(concept)) {
      for (const prerequisite of graph.prereqs.get(concept) ?? []) required.add(prerequisite);
    }
  }

  // Legacy free-text labels have no hard/soft classification; preserve them for review only.
  for (const raw of problem.profile?.prerequisites ?? []) {
    if (raw.trim()) unclassified.add(raw.trim());
  }
  for (const raw of problem.profileVector?.legacyPrerequisiteLabels.value ?? []) {
    if (raw.trim()) unclassified.add(raw.trim());
  }

  const concrete = problem.profileVector?.concretePrerequisites;
  const trustedSources = new Set(['author_solution', 'human_review']);
  const hardPrerequisiteConfidence = 0.8;
  if (concrete?.value) {
    for (const requirement of concrete.value) {
      if (!graph.nodes.has(requirement.nodeId)) {
        unresolved.add(requirement.nodeId);
        continue;
      }
      if (
        concrete.confidence !== null &&
        concrete.confidence >= hardPrerequisiteConfidence &&
        trustedSources.has(concrete.source) &&
        requirement.confidence >= hardPrerequisiteConfidence
      ) {
        required.add(requirement.nodeId);
      }
    }
  }

  const softEstimate = problem.profileVector?.softPrerequisites;
  if (softEstimate?.value) {
    for (const requirement of softEstimate.value) {
      if (!graph.nodes.has(requirement.nodeId)) {
        unresolved.add(requirement.nodeId);
        continue;
      }
      if (
        !Number.isFinite(requirement.confidence) ||
        requirement.confidence < 0.5 ||
        softEstimate.confidence === null ||
        !Number.isFinite(softEstimate.confidence) ||
        softEstimate.confidence < 0.5 ||
        !trustedSources.has(softEstimate.source)
      ) continue;
      const providers = corpusIndex.get(requirement.nodeId);
      const hasOtherProvider = !!providers && [...providers].some((providerId) => providerId !== problem.id);
      if (hasOtherProvider && !mastery.get(requirement.nodeId)?.demonstrated) soft.add(requirement.nodeId);
    }
  }

  const unmet: string[] = [];
  for (const id of required) {
    const providers = corpusIndex.get(id);
    const hasOtherProvider = !!providers && [...providers].some((providerId) => providerId !== problem.id);
    if (!hasOtherProvider) {
      unavailable.add(id);
      continue;
    }
    if (!mastery.get(id)?.demonstrated) unmet.push(id);
  }

  return {
    unmet: [...unmet].sort(),
    unresolved: [...unresolved].sort(),
    unavailable: [...unavailable].sort(),
    soft: [...soft].sort(),
    unclassified: [...unclassified].sort(),
  };
}

/** Compatibility helper for callers that only need the canonical hard-gate IDs. */
export function unmetPrerequisites(
  problem: Problem,
  corpusIndex: Map<string, Set<string>>,
  mastery: Map<string, ConceptMastery>,
  graph?: KnowledgeGraph,
  labelFor: (id: string) => string = techniqueLabelFor,
): string[] {
  if (!graph) {
    const prereqs = problem.profile?.prerequisites ?? [];
    return prereqs.filter((raw) => {
      const key = normalizeConceptKey(raw);
      const providers = corpusIndex.get(key);
      return !!providers && [...providers].some((id) => id !== problem.id) && !mastery.get(key)?.demonstrated;
    });
  }
  return prerequisiteStatus(problem, corpusIndex, mastery, graph, labelFor).unmet;
}
