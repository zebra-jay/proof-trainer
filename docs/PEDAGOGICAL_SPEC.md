# Proof Trainer — Pedagogical Specification

**Status:** Product/pedagogy specification  
**Scope:** Learning design and pedagogical acceptance criteria; not a claim that every described capability is implemented.  
**Related documents:** [Product vision](product-vision.md), [v1 implementation spec](../SPEC.md), [problem-first product direction](https://github.com/zebra-jay/proof-trainer/issues/10), [varied-practice requirements](https://github.com/zebra-jay/proof-trainer/issues/12), [agent coordination registry](https://github.com/zebra-jay/proof-trainer/issues/15).

---

## 1. Purpose and governing principle

Proof Trainer is an **adaptive, problem-centred mathematical apprenticeship** for a learner with an uneven prior background. It is not a zero-to-hero course and does not assume that the learner is either a beginner everywhere or advanced everywhere.

The system's job is to help the learner become more mathematically mature: to read mathematical statements precisely, understand and use definitions, recognize useful results, construct and inspect arguments, choose tools, decompose unfamiliar problems, and transfer ideas across contexts.

The learner may already know substantial mathematics from school, university courses, programming, or independent study while having important gaps in other areas. The system must discover the actual starting point from evidence rather than impose a global level or restart every topic from the beginning.

The governing principle is:

> **Carefully selected problems drive the curriculum. The tutor diagnoses the obstacle, supplies the smallest useful mathematical tool, explains the architecture of the reasoning, and then asks the learner to use that tool independently in a different setting.**

Theory is not forbidden and rediscovery is not an end in itself. A definition, theorem, lemma, construction, or standard technique is a reusable tool. Introduce it when it helps the learner make progress, explain its hypotheses and purpose, and put it to work. Do not force the learner to rediscover established mathematics atom by atom when learning and applying the result is the better mathematical move.

### 1.1 What mathematical maturity means here

The target is the ability to:
- parse mathematical language, quantifiers, and formal statements;
- work fluently with definitions and understand what they permit one to conclude;
- generate examples, non-examples, and counterexamples;
- recognize which theorem, lemma, construction, or technique may apply;
- check hypotheses rather than invoke results by name;
- choose and justify a proof strategy;
- decompose a problem into useful subgoals;
- introduce intermediate claims and explain why they help;
- combine subarguments into a valid conclusion;
- detect gaps, hidden assumptions, and invalid inferences;
- communicate a complete argument; and
- transfer a known idea to a changed representation, object, or mathematical area.

A proof explanation must teach the *architecture* of the argument, not merely display a sequence of statements. The tutor should explain what the idea is, how the goal is decomposed, why each intermediate claim is useful, which implication carries the argument, and how the pieces combine.

### 1.2 What this is not

The product must not become:
- a global beginner-to-advanced ladder;
- a linear textbook or chapter-completion tracker;
- a rigid problem sheet that gives every learner the same progression;
- random LeetCode-style problem assignment;
- blind repetition of near-identical exercises;
- a lecture or notes generator with occasional quizzes;
- a chatbot that gives away solutions;
- an Olympiad-training product by default;
- an engineering-mathematics drill engine; or
- a single-score ranking of the learner.

A textbook's order is useful provenance, not the curriculum. A topic map is useful for discovery and coverage, not a mandatory sequence. The learner may move between areas when there is a pedagogical reason to do so.

### 1.3 Source-of-truth hierarchy

This document specifies pedagogical intent. Product issue #10 defines the broader product direction; the current implementation spec and code describe existing behavior. If an older implementation rule (for example, a fixed technique ladder or a fixed daily session shape) conflicts with adaptive, evidence-based apprenticeship here, treat the older rule as a legacy implementation choice to revisit—not as a pedagogical invariant. Preserve existing behavior until a deliberate implementation change is designed and tested.

---

## 2. The learner's starting point: uneven, evidence-based, and provisional

There is no universal starting stage and no global learner level. A learner may be comfortable with algebraic manipulation and elementary logic, have seen automata theory, and still struggle to construct a proof from definitions. Another learner may have strong proof technique but limited familiarity with a particular subject's vocabulary.

The tutor should diagnose only what matters for the next useful problem. It should not administer an exhaustive placement exam or make the learner repeat familiar foundations simply because a course usually begins there.

### 2.1 Independent dimensions of learner capability

Maintain separate, revisable evidence for dimensions such as:

- **Computational fluency:** manipulation, calculation, symbolic execution, and routine transformations.
- **Mathematical familiarity:** exposure to relevant objects, notation, definitions, and standard results.
- **Statement parsing:** understanding domains, quantifiers, implication, equivalence, and logical scope.
- **Definition use:** unpacking definitions, applying them in both directions, and constructing witnesses.
- **Theorem recognition:** noticing which known result might be useful and checking its hypotheses.
- **Strategic selection:** choosing among plausible tools, proof methods, or representations.
- **Problem decomposition:** identifying subgoals, useful intermediate claims, and dependencies between arguments.
- **Proof execution:** carrying out valid inferences and handling technical details.
- **Formal communication:** expressing a complete, precise, readable argument.
- **Abstraction:** reasoning about general structures rather than only concrete instances.
- **Transfer:** adapting a tool or proof idea to a different object, representation, or area.
- **Independence:** how much prompting, hinting, or supplied theory was required.
- **Retention:** whether the capability remains available after a delay.
- **Calibration:** whether the learner's confidence tracks the quality of their reasoning.

These are not assumed to be independent in the psychological sense; they are separate diagnostic dimensions so the tutor does not mistake one kind of strength or weakness for another.

### 2.2 Diagnose the bottleneck, not the person

When an attempt fails, distinguish among:
- missing prerequisite knowledge;
- unfamiliar notation or statement structure;
- failure to recognize a relevant definition or theorem;
- uncertainty about which tool to choose;
- inability to decompose the goal;
- a faulty proof plan;
- a local execution or algebraic error;
- a missing justification;
- incomplete or imprecise communication; and
- a transfer failure despite success on a familiar template.

Adjust the next problem or explanation based on the identified bottleneck. Do not lower every dimension because one attempt failed, and do not raise every dimension because one familiar problem was solved.

### 2.3 Flexible topic exploration

Potential areas may include real analysis, algebra, linear algebra, discrete mathematics, graph theory, number theory, combinatorics, topology, and other fields represented by the corpus. This is a flexible interest and coverage map, not a mandatory course plan.

A topic switch should have a reason: it may exploit a useful prerequisite, test transfer, follow the learner's curiosity, fill a coverage gap, or offer a better problem for a current skill. The tutor should be able to say why the new problem belongs in the learner's path.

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

1. **No assumed uniform background.** Probe only the foundations relevant to the next useful problem; accept demonstrated prior knowledge and avoid restarting every branch from the beginning.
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

## 5. Problem-first session design: problem → tool → proof architecture → transfer

Every learning session should be organized around meaningful mathematical work. A session may contain several small drills and one or more substantial problems; it should not be forced into a fixed number of problems or a fixed topic order.

### 5.1 Core interaction loop

1. **Select a purposeful problem.** Choose a carefully curated exercise because it tests a capability, reveals a bottleneck, introduces a useful idea, or creates a meaningful bridge between topics. Explain why it was selected.
2. **Invite an attempt.** Ask the learner to parse the claim, inspect examples, state what must be shown, choose a tool, or propose a proof plan. The required attempt should fit the objective.
3. **Diagnose the bottleneck.** Determine whether the difficulty is knowledge, recognition, strategy, decomposition, execution, or communication. Ask one focused question if the evidence is ambiguous.
4. **Supply the missing tool.** Introduce the relevant definition, theorem, lemma, construction, counterexample, or proof technique. State its hypotheses, what it gives, and why it is useful here. Avoid both a long generic lecture and needless rediscovery.
5. **Explain the proof architecture.** Show how the goal is broken into subgoals; why an intermediate claim is introduced; how two established pieces imply the desired result; and where the central logical move occurs. Then work through the proof at a level appropriate to the learner.
6. **Return the work to the learner.** Ask them to complete, reconstruct, justify, or adapt the relevant part. Distinguish understanding a displayed proof from independently producing one.
7. **Test transfer.** Select a distinct problem that uses the same tool in a changed representation, object, or context. Do not use a cosmetic near-duplicate and call it transfer.
8. **Update the learner model.** Record the demonstrated capability, assistance, errors, confidence, and uncertainty by dimension.
9. **Choose the next move.** Continue, vary the representation, revisit a prerequisite, change topic, or increase strategic demand based on the evidence.

Not every exercise needs all nine steps. A fluency drill may be brief; a substantial proof may need several cycles of attempt, diagnosis, explanation, reconstruction, and transfer.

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

A practical structured profile should preserve at least the following distinct dimensions:

- **Overall difficulty:** a calibrated summary for display only, never a substitute for the profile.
- **Argument count:** the number of meaningful claims or subarguments that must be established.
- **Reasoning depth:** the length and dependency structure of the reasoning chain.
- **Concrete prerequisites:** specific definitions, theorems, or skills that are genuinely required. These may act as eligibility gates when confidence is high.
- **Soft prerequisites:** useful familiarity, intuition, adjacent concepts, or pattern recognition that may help but must not become hard eligibility gates.
- **Technique demands:** construction, induction, contradiction, contrapositive, reduction, case analysis, symmetry, invariant, extremal argument, and other relevant methods.
- **Abstraction:** how far the learner must move from concrete instances to general objects or structures.
- **Strategic demand:** how much independent recognition and choice of approach is required.
- **Technical demand:** calculation, algebraic manipulation, symbolic complexity, and bookkeeping.
- **Proof complexity:** the number and interaction of logical obligations, quantifiers, cases, and justifications.
- **Estimated effort:** likely time and sustained attention, recorded with uncertainty.
- **Transfer potential:** whether and how the problem can support near- or far-transfer assessment.

A problem can be computationally simple but strategically difficult, or technically demanding while requiring a familiar proof plan. Preserve those distinctions. For every inferred field, retain provenance, confidence, and uncertainty; do not present generated metadata as ground truth.


### 6.4 Author-solution admission gate

An exercise is eligible for the qualified core corpus only when an **author-provided solution is available** for that exact exercise or an unambiguously matching exercise in the cited source. This is a corpus admission requirement, not a preference.

For every admitted exercise, retain:
- the exact problem identity and statement provenance;
- author, work/book, edition or version, chapter/section, page, and exercise identifier where available;
- the author-provided solution as a distinct source artifact, with its own page/location and provenance;
- source access and licensing/permission status sufficient for the intended storage and display;
- a structured problem profile with confidence and unresolved questions; and
- an independent verification record, including reviewer/tool, date, outcome, and any disagreement.

Keep three things separate:
1. **Author-provided solution:** what the source itself supplies.
2. **Independent verification:** a separate check that the solution is valid, complete, and corresponds to the exercise.
3. **AI-generated assistance:** hints, alternative explanations, proof decompositions, or candidate solutions produced by the tutor.

An AI-generated solution must never silently stand in for a missing author solution. If the author's solution cannot be located, the exercise may be retained in a separate unqualified candidate queue for research, but it must not be represented as an admitted, fully qualified exercise or used as if it passed this gate.

The presence of an author solution does not prove correctness. Independent verification is a separate quality signal; disagreements and uncertainty must remain visible. Respect copyright, licenses, publisher terms, and source access restrictions. Provenance metadata does not itself grant permission to reproduce problem or solution text in the application. When storage or display rights are unclear, retain permitted metadata and a source reference rather than copying protected content.

---

### 6.5 LLM-assisted extraction and pedagogical review

LLMs may help turn supplied books, solution manuals, and notes into structured corpus candidates. They do not decide what is mathematically true, what the learner has mastered, or what belongs in the qualified corpus. Treat model output as an annotated proposal that must retain evidence and uncertainty.

Keep these stages distinct:

1. **Source extraction:** transcribe the exact exercise statement, subparts, notation, and any source-provided solution. Record source/page/exercise locators and extraction ambiguities. Do not normalize away mathematical distinctions or silently repair OCR.
2. **Mathematical review:** inspect whether the exercise is well-posed and whether the supplied author solution appears to prove the stated claim. Record suspected gaps, hidden assumptions, mismatches, or uncertainty. Model review is a flag for human attention, not independent verification.
3. **Pedagogical profiling:** estimate the demands of the problem as separate fields: meaningful argument count, reasoning depth, concrete prerequisites, soft prerequisites, abstraction, strategic choice, technical work, proof complexity, effort, transfer potential, and exercise format. Each field has its own confidence, rationale, and source/evidence references. Null means unknown.
4. **Curriculum mapping:** propose topic, concept, skill, theorem, and technique labels. Keep source labels and model-suggested labels intact. Resolve them to canonical graph IDs only through a defensible mapping process; a taxonomy category is not a prerequisite edge.
5. **Human review and admission:** verify transcription, source identity, author-solution correspondence, rights, high-impact prerequisite claims, and any disputed proof. Record who reviewed what and when. Only a qualified author-provided solution plus supported rights and the required independent verification can pass the qualified-core gate.

A problem profile should describe the work the learner must do, not merely the length or appearance of the statement/solution. A long solution is not necessarily conceptually hard; a short proof may hinge on one difficult recognition step. Written lines are not meaningful arguments. A theorem appearing in a solution is not automatically a prerequisite. Estimate strategic demand separately from technical demand. Transfer potential is a hypothesis about useful later assessment, not evidence that transfer occurred. A generated proof map or recognition cue is pedagogical commentary, not source text.

The LLM intake format is specified in docs/LLM_CORPUS_REVIEW.md and docs/corpus-review.schema.json. It is intentionally separate from the app's current v1 import pack. Do not claim that the intake JSON can be imported directly until a compatible adapter/importer is implemented and tested.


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

## 14. Definition of a successful adaptive apprenticeship

A meaningful end-to-end demonstration should start with a learner whose prior knowledge is uneven and a substantial, multi-source exercise corpus whose admitted exercises have author-provided solutions and traceable provenance.

The system should then:

1. identify what the learner already knows without assuming uniform beginner or advanced status;
2. maintain a provisional capability profile across distinct dimensions rather than one global level;
3. select a carefully curated problem for a clear pedagogical reason;
4. distinguish missing knowledge from failures of recognition, strategy, decomposition, execution, or communication;
5. introduce a useful definition, theorem, lemma, construction, or technique when it helps;
6. explain the architecture of the proof, including subgoals, intermediate claims, and how the argument's pieces combine;
7. return the reasoning to the learner through reconstruction and application;
8. test transfer with a genuinely different problem;
9. move flexibly across topics without imposing a fixed course sequence;
10. adapt difficulty by dimension, including moving sideways to a different representation when that is more useful than simply increasing difficulty;
11. distinguish author solutions, independent verification, and AI-generated assistance;
12. preserve source provenance, uncertainty, and copyright/permission constraints; and
13. demonstrate improved independent reasoning on unseen problems after a delay.

**The measure of success is not how many chapters, lectures, or exercises the learner has completed. It is whether the learner increasingly recognizes useful mathematical tools, organizes arguments, proves claims, explains why the proof works, and transfers those ideas independently.**

The specification is a target for product design and evaluation, not a claim that every behavior is already implemented.
