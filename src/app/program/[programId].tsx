import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon';
import { ActiveLabel, AddFooter, RuledRow } from '@/components/log-list';
import { MoreMenu } from '@/components/more-menu';
import { ReorderList } from '@/components/reorder-list';
import type { TrainingDay } from '@/db/entities';
import { getProgram } from '@/db/programs';
import { deleteTrainingDay, listTrainingDays, reorderTrainingDays } from '@/db/training-days';
import { useFocusedData } from '@/hooks/use-focused-data';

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
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const [busy, setBusy] = useState(false);
  // State lags a render behind, so the ref is what stops a second write starting in the same frame.
  const busyRef = useRef(false);

  function editProgram() {
    if (busyRef.current) return;
    router.push({ pathname: '/edit-program', params: { programId: String(programId) } });
  }

  function editDay(params: { programId: string } | { trainingDayId: string }) {
    if (busyRef.current) return;
    router.push({ pathname: '/edit-day', params });
  }

  function addDay() {
    editDay({ programId: String(programId) });
  }

  function openDay(dayId: number) {
    if (busyRef.current) return;
    router.push({ pathname: '/day/[dayId]', params: { dayId: String(dayId) } });
  }

  async function updateDays(update: () => Promise<void>, errorTitle: string) {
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

  function reorderDays(dayIds: number[]) {
    return updateDays(() => reorderTrainingDays(db, programId, dayIds), 'Could not reorder the days');
  }

  function confirmDeleteDay(day: TrainingDay) {
    if (busyRef.current) return;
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
          <IconButton label="Edit program" name="edit" disabled={busy} onPress={editProgram} />
        ) : undefined,
      }} />
      <Animated.ScrollView ref={scrollRef}>
        <View className="w-full max-w-[640px] self-center px-5 pb-6">
          {program ? (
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
          ) : null}
          {data === null ? (
            <EmptyState
              title="Program not found."
              actionLabel="View programs"
              icon="arrow"
              onAction={() => router.dismissTo('/programs')}
            />
          ) : null}
          {data && !days.length ? (
            <EmptyState
              title="Add your first training day."
              message="Give each day in your rotation a name."
              actionLabel="Add day"
              icon="add"
              onAction={addDay}
            />
          ) : null}
          {days.length ? (
            <ReorderList
              items={days}
              getId={(day) => day.id}
              getName={(day) => day.name}
              scrollRef={scrollRef}
              disabled={busy}
              onReorder={reorderDays}
              renderRow={(day, { index, handle, reorderActions }) => (
                <RuledRow
                  index={index}
                  name={day.name}
                  chevron
                  accessibilityHint="Opens the day and its exercises"
                  disabled={busy}
                  onPress={() => openDay(day.id)}
                  {...reorderActions}>
                  <MoreMenu
                    title={day.name}
                    disabled={busy}
                    actions={[
                      { label: 'Rename', onPress: () => editDay({ trainingDayId: String(day.id) }) },
                      { label: 'Delete', destructive: true, onPress: () => confirmDeleteDay(day) },
                    ]}
                  />
                  {handle}
                </RuledRow>
              )}
            />
          ) : null}
        </View>
      </Animated.ScrollView>
      {days.length ? <AddFooter label="Add day" disabled={busy} onPress={addDay} /> : null}
    </SafeAreaView>
  );
}
