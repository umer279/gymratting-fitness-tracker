import { Exercise, ExerciseCategory, ExerciseType, WorkoutHistory } from '../types';
import { startOfWeek } from './format';

export type Period = '4w' | '3m' | '12m' | 'all';

const DAY = 86400000;
const WEEK = 7 * DAY;

/** Estimated 1-rep max (Epley). Only sets of 1–12 reps: above that the estimate is unreliable. */
export const estimate1RM = (weight: number, reps: number): number | null => {
  if (!(weight > 0) || !(reps >= 1) || reps > 12) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
};

const periodStart = (period: Period, now: Date): Date | null => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (period) {
    case '4w': d.setDate(d.getDate() - 27); return d;
    case '3m': d.setMonth(d.getMonth() - 3); return d;
    case '12m': d.setFullYear(d.getFullYear() - 1); return d;
    default: return null;
  }
};

export interface ExerciseSession {
  date: string;
  value: number; // e1RM in kg, or reps for bodyweight exercises
  weight: number;
  reps: number;
}

export type Trend = 'up' | 'flat' | 'down';

export interface ExerciseProgress {
  exercise: Exercise;
  mode: 'e1rm' | 'reps';
  sessions: ExerciseSession[]; // in the period, oldest first
  current: number;
  best: number; // all-time
  bestSession: ExerciseSession;
  changePct: number | null; // null when fewer than 2 sessions in the period
  trend: Trend | null;
  sessionsSinceBest: number; // all-time; >= 3 means stalled
  totalSessions: number; // all-time
}

export interface PrEvent {
  exercise: Exercise;
  mode: 'e1rm' | 'reps';
  date: string;
  value: number;
  previous: number;
  weight: number;
  reps: number;
}

export interface CardioSummary {
  exercise: Exercise;
  sessions: number;
  totalDistance: number;
  totalDuration: number;
  bestPace: number | null; // seconds per km
  longestDistance: number;
}

export interface Bucket { key: string; date: Date; count: number }

export interface Analytics {
  workouts: number;
  previousWorkouts: number | null;
  workingSets: number;
  avgDuration: number;
  weeks: number;
  perWeek: number;
  buckets: Bucket[];
  bucketUnit: 'week' | 'month';
  streakWeeks: number;
  muscleSets: { category: ExerciseCategory; perWeek: number }[];
  progress: ExerciseProgress[];
  prs: PrEvent[];
  cardio: CardioSummary[];
}

/** Best result of one exercise in one workout. */
const sessionBest = (sets: { weight: number; reps: number; isWarmup?: boolean }[], mode: 'e1rm' | 'reps') => {
  let best: { value: number; weight: number; reps: number } | null = null;
  for (const s of sets) {
    if (s.isWarmup) continue;
    const w = Number(s.weight) || 0;
    const r = Number(s.reps) || 0;
    const value = mode === 'e1rm' ? estimate1RM(w, r) : r > 0 ? r : null;
    if (value != null && (!best || value > best.value)) best = { value, weight: w, reps: r };
  }
  return best;
};

export const computeAnalytics = (history: WorkoutHistory[], exercises: Exercise[], period: Period, now = new Date()): Analytics => {
  const byId = new Map(exercises.map(e => [e.id, e]));
  const sorted = [...history].sort((a, b) => +new Date(a.date) - +new Date(b.date));
  const first = sorted[0] ? new Date(sorted[0].date) : now;

  const start = periodStart(period, now);
  const inPeriod = (d: string) => !start || new Date(d) >= start;
  const periodWorkouts = sorted.filter(w => inPeriod(w.date));

  // Weeks actually covered: don't count weeks before the very first workout.
  const effectiveStart = start && start > first ? start : startOfWeek(first);
  const weeks = Math.max(1, Math.ceil((+now - +effectiveStart) / WEEK));

  let previousWorkouts: number | null = null;
  if (start && start > first) {
    const prevStart = new Date(+start - (+now - +start));
    previousWorkouts = sorted.filter(w => new Date(w.date) >= prevStart && new Date(w.date) < start).length;
  }

  // Working sets and weekly sets per muscle group.
  let workingSets = 0;
  const catSets = new Map<ExerciseCategory, number>();
  for (const w of periodWorkouts) {
    for (const pe of w.exercises) {
      const ex = byId.get(pe.exerciseId);
      if (!ex || ex.exerciseType !== ExerciseType.STRENGTH || !pe.sets) continue;
      const n = pe.sets.filter(s => !s.isWarmup && (Number(s.reps) || 0) > 0).length;
      workingSets += n;
      catSets.set(ex.category, (catSets.get(ex.category) || 0) + n);
    }
  }
  // Average over the weeks since the first strength workout of the period, so imported runs
  // or a late start in the period don't water the weekly sets down.
  const firstStrength = periodWorkouts.find(w => w.exercises.some(pe =>
    byId.get(pe.exerciseId)?.exerciseType === ExerciseType.STRENGTH && pe.sets?.some(s => !s.isWarmup)));
  const strengthStart = firstStrength
    ? new Date(Math.max(+effectiveStart, +startOfWeek(new Date(firstStrength.date))))
    : effectiveStart;
  const strengthWeeks = Math.max(1, Math.ceil((+now - +strengthStart) / WEEK));
  const muscleSets = Object.values(ExerciseCategory)
    .filter(c => c !== ExerciseCategory.CARDIO)
    .map(category => ({ category, perWeek: Math.round(((catSets.get(category) || 0) / strengthWeeks) * 10) / 10 }))
    .sort((a, b) => b.perWeek - a.perWeek);

  // Workouts per week (short periods) or per month (long ones).
  const bucketUnit: 'week' | 'month' = period === '4w' || period === '3m' ? 'week' : 'month';
  const buckets: Bucket[] = [];
  if (bucketUnit === 'week') {
    // Step by calendar days, not by 7×24 h, or weeks after a DST change stop matching.
    for (let d = startOfWeek(effectiveStart); d <= now; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) {
      buckets.push({ key: d.toISOString(), date: d, count: 0 });
    }
    // Count whole weeks, so the first week isn't cut by the period start.
    for (const w of sorted) {
      const k = startOfWeek(new Date(w.date)).toISOString();
      const b = buckets.find(x => x.key === k);
      if (b) b.count++;
    }
  } else {
    for (let d = new Date(effectiveStart.getFullYear(), effectiveStart.getMonth(), 1); d <= now; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      buckets.push({ key: `${d.getFullYear()}-${d.getMonth()}`, date: d, count: 0 });
    }
    for (const w of periodWorkouts) {
      const d = new Date(w.date);
      const b = buckets.find(x => x.key === `${d.getFullYear()}-${d.getMonth()}`);
      if (b) b.count++;
    }
  }
  const shownBuckets = buckets.slice(-24);

  // Streak of weeks with at least one workout. The current week still counts as open.
  const trainedWeeks = new Set(sorted.map(w => startOfWeek(new Date(w.date)).getTime()));
  let cursor = startOfWeek(now);
  if (!trainedWeeks.has(cursor.getTime())) cursor = new Date(+cursor - WEEK);
  let streakWeeks = 0;
  while (trainedWeeks.has(cursor.getTime())) {
    streakWeeks++;
    cursor = startOfWeek(new Date(+cursor - WEEK + 3 * DAY)); // DST-safe step back
  }

  // Per-exercise progress, PRs and cardio.
  const progress: ExerciseProgress[] = [];
  const prs: PrEvent[] = [];
  const cardio: CardioSummary[] = [];

  for (const ex of exercises) {
    const performances = sorted.flatMap(w => w.exercises.filter(pe => pe.exerciseId === ex.id).map(pe => ({ w, pe })));
    if (performances.length === 0) continue;

    if (ex.exerciseType === ExerciseType.CARDIO) {
      const inP = performances.filter(p => inPeriod(p.w.date) && p.pe.cardioPerformance);
      if (inP.length === 0) continue;
      let totalDistance = 0, totalDuration = 0, longestDistance = 0;
      let bestPace: number | null = null;
      for (const { pe } of inP) {
        const { duration = 0, distance = 0 } = pe.cardioPerformance!;
        totalDuration += duration;
        totalDistance += distance;
        longestDistance = Math.max(longestDistance, distance);
        if (distance > 0 && duration > 0) {
          const pace = duration / distance;
          if (bestPace == null || pace < bestPace) bestPace = pace;
        }
      }
      cardio.push({ exercise: ex, sessions: inP.length, totalDistance, totalDuration, bestPace, longestDistance });
      continue;
    }

    const hasWeight = performances.some(p => p.pe.sets?.some(s => !s.isWarmup && Number(s.weight) > 0));
    const mode: 'e1rm' | 'reps' = hasWeight ? 'e1rm' : 'reps';
    const all: ExerciseSession[] = [];
    for (const { w, pe } of performances) {
      const b = pe.sets ? sessionBest(pe.sets, mode) : null;
      if (b) all.push({ date: w.date, ...b });
    }
    if (all.length === 0) continue;

    // PR events: a session that beats every earlier session of the same exercise.
    let running = all[0].value;
    for (let i = 1; i < all.length; i++) {
      const s = all[i];
      if (s.value > running + 0.01) {
        if (inPeriod(s.date)) prs.push({ exercise: ex, mode, date: s.date, value: s.value, previous: running, weight: s.weight, reps: s.reps });
        running = s.value;
      }
    }

    const sessions = all.filter(s => inPeriod(s.date));
    if (sessions.length === 0) continue;

    let bestIdx = 0;
    all.forEach((s, i) => { if (s.value > all[bestIdx].value + 0.01) bestIdx = i; });

    let changePct: number | null = null;
    let trend: Trend | null = null;
    if (sessions.length >= 2) {
      // Smooth day-to-day noise: best of the first two vs best of the last two sessions.
      const edge = sessions.length >= 4 ? 2 : 1;
      const startVal = Math.max(...sessions.slice(0, edge).map(s => s.value));
      const endVal = Math.max(...sessions.slice(-edge).map(s => s.value));
      changePct = startVal > 0 ? ((endVal - startVal) / startVal) * 100 : 0;
      trend = changePct >= 2.5 ? 'up' : changePct <= -2.5 ? 'down' : 'flat';
    }

    progress.push({
      exercise: ex,
      mode,
      sessions,
      current: sessions[sessions.length - 1].value,
      best: all[bestIdx].value,
      bestSession: all[bestIdx],
      changePct,
      trend,
      sessionsSinceBest: all.length - 1 - bestIdx,
      totalSessions: all.length,
    });
  }

  progress.sort((a, b) => b.sessions.length - a.sessions.length || a.exercise.name.localeCompare(b.exercise.name));
  prs.sort((a, b) => +new Date(b.date) - +new Date(a.date));
  cardio.sort((a, b) => b.sessions - a.sessions);

  const totalDuration = periodWorkouts.reduce((acc, w) => acc + (w.duration || 0), 0);

  return {
    workouts: periodWorkouts.length,
    previousWorkouts,
    workingSets,
    avgDuration: periodWorkouts.length ? totalDuration / periodWorkouts.length : 0,
    weeks,
    perWeek: Math.round((periodWorkouts.length / weeks) * 10) / 10,
    buckets: shownBuckets,
    bucketUnit,
    streakWeeks,
    muscleSets,
    progress,
    prs: prs.slice(0, 6),
    cardio,
  };
};

/** 5.5 -> "5,5" in Italian. */
export const formatNumber = (n: number, language: string, digits = 1) =>
  n.toLocaleString(language === 'it' ? 'it-IT' : 'en-GB', { maximumFractionDigits: digits });

/** 330 s/km -> "5:30". */
export const formatPace = (secondsPerKm: number) => {
  const s = Math.round(secondsPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
