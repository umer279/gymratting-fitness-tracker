import { CardioPerformance, Exercise, ExerciseType, WorkoutHistory, WorkoutPlan } from '../types';
import { formatClock, formatDuration, formatWorkoutDuration, startOfWeek } from './format';

/**
 * Builds a plain-text (Markdown) report of workouts, meant to be pasted into a chat
 * with an AI assistant for analysis. Everything the model needs is in the text:
 * dates, exercises with their muscle group, every set (warm-ups marked), the plan
 * targets and notes, plus a short summary per exercise. Runs carry every stat we have:
 * per-km splits and laps as tables, grade-adjusted pace, heart rate, cadence, effort,
 * shoes, best efforts, and a weekly running volume table.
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
    introRun: 'Corse: passo in min/km, tempi in h:mm:ss o mm:ss, FC in bpm, cadenza in passi/min (entrambe le gambe), dislivello in m. GAP = passo corretto per la pendenza. "Tempo in movimento" esclude le pause, "tempo totale" le include. Le corse vengono da Strava.',
    prompt:
      'Analizza questi allenamenti come un personal trainer esperto. Valuta progressione dei carichi e delle ripetizioni, volume per gruppo muscolare, frequenza e recupero, squilibri tra gruppi muscolari, e segnala stalli o cali. Chiudi con consigli concreti e prioritari per le prossime settimane.',
    promptRun:
      'Analizza queste corse come un allenatore di corsa esperto. Valuta volume settimanale e sua progressione, distribuzione delle intensità (passo, FC, GAP), gestione del ritmo nei parziali (partenza, costanza, finale in negativo o positivo), cadenza, lunghi e lavori di qualità, recupero tra le uscite, e segnala segnali di affaticamento o di miglioramento. Chiudi con consigli concreti e prioritari per le prossime settimane.',
    promptMixed:
      'Analizza questi allenamenti come un preparatore esperto di forza e corsa. Per la palestra valuta progressione di carichi e ripetizioni, volume per gruppo muscolare, squilibri e stalli. Per la corsa valuta volume settimanale, intensità (passo, FC, GAP), gestione del ritmo nei parziali, cadenza, lunghi e lavori di qualità. Considera come forza e corsa si influenzano (carico totale, recupero, gambe). Chiudi con consigli concreti e prioritari per le prossime settimane.',
    period: 'Periodo',
    workouts: 'Allenamenti',
    totalTime: 'Tempo totale',
    workingSets: 'Serie allenanti',
    volume: 'Volume (kg)',
    runs: 'Corse',
    runKm: 'Km di corsa',
    duration: 'Durata',
    plan: 'Scheda',
    target: 'obiettivo',
    sets: 'serie',
    reps: 'ripetizioni totali',
    warmup: 'R',
    notes: 'Note',
    privateNote: 'Note private',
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
    avgPace: 'passo medio',
    maxPace: 'passo più veloce',
    movingTime: 'tempo in movimento',
    elapsedTime: 'tempo totale',
    pauses: 'pause',
    elevation: 'dislivello',
    altitude: 'quota',
    hr: 'FC media/max',
    avgHr: 'FC media',
    cadence: 'cadenza',
    power: 'potenza',
    temp: 'temperatura',
    effort: 'Sforzo',
    sufferScore: 'Relative Effort Strava',
    rpe: 'sforzo percepito',
    shoes: 'Scarpe',
    device: 'Dispositivo',
    treadmill: 'tapis roulant',
    trail: 'trail',
    virtual: 'virtuale',
    achievements: 'traguardi Strava',
    prs: 'record personali',
    splits: 'Parziali per km',
    laps: 'Giri (lap)',
    lapCol: 'giro',
    distCol: 'dist.',
    timeCol: 'tempo',
    paceCol: 'passo',
    gapCol: 'GAP',
    hrCol: 'FC',
    hrMaxCol: 'FC max',
    cadCol: 'cad.',
    elevCol: 'disl.',
    zoneCol: 'zona',
    bestEfforts: 'Migliori prestazioni',
    pr: 'record personale',
    prN: (n: number) => `${n}° miglior tempo di sempre`,
    workoutTypes: { race: 'Gara', long: 'Lungo', workout: 'Allenamento di qualità / ripetute' },
    runSummary: 'Riepilogo corsa',
    longest: 'corsa più lunga',
    fastest: 'passo medio più veloce (≥ 3 km)',
    weekly: 'Volume di corsa per settimana',
    weekOf: 'settimana dal',
    weekCols: '| settimana dal | corse | km | tempo | passo medio | lungo (km) |',
  },
  en: {
    title: 'Workout log',
    intro: 'Exported from GymRatting. Weights in kg, sets written as weight × reps; "W" marks a warm-up set; 0 kg = bodyweight.',
    introRun: 'Runs: pace in min/km, times as h:mm:ss or mm:ss, HR in bpm, cadence in steps/min (both legs), elevation in m. GAP = grade-adjusted pace. "Moving time" excludes pauses, "elapsed time" includes them. Runs come from Strava.',
    prompt:
      'Analyse these workouts as an experienced personal trainer. Assess load and rep progression, volume per muscle group, frequency and recovery, imbalances between muscle groups, and point out plateaus or drops. Finish with concrete, prioritised advice for the coming weeks.',
    promptRun:
      'Analyse these runs as an experienced running coach. Assess weekly volume and how it progresses, intensity distribution (pace, HR, GAP), pacing within the splits (start, consistency, negative or positive split), cadence, long runs and quality sessions, recovery between runs, and point out signs of fatigue or improvement. Finish with concrete, prioritised advice for the coming weeks.',
    promptMixed:
      'Analyse these workouts as an experienced strength and running coach. For the gym, assess load and rep progression, volume per muscle group, imbalances and plateaus. For running, assess weekly volume, intensity (pace, HR, GAP), pacing within the splits, cadence, long runs and quality sessions. Consider how strength and running affect each other (total load, recovery, legs). Finish with concrete, prioritised advice for the coming weeks.',
    period: 'Period',
    workouts: 'Workouts',
    totalTime: 'Total time',
    workingSets: 'Working sets',
    volume: 'Volume (kg)',
    runs: 'Runs',
    runKm: 'Running km',
    duration: 'Duration',
    plan: 'Plan',
    target: 'target',
    sets: 'sets',
    reps: 'total reps',
    warmup: 'W',
    notes: 'Notes',
    privateNote: 'Private notes',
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
    avgPace: 'avg pace',
    maxPace: 'fastest pace',
    movingTime: 'moving time',
    elapsedTime: 'elapsed time',
    pauses: 'pauses',
    elevation: 'elevation gain',
    altitude: 'altitude',
    hr: 'avg/max HR',
    avgHr: 'avg HR',
    cadence: 'cadence',
    power: 'power',
    temp: 'temperature',
    effort: 'Effort',
    sufferScore: 'Strava Relative Effort',
    rpe: 'perceived exertion',
    shoes: 'Shoes',
    device: 'Device',
    treadmill: 'treadmill',
    trail: 'trail',
    virtual: 'virtual',
    achievements: 'Strava achievements',
    prs: 'personal records',
    splits: 'Splits per km',
    laps: 'Laps',
    lapCol: 'lap',
    distCol: 'dist.',
    timeCol: 'time',
    paceCol: 'pace',
    gapCol: 'GAP',
    hrCol: 'HR',
    hrMaxCol: 'max HR',
    cadCol: 'cad.',
    elevCol: 'elev.',
    zoneCol: 'zone',
    bestEfforts: 'Best efforts',
    pr: 'personal record',
    prN: (n: number) => `${n}${n === 2 ? 'nd' : 'rd'} best time ever`,
    workoutTypes: { race: 'Race', long: 'Long run', workout: 'Quality session / intervals' },
    runSummary: 'Running summary',
    longest: 'longest run',
    fastest: 'fastest avg pace (≥ 3 km)',
    weekly: 'Running volume per week',
    weekOf: 'week of',
    weekCols: '| week of | runs | km | time | avg pace | long run (km) |',
  },
};

const paceStr = (secPerKm: number) => {
  const t = Math.round(secPerKm);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const round = (n: number) => Math.round(n * 10) / 10;
const clock = (sec: number) => formatClock(Math.round(sec));
const signed = (n: number) => `${n > 0 ? '+' : ''}${Math.round(n)}`;
const kmStr = (metres: number) => (metres >= 995 && metres <= 1005 ? '1.00' : (metres / 1000).toFixed(2));
const table = (head: string[], rows: string[][]) => {
  // Drop columns that are empty on every row, so the AI is not fed walls of dashes.
  const keep = head.map((_, i) => rows.some(r => r[i] !== ''));
  const pick = (r: string[]) => `| ${r.filter((_, i) => keep[i]).join(' | ')} |`;
  return [pick(head), pick(head.map(() => '---')), ...rows.map(r => pick(r.map(c => c || '–')))];
};
/** A run is a cardio session with a distance: Strava imports, or a manual "Corsa" with km. */
const isRun = (c?: CardioPerformance) => !!c && !!c.distance && c.distance > 0;
// Epley estimate, only meaningful for low-ish rep sets.
const epley = (weight: number, reps: number) => (reps <= 1 ? weight : weight * (1 + reps / 30));

export interface ExportOptions {
  history: WorkoutHistory[];
  exercises: Exercise[];
  plans: WorkoutPlan[];
  language: string;
  includePrompt: boolean;
}

type Strings = typeof L.it | typeof L.en;

/** Every line we have about one run (or other cardio session), indented under the exercise line. */
const cardioLines = (c: CardioPerformance, s: Strings): { head: string; sub: string[] } => {
  const sub: string[] = [];
  if (!isRun(c)) {
    const parts = [`${s.time} ${clock(c.duration)}`];
    if (c.avgHeartRate) parts.push(`${s.hr} ${c.avgHeartRate}${c.maxHeartRate ? `/${c.maxHeartRate}` : ''} bpm`);
    if (c.calories) parts.push(`${c.calories} kcal`);
    return { head: parts.join(', '), sub };
  }

  const dist = c.distance!;
  // Main line: distance, times, pace.
  const main = [`${s.distance} ${dist} km`, `${s.movingTime} ${clock(c.duration)}`];
  if (c.elapsedTime && c.elapsedTime - c.duration >= 5) {
    main.push(`${s.elapsedTime} ${clock(c.elapsedTime)} (${s.pauses} ${clock(c.elapsedTime - c.duration)})`);
  }
  main.push(`${s.avgPace} ${paceStr(c.duration / dist)}/km`);
  if (c.maxSpeed) main.push(`${s.maxPace} ${paceStr(1000 / c.maxSpeed)}/km`);

  // Body: elevation, heart, cadence, energy, conditions.
  const body: string[] = [];
  if (c.elevationGain != null) body.push(`${s.elevation} +${Math.round(c.elevationGain)} m`);
  if (c.elevLow != null && c.elevHigh != null) body.push(`${s.altitude} ${Math.round(c.elevLow)}–${Math.round(c.elevHigh)} m`);
  if (c.avgHeartRate) body.push(`${s.hr} ${c.avgHeartRate}${c.maxHeartRate ? `/${c.maxHeartRate}` : ''} bpm`);
  else if (c.maxHeartRate) body.push(`${s.hrMaxCol} ${c.maxHeartRate} bpm`);
  if (c.avgCadence) body.push(`${s.cadence} ${c.avgCadence} spm`);
  if (c.avgWatts) body.push(`${s.power} ${c.avgWatts} W`);
  if (c.calories) body.push(`${c.calories} kcal`);
  if (c.avgTemp != null) body.push(`${s.temp} ${c.avgTemp} °C`);
  if (body.length) sub.push(body.join(', '));

  const effort: string[] = [];
  if (c.perceivedExertion) effort.push(`${s.rpe} ${c.perceivedExertion}/10`);
  if (c.sufferScore) effort.push(`${s.sufferScore} ${c.sufferScore}`);
  if (effort.length) sub.push(`${s.effort}: ${effort.join(', ')}`);

  const meta: string[] = [];
  if (c.gear) meta.push(`${s.shoes}: ${c.gear}${c.gearDistance ? ` (${c.gearDistance} km)` : ''}`);
  if (c.device) meta.push(`${s.device}: ${c.device}`);
  if (c.treadmill) meta.push(s.treadmill);
  if (c.sportType === 'TrailRun') meta.push(s.trail);
  if (c.sportType === 'VirtualRun') meta.push(s.virtual);
  if (c.prCount) meta.push(`${c.prCount} ${s.prs}`);
  if (c.achievementCount) meta.push(`${c.achievementCount} ${s.achievements}`);
  if (meta.length) sub.push(meta.join(' · '));

  // Splits per km, as a table.
  const splits = (c.splits || []).filter(x => x.distance > 0 && x.movingTime > 0);
  if (splits.length) {
    const rows = splits.map(x => [
      String(x.km),
      kmStr(x.distance),
      clock(x.movingTime),
      `${paceStr(x.movingTime / (x.distance / 1000))}`,
      x.gapPace ? paceStr(x.gapPace) : '',
      x.avgHeartRate ? String(x.avgHeartRate) : '',
      x.elevationDiff != null ? signed(x.elevationDiff) : '',
      x.paceZone ? String(x.paceZone) : '',
    ]);
    sub.push(`${s.splits}:`, '', ...table(['km', `${s.distCol} (km)`, s.timeCol, `${s.paceCol} (/km)`, `${s.gapCol} (/km)`, `${s.hrCol} (bpm)`, `${s.elevCol} (m)`, s.zoneCol], rows), '');
  }

  // Laps: only when they say something the km splits don't (manual laps, intervals).
  const laps = (c.laps || []).filter(x => x.distance > 0 && x.movingTime > 0);
  const lapsAreKm = laps.length === splits.length && laps.every(x => Math.abs(x.distance - 1000) < 30 || x === laps[laps.length - 1]);
  if (laps.length > 1 && !lapsAreKm) {
    const rows = laps.map(x => [
      String(x.index) + (x.name && !/^lap\s*\d+$/i.test(x.name) ? ` ${x.name}` : ''),
      (x.distance / 1000).toFixed(2),
      clock(x.movingTime),
      paceStr(x.movingTime / (x.distance / 1000)),
      x.avgHeartRate ? String(x.avgHeartRate) : '',
      x.maxHeartRate ? String(x.maxHeartRate) : '',
      x.avgCadence ? String(x.avgCadence) : '',
      x.elevationGain != null ? `+${Math.round(x.elevationGain)}` : '',
    ]);
    sub.push(`${s.laps}:`, '', ...table([s.lapCol, `${s.distCol} (km)`, s.timeCol, `${s.paceCol} (/km)`, `${s.hrCol} (bpm)`, `${s.hrMaxCol}`, `${s.cadCol} (spm)`, `${s.elevCol} (m)`], rows), '');
  }

  if (c.bestEfforts?.length) {
    sub.push(`${s.bestEfforts}: ${c.bestEfforts.map(b => {
      const pr = b.prRank === 1 ? ` (${s.pr})` : b.prRank ? ` (${s.prN(b.prRank)})` : '';
      return `${b.name} ${clock(b.time)} (${paceStr(b.time / (b.distance / 1000))}/km)${pr}`;
    }).join(', ')}`);
  }

  return { head: main.join(', '), sub };
};

export const buildWorkoutExport = ({ history, exercises, plans, language, includePrompt }: ExportOptions): string => {
  const s = language === 'it' ? L.it : L.en;
  const locale = language === 'it' ? 'it-IT' : 'en-GB';
  const dateStr = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(locale, opts);
  const exerciseById = new Map(exercises.map(e => [e.id, e]));
  const planById = new Map(plans.map(p => [p.id, p]));
  const out: string[] = [];

  const runs = history.flatMap(w => w.exercises.filter(e => isRun(e.cardioPerformance)).map(e => ({ w, c: e.cardioPerformance! })));
  const hasStrength = history.some(w => w.exercises.some(e => e.sets?.some(x => !x.isWarmup)));
  const hasRuns = runs.length > 0;

  if (includePrompt) out.push(hasRuns ? (hasStrength ? s.promptMixed : s.promptRun) : s.prompt, '');

  out.push(`# ${s.title}`, '');
  if (hasStrength || !hasRuns) out.push(s.intro);
  if (hasRuns) out.push(s.introRun);
  out.push('');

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
  );
  if (hasStrength) out.push(`- ${s.workingSets}: ${totalSets}`, `- ${s.volume}: ${Math.round(totalVolume)}`);
  if (hasRuns) {
    const km = runs.reduce((a, r) => a + r.c.distance!, 0);
    const sec = runs.reduce((a, r) => a + r.c.duration, 0);
    out.push(`- ${s.runs}: ${runs.length}`, `- ${s.runKm}: ${round(km)} (${clock(sec)}, ${s.avgPace} ${paceStr(sec / km)}/km)`);
  }
  out.push('');

  // Per-exercise summary across the period (only when there is more than one session).
  type Agg = { name: string; category: string; type: ExerciseType; sessions: number; sets: number; reps: number; volume: number;
    best?: { weight: number; reps: number }; bestE1rm: number; firstTop?: string; lastTop?: string;
    cardioTime: number; cardioDist: number; cardioDistTime: number };
  const agg = new Map<string, Agg>();
  for (const w of history) {
    for (const e of w.exercises) {
      const ex = exerciseById.get(e.exerciseId);
      const a = agg.get(e.exerciseId) || {
        name: ex?.name || s.unknown, category: ex?.category || '', type: ex?.exerciseType || ExerciseType.STRENGTH,
        sessions: 0, sets: 0, reps: 0, volume: 0, bestE1rm: 0, cardioTime: 0, cardioDist: 0, cardioDistTime: 0,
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
        if (e.cardioPerformance.distance) {
          a.cardioDist += e.cardioPerformance.distance;
          a.cardioDistTime += e.cardioPerformance.duration || 0;
        }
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
        const parts = [`${s.time} ${clock(a.cardioTime)}`];
        if (a.cardioDist) parts.push(`${s.distance} ${round(a.cardioDist)} km`, `${s.avgPace} ${paceStr(a.cardioDistTime / a.cardioDist)}/km`);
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

  // Running: summary and weekly volume (when there is more than one run).
  if (runs.length > 1) {
    const short: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
    const longest = runs.reduce((b, r) => (r.c.distance! > b.c.distance! ? r : b));
    const paced = runs.filter(r => r.c.distance! >= 3);
    const fastest = paced.length ? paced.reduce((b, r) => (r.c.duration / r.c.distance! < b.c.duration / b.c.distance! ? r : b)) : null;
    out.push(`## ${s.runSummary}`, '');
    out.push(`- ${s.longest}: ${longest.c.distance} km, ${dateStr(longest.w.date, short)} (${paceStr(longest.c.duration / longest.c.distance!)}/km)`);
    if (fastest) out.push(`- ${s.fastest}: ${paceStr(fastest.c.duration / fastest.c.distance!)}/km, ${fastest.c.distance} km, ${dateStr(fastest.w.date, short)}`);
    const hrRuns = runs.filter(r => r.c.avgHeartRate);
    if (hrRuns.length) out.push(`- ${s.avgHr}: ${Math.round(hrRuns.reduce((a, r) => a + r.c.avgHeartRate!, 0) / hrRuns.length)} bpm`);
    const cadRuns = runs.filter(r => r.c.avgCadence);
    if (cadRuns.length) out.push(`- ${s.cadence}: ${Math.round(cadRuns.reduce((a, r) => a + r.c.avgCadence!, 0) / cadRuns.length)} spm`);
    out.push('');

    const weeks = new Map<number, { start: Date; runs: number; km: number; sec: number; longest: number }>();
    for (const r of runs) {
      const start = startOfWeek(new Date(r.w.date));
      const wk = weeks.get(start.getTime()) || { start, runs: 0, km: 0, sec: 0, longest: 0 };
      wk.runs++;
      wk.km += r.c.distance!;
      wk.sec += r.c.duration;
      wk.longest = Math.max(wk.longest, r.c.distance!);
      weeks.set(start.getTime(), wk);
    }
    if (weeks.size > 1) {
      out.push(`### ${s.weekly}`, '', s.weekCols, '| --- | --- | --- | --- | --- | --- |');
      for (const wk of [...weeks.values()].sort((a, b) => a.start.getTime() - b.start.getTime())) {
        out.push(`| ${wk.start.toLocaleDateString(locale, short)} | ${wk.runs} | ${round(wk.km)} | ${clock(wk.sec)} | ${paceStr(wk.sec / wk.km)} | ${round(wk.longest)} |`);
      }
      out.push('');
    }
  }

  out.push(`## ${s.detail}`, '');

  for (const w of history) {
    const plan = w.planId ? planById.get(w.planId) : undefined;
    const runPerf = w.exercises.find(e => isRun(e.cardioPerformance))?.cardioPerformance;
    // Strava gives the local start time; for the rest, the device's time zone is right.
    const start = runPerf?.startLocal ? new Date(runPerf.startLocal) : new Date(w.date);
    const when = `${start.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${start.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
    out.push(`### ${when} · ${w.planName}`);
    const kind = runPerf?.workoutType ? ` · ${s.workoutTypes[runPerf.workoutType]}` : '';
    out.push(`${s.duration}: ${formatWorkoutDuration(w.duration)}${kind}`, '');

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
      const cardio = c ? cardioLines(c, s) : null;
      if (cardio) line += `: ${cardio.head}`;
      out.push(line);
      // Sub-lines are indented so they stay under their exercise; tables need a blank line around them.
      for (const l of cardio?.sub || []) out.push(l ? (l.startsWith('|') ? `  ${l}` : `  - ${l}`) : '');
      if (e.notes?.trim()) out.push(`  - ${s.notes}: ${e.notes.trim()}`);
      if (c?.privateNote) out.push(`  - ${s.privateNote}: ${c.privateNote}`);
    }
    out.push('');
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
};
