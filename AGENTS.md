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

**Verified against `main` at commit `e45f9250bb64064b014cb95f00926f00b87a0c9b` on 2026-12-13.** Re-check the live repository before relying on this snapshot.

### Implemented or merged

| Area | Current state |
|---|---|
| Offline-first desktop practice foundation | Implemented; see PR #9 |
| JSON problem-pack import | Implemented as v1; see `docs/offline-import.md` and `docs/problem-import.schema.json` |
| PDF exercise extraction | Implemented with optional API-backed extraction; see `src/main/pdfimport.ts` |
| Offline hint ladder and self-grading | Implemented; see `src/core/session.ts`, `src/core/tutor.ts` |
| FSRS review scheduling and technique-level learner state | Implemented; see `src/core/scheduler.ts` and `src/main/db.ts` |
| Problem profiles | Implemented with estimated difficulty, solution length/steps, argument types, theorems, skills, prerequisites, confidence, and rationale |
| Cross-book pool, duplicate handling, varied exercise formats, selection reasons | Implemented in PR #13 |
| Canonical concept graph | Graph primitives, aliases, DAG validation, prerequisite queries, and frontier helpers merged in PR #14 |
| External topic discovery taxonomy | Math Problems Vault reference (12 categories / 162 subtopics) merged in PR #17; discovery/coverage reference only |
| Pedagogical specification | `docs/PEDAGOGICAL_SPEC.md`, merged in PR #18 |
| Learner teaching-preference profile | `docs/LEARNER_PROFILE.md`, merged in PR #18; preferences only, not mastery evidence |
| Multi-agent coordination | This file and issue #15 |

### Important gaps: do not mistake specifications or primitives for finished product behavior

- The canonical graph in `src/core/graph.ts` is **not yet the scheduler's source of prerequisite truth**. The current scheduler still derives concept readiness from profile/free-text metadata in `src/core/pool.ts`.
- Persistent learner evidence is still largely technique-level (`SkillState`); there is no complete, durable per-concept/per-skill evidence model with independent dimensions such as recall, theorem recognition, proof execution, transfer, retention, independence, and calibration.
- Problem profiles are estimates, not calibrated against outcomes, and do not yet express the full multidimensional problem model in the pedagogical specification.
- Current problem/import types permit `solution: null`. They do not yet enforce the new qualified-core rule that every admitted exercise has an **author-provided** solution with source/location and permission/licensing provenance. Existing `trust` values are not a substitute for that provenance.
- The current import workflow does not yet provide a complete reviewable, resumable multi-source corpus pipeline with author-solution verification, uncertainty review, and coverage reporting.
- There is no reliable diagnostic placement process that identifies an uneven starting point from evidence.
- The current tutor/hint workflow is not yet the complete problem → bottleneck diagnosis → reusable tool → proof architecture → independent reconstruction → distinct transfer loop.
- Delayed cold retrieval, explicit near/far transfer assessment, and mastery updates from those outcomes are incomplete.
- The pedagogical and learner-profile documents specify intended behavior; they do not prove the runtime implements it.

### Key files for discovery

- Domain types: `src/shared/types.ts`
- Canonical graph: `src/core/graph.ts`
- Pool and current prerequisite inference: `src/core/pool.ts`
- Scheduler: `src/core/scheduler.ts`
- Profile parsing: `src/core/profile.ts`
- Problem-pack validation: `src/core/problem-file.ts`
- PDF extraction: `src/main/pdfimport.ts`
- Persistence and migrations: `src/main/db.ts`
- Tutor and hints: `src/core/tutor.ts`, `src/core/session.ts`
- Pedagogy: `docs/PEDAGOGICAL_SPEC.md`
- Teaching preferences: `docs/LEARNER_PROFILE.md`
- Product implementation spec: `SPEC.md`

---

## 4. Open implementation workstreams

The following workstreams are newly numbered. Historical PT-01–PT-11 references in issue #15 and earlier PRs remain historical; do not reuse their IDs. These are candidate tasks, **not claims**. Agents must inspect the live code and registry, then claim exactly one bounded scope before implementation.

| Task ID | Workstream | Initial boundary and definition of done |
|---|---|---|
| PT-12 | Canonical graph → scheduler integration | Wire `src/core/graph.ts` into prerequisite eligibility and queue selection. Resolve known metadata to canonical IDs, distinguish hard prerequisites from soft familiarity, fail safely on unknown/ambiguous metadata, and explain gating. Keep scope to graph/pool/scheduler and focused tests; coordinate before changing shared domain types or persistence. |
| PT-13 | Author-solution provenance and qualified-corpus admission | Design and implement explicit author-solution provenance (source identity, edition/version, page/section/exercise, location, permission/licensing status, and independent verification status). Enforce the qualified-core admission gate while retaining a clearly separate unqualified candidate path. Preserve legacy data through a deliberate migration; update JSON/PDF import validation, preview, docs, and tests. Coordinate shared-type/database edits before parallelizing. |
| PT-14 | Atomic-skill learner evidence model | Design a testable model for evidence by canonical knowledge node and capability dimension. Distinguish exposure, assisted, independent, retained, and transfer evidence; preserve confidence and provenance; do not infer mastery from one attempt. Start with a pure core module and tests; do not edit scheduler, shared types, or database until an interface handoff is agreed. |
| PT-15 | Diagnostic placement | Build a bounded diagnostic strategy that samples only useful evidence, identifies strengths/gaps across topics and proof capabilities, and returns a reachable starting frontier. Depends on agreed graph and learner-evidence interfaces; do not duplicate PT-12/PT-14. |
| PT-16 | Proof-architecture tutoring loop | Improve the attempt/diagnosis/tool/proof-architecture/reconstruction/transfer flow. Explain why intermediate claims help and distinguish supplied reference material from AI-generated assistance. Coordinate with learner evidence interfaces; avoid broad UI redesign. |
| PT-17 | Corpus ingestion, review, and coverage | Build resumable multi-source ingestion, uncertainty/review workflow, deduplication integration, and coverage reporting. Enforce PT-13's admission/provenance contract; do not create a competing schema. |
| PT-18 | Retention, cold retrieval, and transfer assessment | Add delayed cold checks and distinct near/far transfer evidence, then expose skill-level results. Depends on the learner evidence model; coordinate its interface first. |
| PT-19 | Pedagogical evaluation fixtures | Create representative learner/corpus fixtures and measurable tests for readiness, breadth, variety, transfer, hint dependence, and valid mastery claims. May proceed independently if it does not change runtime behavior. |
| PT-20 | End-to-end release validation | Exercise realistic imports and full learning sessions, then validate packaged builds, update flow, and supported platforms. Report exact commands and environments. |

### Recommended parallel start

Three agents can start independently if their file boundaries are respected:

1. **PT-12 — Graph/scheduler integration:** `graph.ts`, `pool.ts`, `scheduler.ts`, and focused core tests. Do not edit shared types or database.
2. **PT-13 — Author-solution admission/provenance:** own the schema/import/persistence boundary (`shared/types.ts`, `problem-file.ts`, importers, `db.ts`, and related tests). This agent must publish the proposed data contract early so other agents do not invent competing fields.
3. **PT-14 — Learner evidence model:** new pure module and tests only. Publish a proposed interface; do not touch scheduler, shared types, database, or renderer while PT-12/PT-13 are active.

PT-15 and later dependent work should wait for the relevant interface handoffs. If you want more than three agents immediately, assign PT-19 (test fixtures/evaluation design) as a documentation/test-only task with no production-code overlap.

### Priority and dependency guidance

- PT-12, PT-13, and PT-14 are the first parallel tranche.
- PT-15 depends on PT-12 and PT-14 interfaces.
- PT-16 and PT-18 depend on learner-evidence and corpus contracts.
- PT-17 depends on PT-13's admission/provenance contract.
- PT-19 can run in parallel if it remains isolated from production modules.
- PT-20 should validate integrated behavior after the relevant implementation PRs land.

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
