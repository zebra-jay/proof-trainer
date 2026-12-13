import { randomUUID } from 'node:crypto';
import type {
  AttemptView, FinishResult, ImportCommitResult, ImportPreview, ImportRequest, PickedPdf, ProblemFilePreview,
  ProblemSummary, Settings, SettingsPatch, SliceSummary, TodayInfo, UpcomingItem, CoverageInfo, DiagnosticInfo, DiagnosticProblem,
} from '../shared/api';
import type {
  ErrorType, ExerciseFormat, NewProblem, Outcome, Problem, QueueItem, QueueSelectionReason, SessionMixSummary, Verdict,
} from '../shared/types';
import { SUBJECT_PRESETS, type SubjectDefinition } from '../shared/subjects';
import { activateSlice as activateMaterialSlice, retireSlice as retireMaterialSlice, MAX_ACTIVE_SLICES } from '../core/materials';
import { calibration, finalOutcome, NEXT_ACTION, verdictHolds } from '../core/grading';
import { createDiagnostic, nextProbe, placement as diagnosticPlacement, recordResult, toEvidence, type DiagnosticProbe, type DiagnosticState, type ProbeOutcome } from '../core/diagnostic';
import type { AssistanceLevel, CapabilityDimension } from '../core/learner-evidence';
import { applyOutcome, newSkill } from '../core/ladder';
import { offlineHint } from '../core/offline';
import {
  buildCorpusConceptIndex, buildLearnerConceptMastery, canonicalStatementKey, findDuplicateProblem, inferExerciseFormat,
  mergeProblemSources, prerequisiteStatus, problemSources, problemTopics,
} from '../core/pool';
import { buildPortfolioQueue, reviewCard, type ProblemState } from '../core/scheduler';
import { autoEscalate, HINT_NAMES, nextHintLevel, sessionDone, shouldSwitchToWorkedExamples } from '../core/session';
import {
  buildJudgeUser, buildTutorSystem, canIssueVerdict, capConfidence, JUDGE_SYSTEM, learnerSummary, parseVerdict,
} from '../core/tutor';
import { MAX_PROBLEMS_PER_IMPORT, normalizeNumber } from '../core/importer';
import { parseProblemFile } from '../core/problem-file';
import { assessCorpusAdmission } from '../core/admission';
import { buildGraph, resolveConcept, SEED_NODES, SEED_EDGES } from '../core/graph';
import { capabilityDimensionForBottleneck, recordTutorVerdictEvidence } from '../core/tutor-evidence';
import { summarizeEvidence } from '../core/learner-evidence';
import { assessmentReport, buildAssessmentEvidence, planAssessments, type AssessmentTask } from '../core/retention';
import { buildCorpusCoverage, normalizeCoverageLabel, type CoverageAliases, type CoverageTaxonomy } from '../core/corpus-coverage';
import taxonomyJson from '../../docs/mathprobvault-taxonomy.json';
import type { AttemptRow, Store } from './db';
import type { PdfImporter } from './pdfimport';
import type { LlmFn } from './llm';

export const DEFAULTS = { model: 'claude-sonnet-5-5', budgetMinutes: 60, stuckCapMinutes: 15 };
const MAX_ACTIVE_GAP_SECONDS = 300;
const SEED_GRAPH = buildGraph(SEED_NODES, SEED_EDGES);

/** Only exact reviewed graph aliases become learner-evidence targets. */
function canonicalEvidenceNodes(problem: Problem): string[] {
  const labels = [
    ...problem.techniques,
    ...(problem.profile?.skills ?? []),
    ...(problem.profile?.theorems ?? []),
  ];
  return [...new Set(labels
    .map((label) => resolveConcept(SEED_GRAPH, label))
    .filter((id): id is string => Boolean(id)))];
}

export interface TrainerDeps {
  store: Store;
  llm: LlmFn;
  hasApiKey: () => boolean;
  now?: () => Date;
  importer?: PdfImporter;
}

export function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353) << 13 | h >>> 19;
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const itemKey = (i: { problemId: string; mode: string }): string => `${i.problemId}|${i.mode}`;

export class Trainer {
  private store: Store;
  constructor(private deps: TrainerDeps) {
    this.store = deps.store;
  }
  private subjects(): SubjectDefinition[] {
    return [...SUBJECT_PRESETS, ...this.store.listCustomSubjects()];
  }
  private subjectForTechnique(id: string): SubjectDefinition | undefined {
    return this.subjects().find((subject) => subject.techniques.some((t) => t.id === id));
  }
  private techniquesForSubject(id: string) {
    return this.subjects().find((subject) => subject.id === id)?.techniques ?? [];
  }
  private techniqueLabel(id: string): string {
    return this.subjects().flatMap((subject) => subject.techniques).find((t) => t.id === id)?.label ?? id;
  }
  private techniquesShareSubject(ids: string[]): boolean {
    const subject = this.subjectForTechnique(ids[0] ?? '');
    return !!subject && ids.every((id) => subject.techniques.some((t) => t.id === id));
  }
  async listSubjects(): Promise<SubjectDefinition[]> {
    return this.subjects();
  }
  async addSubject(name: string, techniqueLabels: string[]): Promise<SubjectDefinition> {
    const label = name.trim();
    const labels = techniqueLabels.map((value) => value.trim()).filter(Boolean);
    if (!label) throw new Error('Enter a subject name.');
    if (this.subjects().some((subject) => subject.label.toLowerCase() === label.toLowerCase())) throw new Error('A subject with that name already exists.');
    if (labels.length < 1 || labels.length > 30) throw new Error('Add between 1 and 30 techniques.');
    if (new Set(labels.map((value) => value.toLowerCase())).size !== labels.length) throw new Error('Technique names must be unique within a subject.');
    const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'item';
    const id = 'custom_' + slug(label) + '_' + randomUUID().slice(0, 8);
    const subject: SubjectDefinition = { id, label, techniques: labels.map((techniqueLabel, index) => ({ id: id + '_' + slug(techniqueLabel) + '_' + (index + 1), label: techniqueLabel })) };
    this.store.insertCustomSubject(subject);
    return subject;
  }
  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date();
  }

  // ---- settings ----
  async getSettings(): Promise<Settings> {
    return {
      apiKeySet: this.deps.hasApiKey(),
      model: this.store.getSetting('model') ?? DEFAULTS.model,
      budgetMinutes: Number(this.store.getSetting('budgetMinutes') ?? DEFAULTS.budgetMinutes),
      stuckCapMinutes: Number(this.store.getSetting('stuckCapMinutes') ?? DEFAULTS.stuckCapMinutes),
    };
  }
  /** The API key itself is handled by the main process (encrypted storage); only the rest is saved here. */
  async saveSettings(patch: SettingsPatch): Promise<Settings> {
    if (patch.model !== undefined) {
      if (!patch.model.trim()) throw new Error('Model name cannot be empty.');
      this.store.setSetting('model', patch.model.trim());
    }
    if (patch.budgetMinutes !== undefined) {
      if (!(patch.budgetMinutes >= 10 && patch.budgetMinutes <= 240)) throw new Error('Daily budget must be 10 to 240 minutes.');
      this.store.setSetting('budgetMinutes', String(Math.round(patch.budgetMinutes)));
    }
    if (patch.stuckCapMinutes !== undefined) {
      if (!(patch.stuckCapMinutes >= 5 && patch.stuckCapMinutes <= 60)) throw new Error('Stuck cap must be 5 to 60 minutes.');
      this.store.setSetting('stuckCapMinutes', String(Math.round(patch.stuckCapMinutes)));
    }
    return this.getSettings();
  }

  private createSlice(subjectId: string, book: string, section: string): { id: string; status: 'active' | 'queued' } {
    const existing = this.store.findSlice(subjectId, book, section);
    if (existing && (existing.status === 'active' || existing.status === 'queued')) {
      return { id: existing.id, status: existing.status };
    }
    const status: 'active' | 'queued' = this.store.activeSliceCount() < MAX_ACTIVE_SLICES ? 'active' : 'queued';
    const slice = { id: randomUUID(), subjectId, book, section, status, createdAt: this.now().toISOString() as string };
    this.store.createSlice(slice);
    return { id: slice.id, status };
  }
  private manualSlice(subjectId: string, book: string): { id: string; status: 'active' | 'queued' | 'stable' | 'retired' } {
    const existing = this.store.findSlice(subjectId, book, 'Manual entries');
    if (existing && (existing.status === 'active' || existing.status === 'queued')) return { id: existing.id, status: existing.status };
    return this.createSlice(subjectId, book, 'Manual entries');
  }
  private activateNextQueuedSlice(): void {
    while (this.store.activeSliceCount() < MAX_ACTIVE_SLICES) {
      const next = this.store.listSlices().find((slice) => slice.status === 'queued');
      if (!next) return;
      const transition = activateMaterialSlice(this.store.listSlices(), next.id);
      if (!transition.ok) return;
      this.store.setSliceStatus(next.id, 'active');
    }
  }
  private updateSliceProgress(problemId: string): void {
    const problem = this.store.getProblem(problemId);
    const slice = problem?.sliceId ? this.store.getSlice(problem.sliceId) : null;
    if (!slice || slice.status !== 'active') return;
    const problems = this.store.problemsInSlice(slice.id)
      .filter((problem) => assessCorpusAdmission(problem).status === 'qualified');
    if (problems.length === 0) return;
    const latest = problems.map((item) => this.store.lastFinishedAttemptForProblem(item.id));
    if (latest.some((attempt) => attempt === null)) return;
    const cleanHits = latest.filter((attempt) => attempt?.outcome === 'hit' && attempt.hintLevel === 0).length;
    if (cleanHits >= Math.ceil(problems.length * 0.8)) {
      this.store.setSliceStatus(slice.id, 'stable');
      this.activateNextQueuedSlice();
    }
  }
  private sliceSummary(slice: ReturnType<Store['listSlices']>[number]): SliceSummary {
    const problems = this.store.problemsInSlice(slice.id);
    const latest = problems.map((problem) => this.store.lastFinishedAttemptForProblem(problem.id)).filter((attempt) => attempt !== null);
    return {
      id: slice.id, subjectId: slice.subjectId,
      subjectLabel: this.subjects().find((subject) => subject.id === slice.subjectId)?.label ?? slice.subjectId,
      book: slice.book, section: slice.section, status: slice.status,
      problemCount: problems.length, attemptedCount: latest.length,
      cleanHitCount: latest.filter((attempt) => attempt.outcome === 'hit' && attempt.hintLevel === 0).length,
    };
  }
  async listSlices(): Promise<SliceSummary[]> {
    return this.store.listSlices().map((slice) => this.sliceSummary(slice));
  }
  async activateSlice(id: string): Promise<SliceSummary[]> {
    const transition = activateMaterialSlice(this.store.listSlices(), id);
    if (!transition.ok) throw new Error(transition.reason);
    this.store.setSliceStatus(id, 'active');
    return this.listSlices();
  }
  async retireSlice(id: string): Promise<SliceSummary[]> {
    const transition = retireMaterialSlice(this.store.listSlices(), id);
    if (!transition.ok) throw new Error(transition.reason);
    this.store.setSliceStatus(id, 'retired');
    this.activateNextQueuedSlice();
    return this.listSlices();
  }

  // ---- library ----
  private summarize(p: Problem): ProblemSummary {
    const st = this.store.getState(p.id);
    return {
      id: p.id, book: p.book, number: p.number, statement: p.statement, techniques: p.techniques, difficulty: p.difficulty,
      trust: p.trust, hasSolution: !!p.solution, attempts: st?.attempts ?? 0, lastOutcome: st?.lastOutcome ?? null, profile: p.profile ?? null,
      subjectId: this.subjectForTechnique(p.techniques[0] ?? '')?.id ?? 'abstract_algebra',
      sliceId: p.sliceId ?? null, sliceStatus: p.sliceId ? this.store.getSlice(p.sliceId)?.status ?? null : null,
      format: inferExerciseFormat(p),
      topics: problemTopics(p),
      sources: problemSources(p),
      admissionStatus: assessCorpusAdmission(p).status,
      admissionReasons: assessCorpusAdmission(p).reasons,
      solutionProvenance: p.solutionProvenance ?? null,
      independentVerification: p.independentVerification ?? null,
      solutionAssistance: p.solutionAssistance ?? [],
    };
  }
  private readDiagnosticState(): DiagnosticState | null {
    const raw = this.store.getSetting('diagnosticState');
    if (!raw) return null;
    try {
      const value: unknown = JSON.parse(raw);
      if (!value || typeof value !== 'object' || (value as DiagnosticState).version !== 1) {
        throw new Error('Invalid diagnostic state.');
      }
      return value as DiagnosticState;
    } catch {
      throw new Error('Saved diagnostic state is invalid. Cancel the diagnostic to start a fresh one.');
    }
  }

  private diagnosticCandidates(): Map<string, DiagnosticProblem> {
    const dimensionFor = (format: ExerciseFormat): CapabilityDimension => {
      switch (format) {
        case 'fluency_drill': return 'execution';
        case 'recall_discrimination': return 'recall';
        case 'example_counterexample': return 'understanding';
        case 'method_selection': return 'strategy';
        case 'proof_fragment': return 'decomposition';
        case 'proof_diagnosis': return 'understanding';
        case 'transfer': return 'transfer';
        case 'full_proof': return 'execution';
      }
    };
    const byNode = new Map<string, Array<{ problem: Problem; dimension: CapabilityDimension; effort: number }>>();
    for (const problem of this.store.allProblems()) {
      if (assessCorpusAdmission(problem).status !== 'qualified') continue;
      const nodes = canonicalEvidenceNodes(problem);
      if (nodes.length !== 1) continue;
      const format = problem.format ?? inferExerciseFormat(problem);
      const dimension = dimensionFor(format);
      const effort = problem.profileVector?.estimatedEffortMinutes;
      const effortMinutes = effort && effort.value !== null && effort.source !== 'unknown' &&
        effort.confidence !== null && effort.confidence >= 0.7 ? effort.value : 9999;
      const list = byNode.get(nodes[0]) ?? [];
      list.push({ problem, dimension, effort: effortMinutes });
      byNode.set(nodes[0], list);
    }
    const result = new Map<string, DiagnosticProblem>();
    for (const [nodeId, candidates] of byNode) {
      candidates.sort((a, b) => a.effort - b.effort || a.problem.id.localeCompare(b.problem.id));
      const selected = candidates[0];
      const node = SEED_GRAPH.nodes.get(nodeId);
      if (!node) continue;
      const format = selected.problem.format ?? inferExerciseFormat(selected.problem);
      const probeId = `diagnostic:${nodeId}:${selected.dimension}:${selected.problem.id}`;
      result.set(probeId, {
        id: selected.problem.id,
        book: selected.problem.book,
        number: selected.problem.number,
        statement: selected.problem.statement,
        solution: selected.problem.solution,
        format,
        nodeId,
        nodeLabel: node.label,
        dimension: selected.dimension,
      });
    }
    return result;
  }

  private diagnosticInfo(state = this.readDiagnosticState()): DiagnosticInfo {
    if (!state) return {
      state: null, placement: null, next: null, currentProblem: null,
      lastResult: null, lastAnsweredProblem: null, availableProbeCount: this.diagnosticCandidates().size,
    };
    const candidates = this.diagnosticCandidates();
    const currentGraph = SEED_GRAPH;
    const ledger = this.store.getEvidenceLedger();
    const next = nextProbe(currentGraph, state, ledger);
    const lastResult = state.results[state.results.length - 1] ?? null;
    const lastProbe = lastResult ? state.probes.find((probe) => probe.id === lastResult.probeId) : null;
    const lastAnsweredProblem = lastProbe ? candidates.get(lastProbe.id) ?? null : null;
    return {
      state,
      placement: diagnosticPlacement(currentGraph, state, ledger),
      next,
      currentProblem: next ? candidates.get(next.probe.id) ?? null : null,
      lastResult,
      lastAnsweredProblem,
      availableProbeCount: candidates.size,
    };
  }

  async getDiagnostic(): Promise<DiagnosticInfo> {
    return this.diagnosticInfo();
  }

  async startDiagnostic(maxProbes = 12): Promise<DiagnosticInfo> {
    if (!Number.isInteger(maxProbes) || maxProbes < 1 || maxProbes > 40) {
      throw new Error('Choose a diagnostic budget between 1 and 40 probes.');
    }
    const candidates = this.diagnosticCandidates();
    if (candidates.size === 0) throw new Error('No qualified, single-concept diagnostic problems are available yet.');
    const probes: DiagnosticProbe[] = [...candidates.entries()].map(([id, problem]) => ({
      id, nodeId: problem.nodeId, dimension: problem.dimension,
    }));
    const state = createDiagnostic(SEED_GRAPH, randomUUID(), probes, { maxProbes });
    this.store.setSetting('diagnosticState', JSON.stringify(state));
    return this.diagnosticInfo(state);
  }

  async submitDiagnosticResult(
    probeId: string,
    outcome: ProbeOutcome,
    assistance: AssistanceLevel,
  ): Promise<DiagnosticInfo> {
    if (!['success', 'partial', 'failure'].includes(outcome)) throw new Error('Choose a valid diagnostic outcome.');
    if (!['none', 'hint', 'worked_example', 'solution'].includes(assistance)) {
      throw new Error('Choose a valid assistance level.');
    }
    const state = this.readDiagnosticState();
    if (!state) throw new Error('Start a diagnostic before submitting a result.');
    const next = nextProbe(SEED_GRAPH, state, this.store.getEvidenceLedger());
    if (!next || next.probe.id !== probeId) throw new Error('This is no longer the current diagnostic problem.');
    const updated = recordResult(state, {
      probeId, outcome, assistance, answeredAt: this.now().toISOString(),
    });
    const observations = toEvidence(updated).slice(-1);
    const ledger = this.store.getEvidenceLedger();
    const fresh = observations.filter((item) => !ledger.observations.some((existing) => existing.id === item.id));
    if (fresh.length) this.store.appendEvidenceBatch(fresh);
    this.store.setSetting('diagnosticState', JSON.stringify(updated));
    return this.diagnosticInfo(updated);
  }

  async cancelDiagnostic(): Promise<DiagnosticInfo> {
    this.store.setSetting('diagnosticState', '');
    return this.diagnosticInfo(null);
  }

  private readCoverageAliases(): CoverageAliases {
    const raw = this.store.getSetting('coverageAliases');
    if (!raw) return {};
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected an alias object.');
      return parsed as CoverageAliases;
    } catch {
      throw new Error('Saved coverage aliases are invalid. Review or clear the coverageAliases setting before continuing.');
    }
  }

  private coverageTaxonomy(): CoverageTaxonomy {
    return {
      categories: taxonomyJson.categories.map((category) => ({
        id: category.id,
        name: category.name,
        subtopics: category.subtopics,
      })),
    };
  }

  async getCoverage(): Promise<CoverageInfo> {
    const aliases = this.readCoverageAliases();
    const problems = this.store.allProblems().map((problem) => ({
      id: problem.id,
      topics: problem.topics ?? [],
      techniques: problem.techniques.map((id) => this.techniqueLabel(id)),
      profile: problem.profile ? {
        skills: problem.profile.skills ?? [],
        prerequisites: problem.profile.prerequisites ?? [],
      } : null,
    }));
    const taxonomy = this.coverageTaxonomy();
    return { report: buildCorpusCoverage(taxonomy, problems, aliases), taxonomy, aliases };
  }

  async setCoverageAlias(
    field: 'topic' | 'skill' | 'technique',
    label: string,
    categoryId: string,
    subtopic: string,
  ): Promise<CoverageInfo> {
    if (!['topic', 'skill', 'technique'].includes(field)) throw new Error('Choose a valid label field.');
    const alias = label.trim();
    if (!alias) throw new Error('An unmapped label is required.');
    const category = taxonomyJson.categories.find((item) => item.id === categoryId);
    if (!category) throw new Error('Choose a valid taxonomy category.');
    const isTechniques = category.id === 'techniques';
    if ((field === 'technique') !== isTechniques) {
      throw new Error(field === 'technique'
        ? 'Technique labels must map to the Techniques category.'
        : 'Topic and skill labels must map to a subject category, not Techniques.');
    }
    const canonicalSubtopic = category.subtopics.find(
      (item) => normalizeCoverageLabel(item) === normalizeCoverageLabel(subtopic),
    );
    if (!canonicalSubtopic) throw new Error('Choose a subtopic that belongs to the selected category.');

    const aliases = this.readCoverageAliases();
    const prefix = `${field}:`;
    const normalized = normalizeCoverageLabel(alias);
    const existing = Object.entries(aliases).find(([key]) =>
      key.toLowerCase().startsWith(prefix) && normalizeCoverageLabel(key.slice(prefix.length)) === normalized,
    );
    if (existing) {
      const value = existing[1];
      const existingTarget = typeof value === 'string'
        ? normalizeCoverageLabel(value)
        : `${value.categoryId}\\u0000${normalizeCoverageLabel(value.subtopic)}`;
      const requestedTarget = `${categoryId}\\u0000${normalizeCoverageLabel(canonicalSubtopic)}`;
      if (existingTarget !== requestedTarget) {
        throw new Error('This label already has a different reviewed mapping. Remove it before assigning another target.');
      }
    }
    aliases[`${field}:${alias}`] = { categoryId, subtopic: canonicalSubtopic };
    this.store.setSetting('coverageAliases', JSON.stringify(aliases));
    return this.getCoverage();
  }

  async removeCoverageAlias(field: 'topic' | 'skill' | 'technique', label: string): Promise<CoverageInfo> {
    if (!['topic', 'skill', 'technique'].includes(field)) throw new Error('Choose a valid label field.');
    const aliases = this.readCoverageAliases();
    const prefix = `${field}:`;
    const normalized = normalizeCoverageLabel(label);
    for (const key of Object.keys(aliases)) {
      const fieldScoped = key.toLowerCase().startsWith(prefix) &&
        normalizeCoverageLabel(key.slice(prefix.length)) === normalized;
      const global = !/^(topic|skill|technique):/i.test(key) && normalizeCoverageLabel(key) === normalized;
      if (fieldScoped || global) delete aliases[key];
    }
    this.store.setSetting('coverageAliases', JSON.stringify(aliases));
    return this.getCoverage();
  }

  private readDiagnosticState(): DiagnosticState | null {
    const raw = this.store.getSetting('diagnosticState');
    if (!raw) return null;
    try {
      const state = JSON.parse(raw) as DiagnosticState;
      if (state.version !== 1 || !state.id || !Array.isArray(state.probes) || !Array.isArray(state.results)) {
        throw new Error('Invalid diagnostic state shape.');
      }
      return state;
    } catch {
      throw new Error('Saved diagnostic state is invalid. Cancel or clear the diagnostic state before continuing.');
    }
  }

  private diagnosticProbes(): DiagnosticProbe[] {
    const ledger = this.store.getEvidenceLedger();
    const usedTasks = new Set(ledger.observations.map((item) => item.taskId));
    const byNode = new Map<string, Array<{ problem: Problem; dimension: CapabilityDimension }>>();
    for (const problem of this.eligiblePoolProblems()) {
      const nodes = canonicalEvidenceNodes(problem);
      if (nodes.length !== 1 || usedTasks.has(problem.id)) continue;
      const dimension = diagnosticDimensionForFormat(problem.format ?? inferExerciseFormat(problem));
      const candidates = byNode.get(nodes[0]) ?? [];
      candidates.push({ problem, dimension });
      byNode.set(nodes[0], candidates);
    }

    const dimensionCounts = new Map<CapabilityDimension, number>();
    const probes: DiagnosticProbe[] = [];
    for (const nodeId of [...byNode.keys()].sort((a, b) => {
      const areaA = SEED_GRAPH.nodes.get(a)?.area ?? 'general';
      const areaB = SEED_GRAPH.nodes.get(b)?.area ?? 'general';
      return areaA.localeCompare(areaB) || a.localeCompare(b);
    })) {
      const candidates = byNode.get(nodeId)!;
      candidates.sort((a, b) => {
        const dimensionDifference = (dimensionCounts.get(a.dimension) ?? 0) - (dimensionCounts.get(b.dimension) ?? 0);
        if (dimensionDifference) return dimensionDifference;
        const effort = (problem: Problem) => {
          const estimate = problem.profileVector?.estimatedEffortMinutes;
          return estimate?.value !== null && estimate?.value !== undefined &&
            estimate.confidence !== null && estimate.confidence >= 0.7 && estimate.source !== 'unknown'
            ? estimate.value : Number.POSITIVE_INFINITY;
        };
        return effort(a.problem) - effort(b.problem) || a.problem.id.localeCompare(b.problem.id);
      });
      const chosen = candidates[0];
      probes.push({ id: chosen.problem.id, nodeId, dimension: chosen.dimension });
      dimensionCounts.set(chosen.dimension, (dimensionCounts.get(chosen.dimension) ?? 0) + 1);
    }
    return probes;
  }

  private diagnosticProblem(problem: Problem, probe: DiagnosticProbe): DiagnosticProblem {
    return {
      id: problem.id,
      book: problem.book,
      number: problem.number,
      statement: problem.statement,
      solution: problem.solution,
      format: problem.format ?? inferExerciseFormat(problem),
      nodeId: probe.nodeId,
      nodeLabel: SEED_GRAPH.nodes.get(probe.nodeId)?.label ?? probe.nodeId,
      dimension: probe.dimension,
    };
  }

  async getDiagnostic(): Promise<DiagnosticInfo> {
    const state = this.readDiagnosticState();
    const ledger = this.store.getEvidenceLedger();
    const next = state ? nextProbe(SEED_GRAPH, state, ledger) : null;
    let placement = state ? diagnosticPlacement(SEED_GRAPH, state, ledger) : null;
    if (state && placement && !next && state.results.length < state.maxProbes) {
      placement = { ...placement, status: 'complete', probesRemaining: 0 };
    }
    const currentProbe = next?.probe;
    const currentProblem = currentProbe
      ? (() => {
          const problem = this.store.getProblem(currentProbe.id);
          return problem ? this.diagnosticProblem(problem, currentProbe) : null;
        })()
      : null;
    const lastResult = state?.results.at(-1) ?? null;
    const lastProbe = lastResult ? state?.probes.find((probe) => probe.id === lastResult.probeId) : undefined;
    const lastProblem = lastProbe ? this.store.getProblem(lastProbe.id) : null;
    const lastAnsweredProblem = lastProblem && lastProbe
      ? this.diagnosticProblem(lastProblem, lastProbe)
      : null;
    return {
      state,
      placement,
      next,
      currentProblem,
      lastResult,
      lastAnsweredProblem,
      availableProbeCount: state?.probes.length ?? this.diagnosticProbes().length,
    };
  }

  async startDiagnostic(maxProbes = 12): Promise<DiagnosticInfo> {
    if (!Number.isInteger(maxProbes) || maxProbes < 1 || maxProbes > 100) {
      throw new Error('Diagnostic probe budget must be an integer between 1 and 100.');
    }
    const probes = this.diagnosticProbes();
    if (!probes.length) {
      throw new Error('No qualified, unseen, single-concept problems are available for diagnostic placement. Add or admit more suitable exercises first.');
    }
    const state = createDiagnostic(SEED_GRAPH, randomUUID(), probes, { maxProbes });
    this.store.setSetting('diagnosticState', JSON.stringify(state));
    return this.getDiagnostic();
  }

  async submitDiagnosticResult(
    probeId: string,
    outcome: ProbeOutcome,
    assistance: AssistanceLevel,
  ): Promise<DiagnosticInfo> {
    const state = this.readDiagnosticState();
    if (!state) throw new Error('Start a diagnostic before submitting a result.');
    const updated = recordResult(state, {
      probeId,
      outcome,
      assistance,
      answeredAt: this.now().toISOString(),
    });
    const evidence = toEvidence(updated).at(-1);
    if (!evidence) throw new Error('The diagnostic result did not produce an evidence observation.');
    const ledger = this.store.getEvidenceLedger();
    if (!ledger.observations.some((item) => item.id === evidence.id)) {
      this.store.appendEvidenceBatch([evidence]);
    }
    this.store.setSetting('diagnosticState', JSON.stringify(updated));
    return this.getDiagnostic();
  }

  async cancelDiagnostic(): Promise<DiagnosticInfo> {
    this.store.setSetting('diagnosticState', '');
    return this.getDiagnostic();
  }

  async listProblems(): Promise<ProblemSummary[]> {
    return this.store.allProblems().map((p) => this.summarize(p));
  }
  async addProblem(np: NewProblem): Promise<ProblemSummary> {
    const book = np.book.trim();
    const number = np.number.trim();
    const statement = np.statement.trim();
    if (!book || !number || !statement) throw new Error('Book, number and statement are required.');
    const known = new Set(this.subjects().flatMap((subject) => subject.techniques.map((t) => t.id)));
    if (np.techniques.length === 0 || !np.techniques.every((t) => known.has(t)) || !this.techniquesShareSubject(np.techniques)) throw new Error('Pick techniques from one subject only.');
    const solution = np.solution && np.solution.trim() ? np.solution.trim() : null;
    const subjectId = this.subjectForTechnique(np.techniques[0])!.id;
    const slice = this.manualSlice(subjectId, book);
    const format = np.format ?? inferExerciseFormat({ format: np.format, statement, profile: np.profile ?? null });
    const p: Problem = {
      id: randomUUID(), book, number, statement, solution, trust: solution ? 'book' : 'none', techniques: np.techniques,
      difficulty: Math.min(5, Math.max(1, Math.round(np.difficulty))), createdAt: this.now().toISOString(), profile: np.profile ?? null, sliceId: slice.id,
      format,
      topics: np.topics?.length ? np.topics : undefined,
      canonicalKey: canonicalStatementKey(statement),
      templateGroup: np.templateGroup ?? null,
      sources: [{ book, section: 'Manual entries', number }],
      solutionProvenance: np.solutionProvenance ?? null,
      independentVerification: np.independentVerification ?? null,
      solutionAssistance: np.solutionAssistance ?? [],
    };
    this.store.insertProblem(p);
    return this.summarize(p);
  }
  async deleteProblem(id: string): Promise<void> {
    this.store.deleteProblem(id);
    this.activateNextQueuedSlice();
  }

  // ---- PDF & JSON import ----
  private importer(): PdfImporter {
    if (!this.deps.importer) throw new Error('Import is not available.');
    return this.deps.importer;
  }
  async pickPdf(): Promise<PickedPdf | null> {
    return this.importer().pickPdf();
  }
  async previewImport(req: ImportRequest): Promise<ImportPreview> {
    return this.importer().preview(req);
  }

  async previewProblemJson(raw: string): Promise<ProblemFilePreview> {
    const pack = parseProblemFile(raw, this.subjects());
    return {
      book: pack.book, subjectId: pack.subjectId,
      subjectLabel: this.subjects().find((subject) => subject.id === pack.subjectId)?.label ?? pack.subjectId,
      section: pack.section, problems: pack.problems,
    };
  }

  async commitProblemJson(raw: string): Promise<ImportCommitResult> {
    const pack = parseProblemFile(raw, this.subjects());
    const existingProblems = this.store.allProblems();
    const existingByBook = new Set(
      existingProblems
        .filter((problem) => problem.book.trim().toLowerCase() === pack.book.toLowerCase())
        .map((problem) => normalizeNumber(problem.number)),
    );

    const fresh: NewProblem[] = [];
    let skipped = 0;
    let mergedSources = 0;

    for (const problem of pack.problems) {
      if (existingByBook.has(normalizeNumber(problem.number))) {
        skipped++;
        continue;
      }
      const dup = findDuplicateProblem(problem.statement, existingProblems);
      if (dup) {
        const nextSources = mergeProblemSources(problemSources(dup), {
          book: pack.book,
          section: pack.section,
          number: problem.number,
        });
        this.store.updateProblemSources(dup.id, nextSources);
        dup.sources = nextSources;
        const sameOrMissingSolution = !!problem.solution &&
          (!dup.solution || dup.solution.trim() === problem.solution.trim());
        if (sameOrMissingSolution && problem.solutionProvenance && !dup.solutionProvenance) {
          const solution = dup.solution ?? problem.solution;
          this.store.updateProblemSolutionEvidence(
            dup.id, solution, problem.solutionProvenance,
            problem.independentVerification ?? dup.independentVerification ?? null,
            problem.solutionAssistance?.length ? problem.solutionAssistance : dup.solutionAssistance ?? [],
          );
          dup.solution = solution;
          dup.solutionProvenance = problem.solutionProvenance;
          dup.independentVerification = problem.independentVerification ?? null;
          dup.solutionAssistance = problem.solutionAssistance ?? [];
        }
        skipped++;
        mergedSources++;
        continue;
      }
      fresh.push(problem);
    }

    if (fresh.length === 0) return { added: 0, skipped, mergedSources, sliceId: null, sliceStatus: null };
    const slice = this.createSlice(pack.subjectId, pack.book, pack.section);
    const now = this.now().toISOString();
    const problems: Problem[] = fresh.map((problem) => ({
      ...problem,
      id: randomUUID(),
      trust: problem.solution ? 'book' : 'none',
      createdAt: now,
      sliceId: slice.id,
      format: problem.format ?? inferExerciseFormat({ format: problem.format, statement: problem.statement, profile: problem.profile ?? null }),
      canonicalKey: canonicalStatementKey(problem.statement),
      sources: [{ book: pack.book, section: pack.section, number: problem.number }],
    }));
    this.store.db.transaction(() => problems.forEach((problem) => this.store.insertProblem(problem)))();
    return { added: problems.length, skipped, mergedSources, sliceId: slice.id, sliceStatus: slice.status };
  }

  /** Add reviewed problems in one transaction. Problems whose number is already in the book are skipped. */
  async commitImport(book: string, items: NewProblem[], section = 'Imported section'): Promise<ImportCommitResult> {
    const b = book.trim();
    if (!b) throw new Error('Book name is required.');
    if (items.length === 0) throw new Error('Nothing selected to add.');
    if (items.length > MAX_PROBLEMS_PER_IMPORT) throw new Error(`At most ${MAX_PROBLEMS_PER_IMPORT} problems per import.`);
    const known = new Set(this.subjects().flatMap((subject) => subject.techniques.map((t) => t.id)));
    const existingByNumber = new Map(
      this.store.allProblems()
        .filter((p) => p.book.trim().toLowerCase() === b.toLowerCase())
        .map((p) => [normalizeNumber(p.number), p] as const),
    );
    const have = new Set(existingByNumber.keys());
    const cleanSection = section.trim() || 'Imported section';
    const toAdd: Problem[] = [];
    let firstSubjectId: string | null = null;
    let skipped = 0;
    for (const it of items) {
      const number = it.number.trim();
      const statement = it.statement.trim();
      if (!number || !statement) throw new Error('Every problem needs a number and a statement.');
      if (it.techniques.length === 0 || !it.techniques.every((t) => known.has(t)) || !this.techniquesShareSubject(it.techniques)) throw new Error(`Problem ${number}: pick techniques from one subject.`);
      const itemSubjectId = this.subjectForTechnique(it.techniques[0])!.id;
      if (firstSubjectId && firstSubjectId !== itemSubjectId) throw new Error('An import must contain problems from one subject.');
      firstSubjectId = itemSubjectId;
      const key = normalizeNumber(number);
      if (have.has(key)) {
        const existing = existingByNumber.get(key);
        const incomingSolution = it.solution?.trim() || null;
        if (existing && canonicalStatementKey(existing.statement) === canonicalStatementKey(statement) &&
            incomingSolution && it.solutionProvenance &&
            (!existing.solution || existing.solution.trim() === incomingSolution) && !existing.solutionProvenance) {
          const solution = existing.solution ?? incomingSolution;
          this.store.updateProblemSolutionEvidence(
            existing.id, solution, it.solutionProvenance,
            it.independentVerification ?? existing.independentVerification ?? null,
            it.solutionAssistance?.length ? it.solutionAssistance : existing.solutionAssistance ?? [],
          );
        }
        skipped++;
        continue;
      }
      have.add(key);
      const solution = it.solution && it.solution.trim() ? it.solution.trim() : null;
      toAdd.push({
        id: randomUUID(), book: b, number, statement, solution, trust: solution ? 'book' : 'none', techniques: it.techniques,
        difficulty: Math.min(5, Math.max(1, Math.round(it.difficulty))), createdAt: this.now().toISOString(), profile: it.profile ?? null,
        format: it.format ?? inferExerciseFormat({ format: it.format, statement, profile: it.profile ?? null }),
        topics: it.topics?.length ? it.topics : undefined,
        canonicalKey: canonicalStatementKey(statement),
        templateGroup: it.templateGroup ?? null,
        sources: [{ book: b, section: cleanSection, number }],
        solutionProvenance: it.solutionProvenance ?? null,
        independentVerification: it.independentVerification ?? null,
        solutionAssistance: it.solutionAssistance ?? [],
      });
    }
    if (toAdd.length === 0) return { added: 0, skipped, sliceId: null, sliceStatus: null };
    if (!firstSubjectId) throw new Error('An import must contain problems from one subject.');
    const slice = this.createSlice(firstSubjectId, b, cleanSection);
    for (const problem of toAdd) problem.sliceId = slice.id;
    this.store.db.transaction(() => toAdd.forEach((p) => this.store.insertProblem(p)))();
    return { added: toAdd.length, skipped, sliceId: slice.id, sliceStatus: slice.status };
  }

  // ---- today's session ----
  private async budget(): Promise<number> {
    return (await this.getSettings()).budgetMinutes;
  }

  private eligiblePoolProblems(): Problem[] {
    const slices = this.store.listSlices();
    const activeSliceIds = new Set(slices.filter((slice) => slice.status === 'active').map((slice) => slice.id));
    const stableSliceIds = new Set(slices.filter((slice) => slice.status === 'stable').map((slice) => slice.id));
    const states = this.store.allStates();
    return this.store.allProblems().filter((problem) => {
      if (assessCorpusAdmission(problem).status !== 'qualified') return false;
      if (!problem.sliceId) return false;
      if (activeSliceIds.has(problem.sliceId)) return true;
      return stableSliceIds.has(problem.sliceId) && (states.get(problem.id)?.attempts ?? 0) > 0;
    });
  }


  private eligibleCandidateProblems(): Problem[] {
    const slices = this.store.listSlices();
    const activeSliceIds = new Set(slices.filter((slice) => slice.status === 'active').map((slice) => slice.id));
    const stableSliceIds = new Set(slices.filter((slice) => slice.status === 'stable').map((slice) => slice.id));
    const states = this.store.allStates();
    return this.store.allProblems().filter((problem) => {
      if (assessCorpusAdmission(problem).status !== 'candidate') return false;
      if (!problem.sliceId) return false;
      if (activeSliceIds.has(problem.sliceId)) return true;
      return stableSliceIds.has(problem.sliceId) && (states.get(problem.id)?.attempts ?? 0) > 0;
    });
  }

  private isProblemInEligiblePool(problem: Problem | null, allowCandidate = false): boolean {
    if (!problem) return false;
    const admission = assessCorpusAdmission(problem).status;
    if (admission === 'blocked' || (admission !== 'qualified' && !allowCandidate)) return false;
    if (!problem.sliceId) return false;
    const slice = this.store.getSlice(problem.sliceId);
    if (!slice) return false;
    if (slice.status === 'active') return true;
    return slice.status === 'stable' && (this.store.getState(problem.id)?.attempts ?? 0) > 0;
  }

  /** Build task metadata for all history, but mark only qualified, prerequisite-ready problems selectable. */
  private assessmentTasks(allProblems: Problem[], eligibleProblems: Problem[]): AssessmentTask[] {
    const labelFor = (id: string) => this.techniqueLabel(id);
    const corpusIndex = buildCorpusConceptIndex(eligibleProblems, labelFor, SEED_GRAPH);
    const mastery = buildLearnerConceptMastery(
      eligibleProblems, this.store.allStates(), this.store.allSkills(), labelFor, SEED_GRAPH,
    );
    const eligibleIds = new Set(eligibleProblems
      .filter((problem) => prerequisiteStatus(problem, corpusIndex, mastery, SEED_GRAPH, labelFor).unmet.length === 0)
      .map((problem) => problem.id));
    return allProblems.map((problem) => ({
      id: problem.id,
      nodeIds: canonicalEvidenceNodes(problem),
      ...(problem.templateGroup ? { templateGroup: problem.templateGroup } : {}),
      format: inferExerciseFormat(problem),
      eligible: eligibleIds.has(problem.id),
    }));
  }

  private async ensureSession(): Promise<{ date: string; queue: QueueItem[]; switched: boolean; mix: SessionMixSummary }> {
    const now = this.now();
    const date = localDate(now);
    const attempts = this.store.attemptsOn(date);
    const existing = this.store.getSession(date);
    // Until the first attempt starts, the queue is rebuilt so newly added problems show up. The seed keeps it stable.
    if (existing && attempts.length > 0) {
      return {
        date,
        queue: existing.queue,
        switched: existing.switched,
        mix: existing.mix ?? this.deriveMix(existing.queue),
      };
    }
    const coreProblems = this.eligiblePoolProblems();
    // Candidates are a separate fallback, used only when there is no eligible qualified-core material.
    const candidateOnly = coreProblems.length === 0;
    const problems = candidateOnly ? this.eligibleCandidateProblems() : coreProblems;
    const portfolio = buildPortfolioQueue({
      problems,
      states: this.store.allStates(),
      skills: this.store.allSkills(),
      now,
      budgetMinutes: await this.budget(),
      rng: seeded(`${date}:${problems.length}`),
      attemptedToday: new Set(),
      labelFor: (id) => this.techniqueLabel(id),
      learnerEvidence: this.store.getEvidenceLedger(),
    });
    let queue: QueueItem[] = candidateOnly ? portfolio.queue.map((item) => {
      const problem = this.store.getProblem(item.problemId);
      const decision = problem ? assessCorpusAdmission(problem) : null;
      return {
        ...item,
        candidate: true,
        reason: {
          summary: 'Candidate practice — not admitted to the qualified core.',
          reasons: [
            ...(decision?.reasons ?? ['Problem is not in the qualified corpus.']),
            ...(item.reason?.reasons ?? []),
          ],
          topics: item.reason?.topics ?? (problem ? problemTopics(problem) : []),
          format: item.reason?.format ?? (problem ? inferExerciseFormat(problem) : 'full_proof'),
          prerequisitesMet: item.reason?.prerequisitesMet ?? true,
        },
      };
    }) : portfolio.queue;

    if (!candidateOnly && problems.length > 0) {
      const ledger = this.store.getEvidenceLedger();
      // Generic proof grading currently verifies execution. Other dimensions remain
      // visible in progress, but are not scheduled for cold checks until they have
      // dimension-specific success signals.
      const executionLedger = {
        version: 1 as const,
        observations: ledger.observations.filter((item) => item.dimension === 'execution'),
      };
      const tasks = this.assessmentTasks(this.store.allProblems(), problems);
      const plans = planAssessments(executionLedger, SEED_GRAPH, tasks, now.toISOString(), { max: 50 })
        .filter((plan) => plan.dimension === 'execution' && plan.task)
        .slice(0, Math.min(2, Math.max(1, portfolio.queue.length)));
      const assessmentItems: QueueItem[] = plans.map((plan) => {
        const problem = this.store.getProblem(plan.task!.id)!;
        const label = SEED_GRAPH.nodes.get(plan.nodeId)?.label ?? plan.nodeId;
        const summary = plan.kind === 'retention'
          ? `Cold retention check: ${label}.`
          : plan.kind === 'transfer_near'
            ? `Near-transfer check: ${label}.`
            : `Far-transfer check: ${label}.`;
        return {
          problemId: plan.task!.id,
          kind: plan.kind === 'retention' ? 'review' : 'stretch',
          mode: 'cold',
          assessment: {
            kind: plan.kind,
            nodeId: plan.nodeId,
            dimension: plan.dimension,
            ...(plan.kind === 'transfer_near' ? { scope: 'near' as const } :
              plan.kind === 'transfer_far' ? { scope: 'far' as const } : {}),
          },
          reason: {
            summary,
            reasons: [...plan.reasons, ...(plan.weaker ? ['This is a repeated task, so the retention evidence is weaker.'] : [])],
            topics: problemTopics(problem),
            format: inferExerciseFormat(problem),
            prerequisitesMet: true,
          },
        };
      });
      const assessmentIds = new Set(assessmentItems.map((item) => item.problemId));
      queue = [...assessmentItems, ...queue.filter((item) => !assessmentIds.has(item.problemId))]
        .slice(0, Math.max(queue.length, assessmentItems.length));
    }
    const mix = this.deriveMix(queue, portfolio.mix.gatedCount);
    this.store.putSession(date, queue, false, mix);
    return { date, queue, switched: false, mix };
  }

  private deriveMix(queue: QueueItem[], gatedCount = 0): SessionMixSummary {
    const topics = new Set<string>();
    const formats = new Set<ExerciseFormat>();
    for (const item of queue) {
      const p = this.store.getProblem(item.problemId);
      if (!p) continue;
      for (const t of problemTopics(p)) topics.add(t);
      formats.add(item.reason?.format ?? inferExerciseFormat(p));
    }
    return { topics: [...topics], formats: [...formats], gatedCount };
  }

  private remaining(queue: QueueItem[], attempts: AttemptRow[]): QueueItem[] {
    const done = new Set(attempts.filter((a) => a.phase === 'done').map(itemKey));
    return queue.filter((i) => !done.has(itemKey(i)) && this.isProblemInEligiblePool(this.store.getProblem(i.problemId), i.candidate === true));
  }

  private label(i: QueueItem): string {
    const p = this.store.getProblem(i.problemId);
    return p ? `${p.book} ${p.number}` : 'Unknown problem';
  }

  private fallbackReason(p: Problem, item: QueueItem): QueueSelectionReason {
    const format = inferExerciseFormat(p);
    return {
      summary: item.mode === 'worked_example'
        ? 'Worked example from an earlier miss.'
        : `Scheduled ${item.kind} item in ${this.techniqueLabel(p.techniques[0] ?? '')}.`,
      reasons: [`Mode: ${item.mode}`],
      topics: problemTopics(p),
      format,
      prerequisitesMet: true,
    };
  }

  async today(): Promise<TodayInfo> {
    const s = await this.ensureSession();
    const attempts = this.store.attemptsOn(s.date);
    const rem = this.remaining(s.queue, attempts);
    const inProgress = attempts.some((a) => a.phase !== 'done');
    const minutesUsed = attempts.reduce((t, a) => t + a.activeSeconds, 0) / 60;
    const budgetMinutes = await this.budget();
    const graded = this.store.recentFinished(20).filter((a) => a.calibration !== null);
    const evidenceLedger = this.store.getEvidenceLedger();
    const capabilitySummaries = summarizeEvidence(evidenceLedger);
    const assessmentByKey = new Map(assessmentReport(evidenceLedger, this.now().toISOString())
      .map((item) => [`${item.nodeId}::${item.dimension}`, item] as const));
    const capabilityProgress = capabilitySummaries.map((summary) => {
      const assessment = assessmentByKey.get(`${summary.nodeId}::${summary.dimension}`);
      return {
        ...summary,
        retention: assessment?.retention ?? {
          nodeId: summary.nodeId, dimension: summary.dimension, stage: 'not_ready' as const,
          dueAt: null, overdueDays: 0, retainedSuccesses: 0,
          reason: 'No successful independent work yet, so there is nothing to retain.',
        },
        transfer: assessment?.transfer ?? 'none' as const,
        transferFailures: assessment?.transferFailures ?? 0,
        nextStep: assessment?.nextStep ?? 'Needs more independent work on distinct tasks.',
      };
    });
    const upcoming: UpcomingItem[] = rem.slice(0, 3).map((i) => {
      const p = this.store.getProblem(i.problemId);
      const format = p ? (i.reason?.format ?? inferExerciseFormat(p)) : 'full_proof';
      const topics = p ? problemTopics(p) : [];
      const reason = i.reason ?? (p ? this.fallbackReason(p, i) : undefined);
      return { problemId: i.problemId, label: this.label(i), kind: i.kind, mode: i.mode, format, topics, reason };
    });
    return {
      budgetMinutes,
      minutesUsed: Math.round(minutesUsed * 10) / 10,
      itemsDone: attempts.filter((a) => a.phase === 'done').length,
      itemsRemaining: rem.length,
      inProgress,
      done: !inProgress && sessionDone({ minutesUsed, budgetMinutes, remainingItems: rem.length }),
      workedExampleMode: s.switched,
      upcoming,
      sessionMix: s.mix,
      problemCount: this.store.allProblems().length,
      skills: [...this.store.allSkills().values()].sort((a, b) => a.technique.localeCompare(b.technique)),
      overconfidenceRate: graded.length ? graded.filter((a) => a.calibration === 'overconfident').length / graded.length : null,
      capabilityProgress,
    };
  }

  // ---- attempts ----
  private attempt(id: string): AttemptRow {
    const a = this.store.getAttempt(id);
    if (!a) throw new Error('Unknown attempt.');
    return a;
  }

  private touch(a: AttemptRow, now: Date): void {
    const gap = Math.max(0, (now.getTime() - new Date(a.lastProgressAt).getTime()) / 1000);
    a.activeSeconds += Math.min(gap, MAX_ACTIVE_GAP_SECONDS);
    a.lastProgressAt = now.toISOString();
  }

  private sys(a: AttemptRow, content: string): void {
    this.store.addMessage(a.id, { role: 'system', content, ts: this.now().toISOString() });
  }

  private summary(): string {
    const recent = this.store.recentFinished(8).map((r) => ({
      technique: this.store.getProblem(r.problemId)?.techniques[0] ?? '',
      outcome: r.outcome as Outcome,
      errorType: r.errorType,
    }));
    return learnerSummary([...this.store.allSkills().values()], recent.filter((r) => r.outcome), (id) => this.techniqueLabel(id));
  }

  private async askTutor(a: AttemptRow, extraUser?: string): Promise<void> {
    const problem = this.store.getProblem(a.problemId)!;
    if (!this.deps.hasApiKey()) {
      this.sys(a, 'The tutor is offline: no API key is set. You can still write your solution and grade yourself.');
      return;
    }
    let msgs = this.store
      .messages(a.id)
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant', content: m.content }));
    if (extraUser) msgs.push({ role: 'user', content: extraUser });
    msgs = msgs.slice(-24);
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    if (msgs.length === 0) msgs = [{ role: 'user', content: "Let's begin." }];
    const system = buildTutorSystem({
      problem, hintLevel: a.hintLevel, mode: a.mode,
      plan: a.planTechnique ? { technique: a.planTechnique, text: a.planText ?? '' } : null,
      learnerSummary: this.summary(),
      subjectLabel: this.subjectForTechnique(problem.techniques[0] ?? '')?.label ?? 'mathematics',
      techniqueLabel: (id) => this.techniqueLabel(id),
    });
    try {
      const reply = await this.deps.llm({ system, messages: msgs, maxTokens: 600 });
      this.store.addMessage(a.id, { role: 'tutor', content: reply.trim(), ts: this.now().toISOString() });
    } catch (e) {
      this.sys(a, `The tutor could not answer: ${(e as Error).message}`);
    }
  }

  private async view(a: AttemptRow): Promise<AttemptView> {
    const p = this.store.getProblem(a.problemId)!;
    const settings = await this.getSettings();
    const reveal = a.hintLevel >= 4 || a.phase === 'judged' || a.phase === 'done';
    const session = this.store.getSession(a.sessionDate);
    const queued = session?.queue.find((item) => item.problemId === a.problemId && item.mode === a.mode);
    const format = inferExerciseFormat(p);
    const topics = problemTopics(p);
    return {
      id: a.id,
      problem: {
        id: p.id, book: p.book, number: p.number, statement: p.statement, techniques: p.techniques, difficulty: p.difficulty,
        subjectId: this.subjectForTechnique(p.techniques[0] ?? '')?.id ?? 'abstract_algebra',
        availableTechniques: this.techniquesForSubject(this.subjectForTechnique(p.techniques[0] ?? '')?.id ?? 'abstract_algebra'),
        format,
        topics,
      },
      kind: a.kind, mode: a.mode, phase: a.phase, hintLevel: a.hintLevel, maxHintLevel: p.solution ? 4 : 3,
      plan: a.planTechnique ? { technique: a.planTechnique, text: a.planText ?? '' } : null,
      messages: this.store.messages(a.id), startedAt: a.startedAt, stuckCapMinutes: settings.stuckCapMinutes,
      referenceSolution: reveal ? p.solution : null, verdict: a.verdict, verdictWithheld: a.verdictWithheld,
      selfGrade: a.selfGrade, tutorOnline: this.deps.hasApiKey(),
      selectionReason: queued?.reason ?? this.fallbackReason(p, { problemId: p.id, kind: a.kind, mode: a.mode }),
    };
  }

  async startAttempt(): Promise<AttemptView | null> {
    const s = await this.ensureSession();
    const attempts = this.store.attemptsOn(s.date);
    const open = attempts.find((a) => a.phase !== 'done');
    if (open) return this.view(open);
    const info = await this.today();
    if (info.done) return null;
    const next = this.remaining(s.queue, attempts)[0];
    if (!next) return null;
    const now = this.now().toISOString();
    const worked = next.mode === 'worked_example';
    const a: AttemptRow = {
      id: randomUUID(), problemId: next.problemId, reviewOf: next.reviewOf ?? null, kind: next.kind, mode: next.mode,
      sessionDate: s.date, startedAt: now, lastProgressAt: now, endedAt: null, activeSeconds: 0, hintLevel: worked ? 4 : 0,
      phase: worked ? 'working' : 'plan', planTechnique: null, planText: null, solutionText: null, selfGrade: null,
      verdict: null, verdictWithheld: null, outcome: null, errorType: null, disputed: false, calibration: null,
    };
    this.store.insertAttempt(a);
    if (worked) {
      this.sys(a, 'Worked example: you missed this one earlier. Follow the solution step by step and try to predict each next step.');
      await this.askTutor(a, "Let's walk through this one together.");
    }
    return this.view(a);
  }

  async submitPlan(attemptId: string, technique: string, text: string): Promise<AttemptView> {
    const a = this.attempt(attemptId);
    if (a.phase !== 'plan') throw new Error('The plan was already submitted.');
    const problem = this.store.getProblem(a.problemId);
    const subject = this.subjectForTechnique(problem?.techniques[0] ?? '');
    if (!subject?.techniques.some((t) => t.id === technique)) throw new Error('Pick a technique from this problem’s subject.');
    if (!text.trim()) throw new Error('Write a one-line plan first.');
    this.touch(a, this.now());
    a.planTechnique = technique;
    a.planText = text.trim();
    a.phase = 'working';
    this.store.addMessage(a.id, { role: 'user', content: `Technique: ${this.techniqueLabel(technique)}\nPlan: ${a.planText}`, ts: this.now().toISOString() });
    this.store.updateAttempt(a);
    await this.askTutor(a);
    return this.view(a);
  }

  async sendMessage(attemptId: string, text: string): Promise<AttemptView> {
    const a = this.attempt(attemptId);
    if (a.phase !== 'working') throw new Error('This attempt is not open for chat.');
    if (!text.trim()) throw new Error('Write a message first.');
    this.touch(a, this.now());
    this.store.addMessage(a.id, { role: 'user', content: text.trim(), ts: this.now().toISOString() });
    this.store.updateAttempt(a);
    await this.askTutor(a);
    return this.view(a);
  }

  private async applyHint(a: AttemptRow, level: 1 | 2 | 3 | 4, note?: string): Promise<void> {
    a.hintLevel = level;
    this.touch(a, this.now());
    this.sys(a, `${note ? note + ' ' : ''}Hint level ${level} unlocked: ${HINT_NAMES[level]}.`);
    this.store.updateAttempt(a);
    if (!this.deps.hasApiKey()) {
      const problem = this.store.getProblem(a.problemId)!;
      this.sys(a, level === 4
        ? 'The reference solution is now revealed below.'
        : offlineHint(problem, level as 1 | 2 | 3));
      return;
    }
    await this.askTutor(a, `I'd like a hint at level ${level} (${HINT_NAMES[level]}). Give me exactly that much help and no more.`);
  }

  async requestHint(attemptId: string): Promise<AttemptView> {
    const a = this.attempt(attemptId);
    if (a.phase !== 'working') throw new Error('Hints are only available while you are working.');
    const p = this.store.getProblem(a.problemId)!;
    const next = nextHintLevel(a.hintLevel);
    if (next === null || next > (p.solution ? 4 : 3)) throw new Error('No more hints are available for this problem.');
    await this.applyHint(a, next as 1 | 2 | 3 | 4);
    return this.view(a);
  }

  async pollStuck(attemptId: string): Promise<AttemptView> {
    const a = this.attempt(attemptId);
    if (a.phase === 'working' && a.mode === 'cold') {
      const settings = await this.getSettings();
      const idle = (this.now().getTime() - new Date(a.lastProgressAt).getTime()) / 60000;
      const next = autoEscalate({ minutesSinceProgress: idle, capMinutes: settings.stuckCapMinutes, hintLevel: a.hintLevel });
      const p = this.store.getProblem(a.problemId)!;
      if (next !== null && next <= (p.solution ? 4 : 3)) {
        await this.applyHint(a, next as 1 | 2 | 3, `No progress for ${Math.floor(idle)} minutes, so the hint level was raised.`);
      }
    }
    return this.view(a);
  }

  private async judge(problem: Problem, solution: string): Promise<Verdict> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const reply = await this.deps.llm({ system: JUDGE_SYSTEM, messages: [{ role: 'user', content: buildJudgeUser(problem, solution) }], maxTokens: 2500 });
      const parsed = parseVerdict(reply);
      if (parsed.ok) return capConfidence(parsed.verdict, problem.trust);
    }
    throw new Error('the verdict could not be read');
  }

  async submitSolution(attemptId: string, text: string, selfGrade: Outcome): Promise<AttemptView> {
    const a = this.attempt(attemptId);
    if (a.phase !== 'working' || a.mode !== 'cold') throw new Error('This attempt is not open for a solution.');
    if (!text.trim()) throw new Error('Write your solution first.');
    const p = this.store.getProblem(a.problemId)!;
    this.touch(a, this.now());
    a.solutionText = text.trim();
    a.selfGrade = selfGrade;
    let verdict: Verdict | null = null;
    let withheld: string | null = null;
    if (p.trust === 'none' || !p.solution) {
      withheld = 'This problem has no reference solution, so there is nothing to judge against. Your self-grade stands.';
    } else if (!this.deps.hasApiKey()) {
      withheld = 'The tutor is offline, so there is no verdict. Your self-grade stands.';
    } else {
      try {
        verdict = await this.judge(p, a.solutionText);
        if (!canIssueVerdict(verdict, p.trust)) {
          verdict = null;
          withheld = 'The tutor is not confident enough to judge this one. Compare with the reference solution yourself and grade honestly.';
        }
      } catch (e) {
        withheld = `No verdict: ${(e as Error).message}. Your self-grade stands.`;
      }
    }
    a.verdict = verdict;
    a.verdictWithheld = withheld;
    a.phase = 'judged';
    this.store.updateAttempt(a);
    return this.view(a);
  }

  async finishAttempt(attemptId: string, errorType: ErrorType | null, disputed: boolean): Promise<FinishResult> {
    const a = this.attempt(attemptId);
    const now = this.now();
    const p = this.store.getProblem(a.problemId)!;
    const nothing = { outcome: null, errorType: null, nextAction: null, skillChange: null, nextReview: null, calibration: null, switchedToWorkedExamples: false } as const;

    if (a.mode === 'worked_example') {
      if (a.phase !== 'working') throw new Error('This attempt is already finished.');
      this.touch(a, now);
      a.phase = 'done';
      a.endedAt = now.toISOString();
      this.store.updateAttempt(a);
      const st = this.store.getState(a.problemId);
      if (st) {
        st.mode = 'cold';
        this.store.putState(st);
      }
      return { ...nothing, nextReview: st?.card?.due ?? null, today: await this.today() };
    }

    if (a.phase !== 'judged') throw new Error('Submit your solution before finishing.');
    const holds = a.verdict ? verdictHolds(a.verdict) : null;
    const outcome = finalOutcome({ hintLevel: a.hintLevel, holds, selfGrade: a.selfGrade ?? 'miss' });
    const err: ErrorType | null = outcome === 'hit' ? null : errorType ?? a.verdict?.errorType ?? null;
    const cal = a.selfGrade ? calibration(a.selfGrade, outcome) : null;
    this.touch(a, now);
    a.phase = 'done';
    a.endedAt = now.toISOString();
    a.outcome = outcome;
    a.errorType = err;
    a.disputed = disputed;
    a.calibration = cal;

    // A generic proof verdict measures execution only. Do not infer broad topics,
    // unknown labels, or custom concepts into the canonical learner model.
    let evidenceObservations = [] as ReturnType<typeof recordTutorVerdictEvidence>['observations'];
    const nodeIds = a.verdict && !disputed ? canonicalEvidenceNodes(p) : [];
    // A successful proof demonstrates execution. A failed proof is attributed only
    // to the judge's explicit narrow bottleneck; absent diagnosis means no guess.
    const evidenceDimension = a.verdict?.holds
      ? 'execution'
      : a.verdict?.bottleneck
        ? capabilityDimensionForBottleneck(a.verdict.bottleneck)
        : null;
    const queuedAssessment = this.store.getSession(a.sessionDate)?.queue
      .find((item) => item.problemId === a.problemId && item.mode === a.mode && item.kind === a.kind)?.assessment;
    if (a.verdict && !disputed && nodeIds.length > 0 && queuedAssessment) {
      const assistance = a.hintLevel === 0 ? 'none' : a.hintLevel >= 4 ? 'solution' : 'hint';
      const targetIsExecution = queuedAssessment.dimension === 'execution' && nodeIds.includes(queuedAssessment.nodeId);
      if (targetIsExecution && (a.verdict.holds || evidenceDimension === queuedAssessment.dimension)) {
        const ledger = this.store.getEvidenceLedger();
        const provisional = recordTutorVerdictEvidence({
          ledger, verdict: a.verdict, nodeIds: [queuedAssessment.nodeId],
          dimension: queuedAssessment.dimension, taskId: p.id, attemptId: a.id,
          assistance, occurredAt: now.toISOString(),
        });
        const tasks: AssessmentTask[] = this.store.allProblems().map((problem) => ({
          id: problem.id,
          nodeIds: canonicalEvidenceNodes(problem),
          ...(problem.templateGroup ? { templateGroup: problem.templateGroup } : {}),
          format: inferExerciseFormat(problem),
        }));
        const task = tasks.find((item) => item.id === p.id)!;
        const built = buildAssessmentEvidence(ledger, tasks, {
          id: provisional.observations[0].id,
          nodeId: queuedAssessment.nodeId,
          dimension: queuedAssessment.dimension,
          task,
          intended: queuedAssessment.kind === 'retention' ? 'retained' : 'transfer',
          scope: queuedAssessment.scope,
          outcome: provisional.outcome as 'success' | 'partial' | 'failure',
          quality: provisional.quality,
          assistance,
          confidence: provisional.confidence,
          occurredAt: now.toISOString(),
          sourceId: a.id,
        });
        evidenceObservations = [built.evidence];
      } else if (evidenceDimension) {
        evidenceObservations = recordTutorVerdictEvidence({
          ledger: this.store.getEvidenceLedger(), verdict: a.verdict, nodeIds,
          dimension: evidenceDimension, taskId: p.id, attemptId: a.id,
          assistance, occurredAt: now.toISOString(),
        }).observations;
      }
    } else if (a.verdict && !disputed && nodeIds.length > 0 && evidenceDimension) {
      const assistance = a.hintLevel === 0 ? 'none' : a.hintLevel >= 4 ? 'solution' : 'hint';
      evidenceObservations = recordTutorVerdictEvidence({
        ledger: this.store.getEvidenceLedger(), verdict: a.verdict, nodeIds,
        dimension: evidenceDimension, taskId: p.id, attemptId: a.id,
        assistance, occurredAt: now.toISOString(),
      }).observations;
    }
    this.store.updateAttemptWithEvidence(a, evidenceObservations);

    const st: ProblemState = this.store.getState(a.problemId) ?? { problemId: a.problemId, card: null, mode: 'cold', lastOutcome: null, lastAttemptAt: null, attempts: 0 };
    st.card = reviewCard(st.card, outcome, now);
    st.mode = outcome === 'miss' ? 'worked_example' : 'cold';
    st.lastOutcome = outcome;
    st.lastAttemptAt = now.toISOString();
    st.attempts += 1;
    this.store.putState(st);
    this.updateSliceProgress(a.problemId);

    if (a.reviewOf) {
      const rs = this.store.getState(a.reviewOf);
      if (rs) {
        rs.card = reviewCard(rs.card, outcome, now);
        this.store.putState(rs);
      }
    }

    let skillChange: FinishResult['skillChange'] = null;
    for (const tech of [...new Set(p.techniques)]) {
      const before = this.store.allSkills().get(tech) ?? newSkill(tech);
      const after = applyOutcome(before, outcome);
      this.store.putSkill(after);
      if (!skillChange && after.level !== before.level) {
        skillChange = { technique: tech, label: this.techniqueLabel(tech), from: before.level, to: after.level };
      }
    }

    // Two misses in a row with the same error type: stop grinding and switch the rest of today to worked examples.
    let switched = false;
    const session = this.store.getSession(a.sessionDate);
    const todayDone = this.store.attemptsOn(a.sessionDate).filter((x) => x.phase === 'done' && x.mode === 'cold' && x.outcome);
    if (session && !session.switched && shouldSwitchToWorkedExamples(todayDone.map((x) => ({ outcome: x.outcome as Outcome, errorType: x.errorType })))) {
      const doneKeys = new Set(this.store.attemptsOn(a.sessionDate).filter((x) => x.phase === 'done').map(itemKey));
      const kept = session.queue.filter((i) => doneKeys.has(itemKey(i)));
      const worked: QueueItem[] = todayDone
        .filter((x) => x.outcome === 'miss')
        .map((x) => ({
          problemId: x.problemId,
          kind: 'review' as const,
          mode: 'worked_example' as const,
          ...(session.queue.some((item) => item.problemId === x.problemId && item.candidate) ? { candidate: true } : {}),
        }))
        .filter((i) => !kept.some((k) => itemKey(k) === itemKey(i)));
      this.store.putSession(a.sessionDate, [...kept, ...worked], true, session.mix);
      switched = true;
    }

    return {
      outcome, errorType: err, nextAction: err ? NEXT_ACTION[err] : null, skillChange, nextReview: st.card?.due ?? null,
      calibration: cal, switchedToWorkedExamples: switched, today: await this.today(),
    };
  }
}
