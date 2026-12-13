import React, { useCallback, useEffect, useState } from 'react';
import type { DiagnosticInfo } from '../shared/api';
import type { AssistanceLevel } from '../core/learner-evidence';
import type { ProbeOutcome } from '../core/diagnostic';

const BELIEF_LABELS: Record<string, string> = {
  known: 'Directly demonstrated in this diagnostic',
  inferred_known: 'Likely prerequisite (inferred)',
  gap: 'Directly identified gap',
  inferred_gap: 'Likely not yet reachable (inferred)',
  partial: 'Partial result',
  mixed: 'Conflicting direct results',
  unknown: 'Not yet assessed',
};
const DIMENSIONS = ['recall', 'understanding', 'definition_use', 'theorem_recognition', 'strategy', 'decomposition', 'execution', 'formal_communication', 'abstraction', 'transfer', 'retention', 'confidence_calibration'];

export function Diagnostic() {
  const [info, setInfo] = useState<DiagnosticInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ProbeOutcome>('success');
  const [assistance, setAssistance] = useState<AssistanceLevel>('none');
  const [showSolution, setShowSolution] = useState(false);
  const [budget, setBudget] = useState(12);
  const refresh = useCallback(async () => {
    setLoading(true);
    try { setInfo(await window.api.getDiagnostic()); setError(null); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  async function run(action: () => Promise<DiagnosticInfo>) {
    setBusy(true); setError(null);
    try { setInfo(await action()); setOutcome('success'); setAssistance('none'); setShowSolution(false); }
    catch (e) { setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); }
    finally { setBusy(false); }
  }
  if (loading && !info) return <section className="card"><p className="sub">Loading diagnostic…</p></section>;
  const placement = info?.placement, current = info?.currentProblem, last = info?.lastResult;
  const lastProblem = info?.lastAnsweredProblem, state = info?.state;
  const canStart = (info?.availableProbeCount ?? 0) > 0;
  return <div>
    <section className="card">
      <h1>Adaptive diagnostic</h1>
      <p className="sub">A bounded placement estimate from curated, independently verified problems. It is not a mastery test and does not replace normal tutoring. Self-reported results are recorded separately from tutor-verified proof attempts; graph inferences are never written as direct evidence.</p>
      {!state ? <div className="row" style={{ alignItems: 'center', gap: 12, marginTop: 14 }}>
        <label htmlFor="diagnostic-budget">Probe budget</label>
        <select id="diagnostic-budget" value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
          {[6, 8, 10, 12, 16, 20, 24, 30, 40].map((n) => <option key={n} value={n}>{n} probes</option>)}
        </select>
        <button className="btn" disabled={!canStart || busy} onClick={() => void run(() => window.api.startDiagnostic(budget))}>Start diagnostic</button>
        <span className="sub">{info?.availableProbeCount ?? 0} qualified single-concept probes available.</span>
      </div> : <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <span className="pill">{placement?.probesUsed ?? state.results.length}/{state.maxProbes} probes used</span>
        <span className="pill">{placement?.probesRemaining ?? 0} remaining</span>
        <span className="pill">{placement?.status?.replace('_', ' ') ?? 'in progress'}</span>
        <button className="btn ghost small" disabled={busy} onClick={() => {
          if (window.confirm('Cancel this diagnostic? Recorded answers remain in the evidence ledger.')) void run(() => window.api.cancelDiagnostic());
        }}>Cancel diagnostic</button>
      </div>}
      {!canStart && !state && <p className="sub">No eligible probes yet. Add problems with complete author-solution provenance, permission status, independent verification, and one unambiguous canonical concept.</p>}
    </section>
    {current && state && <section className="card">
      <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
        <div><h2>{current.nodeLabel}</h2><p className="sub">{current.book} · {current.number} · {current.dimension.replaceAll('_', ' ')}</p></div>
        <span className="pill">Probe {state.results.length + 1}</span>
      </div>
      <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{current.statement}</p>
      <p className="sub">Work independently first, then report honestly what happened. This probe samples {current.dimension.replaceAll('_', ' ')}.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginTop: 14 }}>
        <label>Your result<select value={outcome} onChange={(e) => setOutcome(e.target.value as ProbeOutcome)}>
          <option value="success">Solved correctly</option><option value="partial">Partly solved / unsure</option><option value="failure">Could not solve</option>
        </select></label>
        <label>Assistance used<select value={assistance} onChange={(e) => setAssistance(e.target.value as AssistanceLevel)}>
          <option value="none">None</option><option value="hint">Hint</option><option value="worked_example">Worked example</option><option value="solution">Read the solution</option>
        </select></label>
      </div>
      <button className="btn" style={{ marginTop: 14 }} disabled={busy} onClick={() => void run(() => window.api.submitDiagnosticResult(info.next!.probe.id, outcome, assistance))}>Record result & continue</button>
    </section>}
    {last && lastProblem && <section className="card">
      <h2>Last recorded probe</h2><p className="sub">{lastProblem.nodeLabel} · {lastProblem.book} {lastProblem.number}</p>
      <div className="row" style={{ gap: 8 }}><span className="pill">{last.outcome}</span><span className="pill">{last.assistance === 'none' ? 'self-reported independent' : 'assisted: ' + last.assistance.replace('_', ' ')}</span></div>
      {lastProblem.solution && <><button className="btn ghost small" style={{ marginTop: 12 }} onClick={() => setShowSolution((v) => !v)}>{showSolution ? 'Hide reference solution' : 'Review reference solution'}</button>{showSolution && <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, marginTop: 10 }}>{lastProblem.solution}</div>}</>}
    </section>}
    {placement && <section className="card">
      <h2>Current placement estimate</h2>
      <p className="sub">{placement.status === 'complete' ? 'The diagnostic has reached its stopping point.' : placement.status === 'budget_exhausted' ? 'The probe budget is exhausted; unresolved areas remain unclassified.' : 'This estimate updates as probes are answered.'}</p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><span className="pill">{placement.known.length} known / inferred</span><span className="pill">{placement.gaps.length} gaps</span><span className="pill">{placement.unresolved.length} unresolved</span><span className="pill">{placement.frontier.length} frontier items</span></div>
      <h3 style={{ marginTop: 18 }}>Concept assessments</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', gap: '8px 12px' }}>
        {placement.assessments.map((item) => <React.Fragment key={item.nodeId}>
          <div><strong>{item.nodeId.replaceAll('_', ' ')}</strong><div className="sub">{BELIEF_LABELS[item.belief] ?? item.belief}</div></div>
          <span className="pill">{Math.round(item.confidence * 100)}%</span><span className="sub">{item.direct ? 'direct' : 'inferred'}</span>
        </React.Fragment>)}
      </div>
      {placement.frontier.length > 0 && <><h3 style={{ marginTop: 18 }}>Learning frontier</h3>{placement.frontier.map((item) => <p className="sub" key={item.nodeId}><strong>{item.nodeId.replaceAll('_', ' ')}</strong> · {item.kind} — {item.reason}</p>)}</>}
      {placement.conflicts.length > 0 && <><h3 style={{ marginTop: 18 }}>Conflicting results</h3>{placement.conflicts.map((item) => <p className="sub" key={item}>{item}</p>)}</>}
      {placement.notes.map((note) => <p className="sub" key={note}>{note}</p>)}
      <h3 style={{ marginTop: 18 }}>Evidence by capability dimension</h3>
      {DIMENSIONS.filter((d) => placement.byDimension[d as keyof typeof placement.byDimension]).map((d) => {
        const row = placement.byDimension[d as keyof typeof placement.byDimension]!;
        return <p className="sub" key={d}>{d.replaceAll('_', ' ')}: {row.success} success · {row.partial} partial · {row.failure} failure · {row.assisted} assisted</p>;
      })}
    </section>}
    {error && <div className="err">{error}</div>}
  </div>;
}
