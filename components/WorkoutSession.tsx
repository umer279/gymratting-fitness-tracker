import { IS_DEMO } from '../lib/demo';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { WorkoutPlan, PerformedSet, PerformedExercise, PlanExercise, ExerciseType } from '../types';
import { useFitness } from '../context/FitnessContext';
import { ChevronLeft, ChevronRight, Check, ListOrdered, ArrowUp, ArrowDown, Replace, Trash2, X, Plus, Minus, StickyNote, Flag, Timer, TrendingUp } from 'lucide-react';
import ExerciseSelectionModal from './ExerciseSelectionModal';
import { useLanguage } from '../context/LanguageContext';
import { Button, IconButton, Sheet, cx, useFeedback } from './ui';
import { formatClock, formatDuration } from '../lib/format';
import { suggestProgression } from '../lib/progression';
import { clampRest, getRest, setRest, signalRestOver, unlockSound } from '../lib/restTimer';

interface WorkoutSessionProps {
  plan: WorkoutPlan;
  /** saved = a workout was written to history. */
  onFinish: (saved: boolean) => void;
}

type StrengthSessionSet = { weight: string; reps: string };
type CardioSessionData = { minutes: string; seconds: string; distance: string };

interface ActiveSessionState {
  planId: string;
  sessionExercises: PlanExercise[];
  currentExerciseIndex: number;
  strengthSessionData: Record<string, StrengthSessionSet[]>;
  cardioSessionData: Record<string, CardioSessionData>;
  sessionNotes: Record<string, string>;
  startTime: number;
  // Rest timer between sets (kept here so it survives a reload).
  rest?: { exerciseId: string; endsAt: number; total: number } | null;
}

// The demo keeps its own key, so it never touches a real workout in progress on the same device.
const SESSION_STORAGE_KEY = IS_DEMO ? 'gymratting_active_session_demo' : 'gymratting_active_session';

export const readSavedSessionPlanId = (): string | null => {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ActiveSessionState).planId ?? null : null;
  } catch {
    return null;
  }
};

const emptySets = (count: number): StrengthSessionSet[] => Array.from({ length: count }, () => ({ weight: '', reps: '' }));
const cardioDefaults = (duration = 0): CardioSessionData => ({ minutes: String(Math.floor(duration / 60)), seconds: String(duration % 60), distance: '' });

const EditSessionSheet: React.FC<{
  exercises: PlanExercise[];
  currentIndex: number;
  onReorder: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onStartReplace: (index: number) => void;
  onAdd: () => void;
  onJump: (index: number) => void;
  onClose: () => void;
}> = ({ exercises, currentIndex, onReorder, onRemove, onStartReplace, onAdd, onJump, onClose }) => {
  const { state } = useFitness();
  const { t } = useLanguage();
  const getExerciseName = (id: string) => state.exercises.find(e => e.id === id)?.name || t('unknown_exercise');

  return (
    <Sheet title={t('edit_session_title')} onClose={onClose} size="lg"
      footer={<Button variant="secondary" size="lg" block onClick={onAdd}><Plus className="h-5 w-5" />{t('add_exercise_button')}</Button>}
    >
      <ul className="space-y-2">
        {exercises.map((pe, index) => (
          <li key={`${pe.exerciseId}-${index}`} className={cx('flex items-center gap-1 rounded-2xl bg-raised py-1 pl-3 pr-1', index === currentIndex && 'ring-1 ring-accent')}>
            <button onClick={() => { onJump(index); onClose(); }} className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
              <span className="w-5 shrink-0 font-display text-lg font-bold text-faint tabular">{index + 1}</span>
              <span className="truncate font-semibold">{getExerciseName(pe.exerciseId)}</span>
            </button>
            <IconButton label="Su" onClick={() => onReorder(index, index - 1)} disabled={index === 0} className="h-10 w-10"><ArrowUp className="h-4 w-4" /></IconButton>
            <IconButton label="Giù" onClick={() => onReorder(index, index + 1)} disabled={index === exercises.length - 1} className="h-10 w-10"><ArrowDown className="h-4 w-4" /></IconButton>
            <IconButton label={t('replace_exercise_label')} onClick={() => onStartReplace(index)} className="h-10 w-10"><Replace className="h-4 w-4" /></IconButton>
            <IconButton label={t('remove_label')} tone="danger" onClick={() => onRemove(index)} disabled={exercises.length === 1} className="h-10 w-10"><Trash2 className="h-4 w-4" /></IconButton>
          </li>
        ))}
      </ul>
    </Sheet>
  );
};

/** Countdown shown above the bottom bar after a set. Vibrates and beeps when it ends. */
const RestTimerBar: React.FC<{
  rest: { endsAt: number; total: number };
  onAdjust: (delta: number) => void;
  onClose: () => void;
}> = ({ rest, onAdjust, onClose }) => {
  const { t } = useLanguage();
  const [now, setNow] = useState(Date.now());
  const signalled = useRef(false);
  const remaining = Math.ceil((rest.endsAt - now) / 1000);
  const over = remaining <= 0;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { signalled.current = rest.endsAt <= Date.now(); }, [rest.endsAt]);
  useEffect(() => {
    if (!over || signalled.current) return;
    signalled.current = true;
    signalRestOver();
  }, [over]);
  // Hide a few seconds after the end.
  useEffect(() => {
    if (!over) return;
    const timer = setTimeout(onClose, Math.max(0, rest.endsAt + 5000 - Date.now()));
    return () => clearTimeout(timer);
  }, [over, rest.endsAt, onClose]);

  const pct = over ? 100 : Math.min(100, ((rest.total - remaining) / rest.total) * 100);
  return (
    <div className="fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 px-4" role="timer" aria-live="polite">
      <div className={cx('relative mx-auto max-w-xl overflow-hidden rounded-2xl border shadow-lg', over ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-raised')}>
        {!over && <div className="absolute inset-y-0 left-0 bg-accent/15 transition-[width] duration-300" style={{ width: `${pct}%` }} />}
        <div className="relative flex items-center gap-2 py-2 pl-4 pr-2">
          <Timer className="h-5 w-5 shrink-0" />
          <p className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] opacity-70">{over ? t('rest_over') : t('rest_label')}</span>
            <span className="font-display text-2xl font-bold leading-none tabular">{over ? t('rest_go') : formatClock(remaining)}</span>
          </p>
          {!over && (
            <>
              <Button variant="secondary" size="sm" onClick={() => onAdjust(-15)} aria-label={t('rest_minus_label')}>−15</Button>
              <Button variant="secondary" size="sm" onClick={() => onAdjust(15)} aria-label={t('rest_plus_label')}>+15</Button>
            </>
          )}
          <IconButton label={t('rest_skip_label')} onClick={onClose} className="h-10 w-10"><X className="h-5 w-5" /></IconButton>
        </div>
      </div>
    </div>
  );
};

/** Keeps the screen on while the workout is open (where the browser allows it). */
const useWakeLock = () => {
  useEffect(() => {
    const nav = navigator as any;
    if (!nav.wakeLock?.request) return;
    let lock: any = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || lock) return;
      try {
        lock = await nav.wakeLock.request('screen');
        if (cancelled) { lock.release(); return; }
        lock.addEventListener?.('release', () => { lock = null; });
      } catch { /* refused, e.g. battery saver */ }
    };
    // The lock is dropped when the app goes to the background: take it again on return.
    const onVisible = () => { if (document.visibilityState === 'visible') acquire(); };
    acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release?.();
    };
  }, []);
};

const WorkoutSession: React.FC<WorkoutSessionProps> = ({ plan, onFinish }) => {
  const { state, addWorkoutToHistory } = useFitness();
  const { t, tCategory } = useLanguage();
  const { confirm, toast } = useFeedback();
  useWakeLock();

  const [sessionState, setSessionState] = useState<ActiveSessionState>(() => {
    try {
      const savedSessionJSON = localStorage.getItem(SESSION_STORAGE_KEY);
      if (savedSessionJSON) {
        const savedSession = JSON.parse(savedSessionJSON) as ActiveSessionState;
        if (savedSession.planId === plan.id) {
          return savedSession;
        }
      }
    } catch (e) {
      console.error('Failed to load saved session:', e);
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }

    const initialStrengthData: Record<string, StrengthSessionSet[]> = {};
    const initialCardioData: Record<string, CardioSessionData> = {};
    plan.exercises.forEach(pe => {
      const exercise = state.exercises.find(ex => ex.id === pe.exerciseId);
      if (exercise?.exerciseType === ExerciseType.STRENGTH) {
        initialStrengthData[pe.exerciseId] = emptySets((pe.numberOfSets || 3) + (pe.numberOfWarmupSets || 0));
      } else if (exercise?.exerciseType === ExerciseType.CARDIO) {
        initialCardioData[pe.exerciseId] = cardioDefaults(pe.duration);
      }
    });

    return {
      planId: plan.id,
      sessionExercises: plan.exercises,
      currentExerciseIndex: 0,
      strengthSessionData: initialStrengthData,
      cardioSessionData: initialCardioData,
      sessionNotes: {},
      startTime: Date.now(),
    };
  });

  const { sessionExercises, currentExerciseIndex, strengthSessionData, cardioSessionData, sessionNotes, startTime } = sessionState;

  useEffect(() => {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionState));
    } catch (e) {
      console.error('Failed to save session state:', e);
    }
  }, [sessionState]);

  const [elapsedTime, setElapsedTime] = useState(0);
  const [isEditingSession, setIsEditingSession] = useState(false);
  const [selectingFor, setSelectingFor] = useState<{ mode: 'replace'; index: number } | { mode: 'add' } | null>(null);
  const [showFinish, setShowFinish] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const currentPlanExercise = sessionExercises[currentExerciseIndex];
  const currentExercise = useMemo(
    () => state.exercises.find(ex => ex.id === currentPlanExercise?.exerciseId),
    [state.exercises, currentPlanExercise],
  );

  const previousPerformance = useMemo((): PerformedExercise | null => {
    if (!currentExercise) return null;
    for (const workout of state.history) {
      const performed = workout.exercises.find(e => e.exerciseId === currentExercise.id);
      if (performed && (performed.sets || performed.cardioPerformance)) return performed;
    }
    return null;
  }, [currentExercise, state.history]);

  // Keep the current exercise chip visible.
  useEffect(() => {
    chipRefs.current[currentExerciseIndex]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    setShowNotes(false);
    window.scrollTo({ top: 0 });
  }, [currentExerciseIndex]);

  useEffect(() => {
    const tick = () => setElapsedTime(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startTime]);

  const setIndex = (index: number) =>
    setSessionState(s => ({ ...s, currentExerciseIndex: Math.min(Math.max(0, index), s.sessionExercises.length - 1) }));

  const startRest = (exerciseId: string) => {
    unlockSound();
    const total = getRest(exerciseId);
    setSessionState(s => ({ ...s, rest: { exerciseId, endsAt: Date.now() + total * 1000, total } }));
  };
  const adjustRest = (delta: number) => {
    setSessionState(s => {
      if (!s.rest) return s;
      const total = clampRest(s.rest.total + delta);
      setRest(s.rest.exerciseId, total); // remembered for this exercise next time
      return { ...s, rest: { ...s.rest, total, endsAt: s.rest.endsAt + (total - s.rest.total) * 1000 } };
    });
  };
  const closeRest = React.useCallback(() => setSessionState(s => (s.rest ? { ...s, rest: null } : s)), []);
  // Reps value when the field got focus: a changed value on blur means a set was just logged.
  const repsOnFocus = useRef('');

  const handleStrengthChange = (exerciseId: string, setIdx: number, field: 'weight' | 'reps', value: string) => {
    setSessionState(current => {
      const exerciseSets = [...(current.strengthSessionData[exerciseId] || [])];
      exerciseSets[setIdx] = { ...exerciseSets[setIdx], [field]: value.replace(',', '.') };
      return { ...current, strengthSessionData: { ...current.strengthSessionData, [exerciseId]: exerciseSets } };
    });
  };

  const changeSetCount = (exerciseId: string, delta: 1 | -1) => {
    setSessionState(current => {
      const exerciseSets = [...(current.strengthSessionData[exerciseId] || [])];
      if (delta === 1) {
        const last = exerciseSets[exerciseSets.length - 1];
        exerciseSets.push({ weight: last?.weight || '', reps: '' });
      } else if (exerciseSets.length > 1) {
        exerciseSets.pop();
      }
      return { ...current, strengthSessionData: { ...current.strengthSessionData, [exerciseId]: exerciseSets } };
    });
  };

  /** Fill an empty set with what was done last time (or the set above). */
  const fillSet = (exerciseId: string, setIdx: number) => {
    const sets = strengthSessionData[exerciseId] || [];
    const set = sets[setIdx];
    if (set?.reps) {
      handleStrengthChange(exerciseId, setIdx, 'reps', '');
      return;
    }
    const prev = previousPerformance?.sets?.[setIdx];
    const above = sets[setIdx - 1];
    const weight = set?.weight || (prev ? String(prev.weight) : above?.weight || '');
    const reps = prev ? String(prev.reps) : above?.reps || '';
    if (!reps) return;
    setSessionState(current => {
      const exerciseSets = [...(current.strengthSessionData[exerciseId] || [])];
      exerciseSets[setIdx] = { weight, reps };
      return { ...current, strengthSessionData: { ...current.strengthSessionData, [exerciseId]: exerciseSets } };
    });
    startRest(exerciseId);
  };

  /** Put the suggested weight in the working sets not done yet. */
  const applyWeight = (exerciseId: string, weight: number, warmups: number) => {
    setSessionState(current => {
      const exerciseSets = (current.strengthSessionData[exerciseId] || []).map((s, i) =>
        i >= warmups && !(parseInt(s.reps, 10) > 0) ? { ...s, weight: String(weight) } : s);
      return { ...current, strengthSessionData: { ...current.strengthSessionData, [exerciseId]: exerciseSets } };
    });
  };

  const handleCardioChange = (exerciseId: string, field: keyof CardioSessionData, value: string) => {
    setSessionState(current => ({
      ...current,
      cardioSessionData: {
        ...current.cardioSessionData,
        [exerciseId]: { ...(current.cardioSessionData[exerciseId] || { minutes: '', seconds: '', distance: '' }), [field]: value.replace(',', '.') },
      },
    }));
  };

  const handleNoteChange = (exerciseId: string, text: string) => {
    setSessionState(current => ({ ...current, sessionNotes: { ...current.sessionNotes, [exerciseId]: text } }));
  };

  const buildPerformedExercises = (): PerformedExercise[] =>
    sessionExercises
      .map((planEx): PerformedExercise | null => {
        const exercise = state.exercises.find(ex => ex.id === planEx.exerciseId);
        const notes = sessionNotes[planEx.exerciseId];

        if (exercise?.exerciseType === ExerciseType.STRENGTH) {
          const setsData = strengthSessionData[planEx.exerciseId] || [];
          const warmupSetsCount = planEx.numberOfWarmupSets || 0;
          const performedSets: PerformedSet[] = setsData
            .map((s, index) => ({
              weight: parseFloat(s.weight) || 0,
              reps: parseInt(s.reps, 10) || 0,
              isWarmup: index < warmupSetsCount,
            }))
            .filter(s => s.reps > 0);
          return performedSets.length > 0 || notes ? { exerciseId: planEx.exerciseId, sets: performedSets, notes } : null;
        }
        if (exercise?.exerciseType === ExerciseType.CARDIO) {
          const cardioData = cardioSessionData[planEx.exerciseId];
          const totalSeconds = (parseInt(cardioData?.minutes, 10) || 0) * 60 + (parseInt(cardioData?.seconds, 10) || 0);
          if (totalSeconds > 0 || notes) {
            return {
              exerciseId: planEx.exerciseId,
              cardioPerformance: { duration: totalSeconds, distance: parseFloat(cardioData.distance) || undefined },
              notes,
            };
          }
        }
        return null;
      })
      .filter((ex): ex is PerformedExercise => ex !== null);

  const performedNow = buildPerformedExercises();
  const completedSets = performedNow.reduce((acc, e) => acc + (e.sets?.filter(s => !s.isWarmup).length || 0), 0);

  const handleSaveWorkout = async () => {
    setIsSaving(true);
    const performedExercises = buildPerformedExercises();
    if (performedExercises.length > 0) {
      const result = await addWorkoutToHistory({
        planId: plan.id,
        planName: plan.name,
        date: new Date().toISOString(),
        duration: Math.floor((Date.now() - startTime) / 1000),
        exercises: performedExercises,
      });
      if (result === 'queued') toast(t('workout_saved_offline'));
    }
    localStorage.removeItem(SESSION_STORAGE_KEY);
    onFinish(performedExercises.length > 0);
  };

  const handleDiscardWorkout = async () => {
    setShowFinish(false);
    const ok = await confirm({
      title: t('discard_workout_title'),
      message: t('discard_workout_message'),
      confirmLabel: t('discard_workout_button'),
      cancelLabel: t('cancel_button'),
      danger: true,
    });
    if (ok) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      onFinish(false);
    }
  };

  const handleReorderExercise = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= sessionExercises.length) return;
    setSessionState(current => {
      const newList = [...current.sessionExercises];
      const [movedItem] = newList.splice(fromIndex, 1);
      newList.splice(toIndex, 0, movedItem);

      let newCurrentIndex = current.currentExerciseIndex;
      if (newCurrentIndex === fromIndex) newCurrentIndex = toIndex;
      else if (newCurrentIndex > fromIndex && newCurrentIndex <= toIndex) newCurrentIndex -= 1;
      else if (newCurrentIndex < fromIndex && newCurrentIndex >= toIndex) newCurrentIndex += 1;

      return { ...current, sessionExercises: newList, currentExerciseIndex: newCurrentIndex };
    });
  };

  const handleRemoveExercise = (indexToRemove: number) => {
    setSessionState(current => {
      if (current.sessionExercises.length <= 1) return current;
      const exerciseToRemove = current.sessionExercises[indexToRemove];
      const newStrengthData = { ...current.strengthSessionData };
      const newCardioData = { ...current.cardioSessionData };
      const newNotes = { ...current.sessionNotes };
      delete newStrengthData[exerciseToRemove.exerciseId];
      delete newCardioData[exerciseToRemove.exerciseId];
      delete newNotes[exerciseToRemove.exerciseId];

      const newIndex = current.currentExerciseIndex >= indexToRemove
        ? Math.max(0, current.currentExerciseIndex - 1)
        : current.currentExerciseIndex;

      return {
        ...current,
        sessionExercises: current.sessionExercises.filter((_, i) => i !== indexToRemove),
        strengthSessionData: newStrengthData,
        cardioSessionData: newCardioData,
        sessionNotes: newNotes,
        currentExerciseIndex: newIndex,
      };
    });
  };

  const handleSelectExercise = (newExerciseId: string) => {
    const exercise = state.exercises.find(e => e.id === newExerciseId);
    const target = selectingFor;
    setSelectingFor(null);
    if (!exercise || !target) return;

    const newPlanExercise: PlanExercise = { exerciseId: newExerciseId };
    if (exercise.exerciseType === ExerciseType.STRENGTH) {
      newPlanExercise.numberOfSets = 3;
      newPlanExercise.repRange = '8-12';
    } else {
      newPlanExercise.duration = 600;
    }

    setSessionState(current => {
      const newSessionExercises = [...current.sessionExercises];
      const newStrengthData = { ...current.strengthSessionData };
      const newCardioData = { ...current.cardioSessionData };
      const newNotes = { ...current.sessionNotes };
      let newIndex = current.currentExerciseIndex;

      if (target.mode === 'replace') {
        const replaced = current.sessionExercises[target.index];
        newSessionExercises[target.index] = newPlanExercise;
        delete newStrengthData[replaced.exerciseId];
        delete newCardioData[replaced.exerciseId];
        delete newNotes[replaced.exerciseId];
      } else {
        newSessionExercises.push(newPlanExercise);
        newIndex = newSessionExercises.length - 1;
      }

      if (exercise.exerciseType === ExerciseType.STRENGTH) {
        newStrengthData[newExerciseId] = newStrengthData[newExerciseId] || emptySets(3);
      } else {
        newCardioData[newExerciseId] = newCardioData[newExerciseId] || cardioDefaults(newPlanExercise.duration);
      }

      return {
        ...current,
        sessionExercises: newSessionExercises,
        strengthSessionData: newStrengthData,
        cardioSessionData: newCardioData,
        sessionNotes: newNotes,
        currentExerciseIndex: newIndex,
      };
    });
  };

  const isExerciseDone = (pe: PlanExercise) => {
    const sets = strengthSessionData[pe.exerciseId];
    if (sets) return sets.some(s => parseInt(s.reps, 10) > 0);
    // Cardio time is pre-filled from the plan, so only an entered distance marks it done.
    return !!cardioSessionData[pe.exerciseId]?.distance;
  };

  if (!currentExercise || !currentPlanExercise) {
    return <div className="flex min-h-[100dvh] items-center justify-center text-muted">{t('loading')}</div>;
  }

  const currentSets = strengthSessionData[currentExercise.id] || [];
  const currentCardio = cardioSessionData[currentExercise.id] || { minutes: '', seconds: '', distance: '' };
  const numberOfWarmupSets = currentPlanExercise.numberOfWarmupSets || 0;
  const isLast = currentExerciseIndex === sessionExercises.length - 1;
  const nextExerciseName = !isLast
    ? state.exercises.find(e => e.id === sessionExercises[currentExerciseIndex + 1].exerciseId)?.name
    : undefined;
  const isStrength = currentExercise.exerciseType === ExerciseType.STRENGTH;
  const note = sessionNotes[currentExercise.id] || '';
  const progression = isStrength
    ? suggestProgression(previousPerformance?.sets, currentPlanExercise.repRange, currentPlanExercise.numberOfSets)
    : null;

  const target = isStrength
    ? [
        numberOfWarmupSets > 0 && t('target_warmup', { count: numberOfWarmupSets }),
        `${currentPlanExercise.numberOfSets || currentSets.length - numberOfWarmupSets} × ${currentPlanExercise.repRange || '–'}`,
        currentPlanExercise.targetWeight && `${currentPlanExercise.targetWeight} kg`,
      ].filter(Boolean).join(' · ')
    : formatDuration(currentPlanExercise.duration || 0);

  const numberInput =
    'h-12 w-full min-w-0 rounded-xl bg-raised text-center text-lg font-semibold tabular text-ink placeholder:text-faint/70 outline-none border border-transparent focus:border-accent transition-colors';

  return (
    <div className={cx('min-h-[100dvh]', sessionState.rest ? 'pb-[calc(12rem+env(safe-area-inset-bottom))]' : 'pb-[calc(6rem+env(safe-area-inset-bottom))]')}>
      {isEditingSession && (
        <EditSessionSheet
          exercises={sessionExercises}
          currentIndex={currentExerciseIndex}
          onReorder={handleReorderExercise}
          onRemove={handleRemoveExercise}
          onStartReplace={index => { setIsEditingSession(false); setSelectingFor({ mode: 'replace', index }); }}
          onAdd={() => { setIsEditingSession(false); setSelectingFor({ mode: 'add' }); }}
          onJump={setIndex}
          onClose={() => setIsEditingSession(false)}
        />
      )}
      {selectingFor && <ExerciseSelectionModal onSelect={handleSelectExercise} onCancel={() => setSelectingFor(null)} />}

      {showFinish && (
        <Sheet onClose={() => setShowFinish(false)}>
          <div className="pt-4 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-accent-ink"><Flag className="h-7 w-7" /></div>
            <h2 className="font-display text-3xl font-bold uppercase tracking-tight">{t('finish_workout_title')}</h2>
            <p className="mt-1 text-sm text-muted">
              {t('finish_workout_summary', { exercises: performedNow.length, sets: completedSets, time: formatClock(elapsedTime) })}
            </p>
            {performedNow.length === 0 && <p className="mt-3 text-sm text-warmup">{t('finish_workout_empty')}</p>}
          </div>
          <div className="mt-6 grid gap-2">
            <Button size="lg" block onClick={handleSaveWorkout} disabled={isSaving || performedNow.length === 0}>
              <Check className="h-5 w-5" />{t('save_workout_button')}
            </Button>
            <Button size="lg" variant="secondary" block onClick={() => setShowFinish(false)}>{t('keep_training_button')}</Button>
            <Button size="lg" variant="ghost" block className="!text-danger" onClick={handleDiscardWorkout}>{t('discard_workout_button')}</Button>
          </div>
        </Sheet>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-line/60 bg-bg/95 backdrop-blur-md pt-safe">
        <div className="flex items-center gap-1 px-2 py-2">
          <IconButton label={t('pause_workout_label')} onClick={() => onFinish(false)}><X className="h-5 w-5" /></IconButton>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-xs font-semibold uppercase tracking-[0.14em] text-muted">{plan.name}</p>
            <p className="font-display text-2xl font-bold leading-none tabular">{formatClock(elapsedTime)}</p>
          </div>
          <IconButton label={t('edit_session_title')} onClick={() => setIsEditingSession(true)}><ListOrdered className="h-5 w-5" /></IconButton>
          <Button size="sm" onClick={() => setShowFinish(true)} className="mr-1">{t('workout_session_finish_button')}</Button>
        </div>

        {/* Exercise strip */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-3 pb-3">
          {sessionExercises.map((pe, i) => {
            const name = state.exercises.find(e => e.id === pe.exerciseId)?.name || '?';
            const done = isExerciseDone(pe);
            const active = i === currentExerciseIndex;
            return (
              <button
                key={`${pe.exerciseId}-${i}`}
                ref={el => { chipRefs.current[i] = el; }}
                onClick={() => setIndex(i)}
                className={cx(
                  'flex h-9 max-w-[11rem] shrink-0 items-center gap-1.5 rounded-full pl-1.5 pr-3 text-sm font-semibold transition-colors',
                  active ? 'bg-ink text-bg' : 'bg-raised text-muted',
                )}
              >
                <span className={cx(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  done ? 'bg-accent text-accent-ink' : active ? 'bg-bg/15' : 'bg-bg/60',
                )}>
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className="truncate">{name}</span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="mx-auto max-w-xl px-4 pt-5">
        {/* Exercise title */}
        <div className="mb-4">
          <p className={cx('text-xs font-bold uppercase tracking-[0.14em]', isStrength ? 'text-accent' : 'text-cardio')}>
            {tCategory(currentExercise.category)} · {currentExerciseIndex + 1}/{sessionExercises.length}
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold uppercase leading-[0.95] tracking-tight">{currentExercise.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-raised px-2.5 py-1 text-sm font-semibold tabular">{target}</span>
            {progression?.kind === 'weight' && (
              <button
                type="button"
                onClick={() => applyWeight(currentExercise.id, progression.weight, numberOfWarmupSets)}
                className="flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1 text-sm font-semibold text-accent tabular active:scale-95"
              >
                <TrendingUp className="h-4 w-4" />{t('progression_weight', { kg: String(progression.weight).replace('.', ',') })}
              </button>
            )}
            {progression?.kind === 'reps' && (
              <span className="flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1 text-sm font-semibold text-accent tabular">
                <TrendingUp className="h-4 w-4" />{t('progression_reps', { reps: progression.reps })}
              </span>
            )}
            {previousPerformance && !isStrength && previousPerformance.cardioPerformance && (
              <span className="rounded-lg bg-raised px-2.5 py-1 text-sm text-muted tabular">
                {t('workout_session_previous_performance_title')}: {formatDuration(previousPerformance.cardioPerformance.duration)}
                {previousPerformance.cardioPerformance.distance ? ` · ${previousPerformance.cardioPerformance.distance} km` : ''}
              </span>
            )}
          </div>
          {currentPlanExercise.notes && (
            <p className="mt-3 rounded-xl border border-line/60 bg-surface px-3 py-2.5 text-sm text-muted">{currentPlanExercise.notes}</p>
          )}
        </div>

        {/* Sets */}
        {isStrength && (
          <div>
            <div className="mb-2 grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-faint">
              <span>{t('table_header_set')}</span>
              <span className="text-center">kg</span>
              <span className="text-center">{t('table_header_reps')}</span>
              <span />
            </div>
            <div className="space-y-2">
              {currentSets.map((set, setIdx) => {
                const isWarmup = setIdx < numberOfWarmupSets;
                const prevSet = previousPerformance?.sets?.[setIdx];
                const done = parseInt(set.reps, 10) > 0;
                const label = isWarmup ? `${t('warmup_short')}${setIdx + 1}` : String(setIdx - numberOfWarmupSets + 1);
                return (
                  <div key={setIdx} className={cx('grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-center gap-2 rounded-2xl p-1 transition-colors', done && 'bg-accent/[0.07]')}>
                    <span className={cx(
                      'flex h-12 items-center justify-center rounded-xl font-display text-xl font-bold',
                      isWarmup ? 'text-warmup' : 'text-ink',
                    )}>
                      {label}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      aria-label={`kg ${label}`}
                      placeholder={prevSet ? String(prevSet.weight) : '–'}
                      value={set.weight}
                      onFocus={e => e.currentTarget.select()}
                      onChange={e => handleStrengthChange(currentExercise.id, setIdx, 'weight', e.target.value)}
                      className={numberInput}
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      enterKeyHint="done"
                      aria-label={`${t('table_header_reps')} ${label}`}
                      placeholder={prevSet ? String(prevSet.reps) : '–'}
                      value={set.reps}
                      onFocus={e => { repsOnFocus.current = set.reps; e.currentTarget.select(); }}
                      onBlur={e => { if (e.currentTarget.value && e.currentTarget.value !== repsOnFocus.current) startRest(currentExercise.id); }}
                      onChange={e => handleStrengthChange(currentExercise.id, setIdx, 'reps', e.target.value.replace(/\D/g, ''))}
                      className={numberInput}
                    />
                    <button
                      type="button"
                      onClick={() => fillSet(currentExercise.id, setIdx)}
                      aria-label={done ? t('set_undo_label') : t('set_complete_label')}
                      className={cx(
                        'flex h-12 w-full items-center justify-center rounded-xl transition-[background-color,transform] active:scale-90',
                        done ? 'bg-accent text-accent-ink' : 'bg-raised text-faint',
                      )}
                    >
                      <Check className="h-5 w-5" strokeWidth={3} />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <p className="text-xs text-faint">{previousPerformance?.sets ? t('previous_hint') : ''}</p>
              <div className="flex gap-1">
                <IconButton label={t('remove_set_label')} onClick={() => changeSetCount(currentExercise.id, -1)} disabled={currentSets.length <= 1}><Minus className="h-5 w-5" /></IconButton>
                <Button variant="secondary" size="md" onClick={() => changeSetCount(currentExercise.id, 1)}><Plus className="h-4 w-4" />{t('add_set_button')}</Button>
              </div>
            </div>
          </div>
        )}

        {!isStrength && (
          <div className="grid grid-cols-3 gap-2">
            {[
              { field: 'minutes' as const, label: 'min', mode: 'numeric' as const },
              { field: 'seconds' as const, label: 'sec', mode: 'numeric' as const },
              { field: 'distance' as const, label: 'km', mode: 'decimal' as const },
            ].map(f => (
              <label key={f.field} className="rounded-2xl bg-surface p-3 text-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-faint">{f.label}</span>
                <input
                  type="text"
                  inputMode={f.mode}
                  value={currentCardio[f.field]}
                  placeholder="0"
                  onFocus={e => e.currentTarget.select()}
                  onChange={e => handleCardioChange(currentExercise.id, f.field, f.mode === 'numeric' ? e.target.value.replace(/\D/g, '') : e.target.value)}
                  className="mt-1 w-full bg-transparent text-center font-display text-4xl font-bold tabular outline-none placeholder:text-faint"
                />
              </label>
            ))}
          </div>
        )}

        {/* Notes */}
        <div className="mt-5">
          {showNotes || note ? (
            <textarea
              value={note}
              autoFocus={showNotes && !note}
              onChange={e => handleNoteChange(currentExercise.id, e.target.value)}
              placeholder={t('workout_session_notes_placeholder')}
              rows={2}
              className="w-full rounded-xl border border-line bg-surface p-3 text-ink placeholder:text-faint outline-none focus:border-accent"
            />
          ) : (
            <button onClick={() => setShowNotes(true)} className="flex h-10 items-center gap-2 text-sm font-semibold text-muted">
              <StickyNote className="h-4 w-4" />{t('add_note_button')}
            </button>
          )}
        </div>
      </div>

      {sessionState.rest && <RestTimerBar key={sessionState.rest.endsAt - sessionState.rest.total * 1000} rest={sessionState.rest} onAdjust={adjustRest} onClose={closeRest} />}

      {/* Bottom navigation */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line/60 bg-bg/95 backdrop-blur-md pb-safe">
        <div className="mx-auto flex max-w-xl gap-2 px-4 py-3">
          <Button variant="secondary" size="lg" className="w-14 px-0" aria-label={t('workout_session_nav_previous')} disabled={currentExerciseIndex === 0} onClick={() => setIndex(currentExerciseIndex - 1)}>
            <ChevronLeft className="h-6 w-6" />
          </Button>
          {isLast ? (
            <Button size="lg" block onClick={() => setShowFinish(true)}>
              <Flag className="h-5 w-5" />{t('workout_session_nav_finish')}
            </Button>
          ) : (
            <Button size="lg" block onClick={() => setIndex(currentExerciseIndex + 1)} className="min-w-0">
              <span className="truncate">{t('workout_session_nav_next')}: {nextExerciseName}</span>
              <ChevronRight className="h-5 w-5 shrink-0" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorkoutSession;
