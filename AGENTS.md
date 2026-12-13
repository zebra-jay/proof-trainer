# Proof Trainer — Agent Brief, Roadmap, and Coordination Protocol

> **Read this file before doing any work.** This repository may be worked on by multiple LLMs, coding agents, and human contributors. This file defines the product goal, the known implementation state, the task boundaries, and the required ownership protocol.
>
> **Canonical coordination ledger:** [GitHub issue #15 — Agent coordination registry](https://github.com/zebra-jay/proof-trainer/issues/15)  
> **Canonical product specification:** [GitHub issue #10 — Problem-first adaptive tutor](https://github.com/zebra-jay/proof-trainer/issues/10)  
> **Varied-practice specification:** [GitHub issue #12](https://github.com/zebra-jay/proof-trainer/issues/12)

**Last repository snapshot recorded:** 2026-12-13 (PT-40 corpus-review contract branch based on main @ 5de8f67055dabded627bcd45a22755daacee379e; refresh after merge). This snapshot is a starting point, not a substitute for checking the live repository, open PRs, CI, and registry before acting.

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

**Verified against `main` at commit `4b6878c7dcd4492b4a8d3521b3e712990ce8d07b` on 2026-12-13.** This is a point-in-time snapshot. Re-check live PRs, CI, and issue #15 before acting.

### Implemented or merged on main

| Area | Current state |
|---|---|
| Offline-first desktop practice foundation | Implemented; see PR #9 |
| JSON problem-pack import | Implemented as v1; see `docs/offline-import.md` and `docs/problem-import.schema.json` |
| PDF exercise extraction | Implemented with optional API-backed extraction; see `src/main/pdfimport.ts` |
| Offline hint ladder and self-grading | Implemented; see `src/core/session.ts`, `src/core/tutor.ts` |
| FSRS review scheduling and technique-level learner state | Implemented; see `src/core/scheduler.ts` and `src/main/db.ts` |
| Cross-book pool, duplicate handling, varied formats, selection reasons | Implemented in PR #13 |
| Canonical concept graph and prerequisite-aware scheduler | Implemented in PRs #14 and #20 |
| Qualified corpus admission | Author-solution provenance, rights status, independent verification, and candidate-only fallback implemented in PR #22 |
| Diagnostic placement | Pure adaptive diagnostic module merged in PR #23; corpus-backed probe and app integration are actively claimed as PT-37, not yet merged |
| Proof architecture and tutor guidance | Proof scaffold and tutor prompt integration merged in PR #24 |
| Retention and transfer assessment | Pure planning/assessment module merged in PR #25; daily queue scheduling and guarded retained/transfer evidence integrated in PR #43, with current coverage focused on qualified execution-dimension checks |
| Tutor verdict → learner evidence adapter | Merged in PR #26 |
| Multidimensional problem-profile vector model | Merged in PR #27; legacy scalar is retained separately |
| Evidence-ledger invariants and persistence | Atomic exposure/independent/assisted/retained/transfer ledger, append-time guards, SQLite persistence, and atomic attempt+evidence commits merged in PRs #21, #28, #32, and #35 |
| Structured proof bottleneck diagnosis | Judge JSON includes a narrow bottleneck category or null; parser and capability-dimension mapping merged in PR #36 |
| Runtime learner evidence | Completed cold attempts are recorded against exact canonical graph matches; successful proofs measure execution, failed proofs use the structured bottleneck, and unsupported failures do not guess a dimension. PRs #35 and #40 |
| Learner Progress screen | Dedicated Progress tab shows only observed capabilities, independent/assisted counts, distinct tasks, retention state, transfer state, and next steps; PR #37 |
| Taxonomy-to-corpus coverage | Library shows the 12-category / 162-subtopic coverage matrix, category totals, unmapped/unclassified labels, and field-scoped human-reviewed aliases; PR #46 |
| Profile-vector persistence | Separate SQLite table and Store APIs; canonical node validation, legacy scalar retained separately, and delete cleanup; PR #39 |
| Legacy profile-vector bridge | Existing `Problem.profile` metadata is backfilled and new problem inserts are adapted without inventing missing numeric dimensions or hard prerequisite edges; PR #41 |
| Profile-vector prerequisite scheduling | Problem records hydrate persisted vectors; reviewed labels and high-confidence author/human-reviewed concrete prerequisites feed the canonical graph; soft/legacy labels remain advisory; PR #44 |\n| Multidimensional challenge fit | Per-axis demand estimates are compared with same-node learner evidence and used as transparent soft ranking/effort adjustments; unknown axes remain unknown; PR #47 |\n| Worked-example exposition | Worked examples have an explicit Explain the proof action and calibrated source-faithful exposition instructions; author solution and tutor commentary remain separate; PR #48 |
| Pedagogical specification and learner preferences | `docs/PEDAGOGICAL_SPEC.md` and `docs/LEARNER_PROFILE.md`, merged in PR #18 |
| Multi-agent coordination | This file and issue #15 |

### Open implementation PRs (snapshot)

No open implementation PRs were returned by the repository query at the time this snapshot was prepared. Always check GitHub again before claiming work.

### Important integration gaps

- **The corpus is not yet broad or fully reviewed.** JSON/PDF import foundations and strict qualified-core admission exist, but there is no complete resumable, multi-source workflow that imports a substantial corpus, preserves author solutions/provenance, deduplicates variants, and routes uncertain metadata through human review.
- **The corpus is not broad enough yet.** The Library now exposes the taxonomy coverage matrix and reviewed alias workflow (PR #46), but the matrix only reports what is present; it does not supply a large, balanced, high-quality exercise corpus.
- **Profile-vector challenge fit is now connected to selection, but remains a heuristic.** PR #47 compares populated, sufficiently confident demand axes with learner evidence for matching canonical nodes and uses the result as a soft ranking/effort adjustment. It does not hard-gate on demand estimates, infer unknown axes, or impute from scalar difficulty. Calibration against real learner outcomes remains.
- **The learner evidence loop is partly integrated.** Cold-attempt verdicts write evidence atomically and the Progress screen displays it. Daily scheduling now includes up to two due retention/transfer assessments (PR #43), but assessment coverage is currently concentrated on execution and depends on explicit reviewed template/history metadata for transfer. Diagnostic placement and independent reconstruction still need fuller integration.
- **Retention/transfer scheduling is present but not comprehensive.** PR #43 schedules up to two due execution-dimension assessments and persists evidence only when the verdict actually assesses the target. Broader capability-dimension coverage, robust far-transfer corpus design, and calibration remain.
- **Diagnostic placement is not yet integrated.** The pure adaptive placement model exists; PT-37 is actively claimed to wire qualified corpus-backed probes, persistent provisional diagnostic state, and a dedicated UI. Diagnostic responses must remain placement estimates and must not be misrepresented as tutor-verified mastery.
- **Proof exposition has an on-demand first implementation.** PR #48 adds an Explain the proof action and instructions for central ideas, proof maps, load-bearing moves, and explicit gap handling. Commentary is generated through tutor chat rather than stored as a precomputed exposition catalogue. Intermediate-claim interaction and stronger partial-proof editing/repair remain.
- **Demand estimates and learner evidence need calibration.** The soft challenge-fit ranking is connected, but demand annotations are still sparse/model- or human-supplied estimates. Evaluate whether the selected challenge is actually productive for this learner and tune only from trustworthy outcomes.
- **The complete adaptive loop is not yet integrated:** reviewed corpus → diagnostic probes → adaptive problem selection → learner attempt → bottleneck-specific tool → proof architecture → independent reconstruction → distinct transfer → delayed cold retrieval → evidence-driven rescheduling.
- **The learner-preference profile is documented but not yet editable in-product.** `docs/LEARNER_PROFILE.md` is a teaching specification, not evidence of mastery; add a safe user-editable personality/preferences surface separately from the evidence model.\n- Human-reviewed profile-vector import is not implemented in the current JSON importer. Coordinate with the owner's whole-book importer patch before touching importer, trainer/import UI, API, or preload files.\n- Estimates and model-produced classifications remain uncertain until calibrated against reviewed corpus data and real learner outcomes.

### Key files for discovery

- Domain types: `src/shared/types.ts`
- Canonical graph: `src/core/graph.ts`
- Pool and prerequisite-aware selection: `src/core/pool.ts`
- Scheduler: `src/core/scheduler.ts`
- Profile parsing and vector model: `src/core/profile.ts`, `src/core/profile-vector.ts`
- Problem-pack validation: `src/core/problem-file.ts`
- PDF extraction: `src/main/pdfimport.ts`
- Persistence and migrations: `src/main/db.ts`
- Tutor and hints: `src/core/tutor.ts`, `src/core/session.ts`
- Learner evidence and retention: `src/core/learner-evidence.ts`, `src/core/retention.ts`
- Corpus coverage: `src/core/corpus-coverage.ts`
- Pedagogy: `docs/PEDAGOGICAL_SPEC.md`, `docs/EXPOSITION_GUIDE.md`
- Teaching preferences: `docs/LEARNER_PROFILE.md`
- Product implementation spec: `SPEC.md`

---

## 4. Open implementation workstreams

Historical PT-01–PT-14 references in earlier PRs and issue #15 remain historical. Do not reuse task IDs. Status below is a snapshot; check the coordination registry and live PRs before claiming work.

| Task ID | Workstream | Current state / next boundary |
|---|---|---|
| PT-12 | Canonical graph → scheduler integration | **Merged** in PR #20. |
| PT-13 | Author-solution provenance and qualified-corpus admission | **Merged** in PR #22. Large-scale ingestion/review remains. |
| PT-14 | Atomic-skill learner evidence model | **Merged** in PR #21; guards, persistence, and runtime attempt wiring merged in PRs #28, #32, and #35. |
| PT-15 | Diagnostic placement | **Merged** in PR #23. Corpus-backed probes, persistence, and scheduler/UI wiring remain. |
| PT-16 | Proof-architecture tutoring | **Merged** in PR #24. Structured bottleneck contract merged in PR #36; intermediate-claim interaction remains. |
| PT-17 | Corpus ingestion and review | **Not complete.** Coverage reporting and reviewed aliases are in Library (PR #46), but large resumable multi-source ingestion and corpus review remain. Coordinate with the repository owner before touching importers: an unreviewed whole-book PDF importer patch was reported locally and may overlap `pdfimport.ts`, trainer/import UI, API, and preload files. |
| PT-18 | Retention, cold retrieval, and transfer | **Merged** in PR #25 with guards in PR #28; daily due assessment scheduling and guarded retained/transfer evidence merged in PR #43. Broader capability coverage remains. |
| PT-19 | Pedagogical evaluation fixtures | **Claimed/in progress in issue #15** at the snapshot time. Check the lease and branch before touching `src/core/evaluation/` or `docs/EVALUATION.md`. |
| PT-20 | End-to-end integration and release validation | **Not complete.** Validate the complete adaptive loop against reviewed exercises and realistic learner sessions. |
| PT-21 | Tutor verdict → learner evidence adapter | **Merged** in PR #26. |
| PT-22 | Multidimensional problem-profile vector | **Merged** in PR #27; persistence and legacy backfill merged in PRs #39 and #41. Human-reviewed vector import and scheduler use remain. |
| PT-23 | Append-time evidence invariants | **Merged** in PR #28. |
| PT-24 | Taxonomy-to-corpus coverage matrix | **Merged** in PR #38; Library coverage and field-scoped reviewed aliases merged in PR #46. |
| PT-25 | Agent brief refresh | **Merged** in PR #34. |
| PT-26 | Persist learner evidence | **Merged** in PR #32. |
| PT-27 | Structured reasoning-bottleneck labels | **Merged** in PR #36. |
| PT-28 | Evidence-based learner Progress screen | **Merged** in PR #37. |
| PT-29 | Persist multidimensional problem-profile vectors | **Merged** in PR #39. |
| PT-30 | Attribute failed proof evidence to structured bottlenecks | **Merged** in PR #40. |
| PT-31 | Legacy profile-vector backfill and insert bridge | **Merged** in PR #41. |
| PT-32 | Agent brief refresh | **Merged** in PR #42. |
| PT-33 | Profile-vector prerequisite scheduling | **Merged** in PR #44. Reviewed labels and confidence-gated hard/soft prerequisite behavior are wired into the pool. Numeric demand axes are not yet used for challenge ranking. |
| PT-34 | Taxonomy coverage and reviewed alias workflow | **Merged** in PR #46. |\n| PT-35 | Agent brief refresh after profile-vector prerequisite integration | **Merged** in PR #45. |\n| PT-36 | Multidimensional profile-demand challenge fit | **Merged** in PR #47. Soft ranking/effort adjustments use confidence-qualified per-axis learner evidence. |\n| PT-37 | Adaptive diagnostic placement integration | **Claimed/in progress** in issue #15. Owns the diagnostic app flow; do not overlap its API, Trainer, preload, or UI files. |\n| PT-38 | On-demand source-faithful worked-example exposition | **Merged** in PR #48. |\n| PT-39 | Agent brief refresh after challenge-fit and exposition integration | **This documentation update.** Preserve the coordination protocol below. |

### Recommended next integration sequence

1. Complete PT-37's corpus-backed adaptive diagnostic UI and persistence. Keep diagnostic placement estimates separate from mastery evidence.
2. Add human-reviewed profile-vector import/review; keep unknown dimensions null and free-text prerequisite labels separate from canonical graph edges. Coordinate with the owner's whole-book importer patch before touching overlapping files.
3. Complete the resumable multi-source corpus workflow around the PT-13 admission contract, with author-solution provenance, rights checks, deduplication, and human review.
4. Calibrate demand vectors and challenge-fit ranking against real learner outcomes; preserve unknowns and per-axis evidence.
5. Expand retention/transfer assessments beyond the currently integrated execution-dimension path, using distinct reviewed problem templates and complete history.
6. Make the learner's Markdown teaching-preference profile editable in-product without conflating it with demonstrated capability.
7. Validate the complete learning loop with synthetic fixtures and then real, reviewed exercises. Do not claim adaptive behavior from isolated pure modules.

PT-19 evaluation fixtures can proceed in parallel only within their claimed test/docs boundary. PT-20 should validate integrated behavior after the remaining contracts and runtime wiring land.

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


## 8. Corpus extraction and review contract (PT-40)

The tracked tools/corpus/ directory contains scripts, not the source books, extracted problem records, or solved corpus data. Do not claim to have reviewed individual exercises unless the actual source pages and records are available. The corpus tooling is exploratory and machine-specific: source scripts reference local upload paths and custom OCR mappings; assemble.py uses regex-based format classification and hard-coded chapter/topic/prerequisite/technique mappings; build_ordered.ts declares a PT path variable but imports from a hard-coded checkout path, then derives a weighted percentile ordering from six proxies (prerequisite depth/breadth, statement length plus quantifier count, solution word count, format heuristic, and coarse area rank). Its output includes low-confidence profiles with empty theorem/skill labels and must not be treated as validated pedagogical difficulty or a reviewed corpus.

For new LLM-assisted corpus work, follow docs/LLM_CORPUS_REVIEW.md and validate against docs/corpus-review.schema.json. The review format is an intake/audit artifact, not the currently supported v1 import format. Keep extraction fidelity, mathematical review, pedagogical profiling, rights, and independent verification as separate concerns.

Non-negotiable boundaries:
- Preserve source statements and author solutions faithfully, with separate source locators. Never silently repair OCR or mathematical content.
- A missing/unclear author solution remains missing/unclear. Model-generated solutions and exposition are assistance, not author solutions.
- Every profile dimension has its own value (or null), confidence, rationale, and evidence references. Do not replace unknowns with a global score.
- LLM review is provisional. A model must not mark a problem human-verified or independently verified merely because it generated a second solution or asked another model.
- Keep concept/skill/prerequisite labels as candidate labels until mapped to canonical graph IDs through reviewed mapping. A topic taxonomy is not a prerequisite graph.
- Do not admit copyrighted text/solutions to the qualified core without a supported rights basis. Bibliographic citation alone is not permission.
- Notes may ground definitions, theorem statements, and candidate prerequisites, but must not be converted into fabricated exercises. Preserve notes as context sources and distinguish them from problem/solution sources.
- Do not edit importer/runtime files as part of PT-40. Coordinate with the repository owner about the reported local whole-book importer patch before any ingestion-code changes.
