import React, { useCallback, useEffect, useState } from 'react';
import type { ProblemSummary } from '../shared/api';
import { SUBJECT_PRESETS, type SubjectDefinition } from '../shared/subjects';
import { MathText } from './Math';

export function Library({ onChange }: { onChange: () => void }) {
  const [items, setItems] = useState<ProblemSummary[]>([]);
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
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [problems, catalog] = await Promise.all([window.api.listProblems(), window.api.listSubjects()]);
    setItems(problems);
    setSubjects(catalog);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function addSubject() {
    try {
      const labels = techniqueNames.split(/\\r?\\n/).map((value) => value.trim()).filter(Boolean);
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
      await window.api.addProblem({ book, number, statement, solution: solution || null, techniques: tech, difficulty });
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
      <p className="sub">Add problems one section at a time. Use $…$ for math. A problem with a solution gets graded against it.</p>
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
        </div>
        <label>Statement</label>
        <textarea value={statement} onChange={(e) => setStatement(e.target.value)} />
        <label>Solution (optional, from the book)</label>
        <textarea value={solution} onChange={(e) => setSolution(e.target.value)} />
        <label>Techniques (the first one you tick is the primary)</label>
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

      <div className="card">\n        <h2>Subjects and techniques</h2>\n        <p className="sub">Add a custom subject and list one technique per line. Existing problems and built-in curricula are left unchanged.</p>\n        <label>Subject name</label>\n        <input value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="e.g. Topology" />\n        <label>Techniques (one per line)</label>\n        <textarea value={techniqueNames} onChange={(e) => setTechniqueNames(e.target.value)} placeholder={"Open and closed sets\nCompactness\nConnectedness"} />\n        <button className="btn" disabled={!subjectName.trim() || !techniqueNames.trim()} onClick={addSubject}>Add subject</button>\n      </div>
      <h2>{items.length} problems</h2>
      {items.length === 0 ? (
        <div className="empty">Nothing here yet.</div>
      ) : (
        items.map((p) => (
          <div className="card" key={p.id}>
            <div className="row">
              <strong className="grow">{p.book} {p.number}</strong>
              <span className="pill">difficulty {p.difficulty}</span>
              <span className="pill">{p.hasSolution ? 'has solution' : 'no solution'}</span>
              {p.profile && <span className="pill">global difficulty {p.profile.difficulty}/100</span>}
              {p.attempts > 0 && <span className="pill">{p.attempts} attempts · last {p.lastOutcome}</span>}
              <button className="btn ghost small" onClick={() => remove(p.id)}>Delete</button>
            </div>
            <div className="statement"><MathText text={p.statement} /></div>
            {p.profile && <div className="sub">{p.profile.argumentTypes.join(', ')} · {p.profile.solutionSteps === null ? 'no reference step count' : p.profile.solutionSteps + ' solution steps'} · {p.profile.confidence} confidence</div>}
            <div style={{ marginTop: 6 }}>{p.techniques.map((t) => <span key={t} className="pill" style={{ marginRight: 4 }}>{subjects.flatMap((subject) => subject.techniques).find((technique) => technique.id === t)?.label ?? t}</span>)}</div>
          </div>
        ))
      )}
    </>
  );
}
