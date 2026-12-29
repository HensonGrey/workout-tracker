import type { DraftExercise } from '@/db/exercises';

type ExerciseForm = {
  /** The exercise to edit; without it the form adds one. */
  exercise?: DraftExercise;
  /** The rest of the day, which the name must not repeat. */
  others: DraftExercise[];
  /** True while the exercise is in a running workout. */
  nameLocked: boolean;
  onSave: (exercise: DraftExercise) => void;
};

// Route params can't carry a callback, so the day screen leaves its request here before it opens the form.
let request: ExerciseForm | null = null;

export const setExerciseForm = (form: ExerciseForm) => { request = form; };
export const getExerciseForm = () => request;
