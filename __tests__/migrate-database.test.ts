import type { SQLiteDatabase } from 'expo-sqlite';

import type { WorkoutSession } from '../src/db/entities';
import { DATABASE_VERSION, migrateDatabase } from '../src/db/migrate-database';
import { addExerciseToDay } from '../test-utils/day-exercises';
import { openTestDatabase } from '../test-utils/open-test-database';

async function openMigratedDatabase(version?: number) {
  const db = openTestDatabase();
  await migrateDatabase(db, version);
  return db;
}

async function countRows(db: SQLiteDatabase, table: string) {
  const row = await db.getFirstAsync<{ total: number }>(`SELECT COUNT(*) AS total FROM ${table}`);
  return row?.total ?? 0;
}

// One program with a day, an exercise on it, and a session with a set and a note.
async function seedProgramWithHistory(db: SQLiteDatabase, beforeV4 = false) {
  await db.execAsync(`
    INSERT INTO program (id, name, position) VALUES (1, 'Strength', 0);
    INSERT INTO training_day (id, programId, name, position) VALUES (1, 1, 'Day A', 0);
    ${beforeV4
    ? `INSERT INTO exercise (id, programId, name, sets, reps) VALUES (1, 1, 'Dips', 4, '10');
      INSERT INTO training_day_exercise (trainingDayId, exerciseId, position, notes) VALUES (1, 1, 0, '@90%');`
    : `INSERT INTO exercise (id, name, nameKey) VALUES (1, 'Dips', 'dips');
      INSERT INTO training_day_exercise (trainingDayId, exerciseId, position, sets, reps, notes) VALUES (1, 1, 0, 4, '10', '@90%');`}
    INSERT INTO workout_session (id, programId, trainingDayId, dayName, status) VALUES (1, 1, 1, 'Day A', 'completed');
    INSERT INTO set_entry (sessionId, exerciseId, setNumber, weight, reps) VALUES (1, 1, 1, 20, 10);
    INSERT INTO session_exercise (sessionId, exerciseId, notes) VALUES (1, 1, 'felt good');
  `);
}

describe('migrateDatabase', () => {
  it('creates every table and sets the schema version on a fresh database', async () => {
    const db = await openMigratedDatabase();

    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');

    expect(tables.map((table) => table.name)).toEqual([
      'exercise',
      'exercise_library',
      'program',
      'session_exercise',
      'set_entry',
      'training_day',
      'training_day_exercise',
      'workout_session',
    ]);
    expect(version?.user_version).toBe(DATABASE_VERSION);
  });

  it('seeds the exercise library with common exercises', async () => {
    const db = await openMigratedDatabase();

    const names = (await db.getAllAsync<{ name: string }>('SELECT name FROM exercise_library')).map(
      (row) => row.name,
    );

    expect(names.length).toBeGreaterThanOrEqual(50);
    expect(names.length).toBeLessThanOrEqual(100);
    expect(names).toEqual(expect.arrayContaining(['Pull-Up', 'Lat Pulldown', 'Bench Press', 'Squat', "Romanian Deadlift (RDL)"]));
    expect(names.every((name) => name === name.trim())).toBe(true);
  });

  it('upgrades a version 1 database to the latest version and keeps its data', async () => {
    const db = await openMigratedDatabase(1);
    await seedProgramWithHistory(db, true);

    await migrateDatabase(db);

    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(version?.user_version).toBe(DATABASE_VERSION);
    expect(await countRows(db, 'exercise_library')).toBeGreaterThanOrEqual(50);
    expect(await countRows(db, 'set_entry')).toBe(1);
  });

  it('upgrades a version 2 database to version 3 and keeps its data', async () => {
    const db = await openMigratedDatabase(2);
    await seedProgramWithHistory(db, true);
    await db.execAsync(`
      INSERT INTO exercise (programId, name, sets, reps) VALUES
        (1, 'pULL-uP', 4, '10'), (1, 'CHIN-UP', 4, '10'), (1, 'push-up', 4, '10'),
        (1, 'muscle-up', 4, '10'), (1, 'inverted ROW', 4, '10'), (1, 'Squat', 4, '10'), (1, 'Ring Dips', 4, '10');
      INSERT INTO exercise_library (name) VALUES ('Custom lift');
    `);
    const sessions = await db.getAllAsync<Omit<WorkoutSession, 'bodyWeight'>>('SELECT * FROM workout_session');
    const sets = await db.getAllAsync('SELECT * FROM set_entry');
    const notes = await db.getAllAsync('SELECT * FROM session_exercise');
    const library = await db.getAllAsync('SELECT * FROM exercise_library ORDER BY id');

    await migrateDatabase(db, 3);

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 3 });
    expect(await db.getAllAsync('SELECT * FROM workout_session')).toEqual(
      sessions.map((session) => ({ ...session, bodyWeight: null })),
    );
    expect(await db.getAllAsync('SELECT * FROM set_entry')).toEqual(sets);
    expect(await db.getAllAsync('SELECT * FROM session_exercise')).toEqual(notes);
    expect(await db.getAllAsync('SELECT * FROM exercise_library ORDER BY id')).toEqual(library);
    expect(await db.getAllAsync('SELECT name, includesBodyWeight FROM exercise ORDER BY id')).toEqual([
      { name: 'Dips', includesBodyWeight: 1 },
      { name: 'pULL-uP', includesBodyWeight: 1 },
      { name: 'CHIN-UP', includesBodyWeight: 1 },
      { name: 'push-up', includesBodyWeight: 1 },
      { name: 'muscle-up', includesBodyWeight: 1 },
      { name: 'inverted ROW', includesBodyWeight: 1 },
      { name: 'Squat', includesBodyWeight: 0 },
      { name: 'Ring Dips', includesBodyWeight: 0 },
    ]);
    await expect(db.runAsync('UPDATE exercise SET includesBodyWeight = 2')).rejects.toThrow();
    await expect(db.runAsync('UPDATE exercise SET includesBodyWeight = NULL')).rejects.toThrow();
    await expect(db.runAsync('UPDATE workout_session SET bodyWeight = ?', [0])).rejects.toThrow();
    await expect(db.runAsync('UPDATE workout_session SET bodyWeight = ?', [-1])).rejects.toThrow();
    await db.runAsync('UPDATE workout_session SET bodyWeight = ?', [82.5]);
    expect(await db.getFirstAsync('SELECT bodyWeight FROM workout_session')).toEqual({ bodyWeight: 82.5 });
  });

  it('merges same-named exercises in version 4 without losing sets, notes, skips or a second placement', async () => {
    const db = await openMigratedDatabase(3);
    await seedProgramWithHistory(db, true);
    await db.execAsync(`
      INSERT INTO program (id, name, position) VALUES (2, 'Travel', 1);
      INSERT INTO training_day (id, programId, name, position) VALUES (2, 2, 'Hotel gym', 0);
      INSERT INTO exercise (id, programId, name, sets, reps, includesBodyWeight) VALUES
        (2, 1, 'dips', 3, '12', 1), (3, 2, 'DIPS', 5, '5', 0), (4, 1, 'Клек', 5, '5', 0), (5, 1, 'клек', 3, '8', 0);
      INSERT INTO training_day_exercise (trainingDayId, exerciseId, position, notes) VALUES
        (1, 2, 1, 'back-off'), (2, 3, 0, 'easy'), (1, 5, 2, '');
      INSERT INTO workout_session (id, programId, trainingDayId, dayName, status) VALUES
        (2, 1, 1, 'Day A', 'completed'), (3, 1, 1, 'Day A', 'completed');
      INSERT INTO set_entry (id, sessionId, exerciseId, setNumber, weight, reps) VALUES
        (10, 1, 2, 1, 5, 12), (11, 1, 2, 2, 5, 11), (12, 2, 2, 1, 7.5, 12);
      INSERT INTO session_exercise (sessionId, exerciseId, skipped, notes) VALUES
        (1, 2, 0, 'elbow'), (2, 1, 1, ''), (3, 1, 1, ''), (3, 2, 1, ''), (3, 4, 1, 'knee');
    `);

    await migrateDatabase(db);

    expect(await db.getAllAsync('SELECT * FROM exercise ORDER BY id')).toEqual([
      { id: 1, name: 'Dips', nameKey: 'dips' }, { id: 4, name: 'Клек', nameKey: 'клек' },
    ]);
    expect(await db.getAllAsync('SELECT * FROM training_day_exercise ORDER BY trainingDayId, position')).toEqual([
      { trainingDayId: 1, exerciseId: 1, position: 0, sets: 4, reps: '10', notes: '@90% + 3 × 12 back-off' },
      { trainingDayId: 1, exerciseId: 4, position: 2, sets: 3, reps: '8', notes: '' },
      { trainingDayId: 2, exerciseId: 1, position: 0, sets: 5, reps: '5', notes: 'easy' },
    ]);
    expect(await db.getAllAsync('SELECT sessionId, exerciseId, setNumber, weight, reps FROM set_entry ORDER BY id')).toEqual([
      { sessionId: 1, exerciseId: 1, setNumber: 1, weight: 20, reps: 10 },
      { sessionId: 1, exerciseId: 1, setNumber: 2, weight: 5, reps: 12 },
      { sessionId: 1, exerciseId: 1, setNumber: 3, weight: 5, reps: 11 },
      { sessionId: 2, exerciseId: 1, setNumber: 1, weight: 7.5, reps: 12 },
    ]);
    // Session 2 skipped one variant but did the other, so the merged exercise wasn't skipped.
    expect(await db.getAllAsync('SELECT * FROM session_exercise ORDER BY sessionId, exerciseId')).toEqual([
      { sessionId: 1, exerciseId: 1, skipped: 0, notes: 'felt good · elbow' },
      { sessionId: 3, exerciseId: 1, skipped: 1, notes: '' },
      { sessionId: 3, exerciseId: 4, skipped: 1, notes: 'knee' },
    ]);
    // The migration's frozen name rule must match the app's, and foreign keys must be back on.
    await expect(addExerciseToDay(db, 1, { name: ' DIPS', sets: 1, reps: '1', notes: '' })).rejects.toThrow('already on this day');
    expect(await db.getFirstAsync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
  });

  it('leaves a version 3 database as it was when the update fails', async () => {
    const db = await openMigratedDatabase(3);
    await seedProgramWithHistory(db, true);
    await db.execAsync('PRAGMA foreign_keys = OFF; INSERT INTO set_entry (sessionId, exerciseId, setNumber, weight, reps) VALUES (99, 1, 1, 1, 1);');

    await expect(migrateDatabase(db)).rejects.toThrow('broken references');

    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 3 });
    expect(await db.getAllAsync('SELECT name, sets, reps FROM exercise')).toEqual([{ name: 'Dips', sets: 4, reps: '10' }]);
    expect(await countRows(db, 'set_entry')).toBe(2);
    expect(await db.getFirstAsync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
  });

  it('rejects a library name that differs only in case', async () => {
    const db = await openMigratedDatabase();

    await expect(db.runAsync('INSERT INTO exercise_library (name) VALUES (?)', ['bench press'])).rejects.toThrow();
  });

  it('leaves an up-to-date database and its data untouched when run again', async () => {
    const db = await openMigratedDatabase();
    await seedProgramWithHistory(db);

    await migrateDatabase(db);

    expect(await countRows(db, 'set_entry')).toBe(1);
  });

  it('deletes everything under a program when the program is deleted', async () => {
    const db = await openMigratedDatabase();
    await seedProgramWithHistory(db);

    await db.runAsync('DELETE FROM program WHERE id = ?', [1]);

    for (const table of ['training_day', 'training_day_exercise', 'workout_session', 'set_entry', 'session_exercise']) {
      expect(await countRows(db, table)).toBe(0);
    }
  });

  it('keeps sessions, sets and notes when their training day is deleted', async () => {
    const db = await openMigratedDatabase();
    await seedProgramWithHistory(db);

    await db.runAsync('DELETE FROM training_day WHERE id = ?', [1]);

    const session = await db.getFirstAsync<{ trainingDayId: number | null; dayName: string }>(
      'SELECT trainingDayId, dayName FROM workout_session WHERE id = 1',
    );
    expect(session).toEqual({ trainingDayId: null, dayName: 'Day A' });
    expect(await countRows(db, 'set_entry')).toBe(1);
    expect(await countRows(db, 'session_exercise')).toBe(1);
    expect(await countRows(db, 'exercise')).toBe(1);
  });

  it('allows only one active program', async () => {
    const db = await openMigratedDatabase();
    await db.runAsync('INSERT INTO program (name, position, isActive) VALUES (?, ?, 1)', ['A', 0]);

    await expect(
      db.runAsync('INSERT INTO program (name, position, isActive) VALUES (?, ?, 1)', ['B', 1]),
    ).rejects.toThrow();
  });

  it('allows only one session in progress', async () => {
    const db = await openMigratedDatabase();
    await seedProgramWithHistory(db);
    const insertSession =
      "INSERT INTO workout_session (programId, trainingDayId, dayName, status) VALUES (1, 1, 'Day A', 'in_progress')";
    await db.runAsync(insertSession);

    await expect(db.runAsync(insertSession)).rejects.toThrow();
  });

  it('allows only one exercise per normalized name', async () => {
    const db = await openMigratedDatabase();
    await seedProgramWithHistory(db);

    await expect(db.runAsync('INSERT INTO exercise (name, nameKey) VALUES (?, ?)', ['DIPS', 'dips'])).rejects.toThrow();
  });

  it('rejects blank names', async () => {
    const db = await openMigratedDatabase();

    await expect(db.runAsync('INSERT INTO program (name, position) VALUES (?, ?)', ['   ', 0])).rejects.toThrow();
  });
});
