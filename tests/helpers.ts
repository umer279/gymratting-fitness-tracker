import { Exercise, ExerciseCategory, ExerciseType, PerformedExercise, WorkoutHistory } from '../types';

export const NOW = new Date('2026-06-30T12:00:00Z');
export const daysAgo = (n: number) => new Date(+NOW - n * 86400000).toISOString();

export const exercise = (id: string, name: string, type = ExerciseType.STRENGTH, category = ExerciseCategory.CHEST): Exercise =>
  ({ id, user_id: 'u', name, category: type === ExerciseType.CARDIO ? ExerciseCategory.CARDIO : category, exerciseType: type });

let n = 0;
export const workout = (date: string, exercises: PerformedExercise[], extra: Partial<WorkoutHistory> = {}): WorkoutHistory =>
  ({ id: `w${n++}`, user_id: 'u', planId: 'p', planName: 'Plan', date, duration: 3600, exercises, ...extra });

export const run = (date: string, km: number, paceSec: number, extra: Record<string, unknown> = {}) =>
  workout(date, [{ exerciseId: 'run', cardioPerformance: { duration: Math.round(km * paceSec), distance: km, ...extra } }], { planId: null, strava_activity_id: 1000 + n });
