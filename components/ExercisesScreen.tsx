import React, { useMemo, useState } from 'react';
import { useFitness } from '../context/FitnessContext';
import { Exercise, ExerciseCategory, ExerciseType } from '../types';
import { EXERCISE_CATEGORIES } from '../constants';
import { Plus, Search, Dumbbell, ChevronRight } from 'lucide-react';
import ExerciseFormModal from './ExerciseFormModal';
import { useLanguage } from '../context/LanguageContext';
import { Button, Card, Chip, EmptyState, IconButton, ScreenHeader, inputClass, useFeedback, cx } from './ui';

const ExercisesScreen: React.FC = () => {
  const { state, addExercise, updateExercise, deleteExercise } = useFitness();
  const { t, tCategory } = useLanguage();
  const { confirm, toast } = useFeedback();
  const [filter, setFilter] = useState<ExerciseCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.exercises
      .filter(ex => (filter === 'ALL' || ex.category === filter) && ex.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    return EXERCISE_CATEGORIES
      .map(cat => ({ category: cat, items: list.filter(ex => ex.category === cat) }))
      .filter(g => g.items.length > 0);
  }, [state.exercises, filter, search]);

  const handleSave = async (data: Omit<Exercise, 'user_id'>) => {
    if (editing && editing !== 'new') {
      await updateExercise({ ...editing, ...data, id: editing.id });
    } else {
      const created = await addExercise({ name: data.name, category: data.category, exerciseType: data.exerciseType });
      if (created) toast(t('exercise_created_toast', { name: created.name }));
      else toast(t('failed_to_create_exercise'), 'error');
    }
    setEditing(null);
  };

  const handleDelete = async (exercise: Exercise) => {
    const ok = await confirm({
      title: t('delete_exercise_title', { name: exercise.name }),
      message: t('delete_exercise_confirm'),
      confirmLabel: t('delete_label'),
      cancelLabel: t('cancel_button'),
      danger: true,
    });
    if (ok) {
      await deleteExercise(exercise.id);
      setEditing(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      {editing && (
        <ExerciseFormModal
          exercise={editing === 'new' ? undefined : editing}
          onSave={handleSave}
          onCancel={() => setEditing(null)}
          onDelete={editing !== 'new' ? () => handleDelete(editing) : undefined}
        />
      )}

      <ScreenHeader
        title={t('exercises_title')}
        subtitle={t('exercises_count', { count: state.exercises.length })}
        actions={<IconButton label={t('add_exercise_button')} tone="accent" onClick={() => setEditing('new')}><Plus className="h-6 w-6" /></IconButton>}
      />

      <div className="px-4">
        {state.exercises.length === 0 ? (
          <EmptyState
            icon={Dumbbell}
            title={t('no_exercises_title')}
            text={t('no_exercises_library')}
            action={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" />{t('add_exercise_button')}</Button>}
          />
        ) : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-faint" />
              <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('search_exercises_placeholder')} className={cx(inputClass, 'pl-11')} />
            </div>
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
              <Chip active={filter === 'ALL'} onClick={() => setFilter('ALL')}>{t('filter_all')}</Chip>
              {EXERCISE_CATEGORIES.map(cat => (
                <Chip key={cat} active={filter === cat} onClick={() => setFilter(cat)}>{tCategory(cat)}</Chip>
              ))}
            </div>

            <div className="mt-5 space-y-6">
              {groups.map(group => (
                <section key={group.category}>
                  <h2 className="mb-2 flex items-baseline gap-2 px-1">
                    <span className="font-display text-xl font-bold uppercase tracking-tight">{tCategory(group.category)}</span>
                    <span className="text-sm text-faint tabular">{group.items.length}</span>
                  </h2>
                  <Card className="divide-y divide-line/60 overflow-hidden">
                    {group.items.map(ex => (
                      <button key={ex.id} onClick={() => setEditing(ex)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-raised active:bg-raised">
                        <span className={cx('h-2 w-2 shrink-0 rounded-full', ex.exerciseType === ExerciseType.CARDIO ? 'bg-cardio' : 'bg-accent')} />
                        <span className="min-w-0 flex-1 truncate font-medium">{ex.name}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
                      </button>
                    ))}
                  </Card>
                </section>
              ))}
              {groups.length === 0 && <p className="py-10 text-center text-sm text-muted">{t('no_exercises_in_category')}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ExercisesScreen;
