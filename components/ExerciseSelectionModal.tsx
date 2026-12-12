import React, { useState, useMemo } from 'react';
import { useFitness } from '../context/FitnessContext';
import { Exercise, ExerciseCategory, ExerciseType } from '../types';
import { EXERCISE_CATEGORIES } from '../constants';
import { Plus, Search, ChevronRight } from 'lucide-react';
import ExerciseFormModal from './ExerciseFormModal';
import { useLanguage } from '../context/LanguageContext';
import { Button, Chip, Sheet, inputClass, useFeedback, cx } from './ui';

interface ExerciseSelectionModalProps {
  onSelect: (exerciseId: string) => void;
  onCancel: () => void;
}

const ExerciseSelectionModal: React.FC<ExerciseSelectionModalProps> = ({ onSelect, onCancel }) => {
  const { state, addExercise } = useFitness();
  const { t, tCategory } = useLanguage();
  const { toast } = useFeedback();
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<ExerciseCategory | 'ALL'>('ALL');
  const [isCreating, setIsCreating] = useState(false);

  const filteredExercises = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return state.exercises
      .filter(ex => (filter === 'ALL' || ex.category === filter) && ex.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.exercises, searchTerm, filter]);

  const handleCreateExercise = async (data: Omit<Exercise, 'id' | 'user_id'>) => {
    const newExercise = await addExercise({ name: data.name, category: data.category, exerciseType: data.exerciseType });
    if (newExercise) {
      setIsCreating(false);
      onSelect(newExercise.id);
    } else {
      toast(t('failed_to_create_exercise'), 'error');
    }
  };

  return (
    <>
      <Sheet
        title={t('select_exercise_title')}
        onClose={onCancel}
        size="full"
        footer={
          <Button variant="secondary" size="lg" block onClick={() => setIsCreating(true)}>
            <Plus className="h-5 w-5" /> {t('create_new_exercise_button')}
          </Button>
        }
      >
        <div className="sticky top-0 z-10 -mx-5 bg-surface px-5 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-faint" />
            <input
              type="search"
              placeholder={t('search_exercises_placeholder')}
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className={cx(inputClass, 'pl-11')}
            />
          </div>
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
            <Chip active={filter === 'ALL'} onClick={() => setFilter('ALL')}>{t('filter_all')}</Chip>
            {EXERCISE_CATEGORIES.map(cat => (
              <Chip key={cat} active={filter === cat} onClick={() => setFilter(cat)}>{tCategory(cat)}</Chip>
            ))}
          </div>
        </div>

        <ul className="divide-y divide-line/60">
          {filteredExercises.map(ex => (
            <li key={ex.id}>
              <button onClick={() => onSelect(ex.id)} className="flex w-full items-center gap-3 py-3 text-left">
                <span className={cx('h-2 w-2 shrink-0 rounded-full', ex.exerciseType === ExerciseType.CARDIO ? 'bg-cardio' : 'bg-accent')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{ex.name}</span>
                  <span className="block text-sm text-muted">{tCategory(ex.category)}</span>
                </span>
                <ChevronRight className="h-5 w-5 text-faint" />
              </button>
            </li>
          ))}
        </ul>
        {filteredExercises.length === 0 && <p className="py-10 text-center text-sm text-muted">{t('no_exercises_in_category')}</p>}
      </Sheet>
      {isCreating && <ExerciseFormModal onSave={handleCreateExercise} onCancel={() => setIsCreating(false)} />}
    </>
  );
};

export default ExerciseSelectionModal;
