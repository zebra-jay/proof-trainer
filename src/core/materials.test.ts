import { describe, expect, it } from 'vitest';
import { activateSlice, MAX_ACTIVE_SLICES, retireSlice, type MaterialSlice } from './materials';

const slices = (statuses: MaterialSlice['status'][]): MaterialSlice[] =>
  statuses.map((status, i) => ({ id: String(i + 1), book: 'Artin, Algebra', section: `§${i + 1}`, status }));

describe('material slice limits', () => {
  it('allows activation below the global cap', () => {
    const before = slices(['active', 'active', 'queued']);
    const result = activateSlice(before, '3');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.slices.map((s) => s.status)).toEqual(['active', 'active', 'active']);
  });

  it('refuses a fourth active slice', () => {
    const before = slices(['active', 'active', 'active', 'queued']);
    const result = activateSlice(before, '4');
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining(String(MAX_ACTIVE_SLICES)) });
    expect(before[3].status).toBe('queued');
  });

  it('does not mutate the input when activation succeeds', () => {
    const before = slices(['active', 'queued']);
    const result = activateSlice(before, '2');
    expect(result.ok).toBe(true);
    expect(before[1].status).toBe('queued');
  });

  it('treats activating an already active slice as idempotent', () => {
    const before = slices(['active', 'active', 'active']);
    const result = activateSlice(before, '2');
    expect(result).toMatchObject({ ok: true });
  });

  it('does not activate stable or retired slices', () => {
    expect(activateSlice(slices(['stable']), '1')).toMatchObject({ ok: false });
    expect(activateSlice(slices(['retired']), '1')).toMatchObject({ ok: false });
  });

  it('retires active and stable slices, freeing an active slot', () => {
    const before = slices(['active', 'active', 'active', 'queued']);
    const retired = retireSlice(before, '1');
    expect(retired.ok).toBe(true);
    if (retired.ok) {
      expect(retired.slices[0].status).toBe('retired');
      expect(activateSlice(retired.slices, '4')).toMatchObject({ ok: true });
    }
  });

  it('does not retire queued material or mutate on failure', () => {
    const before = slices(['queued']);
    expect(retireSlice(before, '1')).toMatchObject({ ok: false });
    expect(before[0].status).toBe('queued');
  });

  it('returns a useful error for unknown slice ids', () => {
    expect(activateSlice([], 'missing')).toMatchObject({ ok: false, reason: 'Slice not found.' });
    expect(retireSlice([], 'missing')).toMatchObject({ ok: false, reason: 'Slice not found.' });
  });
});
