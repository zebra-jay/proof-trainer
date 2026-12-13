import React, { useEffect, useRef, useState } from 'react';
import type { AttemptView, FinishResult } from '../shared/api';
import type { ErrorType, Outcome } from '../shared/types';
import type { Technique } from '../shared/techniques';

import { ERROR_LABELS } from '../core/grading';
import { formatLabel } from '../core/pool';
import { HINT_NAMES } from '../core/session';
import { MathText } from './Math';

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

export function Session({ onExit }: { onExit: () => void }) {
  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [result, setResult] = useState<FinishResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function next() {
    setResult(null);
    setLoading(true);
    try {
      setAttempt(await window.api.startAttempt());
    } catch (e) {
      setError(clean(e));
    }
    setLoading(false);
  }
  useEffect(() => {
    void next();
  }, []);

  // Stuck cap: check once a minute while working.
  const id = attempt?.id;
  const phase = attempt?.phase;
  useEffect(() => {
    if (!id || phase !== 'working' || attempt?.mode !== 'cold') return;
    const t = setInterval(() => {
      window.api.pollStuck(id).then(setAttempt).catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, [id, phase]);

  async function run<T>(fn: () => Promise<T>, then: (v: T) => void) {
    setBusy(true);
    setError(null);
    try {
      then(await fn());
    } catch (e) {
      setError(clean(e));
    }
    setBusy(false);
  }

  if (loading) return <div className="empty">Loading…</div>;

  if (result) {
    return <Result result={result} onNext={next} onExit={onExit} />;
  }
  if (!attempt) {
    return (
      <div className="empty">
        Nothing left for today. That is the end of the session.
        <div style={{ marginTop: 12 }}><button className="btn" onClick={onExit}>Back</button></div>
      </div>
    );
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="btn ghost small" onClick={onExit}>← Leave (progress is saved)</button>
        <span className="pill">{attempt.mode === 'worked_example' ? 'worked example' : attempt.kind}</span>
        <span className="pill">{formatLabel(attempt.problem.format)}</span>
        <span className="pill">difficulty {attempt.problem.difficulty}</span>
        <span className="pill">hint level {attempt.hintLevel}: {HINT_NAMES[attempt.hintLevel]}</span>
      </div>
      <div className="card">
        <strong>{attempt.problem.book} {attempt.problem.number}</strong>
        {attempt.selectionReason && (
          <p className="sub" style={{ margin: '4px 0 8px', fontSize: 13 }}>
            Why this problem now: {attempt.selectionReason.summary}
          </p>
        )}
        <div className="statement"><MathText text={attempt.problem.statement} /></div>
      </div>
      {error && <div className="err">{error}</div>}

      {attempt.phase === 'plan' && <PlanForm techniques={attempt.problem.availableTechniques} tutorOnline={attempt.tutorOnline} busy={busy} onSubmit={(t, x) => run(() => window.api.submitPlan(attempt.id, t, x), setAttempt)} />}

      {attempt.phase !== 'plan' && (
        <>
          <Chat attempt={attempt} />
          {attempt.phase === 'working' && attempt.mode === 'worked_example' && (
            <WorkedExample attempt={attempt} busy={busy}
              onSend={(t) => run(() => window.api.sendMessage(attempt.id, t), setAttempt)}
              onDone={() => run(() => window.api.finishAttempt(attempt.id, null, false), setResult)} />
          )}
          {attempt.phase === 'working' && attempt.mode === 'cold' && (
            <Working attempt={attempt} busy={busy}
              onSend={(t) => run(() => window.api.sendMessage(attempt.id, t), setAttempt)}
              onHint={() => run(() => window.api.requestHint(attempt.id), setAttempt)}
              onSubmit={(t, g) => run(() => window.api.submitSolution(attempt.id, t, g), setAttempt)} />
          )}
          {attempt.phase === 'judged' && (
            <Judged attempt={attempt} busy={busy}
              onFinish={(e, d) => run(() => window.api.finishAttempt(attempt.id, e, d), setResult)} />
          )}
        </>
      )}
    </>
  );
}

function PlanForm({ busy, tutorOnline, techniques, onSubmit }: { busy: boolean; tutorOnline: boolean; techniques: Technique[]; onSubmit: (tech: string, text: string) => void }) {
  const [tech, setTech] = useState('');
  const [text, setText] = useState('');
  return (
    <div className="card">
      <strong>Before anything else: which technique, and what is your plan?</strong>
      <p className="sub">Choosing the technique is the real skill. Commit before you see any help.</p>
      <label>Technique</label>
      <select value={tech} onChange={(e) => setTech(e.target.value)}>
        <option value="">Choose…</option>
        {techniques.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <label>One-line plan</label>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <div style={{ marginTop: 12 }}><button className="btn" disabled={busy || !tech || !text.trim()} onClick={() => onSubmit(tech, text)}>{busy ? (tutorOnline ? 'Thinking…' : 'Saving…') : 'Commit to this plan'}</button></div>
    </div>
  );
}

function Chat({ attempt }: { attempt: AttemptView }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [attempt.messages.length]);
  return (
    <div className="chat">
      {attempt.messages.map((m, i) => (
        <div key={i} className={`msg ${m.role}`}><MathText text={m.content} /></div>
      ))}
      <div ref={end} />
    </div>
  );
}

function Working(props: { attempt: AttemptView; busy: boolean; onSend: (t: string) => void; onHint: () => void; onSubmit: (t: string, g: Outcome) => void }) {
  const { attempt, busy } = props;
  const [msg, setMsg] = useState('');
  const [sol, setSol] = useState('');
  const [grade, setGrade] = useState<Outcome>('hit');
  const canHint = attempt.hintLevel < attempt.maxHintLevel;
  return (
    <>
      <div className="card">
        <div className="row">
          {attempt.tutorOnline ? (
            <>
              <input className="grow" value={msg} placeholder="Ask the tutor, or reply to its question" onChange={(e) => setMsg(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && msg.trim() && !busy) { props.onSend(msg); setMsg(''); } }} />
              <button className="btn" disabled={busy || !msg.trim()} onClick={() => { props.onSend(msg); setMsg(''); }}>{busy ? '…' : 'Send'}</button>
            </>
          ) : <span className="sub">Tutor chat is offline. The built-in hint ladder still works.</span>}
          <button className="btn ghost" disabled={busy || !canHint} onClick={props.onHint}>
            {canHint ? `Hint: ${HINT_NAMES[(attempt.hintLevel + 1) as 1 | 2 | 3 | 4]}` : 'No more hints'}
          </button>
        </div>
        <p className="sub" style={{ margin: '8px 0 0' }}>Any hint caps how well this attempt can count. Level 2 and up counts as a miss.</p>
      </div>
      <div className="card">
        <strong>Your solution</strong>
        <textarea style={{ minHeight: 220 }} value={sol} onChange={(e) => setSol(e.target.value)} placeholder="Write the full proof. Use $…$ for math." />
        <label>Before you see the verdict, how do you grade yourself?</label>
        <div className="row">
          {(['hit', 'partial', 'miss'] as Outcome[]).map((g) => (
            <label key={g} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--ink)' }}>
              <input type="radio" style={{ width: 'auto' }} checked={grade === g} onChange={() => setGrade(g)} />{g}
            </label>
          ))}
        </div>
        <div style={{ marginTop: 12 }}><button className="btn" disabled={busy || !sol.trim()} onClick={() => props.onSubmit(sol, grade)}>{busy ? (attempt.tutorOnline ? 'Judging…' : 'Saving…') : 'Submit solution'}</button></div>
      </div>
    </>
  );
}

function WorkedExample(props: { attempt: AttemptView; busy: boolean; onSend: (t: string) => void; onDone: () => void }) {
  const [msg, setMsg] = useState('');
  const [reconstruction, setReconstruction] = useState('');
  return (
    <>
      <div className="card">
        <strong>Reference solution</strong>
        {props.attempt.referenceSolution ? <MathText text={props.attempt.referenceSolution} /> : <p className="sub">{props.attempt.tutorOnline ? 'No reference solution is on file; reason it through with the tutor.' : 'No reference solution is on file; use your previous attempt and your own reasoning.'}</p>}
      </div>
      <div className="card">
        {props.attempt.tutorOnline ? (
          <>
            <div className="row" style={{ marginBottom: 10 }}>
              <button className="btn" disabled={props.busy || !props.attempt.referenceSolution}
                onClick={() => props.onSend('Please give me a guided exposition of the reference proof. Start with the central idea and a short proof map. Then explain one load-bearing move at a time: what it establishes, which facts or hypotheses it uses, why it is useful, and where it is used next. Distinguish the key insight from routine verification. If the source skips a justification, unpack it only if it follows; flag a genuine gap rather than inventing a repair. Pause after each important move so I can predict or ask questions. End with the reusable idea and a cue for recognizing it in another problem.')}>
                Explain the proof
              </button>
              <span className="sub">A guided explanation, separate from the source proof.</span>
            </div>
            <div className="row">
              <input className="grow" value={msg} placeholder="Predict the next step, or ask about this one" onChange={(e) => setMsg(e.target.value)} />
              <button className="btn" disabled={props.busy || !msg.trim()} onClick={() => { props.onSend(msg); setMsg(''); }}>Send</button>
            </div>
            <div style={{ borderTop: '1px solid var(--line)', marginTop: 14, paddingTop: 14 }}>
              <strong>Reconstruct the proof without looking</strong>
              <p className="sub">Write the argument from a blank page, including the purpose of its key intermediate claims. This is retrieval practice, not a mastery assessment.</p>
              <textarea style={{ minHeight: 180 }} value={reconstruction} onChange={(e) => setReconstruction(e.target.value)}
                placeholder="State the goal, central idea, load-bearing claims, and how they combine…" />
              <button className="btn" style={{ marginTop: 10 }} disabled={props.busy || !props.attempt.referenceSolution || !reconstruction.trim()}
                onClick={() => props.onSend(`Please review my blank-page reconstruction against the author reference proof. Do not replace it with a complete proof. Identify what I preserved, the most consequential missing or invalid load-bearing dependency, why it matters, and ask one focused repair question. Distinguish central insight from routine details. This is retrieval practice in a worked-example session, not an independent attempt and not mastery evidence.\n\nMy reconstruction:\n${reconstruction}`)}>
                Review my reconstruction
              </button>
            </div>
          </>
        ) : <span className="sub">{props.attempt.referenceSolution ? 'The source proof is available offline. Guided AI exposition requires the tutor connection.' : 'No reference solution is available; review your previous attempt.'}</span>}
        <div style={{ marginTop: 10 }}>
          <button className="btn ghost" disabled={props.busy} onClick={props.onDone}>I understand it, finish</button>
        </div>
      </div>
    </>
  );
}

function Judged({ attempt, busy, onFinish }: { attempt: AttemptView; busy: boolean; onFinish: (e: ErrorType | null, disputed: boolean) => void }) {
  const [err, setErr] = useState<ErrorType | ''>('');
  const [disputed, setDisputed] = useState(false);
  const v = attempt.verdict;
  const needsError = v ? !v.holds : attempt.selfGrade !== 'hit';
  return (
    <>
      <div className="card">
        <strong>Verdict</strong>
        {v ? (
          <>
            <p><MathText text={v.summary} /></p>
            {v.steps.map((s) => (
              <div className="step" key={s.n}>
                <div className={`tag ${s.status}`}>{s.n}. {s.status}</div>
                <div><MathText text={s.text} />{s.note && <div className="sub" style={{ margin: 0 }}><MathText text={s.note} /></div>}</div>
              </div>
            ))}
            <p className="sub">Tutor confidence: {v.confidence}. You graded yourself: {attempt.selfGrade}.</p>
          </>
        ) : (
          <p className="note">{attempt.verdictWithheld}</p>
        )}
      </div>
      {attempt.referenceSolution && (
        <div className="card"><strong>Reference solution</strong><MathText text={attempt.referenceSolution} /></div>
      )}
      <div className="card">
        {needsError && (
          <>
            <label>What kind of mistake was it?{v?.errorType ? ' (the tutor suggested one; change it if it is wrong)' : ''}</label>
            <select value={err || v?.errorType || ''} onChange={(e) => setErr(e.target.value as ErrorType)}>
              <option value="">Choose…</option>
              {(Object.keys(ERROR_LABELS) as ErrorType[]).map((k) => <option key={k} value={k}>{ERROR_LABELS[k]}</option>)}
            </select>
          </>
        )}
        {v && !v.holds && (
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', color: 'var(--ink)' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={disputed} onChange={(e) => setDisputed(e.target.checked)} />
            I think the tutor is wrong about this (saved for review)
          </label>
        )}
        <div style={{ marginTop: 12 }}>
          <button className="btn" disabled={busy || (needsError && !(err || v?.errorType))} onClick={() => onFinish((err || v?.errorType || null) as ErrorType | null, disputed)}>Finish this problem</button>
        </div>
      </div>
    </>
  );
}

function Result({ result, onNext, onExit }: { result: FinishResult; onNext: () => void; onExit: () => void }) {
  const t = result.today;
  return (
    <div className="card">
      <h1>{result.outcome ? `Outcome: ${result.outcome}` : 'Worked example done'}</h1>
      {result.errorType && <p>Mistake type: {ERROR_LABELS[result.errorType]}. {result.nextAction}</p>}
      {result.skillChange && (
        <p>{result.skillChange.label} moved from level {result.skillChange.from} to {result.skillChange.to}.</p>
      )}
      {result.calibration === 'overconfident' && <p className="note">You graded yourself higher than the result.</p>}
      {result.calibration === 'underconfident' && <p className="sub">You graded yourself lower than the result.</p>}
      {result.nextReview && <p className="sub">Comes back around {new Date(result.nextReview).toLocaleDateString()}.</p>}
      {result.switchedToWorkedExamples && <p className="note">Two misses of the same kind in a row. The rest of today is worked examples.</p>}
      <div className="row" style={{ marginTop: 12 }}>
        {t.done ? (
          <>
            <span className="grow">Session complete: {Math.round(t.minutesUsed)} minutes, {t.itemsDone} problems. Stop here.</span>
            <button className="btn" onClick={onExit}>Done for today</button>
          </>
        ) : (
          <>
            <button className="btn" onClick={onNext}>Next problem ({t.itemsRemaining} left)</button>
            <button className="btn ghost" onClick={onExit}>Stop for now</button>
          </>
        )}
      </div>
    </div>
  );
}
