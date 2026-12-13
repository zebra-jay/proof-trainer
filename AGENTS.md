# Proof Trainer — Agent Brief, Roadmap, and Coordination Protocol

> **Read this file before doing any work.** This repository may be worked on by multiple LLMs, coding agents, and human contributors. This file defines the product goal, the known implementation state, the task boundaries, and the required ownership protocol.
>
> **Canonical coordination ledger:** [GitHub issue #15 — Agent coordination registry](https://github.com/zebra-jay/proof-trainer/issues/15)  
> **Canonical product specification:** [GitHub issue #10 — Problem-first adaptive tutor](https://github.com/zebra-jay/proof-trainer/issues/10)  
> **Varied-practice specification:** [GitHub issue #12](https://github.com/zebra-jay/proof-trainer/issues/12)

**Last repository snapshot recorded:** 2026-12-13. This snapshot is a starting point, not a substitute for checking the live repository, open PRs, CI, and registry before acting.

---

## 1. What this project is

Proof Trainer is intended to be an **adaptive, problem-centred mathematical apprenticeship** for learners with uneven prior knowledge. It should curate a substantial corpus of exercises from multiple sources, understand the concepts and capabilities they require, locate the learner's actual strengths and bottlenecks, and guide them through problems, reusable mathematical tools, proof architecture, and transfer.

The governing principle is:

**The problems are the curriculum. Theory is introduced only when it is needed to make progress or repair a demonstrated gap.**

This is not meant to become primarily a lecture generator, notes application, textbook reader, or generic chatbot. The core loop is practice, evidence, feedback, and adaptation.

### Product requirements

- Do not assume a global beginner or advanced level. Diagnose prior knowledge and capability separately across topics and proof skills; avoid reteaching what the learner can already demonstrate.
- Use many books and sources. Books are provenance, not the curriculum structure.
- Build one unified, deduplicated exercise pool across sources and topics.
- Preserve source provenance: author, work, edition/version, page, chapter, section, exercise identity, author-provided solution location, and permission/licensing status. A qualified core-corpus exercise must have an author-provided solution; AI-generated solutions do not satisfy this gate. Track independent verification separately.
- Provide substantial exercise volume and variety across topics. Do not narrow the experience to one topic or one book.
- Avoid blind repetition. Revisit a skill for a reason: forgetting risk, a diagnosed gap, or a transfer/retention check.
- Prefer new variants, different representations, and distinct exercises over repeating the same template.
- Present a problem before substantial help. Require the learner to think, attempt, and explain.
- Give progressive hints and minimal just-in-time theory, then return to an exercise.
- Distinguish exposure, assisted success, independent success, and durable mastery.
- Keep the core practice loop local-first and usable offline. LLM features may improve assistance but must not be falsely represented as available offline.
- Make recommendations explainable: show why this exercise was selected and what evidence it tests.
- Treat model-generated classifications as estimates, not ground truth. Preserve confidence, provenance, uncertainty, and human corrections.

### Exercise formats to support

The pool and scheduler should support a broad mix, including:

1. Fluency drills with varied inputs and representations.
2. Definition and theorem recall.
3. Concept discrimination and identifying when a result applies.
4. Example, non-example, and counterexample construction.
5. Method or theorem selection.
6. Proof fragments and missing-step completion.
7. Flawed-proof diagnosis and repair.
8. Full proof construction.
9. Applications, synthesis, and near/far transfer.

A single exercise may involve several topics, concepts, skills, theorems, and reasoning modes. Do not force it into one primary technique if that loses useful information.

---

## 2. Product architecture: two models, one learning loop

### 2.1 Corpus/problem model

Each exercise should have an inspectable profile containing, where applicable:

- Canonical topics, concepts, definitions, theorems, and atomic skills.
- Required prerequisites and their evidence/confidence.
- Proof techniques and argument forms.
- Conceptual difficulty, technical complexity, abstraction level, and reasoning-step count as separate dimensions.
- Estimated effort and solution length.
- Exercise format and near-duplicate/template identity.
- Source and reference-solution provenance.
- Extraction/profile confidence and unresolved ambiguity.

Do not collapse all these dimensions into one opaque difficulty number. A scalar may be derived for display or scheduling, but the underlying dimensions must remain available.

### 2.2 Learner model

Track demonstrated mastery at the level of canonical knowledge nodes, not only broad techniques. Relevant dimensions include:

- Cold recall.
- Conceptual understanding.
- Ability to recognize when a definition/theorem applies.
- Method selection.
- Execution and proof construction.
- Independence and amount of help required.
- Retention over time.
- Confidence calibration and recurring error types.

A correct answer after substantial hints is not equivalent to an independent cold solution. A single successful template is not proof of general mastery.

### 2.3 Intended learning loop

1. Ingest a large exercise corpus from PDFs, scans, books, or structured packs.
2. Extract and profile exercises in batches; preserve provenance and uncertainty.
3. Normalize concepts and prerequisites into a validated knowledge graph.
4. Diagnose the learner's actual starting point.
5. Select a reachable problem that advances one or more skills.
6. Ask for an attempt before revealing substantial assistance.
7. Offer progressive hints and the minimum relevant theory.
8. Ask for a retry, then a distinct near-transfer problem.
9. Revisit through mixed/cold practice after a delay.
10. Update mastery from the attempt, proof quality, hint use, errors, and delayed performance.
11. Recompute the next learning frontier as evidence changes.

---

## 3. Current implementation snapshot

**Verified against `main` at commit `ef03d493f2750aba0ec23b10b230bb93b2856465` on 2026-12-13.** This is a point-in-time snapshot. Re-check live PRs, CI, and issue #15 before acting.

### Implemented or merged on main

| Area | Current state |
|---|---|
| Offline-first desktop practice foundation | Implemented; see PR #9 |
| JSON problem-pack import | Implemented as v1; see `docs/offline-import.md` and `docs/problem-import.schema.json` |
| PDF exercise extraction | Implemented with optional API-backed extraction; see `src/main/pdfimport.ts` |
| Offline hint ladder and self-grading | Implemented; see `src/core/session.ts`, `src/core/tutor.ts` |
| FSRS review scheduling and technique-level learner state | Implemented; see `src/core/scheduler.ts` and `src/main/db.ts` |
| Cross-book pool, duplicate handling, varied formats, selection reasons | Implemented in PR #13 |
| Canonical concept graph | Graph primitives and canonical prerequisite-aware scheduler integration merged in PRs #14 and #20 |
| Atomic-skill learner evidence ledger | Pure evidence model merged in PR #21; append-time retention/transfer guards merged in PR #28; SQLite append-only persistence merged in PR #32. Runtime attempt integration remains incomplete |
| Author-solution provenance and qualified-core admission | Implemented in PR #22, including source/rights provenance, independent verification, candidate fallback, and additive persistence |
| Diagnostic placement | Pure adaptive diagnostic module merged in PR #23; corpus-backed probe and app integration remain |
| Proof architecture and bottleneck guidance | Proof scaffold and tutor prompt integration merged in PR #24 |
| Retention and transfer assessment | Pure planning/assessment module merged in PR #25; session and persistence wiring remain |
| Tutor verdict → learner evidence adapter | Pure adapter merged in PR #26 |
| Multidimensional problem-profile vector | Pure profile vector and conservative legacy adapter merged in PR #27; DB/import/scheduler use remain |
| Append-time evidence invariants | Retention and transfer guards merged in PR #28 |
| SQLite learner evidence persistence | Append-only table and atomic Store API merged in PR #32; runtime wiring remains |
| External topic discovery taxonomy | Math Problems Vault reference (12 categories / 162 subtopics) merged in PR #17; it is a discovery/coverage reference, not a curriculum |
| Pedagogical specification and learner preferences | `docs/PEDAGOGICAL_SPEC.md` and `docs/LEARNER_PROFILE.md`, merged in PR #18 |
| Multi-agent coordination | This file and issue #15 |

### Open implementation PRs (snapshot)

These are separate branches, not merged runtime behavior. Re-check current state before relying on this list.

| PR | Work | Validation reported in PR description at snapshot time |
|---|---|---|
| #22 | Author-solution provenance, qualified-core admission, import/persistence changes | GitHub Actions CI #75 reported green |
| #23 | Diagnostic placement pure module | Local typecheck/tests/build reported; CI not confirmed |
| #24 | Proof-architecture guidance and bottleneck rubric; tutor prompt integration | GitHub Actions CI #84 reported green |
| #25 | Retention, cold retrieval, and transfer assessment pure module | Local typecheck/tests/build reported; CI not confirmed |
| #26 | Tutor verdict → learner evidence adapter | GitHub Actions CI #85 reported green |
| #27 | Multidimensional problem-profile vector and conservative legacy adapter | GitHub Actions CI #86 reported green |
| #28 | Append-time retained/transfer evidence guards | No local test/build; CI not confirmed |
| #29 | Taxonomy-to-corpus coverage reporting primitive | No local test/build; CI not confirmed |

A green result described in a PR body is not a substitute for checking the live check suite. Empty status/workflow responses mean validation is unknown, not passed.

### Important integration gaps

- **Qualified corpus admission is on main, but large-scale ingestion is not.** PR #22 adds author-solution provenance, rights evidence, independent verification, additive persistence, and a candidate-only fallback. The running app can enforce admission, but it does not yet provide a complete resumable multi-source corpus workflow.
- **Learner evidence is persistent but not yet connected to attempts.** PR #21 supplies the pure ledger; PR #26 supplies the pure verdict adapter; PR #28 enforces retention/transfer invariants; PR #32 adds SQLite persistence. Runtime attempt-completion, canonical skill resolution, diagnostic persistence, and retention scheduling remain outstanding.
- **Diagnostic placement is not yet wired into the app.** The pure graph-based module from PR #23 is on main; corpus-backed probes, persistence, and scheduler/UI integration remain outstanding.
- **Proof-architecture guidance is partially implemented.** PR #24 adds a deterministic scaffold and tutor prompt instructions on main, but structured bottleneck evidence and actual curated transfer-queue selection remain outstanding.
- **Retention/transfer assessment is not yet wired into sessions or UI.** The pure planner/builder from PR #25 and append-time invariants from PR #28 are on main; the ledger is now persisted by PR #32.
- **The multidimensional profile vector is not yet persisted or used by import review/scheduling.** PR #27 is a pure model/adapter; the scalar legacy difficulty still exists in the live problem schema.
- **Corpus coverage is not yet exposed in the application.** PR #29 is a pure report over supplied problem metadata; real Library wiring and reviewed alias management remain outstanding.
- **There is no complete resumable, multi-source ingestion and human-review workflow.** The repository has JSON/PDF import foundations, but not a verified, large, deduplicated corpus with author solutions and provenance at scale.
- **The complete adaptive loop is not yet integrated:** corpus-backed diagnosis → reachable problem → attempt → bottleneck diagnosis → just-in-time tool → proof architecture → independent reconstruction → distinct transfer → delayed cold retrieval → evidence-driven rescheduling.
- Estimates and model-produced classifications remain uncertain until calibrated against reviewed corpus data and real learner outcomes.

### Key files for discovery

- Domain types: `src/shared/types.ts`
- Canonical graph: `src/core/graph.ts`
- Pool and prerequisite-aware selection: `src/core/pool.ts`
- Scheduler: `src/core/scheduler.ts`
- Profile parsing: `src/core/profile.ts`
- Problem-pack validation: `src/core/problem-file.ts`
- PDF extraction: `src/main/pdfimport.ts`
- Persistence and migrations: `src/main/db.ts`
- Tutor and hints: `src/core/tutor.ts`, `src/core/session.ts`
- Learner evidence: `src/core/learner-evidence.ts`
- Pedagogy: `docs/PEDAGOGICAL_SPEC.md`
- Teaching preferences: `docs/LEARNER_PROFILE.md`
- Product implementation spec: `SPEC.md`

---

## 4. Open implementation workstreams

Historical PT-01–PT-14 references in earlier PRs and issue #15 remain historical. Do not reuse task IDs. Status below is a snapshot; check the coordination registry and live PRs before claiming work.

| Task ID | Workstream | Current state / next boundary |
|---|---|---|
| PT-12 | Canonical graph → scheduler integration | **Merged** in PR #20. Do not reopen without a specific defect. |
| PT-13 | Author-solution provenance and qualified-corpus admission | **Merged** in PR #22. Extend the existing contract; do not create competing provenance fields. Large-scale ingestion/review remains. |
| PT-14 | Atomic-skill learner evidence model | **Merged** in PR #21. Pure ledger exists; persistence/runtime integration remains. |
| PT-15 | Diagnostic placement | **Merged** in PR #23. Pure module exists; remaining work is corpus-backed probe supply, persistence, and scheduler/UI wiring. |
| PT-16 | Proof-architecture tutoring | **Merged** in PR #24. Pure scaffold and tutor prompt changes exist; remaining work is structured bottleneck evidence and curated transfer-queue wiring. |
| PT-17 | Corpus ingestion, review, and coverage | **Not yet integrated.** Coordinate with PT-13 and the repository owner before touching importers. An unreviewed whole-book PDF importer patch was reported locally by the owner; it overlaps `pdfimport.ts`, trainer/import UI, API, and preload files. |
| PT-18 | Retention, cold retrieval, and transfer | **Merged** in PR #25. Pure planner exists; remaining work is persistence and session/UI integration. PR #28 separately hardens ledger append invariants. |
| PT-19 | Pedagogical evaluation fixtures | **Claimed/in progress in issue #15** at the snapshot time. Check the lease and branch before touching `src/core/evaluation/` or `docs/EVALUATION.md`. |
| PT-20 | End-to-end integration and release validation | **Not started.** After the contracts land, exercise realistic corpus imports and complete sessions; report exact commands/platforms. |
| PT-21 | Tutor verdict → learner evidence adapter | **Merged** in PR #26. Pure adapter exists; runtime attempt-completion wiring remains. |
| PT-22 | Multidimensional problem-profile vector | **Merged** in PR #27. Persistence, import/review integration, and scheduling use remain. |
| PT-23 | Append-time evidence invariants | **Merged** in PR #28. |
| PT-24 | Taxonomy-to-corpus coverage matrix | **PR #29 open.** Pure coverage report exists; Library integration and reviewed alias workflow remain. |
| PT-25 | Agent brief refresh | **This documentation update.** Preserve the coordination protocol below. |
| PT-26 | Persist learner evidence | **Merged** in PR #32. SQLite ledger API exists; runtime integration remains. |

### Recommended next integration sequence

1. Connect the persisted evidence ledger to cold attempt completion using only reviewed canonical skill mappings and an explicitly assessed capability dimension; never infer a node from a vague topic label.
2. Persist diagnostic state/results and feed corpus-backed probes into placement; keep placement inferences separate from mastery evidence.
3. Wire retention and near/far transfer planning into the session queue using the append-time ledger guards.
4. Persist and expose multidimensional profile vectors, then use known dimensions (not missing values or scalar difficulty) in problem selection.
5. Connect the corpus coverage report to the actual Library and a human-reviewed alias workflow.
6. Build the resumable multi-source corpus workflow around the PT-13 admission contract; coordinate the owner's whole-book importer patch before changing overlapping files.
7. Validate the complete learning loop with synthetic fixtures and then real, reviewed exercises. Do not claim adaptive behavior from isolated pure modules.

PT-19 evaluation fixtures can proceed in parallel only within their claimed test/docs boundary. PT-20 should validate integrated behavior after the contracts and runtime wiring land.

A task may be split into smaller independently testable subtasks, but each subtask must have its own explicit ownership claim. No two agents may modify the same files or behavior without an explicit coordinated split recorded in issue #15.

---

## 5. Mandatory multi-agent coordination protocol

**Every LLM/coding agent must follow this protocol, regardless of provider, model, IDE, or runtime.** The purpose is to prevent duplicate implementation, conflicting branches, overwritten work, and ambiguous ownership.

### 5.1 Before touching code

1. Read this entire `AGENTS.md`.
2. Read product issue #10 and varied-practice issue #12.
3. Inspect the current default branch, recent commits, open PRs, relevant issues, and CI status.
4. Read the comments on [coordination issue #15](https://github.com/zebra-jay/proof-trainer/issues/15), newest first. Identify all active claims and recent handoffs.
5. Inspect the code and tests for the proposed task. Do not assume the roadmap accurately describes the current code.
6. Choose one task ID and a bounded scope. If a task is already claimed, do not work on overlapping files or behavior. Choose a non-overlapping task or coordinate a handoff.

### 5.2 Claim a task before implementation

Post a comment on issue #15 using this exact structure:

```text
CLAIM
Task: PT-XX — short task name
Agent: <provider / model / agent name>
Session: <unique session identifier>
Owner: <GitHub username or "unavailable">
Scope: <specific deliverables and intended files/modules>
Branch: <agent/<agent-id>/<task-id>>
Started: <UTC ISO-8601 timestamp>
Lease expires: <UTC ISO-8601 timestamp, no more than 2 hours ahead>
Baseline: <base branch and commit SHA>
Related PRs/issues: <links or none>
```

- Use a truthful, recognizable agent identity. Do not impersonate another model or agent.
- Use a unique session identifier so two sessions of the same model are distinguishable.
- A claim is valid only after it is posted to issue #15.
- Check the issue immediately before claiming. If another agent has already claimed an overlapping scope, do not proceed.
- If two claims race, the earliest GitHub timestamp is the provisional owner. The later claimant must stop and coordinate.
- Claim only work you are actually about to start. Do not reserve a long list of tasks.
- One active task per agent session unless the registry explicitly records a coordinated split.

### 5.3 Lease and heartbeat

Claims expire after at most two hours unless renewed.

If work is continuing, post a `HEARTBEAT` comment before expiry:

```text
HEARTBEAT
Task: PT-XX
Agent: <same agent identity>
Session: <same session identifier>
Status: <what is complete>
Next: <next concrete step>
Blockers: <none or details>
New lease expires: <UTC ISO-8601 timestamp, no more than 2 hours ahead>
Branch / latest commit: <branch and SHA>
```

A claim with an expired lease is stale and may be taken over after checking that no newer heartbeat or handoff exists. If an agent is blocked or stopping, it must release the claim rather than silently disappear.

### 5.4 Branching and implementation rules

- Never commit directly to the default branch.
- Use the unique branch recorded in the claim.
- Do not push to or modify another agent's branch.
- Keep changes within the claimed scope. If scope must expand, update the registry and coordinate with affected owners first.
- Do not overwrite another agent's uncommitted or unmerged work.
- Before coding, inspect the latest base branch and relevant PRs. Rebase/merge the latest base carefully; never force-push shared branches.
- Prefer small, reviewable PRs with tests and clear migration notes.
- Do not silently change product requirements in issue #10 or this document.
- Never claim tests, builds, API calls, or manual validation that you did not actually run.
- Do not merge your own PR merely to mark the task complete unless the repository owner has explicitly authorized that action and all merge requirements are satisfied.

### 5.5 Completion, release, and handoff

When opening a PR, update the registry:

```text
PR_OPENED
Task: PT-XX
Agent: <agent identity>
Session: <session identifier>
PR: <URL>
Summary: <what changed>
Validation: <commands actually run and results>
Not validated: <important gaps>
Next owner/action: <review, follow-up task, or none>
```

When a task is complete, post:

```text
COMPLETE
Task: PT-XX
Agent: <agent identity>
Session: <session identifier>
PR: <URL>
Merged commit: <SHA, or "not merged">
Tests: <actual results>
Remaining work: <none or explicit follow-ups>
Released: <UTC ISO-8601 timestamp>
```

If stopping without completion, post:

```text
RELEASE
Task: PT-XX
Agent: <agent identity>
Session: <session identifier>
Branch: <branch>
Latest commit: <SHA>
Completed: <what is done>
Remaining: <what is not done>
Blockers / risks: <details>
Released: <UTC ISO-8601 timestamp>
```

A task is not complete merely because code was written or a PR was opened. Completion requires the agreed acceptance criteria, tests, review/merge state, and an explicit handoff. The registry must distinguish `in progress`, `PR open`, `merged`, `blocked`, and `released`.

### 5.6 Taking over another agent's task

- Check the latest claim, heartbeat, and release comments.
- Do not take over an unexpired claim without explicit handoff.
- For an expired claim, inspect the branch and PR before taking over. Preserve existing work; do not recreate it.
- Post a `TAKEOVER` comment referencing the previous claim, the last commit, what you will preserve, and the new session identity.
- Use a new branch unless the previous owner explicitly hands over the branch and repository permissions make that safe.

### 5.7 What the registry does and does not guarantee

Issue #15 is an append-only coordination log, not a transactional lock service. Agents must re-check it immediately before claiming and before modifying shared areas. GitHub timestamps settle simultaneous claims provisionally. When in doubt, stop and ask for coordination rather than racing.

---

## 6. Engineering and quality expectations

Every implementation should:

- Preserve backward compatibility for existing problem packs and user databases unless a migration is explicitly designed and tested.
- Add focused unit tests and integration tests for behavior changes.
- Test failure modes, uncertain metadata, missing prerequisites, narrow corpora, and empty states—not only the happy path.
- Keep deterministic core scheduling logic testable without network access or an LLM.
- Keep API-backed capabilities clearly separated from offline capabilities.
- Preserve provenance and explainability through extraction, scheduling, tutoring, and assessment.
- Avoid adding arbitrary repetition or relying on a single aggregate score as a substitute for evidence.
- Update relevant docs and this roadmap when the implementation state materially changes.
- Report exact test/build commands and their results in the PR.

### Required acceptance tests for the product

A meaningful end-to-end test should demonstrate that:

1. A learner can start without assumed subject knowledge.
2. A substantial multi-book corpus becomes one deduplicated, provenance-preserving exercise pool.
3. Exercises connect to multiple canonical concepts and prerequisites.
4. The app finds a reachable learning frontier rather than following book order.
5. Sessions vary across eligible topics and exercise formats.
6. Repeated exercises are justified by a skill gap, forgetting risk, or transfer/retention objective.
7. The app explains why each exercise was selected.
8. Hints and theory are progressive, minimal, and tied to the current obstacle.
9. Assisted success is distinguished from independent proof construction.
10. Delayed cold and transfer exercises test whether learning persists.
11. Learner mastery changes based on evidence and affects future selection.
12. The offline core remains usable and accurately labels features that require an LLM/API.

---

## 7. Instructions to the next agent

If you are an LLM or coding agent newly assigned to Proof Trainer:

1. Read this entire `AGENTS.md`, `docs/PEDAGOGICAL_SPEC.md`, and `docs/LEARNER_PROFILE.md`.
2. Read issue #10 for product direction and issue #12 for varied-practice constraints.
3. Inspect the live default branch, open PRs, CI, and the latest comments on issue #15.
4. Check the proposed task's dependencies and exact file ownership in section 4. Do not assume the snapshot is current.
5. Claim exactly one bounded task using the protocol above; the claim is valid only after it is posted to issue #15.
6. Respect the parallel-start boundaries. In particular, do not edit shared types or persistence as part of PT-12/PT-14 while PT-13 owns that boundary.
7. Implement, test, open a PR, and maintain the registry with an accurate handoff.
8. Never treat a design document, taxonomy entry, model-generated profile, or unverified solution as ground truth.

**The goal is not to maximize commits or features. The goal is to build a reliable, evidence-based proof tutor that teaches through a large and varied body of problems.**
