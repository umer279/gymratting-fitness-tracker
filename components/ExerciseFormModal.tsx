import React, { useState } from 'react';
import { Exercise, ExerciseCategory, ExerciseType } from '../types';
import { EXERCISE_CATEGORIES } from '../constants';
import { Weight, Zap, Trash2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Button, Chip, Field, Segmented, Sheet, inputClass } from './ui';

interface ExerciseFormModalProps {
  exercise?: Exercise;
  onSave: (data: Omit<Exercise, 'user_id'>) => void;
  onCancel: () => void;
  onDelete?: () => void;
}

const ExerciseFormModal: React.FC<ExerciseFormModalProps> = ({ exercise, onSave, onCancel, onDelete }) => {
  const { t, tCategory } = useLanguage();
  const [name, setName] = useState(exercise?.name || '');
  const [category, setCategory] = useState(exercise?.category || ExerciseCategory.CHEST);
  const [exerciseType, setExerciseType] = useState(exercise?.exerciseType || ExerciseType.STRENGTH);

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (name.trim()) {
      onSave({ id: exercise?.id || '', name: name.trim(), category, exerciseType });
    }
  };

  return (
    <Sheet
      title={exercise ? t('exercise_form_edit_title') : t('exercise_form_create_title')}
      onClose={onCancel}
      footer={
        <div className="flex gap-2">
          {onDelete && (
            <Button variant="danger" size="lg" className="w-14 px-0" aria-label={t('delete_label')} onClick={onDelete}>
              <Trash2 className="h-5 w-5" />
            </Button>
          )}
          <Button size="lg" block onClick={() => handleSave()} disabled={!name.trim()}>
            {exercise ? t('exercise_form_save_button') : t('exercise_form_create_button')}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSave} className="space-y-5 pt-2">
        <Field label={t('exercise_name_label')} htmlFor="exercise-name">
          <input
            id="exercise-name"
            type="text"
            value={name}
            autoFocus={!exercise}
            onChange={e => setName(e.target.value)}
            placeholder={t('exercise_name_placeholder')}
            className={inputClass}
            required
          />
        </Field>
        <Field label={t('exercise_type_label')}>
          <Segmented
            value={exerciseType}
            onChange={type => {
              setExerciseType(type);
              if (type === ExerciseType.CARDIO) setCategory(ExerciseCategory.CARDIO);
            }}
            options={[
              { value: ExerciseType.STRENGTH, label: t('strength_type'), icon: Weight },
              { value: ExerciseType.CARDIO, label: t('cardio_type'), icon: Zap },
            ]}
          />
        </Field>
        <Field label={t('category_label')}>
          <div className="flex flex-wrap gap-2">
            {EXERCISE_CATEGORIES.map(cat => (
              <Chip key={cat} active={category === cat} onClick={() => setCategory(cat)}>{tCategory(cat)}</Chip>
            ))}
          </div>
        </Field>
      </form>
    </Sheet>
  );
};

export default ExerciseFormModal;
