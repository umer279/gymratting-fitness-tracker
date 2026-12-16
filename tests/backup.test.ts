import { describe, expect, it } from 'vitest';
import { buildBackup, parseBackup, rowsToRestore } from '../lib/backup';
import { ExerciseCategory, ExerciseType } from '../types';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ex = (n: number) => ({ id: id(n), user_id: 'u', name: `E${n}`, category: ExerciseCategory.CHEST, exerciseType: ExerciseType.STRENGTH });
const plan = (n: number) => ({ id: id(n), user_id: 'u', name: `P${n}`, exercises: [] });
const hist = (n: number, strava?: number) => ({ id: id(n), user_id: 'u', planName: 'x', planId: null, date: '2026-01-01T00:00:00Z', duration: 60, exercises: [], strava_activity_id: strava ?? null });

describe('backup', () => {
  it('round-trips through JSON', () => {
    const data = { exercises: [ex(1)], plans: [plan(2)], history: [hist(3)] };
    const parsed = parseBackup(JSON.stringify(buildBackup(data, new Date('2026-05-01T00:00:00Z'))));
    expect(parsed.exportedAt).toBe('2026-05-01T00:00:00.000Z');
    expect(parsed.exercises).toEqual(data.exercises);
    expect(parsed.plans).toEqual(data.plans);
    expect(parsed.history).toEqual(data.history);
  });

  it('rejects files that are not a backup', () => {
    expect(() => parseBackup('nope')).toThrow('not_json');
    expect(() => parseBackup('{"app":"other"}')).toThrow('not_backup');
    expect(() => parseBackup('{"app":"gymratting","version":99}')).toThrow('newer_version');
  });

  it('drops malformed rows', () => {
    const parsed = parseBackup(JSON.stringify({ app: 'gymratting', version: 1, exercises: [ex(1), { id: 'bad', name: 'x' }, null], plans: 'x', history: [hist(2)] }));
    expect(parsed.exercises).toHaveLength(1);
    expect(parsed.plans).toEqual([]);
    expect(parsed.history).toHaveLength(1);
  });

  it('restores only what the account is missing', () => {
    const backup = parseBackup(JSON.stringify(buildBackup({ exercises: [ex(1), ex(2)], plans: [plan(3)], history: [hist(4), hist(5, 77), hist(6)] })));
    const current = { exercises: [ex(1)], plans: [plan(3)], history: [hist(4), hist(9, 77)] };
    const rows = rowsToRestore(backup, current);
    expect(rows.exercises.map(e => e.id)).toEqual([id(2)]);
    expect(rows.plans).toEqual([]);
    // hist(5) is a Strava run already imported under another id.
    expect(rows.history.map(h => h.id)).toEqual([id(6)]);
  });
});
