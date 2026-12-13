/**
 * Diagnostic placement (PT-15).
 *
 * A bounded, adaptive diagnostic over the canonical knowledge graph. It chooses the probes that
 * split the still-unresolved part of the graph, samples across areas and capability dimensions,
 * and returns a *reachable starting frontier* for the learner.
 *
 * Design rules (see AGENTS.md / docs/PEDAGOGICAL_SPEC.md):
 * - Pure and deterministic: no database, UI, scheduler, network, clock or randomness. Timestamps
 *   are supplied by the caller.
 * - A placement is an ESTIMATE, not mastery. Results propagate through the graph only as
 *   placement inferences (success => prerequisites probably known; failure => dependents
 *   probably not yet reachable). Inferences are never emitted as learner evidence.
 * - Only direct, unassisted success counts as "known". Assisted success is recorded but does not
 *   mark a node known and does not propagate.
 * - The only evidence produced (`toEvidence`) is one observation per answered probe, tagged
 *   source 'diagnostic'; a single probe can never reach 'demonstrated' under PT-14's thresholds.
 * - Prior ledger evidence (status 'demonstrated' or 'durable') is honoured and not re-probed.
 *
 * Integration contract:
 * - callers supply probes (one exercise/question per canonical node + capability dimension);
 *   probe ids are stable task ids; node ids are canonical graph ids;
 * - the caller asks `nextProbe`, presents it, then calls `recordResult`; repeat until null;
 * - `placement` can be called at any point (including mid-diagnostic) and says whether it is
 *   complete, still in progress, or stopped by budget.
 */

import { allPrerequisites, blockingRoots, learningFrontier, type KnowledgeGraph } from './graph';
import {
  summarizeCapability,
  type AssistanceLevel,
  type CapabilityDimension,
  type EvidenceLedger,
  type LearnerEvidence,
} from './learner-evidence';

export interface DiagnosticProbe {
  /** Stable task id (also used as the evidence taskId). */
  id: string;
  /** Canonical graph node id. */
  nodeId: string;
  dimension: CapabilityDimension;
}

export type ProbeOutcome = 'success' | 'partial' | 'failure';

export interface ProbeResult {
  probeId: string;
  outcome: ProbeOutcome;
  assistance: AssistanceLevel;
  /** 0..1; defaults by outcome when omitted. */
  quality?: number;
  /** ISO-8601 timestamp with timezone. */
  answeredAt: string;
}

export interface DiagnosticOptions {
  /** Maximum number of probes to ask. Default 12. */
  maxProbes?: number;
}

export interface DiagnosticState {
  version: 1;
  /** Stable id for this diagnostic run (used in evidence ids/provenance). */
  id: string;
  probes: DiagnosticProbe[];
  results: ProbeResult[];
  maxProbes: number;
}

export type NodeBelief =
  | 'unknown'
  | 'known'
  | 'inferred_known'
  | 'gap'
  | 'inferred_gap'
  | 'partial'
  | 'mixed';

export interface NodeAssessment {
  nodeId: string;
  belief: NodeBelief;
  /** Whether the belief rests on a direct observation (or prior ledger evidence), not an inference. */
  direct: boolean;
  /** 0..1 rough confidence in the belief. Not a probability model. */
  confidence: number;
  reasons: string[];
}

export interface NextProbe {
  probe: DiagnosticProbe;
  reason: string;
  score: { split: number; breadth: number; areaBonus: number; dimensionBonus: number; total: number };
}

export interface FrontierEntry {
  nodeId: string;
  belief: NodeBelief;
  /** 'repair': learner tried and failed with prerequisites present; 'new': not yet attempted. */
  kind: 'repair' | 'new';
  reason: string;
}

export interface Placement {
  status: 'in_progress' | 'complete' | 'budget_exhausted';
  probesUsed: number;
  probesRemaining: number;
  assessments: NodeAssessment[];
  known: string[];
  gaps: Array<{ nodeId: string; belief: NodeBelief; blockingRoots: string[] }>;
  unresolved: string[];
  frontier: FrontierEntry[];
  /** Direct results that contradict each other or contradict an inference; review these. */
  conflicts: string[];
  byArea: Record<string, { known: number; gap: number; unresolved: number }>;
  byDimension: Partial<Record<CapabilityDimension, { success: number; partial: number; failure: number; assisted: number }>>;
  notes: string[];
}

const DEFAULT_MAX_PROBES = 12;

export function createDiagnostic(
  graph: KnowledgeGraph,
  id: string,
  probes: DiagnosticProbe[],
  options: DiagnosticOptions = {},
): DiagnosticState {
  if (!id.trim()) throw new Error('Diagnostic id must be non-empty.');
  const seen = new Set<string>();
  for (const p of probes) {
    if (!p.id.trim()) throw new Error('Probe id must be non-empty.');
    if (seen.has(p.id)) throw new Error(`Duplicate probe id: ${p.id}`);
    seen.add(p.id);
    if (!graph.nodes.has(p.nodeId)) throw new Error(`Probe ${p.id} references unknown concept: ${p.nodeId}`);
  }
  const maxProbes = options.maxProbes ?? DEFAULT_MAX_PROBES;
  if (!Number.isInteger(maxProbes) || maxProbes < 1) throw new Error('maxProbes must be a positive integer.');
  return { version: 1, id, probes: probes.map((p) => ({ ...p })), results: [], maxProbes };
}

export function recordResult(state: DiagnosticState, result: ProbeResult): DiagnosticState {
  if (!state.probes.some((p) => p.id === result.probeId)) throw new Error(`Unknown probe: ${result.probeId}`);
  if (state.results.some((r) => r.probeId === result.probeId)) throw new Error(`Probe already answered: ${result.probeId}`);
  if (result.quality !== undefined && !(result.quality >= 0 && result.quality <= 1)) throw new Error('quality must be within 0..1.');
  if (Number.isNaN(Date.parse(result.answeredAt))) throw new Error('answeredAt must be an ISO-8601 timestamp.');
  if (state.results.length >= state.maxProbes) throw new Error('Diagnostic budget exhausted.');
  return { ...state, results: [...state.results, { ...result }] };
}

function descendantsOf(graph: KnowledgeGraph, id: string): Set<string> {
  const out = new Set<string>();
  const stack = [...(graph.dependents.get(id) ?? [])];
  while (stack.length) {
    const cur = stack.pop()!;
    if (out.has(cur)) continue;
    out.add(cur);
    for (const d of graph.dependents.get(cur) ?? []) stack.push(d);
  }
  return out;
}

/** Number of prerequisite edges between `from` and each ancestor (shortest path). */
function ancestorDistances(graph: KnowledgeGraph, from: string): Map<string, number> {
  const dist = new Map<string, number>();
  let layer = [from];
  let d = 0;
  while (layer.length) {
    d += 1;
    const next: string[] = [];
    for (const n of layer) {
      for (const p of graph.prereqs.get(n) ?? []) {
        if (!dist.has(p)) { dist.set(p, d); next.push(p); }
      }
    }
    layer = next;
  }
  return dist;
}

function descendantDistances(graph: KnowledgeGraph, from: string): Map<string, number> {
  const dist = new Map<string, number>();
  let layer = [from];
  let d = 0;
  while (layer.length) {
    d += 1;
    const next: string[] = [];
    for (const n of layer) {
      for (const c of graph.dependents.get(n) ?? []) {
        if (!dist.has(c)) { dist.set(c, d); next.push(c); }
      }
    }
    layer = next;
  }
  return dist;
}

const hopConfidence = (hops: number, base: number) => +(base * Math.pow(0.85, hops - 1)).toFixed(3);
const isIndependent = (a: AssistanceLevel) => a === 'none';

interface Acc {
  directSuccess: number;
  directFailure: number;
  directPartial: number;
  assistedOnly: number;
  inferKnown: number; // max confidence
  inferGap: number;
  prior: boolean;
  reasons: string[];
}

function priorKnownNodes(graph: KnowledgeGraph, ledger?: EvidenceLedger): Set<string> {
  const out = new Set<string>();
  if (!ledger) return out;
  const nodes = new Set(ledger.observations.map((o) => o.nodeId));
  const dims = new Set(ledger.observations.map((o) => o.dimension));
  for (const n of nodes) {
    if (!graph.nodes.has(n)) continue;
    for (const dim of dims) {
      const s = summarizeCapability(ledger, n, dim).status;
      if (s === 'demonstrated' || s === 'durable') out.add(n);
    }
  }
  return out;
}

/** Derive node beliefs from the ordered results. Pure function of (graph, state, ledger). */
export function assessNodes(graph: KnowledgeGraph, state: DiagnosticState, ledger?: EvidenceLedger): Map<string, NodeAssessment> {
  const acc = new Map<string, Acc>();
  for (const id of graph.nodes.keys()) {
    acc.set(id, { directSuccess: 0, directFailure: 0, directPartial: 0, assistedOnly: 0, inferKnown: 0, inferGap: 0, prior: false, reasons: [] });
  }
  for (const n of priorKnownNodes(graph, ledger)) {
    const a = acc.get(n)!;
    a.prior = true;
    a.reasons.push('Demonstrated in the existing evidence ledger.');
  }
  const probeById = new Map(state.probes.map((p) => [p.id, p]));
  for (const r of state.results) {
    const probe = probeById.get(r.probeId);
    if (!probe) continue;
    const a = acc.get(probe.nodeId)!;
    const independent = isIndependent(r.assistance);
    if (!independent) {
      a.assistedOnly += 1;
      a.reasons.push(`Probe ${probe.id}: ${r.outcome} with ${r.assistance} assistance; counted as assisted, not as knowing the concept.`);
      continue;
    }
    if (r.outcome === 'success') {
      a.directSuccess += 1;
      a.reasons.push(`Probe ${probe.id}: independent success (${probe.dimension}).`);
      for (const [anc, hops] of ancestorDistances(graph, probe.nodeId)) {
        const t = acc.get(anc)!;
        t.inferKnown = Math.max(t.inferKnown, hopConfidence(hops, 0.6));
        t.reasons.push(`Inferred from independent success on ${probe.nodeId} (${hops} step${hops > 1 ? 's' : ''} away).`);
      }
    } else if (r.outcome === 'failure') {
      a.directFailure += 1;
      a.reasons.push(`Probe ${probe.id}: independent failure (${probe.dimension}).`);
      for (const [desc, hops] of descendantDistances(graph, probe.nodeId)) {
        const t = acc.get(desc)!;
        t.inferGap = Math.max(t.inferGap, hopConfidence(hops, 0.6));
        t.reasons.push(`Inferred not yet reachable: failed prerequisite ${probe.nodeId} (${hops} step${hops > 1 ? 's' : ''} away).`);
      }
    } else {
      a.directPartial += 1;
      a.reasons.push(`Probe ${probe.id}: partial result (${probe.dimension}); unresolved.`);
    }
  }
  const out = new Map<string, NodeAssessment>();
  for (const [nodeId, a] of acc) {
    let belief: NodeBelief = 'unknown';
    let direct = true;
    let confidence = 0;
    if (a.directSuccess && a.directFailure) { belief = 'mixed'; confidence = 0.3; }
    else if (a.directFailure) { belief = 'gap'; confidence = a.directFailure > 1 ? 0.8 : 0.65; }
    else if (a.directSuccess) { belief = 'known'; confidence = a.directSuccess > 1 ? 0.8 : 0.65; }
    else if (a.directPartial) { belief = 'partial'; confidence = 0.3; }
    else if (a.prior) { belief = 'known'; confidence = 0.85; }
    else {
      direct = false;
      if (a.inferKnown && a.inferGap) { belief = 'unknown'; confidence = 0; }
      else if (a.inferKnown) { belief = 'inferred_known'; confidence = a.inferKnown; }
      else if (a.inferGap) { belief = 'inferred_gap'; confidence = a.inferGap; }
    }
    out.set(nodeId, { nodeId, belief, direct, confidence, reasons: a.reasons });
  }
  return out;
}

const OPEN: ReadonlySet<NodeBelief> = new Set<NodeBelief>(['unknown', 'partial', 'mixed']);

/** Choose the next probe, or null when the diagnostic should stop (budget, or nothing left worth asking). */
export function nextProbe(graph: KnowledgeGraph, state: DiagnosticState, ledger?: EvidenceLedger): NextProbe | null {
  if (state.results.length >= state.maxProbes) return null;
  const beliefs = assessNodes(graph, state, ledger);
  const asked = new Set(state.results.map((r) => r.probeId));
  const open = new Set([...beliefs.values()].filter((b) => OPEN.has(b.belief)).map((b) => b.nodeId));
  const probedAreas = new Set<string>();
  const probedDims = new Set<CapabilityDimension>();
  for (const r of state.results) {
    const p = state.probes.find((x) => x.id === r.probeId)!;
    probedAreas.add(graph.nodes.get(p.nodeId)?.area ?? 'general');
    probedDims.add(p.dimension);
  }
  let best: NextProbe | null = null;
  for (const probe of [...state.probes].sort((a, b) => a.id.localeCompare(b.id))) {
    if (asked.has(probe.id)) continue;
    if (!open.has(probe.nodeId)) continue;
    const anc = allPrerequisites(graph, probe.nodeId);
    const desc = descendantsOf(graph, probe.nodeId);
    const A = [...anc].filter((n) => open.has(n)).length;
    const D = [...desc].filter((n) => open.has(n)).length;
    const split = Math.min(A, D) + 1;
    const breadth = 0.25 * (A + D);
    const areaBonus = probedAreas.has(graph.nodes.get(probe.nodeId)?.area ?? 'general') ? 0 : 2;
    const dimensionBonus = probedDims.has(probe.dimension) ? 0 : 1;
    const total = split + breadth + areaBonus + dimensionBonus;
    if (!best || total > best.score.total + 1e-9) {
      best = {
        probe,
        reason: `Resolves up to ${A} unresolved prerequisite(s) if answered independently, or ${D} dependent concept(s) if not` +
          `${areaBonus ? '; first probe in this area' : ''}${dimensionBonus ? '; new capability dimension' : ''}.`,
        score: { split, breadth, areaBonus, dimensionBonus, total },
      };
    }
  }
  return best;
}

/** Current placement estimate. Safe to call at any time. */
export function placement(graph: KnowledgeGraph, state: DiagnosticState, ledger?: EvidenceLedger): Placement {
  const beliefs = assessNodes(graph, state, ledger);
  const assessments = [...beliefs.values()].sort((a, b) => a.nodeId.localeCompare(b.nodeId));
  const knownSet = new Set(assessments.filter((a) => a.belief === 'known' || a.belief === 'inferred_known').map((a) => a.nodeId));
  const gapNodes = assessments.filter((a) => a.belief === 'gap' || a.belief === 'inferred_gap');
  const frontierIds = learningFrontier(graph, knownSet);
  const frontier: FrontierEntry[] = frontierIds.map((nodeId) => {
    const a = beliefs.get(nodeId)!;
    const failed = a.belief === 'gap' || a.belief === 'mixed';
    return {
      nodeId,
      belief: a.belief,
      kind: (failed ? 'repair' : 'new') as FrontierEntry['kind'],
      reason: failed
        ? 'Prerequisites look secure but an independent attempt failed: repair this next.'
        : 'All direct prerequisites are believed known; reachable next concept.',
    };
  }).sort((x, y) => (x.kind === y.kind ? x.nodeId.localeCompare(y.nodeId) : x.kind === 'repair' ? -1 : 1));

  const conflicts: string[] = [];
  for (const a of assessments) {
    if (a.belief === 'mixed') conflicts.push(`${a.nodeId}: independent success and failure on different probes.`);
    if (a.direct && a.belief === 'known' && a.reasons.some((r) => r.startsWith('Inferred not yet reachable'))) {
      conflicts.push(`${a.nodeId}: succeeded directly although an earlier prerequisite probe failed.`);
    }
    if (a.direct && a.belief === 'gap' && a.reasons.some((r) => r.startsWith('Inferred from independent success'))) {
      conflicts.push(`${a.nodeId}: failed directly although a dependent concept was solved.`);
    }
  }

  const byArea: Placement['byArea'] = {};
  for (const a of assessments) {
    const area = graph.nodes.get(a.nodeId)?.area ?? 'general';
    const row = (byArea[area] ??= { known: 0, gap: 0, unresolved: 0 });
    if (a.belief === 'known' || a.belief === 'inferred_known') row.known += 1;
    else if (a.belief === 'gap' || a.belief === 'inferred_gap') row.gap += 1;
    else row.unresolved += 1;
  }

  const byDimension: Placement['byDimension'] = {};
  const probeById = new Map(state.probes.map((p) => [p.id, p]));
  for (const r of state.results) {
    const p = probeById.get(r.probeId);
    if (!p) continue;
    const row = (byDimension[p.dimension] ??= { success: 0, partial: 0, failure: 0, assisted: 0 });
    if (!isIndependent(r.assistance)) row.assisted += 1;
    else row[r.outcome] += 1;
  }

  const unresolved = assessments.filter((a) => OPEN.has(a.belief)).map((a) => a.nodeId);
  const next = nextProbe(graph, state, ledger);
  const exhausted = state.results.length >= state.maxProbes;
  const status: Placement['status'] = next ? 'in_progress' : exhausted ? 'budget_exhausted' : 'complete';

  const notes = [
    'Placement is an estimate from a small number of probes; it is not mastery and is not written to the evidence ledger as such.',
  ];
  if (status === 'budget_exhausted' && unresolved.length) notes.push(`${unresolved.length} concept(s) remain unresolved; the scheduler should treat them cautiously.`);
  if (conflicts.length) notes.push('Contradictory results were found; treat the affected concepts as needing a fresh check.');

  return {
    status,
    probesUsed: state.results.length,
    probesRemaining: Math.max(0, state.maxProbes - state.results.length),
    assessments,
    known: [...knownSet].sort(),
    gaps: gapNodes.map((a) => ({ nodeId: a.nodeId, belief: a.belief, blockingRoots: blockingRoots(graph, a.nodeId, knownSet) })),
    unresolved,
    frontier,
    conflicts,
    byArea,
    byDimension,
    notes,
  };
}

/**
 * Evidence for the caller to persist via PT-14's `recordEvidence`. One observation per answered
 * probe; inferences are never emitted. Unassisted results are 'independent'; anything else is 'assisted'.
 */
export function toEvidence(state: DiagnosticState): LearnerEvidence[] {
  const probeById = new Map(state.probes.map((p) => [p.id, p]));
  return state.results.map((r) => {
    const p = probeById.get(r.probeId)!;
    const quality = r.quality ?? (r.outcome === 'success' ? 0.8 : r.outcome === 'partial' ? 0.5 : 0.2);
    return {
      id: `${state.id}:${r.probeId}`,
      nodeId: p.nodeId,
      dimension: p.dimension,
      taskId: p.id,
      kind: isIndependent(r.assistance) ? 'independent' : 'assisted',
      outcome: r.outcome,
      assistance: r.assistance,
      confidence: 0.6,
      quality,
      occurredAt: r.answeredAt,
      provenance: { source: 'diagnostic', sourceId: state.id },
    } satisfies LearnerEvidence;
  });
}
