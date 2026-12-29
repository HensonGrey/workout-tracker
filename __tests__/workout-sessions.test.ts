import type { SQLiteDatabase } from 'expo-sqlite';

import { type SessionExercise, WorkoutSessionStatus } from '../src/db/entities';
import { listDayExercises, saveDayExercises } from '../src/db/exercises';
import { migrateDatabase } from '../src/db/migrate-database';
import { createProgram } from '../src/db/programs';
import { createTrainingDay, deleteTrainingDay, renameTrainingDay, reorderTrainingDays } from '../src/db/training-days';
import {
  finishWorkoutSession,
  getExerciseHistory,
  getPassedDays,
  getRecentBodyWeights,
  getSessionInProgress,
  getSuggestedNextDay,
  getWorkoutSession,
  saveSessionNote,
  saveSets,
  skipSessionExercise,
  skipTrainingDay,
  skipWorkoutSession,
  startWorkoutSession,
  undoSkipSessionExercise,
} from '../src/db/workout-sessions';
import { parseKg } from '../src/workout-values';
import { addExerciseToDay } from '../test-utils/day-exercises';
import { logSet } from '../test-utils/log-set';
import { openTestDatabase } from '../test-utils/open-test-database';

const dips = { name: 'Dips', sets: 4, reps: '10', notes: '@90%' };
const set = { weight: 20.5, reps: 10 };
const startedAt = '2026-11-28 10:00:00';

async function setup() {
  const db = openTestDatabase();
  await migrateDatabase(db);
  const programId = await createProgram(db, 'Strength');
  const dayId = await createTrainingDay(db, programId, 'Day A');
  const exerciseId = await addExerciseToDay(db, dayId, dips);
  return { db, programId, dayId, exerciseId };
}

function getExerciseStates(db: SQLiteDatabase, sessionId: number) {
  return db.getAllAsync<SessionExercise>(
    'SELECT * FROM session_exercise WHERE sessionId = ? ORDER BY exerciseId',
    [sessionId],
  );
}

describe('workout sessions', () => {
  it('lists the last three body weights of one day, newest first, with skipped days', async () => {
    const { db, programId, dayId } = await setup();
    const otherDayId = await createTrainingDay(db, programId, 'Day B');
    for (const bodyWeight of [81, 82, 83]) await finishWorkoutSession(db, await startWorkoutSession(db, dayId, bodyWeight));
    await skipTrainingDay(db, otherDayId, 90);
    await skipTrainingDay(db, dayId, 84);
    expect((await getRecentBodyWeights(db, dayId)).map(({ bodyWeight, status }) => [bodyWeight, status])).toEqual([
      [84, WorkoutSessionStatus.Skipped], [83, WorkoutSessionStatus.Completed], [82, WorkoutSessionStatus.Completed],
    ]);
  });

  it('records the days before the chosen one as skipped, wrapping around, and moves on from it', async () => {
    const { db, programId, dayId } = await setup();
    const second = await createTrainingDay(db, programId, 'Day B');
    const third = await createTrainingDay(db, programId, 'Day C');
    await addExerciseToDay(db, third, dips);
    const listSessions = () => db.getAllAsync('SELECT dayName, status, bodyWeight FROM workout_session ORDER BY id');

    expect((await getPassedDays(db, third)).map(({ id }) => id)).toEqual([dayId, second]);
    await finishWorkoutSession(db, await startWorkoutSession(db, third, 82));
    const expected = [
      { dayName: 'Day A', status: 'skipped', bodyWeight: null },
      { dayName: 'Day B', status: 'skipped', bodyWeight: null },
      { dayName: 'Day C', status: 'completed', bodyWeight: 82 },
    ];
    expect(await listSessions()).toEqual(expected);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: dayId });
    expect(await getPassedDays(db, dayId)).toEqual([]);

    // Day B has no exercises, so nothing is recorded, not even the skipped Day A.
    await expect(startWorkoutSession(db, second, 82)).rejects.toThrow('Add an exercise');
    expect(await listSessions()).toEqual(expected);
    await skipTrainingDay(db, second, 83);
    expect((await listSessions()).slice(3)).toEqual([
      { dayName: 'Day A', status: 'skipped', bodyWeight: null },
      { dayName: 'Day B', status: 'skipped', bodyWeight: 83 },
    ]);
    expect((await getPassedDays(db, second)).map(({ id }) => id)).toEqual([third, dayId]);
  });

  it('starts and resumes a workout with the recorded day name and body weight', async () => {
    const { db, programId, dayId } = await setup();
    expect(await getSessionInProgress(db)).toBeNull();

    const sessionId = await startWorkoutSession(db, dayId, 82.5);
    await renameTrainingDay(db, dayId, 'Renamed');

    expect(await getSessionInProgress(db)).toEqual({
      id: sessionId,
      programId,
      trainingDayId: dayId,
      dayName: 'Day A',
      status: WorkoutSessionStatus.InProgress,
      bodyWeight: 82.5,
      startedAt: expect.any(String),
      finishedAt: null,
    });
  });

  it('rejects a missing or empty day and an invalid body weight without inserting any session', async () => {
    const { db, programId, dayId } = await setup();
    const emptyDay = await createTrainingDay(db, programId, 'Empty');
    await expect(startWorkoutSession(db, 999, 82)).rejects.toThrow('Training day not found.');
    await expect(startWorkoutSession(db, emptyDay, 82)).rejects.toThrow('Add an exercise');
    for (const weight of [0, -1, NaN, Infinity, -Infinity, '82' as unknown as number]) {
      await expect(startWorkoutSession(db, dayId, weight)).rejects.toThrow('Body weight must be a number above 0 kg.');
    }
    expect(await db.getAllAsync('SELECT * FROM workout_session')).toEqual([]);
  });

  it('records a weighed skip without starting the day, advances the rotation and can skip an empty day', async () => {
    const { db, programId, dayId, exerciseId } = await setup();
    const emptyDay = await createTrainingDay(db, programId, 'Day B');

    await skipTrainingDay(db, dayId, parseKg('82,5'));
    expect(await db.getAllAsync('SELECT * FROM workout_session')).toEqual([expect.objectContaining({
      programId, trainingDayId: dayId, dayName: 'Day A', bodyWeight: 82.5, status: WorkoutSessionStatus.Skipped,
      startedAt: expect.any(String), finishedAt: expect.any(String),
    })]);
    expect(await getSessionInProgress(db)).toBeNull();
    expect(await getExerciseHistory(db, exerciseId)).toEqual([]);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: emptyDay });
    await skipTrainingDay(db, emptyDay, parseKg('82.5'));
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: dayId });
  });

  it('rejects an invalid weigh-in, missing day or competing workout without recording a skip', async () => {
    const { db, dayId } = await setup();
    for (const weight of ['', '0', '82kg', '8,2.5', '-1']) {
      await expect(skipTrainingDay(db, dayId, parseKg(weight))).rejects.toThrow('Body weight');
    }
    await expect(skipTrainingDay(db, 999, 82)).rejects.toThrow('Training day not found');
    const [id] = await Promise.all([
      startWorkoutSession(db, dayId, 81),
      expect(skipTrainingDay(db, dayId, 82)).rejects.toThrow('workout in progress'),
    ]);
    expect(await db.getAllAsync('SELECT id, bodyWeight FROM workout_session')).toEqual([{ id, bodyWeight: 81 }]);
  });

  it('rolls back the new session if recording the skip fails', async () => {
    const { db, programId, dayId } = await setup();
    await db.execAsync(`CREATE TRIGGER reject_skip BEFORE UPDATE OF status ON workout_session
      BEGIN SELECT RAISE(ABORT, 'Could not skip'); END;`);
    await expect(skipTrainingDay(db, dayId, 82)).rejects.toThrow('Could not skip');
    expect(await db.getAllAsync('SELECT * FROM workout_session')).toEqual([]);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: dayId });
  });

  it('admits only one concurrent start across programs and can start again after ending it', async () => {
    const { db, dayId } = await setup();
    const otherProgram = await createProgram(db, 'Travel');
    const otherDay = await createTrainingDay(db, otherProgram, 'Travel day');
    await addExerciseToDay(db, otherDay, dips);

    const [sessionId] = await Promise.all([
      startWorkoutSession(db, dayId, 82),
      expect(startWorkoutSession(db, otherDay, 83)).rejects.toThrow(
        'Finish or skip the workout in progress before starting another.',
      ),
    ]);
    expect(await getSessionInProgress(db)).toMatchObject({ id: sessionId, trainingDayId: dayId });
    expect(await db.getAllAsync('SELECT id FROM workout_session')).toEqual([{ id: sessionId }]);

    await skipWorkoutSession(db, sessionId);
    await startWorkoutSession(db, otherDay, 83);
    expect(await getSessionInProgress(db)).toMatchObject({ programId: otherProgram, bodyWeight: 83 });
  });

  it('loads the session with live day order, program notes, saved sets and session exercise state', async () => {
    const { db, dayId, exerciseId } = await setup();
    const squat = await addExerciseToDay(db, dayId, { ...dips, name: 'Squat', notes: 'Pause at the bottom' });
    const previous = await startWorkoutSession(db, dayId, 81);
    await logSet(db, previous, exerciseId, { weight: 10, reps: 3 });
    await finishWorkoutSession(db, previous);
    const sessionId = await startWorkoutSession(db, dayId, 82);
    await saveDayExercises(db, dayId, (await listDayExercises(db, dayId)).reverse());
    await logSet(db, sessionId, exerciseId, set);
    await logSet(db, sessionId, exerciseId, { weight: 22, reps: 8 });
    await saveSessionNote(db, sessionId, exerciseId, 'Felt good');
    await skipSessionExercise(db, sessionId, exerciseId);

    expect(await getWorkoutSession(db, sessionId)).toEqual({
      session: await getSessionInProgress(db),
      exercises: [
        expect.objectContaining({
          id: squat, position: 0, notes: 'Pause at the bottom', savedSets: [], skipped: 0, sessionNote: '',
        }),
        expect.objectContaining({
          id: exerciseId, position: 1, notes: '@90%', skipped: 1, sessionNote: 'Felt good',
          savedSets: [
            expect.objectContaining({ sessionId, setNumber: 1, weight: 20.5, reps: 10 }),
            expect.objectContaining({ sessionId, setNumber: 2, weight: 22, reps: 8 }),
          ],
        }),
      ],
    });
    expect(await getWorkoutSession(db, 999)).toBeNull();
  });

  it('replaces the sets of only that exercise in the current session, numbered in order', async () => {
    const { db, dayId, exerciseId } = await setup();
    const otherExercise = await addExerciseToDay(db, dayId, { ...dips, name: 'Squat' });
    const previous = await startWorkoutSession(db, dayId, 81);
    await saveSets(db, previous, exerciseId, [set]);
    await finishWorkoutSession(db, previous);
    const sessionId = await startWorkoutSession(db, dayId, 82);
    await saveSets(db, sessionId, otherExercise, [set]);
    // Typing "12" reps saves 1 first; the queued writes must end on the last one.
    await Promise.all([
      saveSets(db, sessionId, exerciseId, [{ weight: 0, reps: 1 }, set, set]),
      saveSets(db, sessionId, exerciseId, [{ weight: 0, reps: 12 }, { weight: 30.25, reps: 8 }]),
    ]);

    const details = await getWorkoutSession(db, sessionId);
    expect(details?.exercises.map(({ savedSets }) => savedSets.map(({ setNumber, weight, reps }) => [setNumber, weight, reps]))).toEqual([
      [[1, 0, 12], [2, 30.25, 8]],
      [[1, 20.5, 10]],
    ]);
    expect((await getExerciseHistory(db, exerciseId))[0].savedSets).toEqual([expect.objectContaining({ sessionId: previous, ...set })]);
    await saveSets(db, sessionId, exerciseId, []);
    expect((await getWorkoutSession(db, sessionId))?.exercises[0].savedSets).toEqual([]);
  });

  it('rejects invalid set values without changing saved work', async () => {
    const { db, dayId, exerciseId } = await setup();
    const sessionId = await startWorkoutSession(db, dayId, 82);
    const setId = await logSet(db, sessionId, exerciseId, set);
    const invalid = [
      { weight: -0.1, reps: 1 }, { weight: NaN, reps: 1 }, { weight: Infinity, reps: 1 },
      { weight: 0, reps: 0 }, { weight: 0, reps: -1 }, { weight: 0, reps: 1.5 },
      { weight: 0, reps: NaN }, { weight: 0, reps: Infinity }, { weight: 0, reps: Number.MAX_SAFE_INTEGER + 1 },
    ];
    for (const input of invalid) {
      const message = input.weight === 0 ? 'Reps must be a whole number' : 'Weight must be a number';
      await expect(saveSets(db, sessionId, exerciseId, [set, input])).rejects.toThrow(message);
    }
    expect(await db.getAllAsync('SELECT id, weight, reps FROM set_entry')).toEqual([{ id: setId, ...set }]);
  });

  it('allows writes for a same-program exercise on another day and rejects foreign or unknown exercises', async () => {
    const { db, programId, dayId } = await setup();
    const nextDay = await createTrainingDay(db, programId, 'Day B');
    const otherExercise = await addExerciseToDay(db, nextDay, { ...dips, name: 'Squat' });
    const foreignDay = await createTrainingDay(db, await createProgram(db, 'Travel'), 'Travel day');
    const foreignExercise = await addExerciseToDay(db, foreignDay, { ...dips, name: 'Lunge' });
    const sessionId = await startWorkoutSession(db, dayId, 82);

    const setId = await logSet(db, sessionId, otherExercise, set);
    await saveSessionNote(db, sessionId, otherExercise, 'Extra work');
    for (const id of [foreignExercise, 999]) {
      await expect(saveSets(db, sessionId, id, [set])).rejects.toThrow('Exercise not found');
      await expect(skipSessionExercise(db, sessionId, id)).rejects.toThrow('Exercise not found');
      await expect(undoSkipSessionExercise(db, sessionId, id)).rejects.toThrow('Exercise not found');
      await expect(saveSessionNote(db, sessionId, id, 'Unrelated')).rejects.toThrow('Exercise not found');
    }
    expect(await db.getAllAsync('SELECT id, exerciseId FROM set_entry')).toEqual([{ id: setId, exerciseId: otherExercise }]);
    expect(await getExerciseStates(db, sessionId)).toEqual([
      { sessionId, exerciseId: otherExercise, skipped: 0, notes: 'Extra work' },
    ]);
  });

  it('rejects all writes to ended or missing sessions', async () => {
    const { db, dayId, exerciseId } = await setup();
    const completed = await startWorkoutSession(db, dayId, 82);
    await saveSets(db, completed, exerciseId, [set]);
    await finishWorkoutSession(db, completed);
    const skipped = await startWorkoutSession(db, dayId, 82);
    await skipWorkoutSession(db, skipped);

    for (const sessionId of [completed, skipped, 999]) {
      await expect(saveSets(db, sessionId, exerciseId, [set])).rejects.toThrow('no longer in progress');
      await expect(skipSessionExercise(db, sessionId, exerciseId)).rejects.toThrow('no longer in progress');
      await expect(undoSkipSessionExercise(db, sessionId, exerciseId)).rejects.toThrow('no longer in progress');
      await expect(saveSessionNote(db, sessionId, exerciseId, 'Late note')).rejects.toThrow('no longer in progress');
      await expect(skipWorkoutSession(db, sessionId)).rejects.toThrow('no longer in progress');
      await expect(finishWorkoutSession(db, sessionId)).rejects.toThrow('no longer in progress');
    }
    expect(await getSessionInProgress(db)).toBeNull();
  });

  it('preserves sets and notes through skip and undo, storing state only while skipped or noted', async () => {
    const { db, dayId, exerciseId } = await setup();
    const sessionId = await startWorkoutSession(db, dayId, 82);
    const setId = await logSet(db, sessionId, exerciseId, set);
    await undoSkipSessionExercise(db, sessionId, exerciseId);
    await saveSessionNote(db, sessionId, exerciseId, '   ');
    expect(await getExerciseStates(db, sessionId)).toEqual([]);

    await Promise.all([
      saveSessionNote(db, sessionId, exerciseId, '  Shoulder sore\nTake it easy  '),
      skipSessionExercise(db, sessionId, exerciseId),
    ]);
    expect(await getExerciseStates(db, sessionId)).toEqual([
      { sessionId, exerciseId, notes: 'Shoulder sore\nTake it easy', skipped: 1 },
    ]);
    await undoSkipSessionExercise(db, sessionId, exerciseId);
    expect(await getExerciseStates(db, sessionId)).toEqual([
      { sessionId, exerciseId, notes: 'Shoulder sore\nTake it easy', skipped: 0 },
    ]);
    await saveSessionNote(db, sessionId, exerciseId, '');
    expect(await getExerciseStates(db, sessionId)).toEqual([]);
    await skipSessionExercise(db, sessionId, exerciseId);
    await saveSessionNote(db, sessionId, exerciseId, 'Shoulder sore');
    await saveSessionNote(db, sessionId, exerciseId, '');
    expect(await getExerciseStates(db, sessionId)).toEqual([{ sessionId, exerciseId, notes: '', skipped: 1 }]);
    await undoSkipSessionExercise(db, sessionId, exerciseId);
    expect(await getExerciseStates(db, sessionId)).toEqual([]);
    expect(await db.getAllAsync('SELECT id, weight, reps FROM set_entry')).toEqual([{ id: setId, ...set }]);
  });

  it('skips a day with a finish time and keeps partial work and any explicit skips', async () => {
    const { db, dayId, exerciseId } = await setup();
    const untouched = await addExerciseToDay(db, dayId, { ...dips, name: 'Squat' });
    const sessionId = await startWorkoutSession(db, dayId, 82);
    const setId = await logSet(db, sessionId, exerciseId, set);
    await skipSessionExercise(db, sessionId, exerciseId);
    await saveSessionNote(db, sessionId, exerciseId, 'Stopped early');

    await skipWorkoutSession(db, sessionId);

    expect((await getWorkoutSession(db, sessionId))?.session).toMatchObject({
      status: WorkoutSessionStatus.Skipped, finishedAt: expect.any(String),
    });
    expect(await getSessionInProgress(db)).toBeNull();
    expect(await getExerciseHistory(db, exerciseId)).toEqual([expect.objectContaining({
      sessionId, status: WorkoutSessionStatus.Skipped, skipped: 1, sessionNote: 'Stopped early',
      savedSets: [expect.objectContaining({ id: setId, ...set })],
    })]);
    expect(await getExerciseHistory(db, untouched)).toEqual([]);
  });

  it('finishes with a timestamp and skips the day’s unperformed exercises while keeping notes and saved sets', async () => {
    const { db, programId, dayId, exerciseId } = await setup();
    const skipped = await addExerciseToDay(db, dayId, { ...dips, name: 'Squat' });
    const noted = await addExerciseToDay(db, dayId, { ...dips, name: 'Pull-Up' });
    const untouched = await addExerciseToDay(db, dayId, { ...dips, name: 'Bench Press' });
    const otherDay = await createTrainingDay(db, programId, 'Day B');
    const otherExercise = await addExerciseToDay(db, otherDay, { ...dips, name: 'Deadlift' });
    const sessionId = await startWorkoutSession(db, dayId, 82);
    const performedSet = await logSet(db, sessionId, exerciseId, set);
    const skippedSet = await logSet(db, sessionId, skipped, set);
    await skipSessionExercise(db, sessionId, skipped);
    await saveSessionNote(db, sessionId, noted, 'Shoulder sore');

    await finishWorkoutSession(db, sessionId);

    expect((await getWorkoutSession(db, sessionId))?.session).toMatchObject({
      status: WorkoutSessionStatus.Completed, finishedAt: expect.any(String),
    });
    expect(await getSessionInProgress(db)).toBeNull();
    expect(await getExerciseStates(db, sessionId)).toEqual([
      { sessionId, exerciseId: skipped, skipped: 1, notes: '' },
      { sessionId, exerciseId: noted, skipped: 1, notes: 'Shoulder sore' },
      { sessionId, exerciseId: untouched, skipped: 1, notes: '' },
    ]);
    expect(await db.getAllAsync('SELECT id FROM set_entry ORDER BY id')).toEqual([
      { id: performedSet }, { id: skippedSet },
    ]);
    expect(await getExerciseHistory(db, otherExercise)).toEqual([]);
  });

  it('suggests the first day without history and follows completed and skipped workouts in current position order', async () => {
    const { db, programId, dayId } = await setup();
    const second = await createTrainingDay(db, programId, 'Day B');
    const third = await createTrainingDay(db, programId, 'Day C');
    await addExerciseToDay(db, second, dips);
    await addExerciseToDay(db, third, dips);
    const otherProgram = await createProgram(db, 'Travel');
    expect(await getSuggestedNextDay(db, otherProgram)).toBeNull();
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: dayId });
    const first = await startWorkoutSession(db, dayId, 82);
    await finishWorkoutSession(db, first);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: second });

    const secondSession = await startWorkoutSession(db, second, 82);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: second });
    await skipWorkoutSession(db, secondSession);
    await db.runAsync('UPDATE workout_session SET startedAt = ?', [startedAt]);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: third });

    await reorderTrainingDays(db, programId, [third, dayId, second]);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: third });
    const otherDay = await createTrainingDay(db, otherProgram, 'Travel day');
    await addExerciseToDay(db, otherDay, dips);
    await skipWorkoutSession(db, await startWorkoutSession(db, otherDay, 82));
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: third });
  });

  it('moves on from the latest workout whose day still exists, so deleting the day just trained keeps the rotation', async () => {
    const { db, programId, dayId } = await setup();
    const second = await createTrainingDay(db, programId, 'Day B');
    const third = await createTrainingDay(db, programId, 'Day C');
    const fourth = await createTrainingDay(db, programId, 'Day D');
    await addExerciseToDay(db, second, dips);
    await finishWorkoutSession(db, await startWorkoutSession(db, dayId, 82));
    const sessionId = await startWorkoutSession(db, second, 82);
    await skipWorkoutSession(db, sessionId);
    await db.runAsync('UPDATE workout_session SET startedAt = ?', [startedAt]);

    await deleteTrainingDay(db, second);

    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: third });
    expect(await getWorkoutSession(db, sessionId)).toMatchObject({
      session: { trainingDayId: null, dayName: 'Day B' }, exercises: [],
    });
    await deleteTrainingDay(db, dayId);
    expect(await getSuggestedNextDay(db, programId)).toMatchObject({ id: third });
    await deleteTrainingDay(db, third);
    await deleteTrainingDay(db, fourth);
    expect(await getSuggestedNextDay(db, programId)).toBeNull();
  });

  it('shares history across days for one exercise and orders it by start date and descending ID', async () => {
    const { db, programId, dayId, exerciseId } = await setup();
    const second = await createTrainingDay(db, programId, 'Day B');
    expect(await addExerciseToDay(db, second, { ...dips, notes: 'Different program note' })).toBe(exerciseId);
    const first = await startWorkoutSession(db, dayId, 81);
    await saveSets(db, first, exerciseId, [set, { weight: 19, reps: 7 }]);
    await finishWorkoutSession(db, first);
    const secondSession = await startWorkoutSession(db, second, 82.5);
    await saveSessionNote(db, secondSession, exerciseId, 'Short workout');
    await skipWorkoutSession(db, secondSession);
    const older = await startWorkoutSession(db, second, 80);
    await finishWorkoutSession(db, older);
    const active = await startWorkoutSession(db, dayId, 83);
    await logSet(db, active, exerciseId, set);
    await db.runAsync('UPDATE workout_session SET startedAt = ? WHERE id IN (?, ?)', [startedAt, first, secondSession]);
    await db.runAsync('UPDATE workout_session SET startedAt = ?, bodyWeight = NULL WHERE id = ?', [
      '2026-11-27 10:00:00', older,
    ]);
    await deleteTrainingDay(db, second);

    expect(await getExerciseHistory(db, exerciseId)).toEqual([
      {
        sessionId: secondSession, startedAt, dayName: 'Day B', bodyWeight: 82.5,
        status: WorkoutSessionStatus.Skipped, skipped: 0, sessionNote: 'Short workout', savedSets: [],
      },
      {
        sessionId: first, startedAt, dayName: 'Day A', bodyWeight: 81,
        status: WorkoutSessionStatus.Completed, skipped: 0, sessionNote: '',
        savedSets: [
          expect.objectContaining({ setNumber: 1, ...set }),
          expect.objectContaining({ setNumber: 2, weight: 19, reps: 7 }),
        ],
      },
      {
        sessionId: older, startedAt: '2026-11-27 10:00:00', dayName: 'Day B', bodyWeight: null,
        status: WorkoutSessionStatus.Completed, skipped: 1, sessionNote: '', savedSets: [],
      },
    ]);
  });

  it('shares history across sets, reps and programs, and keeps it separate for another name', async () => {
    const { db, dayId, exerciseId } = await setup();
    const ringDips = await addExerciseToDay(db, dayId, { ...dips, name: 'Ring Dips' });
    const otherDay = await createTrainingDay(db, await createProgram(db, 'Travel'), 'Travel day');
    expect(await addExerciseToDay(db, otherDay, { ...dips, sets: 3, reps: '12' })).toBe(exerciseId);
    for (const day of [dayId, otherDay]) {
      const sessionId = await startWorkoutSession(db, day, 82);
      await logSet(db, sessionId, exerciseId, set);
      await skipWorkoutSession(db, sessionId);
    }
    expect((await getExerciseHistory(db, exerciseId)).map((entry) => entry.dayName)).toEqual(['Travel day', 'Day A']);
    for (const id of [ringDips, 999]) expect(await getExerciseHistory(db, id)).toEqual([]);
  });
});
