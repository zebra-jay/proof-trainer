import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import type {
  AuthorSolutionProvenance, ChatMessage, ErrorType, ExerciseFormat, HintLevel, IndependentVerification, ItemMode, Outcome, Phase, Problem, ProblemSource,
  QueueItem, SessionMixSummary, SkillState, SolutionAssistanceRecord, Trust, Verdict,
} from '../shared/types';
import type { ProblemState, StoredCard } from '../core/scheduler';
import { subjectForTechnique, type SubjectDefinition } from '../shared/subjects';
import { MAX_ACTIVE_SLICES, type MaterialSlice, type SliceStatus } from '../core/materials';
import { canonicalStatementKey, inferExerciseFormat, problemSources } from '../core/pool';
import { SEED_NODES } from '../core/graph';
import {
  adaptLegacyProblemProfile,
  assertValidProblemProfileVector,
  type LegacyProfileProjection,
} from '../core/profile-vector';
import {
  recordEvidence,
  type EvidenceLedger,
  type LearnerEvidence,
} from '../core/learner-evidence';

export type DB = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS custom_subjects (id TEXT PRIMARY KEY, label TEXT NOT NULL UNIQUE COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS custom_techniques (id TEXT PRIMARY KEY, subject_id TEXT NOT NULL REFERENCES custom_subjects(id) ON DELETE CASCADE, label TEXT NOT NULL, UNIQUE(subject_id, label));
CREATE TABLE IF NOT EXISTS material_slices (id TEXT PRIMARY KEY, subject_id TEXT NOT NULL, book TEXT NOT NULL, section TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('queued','active','stable','retired')), created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS problems (
  id TEXT PRIMARY KEY, book TEXT NOT NULL, number TEXT NOT NULL, statement TEXT NOT NULL,
  solution TEXT, trust TEXT NOT NULL, techniques TEXT NOT NULL, difficulty INTEGER NOT NULL, created_at TEXT NOT NULL,
  profile_json TEXT, slice_id TEXT, format TEXT, topics_json TEXT, canonical_key TEXT, template_group TEXT, sources_json TEXT,
  solution_provenance_json TEXT, independent_verification_json TEXT, solution_assistance_json TEXT
);
CREATE TABLE IF NOT EXISTS problem_state (
  problem_id TEXT PRIMARY KEY, card TEXT, mode TEXT NOT NULL, last_outcome TEXT, last_attempt_at TEXT, attempts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS skill_state (technique TEXT PRIMARY KEY, level INTEGER NOT NULL, recent TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS learner_evidence (
  id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL,
  dimension TEXT NOT NULL,
  task_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  outcome TEXT NOT NULL,
  assistance TEXT NOT NULL,
  confidence REAL NOT NULL,
  quality REAL,
  occurred_at TEXT NOT NULL,
  provenance_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_learner_evidence_capability
  ON learner_evidence(node_id, dimension, occurred_at);
CREATE TABLE IF NOT EXISTS problem_profile_vectors (
  problem_id TEXT PRIMARY KEY,
  vector_json TEXT NOT NULL,
  legacy_difficulty REAL NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (date TEXT PRIMARY KEY, queue TEXT NOT NULL, switched INTEGER NOT NULL DEFAULT 0, mix_json TEXT);
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY, problem_id TEXT NOT NULL, review_of TEXT, kind TEXT NOT NULL, mode TEXT NOT NULL,
  session_date TEXT NOT NULL, started_at TEXT NOT NULL, last_progress_at TEXT NOT NULL, ended_at TEXT,
  active_seconds REAL NOT NULL DEFAULT 0, hint_level INTEGER NOT NULL DEFAULT 0, phase TEXT NOT NULL,
  plan_technique TEXT, plan_text TEXT, solution_text TEXT, self_grade TEXT, verdict TEXT, verdict_withheld TEXT,
  outcome TEXT, error_type TEXT, disputed INTEGER NOT NULL DEFAULT 0, calibration TEXT
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, attempt_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, ts TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_date ON attempts(session_date);
CREATE INDEX IF NOT EXISTS idx_messages_attempt ON messages(attempt_id);
`;

export function openDb(path: string): DB {
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  // Additive migrations: preserve every existing problem and all learner history.
  const columns = db.prepare('PRAGMA table_info(problems)').all() as Array<{ name: string }>;
  const hasColumn = (name: string) => columns.some((column) => column.name === name);
  if (!hasColumn('profile_json')) db.exec('ALTER TABLE problems ADD COLUMN profile_json TEXT');
  const needsSliceMigration = !hasColumn('slice_id');
  if (needsSliceMigration) {
    db.exec('ALTER TABLE problems ADD COLUMN slice_id TEXT');
    const rows = db.prepare('SELECT id, book, techniques, created_at FROM problems ORDER BY created_at, rowid').all() as Array<{ id: string; book: string; techniques: string; created_at: string }>;
    const custom = db.prepare('SELECT subject_id FROM custom_techniques WHERE id = ?');
    const groups = new Map<string, { book: string; subjectId: string; ids: string[]; createdAt: string }>();
    for (const row of rows) {
      const primary = (JSON.parse(row.techniques) as string[])[0] ?? 'subgroup_test';
      const subjectId = subjectForTechnique(primary)?.id ?? (custom.get(primary) as { subject_id: string } | undefined)?.subject_id ?? 'abstract_algebra';
      const key = subjectId + '\u0000' + row.book;
      const group = groups.get(key) ?? { book: row.book, subjectId, ids: [], createdAt: row.created_at };
      group.ids.push(row.id);
      groups.set(key, group);
    }
    let active = 0;
    const migrate = db.transaction(() => {
      const addSlice = db.prepare('INSERT INTO material_slices(id, subject_id, book, section, status, created_at) VALUES(?,?,?,?,?,?)');
      const assign = db.prepare('UPDATE problems SET slice_id = ? WHERE id = ?');
      for (const group of groups.values()) {
        const id = randomUUID();
        const status: SliceStatus = active < MAX_ACTIVE_SLICES ? 'active' : 'queued';
        if (status === 'active') active++;
        addSlice.run(id, group.subjectId, group.book, 'Existing material', status, group.createdAt);
        for (const problemId of group.ids) assign.run(id, problemId);
      }
    });
    migrate();
  }
  if (!hasColumn('format')) db.exec('ALTER TABLE problems ADD COLUMN format TEXT');
  if (!hasColumn('topics_json')) db.exec('ALTER TABLE problems ADD COLUMN topics_json TEXT');
  if (!hasColumn('canonical_key')) db.exec('ALTER TABLE problems ADD COLUMN canonical_key TEXT');
  if (!hasColumn('template_group')) db.exec('ALTER TABLE problems ADD COLUMN template_group TEXT');
  if (!hasColumn('sources_json')) db.exec('ALTER TABLE problems ADD COLUMN sources_json TEXT');
  if (!hasColumn('solution_provenance_json')) db.exec('ALTER TABLE problems ADD COLUMN solution_provenance_json TEXT');
  if (!hasColumn('independent_verification_json')) db.exec('ALTER TABLE problems ADD COLUMN independent_verification_json TEXT');
  if (!hasColumn('solution_assistance_json')) db.exec('ALTER TABLE problems ADD COLUMN solution_assistance_json TEXT');

  const sessionColumns = db.prepare('PRAGMA table_info(sessions)').all() as Array<{ name: string }>;
  if (!sessionColumns.some((column) => column.name === 'mix_json')) {
    db.exec('ALTER TABLE sessions ADD COLUMN mix_json TEXT');
  }

  return db;
}

export interface AttemptRow {
  id: string;
  problemId: string;
  reviewOf: string | null;
  kind: QueueItem['kind'];
  mode: ItemMode;
  sessionDate: string;
  startedAt: string;
  lastProgressAt: string;
  endedAt: string | null;
  activeSeconds: number;
  hintLevel: HintLevel;
  phase: Phase;
  planTechnique: string | null;
  planText: string | null;
  solutionText: string | null;
  selfGrade: Outcome | null;
  verdict: Verdict | null;
  verdictWithheld: string | null;
  outcome: Outcome | null;
  errorType: ErrorType | null;
  disputed: boolean;
  calibration: 'agree' | 'overconfident' | 'underconfident' | null;
}

const json = <T>(s: string | null): T | null => (s === null || s === undefined ? null : (JSON.parse(s) as T));

export class Store {
  constructor(readonly db: DB) {
    this.backfillLegacyProfileVectors();
  }

  /**
   * Preserve existing profile metadata in the vector store without fabricating
   * unknown dimensions or promoting free-text prerequisites to canonical edges.
   */
  private backfillLegacyProfileVectors(): void {
    const rows = this.db.prepare(`SELECT p.id, p.profile_json FROM problems p
      LEFT JOIN problem_profile_vectors v ON v.problem_id = p.id
      WHERE p.profile_json IS NOT NULL AND v.problem_id IS NULL ORDER BY p.rowid`)
      .all() as Array<{ id: string; profile_json: string }>;
    for (const row of rows) {
      try {
        const profile = JSON.parse(row.profile_json) as NonNullable<Problem['profile']>;
        if (!profile) continue;
        this.putProblemProfileVector(row.id, adaptLegacyProblemProfile(profile));
      } catch (error) {
        console.warn(`Could not adapt legacy profile for problem ${row.id}; leaving its vector unknown.`, error);
      }
    }
  }

  getSetting(key: string): string | null {
    const r = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return r?.value ?? null;
  }
  setSetting(key: string, value: string): void {
    this.db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }

  listCustomSubjects(): SubjectDefinition[] {
    const subjects = this.db.prepare('SELECT id, label FROM custom_subjects ORDER BY label COLLATE NOCASE').all() as Array<{ id: string; label: string }>;
    const techniques = this.db.prepare('SELECT id, label FROM custom_techniques WHERE subject_id = ? ORDER BY rowid');
    return subjects.map((subject) => ({
      id: subject.id,
      label: subject.label,
      techniques: techniques.all(subject.id) as Array<{ id: string; label: string }>,
    }));
  }
  insertCustomSubject(subject: SubjectDefinition): void {
    const insert = this.db.transaction((value: SubjectDefinition) => {
      this.db.prepare('INSERT INTO custom_subjects(id, label) VALUES(?, ?)').run(value.id, value.label);
      const addTechnique = this.db.prepare('INSERT INTO custom_techniques(id, subject_id, label) VALUES(?, ?, ?)');
      for (const technique of value.techniques) addTechnique.run(technique.id, value.id, technique.label);
    });
    insert(subject);
  }

  listSlices(): Array<MaterialSlice & { subjectId: string; createdAt: string }> {
    return this.db.prepare('SELECT id, subject_id, book, section, status, created_at FROM material_slices ORDER BY created_at, rowid')
      .all().map((row: any) => ({ id: row.id, subjectId: row.subject_id, book: row.book, section: row.section, status: row.status as SliceStatus, createdAt: row.created_at }));
  }
  getSlice(id: string): (MaterialSlice & { subjectId: string; createdAt: string }) | null {
    const row: any = this.db.prepare('SELECT id, subject_id, book, section, status, created_at FROM material_slices WHERE id = ?').get(id);
    return row ? { id: row.id, subjectId: row.subject_id, book: row.book, section: row.section, status: row.status as SliceStatus, createdAt: row.created_at } : null;
  }
  findSlice(subjectId: string, book: string, section: string): (MaterialSlice & { subjectId: string; createdAt: string }) | null {
    const row: any = this.db.prepare("SELECT id, subject_id, book, section, status, created_at FROM material_slices WHERE subject_id = ? AND book = ? AND section = ? ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END, created_at DESC LIMIT 1").get(subjectId, book, section);
    return row ? { id: row.id, subjectId: row.subject_id, book: row.book, section: row.section, status: row.status as SliceStatus, createdAt: row.created_at } : null;
  }
  createSlice(slice: MaterialSlice & { subjectId: string; createdAt: string }): void {
    this.db.prepare('INSERT INTO material_slices(id, subject_id, book, section, status, created_at) VALUES(?,?,?,?,?,?)')
      .run(slice.id, slice.subjectId, slice.book, slice.section, slice.status, slice.createdAt);
  }
  setSliceStatus(id: string, status: SliceStatus): void {
    this.db.prepare('UPDATE material_slices SET status = ? WHERE id = ?').run(status, id);
  }
  activeSliceCount(): number {
    return (this.db.prepare("SELECT COUNT(*) AS n FROM material_slices WHERE status = 'active'").get() as { n: number }).n;
  }
  problemsInSlice(id: string): Problem[] {
    return this.db.prepare('SELECT * FROM problems WHERE slice_id = ? ORDER BY created_at, rowid').all(id).map((row) => this.toProblem(row));
  }
  deleteEmptySlice(id: string): void {
    this.db.prepare('DELETE FROM material_slices WHERE id = ? AND NOT EXISTS (SELECT 1 FROM problems WHERE slice_id = ?)').run(id, id);
  }

  private toProblem(r: any): Problem {
    const techniques = JSON.parse(r.techniques) as string[];
    const profile = json<Problem['profile']>(r.profile_json ?? null);
    const storedFormat = (r.format as ExerciseFormat | null) ?? undefined;
    const topics = json<string[]>(r.topics_json ?? null) ?? undefined;
    const sources = json<ProblemSource[]>(r.sources_json ?? null) ?? [{ book: r.book, number: r.number }];
    const solutionProvenance = json<AuthorSolutionProvenance>(r.solution_provenance_json ?? null);
    const independentVerification = json<IndependentVerification>(r.independent_verification_json ?? null);
    const solutionAssistance = json<SolutionAssistanceRecord[]>(r.solution_assistance_json ?? null) ?? undefined;
    const profileVector = this.getProblemProfileVector(r.id)?.vector;
    const problem: Problem = {
      id: r.id, book: r.book, number: r.number, statement: r.statement, solution: r.solution,
      trust: r.trust as Trust, techniques, difficulty: r.difficulty, createdAt: r.created_at,
      profile,
      ...(profileVector ? { profileVector } : {}),
      sliceId: r.slice_id ?? null,
      format: storedFormat ?? inferExerciseFormat({ format: undefined, statement: r.statement, profile }),
      topics,
      canonicalKey: r.canonical_key ?? canonicalStatementKey(r.statement),
      templateGroup: r.template_group ?? null,
      sources,
      solutionProvenance,
      independentVerification,
      solutionAssistance,
    };
    return problem;
  }
  insertProblem(p: Problem): void {
    const insert = this.db.transaction((problem: Problem) => {
      const format = problem.format ?? inferExerciseFormat(problem);
      const canonicalKey = problem.canonicalKey ?? canonicalStatementKey(problem.statement);
      const sources = problemSources(problem);
      this.db
        .prepare('INSERT INTO problems(id, book, number, statement, solution, trust, techniques, difficulty, created_at, profile_json, slice_id, format, topics_json, canonical_key, template_group, sources_json, solution_provenance_json, independent_verification_json, solution_assistance_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(
          problem.id, problem.book, problem.number, problem.statement, problem.solution, problem.trust,
          JSON.stringify(problem.techniques), problem.difficulty, problem.createdAt,
          problem.profile ? JSON.stringify(problem.profile) : null, problem.sliceId ?? null,
          format, problem.topics ? JSON.stringify(problem.topics) : null, canonicalKey, problem.templateGroup ?? null,
          JSON.stringify(sources), problem.solutionProvenance ? JSON.stringify(problem.solutionProvenance) : null,
          problem.independentVerification ? JSON.stringify(problem.independentVerification) : null,
          problem.solutionAssistance?.length ? JSON.stringify(problem.solutionAssistance) : null,
        );
      if (problem.profileVector) {
        this.putProblemProfileVector(problem.id, { vector: problem.profileVector, legacyDifficulty: problem.difficulty });
      } else if (problem.profile) {
        this.putProblemProfileVector(problem.id, adaptLegacyProblemProfile(problem.profile));
      }
    });
    insert(p);
  }
  updateProblemSources(id: string, sources: ProblemSource[]): void {
    this.db.prepare('UPDATE problems SET sources_json = ? WHERE id = ?').run(JSON.stringify(sources), id);
  }
  updateProblemSolutionEvidence(
    id: string,
    solution: string | null,
    provenance: AuthorSolutionProvenance | null,
    verification: IndependentVerification | null,
    assistance: SolutionAssistanceRecord[] = [],
  ): void {
    this.db.prepare('UPDATE problems SET solution = ?, solution_provenance_json = ?, independent_verification_json = ?, solution_assistance_json = ? WHERE id = ?')
      .run(solution, provenance ? JSON.stringify(provenance) : null,
        verification ? JSON.stringify(verification) : null,
        assistance.length ? JSON.stringify(assistance) : null, id);
  }
  getProblem(id: string): Problem | null {
    const r = this.db.prepare('SELECT * FROM problems WHERE id = ?').get(id);
    return r ? this.toProblem(r) : null;
  }

  /** Load the separately persisted multidimensional profile for one problem. */
  getProblemProfileVector(problemId: string): LegacyProfileProjection | null {
    const row = this.db.prepare('SELECT vector_json, legacy_difficulty FROM problem_profile_vectors WHERE problem_id = ?')
      .get(problemId) as { vector_json: string; legacy_difficulty: number } | undefined;
    if (!row) return null;
    const projection = {
      vector: JSON.parse(row.vector_json) as LegacyProfileProjection['vector'],
      legacyDifficulty: row.legacy_difficulty,
    };
    assertValidProblemProfileVector(projection.vector, new Set(SEED_NODES.map((node) => node.id)));
    if (!Number.isFinite(projection.legacyDifficulty) || projection.legacyDifficulty < 0 || projection.legacyDifficulty > 100) {
      throw new Error(`Invalid legacy difficulty for problem ${problemId}.`);
    }
    return projection;
  }

  /** List stored vectors without materializing or mutating legacy Problem.profile values. */
  listProblemProfileVectors(): Map<string, LegacyProfileProjection> {
    const rows = this.db.prepare('SELECT problem_id, vector_json, legacy_difficulty FROM problem_profile_vectors ORDER BY problem_id')
      .all() as Array<{ problem_id: string; vector_json: string; legacy_difficulty: number }>;
    const result = new Map<string, LegacyProfileProjection>();
    const canonicalNodeIds = new Set(SEED_NODES.map((node) => node.id));
    for (const row of rows) {
      const projection = {
        vector: JSON.parse(row.vector_json) as LegacyProfileProjection['vector'],
        legacyDifficulty: row.legacy_difficulty,
      };
      assertValidProblemProfileVector(projection.vector, canonicalNodeIds);
      if (!Number.isFinite(projection.legacyDifficulty) || projection.legacyDifficulty < 0 || projection.legacyDifficulty > 100) {
        throw new Error(`Invalid legacy difficulty for problem ${row.problem_id}.`);
      }
      result.set(row.problem_id, projection);
    }
    return result;
  }

  /** Upsert a reviewed/estimated vector while retaining the legacy scalar separately. */
  putProblemProfileVector(problemId: string, projection: LegacyProfileProjection): void {
    if (!this.getProblem(problemId)) throw new Error(`Unknown problem ID: ${problemId}`);
    assertValidProblemProfileVector(projection.vector, new Set(SEED_NODES.map((node) => node.id)));
    if (!Number.isFinite(projection.legacyDifficulty) || projection.legacyDifficulty < 0 || projection.legacyDifficulty > 100) {
      throw new Error('Legacy difficulty must be a finite value between 0 and 100.');
    }
    this.db.prepare(`INSERT INTO problem_profile_vectors(problem_id, vector_json, legacy_difficulty, updated_at)
      VALUES(?,?,?,?) ON CONFLICT(problem_id) DO UPDATE SET
      vector_json = excluded.vector_json,
      legacy_difficulty = excluded.legacy_difficulty,
      updated_at = excluded.updated_at`)
      .run(problemId, JSON.stringify(projection.vector), projection.legacyDifficulty, new Date().toISOString());
  }


  allProblems(): Problem[] {
    return this.db.prepare('SELECT * FROM problems ORDER BY created_at, rowid').all().map((r) => this.toProblem(r));
  }
  deleteProblem(id: string): void {
    const remove = this.db.transaction((problemId: string) => {
      this.db.prepare('DELETE FROM messages WHERE attempt_id IN (SELECT id FROM attempts WHERE problem_id = ?)').run(problemId);
      this.db.prepare('DELETE FROM attempts WHERE problem_id = ?').run(problemId);
      this.db.prepare('DELETE FROM problem_state WHERE problem_id = ?').run(problemId);
      this.db.prepare('DELETE FROM problem_profile_vectors WHERE problem_id = ?').run(problemId);
      const sliceId = (this.db.prepare('SELECT slice_id FROM problems WHERE id = ?').get(problemId) as { slice_id: string | null } | undefined)?.slice_id;
      this.db.prepare('DELETE FROM problems WHERE id = ?').run(problemId);
      if (sliceId) this.deleteEmptySlice(sliceId);
      const sessions = this.db.prepare('SELECT date, queue FROM sessions').all() as Array<{ date: string; queue: string }>;
      const update = this.db.prepare('UPDATE sessions SET queue = ? WHERE date = ?');
      for (const session of sessions) {
        const original = JSON.parse(session.queue) as QueueItem[];
        const queue = original.filter((item) => item.problemId !== problemId).map((item) => {
          if (item.reviewOf !== problemId) return item;
          const { reviewOf: _reviewOf, ...rest } = item;
          return rest;
        });
        const changed = queue.length !== original.length || queue.some((item, i) => {
          const previous = original[i];
          return 'reviewOf' in item ? item.reviewOf !== previous?.reviewOf : previous?.reviewOf !== undefined;
        });
        if (changed) update.run(JSON.stringify(queue), session.date);
      }
    });
    remove(id);
  }

  getState(problemId: string): ProblemState | undefined {
    const r: any = this.db.prepare('SELECT * FROM problem_state WHERE problem_id = ?').get(problemId);
    return r ? this.toState(r) : undefined;
  }
  private toState(r: any): ProblemState {
    return { problemId: r.problem_id, card: json<StoredCard>(r.card), mode: r.mode as ItemMode, lastOutcome: r.last_outcome as Outcome | null, lastAttemptAt: r.last_attempt_at, attempts: r.attempts };
  }
  allStates(): Map<string, ProblemState> {
    return new Map(this.db.prepare('SELECT * FROM problem_state').all().map((r: any) => [r.problem_id, this.toState(r)]));
  }
  putState(s: ProblemState): void {
    this.db.prepare(`INSERT INTO problem_state(problem_id, card, mode, last_outcome, last_attempt_at, attempts) VALUES(?,?,?,?,?,?)
      ON CONFLICT(problem_id) DO UPDATE SET card=excluded.card, mode=excluded.mode, last_outcome=excluded.last_outcome,
      last_attempt_at=excluded.last_attempt_at, attempts=excluded.attempts`)
      .run(s.problemId, s.card ? JSON.stringify(s.card) : null, s.mode, s.lastOutcome, s.lastAttemptAt, s.attempts);
  }

  /**
   * Load the append-only learner evidence ledger in insertion order.
   * The core ledger owns semantic validation; SQLite owns durable storage.
   */
  getEvidenceLedger(): EvidenceLedger {
    const rows = this.db.prepare(`SELECT id, node_id, dimension, task_id, kind, outcome, assistance,
      confidence, quality, occurred_at, provenance_json FROM learner_evidence ORDER BY rowid`)
      .all() as Array<{
        id: string; node_id: string; dimension: LearnerEvidence['dimension']; task_id: string;
        kind: LearnerEvidence['kind']; outcome: LearnerEvidence['outcome']; assistance: LearnerEvidence['assistance'];
        confidence: number; quality: number | null; occurred_at: string; provenance_json: string;
      }>;
    return {
      version: 1,
      observations: rows.map((row) => ({
        id: row.id,
        nodeId: row.node_id,
        dimension: row.dimension,
        taskId: row.task_id,
        kind: row.kind,
        outcome: row.outcome,
        assistance: row.assistance,
        confidence: row.confidence,
        quality: row.quality,
        occurredAt: row.occurred_at,
        provenance: JSON.parse(row.provenance_json) as LearnerEvidence['provenance'],
      })),
    };
  }

  /** Append one observation, validating it against all previously persisted history. */
  appendEvidence(evidence: LearnerEvidence): EvidenceLedger {
    return this.appendEvidenceBatch([evidence]);
  }

  /** Append a batch inside an existing transaction, validating against all prior items. */
  private appendEvidenceBatchInTransaction(observations: LearnerEvidence[]): EvidenceLedger {
    let ledger = this.getEvidenceLedger();
    const insert = this.db.prepare(`INSERT INTO learner_evidence(
      id, node_id, dimension, task_id, kind, outcome, assistance, confidence, quality, occurred_at, provenance_json
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
    for (const evidence of observations) {
      ledger = recordEvidence(ledger, evidence);
      insert.run(
        evidence.id, evidence.nodeId, evidence.dimension, evidence.taskId, evidence.kind,
        evidence.outcome, evidence.assistance, evidence.confidence, evidence.quality,
        evidence.occurredAt, JSON.stringify(evidence.provenance),
      );
    }
    return ledger;
  }

  /** Atomically append a batch; any invalid item rolls the entire batch back. */
  appendEvidenceBatch(observations: LearnerEvidence[]): EvidenceLedger {
    const append = this.db.transaction((items: LearnerEvidence[]) => this.appendEvidenceBatchInTransaction(items));
    return append(observations);
  }

  /** Commit an attempt's terminal state and all derived evidence as one unit. */
  updateAttemptWithEvidence(attempt: AttemptRow, observations: LearnerEvidence[]): void {
    const commit = this.db.transaction((row: AttemptRow, items: LearnerEvidence[]) => {
      this.updateAttempt(row);
      this.appendEvidenceBatchInTransaction(items);
    });
    commit(attempt, observations);
  }

  allSkills(): Map<string, SkillState> {
    return new Map(this.db.prepare('SELECT * FROM skill_state').all().map((r: any) => [r.technique, { technique: r.technique, level: r.level, recent: JSON.parse(r.recent) } as SkillState]));
  }
  putSkill(s: SkillState): void {
    this.db.prepare('INSERT INTO skill_state(technique, level, recent) VALUES(?,?,?) ON CONFLICT(technique) DO UPDATE SET level=excluded.level, recent=excluded.recent')
      .run(s.technique, s.level, JSON.stringify(s.recent));
  }

  getSession(date: string): { queue: QueueItem[]; switched: boolean; mix?: SessionMixSummary } | null {
    const r: any = this.db.prepare('SELECT * FROM sessions WHERE date = ?').get(date);
    if (!r) return null;
    const mix = json<SessionMixSummary>(r.mix_json ?? null) ?? undefined;
    return { queue: JSON.parse(r.queue), switched: !!r.switched, ...(mix ? { mix } : {}) };
  }
  putSession(date: string, queue: QueueItem[], switched: boolean, mix?: SessionMixSummary): void {
    this.db.prepare('INSERT INTO sessions(date, queue, switched, mix_json) VALUES(?,?,?,?) ON CONFLICT(date) DO UPDATE SET queue=excluded.queue, switched=excluded.switched, mix_json=COALESCE(excluded.mix_json, sessions.mix_json)')
      .run(date, JSON.stringify(queue), switched ? 1 : 0, mix ? JSON.stringify(mix) : null);
  }

  private toAttempt(r: any): AttemptRow {
    return {
      id: r.id, problemId: r.problem_id, reviewOf: r.review_of, kind: r.kind, mode: r.mode, sessionDate: r.session_date,
      startedAt: r.started_at, lastProgressAt: r.last_progress_at, endedAt: r.ended_at, activeSeconds: r.active_seconds,
      hintLevel: r.hint_level as HintLevel, phase: r.phase as Phase, planTechnique: r.plan_technique, planText: r.plan_text,
      solutionText: r.solution_text, selfGrade: r.self_grade, verdict: json<Verdict>(r.verdict), verdictWithheld: r.verdict_withheld,
      outcome: r.outcome, errorType: r.error_type, disputed: !!r.disputed, calibration: r.calibration,
    };
  }
  insertAttempt(a: AttemptRow): void {
    this.db.prepare(`INSERT INTO attempts(id, problem_id, review_of, kind, mode, session_date, started_at, last_progress_at, ended_at, active_seconds,
      hint_level, phase, plan_technique, plan_text, solution_text, self_grade, verdict, verdict_withheld, outcome, error_type, disputed, calibration)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(a.id, a.problemId, a.reviewOf, a.kind, a.mode, a.sessionDate, a.startedAt, a.lastProgressAt, a.endedAt, a.activeSeconds,
        a.hintLevel, a.phase, a.planTechnique, a.planText, a.solutionText, a.selfGrade, a.verdict ? JSON.stringify(a.verdict) : null,
        a.verdictWithheld, a.outcome, a.errorType, a.disputed ? 1 : 0, a.calibration);
  }
  updateAttempt(a: AttemptRow): void {
    this.db.prepare(`UPDATE attempts SET last_progress_at=?, ended_at=?, active_seconds=?, hint_level=?, phase=?, plan_technique=?, plan_text=?,
      solution_text=?, self_grade=?, verdict=?, verdict_withheld=?, outcome=?, error_type=?, disputed=?, calibration=? WHERE id=?`)
      .run(a.lastProgressAt, a.endedAt, a.activeSeconds, a.hintLevel, a.phase, a.planTechnique, a.planText, a.solutionText, a.selfGrade,
        a.verdict ? JSON.stringify(a.verdict) : null, a.verdictWithheld, a.outcome, a.errorType, a.disputed ? 1 : 0, a.calibration, a.id);
  }
  lastFinishedAttemptForProblem(problemId: string): AttemptRow | null {
    const row = this.db.prepare("SELECT * FROM attempts WHERE problem_id = ? AND phase = 'done' ORDER BY ended_at DESC LIMIT 1").get(problemId);
    return row ? this.toAttempt(row) : null;
  }
  getAttempt(id: string): AttemptRow | null {
    const r = this.db.prepare('SELECT * FROM attempts WHERE id = ?').get(id);
    return r ? this.toAttempt(r) : null;
  }
  attemptsOn(date: string): AttemptRow[] {
    return this.db.prepare('SELECT * FROM attempts WHERE session_date = ? ORDER BY started_at').all(date).map((r) => this.toAttempt(r));
  }
  recentFinished(limit: number): AttemptRow[] {
    return this.db.prepare('SELECT * FROM attempts WHERE phase = ? ORDER BY ended_at DESC LIMIT ?').all('done', limit).map((r) => this.toAttempt(r)).reverse();
  }

  addMessage(attemptId: string, m: ChatMessage): void {
    this.db.prepare('INSERT INTO messages(attempt_id, role, content, ts) VALUES(?,?,?,?)').run(attemptId, m.role, m.content, m.ts);
  }
  messages(attemptId: string): ChatMessage[] {
    return this.db.prepare('SELECT role, content, ts FROM messages WHERE attempt_id = ? ORDER BY id').all(attemptId)
      .map((r: any) => ({ role: r.role, content: r.content, ts: r.ts }));
  }
}
