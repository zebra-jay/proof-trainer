# Proof Trainer — Problem Exposition Guide

## Purpose

A source solution and a teaching explanation are different artifacts.

The author's solution is the mathematical source text. It must remain unchanged and retain its provenance. Tutor commentary is explanatory assistance derived from the problem and that source; it must never be presented as if the author wrote it.

Proof Trainer should not require a prewritten mini-lecture for every exercise. Exposition is generated on demand when the learner needs or requests a worked example. The amount of explanation is calibrated to the argument: a short proof with one subtle observation may need substantial commentary on that observation, while a long proof with routine steps may need only a compact map and a few explanations of load-bearing moves.

## The exposition contract

For a worked example, the tutor should:

1. State the exact goal and identify the central idea in plain language.
2. Give a short proof map showing the dependency between the main claims.
3. Explain each load-bearing move by answering:
   - What obligation does this move discharge?
   - Which hypothesis, definition, or established result does it use?
   - Why is this move useful for this particular goal?
   - Where is the result of this move used later?
4. Separate the key insight from routine verification.
5. Unpack compressed but valid reasoning when the missing inference follows from the stated facts.
6. Explicitly flag a genuine gap or ambiguity in the source. Never invent a theorem, hypothesis, lemma, or silent repair to make the proof look complete.
7. Extract a reusable tool or idea and a cue for recognizing when it may be useful again.
8. Pause for learner prediction, questions, or reconstruction instead of dumping the whole explanation at once.
9. Require independent reconstruction after the worked example. A distinct transfer exercise must come from the curated corpus; a generated illustration must not be represented as a vetted corpus problem.

## Keep three artifacts separate

- **Author solution:** source text, with provenance and any independent-verification status.
- **Pedagogical exposition:** AI- or human-generated explanation, clearly labelled by origin and kept separate from the author solution.
- **Learner-specific tutoring:** hints, responses to the learner's actual partial proof, bottleneck diagnosis, and local repair guidance.

A tutor explanation may clarify an author's compressed step, but it does not change the source text or upgrade its verification status. If a generated explanation introduces a claim that cannot be justified from the problem and trusted mathematical facts, the tutor should mark the uncertainty rather than assert it.

## When to provide more or less exposition

Provide more explanation when the problem's difficulty lies in recognition, strategic choice, decomposition, or a subtle construction. Provide less when the proof is routine and the learner's demonstrated bottleneck is elsewhere. Do not equate word count with teaching quality.

A useful exposition makes the argument's structure visible. It does not turn every exercise into a chapter, force rediscovery of standard results, or hide the central idea behind a sequence of Socratic questions.

## Current implementation boundary

The worked-example tutor prompt now requests this style of exposition, and the worked-example screen exposes an explicit **Explain the proof** action. The source solution remains separately displayed. Tutor commentary is delivered through the existing chat and attempt history.

This is an on-demand first step, not yet a precomputed, persisted, human-reviewed exposition catalogue. Such a catalogue should only be added if real usage shows that repeated generation is too slow or inconsistent; generated explanations would still need provenance and review status.


## Exposition created during corpus review

When an LLM processes a source, it may also draft a proof map, central-idea explanation, subgoal structure, or recognition cue. Store these as generated pedagogical commentary with model and source references, never inside the author's solution field. A generated exposition may clarify a compressed step, but it cannot upgrade the source solution's verification status. If the source has a genuine gap, the exposition must report it rather than silently repair it.

The corpus should not require a bespoke lecture for every problem. Capture concise reusable teaching metadata where genuinely helpful; generate learner-specific explanation on demand from the source solution and the learner's actual attempt. A generated proof map is not a substitute for interactive tutoring or independent reconstruction.
