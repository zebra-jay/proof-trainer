/**
 * Pure rules for controlling how much textbook material is active.
 *
 * Persistence and the evidence that makes a slice "stable" belong to the
 * trainer/store layer. This module owns the invariant that no more than
 * MAX_ACTIVE_SLICES may be active at once.
 */
export const MAX_ACTIVE_SLICES = 3;

export type SliceStatus = 'queued' | 'active' | 'stable' | 'retired';

export interface MaterialSlice {
  id: string;
  book: string;
  section: string;
  status: SliceStatus;
}

export type SliceTransition =
  | { ok: true; slices: MaterialSlice[] }
  | { ok: false; reason: string };

/** Activate a queued slice, refusing to exceed the global active-material cap. */
export function activateSlice(slices: MaterialSlice[], id: string): SliceTransition {
  const index = slices.findIndex((slice) => slice.id === id);
  if (index < 0) return { ok: false, reason: 'Slice not found.' };

  const target = slices[index];
  if (target.status === 'active') return { ok: true, slices: [...slices] };
  if (target.status !== 'queued') {
    return { ok: false, reason: 'Only queued slices can be activated.' };
  }

  const activeCount = slices.filter((slice) => slice.status === 'active').length;
  if (activeCount >= MAX_ACTIVE_SLICES) {
    return {
      ok: false,
      reason: `At most ${MAX_ACTIVE_SLICES} slices can be active at once. Stabilize or retire an active slice first.`,
    };
  }

  const next = [...slices];
  next[index] = { ...target, status: 'active' };
  return { ok: true, slices: next };
}

/** Retire an active or stable slice without mutating the caller's collection. */
export function retireSlice(slices: MaterialSlice[], id: string): SliceTransition {
  const index = slices.findIndex((slice) => slice.id === id);
  if (index < 0) return { ok: false, reason: 'Slice not found.' };

  const target = slices[index];
  if (target.status === 'retired') return { ok: true, slices: [...slices] };
  if (target.status === 'queued') {
    return { ok: false, reason: 'A queued slice cannot be retired as active material.' };
  }

  const next = [...slices];
  next[index] = { ...target, status: 'retired' };
  return { ok: true, slices: next };
}
