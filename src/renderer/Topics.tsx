import React, { useEffect, useMemo, useState } from 'react';
import type { ProblemSummary, TodayInfo } from '../shared/api';
import { DEFAULT_LEARNER_PREFERENCES, type LearnerPreferences } from '../core/learner-preferences';
import { resolveConcept, seedGraph } from '../core/graph';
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

function matchingPreferenceTags(problem: ProblemSummary, selectedNodeId: string, graph: ReturnType<typeof seedGraph>): string[] {
  const topicTags = problem.topics.filter((tag) => resolveConcept(graph, tag) === selectedNodeId);
  const techniqueTags = problem.techniques.filter((id) =>
    resolveConcept(graph, id) === selectedNodeId || resolveConcept(graph, techniqueLabel(id)) === selectedNodeId,
  );
  return [...topicTags, ...techniqueTags];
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
  const [preferences, setPreferences] = useState<LearnerPreferences>(DEFAULT_LEARNER_PREFERENCES);
  const [selectedId, setSelectedId] = useState(nodes[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([window.api.listProblems(), window.api.getLearnerPreferences()])
      .then(([items, saved]) => {
        if (!alive) return;
        setProblems(items);
        setPreferences(saved);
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
    matchingPreferenceTags(problem, selectedIdSafe, graph),
  ))];
  const newPreferenceTags = preferenceTags.filter((tag) =>
    !preferences.topicInterests.some((current) => current.trim().toLowerCase() === tag.trim().toLowerCase()),
  );

  async function prioritizeTopic() {
    if (!newPreferenceTags.length) {
      setMessage('This concept already has matching topic preferences.');
      return;
    }
    if (preferences.topicInterests.length + newPreferenceTags.length > 30) {
      setError('Your preference list is full. Remove a few topic interests in Settings before adding more.');
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await window.api.saveLearnerPreferences({
        ...preferences,
        topicInterests: [...preferences.topicInterests, ...newPreferenceTags],
      });
      setPreferences(saved);
      await onRefresh();
      setMessage(`Saved ${newPreferenceTags.length} exact topic tag(s) as a soft preference. Future queue ranking may favour them; nothing is excluded.`);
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
        Explore concepts without a fixed course order. The map shows explicit prerequisite relationships,
        library problems, and evidence recorded so far. An empty evidence row means not yet observed, not weak.
      </p>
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
              {mappedProblems.length === 0 ? <div className="empty">No current library problem maps to this concept.</div> : (
                mappedProblems.map((problem) => (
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
                ))
              )}
              {preferenceTags.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div className="sub">Exact scheduler tags: {preferenceTags.join(', ')}</div>
                  <button className="btn" style={{ marginTop: 8 }} onClick={() => void prioritizeTopic()} disabled={saving}>
                    {saving ? 'Saving…' : 'Prioritize this topic in future practice'}
                  </button>
                </div>
              )}
              {preferenceTags.length === 0 && <p className="sub">No exact topic/technique tags are available for this concept, so it cannot currently be added as a scheduler preference.</p>}
              {message && <div className="row" style={{ marginTop: 10, alignItems: 'center' }}><p className="sub grow">{message}</p><button className="btn ghost small" onClick={() => onNavigate('today')}>Go to Today</button></div>}
              {error && <div className="err">{error}</div>}
            </div>
          </>}
        </section>
      </div>
    </>
  );
}
