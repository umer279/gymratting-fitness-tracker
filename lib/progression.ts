import { PerformedSet } from '../types';

/** "8-10" -> { min: 8, max: 10 }, "8" -> { min: 8, max: 8 }. Null when it can't be read. */
export const parseRepRange = (range?: string): { min: number; max: number } | null => {
  const nums = (range || '').match(/\d+/g)?.map(Number).filter(n => n > 0);
  if (!nums || nums.length === 0) return null;
  return { min: Math.min(...nums), max: Math.max(...nums) };
};

/** Smallest sensible jump for a load: dumbbells and light cables go up less than a barbell. */
export const weightIncrement = (weight: number) => (weight < 20 ? 1 : weight < 50 ? 2 : 2.5);

export type Progression =
  | { kind: 'weight'; weight: number; from: number } // add load
  | { kind: 'reps'; reps: number }; // bodyweight: add a rep

/**
 * Double progression: when every working set of last time reached the top of the rep range,
 * suggest more weight (or one more rep for bodyweight exercises). Otherwise nothing.
 */
export const suggestProgression = (lastSets: PerformedSet[] | undefined, repRange: string | undefined, plannedSets?: number): Progression | null => {
  const range = parseRepRange(repRange);
  if (!range || !lastSets) return null;
  const working = lastSets.filter(s => !s.isWarmup && s.reps > 0);
  if (working.length === 0 || (plannedSets && working.length < plannedSets)) return null;
  const top = Math.max(...working.map(s => s.weight));
  // Only the sets done at the top weight count: back-off sets are lighter on purpose.
  const atTop = working.filter(s => s.weight === top);
  if (!atTop.every(s => s.reps >= range.max)) return null;
  if (top <= 0) return { kind: 'reps', reps: Math.min(...atTop.map(s => s.reps)) + 1 };
  return { kind: 'weight', weight: Math.round((top + weightIncrement(top)) * 100) / 100, from: top };
};
