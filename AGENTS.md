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

The following reflects repository work visible in the GitHub state checked on 2026-12-13. **Re-check every item before relying on it.** A merged PR does not by itself prove that the complete end-to-end user workflow has been validated.

### Implemented or merged work

| Area | Known state |
|---|---|
| Offline-first practice foundation | Implemented; see PR #9 |
| JSON problem-pack import | Implemented; v1 format, documented limits in PR #9 |
| Deterministic offline hints | Implemented; concept, first-step, and outline levels |
| Offline self-grading and FSRS review scheduling | Implemented |
| Learner/problem profile metadata | Implemented; difficulty estimate, steps/length, argument types, theorems, skills, prerequisites, confidence |
| Subject-aware curricula | Implemented; abstract algebra, linear algebra, real analysis, game theory, discrete mathematics |
| User-defined subjects and techniques | Implemented |
| Three-active-slice material lifecycle | Wired into persistence, imports, scheduling, and UI |
| Cross-book exercise pool and varied-format scheduler | PR #13 merged |
| Cross-book exact/near-duplicate handling and source provenance | Included in PR #13 |
| Queue selection explanations and session mix summary | Included in PR #13 |
| Product direction and implementation roadmap | Documented in issue #10 |

Relevant PRs:
- [PR #9 — Offline-first app, JSON import, updates](https://github.com/zebra-jay/proof-trainer/pull/9)
- [PR #13 — Cross-topic varied practice sessions](https://github.com/zebra-jay/proof-trainer/pull/13)
- [Issue #10 — Product direction](https://github.com/zebra-jay/proof-trainer/issues/10)
- [Issue #12 — Varied practice requirements](https://github.com/zebra-jay/proof-trainer/issues/12)

### In progress at the recorded snapshot

**PR #14 — Add canonical prerequisite knowledge graph**  
[Open PR #14](https://github.com/zebra-jay/proof-trainer/pull/14)

The PR description reports:
- Canonical concept IDs and aliases.
- DAG validation, including cycle, unknown-ID, and ambiguous-alias checks.
- Transitive prerequisites and topological ordering.
- Missing-prerequisite queries.
- Learning-frontier calculation and blocking prerequisite roots.
- A seed introductory-algebra graph.
- 123 tests passing and clean type-checking at the time described by the PR.

**Important:** PR #14 explicitly says the graph is not yet wired into the scheduler. The existing prerequisite gate still uses free-text concept keys. Per-concept mastery is also not yet implemented. Verify the current PR state and CI before taking action; do not duplicate its work.

### Known product gaps at the recorded snapshot

These are roadmap gaps, not claims that no partial implementation exists. Inspect code and tests before deciding scope.

- Wire canonical prerequisite resolution into exercise eligibility and scheduling.
- Track learner mastery per canonical concept/skill/theorem.
- Calibrate problem difficulty and learner estimates against observed outcomes.
- Build a diagnostic placement process.
- Implement proof fading: worked example → partial proof → missing steps → independent proof → transfer.
- Deliver short, targeted just-in-time theory tied to a concrete obstacle.
- Add delayed cold retrieval, mixed cumulative checks, and transfer assessments.
- Improve large-corpus ingestion, resumability, coverage reporting, and profile review.
- Validate imports and learning workflows against real textbook PDFs and a realistic database.
- Measure whether the scheduler actually produces broad, useful, non-repetitive practice.
- Verify packaged builds/installers and update behavior on supported platforms.

---

## 4. Roadmap and task boundaries

These are suggested workstreams. They are **not automatically claimed**. Before starting any work, follow the coordination protocol in section 5 and check whether another agent owns the task.

| Task ID | Workstream | Definition of done |
|---|---|---|
| PT-01 | Finish prerequisite graph integration | Resolve exercise prerequisites to canonical nodes; use graph readiness in scheduler; handle unknown/uncertain metadata safely; tests cover cycles, aliases, missing nodes, and no-deadlock behavior. Coordinate with PR #14 owner first. |
| PT-02 | Atomic-skill learner model | Persist mastery evidence per canonical node and relevant dimensions; distinguish cold/assisted/independent outcomes; migrations preserve existing progress; tests cover updates and decay/retention policy. |
| PT-03 | Evidence-based calibration | Update difficulty/skill estimates from attempts, hints, errors, and delayed outcomes; do not treat one attempt as conclusive; provide tests and inspectable rationale. |
| PT-04 | Diagnostic placement | Assess a learner without assuming textbook order; identify known/unknown areas and a reachable starting frontier; avoid over-testing and unsupported mastery claims. |
| PT-05 | Proof-fading workflow | Support worked proof, partially completed proof, missing-step completion, independent construction, and transfer; progression depends on evidence, not merely exposure. |
| PT-06 | Just-in-time theory and hints | Tie assistance to the learner's actual blockage and relevant prerequisite; keep explanations concise and return to active problem-solving; preserve honest offline/online capability boundaries. |
| PT-07 | Cold tests and transfer | Add delayed recall, mixed-topic cumulative checks, and distinct near/far transfer exercises; report evidence by skill. |
| PT-08 | Corpus ingestion at scale | Support large/resumable multi-source ingestion; preserve provenance; deduplicate; expose coverage, uncertain profiles, and correction workflows. |
| PT-09 | Pedagogical evaluation | Create representative learner/corpus fixtures and measurable acceptance tests for breadth, readiness, variety, transfer, and mastery validity. |
| PT-10 | End-to-end release validation | Test realistic imports and complete learning sessions in packaged builds on supported platforms; verify updates and document reproducible results. |

### Priority guidance

1. **Coordinate with the current PR #14 owner and finish PT-01.** Do not start a competing graph/scheduler implementation.
2. Build PT-02, because prerequisite-aware scheduling without a learner model cannot know what the learner has mastered.
3. Build PT-05/PT-06/PT-07 as a coherent evidence-based tutoring loop.
4. Improve PT-08/PT-09 so the system can use large, varied corpora and prove that its pedagogy works.
5. Complete PT-03/PT-04/PT-10 alongside the relevant work rather than treating estimates or packaging as validated prematurely.

A task may be split into smaller independently testable subtasks, but each subtask must have its own explicit ownership claim.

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

1. Do not start by rewriting architecture or creating a competing implementation.
2. Read the current code and the live GitHub state.
3. Read issue #15 and identify who owns what.
4. If PR #14 is still open, inspect its latest diff, CI, and owner/claim before touching prerequisite graph integration.
5. Claim exactly one bounded task using the protocol above.
6. Implement, test, open a PR, and maintain the registry.
7. Leave a precise handoff so the next agent can continue without repeating discovery.

**The goal is not to maximize commits or features. The goal is to build a reliable, evidence-based proof tutor that teaches through a large and varied body of problems.**
