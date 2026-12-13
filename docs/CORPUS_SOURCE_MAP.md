# Uploaded Problem-Bank Source Map

**Status:** source and exercise-section map; not a claim that the books have been fully extracted, verified, or imported.  
**Scope:** problem sets, exercise sections, hints/answers, and source locators only. Theory chapters are not being ingested as lesson content.  
**Source files:** remain in the user's Library. This repository contains metadata and locators only; do not commit textbook PDFs, scans, verbatim problem statements, or copyrighted answer keys.

## 1. Current corpus state

Batch 1 contains **99 adapted exercise records** across two mixed-source pools:

| Pool | Records |
|---|---:|
| Abstract algebra and related structures | 70 |
| Linear algebra | 29 |
| **Total** | **99** |

The records are intentionally mixed across sources rather than arranged as one book at a time. A record may consolidate a small cluster of printed exercises into one drill, so 99 records is not the number of individual printed exercises covered.

- 12 Dummit–Foote records have selected solution material matched to Greg Kikola's CC BY-SA 4.0 guide.
- The other 87 records currently have no reference solution attached. This means not attached to the record, not necessarily absent from the source book.
- The two Zhang uploads are duplicates; count one canonical source.
- Kostrikin is only a short preview and contributes no records.
- No uploaded textbook PDF is stored in GitHub.

### Batch 1 locator coverage

| Source | Records | Locators already represented |
|---|---:|---|
| Visual Group Theory | 12 | Ch. 1: E1.5, E1.8, E1.10–1.12, E1.13–1.14; Ch. 2: E2.6, E2.8; Ch. 4: E4.13–4.18, E4.27, E4.28, E4.31; Ch. 5: E5.9, E5.15 |
| Schaum's Abstract Algebra | 12 | Ch. 1: P1.24, P1.29, P1.32–1.34; Ch. 2: P2.19, P2.26, P2.28; Ch. 9: P9.1–9.5, P9.24; Ch. 11: P11.11; Ch. 12: P12.1; Ch. 13: P13.20 |
| Artin — abstract algebra | 12 | Ch. 2: E1.1, E2.1, E5.2, E4.10, E8.10, E9.3, E12.2; Ch. 7: E1.2, E3.4; Ch. 11: E3.1, E3.13; Ch. 16: E1.1 |
| Artin — linear algebra | 12 | Ch. 1: E1.4, E1.5, E1.11–1.13, E2.8–2.9, E3.1–3.2, E4.4, E5.3; Ch. 3: E3.5 |
| Dummit–Foote | 12 | §0.1: E5, E5(b), E7; §0.2: E2, E3, E7; §0.3: E3, E8; §1.1: E1–E2; §1.2: E3; §1.6: E1(a). Solution-guide locators, not textbook page locators, are recorded in Batch 1. |
| Rotman | 14 | Ch. 1: E1.1, E1.2, E1.3, E1.5, E1.6, E1.8, E1.10–1.12, E1.15, E1.17, E1.19, E1.21, E1.23 |
| Dixon | 8 | Ch. 1: P1.1, P1.4–1.6, P1.8, P1.15–1.16, P1.19 |
| Zhang | 17 | Ch. 1: P1.1–1.4, P1.8, P1.10, P1.12–1.13, P1.15–1.16; Ch. 2: P2.3, P2.7, P2.14; Ch. 3: P3.1, P3.17; Ch. 4: P4.8; Ch. 5: P5.5, P5.10 |
| Kostrikin preview | 0 | No complete exercise bank in the uploaded 27-page preview. |

## 2. Source-by-source exercise map

PDF page numbers below are **1-based physical PDF pages**. Printed page numbers are shown separately where available. Offsets are specific to the uploaded file versions; if a PDF is recompressed or split, recheck the offset rather than copying a locator blindly.

### A. Nathan Carter — Visual Group Theory (2009)

<badge>10 chapter-end exercise banks</badge>

| Chapter | Exercise section | Printed page | Physical PDF page |
|---|---|---:|---:|
| 1 — What is a group? | §1.5 | 7 | 22 |
| 2 — What do groups look like? | §2.6 | 21 | 36 |
| 3 — Why study groups? | §3.4 | 37 | 52 |
| 4 — Algebra at last | §4.5 | 52 | 67 |
| 5 — Five families | §5.5 | 87 | 102 |
| 6 — Subgroups | §6.6 | 108 | 123 |
| 7 — Products and quotients | §7.6 | 147 | 162 |
| 8 — The power of homomorphisms | §8.7 | 179 | 194 |
| 9 — Sylow theory | §9.5 | 217 | 232 |
| 10 — Galois theory | §10.8 | 252–259 | 267–274 |

**Answer coverage:** Appendix A, physical PDF pp. 276–299 (printed pp. 261–284), contains selected answers/hints across Chapters 1–10. This is not a complete answer key. The earlier inventory's pp. 276–277 range captured only the beginning of the appendix; it omitted the later chapter selections.

**Batch 1:** only selected exercises from Chapters 1, 2, 4, and 5 have been represented. The rest of the chapter-end sets remain unmapped at individual-exercise level. This is the strongest next source for a mixed batch because the appendix supplies selected checks and the exercises range from concrete construction to proof and group actions.

### B. Ayres/Jaisingh — Schaum's Outline: Abstract Algebra, 2nd ed.

<badge>18 supplementary-problem banks</badge>

Each chapter has a **Solved Problems** section followed by **Supplementary Problems**. The solved problems are worked examples, not a complete solution key for the supplementary set. The supplementary pages contain some inline answer or partial-answer markers; record those per exercise and never infer that an unmarked problem has no solution elsewhere.

| Ch. | Topic | Printed supplementary page | Physical PDF page |
|---:|---|---:|---:|
| 1 | Sets | 15 | 32 |
| 2 | Relations and Operations | 34 | 51 |
| 3 | Natural Numbers | 44 | 61 |
| 4 | Integers | 56 | 73 |
| 5 | Properties of Integers | 68 | 85 |
| 6 | Rational Numbers | 76 | 93 |
| 7 | Real Numbers | 87 | 104 |
| 8 | Complex Numbers | 95 | 112 |
| 9 | Groups | 116 | 133 |
| 10 | Further Topics on Group Theory | 126 | 143 |
| 11 | Rings | 139 | 156 |
| 12 | Integral Domains, Division Rings, Fields | 152 | 169 |
| 13 | Polynomials | 175 | 192 |
| 14 | Vector Spaces | 199 | 216 |
| 15 | Matrices | 238 | 255 |
| 16 | Matrix Polynomials | 265 | 282 |
| 17 | Linear Algebras | 271 | 288 |
| 18 | Boolean Algebras | 287 | 304 |

**Batch 1:** selected records from Chapters 1, 2, 9, 11, 12, and 13. Chapters 3–8, 10, and 14–18 remain largely untouched. The first eight chapters are useful for targeted prerequisite repair, but should be interleaved with group/ring/vector-space problems rather than scheduled as a long preliminary block.

### C. Michael Artin — Algebra, 2nd ed.

The book has chapter-end exercise sets. Some harder exercises are marked with an asterisk. No separate comprehensive answer/solution guide was identified in the uploaded source.

| Ch. | Topic | Printed exercise page | Physical PDF page |
|---:|---|---:|---:|
| 1 | Matrices | 31 | 43 |
| 2 | Groups | 69 | 81 |
| 3 | Vector Spaces | 98 | 110 |
| 4 | Linear Operators | 125 | 137 |
| 5 | Applications of Linear Operators | 150 | 162 |
| 6 | Symmetry | 188 | 200 |
| 7 | More Group Theory | 221 | 233 |
| 8 | Bilinear Forms | 254 | 266 |
| 9 | Linear Groups | 283 | 295 |
| 10 | Group Representations | 314 | 326 |
| 11 | Rings | 354 | 366 |
| 12 | Factoring | 378 | 390 |
| 13 | Quadratic Number Fields | 408 | 420 |
| 14 | Linear Algebra in a Ring | 437 | 449 |
| 15 | Fields | 472 | 484 |
| 16 | Galois Theory | 505 | 517 |
| Appendix | Background Material | 521 | 533 |

**Batch 1:** 12 abstract-algebra and 12 linear-algebra records are represented, concentrated in selected exercises from Chapters 1–3, 7, 11, and 16. Most chapter exercises remain untouched. Asterisks are useful source difficulty signals, but must not be treated as calibrated learner difficulty.

### D. Dummit & Foote — Abstract Algebra, 3rd ed.

Exercises occur at the ends of sections throughout the 19 chapters; the table of contents does not provide a single chapter-level exercise page range. Use the section structure as the unit of extraction and preserve both the textbook section and physical PDF page.

| Ch. | Topic | Printed chapter start |
|---:|---|---:|
| 0 | Preliminaries | 1 |
| 1 | Introduction to Groups | 16 |
| 2 | Subgroups | 46 |
| 3 | Quotient Groups and Homomorphisms | 73 |
| 4 | Group Actions | 112 |
| 5 | Direct and Semidirect Products and Abelian Groups | 152 |
| 6 | Further Topics in Group Theory | 188 |
| 7 | Introduction to Rings | 223 |
| 8 | Euclidean Domains, PIDs, and UFDs | 270 |
| 9 | Polynomial Rings | 295 |
| 10 | Introduction to Module Theory | 337 |
| 11 | Vector Spaces | 408 |
| 12 | Modules over PIDs | 456 |
| 13 | Field Theory | 510 |
| 14 | Galois Theory | 558 |
| 15 | Commutative Rings and Algebraic Geometry | 656 |
| 16 | Artinian Rings, DVRs, and Dedekind Domains | 750 |
| 17 | Introduction to Homological Algebra | 777 |
| 18 | Representation Theory and Character Theory | 840 |
| 19 | Examples and Applications of Character Theory | 880 |

**Selected solution source:** Greg Kikola, Selected Solutions to Dummit and Foote's Abstract Algebra, Third Edition, CC BY-SA 4.0. Its table of contents covers sections in Chapters 0–3 and Appendix A, but the guide explicitly says it is unfinished and may contain errors. Coverage of a section does not mean every exercise in that section has a solution.

**Batch 1:** 12 selected problems were matched to guide solutions. Their existing identifiers cite the guide's PDF pages; they still need the original Dummit–Foote exercise page added as a separate source locator. Do not expand into later D&F chapters as if this guide supplied answers there.

### E. Joseph J. Rotman — An Introduction to the Theory of Groups, 4th ed.

The PDF is image-only. The preface states that almost all exercises occur at the ends of sections. There is no separate answer key or solution guide in the uploaded file.

| Ch. | Topic | Printed chapter start | Physical PDF chapter start |
|---:|---|---:|---:|
| 1 | Groups and Homomorphisms | 1 | 22 |
| 2 | Isomorphism Theorems | 20 | 41 |
| 3 | Symmetric Groups and G-Sets | 43 | 64 |
| 4 | Sylow Theorems | 73 | 94 |
| 5 | Normal Series | 89 | 110 |
| 6 | Finite Direct Products | 125 | 146 |
| 7 | Extensions and Cohomology | 154 | 175 |
| 8 | Some Simple Linear Groups | 217 | 238 |
| 9 | Permutations and the Mathieu Groups | 247 | 268 |
| 10 | Abelian Groups | 307 | 328 |
| 11 | Free Groups and Free Products | 343 | 364 |
| 12 | The Word Problem | 418 | 439 |

The printed-to-PDF offset is +21 for this upload. Because exercises are embedded at section ends, an exercise locator must be checked against the page image, not inferred from a chapter start.

**Batch 1:** 14 selected Chapter 1 exercises. The rest of the book is not yet extracted. This is an advanced candidate bank; without an author solution source, its problems must remain outside the qualified core until independently verified and reviewed.

### F. John D. Dixon — Problems in Group Theory (1967)

The book explicitly supplies problems **and their solutions**. Its contents list 11 problem sections and a corresponding solution section for each.

| Ch. | Topic | Printed problem page | Physical PDF problem page | Printed solution page | Physical PDF solution page |
|---:|---|---:|---:|---:|---:|
| 1 | Subgroups | 3 | 19 | 75 | 91 |
| 2 | Permutation Groups | 11 | 27 | 83 | 99 |
| 3 | Automorphisms and Finitely Generated Abelian Groups | 19 | 35 | 94 | 110 |
| 4 | Normal Series | 25 | 41 | 103 | 119 |
| 5 | Commutators and Derived Series | 30 | 46 | 109 | 125 |
| 6 | Solvable and Nilpotent Groups | 35 | 51 | 115 | 131 |
| 7 | Group Ring and Monomial Representations | 42 | 58 | 125 | 141 |
| 8 | Frattini Subgroup | 48 | 64 | 134 | 150 |
| 9 | Factorization | 53 | 69 | 141 | 157 |
| 10 | Linear Groups | 57 | 73 | 147 | 163 |
| 11 | Representations and Characters | 64 | 80 | 156 | 172 |

The printed-to-PDF offset is +16 for this upload. **Correction to the earlier inventory:** the ranges 3–64 and 75–156 are printed page numbers, not physical PDF page numbers. Use the physical PDF ranges in this table for import locators. The scan requires OCR and visual checks of mathematical notation; the solution pages are available but must still be independently verified.

**Batch 1:** eight selected problems from Chapter 1 only. The remaining ten chapters are a substantial, solution-backed advanced problem bank.

### G. Fuzhen Zhang — Linear Algebra: Challenging Problems for Students, 2nd ed.

Five chapter-end problem sets, followed by hints and answers for every chapter. The two uploaded copies are duplicates and count as one source.

| Ch. | Topic | Printed problem page | Physical PDF problem page | Printed hints/answers page | Physical PDF hints/answers page |
|---:|---|---:|---:|---:|---:|
| 1 | Vector Spaces | 9 | 28 | 121 | 140 |
| 2 | Determinants, Inverses, and Rank | 26 | 45 | 133 | 152 |
| 3 | Similarity, Eigenvalues, Eigenvectors, and Transformations | 51 | 70 | 153 | 172 |
| 4 | Special Matrices | 77 | 96 | 185 | 204 |
| 5 | Inner Product Spaces | 107 | 126 | 224 | 243 |

The printed-to-PDF offset is +19 for this upload. The author describes a problem collection of roughly 400 problems; exact per-chapter counts have not yet been audited. Hints/answers are not necessarily full proofs. Preserve whether a particular item has a hint, a final answer, or a worked solution.

**Batch 1:** 17 selected problems across all five chapters. Many problems remain available, and this is the strongest linear-algebra source for a broad practice bank with self-check material.

### H. Kostrikin — Exercises in Algebra

Only a 27-page preview/front-matter extract is uploaded. It does not contain the complete exercise collection or a usable full answer section. **Do not ingest** until the full source is available.

## 3. Extraction and admission status

| Source | Exercise map | Solution availability | OCR / verification | Current status |
|---|---|---|---|---|
| Visual Group Theory | Chapter-end sections mapped | Selected answers, Appendix A | Text layer; verify diagrams and notation | Partially represented in Batch 1 |
| Schaum | All 18 supplementary-section start pages mapped | Solved examples plus selective inline answers; no complete key found | Text layer; check symbols and answer markers | Partially represented in Batch 1 |
| Artin | All 16 chapter exercise pages mapped | No comprehensive key identified | Text layer | Partially represented in Batch 1 |
| Dummit–Foote | All 19 chapter starts; exercises at section ends | Selected CC BY-SA guide for Ch. 0–3 only | Text layer; source/guide page matching needed | 12 selected records in Batch 1 |
| Rotman | All 12 chapter starts; exercises at section ends | No key identified | OCR and page-image verification required | Ch. 1 only in Batch 1 |
| Dixon | All 11 problem/solution section starts mapped | Dedicated solution sections for all 11 chapters | OCR and page-image verification required | Ch. 1 only in Batch 1 |
| Zhang | All five problem and hint/answer section starts mapped | Hints/answers in all five chapters | Text layer; verify math transcription | 17 selected records in Batch 1 |
| Kostrikin | Incomplete preview | Unknown | Full source absent | Excluded |

**Admission rule:** this source map is not a qualification decision. A problem must still have a correct source locator, a separately recorded author/reference solution (or remain candidate-only), rights/permission status, and independent verification before entering the qualified core. AI-generated help or an unverified solution must not be relabelled as an author solution.

## 4. How to continue without reverting to book-by-book drills

Use a **mixed-source batch** organized by the mathematical action being practised, not by textbook order. For example, one batch can mix:
- axiom checks and finite examples from VGT, Schaum, and Artin;
- subgroup/coset proofs from Artin, Dummit–Foote, Dixon, and Rotman;
- short recall/fluency items from Schaum and Zhang;
- a few longer structural problems from Dixon/Rotman as candidate-only stretch material.

Interleave exercise formats (recall, classification, example/counterexample, construction, method selection, proof fragment, proof diagnosis, full proof, transfer). Avoid adding many near-identical variants from one section. Keep source provenance per record and mark missing author solutions honestly.

**Next extraction priority:** (1) VGT selected-answer exercises not yet in Batch 1; (2) Zhang problems with their chapter-specific hints/answers; (3) Schaum supplementary sets from currently untouched chapters; (4) Dixon's remaining solution-paired sections; (5) selected Artin and Dummit–Foote sections; (6) Rotman as a later candidate bank. Kostrikin stays excluded until the full book is supplied.

This map tracks where the problem banks live. It does not claim that every exercise has been transcribed, profiled, independently checked, or imported.
