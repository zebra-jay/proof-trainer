# Corpus coverage matrix

`src/core/corpus-coverage.ts` provides a deterministic, read-only coverage report over the Math Problems Vault taxonomy and a supplied set of imported problems.

## What it reports

- Coverage for every taxonomy category and subtopic: number of distinct exercises and their IDs.
- Uncovered subtopics and unclassified exercises.
- Prerequisite labels present in problem profiles, separately from subject coverage.
- Topic, skill, and technique labels that did not map to the taxonomy.
- Invalid reviewed-alias targets.

The taxonomy is a discovery/coverage reference, not a curriculum or canonical prerequisite graph. Repeated subtopics are intentional: an exercise tagged `Dynamical systems` appears under both Analysis and Differential equations. The category-level exercise count is deduplicated.

## Conservative mapping rules

- `topics` and profile `skills` map to subject categories.
- `techniques` map only to the dedicated Techniques category.
- Matching is exact after case, punctuation, underscore, hyphen, and whitespace normalization.
- Cross-vocabulary matches require a caller-supplied, reviewed alias map. No fuzzy matching or inferred prerequisite edges are created.
- Prerequisite labels are reported as observed metadata; they are not treated as taxonomy topics or validated prerequisite relationships.

## Example

```ts
import { buildCorpusCoverage } from './corpus-coverage';
import taxonomy from '../../docs/mathprobvault-taxonomy.json';

const report = buildCorpusCoverage(taxonomy, importedProblems, {
  'measure theoretic foundations': 'Real analysis',
});

console.log(report.categories);
console.log(report.unmappedLabels);
console.log(report.unclassifiedProblemIds);
```

This report describes the coverage of the supplied corpus only. It does not claim that the corpus is complete, that a label mapping is mathematically correct, or that a problem's estimated profile is verified.


## Coverage is not quality or pedagogical adequacy

A nonzero exercise count for a subtopic does not establish that the corpus has enough varied, valid, source-reviewed problems to teach it. Coverage counts do not measure:
- distinct proof structures or exercise formats;
- source diversity or duplicate/template concentration;
- author-solution completeness and correspondence;
- mathematical correctness or independent verification;
- per-field profile confidence and prerequisite validity;
- rights to store/display source text; or
- whether problems support diagnosis, reconstruction, and transfer.

Use the matrix to find absences and candidate imbalance, then inspect the actual exercises and their review records. Do not optimize the corpus to make the matrix look uniformly populated.
