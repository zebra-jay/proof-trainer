/**
 * Deterministic coverage reporting over an external topic taxonomy.
 *
 * This module deliberately performs exact normalized label matching only.
 * Cross-vocabulary mappings must be supplied as reviewed aliases by the caller;
 * it never infers prerequisite edges or silently guesses that two concepts match.
 */

export interface CoverageTaxonomyCategory {
  id: string;
  name: string;
  subtopics: string[];
}

export interface CoverageTaxonomy {
  categories: CoverageTaxonomyCategory[];
}

export interface CoverageProblem {
  id: string;
  topics?: string[];
  techniques?: string[];
  profile?: {
    skills?: string[];
    prerequisites?: string[];
  } | null;
}

export interface CoverageAliasTarget {
  categoryId: string;
  subtopic: string;
}

/**
 * Keys may be global labels or field-scoped keys ("topic:<label>",
 * "skill:<label>", "technique:<label>"). Object targets disambiguate repeated
 * subtopic names by category; string targets preserve the legacy all-matches form.
 */
export type CoverageAliases = Record<string, string | CoverageAliasTarget>;

export interface CoveredSubtopic {
  label: string;
  problemCount: number;
  problemIds: string[];
}

export interface CoveredCategory {
  id: string;
  name: string;
  subtopicCount: number;
  coveredSubtopicCount: number;
  problemCount: number;
  subtopics: CoveredSubtopic[];
}

export interface PrerequisiteCoverage {
  label: string;
  problemCount: number;
  problemIds: string[];
}

export interface CoverageReport {
  problemCount: number;
  classifiedProblemCount: number;
  unclassifiedProblemIds: string[];
  coveredSubtopicCount: number;
  totalSubtopicCount: number;
  categories: CoveredCategory[];
  prerequisites: PrerequisiteCoverage[];
  unmappedLabels: Array<{ field: 'topic' | 'skill' | 'technique'; label: string }>;
  invalidAliasTargets: Array<{ field?: 'topic' | 'skill' | 'technique'; alias: string; target: string }>;
}

/** Normalize labels for conservative, punctuation-insensitive exact matching. */
export function normalizeCoverageLabel(label: string): string {
  return label
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

/**
 * Build a coverage matrix from an exercise corpus.
 *
 * `topics` and `profile.skills` map only to subject categories;
 * `techniques` maps only to the taxonomy's dedicated Techniques category.
 * Repeated taxonomy labels intentionally cover every category in which they
 * occur (for example, a topic shared by analysis and differential equations).
 */
export function buildCorpusCoverage(
  taxonomy: CoverageTaxonomy,
  problems: CoverageProblem[],
  aliases: CoverageAliases = {},
): CoverageReport {
  const categoryIds = new Set<string>();
  for (const category of taxonomy.categories) {
    if (!category.id.trim() || categoryIds.has(category.id)) {
      throw new Error(`Taxonomy category IDs must be non-empty and unique: ${category.id}`);
    }
    categoryIds.add(category.id);
  }

  const techniqueCategory = taxonomy.categories.find(
    (category) => normalizeCoverageLabel(category.name) === 'techniques' || category.id === 'techniques',
  );
  const subjectCategories = taxonomy.categories.filter((category) => category !== techniqueCategory);

  const index = new Map<string, Array<{ categoryId: string; subtopic: string }>>();
  for (const category of taxonomy.categories) {
    for (const subtopic of unique(category.subtopics)) {
      const key = normalizeCoverageLabel(subtopic);
      const entries = index.get(key) ?? [];
      entries.push({ categoryId: category.id, subtopic });
      index.set(key, entries);
    }
  }

  const aliasIndex = new Map<string, {
    targetKey: string; target: string; categoryId?: string; field: 'topic' | 'skill' | 'technique' | null;
  }>();
  for (const [rawAlias, targetValue] of Object.entries(aliases)) {
    const prefix = /^(topic|skill|technique):/i.exec(rawAlias);
    const field = prefix ? prefix[1].toLowerCase() as 'topic' | 'skill' | 'technique' : null;
    const alias = prefix ? rawAlias.slice(prefix[0].length) : rawAlias;
    const aliasKey = normalizeCoverageLabel(alias);
    const targetSubtopic = typeof targetValue === 'string' ? targetValue : targetValue.subtopic;
    const targetKey = normalizeCoverageLabel(targetSubtopic);
    const categoryId = typeof targetValue === 'string' ? undefined : targetValue.categoryId;
    const target = typeof targetValue === 'string' ? targetValue : `${targetValue.categoryId} :: ${targetValue.subtopic}`;
    if (!aliasKey || !targetKey) continue;
    const lookupKey = `${field ?? '*'}\\u0000${aliasKey}`;
    const previous = aliasIndex.get(lookupKey);
    if (previous && (previous.targetKey !== targetKey || previous.categoryId !== categoryId)) {
      throw new Error(`Conflicting aliases normalize to "${aliasKey}" for ${field ?? 'all fields'}.`);
    }
    aliasIndex.set(lookupKey, { targetKey, target, categoryId, field });
  }

  const problemIds = new Set<string>();
  const matched = new Map<string, Set<string>>();
  for (const category of taxonomy.categories) {
    for (const subtopic of unique(category.subtopics)) {
      matched.set(`${category.id}\u0000${normalizeCoverageLabel(subtopic)}`, new Set());
    }
  }

  const unmapped = new Map<string, { field: 'topic' | 'skill' | 'technique'; label: string }>();
  const invalidTargets = new Map<string, { field?: 'topic' | 'skill' | 'technique'; alias: string; target: string }>();
  const classified = new Set<string>();
  const prerequisiteProblems = new Map<string, { label: string; ids: Set<string> }>();

  for (const problem of problems) {
    if (!problem.id.trim()) throw new Error('Every coverage problem must have a non-empty id.');
    if (problemIds.has(problem.id)) throw new Error(`Duplicate problem id: ${problem.id}`);
    problemIds.add(problem.id);

    const labelGroups: Array<{ field: 'topic' | 'skill' | 'technique'; labels: string[]; categories: CoverageTaxonomyCategory[] }> = [
      { field: 'topic', labels: problem.topics ?? [], categories: subjectCategories },
      { field: 'skill', labels: problem.profile?.skills ?? [], categories: subjectCategories },
      { field: 'technique', labels: problem.techniques ?? [], categories: techniqueCategory ? [techniqueCategory] : [] },
    ];

    let problemClassified = false;
    for (const group of labelGroups) {
      for (const label of unique(group.labels)) {
        const rawKey = normalizeCoverageLabel(label);
        const aliasTarget = aliasIndex.get(`${group.field}\\u0000${rawKey}`) ?? aliasIndex.get(`*\\u0000${rawKey}`);
        const targetKey = aliasTarget?.targetKey ?? rawKey;
        const targets = index.get(targetKey) ?? [];
        const allowedIds = new Set(group.categories.map((category) => category.id));
        const applicable = targets.filter((target) =>
          allowedIds.has(target.categoryId) && (!aliasTarget?.categoryId || target.categoryId === aliasTarget.categoryId),
        );
        if (aliasTarget && applicable.length === 0) {
          invalidTargets.set(`${group.field}\\u0000${rawKey}`, {
            ...(aliasTarget.field ? { field: aliasTarget.field } : {}),
            alias: label,
            target: aliasTarget.target,
          });
        }
        if (applicable.length === 0) {
          unmapped.set(`${group.field}\u0000${rawKey}`, { field: group.field, label });
          continue;
        }
        problemClassified = true;
        for (const target of applicable) {
          matched.get(`${target.categoryId}\u0000${normalizeCoverageLabel(target.subtopic)}`)?.add(problem.id);
        }
      }
    }

    if (problemClassified) classified.add(problem.id);

    for (const prerequisite of unique(problem.profile?.prerequisites ?? [])) {
      const key = normalizeCoverageLabel(prerequisite);
      const entry = prerequisiteProblems.get(key) ?? { label: prerequisite, ids: new Set<string>() };
      entry.ids.add(problem.id);
      prerequisiteProblems.set(key, entry);
    }
  }

  const categories: CoveredCategory[] = taxonomy.categories.map((category) => {
    const subtopics = unique(category.subtopics).map((label) => {
      const ids = [...(matched.get(`${category.id}\u0000${normalizeCoverageLabel(label)}`) ?? [])].sort();
      return { label, problemCount: ids.length, problemIds: ids };
    });
    const categoryProblemIds = new Set(subtopics.flatMap((subtopic) => subtopic.problemIds));
    return {
      id: category.id,
      name: category.name,
      subtopicCount: subtopics.length,
      coveredSubtopicCount: subtopics.filter((subtopic) => subtopic.problemCount > 0).length,
      problemCount: categoryProblemIds.size,
      subtopics,
    };
  });

  const coveredSubtopicCount = categories.reduce((sum, category) => sum + category.coveredSubtopicCount, 0);
  const totalSubtopicCount = categories.reduce((sum, category) => sum + category.subtopicCount, 0);

  return {
    problemCount: problems.length,
    classifiedProblemCount: classified.size,
    unclassifiedProblemIds: [...problemIds].filter((id) => !classified.has(id)).sort(),
    coveredSubtopicCount,
    totalSubtopicCount,
    categories,
    prerequisites: [...prerequisiteProblems.values()]
      .map((entry) => ({ label: entry.label, problemCount: entry.ids.size, problemIds: [...entry.ids].sort() }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    unmappedLabels: [...unmapped.values()].sort((a, b) => a.field.localeCompare(b.field) || a.label.localeCompare(b.label)),
    invalidAliasTargets: [...invalidTargets.values()].sort((a, b) => a.alias.localeCompare(b.alias)),
  };
}
