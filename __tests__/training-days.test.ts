import { migrateDatabase } from '../src/db/migrate-database';
import { createProgram, deleteProgram } from '../src/db/programs';
import {
  createTrainingDay,
  deleteTrainingDay,
  getTrainingDay,
  listTrainingDays,
  moveTrainingDay,
  renameTrainingDay,
} from '../src/db/training-days';
import { openTestDatabase } from '../test-utils/open-test-database';

async function openMigratedDatabase() {
  const db = openTestDatabase();
  await migrateDatabase(db);
  return db;
}

describe('training days', () => {
  it('lists only the days of the given program', async () => {
    const db = await openMigratedDatabase();
    const strengthId = await createProgram(db, 'Strength');
    const travelId = await createProgram(db, 'Travel');
    await createTrainingDay(db, strengthId, 'Push');
    await createTrainingDay(db, travelId, 'Hotel gym');
    await createTrainingDay(db, strengthId, 'Pull');

    const strengthDays = await listTrainingDays(db, strengthId);
    const travelDays = await listTrainingDays(db, travelId);

    expect(strengthDays.map((day) => [day.name, day.programId, day.position])).toEqual([
      ['Push', strengthId, 0],
      ['Pull', strengthId, 1],
    ]);
    expect(travelDays.map((day) => [day.name, day.programId, day.position])).toEqual([
      ['Hotel gym', travelId, 0],
    ]);
  });

  it('gets a day by id, or null when there is none', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const id = await createTrainingDay(db, programId, 'Day A');

    expect(await getTrainingDay(db, id)).toEqual({ id, programId, name: 'Day A', position: 0 });
    expect(await getTrainingDay(db, id + 1)).toBeNull();
  });

  it('appends new days in order with trimmed names', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    expect(await listTrainingDays(db, programId)).toEqual([]);

    await createTrainingDay(db, programId, '  Day A ');
    await createTrainingDay(db, programId, 'Day B');
    await createTrainingDay(db, programId, 'Day C');

    const days = await listTrainingDays(db, programId);
    expect(days.map((day) => day.name)).toEqual(['Day A', 'Day B', 'Day C']);
    expect(days.map((day) => day.position)).toEqual([0, 1, 2]);
  });

  it('appends after the last day even when an earlier day was deleted', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    await createTrainingDay(db, programId, 'Day A');
    const dayBId = await createTrainingDay(db, programId, 'Day B');
    await createTrainingDay(db, programId, 'Day C');
    await deleteTrainingDay(db, dayBId);

    await createTrainingDay(db, programId, 'Day D');

    const days = await listTrainingDays(db, programId);
    expect(days.map((day) => [day.name, day.position])).toEqual([
      ['Day A', 0],
      ['Day C', 2],
      ['Day D', 3],
    ]);
  });

  it('rejects blank names', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const id = await createTrainingDay(db, programId, 'Day A');

    await expect(createTrainingDay(db, programId, '   ')).rejects.toThrow('Name is required.');
    await expect(renameTrainingDay(db, id, '')).rejects.toThrow('Name is required.');

    expect((await listTrainingDays(db, programId)).map((day) => day.name)).toEqual(['Day A']);
  });

  it('renames only the given day, with a trimmed name', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const id = await createTrainingDay(db, programId, 'Day A');
    await createTrainingDay(db, programId, 'Day B');

    await renameTrainingDay(db, id, '  Push day ');

    const days = await listTrainingDays(db, programId);
    expect(days.map((day) => [day.name, day.position])).toEqual([
      ['Push day', 0],
      ['Day B', 1],
    ]);
  });

  it('moves a day up', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    await createTrainingDay(db, programId, 'Day A');
    await createTrainingDay(db, programId, 'Day B');
    const dayCId = await createTrainingDay(db, programId, 'Day C');

    await moveTrainingDay(db, dayCId, 'up');

    const days = await listTrainingDays(db, programId);
    expect(days.map((day) => [day.name, day.position])).toEqual([
      ['Day A', 0],
      ['Day C', 1],
      ['Day B', 2],
    ]);
  });

  it('moves a day down', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const dayAId = await createTrainingDay(db, programId, 'Day A');
    await createTrainingDay(db, programId, 'Day B');
    await createTrainingDay(db, programId, 'Day C');

    await moveTrainingDay(db, dayAId, 'down');

    const days = await listTrainingDays(db, programId);
    expect(days.map((day) => [day.name, day.position])).toEqual([
      ['Day B', 0],
      ['Day A', 1],
      ['Day C', 2],
    ]);
  });

  it('does nothing when moving the first day up or the last day down', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const firstId = await createTrainingDay(db, programId, 'Day A');
    await createTrainingDay(db, programId, 'Day B');
    const lastId = await createTrainingDay(db, programId, 'Day C');
    const before = await listTrainingDays(db, programId);

    await moveTrainingDay(db, firstId, 'up');
    await moveTrainingDay(db, lastId, 'down');

    expect(await listTrainingDays(db, programId)).toEqual(before);
  });

  it('moves a day past the gap left by a deleted day', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    await createTrainingDay(db, programId, 'Day A');
    const dayBId = await createTrainingDay(db, programId, 'Day B');
    const dayCId = await createTrainingDay(db, programId, 'Day C');
    await deleteTrainingDay(db, dayBId);

    await moveTrainingDay(db, dayCId, 'up');

    expect((await listTrainingDays(db, programId)).map((day) => day.name)).toEqual(['Day C', 'Day A']);
  });

  it('leaves the days of other programs alone when moving', async () => {
    const db = await openMigratedDatabase();
    const strengthId = await createProgram(db, 'Strength');
    const travelId = await createProgram(db, 'Travel');
    await createTrainingDay(db, strengthId, 'Push');
    await createTrainingDay(db, travelId, 'Hotel gym');
    await createTrainingDay(db, travelId, 'Bands');
    await createTrainingDay(db, travelId, 'Walk');
    const pullId = await createTrainingDay(db, strengthId, 'Pull');
    const travelBefore = await listTrainingDays(db, travelId);

    await moveTrainingDay(db, pullId, 'down');
    await moveTrainingDay(db, pullId, 'up');

    expect((await listTrainingDays(db, strengthId)).map((day) => day.name)).toEqual(['Pull', 'Push']);
    expect(await listTrainingDays(db, travelId)).toEqual(travelBefore);
  });

  it('does nothing when moving a day that does not exist', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    await createTrainingDay(db, programId, 'Day A');
    await createTrainingDay(db, programId, 'Day B');
    const before = await listTrainingDays(db, programId);

    await moveTrainingDay(db, 999, 'up');
    await moveTrainingDay(db, 999, 'down');

    expect(await listTrainingDays(db, programId)).toEqual(before);
  });

  it('deletes the days of a deleted program', async () => {
    const db = await openMigratedDatabase();
    const strengthId = await createProgram(db, 'Strength');
    const travelId = await createProgram(db, 'Travel');
    const dayId = await createTrainingDay(db, strengthId, 'Day A');
    await createTrainingDay(db, travelId, 'Hotel gym');

    await deleteProgram(db, strengthId);

    expect(await getTrainingDay(db, dayId)).toBeNull();
    expect(await listTrainingDays(db, strengthId)).toEqual([]);
    expect((await listTrainingDays(db, travelId)).map((day) => day.name)).toEqual(['Hotel gym']);
  });

  it('keeps the session of a deleted day, with its name and no day', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const dayAId = await createTrainingDay(db, programId, 'Day A');
    await createTrainingDay(db, programId, 'Day B');
    await db.runAsync(
      "INSERT INTO workout_session (programId, trainingDayId, dayName, status) VALUES (?, ?, 'Day A', 'completed')",
      [programId, dayAId],
    );

    await deleteTrainingDay(db, dayAId);

    expect((await listTrainingDays(db, programId)).map((day) => day.name)).toEqual(['Day B']);
    expect(await db.getAllAsync('SELECT dayName, trainingDayId, status FROM workout_session')).toEqual([
      { dayName: 'Day A', trainingDayId: null, status: 'completed' },
    ]);
  });

  it('refuses to delete a day with a workout in progress', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const dayId = await createTrainingDay(db, programId, 'Day A');
    await db.runAsync(
      "INSERT INTO workout_session (programId, trainingDayId, dayName, status) VALUES (?, ?, 'Day A', 'in_progress')",
      [programId, dayId],
    );

    await expect(deleteTrainingDay(db, dayId)).rejects.toThrow(
      'Finish or skip the workout in progress before deleting this day.',
    );

    expect((await listTrainingDays(db, programId)).map((day) => day.name)).toEqual(['Day A']);
  });

  it('deletes a day while the workout in progress is on another day', async () => {
    const db = await openMigratedDatabase();
    const programId = await createProgram(db, 'Strength');
    const dayAId = await createTrainingDay(db, programId, 'Day A');
    const dayBId = await createTrainingDay(db, programId, 'Day B');
    await db.runAsync(
      "INSERT INTO workout_session (programId, trainingDayId, dayName, status) VALUES (?, ?, 'Day A', 'in_progress')",
      [programId, dayAId],
    );

    await deleteTrainingDay(db, dayBId);

    expect((await listTrainingDays(db, programId)).map((day) => day.name)).toEqual(['Day A']);
  });
});
