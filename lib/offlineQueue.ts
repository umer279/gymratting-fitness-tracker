import { WorkoutHistory } from '../types';

/** Workouts that couldn't be saved (no network, server error), kept on the device until they are sent. */
const KEY = 'gymratting_pending_workouts';

export const readPending = (userId: string): WorkoutHistory[] => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '[]') as WorkoutHistory[];
    return Array.isArray(all) ? all.filter(w => w.user_id === userId) : [];
  } catch {
    return [];
  }
};

const writeAll = (rows: WorkoutHistory[]) => {
  try {
    if (rows.length) localStorage.setItem(KEY, JSON.stringify(rows));
    else localStorage.removeItem(KEY);
  } catch (e) {
    console.error('Failed to store pending workouts', e);
  }
};

const readAll = (): WorkoutHistory[] => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(all) ? all : [];
  } catch {
    return [];
  }
};

export const addPending = (workout: WorkoutHistory) => writeAll([...readAll().filter(w => w.id !== workout.id), workout]);

export const removePending = (ids: string[]) => writeAll(readAll().filter(w => !ids.includes(w.id)));

/** Server history plus pending workouts it doesn't have yet, newest first. */
export const mergePending = (server: WorkoutHistory[], pending: WorkoutHistory[]) => {
  const ids = new Set(server.map(w => w.id));
  return [...server, ...pending.filter(w => !ids.has(w.id))].sort((a, b) => +new Date(b.date) - +new Date(a.date));
};
