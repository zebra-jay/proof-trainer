import { describe, expect, it } from 'vitest';
import { seedGraph } from './graph';
import { EMPTY_EVIDENCE_LEDGER, recordEvidence, summarizeCapability, type EvidenceLedger, type LearnerEvidence } from './learner-evidence';
import {
  DEFAULT_RETENTION_POLICY, assessmentReport, buildAssessmentEvidence, dueRetention, planAssessments,
  retentionStatus, selectColdTask, selectTransferTask, transferNeeds, type AssessmentTask,
} from './retention';

const g = seedGraph();
const D = (day: number, hour = 0) => new Date(Date.UTC(2026, 0, 1 + day, hour)).toISOString();
let n = 0;
const ev = (o: Partial<LearnerEvidence> & Pick<LearnerEvidence, 'kind' | 'taskId' | 'occurredAt'>): LearnerEvidence => ({
  id: `e${++n}`, nodeId: 'cosets', dimension: 'execution', outcome: 'success', assistance: 'none', confidence: 0.9, quality: 0.9,
  provenance: { source: 'problem_attempt', sourceId: `s${n}` }, ...o,
});
const ledgerOf = (...items: LearnerEvidence[]): EvidenceLedger => items.reduce((l, e) => recordEvidence(l, e), EMPTY_EVIDENCE_LEDGER);
const task = (id: string, nodeIds: string[], templateGroup?: string, format?: string): AssessmentTask => ({ id, nodeIds, templateGroup, format });

describe('retention scheduling', () => {
  it('has nothing to retain without independent success', () => {
    const l = ledgerOf(ev({ kind: 'assisted', assistance: 'hint', taskId: 't1', occurredAt: D(0) }));
    expect(retentionStatus(l, 'cosets', 'execution', D(30)).stage).toBe('not_ready');
    expect(dueRetention(l, D(30))).toEqual([]);
  });

  it('schedules the first cold check after the first interval', () => {
    const l = ledgerOf(ev({ kind: 'independent', taskId: 't1', occurredAt: D(0) }));
    const early = retentionStatus(l, 'cosets', 'execution', D(1));
    expect(early.stage).toBe('scheduled');
    expect(early.dueAt).toBe(D(2));
    const late = retentionStatus(l, 'cosets', 'execution', D(5));
    expect(late.stage).toBe('due');
    expect(late.overdueDays).toBe(3);
  });

  it('lengthens the interval after each retained success', () => {
    const l = ledgerOf(
      ev({ kind: 'independent', taskId: 't1', occurredAt: D(0) }),
      ev({ kind: 'retained', taskId: 't2', occurredAt: D(3), provenance: { source: 'delayed_review', sourceId: 'r1' } }),
    );
    const s = retentionStatus(l, 'cosets', 'execution', D(4));
    expect(s.stage).toBe('scheduled');
    expect(s.dueAt).toBe(D(10)); // 3 + 7
    expect(s.retainedSuccesses).toBe(1);
  });

  it('treats a failed retained check as regression and restarts the ladder after recovery', () => {
    const base = [
      ev({ kind: 'independent', taskId: 't1', occurredAt: D(0) }),
      ev({ kind: 'retained', taskId: 't2', occurredAt: D(3), provenance: { source: 'delayed_review', sourceId: 'r1' } }),
      ev({ kind: 'retained', taskId: 't3', occurredAt: D(12), outcome: 'failure', quality: 0.2, provenance: { source: 'delayed_review', sourceId: 'r2' } }),
    ];
    const failed = ledgerOf(...base);
    const s = retentionStatus(failed, 'cosets', 'execution', D(12, 12));
    expect(s.stage).toBe('regressed');
    expect(s.dueAt).toBe(D(13));
    const recovered = ledgerOf(...base, ev({ kind: 'retained', taskId: 't4', occurredAt: D(14), provenance: { source: 'delayed_review', sourceId: 'r3' } }));
    const r = retentionStatus(recovered, 'cosets', 'execution', D(15));
    expect(r.stage).toBe('scheduled');
    expect(r.dueAt).toBe(D(16)); // ladder restarted: 14 + 2
  });

  it('orders regressed first, then most overdue', () => {
    const l = ledgerOf(
      ev({ kind: 'independent', taskId: 'a', occurredAt: D(0), nodeId: 'sets' }),
      ev({ kind: 'independent', taskId: 'b', occurredAt: D(0), nodeId: 'functions' }),
      ev({ kind: 'independent', taskId: 'c', occurredAt: D(8), nodeId: 'relations' }),
      ev({ kind: 'independent', taskId: 'd', occurredAt: D(0), nodeId: 'cosets' }),
      ev({ kind: 'retained', taskId: 'e', occurredAt: D(5), outcome: 'failure', quality: 0.2, nodeId: 'cosets', provenance: { source: 'delayed_review', sourceId: 'r' } }),
    );
    const due = dueRetention(l, D(20)).map((s) => `${s.nodeId}:${s.stage}`);
    expect(due[0]).toBe('cosets:regressed');
    expect(due.slice(1)).toEqual(['functions:due', 'sets:due', 'relations:due']);
  });

  it('rejects an invalid now', () => {
    expect(() => retentionStatus(EMPTY_EVIDENCE_LEDGER, 'sets', 'recall', 'soon')).toThrow(/ISO/);
  });
});

describe('task selection', () => {
  const l = ledgerOf(
    ev({ kind: 'independent', taskId: 'c1', occurredAt: D(0) }),
    ev({ kind: 'independent', taskId: 'c2', occurredAt: D(1) }),
  );
  const pool = [
    task('c1', ['cosets'], 'T-A', 'full_proof'),
    task('c2', ['cosets'], 'T-A', 'full_proof'),
    task('c3', ['cosets'], 'T-A', 'fluency_drill'),
    task('c4', ['cosets'], 'T-B', 'full_proof'),
    task('x1', ['cosets', 'eigenvalues'], 'T-C', 'example_counterexample'),
    task('other', ['sets'], 'T-Z'),
  ];

  it('prefers an unseen task with a different template for cold retrieval', () => {
    const sel = selectColdTask(l, 'cosets', 'execution', pool);
    expect(sel.weaker).toBe(false);
    expect(['c4', 'x1']).toContain(sel.task!.id);
    expect(sel.reasons.join(' ')).toMatch(/Unseen/);
  });

  it('flags repeats as weaker and reports an empty pool honestly', () => {
    const only = [task('c1', ['cosets']), task('c2', ['cosets'])];
    const rep = selectColdTask(l, 'cosets', 'execution', only);
    expect(rep.weaker).toBe(true);
    expect(rep.reasons[0]).toMatch(/weaker/);
    const none = selectColdTask(l, 'cosets', 'execution', [task('o', ['sets'])]);
    expect(none.task).toBeNull();
  });

  it('near transfer never reuses a task or template; far transfer needs another area', () => {
    const near = selectTransferTask(l, g, 'cosets', 'execution', 'near', pool);
    expect(near.task).not.toBeNull();
    expect(['c1', 'c2', 'c3']).not.toContain(near.task!.id); // same template T-A as used tasks
    const far = selectTransferTask(l, g, 'cosets', 'execution', 'far', pool);
    expect(far.task!.id).toBe('x1');
    const noFar = selectTransferTask(l, g, 'cosets', 'execution', 'far', pool.filter((t) => t.id !== 'x1'));
    expect(noFar.task).toBeNull();
    expect(noFar.reasons[0]).toMatch(/another area/);
    const noneLeft = selectTransferTask(l, g, 'cosets', 'execution', 'near', pool.filter((t) => t.templateGroup === 'T-A'));
    expect(noneLeft.task).toBeNull();
  });

  it('never selects tasks marked ineligible by prerequisite or corpus gating', () => {
    const tasks = [
      task('c1', ['cosets'], 'T-A'),
      task('c2', ['cosets'], 'T-A'),
      { ...task('blocked', ['cosets'], 'T-B'), eligible: false },
      { ...task('ready', ['cosets'], 'T-C'), eligible: true },
    ];
    expect(selectColdTask(l, 'cosets', 'execution', tasks).task?.id).toBe('ready');
    expect(selectTransferTask(l, g, 'cosets', 'execution', 'near', tasks).task?.id).toBe('ready');
  });

  it('blocks transfer when prior task template history or the new task group is unknown', () => {
    const missingPrior = [
      task('c1', ['cosets']),
      task('c2', ['cosets'], 'T-A'),
      task('new', ['cosets'], 'T-B'),
    ];
    const blocked = selectTransferTask(l, g, 'cosets', 'execution', 'near', missingPrior);
    expect(blocked.task).toBeNull();
    expect(blocked.reasons[0]).toMatch(/earlier tasks lack/);

    const noNewGroup = [
      task('c1', ['cosets'], 'T-A'),
      task('c2', ['cosets'], 'T-A'),
      task('new', ['cosets']),
    ];
    expect(selectTransferTask(l, g, 'cosets', 'execution', 'near', noNewGroup).task).toBeNull();
  });

 });

describe('transfer needs and planning', () => {
  const demonstrated = (node: string) => [
    ev({ kind: 'independent', taskId: `${node}-1`, occurredAt: D(0), nodeId: node }),
    ev({ kind: 'independent', taskId: `${node}-2`, occurredAt: D(1), nodeId: node }),
  ];

  it('only asks for transfer once a capability is demonstrated, near before far', () => {
    expect(transferNeeds(ledgerOf(ev({ kind: 'independent', taskId: 'a', occurredAt: D(0) })))).toEqual([]);
    const l = ledgerOf(...demonstrated('cosets'));
    expect(transferNeeds(l).map((t) => t.scope)).toEqual(['near']);
    const withNear = recordEvidence(l, ev({ kind: 'transfer', taskId: 'n1', occurredAt: D(2), provenance: { source: 'transfer_task', sourceId: 'x', note: 'scope=near' } }));
    expect(transferNeeds(withNear).map((t) => t.scope)).toEqual(['far']);
    const withFar = recordEvidence(withNear, ev({ kind: 'transfer', taskId: 'n2', occurredAt: D(3), provenance: { source: 'transfer_task', sourceId: 'y', note: 'scope=far' } }));
    expect(transferNeeds(withFar)).toEqual([]);
  });

  it('builds a prioritised plan with distinct tasks and surfaces corpus gaps', () => {
    const l = ledgerOf(
      ...demonstrated('cosets'),
      ev({ kind: 'independent', taskId: 'old', occurredAt: D(0), nodeId: 'sets' }),
      ev({ kind: 'independent', taskId: 'old2', occurredAt: D(0), nodeId: 'functions' }),
    );
    const pool = [
      task('s-new', ['sets'], 'S1'),
      task('c-new', ['cosets'], 'C-new'),
      task('c-also', ['cosets'], 'C-new'),
    ];
    const plan = planAssessments(l, g, pool, D(10));
    expect(plan[0].kind).toBe('retention');
    const kinds = plan.map((p) => `${p.kind}:${p.nodeId}`);
    expect(kinds).toContain('retention:sets');
    expect(kinds).toContain('retention:functions');
    const tasks = plan.filter((p) => p.task).map((p) => p.task!.id);
    expect(new Set(tasks).size).toBe(tasks.length);
    const fn = plan.find((p) => p.nodeId === 'functions')!;
    expect(fn.task).toBeNull();
    expect(fn.blocked).toMatch(/No task/);
    expect(plan.filter((p) => p.nodeId === 'cosets')).toHaveLength(1); // one item per capability
    expect(planAssessments(l, g, pool, D(10), { max: 1 })).toHaveLength(1);
  });

  it('plans nothing for an empty ledger', () => {
    expect(planAssessments(EMPTY_EVIDENCE_LEDGER, g, [], D(1))).toEqual([]);
  });
});

describe('evidence construction and downgrades', () => {
  const base = ledgerOf(
    ev({ kind: 'independent', taskId: 'c1', occurredAt: D(0) }),
    ev({ kind: 'independent', taskId: 'c2', occurredAt: D(1) }),
  );
  const pool = [task('c1', ['cosets'], 'T-A'), task('c2', ['cosets'], 'T-A'), task('c9', ['cosets'], 'T-B'), task('c8', ['cosets'], 'T-A')];
  const out = (o: Partial<Parameters<typeof buildAssessmentEvidence>[2]>) => ({
    id: 'new', nodeId: 'cosets', dimension: 'execution' as const, task: pool[2], intended: 'retained' as const, outcome: 'success' as const,
    quality: 0.9, assistance: 'none' as const, occurredAt: D(10), sourceId: 'sess', ...o,
  });

  it('grants retained only for a genuinely delayed, unaided attempt', () => {
    const ok = buildAssessmentEvidence(base, pool, out({}));
    expect(ok.downgraded).toBe(false);
    expect(ok.evidence.kind).toBe('retained');
    expect(ok.evidence.provenance.source).toBe('delayed_review');
    expect(() => recordEvidence(base, ok.evidence)).not.toThrow();

    const soon = buildAssessmentEvidence(base, pool, out({ occurredAt: D(1, 6) }));
    expect(soon.downgraded).toBe(true);
    expect(soon.evidence.kind).toBe('independent');
    expect(soon.reasons[0]).toMatch(/at least 1/);
  });

  it('never records helped attempts as retained or transfer', () => {
    const helped = buildAssessmentEvidence(base, pool, out({ assistance: 'hint' }));
    expect(helped.evidence.kind).toBe('assisted');
    expect(() => recordEvidence(base, helped.evidence)).not.toThrow();
    const helpedTransfer = buildAssessmentEvidence(base, pool, out({ intended: 'transfer', assistance: 'solution' }));
    expect(helpedTransfer.evidence.kind).toBe('assisted');
  });

  it('refuses to call a repeated task or same template "transfer"', () => {
    const same = buildAssessmentEvidence(base, pool, out({ intended: 'transfer', task: pool[0] }));
    expect(same.evidence.kind).toBe('independent');
    expect(same.reasons[0]).toMatch(/already used/);
    const tpl = buildAssessmentEvidence(base, pool, out({ intended: 'transfer', task: pool[3] }));
    expect(tpl.evidence.kind).toBe('independent');
    expect(tpl.reasons[0]).toMatch(/template/);
    const ok = buildAssessmentEvidence(base, pool, out({ intended: 'transfer', task: pool[2], scope: 'far' }));
    expect(ok.evidence.kind).toBe('transfer');
    expect(ok.evidence.provenance.note).toBe('scope=far');
  });

  it('downgrades transfer when reviewed template identity is missing', () => {
    const newTask = task('fresh-without-template', ['cosets']);
    const result = buildAssessmentEvidence(base, [...pool, newTask], out({
      intended: 'transfer', task: newTask,
    }));
    expect(result.evidence.kind).toBe('independent');
    expect(result.reasons[0]).toMatch(/explicit reviewed template-group/);

    const priorWithoutGroup = [task('c1', ['cosets']), task('c2', ['cosets']), task('fresh', ['cosets'], 'T-new')];
    const blocked = buildAssessmentEvidence(base, priorWithoutGroup, out({
      intended: 'transfer', task: priorWithoutGroup[2],
    }));
    expect(blocked.evidence.kind).toBe('independent');
    expect(blocked.reasons[0]).toMatch(/Earlier tasks lack/);
  });

  it('first attempt with no prior practice is not retention', () => {
    const r = buildAssessmentEvidence(EMPTY_EVIDENCE_LEDGER, pool, out({}));
    expect(r.evidence.kind).toBe('independent');
    expect(r.reasons[0]).toMatch(/nothing is being retained/);
  });

  it('reaches durable only through qualifying retention and transfer evidence', () => {
    let l = base;
    expect(summarizeCapability(l, 'cosets', 'execution').status).toBe('demonstrated');
    // a same-day "retention" attempt is downgraded and does not make the capability durable
    const fake = buildAssessmentEvidence(l, pool, out({ id: 'f1', occurredAt: D(1, 2) }));
    l = recordEvidence(l, fake.evidence);
    expect(summarizeCapability(l, 'cosets', 'execution').status).toBe('demonstrated');
    const retainedTask = task('c7', ['cosets'], 'T-D');
    const ret = buildAssessmentEvidence(l, [...pool, retainedTask], out({ id: 'r1', occurredAt: D(9), task: retainedTask }));
    l = recordEvidence(l, ret.evidence);
    expect(summarizeCapability(l, 'cosets', 'execution').status).toBe('demonstrated'); // retention alone is not enough
    const fresh = task('c10', ['cosets'], 'T-E');
    const tr = buildAssessmentEvidence(l, [...pool, retainedTask, fresh], out({ id: 't1', intended: 'transfer', occurredAt: D(10), task: fresh }));
    l = recordEvidence(l, tr.evidence);
    expect(summarizeCapability(l, 'cosets', 'execution').status).toBe('durable');
  });
});

describe('assessment report', () => {
  it('summarises retention, transfer and the next step per capability', () => {
    const l = ledgerOf(
      ev({ kind: 'independent', taskId: 'c1', occurredAt: D(0) }),
      ev({ kind: 'independent', taskId: 'c2', occurredAt: D(1) }),
      ev({ kind: 'independent', taskId: 'e1', occurredAt: D(0), nodeId: 'eigenvalues' }),
      ev({ kind: 'retained', taskId: 'e2', occurredAt: D(3), outcome: 'failure', quality: 0.2, nodeId: 'eigenvalues', provenance: { source: 'delayed_review', sourceId: 'q' } }),
    );
    const rep = assessmentReport(l, D(2, 12), DEFAULT_RETENTION_POLICY);
    const cosets = rep.find((r) => r.nodeId === 'cosets')!;
    expect(cosets.status).toBe('demonstrated');
    expect(cosets.transfer).toBe('none');
    expect(cosets.nextStep).toMatch(/Delayed cold check is due|near transfer/);
    const eig = assessmentReport(l, D(4), DEFAULT_RETENTION_POLICY).find((r) => r.nodeId === 'eigenvalues')!;
    expect(eig.retention.stage).toBe('regressed');
    expect(eig.nextStep).toMatch(/Repair/);
  });
});
