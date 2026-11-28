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

const pendingWrites = new WeakMap<SQLiteDatabase, Promise<unknown>>();

// Expo's transactions are nonexclusive, so session writes on the same connection must run in order.
function writeSession<T>(db: SQLiteDatabase, write: () => Promise<T>): Promise<T> {
  const pending = pendingWrites.get(db) ?? Promise.resolve();
  const result = pending.then(write, write);
  pendingWrites.set(db, result);
  return result;
}

export async function startWorkoutSession(
  db: SQLiteDatabase,
  trainingDayId: number,
  bodyWeight: number,
): Promise<number> {
  if (!Number.isFinite(bodyWeight) || bodyWeight <= 0) {
    throw new Error('Body weight must be a number above 0 kg.');
  }
  return writeSession(db, async () => {
    const result = await db.runAsync(
      `INSERT INTO workout_session (programId, trainingDayId, dayName, bodyWeight, status)
        SELECT day.programId, day.id, day.name, ?, ?
        FROM training_day AS day
        WHERE day.id = ? AND EXISTS (
          SELECT 1 FROM training_day_exercise WHERE trainingDayId = day.id
        )
        ON CONFLICT DO NOTHING`,
      [bodyWeight, WorkoutSessionStatus.InProgress, trainingDayId],
    );
    if (result.changes > 0) return result.lastInsertRowId;
    if (!(await getTrainingDay(db, trainingDayId))) throw new Error('Training day not found.');
    const placement = await db.getFirstAsync('SELECT 1 FROM training_day_exercise WHERE trainingDayId = ?', [
      trainingDayId,
    ]);
    if (!placement) throw new Error('Add an exercise to this day before starting a workout.');
    throw new Error('Finish or skip the workout in progress before starting another.');
  });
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
    'SELECT 1 FROM exercise WHERE id = ? AND programId = ?',
    [exerciseId, session.programId],
  );
  if (!exercise) throw new Error('Exercise not found in this workout’s program.');
}

async function requireSetEntry(db: SQLiteDatabase, sessionId: number, setId: number): Promise<SetEntry> {
  const session = await requireSessionInProgress(db, sessionId);
  const entry = await db.getFirstAsync<SetEntry>(
    `SELECT entry.* FROM set_entry AS entry
      JOIN exercise ON exercise.id = entry.exerciseId
      WHERE entry.id = ? AND entry.sessionId = ? AND exercise.programId = ?`,
    [setId, sessionId, session.programId],
  );
  if (!entry) throw new Error('Set not found in this workout.');
  return entry;
}

function validateSet({ weight, reps }: SetInput): void {
  if (!Number.isFinite(weight) || weight < 0) throw new Error('Weight must be a number of at least 0 kg.');
  if (!Number.isSafeInteger(reps) || reps < 1) throw new Error('Reps must be a whole number of at least 1.');
}

export async function addSetEntry(
  db: SQLiteDatabase,
  sessionId: number,
  exerciseId: number,
  input: SetInput,
): Promise<number> {
  validateSet(input);
  return writeSession(db, async () => {
    await requireSessionExercise(db, sessionId, exerciseId);
    const result = await db.runAsync(
      `INSERT INTO set_entry (sessionId, exerciseId, setNumber, weight, reps)
        SELECT ?, ?, COALESCE(MAX(setNumber), 0) + 1, ?, ?
        FROM set_entry WHERE sessionId = ? AND exerciseId = ?`,
      [sessionId, exerciseId, input.weight, input.reps, sessionId, exerciseId],
    );
    return result.lastInsertRowId;
  });
}

export async function updateSetEntry(
  db: SQLiteDatabase,
  sessionId: number,
  setId: number,
  input: SetInput,
): Promise<void> {
  validateSet(input);
  await writeSession(db, async () => {
    await requireSetEntry(db, sessionId, setId);
    await db.runAsync('UPDATE set_entry SET weight = ?, reps = ? WHERE id = ?', [input.weight, input.reps, setId]);
  });
}

export async function removeSetEntry(db: SQLiteDatabase, sessionId: number, setId: number): Promise<void> {
  await writeSession(db, () => db.withTransactionAsync(async () => {
    const { exerciseId } = await requireSetEntry(db, sessionId, setId);
    await db.runAsync('DELETE FROM set_entry WHERE id = ?', [setId]);
    await db.runAsync(
      `WITH ordered AS MATERIALIZED (
          SELECT id, ROW_NUMBER() OVER (ORDER BY setNumber, id) AS number
          FROM set_entry WHERE sessionId = ? AND exerciseId = ?
        )
        UPDATE set_entry SET setNumber = ordered.number FROM ordered WHERE set_entry.id = ordered.id
          AND set_entry.setNumber <> ordered.number`,
      [sessionId, exerciseId],
    );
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

async function endWorkoutSession(
  db: SQLiteDatabase,
  sessionId: number,
  status: WorkoutSessionStatus.Completed | WorkoutSessionStatus.Skipped,
): Promise<void> {
  await writeSession(db, () => db.withTransactionAsync(async () => {
    const session = await requireSessionInProgress(db, sessionId);
    if (status === WorkoutSessionStatus.Completed) {
      await db.runAsync(
        `INSERT INTO session_exercise (sessionId, exerciseId, skipped)
          SELECT ?, placement.exerciseId, 1
          FROM training_day_exercise AS placement
          JOIN exercise ON exercise.id = placement.exerciseId
          WHERE placement.trainingDayId = ? AND exercise.programId = ? AND NOT EXISTS (
            SELECT 1 FROM set_entry WHERE sessionId = ? AND exerciseId = placement.exerciseId
          )
          ON CONFLICT (sessionId, exerciseId) DO UPDATE SET skipped = 1 WHERE session_exercise.skipped = 0`,
        [sessionId, session.trainingDayId, session.programId, sessionId],
      );
    }
    await db.runAsync(
      "UPDATE workout_session SET status = ?, finishedAt = datetime('now') WHERE id = ?",
      [status, sessionId],
    );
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
      JOIN exercise ON exercise.id = ? AND exercise.programId = session.programId
      LEFT JOIN session_exercise AS state ON state.sessionId = session.id AND state.exerciseId = exercise.id
      WHERE session.status IN (?, ?) AND (
        state.sessionId IS NOT NULL OR EXISTS (
          SELECT 1 FROM set_entry WHERE exerciseId = exercise.id AND sessionId = session.id
        )
      )
      ORDER BY session.startedAt DESC, session.id DESC`,
    [exerciseId, WorkoutSessionStatus.Completed, WorkoutSessionStatus.Skipped],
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
