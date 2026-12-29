import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { confirmDelete, dayDeletion } from '@/components/delete-action';
import { DetailHeading } from '@/components/detail-heading';
import { EmptyState } from '@/components/empty-state';
import { AddButton, ListHint } from '@/components/log-list';
import { FormKeyboardView } from '@/components/name-form';
import { ReorderList } from '@/components/reorder-list';
import { listDayExercises } from '@/db/exercises';
import { getProgram, renameProgram, setActiveProgram } from '@/db/programs';
import { deleteTrainingDay, listTrainingDays, reorderTrainingDays } from '@/db/training-days';
import { getSessionInProgress, getSuggestedNextDay } from '@/db/workout-sessions';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { useFocusedData } from '@/hooks/use-focused-data';
import { formatCount } from '@/prescription';

export default function ProgramDetailScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { programId: programIdParam } = useLocalSearchParams<{ programId: string }>();
  const programId = Number(programIdParam);
  const load = useCallback(async (database: SQLiteDatabase) => {
    if (!Number.isSafeInteger(programId) || programId < 1) return null;
    const program = await getProgram(database, programId);
    if (!program) return null;
    const [stored, next, running] = await Promise.all([
      listTrainingDays(database, programId), getSuggestedNextDay(database, programId), getSessionInProgress(database),
    ]);
    const days = await Promise.all(stored.map(async (day) => ({ ...day, exercises: await listDayExercises(database, day.id) })));
    return { program, days, next, running };
  }, [programId]);
  const { data, reload } = useFocusedData(load);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const { busy, update } = useDetailUpdate(reload);
  const [renaming, setRenaming] = useState(false);
  const disabled = busy || renaming;
  const program = data?.program;
  const days = data?.days ?? [];

  function addDay() {
    if (disabled) return;
    router.push({ pathname: '/edit-day', params: { programId: String(programId) } });
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{ title: 'Program' }} />
      <FormKeyboardView>
        <Animated.ScrollView ref={scrollRef} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          <View className="w-full max-w-[640px] self-center px-5 pb-6">
            {program ? (
              <View className="items-start pt-2">
                <DetailHeading
                  kind="program"
                  name={program.name}
                  detail={[formatCount(days.length, 'day'), program.isActive ? 'Active' : ''].filter(Boolean).join(' · ')}
                  editing={renaming}
                  disabled={busy}
                  onEdit={setRenaming}
                  onSave={async (name) => {
                    await renameProgram(db, programId, name);
                    await reload();
                  }}
                />
                {program.isActive ? null : (
                  <View className="pb-4">
                    <Button
                      label="Set active"
                      variant="secondary"
                      disabled={disabled}
                      onPress={() => update('Could not set the active program', () => setActiveProgram(db, programId))}
                    />
                  </View>
                )}
                <ListHint count={days.length} />
              </View>
            ) : null}
            {data === null ? (
              <EmptyState
                title="Program not found."
                actionLabel="View programs"
                icon="arrow"
                onAction={() => router.dismissTo('/programs')}
              />
            ) : null}
            {days.length ? (
              <ReorderList
                items={days}
                scrollRef={scrollRef}
                disabled={disabled}
                getDetail={(day) => day.exercises.map((exercise) => exercise.name).join(', ') || 'No exercises yet'}
                getMark={(day) => {
                  if (data?.running?.trainingDayId === day.id) return 'In progress';
                  return program?.isActive && !data?.running && data?.next?.id === day.id ? 'Up next' : undefined;
                }}
                getLabel={(day) => `${day.name}, ${formatCount(day.exercises.length, 'exercise')}`}
                getRemoveLabel={(day) => `Delete ${day.name}`}
                onRemove={(day) => confirmDelete({
                  ...dayDeletion(day.name),
                  onConfirm: () => update('Could not delete the day', () => deleteTrainingDay(db, day.id)),
                })}
                openHint="Opens the day and its exercises"
                onOpen={(day) => router.push({ pathname: '/day/[dayId]', params: { dayId: String(day.id) } })}
                onReorder={(ids) => update('Could not reorder the days', () => reorderTrainingDays(db, programId, ids))}
              />
            ) : null}
            {data ? (
              <AddButton
                label="Add day"
                emptyText={days.length ? undefined : 'No training days yet.'}
                disabled={disabled}
                onPress={addDay}
              />
            ) : null}
          </View>
        </Animated.ScrollView>
      </FormKeyboardView>
    </SafeAreaView>
  );
}
