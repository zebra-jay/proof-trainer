import React, { useMemo, useState } from 'react';
import type { CoverageInfo, ProblemSummary } from '../shared/api';
import type { CoverageAliasTarget } from '../core/corpus-coverage';
import { normalizeCoverageLabel } from '../core/corpus-coverage';

type LabelField = 'topic' | 'skill' | 'technique';

interface UnmappedLabel {
  field: LabelField;
  label: string;
}

function aliasFor(info: CoverageInfo, item: UnmappedLabel): [string, string | CoverageAliasTarget] | undefined {
  const prefix = `${item.field}:`;
  const scoped = Object.entries(info.aliases).find(([key]) =>
    key.toLowerCase().startsWith(prefix) &&
    normalizeCoverageLabel(key.slice(prefix.length)) === normalizeCoverageLabel(item.label),
  );
  if (scoped) return scoped;
  return Object.entries(info.aliases).find(([key]) =>
    !/^(topic|skill|technique):/i.test(key) &&
    normalizeCoverageLabel(key) === normalizeCoverageLabel(item.label),
  );
}

function aliasValue(value: string | CoverageAliasTarget, info: CoverageInfo): string {
  if (typeof value !== 'string') return `${value.categoryId}::${value.subtopic}`;
  const matches = info.taxonomy.categories.flatMap((category) =>
    category.subtopics.filter((subtopic) => normalizeCoverageLabel(subtopic) === normalizeCoverageLabel(value))
      .map((subtopic) => `${category.id}::${subtopic}`),
  );
  return matches.length === 1 ? matches[0] : '';
}

export function CoveragePanel({ info, problems, onChange }: {
  info: CoverageInfo | null;
  problems: ProblemSummary[];
  onChange: (info: CoverageInfo) => void;
}) {
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const options = useMemo(() => {
    if (!info) return [];
    return info.taxonomy.categories.map((category) => ({
      ...category,
      subtopics: category.subtopics,
    }));
  }, [info]);
  if (!info) return <div className="card"><div className="empty">Loading corpus coverage…</div></div>;

  const keyFor = (item: UnmappedLabel) => `${item.field}|${normalizeCoverageLabel(item.label)}`;
  const optionsFor = (field: LabelField) => options.filter((category) =>
    field === 'technique' ? category.id === 'techniques' : category.id !== 'techniques',
  );

  async function save(item: UnmappedLabel) {
    const key = keyFor(item);
    const value = selected[key] ?? '';
    const [categoryId, ...subtopicParts] = value.split('::');
    const subtopic = subtopicParts.join('::');
    if (!categoryId || !subtopic) return;
    setBusy(key);
    setError(null);
    try {
      const next = await window.api.setCoverageAlias(item.field, item.label, categoryId, subtopic);
      onChange(next);
      setSelected((current) => ({ ...current, [key]: '' }));
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    } finally {
      setBusy(null);
    }
  }

  async function remove(item: UnmappedLabel) {
    const key = keyFor(item);
    setBusy(key);
    setError(null);
    try {
      onChange(await window.api.removeCoverageAlias(item.field, item.label));
      setSelected((current) => ({ ...current, [key]: '' }));
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    } finally {
      setBusy(null);
    }
  }

  const report = info.report;
  return (
    <section className="card">
      <h2>Corpus coverage</h2>
      <p className="sub">
        Coverage against the Math Problems Vault discovery taxonomy (12 categories, 162 subtopics).
        This is a corpus map, not a curriculum order or a measure of learner mastery. Exact matches are automatic;
        cross-vocabulary mappings require your explicit review.
      </p>
      <div className="row">
        <span className="pill">{report.coveredSubtopicCount}/{report.totalSubtopicCount} subtopics covered</span>
        <span className="pill">{report.classifiedProblemCount}/{report.problemCount} problems classified</span>
        <span className="pill">{report.unclassifiedProblemIds.length} unclassified</span>
        <span className="pill">{report.unmappedLabels.length} unmapped labels</span>
      </div>

      <h3 style={{ marginTop: 16 }}>Category coverage</h3>
      {report.categories.map((category) => (
        <details key={category.id} style={{ borderTop: '1px solid var(--line)', padding: '9px 0' }}>
          <summary className="row" style={{ cursor: 'pointer' }}>
            <strong className="grow">{category.name}</strong>
            <span className="pill">{category.coveredSubtopicCount}/{category.subtopicCount} subtopics</span>
            <span className="pill">{category.problemCount} problems</span>
          </summary>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '6px 12px', padding: '10px 4px 2px' }}>
            {category.subtopics.map((subtopic) => (
              <React.Fragment key={subtopic.label}>
                <span className="sub">{subtopic.label}</span>
                <span className="pill" title={subtopic.problemIds.join(', ')}>{subtopic.problemCount}</span>
              </React.Fragment>
            ))}
          </div>
        </details>
      ))}

      {report.unclassifiedProblemIds.length > 0 && (
        <details style={{ marginTop: 14 }}>
          <summary className="sub">Unclassified problems ({report.unclassifiedProblemIds.length})</summary>
          {report.unclassifiedProblemIds.map((id) => {
            const problem = problems.find((item) => item.id === id);
            return <p className="sub" key={id}>{problem ? `${problem.book} ${problem.number}` : id}</p>;
          })}
        </details>
      )}

      <h3 style={{ marginTop: 16 }}>Unmapped labels — review exact aliases</h3>
      {report.unmappedLabels.length === 0 ? (
        <p className="sub">All current topic, skill, and technique labels map to the taxonomy.</p>
      ) : (
        report.unmappedLabels.map((item) => {
          const key = keyFor(item);
          const existing = aliasFor(info, item);
          const categories = optionsFor(item.field);
          const currentValue = selected[key] ?? (existing ? aliasValue(existing[1], info) : '');
          return (
            <div className="row" key={key} style={{ alignItems: 'center', borderTop: '1px solid var(--line)', padding: '8px 0' }}>
              <div className="grow">
                <strong>{item.label}</strong>
                <div className="sub">{item.field}{existing ? ' · reviewed alias currently applied' : ''}</div>
              </div>
              <select value={currentValue} onChange={(e) => setSelected((current) => ({ ...current, [key]: e.target.value }))}>
                <option value="">Choose a canonical subtopic…</option>
                {categories.map((category) => (
                  <optgroup key={category.id} label={category.name}>
                    {category.subtopics.map((subtopic) => (
                      <option key={category.id + ':' + subtopic} value={category.id + '::' + subtopic}>
                        {subtopic}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button className="btn small" disabled={!currentValue || busy === key} onClick={() => void save(item)}>
                {busy === key ? 'Saving…' : 'Review & map'}
              </button>
              {existing && <button className="btn ghost small" disabled={busy === key} onClick={() => void remove(item)}>Remove</button>}
            </div>
          );
        })
      )}
      {error && <div className="err">{error}</div>}

      {report.invalidAliasTargets.length > 0 && (
        <>
          <h3 style={{ marginTop: 16 }}>Invalid reviewed mappings</h3>
          {report.invalidAliasTargets.map((item) => (
            <p className="sub" key={(item.field ?? 'all') + ':' + item.alias}>
              {item.field ? item.field + ': ' : ''}{item.alias} → {item.target} (target not valid for this field)
            </p>
          ))}
        </>
      )}

      {report.prerequisites.length > 0 && (
        <details style={{ marginTop: 14 }}>
          <summary className="sub">Prerequisite labels observed separately ({report.prerequisites.length})</summary>
          {report.prerequisites.map((item) => <p className="sub" key={item.label}>{item.label} · {item.problemCount} problems</p>)}
        </details>
      )}
    </section>
  );
}
