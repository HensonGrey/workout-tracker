import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Keyboard, ScrollView, type ScrollViewInstance, Text, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CalculatorButton } from '@/components/calculator';
import { showDialog } from '@/components/dialog';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon';
import { MoreMenu } from '@/components/more-menu';
import { FormKeyboardView } from '@/components/name-form';
import { NoteField } from '@/components/note-field';
import { WorkoutHistory } from '@/components/workout-history';
import { SetHeadings, WorkoutSet } from '@/components/workout-set';
import { WorkoutSessionStatus } from '@/db/entities';
import {
  type ExerciseHistoryEntry, finishWorkoutSession, getExerciseHistory, getWorkoutSession, saveSessionNote, saveSets,
  skipSessionExercise, skipWorkoutSession, undoSkipSessionExercise, type WorkoutSessionDetails, type WorkoutSessionExercise,
} from '@/db/workout-sessions';
import { useFocusedData } from '@/hooks/use-focused-data';
import { describePrescription, formatPrescription } from '@/prescription';
import { completedSets, firstMissing, initialRows, isUnfinished, readSet, type SetRow } from '@/set-rows';

export default function SessionScreen() {
  const router = useRouter();
  const sessionId = Number(useLocalSearchParams<{ sessionId: string }>().sessionId);
  const load = useCallback(async (db: SQLiteDatabase) => {
    const details = Number.isSafeInteger(sessionId) ? await getWorkoutSession(db, sessionId) : null;
    if (!details?.exercises.length || details.session.status !== WorkoutSessionStatus.InProgress) return null;
    return { details, histories: await Promise.all(details.exercises.map(({ id }) => getExerciseHistory(db, id))) };
  }, [sessionId]);
  const { data, reload } = useFocusedData(load);
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      {data ? <Workout key={sessionId} {...data} reload={reload} /> : data === null ? (
        <View className="p-5"><EmptyState title="No workout in progress here." actionLabel="Home" onAction={() => router.dismissTo('/')} /></View>
      ) : null}
    </SafeAreaView>
  );
}

type WorkoutProps = { details: WorkoutSessionDetails; histories: ExerciseHistoryEntry[][]; reload: () => Promise<void> };

/** The whole workout: one page per exercise, side by side. Sets and notes save as they are typed. */
function Workout({ details: { session, exercises }, histories, reload }: WorkoutProps) {
  const db = useSQLiteContext();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(0);
  const [rows, setRows] = useState(() => exercises.map((exercise, i) => initialRows(exercise, histories[i])));
  const [notes, setNotes] = useState(() => exercises.map((exercise) => exercise.sessionNote));
  // Counts the times Finish found missing sets; from the first one on, those are marked in red.
  const [checks, setChecks] = useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const exercise = exercises[index];
  const position = `Exercise ${index + 1} of ${exercises.length}`;
  const unfinished = exercises.flatMap((item, i) => item.skipped ? [] : rows[i].flatMap((row, set) => isUnfinished(row) ? `${item.name}, set ${set + 1}` : []));

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${position}, ${exercise.name}`);
  }, [position, exercise.name]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const allowExit = usePreventRemove(!leaving && (unfinished.length > 0 || busy), ({ repeat }) => {
    if (pending.current) return;
    showDialog({
      title: 'Leave unfinished sets?',
      message: `A set needs both kg and reps to be saved. Still missing something:\n${unfinished.join('\n')}`,
      cancel: 'Keep editing',
      action: 'Leave anyway',
      destructive: true,
      onConfirm: () => { setLeaving(true); repeat(); },
    });
  });

  function reportFailure(cause: unknown) {
    showDialog({ title: 'Could not save', message: (cause as Error).message });
  }

  async function write(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await task();
    } catch (cause) {
      reportFailure(cause);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function changeRows(page: number, next: SetRow[]) {
    const sets = completedSets(next);
    const changed = JSON.stringify(sets) !== JSON.stringify(completedSets(rows[page]));
    setRows(rows.map((current, i) => i === page ? next : current));
    if (changed) saveSets(db, session.id, exercises[page].id, sets).catch(reportFailure);
  }

  function changeNote(page: number, note: string) {
    setNotes(notes.map((current, i) => i === page ? note : current));
    saveSessionNote(db, session.id, exercises[page].id, note).catch(reportFailure);
  }

  function goTo(page: number) {
    if (page >= 0 && page < exercises.length) pager.current?.scrollTo({ x: page * width });
  }

  function skipExercise() {
    showDialog({
      title: `Skip ${exercise.name}?`,
      message: 'Its sets and note from today stay in history.',
      action: 'Skip exercise',
      onConfirm: () => void write(async () => {
        await skipSessionExercise(db, session.id, exercise.id);
        await reload();
        goTo(index + 1);
      }),
    });
  }

  function endWorkout(end: typeof finishWorkoutSession) {
    void write(async () => {
      // Saves everything once more, in case a save failed while typing.
      for (const [i, item] of exercises.entries()) await saveSets(db, session.id, item.id, completedSets(rows[i]));
      await end(db, session.id);
      setLeaving(true);
      allowExit();
      router.dismissTo('/');
    });
  }

  function skipDay() {
    showDialog({
      title: `Skip ${session.dayName}?`,
      message: 'Your saved work stays in history. The next day moves up.',
      action: 'Skip day',
      onConfirm: () => endWorkout(skipWorkoutSession),
    });
  }

  /** Ends the workout, or shows the first exercise with a set that is neither entered nor skipped. */
  function finish() {
    const missing = firstMissing(exercises, rows);
    if (missing < 0) {
      endWorkout(finishWorkoutSession);
      return;
    }
    setChecks(checks + 1);
    goTo(missing);
    AccessibilityInfo.announceForAccessibility(`${exercises[missing].name}: enter the missing sets or skip them.`);
  }

  function skipMissing(page: number) {
    const done = rows[page].filter(readSet);
    const next = () => goTo(firstMissing(exercises.map((item, i) => i === page ? { skipped: 1 } : item), rows));
    if (done.length) {
      changeRows(page, done);
      next();
      return;
    }
    void write(async () => {
      await skipSessionExercise(db, session.id, exercises[page].id);
      await reload();
      next();
    });
  }

  return (
    <FormKeyboardView liftFooter>
      <Stack.Screen options={{
        // Screen readers change exercise here, as the swipe is hard to reach for them.
        headerTitle: () => (
          <View accessible accessibilityRole="adjustable" accessibilityLabel="Exercise" accessibilityValue={{ text: `${position}, ${exercise.name}` }}
            accessibilityActions={[{ name: 'increment', label: 'Next exercise' }, { name: 'decrement', label: 'Previous exercise' }]}
            onAccessibilityAction={({ nativeEvent }) => goTo(index + (nativeEvent.actionName === 'increment' ? 1 : -1))}>
            <Text className="text-meta tabular-nums text-muted">{index + 1} of {exercises.length}</Text>
          </View>
        ),
        headerRight: () => (
          <View className="flex-row">
            <CalculatorButton />
            <MoreMenu title={session.dayName} disabled={busy} actions={[{ label: 'Skip day', onPress: skipDay }]} />
          </View>
        ),
      }} />
      <ScrollView ref={pager} horizontal pagingEnabled className="flex-1" showsHorizontalScrollIndicator={false}
        keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          const page = Math.round(nativeEvent.contentOffset.x / width);
          setIndex(Math.min(Math.max(page, 0), exercises.length - 1));
        }}>
        {exercises.map((item, i) => (
          <View key={item.id} style={{ width }} aria-hidden={i !== index}>
            <ExercisePage exercise={item} history={histories[i]} rows={rows[i]} note={notes[i]} busy={busy} checks={checks}
              onChangeRows={(next) => changeRows(i, next)} onChangeNote={(note) => changeNote(i, note)}
              onSkipMissing={() => skipMissing(i)}
              onUndoSkip={() => void write(async () => {
                await undoSkipSessionExercise(db, session.id, item.id);
                await reload();
              })} />
          </View>
        ))}
      </ScrollView>
      <View className="w-full max-w-[640px] flex-row flex-wrap justify-between gap-2 self-center bg-background px-1 py-2">
        {keyboardOpen ? <Button label="Done" accessibilityLabel="Dismiss keyboard" variant="text" onPress={Keyboard.dismiss} /> : (
          <>
            {exercise.skipped ? null : (
              <Button label="Skip" accessibilityLabel={`Skip ${exercise.name}`} variant="text" disabled={busy} onPress={skipExercise} />
            )}
            <View className="ml-auto">
              <Button label="Finish" accessibilityLabel="Finish workout" variant="textAccent" disabled={busy} onPress={finish} />
            </View>
          </>
        )}
      </View>
    </FormKeyboardView>
  );
}

type ExercisePageProps = {
  exercise: WorkoutSessionExercise;
  history: ExerciseHistoryEntry[];
  rows: SetRow[];
  note: string;
  busy: boolean;
  checks: number;
  onChangeRows: (rows: SetRow[]) => void;
  onChangeNote: (note: string) => void;
  onSkipMissing: () => void;
  onUndoSkip: () => void;
};

function ExercisePage({ exercise, history, rows, note, busy, checks, onChangeRows, onChangeNote, onSkipMissing, onUndoSkip }: ExercisePageProps) {
  const { fontScale } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);
  const missing = checks > 0 && !exercise.skipped && rows.some((row) => !readSet(row));

  // The sets are at the top, so a page scrolled down to history comes back to what is missing.
  useEffect(() => {
    if (checks) scroll.current?.scrollTo({ y: 0 });
  }, [checks]);

  function removeLastSet() {
    const set = readSet(rows[rows.length - 1]);
    const remove = () => onChangeRows(rows.slice(0, -1));
    if (!set) remove();
    else showDialog({
      title: `Remove set ${rows.length}?`, message: `${set.weight} kg × ${set.reps}`, action: 'Remove set', destructive: true, onConfirm: remove,
    });
  }

  return (
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerClassName="w-full max-w-[640px] grow self-center pt-2">
      {/* The note moves below the name when large text leaves no room beside it. */}
      <View className={`gap-3 px-5 ${fontScale > 1.3 ? '' : 'flex-row items-start'}`}>
        <View className={fontScale > 1.3 ? '' : 'flex-1'}>
          <Text accessibilityRole="header" className="text-heading font-semibold text-text">{exercise.name}</Text>
          <Text accessibilityLabel={[describePrescription(exercise), exercise.notes].filter(Boolean).join(', ')} className="mt-1 text-body text-muted">
            {[formatPrescription(exercise), exercise.notes].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <NoteField value={note} disabled={busy} onChange={onChangeNote} />
      </View>
      <View className="mt-4 px-5">
        {exercise.skipped ? (
          <View className="flex-row flex-wrap items-center justify-between gap-3">
            <Text accessibilityRole="header" className="text-row font-semibold text-text">Exercise skipped</Text>
            <Button label="Undo skip" variant="secondary" disabled={busy} onPress={onUndoSkip} />
          </View>
        ) : (
          <View>
            {rows.length ? <SetHeadings /> : null}
            {rows.map((row, i) => (
              <WorkoutSet key={row.key} rows={rows} index={i} disabled={busy} check={checks > 0}
                onChange={(next) => onChangeRows(rows.map((current, at) => at === i ? next : current))} />
            ))}
            {missing ? (
              <View className="mt-2 flex-row flex-wrap items-center justify-between gap-2">
                <Text accessibilityRole="alert" className="shrink text-meta text-danger">Enter these or skip them.</Text>
                <Button label={rows.some(readSet) ? 'Skip these sets' : 'Skip exercise'} variant="secondary" disabled={busy} onPress={onSkipMissing} />
              </View>
            ) : null}
            <View className="flex-row justify-end">
              {rows.length ? <IconButton name="minus" label="Remove the last set" disabled={busy} onPress={removeLastSet} /> : null}
              <IconButton name="add" label="Add set" disabled={busy}
                onPress={() => onChangeRows([...rows, { key: Math.max(-1, ...rows.map((row) => row.key)) + 1, weight: '', reps: '' }])} />
            </View>
          </View>
        )}
      </View>
      <WorkoutHistory history={history} />
    </ScrollView>
  );
}
