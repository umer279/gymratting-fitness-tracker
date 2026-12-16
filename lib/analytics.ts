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

/** One run, as used by the running analytics. */
export interface RunPoint {
  date: string;
  distance: number; // km
  duration: number; // seconds (moving time)
  pace: number; // seconds per km
  avgHeartRate?: number;
  beatsPerKm?: number; // avgHeartRate × minutes per km: fewer beats for the same km = fitter
}

export interface RunBand {
  key: string; // e.g. "5-8"
  min: number; // km, inclusive
  max: number | null; // km, exclusive; null = no upper bound
  runs: RunPoint[]; // in the period, oldest first
  avgPace: number;
  bestPace: number;
  bestPaceDate: string;
  avgDistance: number;
  changePct: number | null; // pace improvement in %, positive = faster; null with fewer than 2 runs
  trend: Trend | null;
  beatsPerKm: number | null; // average in the period
  beatsChangePct: number | null; // positive = fewer beats per km (more efficient)
}

export interface RunRecord {
  key: string; // "1K", "5K", "10K", "half", "marathon"
  distance: number; // metres
  time: number; // seconds
  date: string;
  history: { date: string; time: number }[]; // every improvement, oldest first
  inPeriod: boolean; // set (or improved) in the selected period
}

export interface RunningAnalytics {
  runs: number; // in the period, at least MIN_RUN_KM long
  bands: RunBand[];
  records: RunRecord[];
}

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
  running: RunningAnalytics;
}

/* ---------- Running ---------- */

/** Shorter runs (treadmill warm-ups, cool-downs) are left out of the running analytics. */
export const MIN_RUN_KM = 2;

const RUN_BANDS: { key: string; min: number; max: number | null }[] = [
  { key: '2-5', min: MIN_RUN_KM, max: 5 },
  { key: '5-8', min: 5, max: 8 },
  { key: '8-12', min: 8, max: 12 },
  { key: '12-18', min: 12, max: 18 },
  { key: '18+', min: 18, max: null },
];

const RECORD_DISTANCES: { key: string; distance: number }[] = [
  { key: '1K', distance: 1000 },
  { key: '5K', distance: 5000 },
  { key: '10K', distance: 10000 },
  { key: 'half', distance: 21097.5 },
  { key: 'marathon', distance: 42195 },
];

const RUN_NAME = /\b(corsa|running|run|jogging)\b/i;

/** Pace improvement or efficiency change over a series, smoothing the ends like the strength trend. */
const seriesChange = (values: number[]): number | null => {
  if (values.length < 2) return null;
  const edge = values.length >= 4 ? 2 : 1;
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const startVal = avg(values.slice(0, edge));
  const endVal = avg(values.slice(-edge));
  // Lower is better for both pace and beats per km: report the drop as a positive change.
  return startVal > 0 ? ((startVal - endVal) / startVal) * 100 : 0;
};

const computeRunning = (sorted: WorkoutHistory[], exercises: Exercise[], inPeriod: (d: string) => boolean): RunningAnalytics => {
  const runIds = new Set(exercises.filter(e => e.exerciseType === ExerciseType.CARDIO && RUN_NAME.test(e.name)).map(e => e.id));
  const all: (RunPoint & { bestEfforts?: { distance: number; time: number }[] })[] = [];
  for (const w of sorted) {
    for (const pe of w.exercises) {
      const cp = pe.cardioPerformance;
      if (!cp || !(runIds.has(pe.exerciseId) || w.strava_activity_id != null)) continue;
      const distance = Number(cp.distance) || 0;
      const duration = Number(cp.duration) || 0;
      if (distance <= 0 || duration <= 0) continue;
      const pace = duration / distance;
      const hr = cp.avgHeartRate && cp.avgHeartRate > 0 ? cp.avgHeartRate : undefined;
      all.push({ date: w.date, distance, duration, pace, avgHeartRate: hr, beatsPerKm: hr ? (hr * pace) / 60 : undefined, bestEfforts: cp.bestEfforts });
    }
  }

  // Records: Strava best efforts, or a whole run of (almost exactly) that distance.
  const records: RunRecord[] = [];
  for (const target of RECORD_DISTANCES) {
    const history: { date: string; time: number }[] = [];
    let best = Infinity;
    for (const r of all) {
      let time = Infinity;
      for (const e of r.bestEfforts || []) {
        if (Math.abs(e.distance - target.distance) / target.distance < 0.01 && e.time > 0) time = Math.min(time, e.time);
      }
      if (Math.abs(r.distance * 1000 - target.distance) / target.distance <= 0.015) time = Math.min(time, r.duration);
      if (time < best) {
        best = time;
        history.push({ date: r.date, time });
      }
    }
    if (history.length === 0) continue;
    const last = history[history.length - 1];
    records.push({ key: target.key, distance: target.distance, time: last.time, date: last.date, history, inPeriod: inPeriod(last.date) });
  }

  const runs = all.filter(r => inPeriod(r.date) && r.distance >= MIN_RUN_KM).map(({ bestEfforts, ...r }) => r);
  const bands: RunBand[] = [];
  for (const b of RUN_BANDS) {
    const inBand = runs.filter(r => r.distance >= b.min && (b.max == null || r.distance < b.max));
    if (inBand.length === 0) continue;
    const totalDist = inBand.reduce((a, r) => a + r.distance, 0);
    const totalTime = inBand.reduce((a, r) => a + r.duration, 0);
    const best = inBand.reduce((m, r) => (r.pace < m.pace ? r : m), inBand[0]);
    const withHr = inBand.filter(r => r.beatsPerKm != null);
    const changePct = seriesChange(inBand.map(r => r.pace));
    bands.push({
      ...b,
      runs: inBand,
      avgPace: totalTime / totalDist,
      bestPace: best.pace,
      bestPaceDate: best.date,
      avgDistance: totalDist / inBand.length,
      changePct,
      trend: changePct == null ? null : changePct >= 2 ? 'up' : changePct <= -2 ? 'down' : 'flat',
      beatsPerKm: withHr.length ? withHr.reduce((a, r) => a + r.beatsPerKm!, 0) / withHr.length : null,
      beatsChangePct: seriesChange(withHr.map(r => r.beatsPerKm!)),
    });
  }

  return { runs: runs.length, bands, records };
};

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
  const muscleSets = Object.values(ExerciseCategory)
    .filter(c => c !== ExerciseCategory.CARDIO)
    .map(category => ({ category, perWeek: Math.round(((catSets.get(category) || 0) / weeks) * 10) / 10 }))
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
    running: computeRunning(sorted, exercises, inPeriod),
  };
};

/** 1325 s -> "22:05", 5400 s -> "1:30:00". */
export const formatRaceTime = (seconds: number) => {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};

/** 5.5 -> "5,5" in Italian. */
export const formatNumber = (n: number, language: string, digits = 1) =>
  n.toLocaleString(language === 'it' ? 'it-IT' : 'en-GB', { maximumFractionDigits: digits });

/** 330 s/km -> "5:30". */
export const formatPace = (secondsPerKm: number) => {
  const s = Math.round(secondsPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
