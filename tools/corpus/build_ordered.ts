// Build a difficulty-ordered corpus (only problems with solutions) with explicit multi-axis metadata.
// Run: esbuild scripts/build_ordered.ts --bundle --platform=node | node   (needs proof-trainer checkout for graph + importer)
import { readFileSync, writeFileSync } from 'fs';
const PT = process.env.PT ?? '/home/claude/proof-trainer';
const OUT = process.env.OUT ?? '/home/claude/corpus';
// eslint-disable-next-line @typescript-eslint/no-var-requires
import { seedGraph, resolveAll, allPrerequisites } from '/home/claude/proof-trainer/src/core/graph';
import { parseProblemFile } from '/home/claude/proof-trainer/src/core/problem-file';
import { SUBJECT_PRESETS } from '/home/claude/proof-trainer/src/shared/subjects';

const g = seedGraph();
const recs = JSON.parse(readFileSync(`${OUT}/raw/solved_records.json`, 'utf8')) as any[];

// depth = longest prerequisite chain below a concept
const depthMemo = new Map<string, number>();
const depth = (id: string): number => {
  if (depthMemo.has(id)) return depthMemo.get(id)!;
  const ps = [...(g.prereqs.get(id) ?? [])];
  const d = ps.length ? 1 + Math.max(...ps.map(depth)) : 0;
  depthMemo.set(id, d); return d;
};
const AREA: Record<string, number> = { foundations: 0, 'number theory': 1, groups: 2, 'linear algebra': 2, rings: 3, fields: 4 };
const words = (s: string) => (s.match(/\S+/g) ?? []).length;
const FORMAT_W: Record<string, number> = { fluency_drill: 1, recall_discrimination: 1, example_counterexample: 2, full_proof: 3 };

interface Axes { prereqDepth: number; prereqBreadth: number; statementComplexity: number; solutionLength: number; formatDemand: number; abstraction: number; }
const rows = recs.map((r) => {
  const { ids } = resolveAll(g, r.prereq);
  const closure = new Set<string>(); ids.forEach((i) => { closure.add(i); allPrerequisites(g, i).forEach((p) => closure.add(p)); });
  const quant = (r.statement.match(/\b(for (all|every|each|any)|there (exist|is|are)|if and only if|unique|at least|at most|distinct|every|each)\b/gi) ?? []).length;
  const axes: Axes = {
    prereqDepth: ids.length ? Math.max(...ids.map(depth)) : 0,
    prereqBreadth: closure.size,
    statementComplexity: words(r.statement) + 6 * quant,
    solutionLength: words(r.solution),
    formatDemand: (FORMAT_W[r.format] ?? 2) + (/induction|contradiction|by cases/i.test(r.statement + r.solution) ? 1 : 0),
    abstraction: ids.length ? Math.max(...ids.map((i) => AREA[g.nodes.get(i)!.area ?? 'foundations'] ?? 0)) : 0,
  };
  return { r, axes, ids };
});
// percentile rank (average rank for ties) per axis
const keys = Object.keys(rows[0].axes) as (keyof Axes)[];
const pct: Record<string, number[]> = {};
for (const k of keys) {
  const vals = rows.map((x) => x.axes[k]); const sorted = [...vals].sort((a, b) => a - b);
  pct[k] = vals.map((v) => { const lo = sorted.indexOf(v); const hi = sorted.lastIndexOf(v); return (lo + hi) / 2 / (sorted.length - 1); });
}
const W: Record<keyof Axes, number> = { prereqDepth: 1.5, prereqBreadth: 1, statementComplexity: 1, solutionLength: 1, formatDemand: 1, abstraction: 1 };
const wsum = Object.values(W).reduce((a, b) => a + b, 0);
const scored = rows.map((x, i) => ({ ...x, composite: keys.reduce((s, k) => s + W[k] * pct[k][i], 0) / wsum, pct: Object.fromEntries(keys.map((k) => [k, +pct[k][i].toFixed(3)])) }));
scored.sort((a, b) => a.composite - b.composite || a.r.id.localeCompare(b.r.id));
const TIERS = 6;
const out = scored.map((x, i) => ({
  order: i + 1, tier: Math.min(TIERS, Math.floor((i / scored.length) * TIERS) + 1), composite: +x.composite.toFixed(3),
  id: x.r.id, source: x.r.src, subject: x.r.subject, axes: x.axes, axisPercentiles: x.pct, concepts: x.ids,
  statement: x.r.statement, solution: x.r.solution, technique: x.r.technique, format: x.r.format, topics: x.r.topics, prerequisites: x.r.prereq,
}));
writeFileSync(`${OUT}/ordered/corpus_ordered.json`, JSON.stringify(out, null, 1));

// importable packs per subject per tier
const files: string[] = [];
for (const subject of ['abstract_algebra', 'linear_algebra']) {
  for (let t = 1; t <= TIERS; t++) {
    const items = out.filter((o) => o.subject === subject && o.tier === t);
    if (!items.length) continue;
    const pack = {
      format: 'proof-trainer-problems', version: 1, book: `Solved corpus — ${subject.replace('_', ' ')} (ordered by multi-axis difficulty)`, subjectId: subject,
      section: `Tier ${t} of ${TIERS}`,
      problems: items.map((o) => ({
        number: `T${t}.${String(o.order).padStart(3, '0')} · ${o.id}`, statement: o.statement, solution: o.solution,
        techniques: [o.technique], format: o.format, topics: (o.topics && o.topics.length) ? o.topics : (o.prerequisites.length ? o.prerequisites.slice(0, 2).map((p: string) => p.toLowerCase()) : ['general']),
        profile: {
          difficulty: Math.round(5 + 90 * o.composite), solutionSteps: Math.max(1, (o.solution.match(/[.;]\s/g) ?? []).length + 1), solutionWords: o.axes.solutionLength,
          argumentTypes: /induction/i.test(o.statement + o.solution) ? ['induction'] : /Prove|Show/.test(o.statement) ? ['direct'] : ['computation'],
          theorems: [], skills: [], prerequisites: o.prerequisites, confidence: 'low',
          rationale: `Difficulty = weighted mean percentile over 6 axes (prereq depth ${o.axes.prereqDepth}, breadth ${o.axes.prereqBreadth}, statement ${o.axes.statementComplexity}, solution words ${o.axes.solutionLength}, format ${o.axes.formatDemand}, abstraction ${o.axes.abstraction}). Heuristic, uncalibrated.`,
        },
      })),
    };
    const raw = JSON.stringify(pack); parseProblemFile(raw, SUBJECT_PRESETS);
    const f = `packs/solved_${subject}_tier${t}.json`; writeFileSync(`${OUT}/${f}`, raw); files.push(`${f} (${items.length})`);
  }
}
const idx = ['# Ordered solved corpus', '', `${out.length} problems with solutions, easiest first. Composite = weighted mean percentile across 6 axes.`, '', '| # | Tier | Score | Source | Problem | depth | breadth | stmt | soln | fmt | abs |', '|--|--|--|--|--|--|--|--|--|--|--|',
  ...out.map((o) => `| ${o.order} | ${o.tier} | ${o.composite} | ${o.source} | ${o.id.replace(/ \| /g, " / ")} | ${o.axes.prereqDepth} | ${o.axes.prereqBreadth} | ${o.axes.statementComplexity} | ${o.axes.solutionLength} | ${o.axes.formatDemand} | ${o.axes.abstraction} |`)];
writeFileSync(`${OUT}/ordered/INDEX.md`, idx.join('\n'));
console.log(out.length, 'problems;', files.join(', '));
