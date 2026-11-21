import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { MoreMenu } from '@/components/more-menu';
import type { TrainingDay } from '@/db/entities';
import { getProgram } from '@/db/programs';
import { deleteTrainingDay, listTrainingDays, moveTrainingDay } from '@/db/training-days';
import { useFocusedData } from '@/hooks/use-focused-data';

// SQLite's move transaction is shared by screens using the same database connection.
const dayUpdatesInProgress = new WeakSet<SQLiteDatabase>();

export default function ProgramDetailScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { programId: programIdParam } = useLocalSearchParams<{ programId: string }>();
  const programId = Number(programIdParam);
  const load = useCallback(async (database: SQLiteDatabase) => {
    if (!Number.isSafeInteger(programId) || programId < 1) return null;
    const program = await getProgram(database, programId);
    return program ? { program, days: await listTrainingDays(database, programId) } : null;
  }, [programId]);
  const { data, reload } = useFocusedData(load);
  const [updatingDays, setUpdatingDays] = useState(false);

  function editProgram() {
    if (dayUpdatesInProgress.has(db)) return;
    router.push({ pathname: '/edit-program', params: { programId: String(programId) } });
  }

  function editDay(params: { programId: string } | { trainingDayId: string }) {
    if (dayUpdatesInProgress.has(db)) return;
    router.push({ pathname: '/edit-day', params });
  }

  function addDay() {
    editDay({ programId: String(programId) });
  }

  async function updateDays(update: () => Promise<void>, errorTitle: string) {
    if (dayUpdatesInProgress.has(db)) return;
    dayUpdatesInProgress.add(db);
    setUpdatingDays(true);
    try {
      await update();
      await reload();
    } catch (error) {
      Alert.alert(errorTitle, (error as Error).message);
    } finally {
      dayUpdatesInProgress.delete(db);
      setUpdatingDays(false);
    }
  }

  function moveDay(dayId: number, direction: 'up' | 'down') {
    return updateDays(() => moveTrainingDay(db, dayId, direction), 'Could not move the day');
  }

  function confirmDeleteDay(day: TrainingDay) {
    if (dayUpdatesInProgress.has(db)) return;
    Alert.alert(`Delete ${day.name}?`, 'This removes the day from the program. Its past workouts stay in history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete day',
        style: 'destructive',
        onPress: () => updateDays(() => deleteTrainingDay(db, day.id), 'Could not delete the day'),
      },
    ]);
  }

  const program = data?.program;
  const days = data?.days ?? [];

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen
        options={{
          title: program?.name ?? 'Program',
          headerRight: program ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: updatingDays }}
              disabled={updatingDays}
              onPress={editProgram}
              className="min-h-12 min-w-12 items-center justify-center rounded-lg px-2 active:bg-surface">
              <Text className={updatingDays ? 'text-[17px] text-text-muted' : 'text-[17px] text-text underline'}>
                Edit
              </Text>
            </Pressable>
          ) : undefined,
        }}
      />

      <FlatList
        data={days}
        keyExtractor={(day) => String(day.id)}
        contentContainerClassName="px-4"
        ListHeaderComponent={program?.isActive ? (
          <Text className="pt-4 text-sm font-semibold text-success">Active program</Text>
        ) : undefined}
        ListEmptyComponent={data === null ? (
          <EmptyState
            title="Program not found."
            actionLabel="View programs"
            onAction={() => router.dismissTo('/programs')}
          />
        ) : data ? (
          <EmptyState title="Add your first training day." actionLabel="Add day" onAction={addDay} />
        ) : undefined}
        renderItem={({ item: day, index }) => (
          <View className="min-h-16 flex-row items-center gap-3 border-b border-border py-3">
            <Text className="text-sm tabular-nums text-text-muted">{index + 1}</Text>
            <Text className="flex-1 text-lg font-semibold text-text">{day.name}</Text>
            <MoreMenu
              accessibilityLabel={`More actions for ${day.name}`}
              disabled={updatingDays}
              actions={[
                { label: 'Rename', onPress: () => editDay({ trainingDayId: String(day.id) }) },
                { label: 'Move up', disabled: index === 0, onPress: () => moveDay(day.id, 'up') },
                { label: 'Move down', disabled: index === days.length - 1, onPress: () => moveDay(day.id, 'down') },
                { label: 'Delete', destructive: true, onPress: () => confirmDeleteDay(day) },
              ]}
            />
          </View>
        )}
      />

      {days.length ? (
        <View className="border-t border-border bg-background p-4">
          <Button label="+ Day" disabled={updatingDays} onPress={addDay} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
