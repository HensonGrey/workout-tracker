import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CalculatorButton } from '@/components/calculator';
import { DayActions, DayFooter } from '@/components/day-footer';
import { confirmDelete } from '@/components/delete-action';
import { DetailHeading } from '@/components/detail-heading';
import { showDialog } from '@/components/dialog';
import { EmptyState } from '@/components/empty-state';
import { AddButton } from '@/components/log-list';
import { FormKeyboardView } from '@/components/name-form';
import { ReorderList } from '@/components/reorder-list';
import { listDayExercises, removeExerciseFromDay, reorderDayExercises, WORKOUT_EXERCISE_LOCK } from '@/db/exercises';
import { getTrainingDay, renameTrainingDay } from '@/db/training-days';
import { getSessionInProgress } from '@/db/workout-sessions';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { useFocusedData } from '@/hooks/use-focused-data';
import { describePrescription, formatPrescription } from '@/prescription';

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
  const disabled = busy || renaming;
  const day = data?.day;
  const exercises = data?.exercises ?? [];

  function openExerciseForm(exerciseId?: number) {
    if (disabled) return;
    const trainingDayId = String(dayId);
    router.push({
      pathname: '/edit-exercise',
      params: exerciseId === undefined ? { trainingDayId } : { trainingDayId, exerciseId: String(exerciseId) },
    });
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{
        title: 'Day',
        headerRight: () => (
          <View className="flex-row">
            <CalculatorButton />
            {data ? <DayActions dayId={dayId} name={data.day.name} running={data.running} disabled={disabled} update={update}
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
                  editing={renaming}
                  disabled={busy}
                  onEdit={setRenaming}
                  onSave={async (name) => {
                    await renameTrainingDay(db, dayId, name);
                    await reload();
                  }}
                />
                {exercises.length > 1 ? <Text className="pb-2 text-meta text-muted">Hold and drag to reorder.</Text> : null}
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
                onOpen={(exercise) => openExerciseForm(exercise.id)}
                onReorder={(ids) => update('Could not reorder the exercises', () => reorderDayExercises(db, dayId, ids))}
                getRemoveLabel={(exercise) => `Remove ${exercise.name} from ${day.name}`}
                onRemove={(exercise) => data?.running?.trainingDayId === dayId
                  ? showDialog({ title: `Can’t remove ${exercise.name} now`, message: WORKOUT_EXERCISE_LOCK })
                  : confirmDelete({
                    title: `Remove ${exercise.name}?`,
                    consequence: `This removes it from ${day.name}. Its past workouts stay in history.`,
                    action: 'Remove exercise',
                    onConfirm: () => update('Could not remove the exercise', () => removeExerciseFromDay(db, dayId, exercise.id)),
                  })}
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
      {data && !renaming ? (
        <DayFooter dayId={dayId} name={data.day.name} hasExercises={exercises.length > 0} running={data.running}
          disabled={busy} />
      ) : null}
    </SafeAreaView>
  );
}
