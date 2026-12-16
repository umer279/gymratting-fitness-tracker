import { describe, expect, it } from 'vitest';
import { parseRepRange, suggestProgression, weightIncrement } from '../lib/progression';

const s = (weight: number, reps: number, isWarmup = false) => ({ weight, reps, isWarmup });

describe('parseRepRange', () => {
  it('reads ranges and single numbers', () => {
    expect(parseRepRange('8-10')).toEqual({ min: 8, max: 10 });
    expect(parseRepRange('12')).toEqual({ min: 12, max: 12 });
    expect(parseRepRange('8–12 reps')).toEqual({ min: 8, max: 12 });
    expect(parseRepRange('')).toBeNull();
    expect(parseRepRange(undefined)).toBeNull();
  });
});

describe('suggestProgression', () => {
  it('suggests more weight when every working set hit the top of the range', () => {
    expect(suggestProgression([s(40, 12, true), s(80, 10), s(80, 10), s(80, 11)], '8-10', 3)).toEqual({ kind: 'weight', weight: 82.5, from: 80 });
  });
  it('does nothing while a set is below the top', () => {
    expect(suggestProgression([s(80, 10), s(80, 9), s(80, 8)], '8-10', 3)).toBeNull();
  });
  it('does nothing when fewer sets than planned were done', () => {
    expect(suggestProgression([s(80, 10), s(80, 10)], '8-10', 3)).toBeNull();
  });
  it('ignores lighter back-off sets', () => {
    expect(suggestProgression([s(100, 6), s(80, 4)], '4-6')).toEqual({ kind: 'weight', weight: 102.5, from: 100 });
  });
  it('suggests one more rep for bodyweight exercises', () => {
    expect(suggestProgression([s(0, 12), s(0, 12)], '10-12')).toEqual({ kind: 'reps', reps: 13 });
  });
  it('needs a rep range and a previous session', () => {
    expect(suggestProgression([s(80, 10)], undefined)).toBeNull();
    expect(suggestProgression(undefined, '8-10')).toBeNull();
  });
  it('uses smaller jumps for light weights', () => {
    expect(weightIncrement(8)).toBe(1);
    expect(weightIncrement(30)).toBe(2);
    expect(weightIncrement(100)).toBe(2.5);
    expect(suggestProgression([s(8, 15)], '12-15')).toEqual({ kind: 'weight', weight: 9, from: 8 });
  });
});
