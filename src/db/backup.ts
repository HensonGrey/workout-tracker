import type { SQLiteDatabase } from 'expo-sqlite';

import { type Program, type WorkoutSession, WorkoutSessionStatus } from './entities';
import { DATABASE_VERSION } from './migrate-database';
import { writeSession } from './write-session';

// Every table, with the ones others refer to first.
const TABLES = [
  'program', 'training_day', 'exercise', 'training_day_exercise', 'workout_session', 'set_entry', 'session_exercise',
  'exercise_library',
] as const;

type Row = Record<string, unknown>;

export type Backup = { schemaVersion: number; tables: Record<(typeof TABLES)[number], Row[]> };

const NOT_A_BACKUP = 'This file is not a workout backup.';

export async function readBackup(db: SQLiteDatabase): Promise<Backup> {
  const tables = {} as Backup['tables'];
  // In the write queue, so a save can't land between two tables.
  await writeSession(db, async () => {
    for (const table of TABLES) tables[table] = await db.getAllAsync<Row>(`SELECT * FROM ${table} ORDER BY rowid`);
  });
  return { schemaVersion: DATABASE_VERSION, tables };
}

/** Reads a backup file's text; `restoreBackup` checks the rows themselves. */
export function parseBackup(text: string): Backup {
  let backup: Partial<Backup> | null;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  if (typeof backup?.schemaVersion !== 'number' || !backup.tables) throw new Error(NOT_A_BACKUP);
  // Backups are not migrated: once version 5 exists, this has to learn to read version 4.
  if (backup.schemaVersion !== DATABASE_VERSION) {
    throw new Error(`This backup comes from ${backup.schemaVersion > DATABASE_VERSION ? 'a newer' : 'an older'} version of the app.`);
  }
  if (!TABLES.every((table) => Array.isArray(backup.tables![table]))) throw new Error(NOT_A_BACKUP);
  return backup as Backup;
}

export function countBackup({ tables }: Backup) {
  const sessions = tables.workout_session as WorkoutSession[];
  return {
    programs: (tables.program as Program[]).length,
    workouts: sessions.filter(({ status }) => status !== WorkoutSessionStatus.Skipped).length,
  };
}

type Column = { name: string; type: string; notnull: number; pk: number };

// SQLite would store text in a number column, and then even pass a check such as weight >= 0.
function fitsColumn(value: unknown, { type, notnull, pk }: Column): boolean {
  if (value === null) return !notnull && !pk;
  if (type === 'TEXT') return typeof value === 'string';
  return type === 'INTEGER' ? Number.isSafeInteger(value) : Number.isFinite(value);
}

/** Replaces all data with the backup's, or changes nothing if any of it is invalid. */
export async function restoreBackup(db: SQLiteDatabase, { tables }: Backup): Promise<void> {
  await writeSession(db, () => db.withTransactionAsync(async () => {
    for (const table of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${table}`);
    for (const table of TABLES) {
      const columns = await db.getAllAsync<Column>(`PRAGMA table_info(${table})`);
      if (!tables[table].every((row) => row && columns.every((column) => fitsColumn(row[column.name], column)))) {
        throw new Error('Some of the data in this backup is damaged.');
      }
      try {
        await db.runAsync(
          `INSERT INTO ${table} (${columns.map(({ name }) => name).join(', ')})
            SELECT ${columns.map(({ name }) => `json_extract(value, '$.${name}')`).join(', ')} FROM json_each(?)`,
          [JSON.stringify(tables[table])],
        );
      } catch (cause) {
        throw new Error('Some of the data in this backup doesn’t fit together.', { cause });
      }
    }
  }));
}
