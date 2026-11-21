import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { ActiveLabel, AddFooter } from '@/components/log-list';
import { listPrograms, setActiveProgram } from '@/db/programs';
import { useFocusedData } from '@/hooks/use-focused-data';

export default function ProgramsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { data: programs, reload } = useFocusedData(listPrograms);

  async function activateProgram(programId: number) {
    try {
      await setActiveProgram(db, programId);
      await reload();
    } catch (error) {
      Alert.alert('Could not set the active program', (error as Error).message);
    }
  }

  function openProgram(programId: number) {
    router.push({ pathname: '/program/[programId]', params: { programId: String(programId) } });
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{ title: 'Programs' }} />
      <FlatList
        data={programs ?? []}
        keyExtractor={(program) => String(program.id)}
        contentContainerClassName="w-full max-w-[640px] self-center px-5 pb-6"
        ListHeaderComponent={
          <Text accessibilityRole="header" className="pb-6 pt-2 text-display font-bold tracking-tight text-text">
            Programs
          </Text>
        }
        ListEmptyComponent={programs ? (
          <EmptyState
            title="No programs yet."
            message="Create a program, then add your training days."
            actionLabel="Create program"
            icon="add"
            onAction={() => router.push('/edit-program')}
          />
        ) : undefined}
        renderItem={({ item: program }) => (
          <View className="items-start gap-1 border-t border-rule pb-4 pt-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={program.name}
              accessibilityHint="Opens the program and its training days"
              onPress={() => openProgram(program.id)}
              className="min-h-12 w-full flex-row items-center gap-3 rounded-control py-2 active:bg-tint">
              <Text className="flex-1 text-row font-semibold text-text">{program.name}</Text>
              <Icon name="chevron" color="muted" size={18} />
            </Pressable>
            {program.isActive ? <ActiveLabel /> : (
              <Button label="Set active" variant="secondary" onPress={() => activateProgram(program.id)} />
            )}
          </View>
        )}
      />
      {programs?.length ? <AddFooter label="Create program" onPress={() => router.push('/edit-program')} /> : null}
    </SafeAreaView>
  );
}
