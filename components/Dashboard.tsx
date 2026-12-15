import { IS_DEMO, exitDemo } from '../lib/demo';
import React, { useMemo, useState } from 'react';
import { useFitness } from '../context/FitnessContext';
import { WorkoutPlan, ExerciseType } from '../types';
import { Play, ChevronRight, Flame, Timer, Layers, RotateCcw, ClipboardList, Dumbbell, Eye } from 'lucide-react';
import SettingsModal from './SettingsModal';
import { useLanguage } from '../context/LanguageContext';
import { Button, Card, SectionTitle, EmptyState } from './ui';
import { formatDuration, formatRelativeDay, formatWorkoutDuration, startOfWeek } from '../lib/format';
import type { Screen } from '../App';

interface DashboardProps {
  setActiveScreen: (screen: Screen) => void;
  onStartWorkout: (plan: WorkoutPlan) => void;
  resumablePlan: WorkoutPlan | null;
}

const Dashboard: React.FC<DashboardProps> = ({ setActiveScreen, onStartWorkout, resumablePlan }) => {
  const { state } = useFitness();
  const { t, language } = useLanguage();
  const [showSettings, setShowSettings] = useState(false);
  const profile = state.profile;
  const latest = state.history[0];

  const getExercise = (id: string) => state.exercises.find(e => e.id === id);

  // Suggest the plan that comes after the last one done, so a split rotates.
  const nextPlan = useMemo(() => {
    if (state.plans.length === 0) return null;
    if (!latest) return state.plans[0];
    const lastPlanned = state.history.find(h => h.planId && state.plans.some(p => p.id === h.planId));
    const lastIndex = lastPlanned ? state.plans.findIndex(p => p.id === lastPlanned.planId) : -1;
    return lastIndex === -1 ? state.plans[0] : state.plans[(lastIndex + 1) % state.plans.length];
  }, [state.plans, latest]);

  const week = useMemo(() => {
    const monday = startOfWeek(new Date());
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
    const trainedDays = new Set(
      state.history.filter(h => new Date(h.date) >= monday).map(h => new Date(h.date).toDateString()),
    );
    const workouts = state.history.filter(h => new Date(h.date) >= monday);
    return {
      days,
      trainedDays,
      count: workouts.length,
      minutes: Math.round(workouts.reduce((acc, h) => acc + h.duration, 0) / 60),
      sets: workouts.reduce((acc, h) => acc + h.exercises.reduce((a, e) => a + (e.sets?.filter(s => !s.isWarmup).length || 0), 0), 0),
    };
  }, [state.history]);

  const weekdayLetter = (d: Date) =>
    d.toLocaleDateString(language === 'it' ? 'it-IT' : 'en-GB', { weekday: 'narrow' });
  const today = new Date().toDateString();

  const exerciseSummary = (exerciseId: string, sets?: { weight: number; reps: number; isWarmup?: boolean }[], duration?: number) => {
    const ex = getExercise(exerciseId);
    if (ex?.exerciseType === ExerciseType.CARDIO) return formatDuration(duration || 0);
    const working = (sets || []).filter(s => !s.isWarmup);
    if (working.length === 0) return '–';
    const best = working.reduce((a, b) => (b.weight > a.weight ? b : a));
    return `${working.length} × ${best.weight} kg`;
  };

  return (
    <div className="mx-auto max-w-3xl">
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}

      <header className="sticky top-0 z-30 bg-bg/90 backdrop-blur-md pt-safe">
        <div className="flex items-center justify-between px-4 pb-3 pt-4">
          <div className="min-w-0">
            <p className="text-sm text-muted">{t('home_greeting')}</p>
            <h1 className="truncate font-display text-[34px] font-bold uppercase leading-none tracking-tight">{profile?.name}</h1>
          </div>
          <button
            onClick={() => setShowSettings(true)}
            aria-label={t('settings_title')}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-raised text-2xl ring-1 ring-line transition-transform active:scale-90"
          >
            {profile?.avatar}
          </button>
        </div>
      </header>

      <div className="space-y-6 px-4 pt-2">
        {IS_DEMO && (
          <div className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3">
            <Eye className="h-5 w-5 shrink-0 text-accent" />
            <p className="min-w-0 flex-1 text-sm"><span className="font-semibold text-accent">{t('demo_banner_title')}</span> <span className="text-muted">{t('demo_banner_text')}</span></p>
            <button onClick={exitDemo} className="shrink-0 text-sm font-semibold text-accent">{t('demo_exit_short')}</button>
          </div>
        )}

        {/* Resume an interrupted workout */}
        {resumablePlan && (
          <button
            onClick={() => onStartWorkout(resumablePlan)}
            className="flex w-full items-center gap-4 rounded-2xl border border-warmup/40 bg-warmup/10 p-4 text-left transition-transform active:scale-[0.98]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-warmup text-bg">
              <RotateCcw className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-warmup">{t('resume_workout_title')}</span>
              <span className="block truncate font-display text-xl font-bold uppercase">{resumablePlan.name}</span>
            </span>
            <ChevronRight className="h-5 w-5 text-warmup" />
          </button>
        )}

        {/* Next workout hero */}
        {nextPlan ? (
          <section className="relative overflow-hidden rounded-3xl bg-accent p-5 text-accent-ink">
            <Dumbbell className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 rotate-[-20deg] opacity-[0.08]" />
            <p className="text-xs font-bold uppercase tracking-[0.16em] opacity-70">{t('next_workout_label')}</p>
            <h2 className="mt-1 font-display text-5xl font-bold uppercase leading-none tracking-tight">{nextPlan.name}</h2>
            <p className="mt-2 line-clamp-2 text-sm font-medium opacity-75">
              {nextPlan.exercises.map(e => getExercise(e.exerciseId)?.name).filter(Boolean).join(' · ')}
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                onClick={() => onStartWorkout(nextPlan)}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-accent-ink text-base font-bold text-accent transition-transform active:scale-[0.97]"
              >
                <Play className="h-5 w-5 fill-current" />
                {t('start_button')}
              </button>
              {state.plans.length > 1 && (
                <button
                  onClick={() => setActiveScreen('plans')}
                  className="flex h-14 items-center rounded-2xl bg-accent-ink/10 px-4 text-sm font-bold transition-transform active:scale-[0.97]"
                >
                  {t('other_plans_button')}
                </button>
              )}
            </div>
          </section>
        ) : (
          <EmptyState
            icon={ClipboardList}
            title={t('no_plans_title')}
            text={t('no_plans_yet')}
            action={<Button onClick={() => setActiveScreen('plans')}>{t('create_plan_button')}</Button>}
          />
        )}

        {/* This week */}
        <section>
          <SectionTitle>{t('this_week_title')}</SectionTitle>
          <Card className="p-4">
            <div className="grid grid-cols-7 gap-1.5">
              {week.days.map(d => {
                const trained = week.trainedDays.has(d.toDateString());
                const isToday = d.toDateString() === today;
                return (
                  <div key={d.toISOString()} className="flex flex-col items-center gap-1.5">
                    <span className={`text-[11px] font-semibold uppercase ${isToday ? 'text-ink' : 'text-faint'}`}>{weekdayLetter(d)}</span>
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold tabular ${
                      trained ? 'bg-accent text-accent-ink' : isToday ? 'ring-2 ring-accent/60 text-ink' : 'bg-raised text-faint'
                    }`}>
                      {d.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 grid grid-cols-3 divide-x divide-line/60 border-t border-line/60 pt-4 text-center">
              {[
                { icon: Flame, value: week.count, label: t('stat_workouts') },
                { icon: Timer, value: week.minutes, label: t('stat_minutes') },
                { icon: Layers, value: week.sets, label: t('stat_sets') },
              ].map(s => (
                <div key={s.label}>
                  <p className="font-display text-3xl font-bold tabular leading-none">{s.value}</p>
                  <p className="mt-1 flex items-center justify-center gap-1 text-xs text-muted"><s.icon className="h-3.5 w-3.5" />{s.label}</p>
                </div>
              ))}
            </div>
          </Card>
        </section>

        {/* Last workout */}
        <section>
          <SectionTitle action={latest && (
            <button onClick={() => setActiveScreen('history')} className="-my-2 flex h-9 items-center gap-0.5 text-sm font-semibold text-accent">
              {t('see_all_button')} <ChevronRight className="h-4 w-4" />
            </button>
          )}>
            {t('last_workout_title')}
          </SectionTitle>
          {latest ? (
            <Card className="p-4">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="truncate font-display text-2xl font-bold uppercase leading-none">{latest.planName}</h3>
                <span className="shrink-0 text-sm text-muted">{formatRelativeDay(latest.date, language)} · {formatWorkoutDuration(latest.duration)}</span>
              </div>
              <ul className="divide-y divide-line/60">
                {latest.exercises.slice(0, 4).map((ex, i) => (
                  <li key={`${ex.exerciseId}-${i}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="truncate">{getExercise(ex.exerciseId)?.name || t('unknown_exercise')}</span>
                    <span className="shrink-0 font-semibold tabular text-muted">{exerciseSummary(ex.exerciseId, ex.sets, ex.cardioPerformance?.duration)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Card className="p-4 text-sm text-muted">{t('no_workout_history_yet')}</Card>
          )}
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
