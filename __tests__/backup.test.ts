import { type Backup, countBackup, parseBackup, readBackup, restoreBackup } from '../src/db/backup';
import { migrateDatabase } from '../src/db/migrate-database';
import { createProgram } from '../src/db/programs';
import { createTrainingDay, deleteTrainingDay } from '../src/db/training-days';
import { finishWorkoutSession, saveSessionNote, skipTrainingDay, startWorkoutSession } from '../src/db/workout-sessions';
import { addExerciseToDay } from '../test-utils/day-exercises';
import { logSet } from '../test-utils/log-set';
import { openTestDatabase } from '../test-utils/open-test-database';

async function openDatabase() {
  const db = openTestDatabase();
  await migrateDatabase(db);
  return db;
}

/** Fills every table, with a deleted day, a decimal weight and text that needs escaping. */
async function openFilledDatabase() {
  const db = await openDatabase();
  const programId = await createProgram(db, 'Strength "5×5" \' Сила');
  const dayId = await createTrainingDay(db, programId, 'Day A');
  const deletedId = await createTrainingDay(db, programId, 'Day B');
  const exerciseId = await addExerciseToDay(db, dayId, { name: 'Клек', sets: 3, reps: '8-12', notes: '@90%' });
  const first = await startWorkoutSession(db, dayId, 82.5);
  await logSet(db, first, exerciseId, { weight: 52.5, reps: 8 });
  await saveSessionNote(db, first, exerciseId, 'Tight\nleft side');
  await finishWorkoutSession(db, first);
  await skipTrainingDay(db, deletedId, 83);
  await deleteTrainingDay(db, deletedId);
  await startWorkoutSession(db, dayId, 82);
  return db;
}

const throughFile = (backup: Backup) => parseBackup(JSON.stringify(backup));

describe('backup', () => {
  it('covers every table, so a new one can’t be forgotten', async () => {
    const db = await openDatabase();
    const tables = await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
    expect(Object.keys((await readBackup(db)).tables).sort()).toEqual(tables.map(({ name }) => name).sort());
  });

  it('restores everything exactly, replacing what was there', async () => {
    const backup = await readBackup(await openFilledDatabase());
    for (const rows of Object.values(backup.tables)) expect(rows).not.toEqual([]);
    expect(countBackup(backup)).toEqual({ programs: 1, workouts: 2 });

    const other = await openDatabase();
    await createProgram(other, 'Old');
    await restoreBackup(other, throughFile(backup));
    expect(await readBackup(other)).toEqual(backup);
    expect(await createProgram(other, 'New')).toBeGreaterThan(1);
  });

  it('restores an empty app', async () => {
    const db = await openFilledDatabase();
    const empty = await readBackup(await openDatabase());
    await restoreBackup(db, throughFile(empty));
    expect(await readBackup(db)).toEqual(empty);
  });

  it.each(['', '{', 'null', '[]', '"text"', '{}', '{"schemaVersion":4}', '{"schemaVersion":4,"tables":{"program":[]}}'])(
    'rejects %j as not a backup', (text) => {
      expect(() => parseBackup(text)).toThrow('not a workout backup');
    },
  );

  it('rejects a backup of another version', async () => {
    const backup = await readBackup(await openDatabase());
    expect(() => throughFile({ ...backup, schemaVersion: backup.schemaVersion + 1 })).toThrow('a newer version');
    expect(() => throughFile({ ...backup, schemaVersion: backup.schemaVersion - 1 })).toThrow('an older version');
  });

  it.each<[string, (tables: Backup['tables']) => void]>([
    ['text as a weight', ({ set_entry: [row] }) => { row.weight = 'heavy'; }],
    ['half a rep', ({ set_entry: [row] }) => { row.reps = 1.5; }],
    ['a missing column', ({ program: [row] }) => { delete row.name; }],
    ['a row that is null', ({ program }) => { program.push(null as never); }],
    ['a negative weight', ({ set_entry: [row] }) => { row.weight = -1; }],
    ['a set of an unknown workout', ({ set_entry: [row] }) => { row.sessionId = 999; }],
    ['two active programs', ({ program }) => { program.push({ ...program[0], id: 2 }); }],
  ])('changes nothing when the backup holds %s', async (_, damage) => {
    const db = await openFilledDatabase();
    const before = await readBackup(db);
    const damaged = throughFile(before);
    damage(damaged.tables);
    await expect(restoreBackup(db, damaged)).rejects.toThrow('Some of the data in this backup');
    expect(await readBackup(db)).toEqual(before);
  });
});
