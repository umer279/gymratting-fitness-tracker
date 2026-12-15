import { Exercise, ExerciseType, WorkoutHistory, WorkoutPlan } from '../types';
import { formatDuration, formatWorkoutDuration } from './format';

/**
 * Builds a plain-text (Markdown) report of workouts, meant to be pasted into a chat
 * with an AI assistant for analysis. Everything the model needs is in the text:
 * dates, exercises with their muscle group, every set (warm-ups marked), the plan
 * targets, cardio and notes, plus a short summary per exercise.
 */

export type ExportRange = 'last' | '7' | '30' | '90' | 'all';

export const filterWorkoutsByRange = (history: WorkoutHistory[], range: ExportRange): WorkoutHistory[] => {
  const sorted = [...history].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  if (range === 'all') return sorted;
  if (range === 'last') return sorted.slice(-1);
  const from = Date.now() - Number(range) * 86400000;
  return sorted.filter(w => new Date(w.date).getTime() >= from);
};

const L = {
  it: {
    title: 'Registro allenamenti',
    intro: 'Esportato da GymRatting. Pesi in kg, serie scritte come peso × ripetizioni; "R" indica una serie di riscaldamento; 0 kg = corpo libero.',
    prompt:
      'Analizza questi allenamenti come un personal trainer esperto. Valuta progressione dei carichi e delle ripetizioni, volume per gruppo muscolare, frequenza e recupero, squilibri tra gruppi muscolari, e segnala stalli o cali. Chiudi con consigli concreti e prioritari per le prossime settimane.',
    period: 'Periodo',
    workouts: 'Allenamenti',
    totalTime: 'Tempo totale',
    workingSets: 'Serie allenanti',
    volume: 'Volume (kg)',
    duration: 'Durata',
    plan: 'Scheda',
    target: 'obiettivo',
    sets: 'serie',
    reps: 'ripetizioni totali',
    warmup: 'R',
    notes: 'Note',
    distance: 'distanza',
    time: 'tempo',
    summary: 'Riepilogo per esercizio',
    sessions: 'sedute',
    best: 'miglior serie',
    e1rm: '1RM stimato',
    first: 'primo',
    last: 'ultimo',
    unknown: 'Esercizio sconosciuto',
    detail: 'Dettaglio sedute',
    pace: 'passo',
    elevation: 'dislivello',
    hr: 'FC media/max',
    cadence: 'cadenza',
    splits: 'Parziali (passo/km)',
    bestEfforts: 'Migliori prestazioni',
  },
  en: {
    title: 'Workout log',
    intro: 'Exported from GymRatting. Weights in kg, sets written as weight × reps; "W" marks a warm-up set; 0 kg = bodyweight.',
    prompt:
      'Analyse these workouts as an experienced personal trainer. Assess load and rep progression, volume per muscle group, frequency and recovery, imbalances between muscle groups, and point out plateaus or drops. Finish with concrete, prioritised advice for the coming weeks.',
    period: 'Period',
    workouts: 'Workouts',
    totalTime: 'Total time',
    workingSets: 'Working sets',
    volume: 'Volume (kg)',
    duration: 'Duration',
    plan: 'Plan',
    target: 'target',
    sets: 'sets',
    reps: 'total reps',
    warmup: 'W',
    notes: 'Notes',
    distance: 'distance',
    time: 'time',
    summary: 'Summary per exercise',
    sessions: 'sessions',
    best: 'best set',
    e1rm: 'est. 1RM',
    first: 'first',
    last: 'last',
    unknown: 'Unknown exercise',
    detail: 'Sessions',
    pace: 'pace',
    elevation: 'elevation',
    hr: 'avg/max HR',
    cadence: 'cadence',
    splits: 'Splits (pace/km)',
    bestEfforts: 'Best efforts',
  },
};

const paceStr = (secPerKm: number) => {
  const t = Math.round(secPerKm);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const round = (n: number) => Math.round(n * 10) / 10;
// Epley estimate, only meaningful for low-ish rep sets.
const epley = (weight: number, reps: number) => (reps <= 1 ? weight : weight * (1 + reps / 30));

export interface ExportOptions {
  history: WorkoutHistory[];
  exercises: Exercise[];
  plans: WorkoutPlan[];
  language: string;
  includePrompt: boolean;
}

export const buildWorkoutExport = ({ history, exercises, plans, language, includePrompt }: ExportOptions): string => {
  const s = language === 'it' ? L.it : L.en;
  const locale = language === 'it' ? 'it-IT' : 'en-GB';
  const dateStr = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(locale, opts);
  const exerciseById = new Map(exercises.map(e => [e.id, e]));
  const planById = new Map(plans.map(p => [p.id, p]));
  const out: string[] = [];

  if (includePrompt) out.push(s.prompt, '');

  out.push(`# ${s.title}`, '', s.intro, '');

  if (history.length === 0) return out.join('\n').trim();

  const first = history[0];
  const last = history[history.length - 1];
  const totalSeconds = history.reduce((a, w) => a + (w.duration || 0), 0);
  let totalSets = 0;
  let totalVolume = 0;
  for (const w of history) {
    for (const e of w.exercises) {
      for (const set of e.sets || []) {
        if (set.isWarmup) continue;
        totalSets++;
        totalVolume += set.weight * set.reps;
      }
    }
  }

  const long: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  out.push(
    `- ${s.period}: ${dateStr(first.date, long)} → ${dateStr(last.date, long)}`,
    `- ${s.workouts}: ${history.length}`,
    `- ${s.totalTime}: ${formatWorkoutDuration(totalSeconds)}`,
    `- ${s.workingSets}: ${totalSets}`,
    `- ${s.volume}: ${Math.round(totalVolume)}`,
    '',
  );

  // Per-exercise summary across the period (only when there is more than one session).
  type Agg = { name: string; category: string; type: ExerciseType; sessions: number; sets: number; reps: number; volume: number;
    best?: { weight: number; reps: number }; bestE1rm: number; firstTop?: string; lastTop?: string;
    cardioTime: number; cardioDist: number };
  const agg = new Map<string, Agg>();
  for (const w of history) {
    for (const e of w.exercises) {
      const ex = exerciseById.get(e.exerciseId);
      const a = agg.get(e.exerciseId) || {
        name: ex?.name || s.unknown, category: ex?.category || '', type: ex?.exerciseType || ExerciseType.STRENGTH,
        sessions: 0, sets: 0, reps: 0, volume: 0, bestE1rm: 0, cardioTime: 0, cardioDist: 0,
      };
      a.sessions++;
      const work = (e.sets || []).filter(x => !x.isWarmup);
      if (work.length) {
        const top = work.reduce((b, x) => (x.weight > b.weight || (x.weight === b.weight && x.reps > b.reps) ? x : b));
        const topStr = `${top.weight}×${top.reps}`;
        if (!a.firstTop) a.firstTop = topStr;
        a.lastTop = topStr;
      }
      for (const x of work) {
        a.sets++;
        a.reps += x.reps;
        a.volume += x.weight * x.reps;
        const est = epley(x.weight, x.reps);
        if (est > a.bestE1rm) { a.bestE1rm = est; a.best = { weight: x.weight, reps: x.reps }; }
      }
      if (e.cardioPerformance) {
        a.cardioTime += e.cardioPerformance.duration || 0;
        a.cardioDist += e.cardioPerformance.distance || 0;
      }
      agg.set(e.exerciseId, a);
    }
  }

  if (history.length > 1 && agg.size > 0) {
    out.push(`## ${s.summary}`, '');
    const rows = [...agg.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    for (const a of rows) {
      const head = `- **${a.name}**${a.category ? ` (${a.category})` : ''}: ${a.sessions} ${s.sessions}`;
      if (a.type === ExerciseType.CARDIO || (a.sets === 0 && a.cardioTime > 0)) {
        const parts = [`${s.time} ${formatDuration(a.cardioTime)}`];
        if (a.cardioDist) parts.push(`${s.distance} ${round(a.cardioDist)} km`);
        out.push(`${head}, ${parts.join(', ')}`);
      } else {
        const parts = [`${a.sets} ${s.sets}`];
        if (a.volume === 0) {
          // Bodyweight only: volume and 1RM say nothing, reps do.
          parts.push(`${s.reps} ${a.reps}`);
        } else parts.push(`${s.volume.toLowerCase()} ${Math.round(a.volume)}`);
        if (a.best && a.volume > 0) parts.push(`${s.best} ${a.best.weight}×${a.best.reps}`, `${s.e1rm} ~${round(a.bestE1rm)} kg`);
        if (a.firstTop && a.lastTop && a.sessions > 1) parts.push(`${s.first} ${a.firstTop} → ${s.last} ${a.lastTop}`);
        out.push(`${head}, ${parts.join(', ')}`);
      }
    }
    out.push('');
  }

  out.push(`## ${s.detail}`, '');

  for (const w of history) {
    const plan = planById.get(w.planId);
    const when = dateStr(w.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    out.push(`### ${when} · ${w.planName}`, `${s.duration}: ${formatWorkoutDuration(w.duration)}`, '');

    for (const e of w.exercises) {
      const ex = exerciseById.get(e.exerciseId);
      const name = ex?.name || s.unknown;
      const target = plan?.exercises.find(p => p.exerciseId === e.exerciseId);
      const targetParts: string[] = [];
      if (target?.numberOfSets) targetParts.push(`${target.numberOfSets} ${s.sets}${target.repRange ? ` × ${target.repRange}` : ''}`);
      else if (target?.repRange) targetParts.push(target.repRange);
      if (target?.targetWeight) targetParts.push(`${target.targetWeight} kg`);
      if (target?.duration) targetParts.push(formatDuration(target.duration));
      const targetStr = targetParts.length ? ` [${s.target}: ${targetParts.join(', ')}]` : '';

      let line = `- **${name}**${ex?.category ? ` (${ex.category})` : ''}${targetStr}`;
      if (e.sets && e.sets.length) {
        let warm = 0;
        let work = 0;
        const sets = e.sets.map(x => `${x.isWarmup ? `${s.warmup}${++warm}` : ++work}) ${x.weight}×${x.reps}`);
        line += `: ${sets.join(', ')}`;
      }
      const c = e.cardioPerformance;
      if (c) {
        const parts = [`${s.time} ${formatDuration(c.duration)}`];
        if (c.distance) parts.push(`${s.distance} ${c.distance} km`, `${s.pace} ${paceStr(c.duration / c.distance)}/km`);
        if (c.elevationGain) parts.push(`${s.elevation} ${Math.round(c.elevationGain)} m`);
        if (c.avgHeartRate) parts.push(`${s.hr} ${c.avgHeartRate}${c.maxHeartRate ? `/${c.maxHeartRate}` : ''} bpm`);
        if (c.avgCadence) parts.push(`${s.cadence} ${c.avgCadence} spm`);
        if (c.calories) parts.push(`${c.calories} kcal`);
        line += `: ${parts.join(', ')}`;
      }
      out.push(line);
      if (c?.splits && c.splits.length > 1) {
        const sp = c.splits.filter(x => x.distance >= 100 && x.movingTime > 0).map(x =>
          `${x.km}) ${paceStr(x.movingTime / (x.distance / 1000))}${x.avgHeartRate ? ` ${x.avgHeartRate}bpm` : ''}${x.elevationDiff ? ` ${x.elevationDiff > 0 ? '+' : ''}${Math.round(x.elevationDiff)}m` : ''}`);
        out.push(`  - ${s.splits}: ${sp.join(', ')}`);
      }
      if (c?.bestEfforts?.length) out.push(`  - ${s.bestEfforts}: ${c.bestEfforts.map(b => `${b.name} ${formatDuration(b.time)}`).join(', ')}`);
      if (e.notes?.trim()) out.push(`  - ${s.notes}: ${e.notes.trim()}`);
    }
    out.push('');
  }

  return out.join('\n').trim() + '\n';
};
