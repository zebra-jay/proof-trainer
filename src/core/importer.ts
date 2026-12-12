import { techniquesForSubject } from '../shared/subjects';
import type { ProblemProfile } from '../shared/types';
import type { Technique } from '../shared/techniques';

export const MAX_PAGES_PER_IMPORT = 25;
export const MAX_PROBLEMS_PER_IMPORT = 40;

export interface Candidate {
  number: string;
  statement: string;
  solution: string | null;
  techniques: string[];
  difficulty: number;
  hasFigure: boolean;
  /** True when the solution came from the answers pages and not from the problem pages. */
  solutionFromAnswers: boolean;
  profile?: ProblemProfile | null;
}

export interface PageRange {
  from: number;
  to: number;
}

export function validateRange(r: PageRange, pageCount: number, what: string): string | null {
  if (!Number.isInteger(r.from) || !Number.isInteger(r.to)) return `${what}: page numbers must be whole numbers.`;
  if (r.from < 1 || r.to < r.from) return `${what}: the page range is not valid.`;
  if (r.to > pageCount) return `${what}: the PDF has only ${pageCount} pages.`;
  if (r.to - r.from + 1 > MAX_PAGES_PER_IMPORT) {
    return `${what}: at most ${MAX_PAGES_PER_IMPORT} pages per import. Take one section at a time.`;
  }
  return null;
}

const TECH_IDS = techniquesForSubject('abstract_algebra').map((t) => t.id);

export const EXTRACT_SYSTEM = `You transcribe exercises from textbook pages for a student's practice app.

Extract only the exercises or problems the student is meant to solve. Skip theorems, definitions, examples, worked solutions and prose.

For each exercise return:
- "number": the number exactly as printed (for example "2.3.4", "7", "Ex. 12"). Do not invent numbers.
- "statement": the full statement, transcribed faithfully. Write all mathematics as LaTeX, with $...$ for inline and $$...$$ for display. Keep sub-parts (a), (b), ... together in one statement.
- "techniques": one or two ids from this list, most relevant first: ${TECH_IDS.join(', ')}. Pick the closest fit even if imperfect.
- "difficulty": an integer 1 to 5 for how hard it is for a student who has just read this section. 1 is routine, 5 is a hard multi-step proof. Starred or "hard" exercises are 4 or 5.
- "has_figure": true if the statement depends on a figure or diagram you cannot transcribe.
- "solution": a worked solution only if one is printed on these same pages, otherwise null.

Respond with JSON only, no prose and no code fences, in exactly this shape:
{"problems":[{"number":"1","statement":"...","techniques":["subgroup_test"],"difficulty":2,"has_figure":false,"solution":null}]}`;

export function extractSystemForSubject(subjectId: string, subjectTechniques?: Technique[]): string {
  const ids = (subjectTechniques ?? techniquesForSubject(subjectId)).map((t) => t.id);
  if (ids.length === 0) throw new Error('Choose a supported subject before importing.');
  return EXTRACT_SYSTEM.replace(TECH_IDS.join(', '), ids.join(', '));
}

export const ANSWERS_SYSTEM = `You transcribe answers, hints and solutions from the back of a textbook.

For each entry return the exercise "number" exactly as printed and its "solution": the full text as printed, with all mathematics as LaTeX ($...$ inline, $$...$$ display). If the entry is only a short answer or hint, return it as printed.

Respond with JSON only, no prose and no code fences, in exactly this shape:
{"answers":[{"number":"1","solution":"..."}]}`;

/** Pull the first balanced {...} object out of a model reply. */
export function extractJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export function normalizeNumber(n: string): string {
  return n.trim().replace(/^(exercise|ex\.?|problem|prob\.?)\s*/i, '').replace(/[.:)\s]+$/, '').toLowerCase();
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function parseObject(text: string): Parsed<any> {
  const raw = extractJsonObject(text);
  if (!raw) return { ok: false, error: 'no JSON in the reply' };
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false, error: 'the reply was cut off or is not valid JSON' };
  }
}

export interface ParsedProblems {
  candidates: Candidate[];
  dropped: number;
}

export function parseProblems(text: string, subjectId = 'abstract_algebra', subjectTechniques?: Technique[]): Parsed<ParsedProblems> {
  const obj = parseObject(text);
  if (!obj.ok) return obj;
  if (!Array.isArray(obj.value?.problems)) return { ok: false, error: 'missing "problems" list' };
  const validTechniqueIds = new Set((subjectTechniques ?? techniquesForSubject(subjectId)).map((t) => t.id));
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  let dropped = 0;
  for (const p of obj.value.problems) {
    const number = typeof p?.number === 'string' || typeof p?.number === 'number' ? String(p.number).trim() : '';
    const statement = typeof p?.statement === 'string' ? p.statement.trim() : '';
    const key = normalizeNumber(number);
    if (!number || !statement || seen.has(key)) {
      dropped++;
      continue;
    }
    seen.add(key);
    const techs: string[] = (Array.isArray(p.techniques) ? (p.techniques as unknown[]) : []).filter((t): t is string => typeof t === 'string' && validTechniqueIds.has(t));
    const solution = typeof p.solution === 'string' && p.solution.trim() ? p.solution.trim() : null;
    const d = Math.round(Number(p.difficulty));
    candidates.push({
      number,
      statement,
      solution,
      techniques: [...new Set(techs)].slice(0, 2),
      difficulty: Number.isFinite(d) ? Math.min(5, Math.max(1, d)) : 2,
      hasFigure: p.has_figure === true,
      solutionFromAnswers: false,
      profile: null,
    });
  }
  return { ok: true, value: { candidates, dropped } };
}

export function parseAnswers(text: string): Parsed<Map<string, string>> {
  const obj = parseObject(text);
  if (!obj.ok) return obj;
  if (!Array.isArray(obj.value?.answers)) return { ok: false, error: 'missing "answers" list' };
  const map = new Map<string, string>();
  for (const a of obj.value.answers) {
    const number = typeof a?.number === 'string' || typeof a?.number === 'number' ? String(a.number) : '';
    const solution = typeof a?.solution === 'string' ? a.solution.trim() : '';
    if (number && solution) map.set(normalizeNumber(number), solution);
  }
  return { ok: true, value: map };
}

/** Attach answers to problems by number. A solution printed with the problem wins over one from the answers pages. */
export function matchAnswers(candidates: Candidate[], answers: Map<string, string>): { candidates: Candidate[]; matched: number } {
  let matched = 0;
  const out = candidates.map((c) => {
    if (c.solution) return c;
    const a = answers.get(normalizeNumber(c.number));
    if (!a) return c;
    matched++;
    return { ...c, solution: a, solutionFromAnswers: true };
  });
  return { candidates: out, matched };
}

/** Problems in this import that are already in the library for this book, matched by number. */
export function splitDuplicates<T extends { number: string }>(items: T[], existingNumbers: Iterable<string>): { fresh: T[]; duplicates: T[] } {
  const have = new Set([...existingNumbers].map(normalizeNumber));
  const fresh: T[] = [];
  const duplicates: T[] = [];
  for (const i of items) (have.has(normalizeNumber(i.number)) ? duplicates : fresh).push(i);
  return { fresh, duplicates };
}
