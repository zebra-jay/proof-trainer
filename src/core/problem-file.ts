import { parseProblemProfile } from './profile';
import { normalizeNumber } from './importer';
import { EXERCISE_FORMATS } from './pool';
import type { SubjectDefinition } from '../shared/subjects';
import type { AuthorSolutionProvenance, ExerciseFormat, IndependentVerification, NewProblem, SolutionAssistanceRecord } from '../shared/types';

export interface ParsedProblemFile {
  format: 'proof-trainer-problems';
  version: 1;
  book: string;
  subjectId: string;
  section: string;
  problems: NewProblem[];
}


function parseSolutionProvenance(value: unknown, problemNumber: string): AuthorSolutionProvenance | undefined {
  if (value === undefined || value === null) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Problem ${problemNumber}: solutionProvenance must be an object.`);
  }
  const item = value as Record<string, unknown>;
  const sourceTypes = ['author_published', 'instructor_provided', 'user_supplied'];
  const permissions = ['public_domain', 'open_license', 'permission_granted', 'user_owned', 'unknown', 'restricted'];
  const required = ['author', 'workTitle', 'editionOrVersion', 'exerciseNumber'];
  if (!sourceTypes.includes(item.sourceType as string) ||
      required.some((key) => !text(item[key], 300)) ||
      !permissions.includes(item.permissionStatus as string)) {
    throw new Error(`Problem ${problemNumber}: solutionProvenance is missing required source or permission fields.`);
  }
  for (const key of ['page', 'section', 'sourceLocation', 'licenseName', 'permissionReference']) {
    if (item[key] !== undefined && item[key] !== null && !text(item[key], 1000)) {
      throw new Error(`Problem ${problemNumber}: solutionProvenance.${key} must be non-empty text or null.`);
    }
  }
  if (item.permissionStatus === 'open_license' && !text(item.licenseName, 200)) {
    throw new Error(`Problem ${problemNumber}: an open_license requires licenseName.`);
  }
  if (item.permissionStatus === 'permission_granted' && !text(item.permissionReference, 1000)) {
    throw new Error(`Problem ${problemNumber}: permission_granted requires permissionReference.`);
  }
  return {
    sourceType: item.sourceType as AuthorSolutionProvenance['sourceType'],
    author: text(item.author, 300)!,
    workTitle: text(item.workTitle, 300)!,
    editionOrVersion: text(item.editionOrVersion, 300)!,
    exerciseNumber: text(item.exerciseNumber, 100)!,
    ...(item.page !== undefined ? { page: item.page === null ? null : text(item.page, 1000) } : {}),
    ...(item.section !== undefined ? { section: item.section === null ? null : text(item.section, 1000) } : {}),
    ...(item.sourceLocation !== undefined ? { sourceLocation: item.sourceLocation === null ? null : text(item.sourceLocation, 1000) } : {}),
    permissionStatus: item.permissionStatus as AuthorSolutionProvenance['permissionStatus'],
    ...(item.licenseName !== undefined ? { licenseName: item.licenseName === null ? null : text(item.licenseName, 200) } : {}),
    ...(item.permissionReference !== undefined ? { permissionReference: item.permissionReference === null ? null : text(item.permissionReference, 1000) } : {}),
  };
}

function parseIndependentVerification(value: unknown, problemNumber: string): IndependentVerification | undefined {
  if (value === undefined || value === null) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Problem ${problemNumber}: independentVerification must be an object.`);
  }
  const item = value as Record<string, unknown>;
  const statuses = ['not_reviewed', 'verified', 'discrepancy', 'rejected'];
  if (!statuses.includes(item.status as string)) {
    throw new Error(`Problem ${problemNumber}: independentVerification.status is invalid.`);
  }
  for (const key of ['verifier', 'verifiedAt', 'note']) {
    if (item[key] !== undefined && item[key] !== null && typeof item[key] !== 'string') {
      throw new Error(`Problem ${problemNumber}: independentVerification.${key} must be text or null.`);
    }
  }
  if (item.status === 'verified' && (!text(item.verifier, 200) || !text(item.verifiedAt, 100) || !Number.isFinite(Date.parse(item.verifiedAt as string)) || !/[zZ]|[+-]\d\d:\d\d$/.test(item.verifiedAt as string))) {
    throw new Error(`Problem ${problemNumber}: verified status requires a verifier and valid verifiedAt timestamp.`);
  }
  return {
    status: item.status as IndependentVerification['status'],
    ...(item.verifier !== undefined ? { verifier: item.verifier as string | null } : {}),
    ...(item.verifiedAt !== undefined ? { verifiedAt: item.verifiedAt as string | null } : {}),
    ...(item.note !== undefined ? { note: item.note as string | null } : {}),
  };
}

function parseSolutionAssistance(value: unknown, problemNumber: string): SolutionAssistanceRecord[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 100) {
    throw new Error(`Problem ${problemNumber}: solutionAssistance must be a list of at most 100 records.`);
  }
  return value.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Problem ${problemNumber}: solutionAssistance entry ${index + 1} must be an object.`);
    }
    const item = entry as Record<string, unknown>;
    if (!text(item.id, 160) || !['hint', 'explanation', 'alternate_solution'].includes(item.kind as string) ||
        !['ai', 'human'].includes(item.origin as string) || !text(item.content, 50000) ||
        !text(item.createdAt, 100) || !Number.isFinite(Date.parse(item.createdAt as string)) ||
        (item.model !== undefined && item.model !== null && !text(item.model, 200)) ||
        (item.basedOn !== undefined && item.basedOn !== null && !text(item.basedOn, 500))) {
      throw new Error(`Problem ${problemNumber}: solutionAssistance entry ${index + 1} is invalid.`);
    }
    return {
      id: text(item.id, 160)!,
      kind: item.kind as SolutionAssistanceRecord['kind'],
      origin: item.origin as SolutionAssistanceRecord['origin'],
      content: text(item.content, 50000)!,
      createdAt: text(item.createdAt, 100)!,
      ...(item.model !== undefined ? { model: item.model as string | null } : {}),
      ...(item.basedOn !== undefined ? { basedOn: item.basedOn as string | null } : {}),
    };
  });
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
    if (!Object.prototype.hasOwnProperty.call(item, 'solution')) throw new Error(`Problem ${number}: solution must be present as text or null.`);
    const solution = item.solution === null ? null : text(item.solution, 50000);
    if (item.solution !== null && !solution) throw new Error(`Problem ${number}: solution must be text or null.`);
    const solutionProvenance = parseSolutionProvenance(item.solutionProvenance, number);
    const independentVerification = parseIndependentVerification(item.independentVerification, number);
    const solutionAssistance = parseSolutionAssistance(item.solutionAssistance, number);
    if (solutionProvenance && !solution) throw new Error(`Problem ${number}: solutionProvenance requires a non-empty solution.`);

    let exerciseFormat: ExerciseFormat | undefined;
    if (item.format !== undefined) {
      if (typeof item.format !== 'string' || !EXERCISE_FORMATS.includes(item.format as ExerciseFormat)) {
        throw new Error(`Problem ${number}: format is invalid.`);
      }
      exerciseFormat = item.format as ExerciseFormat;
    }

    let topics: string[] | undefined;
    if (item.topics !== undefined) {
      if (!Array.isArray(item.topics) || item.topics.length === 0 || item.topics.length > 20 ||
          !item.topics.every((t) => typeof t === 'string' && t.trim().length > 0 && t.length <= 120)) {
        throw new Error(`Problem ${number}: topics must be a non-empty list of strings.`);
      }
      topics = [...new Set(item.topics.map((t) => t.trim()))];
    }

    let templateGroup: string | null | undefined;
    if (item.templateGroup !== undefined) {
      if (item.templateGroup !== null && !text(item.templateGroup, 160)) {
        throw new Error(`Problem ${number}: templateGroup must be text or null.`);
      }
      templateGroup = item.templateGroup === null ? null : (item.templateGroup as string).trim();
    }

    const rawProfile = item.profile;
    if (!rawProfile || typeof rawProfile !== 'object' || Array.isArray(rawProfile)) throw new Error(`Problem ${number}: profile is missing or invalid.`);
    const profileFields = rawProfile as Record<string, unknown>;
    const requiredProfileFields = ['difficulty', 'solutionSteps', 'solutionWords', 'argumentTypes', 'theorems', 'skills', 'prerequisites', 'confidence', 'rationale'];
    const allowedArgumentTypes = ['direct', 'contradiction', 'contrapositive', 'induction', 'construction', 'counterexample', 'case_analysis', 'bijection', 'computation', 'structural', 'extremal'];
    if (requiredProfileFields.some((field) => !Object.prototype.hasOwnProperty.call(profileFields, field)) ||
        !Number.isInteger(profileFields.difficulty) || (profileFields.difficulty as number) < 0 || (profileFields.difficulty as number) > 100 ||
        (profileFields.solutionSteps !== null && (!Number.isInteger(profileFields.solutionSteps) || (profileFields.solutionSteps as number) < 0 || (profileFields.solutionSteps as number) > 10000)) ||
        (profileFields.solutionWords !== null && (!Number.isInteger(profileFields.solutionWords) || (profileFields.solutionWords as number) < 0 || (profileFields.solutionWords as number) > 10000)) ||
        !Array.isArray(profileFields.argumentTypes) || !profileFields.argumentTypes.every((kind) => typeof kind === 'string' && allowedArgumentTypes.includes(kind)) ||
        !Array.isArray(profileFields.theorems) || !profileFields.theorems.every((value) => typeof value === 'string') ||
        !Array.isArray(profileFields.skills) || !profileFields.skills.every((value) => typeof value === 'string') ||
        !Array.isArray(profileFields.prerequisites) || !profileFields.prerequisites.every((value) => typeof value === 'string') ||
        !['high', 'medium', 'low'].includes(profileFields.confidence as string) ||
        typeof profileFields.rationale !== 'string' || profileFields.rationale.length > 500) {
      throw new Error(`Problem ${number}: profile is missing or invalid.`);
    }
    const profile = parseProblemProfile(rawProfile);
    if (!profile) throw new Error(`Problem ${number}: profile is missing or invalid.`);
    return {
      book, number, statement, solution, techniques: item.techniques as string[],
      ...(solutionProvenance ? { solutionProvenance } : {}),
      ...(independentVerification ? { independentVerification } : {}),
      ...(solutionAssistance ? { solutionAssistance } : {}),
      difficulty: Math.max(1, Math.min(5, Math.round(profile.difficulty / 20) || 1)),
      profile,
      ...(exerciseFormat ? { format: exerciseFormat } : {}),
      ...(topics ? { topics } : {}),
      ...(templateGroup !== undefined ? { templateGroup } : {}),
    };
  });
  return { format: 'proof-trainer-problems', version: 1, book, subjectId, section, problems };
}
