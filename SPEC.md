# Proof Trainer — Product and implementation specification

## Product

Proof Trainer is an adaptive, problem-centred mathematical apprenticeship. It uses a large, varied corpus of real exercises to help a learner develop mathematical maturity from an uneven starting point.

**Problems are the curriculum; theory is introduced just in time.** This does not mean withholding exposition or making the learner rediscover every standard result. It means presenting meaningful problems, diagnosing the actual obstacle, teaching reusable mathematical tools when useful, explaining proof architecture, and returning the learner to independent work.

This is not a fixed textbook course, a contest-preparation sheet, a lecture generator, or a random problem stream. Books are sources and provenance, not curriculum order. Topics remain flexible and may include analysis, algebra, discrete mathematics, graph theory, number theory, combinatorics, topology, and other areas according to learner interest and corpus quality.

## Learning loop

1. Ingest exercises and source solutions from books, notes, and structured sources.
2. Preserve exact source identity, statement/solution locations, rights, and extraction uncertainty.
3. Profile problems across independent demand dimensions and propose concept/prerequisite mappings.
4. Review and admit qualified exercises; do not turn model guesses into canonical truth.
5. Diagnose the learner's existing knowledge and proof capabilities.
6. Select a reachable problem for a clear pedagogical reason.
7. Ask the learner to parse, plan, and attempt it before substantial help.
8. Diagnose the specific bottleneck: knowledge, parsing, recognition, strategy, decomposition, execution, or communication.
9. Introduce a reusable definition, theorem, construction, or proof tool only when it helps.
10. Explain the central idea and proof architecture, then fade support and require reconstruction.
11. Use a distinct transfer problem and delayed cold retrieval to test independent learning.
12. Update the learner model from observed work, hints, errors, retention, and transfer.

## Two separate models

### Problem/corpus model

Each problem has multiple inspectable links and demands. Do not force one topic or technique. Preserve topics, concepts, definitions, theorems, skills, techniques, concrete prerequisites, soft prerequisites, exercise format and pedagogical role, argument count, reasoning depth, strategic demand, technical demand, abstraction, proof complexity, estimated effort, transfer potential, source and author-solution provenance, per-field confidence/rationale/evidence, unresolved questions, and duplicate/template relationships.

Do not collapse these into one opaque difficulty score. A derived score may be used as a soft display/ranking aid, never as a replacement for the underlying dimensions.

### Learner model

Track evidence at canonical knowledge-node and capability-dimension level. Distinguish recall, conceptual understanding, recognition, strategy, decomposition, execution, communication, abstraction, independence, retention, transfer, and confidence calibration. Keep preferences separate from demonstrated capability. Exposure, assisted success, cold independent success, and durable mastery are not interchangeable.

## Exercise repertoire and selection

Support fluency drills, definition/theorem recall, concept discrimination, example/non-example/counterexample construction, method selection, proof fragments, proof diagnosis/repair, full proof construction, application, synthesis, and near/far transfer.

Select a portfolio, not a book sequence or a single difficulty-sorted queue. Balance eligible topics, formats, novelty, prerequisite readiness, current bottlenecks, due retention, transfer, effort, and available time. Repetition must have a reason: diagnosed repair, delayed retrieval, proof reconstruction, or transfer. Prefer different problems and representations; one solved template is not mastery.

Every recommendation should explain why the problem is appropriate now and what capability it is intended to exercise or assess. When metadata is uncertain, expose the uncertainty and avoid treating it as an unquestionable prerequisite.

## Corpus extraction, review, and admission

LLMs may transcribe and annotate user-supplied source material. Their outputs are provisional. Keep extraction (exact statement/solution and locators), mathematical review (gaps and uncertainty), pedagogical profiling (field-level estimates), mapping (candidate labels before canonical IDs), and human review/admission separate.

The qualified core requires an author-provided solution for that exact exercise, sufficient rights to store/display the material, and a separate independent verification record. AI-generated solutions, hints, and expositions are kept as assistance and never substitute for an author solution. A missing solution remains missing. Notes can provide contextual definitions/theorems/prerequisite evidence but must not be converted into invented exercises.

The batch intake contract lives in docs/LLM_CORPUS_REVIEW.md and docs/corpus-review.schema.json. This intake format is distinct from the currently supported proof-trainer-problems v1 import format. Direct ingestion of full vectors is not yet implemented; do not claim otherwise.

## Teaching and exposition

The tutor should explain why proof moves are chosen, what obligation each move discharges, which hypotheses/definitions/results justify it, and how subarguments combine. Use concise proof maps and expand load-bearing compressed steps. Distinguish the key insight from routine verification. Flag gaps rather than inventing repairs. The author solution, generated exposition, and learner-specific hints remain separate artifacts.

Do not force a prewritten mini-lecture for every problem. Generate exposition on demand from the source solution and learner's current obstacle; cache or curate it only when actual use demonstrates a need. Follow worked examples with independent reconstruction and a distinct, curated transfer problem.

## Implementation constraints

- Local-first practice and deterministic scheduling must remain usable without an LLM API.
- The scheduler and learner-evidence rules are code-owned; an LLM may assist but does not decide mastery or silently set the next curriculum.
- Unknown profile values remain null; low-confidence estimates do not hard-gate.
- Model-produced profiles are not ground truth and must be calibrated against reviewed corpus examples and real learner outcomes.
- Preserve backward compatibility for existing packs/databases unless a migration is designed and tested.
- Rights/provenance metadata does not itself grant permission to reproduce source content.

## Current implementation boundary (2026-12-13)

The app supports v1 JSON problem packs, PDF extraction, author-solution provenance/admission checks, problem profile vectors persisted in a separate store, confidence-gated reviewed prerequisite links, soft multidimensional challenge-fit ranking, corpus taxonomy coverage reporting, worked-example exposition, and parts of the evidence/retention loop.

Important gaps remain: large resumable multi-source ingestion; human-reviewed vector import; an intake-to-v1 adapter; broad mathematical review of real corpus records; calibration of demand estimates; complete diagnostic app integration; broader retention/transfer dimensions; and end-to-end evaluation on real reviewed exercises.

The tracked tools/corpus/ directory currently contains scripts only. It does not contain source books or extracted corpus records. Its assembly and ordering scripts use regexes, hard-coded mappings, and heuristic percentile proxies; treat their output as exploratory, not validated problem grading.
