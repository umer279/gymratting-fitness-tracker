// Sample data used only in local development mock mode (VITE_MOCK_USER_ENABLED=true).
import { Exercise, ExerciseCategory, ExerciseType, WorkoutHistory, WorkoutPlan } from '../types';

// Names shown in the sample data, per language (Italian is the default).
const EN: Record<string, string> = {
  'Panca piana': 'Bench press', 'Spinte manubri inclinata': 'Incline dumbbell press', 'Lento avanti': 'Overhead press',
  'Alzate laterali': 'Lateral raise', 'Pushdown ai cavi': 'Cable pushdown', 'Trazioni': 'Pull-up',
  'Rematore bilanciere': 'Barbell row', 'Curl manubri': 'Dumbbell curl', 'Crunch ai cavi': 'Cable crunch',
  'Corsa': 'Running', 'Corsa serale': 'Evening run', 'Corsa facile sul lungolago': 'Easy run by the lake',
};

export const buildMockData = (userId: string, language = 'it') => {
  const tr = (name: string) => (language === 'it' ? name : EN[name] ?? name);
  const ex = (id: string, name: string, category: ExerciseCategory, exerciseType = ExerciseType.STRENGTH): Exercise =>
    ({ id, user_id: userId, name: tr(name), category, exerciseType });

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
    ex('e12', 'Corsa', ExerciseCategory.CARDIO, ExerciseType.CARDIO),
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
  // An imported Strava run with full stats.
  history.push({
    id: 'strava1', user_id: userId, planId: null, planName: tr('Corsa serale'), date: daysAgo(1), duration: 2097,
    strava_activity_id: 123,
    exercises: [{
      exerciseId: 'e12',
      notes: tr('Corsa facile sul lungolago'),
      cardioPerformance: {
        duration: 2093, distance: 5, elapsedTime: 2097, elevationGain: 71, avgHeartRate: 158, maxHeartRate: 181,
        avgCadence: 154, maxSpeed: 3.68, calories: 331, detailed: true,
        splits: [
          { km: 1, distance: 1000, movingTime: 432, elevationDiff: 12, avgHeartRate: 148 },
          { km: 2, distance: 1000, movingTime: 418, elevationDiff: -4, avgHeartRate: 156 },
          { km: 3, distance: 1000, movingTime: 425, elevationDiff: 20, avgHeartRate: 160 },
          { km: 4, distance: 1000, movingTime: 410, elevationDiff: -8, avgHeartRate: 162 },
          { km: 5, distance: 1000, movingTime: 395, elevationDiff: 3, avgHeartRate: 168 },
        ],
        bestEfforts: [{ name: '400m', distance: 400, time: 150 }, { name: '1K', distance: 1000, time: 392 }, { name: '5K', distance: 5000, time: 2093 }],
      },
    }],
  });
  // ~12 weeks of Strava runs of different lengths, getting a little faster and more efficient.
  const runPlan = [6, 10, 5.2, 8.5, 12, 6.5, 15, 5, 9, 10.1, 18.4, 7, 13, 5.1, 21.2, 8, 10, 6.2, 16, 5];
  runPlan.forEach((km, i) => {
    const day = 83 - i * 4;
    const progress = i / (runPlan.length - 1); // 0 → 1 over the 12 weeks
    // Easy pace slows ~6 s/km for every 5 km of distance; fitness takes ~25 s/km off over the block.
    const pace = 375 + Math.min(km, 22) * 1.2 - progress * 25 + ((i * 7) % 5) * 2;
    const hr = Math.round(160 - progress * 7 + Math.min(km, 22) * 0.3);
    const duration = Math.round(pace * km);
    const efforts = [
      { name: '1K', distance: 1000, time: Math.round(pace * 0.94) },
      ...(km >= 5 ? [{ name: '5K', distance: 5000, time: Math.round(pace * 5 * (km < 6 ? 0.985 : 0.97)) }] : []),
      ...(km >= 10 ? [{ name: '10K', distance: 10000, time: Math.round(pace * 10 * (km < 11 ? 0.99 : 0.985)) }] : []),
      ...(km >= 21.1 ? [{ name: 'Half-Marathon', distance: 21097, time: Math.round(pace * 21.0975) }] : []),
    ];
    history.push({
      id: `strava-run${i}`, user_id: userId, planId: null, planName: tr('Corsa'), date: daysAgo(day), duration: duration + 30,
      strava_activity_id: 1000 + i,
      exercises: [{
        exerciseId: 'e12',
        cardioPerformance: {
          duration, distance: km, elapsedTime: duration + 30, elevationGain: Math.round(km * 6), avgHeartRate: hr, maxHeartRate: hr + 18,
          avgCadence: 160, detailed: true, bestEfforts: efforts,
        },
      }],
    });
  });
  history.sort((a, b) => +new Date(b.date) - +new Date(a.date));

  return { exercises, plans, history };
};
