import { describe, expect, it } from 'vitest';
import type { ArgumentType, ExerciseFormat } from '../shared/types';
import {
  parseAndProjectCorpusReviewDocument,
  projectCorpusReviewDocument,
  type CorpusReviewDocument,
  type ReviewEstimate,
} from './corpus-review-adapter';

function estimate<T>(value: T | null, source: ReviewEstimate<T>['source'] = value === null ? 'unknown' : 'model_estimate'): ReviewEstimate<T> {
  return {
    value,
    confidence: value === null ? null : 0.82,
    rationale: value === null ? 'Not established by the source.' : 'Estimate based on the located exercise and solution.',
    evidenceRefs: value === null ? [] : ['PDF p. 42, Exercise 3'],
    source,
  };
}

function document(): CorpusReviewDocument {
  return {
    format: 'proof-trainer-corpus-review',
    version: 2,
    source: {
      sourceId: 'artin-2e',
      kind: 'textbook',
      author: 'Michael Artin',
      title: 'Algebra',
      editionOrVersion: '2nd edition',
      publisher: 'Pearson',
      publicationYear: '2011',
      sourceReference: 'Chapter 2, exercise set',
      rightsStatus: 'user_owned',
      extractionMethod: 'text_layer',
    },
    contextSources: [{
      sourceId: 'artin-2e',
      kind: 'earlier_section',
      locator: '§2.3',
      purpose: 'Definitions used in the exercise.',
    }],
    reviewRun: {
      model: 'review-model',
      modelVersion: '1',
      reviewedAt: '2026-12-13T12:00:00Z',
      promptVersion: 'corpus-review-v1',
    },
    problems: [{
      problemId: 'artin-2e-ch2-e3',
      number: 'E3',
      subpart: null,
      statement: 'Prove that the intersection of two subgroups is a subgroup.',
      statementLocator: 'PDF p. 42, Chapter 2 Exercises, E3',
      solution: 'Apply the subgroup criterion to the intersection.',
      solutionLocator: 'PDF p. 42, author solution',
      solutionSource: {
        sourceType: 'author_published',
        author: 'Michael Artin',
        workTitle: 'Algebra',
        editionOrVersion: '2nd edition',
        exerciseNumber: 'E3',
        page: '42',
        section: 'Chapter 2 exercises',
        sourceLocation: 'PDF p. 42',
        permissionStatus: 'user_owned',
        licenseName: null,
        permissionReference: null,
      },
      independentVerification: {
        status: 'not_reviewed',
        verifierKind: 'none',
        verifier: null,
        verifiedAt: null,
        method: 'none',
        evidenceRefs: [],
        note: 'No independent check has been recorded.',
      },
      extractionNotes: ['Statement transcribed from the page image and text layer checked.'],
      profile: {
        format: estimate<ExerciseFormat>('full_proof'),
        overallDifficulty: estimate(85),
        argumentCount: estimate(4),
        reasoningDepth: estimate(62),
        concretePrerequisites: [{
          label: 'subgroup definition',
          rationale: 'Used directly in closure and inverse checks.',
          confidence: 0.9,
          evidenceRefs: ['PDF p. 42'],
        }],
        softPrerequisites: [{
          label: 'set intersection',
          rationale: 'Useful background, not a hard prerequisite edge.',
          confidence: 0.7,
          evidenceRefs: ['PDF p. 42'],
        }],
        abstractionLevel: estimate(0.7),
        strategicDemand: estimate(0.6),
        technicalDemand: estimate(0.35),
        proofComplexity: estimate(0.5),
        estimatedEffortMinutes: estimate(25),
        transferPotential: estimate(0.8),
        topicLabels: estimate<string[]>(['group theory']),
        conceptLabels: estimate<string[]>(['subgroups']),
        skillLabels: estimate<string[]>(['subgroup criterion']),
        theoremLabels: estimate<string[]>(['subgroup test']),
        techniqueLabels: estimate<string[]>(['closure and inverse argument']),
        argumentTypes: estimate<ArgumentType[]>(['direct', 'contradiction']),
      },
      solutionAssessment: {
        status: 'appears_valid',
        reviewerKind: 'model',
        reviewer: 'review-model',
        rationale: 'No obvious gap detected; requires independent verification.',
        issues: [],
      },
      teaching: {
        pedagogicalRole: estimate<string>('core proof pattern'),
        centralIdea: 'Use closure and inverse closure inherited by the intersection.',
        proofMap: 'Goal → arbitrary element → closure → inverse → identity/nonempty.',
        recognitionCue: 'An intersection is a candidate for preserving shared closure properties.',
        commonTraps: ['Forgetting non-emptiness.'],
        reusableTools: ['Subgroup criterion.'],
      },
      duplicateCandidates: [],
      reviewFlags: ['Check whether the source includes an explicit non-emptiness condition.'],
    }],
  };
}

describe('corpus-review adapter', () => {
  it('maps per-axis estimates while preserving evidence references and provenance', () => {
    const [projection] = projectCorpusReviewDocument(document());
    expect(projection.profileVector.argumentCount).toMatchObject({
      value: 4, confidence: 0.82, source: 'model_estimate',
      evidenceRefs: ['PDF p. 42, Exercise 3'], sourceRef: 'PDF p. 42, Exercise 3',
    });
    expect(projection.profileVector.strategicDemand.value).toBe(0.6);
    expect(projection.profileVector.transferPotential.value).toBe(0.8);
    expect(projection.profileVector.argumentTypes.value).toEqual(['direct', 'contradiction']);
    expect(projection.formatSuggestion.value).toBe('full_proof');
    expect(projection.overallDifficulty.value).toBe(85);
    expect(projection.reviewRun.model).toBe('review-model');
  });

  it('keeps free-text labels and prerequisites out of canonical tags and graph edges', () => {
    const [projection] = projectCorpusReviewDocument(document());
    expect(projection.candidateLabels.topics.value).toEqual(['group theory']);
    expect(projection.candidateLabels.concepts.value).toEqual(['subgroups']);
    expect(projection.candidateLabels.techniques.value).toEqual(['closure and inverse argument']);
    expect(projection.candidatePrerequisites.concrete[0].label).toBe('subgroup definition');
    expect(projection.candidatePrerequisites.soft[0].label).toBe('set intersection');
    expect(projection.profileVector.concretePrerequisites.value).toBeNull();
    expect(projection.profileVector.softPrerequisites.value).toBeNull();
    expect(projection.profileVector.legacyPrerequisiteLabels.value).toBeNull();
  });

  it('does not infer scalar difficulty into unknown vector axes', () => {
    const input = document();
    input.problems[0].profile.argumentCount = estimate<number>(null);
    input.problems[0].profile.reasoningDepth = estimate<number>(null);
    const [projection] = projectCorpusReviewDocument(input);
    expect(projection.overallDifficulty.value).toBe(85);
    expect(projection.profileVector.argumentCount.value).toBeNull();
    expect(projection.profileVector.reasoningDepth.value).toBeNull();
  });

  it('keeps a model appears-valid assessment separate from explicit independent verification', () => {
    const [projection] = projectCorpusReviewDocument(document());
    expect(projection.solutionAssessment.status).toBe('appears_valid');
    expect(projection.solutionProvenance?.sourceType).toBe('author_published');
    expect(projection.independentVerification).toMatchObject({
      status: 'not_reviewed', verifierKind: 'none', method: 'none',
    });
    expect(projection.admission.status).toBe('candidate');
    expect(projection.admission.reasons).toContain('The solution has not been independently verified.');
  });

  it('does not treat a human appears-valid assessment as independent verification', () => {
    const input = document();
    input.problems[0].solutionAssessment.reviewerKind = 'human';
    input.problems[0].solutionAssessment.reviewer = 'Human reviewer';
    expect(projectCorpusReviewDocument(input)[0].admission.status).toBe('candidate');
    expect(projectCorpusReviewDocument(input)[0].independentVerification.status).toBe('not_reviewed');
  });

  it('qualifies only an author-published solution with supported rights and explicit human verification', () => {
    const input = document();
    input.problems[0].independentVerification = {
      status: 'verified',
      verifierKind: 'human',
      verifier: 'Independent Reviewer',
      verifiedAt: '2026-12-13T13:00:00Z',
      method: 'independent_redo',
      evidenceRefs: ['independent rederivation record 1'],
      note: 'Re-derived the argument independently.',
    };
    const [projection] = projectCorpusReviewDocument(input);
    expect(projection.admission.status).toBe('qualified');
    expect(projection.solutionProvenance).toMatchObject({
      sourceType: 'author_published', author: 'Michael Artin', exerciseNumber: 'E3',
      permissionStatus: 'user_owned', sourceLocation: 'PDF p. 42',
    });
    expect(projection.independentVerification).toMatchObject({
      status: 'verified', verifier: 'Independent Reviewer', method: 'independent_redo',
      evidenceRefs: ['independent rederivation record 1'],
    });
  });

  it('keeps instructor-provided or user-supplied solutions candidate-only', () => {
    const instructor = document();
    instructor.problems[0].solutionSource!.sourceType = 'instructor_provided';
    instructor.problems[0].independentVerification = {
      status: 'verified', verifierKind: 'human', verifier: 'Reviewer',
      verifiedAt: '2026-12-13T13:00:00Z', method: 'independent_redo',
      evidenceRefs: ['review record'], note: 'Checked independently.',
    };
    expect(projectCorpusReviewDocument(instructor)[0].admission.status).toBe('candidate');
  });

  it('blocks restricted solution sources and rejects locators without a solution', () => {
    const restrictedSolution = document();
    restrictedSolution.problems[0].solutionSource!.permissionStatus = 'restricted';
    expect(projectCorpusReviewDocument(restrictedSolution)[0].admission.status).toBe('blocked');

    const noSolutionWithLocator = document();
    noSolutionWithLocator.problems[0].solution = null;
    noSolutionWithLocator.problems[0].solutionSource = null;
    expect(() => projectCorpusReviewDocument(noSolutionWithLocator)).toThrow(/solutionLocator must be null/);
  });

  it('requires source identity when a solution is supplied and human evidence when verified', () => {
    const missingSource = document();
    missingSource.problems[0].solutionSource = null;
    expect(() => projectCorpusReviewDocument(missingSource)).toThrow(/solutionSource must identify/);

    const modelVerifier = document();
    modelVerifier.problems[0].independentVerification = {
      status: 'verified', verifierKind: 'none', verifier: null, verifiedAt: null,
      method: 'none', evidenceRefs: [], note: 'Model says valid.',
    };
    expect(() => projectCorpusReviewDocument(modelVerifier)).toThrow(/named human verifier/);
  });

  it('blocks restricted sources but keeps unknown rights as candidate-only', () => {
    const restricted = document();
    restricted.source.rightsStatus = 'restricted';
    expect(projectCorpusReviewDocument(restricted)[0].admission.status).toBe('blocked');

    const unknown = document();
    unknown.source.rightsStatus = 'unknown';
    expect(projectCorpusReviewDocument(unknown)[0].admission.status).toBe('candidate');
    expect(projectCorpusReviewDocument(unknown)[0].admission.reasons).toContain('Problem-statement source rights status is unknown.');
  });

  it('requires explicit unknown estimates and rejects malformed evidence references', () => {
    const badUnknown = document();
    badUnknown.problems[0].profile.argumentCount = {
      ...estimate<number>(null), confidence: 0.5,
    };
    expect(() => projectCorpusReviewDocument(badUnknown)).toThrow(/unknown estimates must have null confidence/);

    const badRefs = document();
    badRefs.problems[0].profile.strategicDemand.evidenceRefs = ['PDF p. 42', '   '];
    expect(() => projectCorpusReviewDocument(badRefs)).toThrow(/evidenceRefs/);
  });

  it('rejects duplicate problem IDs and invalid source kinds', () => {
    const duplicate = document();
    duplicate.problems.push({ ...duplicate.problems[0], number: 'E4' });
    expect(() => projectCorpusReviewDocument(duplicate)).toThrow(/Duplicate problemId/);

    const badSource = document();
    (badSource.source as { kind: string }).kind = 'webpage_guess';
    expect(() => projectCorpusReviewDocument(badSource)).toThrow(/source.kind/);
  });

  it('reads legacy v1 records as candidate-only when provenance fields are absent', () => {
    const legacy = document();
    legacy.version = 1;
    delete (legacy.problems[0] as Partial<typeof legacy.problems[0]>).solutionSource;
    delete (legacy.problems[0] as Partial<typeof legacy.problems[0]>).independentVerification;
    const [projection] = projectCorpusReviewDocument(legacy);
    expect(projection.solutionProvenance).toBeNull();
    expect(projection.independentVerification.status).toBe('not_reviewed');
    expect(projection.admission.status).toBe('candidate');
  });

  it('parses JSON and reports malformed files without partial projections', () => {
    expect(() => parseAndProjectCorpusReviewDocument('{')).toThrow(/valid JSON/);
    const raw = JSON.stringify(document());
    expect(parseAndProjectCorpusReviewDocument(raw)).toHaveLength(1);
  });
});
