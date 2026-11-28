import type { SQLiteDatabase } from 'expo-sqlite';

import type { Exercise, LibraryExercise, TrainingDay } from './entities';
import { requireName } from './programs';
import { getTrainingDay } from './training-days';

/** An exercise as placed on a day: its identity plus that placement's position and program note. */
export type DayExercise = Exercise & { position: number; notes: string };

export type ExerciseInput = { name: string; sets: number; reps: string; notes: string };

export type ExerciseSuggestions = { programExercises: Exercise[]; libraryNames: string[] };

type ExerciseIdentity = Pick<Exercise, 'name' | 'sets' | 'reps'>;

const SUGGESTION_LIMIT = 8;

const SELECT_DAY_EXERCISES = `
  SELECT exercise.*, placement.position, placement.notes
  FROM training_day_exercise AS placement
  JOIN exercise ON exercise.id = placement.exerciseId`;

function collapseSpaces(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

function normalizeInput(input: ExerciseInput): ExerciseIdentity & { notes: string } {
  const name = requireName(collapseSpaces(input.name));
  if (!Number.isSafeInteger(input.sets) || input.sets < 1) {
    throw new Error('Sets must be a whole number of at least 1.');
  }
  // Phone keyboards can turn a hyphen into an en or em dash, and "8 – 12" must be the same exercise as "8-12".
  const reps = collapseSpaces(input.reps).replace(/[\u2013\u2014]/g, '-').replace(/\s*-\s*/g, '-');
  if (!reps) throw new Error('Reps are required.');
  return { name, sets: input.sets, reps, notes: input.notes.trim() };
}

// SQLite's NOCASE folds only A-Z, so names are compared here to make "Клек" and "клек" one exercise.
function isSameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function isSameIdentity(a: ExerciseIdentity, b: ExerciseIdentity): boolean {
  return isSameName(a.name, b.name) && a.sets === b.sets && a.reps === b.reps;
}

async function requireTrainingDay(db: SQLiteDatabase, trainingDayId: number): Promise<TrainingDay> {
  const day = await getTrainingDay(db, trainingDayId);
  if (!day) throw new Error('Training day not found.');
  return day;
}

async function requireNotOnDay(db: SQLiteDatabase, trainingDayId: number, exerciseId: number): Promise<void> {
  if (await getDayExercise(db, trainingDayId, exerciseId)) {
    throw new Error('This exercise is already on this day.');
  }
}

async function addToLibrary(db: SQLiteDatabase, name: string): Promise<void> {
  const library = await db.getAllAsync<Pick<LibraryExercise, 'name'>>('SELECT name FROM exercise_library');
  if (library.some((entry) => isSameName(entry.name, name))) return;
  await db.runAsync('INSERT INTO exercise_library (name) VALUES (?)', [name]);
}

async function findOrCreateExercise(
  db: SQLiteDatabase,
  programId: number,
  identity: ExerciseIdentity,
): Promise<number> {
  await addToLibrary(db, identity.name);
  const candidates = await db.getAllAsync<Exercise>(
    'SELECT * FROM exercise WHERE programId = ? AND sets = ? AND reps = ? ORDER BY id',
    [programId, identity.sets, identity.reps],
  );
  const existing = candidates.find((exercise) => isSameName(exercise.name, identity.name));
  if (existing) return existing.id;
  const result = await db.runAsync(
    'INSERT INTO exercise (programId, name, sets, reps) VALUES (?, ?, ?, ?)',
    [programId, identity.name, identity.sets, identity.reps],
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
    exerciseId = await findOrCreateExercise(db, day.programId, values);
    await requireNotOnDay(db, trainingDayId, exerciseId);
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
    if (isSameIdentity(current, values)) {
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
    placedId = await findOrCreateExercise(db, day.programId, values);
    await requireNotOnDay(db, trainingDayId, placedId);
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
  const needle = collapseSpaces(query).toLowerCase();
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
