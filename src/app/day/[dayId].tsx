import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { AddFooter, RuledRow } from '@/components/log-list';
import { MoreMenu } from '@/components/more-menu';
import { ReorderList } from '@/components/reorder-list';
import { type DayExercise, listDayExercises, removeExerciseFromDay, reorderDayExercises } from '@/db/exercises';
import { getTrainingDay } from '@/db/training-days';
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
    return day ? { day, exercises: await listDayExercises(database, dayId) } : null;
  }, [dayId]);
  const { data, reload } = useFocusedData(load);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const [busy, setBusy] = useState(false);
  // State lags a render behind, so the ref is what stops a second write starting in the same frame.
  const busyRef = useRef(false);

  function openExerciseForm(exerciseId?: number) {
    if (busyRef.current) return;
    const trainingDayId = String(dayId);
    router.push({
      pathname: '/edit-exercise',
      params: exerciseId === undefined ? { trainingDayId } : { trainingDayId, exerciseId: String(exerciseId) },
    });
  }

  async function updateExercises(update: () => Promise<void>, errorTitle: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await update();
    } catch (error) {
      Alert.alert(errorTitle, (error as Error).message);
    }
    try {
      // Reloads after a failure too, so a dropped order that wasn't saved moves back.
      await reload();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function reorderExercises(exerciseIds: number[]) {
    return updateExercises(() => reorderDayExercises(db, dayId, exerciseIds), 'Could not reorder the exercises');
  }

  function confirmRemoveExercise(exercise: DayExercise, dayName: string) {
    if (busyRef.current) return;
    Alert.alert(`Remove ${exercise.name}?`, `This removes it from ${dayName}. Its past workouts stay in history.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove exercise',
        style: 'destructive',
        onPress: () => updateExercises(
          () => removeExerciseFromDay(db, dayId, exercise.id),
          'Could not remove the exercise',
        ),
      },
    ]);
  }

  const day = data?.day;
  const exercises = data?.exercises ?? [];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{ title: 'Day' }} />
      <Animated.ScrollView ref={scrollRef}>
        <View className="w-full max-w-[640px] self-center px-5 pb-6">
          {day ? (
            <View className="items-start pt-2">
              <Text accessibilityRole="header" className="mb-6 mt-2 text-display font-bold tracking-tight text-text">
                {day.name}
              </Text>
              {exercises.length ? (
                <View className="w-full border-b border-rule pb-3">
                  <Text accessibilityRole="header" className="text-row font-semibold text-text">Exercises</Text>
                </View>
              ) : null}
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
          {data && !exercises.length ? (
            <EmptyState
              title="No exercises in this day."
              actionLabel="Add exercise"
              icon="add"
              onAction={() => openExerciseForm()}
            />
          ) : null}
          {day && exercises.length ? (
            <ReorderList
              items={exercises}
              getId={(exercise) => exercise.id}
              getName={(exercise) => exercise.name}
              scrollRef={scrollRef}
              disabled={busy}
              onReorder={reorderExercises}
              renderRow={(exercise, { index, handle, reorderActions }) => {
                const note = exercise.notes.trim();
                return (
                  <RuledRow
                    index={index}
                    name={exercise.name}
                    detail={note ? `${formatPrescription(exercise)} · ${note}` : formatPrescription(exercise)}
                    accessibilityLabel={[exercise.name, describePrescription(exercise), note].filter(Boolean).join(', ')}
                    accessibilityHint="Edits the exercise"
                    disabled={busy}
                    onPress={() => openExerciseForm(exercise.id)}
                    {...reorderActions}>
                    <MoreMenu
                      title={exercise.name}
                      disabled={busy}
                      actions={[
                        { label: 'Remove', destructive: true, onPress: () => confirmRemoveExercise(exercise, day.name) },
                      ]}
                    />
                    {handle}
                  </RuledRow>
                );
              }}
            />
          ) : null}
        </View>
      </Animated.ScrollView>
      {exercises.length ? <AddFooter label="Add exercise" disabled={busy} onPress={() => openExerciseForm()} /> : null}
    </SafeAreaView>
  );
}
