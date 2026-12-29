import type { ExerciseHistoryEntry, SetInput, WorkoutSessionExercise } from '@/db/workout-sessions';
import { parseKg } from '@/workout-values';

/** One set on the workout screen, as typed. */
export type SetRow = {
  key: number;
  weight: string;
  reps: string;
  /** The same set last time, shown as a hint. */
  last?: SetInput;
};

export function initialRows(exercise: WorkoutSessionExercise, history: ExerciseHistoryEntry[]): SetRow[] {
  // A skipped day still counts: sets done before skipping the rest of the day are what was last lifted.
  const lastSets = history.find((entry) => !entry.skipped && entry.savedSets.length)?.savedSets;
  return Array.from({ length: Math.max(exercise.sets, exercise.savedSets.length) }, (_, i) => {
    const saved = exercise.savedSets[i];
    return { key: i, weight: saved ? String(saved.weight) : '', reps: saved ? String(saved.reps) : '', last: lastSets?.[i] };
  });
}

export function isValidReps(reps: string): boolean {
  return /^\d+$/.test(reps.trim()) && Number(reps) > 0 && Number.isSafeInteger(Number(reps));
}

/** The set a row holds, or null while it is blank, half-filled or invalid. */
export function readSet(row: SetRow): SetInput | null {
  const weight = parseKg(row.weight);
  return Number.isFinite(weight) && isValidReps(row.reps) ? { weight, reps: Number(row.reps) } : null;
}

export function completedSets(rows: SetRow[]): SetInput[] {
  return rows.flatMap((row) => readSet(row) ?? []);
}

export function isUnfinished(row: SetRow): boolean {
  return !!(row.weight.trim() || row.reps.trim()) && !readSet(row);
}

/** The weight hint: this set's last time, else the weight of the nearest set above. */
export function suggestedKg(rows: SetRow[], index: number): string {
  const { last } = rows[index];
  if (last) return String(last.weight);
  if (index === 0) return '';
  return rows[index - 1].weight || suggestedKg(rows, index - 1);
}

/** The row with new reps. The first digit also accepts the weight hint, so repeating a weight needs only reps. */
export function withReps(rows: SetRow[], index: number, reps: string): SetRow {
  const row = rows[index];
  return { ...row, reps, weight: row.reps || !reps ? row.weight : row.weight || suggestedKg(rows, index) };
}

/** The first exercise that still has a set to enter, or -1. */
export function firstMissing(exercises: Pick<WorkoutSessionExercise, 'skipped'>[], pages: SetRow[][]): number {
  return exercises.findIndex(({ skipped }, i) => !skipped && pages[i].some((row) => !readSet(row)));
}
