import type { SQLiteDatabase } from 'expo-sqlite';

import type { Exercise, LibraryExercise, SqliteFlag, TrainingDay } from './entities';
import { requireName } from './programs';
import { getTrainingDay } from './training-days';

/** An exercise as placed on a day: its identity plus that placement's position and program note. */
export type DayExercise = Exercise & { position: number; notes: string };

export type ExerciseIdentity = Pick<Exercise, 'name' | 'sets' | 'reps'>;
export type ExerciseInput = ExerciseIdentity & { notes: string; includesBodyWeight: boolean };

export type ExerciseSuggestions = { programExercises: Exercise[]; libraryNames: string[] };

type ExerciseWithSavedSets = Exercise & { hasSavedSets: SqliteFlag };

/** The exercise form's last manual switch choice, and the existing prescription it was made on, if any. */
export type BodyWeightChoice = { includesBodyWeight: boolean; matchId?: number };

// New prescriptions with these names start with Include body weight on.
export const DEFAULT_BODY_WEIGHT_EXERCISES = ['Dips', 'Pull-Up', 'Chin-Up', 'Push-Up', 'Muscle-Up', 'Inverted Row'] as const;

const SUGGESTION_LIMIT = 8;

const SELECT_DAY_EXERCISES = `
  SELECT exercise.*, placement.position, placement.notes
  FROM training_day_exercise AS placement
  JOIN exercise ON exercise.id = placement.exerciseId`;

function collapseSpaces(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

// Phone keyboards can turn a hyphen into an en or em dash, and "8 – 12" must be the same exercise as "8-12".
function normalizeReps(reps: string): string {
  return collapseSpaces(reps).replace(/\s*[-–—]\s*/g, '-');
}

function normalizeInput(input: ExerciseInput): ExerciseInput {
  const name = requireName(collapseSpaces(input.name));
  if (!Number.isSafeInteger(input.sets) || input.sets < 1) {
    throw new Error('Sets must be a whole number of at least 1.');
  }
  const reps = normalizeReps(input.reps);
  if (!reps) throw new Error('Reps are required.');
  return { ...input, name, reps, notes: input.notes.trim() };
}

// SQLite's NOCASE folds only A-Z, so names are compared here to make "Клек" and "клек" one exercise.
export function normalizeExerciseName(name: string): string {
  return collapseSpaces(name).toLowerCase();
}

function isSameName(a: string, b: string): boolean {
  return normalizeExerciseName(a) === normalizeExerciseName(b);
}

export function isSamePrescription(stored: ExerciseIdentity, input: ExerciseIdentity): boolean {
  return stored.sets === input.sets && stored.reps === normalizeReps(input.reps) && isSameName(stored.name, input.name);
}

// The manual choice sticks, except that a typed match shows its stored setting until the choice is made on it.
export function getExerciseBodyWeightSetting(
  prescription: ExerciseIdentity,
  exercises: ExerciseWithSavedSets[],
  choice?: BodyWeightChoice,
) {
  const match = exercises.find((exercise) => isSamePrescription(exercise, prescription));
  const locked = match?.hasSavedSets === 1;
  const initial = match
    ? match.includesBodyWeight === 1
    : DEFAULT_BODY_WEIGHT_EXERCISES.some((name) => isSameName(name, prescription.name));
  const chosen = !locked && choice && (!match || choice.matchId === match.id) ? choice.includesBodyWeight : initial;
  return { matchId: match?.id, locked, includesBodyWeight: chosen } as const;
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

async function saveBodyWeightSetting(db: SQLiteDatabase, exerciseId: number, includesBodyWeight: boolean): Promise<void> {
  const flag = includesBodyWeight ? 1 : 0;
  const result = await db.runAsync(
    `UPDATE exercise SET includesBodyWeight = ? WHERE id = ? AND (
      includesBodyWeight = ? OR NOT EXISTS (SELECT 1 FROM set_entry WHERE exerciseId = exercise.id)
    )`,
    [flag, exerciseId, flag],
  );
  if (result.changes === 0) {
    throw new Error('Include body weight cannot be changed once this exercise has saved sets.');
  }
}

async function findOrCreateExerciseForDay(
  db: SQLiteDatabase,
  day: TrainingDay,
  input: ExerciseInput,
): Promise<number> {
  await addToLibrary(db, input.name);
  const candidates = await db.getAllAsync<Exercise>(
    'SELECT * FROM exercise WHERE programId = ? AND sets = ? AND reps = ? ORDER BY id',
    [day.programId, input.sets, input.reps],
  );
  const existing = candidates.find((exercise) => isSameName(exercise.name, input.name));
  if (existing) {
    if (await getDayExercise(db, day.id, existing.id)) throw new Error('This exercise is already on this day.');
    await saveBodyWeightSetting(db, existing.id, input.includesBodyWeight);
    return existing.id;
  }
  const result = await db.runAsync(
    'INSERT INTO exercise (programId, name, sets, reps, includesBodyWeight) VALUES (?, ?, ?, ?, ?)',
    [day.programId, input.name, input.sets, input.reps, input.includesBodyWeight ? 1 : 0],
  );
  return result.lastInsertRowId;
}

// Unused exercises are deleted so typos don't linger in suggestions, while any with history stay.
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

export async function listProgramExerciseSettings(db: SQLiteDatabase, programId: number): Promise<ExerciseWithSavedSets[]> {
  return db.getAllAsync<ExerciseWithSavedSets>(
    `SELECT exercise.*, EXISTS (SELECT 1 FROM set_entry WHERE exerciseId = exercise.id) AS hasSavedSets
      FROM exercise WHERE programId = ? ORDER BY id`,
    [programId],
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
    exerciseId = await findOrCreateExerciseForDay(db, day, values);
    await db.runAsync(
      `INSERT INTO training_day_exercise (trainingDayId, exerciseId, position, notes) VALUES (
        ?,
        ?,
        (SELECT COALESCE(MAX(position) + 1, 0) FROM training_day_exercise WHERE trainingDayId = ?),
        ?
      )`,
      [trainingDayId, exerciseId, trainingDayId, values.notes],
    );
  });
  return exerciseId;
}

/** Returns the placement's exercise id, which changes with the name, sets or reps because they define the exercise. */
export async function updateDayExercise(
  db: SQLiteDatabase,
  trainingDayId: number,
  exerciseId: number,
  input: ExerciseInput,
): Promise<number> {
  const values = normalizeInput(input);
  let placedId = exerciseId;
  await db.withTransactionAsync(async () => {
    const day = await requireTrainingDay(db, trainingDayId);
    const current = await getDayExercise(db, trainingDayId, exerciseId);
    if (!current) throw new Error('Exercise not found on this day.');
    if (isSamePrescription(current, values)) {
      await saveBodyWeightSetting(db, exerciseId, values.includesBodyWeight);
      // Still the same exercise, so a change of capitalisation renames it on every day that uses it.
      if (current.name !== values.name) {
        await db.runAsync('UPDATE exercise SET name = ? WHERE id = ?', [values.name, exerciseId]);
      }
      await db.runAsync(
        'UPDATE training_day_exercise SET notes = ? WHERE trainingDayId = ? AND exerciseId = ?',
        [values.notes, trainingDayId, exerciseId],
      );
      return;
    }
    placedId = await findOrCreateExerciseForDay(db, day, values);
    await db.runAsync(
      'UPDATE training_day_exercise SET exerciseId = ?, notes = ? WHERE trainingDayId = ? AND exerciseId = ?',
      [placedId, values.notes, trainingDayId, exerciseId],
    );
    await deleteExerciseIfUnused(db, exerciseId);
  });
  return placedId;
}

export async function removeExerciseFromDay(
  db: SQLiteDatabase,
  trainingDayId: number,
  exerciseId: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      'DELETE FROM training_day_exercise WHERE trainingDayId = ? AND exerciseId = ?',
      [trainingDayId, exerciseId],
    );
    if (result.changes > 0) await deleteExerciseIfUnused(db, exerciseId);
  });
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

// Ignores case, and compares numbers by value so reps "8" sort before "10".
function compareText(a: string, b: string): number {
  return a.toLowerCase().localeCompare(b.toLowerCase(), undefined, { numeric: true });
}

function compareExercises(a: Exercise, b: Exercise): number {
  return compareText(a.name, b.name) || a.sets - b.sets || compareText(a.reps, b.reps);
}

// Matched in JS because LIKE folds only A-Z and treats % and _ as wildcards.
function rankMatches<T>(
  items: T[],
  needle: string,
  nameOf: (item: T) => string,
  compare: (a: T, b: T) => number,
): T[] {
  return items
    .map((item) => ({ item, at: nameOf(item).toLowerCase().indexOf(needle) }))
    .filter((match) => match.at >= 0)
    .sort((a, b) => Number(a.at > 0) - Number(b.at > 0) || compare(a.item, b.item))
    .slice(0, SUGGESTION_LIMIT)
    .map((match) => match.item);
}

export async function getExerciseSuggestions(
  db: SQLiteDatabase,
  programId: number,
  query: string,
  trainingDayId?: number,
): Promise<ExerciseSuggestions> {
  const needle = normalizeExerciseName(query);
  if (!needle) return { programExercises: [], libraryNames: [] };
  // The day's own exercises are left out before the limit, so they can't crowd out the rest.
  const exercises = await db.getAllAsync<Exercise>(
    `SELECT * FROM exercise WHERE programId = ?
      AND id NOT IN (SELECT exerciseId FROM training_day_exercise WHERE trainingDayId = ?)
      ORDER BY id`,
    [programId, trainingDayId ?? null],
  );
  const library = await db.getAllAsync<Pick<LibraryExercise, 'name'>>('SELECT name FROM exercise_library ORDER BY id');
  return {
    programExercises: rankMatches(exercises, needle, (exercise) => exercise.name, compareExercises),
    libraryNames: rankMatches(library.map((entry) => entry.name), needle, (name) => name, compareText),
  };
}
