import React, { useEffect, useState } from 'react';
import type { ImportPreview, PickedPdf, ProblemFilePreview } from '../shared/api';
import type { ProblemProfile } from '../shared/types';
import { assessCorpusAdmission } from '../core/admission';
import { SUBJECT_PRESETS, type SubjectDefinition } from '../shared/subjects';
import { formatLabel, inferExerciseFormat } from '../core/pool';
import { MathText } from './Math';

const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

interface Row {
  include: boolean;
  number: string;
  statement: string;
  solution: string;
  technique: string;
  difficulty: number;
  hasFigure: boolean;
  fromAnswers: boolean;
  profile: ProblemProfile | null;
}

export function Import({ onChange, goTo }: { onChange: () => void; goTo: (t: 'library') => void }) {
  const [pdf, setPdf] = useState<PickedPdf | null>(null);
  const [book, setBook] = useState('');
  const [section, setSection] = useState('');
  const [subjectId, setSubjectId] = useState('abstract_algebra');
  const [subjects, setSubjects] = useState<SubjectDefinition[]>(SUBJECT_PRESETS);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [aFrom, setAFrom] = useState('');
  const [aTo, setATo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [jsonText, setJsonText] = useState<string | null>(null);
  const [jsonName, setJsonName] = useState<string | null>(null);
  const [jsonPreview, setJsonPreview] = useState<ProblemFilePreview | null>(null);
  const [sourceAuthor, setSourceAuthor] = useState('');
  const [sourceEdition, setSourceEdition] = useState('');
  const [permissionStatus, setPermissionStatus] = useState<'public_domain' | 'open_license' | 'permission_granted' | 'user_owned' | 'unknown' | 'restricted'>('unknown');
  const [licenseName, setLicenseName] = useState('');
  const [permissionReference, setPermissionReference] = useState('');
  const [verificationChecked, setVerificationChecked] = useState(false);
  const [verifier, setVerifier] = useState('');

  useEffect(() => { window.api.listSubjects().then(setSubjects).catch((e) => setError(clean(e))); }, []);

  async function choose() {
    setError(null);
    setDone(null);
    try {
      const p = await window.api.pickPdf();
      if (p) {
        setPdf(p);
        setPreview(null);
        setRows([]);
        setSourceAuthor('');
        setSourceEdition('');
        setPermissionStatus('unknown');
        setLicenseName('');
        setPermissionReference('');
        setVerificationChecked(false);
        setVerifier('');
        if (!book) setBook(p.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
      }
    } catch (e) {
      setError(clean(e));
    }
  }

  async function extract() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const hasAnswers = aFrom.trim() !== '' || aTo.trim() !== '';
      const p = await window.api.previewImport({
        book,
        section,
        subjectId,
        from: Number(from),
        to: Number(to),
        ...(hasAnswers ? { answersFrom: Number(aFrom), answersTo: Number(aTo) } : {}),
      });
      setPreview(p);
      setRows(
        p.candidates.map((c) => ({
          include: !c.hasFigure,
          number: c.number,
          statement: c.statement,
          solution: c.solution ?? '',
          technique: c.techniques[0] ?? subjects.find((s) => s.id === subjectId)?.techniques[0]?.id ?? 'subgroup_test',
          difficulty: c.difficulty,
          hasFigure: c.hasFigure,
          fromAnswers: c.solutionFromAnswers,
          profile: c.profile ?? null,
        })),
      );
    } catch (e) {
      setError(clean(e));
      setPreview(null);
    }
    setBusy(false);
  }

  const patch = (i: number, p: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const chosen = rows.filter((r) => r.include);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const r = await window.api.commitImport(
        book,
        chosen.map((c) => {
          const solution = c.solution.trim() || null;
          const solutionProvenance = solution && sourceAuthor.trim() && sourceEdition.trim()
            ? {
                sourceType: 'author_published' as const,
                author: sourceAuthor.trim(),
                workTitle: book.trim(),
                editionOrVersion: sourceEdition.trim(),
                exerciseNumber: c.number,
                page: c.fromAnswers ? `${aFrom}-${aTo}` : `${from}-${to}`,
                section: section.trim() || null,
                sourceLocation: `${pdf?.name ?? book} · PDF pages ${c.fromAnswers ? `${aFrom}-${aTo}` : `${from}-${to}`}`,
                permissionStatus,
                ...(permissionStatus === 'open_license' && licenseName.trim() ? { licenseName: licenseName.trim() } : {}),
                ...(permissionStatus === 'permission_granted' && permissionReference.trim() ? { permissionReference: permissionReference.trim() } : {}),
              }
            : null;
          const independentVerification = verificationChecked && verifier.trim()
            ? { status: 'verified' as const, verifier: verifier.trim(), verifiedAt: new Date().toISOString() }
            : { status: 'not_reviewed' as const };
          return {
            book, number: c.number, statement: c.statement, solution,
            techniques: [c.technique], difficulty: c.difficulty, profile: c.profile,
            solutionProvenance, independentVerification,
          };
        }),
        section,
      );
      setDone(`Added ${r.added} problems${r.skipped ? `, skipped ${r.skipped} already in the library` : ''}. Slice is ${r.sliceStatus ?? 'not created'}.`);
      setPreview(null);
      setRows([]);
      onChange();
    } catch (e) {
      setError(clean(e));
    }
    setBusy(false);
  }

  const ready = !!pdf && book.trim() && Number(from) >= 1 && Number(to) >= Number(from);

  return (
    <>
      <h1>Import</h1>
      <p className="sub">You can import a prepared JSON pack entirely offline, or extract from a PDF using the optional AI API.</p>

      <div className="card">
        <h2>Import problems from file (offline)</h2>
        <p className="sub">Choose a Proof Trainer JSON pack generated from your book and solutions. No API key is needed.</p>
        <input type="file" accept=".json,application/json" disabled={busy} onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setBusy(true); setError(null); setDone(null); setJsonPreview(null);
          try {
            const raw = await file.text();
            const preview = await window.api.previewProblemJson(raw);
            setJsonText(raw); setJsonName(file.name); setJsonPreview(preview);
          } catch (e) {
            setJsonText(null); setJsonName(null); setError(clean(e));
          }
          setBusy(false);
          event.target.value = '';
        }} />
        {jsonPreview && (
          <>
            <div className="note">{jsonName}: {jsonPreview.problems.length} problems · {jsonPreview.subjectLabel} · {jsonPreview.book} · {jsonPreview.section}</div>
            <p className="sub">Review the extracted content and profiles before confirming. Difficulty is shown on the cross-book 0–100 scale.</p>
            {jsonPreview.problems.map((problem) => (
              <div className="card" key={problem.number}>
                <div className="row">
                  <strong>{problem.number}</strong>
                  <span className={`pill ${assessCorpusAdmission(problem).status === 'qualified' ? 'valid' : assessCorpusAdmission(problem).status === 'blocked' ? 'wrong' : 'unjustified'}`}>{assessCorpusAdmission(problem).status} corpus</span>
                  <span className="pill">{formatLabel(inferExerciseFormat({ format: problem.format, statement: problem.statement, profile: problem.profile }))}</span>
                  <span className="pill">difficulty {problem.profile?.difficulty}/100</span>
                  <span className="pill">{problem.profile?.confidence} confidence</span>
                </div>
                <div className="statement"><MathText text={problem.statement} /></div>
                {problem.solution && <details><summary>Reference solution</summary><MathText text={problem.solution} /></details>}
                {problem.solutionProvenance && <p className="sub">Source: {problem.solutionProvenance.author} · {problem.solutionProvenance.workTitle} · {problem.solutionProvenance.editionOrVersion} · rights: {problem.solutionProvenance.permissionStatus}</p>}
                {problem.independentVerification && <p className="sub">Independent review: {problem.independentVerification.status}{problem.independentVerification.verifier ? ` · ${problem.independentVerification.verifier}` : ''}</p>}
                {problem.solutionAssistance?.length ? <p className="sub">Separate tutoring assistance records: {problem.solutionAssistance.length}</p> : null}
                <p className="sub">{assessCorpusAdmission(problem).reasons.join(' ')}</p>
                <p className="sub">Steps: {problem.profile?.solutionSteps ?? '—'} · Words: {problem.profile?.solutionWords ?? '—'} · Arguments: {problem.profile?.argumentTypes.join(', ') || '—'}</p>
                <p className="sub">Theorems: {problem.profile?.theorems.join('; ') || '—'}</p>
                <p className="sub">Skills: {problem.profile?.skills.join('; ') || '—'}</p>
                <p className="sub">Prerequisites: {problem.profile?.prerequisites.join('; ') || '—'}</p>
                <p className="sub">Techniques: {subjects.find((subject) => subject.id === jsonPreview.subjectId)?.techniques.filter((technique) => problem.techniques.includes(technique.id)).map((technique) => technique.label).join('; ')}</p>
                {problem.topics && problem.topics.length > 0 && <p className="sub">Topics: {problem.topics.join('; ')}</p>}
                <p className="sub">Profile note: {problem.profile?.rationale}</p>
              </div>
            ))}
            <button className="btn" disabled={busy || !jsonText} onClick={async () => {
              setBusy(true); setError(null);
              try {
                const result = await window.api.commitProblemJson(jsonText!);
                const merged = result.mergedSources ? ` (${result.mergedSources} matched existing exercises and recorded source provenance)` : '';
                setDone(`Imported ${result.added} problems; skipped ${result.skipped} duplicates${merged}. Slice: ${result.sliceStatus ?? 'not created'}.`);
                setJsonPreview(null); setJsonText(null); setJsonName(null); onChange();
              } catch (e) { setError(clean(e)); }
              setBusy(false);
            }}>{busy ? 'Importing…' : `Add all ${jsonPreview.problems.length} problems`}</button>
          </>
        )}
      </div>

      <div className="card">
        <div className="row">
          <button className="btn" onClick={choose} disabled={busy}>{pdf ? 'Choose a different PDF' : 'Choose a PDF'}</button>
          {pdf && <span>{pdf.name} · {pdf.pages} pages</span>}
        </div>
        {pdf && (
          <>
            <label>Subject</label>
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <label>Book name</label>
            <input value={book} onChange={(e) => setBook(e.target.value)} />
            <label>Section / material slice name</label>
            <input value={section} onChange={(e) => setSection(e.target.value)} placeholder="e.g. 2.1 Vector spaces" />
            <div className="row">
              <div style={{ width: 150 }}><label>Problem pages: from</label><input type="number" min={1} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div style={{ width: 150 }}><label>to</label><input type="number" min={1} value={to} onChange={(e) => setTo(e.target.value)} /></div>
              <div style={{ width: 170 }}><label>Answer pages: from (optional)</label><input type="number" min={1} value={aFrom} onChange={(e) => setAFrom(e.target.value)} /></div>
              <div style={{ width: 150 }}><label>to</label><input type="number" min={1} value={aTo} onChange={(e) => setATo(e.target.value)} /></div>
            </div>
            <div style={{ marginTop: 12 }}>
              <button className="btn" disabled={busy || !ready} onClick={extract}>{busy && !preview ? 'Reading the pages…' : 'Extract problems'}</button>
            </div>
          </>
        )}
        {error && <div className="err">{error}</div>}
        {done && (
          <div style={{ marginTop: 10 }}>
            {done} <button className="btn ghost small" onClick={() => goTo('library')}>Open Library</button>
          </div>
        )}
      </div>

      {preview && (
        <>
          {preview.warnings.map((w, i) => <div className="note" key={i}>{w}</div>)}
          <div className="card">
            <h3>Author-solution provenance (shared by this PDF import)</h3>
            <p className="sub">A solution string alone is not enough for qualified-core practice. Fill in the source and rights details, then independently check each solution. Otherwise these exercises are retained as candidates, excluded from the qualified core, and used only in a clearly labelled candidate fallback when no qualified-core material is eligible.</p>
            <label>Solution author</label>
            <input value={sourceAuthor} onChange={(e) => setSourceAuthor(e.target.value)} placeholder="Author name as printed" />
            <label>Edition / version</label>
            <input value={sourceEdition} onChange={(e) => setSourceEdition(e.target.value)} placeholder="e.g. 3rd edition, revised 2024" />
            <label>Copyright / permission status</label>
            <select value={permissionStatus} onChange={(e) => setPermissionStatus(e.target.value as typeof permissionStatus)}>
              <option value="unknown">Unknown — candidate only</option>
              <option value="public_domain">Public domain</option>
              <option value="open_license">Open license</option>
              <option value="permission_granted">Permission granted</option>
              <option value="user_owned">I own / authored this material</option>
              <option value="restricted">Restricted — blocked</option>
            </select>
            {permissionStatus === 'open_license' && <>
              <label>License name</label>
              <input value={licenseName} onChange={(e) => setLicenseName(e.target.value)} placeholder="e.g. CC BY 4.0" />
            </>}
            {permissionStatus === 'permission_granted' && <>
              <label>Permission reference / evidence</label>
              <input value={permissionReference} onChange={(e) => setPermissionReference(e.target.value)} placeholder="Where permission is documented" />
            </>}
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
              <input type="checkbox" style={{ width: 'auto' }} checked={verificationChecked} onChange={(e) => setVerificationChecked(e.target.checked)} />
              I independently checked every selected reference solution against its source
            </label>
            {verificationChecked && <>
              <label>Verifier</label>
              <input value={verifier} onChange={(e) => setVerifier(e.target.value)} placeholder="Name / reviewer identifier" />
            </>}
          </div>
          <h2>{rows.length} found · {chosen.length} selected</h2>
          <p className="sub">Check the statements, fix any transcription errors, and set the technique. Problems without a solution can only be self-graded.</p>
          {rows.map((r, i) => (
            <div className="card" key={r.number + i}>
              <div className="row">
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--ink)' }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={r.include} onChange={(e) => patch(i, { include: e.target.checked })} />
                  <strong>{preview.book} {r.number}</strong>
                </label>
                {r.hasFigure && <span className="pill">needs figure</span>}
                {r.solution ? <span className="pill">{r.fromAnswers ? 'solution from answers' : 'has solution'}</span> : <span className="pill">no solution</span>}
                {r.profile && <span className="pill">profile {r.profile.difficulty}/100 · {r.profile.confidence}</span>}
                <span className="grow" />
                <select style={{ width: 'auto' }} value={r.technique} onChange={(e) => patch(i, { technique: e.target.value })}>
                  {subjects.find((subject) => subject.id === subjectId)?.techniques.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
                <select style={{ width: 'auto' }} value={r.difficulty} onChange={(e) => patch(i, { difficulty: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>difficulty {n}</option>)}
                </select>
              </div>
              <div className="statement" style={{ margin: '8px 0' }}><MathText text={r.statement} /></div>
              <details>
                <summary className="sub" style={{ cursor: 'pointer' }}>Edit text</summary>
                <label>Statement</label>
                <textarea value={r.statement} onChange={(e) => patch(i, { statement: e.target.value })} />
                <label>Solution</label>
                <textarea value={r.solution} onChange={(e) => patch(i, { solution: e.target.value })} />
              </details>
            </div>
          ))}
          <button className="btn" disabled={busy || chosen.length === 0} onClick={add}>{busy ? 'Adding…' : `Add ${chosen.length} to library`}</button>
        </>
      )}
    </>
  );
}
