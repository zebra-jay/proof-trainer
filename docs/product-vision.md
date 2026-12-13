# Product vision: problem-first adaptive learning

## North star

Proof Trainer takes a large collection of exercises for a subject and turns it into an adaptive path from the learner's actual starting point to independent competence.

**The problems are the curriculum.** The app should not teach by delivering chapters of theory. It should teach by presenting a well-chosen problem, observing what the learner can do, and supplying the smallest useful piece of theory or scaffolding needed to make progress.

A learner may arrive with an uneven background: the system must discover what they know rather than assume either a blank slate or uniform mastery, and must not infer readiness from textbook chapter order.

## The two models

### Problem / corpus model

An exercise is not just a statement, a technique tag, and one difficulty number. It has a structured demand profile:

- **Knowledge requirements:** definitions, concepts, theorems, lemmas, and atomic skills.
- **Prerequisites:** what must be understood before the problem is reasonably approachable.
- **Reasoning demands:** proof technique, argument structure, number of ideas combined, number of meaningful steps, abstraction, and technical manipulation.
- **Effort estimates:** expected time, solution length, and likely points of difficulty.
- **Evidence:** source book, chapter, section, page, exercise identity, reference solution, and provenance.
- **Uncertainty:** confidence per inferred field, not just one confidence score for the entire profile.

These dimensions must remain separate and inspectable. A composite difficulty score can be derived for display or queue ranking, but must never erase the underlying profile.

### Learner model

The learner model tracks evidence of mastery for each knowledge node, not merely whether a problem was marked solved.

Track at least:
- recall of definitions and theorem statements;
- conceptual understanding;
- ability to recognize when a concept or theorem applies;
- technique selection and planning;
- execution and proof construction;
- independence (cold, after a hint, after theory, or after a worked example);
- retention on delayed review;
- transfer to unfamiliar problems;
- recurring error types and self-assessment calibration.

A correct answer after seeing a hint is useful evidence, but it is not equivalent to independent mastery. Exposure, assisted success, cold success, and durable mastery must be represented distinctly.

## Learning loop

1. **Ingest:** import a large corpus from PDFs, scans, books, or structured files. Preserve provenance and stable exercise identity.
2. **Analyse:** extract exercises and solutions, profile each exercise in batches, and attach evidence and uncertainty to inferred metadata.
3. **Connect:** normalize concepts, definitions, theorems, skills, and techniques into a canonical subject knowledge graph. Build prerequisite edges and detect cycles or unresolved references.
4. **Diagnose:** use a small adaptive set of problems to locate the learner's actual starting point. Do not assume that a missing attempt means a missing skill.
5. **Select:** choose a reachable problem that advances one or more skills without silently requiring unmastered prerequisites.
6. **Attempt first:** ask the learner to interpret the problem, choose a method, and make an attempt before showing substantial help.
7. **Scaffold minimally:** provide a graduated hint, a precise definition, a theorem reminder, or a tiny worked example only when it addresses the current obstacle.
8. **Retry and transfer:** return control to the learner, then use a near-transfer problem to check whether the idea can be applied independently.
9. **Retain:** schedule delayed cold retrieval and mixed practice to distinguish short-term success from durable learning.
10. **Adapt:** update skill mastery and the learning path from the complete attempt evidence.

## Problem-first tutoring contract

A normal learning interaction should look like:

**Problem → learner attempt → diagnosis of obstacle → minimal hint or theory → learner retry → proof feedback → transfer problem → delayed review.**

Theory should be:
- short and specific to the current obstacle;
- linked to the exact definition, theorem, or skill it supports;
- introduced only when needed;
- followed by a problem that makes the learner use it.

Avoid long lectures, generic motivational chat, and explanations that reveal the solution before the learner has tried. The tutor should ask questions and help the learner reason, not replace the learner's reasoning.

## Scheduling principles

The scheduler must consider both sides of the model:

- **Problem demand:** what knowledge and reasoning the exercise requires.
- **Learner readiness:** how strongly the learner has demonstrated each requirement.

A problem can be globally difficult but reachable for a prepared learner. A textbook exercise labelled elementary can be inaccessible when its prerequisites are absent. Queue selection must use the dependency graph and learner evidence, not only a scalar difficulty level or section order.

When prerequisite metadata is uncertain, the app should expose that uncertainty and avoid treating an inferred edge as unquestionable truth. It should be possible to select a diagnostic problem or a prerequisite-building exercise rather than deadlock the learner.

## Corpus scale and quality

Large imports should be resumable and support many sections or an entire subject corpus. The ingestion pipeline should:
- batch extraction and profiling;
- preserve source location and original exercise numbering;
- detect duplicate exercises without conflating distinct variants;
- allow retry of failed batches;
- show coverage and quality summaries;
- surface low-confidence fields for review;
- allow corrections to canonical skill names and prerequisite edges;
- preserve both original model output and user-confirmed corrections.

The app must not silently convert uncertain model guesses into authoritative curriculum structure.


## Breadth, drills, and varied exercise practice

The textbook is a **source**, never the learner's path. The app must not organize the learner's work as "finish Book A, Chapter 1, then Book A, Chapter 2." All imported sources feed one normalized exercise pool and one cross-topic knowledge map. Source title, page, chapter, and exercise number remain as provenance and for auditability, but do not determine what is taught next.

The objective is a large and varied supply of practice across the subject's full concept space—not a narrow chain of one topic at a time. A subject corpus should cover multiple topics and their intersections. The same underlying skill can appear in different topics and representations; related problems from different sources should be linked, not siloed by book.

### Practice is a repertoire, not one exercise format

Tag exercises with the kind of cognitive work they require, independently of topic and difficulty. The system should draw from a mix such as:

- **Fluency drills:** short, focused applications of one definition, calculation, transformation, or theorem. These build speed and accuracy, but should use varied inputs and representations.
- **Recall and discrimination:** state a definition, identify which hypotheses apply, decide whether a claim is true, or distinguish two similar concepts.
- **Example construction:** produce an example, non-example, edge case, or counterexample satisfying specified constraints.
- **Technique selection:** choose a plausible method or theorem and explain why it applies, without immediately carrying out the full proof.
- **Proof fragments:** fill a missing step, justify an inference, complete a quantifier argument, or identify the first invalid line.
- **Proof repair and critique:** find a hidden assumption, repair a false argument, or explain why a tempting proof does not work.
- **Full proof construction:** produce a coherent proof independently, with increasing levels of abstraction and multiple ideas.
- **Application and synthesis:** combine concepts from different parts of the subject or transfer a known idea to a less familiar setting.
- **Transfer and variation:** solve a structurally related problem with changed assumptions, objects, representation, or goal.

The same skill should be practiced through more than one of these formats. A learner who can execute a familiar calculation may still be unable to recognize when to use it, explain it, prove the relevant claim, or detect a misuse.

### Deliberate interleaving without random chaos

A session should be a varied workout assembled from the learner's current knowledge frontier. It should mix:
- more than one topic when prerequisites permit;
- different skills and exercise formats;
- short fluency work with deeper reasoning;
- familiar retrieval with new application;
- routine, moderate, and occasional stretch problems.

Interleaving is not arbitrary shuffling. A problem is eligible only when its prerequisites are sufficiently supported, and the session should have a reasoned balance. The system should avoid serving a long run of near-identical problems merely because they share a tag. A focused mini-drill is appropriate when evidence shows a specific gap, but should be short, varied internally, and followed by a change of context or task type.

### Anti-blind-repetition rules

- Do not use raw problem count, streaks, or repeated success on one template as mastery.
- Avoid showing the same problem again immediately after success. Prefer a different problem that exercises the same skill in a different way.
- When revisiting a weak skill, change surface features, representation, or required response; do not simply clone the prior item.
- Space retrieval over time and include cold checks after the learner has moved on.
- Use near-transfer after instruction, then farther transfer in mixed practice.
- Detect exact and near-duplicate exercises across sources so duplicates do not masquerade as breadth.
- Make repetition diagnostic: explain which evidence triggered it and what the new attempt is testing.

### Session composition and selection

The scheduler should optimize a portfolio, not just sort problems by difficulty or due date. Candidate selection should balance prerequisite readiness, expected learning value, forgetting risk, novelty, topic coverage, exercise-format diversity, estimated effort, and recent exposure. Hard constraints include prerequisite safety, the user's time budget, and avoiding repeated attempts of the same item in one session/day. Soft constraints can be tuned to prevent the queue becoming too narrow.

A typical session can contain a few short drills, a couple of proof or reasoning problems, and a transfer or mixed item. The exact composition must adapt to time available and evidence of gaps; these are portfolio targets, not a rigid template. Every chosen item should have an inspectable reason, such as "cold recall of quotient definitions is weak" or "this tests whether the subgroup criterion transfers to a matrix group."

### Corpus and learner organization

Store each exercise with multiple topic, concept, skill, theorem, reasoning-demand, and format links. Do not force each problem into exactly one primary technique. Preserve multiple independent tags and per-field evidence. Build canonical concept/skill entities across sources, merge aliases conservatively, and keep each source occurrence attached to the canonical exercise record. Learner mastery is per knowledge node and per kind of evidence—not per book, chapter, or single technique label.

## Product measures

Progress should be expressed as a growing frontier of independently mastered knowledge, not just problems completed or time spent.

Useful measures include:
- prerequisite coverage;
- cold recall and independent proof success by skill;
- transfer success on unseen problems;
- retention after delay;
- hint dependence;
- recurring conceptual errors;
- calibration between self-assessment and observed performance;
- progression into increasingly demanding problems.

## Non-negotiable principles

1. Start from the learner's actual knowledge, including the possibility of knowing nothing.
2. Problems are primary; theory is minimal and just in time.
3. Keep problem difficulty and learner mastery as separate models.
4. Make prerequisites explicit and dependency-aware.
5. Distinguish assisted performance from independent mastery.
6. Preserve source provenance and uncertainty.
7. Explain why each problem is selected and what it is intended to teach.
8. Keep the core practice loop local-first and usable without a paid model API.
9. Never claim that an LLM-generated proof verdict or profile is ground truth.

## Acceptance scenario

A learner imports a substantial abstract algebra problem bank. They have no assumed prior algebra knowledge. Proof Trainer profiles the corpus, constructs a reviewable prerequisite graph, and diagnoses a reachable starting point. It then guides the learner through problems in a coherent sequence, introducing only the minimum theory required. As the learner improves, it selects more demanding problems and checks transfer and retention. At every step, it can explain which skills a problem requires, why it is appropriate now, what evidence of mastery the learner has shown, and which gaps remain.

This vision supersedes any interpretation of Proof Trainer as primarily a spaced-repetition queue for pre-tagged exercises.


## LLM-assisted corpus production

The scalable authoring workflow is **source material → faithful extraction → provisional mathematical/pedagogical review → human correction → qualified corpus admission**.

LLMs are useful for batch transcription, matching numbered exercises to answer sections, proposing topic/skill/theorem labels, estimating the separate problem-demand axes, and flagging suspicious solutions or OCR ambiguity. Every proposal must retain per-field confidence, rationale, and source references. Unknown values stay unknown. Models must not silently repair source text, invent missing author solutions, turn notes into fabricated exercises, or promote their own output to verified truth.

The model's grading is a structured estimate of what a problem demands, not a grade of the learner and not an authoritative difficulty label. Calibrate these estimates later against reviewed examples and actual learner outcomes. Keep author solution, independent verification, AI-generated assistance, and learner evidence as separate records.

See docs/LLM_CORPUS_REVIEW.md for the batch workflow and docs/corpus-review.schema.json for its intake contract. The intake format is not currently accepted by the app's v1 importer; reviewed records need an explicit, tested adapter before direct import.
