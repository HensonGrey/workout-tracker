import type { SQLiteDatabase } from 'expo-sqlite';

import {
  addExerciseToDay,
  type BodyWeightChoice,
  getDayExercise,
  getExerciseBodyWeightSetting,
  getExerciseSuggestions,
  listDayExercises,
  listProgramExerciseSettings,
  removeExerciseFromDay,
  reorderDayExercises,
  updateDayExercise,
} from '../src/db/exercises';
import { migrateDatabase } from '../src/db/migrate-database';
import { createProgram } from '../src/db/programs';
import { createTrainingDay } from '../src/db/training-days';
import { openTestDatabase } from '../test-utils/open-test-database';

const SETS_ERROR = 'Sets must be a whole number of at least 1.';
const DUPLICATE_ERROR = 'This exercise is already on this day.';
const BODY_WEIGHT_LOCK_ERROR = 'Include body weight cannot be changed once this exercise has saved sets.';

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

function input(name: string, sets: number, reps: string, notes = '', includesBodyWeight = false) {
  return { name, sets, reps, notes, includesBodyWeight };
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
  it('shares one exercise between days for the same name, sets and reps, each placement with its own note', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);

    const onDayA = await addExerciseToDay(db, dayAId, input('Dips', 4, '10', '@90%'));
    const onDayB = await addExerciseToDay(db, dayBId, input('Dips', 4, '10'));

    expect(onDayB).toBe(onDayA);
    expect(await countRows(db, 'exercise')).toBe(1);
    expect(await listDayExercises(db, dayAId)).toEqual([
      { id: onDayA, programId, name: 'Dips', sets: 4, reps: '10', includesBodyWeight: 0, position: 0, notes: '@90%' },
    ]);
    expect(await listDayExercises(db, dayBId)).toEqual([
      { id: onDayA, programId, name: 'Dips', sets: 4, reps: '10', includesBodyWeight: 0, position: 0, notes: '' },
    ]);
  });

  it('makes a separate exercise for other sets, other reps or another program', async () => {
    const db = await openMigratedDatabase();
    const strength = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B', 'Day C']);
    const travel = await createProgramWithDays(db, 'Travel', ['Hotel gym']);

    const ids = [
      await addExerciseToDay(db, strength.dayIds[0], input('Dips', 4, '10')),
      await addExerciseToDay(db, strength.dayIds[1], input('Dips', 3, '10')),
      await addExerciseToDay(db, strength.dayIds[2], input('Dips', 4, '12')),
      await addExerciseToDay(db, travel.dayIds[0], input('Dips', 4, '10')),
    ];

    expect(new Set(ids).size).toBe(4);
    expect(await db.getAllAsync('SELECT programId, name, sets, reps FROM exercise ORDER BY id')).toEqual([
      { programId: strength.programId, name: 'Dips', sets: 4, reps: '10' },
      { programId: strength.programId, name: 'Dips', sets: 3, reps: '10' },
      { programId: strength.programId, name: 'Dips', sets: 4, reps: '12' },
      { programId: travel.programId, name: 'Dips', sets: 4, reps: '10' },
    ]);
  });

  it('treats names and reps that differ only in case, spacing or dashes as the same exercise', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId, dayCId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B', 'Day C']);
    const dipsId = await addExerciseToDay(db, dayAId, input('  dips ', 4, '8 - 12'));
    const squatId = await addExerciseToDay(db, dayAId, input('Клек', 5, '5'));

    expect(await addExerciseToDay(db, dayBId, input('Dips', 4, '8-12'))).toBe(dipsId);
    expect(await addExerciseToDay(db, dayCId, input('DIPS', 4, '8 – 12'))).toBe(dipsId);
    expect(await addExerciseToDay(db, dayBId, input('клек', 5, '5'))).toBe(squatId);
    expect(await db.getAllAsync('SELECT name, sets, reps FROM exercise ORDER BY id')).toEqual([
      { name: 'dips', sets: 4, reps: '8-12' },
      { name: 'Клек', sets: 5, reps: '5' },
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

    await expect(addExerciseToDay(db, dayId, input('dips ', 4, '10', 'again', true))).rejects.toThrow(DUPLICATE_ERROR);

    expect(await listDayExercises(db, dayId)).toEqual([
      expect.objectContaining({ name: 'Dips', notes: '@90%', includesBodyWeight: 0 }),
    ]);
  });

  it('rejects changing an exercise into one that is already on the same day', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Dips', 4, '10', '@90%'));
    const backOffId = await addExerciseToDay(db, dayId, input('Dips', 3, '12', 'back-off'));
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

  it('re-points the placement when sets or reps change, keeping its position and the old history', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const squatId = await addExerciseToDay(db, dayId, input('Squat', 5, '5'));
    const dipsId = await addExerciseToDay(db, dayId, input('Dips', 4, '10', '@90%'));
    const rowId = await addExerciseToDay(db, dayId, input('Barbell Row', 3, '8'));
    await logSet(db, programId, dayId, dipsId);

    const fewerSetsId = await updateDayExercise(db, dayId, dipsId, input('Dips', 3, '10', '@80%', true));
    const moreRepsId = await updateDayExercise(db, dayId, rowId, input('Barbell Row', 3, '12'));

    expect(fewerSetsId).not.toBe(dipsId);
    expect(moreRepsId).not.toBe(rowId);
    const placements = await listDayExercises(db, dayId);
    expect(placements.map(({ id, name, sets, reps, position, notes }) => [id, name, sets, reps, position, notes])).toEqual([
      [squatId, 'Squat', 5, '5', 0, ''],
      [fewerSetsId, 'Dips', 3, '10', 1, '@80%'],
      [moreRepsId, 'Barbell Row', 3, '12', 2, ''],
    ]);
    expect(await getDayExercise(db, dayId, fewerSetsId)).toMatchObject({ includesBodyWeight: 1 });
    expect(await db.getFirstAsync('SELECT * FROM exercise WHERE id = ?', [dipsId])).toMatchObject({
      name: 'Dips',
      sets: 4,
      reps: '10',
      includesBodyWeight: 0,
    });
    expect(await db.getAllAsync('SELECT exerciseId, weight, reps FROM set_entry')).toEqual([
      { exerciseId: dipsId, weight: 20, reps: 10 },
    ]);
  });

  it('re-points to the matching exercise of another day, so both days share it', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const heavyId = await addExerciseToDay(db, dayAId, input('Dips', 4, '10', '@90%'));
    const lightId = await addExerciseToDay(db, dayBId, input('Dips', 3, '12'));

    expect(await updateDayExercise(db, dayBId, lightId, input('dips', 4, '10', 'easy', true))).toBe(heavyId);

    expect(await getDayExercise(db, dayAId, heavyId)).toMatchObject({ notes: '@90%', includesBodyWeight: 1 });
    expect(await getDayExercise(db, dayBId, heavyId)).toMatchObject({
      name: 'Dips', sets: 4, reps: '10', notes: 'easy', includesBodyWeight: 1,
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
    const lighterId = await updateDayExercise(db, dayCId, dipsId, input('Dips', 3, '10'));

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
    const { programId, dayIds: [dayAId, dayBId] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    await addExerciseToDay(db, dayAId, input('Squat', 5, '5'));
    const dipsId = await addExerciseToDay(db, dayAId, input('Dips', 4, '10', '@90%'));

    expect(await getDayExercise(db, dayAId, dipsId)).toEqual({
      id: dipsId,
      programId,
      name: 'Dips',
      sets: 4,
      reps: '10',
      includesBodyWeight: 0,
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

describe('include body weight', () => {
  it('saves the requested flag when creating either a default or a custom exercise', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);

    const ringDips = await addExerciseToDay(db, dayId, input('Ring Dips', 3, '8', '', true));
    const dips = await addExerciseToDay(db, dayId, input('Dips', 3, '8'));

    expect(await getDayExercise(db, dayId, ringDips)).toMatchObject({ includesBodyWeight: 1 });
    expect(await getDayExercise(db, dayId, dips)).toMatchObject({ includesBodyWeight: 0 });
  });

  it('updates the flag on every day when adding a match or editing the same prescription', async () => {
    const db = await openMigratedDatabase();
    const { dayIds: [dayA, dayB] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const dips = await addExerciseToDay(db, dayA, input('Dips', 4, '8-12'));

    expect(await addExerciseToDay(db, dayB, input(' dips ', 4, '8 – 12', '', true))).toBe(dips);
    expect(await getDayExercise(db, dayA, dips)).toMatchObject({ includesBodyWeight: 1 });
    expect(await getDayExercise(db, dayB, dips)).toMatchObject({ includesBodyWeight: 1 });

    expect(await updateDayExercise(db, dayA, dips, input('Dips', 4, '8-12'))).toBe(dips);
    expect(await getDayExercise(db, dayA, dips)).toMatchObject({ includesBodyWeight: 0 });
    expect(await getDayExercise(db, dayB, dips)).toMatchObject({ includesBodyWeight: 0 });
  });

  it('rejects flag changes once any day has saved sets, and allows saving the same flag', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayA, dayB] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const dipsOn = input('Dips', 4, '10', '', true);
    const dipsOff = input('Dips', 4, '10', 'changed note');
    const dips = await addExerciseToDay(db, dayA, dipsOn);
    const other = await addExerciseToDay(db, dayB, input('Squat', 4, '10'));
    await logSet(db, programId, dayA, dips);

    await expect(updateDayExercise(db, dayA, dips, dipsOff)).rejects.toThrow(BODY_WEIGHT_LOCK_ERROR);
    await expect(addExerciseToDay(db, dayB, dipsOff)).rejects.toThrow(BODY_WEIGHT_LOCK_ERROR);
    await expect(updateDayExercise(db, dayB, other, dipsOff)).rejects.toThrow(BODY_WEIGHT_LOCK_ERROR);
    expect(await getDayExercise(db, dayA, dips)).toMatchObject({ includesBodyWeight: 1, notes: '' });
    expect((await listDayExercises(db, dayB)).map(({ id }) => id)).toEqual([other]);

    expect(await addExerciseToDay(db, dayB, dipsOn)).toBe(dips);
    expect(await updateDayExercise(db, dayB, dips, { ...dipsOn, notes: 'paused' })).toBe(dips);
    expect(await getDayExercise(db, dayB, dips)).toMatchObject({ includesBodyWeight: 1, notes: 'paused' });
  });

  it('starts new prescriptions on for the six names by the name rules, and shows an exact match its stored setting', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayA] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const row = await addExerciseToDay(db, dayA, input('Inverted Row', 3, '8-12'));
    const ringDips = await addExerciseToDay(db, dayA, input('Ring Dips', 3, '8', '', true));
    const exercises = await listProgramExerciseSettings(db, programId);
    const setting = (name: string, sets = 4, reps = '10') => getExerciseBodyWeightSetting({ name, sets, reps }, exercises);

    for (const name of ['  dips ', 'PULL-UP', 'chin-up', 'Push-Up', 'muscle-UP', 'inverted \t ROW']) {
      expect(setting(name)).toEqual({ matchId: undefined, locked: false, includesBodyWeight: true });
    }
    for (const name of ['Squat', 'Ring Dips', 'Pull Up', 'Dip']) expect(setting(name).includesBodyWeight).toBe(false);
    expect(setting('  INVERTED \t row ', 3, '8 – 12')).toEqual({ matchId: row, locked: false, includesBodyWeight: false });
    expect(setting('ring dips', 3, '8')).toEqual({ matchId: ringDips, locked: false, includesBodyWeight: true });
  });

  it('keeps one manual choice while the form is open, but shows a typed match its stored setting', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayA] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const dips = await addExerciseToDay(db, dayA, input('Dips', 4, '10', '', true));
    await addExerciseToDay(db, dayA, input('Ring Dips', 3, '8', '', true));
    const exercises = await listProgramExerciseSettings(db, programId);
    const shown = (name: string, sets: number, reps: string, choice: BodyWeightChoice) =>
      getExerciseBodyWeightSetting({ name, sets, reps }, exercises, choice).includesBodyWeight;

    const offOnNew = { includesBodyWeight: false };
    expect(shown('Chin-Up', 3, '8', offOnNew)).toBe(false);
    expect(shown('Pull-Up', 4, '6', offOnNew)).toBe(false);
    expect(shown('dips', 4, '10', offOnNew)).toBe(true);

    const offOnDips = { includesBodyWeight: false, matchId: dips };
    expect(shown('Dips', 4, '10', offOnDips)).toBe(false);
    expect(shown('Dips', 3, '10', offOnDips)).toBe(false);
    expect(shown('Ring Dips', 3, '8', offOnDips)).toBe(true);

    await logSet(db, programId, dayA, dips);
    expect(getExerciseBodyWeightSetting(
      { name: 'Dips', sets: 4, reps: '10' }, await listProgramExerciseSettings(db, programId), offOnDips,
    )).toEqual({ matchId: dips, locked: true, includesBodyWeight: true });
  });
});

describe('exercise suggestions', () => {
  it('suggests every prescription in the program and library names that contain the query', async () => {
    const db = await openMigratedDatabase();
    const strength = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    const travel = await createProgramWithDays(db, 'Travel', ['Hotel gym']);
    const heavyId = await addExerciseToDay(db, strength.dayIds[0], input('Zercher Squat', 5, '5'));
    const lightId = await addExerciseToDay(db, strength.dayIds[1], input('Zercher Squat', 3, '8'));
    await addExerciseToDay(db, strength.dayIds[0], input('Bench Press', 5, '5'));
    await addExerciseToDay(db, travel.dayIds[0], input('Zercher Carry', 3, '30 m'));

    expect(await getExerciseSuggestions(db, strength.programId, 'RCHER')).toEqual({
      programExercises: [
        { id: lightId, programId: strength.programId, name: 'Zercher Squat', sets: 3, reps: '8', includesBodyWeight: 0 },
        { id: heavyId, programId: strength.programId, name: 'Zercher Squat', sets: 5, reps: '5', includesBodyWeight: 0 },
      ],
      libraryNames: ['Zercher Carry', 'Zercher Squat'],
    });
  });

  it('matches regardless of case and spacing, also outside A to Z', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Клек', 5, '5'));

    const cyrillic = await getExerciseSuggestions(db, programId, ' КЛЕ ');
    const spaced = await getExerciseSuggestions(db, programId, 'bench   PRESS');

    expect(cyrillic.programExercises.map((exercise) => exercise.name)).toEqual(['Клек']);
    expect(cyrillic.libraryNames).toEqual(['Клек']);
    expect(spaced.libraryNames[0]).toBe('Bench Press');
  });

  it('keeps a library name listed when the program already has an exercise with that name', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Dips', 4, '10'));

    const suggestions = await getExerciseSuggestions(db, programId, 'dips');

    expect(suggestions.programExercises.map((exercise) => [exercise.name, exercise.sets, exercise.reps])).toEqual([
      ['Dips', 4, '10'],
    ]);
    expect(suggestions.libraryNames).toContain('Dips');
  });

  it('lists names that start with the query first, then the rest alphabetically, ignoring case', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Box Zercher', 5, '5'));
    await addExerciseToDay(db, dayId, input('zercher squat', 5, '5'));
    await addExerciseToDay(db, dayId, input('Anderson Zercher', 3, '5'));
    await addExerciseToDay(db, dayId, input('Zercher Squat', 3, '10'));
    await addExerciseToDay(db, dayId, input('zercher carry', 3, '30 m'));
    await addExerciseToDay(db, dayId, input('Zercher Squat', 3, '8'));

    const suggestions = await getExerciseSuggestions(db, programId, 'zer');

    expect(suggestions.programExercises.map(({ name, sets, reps }) => `${name} ${sets} × ${reps}`)).toEqual([
      'zercher carry 3 × 30 m',
      'Zercher Squat 3 × 8',
      'Zercher Squat 3 × 10',
      'zercher squat 5 × 5',
      'Anderson Zercher 3 × 5',
      'Box Zercher 5 × 5',
    ]);
    expect(suggestions.libraryNames).toEqual(['zercher carry', 'zercher squat', 'Anderson Zercher', 'Box Zercher']);
  });

  it('returns at most eight exercises and eight library names', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    const lifts = ['Squat', 'Lunge', 'Carry', 'Good Morning', 'Deadlift', 'Split Squat', 'Box Squat', 'Hold', 'Step-Up', 'March'];
    for (const lift of lifts) {
      await addExerciseToDay(db, dayId, input(`Zercher ${lift}`, 3, '8'));
    }

    const suggestions = await getExerciseSuggestions(db, programId, 'zercher');

    const firstEight = [
      'Zercher Box Squat',
      'Zercher Carry',
      'Zercher Deadlift',
      'Zercher Good Morning',
      'Zercher Hold',
      'Zercher Lunge',
      'Zercher March',
      'Zercher Split Squat',
    ];
    expect(suggestions.programExercises.map((exercise) => exercise.name)).toEqual(firstEight);
    expect(suggestions.libraryNames).toEqual(firstEight);
  });

  it("leaves out the given day's exercises before the limit", async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayA, dayB] } = await createProgramWithDays(db, 'Strength', ['Day A', 'Day B']);
    for (const name of ['Bench Press', 'Floor Press', 'Incline Press', 'Leg Press', 'Machine Press', 'Overhead Press', 'Pin Press', 'Push Press']) {
      await addExerciseToDay(db, dayA, input(name, 3, '8'));
    }
    await addExerciseToDay(db, dayB, input('Bench Press', 3, '8'));
    await addExerciseToDay(db, dayB, input('Bench Press', 4, '10'));
    await addExerciseToDay(db, dayB, input('Spoto Press', 5, '5'));

    const suggestions = await getExerciseSuggestions(db, programId, 'press', dayA);

    expect(suggestions.programExercises.map(({ name, sets, reps }) => `${name} ${sets} × ${reps}`)).toEqual([
      'Bench Press 4 × 10',
      'Spoto Press 5 × 5',
    ]);
  });

  it('matches % and _ in the query literally', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Bench Press 90%', 1, '3'));
    await addExerciseToDay(db, dayId, input('Dips', 4, '10'));

    const percent = await getExerciseSuggestions(db, programId, '%');
    const underscore = await getExerciseSuggestions(db, programId, '_');

    expect(percent.programExercises.map((exercise) => exercise.name)).toEqual(['Bench Press 90%']);
    expect(percent.libraryNames).toEqual(['Bench Press 90%']);
    expect(underscore).toEqual({ programExercises: [], libraryNames: [] });
  });

  it('suggests nothing until a name is typed', async () => {
    const db = await openMigratedDatabase();
    const { programId, dayIds: [dayId] } = await createProgramWithDays(db, 'Strength', ['Day A']);
    await addExerciseToDay(db, dayId, input('Squat', 3, '8'));
    const none = { programExercises: [], libraryNames: [] };

    expect(await getExerciseSuggestions(db, programId, '')).toEqual(none);
    expect(await getExerciseSuggestions(db, programId, '   ')).toEqual(none);
  });
});
