import React from 'react';
import type { CapabilityProgress, TodayInfo } from '../shared/api';
import { SEED_NODES } from '../core/graph';

const nodeLabels = new Map(SEED_NODES.map((node) => [node.id, node.label]));
const dimensionLabels: Record<string, string> = {
  recall: 'Recall',
  understanding: 'Understanding',
  definition_use: 'Definition use',
  theorem_recognition: 'Theorem recognition',
  strategy: 'Strategy',
  decomposition: 'Proof decomposition',
  execution: 'Proof execution',
  formal_communication: 'Formal communication',
  abstraction: 'Abstraction',
  transfer: 'Transfer',
  retention: 'Retention',
  confidence_calibration: 'Confidence calibration',
};

function dateLabel(value: string | null): string {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function CapabilityCard({ item }: { item: CapabilityProgress }) {
  const retentionLabel = item.retention.stage === 'due'
    ? 'Retention due'
    : item.retention.stage === 'regressed'
      ? 'Retention regressed'
      : item.retention.stage === 'scheduled'
        ? 'Retention scheduled'
        : 'Retention not ready';
  return (
    <section className="card" key={item.nodeId + ':' + item.dimension}>
      <div className="row">
        <div className="grow">
          <strong>{nodeLabels.get(item.nodeId) ?? item.nodeId}</strong>
          <div className="sub" style={{ margin: '3px 0 0' }}>
            {dimensionLabels[item.dimension] ?? item.dimension}
          </div>
        </div>
        <span className="pill">{item.status}</span>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <span className="pill">{item.independentSuccessCount} independent successes</span>
        <span className="pill">{item.distinctIndependentTasks} distinct tasks</span>
        <span className="pill">{item.assistedCount} assisted observations</span>
        <span className="pill">{item.exposureCount} exposures</span>
      </div>

      <div className="row" style={{ marginTop: 8 }}>
        <span className="pill">{retentionLabel}</span>
        <span className="pill">Transfer: {item.transfer}</span>
        {item.transferFailures > 0 && <span className="pill">{item.transferFailures} unsuccessful transfer checks</span>}
      </div>

      <p className="sub" style={{ margin: '10px 0 0' }}>{item.nextStep}</p>
      <p className="sub" style={{ margin: '4px 0 0' }}>
        {item.retention.reason}
        {item.retention.dueAt ? ` Next cold check: ${dateLabel(item.retention.dueAt)}.` : ''}
      </p>
      {item.reasons.length > 0 && (
        <ul className="sub" style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          {item.reasons.map((reason, index) => <li key={index}>{reason}</li>)}
        </ul>
      )}
    </section>
  );
}

export function Progress({ today }: { today: TodayInfo | null }) {
  if (!today) return <div className="empty">Loading…</div>;
  const items = today.capabilityProgress;
  return (
    <>
      <h1>Progress</h1>
      <p className="sub">
        This is an evidence record, not a single mathematical level. Capabilities are tracked separately;
        only concepts with recorded observations appear here. Assisted work never counts as independent mastery.
      </p>
      {items.length === 0 ? (
        <div className="card">
          <div className="empty">
            No capability evidence has been recorded yet. Complete a cold attempt with a reviewed tutor verdict
            to begin building this record. Hints, worked examples, offline self-grading, and disputed verdicts
            are kept out of independent evidence.
          </div>
        </div>
      ) : (
        <>
          <p className="sub">{items.length === 1 ? '1 observed capability' : `${items.length} observed capabilities`}</p>
          {items.map((item) => <CapabilityCard key={item.nodeId + ':' + item.dimension} item={item} />)}
        </>
      )}
    </>
  );
}
