import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon';
import { ActiveLabel, AddFooter, DayRow } from '@/components/log-list';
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
      <Stack.Screen options={{
        title: 'Program',
        headerRight: program ? () => (
          <IconButton label="Edit program" name="edit" disabled={updatingDays} onPress={editProgram} />
        ) : undefined,
      }} />
      <FlatList
        data={days}
        keyExtractor={(day) => String(day.id)}
        contentContainerClassName="w-full max-w-[640px] self-center px-5 pb-6"
        ListHeaderComponent={program ? (
          <View className="items-start pt-2">
            {program.isActive ? <ActiveLabel /> : null}
            <Text accessibilityRole="header" className="mb-6 mt-2 text-display font-bold tracking-tight text-text">
              {program.name}
            </Text>
            {days.length ? (
              <View className="w-full border-b border-rule pb-3">
                <Text accessibilityRole="header" className="text-row font-semibold text-text">Training days</Text>
              </View>
            ) : null}
          </View>
        ) : undefined}
        ListEmptyComponent={data === null ? (
          <EmptyState
            title="Program not found."
            actionLabel="View programs"
            icon="arrow"
            onAction={() => router.dismissTo('/programs')}
          />
        ) : data ? (
          <EmptyState
            title="Add your first training day."
            message="Give each day in your rotation a name."
            actionLabel="Add day"
            icon="add"
            onAction={addDay}
          />
        ) : undefined}
        renderItem={({ item: day, index }) => (
          <DayRow name={day.name} index={index}>
            <MoreMenu
              title={day.name}
              disabled={updatingDays}
              actions={[
                { label: 'Rename', onPress: () => editDay({ trainingDayId: String(day.id) }) },
                { label: 'Move up', disabled: index === 0, onPress: () => moveDay(day.id, 'up') },
                { label: 'Move down', disabled: index === days.length - 1, onPress: () => moveDay(day.id, 'down') },
                { label: 'Delete', destructive: true, onPress: () => confirmDeleteDay(day) },
              ]}
            />
          </DayRow>
        )}
      />
      {days.length ? <AddFooter label="Add day" disabled={updatingDays} onPress={addDay} /> : null}
    </SafeAreaView>
  );
}
