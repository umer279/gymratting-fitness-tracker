const localeFor = (language: string) => (language === 'it' ? 'it-IT' : 'en-GB');

export const formatDate = (iso: string, language: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Date(iso).toLocaleDateString(localeFor(language), opts);

/** "oggi", "ieri", "3 giorni fa" or a short date for older entries. */
export const formatRelativeDay = (iso: string, language: string) => {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(new Date(iso))) / 86400000);
  if (days < 7) {
    return new Intl.RelativeTimeFormat(localeFor(language), { numeric: 'auto' }).format(-days, 'day');
  }
  return formatDate(iso, language);
};

/** 3725 -> "1h 02m", 620 -> "10m 20s". */
export const formatDuration = (totalSeconds: number) => {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m ${String(sec).padStart(2, '0')}s`;
};

/** Whole workouts: 3725 -> "1h 02m", 3300 -> "55 min". */
export const formatWorkoutDuration = (totalSeconds: number) => {
  const m = Math.round((totalSeconds || 0) / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`;
};

/** Stopwatch style: 01:02:05 or 02:05. */
export const formatClock = (totalSeconds: number) => {
  const s = Math.max(0, totalSeconds);
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${m}:${sec}` : `${m}:${sec}`;
};

/** Monday of the week that contains `date`, at 00:00 local time. */
export const startOfWeek = (date: Date) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d;
};
