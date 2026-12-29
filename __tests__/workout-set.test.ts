import { completedSets, firstMissing, initialRows, isUnfinished, type SetRow, suggestedKg, withReps } from '../src/set-rows';
import { migrateDatabase } from '../src/db/migrate-database';
import { createProgram } from '../src/db/programs';
import { createTrainingDay } from '../src/db/training-days';
import {
  finishWorkoutSession,
  getExerciseHistory,
  getWorkoutSession,
  saveSets,
  skipSessionExercise,
  skipWorkoutSession,
  startWorkoutSession,
} from '../src/db/workout-sessions';
import { addExerciseToDay } from '../test-utils/day-exercises';
import { openTestDatabase } from '../test-utils/open-test-database';

const dips = { name: 'Dips', sets: 4, reps: '10', notes: '' };

async function setup() {
  const db = openTestDatabase();
  await migrateDatabase(db);
  const programId = await createProgram(db, 'Strength');
  const dayA = await createTrainingDay(db, programId, 'Day A');
  const dayB = await createTrainingDay(db, programId, 'Day B');
  const exerciseId = await addExerciseToDay(db, dayA, dips);
  await addExerciseToDay(db, dayB, dips);
  return { db, dayA, dayB, exerciseId };
}

async function logSession(
  db: Awaited<ReturnType<typeof setup>>['db'],
  dayId: number,
  exerciseId: number,
  sets: [number, number][],
  startedAt: string,
) {
  const sessionId = await startWorkoutSession(db, dayId, 80);
  await saveSets(db, sessionId, exerciseId, sets.map(([weight, reps]) => ({ weight, reps })));
  await db.runAsync('UPDATE workout_session SET startedAt = ? WHERE id = ?', [startedAt, sessionId]);
  return sessionId;
}

async function rowsFor(db: Awaited<ReturnType<typeof setup>>['db'], sessionId: number, exerciseId: number) {
  const details = await getWorkoutSession(db, sessionId);
  const exercise = details!.exercises.find((item) => item.id === exerciseId)!;
  return initialRows(exercise, await getExerciseHistory(db, exerciseId));
}

function summarize(rows: SetRow[]) {
  return rows.map((row) => [row.weight, row.reps, row.last?.weight, row.last?.reps]);
}

describe('workout set rows', () => {
  it('opens a first session with the suggested number of blank rows', async () => {
    const { db, dayA, exerciseId } = await setup();
    const sessionId = await startWorkoutSession(db, dayA, 82.5);
    expect(summarize(await rowsFor(db, sessionId, exerciseId))).toEqual(Array(4).fill(['', '', undefined, undefined]));
  });

  it('hints at matching positions from the latest session where the exercise was not skipped, even on a skipped day', async () => {
    const { db, dayA, dayB, exerciseId } = await setup();
    await finishWorkoutSession(db, await logSession(db, dayA, exerciseId, [[5, 10], [5, 10]], '2026-11-20 10:00:00'));
    await finishWorkoutSession(db, await logSession(
      db, dayB, exerciseId, [[10, 10], [10, 9], [10, 8], [10, 7], [2.5, 6]], '2026-11-21 10:00:00',
    ));
    const skippedExercise = await logSession(db, dayA, exerciseId, [[12.5, 10]], '2026-11-22 10:00:00');
    await skipSessionExercise(db, skippedExercise, exerciseId);
    await finishWorkoutSession(db, skippedExercise);
    await skipWorkoutSession(db, await logSession(db, dayB, exerciseId, [[15, 5], [15, 4]], '2026-11-23 10:00:00'));

    const sessionId = await startWorkoutSession(db, dayA, 83);
    await saveSets(db, sessionId, exerciseId, [{ weight: 0, reps: 3 }]);
    const rows = await rowsFor(db, sessionId, exerciseId);

    expect(summarize(rows)).toEqual([
      ['0', '3', 15, 5], ['', '', 15, 4], ['', '', undefined, undefined], ['', '', undefined, undefined],
    ]);
    // Last time's values are only hints, so nothing counts until it is typed.
    expect(completedSets(rows)).toEqual([{ weight: 0, reps: 3 }]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });

  it('keeps every saved set on resume when more were saved than suggested', async () => {
    const { db, dayA, exerciseId } = await setup();
    const sessionId = await startWorkoutSession(db, dayA, 82.5);
    await saveSets(db, sessionId, exerciseId, [10, 9, 8, 7, 6].map((reps) => ({ weight: 10, reps })));
    expect(summarize(await rowsFor(db, sessionId, exerciseId))).toEqual(
      [10, 9, 8, 7, 6].map((reps) => ['10', String(reps), undefined, undefined]),
    );
  });

  const blank = (key: number, last?: SetRow['last']): SetRow => ({ key, weight: '', reps: '', last });

  it('fills a blank weight with the hint as soon as reps are typed, but never overwrites or refills it', () => {
    const rows = [blank(0, { weight: 80, reps: 8 }), blank(1), blank(2)];
    expect(rows.map((_, i) => suggestedKg(rows, i))).toEqual(['80', '80', '80']);
    rows[0].weight = '85';
    expect(rows.map((_, i) => suggestedKg(rows, i))).toEqual(['80', '85', '85']);
    expect(withReps(rows, 1, '8')).toMatchObject({ weight: '85', reps: '8' });
    expect(withReps([{ ...rows[0], reps: '1' }], 0, '12')).toMatchObject({ weight: '85', reps: '12' });
    expect(withReps([{ ...blank(0, { weight: 80, reps: 8 }), reps: '1' }], 0, '12')).toMatchObject({ weight: '', reps: '12' });
    expect(withReps([blank(0)], 0, '8')).toMatchObject({ weight: '', reps: '8' });
  });

  it('counts only complete rows and flags half-filled or invalid ones', () => {
    const rows = [['82,5', '8'], ['0', '12'], ['80', ''], ['', '8'], ['80', '0'], ['80', '7.5'], ['x', '8'], ['', '']]
      .map(([weight, reps], key): SetRow => ({ key, weight, reps }));
    expect(completedSets(rows)).toEqual([{ weight: 82.5, reps: 8 }, { weight: 0, reps: 12 }]);
    expect(rows.map(isUnfinished)).toEqual([false, false, true, true, true, true, true, false]);
  });

  it('finds the first exercise with a set neither entered nor skipped', () => {
    const done: SetRow = { key: 0, weight: '80', reps: '8' };
    const half: SetRow = { key: 1, weight: '80', reps: '' };
    expect(firstMissing([{ skipped: 0 }, { skipped: 1 }, { skipped: 0 }], [[done], [half], [done, half]])).toBe(2);
    expect(firstMissing([{ skipped: 0 }, { skipped: 0 }], [[blank(0)], [done]])).toBe(0);
    expect(firstMissing([{ skipped: 0 }, { skipped: 1 }, { skipped: 0 }], [[done], [half], []])).toBe(-1);
  });
});
