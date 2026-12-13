import React, { useCallback, useEffect, useState } from 'react';
import type { CoverageInfo, ProblemSummary } from '../shared/api';
import { CoveragePanel } from './Coverage';
import type { ExerciseFormat } from '../shared/types';
import { SUBJECT_PRESETS, type SubjectDefinition } from '../shared/subjects';
import { EXERCISE_FORMATS, formatLabel } from '../core/pool';
import { MathText } from './Math';

export function Library({ onChange }: { onChange: () => void }) {
  const [items, setItems] = useState<ProblemSummary[]>([]);
  const [coverage, setCoverage] = useState<CoverageInfo | null>(null);
  const [book, setBook] = useState('');
  const [subjectId, setSubjectId] = useState('abstract_algebra');
  const [subjects, setSubjects] = useState<SubjectDefinition[]>(SUBJECT_PRESETS);
  const [subjectName, setSubjectName] = useState('');
  const [techniqueNames, setTechniqueNames] = useState('');
  const [number, setNumber] = useState('');
  const [statement, setStatement] = useState('');
  const [solution, setSolution] = useState('');
  const [tech, setTech] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState(2);
  const [format, setFormat] = useState<ExerciseFormat>('full_proof');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [problems, catalog, coverageInfo] = await Promise.all([window.api.listProblems(), window.api.listSubjects(), window.api.getCoverage()]);
    setItems(problems);
    setSubjects(catalog);
    setCoverage(coverageInfo);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function addSubject() {
    try {
      const labels = techniqueNames.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
      const created = await window.api.addSubject(subjectName, labels);
      setSubjects(await window.api.listSubjects());
      setSubjectId(created.id);
      setTech([]);
      setSubjectName('');
      setTechniqueNames('');
      setError(null);
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  }

  async function add() {
    try {
      await window.api.addProblem({ book, number, statement, solution: solution || null, techniques: tech, difficulty, format });
      setNumber('');
      setStatement('');
      setSolution('');
      setError(null);
      await load();
      onChange();
    } catch (e) {
      setError((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  }

  async function remove(id: string) {
    if (!window.confirm('Delete this problem, its schedule, and its attempt history? This cannot be undone.')) return;
    await window.api.deleteProblem(id);
    await load();
    onChange();
  }

  return (
    <>
      <h1>Library</h1>
      <p className="sub">Add problems one section at a time. A solution string can support self-grading, but it remains a candidate until its author provenance, rights status, and independent verification are recorded through a reviewed import.</p>
      <CoveragePanel info={coverage} problems={items} onChange={setCoverage} />
      <div className="card">
        <label>Subject</label>
        <select value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setTech([]); }}>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <div className="row">
          <div className="grow"><label>Book</label><input value={book} onChange={(e) => setBook(e.target.value)} placeholder="Artin, Algebra" /></div>
          <div style={{ width: 120 }}><label>Number</label><input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="2.3.4" /></div>
          <div style={{ width: 120 }}>
            <label>Difficulty</label>
            <select value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div style={{ width: 200 }}>
            <label>Format</label>
            <select value={format} onChange={(e) => setFormat(e.target.value as ExerciseFormat)}>
              {EXERCISE_FORMATS.map((f) => <option key={f} value={f}>{formatLabel(f)}</option>)}
            </select>
          </div>
        </div>
        <label>Statement</label>
        <textarea value={statement} onChange={(e) => setStatement(e.target.value)} />
        <label>Solution (optional, from the book)</label>
        <textarea value={solution} onChange={(e) => setSolution(e.target.value)} />
        <label>Techniques (select all that apply)</label>
        <div className="row">
          {(subjects.find((s) => s.id === subjectId)?.techniques ?? []).map((t) => (
            <label key={t.id} style={{ display: 'flex', gap: 6, alignItems: 'center', margin: 0, color: 'var(--ink)' }}>
              <input
                type="checkbox"
                style={{ width: 'auto' }}
                checked={tech.includes(t.id)}
                onChange={(e) => setTech(e.target.checked ? [...tech, t.id] : tech.filter((x) => x !== t.id))}
              />
              {t.label}
            </label>
          ))}
        </div>
        {error && <div className="err">{error}</div>}
        <div style={{ marginTop: 12 }}><button className="btn" onClick={add}>Add problem</button></div>
      </div>

      <div className="card">
        <h2>Subjects and techniques</h2>
        <p className="sub">Add a custom subject and list one technique per line. Existing problems and built-in curricula are left unchanged.</p>
        <label>Subject name</label>
        <input value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="e.g. Topology" />
        <label>Techniques (one per line)</label>
        <textarea value={techniqueNames} onChange={(e) => setTechniqueNames(e.target.value)} placeholder={"Open and closed sets\nCompactness\nConnectedness"} />
        <button className="btn" disabled={!subjectName.trim() || !techniqueNames.trim()} onClick={addSubject}>Add subject</button>
      </div>
      <h2>{items.length} problems</h2>
      {items.length === 0 ? (
        <div className="empty">Nothing here yet.</div>
      ) : (
        items.map((p) => (
          <div className="card" key={p.id}>
            <div className="row">
              <strong className="grow">{p.book} {p.number}</strong>
              <span className="pill">{formatLabel(p.format)}</span>
              <span className="pill">difficulty {p.difficulty}</span>
              <span className="pill">{p.hasSolution ? 'has solution' : 'no solution'}</span>
              <span className={`pill ${p.admissionStatus === 'qualified' ? 'valid' : p.admissionStatus === 'blocked' ? 'wrong' : 'unjustified'}`}>{p.admissionStatus} core</span>
              {p.profile && <span className="pill">global difficulty {p.profile.difficulty}/100</span>}
              {p.attempts > 0 && <span className="pill">{p.attempts} attempts · last {p.lastOutcome}</span>}
              <button className="btn ghost small" onClick={() => remove(p.id)}>Delete</button>
            </div>
            <div className="statement"><MathText text={p.statement} /></div>
            {p.admissionStatus !== 'qualified' && <div className="sub">Admission: {p.admissionReasons.join(' ')}</div>}
            {p.solutionProvenance && <div className="sub">Author solution: {p.solutionProvenance.author} · {p.solutionProvenance.workTitle} · {p.solutionProvenance.editionOrVersion} · {p.solutionProvenance.page ?? p.solutionProvenance.section ?? p.solutionProvenance.sourceLocation} · {p.solutionProvenance.permissionStatus}</div>}
            {p.independentVerification && <div className="sub">Independent verification: {p.independentVerification.status}{p.independentVerification.verifier ? ` · ${p.independentVerification.verifier}` : ''}{p.independentVerification.verifiedAt ? ` · ${p.independentVerification.verifiedAt}` : ''}</div>}
            {p.solutionAssistance.length > 0 && <details><summary className="sub">Separate tutoring assistance ({p.solutionAssistance.length})</summary>{p.solutionAssistance.map((record) => <p className="sub" key={record.id}>{record.origin} {record.kind}: {record.content}</p>)}</details>}
            {p.sources.length > 1 && (
              <div className="sub">
                Also in: {p.sources.slice(1).map((s) => `${s.book} ${s.number}`).join(' · ')}
              </div>
            )}
            {p.profile && <div className="sub">{p.profile.argumentTypes.join(', ')} · {p.profile.solutionSteps === null ? 'no reference step count' : p.profile.solutionSteps + ' solution steps'} · {p.profile.confidence} confidence</div>}
            <div style={{ marginTop: 6 }}>{p.techniques.map((t) => <span key={t} className="pill" style={{ marginRight: 4 }}>{subjects.flatMap((subject) => subject.techniques).find((technique) => technique.id === t)?.label ?? t}</span>)}</div>
          </div>
        ))
      )}
    </>
  );
}
