import type { SQLiteDatabase } from 'expo-sqlite';

const SCHEMA_V1 = `
  CREATE TABLE program (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (trim(name) <> ''),
    isActive INTEGER NOT NULL DEFAULT 0 CHECK (isActive IN (0, 1)),
    position INTEGER NOT NULL,
    createdAt TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE UNIQUE INDEX program_single_active ON program (isActive) WHERE isActive = 1;

  CREATE TABLE training_day (
    id INTEGER PRIMARY KEY,
    programId INTEGER NOT NULL REFERENCES program (id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (trim(name) <> ''),
    position INTEGER NOT NULL
  );

  CREATE TABLE exercise (
    id INTEGER PRIMARY KEY,
    programId INTEGER NOT NULL REFERENCES program (id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (trim(name) <> ''),
    sets INTEGER NOT NULL CHECK (sets > 0),
    reps TEXT NOT NULL CHECK (trim(reps) <> ''),
    UNIQUE (programId, name COLLATE NOCASE, sets, reps)
  );

  CREATE TABLE training_day_exercise (
    trainingDayId INTEGER NOT NULL REFERENCES training_day (id) ON DELETE CASCADE,
    exerciseId INTEGER NOT NULL REFERENCES exercise (id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (trainingDayId, exerciseId)
  );

  -- trainingDayId is nulled rather than cascaded so history survives deleting a day.
  CREATE TABLE workout_session (
    id INTEGER PRIMARY KEY,
    programId INTEGER NOT NULL REFERENCES program (id) ON DELETE CASCADE,
    trainingDayId INTEGER REFERENCES training_day (id) ON DELETE SET NULL,
    dayName TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'skipped')),
    startedAt TEXT NOT NULL DEFAULT (datetime('now')),
    finishedAt TEXT
  );
  CREATE UNIQUE INDEX workout_session_single_in_progress ON workout_session (status) WHERE status = 'in_progress';

  CREATE TABLE set_entry (
    id INTEGER PRIMARY KEY,
    sessionId INTEGER NOT NULL REFERENCES workout_session (id) ON DELETE CASCADE,
    exerciseId INTEGER NOT NULL REFERENCES exercise (id) ON DELETE CASCADE,
    setNumber INTEGER NOT NULL CHECK (setNumber > 0),
    weight REAL NOT NULL CHECK (weight >= 0),
    reps INTEGER NOT NULL CHECK (reps > 0)
  );
  CREATE INDEX set_entry_exercise ON set_entry (exerciseId);

  CREATE TABLE session_exercise (
    sessionId INTEGER NOT NULL REFERENCES workout_session (id) ON DELETE CASCADE,
    exerciseId INTEGER NOT NULL REFERENCES exercise (id) ON DELETE CASCADE,
    skipped INTEGER NOT NULL DEFAULT 0 CHECK (skipped IN (0, 1)),
    notes TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (sessionId, exerciseId)
  );
`;

// Frozen with this migration; later additions to the seed go in a new migration.
const SEEDED_LIBRARY_EXERCISES = [
  // Chest
  'Bench Press',
  'Incline Bench Press',
  'Decline Bench Press',
  'Dumbbell Bench Press',
  'Incline Dumbbell Press',
  'Close-Grip Bench Press',
  'Machine Chest Press',
  'Dumbbell Fly',
  'Cable Fly',
  'Pec Deck',
  'Push-Up',
  'Dips',
  // Back
  'Pull-Up',
  'Chin-Up',
  'Lat Pulldown',
  'Close-Grip Pulldown',
  'Straight-Arm Pulldown',
  'Barbell Row',
  'Pendlay Row',
  'Dumbbell Row',
  'Seated Cable Row',
  'T-Bar Row',
  'Chest-Supported Row',
  'Machine Row',
  'Inverted Row',
  'Face Pull',
  'Shrug',
  'Deadlift',
  'Rack Pull',
  'Back Extension',
  // Shoulders
  'Overhead Press',
  'Seated Dumbbell Press',
  'Arnold Press',
  'Push Press',
  'Machine Shoulder Press',
  'Lateral Raise',
  'Cable Lateral Raise',
  'Front Raise',
  'Rear Delt Fly',
  'Reverse Pec Deck',
  'Upright Row',
  // Arms
  'Barbell Curl',
  'EZ-Bar Curl',
  'Dumbbell Curl',
  'Hammer Curl',
  'Incline Dumbbell Curl',
  'Preacher Curl',
  'Cable Curl',
  'Concentration Curl',
  'Triceps Pushdown',
  'Overhead Triceps Extension',
  'Skull Crusher',
  'Triceps Kickback',
  'Wrist Curl',
  // Legs
  'Squat',
  'Front Squat',
  'Goblet Squat',
  'Hack Squat',
  'Leg Press',
  'Bulgarian Split Squat',
  'Lunge',
  'Walking Lunge',
  'Step-Up',
  'Romanian Deadlift (RDL)',
  'Stiff-Leg Deadlift',
  'Sumo Deadlift',
  'Good Morning',
  'Hip Thrust',
  'Glute Bridge',
  'Leg Extension',
  'Lying Leg Curl',
  'Seated Leg Curl',
  'Nordic Curl',
  'Hip Abduction',
  'Hip Adduction',
  'Standing Calf Raise',
  'Seated Calf Raise',
  // Core
  'Hanging Leg Raise',
  'Hanging Knee Raise',
  'Cable Crunch',
  'Ab Wheel Rollout',
  'Crunch',
  'Russian Twist',
  'Pallof Press',
  // Full body
  'Kettlebell Swing',
  'Power Clean',
  'Muscle-Up',
];

const EXERCISE_LIBRARY_V2 = `
  CREATE TABLE exercise_library (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (trim(name) <> '')
  );
  INSERT INTO exercise_library (name) VALUES
    ${SEEDED_LIBRARY_EXERCISES.map((name) => `('${name.replaceAll("'", "''")}')`).join(',\n    ')};
`;

// Frozen with this migration like the seed above.
const BODY_WEIGHT_EXERCISES_V3 = ['Dips', 'Pull-Up', 'Chin-Up', 'Push-Up', 'Muscle-Up', 'Inverted Row'];

const BODY_WEIGHT_V3 = `
  ALTER TABLE workout_session ADD COLUMN bodyWeight REAL CHECK (bodyWeight > 0);
  ALTER TABLE exercise ADD COLUMN includesBodyWeight INTEGER NOT NULL DEFAULT 0 CHECK (includesBodyWeight IN (0, 1));
  UPDATE exercise SET includesBodyWeight = 1
  WHERE name COLLATE NOCASE IN (${BODY_WEIGHT_EXERCISES_V3.map((name) => `'${name.replaceAll("'", "''")}'`).join(', ')});
`;

type PlacementV3 = {
  trainingDayId: number;
  exerciseId: number;
  position: number;
  notes: string;
  name: string;
  sets: number;
  reps: string;
};

// Makes the normalized name the whole identity: same-named exercises merge with their history, and sets and reps move to the day.
async function mergeExercisesByNameV4(db: SQLiteDatabase): Promise<void> {
  // Frozen copy of normalizeExerciseName; done in JS because SQLite folds only A-Z.
  const nameKeyOf = (name: string) => name.toLowerCase().replace(/[\s\-‐-―]+/g, '');
  const exercises = await db.getAllAsync<{ id: number; name: string }>('SELECT id, name FROM exercise ORDER BY id');
  const placements = await db.getAllAsync<PlacementV3>(`
    SELECT placement.*, exercise.name, exercise.sets, exercise.reps
    FROM training_day_exercise AS placement JOIN exercise ON exercise.id = placement.exerciseId
    ORDER BY placement.trainingDayId, placement.position, placement.exerciseId`);

  await db.execAsync(`
    CREATE TEMP TABLE merged_exercise (oldId INTEGER PRIMARY KEY, newId INTEGER NOT NULL);
    DROP TABLE training_day_exercise;
    DROP TABLE exercise;
    CREATE TABLE exercise (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL CHECK (trim(name) <> ''),
      nameKey TEXT NOT NULL UNIQUE
    );
    CREATE TABLE training_day_exercise (
      trainingDayId INTEGER NOT NULL REFERENCES training_day (id) ON DELETE CASCADE,
      exerciseId INTEGER NOT NULL REFERENCES exercise (id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      sets INTEGER NOT NULL CHECK (sets > 0),
      reps TEXT NOT NULL CHECK (trim(reps) <> ''),
      notes TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (trainingDayId, exerciseId)
    );
  `);

  const idsByKey = new Map<string, number>();
  for (const { id, name } of exercises) {
    const nameKey = nameKeyOf(name);
    if (!idsByKey.has(nameKey)) {
      idsByKey.set(nameKey, id);
      await db.runAsync('INSERT INTO exercise (id, name, nameKey) VALUES (?, ?, ?)', [id, name, nameKey]);
    }
    await db.runAsync('INSERT INTO merged_exercise (oldId, newId) VALUES (?, ?)', [id, idsByKey.get(nameKey)!]);
  }

  // A day that had the exercise twice keeps the first, with the other's sets, reps and note written in its note.
  for (const { trainingDayId, position, notes, name, sets, reps } of placements) {
    await db.runAsync(
      `INSERT INTO training_day_exercise (trainingDayId, exerciseId, position, sets, reps, notes) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT DO UPDATE SET notes = ltrim(notes || ' + ' || ?, ' +')`,
      [trainingDayId, idsByKey.get(nameKeyOf(name))!, position, sets, reps, notes, `${sets} × ${reps} ${notes}`.trim()],
    );
  }

  // A merged exercise counts as skipped only when every variant done or noted in that session was skipped.
  await db.execAsync(`
    CREATE TEMP TABLE merged_state AS
      SELECT state.sessionId, merged.newId AS exerciseId,
        MIN(state.skipped) AND NOT EXISTS (
          SELECT 1 FROM set_entry AS entry
          JOIN merged_exercise AS other ON other.oldId = entry.exerciseId
          WHERE entry.sessionId = state.sessionId AND other.newId = merged.newId AND NOT EXISTS (
            SELECT 1 FROM session_exercise AS own WHERE own.sessionId = entry.sessionId AND own.exerciseId = entry.exerciseId
          )
        ) AS skipped,
        COALESCE(group_concat(NULLIF(state.notes, ''), ' · '), '') AS notes
      FROM session_exercise AS state JOIN merged_exercise AS merged ON merged.oldId = state.exerciseId
      GROUP BY state.sessionId, merged.newId;
    DELETE FROM session_exercise;
    INSERT INTO session_exercise (sessionId, exerciseId, skipped, notes)
      SELECT sessionId, exerciseId, skipped, notes FROM merged_state WHERE skipped = 1 OR notes <> '';

    UPDATE set_entry SET exerciseId = (SELECT newId FROM merged_exercise WHERE oldId = set_entry.exerciseId);
    WITH ordered AS MATERIALIZED (
      SELECT id, ROW_NUMBER() OVER (PARTITION BY sessionId, exerciseId ORDER BY id) AS number FROM set_entry
    )
    UPDATE set_entry SET setNumber = ordered.number FROM ordered WHERE set_entry.id = ordered.id;

    DROP TABLE merged_state;
    DROP TABLE merged_exercise;
  `);
}

// Index + 1 is the schema version; never edit an applied migration, append a new one.
const MIGRATIONS = [SCHEMA_V1, EXERCISE_LIBRARY_V2, BODY_WEIGHT_V3, mergeExercisesByNameV4];

export const DATABASE_VERSION = MIGRATIONS.length;

/** Tests pass an older `version` to build the database an earlier app left behind. */
export async function migrateDatabase(db: SQLiteDatabase, version = DATABASE_VERSION): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;
  if (currentVersion >= version) return;

  // Off while migrating, and only possible outside the transaction: dropping a table to rebuild it would cascade into the history.
  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    await db.withTransactionAsync(async () => {
      for (const migration of MIGRATIONS.slice(currentVersion, version)) {
        if (typeof migration === 'string') await db.execAsync(migration);
        else await migration(db);
      }
      if (await db.getFirstAsync('PRAGMA foreign_key_check')) throw new Error('The database update left broken references.');
      await db.execAsync(`PRAGMA user_version = ${version}`);
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }
}
