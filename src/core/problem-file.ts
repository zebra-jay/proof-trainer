import { parseProblemProfile } from './profile';
import { normalizeNumber } from './importer';
import type { SubjectDefinition } from '../shared/subjects';
import type { NewProblem } from '../shared/types';

export interface ParsedProblemFile {
  format: 'proof-trainer-problems';
  version: 1;
  book: string;
  subjectId: string;
  section: string;
  problems: NewProblem[];
}

const MAX_FILE_CHARS = 5_000_000;
const MAX_PROBLEMS = 1000;
const text = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value.trim() : null;

/** Parse an offline-generated problem pack. Every field is validated before preview or persistence. */
export function parseProblemFile(raw: string, subjects: SubjectDefinition[]): ParsedProblemFile {
  if (raw.length > MAX_FILE_CHARS) throw new Error('The JSON file is larger than 5 MB.');
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error('This file is not valid JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The JSON root must be an object.');
  const root = value as Record<string, unknown>;
  if (root.format !== 'proof-trainer-problems' || root.version !== 1) {
    throw new Error('Unsupported file format. Expected proof-trainer-problems version 1.');
  }
  const book = text(root.book, 300);
  const section = text(root.section, 300);
  const subjectId = text(root.subjectId, 160);
  if (!book || !section || !subjectId) throw new Error('Book, subjectId and section are required.');
  const subject = subjects.find((item) => item.id === subjectId);
  if (!subject) throw new Error(`Unknown subject "${subjectId}". Add it in Library before importing.`);
  if (!Array.isArray(root.problems) || root.problems.length === 0 || root.problems.length > MAX_PROBLEMS) {
    throw new Error(`problems must contain between 1 and ${MAX_PROBLEMS} entries.`);
  }
  const techniqueIds = new Set(subject.techniques.map((technique) => technique.id));
  const seen = new Set<string>();
  const problems: NewProblem[] = root.problems.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`Problem ${index + 1} must be an object.`);
    const item = entry as Record<string, unknown>;
    const number = text(item.number, 100);
    const statement = text(item.statement, 30000);
    if (!number || !statement) throw new Error(`Problem ${index + 1} needs a number and statement.`);
    const key = normalizeNumber(number);
    if (!key || seen.has(key)) throw new Error(`Problem number "${number}" is empty or duplicated.`);
    seen.add(key);
    if (!Array.isArray(item.techniques) || item.techniques.length === 0 ||
        !item.techniques.every((id) => typeof id === 'string' && techniqueIds.has(id))) {
      throw new Error(`Problem ${number}: techniques must be IDs belonging to ${subject.label}.`);
    }
    if (new Set(item.techniques).size !== item.techniques.length) throw new Error(`Problem ${number}: duplicate technique IDs.`);
    const solution = item.solution === null || item.solution === undefined ? null : text(item.solution, 50000);
    if (item.solution !== null && item.solution !== undefined && !solution) throw new Error(`Problem ${number}: solution must be text or null.`);
    const profile = parseProblemProfile(item.profile);
    if (!profile) throw new Error(`Problem ${number}: profile is missing or invalid.`);
    return {
      book, number, statement, solution, techniques: item.techniques as string[],
      difficulty: Math.max(1, Math.min(5, Math.round(profile.difficulty / 20) || 1)),
      profile,
    };
  });
  return { format: 'proof-trainer-problems', version: 1, book, subjectId, section, problems };
}
