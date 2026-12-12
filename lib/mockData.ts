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

  const history: WorkoutHistory[] = [
    {
      id: 'h1', user_id: userId, planId: 'p1', planName: 'Push', date: daysAgo(2), duration: 3900,
      exercises: [
        { exerciseId: 'e1', sets: sets(82.5, [12, 5, 8, 7, 6], 2) },
        { exerciseId: 'e2', sets: sets(30, [10, 9, 8]) },
        { exerciseId: 'e3', sets: sets(45, [9, 8, 8]) },
        { exerciseId: 'e12', cardioPerformance: { duration: 620, distance: 1.6 } },
      ],
    },
    {
      id: 'h2', user_id: userId, planId: 'p3', planName: 'Legs', date: daysAgo(4), duration: 4200,
      exercises: [
        { exerciseId: 'e9', sets: sets(110, [10, 5, 8, 7, 6, 6], 2) },
        { exerciseId: 'e10', sets: sets(140, [12, 10, 9]) },
      ],
    },
    {
      id: 'h3', user_id: userId, planId: 'p2', planName: 'Pull', date: daysAgo(6), duration: 3300,
      exercises: [
        { exerciseId: 'e6', sets: sets(10, [8, 8, 7, 6], 1) },
        { exerciseId: 'e7', sets: sets(70, [10, 9, 8]) },
        { exerciseId: 'e8', sets: sets(16, [12, 11, 10]) },
      ],
    },
    {
      id: 'h4', user_id: userId, planId: 'p1', planName: 'Push', date: daysAgo(9), duration: 3700,
      exercises: [
        { exerciseId: 'e1', sets: sets(80, [12, 5, 8, 8, 6], 2) },
        { exerciseId: 'e12', cardioPerformance: { duration: 600, distance: 1.5 } },
      ],
    },
  ];

  return { exercises, plans, history };
};
