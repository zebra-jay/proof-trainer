import React, { useEffect, useMemo, useState } from 'react';
import type { CoverageInfo, ProblemSummary, TodayInfo } from '../shared/api';
import { DEFAULT_LEARNER_PREFERENCES, type LearnerPreferences } from '../core/learner-preferences';
import { resolveConcept, seedGraph } from '../core/graph';
import { normalizeCoverageLabel } from '../core/corpus-coverage';
import { formatLabel } from '../core/pool';
import { techniqueLabel } from '../shared/techniques';

function problemConcepts(problem: ProblemSummary, graph: ReturnType<typeof seedGraph>): Set<string> {
  const labels = [
    ...problem.topics,
    ...problem.techniques.map(techniqueLabel),
    ...(problem.profile?.skills ?? []),
    ...(problem.profile?.theorems ?? []),
    ...(problem.profile?.prerequisites ?? []),
  ];
  return new Set(labels.map((label) => resolveConcept(graph, label)).filter((id): id is string => !!id));
}

function matchingGraphTopicTags(problem: ProblemSummary, selectedNodeId: string, graph: ReturnType<typeof seedGraph>): string[] {
  return problem.topics.filter((tag) => resolveConcept(graph, tag) === selectedNodeId);
}

function topicAliasMapsTo(
  tag: string,
  coverage: CoverageInfo,
  categoryId: string,
  subtopic: string,
): boolean {
  const normalized = normalizeCoverageLabel(tag);
  const scoped = Object.entries(coverage.aliases).find(([key]) =>
    key.toLowerCase().startsWith('topic:') &&
    normalizeCoverageLabel(key.slice('topic:'.length)) === normalized,
  );
  const global = Object.entries(coverage.aliases).find(([key]) =>
    !/^(topic|skill|technique):/i.test(key) && normalizeCoverageLabel(key) === normalized,
  );
  const target = scoped?.[1] ?? global?.[1];
  if (!target) return categoryId !== 'techniques' && normalized === normalizeCoverageLabel(subtopic);
  if (typeof target === 'string') return normalizeCoverageLabel(target) === normalizeCoverageLabel(subtopic);
  return target.categoryId === categoryId && normalizeCoverageLabel(target.subtopic) === normalizeCoverageLabel(subtopic);
}

function EvidenceCards({ today, nodeId }: { today: TodayInfo | null; nodeId: string | undefined }) {
  const evidence = nodeId ? today?.capabilityProgress.filter((item) => item.nodeId === nodeId) ?? [] : [];
  if (!nodeId) return <p className="sub">This taxonomy subtopic does not yet resolve to a canonical prerequisite-graph node. Coverage is not a mastery estimate.</p>;
  if (evidence.length === 0) return <p className="sub">No direct capability evidence yet. Missing observations do not imply a low level.</p>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
      {evidence.map((item) => (
        <div key={item.dimension} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 10 }}>
          <div className="row">
            <strong className="grow">{item.dimension.replaceAll('_', ' ')}</strong>
            <span className="pill">{item.status}</span>
          </div>
          <div className="sub" style={{ marginTop: 6 }}>
            {item.independentSuccessCount} independent success(es) · {item.assistedCount} assisted · {item.observationCount} observations
          </div>
          <details style={{ marginTop: 6 }}>
            <summary className="sub">Why this status?</summary>
            {item.reasons.map((reason, index) => <p className="sub" key={index}>{reason}</p>)}
          </details>
        </div>
      ))}
    </div>
  );
}

function ProblemList({ problems, onNavigate }: {
  problems: ProblemSummary[];
  onNavigate: (tab: 'today' | 'library') => void;
}) {
  if (problems.length === 0) return <div className="empty">No current library problems map to this subtopic.</div>;
  return (
    <>
      {problems.map((problem) => (
        <div key={problem.id} style={{ borderTop: '1px solid var(--line)', padding: '10px 0' }}>
          <div className="row" style={{ alignItems: 'center' }}>
            <strong className="grow">{problem.book} · {problem.number}</strong>
            <span className="pill">{formatLabel(problem.format)}</span>
            <span className="pill">{problem.admissionStatus}</span>
          </div>
          <p style={{ margin: '6px 0' }}>{problem.statement}</p>
          <div className="sub">
            {problem.topics.length ? `Topics: ${problem.topics.join(', ')} · ` : ''}
            Techniques: {problem.techniques.map(techniqueLabel).join(', ')}
          </div>
        </div>
      ))}
      <div style={{ marginTop: 10 }}>
        <button className="btn ghost small" onClick={() => onNavigate('library')}>Open Library</button>
      </div>
    </>
  );
}

function TaxonomyExplorer({ coverage, problems, today, preferences, saving, onPrioritize, onNavigate }: {
  coverage: CoverageInfo;
  problems: ProblemSummary[];
  today: TodayInfo | null;
  preferences: LearnerPreferences;
  saving: boolean;
  onPrioritize: (tags: string[]) => Promise<void>;
  onNavigate: (tab: 'today' | 'library') => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<{ categoryId: string; label: string } | null>(() => {
    const first = coverage.taxonomy.categories[0];
    return first?.subtopics[0] ? { categoryId: first.id, label: first.subtopics[0] } : null;
  });
  const q = query.trim().toLowerCase();
  const categories = coverage.taxonomy.categories.map((category) => ({
    ...category,
    totalSubtopicCount: category.subtopics.length,
    subtopics: category.subtopics.filter((label) =>
      !q || category.name.toLowerCase().includes(q) || label.toLowerCase().includes(q),
    ),
    report: coverage.report.categories.find((item) => item.id === category.id),
  })).filter((category) => category.subtopics.length > 0);
  const category = selected
    ? coverage.taxonomy.categories.find((item) => item.id === selected.categoryId)
    : undefined;
  const reportCategory = selected
    ? coverage.report.categories.find((item) => item.id === selected.categoryId)
    : undefined;
  const reportSubtopic = selected
    ? reportCategory?.subtopics.find((item) => item.label === selected.label)
    : undefined;
  const mappedIds = new Set(reportSubtopic?.problemIds ?? []);
  const mappedProblems = problems.filter((problem) => mappedIds.has(problem.id));
  const canonicalNodeId = selected ? resolveConcept(seedGraph(), selected.label) : undefined;
  const matchingTags = selected
    ? [...new Set(mappedProblems.flatMap((problem) =>
        problem.topics.filter((tag) => topicAliasMapsTo(tag, coverage, selected.categoryId, selected.label)),
      ))]
    : [];
  const newTags = matchingTags.filter((tag) =>
    !preferences.topicInterests.some((current) => current.trim().toLowerCase() === tag.trim().toLowerCase()),
  );

  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
      <section className="card" style={{ width: 340, maxWidth: '100%', flex: '0 0 340px' }}>
        <h2>Library taxonomy</h2>
        <p className="sub">{coverage.taxonomy.categories.length} categories · {coverage.report.totalSubtopicCount} subtopics. This is a discovery and coverage map, not a curriculum order or mastery scale.</p>
        <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search categories and subtopics…" />
        <div style={{ marginTop: 10, maxHeight: '65vh', overflowY: 'auto' }}>
          {categories.map((item) => (
            <details key={item.id} open={!!q || item.id === selected?.categoryId} style={{ borderTop: '1px solid var(--line)', padding: '8px 0' }}>
              <summary style={{ cursor: 'pointer' }}>
                <strong>{item.name}</strong>
                <span className="sub"> · {item.report?.coveredSubtopicCount ?? 0}/{item.totalSubtopicCount} covered · {item.report?.problemCount ?? 0} problems</span>
              </summary>
              <div style={{ padding: '8px 0 0 10px' }}>
                {item.subtopics.map((label) => {
                  const count = item.report?.subtopics.find((subtopic) => subtopic.label === label)?.problemCount ?? 0;
                  const active = selected?.categoryId === item.id && selected.label === label;
                  return (
                    <button
                      key={label}
                      className={active ? 'btn small' : 'btn ghost small'}
                      style={{ display: 'flex', justifyContent: 'space-between', width: '100%', textAlign: 'left', marginBottom: 4 }}
                      onClick={() => setSelected({ categoryId: item.id, label })}
                    >
                      <span>{label}</span><span className="pill">{count}</span>
                    </button>
                  );
                })}
              </div>
            </details>
          ))}
          {categories.length === 0 && <p className="sub">No taxonomy entries match this search.</p>}
        </div>
      </section>

      <section className="grow" style={{ minWidth: 0 }}>
        {!selected || !category ? <div className="card empty">Select a subtopic to inspect its library coverage.</div> : <>
          <div className="card">
            <div className="row" style={{ alignItems: 'center' }}>
              <div className="grow">
                <h2 style={{ marginBottom: 4 }}>{selected.label}</h2>
                <div className="sub">{category.name} · {category.id}</div>
              </div>
              <span className="pill">{reportSubtopic?.problemCount ?? 0} mapped problem(s)</span>
            </div>
            <p className="sub" style={{ marginTop: 10 }}>
              Coverage counts use exact labels and explicitly reviewed aliases. They describe the current library only; they do not measure learner ability or prerequisite readiness.
            </p>
          </div>

          <div className="card" style={{ marginTop: 14 }}>
            <h3>Your evidence</h3>
            <EvidenceCards today={today} nodeId={canonicalNodeId} />
          </div>

          <div className="card" style={{ marginTop: 14 }}>
            <div className="row" style={{ alignItems: 'center' }}>
              <div className="grow">
                <h3 style={{ marginBottom: 3 }}>Mapped library problems</h3>
                <p className="sub">Only the coverage report's exact or human-reviewed mappings are shown here.</p>
              </div>
              <span className="pill">{mappedProblems.length}</span>
            </div>
            <ProblemList problems={mappedProblems} onNavigate={onNavigate} />
            {matchingTags.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className="sub">Exact topic tags: {matchingTags.join(', ')}</div>
                <button className="btn" style={{ marginTop: 8 }} disabled={!newTags.length || saving} onClick={() => void onPrioritize(newTags)}>
                  Prioritize this subtopic in future practice
                </button>
              </div>
            )}
            {matchingTags.length === 0 && <p className="sub">No exact problem topic tags are available to add as a scheduler preference.</p>}
          </div>
        </>}
      </section>
    </div>
  );
}

export function Topics({ today, onNavigate, onRefresh }: {
  today: TodayInfo | null;
  onNavigate: (tab: 'today' | 'library') => void;
  onRefresh: () => Promise<void>;
}) {
  const graph = useMemo(() => seedGraph(), []);
  const nodes = useMemo(() => [...graph.nodes.values()].sort((a, b) =>
    (a.area ?? 'Other').localeCompare(b.area ?? 'Other') || a.label.localeCompare(b.label),
  ), [graph]);
  const [problems, setProblems] = useState<ProblemSummary[]>([]);
  const [coverage, setCoverage] = useState<CoverageInfo | null>(null);
  const [preferences, setPreferences] = useState<LearnerPreferences>(DEFAULT_LEARNER_PREFERENCES);
  const [selectedId, setSelectedId] = useState(nodes[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'concepts' | 'taxonomy'>('concepts');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([window.api.listProblems(), window.api.getLearnerPreferences(), window.api.getCoverage()])
      .then(([items, saved, coverageInfo]) => {
        if (!alive) return;
        setProblems(items);
        setPreferences(saved);
        setCoverage(coverageInfo);
      })
      .catch((e) => {
        if (alive) setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return nodes;
    return nodes.filter((node) =>
      [node.id, node.label, node.area ?? '', ...(node.aliases ?? [])].some((value) => value.toLowerCase().includes(q)),
    );
  }, [nodes, search]);

  const selectedNode = graph.nodes.get(selectedId) ?? filteredNodes[0] ?? nodes[0];
  const selectedIdSafe = selectedNode?.id ?? '';
  const mappedProblems = useMemo(() => problems.filter((problem) =>
    problemConcepts(problem, graph).has(selectedIdSafe),
  ), [problems, graph, selectedIdSafe]);
  const prerequisiteNodes = [...(graph.prereqs.get(selectedIdSafe) ?? [])]
    .map((id) => graph.nodes.get(id)).filter((node): node is NonNullable<typeof node> => !!node);
  const dependentNodes = [...(graph.dependents.get(selectedIdSafe) ?? [])]
    .map((id) => graph.nodes.get(id)).filter((node): node is NonNullable<typeof node> => !!node);
  const evidence = today?.capabilityProgress.filter((item) => item.nodeId === selectedIdSafe) ?? [];
  const preferenceTags = [...new Set(mappedProblems.flatMap((problem) =>
    matchingGraphTopicTags(problem, selectedIdSafe, graph),
  ))];
  const newPreferenceTags = preferenceTags.filter((tag) =>
    !preferences.topicInterests.some((current) => current.trim().toLowerCase() === tag.trim().toLowerCase()),
  );

  async function prioritizeTags(tags: string[]) {
    if (!tags.length) {
      setMessage('This topic already has matching topic preferences.');
      return;
    }
    if (preferences.topicInterests.length + tags.length > 30) {
      setError('Your preference list is full. Remove a few topic interests in Settings before adding more.');
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await window.api.saveLearnerPreferences({
        ...preferences,
        topicInterests: [...preferences.topicInterests, ...tags],
      });
      setPreferences(saved);
      await onRefresh();
      setMessage(`Saved ${tags.length} exact topic tag(s) as a soft preference. Future queue ranking may favour them; nothing is excluded.`);
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    } finally {
      setSaving(false);
    }
  }

  const grouped = useMemo(() => {
    const result = new Map<string, typeof nodes>();
    for (const node of filteredNodes) {
      const area = node.area ?? 'Other';
      const group = result.get(area) ?? [];
      group.push(node);
      result.set(area, group);
    }
    return [...result.entries()];
  }, [filteredNodes, nodes]);

  if (loading) return <div className="empty">Loading topic map…</div>;

  return (
    <>
      <h1>Topics</h1>
      <p className="sub">
        Explore concepts without a fixed course order. The concept graph shows explicit prerequisite relationships;
        the library taxonomy shows where exercises exist across the wider mathematics map.
      </p>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className={mode === 'concepts' ? 'btn small' : 'btn ghost small'} onClick={() => setMode('concepts')}>Concept graph</button>
        <button className={mode === 'taxonomy' ? 'btn small' : 'btn ghost small'} onClick={() => setMode('taxonomy')}>Library taxonomy</button>
        <span className="sub" style={{ marginLeft: 'auto' }}>
          {coverage ? `${coverage.report.coveredSubtopicCount}/${coverage.report.totalSubtopicCount} subtopics covered · ${coverage.report.problemCount} problems · ${coverage.report.unclassifiedProblemIds.length} unclassified · ${coverage.report.unmappedLabels.length} unmapped labels` : 'Taxonomy coverage unavailable'}
        </span>
      </div>

      {mode === 'taxonomy' ? (coverage ? (
        <TaxonomyExplorer coverage={coverage} problems={problems} today={today} preferences={preferences} saving={saving}
          onPrioritize={prioritizeTags} onNavigate={onNavigate} />
      ) : <div className="card empty">Taxonomy coverage is unavailable. Open Library to inspect the coverage report.</div>) : (
        <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
          <section className="card" style={{ width: 320, maxWidth: '100%', flex: '0 0 320px' }}>
            <h2>Concept map</h2>
            <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search concepts or aliases…" />
            <div style={{ marginTop: 10, maxHeight: '65vh', overflowY: 'auto' }}>
              {grouped.map(([area, areaNodes]) => (
                <div key={area} style={{ marginBottom: 14 }}>
                  <div className="sub" style={{ fontWeight: 700, marginBottom: 6 }}>{area}</div>
                  {areaNodes.map((node) => (
                    <button
                      key={node.id}
                      className={selectedIdSafe === node.id ? 'btn small' : 'btn ghost small'}
                      style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 4 }}
                      onClick={() => { setSelectedId(node.id); setMessage(null); setError(null); }}
                    >
                      {node.label}
                    </button>
                  ))}
                </div>
              ))}
              {filteredNodes.length === 0 && <p className="sub">No concepts match this search.</p>}
            </div>
          </section>

          <section className="grow" style={{ minWidth: 0 }}>
            {!selectedNode ? <div className="card empty">No concept selected.</div> : <>
              <div className="card">
                <div className="row" style={{ alignItems: 'center' }}>
                  <div className="grow">
                    <h2 style={{ marginBottom: 4 }}>{selectedNode.label}</h2>
                    <div className="sub">{selectedNode.area ?? 'General'} · {selectedNode.id}</div>
                  </div>
                  <span className="pill">{mappedProblems.length} mapped problem(s)</span>
                </div>
                <div className="row" style={{ alignItems: 'flex-start', marginTop: 14, gap: 12 }}>
                  <div className="grow">
                    <strong>Direct prerequisites</strong>
                    {prerequisiteNodes.length
                      ? prerequisiteNodes.map((node) => <button key={node.id} className="btn ghost small" style={{ margin: '6px 6px 0 0' }} onClick={() => setSelectedId(node.id)}>{node.label}</button>)
                      : <p className="sub">No prerequisite edge recorded.</p>}
                  </div>
                  <div className="grow">
                    <strong>Direct dependents</strong>
                    {dependentNodes.length
                      ? dependentNodes.map((node) => <button key={node.id} className="btn ghost small" style={{ margin: '6px 6px 0 0' }} onClick={() => setSelectedId(node.id)}>{node.label}</button>)
                      : <p className="sub">No dependent concept recorded.</p>}
                  </div>
                </div>
              </div>

              <div className="card" style={{ marginTop: 14 }}>
                <h3>Your evidence for this concept</h3>
                {evidence.length === 0 ? (
                  <p className="sub">No direct capability evidence yet. The system does not infer a low level from missing observations.</p>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                    {evidence.map((item) => (
                      <div key={item.dimension} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 10 }}>
                        <div className="row">
                          <strong className="grow">{item.dimension.replaceAll('_', ' ')}</strong>
                          <span className="pill">{item.status}</span>
                        </div>
                        <div className="sub" style={{ marginTop: 6 }}>
                          {item.independentSuccessCount} independent success(es) · {item.assistedCount} assisted · {item.observationCount} observations
                        </div>
                        <details style={{ marginTop: 6 }}>
                          <summary className="sub">Why this status?</summary>
                          {item.reasons.map((reason, index) => <p className="sub" key={index}>{reason}</p>)}
                        </details>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card" style={{ marginTop: 14 }}>
                <div className="row" style={{ alignItems: 'center' }}>
                  <div className="grow">
                    <h3 style={{ marginBottom: 3 }}>Library problems</h3>
                    <p className="sub">Mapped by existing topic, technique, skill, theorem, or prerequisite labels. No fuzzy classification is added here.</p>
                  </div>
                  <button className="btn ghost small" onClick={() => onNavigate('library')}>Open Library</button>
                </div>
                <ProblemList problems={mappedProblems} onNavigate={onNavigate} />
                {preferenceTags.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div className="sub">Exact scheduler topic tags: {preferenceTags.join(', ')}</div>
                    <button className="btn" style={{ marginTop: 8 }} onClick={() => void prioritizeTags(newPreferenceTags)} disabled={saving || newPreferenceTags.length === 0}>
                      {saving ? 'Saving…' : 'Prioritize this topic in future practice'}
                    </button>
                  </div>
                )}
                {preferenceTags.length === 0 && <p className="sub">No exact topic tags are available for this concept, so it cannot currently be added as a scheduler preference.</p>}
              </div>
            </>}
          </section>
        </div>
      )}
      {message && <div className="sub" style={{ marginTop: 10 }}>{message} <button className="btn ghost small" onClick={() => onNavigate('today')}>Go to Today</button></div>}
      {error && <div className="err" style={{ marginTop: 10 }}>{error}</div>}
    </>
  );
}
