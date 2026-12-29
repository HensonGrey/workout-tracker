import type { SQLiteDatabase } from 'expo-sqlite';

import { migrateDatabase } from '../src/db/migrate-database';
import { createProgram } from '../src/db/programs';
import { createTrainingDay } from '../src/db/training-days';
import { saveSets, startWorkoutSession } from '../src/db/workout-sessions';
import { writeSession } from '../src/db/write-session';
import { addExerciseToDay } from '../test-utils/day-exercises';
import { openTestDatabase } from '../test-utils/open-test-database';

describe('write session queue', () => {
  it('runs writes on one connection in call order and hands each failure to its own caller', async () => {
    const db = {} as SQLiteDatabase;
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const first = writeSession(db, async () => { await gate; order.push('first'); return 1; });
    const second = writeSession(db, async () => { order.push('second'); throw new Error('second failed'); });
    const third = writeSession(db, async () => { order.push('third'); return 3; });
    await writeSession({} as SQLiteDatabase, async () => { order.push('other connection'); });
    expect(order).toEqual(['other connection']);

    release();
    await expect(first).resolves.toBe(1);
    await expect(second).rejects.toThrow('second failed');
    await expect(third).resolves.toBe(3);
    expect(order).toEqual(['other connection', 'first', 'second', 'third']);
  });

  it('keeps a set saved while a failing save rolls back its transaction', async () => {
    const db = openTestDatabase();
    await migrateDatabase(db);
    const dayId = await createTrainingDay(db, await createProgram(db, 'Strength'), 'Day A');
    const exerciseId = await addExerciseToDay(db, dayId, { name: 'Dips', sets: 4, reps: '10', notes: '' });
    const sessionId = await startWorkoutSession(db, dayId, 82.5);

    const [failed, saved] = await Promise.allSettled([
      saveSets(db, sessionId, 999, [{ weight: 0, reps: 8 }]), saveSets(db, sessionId, exerciseId, [{ weight: 0, reps: 8 }]),
    ]);

    expect(failed).toMatchObject({ status: 'rejected', reason: new Error('Exercise not found in this workout’s program.') });
    expect(saved.status).toBe('fulfilled');
    expect(await db.getAllAsync('SELECT setNumber, weight, reps FROM set_entry')).toEqual([{ setNumber: 1, weight: 0, reps: 8 }]);
  });
});
