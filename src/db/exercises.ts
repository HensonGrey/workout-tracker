import type { SQLiteDatabase } from 'expo-sqlite';

import { type LibraryExercise, type TrainingDayExercise, type Exercise, WorkoutSessionStatus } from './entities';
import { requireName } from './programs';
import { getTrainingDay } from './training-days';
import { writeSession } from './write-session';

/** An exercise as placed on a day, with that placement's position, sets, reps and program note. */
export type DayExercise = Exercise & Pick<TrainingDayExercise, 'position' | 'sets' | 'reps' | 'notes'>;

export type ExerciseInput = Pick<DayExercise, 'name' | 'sets' | 'reps' | 'notes'>;

/** A row of a day being edited; an `id` that is not on the stored day marks a new exercise. */
export type DraftExercise = ExerciseInput & { id: number };

const SUGGESTION_LIMIT = 5;

const SELECT_DAY_EXERCISES = `
  SELECT exercise.*, placement.position, placement.sets, placement.reps, placement.notes
  FROM training_day_exercise AS placement
  JOIN exercise ON exercise.id = placement.exerciseId`;

function collapseSpaces(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

// Phone keyboards can turn a hyphen into an en or em dash, so "8 – 12" is stored as "8-12".
function normalizeReps(reps: string): string {
  return collapseSpaces(reps).replace(/\s*[-–—]\s*/g, '-');
}

/** Returns the exercise as it will be saved, or throws what is wrong with it; `others` are the rest of the day. */
export function checkExercise(input: ExerciseInput, others: Pick<Exercise, 'name'>[]): ExerciseInput {
  const name = requireName(collapseSpaces(input.name));
  if (!normalizeExerciseName(name)) throw new Error('Name is required.');
  if (!Number.isSafeInteger(input.sets) || input.sets < 1) {
    throw new Error('Sets must be a whole number of at least 1.');
  }
  const reps = normalizeReps(input.reps);
  if (!reps) throw new Error('Reps are required.');
  if (others.some((other) => isSameName(other.name, name))) throw new Error('This exercise is already on this day.');
  return { name, sets: input.sets, reps, notes: input.notes.trim() };
}

/** What tells exercises apart: the name without case, spaces or hyphens, so "Pull-Up", "pull up" and "PullUp" are one. */
export function normalizeExerciseName(name: string): string {
  return name.toLowerCase().replace(/[\s\-‐-―]+/g, '');
}

export function isSameName(a: string, b: string): boolean {
  return normalizeExerciseName(a) === normalizeExerciseName(b);
}

async function addToLibrary(db: SQLiteDatabase, name: string): Promise<void> {
  const library = await db.getAllAsync<Pick<LibraryExercise, 'name'>>('SELECT name FROM exercise_library');
  if (library.some((entry) => isSameName(entry.name, name))) return;
  await db.runAsync('INSERT INTO exercise_library (name) VALUES (?)', [name]);
}

async function findOrCreateExercise(db: SQLiteDatabase, name: string): Promise<number> {
  await addToLibrary(db, name);
  const nameKey = normalizeExerciseName(name);
  const existing = await db.getFirstAsync<Pick<Exercise, 'id'>>('SELECT id FROM exercise WHERE nameKey = ?', [nameKey]);
  if (existing) return existing.id;
  return (await db.runAsync('INSERT INTO exercise (name, nameKey) VALUES (?, ?)', [name, nameKey])).lastInsertRowId;
}

// Unused exercises are deleted so a typo's spelling isn't reused later, while any with history stay.
async function deleteExerciseIfUnused(db: SQLiteDatabase, exerciseId: number): Promise<void> {
  await db.runAsync(
    `DELETE FROM exercise WHERE id = ?
      AND NOT EXISTS (SELECT 1 FROM training_day_exercise WHERE exerciseId = exercise.id)
      AND NOT EXISTS (SELECT 1 FROM set_entry WHERE exerciseId = exercise.id)
      AND NOT EXISTS (SELECT 1 FROM session_exercise WHERE exerciseId = exercise.id)`,
    [exerciseId],
  );
}

export async function listDayExercises(db: SQLiteDatabase, trainingDayId: number): Promise<DayExercise[]> {
  return db.getAllAsync<DayExercise>(
    `${SELECT_DAY_EXERCISES} WHERE placement.trainingDayId = ? ORDER BY placement.position, placement.exerciseId`,
    [trainingDayId],
  );
}

export const WORKOUT_EXERCISE_LOCK = 'Finish or skip this workout before removing the exercise or changing its name.';

async function guardWorkoutExercise(db: SQLiteDatabase, dayId: number, exerciseId: number, sharedRename = false) {
  const running = await db.getFirstAsync(
    `SELECT 1 FROM workout_session AS session
      JOIN training_day_exercise AS placement ON placement.trainingDayId = session.trainingDayId
      WHERE session.status = ? AND placement.exerciseId = ? AND (placement.trainingDayId = ? OR ?)`,
    [WorkoutSessionStatus.InProgress, exerciseId, dayId, sharedRename ? 1 : 0],
  );
  if (running) throw new Error(WORKOUT_EXERCISE_LOCK);
}

/** Replaces the day's exercises with `draft`, in that order. A changed name points the row at another exercise. */
export async function saveDayExercises(db: SQLiteDatabase, trainingDayId: number, draft: DraftExercise[]): Promise<void> {
  const rows = draft.map((row, index) => ({ ...checkExercise(row, draft.slice(0, index)), id: row.id }));
  await writeSession(db, () => db.withTransactionAsync(async () => {
    if (!(await getTrainingDay(db, trainingDayId))) throw new Error('Training day not found.');
    const current = await listDayExercises(db, trainingDayId);
    const placedIds: number[] = [];
    for (const row of rows) {
      const stored = current.find(({ id }) => id === row.id);
      if (!stored || !isSameName(stored.name, row.name)) {
        placedIds.push(await findOrCreateExercise(db, row.name));
        continue;
      }
      placedIds.push(stored.id);
      if (stored.name === row.name) continue;
      // Still the same exercise, so another spelling renames it on every day that uses it.
      await guardWorkoutExercise(db, trainingDayId, stored.id, true);
      await db.runAsync('UPDATE exercise SET name = ? WHERE id = ?', [row.name, stored.id]);
    }
    for (const [position, { sets, reps, notes }] of rows.entries()) {
      await db.runAsync(
        `INSERT INTO training_day_exercise (trainingDayId, exerciseId, position, sets, reps, notes) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT (trainingDayId, exerciseId) DO UPDATE SET
            position = excluded.position, sets = excluded.sets, reps = excluded.reps, notes = excluded.notes`,
        [trainingDayId, placedIds[position], position, sets, reps, notes],
      );
    }
    for (const { id } of current) {
      if (placedIds.includes(id)) continue;
      await guardWorkoutExercise(db, trainingDayId, id);
      await db.runAsync('DELETE FROM training_day_exercise WHERE trainingDayId = ? AND exerciseId = ?', [trainingDayId, id]);
      await deleteExerciseIfUnused(db, id);
    }
  }));
}

/** Known exercise names that contain the typed text, best matches first, without those in `taken`. */
export async function getExerciseSuggestions(db: SQLiteDatabase, query: string, taken: string[]): Promise<string[]> {
  const needle = normalizeExerciseName(query);
  if (!needle) return [];
  const library = await db.getAllAsync<Pick<LibraryExercise, 'name'>>('SELECT name FROM exercise_library ORDER BY id');
  const takenKeys = taken.map(normalizeExerciseName);
  // Matched in JS because LIKE folds only A-Z and treats % and _ as wildcards.
  return library
    .map(({ name }) => ({ name, key: normalizeExerciseName(name) }))
    .filter(({ key }) => key.includes(needle) && key !== needle && !takenKeys.includes(key))
    .sort((a, b) => Number(b.key.startsWith(needle)) - Number(a.key.startsWith(needle)) || a.name.localeCompare(b.name))
    .slice(0, SUGGESTION_LIMIT)
    .map(({ name }) => name);
}
