import type { Problem } from '../shared/types';

export type CorpusAdmissionStatus = 'qualified' | 'candidate' | 'blocked';

export interface CorpusAdmissionDecision {
  status: CorpusAdmissionStatus;
  reasons: string[];
}

/**
 * The qualified core is intentionally stricter than "a solution string exists".
 * Legacy solutions, AI-generated material, and source text without licensing and
 * independent verification remain visible as candidates but cannot be scheduled as qualified core material.
 */
export function assessCorpusAdmission(
  problem: Pick<Problem, 'solution' | 'solutionProvenance' | 'independentVerification'>,
): CorpusAdmissionDecision {
  const reasons: string[] = [];
  const solution = problem.solution?.trim();
  const source = problem.solutionProvenance;
  const verification = problem.independentVerification;

  if (!solution) reasons.push('No reference solution is available.');
  if (!source) reasons.push('No explicit author-solution provenance is recorded.');
  if (source) {
    const hasText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
    if (source.sourceType !== 'author_published') {
      reasons.push('The recorded solution is not identified as an author-published solution.');
    }
    if (!hasText(source.author)) reasons.push('The solution author is missing.');
    if (!hasText(source.workTitle)) reasons.push('The source work title is missing.');
    if (!hasText(source.editionOrVersion)) reasons.push('The source edition or version is missing.');
    if (!hasText(source.exerciseNumber)) reasons.push('The source exercise identifier is missing.');
    if (!(hasText(source.page) || hasText(source.section) || hasText(source.sourceLocation))) {
      reasons.push('A page, section, or source location is required.');
    }
    if (!['public_domain', 'open_license', 'permission_granted', 'user_owned', 'unknown', 'restricted'].includes(source.permissionStatus)) {
      reasons.push('The source permission status is missing or invalid.');
    } else if (source.permissionStatus === 'restricted') {
      reasons.push('The source is marked as restricted.');
    } else if (source.permissionStatus === 'unknown') {
      reasons.push('Copyright or permission status is unknown.');
    } else if (source.permissionStatus === 'open_license' && !hasText(source.licenseName)) {
      reasons.push('The open-license name is missing.');
    } else if (source.permissionStatus === 'permission_granted' && !hasText(source.permissionReference)) {
      reasons.push('Evidence of permission is missing.');
    }
  }

  if (!verification || verification.status === 'not_reviewed') {
    reasons.push('The solution has not been independently verified.');
  } else if (verification.status === 'discrepancy' || verification.status === 'rejected') {
    reasons.push('Independent review found a discrepancy or rejected the solution.');
  } else if (verification.status === 'verified') {
    if (typeof verification.verifier !== 'string' || !verification.verifier.trim()) reasons.push('The independent verifier is not identified.');
    if (typeof verification.verifiedAt !== 'string' || !Number.isFinite(Date.parse(verification.verifiedAt))) {
      reasons.push('The independent verification timestamp is missing or invalid.');
    }
  } else {
    reasons.push('The independent verification status is missing or invalid.');
  }

  const hardBlock = source?.permissionStatus === 'restricted' ||
    verification?.status === 'discrepancy' ||
    verification?.status === 'rejected';
  if (hardBlock) return { status: 'blocked', reasons };
  return reasons.length === 0
    ? { status: 'qualified', reasons: ['Author solution provenance, permission, and independent verification are complete.'] }
    : { status: 'candidate', reasons };
}
