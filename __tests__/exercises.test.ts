import type { SQLiteDatabase } from 'expo-sqlite';

import {
  addExerciseToDay,
  getDayExercise,
  getExerciseSuggestions,
  listDayExercises,
  removeExerciseFromDay,
  reorderDayExercises,
  updateDayExercise,
} from '../src/db/exercises';
import { migrateDatabase } from '../src/db/migrate-database';
import { createProgram } from '../src/db/programs';
import { createTrainingDay } from '../src/db/training-days';
import { finishWorkoutSession, startWorkoutSession } from '../src/db/workout-sessions';
import { openTestDatabase } from '../test-utils/open-test-database';

const SETS_ERROR = 'Sets must be a whole number of at least 1.';
const DUPLICATE_ERROR = 'This exercise is already on this day.';

async function openMigratedDatabase() {
  const db = openTestDatabase();
  await migrateDatabase(db);
  return db;
}

async function createProgramWithDays(db: SQLiteDatabase, name: string, dayNames: string[]) {
  const programId = await createProgram(db, name);
  const dayIds: number[] = [];
  for (const dayName of dayNames) {
    dayIds.push(await createTrainingDay(db, programId, dayName));
  }
  return { programId, dayIds };
}

function input(name: string, sets: number, reps: string, notes = '') {
  return { name, sets, reps, notes };
}

async function countRows(db: SQLiteDatabase, table: string) {
  const row = await db.getFirstAsync<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`);
  return row?.total ?? 0;
}

async function listLibraryNames(db: SQLiteDatabase) {
  const rows = await db.getAllAsync<{ name: string }>('SELECT name FROM exercise_library ORDER BY id');
  return rows.map((row) => row.name);
}

// A saved set in a finished workout, which is history the exercise must keep.
async function logSet(db: SQLiteDatabase, programId: number, trainingDayId: number, exerciseId: number) {
  const session = await db.runAsync(
    "INSERT INTO workout_session (programId, trainingDayId, dayName, status) VALUES (?, ?, 'Day A', 'completed')",
    [programId, trainingDayId],
  );
  await db.runAsync(
    'INSERT INTO set_entry (sessionId, exerciseId, setNumber, weight, reps) VALUES (?, ?, 1, 20, 10)',
    [session.lastInsertRowId, exerciseId],
  );
  return session.lastInsertRowId;
}

describe('exercises on a day', () => {
  const workoutError = 'Finish or skip this workout before removing the exercise or changing its name.';

  it.each([
    { name: 'Ring Dips' }, { name: 'DIPS' },
  ])('protects an exercise in progress against %o', async (change) => {
    const db = await openMigratedDatabase();
    const { dayIds: [day] } = await createProgramWithDays(db, 'Strength', ['A']);
    const original = input('Dips', 4, '10');
    const id = await addExerciseToDay(db, day, original);
    await startWorkoutSession(db, day, 80);
    await expect(updateDayExercise(db, day, id, { ...original, ...change })).rejects.toThrow(workoutError);
    expect(await getDayExercise(db, day, id)).toMatchObject({ id, name: 'Dips', sets: 4, reps: '10' });
  });

  it('allows notes and other placements to change and unlocks removal after finishing', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [a, b] } = await createProgramWithDays(db, 'Strength', ['A', 'B']);
    const original = input('Dips', 4, '10');
    const id = await addExerciseToDay(db, a, original);
    await addExerciseToDay(db, b, original);
    const session = await startWorkoutSession(db, a, 80);
    await expect(removeExerciseFromDay(db, a, id)).rejects.toThrow(workoutError);
    await expect(updateDayExercise(db, b, id, { ...original, name: 'DIPS' })).rejects.toThrow(workoutError);
    await updateDayExercise(db, a, id, { ...original, sets: 5, reps: '8', notes: 'Slow' });
    const other = await updateDayExercise(db, b, id, { ...original, name: 'Ring Dips' });
    await removeExerciseFromDay(db, b, other);
    expect(await getDayExercise(db, a, id)).toMatchObject({ name: 'Dips', sets: 5, reps: '8', notes: 'Slow' });
    await finishWorkoutSession(db, session);
    await removeExerciseFromDay(db, a, id);
    expect(await listDayExercises(db, a)).toEqual([]);
  });

  it('keeps the placement when a start overlaps removal on the same connection', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [day] } = await createProgramWithDays(db, 'Strength', ['A']);
    const id = await addExerciseToDay(db, day, input('Dips', 4, '10'));
    const [start, removal] = await Promise.allSettled([
      startWorkoutSession(db, day, 80), removeExerciseFromDay(db, day, id),
    ]);
    expect(start.status).toBe('fulfilled');
    expect(removal).toMatchObject({ status: 'rejected', reason: new Error(workoutError) });
    expect(await getDayExercise(db, day, id)).toMatchObject({ id });
  });

  it('shares one exercise between days and programs by name alone, each placement with its own sets, reps and note', async () => {
    const db = await openMigratedDatabase();
    const strength = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const travel = await createProgramWithDays(db, 'Travel', ['Hotel gym']);

    const id = await addExerciseToDay(db, strength.dayIds[0], input('Dips', 4, '10', '@90%'));
    expect(await addExerciseToDay(db, strength.dayIds[1], input('Dips', 3, '12'))).toBe(id);
    expect(await addExerciseToDay(db, travel.dayIds[0], input('Dips', 5, '5'))).toBe(id);

    expect(await db.getAllAsync('SELECT * FROM exercise')).toEqual([{ id, name: 'Dips', nameKey: 'dips' }]);
    const exercise = { id, name: 'Dips', nameKey: 'dips', position: 0 };
    expect(await listDayExercises(db, strength.dayIds[0])).toEqual([{ ...exercise, sets: 4, reps: '10', notes: '@90%' }]);
    expect(await listDayExercises(db, strength.dayIds[1])).toEqual([{ ...exercise, sets: 3, reps: '12', notes: '' }]);
    expect(await listDayExercises(db, travel.dayIds[0])).toEqual([{ ...exercise, sets: 5, reps: '5', notes: '' }]);
  });

  it('treats names that differ only in case, spaces or hyphens as the same exercise', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId, dayCId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B', 'Day C']);
    const pullUpId = await addExerciseToDay(db, dayAId, input('  Pull-Up ', 4, '8 - 12'));
    const squatId = await addExerciseToDay(db, dayAId, input('Клек', 5, '5'));

    expect(await addExerciseToDay(db, dayBId, input('pull up', 4, '10'))).toBe(pullUpId);
    expect(await addExerciseToDay(db, dayCId, input('PULL – UP', 4, '10'))).toBe(pullUpId);
    expect(await addExerciseToDay(db, dayBId, input('клек', 3, '5'))).toBe(squatId);
    expect(await addExerciseToDay(db, dayCId, input('Pull-Up wide', 4, '10'))).not.toBe(pullUpId);
    expect((await db.getAllAsync<{ name: string }>('SELECT name FROM exercise ORDER BY id')).map(({ name }) => name)).toEqual([
      'Pull-Up', 'Клек', 'Pull-Up wide',
    ]);
  });

  it('saves names, reps and notes trimmed, with inner spaces collapsed and dashes made plain', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);

    const rdlId = await addExerciseToDay(db, dayId, input('  Romanian \t deadlift ', 3, ' 8 —  10 ', '  slow eccentric \n'));
    const plankId = await addExerciseToDay(db, dayId, input('Side plank', 3, '  30 s   per side '));

    expect(await getDayExercise(db, dayId, rdlId)).toMatchObject({
      name: 'Romanian deadlift',
      reps: '8-10',
      notes: 'slow eccentric',
    });
    expect(await getDayExercise(db, dayId, plankId)).toMatchObject({
      name: 'Side plank',
      reps: '30 s per side',
      notes: '',
    });
  });

  it('rejects the same exercise twice on one day', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Dips', 4, '10', '@90%'));

    await expect(addExerciseToDay(db, dayId, input('dips ', 3, '12', 'again'))).rejects.toThrow(DUPLICATE_ERROR);

    expect(await listDayExercises(db, dayId)).toEqual([
      expect.objectContaining({ name: 'Dips', sets: 4, notes: '@90%' }),
    ]);
  });

  it('rejects changing an exercise into one that is already on the same day', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Dips', 4, '10', '@90%'));
    const backOffId = await addExerciseToDay(db, dayId, input('Ring Dips', 3, '12', 'back-off'));
    const before = await listDayExercises(db, dayId);

    await expect(updateDayExercise(db, dayId, backOffId, input('DIPS', 4, '10'))).rejects.toThrow(DUPLICATE_ERROR);

    expect(await listDayExercises(db, dayId)).toEqual(before);
    expect(await countRows(db, 'exercise')).toBe(2);
  });

  it('changes only the note when the name, sets and reps stay the same', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const dipsId = await addExerciseToDay(db, dayAId, input('Dips', 4, '10', '@90%'));
    await addExerciseToDay(db, dayBId, input('Dips', 4, '10', 'slow'));

    expect(await updateDayExercise(db, dayAId, dipsId, input(' Dips', 4, '10 ', '@80%'))).toBe(dipsId);

    expect(await getDayExercise(db, dayAId, dipsId)).toMatchObject({ name: 'Dips', notes: '@80%' });
    expect(await getDayExercise(db, dayBId, dipsId)).toMatchObject({ name: 'Dips', notes: 'slow' });
    expect(await countRows(db, 'exercise')).toBe(1);
  });

  it('renames the exercise on every day, keeping its history, when only the capitalisation of its name changes', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const benchId = await addExerciseToDay(db, dayAId, input('bench press', 5, '5', 'paused'));
    const squatId = await addExerciseToDay(db, dayBId, input('клек', 5, '5'));
    await addExerciseToDay(db, dayBId, input('Bench Press', 5, '5'));
    await logSet(db, programId, dayAId, benchId);

    expect(await updateDayExercise(db, dayAId, benchId, input('Bench  Press', 5, '5', 'paused'))).toBe(benchId);
    expect(await updateDayExercise(db, dayBId, squatId, input('Клек', 5, '5'))).toBe(squatId);

    expect(await db.getAllAsync('SELECT id, name FROM exercise ORDER BY id')).toEqual([
      { id: benchId, name: 'Bench Press' },
      { id: squatId, name: 'Клек' },
    ]);
    expect((await listDayExercises(db, dayBId)).map((exercise) => exercise.name)).toEqual(['Клек', 'Bench Press']);
    expect(await db.getAllAsync('SELECT exerciseId FROM set_entry')).toEqual([{ exerciseId: benchId }]);
  });

  it('re-points the placement when the name changes, keeping its position and the old history', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const squatId = await addExerciseToDay(db, dayId, input('Squat', 5, '5'));
    const dipsId = await addExerciseToDay(db, dayId, input('Dips', 4, '10', '@90%'));
    const rowId = await addExerciseToDay(db, dayId, input('Barbell Row', 3, '8'));
    await logSet(db, programId, dayId, dipsId);

    const ringDipsId = await updateDayExercise(db, dayId, dipsId, input('Ring Dips', 3, '10', '@80%'));
    expect(await updateDayExercise(db, dayId, rowId, input('Barbell Row', 3, '12'))).toBe(rowId);

    expect(ringDipsId).not.toBe(dipsId);
    const placements = await listDayExercises(db, dayId);
    expect(placements.map(({ id, name, sets, reps, position, notes }) => [id, name, sets, reps, position, notes])).toEqual([
      [squatId, 'Squat', 5, '5', 0, ''],
      [ringDipsId, 'Ring Dips', 3, '10', 1, '@80%'],
      [rowId, 'Barbell Row', 3, '12', 2, ''],
    ]);
    expect(await db.getFirstAsync('SELECT name FROM exercise WHERE id = ?', [dipsId])).toEqual({ name: 'Dips' });
    expect(await db.getAllAsync('SELECT exerciseId, weight, reps FROM set_entry')).toEqual([
      { exerciseId: dipsId, weight: 20, reps: 10 },
    ]);
  });

  it('re-points to the matching exercise of another day, so both days share it', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const heavyId = await addExerciseToDay(db, dayAId, input('Dips', 4, '10', '@90%'));
    const lightId = await addExerciseToDay(db, dayBId, input('Ring Dips', 3, '12'));

    expect(await updateDayExercise(db, dayBId, lightId, input('dips', 3, '12', 'easy'))).toBe(heavyId);

    expect(await getDayExercise(db, dayAId, heavyId)).toMatchObject({ sets: 4, reps: '10', notes: '@90%' });
    expect(await getDayExercise(db, dayBId, heavyId)).toMatchObject({
      name: 'Dips', sets: 3, reps: '12', notes: 'easy',
    });
    expect(await db.getAllAsync('SELECT id FROM exercise')).toEqual([{ id: heavyId }]);
  });

  it('deletes the old exercise after a re-point when no day and no history uses it', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const typoId = await addExerciseToDay(db, dayId, input('Dpis', 4, '10'));

    const fixedId = await updateDayExercise(db, dayId, typoId, input('Dips', 4, '10'));

    expect(await db.getAllAsync('SELECT id, name FROM exercise')).toEqual([{ id: fixedId, name: 'Dips' }]);
  });

  it('removes a placement and deletes its exercise when no day and no history uses it', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const dipsId = await addExerciseToDay(db, dayId, input('Dips', 4, '10'));

    await removeExerciseFromDay(db, dayId, dipsId);

    expect(await listDayExercises(db, dayId)).toEqual([]);
    expect(await countRows(db, 'exercise')).toBe(0);
  });

  it('keeps an exercise with history after its last placement is removed', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const dipsId = await addExerciseToDay(db, dayId, input('Dips', 4, '10'));
    const rowId = await addExerciseToDay(db, dayId, input('Barbell Row', 3, '8'));
    const sessionId = await logSet(db, programId, dayId, dipsId);
    await db.runAsync(
      'INSERT INTO session_exercise (sessionId, exerciseId, skipped) VALUES (?, ?, 1)',
      [sessionId, rowId],
    );

    await removeExerciseFromDay(db, dayId, dipsId);
    await removeExerciseFromDay(db, dayId, rowId);

    expect(await listDayExercises(db, dayId)).toEqual([]);
    expect(await db.getAllAsync('SELECT id FROM exercise ORDER BY id')).toEqual([{ id: dipsId }, { id: rowId }]);
    expect(await countRows(db, 'set_entry')).toBe(1);
    expect(await countRows(db, 'session_exercise')).toBe(1);
  });

  it('keeps an exercise that another day still uses after a removal or a re-point', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId, dayCId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B', 'Day C']);
    const dipsId = await addExerciseToDay(db, dayAId, input('Dips', 4, '10'));
    await addExerciseToDay(db, dayBId, input('Dips', 4, '10', 'slow'));
    await addExerciseToDay(db, dayCId, input('Dips', 4, '10'));

    await removeExerciseFromDay(db, dayAId, dipsId);
    const lighterId = await updateDayExercise(db, dayCId, dipsId, input('Ring Dips', 3, '10'));

    expect(await listDayExercises(db, dayAId)).toEqual([]);
    expect((await listDayExercises(db, dayBId)).map((exercise) => [exercise.id, exercise.notes])).toEqual([
      [dipsId, 'slow'],
    ]);
    expect(await db.getAllAsync('SELECT id FROM exercise ORDER BY id')).toEqual([{ id: dipsId }, { id: lighterId }]);
  });

  it('adds each new name to the library once, ignoring case, and never repeats a seeded name', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const seededNames = await listLibraryNames(db);

    await addExerciseToDay(db, dayAId, input('bench press', 5, '5'));
    await addExerciseToDay(db, dayAId, input('Zercher Squat', 3, '8'));
    await addExerciseToDay(db, dayBId, input('zercher squat', 5, '5'));
    await addExerciseToDay(db, dayAId, input('Клек', 5, '5'));
    await addExerciseToDay(db, dayBId, input('КЛЕК', 3, '8'));
    const benchId = await addExerciseToDay(db, dayBId, input('Bench Press', 3, '5'));
    await updateDayExercise(db, dayBId, benchId, input('Pin Press', 3, '5'));

    expect(await listLibraryNames(db)).toEqual([...seededNames, 'Zercher Squat', 'Клек', 'Pin Press']);
  });

  it('rejects a blank name, sets that are not a whole number of at least 1, and blank reps', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const dipsId = await addExerciseToDay(db, dayId, input('Dips', 4, '10', '@90%'));
    const before = await listDayExercises(db, dayId);
    const libraryBefore = await listLibraryNames(db);

    await expect(addExerciseToDay(db, dayId, input('   ', 3, '8'))).rejects.toThrow('Name is required.');
    await expect(addExerciseToDay(db, dayId, input(' - ', 3, '8'))).rejects.toThrow('Name is required.');
    await expect(addExerciseToDay(db, dayId, input('Zercher Squat', 0, '8'))).rejects.toThrow(SETS_ERROR);
    await expect(addExerciseToDay(db, dayId, input('Zercher Squat', 1.5, '8'))).rejects.toThrow(SETS_ERROR);
    await expect(addExerciseToDay(db, dayId, input('Zercher Squat', Number.NaN, '8'))).rejects.toThrow(SETS_ERROR);
    await expect(addExerciseToDay(db, dayId, input('Zercher Squat', 3, ' \t '))).rejects.toThrow('Reps are required.');
    await expect(updateDayExercise(db, dayId, dipsId, input('', 4, '10'))).rejects.toThrow('Name is required.');
    await expect(updateDayExercise(db, dayId, dipsId, input('Dips', 0, '10'))).rejects.toThrow(SETS_ERROR);
    await expect(updateDayExercise(db, dayId, dipsId, input('Dips', 1.5, '10'))).rejects.toThrow(SETS_ERROR);
    await expect(updateDayExercise(db, dayId, dipsId, input('Dips', 4, ''))).rejects.toThrow('Reps are required.');

    expect(await listDayExercises(db, dayId)).toEqual(before);
    expect(await countRows(db, 'exercise')).toBe(1);
    expect(await listLibraryNames(db)).toEqual(libraryBefore);
  });

  it('reports a missing training day, or an exercise that is not on the day', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const dipsId = await addExerciseToDay(db, dayAId, input('Dips', 4, '10'));

    await expect(addExerciseToDay(db, 999, input('Zercher Squat', 3, '8'))).rejects.toThrow('Training day not found.');
    await expect(updateDayExercise(db, 999, dipsId, input('Dips', 3, '10'))).rejects.toThrow('Training day not found.');
    await expect(updateDayExercise(db, dayBId, dipsId, input('Dips', 3, '10'))).rejects.toThrow(
      'Exercise not found on this day.',
    );

    expect(await db.getAllAsync('SELECT id FROM exercise')).toEqual([{ id: dipsId }]);
  });

  it('lists the exercises of a day in order, adding new ones at the end', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    await addExerciseToDay(db, dayAId, input('Squat', 5, '5'));
    const benchId = await addExerciseToDay(db, dayAId, input('Bench Press', 5, '5'));
    await addExerciseToDay(db, dayBId, input('Deadlift', 1, '5'));
    await addExerciseToDay(db, dayAId, input('Barbell Row', 5, '5'));
    await removeExerciseFromDay(db, dayAId, benchId);
    await addExerciseToDay(db, dayAId, input('Dips', 3, '10'));

    expect((await listDayExercises(db, dayAId)).map((exercise) => [exercise.name, exercise.position])).toEqual([
      ['Squat', 0],
      ['Barbell Row', 2],
      ['Dips', 3],
    ]);
    expect((await listDayExercises(db, dayBId)).map((exercise) => [exercise.name, exercise.position])).toEqual([
      ['Deadlift', 0],
    ]);
    expect(await listDayExercises(db, 999)).toEqual([]);
  });

  it('gets one placement, or null when the exercise is not on that day', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    await addExerciseToDay(db, dayAId, input('Squat', 5, '5'));
    const dipsId = await addExerciseToDay(db, dayAId, input('Dips', 4, '10', '@90%'));

    expect(await getDayExercise(db, dayAId, dipsId)).toEqual({
      id: dipsId,
      name: 'Dips',
      nameKey: 'dips',
      sets: 4,
      reps: '10',
      position: 1,
      notes: '@90%',
    });
    expect(await getDayExercise(db, dayBId, dipsId)).toBeNull();
    expect(await getDayExercise(db, dayAId, 999)).toBeNull();
  });

  it('saves a new order of the exercises of a day', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const squatId = await addExerciseToDay(db, dayId, input('Squat', 5, '5'));
    const benchId = await addExerciseToDay(db, dayId, input('Bench Press', 5, '5'));
    const rowId = await addExerciseToDay(db, dayId, input('Barbell Row', 5, '5'));

    await reorderDayExercises(db, dayId, [rowId, squatId, benchId]);

    expect((await listDayExercises(db, dayId)).map((exercise) => [exercise.name, exercise.position])).toEqual([
      ['Barbell Row', 0],
      ['Squat', 1],
      ['Bench Press', 2],
    ]);
  });

  it('ignores ids that are not on the day when reordering', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const squatId = await addExerciseToDay(db, dayAId, input('Squat', 5, '5'));
    const benchId = await addExerciseToDay(db, dayAId, input('Bench Press', 5, '5'));
    const deadliftId = await addExerciseToDay(db, dayBId, input('Deadlift', 1, '5'));
    await addExerciseToDay(db, dayBId, input('Squat', 5, '5'));
    const dayBBefore = await listDayExercises(db, dayBId);

    await reorderDayExercises(db, dayAId, [deadliftId, 999, benchId, squatId]);

    expect((await listDayExercises(db, dayAId)).map((exercise) => exercise.name)).toEqual(['Bench Press', 'Squat']);
    expect(await listDayExercises(db, dayBId)).toEqual(dayBBefore);
  });
});

describe('exercise suggestions', () => {
  async function setupDay() {
    const db = await openMigratedDatabase();
    const { dayIds: [dayA, dayB] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    return { db, dayA, dayB };
  }

  it('matches regardless of case, spaces and hyphens, also outside A to Z', async () => {
    const { db, dayA, dayB } = await setupDay();
    await addExerciseToDay(db, dayB, input('Клек', 5, '5'));

    expect(await getExerciseSuggestions(db, ' КЛЕ ', dayA)).toEqual(['Клек']);
    expect(await getExerciseSuggestions(db, 'bench   PRES', dayA)).toContain('Bench Press');
    expect(await getExerciseSuggestions(db, 'pull u', dayA)).toEqual(['Pull-Up']);
  });

  it('lists at most five names, those that start with the query first and then alphabetically', async () => {
    const { db, dayA, dayB } = await setupDay();
    for (const name of ['Box Zercher', 'zercher squat', 'Anderson Zercher', 'Zercher Hold', 'Zercher Carry', 'Pin Zercher']) {
      await addExerciseToDay(db, dayB, input(name, 3, '8'));
    }

    expect(await getExerciseSuggestions(db, 'zer', dayA)).toEqual([
      'Zercher Carry', 'Zercher Hold', 'zercher squat', 'Anderson Zercher', 'Box Zercher',
    ]);
  });

  it("leaves out the name as typed and the day's own exercises before the limit", async () => {
    const { db, dayA } = await setupDay();
    for (const name of ['Zercher A', 'Zercher B', 'Zercher C', 'Zercher D', 'Zercher E']) {
      await addExerciseToDay(db, dayA, input(name, 3, '8'));
    }
    const other = await createProgramWithDays(db, 'Travel', ['Hotel gym']);
    await addExerciseToDay(db, other.dayIds[0], input('Zercher F', 3, '8'));

    expect(await getExerciseSuggestions(db, 'zercher', dayA)).toEqual(['Zercher F']);
    expect(await getExerciseSuggestions(db, 'zercher f', dayA)).toEqual([]);
  });

  it('matches % and _ literally, and suggests nothing until a name is typed', async () => {
    const { db, dayA, dayB } = await setupDay();
    await addExerciseToDay(db, dayB, input('Bench Press 90%', 1, '3'));

    expect(await getExerciseSuggestions(db, '%', dayA)).toEqual(['Bench Press 90%']);
    for (const query of ['_', '', '   ']) expect(await getExerciseSuggestions(db, query, dayA)).toEqual([]);
  });
});
