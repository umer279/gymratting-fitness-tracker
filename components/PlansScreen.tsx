import React, { useState, useRef } from 'react';
import { useFitness } from '../context/FitnessContext';
import { WorkoutPlan, PlanExercise, ExerciseType } from '../types';
import { Plus, Play, Trash2, Pencil, Download, Upload, MoreHorizontal, ClipboardList, ArrowUp, ArrowDown, X, ChevronDown } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import ExerciseSelectionModal from './ExerciseSelectionModal';
import { Button, Card, EmptyState, Field, IconButton, ScreenHeader, Sheet, inputClass, useFeedback, cx } from './ui';

const defaultsFor = (exerciseId: string, type?: ExerciseType): PlanExercise =>
  type === ExerciseType.CARDIO ? { exerciseId, duration: 600 } : { exerciseId, numberOfSets: 3, repRange: '8-12' };

const Stepper: React.FC<{ label: string; value: number; min?: number; onChange: (v: number) => void }> = ({ label, value, min = 0, onChange }) => (
  <div>
    <p className="mb-1.5 text-xs font-semibold text-muted">{label}</p>
    <div className="flex h-11 items-center rounded-xl bg-raised">
      <button type="button" aria-label="-" onClick={() => onChange(Math.max(min, value - 1))} className="h-full w-10 text-xl font-bold text-muted active:text-ink">−</button>
      <span className="flex-1 text-center font-display text-xl font-bold tabular">{value}</span>
      <button type="button" aria-label="+" onClick={() => onChange(value + 1)} className="h-full w-10 text-xl font-bold text-muted active:text-ink">+</button>
    </div>
  </div>
);

const smallInput = 'h-11 w-full rounded-xl bg-raised border border-transparent px-3 text-ink placeholder:text-faint outline-none focus:border-accent';

const PlanForm: React.FC<{
  plan?: WorkoutPlan;
  onSave: (plan: Omit<WorkoutPlan, 'id' | 'user_id'> | WorkoutPlan) => void;
  onCancel: () => void;
}> = ({ plan, onSave, onCancel }) => {
  const { state } = useFitness();
  const { t, tCategory } = useLanguage();
  const [name, setName] = useState(plan?.name || '');
  const [planExercises, setPlanExercises] = useState<PlanExercise[]>(plan?.exercises || []);
  const [picking, setPicking] = useState<{ index: number | null } | null>(null);
  const [expanded, setExpanded] = useState<number | null>(plan ? null : 0);

  const exerciseOf = (id: string) => state.exercises.find(ex => ex.id === id);

  const update = (index: number, patch: Partial<PlanExercise>) =>
    setPlanExercises(list => list.map((pe, i) => (i === index ? { ...pe, ...patch } : pe)));

  const move = (from: number, to: number) => {
    if (to < 0 || to >= planExercises.length) return;
    setPlanExercises(list => {
      const copy = [...list];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
    setExpanded(e => (e === from ? to : e === to ? from : e));
  };

  const handlePicked = (exerciseId: string) => {
    const type = exerciseOf(exerciseId)?.exerciseType;
    if (picking?.index === null || picking?.index === undefined) {
      setPlanExercises(list => [...list, defaultsFor(exerciseId, type)]);
      setExpanded(planExercises.length);
    } else {
      const index = picking.index;
      setPlanExercises(list => list.map((pe, i) => (i === index ? defaultsFor(exerciseId, type) : pe)));
    }
    setPicking(null);
  };

  const canSave = name.trim() && planExercises.length > 0;
  const handleSubmit = () => {
    if (!canSave) return;
    const planData = { name: name.trim(), exercises: planExercises };
    onSave(plan ? { ...plan, ...planData } : planData);
  };

  return (
    <>
      <Sheet
        title={plan ? t('plan_form_edit_title') : t('plan_form_create_title')}
        onClose={onCancel}
        size="full"
        footer={<Button size="lg" block onClick={handleSubmit} disabled={!canSave}>{t('save_plan_button')}</Button>}
      >
        <div className="space-y-5 pt-2">
          <Field label={t('plan_name_label')} htmlFor="plan-name">
            <input id="plan-name" type="text" value={name} onChange={e => setName(e.target.value)} placeholder={t('plan_name_placeholder')} className={inputClass} />
          </Field>

          <div>
            <p className="mb-2 text-sm font-medium text-muted">{t('plan_exercises_label', { count: planExercises.length })}</p>
            <div className="space-y-2">
              {planExercises.map((pe, index) => {
                const exercise = exerciseOf(pe.exerciseId);
                const isCardio = exercise?.exerciseType === ExerciseType.CARDIO;
                const open = expanded === index;
                const summary = isCardio
                  ? `${Math.round((pe.duration || 0) / 60)} min`
                  : `${pe.numberOfWarmupSets ? `${pe.numberOfWarmupSets} ${t('warmup_set_label').toLowerCase()} + ` : ''}${pe.numberOfSets || 0} × ${pe.repRange || '–'}`;
                return (
                  <div key={index} className={cx('rounded-2xl bg-raised/60 border', open ? 'border-line' : 'border-transparent')}>
                    <button type="button" onClick={() => setExpanded(open ? null : index)} className="flex w-full items-center gap-3 p-3 text-left">
                      <span className="w-5 shrink-0 text-center font-display text-lg font-bold text-faint tabular">{index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{exercise?.name || t('unknown_exercise')}</span>
                        <span className="block text-sm text-muted tabular">{summary}</span>
                      </span>
                      <ChevronDown className={cx('h-5 w-5 shrink-0 text-faint transition-transform', open && 'rotate-180')} />
                    </button>

                    {open && (
                      <div className="space-y-3 px-3 pb-3">
                        <button type="button" onClick={() => setPicking({ index })} className="flex h-11 w-full items-center justify-between rounded-xl bg-raised px-3 text-left">
                          <span className="truncate">{exercise ? `${exercise.name} · ${tCategory(exercise.category)}` : t('select_exercise_title')}</span>
                          <span className="shrink-0 text-sm font-semibold text-accent">{t('change_button')}</span>
                        </button>

                        {!isCardio && (
                          <>
                            <div className="grid grid-cols-2 gap-2">
                              <Stepper label={t('plan_exercise_warmup_sets_placeholder')} value={pe.numberOfWarmupSets || 0} onChange={v => update(index, { numberOfWarmupSets: v || undefined })} />
                              <Stepper label={t('plan_exercise_sets_placeholder')} value={pe.numberOfSets || 0} min={1} onChange={v => update(index, { numberOfSets: v })} />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <p className="mb-1.5 text-xs font-semibold text-muted">{t('plan_exercise_reps_placeholder')}</p>
                                <input type="text" inputMode="text" value={pe.repRange || ''} placeholder="8-12" onChange={e => update(index, { repRange: e.target.value })} className={smallInput} />
                              </div>
                              <div>
                                <p className="mb-1.5 text-xs font-semibold text-muted">{t('plan_exercise_target_weight_placeholder')}</p>
                                <input type="text" inputMode="decimal" value={pe.targetWeight ?? ''} placeholder="–" onChange={e => { const v = parseFloat(e.target.value.replace(',', '.')); update(index, { targetWeight: isNaN(v) ? undefined : v }); }} className={smallInput} />
                              </div>
                            </div>
                          </>
                        )}
                        {isCardio && (
                          <div>
                            <p className="mb-1.5 text-xs font-semibold text-muted">{t('plan_exercise_duration_placeholder')}</p>
                            <input type="text" inputMode="numeric" value={pe.duration ? Math.round(pe.duration / 60) : ''} onChange={e => update(index, { duration: (parseInt(e.target.value, 10) || 0) * 60 })} className={smallInput} />
                          </div>
                        )}
                        <textarea
                          value={pe.notes || ''}
                          onChange={e => update(index, { notes: e.target.value })}
                          placeholder={isCardio ? t('plan_exercise_cardio_notes_placeholder') : t('plan_exercise_strength_notes_placeholder')}
                          rows={2}
                          className="w-full rounded-xl border border-transparent bg-raised p-3 text-ink placeholder:text-faint outline-none focus:border-accent"
                        />
                        <div className="flex items-center justify-between">
                          <div className="flex">
                            <IconButton label="Su" onClick={() => move(index, index - 1)} disabled={index === 0}><ArrowUp className="h-5 w-5" /></IconButton>
                            <IconButton label="Giù" onClick={() => move(index, index + 1)} disabled={index === planExercises.length - 1}><ArrowDown className="h-5 w-5" /></IconButton>
                          </div>
                          <Button variant="danger" size="sm" onClick={() => { setPlanExercises(list => list.filter((_, i) => i !== index)); setExpanded(null); }}>
                            <X className="h-4 w-4" />{t('remove_label')}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPicking({ index: null })}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line font-semibold text-muted transition-colors hover:text-ink active:text-ink"
            >
              <Plus className="h-5 w-5" /> {t('add_exercise_button')}
            </button>
          </div>
        </div>
      </Sheet>
      {picking && <ExerciseSelectionModal onSelect={handlePicked} onCancel={() => setPicking(null)} />}
    </>
  );
};

interface PlansScreenProps {
  onStartWorkout: (plan: WorkoutPlan) => void;
}

const PlansScreen: React.FC<PlansScreenProps> = ({ onStartWorkout }) => {
  const { state, addPlan, updatePlan, deletePlan, addExercise } = useFitness();
  const { t } = useLanguage();
  const { confirm, toast } = useFeedback();
  const [editingPlan, setEditingPlan] = useState<WorkoutPlan | 'new' | null>(null);
  const [menuPlan, setMenuPlan] = useState<WorkoutPlan | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSavePlan = (planData: Omit<WorkoutPlan, 'id' | 'user_id'> | WorkoutPlan) => {
    if ('id' in planData) updatePlan(planData as WorkoutPlan);
    else addPlan(planData);
    setEditingPlan(null);
  };

  const handleDeletePlan = async (plan: WorkoutPlan) => {
    setMenuPlan(null);
    const ok = await confirm({
      title: t('delete_plan_title', { name: plan.name }),
      message: t('delete_plan_confirm'),
      confirmLabel: t('delete_label'),
      cancelLabel: t('cancel_button'),
      danger: true,
    });
    if (ok) deletePlan(plan.id);
  };

  const getExerciseName = (id: string) => state.exercises.find(e => e.id === id)?.name || t('unknown_exercise');

  const handleExportPlan = (plan: WorkoutPlan) => {
    setMenuPlan(null);
    const exportablePlan = {
      name: plan.name,
      exercises: plan.exercises.map(planEx => {
        const exerciseDetails = state.exercises.find(ex => ex.id === planEx.exerciseId);
        if (!exerciseDetails) return null;
        const { id, user_id, ...exerciseData } = exerciseDetails;
        const { exerciseId, ...planDetails } = planEx;
        if (planDetails.duration) {
          planDetails.duration = planDetails.duration / 60; // Store as minutes in JSON
        }
        return { exercise: exerciseData, planDetails };
      }).filter(Boolean),
    };

    const blob = new Blob([JSON.stringify(exportablePlan, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gymratting-plan-${plan.name.replace(/\s+/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const importedPlanData = JSON.parse(await file.text());
      if (!importedPlanData.name || !Array.isArray(importedPlanData.exercises)) {
        throw new Error("Invalid JSON format. Must include a 'name' and an 'exercises' array.");
      }

      const resolvedPlanExercises: PlanExercise[] = [];
      for (const item of importedPlanData.exercises) {
        if (!item.exercise || !item.exercise.name || !item.exercise.category || !item.exercise.exerciseType) {
          console.warn('Skipping invalid exercise item in JSON:', item);
          continue;
        }

        let exerciseId = state.exercises.find(e => e.name.toLowerCase() === item.exercise.name.toLowerCase())?.id;
        if (!exerciseId) {
          const newExercise = await addExercise({
            name: item.exercise.name,
            category: item.exercise.category,
            exerciseType: item.exercise.exerciseType,
          });
          if (!newExercise) throw new Error(`Failed to create new exercise "${item.exercise.name}". Import aborted.`);
          exerciseId = newExercise.id;
        }

        const planDetails = item.planDetails || {};
        if (planDetails.duration) {
          planDetails.duration = planDetails.duration * 60; // Convert minutes back to seconds
        }
        resolvedPlanExercises.push({ exerciseId, ...planDetails });
      }

      if (resolvedPlanExercises.length === 0) {
        throw new Error('No valid exercises found in the imported file.');
      }

      let newPlanName = importedPlanData.name;
      let nameCounter = 1;
      while (state.plans.some(p => p.name === newPlanName)) {
        newPlanName = `${importedPlanData.name} (Imported ${nameCounter++})`;
      }

      await addPlan({ name: newPlanName, exercises: resolvedPlanExercises });
      toast(t('import_plan_success', { planName: newPlanName }));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('Failed to import plan:', error);
      toast(t('import_plan_error', { error: errorMessage }), 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".json,application/json" className="hidden" />
      <ScreenHeader
        title={t('plans_title')}
        subtitle={t('plans_count', { count: state.plans.length })}
        actions={<>
          <IconButton label={t('import_button')} onClick={() => fileInputRef.current?.click()}><Upload className="h-5 w-5" /></IconButton>
          <IconButton label={t('create_plan_button')} tone="accent" onClick={() => setEditingPlan('new')}><Plus className="h-6 w-6" /></IconButton>
        </>}
      />

      {editingPlan && (
        <PlanForm plan={editingPlan === 'new' ? undefined : editingPlan} onSave={handleSavePlan} onCancel={() => setEditingPlan(null)} />
      )}

      {menuPlan && (
        <Sheet title={menuPlan.name} onClose={() => setMenuPlan(null)}>
          <div className="grid gap-2 pt-1">
            <Button variant="secondary" size="lg" block className="justify-start" onClick={() => { setEditingPlan(menuPlan); setMenuPlan(null); }}>
              <Pencil className="h-5 w-5" />{t('edit_label')}
            </Button>
            <Button variant="secondary" size="lg" block className="justify-start" onClick={() => handleExportPlan(menuPlan)}>
              <Download className="h-5 w-5" />{t('export_label')}
            </Button>
            <Button variant="danger" size="lg" block className="justify-start" onClick={() => handleDeletePlan(menuPlan)}>
              <Trash2 className="h-5 w-5" />{t('delete_label')}
            </Button>
          </div>
        </Sheet>
      )}

      <div className="space-y-3 px-4">
        {state.plans.map(plan => (
          <Card key={plan.id} className="p-4">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-3xl font-bold uppercase leading-none tracking-tight">{plan.name}</h2>
                <p className="mt-1 text-sm text-muted">{t('history_detail_exercises', { count: plan.exercises.length })}</p>
              </div>
              <IconButton label={t('more_actions_label')} onClick={() => setMenuPlan(plan)} className="-mr-2 -mt-2"><MoreHorizontal className="h-5 w-5" /></IconButton>
            </div>
            <ol className="mt-3 space-y-1.5 text-sm">
              {plan.exercises.slice(0, 5).map((ex, idx) => (
                <li key={idx} className="flex items-center gap-2.5">
                  <span className="w-4 text-right font-semibold text-faint tabular">{idx + 1}</span>
                  <span className="truncate text-ink/90">{getExerciseName(ex.exerciseId)}</span>
                </li>
              ))}
              {plan.exercises.length > 5 && <li className="pl-6 text-faint">{t('and_more', { count: plan.exercises.length - 5 })}</li>}
            </ol>
            <Button size="lg" block className="mt-4" onClick={() => onStartWorkout(plan)}>
              <Play className="h-5 w-5 fill-current" /> {t('start_button')}
            </Button>
          </Card>
        ))}
        {state.plans.length === 0 && (
          <EmptyState
            icon={ClipboardList}
            title={t('no_plans_title')}
            text={t('no_plans_yet')}
            action={<div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setEditingPlan('new')}><Plus className="h-4 w-4" />{t('create_plan_button')}</Button>
              <Button variant="secondary" onClick={() => fileInputRef.current?.click()}><Upload className="h-4 w-4" />{t('import_button')}</Button>
            </div>}
          />
        )}
      </div>
    </div>
  );
};

export default PlansScreen;
