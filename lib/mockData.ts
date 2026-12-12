// Sample data used only in local development mock mode (VITE_MOCK_USER_ENABLED=true).
import { Exercise, ExerciseCategory, ExerciseType, WorkoutHistory, WorkoutPlan } from '../types';

export const buildMockData = (userId: string) => {
  const ex = (id: string, name: string, category: ExerciseCategory, exerciseType = ExerciseType.STRENGTH): Exercise =>
    ({ id, user_id: userId, name, category, exerciseType });

  const exercises: Exercise[] = [
    ex('e1', 'Panca piana', ExerciseCategory.CHEST),
    ex('e2', 'Spinte manubri inclinata', ExerciseCategory.CHEST),
    ex('e3', 'Lento avanti', ExerciseCategory.SHOULDERS),
    ex('e4', 'Alzate laterali', ExerciseCategory.SHOULDERS),
    ex('e5', 'Pushdown ai cavi', ExerciseCategory.TRICEPS),
    ex('e6', 'Trazioni', ExerciseCategory.BACK),
    ex('e7', 'Rematore bilanciere', ExerciseCategory.BACK),
    ex('e8', 'Curl manubri', ExerciseCategory.BICEPS),
    ex('e9', 'Squat', ExerciseCategory.LEGS),
    ex('e10', 'Hack squat', ExerciseCategory.LEGS),
    ex('e11', 'Crunch ai cavi', ExerciseCategory.CORE),
    ex('e12', 'Tapis roulant', ExerciseCategory.CARDIO, ExerciseType.CARDIO),
  ];

  const plans: WorkoutPlan[] = [
    {
      id: 'p1', user_id: userId, name: 'Push',
      exercises: [
        { exerciseId: 'e1', numberOfWarmupSets: 2, numberOfSets: 3, repRange: '6-8', notes: '[1. 50% x 12], [2. 70% x 5]' },
        { exerciseId: 'e2', numberOfSets: 3, repRange: '8-10' },
        { exerciseId: 'e3', numberOfSets: 3, repRange: '8-10' },
        { exerciseId: 'e4', numberOfSets: 3, repRange: '12-15' },
        { exerciseId: 'e5', numberOfSets: 3, repRange: '10-12' },
        { exerciseId: 'e12', duration: 600 },
      ],
    },
    {
      id: 'p2', user_id: userId, name: 'Pull',
      exercises: [
        { exerciseId: 'e6', numberOfWarmupSets: 1, numberOfSets: 3, repRange: '6-10' },
        { exerciseId: 'e7', numberOfSets: 3, repRange: '8-10' },
        { exerciseId: 'e8', numberOfSets: 3, repRange: '10-12' },
      ],
    },
    {
      id: 'p3', user_id: userId, name: 'Legs',
      exercises: [
        { exerciseId: 'e9', numberOfWarmupSets: 2, numberOfSets: 4, repRange: '5-8' },
        { exerciseId: 'e10', numberOfSets: 3, repRange: '8-12' },
        { exerciseId: 'e11', numberOfSets: 3, repRange: '12-15' },
      ],
    },
  ];

  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
  const sets = (weight: number, reps: number[], warmups = 0) =>
    reps.map((r, i) => ({ weight: i < warmups ? Math.round(weight * 0.6) : weight, reps: r, isWarmup: i < warmups }));

  // ~12 weeks of Push/Pull/Legs with steady progress, a stalled bench and a skipped week.
  const template: Record<string, { id: string; base: number; step: number; reps: number[]; warmups?: number; stall?: boolean }[]> = {
    p1: [
      { id: 'e1', base: 70, step: 1.25, reps: [12, 5, 8, 7, 6], warmups: 2, stall: true },
      { id: 'e2', base: 24, step: 0.5, reps: [10, 9, 8] },
      { id: 'e3', base: 37.5, step: 0.75, reps: [9, 8, 8] },
      { id: 'e4', base: 8, step: 0.2, reps: [15, 13, 12] },
      { id: 'e5', base: 25, step: 0.6, reps: [12, 11, 10] },
    ],
    p2: [
      { id: 'e6', base: 0, step: 0, reps: [8, 8, 7, 6], warmups: 1 },
      { id: 'e7', base: 60, step: 1, reps: [10, 9, 8] },
      { id: 'e8', base: 12, step: 0.3, reps: [12, 11, 10] },
    ],
    p3: [
      { id: 'e9', base: 90, step: 2, reps: [10, 5, 8, 7, 6, 6], warmups: 2 },
      { id: 'e10', base: 110, step: 2.5, reps: [12, 10, 9] },
      { id: 'e11', base: 30, step: 0.5, reps: [15, 14, 12] },
    ],
  };
  const names: Record<string, string> = { p1: 'Push', p2: 'Pull', p3: 'Legs' };
  const round = (w: number) => Math.round(w / 1.25) * 1.25;
  const history: WorkoutHistory[] = [];
  let n = 0;
  for (let day = 84; day >= 2; day -= 2) {
    if (day >= 35 && day < 42) continue; // a week off
    if (day % 6 === 0) continue; // not every other day
    const planId = ['p1', 'p2', 'p3'][n % 3];
    const k = Math.floor(n / 3);
    history.push({
      id: `h${n}`, user_id: userId, planId, planName: names[planId], date: daysAgo(day),
      duration: 3300 + (n % 4) * 300,
      exercises: [
        ...template[planId].map(t => ({
          exerciseId: t.id,
          sets: sets(round(t.base + t.step * (t.stall && k > 6 ? 6 : k)), t.reps, t.warmups ?? 0),
        })),
        ...(planId === 'p1' ? [{ exerciseId: 'e12', cardioPerformance: { duration: 600 + k * 15, distance: +(1.4 + k * 0.04).toFixed(2) } }] : []),
      ],
    });
    n++;
  }
  history.reverse();

  return { exercises, plans, history };
};
