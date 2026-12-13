import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LearnerEvidence } from '../core/learner-evidence';
import { openDb, Store } from './db';

const independent = (overrides: Partial<LearnerEvidence> = {}): LearnerEvidence => ({
  id: 'e1',
  nodeId: 'sets',
  dimension: 'definition_use',
  taskId: 'task-1',
  kind: 'independent',
  outcome: 'success',
  assistance: 'none',
  confidence: 0.9,
  quality: 0.9,
  occurredAt: '2026-12-01T10:00:00.000Z',
  provenance: { source: 'problem_attempt', sourceId: 'attempt-1' },
  ...overrides,
});

function withStore(run: (store: Store) => void): void {
  const directory = mkdtempSync(join(tmpdir(), 'proof-trainer-evidence-'));
  const db = openDb(join(directory, 'test.db'));
  try {
    run(new Store(db));
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

describe('SQLite learner evidence persistence', () => {
  it('starts with an empty versioned ledger and durably round-trips observations', () => {
    const directory = mkdtempSync(join(tmpdir(), 'proof-trainer-evidence-'));
    const path = join(directory, 'test.db');
    let db = openDb(path);
    try {
      const store = new Store(db);
      expect(store.getEvidenceLedger()).toEqual({ version: 1, observations: [] });
      const first = independent();
      const second = independent({
        id: 'e2',
        taskId: 'task-2',
        occurredAt: '2026-12-01T11:00:00.000Z',
        provenance: { source: 'problem_attempt', sourceId: 'attempt-2', note: 'second exercise' },
      });
      const ledger = store.appendEvidenceBatch([first, second]);
      expect(ledger.observations).toEqual([first, second]);
      db.close();

      db = openDb(path);
      expect(new Store(db).getEvidenceLedger()).toEqual({ version: 1, observations: [first, second] });
    } finally {
      db.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('rejects duplicate evidence IDs without changing the persisted ledger', () => {
    withStore((store) => {
      const first = independent();
      store.appendEvidence(first);
      expect(() => store.appendEvidence({ ...first, taskId: 'different-task' })).toThrow(/Duplicate evidence id/);
      expect(store.getEvidenceLedger().observations).toEqual([first]);
    });
  });

  it('enforces the 24-hour cold-retention rule at the persistence boundary', () => {
    withStore((store) => {
      store.appendEvidence(independent());
      const tooEarly = independent({
        id: 'retained-early',
        taskId: 'retention-task',
        kind: 'retained',
        occurredAt: '2026-12-02T09:59:59.999Z',
        provenance: { source: 'delayed_review', sourceId: 'review-early' },
      });
      expect(() => store.appendEvidence(tooEarly)).toThrow(/24 hours/);

      const due = { ...tooEarly, id: 'retained-due', occurredAt: '2026-12-02T10:00:00.000Z' };
      expect(store.appendEvidence(due).observations).toHaveLength(2);
    });
  });

  it('enforces distinct prior tasks and a fresh task for transfer evidence', () => {
    withStore((store) => {
      store.appendEvidence(independent());
      store.appendEvidence(independent({
        id: 'e2',
        taskId: 'task-2',
        occurredAt: '2026-12-01T11:00:00.000Z',
        provenance: { source: 'problem_attempt', sourceId: 'attempt-2' },
      }));
      const transfer = independent({
        id: 'transfer-1',
        taskId: 'transfer-task',
        kind: 'transfer',
        occurredAt: '2026-12-01T12:00:00.000Z',
        provenance: { source: 'transfer_task', sourceId: 'transfer-session', note: 'scope=near' },
      });
      expect(store.appendEvidence(transfer).observations).toHaveLength(3);
      expect(() => store.appendEvidence({
        ...transfer,
        id: 'transfer-2',
        occurredAt: '2026-12-01T13:00:00.000Z',
      })).toThrow(/task not previously attempted/);
    });
  });

  it('rolls back every row when a later item in a batch violates ledger invariants', () => {
    withStore((store) => {
      const exposure: LearnerEvidence = {
        id: 'exposure-1',
        nodeId: 'groups',
        dimension: 'recall',
        taskId: 'intro-task',
        kind: 'exposure',
        outcome: 'observed',
        assistance: 'not_recorded',
        confidence: 0.8,
        quality: null,
        occurredAt: '2026-12-01T10:00:00.000Z',
        provenance: { source: 'tutor_observation', sourceId: 'intro' },
      };
      const invalidRetained = independent({
        id: 'retained-without-practice',
        nodeId: 'groups',
        taskId: 'retention-task',
        kind: 'retained',
        occurredAt: '2026-12-03T10:00:00.000Z',
        provenance: { source: 'delayed_review', sourceId: 'review' },
      });
      expect(() => store.appendEvidenceBatch([exposure, invalidRetained])).toThrow(/prior successful independent evidence/);
      expect(store.getEvidenceLedger()).toEqual({ version: 1, observations: [] });
    });
  });

  it('validates each batch item against earlier items in that same atomic batch', () => {
    withStore((store) => {
      const first = independent();
      const retained = independent({
        id: 'retained-after-first',
        taskId: 'retention-task',
        kind: 'retained',
        occurredAt: '2026-12-02T10:00:00.000Z',
        provenance: { source: 'delayed_review', sourceId: 'review' },
      });
      expect(store.appendEvidenceBatch([first, retained]).observations).toEqual([first, retained]);
    });
  });
});
