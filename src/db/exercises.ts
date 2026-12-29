import type { SQLiteDatabase } from 'expo-sqlite';

import { type LibraryExercise, type TrainingDay, type TrainingDayExercise, type Exercise, WorkoutSessionStatus } from './entities';
import { requireName } from './programs';
import { getTrainingDay } from './training-days';
import { writeSession } from './write-session';

/** An exercise as placed on a day, with that placement's position, sets, reps and program note. */
export type DayExercise = Exercise & Pick<TrainingDayExercise, 'position' | 'sets' | 'reps' | 'notes'>;

export type ExerciseInput = Pick<DayExercise, 'name' | 'sets' | 'reps' | 'notes'>;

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

function normalizeInput(input: ExerciseInput): ExerciseInput {
  const name = requireName(collapseSpaces(input.name));
  if (!normalizeExerciseName(name)) throw new Error('Name is required.');
  if (!Number.isSafeInteger(input.sets) || input.sets < 1) {
    throw new Error('Sets must be a whole number of at least 1.');
  }
  const reps = normalizeReps(input.reps);
  if (!reps) throw new Error('Reps are required.');
  return { ...input, name, reps, notes: input.notes.trim() };
}

/** What tells exercises apart: the name without case, spaces or hyphens, so "Pull-Up", "pull up" and "PullUp" are one. */
export function normalizeExerciseName(name: string): string {
  return name.toLowerCase().replace(/[\s\-‐-―]+/g, '');
}

export function isSameName(a: string, b: string): boolean {
  return normalizeExerciseName(a) === normalizeExerciseName(b);
}

async function requireTrainingDay(db: SQLiteDatabase, trainingDayId: number): Promise<TrainingDay> {
  const day = await getTrainingDay(db, trainingDayId);
  if (!day) throw new Error('Training day not found.');
  return day;
}

async function addToLibrary(db: SQLiteDatabase, name: string): Promise<void> {
  const library = await db.getAllAsync<Pick<LibraryExercise, 'name'>>('SELECT name FROM exercise_library');
  if (library.some((entry) => isSameName(entry.name, name))) return;
  await db.runAsync('INSERT INTO exercise_library (name) VALUES (?)', [name]);
}

async function findOrCreateExerciseForDay(db: SQLiteDatabase, day: TrainingDay, name: string): Promise<number> {
  await addToLibrary(db, name);
  const nameKey = normalizeExerciseName(name);
  const existing = await db.getFirstAsync<Pick<Exercise, 'id'>>('SELECT id FROM exercise WHERE nameKey = ?', [nameKey]);
  if (existing) {
    if (await getDayExercise(db, day.id, existing.id)) throw new Error('This exercise is already on this day.');
    return existing.id;
  }
  const result = await db.runAsync('INSERT INTO exercise (name, nameKey) VALUES (?, ?)', [name, nameKey]);
  return result.lastInsertRowId;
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

export async function getDayExercise(
  db: SQLiteDatabase,
  trainingDayId: number,
  exerciseId: number,
): Promise<DayExercise | null> {
  return db.getFirstAsync<DayExercise>(
    `${SELECT_DAY_EXERCISES} WHERE placement.trainingDayId = ? AND placement.exerciseId = ?`,
    [trainingDayId, exerciseId],
  );
}

export async function addExerciseToDay(
  db: SQLiteDatabase,
  trainingDayId: number,
  input: ExerciseInput,
): Promise<number> {
  const values = normalizeInput(input);
  let exerciseId = 0;
  await db.withTransactionAsync(async () => {
    const day = await requireTrainingDay(db, trainingDayId);
    exerciseId = await findOrCreateExerciseForDay(db, day, values.name);
    await db.runAsync(
      `INSERT INTO training_day_exercise (trainingDayId, exerciseId, position, sets, reps, notes) VALUES (
        ?,
        ?,
        (SELECT COALESCE(MAX(position) + 1, 0) FROM training_day_exercise WHERE trainingDayId = ?),
        ?,
        ?,
        ?
      )`,
      [trainingDayId, exerciseId, trainingDayId, values.sets, values.reps, values.notes],
    );
  });
  return exerciseId;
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

/** Returns the placement's exercise id, which changes with the name because it defines the exercise. */
export async function updateDayExercise(
  db: SQLiteDatabase,
  trainingDayId: number,
  exerciseId: number,
  input: ExerciseInput,
): Promise<number> {
  const values = normalizeInput(input);
  let placedId = exerciseId;
  await writeSession(db, () => db.withTransactionAsync(async () => {
    const day = await requireTrainingDay(db, trainingDayId);
    const current = await getDayExercise(db, trainingDayId, exerciseId);
    if (!current) throw new Error('Exercise not found on this day.');
    const same = isSameName(current.name, values.name);
    if (current.name !== values.name) await guardWorkoutExercise(db, trainingDayId, exerciseId, same);
    if (!same) {
      placedId = await findOrCreateExerciseForDay(db, day, values.name);
    } else if (current.name !== values.name) {
      // Still the same exercise, so another spelling renames it on every day that uses it.
      await db.runAsync('UPDATE exercise SET name = ? WHERE id = ?', [values.name, exerciseId]);
    }
    await db.runAsync(
      `UPDATE training_day_exercise SET exerciseId = ?, sets = ?, reps = ?, notes = ?
        WHERE trainingDayId = ? AND exerciseId = ?`,
      [placedId, values.sets, values.reps, values.notes, trainingDayId, exerciseId],
    );
    await deleteExerciseIfUnused(db, exerciseId);
  }));
  return placedId;
}

export async function removeExerciseFromDay(
  db: SQLiteDatabase,
  trainingDayId: number,
  exerciseId: number,
): Promise<void> {
  await writeSession(db, () => db.withTransactionAsync(async () => {
    await guardWorkoutExercise(db, trainingDayId, exerciseId);
    const result = await db.runAsync(
      'DELETE FROM training_day_exercise WHERE trainingDayId = ? AND exerciseId = ?',
      [trainingDayId, exerciseId],
    );
    if (result.changes > 0) await deleteExerciseIfUnused(db, exerciseId);
  }));
}

export async function reorderDayExercises(
  db: SQLiteDatabase,
  trainingDayId: number,
  exerciseIds: number[],
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const [position, exerciseId] of exerciseIds.entries()) {
      await db.runAsync(
        'UPDATE training_day_exercise SET position = ? WHERE trainingDayId = ? AND exerciseId = ?',
        [position, trainingDayId, exerciseId],
      );
    }
  });
}

/** Known exercise names that contain the typed text, best matches first, without those already on the day. */
export async function getExerciseSuggestions(db: SQLiteDatabase, query: string, trainingDayId: number): Promise<string[]> {
  const needle = normalizeExerciseName(query);
  if (!needle) return [];
  const library = await db.getAllAsync<Pick<LibraryExercise, 'name'>>('SELECT name FROM exercise_library ORDER BY id');
  const placed = await listDayExercises(db, trainingDayId);
  // Matched in JS because LIKE folds only A-Z and treats % and _ as wildcards.
  return library
    .map(({ name }) => ({ name, key: normalizeExerciseName(name) }))
    .filter(({ key }) => key.includes(needle) && key !== needle && !placed.some((exercise) => exercise.nameKey === key))
    .sort((a, b) => Number(b.key.startsWith(needle)) - Number(a.key.startsWith(needle)) || a.name.localeCompare(b.name))
    .slice(0, SUGGESTION_LIMIT)
    .map(({ name }) => name);
}
