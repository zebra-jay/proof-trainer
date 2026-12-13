# Math Problems Vault taxonomy snapshot

**Source:** [Math Problems Vault — Browse by topic](https://www.mathprobvault.com/#topics)  
**Retrieved:** 2026-12-13  
**Source version observed:** v0.1.0 beta  
**Structured snapshot:** [`mathprobvault-taxonomy.json`](mathprobvault-taxonomy.json)

## Why this is being added

Math Problems Vault provides a useful external map of mathematical subject coverage. Its public topic index spans discrete mathematics and computer science, analysis, probability and statistics, algebra, topology and geometry, differential equations, number theory, mathematical physics, numerical analysis, logic and foundations, optimization, and proof/problem-solving techniques.

This is a coverage reference for Proof Trainer. It is not a replacement for the canonical concept graph, a claim that the source's taxonomy is complete, or a prescribed order in which a learner must study mathematics.

## What was captured

The JSON snapshot records:

- all 12 top-level categories displayed on the source page;
- the displayed problem count for each category;
- the adjacent percentage as an **uninterpreted displayed metric**;
- the subtopic labels listed on each category's page;
- source URL, retrieval date, and beta-version note.

The source pages do not explain the percentage's meaning in the retrieved content. Do not interpret it as difficulty, mastery, quality, coverage completeness, or probability of success. Counts are source-site metadata and should not be treated as verified counts of unique, accessible, or importable exercises.

The captured snapshot contains 12 categories and 162 listed subtopic entries. Repeated labels across categories are intentional: for example, approximation theory, convex analysis, coding theory, dynamical systems, and game theory occur in more than one branch. Those repetitions are evidence that topics overlap, not necessarily duplicate concepts.

## How Proof Trainer should use it

### 1. Use it as a discovery and coverage layer

Use these labels to find candidate areas that the current corpus or canonical graph does not yet represent. In particular, the taxonomy makes several potentially underrepresented areas visible:

- **Foundations:** set theory, propositional and predicate logic, model theory, proof theory, formalization, natural deduction, and sequent calculus.
- **Core structures:** abstract, commutative, and homological algebra; category theory; point-set and algebraic topology.
- **Analysis beyond introductory calculus:** functional, complex, harmonic, and operator analysis; approximation theory; special functions.
- **Discrete/computational mathematics:** graph theory, combinatorics, automata, computability, complexity, coding, cryptography, and combinatorial games.
- **Probability and uncertainty:** stochastic processes, information theory, game theory, probabilistic number theory, coupling, and the probabilistic method.
- **Applied and computational mathematics:** PDEs, ODEs, numerical linear algebra, quadrature, iterative methods, numerical eigenvalue algorithms, mathematical physics, and optimization.
- **Proof strategies:** diagonalization, reduction, extremal arguments, double counting, bijections, back-and-forth, transfinite induction, and proof-error diagnosis.

### 2. Do not turn categories into prerequisite edges

A taxonomy says *where a problem is filed*. A prerequisite graph says *what knowledge is needed to solve it*. These are different relations.

For example, a problem may be tagged with graph theory, combinatorics, and the probabilistic method while requiring only a small subset of the concepts associated with those areas. Do not infer that every graph-theory topic is a prerequisite of every combinatorics topic, or that the site's displayed hierarchy is a learning sequence.

Map a source label to one or more canonical concept IDs only when there is a defensible semantic match. Preserve the original source label and mapping provenance. If the match is broad, ambiguous, or many-to-many, retain it as a topic tag or candidate mapping rather than inventing a canonical concept.

### 3. Keep techniques orthogonal to subject domains

The source's **Techniques** branch should not be treated as a peer subject prerequisite chain. A proof technique is a reusable reasoning capability that can apply across multiple domains. Store technique links separately from subject/topic tags, and allow an exercise to carry several of each.

### 4. Preserve uncertainty and provenance

For every future mapping or imported exercise, preserve:

- source taxonomy label and source URL;
- canonical concept/skill ID, if confidently mapped;
- mapping confidence and rationale;
- whether the mapping is human-confirmed or machine-suggested;
- source exercise provenance and any licensing/access constraints.

An absent mapping means “not yet mapped,” not “not relevant.” Avoid silently dropping unfamiliar or highly specialized labels.

### 5. Use it to audit corpus breadth, not to chase counts

A category's source-site problem count is not a target quota. Coverage reports should instead ask:

- Which canonical concepts have at least one usable exercise?
- Which have enough varied exercises to support independent practice and transfer?
- Which have only one narrow template or one source?
- Which important subtopics have no corpus representation?
- Which exercises have uncertain topic or prerequisite profiles?

The scheduler should continue to select problems from learner evidence and reachable prerequisites, not from the largest category or the order of this taxonomy.

## Limitations

- Math Problems Vault describes itself as a beta release; this snapshot can become stale.
- This is a taxonomy snapshot, **not an import of the site's problem statements, answers, or solutions**.
- No permission to scrape, redistribute, or mirror exercise content is implied. Any future content ingestion must respect the source's terms, copyright, and access controls.
- The source's category labels and subtopic groupings are useful metadata, not an authoritative ontology. Proof Trainer should retain its own canonical graph and allow cross-listing.
- Some labels are broad, overlapping, specialized, or duplicated across branches. Normalization should not erase those distinctions without review.

## Refresh procedure

When refreshing this snapshot, revisit the main topic index and each linked topic page, record the retrieval date and source version, compare additions/removals/renames, and review mappings before changing canonical concepts. Keep the source snapshot distinct from human-approved Proof Trainer mappings so an upstream taxonomy change cannot silently rewrite the learner's knowledge model.
