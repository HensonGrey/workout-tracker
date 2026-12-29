import type { SQLiteDatabase } from 'expo-sqlite';

import { type ExerciseInput, isSameName, listDayExercises, saveDayExercises } from '../src/db/exercises';

// One edit at a time through saveDayExercises, as the day screen saves a draft.
async function findId(db: SQLiteDatabase, dayId: number, name: string): Promise<number> {
  return (await listDayExercises(db, dayId)).find((exercise) => isSameName(exercise.name, name))!.id;
}

export async function addExerciseToDay(db: SQLiteDatabase, dayId: number, input: ExerciseInput): Promise<number> {
  await saveDayExercises(db, dayId, [...await listDayExercises(db, dayId), { ...input, id: -1 }]);
  return findId(db, dayId, input.name);
}

export async function updateDayExercise(db: SQLiteDatabase, dayId: number, id: number, input: ExerciseInput): Promise<number> {
  await saveDayExercises(db, dayId, (await listDayExercises(db, dayId)).map((row) => row.id === id ? { ...input, id } : row));
  return findId(db, dayId, input.name);
}

export async function removeExerciseFromDay(db: SQLiteDatabase, dayId: number, id: number): Promise<void> {
  await saveDayExercises(db, dayId, (await listDayExercises(db, dayId)).filter((row) => row.id !== id));
}

export async function getDayExercise(db: SQLiteDatabase, dayId: number, id: number) {
  return (await listDayExercises(db, dayId)).find((row) => row.id === id) ?? null;
}
