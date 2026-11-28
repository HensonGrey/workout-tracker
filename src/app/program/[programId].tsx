import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { DetailHeading } from '@/components/detail-heading';
import { EmptyState } from '@/components/empty-state';
import { ActiveLabel, AddButton } from '@/components/log-list';
import { FormKeyboardView } from '@/components/name-form';
import { ReorderList } from '@/components/reorder-list';
import { getProgram, renameProgram, setActiveProgram } from '@/db/programs';
import { listTrainingDays, reorderTrainingDays } from '@/db/training-days';
import { useDetailUpdate } from '@/hooks/use-detail-update';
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
                {program.isActive ? <ActiveLabel /> : (
                  <Button
                    label="Set active"
                    variant="secondary"
                    disabled={disabled}
                    onPress={() => update('Could not set the active program', () => setActiveProgram(db, programId))}
                  />
                )}
                <DetailHeading
                  kind="program"
                  name={program.name}
                  editing={renaming}
                  disabled={busy}
                  onEdit={setRenaming}
                  onSave={async (name) => {
                    await renameProgram(db, programId, name);
                    await reload();
                  }}
                />
                {days.length ? (
                  <View className="w-full gap-1 border-b border-rule pb-3">
                    <Text accessibilityRole="header" className="text-row font-semibold text-text">Training days</Text>
                    {days.length > 1 ? <Text className="text-meta text-muted">Hold and drag to reorder.</Text> : null}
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
            {days.length ? (
              <ReorderList
                items={days}
                scrollRef={scrollRef}
                disabled={disabled}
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
