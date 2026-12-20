import React, { useEffect, useMemo, useState } from 'react';
import { useFitness } from '../context/FitnessContext';
import { WorkoutHistory, ExerciseType, CardioPerformance } from '../types';
import { Trash2, RefreshCw, ChevronRight, CalendarDays, Timer, Layers, Sparkles, Copy, Share2, Download } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Button, Card, Chip, EmptyState, IconButton, ScreenHeader, Sheet, useFeedback, cx } from './ui';
import { formatDate, formatDuration, formatWorkoutDuration } from '../lib/format';
import { buildWorkoutExport, filterWorkoutsByRange, ExportRange } from '../lib/exportWorkouts';
import { formatNumber, formatPace } from '../lib/analytics';
import { stravaCall } from '../lib/strava';
import { IS_DEMO } from '../lib/demo';

const workingSets = (w: WorkoutHistory) => w.exercises.reduce((acc, e) => acc + (e.sets?.filter(s => !s.isWarmup).length || 0), 0);
const volume = (w: WorkoutHistory) =>
  w.exercises.reduce((acc, e) => acc + (e.sets || []).filter(s => !s.isWarmup).reduce((a, s) => a + s.weight * s.reps, 0), 0);

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without the async clipboard API (or without permission).
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  }
};

/** A Strava run whose full details (splits, laps...) have not been read yet. */
const needsStravaDetails = (w: WorkoutHistory) =>
  !!w.strava_activity_id && !w.exercises[0]?.cardioPerformance?.detailVersion;

const ExportSheet: React.FC<{ onClose: () => void; workoutId?: string }> = ({ onClose, workoutId }) => {
  const { state, refetchUserData } = useFitness();
  const { t, language } = useLanguage();
  const { toast } = useFeedback();
  const [range, setRange] = useState<ExportRange>('30');
  const [includePrompt, setIncludePrompt] = useState(true);

  const workouts = useMemo(
    () => (workoutId ? state.history.filter(w => w.id === workoutId) : filterWorkoutsByRange(state.history, range)),
    [workoutId, state.history, range],
  );

  // Right after a run, Strava may not have had the splits yet at the last sync:
  // read the missing details now, so the export has everything.
  const [stravaState, setStravaState] = useState<'idle' | 'loading' | 'done'>('idle');
  const missingDetails = workouts.some(needsStravaDetails);
  useEffect(() => {
    if (IS_DEMO || !missingDetails || stravaState !== 'idle') return;
    setStravaState('loading');
    stravaCall<{ imported: number; enriched?: number }>('sync')
      .then(r => (r.imported > 0 || (r.enriched ?? 0) > 0 ? refetchUserData() : undefined))
      .catch(e => console.warn('Strava sync failed', e))
      .finally(() => setStravaState('done'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingDetails]);
  const text = useMemo(
    () => buildWorkoutExport({ history: workouts, exercises: state.exercises, plans: state.plans, language, includePrompt }),
    [workouts, state.exercises, state.plans, language, includePrompt],
  );

  const ranges: { value: ExportRange; label: string }[] = [
    { value: 'last', label: t('export_range_last') },
    { value: '7', label: t('export_range_days', { n: 7 }) },
    { value: '30', label: t('export_range_days', { n: 30 }) },
    { value: '90', label: t('export_range_days', { n: 90 }) },
    { value: 'all', label: t('export_range_all') },
  ];

  const fileName = `gymratting-workouts-${new Date().toISOString().slice(0, 10)}.md`;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    if (await copyText(text)) toast(t('export_copied_toast'));
    else toast(t('export_copy_failed'), 'error');
  };

  const handleShare = async () => {
    try {
      const file = new File([text], fileName, { type: 'text/markdown' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: t('export_ai_title') });
      else await navigator.share({ text, title: t('export_ai_title') });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast(t('export_share_failed'), 'error');
    }
  };

  const handleDownload = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const empty = workouts.length === 0;

  return (
    <Sheet
      title={t('export_ai_title')}
      onClose={onClose}
      size="lg"
      footer={
        <div className="grid grid-cols-3 gap-2">
          <Button onClick={handleCopy} disabled={empty}><Copy className="h-4 w-4" />{t('export_copy')}</Button>
          <Button variant="secondary" onClick={handleShare} disabled={empty || !canShare}><Share2 className="h-4 w-4" />{t('export_share')}</Button>
          <Button variant="secondary" onClick={handleDownload} disabled={empty}><Download className="h-4 w-4" />{t('export_download')}</Button>
        </div>
      }
    >
      <p className="mb-4 text-sm text-muted">{t('export_ai_subtitle')}</p>

      {stravaState === 'loading' && (
        <p className="mb-4 flex items-center gap-2 rounded-2xl bg-raised px-4 py-3 text-sm text-muted">
          <RefreshCw className="h-4 w-4 shrink-0 animate-spin" />{t('export_strava_loading')}
        </p>
      )}
      {stravaState === 'done' && missingDetails && (
        <p className="mb-4 rounded-2xl bg-raised px-4 py-3 text-sm text-muted">{t('export_strava_pending')}</p>
      )}

      {!workoutId && (
        <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 pb-1">
          {ranges.map(r => (
            <Chip key={r.value} active={range === r.value} onClick={() => setRange(r.value)}>{r.label}</Chip>
          ))}
        </div>
      )}

      <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-2xl bg-raised px-4 py-3">
        <input
          type="checkbox"
          checked={includePrompt}
          onChange={e => setIncludePrompt(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
        />
        <span>
          <span className="block text-sm font-semibold">{t('export_include_prompt')}</span>
          <span className="block text-xs text-muted">{t('export_include_prompt_hint')}</span>
        </span>
      </label>

      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
        {t('export_preview', { count: workouts.length })}
      </p>
      {empty ? (
        <p className="rounded-2xl bg-raised px-4 py-6 text-center text-sm text-muted">{t('export_empty')}</p>
      ) : (
        <pre className="max-h-[40dvh] overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-raised p-4 font-mono text-xs leading-relaxed text-ink">{text}</pre>
      )}
    </Sheet>
  );
};

/** Stats grid, per-km splits and best efforts of a cardio session (rich for Strava runs). */
const CardioDetails: React.FC<{ perf: CardioPerformance }> = ({ perf }) => {
  const { t, language } = useLanguage();
  const pace = perf.distance && perf.duration ? perf.duration / perf.distance : null;
  const stats = [
    { label: t('run_distance'), value: perf.distance ? `${formatNumber(perf.distance, language, 2)} km` : null },
    { label: t('run_moving_time'), value: formatDuration(perf.duration) },
    { label: t('run_avg_pace'), value: pace ? `${formatPace(pace)} /km` : null },
    { label: t('run_elapsed_time'), value: perf.elapsedTime && perf.elapsedTime - perf.duration > 30 ? formatDuration(perf.elapsedTime) : null },
    { label: t('run_elevation'), value: perf.elevationGain != null ? `${Math.round(perf.elevationGain)} m` : null },
    { label: t('run_avg_hr'), value: perf.avgHeartRate ? `${perf.avgHeartRate} bpm` : null },
    { label: t('run_max_hr'), value: perf.maxHeartRate ? `${perf.maxHeartRate} bpm` : null },
    { label: t('run_cadence'), value: perf.avgCadence ? `${perf.avgCadence} spm` : null },
    { label: t('run_calories'), value: perf.calories ? `${perf.calories} kcal` : null },
  ].filter((x): x is { label: string; value: string } => !!x.value);

  const splits = (perf.splits || []).filter(sp => sp.distance >= 100 && sp.movingTime > 0);
  const paces = splits.map(sp => sp.movingTime / (sp.distance / 1000));
  const fastest = Math.min(...paces);
  const slowest = Math.max(...paces);

  return (
    <div className="mt-3 space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {stats.map(x => (
          <div key={x.label} className="rounded-xl bg-raised px-2 py-2 text-center">
            <p className="text-sm font-semibold tabular">{x.value}</p>
            <p className="text-[10px] text-muted">{x.label}</p>
          </div>
        ))}
      </div>

      {splits.length > 1 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('run_splits')}</p>
          <div className="space-y-1">
            {splits.map((sp, i) => {
              const p = paces[i];
              // Bar length: faster km = longer bar, scaled between the slowest and fastest km.
              const width = slowest > fastest ? 35 + 65 * ((slowest - p) / (slowest - fastest)) : 100;
              return (
                <div key={sp.km} className="flex items-center gap-2 text-xs tabular">
                  <span className="w-8 shrink-0 text-muted">{sp.distance < 950 ? formatNumber(sp.distance / 1000, language, 2) : sp.km}</span>
                  <div className="h-5 flex-1 rounded bg-raised">
                    <div className={cx('flex h-full items-center rounded px-2 font-semibold', p === fastest ? 'bg-accent text-accent-ink' : 'bg-cardio/25 text-ink')} style={{ width: `${width}%` }}>
                      {formatPace(p)}
                    </div>
                  </div>
                  <span className="w-12 shrink-0 text-right text-muted">{sp.elevationDiff != null ? `${sp.elevationDiff > 0 ? '+' : ''}${Math.round(sp.elevationDiff)} m` : ''}</span>
                  {splits.some(x => x.avgHeartRate) && <span className="w-14 shrink-0 text-right text-muted">{sp.avgHeartRate ? `${sp.avgHeartRate} bpm` : ''}</span>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {perf.bestEfforts && perf.bestEfforts.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t('run_best_efforts')}</p>
          <div className="flex flex-wrap gap-1.5">
            {perf.bestEfforts.map(e => (
              <span key={e.name} className="rounded-lg bg-raised px-2.5 py-1.5 text-sm tabular">
                <span className="mr-1.5 text-xs font-bold opacity-60">{e.name}</span>{formatDuration(e.time)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const HistoryDetailSheet: React.FC<{ workout: WorkoutHistory; onClose: () => void }> = ({ workout, onClose }) => {
  const { state, deleteWorkoutFromHistory } = useFitness();
  const { t, language } = useLanguage();
  const { confirm } = useFeedback();
  const [exporting, setExporting] = useState(false);
  const getExercise = (id: string) => state.exercises.find(e => e.id === id);

  const handleDelete = async () => {
    const ok = await confirm({
      title: t('delete_history_title'),
      message: t('delete_history_confirm'),
      confirmLabel: t('delete_label'),
      cancelLabel: t('cancel_button'),
      danger: true,
    });
    if (ok) {
      deleteWorkoutFromHistory(workout.id);
      onClose();
    }
  };

  return (
    <Sheet
      title={workout.planName}
      onClose={onClose}
      size="lg"
      headerAction={
        <>
          <IconButton label={t('export_ai_button')} onClick={() => setExporting(true)}><Sparkles className="h-5 w-5" /></IconButton>
          <IconButton label={t('delete_label')} tone="danger" onClick={handleDelete}><Trash2 className="h-5 w-5" /></IconButton>
        </>
      }
    >
      {exporting && <ExportSheet workoutId={workout.id} onClose={() => setExporting(false)} />}
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        {[
          { icon: CalendarDays, value: formatDate(workout.date, language, { day: 'numeric', month: 'short' }) },
          { icon: Timer, value: formatWorkoutDuration(workout.duration) },
          workingSets(workout) === 0 && workout.exercises[0]?.cardioPerformance?.distance
            ? { icon: Layers, value: `${formatNumber(workout.exercises[0].cardioPerformance.distance, language, 2)} km` }
            : { icon: Layers, value: `${workingSets(workout)} ${t('sets_label')}` },
        ].map((s, i) => (
          <div key={i} className="rounded-2xl bg-raised px-2 py-3">
            <s.icon className="mx-auto mb-1 h-4 w-4 text-muted" />
            <p className="text-sm font-semibold tabular">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {workout.exercises.map((ex, index) => {
          const exercise = getExercise(ex.exerciseId);
          let warm = 0;
          let work = 0;
          return (
            <div key={index} className="rounded-2xl bg-raised/60 p-4">
              <h3 className="font-semibold">{exercise?.name || t('unknown_exercise')}</h3>
              {ex.notes && <p className="mt-1 text-sm italic text-muted">{ex.notes}</p>}

              {exercise?.exerciseType === ExerciseType.STRENGTH && ex.sets && ex.sets.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ex.sets.map((set, i) => {
                    const label = set.isWarmup ? `${t('warmup_short')}${++warm}` : String(++work);
                    return (
                      <span key={i} className={cx('rounded-lg px-2.5 py-1.5 text-sm tabular', set.isWarmup ? 'bg-warmup/10 text-warmup' : 'bg-raised text-ink')}>
                        <span className="mr-1.5 text-xs font-bold opacity-60">{label}</span>
                        {set.weight} × {set.reps}
                      </span>
                    );
                  })}
                </div>
              )}

              {ex.cardioPerformance && <CardioDetails perf={ex.cardioPerformance} />}
            </div>
          );
        })}
      </div>

      {workout.strava_activity_id && (
        <a
          href={`https://www.strava.com/activities/${workout.strava_activity_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 block text-center text-sm font-semibold text-[#FC4C02]"
        >
          {t('run_view_on_strava')}
        </a>
      )}
    </Sheet>
  );
};

const HistoryScreen: React.FC = () => {
  const { state, refetchUserData } = useFitness();
  const { t, language } = useLanguage();
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutHistory | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refetchUserData();
    } catch (error) {
      console.error('Failed to refresh history:', error);
    } finally {
      setIsRefreshing(false);
    }
  };

  const months = useMemo(() => {
    const groups: { key: string; label: string; items: WorkoutHistory[] }[] = [];
    for (const w of state.history) {
      const d = new Date(w.date);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      let group = groups.find(g => g.key === key);
      if (!group) {
        group = { key, label: formatDate(w.date, language, { month: 'long', year: 'numeric' }), items: [] };
        groups.push(group);
      }
      group.items.push(w);
    }
    return groups;
  }, [state.history, language]);

  return (
    <div className="mx-auto max-w-3xl">
      <ScreenHeader
        title={t('history_title')}
        subtitle={t('history_count', { count: state.history.length })}
        actions={
          <>
            <IconButton label={t('export_ai_button')} onClick={() => setIsExporting(true)} disabled={state.history.length === 0}>
              <Sparkles className="h-5 w-5" />
            </IconButton>
            <IconButton label={t('refresh_button')} onClick={handleRefresh} disabled={isRefreshing}>
              <RefreshCw className={cx('h-5 w-5', isRefreshing && 'animate-spin')} />
            </IconButton>
          </>
        }
      />
      {isExporting && <ExportSheet onClose={() => setIsExporting(false)} />}
      {selectedWorkout && <HistoryDetailSheet workout={selectedWorkout} onClose={() => setSelectedWorkout(null)} />}

      <div className="space-y-6 px-4">
        {months.map(month => (
          <section key={month.key}>
            <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{month.label}</h2>
            <Card className="divide-y divide-line/60 overflow-hidden">
              {month.items.map(workout => {
                const d = new Date(workout.date);
                const vol = volume(workout);
                return (
                  <button
                    key={workout.id}
                    onClick={() => setSelectedWorkout(workout)}
                    className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-raised active:bg-raised"
                  >
                    <span className="flex w-11 shrink-0 flex-col items-center">
                      <span className="text-[11px] font-semibold uppercase text-faint">
                        {d.toLocaleDateString(language === 'it' ? 'it-IT' : 'en-GB', { weekday: 'short' })}
                      </span>
                      <span className="font-display text-3xl font-bold leading-none tabular">{d.getDate()}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-xl font-bold uppercase leading-tight">{workout.planName}</span>
                      <span className="block text-sm text-muted tabular">
                        {formatWorkoutDuration(workout.duration)}
                        {workingSets(workout) > 0 && ` · ${workingSets(workout)} ${t('sets_label')}`}
                        {vol > 0 && ` · ${Math.round(vol).toLocaleString(language === 'it' ? 'it-IT' : 'en-GB')} kg`}
                        {workingSets(workout) === 0 && (() => {
                          const c = workout.exercises.find(e => e.cardioPerformance?.distance)?.cardioPerformance;
                          return c?.distance ? ` · ${formatNumber(c.distance, language, 2)} km · ${formatPace(c.duration / c.distance)} /km` : '';
                        })()}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-faint" />
                  </button>
                );
              })}
            </Card>
          </section>
        ))}
        {state.history.length === 0 && <EmptyState icon={CalendarDays} title={t('no_history_title')} text={t('no_history_yet')} />}
      </div>
    </div>
  );
};

export default HistoryScreen;
