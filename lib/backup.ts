import { Exercise, WorkoutHistory, WorkoutPlan } from '../types';

export const BACKUP_APP = 'gymratting';
export const BACKUP_VERSION = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  exercises: Exercise[];
  plans: WorkoutPlan[];
  history: WorkoutHistory[];
}

export const buildBackup = (data: { exercises: Exercise[]; plans: WorkoutPlan[]; history: WorkoutHistory[] }, now = new Date()): Backup => ({
  app: BACKUP_APP,
  version: BACKUP_VERSION,
  exportedAt: now.toISOString(),
  exercises: data.exercises,
  plans: data.plans,
  history: data.history,
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Reads a backup file. Throws with a short reason when it isn't one; drops rows that are malformed. */
export const parseBackup = (text: string): Backup => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('not_json');
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP) throw new Error('not_backup');
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) throw new Error('newer_version');
  const list = (x: unknown) => (Array.isArray(x) ? x.filter(isObj) : []);
  return {
    app: BACKUP_APP,
    version: raw.version,
    exportedAt: String(raw.exportedAt || ''),
    exercises: list(raw.exercises).filter(e => UUID.test(e.id) && typeof e.name === 'string' && e.category && e.exerciseType) as Exercise[],
    plans: list(raw.plans).filter(p => UUID.test(p.id) && typeof p.name === 'string' && Array.isArray(p.exercises)) as WorkoutPlan[],
    history: list(raw.history).filter(h => UUID.test(h.id) && typeof h.date === 'string' && Array.isArray(h.exercises)) as WorkoutHistory[],
  };
};

/** What a restore would add: only rows the account doesn't have yet (nothing is overwritten). */
export const rowsToRestore = (backup: Backup, current: { exercises: Exercise[]; plans: WorkoutPlan[]; history: WorkoutHistory[] }) => {
  const has = (rows: { id: string }[]) => new Set(rows.map(r => r.id));
  const ex = has(current.exercises), pl = has(current.plans), hi = has(current.history);
  const strava = new Set(current.history.map(h => h.strava_activity_id).filter(Boolean));
  return {
    exercises: backup.exercises.filter(e => !ex.has(e.id)),
    plans: backup.plans.filter(p => !pl.has(p.id)),
    history: backup.history.filter(h => !hi.has(h.id) && !(h.strava_activity_id && strava.has(h.strava_activity_id))),
  };
};
