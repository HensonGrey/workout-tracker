import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CalculatorButton } from '@/components/calculator';
import { DayActions, DayFooter } from '@/components/day-footer';
import { DetailHeading } from '@/components/detail-heading';
import { showDialog } from '@/components/dialog';
import { EmptyState } from '@/components/empty-state';
import { AddButton, ListHint } from '@/components/log-list';
import { FormKeyboardView } from '@/components/name-form';
import { ReorderList } from '@/components/reorder-list';
import { type DraftExercise, listDayExercises, saveDayExercises, WORKOUT_EXERCISE_LOCK } from '@/db/exercises';
import { getTrainingDay, renameTrainingDay } from '@/db/training-days';
import { getSessionInProgress } from '@/db/workout-sessions';
import { setExerciseForm } from '@/exercise-form';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { useFocusedData } from '@/hooks/use-focused-data';
import { describePrescription, formatCount, formatPrescription } from '@/prescription';

export default function DayEditorScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { dayId: dayIdParam } = useLocalSearchParams<{ dayId: string }>();
  const dayId = Number(dayIdParam);
  const load = useCallback(async (database: SQLiteDatabase) => {
    if (!Number.isSafeInteger(dayId) || dayId < 1) return null;
    const day = await getTrainingDay(database, dayId);
    if (!day) return null;
    const [exercises, running] = await Promise.all([listDayExercises(database, dayId), getSessionInProgress(database)]);
    return { day, exercises, running };
  }, [dayId]);
  const { data, reload } = useFocusedData(load);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const { busy, update } = useDetailUpdate(reload);
  const [renaming, setRenaming] = useState(false);
  // Edits wait here until Save; null while the day is as stored.
  const [draft, setDraft] = useState<DraftExercise[] | null>(null);
  const disabled = busy || renaming;
  const day = data?.day;
  const exercises: DraftExercise[] = draft ?? data?.exercises ?? [];
  const isRunning = !!data && data.running?.trainingDayId === dayId;

  usePreventRemove(!!draft, ({ repeat }) => {
    showDialog({
      title: 'Discard your changes?',
      message: `The changes to ${day?.name} are not saved.`,
      cancel: 'Keep editing',
      action: 'Discard',
      destructive: true,
      onConfirm: () => { setDraft(null); repeat(); },
    });
  });

  function openExerciseForm(exercise?: DraftExercise) {
    if (disabled) return;
    setExerciseForm({
      exercise,
      others: exercises.filter((item) => item !== exercise),
      nameLocked: isRunning && !!data?.exercises.some((item) => item.id === exercise?.id),
      onSave: (saved) => setDraft(exercise ? exercises.map((item) => item === exercise ? saved : item) : [...exercises, saved]),
    });
    router.push('/edit-exercise');
  }

  function removeExercise(exercise: DraftExercise) {
    if (isRunning && data?.exercises.some((item) => item.id === exercise.id)) {
      showDialog({ title: `Can’t remove ${exercise.name} now`, message: WORKOUT_EXERCISE_LOCK });
    } else setDraft(exercises.filter((item) => item !== exercise));
  }

  function saveDraft() {
    void update('Could not save the day', async () => {
      await saveDayExercises(db, dayId, exercises);
      // Read back before the draft goes, so the list never flashes the old exercises.
      await reload();
      setDraft(null);
    });
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{
        title: 'Day',
        headerRight: () => (
          <View className="flex-row">
            <CalculatorButton />
            {data ? <DayActions dayId={dayId} name={data.day.name} running={data.running} disabled={disabled || !!draft} update={update}
              afterDelete={() => router.dismissTo({
                pathname: '/program/[programId]', params: { programId: String(data.day.programId) },
              })} /> : null}
          </View>
        ),
      }} />
      <FormKeyboardView>
        <Animated.ScrollView ref={scrollRef} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          <View className="w-full max-w-[640px] self-center px-5 pb-6">
            {day ? (
              <View className="items-start pt-2">
                <DetailHeading
                  kind="day"
                  name={day.name}
                  detail={`${formatCount(exercises.length, 'exercise')} · ${formatCount(exercises.reduce((sum, { sets }) => sum + sets, 0), 'set')}`}
                  editing={renaming}
                  disabled={busy}
                  onEdit={setRenaming}
                  onSave={async (name) => {
                    await renameTrainingDay(db, dayId, name);
                    await reload();
                  }}
                />
                <ListHint count={exercises.length} />
              </View>
            ) : null}
            {data === null ? (
              <EmptyState
                title="Training day not found."
                actionLabel="View programs"
                icon="arrow"
                onAction={() => router.dismissTo('/programs')}
              />
            ) : null}
            {day && exercises.length ? (
              <ReorderList
                items={exercises}
                getDetail={(item) => [formatPrescription(item), item.notes.trim()].filter(Boolean).join(' · ')}
                getLabel={(item) => [item.name, describePrescription(item), item.notes.trim()].filter(Boolean).join(', ')}
                scrollRef={scrollRef}
                disabled={disabled}
                openHint="Edits the exercise"
                onOpen={openExerciseForm}
                onReorder={(ids) => setDraft(ids.map((id) => exercises.find((item) => item.id === id)!))}
                getRemoveLabel={(exercise) => `Remove ${exercise.name} from ${day.name}`}
                onRemove={removeExercise}
              />
            ) : null}
            {data ? (
              <AddButton
                label="Add exercise"
                emptyText={exercises.length ? undefined : 'No exercises yet.'}
                disabled={disabled}
                onPress={() => openExerciseForm()}
              />
            ) : null}
          </View>
        </Animated.ScrollView>
      </FormKeyboardView>
      {draft ? (
        <View className="w-full max-w-[640px] self-center bg-background px-5 py-3">
          <Button label="Save changes" disabled={disabled} onPress={saveDraft} />
        </View>
      ) : data && !renaming ? (
        <DayFooter dayId={dayId} name={data.day.name} hasExercises={exercises.length > 0} running={data.running}
          disabled={busy} />
      ) : null}
    </SafeAreaView>
  );
}
