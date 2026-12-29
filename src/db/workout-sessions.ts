import type { SQLiteDatabase } from 'expo-sqlite';

import {
  type SetEntry,
  type SqliteFlag,
  type TrainingDay,
  type WorkoutSession,
  WorkoutSessionStatus,
} from './entities';
import { type DayExercise, listDayExercises } from './exercises';
import { getTrainingDay, listTrainingDays } from './training-days';
import { writeSession } from './write-session';

export type WorkoutSessionExercise = DayExercise & {
  savedSets: SetEntry[];
  skipped: SqliteFlag;
  sessionNote: string;
};

export type WorkoutSessionDetails = { session: WorkoutSession; exercises: WorkoutSessionExercise[] };
export type SetInput = Pick<SetEntry, 'weight' | 'reps'>;
export type ExerciseHistoryEntry = Pick<WorkoutSession, 'startedAt' | 'dayName' | 'bodyWeight' | 'status'> & {
  sessionId: number;
  skipped: SqliteFlag;
  sessionNote: string;
  savedSets: SetEntry[];
};

type ExerciseState = Pick<WorkoutSessionExercise, 'skipped' | 'sessionNote'>;

/** The days from Up next up to this one, which starting or skipping this day passes over. */
export async function getPassedDays(db: SQLiteDatabase, trainingDayId: number): Promise<TrainingDay[]> {
  const day = await getTrainingDay(db, trainingDayId);
  const next = day && await getSuggestedNextDay(db, day.programId);
  if (!next) return [];
  const rotation = rotateTo(await listTrainingDays(db, day.programId), next.id);
  return rotation.slice(0, rotation.findIndex(({ id }) => id === trainingDayId));
}

/** The program's days in order, beginning with `dayId` and wrapping around. */
export function rotateTo<T extends { id: number }>(days: T[], dayId: number): T[] {
  const start = Math.max(days.findIndex(({ id }) => id === dayId), 0);
  return [...days.slice(start), ...days.slice(0, start)];
}

// Must run in a transaction: the days passed over are recorded as skipped, without a body weight, before this one.
async function insertSession(
  db: SQLiteDatabase,
  trainingDayId: number,
  bodyWeight: number,
  intent: 'start' | 'skip',
): Promise<number> {
  if (!Number.isFinite(bodyWeight) || bodyWeight <= 0) {
    throw new Error('Body weight must be a number above 0 kg.');
  }
  for (const passed of await getPassedDays(db, trainingDayId)) {
    await db.runAsync(
      `INSERT INTO workout_session (programId, trainingDayId, dayName, status, finishedAt)
        VALUES (?, ?, ?, ?, datetime('now'))`,
      [passed.programId, passed.id, passed.name, WorkoutSessionStatus.Skipped],
    );
  }
  // Only a start needs exercises, so a skip can move the rotation past an empty day.
  const result = await db.runAsync(
    `INSERT INTO workout_session (programId, trainingDayId, dayName, bodyWeight, status)
      SELECT day.programId, day.id, day.name, ?, ?
      FROM training_day AS day
      WHERE day.id = ? AND (? = 'skip' OR EXISTS (
        SELECT 1 FROM training_day_exercise WHERE trainingDayId = day.id
      ))
      ON CONFLICT DO NOTHING`,
    [bodyWeight, WorkoutSessionStatus.InProgress, trainingDayId, intent],
  );
  if (result.changes > 0) return result.lastInsertRowId;
  if (!(await getTrainingDay(db, trainingDayId))) throw new Error('Training day not found.');
  if (await getSessionInProgress(db)) throw new Error('Finish or skip the workout in progress before starting another.');
  throw new Error('Add an exercise to this day before starting a workout.');
}

export function startWorkoutSession(db: SQLiteDatabase, trainingDayId: number, bodyWeight: number): Promise<number> {
  return writeSession(db, async () => {
    let sessionId = 0;
    await db.withTransactionAsync(async () => {
      sessionId = await insertSession(db, trainingDayId, bodyWeight, 'start');
    });
    return sessionId;
  });
}

/** Records a day as skipped without starting it; the row begins in progress so the single in-progress index refuses it during another workout. */
export function skipTrainingDay(db: SQLiteDatabase, trainingDayId: number, bodyWeight: number): Promise<void> {
  return writeSession(db, () => db.withTransactionAsync(async () => {
    const sessionId = await insertSession(db, trainingDayId, bodyWeight, 'skip');
    await markSessionEnded(db, sessionId, WorkoutSessionStatus.Skipped);
  }));
}

export async function getSessionInProgress(db: SQLiteDatabase): Promise<WorkoutSession | null> {
  return db.getFirstAsync<WorkoutSession>('SELECT * FROM workout_session WHERE status = ?', [
    WorkoutSessionStatus.InProgress,
  ]);
}

export async function getWorkoutSession(db: SQLiteDatabase, sessionId: number): Promise<WorkoutSessionDetails | null> {
  const session = await db.getFirstAsync<WorkoutSession>('SELECT * FROM workout_session WHERE id = ?', [sessionId]);
  if (!session) return null;
  if (session.trainingDayId === null) return { session, exercises: [] };

  const dayExercises = await listDayExercises(db, session.trainingDayId);
  const savedSets = await db.getAllAsync<SetEntry>(
    'SELECT * FROM set_entry WHERE sessionId = ? ORDER BY setNumber, id',
    [sessionId],
  );
  const states = await db.getAllAsync<ExerciseState & { exerciseId: number }>(
    'SELECT exerciseId, skipped, notes AS sessionNote FROM session_exercise WHERE sessionId = ?',
    [sessionId],
  );
  const exercises = dayExercises.map((exercise): WorkoutSessionExercise => {
    const state = states.find((entry) => entry.exerciseId === exercise.id);
    return {
      ...exercise,
      savedSets: savedSets.filter((entry) => entry.exerciseId === exercise.id),
      skipped: state?.skipped ?? 0,
      sessionNote: state?.sessionNote ?? '',
    };
  });
  return { session, exercises };
}

async function requireSessionInProgress(db: SQLiteDatabase, sessionId: number): Promise<WorkoutSession> {
  const session = await getSessionInProgress(db);
  if (session?.id !== sessionId) throw new Error('This workout is no longer in progress.');
  return session;
}

async function requireSessionExercise(db: SQLiteDatabase, sessionId: number, exerciseId: number): Promise<void> {
  const session = await requireSessionInProgress(db, sessionId);
  const exercise = await db.getFirstAsync(
    `SELECT 1 FROM training_day_exercise AS placement
      JOIN training_day AS day ON day.id = placement.trainingDayId
      WHERE placement.exerciseId = ? AND day.programId = ?`,
    [exerciseId, session.programId],
  );
  if (!exercise) throw new Error('Exercise not found in this workout’s program.');
}

function validateSet({ weight, reps }: SetInput): void {
  if (!Number.isFinite(weight) || weight < 0) throw new Error('Weight must be a number of at least 0 kg.');
  if (!Number.isSafeInteger(reps) || reps < 1) throw new Error('Reps must be a whole number of at least 1.');
}

/** Replaces the exercise's sets in this workout with `sets`, numbered in that order. */
export async function saveSets(
  db: SQLiteDatabase,
  sessionId: number,
  exerciseId: number,
  sets: SetInput[],
): Promise<void> {
  sets.forEach(validateSet);
  await writeSession(db, () => db.withTransactionAsync(async () => {
    await requireSessionExercise(db, sessionId, exerciseId);
    await db.runAsync('DELETE FROM set_entry WHERE sessionId = ? AND exerciseId = ?', [sessionId, exerciseId]);
    for (const [index, { weight, reps }] of sets.entries()) {
      await db.runAsync(
        'INSERT INTO set_entry (sessionId, exerciseId, setNumber, weight, reps) VALUES (?, ?, ?, ?, ?)',
        [sessionId, exerciseId, index + 1, weight, reps],
      );
    }
  }));
}

async function updateSessionExercise(
  db: SQLiteDatabase,
  sessionId: number,
  exerciseId: number,
  changes: Partial<ExerciseState>,
): Promise<void> {
  await writeSession(db, async () => {
    await requireSessionExercise(db, sessionId, exerciseId);
    const current = await db.getFirstAsync<ExerciseState>(
      'SELECT skipped, notes AS sessionNote FROM session_exercise WHERE sessionId = ? AND exerciseId = ?',
      [sessionId, exerciseId],
    );
    const skipped = changes.skipped ?? current?.skipped ?? 0;
    const notes = changes.sessionNote ?? current?.sessionNote ?? '';
    if (skipped || notes) {
      await db.runAsync(
        `INSERT INTO session_exercise (sessionId, exerciseId, skipped, notes) VALUES (?, ?, ?, ?)
          ON CONFLICT (sessionId, exerciseId) DO UPDATE SET skipped = excluded.skipped, notes = excluded.notes`,
        [sessionId, exerciseId, skipped, notes],
      );
    } else {
      await db.runAsync('DELETE FROM session_exercise WHERE sessionId = ? AND exerciseId = ?', [sessionId, exerciseId]);
    }
  });
}

export async function skipSessionExercise(db: SQLiteDatabase, sessionId: number, exerciseId: number): Promise<void> {
  await updateSessionExercise(db, sessionId, exerciseId, { skipped: 1 });
}

export async function undoSkipSessionExercise(db: SQLiteDatabase, sessionId: number, exerciseId: number): Promise<void> {
  await updateSessionExercise(db, sessionId, exerciseId, { skipped: 0 });
}

export async function saveSessionNote(
  db: SQLiteDatabase,
  sessionId: number,
  exerciseId: number,
  note: string,
): Promise<void> {
  await updateSessionExercise(db, sessionId, exerciseId, { sessionNote: note.trim() });
}

type EndStatus = WorkoutSessionStatus.Completed | WorkoutSessionStatus.Skipped;

async function markSessionEnded(db: SQLiteDatabase, sessionId: number, status: EndStatus): Promise<void> {
  await db.runAsync(
    "UPDATE workout_session SET status = ?, finishedAt = datetime('now') WHERE id = ?",
    [status, sessionId],
  );
}

async function endWorkoutSession(db: SQLiteDatabase, sessionId: number, status: EndStatus): Promise<void> {
  await writeSession(db, () => db.withTransactionAsync(async () => {
    const session = await requireSessionInProgress(db, sessionId);
    if (status === WorkoutSessionStatus.Completed) {
      await db.runAsync(
        `INSERT INTO session_exercise (sessionId, exerciseId, skipped)
          SELECT ?, placement.exerciseId, 1
          FROM training_day_exercise AS placement
          WHERE placement.trainingDayId = ? AND NOT EXISTS (
            SELECT 1 FROM set_entry WHERE sessionId = ? AND exerciseId = placement.exerciseId
          )
          ON CONFLICT (sessionId, exerciseId) DO UPDATE SET skipped = 1 WHERE session_exercise.skipped = 0`,
        [sessionId, session.trainingDayId, sessionId],
      );
    }
    await markSessionEnded(db, sessionId, status);
  }));
}

export async function skipWorkoutSession(db: SQLiteDatabase, sessionId: number): Promise<void> {
  await endWorkoutSession(db, sessionId, WorkoutSessionStatus.Skipped);
}

export async function finishWorkoutSession(db: SQLiteDatabase, sessionId: number): Promise<void> {
  await endWorkoutSession(db, sessionId, WorkoutSessionStatus.Completed);
}

export async function getSuggestedNextDay(db: SQLiteDatabase, programId: number): Promise<TrainingDay | null> {
  const days = await listTrainingDays(db, programId);
  if (days.length === 0) return null;
  const latest = await db.getFirstAsync<Pick<WorkoutSession, 'trainingDayId'>>(
    `SELECT trainingDayId FROM workout_session WHERE programId = ? AND trainingDayId IS NOT NULL AND status IN (?, ?)
      ORDER BY startedAt DESC, id DESC LIMIT 1`,
    [programId, WorkoutSessionStatus.Completed, WorkoutSessionStatus.Skipped],
  );
  const previousIndex = days.findIndex((day) => day.id === latest?.trainingDayId);
  return days[(previousIndex + 1) % days.length];
}

export async function getExerciseHistory(db: SQLiteDatabase, exerciseId: number): Promise<ExerciseHistoryEntry[]> {
  const sessions = await db.getAllAsync<Omit<ExerciseHistoryEntry, 'savedSets'>>(
    `SELECT session.id AS sessionId, session.startedAt, session.dayName, session.bodyWeight, session.status,
        COALESCE(state.skipped, 0) AS skipped, COALESCE(state.notes, '') AS sessionNote
      FROM workout_session AS session
      LEFT JOIN session_exercise AS state ON state.sessionId = session.id AND state.exerciseId = ?
      WHERE session.status IN (?, ?) AND (
        state.sessionId IS NOT NULL OR EXISTS (
          SELECT 1 FROM set_entry WHERE exerciseId = ? AND sessionId = session.id
        )
      )
      ORDER BY session.startedAt DESC, session.id DESC`,
    [exerciseId, WorkoutSessionStatus.Completed, WorkoutSessionStatus.Skipped, exerciseId],
  );
  const entries = new Map<number, ExerciseHistoryEntry>(
    sessions.map((session) => [session.sessionId, { ...session, savedSets: [] }]),
  );
  if (entries.size > 0) {
    const savedSets = await db.getAllAsync<SetEntry>(
      'SELECT * FROM set_entry WHERE exerciseId = ? ORDER BY setNumber, id',
      [exerciseId],
    );
    for (const entry of savedSets) entries.get(entry.sessionId)?.savedSets.push(entry);
  }
  return [...entries.values()];
}

export type BodyWeightEntry = Pick<WorkoutSession, 'startedAt' | 'status' | 'bodyWeight'> & { sessionId: number };

/** The day's last three recorded body weights, newest first; skipped days count, as they were weighed too. */
export async function getRecentBodyWeights(db: SQLiteDatabase, trainingDayId: number): Promise<BodyWeightEntry[]> {
  return db.getAllAsync<BodyWeightEntry>(
    `SELECT id AS sessionId, startedAt, status, bodyWeight FROM workout_session
      WHERE trainingDayId = ? AND bodyWeight IS NOT NULL
      ORDER BY startedAt DESC, id DESC LIMIT 3`,
    [trainingDayId],
  );
}
