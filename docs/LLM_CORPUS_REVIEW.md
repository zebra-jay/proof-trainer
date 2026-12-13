# LLM-assisted corpus extraction and review

## Purpose

Use LLMs as batch extraction and annotation assistants for source material that the user is entitled to process. The goal is a large, varied, source-faithful exercise corpus whose metadata is useful for adaptive teaching—not a pile of vaguely tagged questions or an LLM-authored textbook.

The output is a **provisional review record** conforming to corpus-review.schema.json (version 2). Legacy version-1 records remain readable by the adapter but default to candidate-only because they lack explicit solution-source and independent-verification fields. It is not currently an app-importable pack. The app's supported import remains problem-import.schema.json, version 1; the v1 importer does not persist the complete multidimensional profile vector.

## What is actually in the repository today

The tracked tools/corpus/ directory contains source-specific extraction scripts and ordering helpers, but not the source books, page images, OCR text dumps, raw extracted records, or final solved corpus. The README says the corpus data itself is not stored in this public repository. The scripts indicate attempted work with Serge Lang OCR text, Prasolov source text, Schaum's PDFs, Contemporary Abstract Algebra text/answers, and Dummit–Foote solution text; this is evidence of tooling targets, not proof that the corresponding records are complete or reviewed.

The current scripts are not yet a reproducible production ingestion pipeline:

- Several scripts read from machine-specific absolute paths under /mnt/user-data/uploads or /home/claude. The OCR helper is tied to a particular PDF name and local tools.
- OCR/transcription logic includes custom character substitutions and regex parsing, so mathematical symbols and exercise boundaries require source-page checks.
- assemble.py assigns formats by statement-prefix/keyword regexes and uses hard-coded chapter-to-topic/prerequisite/technique tables. These are useful bootstrapping guesses, not reviewed pedagogical labels.
- build_ordered.ts declares a PT environment variable but imports from a hard-coded /home/claude/proof-trainer path. Its six ranking proxies include prerequisite graph depth/breadth, statement word count plus quantifier count, solution word count, a format heuristic, and a coarse area rank. It converts their percentiles into a weighted composite, writes low-confidence profiles with empty theorem/skill lists, and can fall back from missing topics to prerequisite labels. This is not a calibrated difficulty grade or a validated prerequisite profile.
- The scripts do not implement a complete source-to-review-to-human-admission audit trail.

Do not infer corpus size, completeness, correctness, or rights from these scripts. Reproducible inputs, source locators, extraction logs, and review records are required before making those claims.

## What to supply

For each batch, provide (1) problem pages with visible numbering; (2) matching author-solution pages, if available; (3) relevant notes or earlier sections defining terms/theorems, marking any exercises explicitly stated in those notes; (4) bibliographic metadata; (5) rights status if known; and (6) this guide and the schema. Prefer 5–20 exercises per batch; use smaller batches for dense notation or poor scans. Keep source pages available for spot-checking.

## Required separation of concerns

### Faithful extraction

- Transcribe the statement and all subparts exactly, preserving quantifiers, hypotheses, notation, diagrams/references, and numbering.
- Transcribe only the solution actually supplied by the source. Match it by exercise identity; do not pair answers by proximity alone.
- If no author solution is supplied, write null. If a match is ambiguous, record the ambiguity and do not guess.
- Keep editorial additions, OCR repairs, and normalized notation in separate notes. Never silently alter the source transcription.
- Cite page/section/exercise locators for both statement and solution.
- Notes may explain a definition or theorem. If notes contain explicitly stated exercises, extract those faithfully as exercises from that notes source; do not convert ordinary expository paragraphs into fabricated exercises.

### Mathematical review

For each supplied author solution, assess whether it appears to prove the exact statement: check hypotheses, quantifiers, domains, edge cases, invoked theorems, intermediate claims, gaps, false assertions, hidden assumptions, and statement/solution mismatch. Use not_assessed, appears_valid, possible_gap, incorrect, or unclear. Identify the exact step/claim at issue. An LLM assessment is a review flag, not verification; a second model's agreement is still model evidence.

### Pedagogical profiling (grade the problem, not the learner)

Every field is independent. Return null when unsupported. Use 0–1 confidence per estimate, with rationale and evidence references.

| Dimension | What to estimate |
|---|---|
| Overall difficulty | 0–100 rough summary only |
| Argument count | Meaningful claims/subarguments, not written lines |
| Reasoning depth | Length/dependency depth of the reasoning chain |
| Concrete prerequisites | Facts/definitions/theorems genuinely needed before attempting |
| Soft prerequisites | Helpful familiarity or intuition; never hard gates |
| Abstraction | 0 concrete to 1 highly abstract |
| Strategic demand | 0 routine method is explicit to 1 major independent insight/choice |
| Technical demand | 0 little manipulation to 1 substantial symbolic/computational work |
| Proof complexity | 0 simple local obligation to 1 many interacting logical obligations |
| Estimated effort | Plausible minutes for a prepared learner; context-dependent |
| Transfer potential | 0 narrow template to 1 rich reusable structure; hypothesis only |
| Argument types | Relevant proof forms, possibly several |
| Exercise format | Cognitive action requested, independent of topic/difficulty |

A theorem named in a solution is not automatically a prerequisite. Distinguish facts needed before starting from facts introduced or proved within the solution. Estimate strategic demand separately from technical demand. Do not infer profile axes from solution length or the source's chapter order.

### Topic and skill mapping

Preserve source vocabulary and propose multiple topic, concept, theorem, skill, and technique labels. Keep techniques orthogonal to subject topics. Do not force one primary technique, invent canonical graph IDs, or turn taxonomy labels/chapter order/co-occurrence into prerequisite edges. Keep candidate labels as free text until reviewed mapping. Candidate duplicates must not be merged automatically.

### Teaching metadata

Optionally draft the central idea, proof goal/subgoal/dependency map, key insight, reusable tool, recognition cue, common traps, and short just-in-time concept note. These are generated pedagogical artifacts, not author text. Do not put them in the author solution. Avoid a long lecture for every exercise.


### Solution-source provenance

The problem statement source and the source of its reference solution are separate records. Every problem must include solutionSource:
- If solution is null, solutionSource must be null.
- If solution is supplied, solutionSource must identify its actual source type, author, work, edition/version, exercise identity, and rights/permission status.
- Use author_published only when the solution is actually published by the work's author or in its official author-published solution source. Instructor-provided or user-supplied solutions remain distinct.
- Record page, section, or sourceLocation when available. Do not infer a solution source from the problem's source or from a nearby answer.

### Independent verification

Every problem must also include an independentVerification object. Its default is status=not_reviewed, verifierKind=none, method=none, and an empty evidenceRefs list.

A status of verified requires a named human verifier (or human_plus_tool), a valid timestamp, a non-none method, and at least one evidence reference. The verification must be independent of the source's own solution and of the LLM review run. A model may not set verifierKind or mark status verified. A human "appears_valid" solutionAssessment is still a mathematical review flag; it is not independent verification unless the separate independentVerification record is completed.

## Review and admission

Extraction, mathematical correctness, rights, and profile quality are separate review axes. Model-reviewed does not imply human-reviewed, verified, or qualified. A model may not set independent verification to verified. A second LLM is not automatically an independent verifier. The qualified core still requires an author-provided solution for the exact exercise, supported rights, and separate independent verification. Missing-solution or rights-unclear items may be retained as candidate-only material, but must not be represented as qualified-core exercises.

## Recommended workflow

1. Extraction pass: transcribe statements/solutions and locators; defer grading if OCR/identity is uncertain.
2. Profiling pass: estimate separate demands, labels, format, and proof-architecture notes.
3. Adversarial review pass: separately challenge transcription, solution correspondence, and proof validity.
4. Human spot-check: compare source pages; inspect all core candidates and all flagged/low-confidence cases.
5. Deduplication/mapping: review duplicates and canonical labels; do not merge variants or create hard edges automatically.
6. Admission: route only records passing provenance/rights/verification rules to the qualified core.
7. Calibration: compare estimates with expert-reviewed examples and learner outcomes; do not optimize for balanced percentile ranks.

## Prompt template

Attach the problem pages, answer pages, contextual notes, and corpus-review.schema.json. Then ask:

> You are preparing a source-faithful corpus review for Proof Trainer, an adaptive mathematical proof tutor. Return JSON only conforming exactly to corpus-review.schema.json, including the reviewRun metadata (model identity/version, review timestamp, and prompt version). Treat problem pages and any explicitly marked exercises in supplied notes as sources of statements; treat answer pages as the only source of author solutions; treat expository notes/earlier chapters as mathematical context. Do not invent exercises from prose. Transcribe every requested exercise and subpart faithfully, preserving notation, quantifiers, assumptions, numbering, and diagrams/references. Include page/section/exercise locators. If an author solution is absent or cannot be matched unambiguously, use null and explain the ambiguity; never invent a solution or silently repair OCR. When a solution is supplied, populate solutionSource with its separate bibliographic and rights metadata. Always include independentVerification as not_reviewed with verifierKind=none, method=none, and no evidence references; leave verification to a human reviewer.
>
> For every exercise, propose a profile across each separate dimension. Estimate the work a prepared learner must do, not merely the number of words/lines in the solution. Give each estimate its own confidence, rationale, and evidence references. Use null when uncertain. Distinguish concrete from soft prerequisites, and prerequisites from concepts introduced or used only during the solution. Preserve source labels; do not invent canonical graph IDs or prerequisite edges.
>
> Assess whether each supplied author solution appears to prove the exact statement. Identify unsupported steps, hidden assumptions, missing cases, or mismatches. This is model review only: never mark independent verification, human review, or qualified-core admission complete. Keep model-generated proof maps, hints, recognition cues, and notes separate from the author solution.
>
> Do not create exercises from unmarked expository notes; do extract exercises explicitly stated in notes. Do not optimize for a target difficulty distribution or force a single topic/technique. Return only schema-valid JSON; include uncertainty rather than guessing.
