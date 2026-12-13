import React, { useEffect, useState } from 'react';
import type { ProblemSummary } from '../shared/api';
import { MathText } from './Math';
import { CHAPTER_ONE_UNITS, type StudyUnit } from './study-content';

export function Study({ onOpenLibrary, onOpenToday }: {
  onOpenLibrary: () => void;
  onOpenToday: () => void;
}) {
  const [selectedId, setSelectedId] = useState(CHAPTER_ONE_UNITS[0].id);
  const [revealedSteps, setRevealedSteps] = useState(1);
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [problems, setProblems] = useState<ProblemSummary[]>([]);
  const [libraryError, setLibraryError] = useState(false);

  const unit = CHAPTER_ONE_UNITS.find((item) => item.id === selectedId) ?? CHAPTER_ONE_UNITS[0];
  const unitIndex = CHAPTER_ONE_UNITS.findIndex((item) => item.id === unit.id);
  const relatedProblems = problems.filter((problem) =>
    problem.book.toLowerCase().includes('schaum') && unit.practiceNumbers.includes(problem.number.trim()),
  );

  useEffect(() => {
    let active = true;
    void window.api.listProblems()
      .then((items) => { if (active) setProblems(items); })
      .catch(() => { if (active) setLibraryError(true); });
    return () => { active = false; };
  }, []);

  function selectUnit(next: StudyUnit) {
    setSelectedId(next.id);
    setRevealedSteps(1);
    setChoice(null);
    setChecked(false);
  }

  return (
    <>
      <h1>Study</h1>
      <p className="sub">A connected, topic-by-topic route through the foundations of abstract algebra. Read the idea, inspect a worked example, then test whether the definition has become usable.</p>
      <div className="study-intro card">
        <div className="row">
          <div className="grow">
            <strong>Chapter 1 · Sets and mappings</strong>
            <div className="sub" style={{ margin: '3px 0 0' }}>Schaum’s Outline of Abstract Algebra, 2nd ed. · original teaching notes aligned to sections 1.1–1.11</div>
          </div>
          <span className="pill">Topic {unitIndex + 1} of {CHAPTER_ONE_UNITS.length}</span>
        </div>
        <div className="bar" style={{ marginTop: 12 }}>
          <div style={{ width: ((unitIndex + 1) / CHAPTER_ONE_UNITS.length * 100) + '%' }} />
        </div>
        <p className="sub study-note">Reading and these short checks are for understanding; they do not count as mastery evidence. Mastery still comes from independent practice and review.</p>
      </div>

      <div className="study-layout">
        <aside className="study-sidebar card" aria-label="Chapter topics">
          <h2>Chapter path</h2>
          {CHAPTER_ONE_UNITS.map((item, index) => (
            <button
              key={item.id}
              className={'study-topic ' + (item.id === unit.id ? 'selected' : '')}
              onClick={() => selectUnit(item)}
              aria-current={item.id === unit.id ? 'step' : undefined}
            >
              <span className="study-topic-number">{item.section}</span>
              <span>{item.title}</span>
              <span className="study-topic-index">{index + 1}</span>
            </button>
          ))}
        </aside>

        <article className="study-lesson">
          <div className="card">
            <div className="row">
              <span className="pill">Section {unit.section}</span>
              <span className="pill">Printed page {unit.printedPage}</span>
            </div>
            <h2 className="study-title">{unit.title}</h2>
            <p className="study-goal"><strong>What you should be able to do:</strong> {unit.goal}</p>
            <h3>Understand the idea</h3>
            {unit.exposition.map((paragraph, index) => (
              <p className="study-prose" key={index}><MathText text={paragraph} /></p>
            ))}
          </div>

          <div className="card">
            <h3>Worked example</h3>
            <p className="study-prose"><MathText text={unit.example.prompt} /></p>
            <ol className="study-steps">
              {unit.example.steps.slice(0, revealedSteps).map((step, index) => (
                <li key={index}><MathText text={step} /></li>
              ))}
            </ol>
            {revealedSteps < unit.example.steps.length ? (
              <button className="btn ghost small" onClick={() => setRevealedSteps((count) => Math.min(unit.example.steps.length, count + 1))}>
                Reveal next step
              </button>
            ) : (
              <div className="study-conclusion"><strong>Conclusion</strong><MathText text={unit.example.conclusion} /></div>
            )}
          </div>

          <div className="card">
            <h3>Proof tool: {unit.proofTool.title}</h3>
            <p className="study-prose">{unit.proofTool.when}</p>
            <ol className="study-steps">
              {unit.proofTool.steps.map((step, index) => <li key={index}><MathText text={step} /></li>)}
            </ol>
            <h3>How to recognize when it applies</h3>
            <ul className="study-list">
              {unit.recognition.map((cue, index) => <li key={index}><MathText text={cue} /></li>)}
            </ul>
          </div>

          <div className="card">
            <h3>Common traps</h3>
            <ul className="study-list pitfalls">
              {unit.pitfalls.map((pitfall, index) => <li key={index}><MathText text={pitfall} /></li>)}
            </ul>
          </div>

          <div className="card study-check">
            <h3>Check your understanding</h3>
            <p className="study-prose"><MathText text={unit.check.prompt} /></p>
            <div className="study-choices">
              {unit.check.choices.map((option, index) => (
                <button
                  key={index}
                  className={'study-choice ' + (choice === index ? 'chosen' : '')}
                  onClick={() => { setChoice(index); setChecked(false); }}
                >
                  <span className="study-choice-letter">{String.fromCharCode(65 + index)}</span>
                  <MathText text={option} />
                </button>
              ))}
            </div>
            <button className="btn" disabled={choice === null} onClick={() => setChecked(true)}>Check answer</button>
            {checked && choice !== null && (
              <div className={'study-feedback ' + (choice === unit.check.answerIndex ? 'correct' : 'retry')} role="status">
                <strong>{choice === unit.check.answerIndex ? 'Correct.' : 'Not quite.'}</strong>
                <MathText text={unit.check.explanation} />
              </div>
            )}
          </div>

          <div className="card">
            <h3>Practice from the source</h3>
            <p className="study-prose">{unit.practiceLocators}</p>
            {libraryError ? (
              <p className="sub">The problem library could not be loaded right now.</p>
            ) : relatedProblems.length > 0 ? (
              <>
                <p className="sub">These exact source locators are already in your library:</p>
                {relatedProblems.map((problem) => (
                  <div className="study-library-problem" key={problem.id}>
                    <strong>{problem.book} · {problem.number}</strong>
                    <MathText text={problem.statement} />
                    <span className="pill">{problem.admissionStatus} for core practice</span>
                  </div>
                ))}
                <button className="btn ghost small" onClick={onOpenToday}>Go to Today’s practice</button>
              </>
            ) : (
              <p className="sub">No matching Schaum exercise is in your library yet. Add the exercises from your own copy; the notes keep only source locators, not copied exercise text.</p>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn ghost small" onClick={onOpenLibrary}>Open Library</button>
              <button className="btn ghost small" onClick={onOpenToday}>Open Today</button>
            </div>
          </div>

          <div className="row study-pagination">
            <button
              className="btn ghost"
              disabled={unitIndex === 0}
              onClick={() => selectUnit(CHAPTER_ONE_UNITS[unitIndex - 1])}
            >
              Previous topic
            </button>
            <span className="grow" />
            <button
              className="btn"
              disabled={unitIndex === CHAPTER_ONE_UNITS.length - 1}
              onClick={() => selectUnit(CHAPTER_ONE_UNITS[unitIndex + 1])}
            >
              Next topic
            </button>
          </div>
        </article>
      </div>
    </>
  );
}
