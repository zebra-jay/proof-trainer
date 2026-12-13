# Proof Trainer — Pedagogical Specification

**Status:** Product/pedagogy specification  
**Scope:** Learning design and pedagogical acceptance criteria; not a claim that every described capability is implemented.  
**Related documents:** [Product vision](product-vision.md), [v1 implementation spec](../SPEC.md), [problem-first product direction](https://github.com/zebra-jay/proof-trainer/issues/10), [varied-practice requirements](https://github.com/zebra-jay/proof-trainer/issues/12), [agent coordination registry](https://github.com/zebra-jay/proof-trainer/issues/15).

---

## 1. Purpose and governing principle

Proof Trainer should take a learner from little or no assumed mathematical background to the ability to understand, construct, inspect, and communicate proofs independently.

The governing principle is:

> **The problems are the curriculum. Theory is introduced just in time, in the smallest useful amount, and immediately put back to work in a problem.**

This does not mean withholding all explanation. It means explanations serve a concrete learning need rather than dictating a fixed lecture sequence. The system should not require a learner to read a chapter before discovering what they do and do not understand.

The target is not merely the ability to reproduce familiar proofs. It is the ability to:
- parse mathematical language precisely;
- understand and use definitions;
- recognize what a statement claims and what would establish it;
- construct examples, non-examples, and counterexamples;
- choose useful definitions, theorems, and proof strategies;
- execute a logically valid argument;
- detect gaps and repair invalid reasoning;
- transfer ideas to unfamiliar settings;
- retain and use knowledge after delays; and
- work on unfamiliar problems without depending on hints.

### 1.1 What this is not

The product must not become:
- a linear textbook or chapter-completion tracker;
- a lecture or notes generator with occasional quizzes;
- a chatbot that gives away solutions;
- a flashcard app that equates recall with proof competence;
- a drill engine that repeats one template until a counter increments; or
- a single-score ranking of the learner.

A textbook's order is useful provenance, not a learning path. A problem may contribute to several topics and skills. A learner may be advanced in one area and a beginner in another.

### 1.2 Source-of-truth hierarchy

This document specifies pedagogical intent. The product issue #10 defines the broader product direction; the current implementation spec and code describe existing behavior. If an older implementation rule (for example, a fixed technique ladder or a fixed daily session shape) conflicts with adaptive, evidence-based pedagogy here, treat the older rule as a legacy implementation choice to revisit—not as a pedagogical invariant. Preserve existing behavior until a deliberate implementation change is designed and tested.

---

## 2. The learner's journey: zero to mathematical independence

The following stages describe a broad progression, not a mandatory course, grade, or global level. They are not mutually exclusive. The learner model should track progress independently across knowledge nodes and capabilities; the scheduler should choose a reachable frontier from that evidence.

### Stage 0 — Mathematical literacy and orientation

**Goal:** Make mathematical statements readable and manipulable.

Potential capabilities:
- recognize numbers, variables, expressions, equations, sets, and basic notation;
- distinguish an object from a property or a statement about that object;
- read equality, membership, subset, function, relation, and quantifier notation;
- understand examples of definitions and the role of a definition;
- distinguish a statement, an example, evidence, and a proof;
- parse "for all", "there exists", "if", "only if", "if and only if", and negation;
- translate short statements between ordinary language and symbolic form.

Possible exercise forms:
- match notation to meaning;
- identify the objects being quantified over;
- translate a sentence into symbols and back;
- decide whether an expression is a statement and whether it can be true or false;
- identify the scope of a quantifier;
- negate a simple statement;
- find a value that satisfies or fails a condition.

**Exit evidence:** The learner can reliably parse the notation and logical structure used by the next problems, not merely recognize symbols in isolation.

### Stage 1 — Examples, patterns, and elementary reasoning

**Goal:** Learn to investigate a claim before trying to prove it.

Capabilities:
- test a statement on examples;
- distinguish evidence for a conjecture from proof of a universal claim;
- construct non-examples and counterexamples;
- notice hidden assumptions and boundary cases;
- identify what a claim would require one to show;
- distinguish "seems true" from "follows logically".

Possible exercise forms:
- generate examples satisfying a definition;
- generate a non-example and explain which condition fails;
- disprove a universal statement with one counterexample;
- find the smallest counterexample to a false claim;
- compare two claims that differ by one quantifier or hypothesis;
- inspect a finite case and state what it does and does not establish.

**Exit evidence:** The learner knows when examples are useful, when they are insufficient, and how a counterexample refutes a universal statement.

### Stage 2 — Definitions and proof foundations

**Goal:** Treat definitions as tools and learn the basic architecture of proof.

Capabilities:
- unpack a definition into conditions;
- use a definition in both directions;
- distinguish assumptions from the desired conclusion;
- prove simple implications directly;
- prove a statement by contrapositive or contradiction when appropriate;
- understand existence and uniqueness claims;
- use elementary induction when the domain and induction structure are clear;
- write a sequence of justified steps.

Possible exercise forms:
- expand a definition into explicit conditions;
- identify the exact goal in a proof;
- fill in a missing justification;
- choose between direct proof, contrapositive, and contradiction;
- construct an object satisfying a property;
- prove that an object is unique;
- identify the base case and induction hypothesis;
- repair a proof that assumes its conclusion.

**Exit evidence:** The learner can build short, complete proofs from definitions and explain why each step follows.

### Stage 3 — Proof fluency and strategic choice

**Goal:** Move from following a proof method to selecting and executing one.

Capabilities:
- identify the useful definition or theorem from a problem statement;
- choose a proof strategy and explain why it fits;
- introduce and use intermediate claims or lemmas;
- manage nested quantifiers and multiple conditions;
- recognize when a proof needs a construction, a bound, a contradiction, or a case split;
- diagnose unjustified implications, circular reasoning, and hidden assumptions;
- present a proof with a coherent logical structure.

Possible exercise forms:
- method-selection questions with plausible distractors;
- compare two proof plans and identify the stronger one;
- arrange proof steps into a valid order;
- diagnose a flawed proof and locate its first invalid inference;
- complete a proof fragment;
- prove a statement using a specified definition but without a prescribed technique;
- find a useful lemma for a multi-step problem.

**Exit evidence:** The learner can independently select and carry through familiar proof strategies across varied problem forms.

### Stage 4 — Abstract mathematical structures

**Goal:** Learn to reason about abstract objects and relationships, rather than only concrete calculations.

Possible domains include sets, relations, functions, equivalence relations, orders, algebraic structures, vector spaces, metric/topological structures, and other subjects represented by the corpus.

Capabilities:
- move between examples and abstract definitions;
- understand structures through their axioms and consequences;
- construct and analyze homomorphisms, maps, relations, and quotient objects where relevant;
- reason from hypotheses without relying on a familiar numerical example;
- identify which properties are preserved by a construction;
- connect concepts across topics;
- distinguish a property of a representation from a property of the underlying object.

Possible exercise forms:
- classify examples against an abstract definition;
- construct a structure with specified properties;
- produce counterexamples to tempting false generalizations;
- test whether a map preserves a structure;
- derive consequences from axioms;
- translate a concrete problem into an abstract one and back;
- solve problems whose prerequisites cross topic boundaries.

**Exit evidence:** The learner can reason from definitions in unfamiliar examples and transfer proof patterns across related structures.

### Stage 5 — Multi-idea and advanced proof construction

**Goal:** Coordinate several definitions, theorems, and techniques in a sustained argument.

Capabilities:
- decompose a difficult statement into subgoals;
- decide which results are relevant and verify their hypotheses;
- construct intermediate lemmas;
- combine arguments from different areas;
- manage abstraction and technical detail simultaneously;
- choose an efficient proof without being told the technique;
- identify when a claim is false and revise the target or assumptions.

Possible exercise forms:
- multi-part problems with dependent subgoals;
- synthesis problems requiring multiple concepts;
- proof comparison and optimization;
- theorem applicability checks;
- proof repair where several errors interact;
- problems with more than one valid approach;
- unfamiliar problems with a small number of strategic hints available.

**Exit evidence:** The learner can organize and complete longer arguments, justify theorem use, and adapt known methods to non-routine combinations.

### Stage 6 — Mathematical independence and transfer

**Goal:** Work productively on unfamiliar mathematical problems with minimal scaffolding.

Capabilities:
- interpret a new problem and identify what is being asked;
- explore examples and formulate useful conjectures;
- find or construct lemmas;
- select and revise approaches;
- distinguish a dead end from a productive partial result;
- communicate a rigorous argument;
- assess uncertainty and recognize when more information is needed;
- transfer methods to new topics, representations, and contexts.

Possible exercise forms:
- far-transfer problems;
- open-ended construction or classification tasks;
- problems with unfamiliar notation that can be decoded from supplied definitions;
- tasks requiring the learner to formulate a conjecture and prove or refute it;
- proof critique and alternative-proof tasks;
- cumulative assessments with no hints and no topic labels.

**Exit evidence:** Repeated independent performance on distinct, unfamiliar problems over time—not a single successful solution.

---

## 3. Progress is a graph, not a staircase

The stages above are an explanatory map. They must not become a rigid sequence in which every learner completes every item in order.

### 3.1 Canonical knowledge graph

Represent prerequisite relationships between canonical nodes such as:
- concepts and definitions;
- theorems and lemmas;
- atomic skills;
- proof techniques; and
- subject-specific structures.

A node should have stable identity, aliases, subject context, provenance, and confidence. An edge should express a meaningful prerequisite relation and, where possible, record why that relation was inferred.

The graph must:
- support multiple prerequisites and multiple downstream uses;
- permit a learner to be strong in one branch and weak in another;
- distinguish hard prerequisites from helpful background where the data model supports it;
- surface unresolved or uncertain dependencies instead of silently treating them as facts;
- avoid cycles and explain validation failures;
- allow a problem to link to many nodes; and
- preserve source-level labels even after canonicalization.

The graph describes likely learning dependencies, not an infallible universal order. A prerequisite inferred from one textbook's exposition must not automatically become a hard gate for every possible route.

### 3.2 Learner-specific readiness

Readiness is computed from evidence for the nodes needed by a candidate problem. It is not inferred from:
- chapters completed;
- time spent in the app;
- number of exercises attempted;
- a global learner level; or
- one aggregate difficulty score.

When a problem is blocked, the system should identify the smallest useful set of missing prerequisite roots and select an exercise that addresses one or more of them. It should not send the learner through every ancestor in a graph if some prerequisites are already demonstrated or unnecessary for the selected route.

### 3.3 Multiple dimensions of progress

Keep separate evidence for:
- notation and mathematical-language fluency;
- definition recall;
- conceptual understanding;
- example and counterexample construction;
- theorem/hypothesis recognition;
- method selection;
- proof planning;
- logical execution and justification;
- communication and precision;
- independence / scaffold dependence;
- retention; and
- transfer.

A learner may understand a concept but forget its formal wording; recall a theorem but fail to recognize when it applies; choose the right method but execute it incorrectly. The system must preserve these distinctions.

---

## 4. Diagnostic placement: discover the starting point

The initial diagnostic should be low-friction, adaptive, and informative. Its purpose is not to give the learner a label or to administer a miniature exam. It should find a useful starting frontier and avoid wasting time on skills the learner can already demonstrate.

### 4.1 Diagnostic principles

1. **No assumed background.** Begin with accessible probes that reveal whether basic notation and language are familiar.
2. **Use varied evidence.** A correct multiple-choice response alone is weak evidence. Mix recognition, generation, explanation, and short construction.
3. **Probe adaptively.** If a learner confidently demonstrates a skill, move to a more discriminating probe or a dependent skill. If they struggle, identify the likely missing prerequisite.
4. **Separate unfamiliarity from carelessness.** Allow clarification and a second representation when the response is ambiguous.
5. **Keep the cost proportional.** Stop probing a branch when the next useful action is already clear.
6. **Do not overclaim.** Report "not yet assessed" or "uncertain" rather than "does not know".
7. **Make the next step actionable.** The diagnostic should lead directly to a suitable problem, not a long report that blocks practice.

### 4.2 Suggested probe families

- notation and quantifier interpretation;
- definition unpacking;
- example/non-example classification;
- counterexample construction;
- theorem statement and hypothesis recognition;
- simple proof-step justification;
- method selection;
- short proof construction;
- proof-error diagnosis.

A diagnostic should sample across the target corpus and prerequisite graph, not only from the first chapter or easiest book.

### 4.3 Diagnostic outcomes

For each probed node or capability, store:
- evidence observed;
- response correctness and quality;
- whether the response was cold or assisted;
- confidence expressed by the learner;
- time/effort as a weak contextual signal;
- inferred state and confidence;
- unresolved ambiguity; and
- recommended next probe or learning action.

The output is a provisional learner model and a reachable frontier. It is not a permanent placement level.

---

## 5. Problem-first session design

Every learning session should be organized around meaningful mathematical work. A session may contain several small drills and one or more substantial problems; it should not be forced into a fixed number of problems or a fixed topic order.

### 5.1 Core interaction loop

1. **Select:** Choose a problem whose requirements are reachable and whose expected evidence advances or tests one or more skills.
2. **Explain why:** State briefly what the problem practices and why it is appropriate now. Mention relevant prerequisites or a diagnosed gap when useful.
3. **Attempt:** Present the problem and invite the learner to think, inspect examples, choose a method, or write an initial plan before revealing substantial help.
4. **Observe:** Capture the learner's reasoning, not only the final answer. Ask a focused follow-up when the evidence is insufficient.
5. **Support:** Offer the least revealing hint or micro-explanation that addresses the demonstrated obstacle.
6. **Retry:** Return control to the learner and ask them to continue or reconstruct the relevant step.
7. **Assess:** Evaluate correctness, justification, method choice, independence, and confidence separately.
8. **Transfer:** When useful, follow with a distinct problem that tests the same idea in a changed representation or context.
9. **Update:** Update the learner model with evidence and uncertainty.
10. **Adapt:** Recompute the learning frontier and next selection.

Not every exercise needs all ten steps. A fluency drill may be brief; a substantial proof may need several cycles of attempt and feedback.

### 5.2 Attempt-first, not answer-first

The system should normally ask for an attempt before providing a full solution. The attempt can be:
- a prediction;
- an example;
- a statement of what must be shown;
- a method choice;
- a one-line plan;
- a partial derivation; or
- a complete proof.

The minimum required attempt depends on the exercise. Do not demand a formal proof when the learning objective is notation recognition. Do not accept a guess as evidence of proof construction.

If the learner explicitly asks for a worked example, provide one as a teaching mode, but label it as assisted exposure and follow it with an opportunity to reconstruct or apply the idea.

### 5.3 Why this problem?

Each selected exercise should have a concise, inspectable rationale, for example:
- "This checks whether you can negate a statement with nested quantifiers."
- "You used the subgroup definition correctly in the last problem; this one tests whether you can recognize when the subgroup test applies."
- "This is a delayed cold check of the theorem you used last week."
- "This problem combines two skills you have demonstrated separately."

The rationale should identify the evidence objective, not reveal the solution.

---

## 6. Exercise portfolio: many kinds of mathematical work

The system must use a broad, cross-topic pool. The following formats are complementary; no single format is an adequate curriculum.

| Format | What it trains | Example task |
|---|---|---|
| Fluency drill | Fast, accurate manipulation of a basic idea | Translate several quantified statements |
| Recall | Retrieval of definitions, notation, or theorem statements | State the definition of an equivalence relation |
| Discrimination | Distinguishing related concepts or applicability conditions | Decide which hypotheses allow a theorem to be used |
| Example / non-example | Understanding the boundary of a definition | Construct a relation that is symmetric but not transitive |
| Counterexample | Refuting universal claims | Find a structure violating a proposed implication |
| Method selection | Recognizing a useful proof strategy | Choose direct proof or contrapositive and justify the choice |
| Proof fragment | Local logical execution | Fill in a missing inference and justify it |
| Proof ordering | Argument structure | Arrange a scrambled proof into a valid sequence |
| Proof diagnosis | Logical inspection | Locate the first invalid step in a flawed proof |
| Proof repair | Corrective reasoning | Repair a false inference while preserving the goal |
| Full proof | Independent construction | Prove a statement from its definition |
| Application | Using an idea in a new concrete setting | Apply a theorem to a new structure |
| Synthesis | Coordinating multiple concepts | Prove a result using two interacting definitions |
| Near transfer | Reusing an idea with a small change | Apply the same proof pattern to a different object |
| Far transfer | Recognizing structure in an unfamiliar setting | Identify and use an analogous argument in another topic |

### 6.1 Breadth and interleaving

A session should interleave eligible exercises across topics, concepts, and formats when doing so supports learning. Focused mini-drills are appropriate when a specific gap is diagnosed, but they should not silently become the entire curriculum.

Selection should balance:
- prerequisite readiness;
- diagnosed weak skills;
- overdue retrieval and forgetting risk;
- topic and format coverage;
- novelty and distance from recently seen templates;
- exercise quality and reference-solution confidence;
- cognitive load and session budget; and
- opportunities for transfer or synthesis.

### 6.2 Anti-repetition policy

Repetition is justified when it serves a stated learning purpose:
- retrieval after a delay;
- remediation of a diagnosed gap;
- proof reconstruction after scaffolding;
- checking whether a skill generalizes;
- confirming retention after prior success.

Prefer a different exercise, representation, object, or context when testing the same skill. Avoid serving near-duplicates back-to-back. A repeated item should have a reason visible to the learner and recorded by the scheduler.

Do not infer mastery from solving many mechanically similar instances. Do not infer failure from one unusual or ambiguous exercise.

### 6.3 Corpus and exercise quality

Every exercise profile should retain, as separate inspectable dimensions:
- required concepts, definitions, theorems, and atomic skills;
- prerequisite dependencies and confidence;
- exercise format;
- proof techniques and argument forms;
- abstraction level;
- conceptual difficulty;
- technical/computational complexity;
- number and interaction of reasoning steps;
- estimated effort and solution length;
- novelty/template identity;
- source provenance; and
- reference-solution provenance and trust.

The system should not compress these into one opaque difficulty number. A derived score may help sort a queue, but the component dimensions must remain available for explanation and correction.

---

## 7. Scaffolding, hints, and proof fading

The purpose of assistance is to restore productive work to the learner—not to maximize the amount of text the tutor produces.

### 7.1 Least-revealing useful help

Use a progressive support ladder. The exact number of levels can vary by exercise, but the semantic progression should be:

1. **Orientation:** Clarify the task, notation, or relevant object without suggesting the solution.
2. **Concept cue:** Point to a definition, property, or theorem family that may matter.
3. **Strategic prompt:** Ask a question that helps choose a route or identify a subgoal.
4. **Local step:** Suggest the next small step without completing the whole argument.
5. **Structure / outline:** Expose the proof plan or key intermediate claims.
6. **Worked solution:** Show a complete explanation when necessary or explicitly requested.

The tutor should not jump to a more revealing level merely because it can. The learner may request escalation; log the support level and what was revealed.

### 7.2 Just-in-time micro-theory

When a gap blocks progress:
- identify the specific missing concept or distinction;
- explain only what is needed for the current obstacle;
- use a tiny example or non-example if it makes the idea concrete;
- connect the explanation to the current problem;
- ask the learner to apply or restate the idea; and
- return to the original problem or a close variant.

Avoid long, generic lectures. If the learner needs a larger prerequisite repaired, create a short sequence of problems that teaches it through use.

### 7.3 Proof fading

A useful progression for a new technique or concept is:

1. inspect a worked example and explain why its steps are valid;
2. complete a proof with selected steps omitted;
3. justify individual inferences;
4. choose a method and construct a proof with prompts available;
5. construct a proof independently;
6. solve a distinct transfer problem without the same scaffold.

This is a flexible repertoire, not a mandatory six-attempt ritual. The system should move forward or backward based on evidence. A worked example is exposure, not mastery.

### 7.4 Tutor behavior

The tutor should:
- ask focused Socratic questions;
- distinguish a conceptual gap from a local execution error;
- avoid pretending an ambiguous response is definitely wrong;
- not reveal the complete proof prematurely;
- cite the exact line or inference when diagnosing a proof;
- acknowledge valid alternative proofs;
- state uncertainty when reference material is incomplete or unreliable; and
- return control to the learner after every useful explanation.

When no trustworthy reference solution exists, the tutor must not present a fragile model judgment as ground truth. It should state uncertainty, invite comparison, or hold the exercise out of high-stakes mastery updates.

---

## 8. Assessment and the learner model

A learner model is an evidence record, not a personality label or a single score.

### 8.1 Separate dimensions of evidence

For a relevant knowledge node, track evidence for:
- **Exposure:** Has the learner encountered the idea?
- **Recall:** Can they retrieve its definition or statement without cues?
- **Understanding:** Can they explain what it means and distinguish it from nearby ideas?
- **Recognition:** Can they identify when it applies and check its hypotheses?
- **Selection:** Can they choose it among plausible alternatives?
- **Execution:** Can they use it correctly in a proof?
- **Independence:** How much hinting or theory was needed?
- **Retention:** Can they retrieve and use it after a delay?
- **Transfer:** Can they use it in a changed or unfamiliar context?
- **Calibration:** Does their confidence match observed performance?

These dimensions need not all be numeric. Preserve attempt-level evidence so future models and policies can reinterpret it.

### 8.2 Outcome categories

At minimum, distinguish:
- **Cold independent success:** Correct and adequately justified without substantive help.
- **Assisted success:** Correct after a cue, hint, explanation, or worked step.
- **Partial progress:** Some relevant reasoning, but the proof or answer is incomplete.
- **Incorrect / blocked:** The attempt does not establish the goal or relies on invalid reasoning.
- **Not assessable:** The problem, reference, prompt, or response is too ambiguous to support a reliable judgment.

A correct final answer with invalid reasoning is not proof success. A correct proof after a major hint is valuable learning evidence, but not independent mastery. A small notation slip should be distinguished from a conceptual error.

### 8.3 Error taxonomy

Use a structured but extensible taxonomy, such as:
- notation or language misunderstanding;
- definition forgotten or misapplied;
- quantifier or logical-scope error;
- theorem/hypothesis mismatch;
- wrong method or strategy;
- unjustified inference;
- circular reasoning;
- missing case or boundary condition;
- construction does not satisfy requirements;
- computational/algebraic slip;
- incomplete argument;
- communication/precision issue; and
- uncertain / reference disagreement.

Record the actual evidence and allow multiple error tags where needed. Do not force a single label when errors interact.

### 8.4 Confidence and provenance

Every inferred mastery update should be traceable to:
- the exercise and its profile;
- the learner's actual response;
- assistance provided;
- evaluation method and reference trust;
- the inferred skill/node;
- confidence and uncertainty; and
- any learner dispute or correction.

A model-generated classification or grade is an estimate. It must not overwrite the underlying evidence or silently become ground truth.

### 8.5 Durable mastery

Mastery should require converging evidence, not a streak or one successful attempt. Strong evidence includes:
- cold performance;
- different exercises and representations;
- more than one exercise template;
- justified reasoning, not just the final answer;
- low scaffold dependence;
- delayed retrieval; and
- transfer to a changed context.

The exact thresholds should be calibrated empirically and may differ by skill. Until validated, display qualitative evidence and uncertainty rather than a falsely precise mastery percentage.

---

## 9. Retention, transfer, and cumulative learning

Learning is not established at the moment an answer is accepted.

### 9.1 Delayed cold retrieval

After an appropriate delay, select a problem that tests the relevant skill without showing the previous solution or hint history. Use a different item when possible. The delay should reflect the scheduling policy and evidence of forgetting risk.

### 9.2 Near and far transfer

- **Near transfer:** Same underlying idea with changed values, objects, wording, representation, or surface context.
- **Far transfer:** A structurally related idea in a less familiar topic or setting, where the learner must recognize the connection.

Do not label a problem as transfer merely because its statement looks different. Its relationship to the target skill should be profiled and inspectable.

### 9.3 Mixed cumulative practice

Mix older and newer skills after initial introduction. The learner should sometimes need to identify which concept or technique applies without being told the topic label.

### 9.4 Interpreting failure

A failed delayed test may indicate forgetting, weak initial understanding, an unusually difficult transfer, or a bad problem profile. Update the relevant evidence cautiously and select a discriminating follow-up rather than automatically resetting mastery.

---

## 10. Selecting the next problem

The scheduler remains deterministic and inspectable. The tutor may help explain or evaluate work, but must not secretly choose the learning path.

A candidate problem should be considered using at least:

1. prerequisite reachability and uncertainty;
2. the learner's evidence on each required skill;
3. the purpose of the exercise (new learning, remediation, retrieval, transfer, synthesis);
4. topic and format coverage;
5. novelty and recent near-duplicate exposure;
6. problem-profile confidence and reference trust;
7. estimated effort and current session context; and
8. whether the problem is likely to produce useful evidence.

### 10.1 Scheduling principles

- Select problems from the unified cross-source pool, not the current book chapter.
- Prefer a reachable problem that advances a meaningful frontier.
- Mix topics and formats when appropriate.
- Use focused drills for diagnosed gaps, then return to broader practice.
- Avoid repeatedly selecting a single easy format because it is easy to grade.
- Do not expose a learner to a problem whose essential prerequisites are missing unless the problem is deliberately being used to teach or diagnose those prerequisites.
- Treat uncertain prerequisite metadata safely; avoid both false hard blocks and unjustified readiness.
- Keep the reason for selection available to the learner.
- Do not let an opaque aggregate score override clear pedagogical constraints.

### 10.2 Session composition

There is no universally correct fixed number of problems or fixed ratio of drills to proofs. Session composition should respond to:
- available time and learner preference;
- overdue retrieval;
- active weak skills;
- the need for substantial proof work;
- cognitive load and recent effort;
- corpus breadth; and
- the value of a transfer or synthesis task.

A session should normally contain variety, but a focused block is justified when a learner has a specific foundational gap. The scheduler should avoid making every session feel like a random quiz; interleaving must still produce a coherent learning purpose.

---

## 11. Example: how the system should teach a proof idea

Consider the statement: "The sum of two even integers is even."

A problem-first progression could look like this:

1. **Probe language:** Ask what an integer is in the current learning context and what "even" means. If the definition is unknown, do not assume it.
2. **Unpack definition:** Introduce "even" as an integer of the form (2k) for some integer (k). Ask the learner to identify examples and a non-example.
3. **Explore:** Ask for several sums of even integers. Ask what pattern they notice, while making clear that examples do not prove the universal statement.
4. **Identify the goal:** Ask what must be shown about an arbitrary pair of even integers.
5. **Plan:** Prompt the learner to represent each input using the definition.
6. **Construct:** Let the learner write the algebraic expression and identify why the resulting coefficient is still an integer.
7. **Justify:** Check each inference, including the domain of the variables.
8. **Fade:** Give a related statement with one proof step omitted, then ask for an independent proof of a different statement about odd/even integers.
9. **Transfer:** Later, ask the learner to reason about a related divisibility claim with changed wording and no reminder of the original proof.

The tutor should not begin by displaying the finished proof. If the learner already knows the definition and can prove the statement independently, the system should skip the elementary scaffolding and select a more discriminating problem.

This example illustrates the teaching pattern; it is not a requirement to teach every learner parity in this exact order.

---

## 12. Evaluation: how to know the pedagogy works

Pedagogical quality must be tested with representative corpora and learner traces, not inferred from feature presence.

### 12.1 Diagnostic quality

- Does the diagnostic identify a useful starting frontier with a reasonable number of probes?
- Does it avoid marking unassessed skills as mastered or failed?
- Can it distinguish recall, understanding, selection, and execution?
- Does it adapt when the learner's responses contradict an initial estimate?

### 12.2 Problem selection quality

- Are selected problems reachable or intentionally diagnostic?
- Does the selection rationale match the skills actually tested?
- Does the pool produce meaningful breadth across topics and formats?
- Are repeated exercises justified by retrieval, a diagnosed gap, or transfer?
- Are near-duplicates avoided when they add little new evidence?
- Are low-confidence profiles and references handled safely?

### 12.3 Tutoring quality

- Does the learner attempt before receiving substantial help?
- Are hints progressive and no more revealing than necessary?
- Is theory tied to an observed obstacle?
- Does the system return to problem-solving after explanation?
- Does proof feedback identify specific invalid or unjustified steps?
- Are alternative valid proofs accepted?
- Are uncertain judgments surfaced rather than asserted?

### 12.4 Mastery validity

- Does the system distinguish assisted from independent success?
- Does success on one template fail to produce unjustified mastery?
- Do delayed cold tests and transfer results affect the learner model?
- Can the system identify overconfidence and recurring error patterns?
- Does the learner model preserve the evidence behind its conclusions?

### 12.5 Learning outcomes

Where practical, evaluate:
- improvement on unseen problems targeting practiced skills;
- retention after meaningful delays;
- transfer across representations and topics;
- reduction in hint dependence;
- proof validity and completeness;
- learner ability to explain method choice; and
- calibration between self-assessment and independent evaluation.

Do not optimize only for completion rate, streaks, session length, or immediate correctness. These can improve while genuine proof competence does not.

### 12.6 Required test scenarios

At minimum, maintain test fixtures for learners who:
1. are unfamiliar with notation and quantifiers;
2. know definitions but cannot construct proofs;
3. can prove simple statements but choose methods poorly;
4. are strong in one topic and weak in another;
5. succeed only after substantial hints;
6. solve one template repeatedly but fail on transfer;
7. have forgotten a previously mastered theorem;
8. give a correct conclusion with invalid reasoning;
9. produce a valid alternative proof not present in the reference; and
10. encounter an ambiguous exercise or low-confidence reference solution.

For each fixture, assert not only the next selected item but also the explanation, evidence update, uncertainty handling, and whether the next action is pedagogically sensible.

---

## 13. Product and implementation boundaries

This specification describes desired behavior, not a claim that it exists today.

- **Deterministic core:** prerequisite resolution, candidate eligibility, selection, scheduling, evidence storage, and state transitions should be testable without a network or LLM.
- **LLM-assisted layer:** extraction, conversational hints, proof feedback, and generated micro-theory may use a model where configured. Model output must be bounded by available evidence and clearly marked as uncertain where appropriate.
- **Offline behavior:** the core practice loop must remain useful offline. Do not imply that online proof judgment or generated explanations are available without the required service.
- **User agency:** allow the learner to inspect and dispute feedback, understand why an item was selected, and correct erroneous profiles.
- **Privacy and durability:** retain the learner model as explicit application data rather than relying on hidden model memory.
- **Incremental implementation:** build and validate a small complete loop before expanding breadth. Do not implement every pedagogical idea as a separate disconnected feature.

### 13.1 Suggested implementation sequence

This sequence is a dependency-aware guide, not a promise about release dates:

1. Canonical knowledge graph and safe prerequisite resolution.
2. Learner evidence at canonical skill/node level.
3. A small adaptive diagnostic that produces a usable starting frontier.
4. Problem selection with explicit purpose and rationale.
5. Progressive hinting and proof fading in a complete problem session.
6. Evidence-based assessment with reference confidence and dispute handling.
7. Delayed cold retrieval, mixed practice, and transfer.
8. Corpus coverage, profile review, and pedagogical evaluation fixtures.
9. Calibration from observed outcomes and real learner traces.

Coordinate these workstreams through [issue #15](https://github.com/zebra-jay/proof-trainer/issues/15). In particular, do not duplicate the open prerequisite-graph work in PR #14.

---

## 14. Definition of a successful zero-to-hero experience

A meaningful end-to-end demonstration should start with a learner who has little or no assumed background and a substantial, multi-source exercise corpus.

The system should then:

1. probe notation and reasoning without assuming textbook knowledge;
2. identify a provisional, evidence-backed starting frontier;
3. select problems from across the corpus rather than following book order;
4. introduce definitions and theory only when needed;
5. provide varied practice, including examples, counterexamples, drills, proof fragments, diagnosis, full proofs, and transfer;
6. explain why each problem is selected;
7. adapt hints to the learner's actual obstacle and fade them as independence improves;
8. distinguish exposure, assisted success, independent success, and durable mastery;
9. revisit skills through justified delayed retrieval and changed problems rather than blind repetition;
10. track progress independently across concepts and proof capabilities;
11. recognize uncertainty, ambiguous references, and valid alternative arguments; and
12. demonstrate improved independent performance on unseen problems after a delay.

**The final measure is not how much content the learner has consumed. It is what they can now reason out, prove, explain, and transfer without being led through the solution.**
