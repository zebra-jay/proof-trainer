# Proof Trainer — v1 Spec

A local desktop app that acts as a Socratic personal trainer for proof-based
math. The user supplies textbooks. The app decides what to practice, how much,
and when to stop. The user supplies the effort; the app owns the upskilling.

First subject: abstract algebra. Everything is built subject-agnostic.

## Goals

- Replace the three things a good course provides: order (what next), hard
  problems with pacing, and feedback on wrong attempts.
- Take problems from real textbooks, not generated ones.
- Never let the user open more material than they can retain.
- Make practice non-mindless: interleaved, with technique selection as an
  explicit step.

## Non-goals for v1

- No hosting, accounts, or multi-user support.
- No LeetCode judge. Coding practice is a daily quota the app schedules; the
  user logs hit/miss. (A real item type can come later.)
- No Lean integration. Revisit after v1 is in daily use.
- No lectures, videos, or notes generation.

## Platform and stack (decided)

- Electron + React + TypeScript, packaged with electron-builder.
- Installers for Windows, macOS, and Linux built by GitHub Actions and
  published as GitHub Releases. The user downloads an installer; no commands.
- SQLite (better-sqlite3) for all data, stored in the OS user-data directory.
- ts-fsrs for spaced repetition scheduling.
- KaTeX for math rendering.
- Anthropic API for the tutor and import. The user pastes an API key once in
  Settings; it is stored with Electron safeStorage.
- Unit tests (vitest) for scheduler, caps, and import parsing, runnable
  without a GUI.

## Core principle: code decides, the LLM talks

The scheduler, slice cap, daily budget, hint levels, and mastery updates are
deterministic code. The LLM never chooses what the user does next. It only
(a) extracts problems at import, (b) converses Socratically during a problem,
(c) judges proofs, always against a reference solution.

The model of the user is stored data (skill states, attempt history, error
types, pace), not LLM memory. Each tutor call receives a compact summary
built from that data.

## Data model

- **Book**: title, author, subject, source file path.
- **Slice**: a section of a book (about 10-20 problems). The unit of
  ingestion and of the active-material cap. States: queued, active, stable,
  retired.
- **Problem**: statement (LaTeX), book number, slice, technique tags,
  book-order difficulty, reference solution (with provenance: book-answer,
  or tutor-generated), reference-confidence flag.
- **Technique**: controlled vocabulary per subject (shipped as data). For
  abstract algebra, e.g. subgroup test, well-definedness, homomorphism /
  isomorphism construction, orbit-stabilizer and counting, Sylow arguments,
  quotient constructions, normal subgroup arguments, induction on order,
  contradiction via cyclic/order arguments, ring ideal arguments.
- **Attempt**: problem, timestamp, time spent, hint level reached, user plan
  text, technique named, outcome (miss / partial / hit), error type, tutor
  verdict, user dispute flag.
- **SkillState**: per technique: FSRS state, current ladder level (1-5),
  recent outcomes.
- **ProblemState**: FSRS state per problem (so solved problems resurface).

## Scheduling

- **Daily budget**: user-set minutes (default 60). A session ends when the
  budget is met or the due queue is empty. Hard stop; the app says so.
- **Dose is difficulty, not problem count.** Target is roughly 60-80%
  no-hint success per technique. Below 50% the ladder level drops; above 85%
  it rises.
- **Session shape (60 min default)**: about 10 min review of due recall items
  (definitions, theorems); then 2-3 interleaved proof problems with at most
  one stretch problem one ladder level up; then a short re-attempt of an
  earlier miss. At most 3 problems new to the user per session.
- **Stuck cap**: after about 15-20 minutes without progress (configurable),
  the app escalates the hint level. Two misses in a row with the same error
  type end the core block and switch the session to worked-example mode.
- **Reviews serve siblings**: a review of a problem serves a different
  problem tagged with the same technique when one exists. The exact problem
  returns only after a long interval, so the user trains the skill instead of
  memorizing one proof.
- **Unlock rule for new techniques**: a technique unlocks only after the
  current ones have two cold hits on different days at ladder level 3 or
  above.
- **Weekly cold test**: a mixed set drawn from the past week, no hints,
  graded like any other attempt. It is the main measure of progress and it
  feeds the ladder and calibration.
- **Queue order**: due reviews first, then ladder-level problems for active
  techniques, then at most a small amount of new material.
- **Slice cap**: default 3 active slices across all subjects. A new slice
  unlocks only when an active slice's techniques pass a stability threshold.
  The user cannot override the cap in v1.
- **Ladder**: per technique, level rises after clean hits, drops after misses
  or hint level 3+, within the success band above. Starting difficulty is a
  score from the book's tier, the problem's position in its section,
  starred/hard markers, and the length of its reference solution (a proxy
  for steps and techniques needed). Measured attempts override the starting
  score over time. This is how problems from different books (basic to
  Dixon-level) land on one scale.
- **Interleaving**: after a technique has been introduced, problems from
  different techniques are mixed within a session.
- **Fading**: a new technique starts with a worked example, then a
  half-completed proof, then a blank problem.
- **Coding quota**: a configurable daily item ("one LeetCode problem, topic
  X") the user marks done / not done. Counts toward the daily budget.

## Problem session flow

1. Problem shown. User must name the technique they intend to use and write a
   one-line plan before anything else unlocks.
2. Tutor questions the plan Socratically. It does not give the answer.
3. Hint ladder, enforced by the app: level 1 relevant concept, level 2 first
   step, level 3 outline, level 4 full solution. Each level is requested by
   the user and logged. The tutor may not exceed the current level.
4. User writes the full solution.
5. Tutor judges it against the reference solution (see Grading) and must
   cite the specific step where it breaks, or state that it holds. The user
   can dispute; a dispute is stored and shown at the next review.
6. User grades themselves before seeing the verdict; both are stored.
   Outcome (miss / partial / hit) is set by the rules in Grading. Mastery
   and FSRS update.

## Grading

Grading measures independence, not just right or wrong.

- **Hit**: correct, no hint.
- **Partial**: correct after a level-1 hint.
- **Miss (for scheduling)**: needed a level-2 hint or more, or saw the
  solution. The problem becomes a worked example and returns in 1-2 days.
- **Step check**: the tutor labels each step of the user's proof valid,
  unjustified, or wrong. A hit requires no wrong step and no unjustified step
  the proof depends on.
- **Error type** (required on every non-hit): wrong technique; right
  technique with an execution gap; forgotten definition or theorem; notation
  or computation slip. The type drives what is scheduled next:
  - wrong technique: more interleaved technique-selection items;
  - execution gap: same technique at the same ladder level;
  - forgotten fact: cheap recall items for that definition or theorem;
  - slip: noted, no penalty.
- **Reference trust levels**: book solution = high; two independent
  tutor-written references that agree = medium; disagreement = held out of
  the queue. At low trust the tutor does not issue a verdict; it asks the
  user where they think the proof fails or holds.
- **Time** is a soft signal, compared only against the user's own history for
  that technique and level.

## Calibration

- A fraction of "hit" problems are re-served cold after a delay. The app
  tracks how often the user's self-assessment and the tutor's verdict
  disagree, and shows an overconfidence rate.

## Import pipeline

- User picks a PDF, a page range for problems, and (optionally) a page range
  for answers/solutions. Pages are rendered to images in the app.
- Page images go to the Anthropic API with a strict JSON schema asking for:
  problem number, statement as LaTeX, section, any hard/starred marker, any
  solution on those pages.
- Answers in the back of the book are matched to problems by number.
- For problems with no book solution, the tutor writes a reference proof
  twice independently. If the two disagree on the conclusion or key steps,
  the problem is flagged and held out of the queue until the user reviews it.
- Every imported slice is shown for quick review before activation.
- Import is per slice. Whole-book import is not offered.

## Book plan (abstract algebra)

Books supplied by the user and the role each plays (to be confirmed per book
at import time by checking for answers):

- Schaum's Outline of Abstract Algebra: worked examples for fading, basics
  ladder.
- Carter, Visual Group Theory: intuition layer for early group theory.
- Artin, Algebra: main exercise bank.
- Dummit & Foote: largest exercise bank; no solutions found in the text, so
  references are tutor-generated and confidence-flagged.
- Dixon, Problems in Group Theory: hard layer. Problems come with solutions
  and are mostly drawn from research papers; used after the basics ladder.
- Rotman, An Introduction to the Theory of Groups: not yet inspected.
- Zhang, Linear Algebra: Challenging Problems: shelved by the user; not
  imported unless they ask.

## Settings

Daily minutes, slice cap, API key, model name, coding quota on/off.

## Known risks

- LLM proof judgment is unreliable on subtle errors. Mitigation: reference
  solutions, step-citing verdicts, dispute flag, double-generated references,
  held-out low-confidence problems.
- Math extraction from page images can mis-transcribe. Mitigation: per-slice
  review before activation.
- Building the tool can displace using it. Mitigation: v1 is the smallest
  loop that can be used daily (see milestones).

## Milestones

1. **M1 (usable core)**: app shell, SQLite, manual problem entry, FSRS,
   daily budget, session flow with tutor chat and hint ladder.
2. **M2 (import)**: PDF page range import, answer matching, slice review
   screen. Done in v0.2.0. The reference-proof double check for problems
   without a book solution is not built yet; they are self-graded only.
3. **M3 (control)**: slice cap, ladder, interleaving, fading, calibration.
4. **M4 (release)**: GitHub Actions installers for all three platforms.
5. **Later**: coding item type, Lean checking for a subset, more subjects.
