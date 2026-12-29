import type { SQLiteDatabase } from 'expo-sqlite';

import type { SetEntry } from '../src/db/entities';
import { saveSets, type SetInput } from '../src/db/workout-sessions';

/** Saves one more set after the exercise's earlier ones and returns its ID. */
export async function logSet(db: SQLiteDatabase, sessionId: number, exerciseId: number, set: SetInput): Promise<number> {
  const read = () => db.getAllAsync<SetEntry>(
    'SELECT * FROM set_entry WHERE sessionId = ? AND exerciseId = ? ORDER BY setNumber', [sessionId, exerciseId],
  );
  await saveSets(db, sessionId, exerciseId, [...await read(), set]);
  return (await read()).at(-1)!.id;
}
