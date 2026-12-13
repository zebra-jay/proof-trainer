import { describe, expect, it } from 'vitest';
import {
  EMPTY_EVIDENCE_LEDGER, recordEvidence, summarizeCapability, summarizeEvidence,
  type EvidenceKind, type LearnerEvidence,
} from './learner-evidence';

function observation(
  id: string,
  kind: EvidenceKind,
  over: Partial<LearnerEvidence> = {},
): LearnerEvidence {
  const assistance = kind === 'assisted' ? 'hint' : 'none';
  return {
    id,
    nodeId: 'subgroups',
    dimension: 'definition_use',
    taskId: id,
    kind,
    outcome: kind === 'exposure' ? 'observed' : 'success',
    assistance,
    confidence: 0.9,
    quality: kind === 'exposure' ? null : 0.9,
    occurredAt: '2026-12-01T10:00:00Z',
    provenance: { source: 'problem_attempt', sourceId: `problem-${id}` },
    ...over,
  };
}

describe('atomic-skill learner evidence', () => {
  it('starts unseen and records exposure without claiming capability', () => {
    const unseen = summarizeCapability(EMPTY_EVIDENCE_LEDGER, 'subgroups', 'definition_use');
    expect(unseen.status).toBe('unseen');

    const ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('e1', 'exposure'));
    const summary = summarizeCapability(ledger, 'subgroups', 'definition_use');
    expect(summary.status).toBe('exposed');
    expect(summary.exposureCount).toBe(1);
    expect(summary.independentSuccessCount).toBe(0);
  });

  it('keeps assisted success distinct from independent evidence', () => {
    const ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('a1', 'assisted'));
    const summary = summarizeCapability(ledger, 'subgroups', 'definition_use');
    expect(summary.status).toBe('assisted');
    expect(summary.assistedCount).toBe(1);
    expect(summary.independentSuccessCount).toBe(0);
  });

  it('does not infer mastery from one highly confident independent success', () => {
    const ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', {
      confidence: 1,
      quality: 1,
    }));
    const summary = summarizeCapability(ledger, 'subgroups', 'definition_use');
    expect(summary.status).toBe('emerging');
    expect(summary.distinctIndependentTasks).toBe(1);
    expect(summary.reasons.join(' ')).toContain('single successful task');
  });

  it('requires repeated independent success on distinct tasks for demonstrated status', () => {
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', { taskId: 'task-a' }));
    ledger = recordEvidence(ledger, observation('i2', 'independent', { taskId: 'task-a' }));
    expect(summarizeCapability(ledger, 'subgroups', 'definition_use').status).toBe('emerging');

    ledger = recordEvidence(ledger, observation('i3', 'independent', { taskId: 'task-b' }));
    const summary = summarizeCapability(ledger, 'subgroups', 'definition_use');
    expect(summary.status).toBe('demonstrated');
    expect(summary.distinctIndependentTasks).toBe(2);
  });

  it('requires both delayed retention and distinct transfer for durable status', () => {
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', { taskId: 'task-a' }));
    ledger = recordEvidence(ledger, observation('i2', 'independent', { taskId: 'task-b' }));
    ledger = recordEvidence(ledger, observation('r1', 'retained', {
      taskId: 'delayed-recall',
      occurredAt: '2026-12-02T10:00:00Z',
      provenance: { source: 'delayed_review', sourceId: 'review-1' },
    }));
    expect(summarizeCapability(ledger, 'subgroups', 'definition_use').status).toBe('demonstrated');

    ledger = recordEvidence(ledger, observation('t1', 'transfer', {
      taskId: 'novel-context',
      occurredAt: '2026-12-03T10:00:00Z',
      provenance: { source: 'transfer_task', sourceId: 'transfer-1' },
    }));
    const summary = summarizeCapability(ledger, 'subgroups', 'definition_use');
    expect(summary.status).toBe('durable');
    expect(summary.retainedSuccessCount).toBe(1);
    expect(summary.transferSuccessCount).toBe(1);
  });

  it('does not count partial, failed, or low-quality results as successful evidence', () => {
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', { taskId: 'task-a', outcome: 'partial' }));
    ledger = recordEvidence(ledger, observation('i2', 'independent', { taskId: 'task-b', quality: 0.69 }));
    ledger = recordEvidence(ledger, observation('i3', 'independent', { taskId: 'task-c', confidence: 0.49 }));
    const summary = summarizeCapability(ledger, 'subgroups', 'definition_use');
    expect(summary.status).toBe('emerging');
    expect(summary.independentSuccessCount).toBe(0);
  });

  it('validates evidence and rejects duplicate IDs rather than overwriting history', () => {
    const valid = observation('i1', 'independent');
    expect(() => recordEvidence(EMPTY_EVIDENCE_LEDGER, { ...valid, confidence: 1.1 })).toThrow(/confidence/);
    expect(() => recordEvidence(EMPTY_EVIDENCE_LEDGER, { ...valid, occurredAt: 'yesterday' })).toThrow(/ISO-8601/);
    expect(() => recordEvidence(EMPTY_EVIDENCE_LEDGER, { ...valid, assistance: 'hint' })).toThrow(/assistance/);

    const ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, valid);
    expect(() => recordEvidence(ledger, valid)).toThrow(/Duplicate evidence id/);
    expect(ledger.observations).toHaveLength(1);
  });

  it('returns deterministic summaries grouped by canonical node and capability', () => {
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('b1', 'exposure', {
      nodeId: 'cosets', dimension: 'recall',
    }));
    ledger = recordEvidence(ledger, observation('a1', 'exposure', {
      nodeId: 'subgroups', dimension: 'strategy',
    }));
    ledger = recordEvidence(ledger, observation('a2', 'exposure', {
      nodeId: 'subgroups', dimension: 'definition_use',
    }));
    const summaries = summarizeEvidence(ledger);
    expect(summaries.map((item) => `${item.nodeId}:${item.dimension}`)).toEqual([
      'cosets:recall', 'subgroups:definition_use', 'subgroups:strategy',
    ]);
  });


  it('rejects retained evidence without prior independent success or before the 24-hour boundary', () => {
    expect(() => recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('r0', 'retained', {
      occurredAt: '2026-12-03T10:00:00Z',
    }))).toThrow(/prior successful independent/);

    const practiced = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', {
      occurredAt: '2026-12-01T10:00:00Z',
    }));
    expect(() => recordEvidence(practiced, observation('r1', 'retained', {
      occurredAt: '2026-12-02T09:59:59Z',
      provenance: { source: 'delayed_review', sourceId: 'review-early' },
    }))).toThrow(/24 hours/);

    const exactBoundary = recordEvidence(practiced, observation('r2', 'retained', {
      occurredAt: '2026-12-02T10:00:00Z',
      provenance: { source: 'delayed_review', sourceId: 'review-boundary' },
    }));
    expect(exactBoundary.observations.at(-1)?.kind).toBe('retained');
  });

  it('measures retention from the latest relevant practice, including later assistance', () => {
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', {
      occurredAt: '2026-12-01T10:00:00Z',
    }));
    ledger = recordEvidence(ledger, observation('a1', 'assisted', {
      occurredAt: '2026-12-02T10:00:00Z',
    }));
    expect(() => recordEvidence(ledger, observation('r1', 'retained', {
      occurredAt: '2026-12-03T09:00:00Z',
      provenance: { source: 'delayed_review', sourceId: 'review-too-soon' },
    }))).toThrow(/24 hours/);
    expect(() => recordEvidence(ledger, observation('r2', 'retained', {
      occurredAt: '2026-12-03T10:00:00Z',
      provenance: { source: 'delayed_review', sourceId: 'review-due' },
    }))).not.toThrow();
  });

  it('requires demonstrated independent success on two distinct tasks before transfer', () => {
    const one = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', {
      taskId: 'task-a',
    }));
    expect(() => recordEvidence(one, observation('t1', 'transfer', {
      taskId: 'transfer-task',
      provenance: { source: 'transfer_task', sourceId: 'transfer-early' },
    }))).toThrow(/two distinct tasks/);

    const demonstrated = recordEvidence(one, observation('i2', 'independent', {
      taskId: 'task-b',
    }));
    const transferred = recordEvidence(demonstrated, observation('t1', 'transfer', {
      taskId: 'transfer-task',
      provenance: { source: 'transfer_task', sourceId: 'transfer-valid' },
    }));
    expect(summarizeCapability(transferred, 'subgroups', 'definition_use').transferSuccessCount).toBe(1);
  });

  it('rejects transfer evidence dated before the demonstrated work', () => {
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', {
      taskId: 'task-a', occurredAt: '2026-12-02T10:00:00Z',
    }));
    ledger = recordEvidence(ledger, observation('i2', 'independent', {
      taskId: 'task-b', occurredAt: '2026-12-03T10:00:00Z',
    }));
    expect(() => recordEvidence(ledger, observation('t1', 'transfer', {
      taskId: 'transfer-task', occurredAt: '2026-12-02T09:00:00Z',
      provenance: { source: 'transfer_task', sourceId: 'transfer-retroactive' },
    }))).toThrow(/cannot predate/);
  });

  it('rejects transfer evidence that reuses a previously attempted task', () => {
    let ledger = recordEvidence(EMPTY_EVIDENCE_LEDGER, observation('i1', 'independent', { taskId: 'task-a' }));
    ledger = recordEvidence(ledger, observation('i2', 'independent', { taskId: 'task-b' }));
    expect(() => recordEvidence(ledger, observation('t1', 'transfer', {
      taskId: 'task-a',
      provenance: { source: 'transfer_task', sourceId: 'transfer-repeat' },
    }))).toThrow(/not previously attempted/);
  });

  it('does not mutate the prior ledger when appending', () => {
    const original = EMPTY_EVIDENCE_LEDGER;
    const next = recordEvidence(original, observation('i1', 'independent'));
    expect(original.observations).toHaveLength(0);
    expect(next.observations).toHaveLength(1);
  });
});
