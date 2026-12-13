import React from 'react';
import type { Settings, TodayInfo } from '../shared/api';
import { techniqueLabelFor } from '../shared/subjects';
import { formatLabel } from '../core/pool';

export function Today(props: {
  today: TodayInfo | null;
  settings: Settings | null;
  onStart: () => void;
  goTo: (t: 'library' | 'settings' | 'topics') => void;
}) {
  const { today, settings } = props;
  if (!today) return <div className="empty">Loading…</div>;
  const pct = Math.min(100, Math.round((today.minutesUsed / today.budgetMinutes) * 100));
  const nothing = today.problemCount === 0;
  return (
    <>
      <h1>Today</h1>
      <p className="sub">The app builds a varied workout across eligible topics and formats. When the budget is used, you stop.</p>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="btn ghost small" onClick={() => props.goTo('topics')}>Explore mathematical topics</button>
      </div>

      {settings && !settings.apiKeySet && (
        <div className="card">
          <div className="note">No API key set, so the tutor is offline. You can still solve and self-grade.</div>
          <button className="btn ghost small" onClick={() => props.goTo('settings')}>Open Settings</button>
        </div>
      )}

      <div className="card">
        <div className="row">
          <div className="grow">
            <strong>{Math.round(today.minutesUsed)}</strong> of {today.budgetMinutes} minutes · {today.itemsDone} done · {today.itemsRemaining} left
          </div>
        </div>
        <div className="bar" style={{ margin: '10px 0' }}><div style={{ width: `${pct}%` }} /></div>

        {nothing ? (
          <div className="empty">
            Your library is empty. Add problems from a book first.
            <div style={{ marginTop: 12 }}><button className="btn" onClick={() => props.goTo('library')}>Open Library</button></div>
          </div>
        ) : today.done ? (
          <div className="empty">
            {today.itemsRemaining === 0 ? 'Nothing left in today’s queue.' : 'Budget used up.'} You are done for today. Coming back to it tomorrow is the point.
          </div>
        ) : (
          <>
            {today.workedExampleMode && (
              <div className="note">Two misses of the same kind in a row, so the rest of today is worked examples instead of new problems.</div>
            )}
            {(today.sessionMix.topics.length > 0 || today.sessionMix.formats.length > 0 || today.sessionMix.gatedCount > 0) && (
              <div className="row" style={{ marginBottom: 10 }}>
                <span className="sub" style={{ margin: 0 }}>Today’s mix:</span>
                {today.sessionMix.topics.map((t) => (
                  <span className="pill" key={`t-${t}`}>{techniqueLabelFor(t)}</span>
                ))}
                {today.sessionMix.formats.map((f) => (
                  <span className="pill" key={`f-${f}`}>{formatLabel(f)}</span>
                ))}
                {today.sessionMix.gatedCount > 0 && (
                  <span className="pill">{today.sessionMix.gatedCount} waiting on prerequisites</span>
                )}
              </div>
            )}
            <table>
              <tbody>
                {today.upcoming.map((u) => (
                  <tr key={u.problemId + u.mode}>
                    <td>
                      <div>{u.label}</div>
                      {u.reason?.summary && (
                        <div className="sub" style={{ margin: '2px 0 0', fontSize: 13 }}>
                          Why now: {u.reason.summary}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <span className="pill">{formatLabel(u.format)}</span>
                        <span className="pill">{u.mode === 'worked_example' ? 'worked example' : u.kind}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: 12 }}>
              <button className="btn" onClick={props.onStart}>{today.inProgress ? 'Resume' : 'Start'}</button>
            </div>
          </>
        )}
      </div>

      {today.skills.length > 0 && (
        <>
          <h2>Your levels</h2>
          <div className="card">
            <table>
              <tbody>
                {today.skills.map((s) => (
                  <tr key={s.technique}>
                    <td>{techniqueLabelFor(s.technique)}</td>
                    <td>level {s.level}/5</td>
                    <td className="sub" style={{ margin: 0 }}>{s.recent.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {today.overconfidenceRate !== null && (
              <p className="sub" style={{ margin: '10px 0 0' }}>
                Graded yourself too high on {Math.round(today.overconfidenceRate * 100)}% of your last attempts.
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
