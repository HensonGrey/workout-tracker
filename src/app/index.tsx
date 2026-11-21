import { Stack, useRouter } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { getActiveProgram, listPrograms } from '@/db/programs';
import { listTrainingDays } from '@/db/training-days';
import { useFocusedData } from '@/hooks/use-focused-data';

async function loadHome(db: SQLiteDatabase) {
  const [programs, activeProgram] = await Promise.all([listPrograms(db), getActiveProgram(db)]);
  const days = activeProgram ? await listTrainingDays(db, activeProgram.id) : [];
  return { hasPrograms: programs.length > 0, activeProgram, days };
}

export default function HomeScreen() {
  const router = useRouter();
  const { data } = useFocusedData(loadHome);
  const activeProgram = data?.activeProgram;

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen
        options={{
          title: 'Workout',
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/programs')}
              className="min-h-12 justify-center px-2">
              <Text className="text-[17px] text-text underline">Programs</Text>
            </Pressable>
          ),
        }}
      />

      <ScrollView className="flex-1" contentContainerClassName="px-4 py-6 gap-6">
        {data && !data.hasPrograms ? (
          <EmptyState
            title="Build your first program."
            actionLabel="Create program"
            onAction={() => router.push('/edit-program')}
          />
        ) : null}

        {data?.hasPrograms && !activeProgram ? (
          <EmptyState
            title="Choose a program to train."
            actionLabel="Choose program"
            onAction={() => router.push('/programs')}
          />
        ) : null}

        {data && activeProgram ? (
          <>
            <View className="flex-row items-center justify-between gap-3">
              <Text className="flex-1 text-[28px] font-bold text-text">{activeProgram.name}</Text>
              <Text className="text-sm font-semibold text-success">Active</Text>
            </View>
            {data.days.length ? (
              <View className="gap-3">
                {data.days.map((day) => (
                  <View key={day.id} className="rounded-xl border border-border bg-surface p-4 gap-3">
                    <Text className="text-lg font-semibold text-text">{day.name}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <EmptyState
                title="Add a training day."
                actionLabel="Edit program"
                onAction={() => router.push({
                  pathname: '/program/[programId]',
                  params: { programId: String(activeProgram.id) },
                })}
              />
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
