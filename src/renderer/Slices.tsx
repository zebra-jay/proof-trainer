import React, { useCallback, useEffect, useState } from 'react';
import type { SliceSummary } from '../shared/api';

export function Slices({ onChange }: { onChange: () => void }) {
  const [slices, setSlices] = useState<SliceSummary[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setSlices(await window.api.listSlices()), []);
  useEffect(() => { void load(); }, [load]);

  async function activate(id: string) {
    setBusy(id);
    setError(null);
    try {
      setSlices(await window.api.activateSlice(id));
      onChange();
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
    setBusy(null);
  }
  async function retire(id: string) {
    setBusy(id);
    setError(null);
    try {
      setSlices(await window.api.retireSlice(id));
      onChange();
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
    setBusy(null);
  }

  const activeCount = slices.filter((slice) => slice.status === 'active').length;
  const active = slices.filter((slice) => slice.status === 'active');
  const queued = slices.filter((slice) => slice.status === 'queued');
  const completed = slices.filter((slice) => slice.status === 'stable');
  const retired = slices.filter((slice) => slice.status === 'retired');

  return (
    <>
      <h1>Material slices</h1>
      <p className="sub">Only three sections can be active across all subjects. New imports enter the active set if there is room; otherwise they wait in the queue.</p>
      <div className="card">
        <div className="row">
          <strong className="grow">Active slices</strong>
          <span className="pill">{activeCount} / 3</span>
        </div>
        <p className="sub">A slice becomes stable when every problem has a completed attempt and at least 80% of each problem's latest attempts are clean, no-hint hits. The next queued slice then activates automatically.</p>
        {error && <div className="err">{error}</div>}
      </div>
      {active.length > 0 && <h2>Active</h2>}
      {active.map((slice) => (
        <div className="card" key={slice.id}>
          <div className="row">
            <strong className="grow">{slice.subjectLabel} · {slice.book}</strong>
            <span className="pill">active</span>
          </div>
          <div>{slice.section}</div>
          <p className="sub">{slice.attemptedCount}/{slice.problemCount} problems attempted · {slice.cleanHitCount} latest clean hits</p>
          <button className="btn ghost small" disabled={busy === slice.id} onClick={() => void retire(slice.id)}>Retire slice</button>
        </div>
      ))}
      {queued.length > 0 && <h2>Waiting</h2>}
      {queued.map((slice) => (
        <div className="card" key={slice.id}>
          <div className="row">
            <strong className="grow">{slice.subjectLabel} · {slice.book}</strong>
            <span className="pill">queued</span>
          </div>
          <div>{slice.section}</div>
          <p className="sub">{slice.problemCount} problems · {slice.attemptedCount} attempted</p>
          <button className="btn" disabled={busy === slice.id || activeCount >= 3} onClick={() => void activate(slice.id)}>Activate</button>
        </div>
      ))}
      {completed.length > 0 && <h2>Stable</h2>}
      {completed.map((slice) => (
        <div className="card" key={slice.id}>
          <div className="row">
            <strong className="grow">{slice.subjectLabel} · {slice.book}</strong>
            <span className="pill">stable</span>
          </div>
          <div>{slice.section}</div>
          <p className="sub">{slice.cleanHitCount}/{slice.problemCount} latest clean hits</p>
          <button className="btn ghost small" disabled={busy === slice.id} onClick={() => void retire(slice.id)}>Retire</button>
        </div>
      ))}
      {retired.length > 0 && <h2>Retired</h2>}
      {retired.map((slice) => (
        <div className="card" key={slice.id}>
          <div className="row"><strong className="grow">{slice.subjectLabel} · {slice.book}</strong><span className="pill">retired</span></div>
          <div>{slice.section}</div>
        </div>
      ))}
      {slices.length === 0 && <div className="empty">No material slices yet. Import a textbook section or add a problem in Library.</div>}
    </>
  );
}
