# Workout tracker: implementation plan and status

A client-only Expo SDK 58 app (expo-router, React 19.3, RN 0.88, NativeWind 4 / Tailwind 3): programs → training days → exercises, history in a local SQLite DB, JSON import/export, a rest timer, selectable themes, and tests that pin the data logic so later additions can't silently break it. The visual design is GPT-6.2 Astra's training-log redesign, in [design.md](design.md); it replaced GPT-6 Astra's first spec after the owner saw that one on a phone.

## Status (29-12-2026)

| Step | State |
|---|---|
| 0. Baseline (NativeWind, ESLint) | Done, committed |
| 1. Design from Astra | Done, committed; replaced by 5b |
| 2. Test harness | Done, committed |
| 3. Schema + migration | Done, committed |
| 4. Programs + active program | Done, committed; runs on a phone |
| 4b. Exercise library (migration v2, 87 seeded names) | Done, committed |
| 5. Training days | Done, committed |
| 5b. Redesign by GPT-6.2 Astra (`docs/design.md` rewritten, all screens restyled) | Done, committed; owner approved it on a phone |
| 6. Exercises on a day, interaction touch-up | Done, committed; owner approved it on a phone |
| 7. Session logic, Include body weight switch | Done, committed |
| 8. Workout screens | Done; owner approved it on a phone (29-12-2026) |
| 10. Themes, quieter look | Done; owner approved it on a phone (29-12-2026) |
| 11–12. Export and import | Done; export checked on a phone (29-12-2026) |
| 9, 13 | Not started |

Lint, typecheck and all 149 tests pass. The owner approved the workout screens and the quieter look on 29-12-2026.

### Running it

- `npx expo start`, then open it in Expo Go (SDK 58). On a network set to **Public**, Windows blocks the phone from reaching Metro on port 8081: set the network to Private or allow Node through the firewall.
- After changing `tailwind.config.js`, restart with `npx expo start -c`; otherwise the new classes don't apply.
- A fresh clone needs `expo-env.d.ts` (gitignored; `npx expo start` writes it) before `npx tsc --noEmit` passes.

## Requirements (the owner's choices; these win)

- Extremely simple, nothing fancy. Light feel.
- Create a program, set one as active, build on it. Option to start a day.
- Starting a workout first requires today's body weight, and history shows it (owner, 28-11-2026).
- Bodyweight exercises are like any other: you enter only a weight. Body weight can go in the exercise note if wanted (owner, 27-12-2026).
- Inside a day: one screen per exercise, with its history in this program below.
- Skip an exercise, or skip the entire day.
- Exercises have a notes field shown unobtrusively ("dips 4x10 @90%": 4 sets, 10 reps, note "@90%").
- Sets and rep range are suggestions: the set count is how many rows are pre-rendered, not how many must be done. Sets can be added or removed individually, and history reflects what was actually done. "Suggested" is internal wording only; the UI just says Sets and Reps.
- Only the name, normalized, tells exercises apart: 5x5 squat and 3x8 squat are one exercise with one history (owner, 27-12-2026).
- Notes are separate from sets/reps, allowed when building the program and on the exercise during the current training day.
- Basic light and dark themes, and one that follows the phone.
- A small calculator at the top right that opens a modal for simple math (owner, 27-12-2026).
- Rest timer that counts **up** from 0:00.
- Import/export of all data.
- A seeded library of common exercises so the obvious ones don't have to be typed.

## Decisions

- **Targets:** iOS and Android only. Web-only starter files were deleted.
- **Exercise identity = the name without case, spaces or hyphens** (`normalizeExerciseName`, stored in `exercise.nameKey`), across every program. "Pull-Up" and "pull up" are one exercise with one history. Sets, reps and the program note belong to its placement on a day, so changing them keeps the history, and a day holds an exercise once. A different name re-points the day to that exercise; the old history stays with the old one.
- **Notes:** a *program note* on the day's placement (`training_day_exercise.notes`, shown small under the title) and a *session note* per session per exercise (`session_exercise.notes`, shown in history). Never part of identity.
- **A set** is weight (kg, decimal) × reps (integer). Only sets actually saved are stored.
- **Skips are recorded:** a skipped exercise shows as skipped in history and **keeps any sets already saved**; a skipped day is a session with status `skipped`, so "up next" moves on.
- **Deleting a training day keeps its history:** sessions keep `dayName` and their `trainingDayId` becomes null.
- **Sets and notes save as they are typed** (owner, 28-12-2026), through `saveSets`, which replaces the exercise's sets in this workout. Half-filled sets live in memory only (no draft tables); the session screen names them before leaving, and Finish marks every missing set in red to enter or skip.
- **Start a day (owner, 28-11-2026).** Home shows the active program's name, then only the Up next day: its name and its exercises, read-only. The program's name opens program detail, which lists every day. The day after the most recent completed or skipped session is “Up next”, wrapping through the rotation. **Start** sits in the safe-area footer, on Home and on each populated day's screen. Allow one session in progress: Home then shows the running day, with **Resume** in Start's place.
- **Body weight (owner, 28-11-2026).** Start and Skip day ask for today's body weight in kg (dot or comma) before the session exists, in a compact field with kg to its right. Nothing is recorded until a weight above 0 is entered. The field starts empty every time, and cancelling records nothing. The weight is stored on the session and asked once per session, so neither Resume nor skipping a running workout asks again. Every history entry shows it.
- **Migration v4 (27-12-2026)** merges same-named exercises, keeping all sets and notes. A day that had one twice keeps the first, and the other's sets, reps and note join its note. Sets of the former bodyweight exercises keep the kg that was typed, which was the added weight.
- **First program created while none is active becomes active.**
- **Exercise library:** `exercise_library` table seeded by migration v2. Step 6 suggests names from it; any new name typed is added to it. Included in export.
- **Reordering (owner, 21-11-2026).** Tap a row to open it. Hold and drag anywhere on it, except an exercise row's trash icon, to reorder days or exercises. Save the changed order once on drop through `reorderTrainingDays` or `reorderDayExercises`. Each row exposes the available **Move up** and **Move down** screen-reader actions.
- **Management actions (owner, 22-11-2026: fewer buttons; 28-11-2026: day actions).** Tap a program or day title to rename inline; there is no separate Rename button. Delete a program from its row on Programs, with the trash icon at the row's right edge, after a confirmation; details headers have no trash icon, so no page shows two (owner, 22-11-2026). Skip or delete a day from the **Actions** menu in its footer, on Home and on the day's screen (owner, 28-11-2026). **Skip day** asks for today's body weight and records the day as a skipped session in one transaction, so Up next moves on; for a running workout it only confirms. **Delete day** asks with a confirmation and keeps past workouts. Remove an exercise from a day with the trash icon on the right of its row on the day screen, after the same kind of confirmation; the edit form has no Remove button. Every trash icon is red and larger than the other icons (owner, 22-11-2026). Set the active program from program detail. Add actions are an unlabelled plus (named for screen readers) directly below the last row, or below a short empty line, scrolling with the list rather than pinned to the bottom.
- **Rest timer:** starts at 0:00 when a set is saved, resets on the next saved set, computed from a start timestamp so backgrounding doesn't break it. No target or alarm.
- **Themes (owner, 28-12-2026):** only Light, Dark and System, switched from the three-dot menu on Home (`src/theme-choice.ts`, stored in `expo-sqlite/kv-store`, not exported). Sage, Sand, Plum and the custom accent are dropped.
- **Export:** one JSON file with a `schemaVersion` and every table. **Import replaces all data** in one transaction after a confirm dialog. No merge.
- **Naming:** camelCase columns (rows map straight onto `src/db/entities.ts` types), snake_case table names, `WorkoutSessionStatus` is a string enum.

## Data model

Schema in `src/db/migrate-database.ts`, row types in `src/db/entities.ts`. `foreign_keys = ON`, WAL. Migrations are an ordered list; index + 1 = `PRAGMA user_version`. Never edit an applied migration, append a new one.

| Table | Columns |
|---|---|
| `program` | `id`, `name`, `isActive` (at most one = 1), `position`, `createdAt` |
| `training_day` | `id`, `programId` (cascade), `name`, `position` |
| `exercise` | `id`, `name`, `nameKey` (unique; the normalized name) — v4 |
| `training_day_exercise` | `trainingDayId` (cascade), `exerciseId` (cascade), `position`, `sets`, `reps` (text, "10" or "8-12"), `notes`; one row per day and exercise |
| `workout_session` | `id`, `programId` (cascade), `trainingDayId` (set null), `dayName`, `status` (at most one `in_progress`), `startedAt`, `finishedAt`, `bodyWeight` (kg, > 0, set by every start; v3) |
| `set_entry` | `id`, `sessionId` (cascade), `exerciseId` (cascade), `setNumber`, `weight` (kg), `reps` |
| `session_exercise` | `sessionId`, `exerciseId`, `skipped`, `notes`; a row exists only when skipped or noted |
| `exercise_library` | `id`, `name` (unique NOCASE) — v2 |

`position` is display order, set by drag and drop.

## Code layout

- `src/db/`: `migrate-database.ts`, `entities.ts`, and one file of plain async functions per area taking `db` first (`programs.ts`, `training-days.ts`, `exercises.ts` and `workout-sessions.ts` done; and `backup.ts`). Only `execAsync`, `runAsync`, `getAllAsync`, `getFirstAsync`, `withTransactionAsync`, with **array** params (the test helper only supports that form).
- `src/app/`: `_layout.tsx` (`GestureHandlerRootView`, theme variables, `SQLiteProvider`, `Stack`), `index.tsx` (home), `programs.tsx`, `program/[programId].tsx`, `day/[dayId].tsx` (day editor), `edit-program.tsx`, `edit-day.tsx` and `edit-exercise.tsx` (modals), `start-session.tsx` (body-weight modal for Start and Skip day) and `session/[sessionId].tsx` (workout). `backup.tsx` exports and imports all data.
- The session uses `src/components/workout-set.tsx` for editable rows, `workout-history.tsx` for history and saved results, and `more-menu.tsx` for workout actions. `day-footer.tsx` is the footer of Home and the day screen: the day's Actions sheet (also `more-menu.tsx`) and Start or Resume. `src/workout-values.ts` reads decimal kg. `src/calculator.ts` holds the calculator's math and keys, and `src/components/calculator.tsx` its header icon and sheet. `src/db/write-session.ts` orders session writes and guarded placement changes on the same connection.
- `src/components/`: `button.tsx`, `text-field.tsx`, `empty-state.tsx`, `icon.tsx` (SF / Material symbols and icon buttons), `log-list.tsx` (day and placement rows, active label, the add plus), `reorder-list.tsx` (drag-and-drop rows with the screen-reader move actions and an optional trash icon per row), `detail-heading.tsx` and `name-fields.tsx` (inline rename and guarded name submission), `delete-action.tsx` (the shared native delete confirmation and the trash icon button on Programs rows), `name-form.tsx` (modal form shell, keyboard-aware), `theme-sheet.tsx` (the Light, Dark and System sheet). `src/hooks/use-focused-data.ts` reloads screen data on focus (pass a stable loader). `src/prescription.ts` prints "4 × 10" and its screen-reader wording.
- **Drag and drop:** `react-native-sortables` (`Sortable.Grid` with `customHandle`, a `Sortable.Handle` around each row's body, and `Sortable.Touchable` for the row tap and for the row trash icon, auto-scrolling inside an `Animated.ScrollView`), the only dependency added for step 6. The trash sits outside both the handle and the row's touchable, so tapping or holding it never opens or lifts the row. It needs no native code of its own, and its optional haptics stay off, so `react-native-haptic-feedback`, an optional dependency npm installs with it, is never loaded.
- `src/themes.ts` + `tailwind.config.js`: semantic colours (`bg-background`, `bg-tint`, `border-rule`, `text-muted`, `bg-accent`…) read CSS variables set with NativeWind `vars()`; the `ThemePalette` context gives native props (symbols, header) the same hex values. Spacing keys are pinned to px because NativeWind's rem is 14 px.
- **Tests** in `__tests__/`, run against real SQLite through Node's built-in `node:sqlite` (`test-utils/open-test-database.ts`). No SQL mocks.

## How steps are run

- One step at a time: do it, run `npx expo lint`, `npx tsc --noEmit`, `npx jest`, report with the manual check, stop with the diff uncommitted for review. A "go" commits that step on its own and starts the next.
- Code comments are one sentence. Claude keeps the dev server running and gives the owner the Expo Go QR code (owner, 27-12-2026).
- Branch `core-tracker`.

## Steps

Steps 4b–8 describe what was built then; the 27-12-2026 decisions above replace their bodyweight and exercise-identity parts.

**0. Baseline.** ✅

**1. Design from Astra.** ✅ `codex exec -m gpt-6-astra -s read-only` with the requirements above; output in `docs/design.md`.

**2. Test harness.** ✅ Jest 30 + `jest-expo`, `node:sqlite` helper.

**3. Schema + migration.** ✅ *Manual:* app boots with no error screen.

**4. Programs + active program.** ⚠️ unverified. *Tests:* create, rename, delete, blank names rejected, one active at a time, first program auto-active, delete blocked while a workout is in progress.
*Manual:* home shows "Build your first program."; create "Strength" (becomes active); add "Travel", set it active, restart, still active; delete Travel, home says "Choose a program to train."; dark mode follows the phone.

**4b. Exercise library.** ⚠️ unverified. *Tests:* seeded with 50–100 names, a v1 database upgrades and keeps its data, case-insensitive uniqueness.

**5. Training days.** `training-days.ts`, `program/[programId].tsx` (add, rename, reorder, delete), days listed on home. Tapping a program opens its details.
*Tests:* days scoped to their program, ordering and reordering, cascade with the program, deleting a day keeps its sessions.
*Manual:* add days to each program; they don't leak between programs.

**6. Exercises on a day and interaction touch-up.** Home day rows open the day editor. Tap a row to open it, or hold anywhere to reorder days and exercises. Tap a program or day title to rename it inline. Delete programs, days and exercises with the trash icon on their rows (Programs, Home, day screen) after a confirmation. Add with the plus below the last row. The exercise form suggests library names and existing program prescriptions (for example, “Squat · 5 × 5”), excluding placements already on this day. Save sets × reps and a note on one line. New names join the library. Name forms guard repeated submissions.
*Tests:* same name + sets + reps on two days → one row, separate program notes; different sets or reps → different row; another program → different row; editing sets/reps re-points the day and keeps the old history; unlink keeps the row; case and whitespace don't duplicate.
*Manual:* Verify tap, scroll, hold-and-drop, saved order on return, VoiceOver/TalkBack move actions and long names at large text sizes. Try inline rename by tapping the title, cancel, the red row trash icons on Programs, Home and a day, and rapid Create/Save taps. Tap and hold an exercise row's trash icon: it asks to remove that exercise and never opens or lifts the row, while holding the rest of the row still drags. Check that the plus sits below the last row on Programs, a program and a day, and below the empty line when there are none. Check that sets × reps and the note share one line, with the note wrapping below at large text. Try "Dips, 4, 10, @90%" on Day A, "Dips, 4, 10" on Day B, "Dips, 3, 12" on Day C, "Dips, 4, 10" in Program 2.

**7. Session logic and the Include body weight switch.** Migration v3 adds `workout_session.bodyWeight` and `exercise.includesBodyWeight`, and switches the flag on for existing exercises named Dips, Pull-Up, Chin-Up, Push-Up, Muscle-Up or Inverted Row (none has history yet). `exercises.ts` saves the switch with the exercise and refuses to change it once the exercise has saved sets. The exercise form shows the switch per design §5, the only UI in this step. `workout-sessions.ts` covers:
- start, which needs a body weight above 0 kg and creates nothing without one;
- save, edit and remove sets;
- skip an exercise (keeps saved sets) and undo the skip;
- the session note;
- skip the day;
- finish (unperformed exercises become skipped);
- one session in progress;
- `getSuggestedNextDay` (advances past completed and skipped, wraps);
- history newest first, with skips, notes and each session's body weight, shared across days using the same exercise, separate for another sets/reps variant or program.

*Tests:* each of those, plus a v2 database upgrading to v3 with its data kept, and the switch's defaults, sharing and lock.
*Manual:* a new Dips or Pull-Up shows the switch on and Squat shows it off; turning it on for "Ring Dips" survives reopening and shows on another day with the same exercise.

**8. Session screen. Done.** Home shows the Up next day and its exercises, with **Actions** (Skip day, Delete day) and **Start**, or Resume during a workout, in a footer that each day's screen shares (round 2, after the owner's phone check, 28-11-2026). Start and Skip day share the compact body-weight modal; `skipTrainingDay` records a day skipped without starting it, weight included, in one transaction. The session shows one exercise at a time with editable sets, a visible Skip exercise, program and session notes, history, skips and a finish summary as described in design §6. Older sessions with a null body weight omit the body-weight line and totals. A running workout protects its placements from removal and changes to name, sets or reps. Program notes remain editable.
*Tests:* a day skipped without starting keeps its weight, ends as skipped, adds nothing to exercise history and moves Up next on, also past a day without exercises; a blank, zero or garbage weight, a missing day or a workout in progress records nothing; a failure while ending the skip rolls back the new session.
*Manual:* start Day A, which won't start with the body weight empty; enter "82,5", do 5 sets of the 4x10 Dips with a note, skip the next exercise, finish; Day B shows those sets, the note and the 82.5 kg body weight; Day C's 3x12 Dips has no history; on Dips, 10 added at 82.5 body weight reads "Total 92.5 kg", and next time its history shows 92.5 kg total under that session's body weight; skip a day and home suggests the next one. Round 2: Home shows the program, Up next and its exercises, with Start at the bottom; Actions → Skip day asks for the weight and moves Up next on; Delete day can be cancelled; during a workout Home shows In progress and Resume, and Skip day there only confirms; another day's screen has the same footer; the weight field stays compact with kg to its right at 360 pt and the largest text size; Skip exercise is visible on the exercise page; VoiceOver and TalkBack read “Actions for Day A”, “Start Day A” and “Today's body weight in kilograms”.

**9. Rest timer.** Count-up in the "Today's sets" heading, from the last saved set.
*Tests:* elapsed seconds from the timestamp, never negative, formatting past 60 s.

**10. Themes. Done** (28-12-2026): Light, Dark and System from the three-dot menu on Home. Quieter look on every screen (29-12-2026), see design.md.
*Manual:* every screen in both themes; the choice survives a restart; System follows the phone.

**11. Export / import logic. Done.** `src/db/backup.ts`: export → import into another database → export again is identical; other files, another `schemaVersion`, damaged values and broken references are rejected with existing data untouched. Backups are not migrated, so the next schema migration must teach `parseBackup` to read version 4.

**12. Export / import screen. Done; export checked on a phone.** `src/app/backup.tsx`, from Home's menu. The file goes to Downloads, or through `expo-sharing` where that isn't possible; `File.pickFileAsync` from `expo-file-system` picks it, so `expo-document-picker` isn't needed.

**13. Cleanup.** Delete unused starter files (`explore.tsx`, `hint-row`, `web-badge`, `external-link`, `collapsible`, `app-tabs`, `animated-icon` if unused, `themed-*` and `Colors` in `constants/theme.ts`, tab icons, `reset-project`), update `README.md`.

## Not included

Web, lb units, rest-timer targets or alarms, charts (a progress dashboard was tried and dropped: history is enough; owner, 29-12-2026), cloud sync, import-merge, a full colour picker, screen-level UI tests.
