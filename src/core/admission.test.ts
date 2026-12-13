import { describe, expect, it } from 'vitest';
import { assessCorpusAdmission } from './admission';
import type { Problem } from '../shared/types';

const complete = (): Pick<Problem, 'solution' | 'solutionProvenance' | 'independentVerification'> => ({
  solution: 'Author proof.',
  solutionProvenance: {
    sourceType: 'author_published',
    author: 'A. N. Author',
    workTitle: 'A Textbook of Algebra',
    editionOrVersion: '2nd edition',
    exerciseNumber: '3.4',
    page: '87',
    permissionStatus: 'open_license',
    licenseName: 'CC BY 4.0',
  },
  independentVerification: {
    status: 'verified',
    verifier: 'Independent reviewer',
    verifiedAt: '2026-12-13T10:00:00Z',
  },
});

describe('qualified corpus admission', () => {
  it('qualifies only complete author-source, permission, and independent-review records', () => {
    expect(assessCorpusAdmission(complete()).status).toBe('qualified');
  });

  it('keeps legacy solution strings as candidates rather than assuming authorship', () => {
    const decision = assessCorpusAdmission({
      solution: 'Legacy reference solution.',
      solutionProvenance: null,
      independentVerification: null,
    });
    expect(decision.status).toBe('candidate');
    expect(decision.reasons.join(' ')).toContain('author-solution provenance');
  });

  it('does not qualify instructor-provided or user-supplied solutions as author-published', () => {
    const problem = complete();
    problem.solutionProvenance = { ...problem.solutionProvenance!, sourceType: 'instructor_provided' };
    expect(assessCorpusAdmission(problem).status).toBe('candidate');
  });

  it('blocks restricted sources and rejected or discrepant verification', () => {
    const restricted = complete();
    restricted.solutionProvenance = { ...restricted.solutionProvenance!, permissionStatus: 'restricted' };
    expect(assessCorpusAdmission(restricted).status).toBe('blocked');

    const rejected = complete();
    rejected.independentVerification = { status: 'rejected', verifier: 'Reviewer', verifiedAt: '2026-12-13T10:00:00Z' };
    expect(assessCorpusAdmission(rejected).status).toBe('blocked');
  });

  it('keeps unknown permission, unreviewed solutions, and incomplete provenance as candidates', () => {
    const unknown = complete();
    unknown.solutionProvenance = { ...unknown.solutionProvenance!, permissionStatus: 'unknown' };
    expect(assessCorpusAdmission(unknown).status).toBe('candidate');

    const unreviewed = complete();
    unreviewed.independentVerification = { status: 'not_reviewed' };
    expect(assessCorpusAdmission(unreviewed).status).toBe('candidate');

    const incomplete = complete();
    incomplete.solutionProvenance = { ...incomplete.solutionProvenance!, editionOrVersion: '' };
    expect(assessCorpusAdmission(incomplete).reasons.join(' ')).toContain('edition or version');
  });

  it('requires a license name or permission reference when those statuses are selected', () => {
    const noLicense = complete();
    noLicense.solutionProvenance = { ...noLicense.solutionProvenance!, licenseName: '' };
    expect(assessCorpusAdmission(noLicense).status).toBe('candidate');

    const noPermission = complete();
    noPermission.solutionProvenance = {
      ...noPermission.solutionProvenance!,
      permissionStatus: 'permission_granted',
      permissionReference: '',
    };
    expect(assessCorpusAdmission(noPermission).status).toBe('candidate');
  });
});
