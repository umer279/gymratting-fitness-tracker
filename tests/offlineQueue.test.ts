import { beforeEach, describe, expect, it } from 'vitest';
import { addPending, mergePending, readPending, removePending } from '../lib/offlineQueue';
import { WorkoutHistory } from '../types';

const store = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

const w = (id: string, date: string, user_id = 'u'): WorkoutHistory => ({ id, user_id, planName: 'x', planId: null, date, duration: 1, exercises: [] });

describe('offline queue', () => {
  beforeEach(() => store.clear());

  it('keeps workouts per user and removes sent ones', () => {
    addPending(w('a', '2026-01-01'));
    addPending(w('b', '2026-01-02'));
    addPending(w('c', '2026-01-03', 'other'));
    addPending(w('a', '2026-01-01')); // same id again: stored once
    expect(readPending('u').map(x => x.id)).toEqual(['b', 'a']);
    removePending(['a', 'b']);
    expect(readPending('u')).toEqual([]);
    expect(readPending('other')).toHaveLength(1);
  });

  it('survives a corrupted store', () => {
    store.set('gymratting_pending_workouts', '{broken');
    expect(readPending('u')).toEqual([]);
  });

  it('merges pending workouts the server does not have yet, newest first', () => {
    const merged = mergePending([w('a', '2026-01-01'), w('b', '2026-01-05')], [w('b', '2026-01-05'), w('c', '2026-01-03')]);
    expect(merged.map(x => x.id)).toEqual(['b', 'c', 'a']);
  });
});
