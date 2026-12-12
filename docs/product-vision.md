# Product vision: problem-first adaptive learning

## North star

Proof Trainer takes a large collection of exercises for a subject and turns it into an adaptive path from the learner's actual starting point to independent competence.

**The problems are the curriculum.** The app should not teach by delivering chapters of theory. It should teach by presenting a well-chosen problem, observing what the learner can do, and supplying the smallest useful piece of theory or scaffolding needed to make progress.

A learner should be able to begin with no assumed knowledge of a subject. The system must discover what they know rather than infer it from the textbook's chapter order.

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
