import React, { useMemo, useState } from 'react';
import { useFitness } from '../context/FitnessContext';
import { WorkoutHistory, ExerciseType } from '../types';
import { Trash2, RefreshCw, ChevronRight, CalendarDays, Timer, Layers } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Card, EmptyState, IconButton, ScreenHeader, Sheet, useFeedback, cx } from './ui';
import { formatDate, formatDuration, formatWorkoutDuration } from '../lib/format';

const workingSets = (w: WorkoutHistory) => w.exercises.reduce((acc, e) => acc + (e.sets?.filter(s => !s.isWarmup).length || 0), 0);
const volume = (w: WorkoutHistory) =>
  w.exercises.reduce((acc, e) => acc + (e.sets || []).filter(s => !s.isWarmup).reduce((a, s) => a + s.weight * s.reps, 0), 0);

const HistoryDetailSheet: React.FC<{ workout: WorkoutHistory; onClose: () => void }> = ({ workout, onClose }) => {
  const { state, deleteWorkoutFromHistory } = useFitness();
  const { t, language } = useLanguage();
  const { confirm } = useFeedback();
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
      headerAction={<IconButton label={t('delete_label')} tone="danger" onClick={handleDelete}><Trash2 className="h-5 w-5" /></IconButton>}
    >
      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        {[
          { icon: CalendarDays, value: formatDate(workout.date, language, { day: 'numeric', month: 'short' }) },
          { icon: Timer, value: formatWorkoutDuration(workout.duration) },
          { icon: Layers, value: `${workingSets(workout)} ${t('sets_label')}` },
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

              {exercise?.exerciseType === ExerciseType.CARDIO && ex.cardioPerformance && (
                <p className="mt-2 text-sm text-muted tabular">
                  {formatDuration(ex.cardioPerformance.duration)}
                  {ex.cardioPerformance.distance ? ` · ${ex.cardioPerformance.distance} km` : ''}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
};

const HistoryScreen: React.FC = () => {
  const { state, refetchUserData } = useFitness();
  const { t, language } = useLanguage();
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutHistory | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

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
          <IconButton label={t('refresh_button')} onClick={handleRefresh} disabled={isRefreshing}>
            <RefreshCw className={cx('h-5 w-5', isRefreshing && 'animate-spin')} />
          </IconButton>
        }
      />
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
                        {formatWorkoutDuration(workout.duration)} · {workingSets(workout)} {t('sets_label')}
                        {vol > 0 && ` · ${Math.round(vol).toLocaleString(language === 'it' ? 'it-IT' : 'en-GB')} kg`}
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
