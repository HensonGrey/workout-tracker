import type { SQLiteDatabase } from 'expo-sqlite';

import { type TrainingDay, WorkoutSessionStatus } from './entities';
import { requireName } from './programs';

export async function listTrainingDays(db: SQLiteDatabase, programId: number): Promise<TrainingDay[]> {
  return db.getAllAsync<TrainingDay>(
    'SELECT * FROM training_day WHERE programId = ? ORDER BY position, id',
    [programId],
  );
}

export async function getTrainingDay(db: SQLiteDatabase, trainingDayId: number): Promise<TrainingDay | null> {
  return db.getFirstAsync<TrainingDay>('SELECT * FROM training_day WHERE id = ?', [trainingDayId]);
}

export async function createTrainingDay(db: SQLiteDatabase, programId: number, name: string): Promise<number> {
  const result = await db.runAsync(
    `INSERT INTO training_day (programId, name, position) VALUES (
      ?,
      ?,
      (SELECT COALESCE(MAX(position) + 1, 0) FROM training_day WHERE programId = ?)
    )`,
    [programId, requireName(name), programId],
  );
  return result.lastInsertRowId;
}

export async function renameTrainingDay(db: SQLiteDatabase, trainingDayId: number, name: string): Promise<void> {
  await db.runAsync('UPDATE training_day SET name = ? WHERE id = ?', [requireName(name), trainingDayId]);
}

export async function reorderTrainingDays(
  db: SQLiteDatabase,
  programId: number,
  trainingDayIds: number[],
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const [position, trainingDayId] of trainingDayIds.entries()) {
      await db.runAsync(
        'UPDATE training_day SET position = ? WHERE id = ? AND programId = ?',
        [position, trainingDayId, programId],
      );
    }
  });
}

export async function deleteTrainingDay(db: SQLiteDatabase, trainingDayId: number): Promise<void> {
  const sessionInProgress = await db.getFirstAsync(
    'SELECT 1 FROM workout_session WHERE trainingDayId = ? AND status = ?',
    [trainingDayId, WorkoutSessionStatus.InProgress],
  );
  if (sessionInProgress) {
    throw new Error('Finish or skip the workout in progress before deleting this day.');
  }
  // The foreign keys remove the day's placements and null trainingDayId on its sessions, which keep their dayName.
  await db.runAsync('DELETE FROM training_day WHERE id = ?', [trainingDayId]);
}
