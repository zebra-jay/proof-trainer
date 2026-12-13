import { describe, expect, it } from 'vitest';
import { SUBJECT_PRESETS } from '../shared/subjects';
import { parseProblemFile } from './problem-file';

const pack = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  format: 'proof-trainer-problems',
  version: 1,
  book: 'Linear Algebra Done Right',
  subjectId: 'linear_algebra',
  section: 'Vector spaces',
  problems: [{
    number: '1.1',
    statement: 'Prove that the zero vector is unique.',
    solution: 'Suppose 0 and 0\' are additive identities...',
    techniques: ['la_vector_spaces'],
    profile: {
      difficulty: 18, solutionSteps: 3, solutionWords: 42, argumentTypes: ['direct'],
      theorems: ['Uniqueness of additive identity'], skills: ['Use vector-space axioms'],
      prerequisites: ['Field operations'], confidence: 'high', rationale: 'A direct axiom check.',
    },
  }],
  ...overrides,
});

describe('offline problem file', () => {
  it('parses a valid pack and maps global difficulty to the scheduler scale', () => {
    const parsed = parseProblemFile(pack(), SUBJECT_PRESETS);
    expect(parsed.book).toBe('Linear Algebra Done Right');
    expect(parsed.problems[0].difficulty).toBe(1);
    expect(parsed.problems[0].profile?.solutionSteps).toBe(3);
    expect(parsed.problems[0].profile?.theorems).toContain('Uniqueness of additive identity');
  });

  it('accepts optional format, topics and templateGroup while keeping older packs valid', () => {
    const extended = JSON.parse(pack());
    extended.problems[0].format = 'example_counterexample';
    extended.problems[0].topics = ['vector_space_axioms', 'additive_identity'];
    extended.problems[0].templateGroup = 'zero_vector_unique';
    const parsed = parseProblemFile(JSON.stringify(extended), SUBJECT_PRESETS);
    expect(parsed.problems[0].format).toBe('example_counterexample');
    expect(parsed.problems[0].topics).toEqual(['vector_space_axioms', 'additive_identity']);
    expect(parsed.problems[0].templateGroup).toBe('zero_vector_unique');

    const badFormat = JSON.parse(pack());
    badFormat.problems[0].format = 'lecture_quiz';
    expect(() => parseProblemFile(JSON.stringify(badFormat), SUBJECT_PRESETS)).toThrow(/format is invalid/);
  });

  it('rejects unsupported versions and unknown subjects', () => {
    expect(() => parseProblemFile(pack({ version: 2 }), SUBJECT_PRESETS)).toThrow(/Unsupported file format/);
    expect(() => parseProblemFile(pack({ subjectId: 'not-a-subject' }), SUBJECT_PRESETS)).toThrow(/Unknown subject/);
  });

  it('rejects techniques from a different subject and duplicate exercise numbers', () => {
    const crossSubject = JSON.parse(pack());
    crossSubject.problems[0].techniques = ['subgroup_test'];
    expect(() => parseProblemFile(JSON.stringify(crossSubject), SUBJECT_PRESETS)).toThrow(/belonging to Linear algebra/);
    const duplicate = JSON.parse(pack());
    duplicate.problems.push({ ...duplicate.problems[0], number: '1.1.' });
    expect(() => parseProblemFile(JSON.stringify(duplicate), SUBJECT_PRESETS)).toThrow(/duplicated/);
  });

  it('rejects unknown argument types and non-string theorem names', () => {
    const unknownArgument = JSON.parse(pack());
    unknownArgument.problems[0].profile.argumentTypes = ['made_up_argument'];
    expect(() => parseProblemFile(JSON.stringify(unknownArgument), SUBJECT_PRESETS)).toThrow(/profile is missing or invalid/);
    const invalidTheorem = JSON.parse(pack());
    invalidTheorem.problems[0].profile.theorems = [42];
    expect(() => parseProblemFile(JSON.stringify(invalidTheorem), SUBJECT_PRESETS)).toThrow(/profile is missing or invalid/);
  });
  it('rejects profiles that omit confidence and solutions that omit the explicit null marker', () => {
    const missingConfidence = JSON.parse(pack());
    delete missingConfidence.problems[0].profile.confidence;
    expect(() => parseProblemFile(JSON.stringify(missingConfidence), SUBJECT_PRESETS)).toThrow(/profile is missing or invalid/);
    const missingSolution = JSON.parse(pack());
    delete missingSolution.problems[0].solution;
    expect(() => parseProblemFile(JSON.stringify(missingSolution), SUBJECT_PRESETS)).toThrow(/solution must be present/);
  });
  it('rejects missing or malformed profiles instead of silently downgrading them', () => {
    const invalid = JSON.parse(pack());
    delete invalid.problems[0].profile;
    expect(() => parseProblemFile(JSON.stringify(invalid), SUBJECT_PRESETS)).toThrow(/profile is missing or invalid/);
  });

  it('preserves explicit author provenance, independent verification, and separate assistance records', () => {
    const extended = JSON.parse(pack());
    extended.problems[0].solutionProvenance = {
      sourceType: 'author_published',
      author: 'A. N. Author',
      workTitle: 'A Textbook of Algebra',
      editionOrVersion: '2nd edition',
      exerciseNumber: '1.1',
      page: '12',
      permissionStatus: 'open_license',
      licenseName: 'CC BY 4.0',
    };
    extended.problems[0].independentVerification = {
      status: 'verified',
      verifier: 'Independent reviewer',
      verifiedAt: '2026-12-13T10:00:00Z',
    };
    extended.problems[0].solutionAssistance = [{
      id: 'hint-1', kind: 'hint', origin: 'ai', content: 'Try the identity axiom.',
      createdAt: '2026-12-13T10:01:00Z', model: 'example-model',
    }];
    const parsed = parseProblemFile(JSON.stringify(extended), SUBJECT_PRESETS);
    expect(parsed.problems[0].solutionProvenance?.author).toBe('A. N. Author');
    expect(parsed.problems[0].independentVerification?.status).toBe('verified');
    expect(parsed.problems[0].solutionAssistance?.[0].origin).toBe('ai');
  });

  it('rejects author provenance without a source identity or permission evidence', () => {
    const missingAuthor = JSON.parse(pack());
    missingAuthor.problems[0].solutionProvenance = {
      sourceType: 'author_published', author: '', workTitle: 'Book', editionOrVersion: '1',
      exerciseNumber: '1', permissionStatus: 'public_domain',
    };
    expect(() => parseProblemFile(JSON.stringify(missingAuthor), SUBJECT_PRESETS)).toThrow(/solutionProvenance/);

    const noLicense = JSON.parse(pack());
    noLicense.problems[0].solutionProvenance = {
      sourceType: 'author_published', author: 'Author', workTitle: 'Book', editionOrVersion: '1',
      exerciseNumber: '1', permissionStatus: 'open_license',
    };
    expect(() => parseProblemFile(JSON.stringify(noLicense), SUBJECT_PRESETS)).toThrow(/licenseName/);
  });

  it('requires a solution for provenance and a verifier for verified status', () => {
    const noSolution = JSON.parse(pack());
    noSolution.problems[0].solution = null;
    noSolution.problems[0].solutionProvenance = {
      sourceType: 'author_published', author: 'Author', workTitle: 'Book', editionOrVersion: '1',
      exerciseNumber: '1', page: '3', permissionStatus: 'public_domain',
    };
    expect(() => parseProblemFile(JSON.stringify(noSolution), SUBJECT_PRESETS)).toThrow(/requires a non-empty solution/);

    const noVerifier = JSON.parse(pack());
    noVerifier.problems[0].independentVerification = { status: 'verified', verifiedAt: '2026-12-13T10:00:00Z' };
    expect(() => parseProblemFile(JSON.stringify(noVerifier), SUBJECT_PRESETS)).toThrow(/requires a verifier/);
  });

});
