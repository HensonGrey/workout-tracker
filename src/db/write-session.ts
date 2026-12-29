import type { SQLiteDatabase } from 'expo-sqlite';

const pendingWrites = new WeakMap<SQLiteDatabase, Promise<unknown>>();

// Expo's transactions are nonexclusive, so placement guards and session writes must run in order on each connection.
export function writeSession<T>(db: SQLiteDatabase, write: () => Promise<T>): Promise<T> {
  const pending = pendingWrites.get(db) ?? Promise.resolve();
  const result = pending.then(write, write);
  pendingWrites.set(db, result);
  return result;
}
